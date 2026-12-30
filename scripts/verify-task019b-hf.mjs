/**
 * TASK 019-B-HF — MULTIPLAYER EQUIPMENT (6/6), RATE LIMITER ISOLATION & PERFORMANCE BENCHMARK SUITE
 *
 * Verifies live against PostgreSQL 17, Express API, Colyseus 20 Hz WorldRoom, and Chrome GPU WebGL2:
 *  - Part A: Dedicated EQUIPMENT_SYNC_REQUEST rate-limit bucket, spam rejection (RATE_LIMITED),
 *            Guild rate-limit isolation, client payload rejection (strictly PostgreSQL authoritative).
 *  - Part B: Full 6/6 Equipment Multiplayer lifecycle (WEAPON, HELMET, CHEST, GLOVES, BOOTS, ACCESSORY)
 *            across PostgreSQL -> WorldRoom -> PlayerState -> WorldStateAdapter -> WorldStateRenderer ->
 *            RemotePlayerManager -> EquipmentVisualManager (verifying real Babylon.js attachedVisualSlots):
 *            Equip 6/6 -> Unequip WEAPON -> Re-equip WEAPON -> Unequip ACCESSORY -> Re-equip ACCESSORY ->
 *            Disconnect (cleanup 0 leak) -> Reconnect (restores 6/6 from PostgreSQL).
 *  - Part D: Resource & Performance Benchmarks at 1 Client, 2 Clients, and 5 Remote Players
 *            (FPS, meshes, materials, textures, skeletons, animationGroups, ModelCache reuse, JS Heap,
 *            and full cleanup on disconnect).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import { Client as ColyseusClient } from "@colyseus/sdk";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { CLIENT_MESSAGE_TYPES, REALTIME_ROOM_NAME, SERVER_EVENT_TYPES } = await import(
  "../packages/shared/dist/index.js"
);

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019b-hf");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";
const WS_URL = "ws://localhost:2567";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

async function waitFor(predicate, timeoutMs = 20000, intervalMs = 180) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  return null;
}

async function apiJson(route, method = "GET", body = null, token = null) {
  const res = await fetch(`${API_URL}${route}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${route} -> ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function createTestPlayer(prefix, opts = {}) {
  const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `${prefix}_${suffix}`;
  const email = `${username}@iro.test`;
  const password = "Password123!";
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password });
  const token = reg.token;
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `HF_${prefix}_${suffix.slice(-4)}`, className: "Swordsman" },
    token,
  );
  const character = charRes.character;
  if (opts.level && opts.level > 1) {
    await prisma.characterProgression.update({
      where: { characterId: character.id },
      data: { level: opts.level },
    });
  }
  if (opts.pos) {
    await apiJson(
      `/api/characters/${character.id}`,
      "PATCH",
      { zoneId: "STARTING_CITY", posX: opts.pos.x, posY: 0, posZ: opts.pos.z },
      token,
    );
  }
  return { token, user: reg.user, character };
}

async function launchChromeCdp(port, profileName) {
  const profileDir = path.join(os.tmpdir(), profileName);
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.mkdirSync(profileDir, { recursive: true });

  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--enable-precise-memory-info",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--window-size=1366,768",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  const targetWsUrl = await waitFor(async () => {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
      return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
    } catch {
      return null;
    }
  }, 12000, 200);
  if (!targetWsUrl) {
    proc.kill();
    throw new Error(`Chrome CDP port ${port} failed to start`);
  }

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  const ws = new WebSocket(targetWsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res);
    ws.addEventListener("error", rej);
  });

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params.exceptionDetails?.text || "Exception");
    } else if (msg.method === "Log.entryAdded" && msg.params.entry?.level === "error") {
      consoleErrors.push(String(msg.params.entry.text));
    }
  });

  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");

  const evalJS = async (expression) => {
    const res = await cdp("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  };

  const navigate = async (url) => {
    await cdp("Page.navigate", { url });
    await sleep(400);
  };

  const capturePng = async (filename) => {
    const res = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(res.data, "base64"));
  };

  const close = () => {
    try {
      ws.close();
    } catch {}
    try {
      proc.kill();
    } catch {}
  };

  return { evalJS, navigate, capturePng, consoleErrors, pageErrors, close };
}

async function enterWorld(br, player) {
  await br.navigate(`${WEB_URL}/`);
  await sleep(250);
  await br.evalJS(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await br.navigate(`${WEB_URL}/`);
  const clicked = await waitFor(
    () =>
      br.evalJS(`(() => {
        const btns = Array.from(document.querySelectorAll("button"));
        const enterBtn = btns.find((b) => /Vào Thế Giới/i.test(b.textContent || ""));
        if (enterBtn) { enterBtn.click(); return true; }
        return false;
      })()`),
    15000,
    200,
  );
  if (!clicked) throw new Error("Enter World button not found");

  const ok = await waitFor(
    () =>
      br.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        if (!eng) return false;
        const auth = eng.getAuthorityDiagnostics();
        const pc = eng.getPlayerCharacterDiagnostics();
        return auth.mode === "ONLINE" && pc.modelType === "gltf";
      })()`),
    30000,
    200,
  );
  if (!ok) throw new Error("Failed to reach ONLINE + gltf Anime Player");
  await sleep(500);
}

async function readSceneBenchmark(br) {
  return br.evalJS(`(() => {
    const eng = window.__IRO_ENGINE__;
    const auth = eng.getAuthorityDiagnostics();
    const pc = eng.getPlayerCharacterDiagnostics();
    const tel = eng.getLatestTelemetry();
    const mem = performance.memory ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;
    return {
      fps: tel?.fps ?? 0,
      remotePlayerCount: auth.remotePlayerCount,
      cachedContainers: pc.assetLoader.cachedContainers,
      activeInstances: pc.assetLoader.activeInstances,
      meshes: pc.assetLoader.sceneMeshCount,
      materials: pc.assetLoader.sceneMaterialCount,
      textures: pc.assetLoader.sceneTextureCount,
      skeletons: pc.assetLoader.sceneSkeletonCount,
      animationGroups: pc.assetLoader.sceneAnimationGroupCount,
      jsHeapMb: mem,
    };
  })()`);
}

async function main() {
  const runTimestamp = new Date().toISOString();
  let baselineCommit = "unknown";
  try {
    baselineCommit = execSync("git rev-parse HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {}

  console.log("\n=== TASK 019-B-HF — MULTIPLAYER EQUIPMENT 6/6, RATE LIMITER & BENCHMARK ===");
  console.log(`Run Timestamp : ${runTimestamp}`);
  console.log(`Git Baseline  : ${baselineCommit}\n`);

  // Strict Pre-Test Isolation Gate (HF00): MUST confirm globalPlayers === 0 BEFORE creating any test player or browser!
  const preMetrics = await fetch("http://localhost:2567/metrics").then((r) => r.json());
  const hf00Pass = preMetrics.globalPlayers === 0;
  record(
    "HF00",
    "Isolated test environment confirmed (0 external/stale players on realtime)",
    hf00Pass,
    `globalPlayers=${preMetrics.globalPlayers}, instances=${(preMetrics.instances || []).length}`,
  );

  if (!hf00Pass) {
    console.error(
      "[ABORT] HF00 FAILED — External or stale players are connected to ws://localhost:2567. Stopping immediately without creating test accounts or launching browsers.",
    );
    console.error("[ABORT] Active rooms snapshot:", JSON.stringify(preMetrics.rooms || [], null, 2));
    const abortedSummary = {
      runTimestamp,
      baselineCommit,
      abortedAtGate: "HF00",
      total: results.length,
      passed: 0,
      failed: results.length,
      benchmarks: null,
      results,
    };
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "task019b-hf-results.json"),
      JSON.stringify(abortedSummary, null, 2),
    );
    await disconnectDatabase();
    process.exitCode = 1;
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════════════════
  // PART A — RATE LIMITER ISOLATION & SERVER-AUTHORITATIVE EQUIPMENT SYNC (PROTOCOL LEVEL)
  // ═══════════════════════════════════════════════════════════════════════════════════════
  const pSec = await createTestPlayer("sec", { level: 2 });
  const secRoom = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, {
    token: pSec.token,
    characterId: pSec.character.id,
  });
  const rejects = [];
  secRoom.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (ev) => rejects.push(ev));
  secRoom.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, () => {});
  secRoom.onMessage(SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, () => {});
  await sleep(250);

  // HF01: Forged client payload in EQUIPMENT_SYNC_REQUEST is ignored; server reads strictly from PostgreSQL
  secRoom.send(CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST, {
    equippedSlots: "WEAPON:forged_god_sword,ACCESSORY:forged_ring",
    items: ["forged_god_sword"],
  });
  await sleep(250);
  const forgedState = secRoom.state.players.get(secRoom.sessionId)?.equippedSlots ?? "";
  record(
    "HF01",
    "Server ignores forged client equipment payload and trusts only PostgreSQL",
    forgedState === "",
    `equippedSlotsAfterForgedPayload="${forgedState}"`,
  );

  // HF02: Spam EQUIPMENT_SYNC_REQUEST hits dedicated bucket (max 10 per 5s -> 11th..14th rejected with RATE_LIMITED)
  rejects.length = 0;
  for (let i = 0; i < 13; i++) {
    // 1 already sent in HF01 + 13 = 14 total within 5s -> 4 must be RATE_LIMITED
    secRoom.send(CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST, {});
  }
  await sleep(300);
  const eqRateRejects = rejects.filter((r) => r.code === "RATE_LIMITED");
  record(
    "HF02",
    "Dedicated EQUIPMENT_SYNC_REQUEST rate limiter rejects spam (max 10 / 5s)",
    eqRateRejects.length === 4,
    `totalSent=14, rateLimitedRejects=${eqRateRejects.length}`,
  );

  // HF03: Guild rate limiter bucket is 100% isolated from Equipment bucket!
  rejects.length = 0;
  for (let i = 0; i < 6; i++) {
    secRoom.send(CLIENT_MESSAGE_TYPES.GUILD_SYNC_REQUEST, { reason: "isolation_check" });
  }
  await sleep(300);
  const guildFirst6Rejects = rejects.filter((r) => r.code === "RATE_LIMITED").length;
  secRoom.send(CLIENT_MESSAGE_TYPES.GUILD_SYNC_REQUEST, { reason: "isolation_7th" });
  await sleep(200);
  const guild7thRejects = rejects.filter((r) => r.code === "RATE_LIMITED").length;
  record(
    "HF03",
    "Guild rate limiter bucket unaffected by exhausted EQUIPMENT_SYNC_REQUEST bucket",
    guildFirst6Rejects === 0 && guild7thRejects === 1,
    `guildFirst6RateLimited=${guildFirst6Rejects}, guild7thRateLimited=${guild7thRejects}`,
  );

  await secRoom.leave(true);
  await sleep(300);

  // ═══════════════════════════════════════════════════════════════════════════════════════
  // PART B — FULL 6/6 MULTIPLAYER EQUIPMENT LIFECYCLE ON REAL CHROME GPU (CLIENT A + CLIENT B)
  // ═══════════════════════════════════════════════════════════════════════════════════════
  const playerA = await createTestPlayer("eqA", { level: 2, pos: { x: 1.8, z: -2.0 } });
  const playerB = await createTestPlayer("eqB", { level: 2, pos: { x: 0.0, z: -6.5 } });

  let browserB = null;
  let browserA = null;
  const benchExtraRooms = [];

  try {
    // 1-Client Baseline Benchmark (Client B alone)
    browserB = await launchChromeCdp(9242, `iro-hf-b-${Date.now()}`);
    await enterWorld(browserB, playerB);
    await sleep(600);
    const bench1Client = await readSceneBenchmark(browserB);

    // Join Client A
    browserA = await launchChromeCdp(9241, `iro-hf-a-${Date.now()}`);
    await enterWorld(browserA, playerA);

    const targetNameA = JSON.stringify(playerA.character.name);
    const waitForRemoteSlots = async (predicateJs, label) => {
      const res = await waitFor(
        () =>
          browserB.evalJS(`(() => {
            const auth = window.__IRO_ENGINE__.getAuthorityDiagnostics();
            const rp = auth.remotePlayers?.find((p) => p.name === ${targetNameA});
            if (!rp) return null;
            return (${predicateJs})(rp) ? rp : null;
          })()`),
        15000,
        200,
      );
      if (!res) throw new Error(`Timed out waiting on Client B for: ${label}`);
      return res;
    };

    // Step 1 & 2: Client A equips ALL 6/6 slots (including Level 2 ACCESSORY) -> Client B renders all 6/6!
    await browserA.evalJS(`(() => {
      const eng = window.__IRO_ENGINE__;
      eng.equipItemById("equip_apprentice_sword", "WEAPON");
      eng.equipItemById("equip_novice_helmet", "HELMET");
      eng.equipItemById("equip_novice_armor", "CHEST");
      eng.equipItemById("equip_leather_gloves", "GLOVES");
      eng.equipItemById("equip_traveler_boots", "BOOTS");
      eng.equipItemById("equip_wolf_fang_necklace", "ACCESSORY");
    })()`);

    const all6 = await waitForRemoteSlots(
      `(rp) => rp.modelType === "gltf" && ["WEAPON","HELMET","CHEST","GLOVES","BOOTS","ACCESSORY"].every((s) => rp.attachedVisualSlots.includes(s))`,
      "6/6 equipped slots",
    );
    await sleep(400);
    await browserB.capturePng("01-multiplayer-6of6-gear-synced.png");
    const bench2Clients = await readSceneBenchmark(browserB);

    record(
      "HF04",
      "Multiplayer 6/6 Equipment Equip (WEAPON, HELMET, CHEST, GLOVES, BOOTS, ACCESSORY) verified on Client B Babylon.js",
      all6.attachedVisualSlots.length === 6 && all6.modelType === "gltf",
      `slots=${all6.attachedVisualSlots.join(",")}, equippedSlots="${all6.equippedSlots}"`,
    );

    // Step 3 & 4: Client A unequips WEAPON -> Client B detaches WEAPON (mesh count drops cleanly!)
    const meshesBeforeWeaponDetach = (await readSceneBenchmark(browserB)).meshes;
    await browserA.evalJS(`window.__IRO_ENGINE__.unequipSlot("WEAPON")`);
    const noWeapon = await waitForRemoteSlots(
      `(rp) => !rp.attachedVisualSlots.includes("WEAPON") && rp.attachedVisualSlots.length === 5`,
      "WEAPON unequipped",
    );
    await sleep(250);
    const meshesAfterWeaponDetach = (await readSceneBenchmark(browserB)).meshes;

    record(
      "HF05",
      "Client A unequips WEAPON -> Client B removes WEAPON visual & disposes meshes",
      !noWeapon.attachedVisualSlots.includes("WEAPON") && meshesAfterWeaponDetach < meshesBeforeWeaponDetach,
      `remaining=${noWeapon.attachedVisualSlots.join(",")}, meshes=${meshesBeforeWeaponDetach}->${meshesAfterWeaponDetach}`,
    );

    // Step 5 & 6: Client A re-equips WEAPON -> Client B re-attaches WEAPON
    await browserA.evalJS(`window.__IRO_ENGINE__.equipItemById("equip_apprentice_sword", "WEAPON")`);
    const reWeapon = await waitForRemoteSlots(
      `(rp) => rp.attachedVisualSlots.includes("WEAPON") && rp.attachedVisualSlots.length === 6`,
      "WEAPON re-equipped",
    );
    await sleep(250);
    const meshesAfterWeaponReattach = (await readSceneBenchmark(browserB)).meshes;
    record(
      "HF06",
      "Client A re-equips WEAPON -> Client B restores WEAPON (exact mesh parity)",
      reWeapon.attachedVisualSlots.includes("WEAPON") &&
        meshesAfterWeaponReattach === meshesBeforeWeaponDetach,
      `slots=${reWeapon.attachedVisualSlots.join(",")}, meshes=${meshesAfterWeaponDetach}->${meshesAfterWeaponReattach}`,
    );

    // Step 7 & 8: Client A unequips ACCESSORY -> Client B removes ACCESSORY
    const meshesBeforeAccDetach = (await readSceneBenchmark(browserB)).meshes;
    await browserA.evalJS(`window.__IRO_ENGINE__.unequipSlot("ACCESSORY")`);
    const noAcc = await waitForRemoteSlots(
      `(rp) => !rp.attachedVisualSlots.includes("ACCESSORY") && rp.attachedVisualSlots.length === 5`,
      "ACCESSORY unequipped",
    );
    await sleep(250);
    const meshesAfterAccDetach = (await readSceneBenchmark(browserB)).meshes;
    record(
      "HF07",
      "Client A unequips ACCESSORY -> Client B removes ACCESSORY visual & disposes meshes",
      !noAcc.attachedVisualSlots.includes("ACCESSORY") && meshesAfterAccDetach < meshesBeforeAccDetach,
      `remaining=${noAcc.attachedVisualSlots.join(",")}, meshes=${meshesBeforeAccDetach}->${meshesAfterAccDetach}`,
    );

    // Step 9 & 10: Client A re-equips ACCESSORY -> Client B restores ACCESSORY
    await browserA.evalJS(`window.__IRO_ENGINE__.equipItemById("equip_wolf_fang_necklace", "ACCESSORY")`);
    const reAcc = await waitForRemoteSlots(
      `(rp) => rp.attachedVisualSlots.includes("ACCESSORY") && rp.attachedVisualSlots.length === 6`,
      "ACCESSORY re-equipped",
    );
    await sleep(300);
    const meshesAfterAccReattach = (await readSceneBenchmark(browserB)).meshes;
    await browserB.capturePng("02-multiplayer-weapon-accessory-reequipped.png");
    record(
      "HF08",
      "Client A re-equips ACCESSORY -> Client B restores ACCESSORY (exact mesh parity)",
      reAcc.attachedVisualSlots.includes("ACCESSORY") &&
        meshesAfterAccReattach === meshesBeforeAccDetach,
      `slots=${reAcc.attachedVisualSlots.join(",")}, meshes=${meshesAfterAccDetach}->${meshesAfterAccReattach}`,
    );

    // Step 11: Client A disconnects cleanly (consented dispose -> WorldRoom immediately removes player)
    await browserA.evalJS(`window.__IRO_ENGINE__.dispose()`);
    browserA.close();
    browserA = null;

    const remoteGone = await waitFor(
      () =>
        browserB.evalJS(
          `window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`,
        ),
      10000,
      200,
    );
    await sleep(350);
    const afterDisconnectSnap = await readSceneBenchmark(browserB);
    record(
      "HF09",
      "Client A disconnects -> Client B cleans up remote Anime character & 6 gear slots with 0 leaks",
      Boolean(remoteGone) &&
        afterDisconnectSnap.meshes === bench1Client.meshes &&
        afterDisconnectSnap.skeletons === bench1Client.skeletons &&
        afterDisconnectSnap.animationGroups === bench1Client.animationGroups,
      `remoteCount=${afterDisconnectSnap.remotePlayerCount}, meshes=${bench1Client.meshes}->${afterDisconnectSnap.meshes}, skel=${bench1Client.skeletons}->${afterDisconnectSnap.skeletons}, anims=${bench1Client.animationGroups}->${afterDisconnectSnap.animationGroups}`,
    );

    // Step 12 & 13: Client A reconnects in fresh Chrome instance -> Client B restores ALL 6/6 slots directly from PostgreSQL!
    browserA = await launchChromeCdp(9243, `iro-hf-a2-${Date.now()}`);
    await enterWorld(browserA, playerA);
    const afterReconnect = await waitForRemoteSlots(
      `(rp) => rp.modelType === "gltf" && ["WEAPON","HELMET","CHEST","GLOVES","BOOTS","ACCESSORY"].every((s) => rp.attachedVisualSlots.includes(s))`,
      "6/6 slots restored after reconnect",
    );
    await sleep(350);
    const afterReconnectCount = await browserB.evalJS(
      `window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount`,
    );
    const afterReconnectSnap = await readSceneBenchmark(browserB);
    await browserB.capturePng("03-multiplayer-after-reconnect-6of6.png");

    record(
      "HF10",
      "Client A reconnects -> Client B restores all 6/6 gear slots from PostgreSQL (0 duplicates)",
      afterReconnectCount === 1 &&
        afterReconnect.attachedVisualSlots.length === 6 &&
        afterReconnectSnap.meshes === bench2Clients.meshes &&
        afterReconnectSnap.animationGroups === bench2Clients.animationGroups,
      `remoteCount=${afterReconnectCount}, slots=${afterReconnect.attachedVisualSlots.join(",")}, meshes=${bench2Clients.meshes}->${afterReconnectSnap.meshes}, animGroups=${bench2Clients.animationGroups}->${afterReconnectSnap.animationGroups}`,
    );

    // Close Client A before 5-Remote-Player benchmark and capture exact cached-container baseline
    await browserA.evalJS(`window.__IRO_ENGINE__.dispose()`);
    browserA.close();
    browserA = null;
    await waitFor(
      () =>
        browserB.evalJS(
          `window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`,
        ),
      10000,
      200,
    );
    await sleep(350);
    const before5Remote = await readSceneBenchmark(browserB);
    const before5Cache = await browserB.evalJS(`window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader`);

    // ═══════════════════════════════════════════════════════════════════════════════════════
    // PART D — 5 REMOTE PLAYERS SHARED-CACHE RESOURCE & PERFORMANCE BENCHMARK
    // ═══════════════════════════════════════════════════════════════════════════════════════
    const positions5 = [
      { x: -3.2, z: -3.0 },
      { x: -1.6, z: -2.2 },
      { x: 0.0, z: -1.8 },
      { x: 1.6, z: -2.2 },
      { x: 3.2, z: -3.0 },
    ];
    for (let i = 0; i < 5; i++) {
      const p = await createTestPlayer(`bot${i + 1}`, { level: 2, pos: positions5[i] });
      // Equip weapon + armor on each bot via real API -> PostgreSQL!
      await apiJson(
        `/api/characters/${p.character.id}/equipment/equip`,
        "POST",
        { itemId: "equip_apprentice_sword", slot: "WEAPON" },
        p.token,
      );
      await apiJson(
        `/api/characters/${p.character.id}/equipment/equip`,
        "POST",
        { itemId: "equip_novice_armor", slot: "CHEST" },
        p.token,
      );
      const rm = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, {
        token: p.token,
        characterId: p.character.id,
      });
      rm.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, () => {});
      rm.onMessage(SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, () => {});
      benchExtraRooms.push(rm);
    }

    const all5Ready = await waitFor(
      () =>
        browserB.evalJS(`(() => {
          const auth = window.__IRO_ENGINE__.getAuthorityDiagnostics();
          const rps = auth.remotePlayers || [];
          return rps.length === 5 && rps.every((p) => p.modelType === "gltf" && p.attachedVisualSlots.includes("WEAPON"));
        })()`),
      20000,
      250,
    );
    await sleep(600);
    const bench5Remote = await readSceneBenchmark(browserB);
    const during5Cache = await browserB.evalJS(`(() => {
      const eng = window.__IRO_ENGINE__;
      const loader = eng.assetLoader;
      const diag = loader.getDiagnostics();
      // Prove container with refCount > 0 CANNOT be disposed prematurely!
      const protectedBlocked = loader.releaseAsset("char_anime_swordsman_player", false) === false;
      return { diag, protectedBlocked };
    })()`);
    await browserB.capturePng("04-benchmark-5-remote-anime-players.png");

    // Disconnect all 5 bots and verify 100% cleanup back to 1-client baseline!
    for (const rm of benchExtraRooms) {
      await rm.leave(true);
    }
    benchExtraRooms.length = 0;
    await waitFor(
      () =>
        browserB.evalJS(
          `window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`,
        ),
      10000,
      200,
    );
    await sleep(450);
    const after5Cleanup = await readSceneBenchmark(browserB);
    const after5Cache = await browserB.evalJS(`(async () => {
      const eng = window.__IRO_ENGINE__;
      const loader = eng.assetLoader;
      const diagAfterDisconnect = loader.getDiagnostics();
      // Also prove a container with refCount === 0 IS cleanly disposed when released!
      const handle = await loader.loadAndInstantiate("effect_pbr_calibration_bottle");
      const refDuring = loader.getDiagnostics().containers["effect_pbr_calibration_bottle"]?.refCount ?? 0;
      handle.dispose();
      const releasedWhenZero = loader.releaseAsset("effect_pbr_calibration_bottle", false);
      const diagAfterRelease = loader.getDiagnostics();
      return {
        diagAfterDisconnect,
        refDuring,
        releasedWhenZero,
        bottleStillCached: Boolean(diagAfterRelease.containers["effect_pbr_calibration_bottle"]),
        disposedDelta: diagAfterRelease.disposedContainers - diagAfterDisconnect.disposedContainers,
      };
    })()`);

    // Cache invariant assertions (replaces legacy Floor 1 hardcoded === 2 check):
    // 1. Expected asset IDs loaded once each (duplicatePutBlockedCount === 0)
    // 2. refCount of shared player & weapon containers increments by exact +5 and decrements back to baseline
    // 3. Container with refCount > 0 cannot be disposed; container with refCount === 0 disposes cleanly
    // 4. Zero orphan containers and exact scene mesh/mat/tex/skel/animGroup cleanup delta = 0
    const expectedMaxTexDuring5 = before5Remote.textures + 5 * 4;
    const refBeforePlayer = before5Cache.containers["char_anime_swordsman_player"]?.refCount ?? 0;
    const refDuringPlayer = during5Cache.diag.containers["char_anime_swordsman_player"]?.refCount ?? 0;
    const refAfterPlayer = after5Cache.diagAfterDisconnect.containers["char_anime_swordsman_player"]?.refCount ?? 0;
    const noOrphanContainers = Object.values(after5Cache.diagAfterDisconnect.containers).every(
      (c) => c.containerPresent && !c.isFallback && c.refCount >= 0,
    );
    const cacheInvariantsPass =
      refBeforePlayer === 1 &&
      refDuringPlayer === refBeforePlayer + 5 &&
      refAfterPlayer === refBeforePlayer &&
      during5Cache.diag.duplicatePutBlockedCount === 0 &&
      during5Cache.diag.cacheHits > before5Cache.cacheHits &&
      during5Cache.protectedBlocked === true &&
      after5Cache.refDuring === 1 &&
      after5Cache.releasedWhenZero === true &&
      after5Cache.bottleStillCached === false &&
      after5Cache.disposedDelta === 1 &&
      noOrphanContainers;

    record(
      "HF11",
      "5 Remote Anime Players share 1 cached GLB container (refCount +5/-5, cacheHits, release guards) & clean up 100% on disconnect",
      Boolean(all5Ready) &&
        cacheInvariantsPass &&
        bench5Remote.textures <= expectedMaxTexDuring5 &&
        after5Cleanup.meshes === before5Remote.meshes &&
        after5Cleanup.materials === before5Remote.materials &&
        after5Cleanup.textures === before5Remote.textures &&
        after5Cleanup.skeletons === before5Remote.skeletons &&
        after5Cleanup.animationGroups === before5Remote.animationGroups,
      `5Remote(fps=${bench5Remote.fps},containers=${bench5Remote.cachedContainers},playerRef=${refBeforePlayer}->${refDuringPlayer}->${refAfterPlayer},hits=${before5Cache.cacheHits}->${during5Cache.diag.cacheHits},protected=${during5Cache.protectedBlocked},zeroRelease=${after5Cache.releasedWhenZero},tex=${bench5Remote.textures},meshes=${bench5Remote.meshes}) -> cleanup(meshes=${after5Cleanup.meshes}/${before5Remote.meshes},mats=${after5Cleanup.materials}/${before5Remote.materials},tex=${after5Cleanup.textures}/${before5Remote.textures},skel=${after5Cleanup.skeletons}/${before5Remote.skeletons},anims=${after5Cleanup.animationGroups}/${before5Remote.animationGroups})`,
    );

    record(
      "HF12",
      "Zero console/page errors across all Hotfix & 5-Remote-Player sessions",
      browserB.consoleErrors.length === 0 && browserB.pageErrors.length === 0,
      `consoleErrors=${browserB.consoleErrors.length}, pageErrors=${browserB.pageErrors.length}`,
    );

    const summary = {
      runTimestamp,
      baselineCommit,
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      failed: results.filter((r) => !r.pass).length,
      benchmarks: {
        oneClient: bench1Client,
        twoClients6Gear: bench2Clients,
        fiveRemotePlayers: bench5Remote,
        afterFiveRemoteCleanup: after5Cleanup,
      },
      results,
    };
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "task019b-hf-results.json"),
      JSON.stringify(summary, null, 2),
    );
    console.log(`\n=== TASK 019-B-HF SUMMARY: ${summary.passed}/${summary.total} PASSED ===`);
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    for (const rm of benchExtraRooms) {
      try {
        await rm.leave(true);
      } catch {}
    }
    if (browserB) {
      try {
        await browserB.evalJS(`window.__IRO_ENGINE__?.dispose()`);
      } catch {}
      browserB.close();
    }
    if (browserA) {
      try {
        await browserA.evalJS(`window.__IRO_ENGINE__?.dispose()`);
      } catch {}
      browserA.close();
    }
    await disconnectDatabase();
  }
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDatabase();
  process.exit(1);
});
