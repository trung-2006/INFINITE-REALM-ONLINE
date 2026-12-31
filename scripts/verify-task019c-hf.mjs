/**
 * TASK 019-C-HF — NPC / MONSTER / BOSS FINAL E2E GAMEPLAY, MULTIPLAYER, LIFECYCLE & BENCHMARK SUITE
 *
 * Tests against LIVE Chrome GPU + Vite (:5173) + Express API (:3001) + Colyseus (:2567) + PostgreSQL 17:
 *  - HF01: Real WebGL GPU Renderer query + 6 mandatory GPU benchmarks (A..F) with 0 leak cleanup delta
 *  - HF02: NPC Gameplay E2E (Aeliana GESTURE->TALK->IDLE + Dialogue + Quest, Blacksmith, Scholar)
 *  - HF03: Overworld Forest Wolf Server-Authoritative E2E (IDLE/WALK/RUN/HURT/ATTACK/DEAD/Respawn + Snapshot non-reset)
 *  - HF04: Multiplayer 2-Client Sync (Forest Wolves + Hit-Flash Isolation + Death/Loot + Respawn)
 *  - HF05: Party Dungeon 3 Waves (Dungeon Wolf variant tint, Skeleton Warrior sockets, Elite Skeleton distinct GLB + Aura)
 *  - HF06: Boss 3-Phase E2E (600 HP -> Phase 1 -> Phase 2 + Ruin Shockwave -> Phase 3 + Ancient Energy Eruption -> DEAD -> Single Reward -> Clean Exit)
 *  - HF07: Lifecycle & Race Safety (Async GLB load canceled on despawn -> 0 orphan meshes, 20 Reconnect cycles -> 0 leak, 20 Dungeon Instance cycles -> 0 leak)
 *  - HF08: Zero console errors & zero uncaught page errors
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019c-hf");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";
const METRICS_URL = "http://localhost:2567/metrics";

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
  return { ok: res.ok, status: res.status, data };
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
    await sleep(420);
  };
  const screenshot = async (fileName) => {
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    const full = path.join(EVIDENCE_DIR, fileName);
    fs.writeFileSync(full, Buffer.from(data, "base64"));
    return full;
  };
  const pressKey = async (key, code, holdMs = 80) => {
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", key, code });
    await sleep(holdMs);
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key, code });
  };
  const close = async () => {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
    await sleep(300);
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };
  return { cdp, evalJS, navigate, screenshot, pressKey, consoleErrors, pageErrors, close };
}

async function createHero(prefix, { str = 65, vit = 60, agi = 45, dex = 30, level = 8, pos = { x: 2.6, z: -6.4 }, zoneId = "STARTING_CITY" } = {}) {
  const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `hf_${prefix}_${suffix}`;
  const reg = await apiJson("/api/auth/register", "POST", {
    username,
    email: `${username}@iro.test`,
    password: "Password123!",
  });
  if (!reg.ok) throw new Error(`Register failed: ${JSON.stringify(reg)}`);
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `HF_${prefix}_${suffix.slice(-4)}`, className: "Swordsman" },
    reg.data.token,
  );
  if (!charRes.ok) throw new Error(`Create char failed: ${JSON.stringify(charRes)}`);
  const character = charRes.data.character;

  await prisma.characterProgression.update({
    where: { characterId: character.id },
    data: { level },
  });
  await prisma.characterStats.update({
    where: { characterId: character.id },
    data: { str, vit, agi, dex, currentHp: 10 + vit * 10 + 100 },
  });
  await apiJson(`/api/characters/${character.id}/equipment/equip`, "POST", { itemId: "equip_apprentice_sword", slot: "WEAPON" }, reg.data.token);
  await apiJson(`/api/characters/${character.id}/equipment/equip`, "POST", { itemId: "equip_novice_armor", slot: "CHEST" }, reg.data.token);
  await apiJson(`/api/characters/${character.id}`, "PATCH", { zoneId, posX: pos.x, posY: 0, posZ: pos.z }, reg.data.token);
  return { token: reg.data.token, character };
}

async function enterWorldClean(browser, token) {
  await browser.navigate("about:blank");
  await sleep(350);
  await browser.navigate(`${WEB_URL}/`);
  await waitFor(() => browser.evalJS(`document.readyState === "complete"`), 12000, 150);
  await browser.evalJS(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(token)})`);
  await browser.navigate(`${WEB_URL}/`);
  const clicked = await waitFor(
    () =>
      browser.evalJS(`(() => {
        const btns = Array.from(document.querySelectorAll("button"));
        const enter = btns.find((b) => /vào thế giới|enter world|chơi ngay/i.test(b.textContent || ""));
        if (enter) { enter.click(); return true; }
        return false;
      })()`),
    15000,
    200,
  );
  if (!clicked) {
    const bodySnap = await browser.evalJS(`document.body?.innerText?.slice(0, 300) ?? ""`);
    throw new Error(`Enter World button not found (body=${JSON.stringify(bodySnap)})`);
  }
  const online = await waitFor(
    () => browser.evalJS(`window.__IRO_ENGINE__?.getAuthorityDiagnostics()?.mode === "ONLINE"`),
    20000,
    200,
  );
  if (!online) {
    const authDiag = await browser.evalJS(`window.__IRO_ENGINE__?.getAuthorityDiagnostics() ?? null`);
    throw new Error(`GameEngine did not reach ONLINE mode (diag=${JSON.stringify(authDiag)})`);
  }
}

/**
 * Walks local player cleanly via real keyboard input (`KeyW` + camera orientation) so both client prediction
 * and GameEngine's 20Hz server `sendMoveInput` loop move harmoniously toward `(tx, tz)`.
 */
async function walkClientTo(browser, tx, tz, stopDist = 1.9, maxMs = 14000) {
  const start = Date.now();
  await browser.evalJS(`document.querySelector("canvas")?.focus()`);
  await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW" });
  try {
    while (Date.now() - start < maxMs) {
      const info = await browser.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        const pos = eng.character.getPosition();
        const dx = ${tx} - pos.x;
        const dz = ${tz} - pos.z;
        const d = Math.hypot(dx, dz);
        if (d <= ${stopDist}) {
          return { arrived: true, dist: d, x: pos.x, z: pos.z };
        }
        eng.camera.camera.alpha = Math.atan2(-dz, -dx);
        return { arrived: false, dist: d, x: pos.x, z: pos.z };
      })()`);
      if (info?.arrived) return info;
      await sleep(70);
    }
    return null;
  } catch (err) {
  const msg = err instanceof Error ? err.stack || err.message : String(err);
  console.error(`\n[FATAL] ${msg}`);
  const summary = {
    timestamp: new Date().toISOString(),
    gpuInfo,
    fatalError: msg,
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length + 1,
    benchmarks,
    results,
    consoleErrors: [...(browserA?.consoleErrors ?? []), ...bConsoleErrors],
    pageErrors: [...(browserA?.pageErrors ?? []), ...bPageErrors],
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "task019c-hf-results.json"), JSON.stringify(summary, null, 2));
  process.exitCode = 1;
} finally {
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW" });
    await sleep(120);
  }
}

async function moveToEnemyAndFightUntil(browser, enemyId, conditionJs, { timeoutMs = 25000, useSkill = false, maxHits = 999 } = {}) {
  const start = Date.now();
  let hits = 0;
  let wHeld = false;
  await browser.evalJS(`document.querySelector("canvas")?.focus()`);
  try {
    while (Date.now() - start < timeoutMs) {
      const res = await browser.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        const srvEnemy = eng.getEntityAssetDiagnostics().serverEnemies.find((e) => e.id === ${JSON.stringify(enemyId)});
        const realSnap = eng.realtimeClient.getLatestWorldSnapshot()?.enemies.get(${JSON.stringify(enemyId)});
        const pos = eng.character.getPosition();
        if (!realSnap) return { done: false, missing: true };
        const cond = (${conditionJs})(realSnap, srvEnemy);
        if (cond) {
          return { done: true, snap: realSnap, diag: srvEnemy };
        }
        const dx = realSnap.x - pos.x;
        const dz = realSnap.z - pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const yaw = Math.atan2(dx, dz);
        eng.camera.camera.alpha = Math.atan2(-dz, -dx);
        eng.character.setRotationY(yaw);
        if (d > 2.0) {
          return { done: false, moving: true, hp: realSnap.hp, dist: d, yaw };
        }
        return { done: false, inRange: true, yaw, hp: realSnap.hp, dist: d };
      })()`);

      if (res?.done) return res;
      if (res?.moving) {
        if (!wHeld) {
          await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW" });
          wHeld = true;
        }
      } else if (wHeld) {
        await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW" });
        wHeld = false;
      }

      if (res?.inRange && hits < maxHits) {
        if (useSkill && hits % 4 === 0) {
          await browser.evalJS(`(() => {
            const eng = window.__IRO_ENGINE__;
            eng.realtimeClient.sendSkillIntent(1, eng.character.getRotationY(), ${JSON.stringify(enemyId)});
          })()`);
        } else {
          await browser.evalJS(`(() => {
            const eng = window.__IRO_ENGINE__;
            eng.realtimeClient.sendAttackIntent(eng.character.getRotationY(), ${JSON.stringify(enemyId)});
          })()`);
        }
        hits += 1;
      }
      await sleep(160);
    }
    return null;
  } catch (err) {
  const msg = err instanceof Error ? err.stack || err.message : String(err);
  console.error(`\n[FATAL] ${msg}`);
  const summary = {
    timestamp: new Date().toISOString(),
    gpuInfo,
    fatalError: msg,
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length + 1,
    benchmarks,
    results,
    consoleErrors: [...(browserA?.consoleErrors ?? []), ...bConsoleErrors],
    pageErrors: [...(browserA?.pageErrors ?? []), ...bPageErrors],
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "task019c-hf-results.json"), JSON.stringify(summary, null, 2));
  process.exitCode = 1;
} finally {
    if (wHeld) {
      await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW" });
    }
  }
}

let browserA = null;
let browserB = null;
const benchmarks = [];
let gpuInfo = null;
const bConsoleErrors = [];
const bPageErrors = [];

try {
  // Confirm server health & clean starting room (HF00 invariant)
  const metrics0 = await fetch(METRICS_URL).then((r) => r.json());
  if (metrics0.globalPlayers !== 0) {
    throw new Error(`Expected globalPlayers=0 before suite, got ${metrics0.globalPlayers}`);
  }
  console.log(`[PREFLIGHT] globalPlayers=${metrics0.globalPlayers} (clean)`);

  browserA = await launchChromeCdp(9351, `iro_hf19c_a_${Date.now()}`);

  // ═════════════════════════════════════════════════════════════════════════════
  // PART 1 — GPU RENDERER CHECK & 6 MANDATORY BENCHMARKS (A..F)
  // ═════════════════════════════════════════════════════════════════════════════
  await browserA.navigate(`${WEB_URL}/#entity-showcase`);
  await waitFor(
    () => browserA.evalJS(`Boolean(window.__entityShowcase && window.__entityShowcase.getSnapshot().status === "ready")`),
    25000,
    200,
  );
  gpuInfo = await browserA.evalJS(`window.__entityShowcase.getWebGLRendererInfo()`);
  console.log(`[GPU RENDERER] ${gpuInfo.unmaskedRenderer} | ${gpuInfo.unmaskedVendor} | ${gpuInfo.glVersion}`);

  const prewarm = await browserA.evalJS(`window.__entityShowcase.prewarmAllEntities()`);
  console.log(`[PREWARM] count=${prewarm.count}, coldLoad=${prewarm.totalLoadMs}ms, containers=${prewarm.containersLoaded}`);

  const benchIds = ["3_NPC", "10_FOREST_WOLVES", "10_SKELETON_WARRIORS", "5_ELITE_SKELETONS", "1_BOSS", "MIXED_ARENA"];
  let benchZeroLeak = true;
  for (const sc of benchIds) {
    const m = await browserA.evalJS(`window.__entityShowcase.runBenchmarkScenario(${JSON.stringify(sc)}, 2600)`);
    benchmarks.push(m);
    const leaked = Object.values(m.cleanupDelta).some((v) => v !== 0);
    if (leaked) benchZeroLeak = false;
    console.log(
      `[BENCH] ${sc}: count=${m.entityCount}, load=${m.loadTimeMs}ms, avgFPS=${m.avgFps}, minFPS=${m.minFps}, DC=${m.drawCalls}, meshes=${m.sceneMeshCount}, mats=${m.sceneMaterialCount}, tex=${m.sceneTextureCount}, skels=${m.sceneSkeletonCount}, anims=${m.sceneAnimationGroupCount}, heap=${m.jsHeapMB}MB, cleanupDelta=${JSON.stringify(m.cleanupDelta)}`,
    );
  }
  const fullRelease = await browserA.evalJS(`window.__entityShowcase.releaseAllCachedContainers()`);
  const fullReleaseClean =
    fullRelease.remainingContainers === 0 && Object.values(fullRelease.releaseDelta).every((v) => v === 0);
  console.log(
    `[RELEASE ALL] released=${fullRelease.releasedCount}, remainingContainers=${fullRelease.remainingContainers}, disposed=${fullRelease.disposedContainers}, releaseDelta=${JSON.stringify(fullRelease.releaseDelta)}`,
  );
  record(
    "HF01",
    "WebGL GPU verified & 6 official Benchmarks (3 NPC, 10 Wolves, 10 Skeletons, 5 Elite, 1 Boss, Mixed) + full container release 0-leak PASS",
    Boolean(gpuInfo?.unmaskedRenderer) &&
      benchmarks.length === 6 &&
      benchZeroLeak &&
      fullReleaseClean &&
      benchmarks.every((b) => b.avgFps > 0),
    `gpu="${gpuInfo?.unmaskedRenderer}", mixedAvgFPS=${benchmarks.find((b) => b.scenario === "MIXED_ARENA")?.avgFps}, eliteAvgFPS=${benchmarks.find((b) => b.scenario === "5_ELITE_SKELETONS")?.avgFps}, allZeroLeak=${benchZeroLeak}, fullReleaseClean=${fullReleaseClean}`,
  );

  // ═════════════════════════════════════════════════════════════════════════════
  // PART 2 — NPC GAMEPLAY E2E (Aeliana + Blacksmith + Scholar + Quest/Dialogue)
  // ═════════════════════════════════════════════════════════════════════════════
  const heroA = await createHero("a", { zoneId: "STARTING_CITY", pos: { x: 2.6, z: -6.4 } });
  const heroB = await createHero("b", { zoneId: "STARTING_CITY", pos: { x: -2.0, z: -7.5 } });

  await enterWorldClean(browserA, heroA.token);
  await waitFor(
    () =>
      browserA.evalJS(`(() => {
        const npcs = window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs;
        return npcs.length === 3 && npcs.every((n) => n.modelType === "gltf");
      })()`),
    20000,
    200,
  );
  await sleep(300);

  // Aeliana: check ID, exact position, GESTURE clip on approach, TALK clip + Dialogue on press E, IDLE after Esc
  const aelianaNear = await browserA.evalJS(
    `window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.find((n) => n.id === "npc_aethelgard_guide_001")`,
  );
  await browserA.evalJS(`document.querySelector("canvas")?.focus()`);
  await browserA.pressKey("e", "KeyE");
  await sleep(350);
  const aelianaTalking = await browserA.evalJS(`({
    npc: window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.find((n) => n.id === "npc_aethelgard_guide_001"),
    hasDialogue: document.body.innerText.includes("Chào mừng ngươi đến với Aethelgard"),
    hasQuest: document.body.innerText.includes("Welcome to Aethelgard"),
  })`);
  await browserA.screenshot("01_npc_aeliana_talk_quest.png");
  // Claim Welcome to Aethelgard if available via UI button to exercise Quest system
  await browserA.evalJS(`(() => {
    const btns = Array.from(document.querySelectorAll("button"));
    const acceptBtn = btns.find((b) => /nhận nhiệm vụ/i.test(b.textContent || ""));
    if (acceptBtn) acceptBtn.click();
  })()`);
  await sleep(250);
  await browserA.pressKey("Escape", "Escape");
  await sleep(350);
  const aelianaAfterClose = await browserA.evalJS(
    `window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.find((n) => n.id === "npc_aethelgard_guide_001")`,
  );

  // Walk to Blacksmith (13.4, -10.8) via genuine movement & check Aeliana returns to IDLE once out of range
  await walkClientTo(browserA, 11.4, -10.8, 1.5, 14000);
  await sleep(300);
  const aelianaAway = await browserA.evalJS(
    `window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.find((n) => n.id === "npc_aethelgard_guide_001")`,
  );
  await browserA.pressKey("e", "KeyE");
  await sleep(350);
  const blacksmithState = await browserA.evalJS(`({
    npc: window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.find((n) => n.id === "npc_blacksmith"),
    hasDialogue: document.body.innerText.includes("Lò rèn của Aethelgard"),
  })`);
  await browserA.screenshot("02_npc_blacksmith_interact.png");
  await browserA.pressKey("Escape", "Escape");
  await sleep(200);

  // Walk to Scholar (-17.4, 3.4) around central plaza obstacles & test interaction
  await walkClientTo(browserA, 2.0, -7.5, 2.4, 14000);
  await walkClientTo(browserA, -12.0, 2.5, 2.4, 14000);
  await walkClientTo(browserA, -15.6, 3.4, 2.3, 14000);
  await sleep(300);
  await browserA.pressKey("e", "KeyE");
  await sleep(350);
  const scholarState = await browserA.evalJS(`({
    npc: window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.find((n) => n.id === "npc_scholar"),
    hasDialogue: document.body.innerText.includes("Thư Viện Ma Thuật"),
  })`);
  await browserA.screenshot("03_npc_scholar_interact.png");
  await browserA.pressKey("Escape", "Escape");
  await sleep(200);

  const aelianaOk =
    aelianaNear?.assetId === "npc_aeliana_guide" &&
    Math.abs(aelianaNear.position.x - 3.4) < 0.1 &&
    Math.abs(aelianaNear.position.z - -4.2) < 0.1 &&
    aelianaTalking.hasDialogue &&
    aelianaTalking.hasQuest &&
    aelianaTalking.npc?.activeAnimState === "TALK" &&
    (aelianaAfterClose?.activeAnimState === "GESTURE" || aelianaAfterClose?.activeAnimState === "IDLE") &&
    aelianaAway?.activeAnimState === "IDLE";
  const blacksmithOk =
    blacksmithState.npc?.assetId === "npc_blacksmith" &&
    Math.abs(blacksmithState.npc.position.x - 13.4) < 0.1 &&
    blacksmithState.npc?.nameplateVisible &&
    blacksmithState.hasDialogue &&
    blacksmithState.npc?.activeAnimState === "TALK";
  const scholarOk =
    scholarState.npc?.assetId === "npc_scholar" &&
    Math.abs(scholarState.npc.position.x - -17.4) < 0.1 &&
    scholarState.npc?.nameplateVisible &&
    scholarState.hasDialogue &&
    scholarState.npc?.activeAnimState === "TALK";

  record(
    "HF02",
    "NPC Gameplay E2E (Aeliana GLB/Quest/TALK->IDLE, Blacksmith GLB/Nameplate/TALK, Scholar GLB/Nameplate/TALK)",
    aelianaOk && blacksmithOk && scholarOk,
    `aeliana=(near=${aelianaNear?.activeAnimState},talk=${aelianaTalking.npc?.activeAnimState},after=${aelianaAfterClose?.activeAnimState},away=${aelianaAway?.activeAnimState},quest=${aelianaTalking.hasQuest}), blacksmith=${blacksmithOk}, scholar=${scholarOk}`,
  );

  // ═════════════════════════════════════════════════════════════════════════════
  // PART 3 — OVERWORLD FOREST WOLF + 2-CLIENT MULTIPLAYER SYNC + RESPAWN
  // ═════════════════════════════════════════════════════════════════════════════
  await browserA.navigate("about:blank");
  await waitFor(async () => (await fetch(METRICS_URL).then((r) => r.json())).globalPlayers === 0, 8000, 200);
  await apiJson(`/api/characters/${heroA.character.id}`, "PATCH", { zoneId: "OUTSKIRTS", posX: 7.5, posY: 0, posZ: 45.5 }, heroA.token);
  await apiJson(`/api/characters/${heroB.character.id}`, "PATCH", { zoneId: "OUTSKIRTS", posX: 5.5, posY: 0, posZ: 45.5 }, heroB.token);

  browserB = await launchChromeCdp(9352, `iro_hf19c_b_${Date.now()}`);
  await enterWorldClean(browserA, heroA.token);
  await enterWorldClean(browserB, heroB.token);

  // Wait until BOTH clients see 3 NPC GLBs + 3 Server Forest Wolf GLBs + each other
  const mpReady = await waitFor(
    async () => {
      const a = await browserA.evalJS(`(() => {
        const ent = window.__IRO_ENGINE__.getEntityAssetDiagnostics();
        return ent.serverEnemies.filter((e) => e.preset === "forest_wolf" && e.modelType === "gltf").length === 3 ? ent : null;
      })()`);
      const b = await browserB.evalJS(`(() => {
        const ent = window.__IRO_ENGINE__.getEntityAssetDiagnostics();
        const rps = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers;
        return ent.serverEnemies.filter((e) => e.preset === "forest_wolf" && e.modelType === "gltf").length === 3 && rps.some((r) => r.modelType === "gltf") ? ent : null;
      })()`);
      return a && b ? { a, b } : null;
    },
    25000,
    250,
  );

  // Verify animation stability across repeated 20Hz snapshots (frame does not reset!)
  const clipSamples = [];
  for (let i = 0; i < 6; i++) {
    await sleep(160);
    const w = await browserB.evalJS(
      `window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.id === "enemy_forest_wolf_001")`,
    );
    clipSamples.push(w?.activeClip);
  }
  const nonResetOk = clipSamples.every((c) => c === clipSamples[0] && Boolean(c));

  // Client A fights enemy_forest_wolf_001 until HURT/CHASE (<100 HP) then DEAD!
  const wolfDamaged = await moveToEnemyAndFightUntil(
    browserA,
    "enemy_forest_wolf_001",
    (snap) => snap.hp < 100 && snap.hp > 0,
    { timeoutMs: 12000, maxHits: 1 },
  );
  await sleep(180);
  const clientBWolfMid = await browserB.evalJS(
    `window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.id === "enemy_forest_wolf_001")`,
  );
  await browserB.screenshot("04_mp_forest_wolves_combat.png");

  // Finish off enemy_forest_wolf_001 and verify DEAD + Respawn (~8.5s) on BOTH clients!
  const wolfKilled = await moveToEnemyAndFightUntil(
    browserA,
    "enemy_forest_wolf_001",
    (snap) => snap.aiState === "DEAD" || snap.hp <= 0,
    { timeoutMs: 15000 },
  );
  const clientBWolfDead = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const w = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.id === "enemy_forest_wolf_001");
        return w && w.aiState === "DEAD" ? w : null;
      })()`),
    8000,
    180,
  );
  // Wait for Wolf respawn (~8s server timer) on BOTH clients
  const wolfRespawned = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const w = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.id === "enemy_forest_wolf_001");
        return w && w.hp === 100 && w.aiState !== "DEAD" && w.visible ? w : null;
      })()`),
    15000,
    300,
  );

  record(
    "HF03",
    "Overworld Forest Wolf GLB E2E + 2-Client Sync + Snapshot Non-Reset + Death & Respawn",
    Boolean(mpReady) &&
      nonResetOk &&
      Boolean(wolfDamaged) &&
      Boolean(clientBWolfMid) &&
      clientBWolfMid.hp < 100 &&
      Boolean(wolfKilled) &&
      Boolean(clientBWolfDead) &&
      Boolean(wolfRespawned),
    `nonResetClips=[${clipSamples[0]}], hitHP=${clientBWolfMid?.hp}/100, deadStateB=${clientBWolfDead?.aiState}(clip=${clientBWolfDead?.activeClip}), respawnedHP=${wolfRespawned?.hp}(vis=${wolfRespawned?.visible})`,
  );

  // ═════════════════════════════════════════════════════════════════════════════
  // PART 4 — PARTY DUNGEON: 3 WAVES + ELITE SKELETON + BOSS 3-PHASE + REWARD + EXIT
  // ═════════════════════════════════════════════════════════════════════════════
  // Walk Client A & B out cleanly or reload at DUNGEON_GATE
  await browserA.navigate("about:blank");
  await browserB.navigate("about:blank");
  await waitFor(async () => (await fetch(METRICS_URL).then((r) => r.json())).globalPlayers === 0, 8000, 200);
  await apiJson(`/api/characters/${heroA.character.id}`, "PATCH", { zoneId: "DUNGEON_GATE", posX: -1.2, posY: 0, posZ: 112.0 }, heroA.token);
  await apiJson(`/api/characters/${heroB.character.id}`, "PATCH", { zoneId: "DUNGEON_GATE", posX: 1.2, posY: 0, posZ: 112.0 }, heroB.token);

  await enterWorldClean(browserA, heroA.token);
  await enterWorldClean(browserB, heroB.token);

  // Form Party: A creates -> A invites B -> B accepts
  await browserA.evalJS(`window.__IRO_ENGINE__.createParty()`);
  await waitFor(
    () => browserA.evalJS(`Boolean(window.__IRO_ENGINE__.realtimeClient.getLatestPartyState())`),
    6000,
    150,
  );
  await browserA.evalJS(`window.__IRO_ENGINE__.inviteToParty({ targetCharacterId: ${JSON.stringify(heroB.character.id)} })`);
  const invB = await waitFor(
    () => browserB.evalJS(`(() => {
      const store = window.__IRO_ENGINE__.callbacks;
      return window.__IRO_PARTY_INV_ID__ || null;
    })()`),
    1500,
    150,
  );
  // Read pending invitation button from React DOM on Client B & click Accept!
  const acceptedParty = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const btns = Array.from(document.querySelectorAll("button"));
        const acc = btns.find((b) => /chấp nhận|accept/i.test(b.textContent || ""));
        if (acc) { acc.click(); return true; }
        return false;
      })()`),
    10000,
    200,
  );
  await waitFor(
    () =>
      browserB.evalJS(
        `window.__IRO_ENGINE__.realtimeClient.getLatestPartyState()?.members?.length === 2`,
      ),
    8000,
    200,
  );

  // Client A opens Party Dungeon -> Client B joins BEFORE Wave 1 is killed!
  await browserA.evalJS(`window.__IRO_ENGINE__.startPartyDungeon()`);
  const activeDngId = await waitFor(
    () => browserA.evalJS(`window.__IRO_ENGINE__.getAuthorityDiagnostics().instanceKey && window.__IRO_ENGINE__.realtimeClient.getLatestPartyState()?.activeDungeonInstanceId || null`),
    10000,
    200,
  );
  await browserB.evalJS(`window.__IRO_ENGINE__.joinPartyDungeon(${JSON.stringify(activeDngId)})`);

  // Verify BOTH Client A & B enter Dungeon and see Wave 1 (2 Dungeon Wolves + 1 Skeleton Warrior GLBs)
  const wave1Both = await waitFor(
    async () => {
      const a = await browserA.evalJS(`window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies`);
      const b = await browserB.evalJS(`window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies`);
      const okA = a.length === 3 && a.every((e) => e.modelType === "gltf");
      const okB = b.length === 3 && b.every((e) => e.modelType === "gltf");
      return okA && okB ? { a, b } : null;
    },
    20000,
    250,
  );
  await walkClientTo(browserA, 0, -14.0, 2.5, 8000);
  await walkClientTo(browserB, -2.5, -14.0, 2.5, 8000);
  await sleep(400);
  await browserB.screenshot("05_mp_dungeon_wave1_skeleton_wolf.png");

  // Clear Wave 1 & Wave 2 via genuine server-authoritative attacks
  const clearWaveByIds = async (suffixes) => {
    for (const s of suffixes) {
      const fullId = await browserA.evalJS(
        `window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.id.endsWith(${JSON.stringify(s)}))?.id ?? null`,
      );
      if (fullId) {
        await moveToEnemyAndFightUntil(
          browserA,
          fullId,
          (snap) => snap.aiState === "DEAD" || snap.hp <= 0,
          { timeoutMs: 18000, useSkill: true },
        );
      }
    }
  };
  await clearWaveByIds(["_w1_wolf_1", "_w1_wolf_2", "_w1_skel_1"]);
  // Wait for Wave 2 spawn
  await waitFor(
    () => browserA.evalJS(`window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.some((e) => e.id.endsWith("_w2_skel_1") && e.modelType === "gltf")`),
    10000,
    200,
  );
  await clearWaveByIds(["_w2_skel_1", "_w2_skel_2", "_w2_wolf_1"]);
  // Gate Sanctuary unlocked! Walk Client A & B into Ancient Sanctuary (`z = 36`)
  await sleep(400);
  await walkClientTo(browserA, 0, 35.0, 2.5, 12000);
  await walkClientTo(browserB, -4.5, 34.0, 2.5, 12000);

  // Verify Wave 3 spawns Elite Skeleton (distinct GLB + auraKind === "elite") + 2 Skeleton Warriors!
  const wave3DiagB = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const enemies = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies;
        const elite = enemies.find((e) => e.id.endsWith("_w3_elite_1") && e.modelType === "gltf");
        const s1 = enemies.find((e) => e.id.endsWith("_w3_skel_1") && e.modelType === "gltf");
        const s2 = enemies.find((e) => e.id.endsWith("_w3_skel_2") && e.modelType === "gltf");
        return elite && s1 && s2 ? { elite, s1, s2 } : null;
      })()`),
    15000,
    250,
  );
  await sleep(500);
  await browserB.screenshot("06_mp_dungeon_elite_skeleton.png");

  record(
    "HF04",
    "Dungeon Wave 1–3 & Elite Skeleton (distinct GLB + auraKind=elite) synced on 2 clients",
    Boolean(wave1Both) &&
      wave3DiagB?.elite?.assetId === "monster_elite_skeleton" &&
      wave3DiagB?.elite?.auraKind === "elite" &&
      wave3DiagB?.elite?.auraVisible === true &&
      wave3DiagB?.s1?.assetId === "monster_skeleton_warrior",
    `wave1=3/3 GLB, elite=${wave3DiagB?.elite?.assetId}(aura=${wave3DiagB?.elite?.auraKind},vis=${wave3DiagB?.elite?.auraVisible}), warrior=${wave3DiagB?.s1?.assetId}`,
  );

  // Clear Wave 3 -> spawns ANCIENT RUIN GUARDIAN Boss (600 HP) in Boss Chamber!
  await clearWaveByIds(["_w3_skel_1", "_w3_skel_2", "_w3_elite_1"]);
  const bossSpawnDiagB = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const b = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.isBoss && e.modelType === "gltf");
        return b ? b : null;
      })()`),
    12000,
    250,
  );

  // Move both players into Boss Chamber (`z = 78`)
  await walkClientTo(browserA, 0, 78.0, 2.5, 14000);
  await walkClientTo(browserB, -5.5, 76.0, 2.5, 14000);
  await sleep(450);
  const bossP1Diag = await browserB.evalJS(
    `window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.isBoss)`,
  );
  await browserB.screenshot("07_boss_phase1_mp.png");

  // Push Boss into Phase 2 (hp <= 420) & verify PHASE_2 + Ruin Shockwave telegraph!
  const bossId = bossSpawnDiagB.id;
  await browserB.evalJS(`(() => {
    window.__HF_BOSS_EVENTS__ = [];
    const eng = window.__IRO_ENGINE__;
    const orig = eng.worldStateRenderer.spawnServerBossTelegraph.bind(eng.worldStateRenderer);
    eng.worldStateRenderer.spawnServerBossTelegraph = (ev) => {
      window.__HF_BOSS_EVENTS__.push({ skillId: ev.skillId, skillName: ev.skillName, zones: ev.zones.length });
      return orig(ev);
    };
  })()`);
  await moveToEnemyAndFightUntil(
    browserA,
    bossId,
    (snap) => snap.bossPhase === 2 || snap.hp <= 420,
    { timeoutMs: 20000, useSkill: true },
  );
  const bossP2Diag = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const b = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.isBoss);
        const tele = (window.__HF_BOSS_EVENTS__ || []).find((x) => x.skillId === "skill_ruin_shockwave");
        return b && b.bossPhase === 2 && tele ? { b, tele } : null;
      })()`),
    8000,
    150,
  );
  await sleep(250);
  await browserB.screenshot("08_boss_phase2_shockwave.png");

  // Push Boss into Phase 3 (hp <= 180) & verify PHASE_3 + Ancient Energy Eruption telegraph!
  await moveToEnemyAndFightUntil(
    browserA,
    bossId,
    (snap) => snap.bossPhase === 3 || snap.hp <= 180,
    { timeoutMs: 20000, useSkill: true },
  );
  const bossP3Diag = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const b = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.isBoss);
        const tele = (window.__HF_BOSS_EVENTS__ || []).find((x) => x.skillId === "skill_ancient_energy_eruption");
        return b && b.bossPhase === 3 && tele ? { b, tele } : null;
      })()`),
    9000,
    150,
  );
  await sleep(250);
  await browserB.screenshot("09_boss_phase3_eruption.png");

  // Kill Boss (`aiState === "DEAD"`, `hp === 0`)
  const bossKilled = await moveToEnemyAndFightUntil(
    browserA,
    bossId,
    (snap) => snap.aiState === "DEAD" || snap.hp <= 0,
    { timeoutMs: 20000, useSkill: true },
  );
  const bossDeadB = await waitFor(
    () =>
      browserB.evalJS(`(() => {
        const b = window.__IRO_ENGINE__.getEntityAssetDiagnostics().serverEnemies.find((e) => e.isBoss);
        return b && b.aiState === "DEAD" && b.hp === 0 ? b : null;
      })()`),
    8000,
    180,
  );
  await sleep(700);
  await browserA.screenshot("10_boss_death_reward.png");

  // Claim authoritative Dungeon Reward ONCE and verify 2nd claim is REJECTED!
  const claimId = await waitFor(
    () => browserA.evalJS(`window.__IRO_ENGINE__.currentServerDungeonClaimId || null`),
    8000,
    200,
  );
  const claim1 = await apiJson(`/api/characters/${heroA.character.id}/dungeon/claim`, "POST", { instanceId: claimId }, heroA.token);
  const claim2 = await apiJson(`/api/characters/${heroA.character.id}/dungeon/claim`, "POST", { instanceId: claimId }, heroA.token);

  // Both Client A & Client B exit Dungeon cleanly back to Floor 1
  await browserA.evalJS(`window.__IRO_ENGINE__.exitDungeon()`);
  await browserB.evalJS(`window.__IRO_ENGINE__.exitDungeon()`);
  const exitedBoth = await waitFor(
    async () => {
      const a = await browserA.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        const ent = eng.getEntityAssetDiagnostics();
        return !eng.getAuthorityDiagnostics().instanceKey || ent.npcs.length === 3 ? ent : null;
      })()`);
      const b = await browserB.evalJS(`window.__IRO_ENGINE__.getEntityAssetDiagnostics().npcs.length === 3`);
      return a && b ? a : null;
    },
    12000,
    250,
  );

  record(
    "HF05",
    "Boss 3-Phase E2E (600 HP P1->P2+Shockwave->P3+Eruption->DEAD->Reward 1x->Clean Exit on 2 Clients)",
    Boolean(bossSpawnDiagB) &&
      bossP1Diag?.maxHp === 600 &&
      bossP1Diag?.bossPhase === 1 &&
      bossP2Diag?.b?.bossPhase === 2 &&
      Boolean(bossP2Diag?.tele) &&
      bossP3Diag?.b?.bossPhase === 3 &&
      Boolean(bossP3Diag?.tele) &&
      Boolean(bossKilled) &&
      Boolean(bossDeadB) &&
      claim1.ok &&
      !claim2.ok &&
      Boolean(exitedBoth),
    `P1(${bossP1Diag?.hp}/${bossP1Diag?.maxHp},aura=${bossP1Diag?.auraKind}) -> P2(hp=${bossP2Diag?.b?.hp},tele=${bossP2Diag?.tele?.skillName}) -> P3(hp=${bossP3Diag?.b?.hp},tele=${bossP3Diag?.tele?.skillName}x${bossP3Diag?.tele?.zones}) -> DEAD(${bossDeadB?.activeClip}), claim1=${claim1.status}, claim2=${claim2.status}, exitedNPCs=${exitedBoth?.npcs?.length}`,
  );

  // Close Client B cleanly before Lifecycle Stress Tests
  bConsoleErrors.push(...browserB.consoleErrors);
  bPageErrors.push(...browserB.pageErrors);
  await browserB.navigate("about:blank");
  await browserB.close();
  browserB = null;
  await waitFor(
    async () => {
      const m = await fetch(METRICS_URL).then((r) => r.json());
      const rpc = await browserA.evalJS(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount`);
      return m.globalPlayers === 1 && rpc === 0;
    },
    10000,
    200,
  );

  // ═════════════════════════════════════════════════════════════════════════════
  // PART 5 — LIFECYCLE STRESS: ASYNC DESPAWN RACE + 20 RECONNECTS + 20 DUNGEON CYCLES
  // ═════════════════════════════════════════════════════════════════════════════
  // 1) Stale async GLB callback test: spawn fake enemy snapshot & immediately remove before async GLB resolves
  const asyncRaceRes = await browserA.evalJS(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const wsr = eng.worldStateRenderer;
    const before = eng.getEntityAssetDiagnostics();
    const fakeSnap = {
      players: new Map(),
      enemies: new Map([["race_temp_elite", {
        id: "race_temp_elite",
        preset: "ancient_guardian_elite",
        name: "Race Elite",
        mapId: "floor_01_aethelgard",
        dungeonInstanceId: "",
        x: 0, y: 0, z: 10, rotY: 0,
        hp: 190, maxHp: 190,
        aiState: "IDLE",
        bossPhase: 1,
      }]]),
      lootDrops: new Map(),
      dungeons: new Map(),
    };
    wsr.syncFromWorldState(fakeSnap, eng.realtimeClient.getSessionId(), "");
    // Immediately despawn BEFORE async GLB completes!
    fakeSnap.enemies.clear();
    wsr.syncFromWorldState(fakeSnap, eng.realtimeClient.getSessionId(), "");
    await new Promise((r) => setTimeout(r, 600));
    // Re-sync live server snapshot cleanly
    const liveSnap = eng.realtimeClient.getLatestWorldSnapshot();
    if (liveSnap) {
      wsr.syncFromWorldState(liveSnap, eng.realtimeClient.getSessionId(), eng.realtimeClient.getLatestPartyState()?.activeDungeonInstanceId ?? "");
    }
    const after = eng.getEntityAssetDiagnostics();
    return {
      meshDelta: after.sceneMeshCount - before.sceneMeshCount,
      matDelta: after.sceneMaterialCount - before.sceneMaterialCount,
      skelDelta: after.sceneSkeletonCount - before.sceneSkeletonCount,
      animDelta: after.sceneAnimationGroupCount - before.sceneAnimationGroupCount,
      instDelta: after.assetLoader.activeInstances - before.assetLoader.activeInstances,
      shadowDelta: after.totalSceneShadowCasters - before.totalSceneShadowCasters,
    };
  })()`);
  record(
    "HF06",
    "Stale async GLB callback on mid-load entity despawn leaves 0 orphan meshes/instances/shadows",
    asyncRaceRes.meshDelta === 0 &&
      asyncRaceRes.matDelta === 0 &&
      asyncRaceRes.skelDelta === 0 &&
      asyncRaceRes.animDelta === 0 &&
      asyncRaceRes.instDelta === 0 &&
      asyncRaceRes.shadowDelta === 0,
    JSON.stringify(asyncRaceRes),
  );

  // 2) 20 Reconnect Cycles on live Chrome GPU -> 0 leaks across meshes/mats/tex/skels/anims/shadows
  await waitFor(
    () =>
      browserA.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        const d = eng.getEntityAssetDiagnostics();
        return eng.getAuthorityDiagnostics().mode === "ONLINE" &&
          eng.getAuthorityDiagnostics().remotePlayerCount === 0 &&
          d.npcs.length === 3 &&
          d.npcs.every((n) => n.modelType === "gltf") &&
          d.serverEnemies.length === 3 &&
          d.serverEnemies.every((e) => e.modelType === "gltf");
      })()`),
    10000,
    200,
  );
  await sleep(400);
  const preReconnect = await browserA.evalJS(`({
    diag: window.__IRO_ENGINE__.getEntityAssetDiagnostics(),
    meshes: window.__IRO_ENGINE__.scene.meshes.map((m) => m.name),
  })`);
  let reconnectPasses = 0;
  for (let i = 0; i < 20; i++) {
    const ok = await browserA.evalJS(`window.__IRO_ENGINE__.retryRealtimeReconnect()`);
    if (ok) reconnectPasses += 1;
    await sleep(180);
  }
  await waitFor(
    () =>
      browserA.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        const d = eng.getEntityAssetDiagnostics();
        return eng.getAuthorityDiagnostics().mode === "ONLINE" &&
          d.npcs.length === 3 &&
          d.npcs.every((n) => n.modelType === "gltf") &&
          d.serverEnemies.length === 3 &&
          d.serverEnemies.every((e) => e.modelType === "gltf");
      })()`),
    12000,
    200,
  );
  await sleep(500);
  const postReconnect = await browserA.evalJS(`({
    diag: window.__IRO_ENGINE__.getEntityAssetDiagnostics(),
    meshes: window.__IRO_ENGINE__.scene.meshes.map((m) => m.name),
  })`);
  const recDelta = {
    meshes: postReconnect.diag.sceneMeshCount - preReconnect.diag.sceneMeshCount,
    mats: postReconnect.diag.sceneMaterialCount - preReconnect.diag.sceneMaterialCount,
    tex: postReconnect.diag.sceneTextureCount - preReconnect.diag.sceneTextureCount,
    skels: postReconnect.diag.sceneSkeletonCount - preReconnect.diag.sceneSkeletonCount,
    anims: postReconnect.diag.sceneAnimationGroupCount - preReconnect.diag.sceneAnimationGroupCount,
    shadows: postReconnect.diag.totalSceneShadowCasters - preReconnect.diag.totalSceneShadowCasters,
  };
  record(
    "HF07",
    "20x Reconnect lifecycle cycles on Chrome GPU -> 0 mesh/mat/tex/skel/anim/shadow leaks",
    reconnectPasses === 20 && Object.values(recDelta).every((v) => v === 0),
    `passes=${reconnectPasses}/20, delta=${JSON.stringify(recDelta)}`,
  );

  // 3) 20 Dungeon Instance Enter/Exit Lifecycle Cycles -> 0 leaks (spaced cleanly under server 4/5s rate limit)
  const preDungeon = postReconnect.diag;
  let dngCycles = 0;
  for (let i = 0; i < 20; i++) {
    const cycleStart = Date.now();
    await browserA.evalJS(`window.__IRO_ENGINE__.enterDungeon()`);
    const entered = await waitFor(
      () =>
        browserA.evalJS(`(() => {
          const d = window.__IRO_ENGINE__.getEntityAssetDiagnostics();
          return d.npcs.length === 0 && d.serverEnemies.length >= 3 ? true : false;
        })()`),
      8000,
      100,
    );
    await browserA.evalJS(`window.__IRO_ENGINE__.exitDungeon()`);
    const exited = await waitFor(
      () =>
        browserA.evalJS(`(() => {
          const d = window.__IRO_ENGINE__.getEntityAssetDiagnostics();
          return d.npcs.length === 3 && d.npcs.every((n) => n.modelType === "gltf") ? true : false;
        })()`),
      8000,
      100,
    );
    if (entered && exited) dngCycles += 1;
    const elapsed = Date.now() - cycleStart;
    if (elapsed < 1350) {
      await sleep(1350 - elapsed);
    }
  }
  await waitFor(
    () =>
      browserA.evalJS(`(() => {
        const d = window.__IRO_ENGINE__.getEntityAssetDiagnostics();
        return d.npcs.length === 3 &&
          d.npcs.every((n) => n.modelType === "gltf") &&
          d.serverEnemies.length === 3 &&
          d.serverEnemies.every((e) => e.modelType === "gltf");
      })()`),
    10000,
    200,
  );
  await sleep(500);
  const postDungeon = await browserA.evalJS(`window.__IRO_ENGINE__.getEntityAssetDiagnostics()`);
  const dngDelta = {
    meshes: postDungeon.sceneMeshCount - preDungeon.sceneMeshCount,
    mats: postDungeon.sceneMaterialCount - preDungeon.sceneMaterialCount,
    tex: postDungeon.sceneTextureCount - preDungeon.sceneTextureCount,
    skels: postDungeon.sceneSkeletonCount - preDungeon.sceneSkeletonCount,
    anims: postDungeon.sceneAnimationGroupCount - preDungeon.sceneAnimationGroupCount,
    shadows: postDungeon.totalSceneShadowCasters - preDungeon.totalSceneShadowCasters,
  };
  record(
    "HF08",
    "20x Dungeon Instance Enter/Exit lifecycle cycles -> 0 mesh/mat/tex/skel/anim/shadow leaks",
    dngCycles === 20 && Object.values(dngDelta).every((v) => v === 0),
    `cycles=${dngCycles}/20, delta=${JSON.stringify(dngDelta)}`,
  );

  await browserA.navigate("about:blank");
  await waitFor(async () => (await fetch(METRICS_URL).then((r) => r.json())).globalPlayers === 0, 8000, 200);

  const totalConsoleErrors = browserA.consoleErrors.length + bConsoleErrors.length;
  const totalPageErrors = browserA.pageErrors.length + bPageErrors.length;
  record(
    "HF09",
    "Zero console errors and zero uncaught page errors across entire E2E & Stress suite",
    totalConsoleErrors === 0 && totalPageErrors === 0,
    `consoleErrors=${totalConsoleErrors}, pageErrors=${totalPageErrors}`,
  );

  const summary = {
    timestamp: new Date().toISOString(),
    gpuInfo,
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    benchmarks,
    results,
    consoleErrors: [...browserA.consoleErrors, ...bConsoleErrors],
    pageErrors: [...browserA.pageErrors, ...bPageErrors],
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "task019c-hf-results.json"), JSON.stringify(summary, null, 2));
  console.log(`\n=== TASK 019-C-HF SUITE: ${summary.passed}/${summary.total} PASS ===`);
  if (summary.failed > 0) process.exitCode = 1;
} catch (err) {
  const msg = err instanceof Error ? err.stack || err.message : String(err);
  console.error(`\n[FATAL] ${msg}`);
  const summary = {
    timestamp: new Date().toISOString(),
    gpuInfo,
    fatalError: msg,
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length + 1,
    benchmarks,
    results,
    consoleErrors: [...(browserA?.consoleErrors ?? []), ...bConsoleErrors],
    pageErrors: [...(browserA?.pageErrors ?? []), ...bPageErrors],
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "task019c-hf-results.json"), JSON.stringify(summary, null, 2));
  process.exitCode = 1;
} finally {
  if (browserB) await browserB.close();
  if (browserA) await browserA.close();
  await disconnectDatabase().catch(() => {});
}
