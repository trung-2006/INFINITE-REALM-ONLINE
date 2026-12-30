/**
 * TASK 019-E — Floor 1 Terrain Runtime, Gameplay, Visual Evidence & Benchmark Verification.
 * Uses real Chrome (ANGLE D3D11 WebGL2), Vite :5173, API :3001, Colyseus :2567, PostgreSQL 17.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019e");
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
  const username = `t19e_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson("/api/characters", "POST", {
    name: `T19E_${suffix.slice(-4)}`,
    className: "Swordsman",
  }, reg.token);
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
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  const evalJS = async (expression) => {
    const res = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result?.value;
  };
  const navigate = async (url) => { await cdp("Page.navigate", { url }); await sleep(420); };
  const screenshot = async (fileName) => {
    await sleep(420);
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, fileName), Buffer.from(data, "base64"));
  };
  const pressKey = async (key, code, type) => cdp("Input.dispatchKeyEvent", { type, key, code });
  const close = async () => {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
    await sleep(200);
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };
  return { cdp, evalJS, navigate, screenshot, pressKey, consoleErrors, pageErrors, close };
}

async function enterWorld(br, player) {
  await br.navigate(`${WEB_URL}/`);
  await br.evalJS(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await br.navigate(`${WEB_URL}/`);
  const clicked = await waitFor(() => br.evalJS(`(() => {
    const b = Array.from(document.querySelectorAll("button")).find((x) => /Vào Thế Giới/i.test(x.textContent || ""));
    if (b) { b.click(); return true; }
    return false;
  })()`), 15000, 200);
  if (!clicked) throw new Error("Could not find Vào Thế Giới button");
  const online = await waitFor(() => br.evalJS(`(() => {
    const eng = window.__IRO_ENGINE__;
    if (!eng) return false;
    const auth = eng.getAuthorityDiagnostics();
    if (auth.mode === "DISCONNECTED") { eng.retryRealtimeReconnect?.(); return false; }
    return auth.mode === "ONLINE" && Boolean(eng.getTerrainDiagnostics);
  })()`), 30000, 400);
  if (!online) throw new Error("GameEngine did not reach ONLINE");
  await sleep(800);
}

async function measureFps(br, durationMs = 1600) {
  return br.evalJS(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const scene = eng.scene;
    const frames = [];
    await new Promise((resolve) => {
      let start = performance.now();
      let last = start;
      const obs = scene.onAfterRenderObservable.add(() => {
        const now = performance.now();
        frames.push(now - last);
        last = now;
        if (now - start >= ${durationMs}) {
          scene.onAfterRenderObservable.remove(obs);
          resolve();
        }
      });
    });
    const total = frames.reduce((a, b) => a + b, 0);
    const sorted = [...frames].sort((a, b) => a - b);
    const avg = total / Math.max(1, frames.length);
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || avg;
    const max = sorted[sorted.length - 1] || avg;
    return {
      frames: frames.length,
      avgFps: 1000 / avg,
      p99FrameMs: p99,
      minFps: 1000 / max,
      avgFrameMs: avg,
      sceneStats: eng.getTerrainDiagnostics().sceneStats,
    };
  })()`);
}

let browser = null;
const benchmarks = [];
let gpuInfo = null;
try {
  const player = await createTestPlayer();
  browser = await launchChromeCdp(9337, "iro-task019e-chrome");
  await enterWorld(browser, player);

  const diag0 = await browser.evalJS(`window.__IRO_ENGINE__.getTerrainDiagnostics()`);
  gpuInfo = { renderer: diag0.renderer, vendor: diag0.vendor };

  // BR01 — Runtime terrain system
  const ts = diag0.terrainStats || {};
  record("BR01", "Floor 1 terrain runtime active with 42 chunks, LOD, water, colliders, textures", 
    diag0.mapId === "floor_01_aethelgard" && ts.chunkCount === 42 &&
    ts.activeLodCounts?.lod0 + ts.activeLodCounts?.lod1 + ts.activeLodCounts?.lod2 === 42 &&
    ts.waterBodyCount === 3 && ts.waterMeshCount === 3 && ts.textureCount === 8 &&
    ts.colliderCount > 0 && ts.vertexCount > 0,
    JSON.stringify(ts));

  // BR02 — Height provider query
  const hInfo = await browser.evalJS(`(() => {
    const t = window.__IRO_ENGINE__.worldManager.getTerrainBuilder();
    return {
      spawn: t.heightProvider.getHeightAt(0, 40),
      hill: t.heightProvider.getHeightAt(58, 56),
      lake: t.heightProvider.getHeightAt(-50, 78),
      river: t.heightProvider.getHeightAt(-42, 60),
      slopeSteep: t.heightProvider.getSlopeAt(58, 56),
      waterDepthLake: t.heightProvider.getWaterDepthAt(-50, 78),
    };
  })()`);
  record("BR02", "TerrainHeightProvider returns flat corridor, real hills, water basins",
    Math.abs(hInfo.spawn) < 0.001 && Math.abs(hInfo.hill) > 0.5 && hInfo.lake < -0.4 &&
    hInfo.waterDepthLake > 0.4, JSON.stringify(hInfo));

  // BR03 — Real player walking on terrain
  await browser.evalJS(`document.querySelector("canvas")?.focus()`);
  const beforeWalk = await browser.evalJS(`(() => { const p = window.__IRO_ENGINE__.character.getPosition(); return { x:p.x,y:p.y,z:p.z }; })()`);
  await browser.pressKey("w", "KeyW", "keyDown");
  await sleep(850);
  const midWalk = await browser.evalJS(`(() => { const e = window.__IRO_ENGINE__; const p = e.character.getPosition(); return { x:p.x,y:p.y,z:p.z, terrainH:e.worldManager.getTerrainBuilder().heightProvider.getHeightAt(p.x,p.z) }; })()`);
  await browser.screenshot("10_player_walking.png");
  await browser.pressKey("w", "KeyW", "keyUp");
  await sleep(250);
  const moved = Math.hypot(midWalk.x - beforeWalk.x, midWalk.z - beforeWalk.z);
  record("BR03", "Player walks with real keyboard input and stays grounded on terrain",
    moved > 0.5 && Math.abs(midWalk.y - midWalk.terrainH) < 0.08,
    `moved=${moved.toFixed(2)}m y=${midWalk.y.toFixed(3)} terrain=${midWalk.terrainH.toFixed(3)}`);

  // BR04 — Jump / fall preserved
  await browser.pressKey(" ", "Space", "keyDown");
  await sleep(60);
  await browser.pressKey(" ", "Space", "keyUp");
  await sleep(180);
  const jumpY = await browser.evalJS(`window.__IRO_ENGINE__.character.getPosition().y`);
  await sleep(1300);
  const landInfo = await browser.evalJS(`(() => { const e=window.__IRO_ENGINE__; const p=e.character.getPosition(); return { y:p.y, h:e.worldManager.getTerrainBuilder().heightProvider.getHeightAt(p.x,p.z) }; })()`);
  record("BR04", "Jump/fall physics preserved and lands back on terrain surface",
    jumpY > 0.25 && Math.abs(landInfo.y - landInfo.h) < 0.08,
    `jumpY=${jumpY.toFixed(2)} landY=${landInfo.y.toFixed(3)} terrain=${landInfo.h.toFixed(3)}`);

  // Freeze simulation for deterministic screenshots & benchmarks
  await browser.evalJS(`window.__IRO_ENGINE__.setDebugFrozenSimulation(true)`);

  const shot = async (file, x, z, alpha, beta, radius) => {
    await browser.evalJS(`(() => {
      const e = window.__IRO_ENGINE__;
      e.teleportDebug(${x}, ${z});
      e.setDebugCameraPose(${alpha}, ${beta}, ${radius});
    })()`);
    await sleep(450);
    await browser.screenshot(file);
  };

  await shot("01_sanctuary_capital.png", 0, -2, -Math.PI / 2, 1.18, 15);
  await shot("02_emerald_outskirts.png", 0, 46, -Math.PI / 2, 1.16, 15);
  await shot("03_silverbrook_river.png", -28, 60, 0, 1.16, 16);
  await shot("04_mirrowater_lake.png", -34, 78, 0, 1.12, 17);
  await shot("05_lumina_forest_ground.png", 0, 86, -Math.PI / 2, 1.18, 14);
  await shot("06_ancient_ruins.png", 0, 112, -Math.PI / 2, 1.16, 15);

  // Debug visualizations
  await browser.evalJS(`(() => { const e=window.__IRO_ENGINE__; e.teleportDebug(0, 50); e.setDebugCameraPose(-Math.PI/2, 1.15, 18); e.setTerrainDebugMode("height"); })()`);
  await browser.screenshot("07_debug_height.png");
  await browser.evalJS(`window.__IRO_ENGINE__.setTerrainDebugMode("material")`);
  await browser.screenshot("08_debug_material.png");
  await browser.evalJS(`window.__IRO_ENGINE__.setTerrainDebugMode("lod")`);
  await browser.screenshot("09_debug_lod.png");
  await browser.evalJS(`window.__IRO_ENGINE__.setTerrainDebugMode("off")`);

  // Hill viewpoint + running area
  const hillPoint = await browser.evalJS(`(() => {
    const t = window.__IRO_ENGINE__.worldManager.getTerrainBuilder();
    let best = { x: 58, z: 56, h: t.heightProvider.getHeightAt(58, 56) };
    for (let z = 10; z <= 70; z += 6) for (let x = 48; x <= 62; x += 4) {
      const h = t.heightProvider.getHeightAt(x, z);
      if (h > best.h) best = { x, z, h };
    }
    return best;
  })()`);
  await shot("11_running_on_hills.png", hillPoint.x, hillPoint.z, -Math.PI / 2, 0.9, 16);
  await shot("12_near_river.png", -30, 78, 0.35, 1.12, 15);
  await shot("13_floor1_overview.png", 0, 54, -Math.PI / 2, 0.52, 95);

  // BR05 — Slope limit + teleport onto hill uses true height, not fixed y=0
  const hillInfo = await browser.evalJS(`(() => {
    const e = window.__IRO_ENGINE__;
    e.teleportDebug(${hillPoint.x}, ${hillPoint.z});
    const p = e.character.getPosition();
    const t = e.worldManager.getTerrainBuilder();
    return {
      y: p.y,
      terrainH: t.heightProvider.getHeightAt(${hillPoint.x}, ${hillPoint.z}),
      slope: t.heightProvider.getSlopeAt(${hillPoint.x}, ${hillPoint.z}),
    };
  })()`);
  record("BR05", "Player stands at real terrain elevation on hills and slope limit API active",
    Math.abs(hillInfo.y - hillInfo.terrainH) < 0.001 &&
    typeof (await browser.evalJS(`typeof window.__IRO_ENGINE__.worldManager.getTerrainBuilder().heightProvider.getSlopeAt`)) === "string" &&
    (await browser.evalJS(`typeof window.__IRO_ENGINE__.physics.constrainToWalkableSlope`)) === "function",
    `hill(${hillPoint.x},${hillPoint.z}) y=${hillInfo.y.toFixed(2)} slope=${hillInfo.slope.toFixed(2)}`);

  // BR06 — Benchmarks across areas
  const scenarioPoints = [
    ["sanctuary_capital", 0, -2],
    ["emerald_outskirts", 0, 50],
    ["lumina_forest", 0, 88],
    ["ancient_ruins", 0, 115],
  ];
  for (const [name, x, z] of scenarioPoints) {
    await browser.evalJS(`(() => { const e=window.__IRO_ENGINE__; e.teleportDebug(${x}, ${z}); e.setDebugCameraPose(-Math.PI/2, 1.15, 15); })()`);
    await sleep(500);
    const m = await measureFps(browser, 1600);
    benchmarks.push({ scenario: name, ...m });
  }

  // BR07 — 20 load/unload cycles leak check (terrain + map resource cleanup)
  const cycle = await browser.evalJS(`(async () => {
    const e = window.__IRO_ENGINE__;
    const wm = e.worldManager;
    const before = e.getTerrainDiagnostics().sceneStats;
    const beforePhysics = e.getTerrainDiagnostics().physicsStats;
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) {
      wm.loadMap("dungeon_aethelgard_ruins");
      wm.loadMap("floor_01_aethelgard");
      await new Promise((r) => setTimeout(r, 15));
    }
    const ms = performance.now() - t0;
    await new Promise((r) => setTimeout(r, 250));
    const afterDiag = e.getTerrainDiagnostics();
    return { before, after: afterDiag.sceneStats, beforePhysics, afterPhysics: afterDiag.physicsStats, ms, terrainAfter: afterDiag.terrainStats };
  })()`);
  benchmarks.push({ scenario: "20_load_unload_cycles", durationMs: cycle.ms, avgMsPerCycle: cycle.ms / 20 });
  const meshDelta = cycle.after.meshes - cycle.before.meshes;
  const matDelta = cycle.after.materials - cycle.before.materials;
  const texDelta = cycle.after.textures - cycle.before.textures;
  record("BR07", "20 terrain map load/unload cycles produce zero resource leaks",
    meshDelta === 0 && matDelta === 0 && texDelta === 0 &&
    cycle.terrainAfter?.chunkCount === 42 && cycle.terrainAfter?.waterMeshCount === 3,
    `delta meshes=${meshDelta} materials=${matDelta} textures=${texDelta}; ${(cycle.ms / 20).toFixed(1)}ms/cycle; terrain chunks=${cycle.terrainAfter?.chunkCount}`);

  // Restore simulation
  await browser.evalJS(`window.__IRO_ENGINE__.setDebugFrozenSimulation(false)`);

  // BR08 — zero errors
  record("BR08", "Zero console errors and zero uncaught page errors",
    browser.consoleErrors.length === 0 && browser.pageErrors.length === 0,
    `consoleErrors=${browser.consoleErrors.length} pageErrors=${browser.pageErrors.length}`);

  const passed = results.filter((r) => r.pass).length;
  const summary = {
    task: "TASK_019-E",
    timestamp: new Date().toISOString(),
    gpuInfo,
    resolution: "1366x768",
    browser: "Chrome headless ANGLE D3D11 WebGL2",
    passed,
    failed: results.length - passed,
    total: results.length,
    benchmarks,
    lifecycle: cycle,
    results,
    consoleErrors: browser.consoleErrors,
    pageErrors: browser.pageErrors,
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "task019e-results.json"), JSON.stringify(summary, null, 2));
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "browser-tests.log"),
    results.map((r) => `${r.id} ${r.pass ? "PASS" : "FAIL"} — ${r.name}: ${r.detail}`).join("\n") + `\n\nTOTAL: ${passed}/${results.length} PASS\n`,
  );
  fs.writeFileSync(path.join(EVIDENCE_DIR, "benchmark.json"), JSON.stringify({
    task: "TASK_019-E",
    timestamp: summary.timestamp,
    gpuInfo,
    resolution: "1366x768",
    browser: "Chrome ANGLE D3D11 WebGL2",
    scenarios: benchmarks,
    lifecycle: { cycles: 20, ...cycle },
  }, null, 2));
  console.log(`\nBROWSER TOTAL: ${passed}/${results.length} PASS`);
  process.exitCode = passed === results.length ? 0 : 1;
} catch (err) {
  console.error("FATAL:", err);
  fs.writeFileSync(path.join(EVIDENCE_DIR, "task019e-results.json"), JSON.stringify({
    task: "TASK_019-E",
    timestamp: new Date().toISOString(),
    fatalError: err instanceof Error ? err.stack || err.message : String(err),
    results,
    benchmarks,
    consoleErrors: browser?.consoleErrors ?? [],
    pageErrors: browser?.pageErrors ?? [],
  }, null, 2));
  process.exitCode = 1;
} finally {
  await browser?.close();
}
