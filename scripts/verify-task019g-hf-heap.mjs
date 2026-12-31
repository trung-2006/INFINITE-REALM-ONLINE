/**
 * TASK 019-G-HF — Memory & JS Heap Lifecycle Verification (20 / 50 / 100 cycles + controlled GC).
 * Uses Chrome --js-flags=--expose-gc ONLY in this test harness (never in production code).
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
  const username = `t19ghf_h_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `GHF_${suffix.slice(-4)}`, className: "Swordsman" },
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
  const ws = new WebSocket(targetWsUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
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
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("HeapProfiler.enable");
  return {
    cdp,
    evalJs,
    close: () => {
      try { ws.close(); } catch {}
      try { proc.kill(); } catch {}
    },
  };
}

const SNAPSHOT_EXPR = `(() => {
  const eng = window.__IRO_ENGINE__;
  const s = eng.scene;
  const perf = performance;
  const heapMB = perf.memory ? +(perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2) : null;
  const totalHeapMB = perf.memory ? +(perf.memory.totalJSHeapSize / (1024 * 1024)).toFixed(2) : null;
  const ps = eng.physics.getStats();
  return {
    mapId: eng.worldManager.getActiveMapConfig().id,
    heapMB,
    totalHeapMB,
    gcExposed: typeof globalThis.gc === "function",
    meshes: s.meshes.length,
    geometries: s.geometries.length,
    materials: s.materials.length,
    multiMaterials: s.multiMaterials.length,
    textures: s.textures.length,
    transformNodes: s.transformNodes.length,
    lights: s.lights.length,
    beforeRenderObs: s.onBeforeRenderObservable.observers.length,
    afterRenderObs: s.onAfterRenderObservable.observers.length,
    colliders: ps,
  };
})()`;

async function triggerGcAndSnapshot(br, label) {
  await br.cdp("HeapProfiler.collectGarbage");
  await br.evalJs(`(() => { if (typeof globalThis.gc === "function") { globalThis.gc(); globalThis.gc(); } })()`);
  await sleep(300);
  await br.cdp("HeapProfiler.collectGarbage");
  await sleep(200);
  const snap = await br.evalJs(SNAPSHOT_EXPR);
  console.log(`[${label}] heap=${snap.heapMB}MB (total=${snap.totalHeapMB}MB) | meshes=${snap.meshes} geom=${snap.geometries} mat=${snap.materials} multiMat=${snap.multiMaterials} tex=${snap.textures} tn=${snap.transformNodes} lights=${snap.lights} obs=${snap.beforeRenderObs}/${snap.afterRenderObs} cyl=${snap.colliders.cylinderColliderCount}`);
  return { label, ...snap };
}

async function runCyclesAsync(br, count) {
  const t0 = Date.now();
  for (let i = 0; i < count; i++) {
    await br.evalJs(`(() => {
      const wm = window.__IRO_ENGINE__.worldManager;
      wm.loadMap("dungeon_aethelgard_ruins");
      wm.loadMap("floor_01_aethelgard");
    })()`);
    // Yield briefly every 5 cycles so browser event loop & WebGL command buffer flush naturally
    if ((i + 1) % 5 === 0) {
      await sleep(30);
    }
  }
  return Date.now() - t0;
}

const player = await createTestPlayer();
const br = await launchChromeCdp(9334, "iro_task019ghf_heap");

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
    () => br.evalJs(`Boolean(window.__IRO_ENGINE__ && window.__IRO_ENGINE__.getFoliageDiagnostics?.().foliageStats)`),
    30000,
    300,
  );
  if (!ready) throw new Error("Engine did not initialize");
  await sleep(800);
  await br.evalJs(`window.__IRO_ENGINE__.setDebugFrozenSimulation(true)`);

  // A. Before test (initial Floor 1)
  const beforeTest = await triggerGcAndSnapshot(br, "before_test_post_gc");

  // B. Single Dungeon -> Floor 1 warmup transition
  await br.evalJs(`void window.__IRO_ENGINE__.worldManager.loadMap("dungeon_aethelgard_ruins")`);
  const inDungeon = await triggerGcAndSnapshot(br, "in_dungeon_post_gc");
  await br.evalJs(`void window.__IRO_ENGINE__.worldManager.loadMap("floor_01_aethelgard")`);
  const afterWarmup = await triggerGcAndSnapshot(br, "after_warmup_post_gc");

  // C. 20 cycles (cumulative 20)
  const ms20 = await runCyclesAsync(br, 20);
  const after20PreGc = { label: "after_20_pre_gc", ...(await br.evalJs(SNAPSHOT_EXPR)) };
  console.log(`[after_20_pre_gc] heap=${after20PreGc.heapMB}MB | meshes=${after20PreGc.meshes} geom=${after20PreGc.geometries} tex=${after20PreGc.textures}`);
  const after20PostGc = await triggerGcAndSnapshot(br, "after_20_post_gc");

  // D. +30 cycles (cumulative 50)
  const ms30 = await runCyclesAsync(br, 30);
  const after50PreGc = { label: "after_50_pre_gc", ...(await br.evalJs(SNAPSHOT_EXPR)) };
  console.log(`[after_50_pre_gc] heap=${after50PreGc.heapMB}MB | meshes=${after50PreGc.meshes} geom=${after50PreGc.geometries} tex=${after50PreGc.textures}`);
  const after50PostGc = await triggerGcAndSnapshot(br, "after_50_post_gc");

  // E. +50 cycles (cumulative 100)
  const ms50 = await runCyclesAsync(br, 50);
  const after100PreGc = { label: "after_100_pre_gc", ...(await br.evalJs(SNAPSHOT_EXPR)) };
  console.log(`[after_100_pre_gc] heap=${after100PreGc.heapMB}MB | meshes=${after100PreGc.meshes} geom=${after100PreGc.geometries} tex=${after100PreGc.textures}`);
  const after100PostGc = await triggerGcAndSnapshot(br, "after_100_post_gc");

  const resourcesStable = [after20PostGc, after50PostGc, after100PostGc].every(
    (s) =>
      s.meshes === afterWarmup.meshes &&
      s.geometries === afterWarmup.geometries &&
      s.materials === afterWarmup.materials &&
      s.multiMaterials === afterWarmup.multiMaterials &&
      s.textures === afterWarmup.textures &&
      s.transformNodes === afterWarmup.transformNodes &&
      s.lights === afterWarmup.lights &&
      s.beforeRenderObs === afterWarmup.beforeRenderObs &&
      s.afterRenderObs === afterWarmup.afterRenderObs &&
      s.colliders.boxColliderCount === afterWarmup.colliders.boxColliderCount &&
      s.colliders.cylinderColliderCount === afterWarmup.colliders.cylinderColliderCount &&
      s.colliders.platformCount === afterWarmup.colliders.platformCount,
  );

  // Plateau check: post-GC heap delta from warmup to 100 cycles < 25 MB, and 50->100 growth < 10 MB
  const deltaWarmupTo100 = +(after100PostGc.heapMB - afterWarmup.heapMB).toFixed(2);
  const delta20To100 = +(after100PostGc.heapMB - after20PostGc.heapMB).toFixed(2);
  const delta50To100 = +(after100PostGc.heapMB - after50PostGc.heapMB).toFixed(2);
  const heapPlateau = deltaWarmupTo100 < 25 && delta50To100 < 10;

  const payload = {
    timestamp: new Date().toISOString(),
    gcExposed: beforeTest.gcExposed,
    timingsMs: { cycles20: ms20, cyclesNext30: ms30, cyclesNext50: ms50 },
    snapshots: {
      beforeTest,
      inDungeon,
      afterWarmup,
      after20PreGc,
      after20PostGc,
      after50PreGc,
      after50PostGc,
      after100PreGc,
      after100PostGc,
    },
    deltasMB: {
      warmupTo100PostGc: deltaWarmupTo100,
      cycles20To100PostGc: delta20To100,
      cycles50To100PostGc: delta50To100,
    },
    resourcesStable,
    heapPlateau,
    pass: resourcesStable && heapPlateau,
  };

  fs.writeFileSync(path.join(EVIDENCE_DIR, "heap-lifecycle.json"), JSON.stringify(payload, null, 2));
  fs.writeFileSync(path.join(EVIDENCE_DIR, "snapshot-20-cycles.json"), JSON.stringify({ preGc: after20PreGc, postGc: after20PostGc }, null, 2));
  fs.writeFileSync(path.join(EVIDENCE_DIR, "snapshot-50-cycles.json"), JSON.stringify({ preGc: after50PreGc, postGc: after50PostGc }, null, 2));
  fs.writeFileSync(path.join(EVIDENCE_DIR, "snapshot-100-cycles.json"), JSON.stringify({ preGc: after100PreGc, postGc: after100PostGc }, null, 2));

  console.log(`\n[RESULT] resourcesStable=${resourcesStable} heapPlateau=${heapPlateau} (warmup->100: ${deltaWarmupTo100}MB, 50->100: ${delta50To100}MB) => ${payload.pass ? "PASS" : "FAIL"}`);
  process.exit(payload.pass ? 0 : 1);
} finally {
  br.close();
}
