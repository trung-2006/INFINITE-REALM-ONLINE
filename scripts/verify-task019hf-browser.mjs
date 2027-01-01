/**
 * TASK 019-HF — Browser Verification Suite (HFB01-HFB06):
 * Multi-timestamp Smooth Day/Night & Weather Transitions, Indoor Override API,
 * Dungeon Suppression, 20-Cycle Post-GC Lifecycle & Performance Comparison.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019hf");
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
  const username = `t19hf_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `T19F_${suffix.slice(-4)}`, className: "Swordsman" },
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

async function measureBench(evalJs, label, durationMs = 1500) {
  await sleep(450);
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
      lights: eng.scene.lights.length,
      heapMB: d.heapMB,
    };
  })()`);
}

const player = await createTestPlayer();
const br = await launchChromeCdp(9346, "iro_task019hf_chrome");
const benchmarks = [];
const transitionSamples = { dayToNight: [], weatherFlow: [], indoorFlow: {} };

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

  const initDiag = await br.evalJs(`window.__IRO_ENGINE__.getAtmosphereDiagnostics()`);
  const baseMeshes = initDiag.sceneStats.meshes;
  const baseTextures = initDiag.sceneStats.textures;

  // Position camera over Sanctuary Plaza (staying in live render loop)
  await br.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 4, 2, -Math.PI / 2, 1.22, 28)`);
  await sleep(400);
  await br.screenshot("01_transition_day_start.png");

  // HFB01: Multi-timestamp Day -> Night transition (13.5 -> 22.5)
  const sampleAtm = async (tag) => br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    const d = e.getAtmosphereDiagnostics();
    const a = d.atmosphereStats;
    return {
      tag: ${JSON.stringify(tag)},
      currentTimeOfDay: a.currentTimeOfDay,
      targetTimeOfDay: a.timeOfDay,
      isNight: a.isNight,
      sunLightIntensity: a.sunLightIntensity,
      hemiLightIntensity: a.hemiLightIntensity,
      fogDensity: a.fogDensity,
      weather: a.weather,
      requestedWeather: a.requestedWeather,
      indoorOverride: a.indoorOverride,
      rainEmitRate: a.rainEmitRate,
      mods: a.weatherModifiers,
      meshes: d.sceneStats.meshes,
      textures: d.sceneStats.textures,
      lights: e.scene.lights.length,
    };
  })()`);

  const beforeNight = await sampleAtm("t0_before");
  // Trigger setAtmosphereTimeOfDay(22.5) and read IMMEDIATELY in the same tick (0ms)
  const atZero = await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(22.5);
    const d = e.getAtmosphereDiagnostics();
    const a = d.atmosphereStats;
    return {
      tag: "t0_immediate",
      currentTimeOfDay: a.currentTimeOfDay,
      targetTimeOfDay: a.timeOfDay,
      isNight: a.isNight,
      sunLightIntensity: a.sunLightIntensity,
      fogDensity: a.fogDensity,
      meshes: d.sceneStats.meshes,
      textures: d.sceneStats.textures,
      lights: e.scene.lights.length,
    };
  })()`);
  await sleep(160);
  const atMid1 = await sampleAtm("t160_mid");
  await br.screenshot("02_transition_dusk_mid.png");
  await sleep(260);
  const atMid2 = await sampleAtm("t420_late");
  await sleep(1100);
  const atSettled = await sampleAtm("t1520_settled");
  await br.screenshot("03_transition_night_end.png");
  transitionSamples.dayToNight = [beforeNight, atZero, atMid1, atMid2, atSettled];

  const dayToNightOk =
    Math.abs(atZero.sunLightIntensity - beforeNight.sunLightIntensity) < 0.01 &&
    Math.abs(atZero.currentTimeOfDay - beforeNight.currentTimeOfDay) < 0.05 &&
    atMid1.currentTimeOfDay > beforeNight.currentTimeOfDay + 0.5 &&
    atMid1.currentTimeOfDay < 22.3 &&
    atMid1.sunLightIntensity < beforeNight.sunLightIntensity &&
    atMid1.sunLightIntensity > atSettled.sunLightIntensity &&
    atSettled.isNight === true &&
    atSettled.currentTimeOfDay >= 22.2 &&
    atSettled.meshes === baseMeshes &&
    atSettled.textures === baseTextures &&
    atSettled.lights === 2;

  record(
    "HFB01",
    "Day->Night transitions smoothly across multiple timestamps with 0 instant jump & 0 extra meshes/textures",
    dayToNightOk,
    `clock=${beforeNight.currentTimeOfDay}->${atZero.currentTimeOfDay}->${atMid1.currentTimeOfDay}->${atMid2.currentTimeOfDay}->${atSettled.currentTimeOfDay}, sun=${beforeNight.sunLightIntensity}->${atMid1.sunLightIntensity}->${atSettled.sunLightIntensity}, tex=${atSettled.textures}/${baseTextures}`,
  );

  // Restore daytime + move camera to Emerald Outskirts for weather tests
  await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereTimeOfDay(13.5);
    e.setDebugCameraLookAt(0, 4, 52, -Math.PI * 0.38, 1.15, 42);
  })()`);
  await sleep(1300);

  // HFB02: CLEAR -> HEAVY_RAIN -> FOG -> CLEAR smooth multi-timestamp transition
  const wClear0 = await sampleAtm("w_clear0");
  const wRain0 = await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereWeather("HEAVY_RAIN");
    const a = e.getAtmosphereDiagnostics().atmosphereStats;
    return { tag: "w_rain0_immediate", rainIntensity: a.weatherModifiers.rainIntensity, fogDensity: a.fogDensity, rainEmitRate: a.rainEmitRate };
  })()`);
  await sleep(220);
  const wRainMid = await sampleAtm("w_rain_mid");
  await br.screenshot("04_weather_rain_mid.png");
  await sleep(1200);
  const wRainEnd = await sampleAtm("w_rain_end");

  await br.evalJs(`window.__IRO_ENGINE__.setAtmosphereWeather("FOG")`);
  await sleep(220);
  const wFogMid = await sampleAtm("w_fog_mid");
  await sleep(1200);
  const wFogEnd = await sampleAtm("w_fog_end");
  await br.screenshot("05_weather_fog_settled.png");

  await br.evalJs(`window.__IRO_ENGINE__.setAtmosphereWeather("CLEAR")`);
  await sleep(1400);
  const wClearEnd = await sampleAtm("w_clear_end");
  transitionSamples.weatherFlow = [wClear0, wRain0, wRainMid, wRainEnd, wFogMid, wFogEnd, wClearEnd];

  const weatherOk =
    wRain0.rainIntensity < 0.05 &&
    wRainMid.mods.rainIntensity > 0.15 &&
    wRainMid.mods.rainIntensity < 0.95 &&
    wRainEnd.mods.rainIntensity > 0.92 &&
    wRainEnd.rainEmitRate >= 180 &&
    wFogMid.mods.rainIntensity > 0.05 &&
    wFogMid.mods.rainIntensity < wRainEnd.mods.rainIntensity &&
    wFogEnd.rainEmitRate === 0 &&
    wFogEnd.fogDensity > wRainEnd.fogDensity &&
    wClearEnd.rainEmitRate === 0 &&
    Math.abs(wClearEnd.fogDensity - wClear0.fogDensity) < 0.0004 &&
    wClearEnd.meshes === baseMeshes &&
    wClearEnd.textures === baseTextures;

  record(
    "HFB02",
    "CLEAR->HEAVY_RAIN->FOG->CLEAR transitions smoothly & leaves zero stale state or extra textures",
    weatherOk,
    `rain=${wRain0.rainIntensity.toFixed(2)}->${wRainMid.mods.rainIntensity.toFixed(2)}->${wRainEnd.mods.rainIntensity.toFixed(2)}, fog=${wClear0.fogDensity}->${wRainEnd.fogDensity}->${wFogEnd.fogDensity}->${wClearEnd.fogDensity}`,
  );

  // HFB03: Runtime Indoor Override API (setAtmosphereIndoorOverride)
  await br.evalJs(`window.__IRO_ENGINE__.setAtmosphereWeather("HEAVY_RAIN")`);
  await sleep(1200);
  const preIndoor = await sampleAtm("indoor_pre");
  const onIndoor = await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.setAtmosphereIndoorOverride(true);
    const a = e.getAtmosphereDiagnostics().atmosphereStats;
    return {
      indoorOverride: a.indoorOverride,
      weather: a.weather,
      requestedWeather: a.requestedWeather,
      rainEmitRate: a.rainEmitRate,
      rainIntensity: a.weatherModifiers.rainIntensity,
      lights: e.scene.lights.length,
    };
  })()`);
  await sleep(350);
  await br.screenshot("06_indoor_override_suppressed.png");
  await br.evalJs(`window.__IRO_ENGINE__.setAtmosphereIndoorOverride(false)`);
  await sleep(1200);
  const postOutdoor = await sampleAtm("indoor_restored");
  transitionSamples.indoorFlow = { preIndoor, onIndoor, postOutdoor };

  const indoorOk =
    preIndoor.rainEmitRate >= 180 &&
    onIndoor.indoorOverride === true &&
    onIndoor.weather === "CLEAR" &&
    onIndoor.requestedWeather === "HEAVY_RAIN" &&
    onIndoor.rainEmitRate === 0 &&
    onIndoor.rainIntensity === 0 &&
    onIndoor.lights === 2 &&
    postOutdoor.indoorOverride === false &&
    postOutdoor.weather === "HEAVY_RAIN" &&
    postOutdoor.requestedWeather === "HEAVY_RAIN" &&
    postOutdoor.rainEmitRate >= 180;

  record(
    "HFB03",
    "setAtmosphereIndoorOverride(true/false) suppresses rain indoors, preserves requestedWeather & restores outdoors",
    indoorOk,
    `preRain=${preIndoor.rainEmitRate} -> indoor(rain=${onIndoor.rainEmitRate}, active=${onIndoor.weather}, req=${onIndoor.requestedWeather}) -> restored(active=${postOutdoor.weather}, rain=${postOutdoor.rainEmitRate})`,
  );

  // Benchmarks (City Day, City Night, Rain, Fog, Full Floor 1)
  await br.evalJs(`(() => { const e = window.__IRO_ENGINE__; e.setAtmosphereTimeOfDay(13.5); e.setAtmosphereWeather("CLEAR"); e.setDebugCameraLookAt(0, 4, 2, -Math.PI / 2, 1.22, 28); })()`);
  await sleep(1000);
  benchmarks.push(await measureBench(br.evalJs, "City Day"));

  await br.evalJs(`(() => { const e = window.__IRO_ENGINE__; e.setAtmosphereTimeOfDay(22.5); e.setAtmosphereWeather("CLEAR"); })()`);
  await sleep(1000);
  benchmarks.push(await measureBench(br.evalJs, "City Night"));

  await br.evalJs(`(() => { const e = window.__IRO_ENGINE__; e.setAtmosphereTimeOfDay(13.5); e.setAtmosphereWeather("HEAVY_RAIN"); e.setDebugCameraLookAt(0, 4, 52, -Math.PI * 0.38, 1.15, 42); })()`);
  await sleep(1000);
  benchmarks.push(await measureBench(br.evalJs, "Rain"));

  await br.evalJs(`(() => { const e = window.__IRO_ENGINE__; e.setAtmosphereWeather("FOG"); })()`);
  await sleep(1000);
  benchmarks.push(await measureBench(br.evalJs, "Fog"));

  await br.evalJs(`(() => { const e = window.__IRO_ENGINE__; e.setAtmosphereWeather("CLEAR"); e.setDebugCameraLookAt(0, 18, 42, -Math.PI * 0.5, 0.78, 220); })()`);
  await sleep(1000);
  benchmarks.push(await measureBench(br.evalJs, "Full Floor 1"));

  // HFB04: Dungeon strict suppression
  const dngCheck = await br.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.worldManager.loadMap("dungeon_aethelgard_ruins");
    const applied = e.setAtmosphereWeather("HEAVY_RAIN");
    const stats = e.getAtmosphereDiagnostics().atmosphereStats;
    const lights = e.scene.lights.length;
    e.worldManager.loadMap("floor_01_aethelgard");
    return { applied, skyMeshes: stats.skyMeshCount, rainEmitRate: stats.rainEmitRate, allowOutdoor: stats.allowOutdoorWeather, lights };
  })()`);
  record(
    "HFB04",
    "Dungeon strictly suppresses outdoor rain, sky dome & preserves 2-light budget",
    dngCheck.applied === "CLEAR" && dngCheck.skyMeshes === 0 && dngCheck.rainEmitRate === 0 && dngCheck.lights === 2,
    JSON.stringify(dngCheck),
  );

  // HFB05: 20-cycle Floor 1 <-> Dungeon post-GC resource & heap stability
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
    "HFB05",
    "20-cycle Floor 1 <-> Dungeon post-GC resource counts stable & 0 leaks",
    zeroLeaks,
    `meshes=${before20.meshes}->${after20.meshes}, geom=${before20.geometries}->${after20.geometries}, mat=${before20.materials}->${after20.materials}, tex=${before20.textures}->${after20.textures}, lights=${after20.lights}, ps=${after20.particleSystems}, heap=${before20.heapMB}->${after20.heapMB}MB (${heapDelta}MB)`,
  );

  record(
    "HFB06",
    "Zero console errors and zero uncaught page errors",
    br.consoleErrors.length === 0 && br.pageErrors.length === 0,
    `consoleErrors=${br.consoleErrors.length}, pageErrors=${br.pageErrors.length}`,
  );

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "browser-results.json"),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        gpuRenderer: initDiag.renderer,
        browser: "Google Chrome (ANGLE D3D11 WebGL2)",
        resolution: "1366x768",
        mode: "Strict 1P",
        transitionSamples,
        dungeonCheck: dngCheck,
        lifecycle20Cycles: { before20, after20, heapDeltaMB: heapDelta },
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
console.log(`\nTASK 019-HF BROWSER SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
