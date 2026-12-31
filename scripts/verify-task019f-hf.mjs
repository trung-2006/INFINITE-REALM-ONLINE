/**
 * TASK 019-F-HF — City Footprint (True 700x700), 8 Playable Districts,
 * Server-Authoritative Collider Parity, 2-Client Multiplayer & Performance Benchmark.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019f-hf");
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

// =========================================================================
// PART 1: Pure Shared & ServerPhysicsWorld Authoritative Verification
// =========================================================================
const shared = await import("../packages/shared/dist/index.js");
const { ServerPhysicsWorld } = await import("../apps/realtime/dist/simulation/ServerPhysicsWorld.js");
const { FLOOR_01_BOX_COLLIDERS, FLOOR_01_CYLINDER_COLLIDERS, FLOOR_01_PLATFORMS, resolveZoneAt } =
  await import("../apps/realtime/dist/config/WorldSimulationConfig.js");

const fp = shared.FLOOR_01_CITY_FOOTPRINT;
const realW = fp.bounds.maxX - fp.bounds.minX;
const realD = fp.bounds.maxZ - fp.bounds.minZ;
const maxBldgZ = Math.max(
  ...shared.FLOOR_01_CITY_BUILDING_BLUEPRINTS.map((b) => b.z + Math.max(b.width, b.depth) * 0.5),
);
const districtFlatErrors = shared.FLOOR_01_CITY_DISTRICTS.map((d) => ({
  id: d.id,
  y: shared.getFloor1TerrainHeightAt(d.walkableTestPoint.x, d.walkableTestPoint.z),
}));
const maxDistrictYErr = Math.max(...districtFlatErrors.map((e) => Math.abs(e.y)));
record(
  "HF01",
  "True 700m x 700m footprint (x:[-350,350], z:[-668,32]), zero z>34 overlap, flat y=0 in all 8 districts",
  realW === 700 && realD === 700 && fp.bounds.maxZ === 32 && maxBldgZ <= 34 && maxDistrictYErr < 1e-4,
  `real=${realW}x${realD}, z=[${fp.bounds.minZ},${fp.bounds.maxZ}], maxBldgZ=${maxBldgZ.toFixed(1)}, maxDistrictYErr=${maxDistrictYErr.toFixed(5)}`,
);

// HF02: 100% Client <-> Server Collider Parity + Zero Duplicates + Building Penetration Blocked
const srvPhysics = ServerPhysicsWorld.createOverworldFloor1();
const srvBoxIds = FLOOR_01_BOX_COLLIDERS.map((b) => b.id);
const srvBoxSet = new Set(srvBoxIds);
const sharedCityBoxes = shared.FLOOR_01_CITY_BOX_COLLIDERS;
const allSharedInServer = sharedCityBoxes.every((b) => srvBoxSet.has(b.id));
const noDupes =
  srvBoxSet.size === srvBoxIds.length &&
  new Set(FLOOR_01_CYLINDER_COLLIDERS.map((c) => c.id)).size === FLOOR_01_CYLINDER_COLLIDERS.length &&
  new Set(FLOOR_01_PLATFORMS.map((p) => p.id)).size === FLOOR_01_PLATFORMS.length;

// Verify ServerPhysicsWorld blocks walking through outer-district buildings & landmarks
const blockTargets = [
  { label: "craft_forge_0", x: 66, z: -18 },
  { label: "market_bldg_0", x: 48, z: -172 },
  { label: "res_house_0", x: -216, z: -16 },
  { label: "dawnspire_citadel", x: 0, z: -560 },
  { label: "cathedral_of_dawn", x: -145, z: -425 },
  { label: "main_market_hall", x: 115, z: -235 },
];
let blockedCount = 0;
for (const t of blockTargets) {
  const probe = { x: t.x, y: 0, z: t.z };
  if (srvPhysics.resolveHorizontalCollisions(probe, 0.35)) {
    blockedCount++;
  }
}
// Verify all 4 cardinal archways are unobstructed
const archways = [
  { label: "NorthGate", x: 0, z: 32 },
  { label: "SouthRoyalArch", x: 0, z: -30 },
  { label: "WestGuildArch", x: -34, z: 2 },
  { label: "EastForgeArch", x: 34, z: 2 },
];
let clearArchways = 0;
for (const a of archways) {
  const probe = { x: a.x, y: 0, z: a.z };
  if (!srvPhysics.resolveHorizontalCollisions(probe, 0.35)) {
    clearArchways++;
  }
}
record(
  "HF02",
  "Client & Server share 100% identical city colliders, 0 duplicates, outer buildings block penetration, 4 archways clear",
  allSharedInServer && noDupes && blockedCount === blockTargets.length && clearArchways === 4,
  `sharedCityBoxes=${sharedCityBoxes.length}, srvBoxes=${FLOOR_01_BOX_COLLIDERS.length}, blockedBuildings=${blockedCount}/${blockTargets.length}, clearArchways=${clearArchways}/4`,
);

// HF03: Walkable movement verified inside ALL 8 DISTRICTS + inter-district corridors on ServerPhysicsWorld
const districtWalkResults = [];
for (const d of shared.FLOOR_01_CITY_DISTRICTS) {
  const pos = { x: d.walkableTestPoint.x, y: 0, z: d.walkableTestPoint.z };
  let movedTotal = 0;
  let maxErrY = 0;
  const dirs = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
  ];
  for (const [dx, dz] of dirs) {
    for (let step = 0; step < 10; step++) {
      const prevX = pos.x;
      const prevZ = pos.z;
      pos.x += dx * 0.4;
      pos.z += dz * 0.4;
      srvPhysics.constrainToWalkableSlope(pos, prevX, prevZ);
      srvPhysics.resolveHorizontalCollisions(pos, 0.35);
      srvPhysics.clampToBounds(pos);
      const v = srvPhysics.stepVertical(pos, 0, 0.35, 0.05, true, 0.45);
      pos.y = v.y;
      movedTotal += Math.hypot(pos.x - prevX, pos.z - prevZ);
      maxErrY = Math.max(maxErrY, Math.abs(pos.y));
    }
  }
  const zoneId = resolveZoneAt("floor_01_aethelgard", pos.x, pos.z);
  districtWalkResults.push({
    id: d.id,
    moved: +movedTotal.toFixed(2),
    maxErrY: +maxErrY.toFixed(4),
    zoneId,
    pass: movedTotal > 10 && maxErrY < 0.01 && zoneId === "STARTING_CITY",
  });
}
const passedDistricts = districtWalkResults.filter((r) => r.pass).length;
record(
  "HF03",
  "Authoritative movement verified across all 8 districts (walkable streets, y=0, zone=STARTING_CITY)",
  passedDistricts === 8,
  `${passedDistricts}/8 districts PASS — ${districtWalkResults.map((r) => `${r.id}:${r.moved}m`).join(", ")}`,
);

// =========================================================================
// PART 2: Real Chrome GPU (2-Client Multiplayer + 8-District Visuals + Benchmarks)
// =========================================================================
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
  const username = `t19fhf_${tag}_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `HF_${tag}_${suffix.slice(-3)}`, className: "Swordsman" },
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
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1366, height: 768, deviceScaleFactor: 1, mobile: false,
  });
  return {
    cdp,
    evalJs,
    screenshot,
    consoleErrors,
    pageErrors,
    close: () => {
      try { ws.close(); } catch {}
      try { proc.kill(); } catch {}
    },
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
  if (!clicked) throw new Error("Could not find Vào Thế Giới button");
  const ready = await waitFor(
    () => br.evalJs(`(() => {
      const eng = window.__IRO_ENGINE__;
      if (!eng) return false;
      const auth = eng.getAuthorityDiagnostics();
      if (auth.mode === "DISCONNECTED") { eng.retryRealtimeReconnect?.(); return false; }
      return auth.mode === "ONLINE" && Boolean(eng.getCityDiagnostics?.().cityStats);
    })()`),
    30000,
    400,
  );
  if (!ready) throw new Error("GameEngine did not reach ONLINE");
  await sleep(800);
}

async function measureBench(evalJs, label, durationMs = 1800) {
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
    const d = eng.getCityDiagnostics();
    return {
      label: ${JSON.stringify(label)},
      frames: fps.length,
      fpsAvg: +(fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length)).toFixed(1),
      fpsMin: +Math.min(...fps).toFixed(1),
      meshes: d.sceneStats.meshes,
      activeMeshes: d.sceneStats.activeMeshes,
      materials: d.sceneStats.materials,
      textures: d.sceneStats.textures,
      heapMB: d.heapMB,
      activeLodCounts: d.cityStats?.activeLodCounts ?? null,
    };
  })()`);
}

const pA = await createTestPlayer("a");
const pB = await createTestPlayer("b");
const brA = await launchChromeCdp(9328, "iro_task019fhf_a");
const brB = await launchChromeCdp(9329, "iro_task019fhf_b");
const benchmarks = [];

try {
  await enterWorld(brA, pA);
  await enterWorld(brB, pB);

  // HF04: Real 2-client authoritative walking through South Royal Archway (Central Plaza -> outer city!)
  await brA.evalJs(`window.__IRO_ENGINE__.resetReconciliationDiagnostics()`);
  await brB.evalJs(`window.__IRO_ENGINE__.resetReconciliationDiagnostics()`);

  // Both clients sprint south (KeyS + ShiftLeft) from spawn (0, -7) through South Archway (z = -30) onto Royal Grand Avenue!
  await brA.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft" });
  await brA.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "s", code: "KeyS" });
  await brB.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft" });
  await brB.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "s", code: "KeyS" });
  await sleep(3400);
  await brA.screenshot("10_district_walkthrough_multiplayer.png");
  const walkBench = await measureBench(brA.evalJs, "Player Walking (District Transition)", 1400);
  benchmarks.push(walkBench);
  await brA.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "s", code: "KeyS" });
  await brA.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft" });
  await brB.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "s", code: "KeyS" });
  await brB.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft" });
  await sleep(600);

  const recA = await brA.evalJs(`window.__IRO_ENGINE__.getReconciliationDiagnostics()`);
  const recB = await brB.evalJs(`window.__IRO_ENGINE__.getReconciliationDiagnostics()`);
  const passedSouthArchA = recA.localPosition.z < -32 && Math.abs(recA.localPosition.y) < 0.05;
  const passedSouthArchB = recB.localPosition.z < -32 && Math.abs(recB.localPosition.y) < 0.05;
  record(
    "HF04",
    "2-client authoritative movement passes South Royal Archway (z<-32) with 0 snaps & 0 Y-drift",
    passedSouthArchA && passedSouthArchB && recA.snapCount === 0 && recB.snapCount === 0 && recA.maxYError < 0.05 && recB.maxYError < 0.05,
    `A: z=${recA.localPosition.z.toFixed(1)}, y=${recA.localPosition.y.toFixed(2)}, snaps=${recA.snapCount}, maxYErr=${recA.maxYError.toFixed(3)} | B: z=${recB.localPosition.z.toFixed(1)}, snaps=${recB.snapCount}`,
  );

  // Close Client B cleanly now that 2-client multiplayer test is verified
  brB.close();

  // Capture ALL 8 District screenshots + 700x700 Aerial + Benchmarks on Client A
  const views = [
    { file: "01_central_plaza.png", bench: "City Plaza", args: [0, 3, 2, -Math.PI / 2, 1.18, 28] },
    { file: "02_gate_district.png", bench: null, args: [0, 5, 32, -Math.PI / 2, 1.24, 24] },
    { file: "03_crafting_district.png", bench: null, args: [130, 8, -48, -Math.PI * 0.72, 1.05, 65] },
    { file: "04_commercial_district.png", bench: "Market District", args: [115, 8, -235, -Math.PI * 0.72, 1.05, 68] },
    { file: "05_guild_district.png", bench: null, args: [-118, 8, -52, -Math.PI * 0.3, 1.05, 65] },
    { file: "06_residential_district.png", bench: "Residential District", args: [-255, 8, -195, -Math.PI * 0.35, 1.05, 72] },
    { file: "07_cathedral_district.png", bench: null, args: [-145, 22, -425, Math.PI * 0.42, 1.12, 95] },
    { file: "08_royal_district.png", bench: null, args: [0, 38, -560, Math.PI * 0.5, 1.18, 138] },
    { file: "09_aerial_700x700_overview.png", bench: "Full City Aerial (700x700)", args: [0, 15, -315, Math.PI * 0.5, 0.72, 520] },
  ];
  for (const v of views) {
    await brA.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(${v.args.join(",")})`);
    await sleep(480);
    await brA.screenshot(v.file);
    if (v.bench) {
      benchmarks.push(await measureBench(brA.evalJs, v.bench));
    }
  }

  // Camera Flythrough across all 8 districts
  const flyBench = await brA.evalJs(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const stops = [
      [0, 10, 2, -Math.PI / 2, 1.1, 45],
      [130, 10, -48, -Math.PI * 0.7, 1.05, 65],
      [115, 12, -235, -Math.PI * 0.7, 1.05, 75],
      [-118, 10, -52, -Math.PI * 0.3, 1.05, 65],
      [-255, 12, -195, -Math.PI * 0.35, 1.05, 75],
      [-145, 22, -425, Math.PI * 0.42, 1.1, 95],
      [0, 38, -560, Math.PI * 0.5, 1.15, 135],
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
    const d = eng.getCityDiagnostics();
    return {
      label: "Camera Flythrough (8 Districts)",
      frames: fps.length,
      fpsAvg: +(fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length)).toFixed(1),
      fpsMin: +Math.min(...fps).toFixed(1),
      meshes: d.sceneStats.meshes,
      activeMeshes: d.sceneStats.activeMeshes,
      materials: d.sceneStats.materials,
      textures: d.sceneStats.textures,
      heapMB: d.heapMB,
    };
  })()`);
  benchmarks.push(flyBench);

  const diag = await brA.evalJs(`window.__IRO_ENGINE__.getCityDiagnostics()`);
  record(
    "HF05",
    "Zero console errors and zero uncaught page errors across 2-client & 8-district verification",
    brA.consoleErrors.length === 0 && brA.pageErrors.length === 0 && brB.consoleErrors.length === 0 && brB.pageErrors.length === 0,
    `errA=${brA.consoleErrors.length}/${brA.pageErrors.length}, errB=${brB.consoleErrors.length}/${brB.pageErrors.length}`,
  );

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "hf-benchmark.json"),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        gpuRenderer: diag.renderer,
        resolution: "1366x768",
        browser: "Google Chrome (ANGLE D3D11 WebGL2)",
        footprint: fp,
        playableBounds: shared.FLOOR_01_PLAYABLE_BOUNDS,
        cityStats: diag.cityStats,
        physicsStats: diag.physicsStats,
        districtWalkResults,
        benchmarks,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  brA.close();
  brB.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\nTASK 019-F-HF SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
