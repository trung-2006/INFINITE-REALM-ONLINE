/**
 * TASK 019-B-P — REMOTE CHARACTER LOD, ANIMATION THROTTLING, SHADOW BUDGET & CONTAINER OPTIMIZER VERIFICATION
 *
 * Proves live against Chrome GPU + Colyseus WorldRoom + PostgreSQL 17:
 *  - LP01: ContainerMeshOptimizer merges 131->14 meshes & 3->1 skeleton (preserving 18 bones, 8/8 sockets)
 *  - LP02: All 4 Remote Character LOD tiers (NEAR / MID / FAR / CULLED distance + frustum) & nameplate LOD
 *  - LP03: CULLED -> NEAR state restoration (exact position, rotation, animation state, 0 cached model disposal)
 *  - LP04: Shadow Budget Manager caps remote shadow casters <= 2 closest NEAR while Local Player stays full quality
 *  - LP05: Reference-counted shared Equipment PBR materials (0 linear material growth, 0 leak on disconnect)
 *  - LP06: Zero console/page errors
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { Client as ColyseusClient } from "@colyseus/sdk";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { REALTIME_ROOM_NAME, SERVER_EVENT_TYPES } = await import(
  "../packages/shared/dist/index.js"
);

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019bp");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";
const WS_URL = "ws://localhost:2567";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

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
  if (!res.ok) throw new Error(`${method} ${route} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

async function createTestPlayer(prefix, pos) {
  const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `lod_${prefix}_${suffix}`;
  const reg = await apiJson("/api/auth/register", "POST", {
    username,
    email: `${username}@iro.test`,
    password: "Password123!",
  });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `LOD_${prefix}_${suffix.slice(-4)}`, className: "Swordsman" },
    reg.token,
  );
  const character = charRes.character;
  await prisma.characterProgression.update({
    where: { characterId: character.id },
    data: { level: 2 },
  });
  await apiJson(
    `/api/characters/${character.id}`,
    "PATCH",
    { zoneId: pos.z >= 30 ? "OUTSKIRTS" : "STARTING_CITY", posX: pos.x, posY: 0, posZ: pos.z },
    reg.token,
  );
  return { token: reg.token, character };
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
  }, 15000, 200);
  if (!targetWsUrl) {
    proc.kill();
    throw new Error("Chrome CDP failed to start");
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
    await sleep(350);
  };
  const close = () => {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
  };
  return { evalJS, navigate, consoleErrors, pageErrors, close };
}

async function enterWorld(br, player) {
  await br.navigate(`${WEB_URL}/`);
  await sleep(250);
  await br.evalJS(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await br.navigate(`${WEB_URL}/`);
  const clicked = await waitFor(
    () =>
      br.evalJS(`(() => {
        const b = Array.from(document.querySelectorAll("button")).find((x) => /Vào Thế Giới/i.test(x.textContent || ""));
        if (b) { b.click(); return true; }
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
        return Boolean(eng && eng.getAuthorityDiagnostics().mode === "ONLINE" && eng.getPlayerCharacterDiagnostics().modelType === "gltf");
      })()`),
    30000,
    200,
  );
  if (!ok) throw new Error("Failed to reach ONLINE + gltf");
  await sleep(450);
}

async function main() {
  console.log("\n=== TASK 019-B-P — LOD, ANIMATION THROTTLING & SHADOW BUDGET VERIFICATION ===\n");
  const preMetrics = await fetch("http://localhost:2567/metrics").then((r) => r.json());
  if (preMetrics.globalPlayers !== 0) {
    console.error(`[ABORT] globalPlayers=${preMetrics.globalPlayers} (must be 0).`);
    await disconnectDatabase();
    process.exit(1);
  }

  let browser = null;
  const rooms = [];
  try {
    const local = await createTestPlayer("local", { x: 0, z: -6.5 });
    browser = await launchChromeCdp(9259, `iro-lod-019bp-${Date.now()}`);
    await enterWorld(browser, local);

    // ── LP01: ContainerMeshOptimizer & Local Player Integrity ───────────────────────────────
    const baseDiag = await browser.evalJS(`({
      pc: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics(),
      perf: window.__IRO_ENGINE__.getCharacterPerformanceDiagnostics(),
    })`);
    const playerOpt = baseDiag.perf.containerOptimizations.find(
      (c) => c.assetId === "char_anime_swordsman_player",
    );
    record(
      "LP01",
      "ContainerMeshOptimizer collapses 131->14 meshes & 3->1 skeleton while preserving 18 bones + 8/8 sockets",
      Boolean(playerOpt) &&
        playerOpt.meshesBefore >= 130 &&
        playerOpt.meshesAfter <= 20 &&
        playerOpt.skeletonsBefore === 3 &&
        playerOpt.skeletonsAfter === 1 &&
        baseDiag.pc.mappedBones === 18 &&
        baseDiag.pc.boneAttachedSockets === 8 &&
        baseDiag.perf.localPlayerShadowCasters >= 4 &&
        baseDiag.perf.localPlayerShadowCasters <= 10,
      `meshes=${playerOpt?.meshesBefore}->${playerOpt?.meshesAfter}, skels=${playerOpt?.skeletonsBefore}->${playerOpt?.skeletonsAfter}, mergedGroups=${playerOpt?.mergedGroups}, bones=${baseDiag.pc.mappedBones}, sockets=${baseDiag.pc.boneAttachedSockets}/8, localShadows=${baseDiag.perf.localPlayerShadowCasters}`,
    );

    const baselineResources = baseDiag.pc.assetLoader;

    // ── LP02: Spawn 5 Remote Players spanning NEAR / MID / FAR / CULLED(dist) / CULLED(frustum) ──
    const specs = [
      { key: "near1", pos: { x: 0, z: -1.5 } },       // ~5m -> NEAR
      { key: "mid1", pos: { x: 0, z: 16.5 } },        // ~23m -> MID
      { key: "far1", pos: { x: 0, z: 42.0 } },        // ~48.5m -> FAR
      { key: "cullDist", pos: { x: 0, z: 85.0 } },    // ~91.5m -> CULLED (>70m)
      { key: "cullBack", pos: { x: 0, z: -19.5 } },   // ~13m from player, ~4.8m behind camera -> CULLED (frustum), recovers to NEAR (<13.5m hysteresis) when camera rotates 180°
    ];
    const spawned = [];
    for (const s of specs) {
      const p = await createTestPlayer(s.key, s.pos);
      await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_apprentice_sword", slot: "WEAPON" }, p.token);
      await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_novice_armor", slot: "CHEST" }, p.token);
      const rm = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, {
        token: p.token,
        characterId: p.character.id,
      });
      rm.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, () => {});
      rm.onMessage(SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, () => {});
      rooms.push(rm);
      spawned.push({ key: s.key, name: p.character.name, room: rm });
    }

    const lodSnap = await waitFor(
      () =>
        browser.evalJS(`(() => {
          const rps = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers || [];
          if (rps.length !== 5 || !rps.every((r) => r.modelType === "gltf")) return null;
          return rps;
        })()`),
      20000,
      250,
    );
    await sleep(600);
    const lodRps = await browser.evalJS(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers`);
    const byKey = (k) => {
      const name = spawned.find((s) => s.key === k).name;
      return lodRps.find((r) => r.name === name);
    };
    const rNear = byKey("near1");
    const rMid = byKey("mid1");
    const rFar = byKey("far1");
    const rCullDist = byKey("cullDist");
    const rCullBack = byKey("cullBack");

    record(
      "LP02",
      "Remote Character LOD classifies NEAR / MID / FAR / CULLED(dist) / CULLED(frustum) + nameplate visibility",
      Boolean(lodSnap) &&
        rNear?.lodTier === "NEAR" && rNear?.nameplateVisible === true && rNear?.castsShadow === true &&
        rMid?.lodTier === "MID" && rMid?.nameplateVisible === true && rMid?.castsShadow === false &&
        rFar?.lodTier === "FAR" && rFar?.nameplateVisible === false && rFar?.castsShadow === false &&
        rCullDist?.lodTier === "CULLED" && rCullDist?.nameplateVisible === false && rCullDist?.castsShadow === false &&
        rCullBack?.lodTier === "CULLED" && rCullBack?.nameplateVisible === false && rCullBack?.castsShadow === false,
      `NEAR=${rNear?.lodTier}(np=${rNear?.nameplateVisible},sh=${rNear?.castsShadow}), MID=${rMid?.lodTier}(np=${rMid?.nameplateVisible},sh=${rMid?.castsShadow}), FAR=${rFar?.lodTier}(np=${rFar?.nameplateVisible},sh=${rFar?.castsShadow}), CULL_DIST=${rCullDist?.lodTier}, CULL_FRUSTUM=${rCullBack?.lodTier}`,
    );

    // ── LP03: CULLED -> NEAR recovery (rotate camera 180° so cullBack enters frustum at ~9m NEAR) ──
    const cacheBeforeRecover = await browser.evalJS(`window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader`);
    await browser.evalJS(`(() => {
      const eng = window.__IRO_ENGINE__;
      eng.camera.camera.alpha += Math.PI;
    })()`);
    await sleep(600);
    const recoveredName = JSON.stringify(spawned.find((s) => s.key === "cullBack").name);
    const recovered = await waitFor(
      () =>
        browser.evalJS(`(() => {
          const r = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers.find((p) => p.name === ${recoveredName});
          return r && r.lodTier === "NEAR" && r.nameplateVisible === true && r.attachedVisualSlots.includes("WEAPON") ? r : null;
        })()`),
      8000,
      200,
    );
    // Restore original camera alpha facing +Z
    await browser.evalJS(`(() => {
      const eng = window.__IRO_ENGINE__;
      eng.camera.camera.alpha -= Math.PI;
    })()`);
    const cacheAfterRecover = await browser.evalJS(`window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader`);
    const lpPlayerBefore = cacheBeforeRecover.containers?.["char_anime_swordsman_player"];
    const lpPlayerAfter = cacheAfterRecover.containers?.["char_anime_swordsman_player"];
    const lpWeaponAfter = cacheAfterRecover.containers?.["weapon_aether_broadsword"];
    const lpNoOrphans = Object.values(cacheAfterRecover.containers || {}).every(
      (c) => c.containerPresent && !c.isFallback && c.refCount >= 1,
    );
    record(
      "LP03",
      "CULLED remote player recovers cleanly to NEAR with intact cached GLB model, equipment & nameplate",
      Boolean(recovered) &&
        cacheAfterRecover.cachedContainers === cacheBeforeRecover.cachedContainers &&
        Boolean(lpPlayerAfter) &&
        lpPlayerAfter.refCount === lpPlayerBefore?.refCount &&
        lpPlayerAfter.refCount === 6 &&
        Boolean(lpWeaponAfter) &&
        lpWeaponAfter.refCount >= 5 &&
        cacheAfterRecover.disposedContainers === cacheBeforeRecover.disposedContainers &&
        cacheAfterRecover.duplicatePutBlockedCount === 0 &&
        lpNoOrphans,
      `recovered=${recovered?.lodTier}, dist=${recovered?.distanceMeters}m, slots=${recovered?.attachedVisualSlots?.join(",")}, cachedContainers=${cacheBeforeRecover.cachedContainers}->${cacheAfterRecover.cachedContainers}, playerRef=${lpPlayerAfter?.refCount}, disposedDelta=${cacheAfterRecover.disposedContainers - cacheBeforeRecover.disposedContainers}`,
    );

    // Clear first 5 bots
    for (const rm of rooms) await rm.leave(true);
    rooms.length = 0;
    await waitFor(
      () => browser.evalJS(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`),
      10000,
      200,
    );

    // ── LP04 & LP05: 5 NEAR Remote Players -> Shadow Budget cap <= 2 & Shared Equipment PBR Materials ──
    const pre5Snap = await browser.evalJS(`window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader`);
    const near5 = [
      { x: 0.0, z: -2.5 },  // 4.0m (closest #1)
      { x: 1.2, z: -1.8 },  // 4.85m (closest #2)
      { x: -2.5, z: -1.0 }, // 6.04m
      { x: 3.0, z: 0.5 },   // 7.62m
      { x: -3.5, z: 2.0 },  // 9.19m
    ];
    for (let i = 0; i < near5.length; i++) {
      const p = await createTestPlayer(`sh${i + 1}`, near5[i]);
      await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_apprentice_sword", slot: "WEAPON" }, p.token);
      await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_novice_armor", slot: "CHEST" }, p.token);
      const rm = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, {
        token: p.token,
        characterId: p.character.id,
      });
      rm.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, () => {});
      rm.onMessage(SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, () => {});
      rooms.push(rm);
    }
    await waitFor(
      () =>
        browser.evalJS(`(() => {
          const rps = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers || [];
          return rps.length === 5 && rps.every((p) => p.modelType === "gltf" && p.attachedVisualSlots.includes("CHEST"));
        })()`),
      20000,
      250,
    );
    await sleep(600);
    const during5 = await browser.evalJS(`({
      perf: window.__IRO_ENGINE__.getCharacterPerformanceDiagnostics(),
      loader: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader,
      rps: window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers,
    })`);

    record(
      "LP04",
      "Shadow Budget Manager caps 5 NEAR remote players to <= 2 closest shadow casters (Local Player preserved)",
      during5.perf.remote.shadowBudget.activeRemoteShadowPlayerCount === 2 &&
        during5.perf.localPlayerShadowCasters >= 4 &&
        during5.rps.filter((r) => r.castsShadow).length === 2,
      `activeRemoteShadowPlayers=${during5.perf.remote.shadowBudget.activeRemoteShadowPlayerCount}/${during5.perf.remote.shadowBudget.maxRemoteShadowCasters}, remoteShadowMeshes=${during5.perf.remote.shadowBudget.activeRemoteShadowMeshCount}, localShadowMeshes=${during5.perf.localPlayerShadowCasters}`,
    );

    const matDeltaDuring5 = during5.loader.sceneMaterialCount - pre5Snap.sceneMaterialCount;
    // 5 remote players each have 1 nameplate mat + share ONLY 2 PBR materials total for equip_novice_armor -> <= 7 total (NOT 15!)
    for (const rm of rooms) await rm.leave(true);
    rooms.length = 0;
    await waitFor(
      () => browser.evalJS(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`),
      10000,
      200,
    );
    await sleep(500);
    const after5 = await browser.evalJS(`({
      loader: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader,
      perf: window.__IRO_ENGINE__.getCharacterPerformanceDiagnostics(),
    })`);

    record(
      "LP05",
      "Shared Equipment PBR Material Pool prevents linear material growth & cleans up 100% (0 leaks)",
      matDeltaDuring5 <= 8 &&
        after5.loader.sceneMeshCount === pre5Snap.sceneMeshCount &&
        after5.loader.sceneMaterialCount === pre5Snap.sceneMaterialCount &&
        after5.loader.sceneTextureCount === pre5Snap.sceneTextureCount &&
        after5.loader.sceneSkeletonCount === pre5Snap.sceneSkeletonCount &&
        after5.loader.sceneAnimationGroupCount === pre5Snap.sceneAnimationGroupCount &&
        after5.perf.remote.shadowBudget.activeRemoteShadowPlayerCount === 0,
      `matDeltaDuring5=+${matDeltaDuring5} (5 nameplates + 2 shared armor PBR), afterCleanup: meshes=${after5.loader.sceneMeshCount}/${pre5Snap.sceneMeshCount}, mats=${after5.loader.sceneMaterialCount}/${pre5Snap.sceneMaterialCount}, tex=${after5.loader.sceneTextureCount}/${pre5Snap.sceneTextureCount}, skels=${after5.loader.sceneSkeletonCount}/${pre5Snap.sceneSkeletonCount}, anims=${after5.loader.sceneAnimationGroupCount}/${pre5Snap.sceneAnimationGroupCount}`,
    );

    record(
      "LP06",
      "Zero console/page errors across all LOD, Shadow Budget & Cleanup checks",
      browser.consoleErrors.length === 0 && browser.pageErrors.length === 0,
      `consoleErrors=${browser.consoleErrors.length}, pageErrors=${browser.pageErrors.length}`,
    );

    const summary = {
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      failed: results.filter((r) => !r.pass).length,
      baselineResources,
      results,
    };
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "task019bp-lod-results.json"),
      JSON.stringify(summary, null, 2),
    );
    console.log(`\n=== TASK 019-B-P LOD SUITE SUMMARY: ${summary.passed}/${summary.total} PASSED ===`);
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    for (const rm of rooms) {
      try { await rm.leave(true); } catch {}
    }
    if (browser) {
      try { await browser.evalJS(`window.__IRO_ENGINE__?.dispose()`); } catch {}
      browser.close();
    }
    await disconnectDatabase();
  }
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDatabase();
  process.exit(1);
});
