/**
 * TASK 019-G — Floor 1 Foliage & Environment Details Browser, Visual Evidence & Benchmark Suite.
 * Real Chrome (ANGLE D3D11 WebGL2), Vite :5173, API :3001, Colyseus :2567, PostgreSQL 17.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019g");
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

async function createTestPlayer() {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `t19g_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `T19G_${suffix.slice(-4)}`, className: "Swordsman" },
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

const player = await createTestPlayer();
const browser = await launchChromeCdp(9331, "iro_task019g_chrome");
const benchmarks = [];

try {
  await browser.cdp("Page.navigate", { url: `${WEB_URL}/` });
  await sleep(500);
  await browser.evalJs(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await browser.cdp("Page.navigate", { url: `${WEB_URL}/` });
  const clicked = await waitFor(
    () => browser.evalJs(`(() => {
      const b = Array.from(document.querySelectorAll("button")).find((x) => /Vào Thế Giới/i.test(x.textContent || ""));
      if (b) { b.click(); return true; }
      return false;
    })()`),
    15000,
    200,
  );
  if (!clicked) throw new Error("Could not find Vào Thế Giới button");

  const ready = await waitFor(
    () => browser.evalJs(`(() => {
      const eng = window.__IRO_ENGINE__;
      if (!eng) return false;
      const auth = eng.getAuthorityDiagnostics();
      if (auth.mode === "DISCONNECTED") { eng.retryRealtimeReconnect?.(); return false; }
      return auth.mode === "ONLINE" && Boolean(eng.getFoliageDiagnostics?.().foliageStats);
    })()`),
    30000,
    400,
  );
  if (!ready) throw new Error("GameEngine / FoliageWorldBuilder did not initialize");
  await sleep(900);

  const diag0 = await browser.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics()`);
  const fs0 = diag0.foliageStats;
  record(
    "FB01",
    "FoliageWorldBuilder active via TerrainWorldBuilder with 1200+ Thin Instances across 4 biomes",
    fs0 && fs0.totalInstances >= 1200 && fs0.chunkCount >= 12 && fs0.speciesCount >= 14 && fs0.colliderCount === 24,
    `instances=${fs0?.totalInstances}, chunks=${fs0?.chunkCount}, masterMeshes=${fs0?.masterMeshCount}, species=${fs0?.speciesCount}, colliders=${fs0?.colliderCount}`,
  );

  // Player walking through environment (sprint south through South Royal Archway past city blossom trees!)
  await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Shift", code: "ShiftLeft" });
  await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "s", code: "KeyS" });
  await sleep(3200);
  await browser.screenshot("08_player_walking_environment.png");
  benchmarks.push(await measureBenchmark(browser.evalJs, "Player Walking", 1400));
  await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "s", code: "KeyS" });
  await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Shift", code: "ShiftLeft" });
  await sleep(400);
  const walkPos = await browser.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics().player`);
  record(
    "FB02",
    "Player walks smoothly through city gardens without snagging or falling",
    walkPos.z < -30 && Math.abs(walkPos.y) < 0.05,
    `pos=(${walkPos.x.toFixed(1)}, ${walkPos.y.toFixed(2)}, ${walkPos.z.toFixed(1)})`,
  );

  // Benchmark: City Plaza
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 3, 2, -Math.PI / 2, 1.18, 28)`);
  await sleep(450);
  benchmarks.push(await measureBenchmark(browser.evalJs, "City Plaza"));

  // Screenshot 01: City Gardens (Royal Approach blossom trees & gardens)
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 4, -85, -Math.PI * 0.65, 1.18, 42)`);
  await sleep(450);
  await browser.screenshot("01_city_gardens.png");

  // Screenshot 02 + Benchmark: City Residential Trees
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(-250, 6, -150, -Math.PI * 0.35, 1.12, 58)`);
  await sleep(450);
  await browser.screenshot("02_city_residential_trees.png");
  benchmarks.push(await measureBenchmark(browser.evalJs, "City Residential"));

  // Screenshot 03 + Benchmark: Emerald Outskirts
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 4, 52, -Math.PI * 0.38, 1.15, 42)`);
  await sleep(450);
  await browser.screenshot("03_emerald_outskirts.png");
  benchmarks.push(await measureBenchmark(browser.evalJs, "Emerald Outskirts"));

  // Screenshot 04 + Benchmark: Lumina Mystic Forest
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 5, 88, -Math.PI * 0.35, 1.15, 38)`);
  await sleep(450);
  const forestDiag = await browser.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics()`);
  await browser.screenshot("04_lumina_forest.png");
  benchmarks.push(await measureBenchmark(browser.evalJs, "Lumina Mystic Forest"));

  // Screenshot 05 + Benchmark: Ancient Ruins
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 5, 118, -Math.PI * 0.42, 1.15, 42)`);
  await sleep(450);
  await browser.screenshot("05_ancient_ruins.png");
  benchmarks.push(await measureBenchmark(browser.evalJs, "Ancient Ruins"));

  // Screenshot 06: Foliage LOD Debug View (showing green LOD0 near vs amber LOD1 mid-distance)
  await browser.evalJs(`window.__IRO_ENGINE__.setFoliageDebugMode("lod")`);
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 12, 68, -Math.PI * 0.48, 0.92, 95)`);
  await sleep(450);
  const lodDiag = await browser.evalJs(`window.__IRO_ENGINE__.getFoliageDiagnostics()`);
  await browser.screenshot("06_foliage_lod.png");
  await browser.evalJs(`window.__IRO_ENGINE__.setFoliageDebugMode("off")`);
  record(
    "FB03",
    "Chunked Foliage LOD transitions dynamically (LOD0 near, LOD1 mid, culled far)",
    lodDiag.foliageStats.activeLodCounts.lod0 > 0 &&
      lodDiag.foliageStats.activeLodCounts.lod1 > 0 &&
      lodDiag.foliageStats.activeLodCounts.culled > 0,
    `lod=${JSON.stringify(lodDiag.foliageStats.activeLodCounts)}`,
  );

  // Screenshot 07 + Benchmark: Full Floor 1 Overview
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 18, 42, -Math.PI * 0.5, 0.78, 220)`);
  await sleep(500);
  await browser.screenshot("07_full_floor1_overview.png");
  benchmarks.push(await measureBenchmark(browser.evalJs, "Full Floor 1"));

  // Camera Flythrough across all 4 biomes
  const flyBench = await browser.evalJs(`(async () => {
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
      frames: fps.length,
      fpsAvg: +avg.toFixed(1),
      fpsMin: +Math.min(...fps).toFixed(1),
      frameTimeMs: +(1000 / Math.max(1, avg)).toFixed(2),
      meshes: d.sceneStats.meshes,
      activeMeshes: d.sceneStats.activeMeshes,
      materials: d.sceneStats.materials,
      textures: d.sceneStats.textures,
      heapMB: d.heapMB,
    };
  })()`);
  benchmarks.push(flyBench);

  // 20-cycle Floor 1 <-> Dungeon load/unload 0-leak verification
  await browser.evalJs(`window.__IRO_ENGINE__.setDebugFrozenSimulation(false)`);
  const leakResult = await browser.evalJs(`(() => {
    const eng = window.__IRO_ENGINE__;
    const wm = eng.worldManager;
    wm.loadMap("dungeon_aethelgard_ruins");
    wm.loadMap("floor_01_aethelgard");
    const before = eng.getFoliageDiagnostics();
    for (let i = 0; i < 20; i++) {
      wm.loadMap("dungeon_aethelgard_ruins");
      wm.loadMap("floor_01_aethelgard");
    }
    const after = eng.getFoliageDiagnostics();
    return {
      beforeMeshes: before.sceneStats.meshes,
      afterMeshes: after.sceneStats.meshes,
      beforeMaterials: before.sceneStats.materials,
      afterMaterials: after.sceneStats.materials,
      beforeTextures: before.sceneStats.textures,
      afterTextures: after.sceneStats.textures,
      beforeColliders: before.physicsStats,
      afterColliders: after.physicsStats,
      beforeHeapMB: before.heapMB,
      afterHeapMB: after.heapMB,
    };
  })()`);
  const zeroLeaks =
    leakResult.beforeMeshes === leakResult.afterMeshes &&
    leakResult.beforeMaterials === leakResult.afterMaterials &&
    leakResult.beforeTextures === leakResult.afterTextures &&
    leakResult.beforeColliders.boxColliderCount === leakResult.afterColliders.boxColliderCount &&
    leakResult.beforeColliders.cylinderColliderCount === leakResult.afterColliders.cylinderColliderCount &&
    leakResult.beforeColliders.platformCount === leakResult.afterColliders.platformCount;
  record(
    "FB04",
    "20-cycle Floor 1 <-> Dungeon load/unload has 0 mesh/material/texture/collider leaks",
    zeroLeaks,
    `meshes=${leakResult.beforeMeshes}->${leakResult.afterMeshes}, mats=${leakResult.beforeMaterials}->${leakResult.afterMaterials}, tex=${leakResult.beforeTextures}->${leakResult.afterTextures}, cyl=${leakResult.beforeColliders.cylinderColliderCount}->${leakResult.afterColliders.cylinderColliderCount}`,
  );

  record(
    "FB05",
    "Zero console errors and zero uncaught page errors",
    browser.consoleErrors.length === 0 && browser.pageErrors.length === 0,
    `consoleErrors=${browser.consoleErrors.length}, pageErrors=${browser.pageErrors.length}`,
  );

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "benchmark.json"),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        gpuRenderer: diag0.renderer,
        resolution: "1366x768",
        browser: "Google Chrome (ANGLE D3D11 WebGL2)",
        foliageStats: forestDiag.foliageStats,
        physicsStats: diag0.physicsStats,
        leakResult,
        benchmarks,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  browser.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\nTASK 019-G BROWSER SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
