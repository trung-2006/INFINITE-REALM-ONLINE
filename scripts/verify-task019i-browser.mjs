/**
 * TASK 019-I — Live Chrome GPU + PostgreSQL 17 + 2-Client Multiplayer E2E Suite (WIB01-WIB08):
 * Floor 1 Interactables, Resource Gathering, Exploration Lore, Treasure Chest,
 * 2-Client Contention Sync, Reload Duplicate-Reward Prevention, 20-Cycle Post-GC Lifecycle & Perf.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019i");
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

async function createTestPlayer(prefix) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `${prefix}_${suffix}`;
  const email = `${username}@iro.test`;
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password: "Password123!" });
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `T19I_${suffix.slice(-4)}`, className: "Swordsman" },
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

async function loginIntoWorld(br, token) {
  await br.cdp("Page.navigate", { url: `${WEB_URL}/` });
  await sleep(500);
  await br.evalJs(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(token)})`);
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
      return auth.mode === "ONLINE" && eng.getWorldInteractionDiagnostics?.().interactableCount === 16;
    })()`),
    30000,
    300,
  );
  if (!ready) throw new Error("GameEngine / WorldInteractionService did not initialize");
  await sleep(700);
}

/** Walk with real WASD KeyboardEvents toward target (tx, tz) until within tolerance */
async function walkToTarget(br, tx, tz, tolerance = 2.0, maxMs = 15000) {
  const start = Date.now();
  const held = { KeyW: false, KeyS: false, KeyA: false, KeyD: false, ShiftLeft: false };
  const setKeys = async (next) => {
    const ops = [];
    for (const [code, want] of Object.entries(next)) {
      if (held[code] !== want) {
        held[code] = want;
        ops.push({ code, type: want ? "keydown" : "keyup" });
      }
    }
    if (ops.length > 0) {
      await br.evalJs(`(() => {
        for (const op of ${JSON.stringify(ops)}) {
          window.dispatchEvent(new KeyboardEvent(op.type, { code: op.code, key: op.code.replace("Key","").toLowerCase(), bubbles: true }));
        }
      })()`);
    }
  };

  while (Date.now() - start < maxMs) {
    const pos = await br.evalJs(`(() => {
      const e = window.__IRO_ENGINE__;
      e.camera.camera.alpha = -Math.PI / 2;
      e.camera.camera.beta = 1.2;
      const p = e.character.getPosition();
      return { x: p.x, z: p.z };
    })()`);
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tolerance) break;
    await setKeys({
      KeyW: dz > 0.4,
      KeyS: dz < -0.4,
      KeyD: dx > 0.4,
      KeyA: dx < -0.4,
      ShiftLeft: dist > 5.5,
    });
    await sleep(90);
  }
  await setKeys({ KeyW: false, KeyS: false, KeyA: false, KeyD: false, ShiftLeft: false });
  await sleep(300);
}

const pA = await createTestPlayer("t19ia");
const pB = await createTestPlayer("t19ib");
const brA = await launchChromeCdp(9351, "iro_task019i_a");
const brB = await launchChromeCdp(9352, "iro_task019i_b");
let perfBench = null;

try {
  await loginIntoWorld(brA, pA.token);
  await loginIntoWorld(brB, pB.token);

  // WIB01: 16 Floor 1 interactables loaded & HUD badge visible
  const diag0 = await brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics()`);
  const badgeText = await brA.evalJs(`document.querySelector('[data-testid="world-exploration-badge"]')?.textContent ?? ""`);
  record(
    "WIB01",
    "Floor 1 loads 16 interactables across 4 biomes with Exploration HUD badge",
    diag0.interactableCount === 16 && /0\/16/.test(badgeText),
    `count=${diag0.interactableCount}, badge="${badgeText}"`,
  );

  // WIB02: Walk to Sanctuary Capital Exploration Point (6.5, -14.5), inspect lore & verify PG persistence
  await walkToTarget(brA, 6.5, -14.5, 1.8, 14000);
  const promptExp = await brA.evalJs(`document.querySelector('[data-testid="world-interact-prompt"]')?.textContent ?? ""`);
  await brA.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  const loreShown = await waitFor(
    () => brA.evalJs(`Boolean(document.querySelector('[data-testid="world-lore-modal"]'))`),
    6000,
    150,
  );
  await brA.screenshot("01_exploration_lore.png");
  await brA.evalJs(`window.__IRO_ENGINE__.closeWorldLoreModal()`);
  await sleep(800);
  const discAfterExp = await apiJson(`/api/characters/${pA.character.id}/discoveries`, "GET", null, pA.token);
  record(
    "WIB02",
    "Player walks to Sanctuary Exploration Point, reads lore & persists discovery in PostgreSQL",
    Boolean(promptExp) && Boolean(loreShown) && discAfterExp.discoveries.some((d) => d.interactableId === "int_f1_city_tablet_01"),
    `prompt="${promptExp.slice(0, 40)}", lore=${Boolean(loreShown)}, pgCount=${discAfterExp.discoveries.length}`,
  );

  // WIB03: Walk to Gate District Treasure Chest (10.5, 21.0), open once & verify duplicate blocked
  await walkToTarget(brA, 10.5, 21.0, 2.2, 15000);
  await brA.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  const chestOpened = await waitFor(
    () => brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_chest_common_01"] === "OPENED"`),
    6000,
    150,
  );
  await brA.screenshot("02_treasure_chest_opened.png");
  await sleep(900);
  const charAfterChest1 = await apiJson(`/api/characters/${pA.character.id}`, "GET", null, pA.token);
  // Attempt duplicate open directly via realtime transport
  await brA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendWorldInteractComplete("int_f1_city_chest_common_01", "dup_chest_req_99")`);
  await sleep(700);
  const charAfterChestDup = await apiJson(`/api/characters/${pA.character.id}`, "GET", null, pA.token);
  record(
    "WIB03",
    "Treasure chest opens with server loot/gold in PostgreSQL & rejects duplicate open",
    Boolean(chestOpened) &&
      charAfterChest1.character.gold === 40 &&
      charAfterChestDup.character.gold === 40,
    `opened=${Boolean(chestOpened)}, gold=${charAfterChest1.character.gold}->dup=${charAfterChestDup.character.gold}`,
  );

  // WIB04: 2-Client Multiplayer Contention on same Resource Node (-10.5, 21.0)
  await walkToTarget(brA, -10.5, 21.0, 2.2, 12000);
  await walkToTarget(brB, -10.5, 21.0, 2.2, 15000);
  // Both players trigger gather at the exact same time!
  await Promise.all([
    brA.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`),
    brB.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`),
  ]);
  await sleep(450);
  await brA.screenshot("03_resource_gathering_bar.png");
  // Wait for 1000ms gather completion + server broadcast sync
  await waitFor(
    async () => {
      const sA = await brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"]`);
      const sB = await brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"]`);
      return sA === "DEPLETED" && sB === "DEPLETED";
    },
    6000,
    200,
  );
  await sleep(600);
  const stateA = await brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"]`);
  const stateB = await brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"]`);
  const discA = await apiJson(`/api/characters/${pA.character.id}/discoveries`, "GET", null, pA.token);
  const discB = await apiJson(`/api/characters/${pB.character.id}/discoveries`, "GET", null, pB.token);
  const aWon = discA.discoveries.some((d) => d.interactableId === "int_f1_city_relic_01");
  const bWon = discB.discoveries.some((d) => d.interactableId === "int_f1_city_relic_01");
  record(
    "WIB04",
    "2-Client simultaneous gather awards strictly 1 player & syncs DEPLETED state to both",
    stateA === "DEPLETED" && stateB === "DEPLETED" && (aWon !== bWon),
    `stateA=${stateA}, stateB=${stateB}, aWon=${aWon}, bWon=${bWon}`,
  );

  // WIB05: Walk to Emerald Outskirts Tree (9.5, 42.0) & gather Timber
  await walkToTarget(brA, 9.5, 42.0, 2.2, 14000);
  await brA.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  const treeDone = await waitFor(
    () => brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_outskirts_tree_01"] === "DEPLETED"`),
    6000,
    200,
  );
  await brA.screenshot("04_outskirts_tree_gathered.png");
  await sleep(800);
  const charAfterTree = await apiJson(`/api/characters/${pA.character.id}`, "GET", null, pA.token);
  const hasTimber = charAfterTree.character.inventory.items.some((i) => i.itemId === "item_aethelgard_timber");
  record(
    "WIB05",
    "Emerald Outskirts resource tree gathered with real walking & Timber persisted in Inventory",
    Boolean(treeDone) && hasTimber,
    `treeDepleted=${Boolean(treeDone)}, hasTimber=${hasTimber}`,
  );

  // WIB06: Reload / Reconnect cleanly in Sanctuary Plaza restores discovery progress from PostgreSQL & prevents duplicate rewards
  const goldBeforeReload = charAfterTree.character.gold;
  await brA.cdp("Page.navigate", { url: "about:blank" });
  await sleep(600);
  await apiJson(`/api/characters/${pA.character.id}`, "PATCH", { zoneId: "STARTING_CITY", posX: 10.5, posY: 0, posZ: 21.0 }, pA.token);
  await loginIntoWorld(brA, pA.token);
  const afterReloadDiag = await brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics()`);
  await brA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendWorldInteractComplete("int_f1_city_chest_common_01", "post_reload_dup_1")`);
  await sleep(700);
  const charAfterReloadDup = await apiJson(`/api/characters/${pA.character.id}`, "GET", null, pA.token);
  record(
    "WIB06",
    "Reload/Reconnect restores PostgreSQL discoveries & blocks duplicate chest rewards",
    afterReloadDiag.states["int_f1_city_tablet_01"] === "DISCOVERED" &&
      afterReloadDiag.states["int_f1_city_chest_common_01"] === "OPENED" &&
      charAfterReloadDup.character.gold === goldBeforeReload,
    `tablet=${afterReloadDiag.states["int_f1_city_tablet_01"]}, chest=${afterReloadDiag.states["int_f1_city_chest_common_01"]}, gold=${goldBeforeReload}->${charAfterReloadDup.character.gold}`,
  );

  // Disconnect & close client B cleanly, then wait for remotePlayerCount === 0 before Strict 1P bench & 20-cycle snapshot
  await brB.evalJs(`window.__IRO_ENGINE__?.realtimeClient?.room?.leave?.(true)`).catch(() => {});
  brB.close();
  await waitFor(
    () => brA.evalJs(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`),
    15000,
    200,
  );
  await sleep(600);

  // Benchmark City Day Strict 1P + 20-cycle Post-GC Resource Lifecycle
  await brA.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 4, 2, -Math.PI / 2, 1.22, 28)`);
  await sleep(600);
  perfBench = await brA.evalJs(`(async () => {
    const eng = window.__IRO_ENGINE__;
    const fps = [];
    const t0 = performance.now();
    let last = t0;
    while (performance.now() - t0 < 1500) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      if (now > last) fps.push(1000 / (now - last));
      last = now;
    }
    const avg = fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length);
    return {
      label: "City Day (with 16 World Interactables)",
      fpsAvg: +avg.toFixed(1),
      fpsMin: +Math.min(...fps).toFixed(1),
      meshes: eng.scene.meshes.length,
      materials: eng.scene.materials.length,
      textures: eng.scene.textures.length,
      lights: eng.scene.lights.length,
    };
  })()`);

  const gcSnap = async () => {
    await brA.cdp("HeapProfiler.collectGarbage");
    await brA.evalJs(`(() => { if (typeof globalThis.gc === "function") { globalThis.gc(); globalThis.gc(); } })()`);
    await sleep(250);
    return brA.evalJs(`(() => {
      const e = window.__IRO_ENGINE__;
      const s = e.scene;
      return {
        heapMB: +(performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2),
        meshes: s.meshes.length,
        geometries: s.geometries.length,
        materials: s.materials.length,
        textures: s.textures.length,
        lights: s.lights.length,
        colliders: e.physics.getStats(),
      };
    })()`);
  };
  const before20 = await gcSnap();
  for (let i = 0; i < 20; i++) {
    await brA.evalJs(`(() => {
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
    before20.colliders.cylinderColliderCount === after20.colliders.cylinderColliderCount &&
    heapDelta < 20;

  record(
    "WIB07",
    "20-cycle Floor 1 <-> Dungeon has 0 mesh/geom/mat/tex/light/collider leaks & stable heap",
    zeroLeaks,
    `meshes=${before20.meshes}->${after20.meshes}, mats=${before20.materials}->${after20.materials}, lights=${after20.lights}, heap=${before20.heapMB}->${after20.heapMB}MB (${heapDelta}MB), cityFps=${perfBench.fpsAvg}`,
  );

  record(
    "WIB08",
    "Zero console errors and zero uncaught page errors across both clients",
    brA.consoleErrors.length === 0 &&
      brA.pageErrors.length === 0 &&
      brB.consoleErrors.length === 0 &&
      brB.pageErrors.length === 0,
    `errA=${brA.consoleErrors.length}/${brA.pageErrors.length}, errB=${brB.consoleErrors.length}/${brB.pageErrors.length}`,
  );

  const renderer = await brA.evalJs(`window.__IRO_ENGINE__.getAtmosphereDiagnostics().renderer`);
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "browser-results.json"),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        gpuRenderer: renderer,
        browser: "Google Chrome (ANGLE D3D11 WebGL2)",
        resolution: "1366x768",
        perfBench,
        lifecycle20Cycles: { before20, after20, heapDeltaMB: heapDelta },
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
console.log(`\nTASK 019-I BROWSER SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
