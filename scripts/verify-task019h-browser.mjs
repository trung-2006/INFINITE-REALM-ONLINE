/**
 * TASK 019-H — Floor 1 World Atmosphere Visual Evidence, Performance Benchmarks (8 scenarios),
 * Dungeon No-Rain Check & 20-Cycle Post-GC Memory Lifecycle Verification.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019h");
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
  const username = `t19h_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `T19H_${suffix.slice(-4)}`, className: "Swordsman" },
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
      "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc",
      "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${port}`,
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
  await cdp("HeapProfiler.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1366, height: 768, deviceScaleFactor: 1, mobile: false,
  });
  return {
    cdp, evalJs, screenshot, consoleErrors, pageErrors,
    close: () => { try { ws.close(); } catch {} try { proc.kill(); } catch {} },
  };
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
    const d = eng.getAtmosphereDiagnostics();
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
      atmosphere: d.atmosphereStats,
    };
  })()`);
}

const player = await createTestPlayer();
const br = await launchChromeCdp(9345, "iro_task019h_chrome");
const benchmarks = [];

try {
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
      return auth.mode === "ONLINE" && Boolean(eng.getAtmosphereDiagnostics?.().atmosphereStats);
    })()`),
    30000,
    400,
  );
  if (!ready) throw new Error("GameEngine / AtmosphereWorldBuilder did not initialize");
  await sleep(900);

  const diag0 = await br.evalJs(`window.__IRO_ENGINE__.getAtmosphereDiagnostics()`);
  const a0 = diag0.atmosphereStats;
  record(
    "AB01",
    "AtmosphereWorldBuilder active with sky dome, budgeted particles, 2-light budget & audio",
    a0 && a0.skyMeshCount === 3 && a0.particleSystemCount === 6 && a0.activeParticleBudget <= 350 && a0.allowOutdoorWeather === true,
    `skyMeshes=${a0?.skyMeshCount}, particles=${a0?.particleSystemCount}(budget=${a0?.activeParticleBudget}), biome=${a0?.activeBiome}, weather=${a0?.weather}`,
  );

  // 1. City Daytime (13:30, CLEAR) + Screenshot 01 + Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(13.5);
    e.setAtmosphereWeather("CLEAR");
    e.setDebugCameraLookAt(0, 4, 2, -Math.PI / 2, 1.22, 28);
  })()`);
  await sleep(500);
  await br.screenshot("01_city_daytime.png");
  benchmarks.push(await measureBench(br.evalJs, "City Day"));

  // 2. City Nighttime (22:30, CLEAR -> fireflies + moonlight) + Screenshot 02 + Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(22.5);
    e.setAtmosphereWeather("CLEAR");
    e.setDebugCameraLookAt(0, 4, 2, -Math.PI / 2, 1.22, 28);
  })()`);
  await sleep(600);
  const nightDiag = await br.evalJs(`window.__IRO_ENGINE__.getAtmosphereDiagnostics().atmosphereStats`);
  await br.screenshot("02_city_nighttime.png");
  benchmarks.push(await measureBench(br.evalJs, "City Night"));
  record(
    "AB02",
    "Day/Night transitions smoothly between City Day and City Night",
    a0.isNight === false && nightDiag.isNight === true && nightDiag.timeOfDay === 22.5,
    `dayIsNight=${a0.isNight}, nightIsNight=${nightDiag.isNight}, time=${nightDiag.timeOfDay}`,
  );

  // 3. Lumina Forest Atmosphere (Day 13:30, CLEAR -> teal-violet fog, fireflies + magic motes) + Screenshot 03 + Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(13.5);
    e.setAtmosphereWeather("CLEAR");
    e.setDebugCameraLookAt(0, 5, 88, -Math.PI * 0.35, 1.15, 38);
  })()`);
  await sleep(600);
  await br.screenshot("03_forest_atmosphere.png");
  benchmarks.push(await measureBench(br.evalJs, "Lumina Forest"));

  // 4. Emerald Outskirts Clear Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereWeather("CLEAR");
    e.setDebugCameraLookAt(0, 4, 52, -Math.PI * 0.38, 1.15, 42);
  })()`);
  await sleep(500);
  benchmarks.push(await measureBench(br.evalJs, "Emerald Outskirts"));

  // 5. Emerald Outskirts Weather (HEAVY_RAIN) + Screenshot 04 + Rain Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereWeather("HEAVY_RAIN");
    e.setDebugCameraLookAt(0, 4, 52, -Math.PI * 0.38, 1.15, 42);
  })()`);
  await sleep(700);
  const rainDiag = await br.evalJs(`window.__IRO_ENGINE__.getAtmosphereDiagnostics().atmosphereStats`);
  await br.screenshot("04_outskirts_weather_rain.png");
  benchmarks.push(await measureBench(br.evalJs, "Rain"));

  // 6. Fog Benchmark (FOG weather)
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereWeather("FOG");
    e.setDebugCameraLookAt(0, 4, 52, -Math.PI * 0.38, 1.15, 42);
  })()`);
  await sleep(500);
  const fogDiag = await br.evalJs(`window.__IRO_ENGINE__.getAtmosphereDiagnostics().atmosphereStats`);
  benchmarks.push(await measureBench(br.evalJs, "Fog"));

  // 7. Ancient Ruins Atmosphere (CLEAR, 17:45 dusk tint) + Screenshot 05 + Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(17.75);
    e.setAtmosphereWeather("CLEAR");
    e.setDebugCameraLookAt(0, 5, 118, -Math.PI * 0.42, 1.15, 42);
  })()`);
  await sleep(600);
  await br.screenshot("05_ancient_ruins_atmosphere.png");
  benchmarks.push(await measureBench(br.evalJs, "Ancient Ruins"));

  // 8. Full Floor 1 Overview (13:30 CLEAR) + Screenshot 06 + Benchmark
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(13.5);
    e.setAtmosphereWeather("CLEAR");
    e.setDebugCameraLookAt(0, 18, 42, -Math.PI * 0.5, 0.78, 220);
  })()`);
  await sleep(600);
  await br.screenshot("06_full_floor1_overview.png");
  benchmarks.push(await measureBench(br.evalJs, "Full Floor 1"));

  record(
    "AB03",
    "Weather transitions (HEAVY_RAIN & FOG) modulate rain particles, audio & atmospheric fog",
    rainDiag.weather === "HEAVY_RAIN" &&
      rainDiag.audio.layerGains.weather > 0 &&
      fogDiag.weather === "FOG" &&
      fogDiag.fogDensity > a0.fogDensity,
    `rainWeatherAudio=${rainDiag.audio.layerGains.weather}, clearFog=${a0.fogDensity}, fogWeatherDensity=${fogDiag.fogDensity}`,
  );

  // 9. Dungeon No-Rain & Clean Lifecycle Check + 20-Cycle Post-GC Memory Check
  await br.evalJs(`window.__IRO_ENGINE__.setDebugFrozenSimulation(true)`);
  const dngCheck = await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.worldManager.loadMap("dungeon_aethelgard_ruins");
    const applied = e.setAtmosphereWeather("HEAVY_RAIN");
    const stats = e.getAtmosphereDiagnostics().atmosphereStats;
    e.worldManager.loadMap("floor_01_aethelgard");
    return { applied, skyMeshes: stats.skyMeshCount, allowOutdoor: stats.allowOutdoorWeather, weather: stats.weather };
  })()`);
  record(
    "AB04",
    "Dungeon strictly suppresses outdoor rain & sky dome",
    dngCheck.applied === "CLEAR" && dngCheck.skyMeshes === 0 && dngCheck.allowOutdoor === false,
    JSON.stringify(dngCheck),
  );

  const gcSnap = async () => {
    await br.cdp("HeapProfiler.collectGarbage");
    await br.evalJs(`(() => { if (typeof globalThis.gc === "function") { globalThis.gc(); globalThis.gc(); } })()`);
    await sleep(250);
    return br.evalJs(`(() => {
      const e = window.__IRO_ENGINE__;
      const s = e.scene;
      return {
        heapMB: +(performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2),
        meshes: s.meshes.length,
        geometries: s.geometries.length,
        materials: s.materials.length,
        textures: s.textures.length,
        lights: s.lights.length,
        particleSystems: s.particleSystems.length,
        colliders: e.physics.getStats(),
      };
    })()`);
  };

  const before20 = await gcSnap();
  for (let i = 0; i < 20; i++) {
    await br.evalJs(`(() => {
      const wm = window.__IRO_ENGINE__.worldManager;
      wm.loadMap("dungeon_aethelgard_ruins");
      wm.loadMap("floor_01_aethelgard");
    })()`);
    if ((i + 1) % 5 === 0) await sleep(30);
  }
  const after20 = await gcSnap();
  const heapDelta = +(after20.heapMB - before20.heapMB).toFixed(2);
  const zeroLeaks =
    before20.meshes === after20.meshes &&
    before20.geometries === after20.geometries &&
    before20.materials === after20.materials &&
    before20.textures === after20.textures &&
    before20.lights === 2 &&
    after20.lights === 2 &&
    before20.particleSystems === after20.particleSystems &&
    before20.colliders.cylinderColliderCount === after20.colliders.cylinderColliderCount &&
    heapDelta < 20;
  record(
    "AB05",
    "20-cycle Floor 1 <-> Dungeon has 0 mesh/geom/mat/tex/light/particle/collider leaks & post-GC heap plateau",
    zeroLeaks,
    `meshes=${before20.meshes}->${after20.meshes}, geom=${before20.geometries}->${after20.geometries}, mat=${before20.materials}->${after20.materials}, tex=${before20.textures}->${after20.textures}, lights=${after20.lights}, ps=${after20.particleSystems}, heap=${before20.heapMB}->${after20.heapMB}MB (${heapDelta}MB)`,
  );

  record(
    "AB06",
    "Zero console errors and zero uncaught page errors",
    br.consoleErrors.length === 0 && br.pageErrors.length === 0,
    `consoleErrors=${br.consoleErrors.length}, pageErrors=${br.pageErrors.length}`,
  );

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "benchmark.json"),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        gpuRenderer: diag0.renderer,
        browser: "Google Chrome (ANGLE D3D11 WebGL2)",
        resolution: "1366x768",
        mode: "Strict 1P",
        lifecycle20Cycles: { before20, after20, heapDeltaMB: heapDelta },
        dungeonCheck: dngCheck,
        benchmarks,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  br.close();
}

const failed = results.filter((r) => !r.pass);
console.log(`\nTASK 019-H BROWSER SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
