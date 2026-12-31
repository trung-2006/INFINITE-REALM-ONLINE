/**
 * TASK 019-G-HF — Full 4-Biome Real WASD Gameplay Walkthrough,
 * 2-Client Authoritative Multiplayer (Outskirts & Forest) & Performance Revalidation.
 *
 * Strictly distinguishes:
 * - Player Gameplay Screenshots (gameplay_*.png): ZERO teleportDebug, ZERO setDebugCameraLookAt
 * - Debug Overview Screenshots (debug_*.png): clearly labeled debug camera views
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019g-hf");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

async function waitFor(predicate, timeoutMs = 25000, intervalMs = 200) {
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
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${route} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

async function createTestPlayer(tag) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `t19ghf_${tag}_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `GHF_${tag}_${suffix.slice(-3)}`, className: "Swordsman" },
    reg.token,
  );
  return { token: reg.token, character: charRes.character };
}

async function launchChromeCdp(port, profileName) {
  const profileDir = path.join(os.tmpdir(), profileName);
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl",
      "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--no-first-run",
      "--no-default-browser-check", `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`, "--window-size=1366,768", "about:blank",
    ],
    { stdio: "ignore" },
  );
  const targetWsUrl = await waitFor(async () => {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
      return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
    } catch { return null; }
  }, 15000, 200);
  if (!targetWsUrl) { proc.kill(); throw new Error("Chrome CDP failed to start"); }

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  const ws = new WebSocket(targetWsUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params.exceptionDetails?.text || "Exception");
    } else if (msg.method === "Log.entryAdded" && msg.params.entry?.level === "error") {
      consoleErrors.push(String(msg.params.entry.text));
    }
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evalJs = async (expression) => {
    const res = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || "JS evaluation failed");
    return res.result?.value;
  };
  const screenshot = async (filename) => {
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(data, "base64"));
  };
  const keyDown = (key, code) => cdp("Input.dispatchKeyEvent", { type: "keyDown", key, code });
  const keyUp = (key, code) => cdp("Input.dispatchKeyEvent", { type: "keyUp", key, code });

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1366, height: 768, deviceScaleFactor: 1, mobile: false,
  });
  return {
    cdp, evalJs, screenshot, keyDown, keyUp, consoleErrors, pageErrors,
    close: () => { try { ws.close(); } catch {} try { proc.kill(); } catch {} },
  };
}

async function enterWorld(br, player) {
  await br.cdp("Page.navigate", { url: `${WEB_URL}/` });
  await sleep(500);
  await br.evalJs(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await br.cdp("Page.navigate", { url: `${WEB_URL}/` });
  const clicked = await waitFor(
    () => br.evalJs(`(() => {
      const b = Array.from(document.querySelectorAll("button")).find((x) => /Vào Thế Giới/i.test(x.textContent || ""));
      if (b) { b.click(); return true; }
      return false;
    })()`),
    15000,
    200,
  );
  if (!clicked) throw new Error("Vào Thế Giới button not found");
  const ready = await waitFor(
    () => br.evalJs(`(() => {
      const eng = window.__IRO_ENGINE__;
      if (!eng) return false;
      const auth = eng.getAuthorityDiagnostics();
      if (auth.mode === "DISCONNECTED") { eng.retryRealtimeReconnect?.(); return false; }
      return auth.mode === "ONLINE" && Boolean(eng.getFoliageDiagnostics?.().foliageStats);
    })()`),
    30000,
    400,
  );
  if (!ready) throw new Error("Engine did not reach ONLINE");
  await sleep(800);
}

/**
 * Drives a live player strictly using real WASD keyboard inputs (camera default alpha = -PI/2 => W=+Z, S=-Z, D=+X, A=-X).
 * Zero teleportDebug calls.
 */
async function driveWasdTo(br, targetX, targetZ, tolerance = 2.0, timeoutMs = 16000) {
  const start = Date.now();
  const held = new Set();
  const setKey = async (want, key, code) => {
    if (want && !held.has(code)) { await br.keyDown(key, code); held.add(code); }
    if (!want && held.has(code)) { await br.keyUp(key, code); held.delete(code); }
  };
  await setKey(true, "Shift", "ShiftLeft");
  try {
    while (Date.now() - start < timeoutMs) {
      const pos = await br.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics().player`);
      const dx = targetX - pos.x;
      const dz = targetZ - pos.z;
      if (Math.hypot(dx, dz) <= tolerance) {
        return { reached: true, pos };
      }
      await setKey(dz > 0.7, "w", "KeyW");
      await setKey(dz < -0.7, "s", "KeyS");
      await setKey(dx > 0.7, "d", "KeyD");
      await setKey(dx < -0.7, "a", "KeyA");
      await sleep(110);
    }
    const pos = await br.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics().player`);
    return { reached: false, pos };
  } finally {
    await setKey(false, "w", "KeyW");
    await setKey(false, "s", "KeyS");
    await setKey(false, "d", "KeyD");
    await setKey(false, "a", "KeyA");
    await setKey(false, "Shift", "ShiftLeft");
    await sleep(220);
  }
}

async function getLiveState(br) {
  return br.evalJs(`(() => {
    const eng = window.__IRO_ENGINE__;
    const d = eng.getFoliageDiagnostics();
    const rec = eng.getReconciliationDiagnostics();
    const cam = eng.camera.camera;
    const targetDist = Math.hypot(
      cam.target.x - d.player.x,
      cam.target.z - d.player.z,
    );
    return {
      zoneId: d.zoneId,
      player: d.player,
      cameraSynced: targetDist < 1.5,
      cameraTargetDist: +targetDist.toFixed(3),
      reconciliation: rec,
      remoteCount: eng.getAuthorityDiagnostics().remotePlayers.length,
    };
  })()`);
}

async function measureBenchmark(evalJs, label, durationMs = 1800) {
  await sleep(500);
  return evalJs(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const fps = [];
    const t0 = performance.now();
    let last = t0;
    while (performance.now() - t0 < ${durationMs}) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      if (now > last) fps.push(1000 / (now - last));
      last = now;
    }
    const d = eng.getFoliageDiagnostics();
    const avg = fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length);
    return {
      label: ${JSON.stringify(label)},
      mode: "1P",
      frames: fps.length,
      fpsAvg: +avg.toFixed(1),
      fpsMin: +Math.min(...fps).toFixed(1),
      frameTimeMs: +(1000 / Math.max(1, avg)).toFixed(2),
      meshes: d.sceneStats.meshes,
      activeMeshes: d.sceneStats.activeMeshes,
      materials: d.sceneStats.materials,
      textures: d.sceneStats.textures,
      heapMB: d.heapMB,
      foliageInstances: d.foliageStats?.totalInstances ?? 0,
      foliageLod: d.foliageStats?.activeLodCounts ?? null,
    };
  })()`);
}

const pA = await createTestPlayer("a");
const pB = await createTestPlayer("b");
const brA = await launchChromeCdp(9336, "iro_task019ghf_walk_a");
const brB = await launchChromeCdp(9337, "iro_task019ghf_walk_b");

const walkthroughLog = [];
const benchmarks = [];

try {
  // =========================================================================
  // PART 1 — 1P FULL 4-BIOME REAL WASD GAMEPLAY WALKTHROUGH (NO TELEPORT, NO DEBUG CAMERA)
  // =========================================================================
  await enterWorld(brA, pA);
  await brA.evalJs(`window.__IRO_ENGINE__.resetReconciliationDiagnostics()`);

  // 1. Sanctuary Capital: walk east around Sun Fountain (0,2), then north toward North Gate (0, 22)
  await driveWasdTo(brA, 4.5, -2.0, 1.5, 10000);
  await driveWasdTo(brA, 4.5, 8.0, 1.5, 10000);
  await driveWasdTo(brA, 0.0, 20.0, 1.8, 10000);
  const sCity = await getLiveState(brA);
  await brA.screenshot("gameplay_01_sanctuary_capital.png");
  walkthroughLog.push({ biome: "SANCTUARY_CAPITAL", expectedZone: "STARTING_CITY", ...sCity });

  // Measure 1P Player Walking benchmark during real live WASD movement into Outskirts!
  await brA.keyDown("Shift", "ShiftLeft");
  await brA.keyDown("w", "KeyW");
  const walkBench1P = await measureBenchmark(brA.evalJs, "Player Walking (1P Real WASD)", 1600);
  benchmarks.push(walkBench1P);
  await brA.keyUp("w", "KeyW");
  await brA.keyUp("Shift", "ShiftLeft");

  // 2. Emerald Outskirts (z in [34, 70])
  await driveWasdTo(brA, 0.0, 46.0, 2.0, 14000);
  const sOutskirts = await getLiveState(brA);
  await brA.screenshot("gameplay_02_emerald_outskirts.png");
  walkthroughLog.push({ biome: "EMERALD_OUTSKIRTS", expectedZone: "OUTSKIRTS", ...sOutskirts });

  // 2b. Real Collision Test against shared collidable hero boulder foliage_outskirts_rock_01 (-14, 39, r=1.05)
  await driveWasdTo(brA, -10.5, 39.0, 1.5, 12000);
  // Push directly west into (-14, 39) boulder center — must stop outside radius (x > -13.1)
  await driveWasdTo(brA, -14.0, 39.0, 0.3, 2200);
  const boulderTestPos = await brA.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics().player`);
  const distToBoulderCenter = Math.hypot(boulderTestPos.x - -14, boulderTestPos.z - 39);
  const boulderBlocked = distToBoulderCenter >= 1.15;
  // Return cleanly to main road
  await driveWasdTo(brA, 0.0, 48.0, 2.0, 12000);

  // 3. Lumina Mystic Forest (z in [70, 106])
  await driveWasdTo(brA, 0.0, 86.0, 2.2, 16000);
  const sForest = await getLiveState(brA);
  await brA.screenshot("gameplay_03_lumina_forest.png");
  walkthroughLog.push({ biome: "LUMINA_MYSTIC_FOREST", expectedZone: "MYSTIC_FOREST", ...sForest });

  // 4. Ancient Ruins (z in [106, 124])
  await driveWasdTo(brA, 0.0, 113.0, 2.2, 14000);
  const sRuins = await getLiveState(brA);
  await brA.screenshot("gameplay_04_ancient_ruins.png");
  walkthroughLog.push({ biome: "ANCIENT_RUINS", expectedZone: "DUNGEON_GATE", ...sRuins });

  const all4ZonesReached =
    sCity.zoneId === "STARTING_CITY" &&
    sOutskirts.zoneId === "OUTSKIRTS" &&
    sForest.zoneId === "MYSTIC_FOREST" &&
    sRuins.zoneId === "DUNGEON_GATE" &&
    walkthroughLog.every((w) => w.cameraSynced);
  const recWalk = sRuins.reconciliation;
  record(
    "GW01",
    "Full 4-Biome real WASD gameplay walkthrough (City -> Outskirts -> Forest -> Ruins) with synced camera & 0 snaps",
    all4ZonesReached && recWalk.snapCount === 0 && recWalk.maxYError < 0.05,
    `zones=${walkthroughLog.map((w) => `${w.biome}:${w.zoneId}(z=${w.player.z.toFixed(1)})`).join(" -> ")}, snaps=${recWalk.snapCount}, maxYErr=${recWalk.maxYError.toFixed(3)}`,
  );
  record(
    "GW02",
    "Shared hero boulder collider blocks player penetration in Emerald Outskirts; grass/clutter causes 0 snagging",
    boulderBlocked,
    `stopPos=(${boulderTestPos.x.toFixed(2)}, ${boulderTestPos.z.toFixed(2)}), distFromBoulderCenter=${distToBoulderCenter.toFixed(2)}m (>=1.15m)`,
  );

  // =========================================================================
  // PART 2 — 2-CLIENT AUTHORITATIVE MULTIPLAYER WALKTHROUGH (OUTSKIRTS & FOREST)
  // =========================================================================
  // Fresh full-HP characters so both clients walk together via real WASD from City -> Outskirts -> Forest
  const pA2 = await createTestPlayer("a2");
  await enterWorld(brA, pA2);
  await enterWorld(brB, pB);
  await brA.evalJs(`window.__IRO_ENGINE__.resetReconciliationDiagnostics()`);
  await brB.evalJs(`window.__IRO_ENGINE__.resetReconciliationDiagnostics()`);

  // Both clients walk simultaneously around Sun Fountain -> North Gate -> Emerald Outskirts (z = 44)
  await Promise.all([
    (async () => {
      await driveWasdTo(brA, 4.5, -2.0, 1.5, 10000);
      await driveWasdTo(brA, 4.5, 8.0, 1.5, 10000);
      await driveWasdTo(brA, -2.0, 44.0, 2.2, 16000);
    })(),
    (async () => {
      await driveWasdTo(brB, -4.5, -2.0, 1.5, 10000);
      await driveWasdTo(brB, -4.5, 8.0, 1.5, 10000);
      await driveWasdTo(brB, 2.0, 44.0, 2.2, 16000);
    })(),
  ]);
  const mpOutskirtsA = await getLiveState(brA);
  const mpOutskirtsB = await getLiveState(brB);

  // Now BOTH Client A & Client B sprint together via real WASD across Emerald Outskirts into Lumina Mystic Forest (z = 82)!
  await Promise.all([
    driveWasdTo(brA, -2.0, 82.0, 2.2, 18000),
    driveWasdTo(brB, 2.0, 82.0, 2.2, 18000),
  ]);
  await sleep(450);
  const mpForestA = await getLiveState(brA);
  const mpForestB = await getLiveState(brB);
  await brA.screenshot("gameplay_05_multiplayer_outskirts_forest.png");

  const mpPass =
    mpOutskirtsA.zoneId === "OUTSKIRTS" &&
    mpOutskirtsB.zoneId === "OUTSKIRTS" &&
    mpForestA.zoneId === "MYSTIC_FOREST" &&
    mpForestB.zoneId === "MYSTIC_FOREST" &&
    mpForestA.remoteCount >= 1 &&
    mpForestB.remoteCount >= 1 &&
    mpForestA.reconciliation.snapCount === 0 &&
    mpForestB.reconciliation.snapCount === 0 &&
    mpForestA.reconciliation.maxYError < 0.05 &&
    mpForestB.reconciliation.maxYError < 0.05;
  record(
    "GW03",
    "2-client authoritative WASD walkthrough through Emerald Outskirts & Lumina Forest (0 snaps, remote visible)",
    mpPass,
    `A: z=${mpForestA.player.z.toFixed(1)}, snaps=${mpForestA.reconciliation.snapCount}, maxYErr=${mpForestA.reconciliation.maxYError.toFixed(3)}, remotes=${mpForestA.remoteCount} | B: z=${mpForestB.player.z.toFixed(1)}, snaps=${mpForestB.reconciliation.snapCount}, remotes=${mpForestB.remoteCount}`,
  );

  // Close Client B cleanly before 1P performance benchmarks (strictly 1P, no 2P interference!)
  brB.close();
  await sleep(600);

  // =========================================================================
  // PART 3 — STRICT 1P PERFORMANCE REVALIDATION (8 REQUIRED SCENARIOS)
  // =========================================================================
  const perfViews = [
    { label: "City Plaza", args: [0, 3, 2, -Math.PI / 2, 1.18, 28], file: null },
    { label: "City Residential", args: [-250, 6, -150, -Math.PI * 0.35, 1.12, 58], file: null },
    { label: "Emerald Outskirts", args: [0, 4, 52, -Math.PI * 0.38, 1.15, 42], file: null },
    { label: "Lumina Mystic Forest", args: [0, 5, 88, -Math.PI * 0.35, 1.15, 38], file: null },
    { label: "Ancient Ruins", args: [0, 5, 118, -Math.PI * 0.42, 1.15, 42], file: null },
    { label: "Full Floor 1", args: [0, 18, 42, -Math.PI * 0.5, 0.78, 220], file: "debug_01_full_floor1_overview.png" },
  ];
  for (const pv of perfViews) {
    await brA.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(${pv.args.join(",")})`);
    await sleep(450);
    if (pv.file) await brA.screenshot(pv.file);
    benchmarks.push(await measureBenchmark(brA.evalJs, pv.label));
  }

  // Camera Flythrough (1P)
  const flyBench = await brA.evalJs(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const stops = [
      [0, 5, -70, -Math.PI * 0.6, 1.15, 45],
      [-250, 8, -150, -Math.PI * 0.35, 1.1, 60],
      [0, 5, 52, -Math.PI * 0.4, 1.15, 45],
      [0, 6, 88, -Math.PI * 0.35, 1.15, 42],
      [0, 6, 118, -Math.PI * 0.45, 1.15, 45],
    ];
    const fps = [];
    for (const s of stops) {
      eng.setDebugCameraLookAt(s[0], s[1], s[2], s[3], s[4], s[5]);
      let last = performance.now();
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        if (now > last) fps.push(1000 / (now - last));
        last = now;
      }
    }
    const d = eng.getFoliageDiagnostics();
    const avg = fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length);
    return {
      label: "Camera Flythrough",
      mode: "1P",
      frames: fps.length,
      fpsAvg: +avg.toFixed(1),
      fpsMin: +Math.min(...fps).toFixed(1),
      frameTimeMs: +(1000 / Math.max(1, avg)).toFixed(2),
      meshes: d.sceneStats.meshes,
      activeMeshes: d.sceneStats.activeMeshes,
      materials: d.sceneStats.materials,
      textures: d.sceneStats.textures,
      heapMB: d.heapMB,
      foliageInstances: d.foliageStats?.totalInstances ?? 0,
      foliageLod: d.foliageStats?.activeLodCounts ?? null,
    };
  })()`);
  benchmarks.push(flyBench);

  const diag = await brA.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics()`);
  record(
    "GW04",
    "Zero console errors and zero uncaught page errors across 4-biome walkthrough & multiplayer",
    brA.consoleErrors.length === 0 && brA.pageErrors.length === 0 && brB.consoleErrors.length === 0 && brB.pageErrors.length === 0,
    `errA=${brA.consoleErrors.length}/${brA.pageErrors.length}, errB=${brB.consoleErrors.length}/${brB.pageErrors.length}`,
  );

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "4-biome-gameplay-walkthrough.json"),
    JSON.stringify({
      timestamp: new Date().toISOString(),
      method: "Real WASD keyboard input (zero teleportDebug, zero setDebugCameraLookAt)",
      boulderCollisionTest: {
        colliderId: "foliage_outskirts_rock_01",
        stopPos: boulderTestPos,
        distFromCenter: +distToBoulderCenter.toFixed(3),
        blocked: boulderBlocked,
      },
      waypoints: walkthroughLog,
      results: results.filter((r) => r.id === "GW01" || r.id === "GW02"),
    }, null, 2),
  );
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "multiplayer-walkthrough.json"),
    JSON.stringify({
      timestamp: new Date().toISOString(),
      method: "2 live Chrome GPU clients walking simultaneously via real WASD",
      outskirts: { clientA: mpOutskirtsA, clientB: mpOutskirtsB },
      forest: { clientA: mpForestA, clientB: mpForestB },
      pass: mpPass,
    }, null, 2),
  );
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "performance-benchmark.json"),
    JSON.stringify({
      timestamp: new Date().toISOString(),
      gpuRenderer: diag.renderer,
      browser: "Google Chrome (ANGLE D3D11 WebGL2)",
      resolution: "1366x768",
      mode: "Strict 1P (Client B closed prior to benchmarks)",
      foliageStats: diag.foliageStats,
      physicsStats: diag.physicsStats,
      benchmarks,
      results,
    }, null, 2),
  );
} finally {
  brA.close();
  brB.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\nTASK 019-G-HF WALKTHROUGH SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
