/**
 * TASK 019-F — Floor 1 Sanctuary Capital Runtime, Visual Evidence & Benchmark Verification.
 * Real Chrome (ANGLE D3D11 WebGL2), Vite :5173, API :3001, Colyseus :2567, PostgreSQL 17.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019f");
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
  const username = `t19f_${suffix}`;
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

async function measureBenchmark(evalJs, label, durationMs = 2000) {
  await sleep(600); // Warmup
  const samples = await evalJs(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const fpsSamples = [];
    const t0 = performance.now();
    let last = t0;
    while (performance.now() - t0 < ${durationMs}) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (dt > 0) fpsSamples.push(1000 / dt);
    }
    const d = eng.getCityDiagnostics();
    const avg = fpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, fpsSamples.length);
    const min = Math.min(...fpsSamples);
    return {
      label: ${JSON.stringify(label)},
      frames: fpsSamples.length,
      fpsAvg: +avg.toFixed(1),
      fpsMin: +min.toFixed(1),
      meshes: d.sceneStats.meshes,
      activeMeshes: d.sceneStats.activeMeshes,
      materials: d.sceneStats.materials,
      textures: d.sceneStats.textures,
      heapMB: d.heapMB,
      activeLodCounts: d.cityStats?.activeLodCounts ?? null,
    };
  })()`);
  return samples;
}

async function main() {
  const player = await createTestPlayer();
  const browser = await launchChromeCdp(9326, "iro_task019f_chrome");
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
        return auth.mode === "ONLINE" && Boolean(eng.getCityDiagnostics?.().cityStats);
      })()`),
      30000,
      400,
    );
    if (!ready) throw new Error("GameEngine / CityWorldBuilder did not initialize");
    await sleep(1000);

    // 1. City Diagnostics & Collider Parity
    const diag = await browser.evalJs(`window.__IRO_ENGINE__.getCityDiagnostics()`);
    const cs = diag.cityStats;
    const ps = diag.physicsStats;
    record(
      "CB01",
      "CityWorldBuilder active with 700x700 footprint, 8 districts, 10 landmarks, 100+ buildings",
      cs &&
        cs.footprintWidth === 700 &&
        cs.footprintDepth === 700 &&
        cs.districtCount === 8 &&
        cs.landmarkCount === 10 &&
        cs.buildingCount >= 100,
      `city=${cs?.name}, districts=${cs?.districtCount}, landmarks=${cs?.landmarkCount}, buildings=${cs?.buildingCount}, meshes=${cs?.meshCount}`,
    );
    record(
      "CB02",
      "Playable Floor 1 collider parity preserved (5 platforms, shared city+dungeon boxes, shared cylinders)",
      ps.platformCount === 5 && ps.boxColliderCount >= 145 && ps.cylinderColliderCount >= 105,
      `platforms=${ps.platformCount}, boxes=${ps.boxColliderCount}, cylinders=${ps.cylinderColliderCount}`,
    );

    // 2. Player Walking through Sanctuary Plaza + Screenshot 08 (walk NE toward Aeliana at (3.4, 0, -4.2))
    const startPos = await browser.evalJs(`window.__IRO_ENGINE__.getCityDiagnostics().player`);
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW" });
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "d", code: "KeyD" });
    await sleep(650);
    await browser.screenshot("08_player_walking_city.png");
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW" });
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "d", code: "KeyD" });
    await sleep(400);
    const walkedPos = await browser.evalJs(`window.__IRO_ENGINE__.getCityDiagnostics().player`);
    const movedDist = Math.hypot(walkedPos.x - startPos.x, walkedPos.z - startPos.z);
    record(
      "CB03",
      "Player walks cleanly through Sanctuary Plaza without falling or snagging",
      movedDist > 2.5 && Math.abs(walkedPos.y) < 0.25,
      `moved=${movedDist.toFixed(2)}m, pos=(${walkedPos.x.toFixed(2)}, ${walkedPos.y.toFixed(2)}, ${walkedPos.z.toFixed(2)})`,
    );

    // 3. NPC Interaction (Aeliana at (3.4, 0, -4.2)) + Screenshot 09
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "e", code: "KeyE" });
    await sleep(100);
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "e", code: "KeyE" });
    await sleep(650);
    const npcText = await browser.evalJs(`document.body.innerText`);
    const npcOpened = /Aeliana/i.test(npcText) && /Nhiệm vụ|Chào mừng|Aethelgard|Đóng/i.test(npcText);
    await browser.screenshot("09_npc_interaction.png");
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
    await sleep(80);
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
    await sleep(350);
    record("CB04", "NPC Aeliana interaction works cleanly in new city", npcOpened, `dialogueVisible=${npcOpened}`);

    // 4. Benchmark: City Plaza + Screenshot 02
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 3, 2, -Math.PI / 2, 1.18, 28)`);
    await sleep(500);
    await browser.screenshot("02_main_plaza.png");
    benchmarks.push(await measureBenchmark(browser.evalJs, "City Plaza"));

    // 5. Screenshot 07: Monumental North Gate
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 5, 32, -Math.PI / 2, 1.25, 24)`);
    await sleep(450);
    await browser.screenshot("07_city_gate.png");

    // 6. Screenshot 04 + Benchmark: Market District (Dawnmarket at (115, -235))
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(115, 8, -235, -Math.PI * 0.72, 1.05, 68)`);
    await sleep(500);
    const marketDiag = await browser.evalJs(`window.__IRO_ENGINE__.getCityDiagnostics()`);
    await browser.screenshot("04_market_district.png");
    benchmarks.push(await measureBenchmark(browser.evalJs, "Market District"));

    // 7. Screenshot 05 + Benchmark: Residential District (at (-255, -195))
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(-255, 8, -195, -Math.PI * 0.35, 1.05, 72)`);
    await sleep(500);
    const resDiag = await browser.evalJs(`window.__IRO_ENGINE__.getCityDiagnostics()`);
    await browser.screenshot("05_residential_district.png");
    benchmarks.push(await measureBenchmark(browser.evalJs, "Residential District"));

    // 8. Screenshot 06: Cathedral of Dawn (at (-145, -425))
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(-145, 22, -425, Math.PI * 0.42, 1.12, 95)`);
    await sleep(500);
    await browser.screenshot("06_cathedral.png");

    // 9. Screenshot 03: Dawnspire Citadel (Central Castle at (0, -560))
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 38, -560, Math.PI * 0.5, 1.18, 138)`);
    await sleep(500);
    await browser.screenshot("03_central_castle.png");

    // 10. Screenshot 01 + Benchmark: Full City Aerial Overview (700m x 700m)
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 15, -315, Math.PI * 0.5, 0.72, 520)`);
    await sleep(600);
    await browser.screenshot("01_aerial_city_overview.png");
    benchmarks.push(await measureBenchmark(browser.evalJs, "Full City Aerial"));

    // 11. Benchmark: Camera Flythrough across 5 districts
    const flyBench = await browser.evalJs(`(async () => {
      const eng = window.__IRO_ENGINE__;
      const stops = [
        [0, 10, -20, Math.PI * 0.5, 1.1, 60],
        [115, 12, -235, Math.PI * 0.3, 1.0, 75],
        [-145, 22, -425, Math.PI * 0.4, 1.05, 95],
        [0, 36, -560, Math.PI * 0.5, 1.1, 135],
        [-255, 12, -195, Math.PI * 0.65, 1.0, 75],
      ];
      const fpsSamples = [];
      for (const s of stops) {
        eng.setDebugCameraLookAt(s[0], s[1], s[2], s[3], s[4], s[5]);
        let last = performance.now();
        for (let i = 0; i < 24; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          const now = performance.now();
          if (now > last) fpsSamples.push(1000 / (now - last));
          last = now;
        }
      }
      const d = eng.getCityDiagnostics();
      const avg = fpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, fpsSamples.length);
      return {
        label: "Camera Flythrough",
        frames: fpsSamples.length,
        fpsAvg: +avg.toFixed(1),
        fpsMin: +Math.min(...fpsSamples).toFixed(1),
        meshes: d.sceneStats.meshes,
        activeMeshes: d.sceneStats.activeMeshes,
        materials: d.sceneStats.materials,
        textures: d.sceneStats.textures,
        heapMB: d.heapMB,
      };
    })()`);
    benchmarks.push(flyBench);

    // 12. Verify LOD Transitions between Market & Residential viewpoints
    const marketLod = marketDiag.cityStats?.districts?.find((d) => d.id === "COMMERCIAL_DISTRICT")?.activeLod;
    const resLodAtMarket = marketDiag.cityStats?.districts?.find((d) => d.id === "RESIDENTIAL_DISTRICT")?.activeLod;
    const resLodAtRes = resDiag.cityStats?.districts?.find((d) => d.id === "RESIDENTIAL_DISTRICT")?.activeLod;
    record(
      "CB05",
      "City LOD transitions dynamically with camera distance",
      marketLod === 0 && resLodAtMarket >= 1 && resLodAtRes === 0,
      `marketLod@market=${marketLod}, resLod@market=${resLodAtMarket}, resLod@res=${resLodAtRes}`,
    );

    // 13. 20-cycle Map Load/Unload Resource Leak & Collider Stability Check
    await browser.evalJs(`window.__IRO_ENGINE__.setDebugFrozenSimulation(false)`);
    const leakResult = await browser.evalJs(`(() => {
      const eng = window.__IRO_ENGINE__;
      const wm = eng.worldManager;
      wm.loadMap("dungeon_aethelgard_ruins");
      wm.loadMap("floor_01_aethelgard");
      const before = eng.getCityDiagnostics();
      for (let i = 0; i < 20; i++) {
        wm.loadMap("dungeon_aethelgard_ruins");
        wm.loadMap("floor_01_aethelgard");
      }
      const after = eng.getCityDiagnostics();
      return {
        beforeMeshes: before.sceneStats.meshes,
        afterMeshes: after.sceneStats.meshes,
        beforeMaterials: before.sceneStats.materials,
        afterMaterials: after.sceneStats.materials,
        beforeTextures: before.sceneStats.textures,
        afterTextures: after.sceneStats.textures,
        beforeColliders: before.physicsStats,
        afterColliders: after.physicsStats,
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
      "CB06",
      "20-cycle Floor 1 <-> Dungeon load/unload has 0 mesh/material/texture/collider leaks",
      zeroLeaks,
      `meshes=${leakResult.beforeMeshes}->${leakResult.afterMeshes}, mats=${leakResult.beforeMaterials}->${leakResult.afterMaterials}, tex=${leakResult.beforeTextures}->${leakResult.afterTextures}, cyl=${leakResult.beforeColliders.cylinderColliderCount}->${leakResult.afterColliders.cylinderColliderCount}`,
    );

    // 14. Zero console/page errors
    record(
      "CB07",
      "Zero console errors and zero page errors",
      browser.consoleErrors.length === 0 && browser.pageErrors.length === 0,
      `consoleErrors=${browser.consoleErrors.length}, pageErrors=${browser.pageErrors.length}`,
    );

    const reportJson = {
      timestamp: new Date().toISOString(),
      gpuRenderer: diag.renderer,
      resolution: "1366x768",
      browser: "Google Chrome (ANGLE D3D11 WebGL2)",
      cityStats: cs,
      leakResult,
      benchmarks,
      results,
    };
    fs.writeFileSync(path.join(EVIDENCE_DIR, "benchmark.json"), JSON.stringify(reportJson, null, 2));
  } finally {
    browser.close();
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\nBrowser Summary: ${results.length - failed.length}/${results.length} PASS`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
