/**
 * TASK 019-I-HF — Live Chrome GPU + PostgreSQL 17 + 2-Client Hardening E2E Suite (IHB01-IHB05):
 * - IHB01: 2 clients: Client A starts Gather A -> switches to Gather B -> Client B observes A released -> gathers A
 * - IHB02: Chest opened -> Reconnect immediately firing START + COMPLETE -> zero duplicate Gold/EXP/Discovery in PG
 * - IHB03: Full 30/30 inventory in PG -> chest open rejected INVENTORY_FULL (0 partial EXP/Gold/Discovery, chest preserved!)
 *          -> free 2 slots -> re-open chest succeeds atomically in PG!
 * - IHB04: 20-cycle Floor 1 <-> Dungeon Post-GC zero-leak verification
 * - IHB05: Zero console errors & zero uncaught page errors across both clients
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

dotenv.config({ path: "C:\\Projects\\INFINITE-REALM-ONLINE\\.env" });
import { prisma } from "@infinite-realm/database";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019i-hf");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const dbEvidence = {};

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
    { name: `IHF_${suffix.slice(-4)}`, className: "Swordsman" },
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
  await sleep(450);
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

async function walkToTarget(br, tx, tz, tolerance = 2.0, maxMs = 18000) {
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
      KeyW: dz > 0.5,
      KeyS: dz < -0.5,
      KeyD: dx > 0.5,
      KeyA: dx < -0.5,
      ShiftLeft: dist > 3.5,
    });
    await sleep(120);
  }
  await setKeys({ KeyW: false, KeyS: false, KeyA: false, KeyD: false, ShiftLeft: false });
  await sleep(300);
}

const pA = await createTestPlayer("t19ihfa");
const pB = await createTestPlayer("t19ihfb");
const brA = await launchChromeCdp(9361, "iro_task019ihf_a");
const brB = await launchChromeCdp(9362, "iro_task019ihf_b");

try {
  // Position both players safely in Gate District (Sanctuary Capital — safe zone, zero wolves) near int_f1_city_relic_01 (-10.5, 21.0)
  await apiJson(`/api/characters/${pA.character.id}`, "PATCH", { zoneId: "STARTING_CITY", posX: -10.5, posY: 0, posZ: 21.0 }, pA.token);
  await apiJson(`/api/characters/${pB.character.id}`, "PATCH", { zoneId: "STARTING_CITY", posX: -9.5, posY: 0, posZ: 21.0 }, pB.token);

  await loginIntoWorld(brA, pA.token);
  await loginIntoWorld(brB, pB.token);

  // IHB01: Client A starts gathering Relic (-10.5, 21.0), then switches to Outskirts Tree (9.5, 42.0) / moves away.
  // Client B observes Relic transition GATHERING -> AVAILABLE in real time and gathers Relic cleanly!
  await brA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendWorldInteractStart("int_f1_city_relic_01", "ihb_switch_A")`);
  const bSawGathering = await waitFor(
    () => brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"] === "GATHERING"`),
    5000,
    120,
  );
  // Walk Client A to Gate Chest (10.5, 21.0) -> releases Relic -> AVAILABLE!
  await walkToTarget(brA, 10.5, 21.0, 2.2, 16000);
  await brA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendWorldInteractStart("int_f1_city_chest_common_01", "ihb_switch_B")`);
  const bSawReleased = await waitFor(
    () => brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"] === "AVAILABLE"`),
    5000,
    120,
  );
  await brB.screenshot("01_node_released_for_client_b.png");
  // Now Client B gathers Relic successfully!
  await brB.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  const relicGatheredByB = await waitFor(
    () => brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_relic_01"] === "DEPLETED"`),
    6000,
    150,
  );
  await sleep(600);
  const discB = await prisma.playerWorldDiscovery.findMany({ where: { characterId: pB.character.id } });
  dbEvidence.ihb01_clientBDiscoveries = discB.map((d) => ({ id: d.interactableId, count: d.count }));
  record(
    "IHB01",
    "Client A switches target -> Client B observes Node A released GATHERING->AVAILABLE & gathers it cleanly",
    Boolean(bSawGathering) && Boolean(bSawReleased) && Boolean(relicGatheredByB) && discB.some((d) => d.interactableId === "int_f1_city_relic_01"),
    `bSawGathering=${Boolean(bSawGathering)}, bSawReleased=${Boolean(bSawReleased)}, bGathered=${Boolean(relicGatheredByB)}, dbB=${discB.length}`,
  );

  // IHB02: Client A opens Gate Chest (10.5, 21.0) -> immediate reconnect firing START + COMPLETE -> zero duplicate Gold/EXP/Discovery in PG
  await brA.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  const chest1Opened = await waitFor(
    () => brA.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_chest_common_01"] === "OPENED"`),
    6000,
    150,
  );
  await sleep(600);
  const dbBeforeReconnect = await prisma.character.findUnique({
    where: { id: pA.character.id },
    include: { progression: true, worldDiscoveries: true },
  });
  // Trigger live reconnect and IMMEDIATELY spam START + COMPLETE for the same chest
  await brA.evalJs(`(() => {
    const e = window.__IRO_ENGINE__;
    e.retryRealtimeReconnect();
    setTimeout(() => {
      e.realtimeClient.sendWorldInteractStart("int_f1_city_chest_common_01", "rec_spam_start_1");
      e.realtimeClient.sendWorldInteractComplete("int_f1_city_chest_common_01", "rec_spam_comp_1");
    }, 60);
    setTimeout(() => {
      e.realtimeClient.sendWorldInteractStart("int_f1_city_chest_common_01", "rec_spam_start_2");
      e.realtimeClient.sendWorldInteractComplete("int_f1_city_chest_common_01", "rec_spam_comp_2");
    }, 350);
  })()`);
  await sleep(1600);
  const dbAfterReconnect = await prisma.character.findUnique({
    where: { id: pA.character.id },
    include: { progression: true, worldDiscoveries: true },
  });
  dbEvidence.ihb02_reconnectChest = {
    beforeGold: dbBeforeReconnect.gold,
    afterGold: dbAfterReconnect.gold,
    beforeExp: dbBeforeReconnect.progression.exp,
    afterExp: dbAfterReconnect.progression.exp,
    discoveryCount: dbAfterReconnect.worldDiscoveries.length,
  };
  record(
    "IHB02",
    "Immediate reconnect chest spam produces zero duplicate Gold/EXP/Discovery in PostgreSQL",
    Boolean(chest1Opened) &&
      dbBeforeReconnect.gold === 25 &&
      dbAfterReconnect.gold === 25 &&
      dbAfterReconnect.progression.exp === dbBeforeReconnect.progression.exp &&
      dbAfterReconnect.worldDiscoveries.length === 1,
    `gold=${dbBeforeReconnect.gold}->${dbAfterReconnect.gold}, exp=${dbBeforeReconnect.progression.exp}->${dbAfterReconnect.progression.exp}, disc=${dbAfterReconnect.worldDiscoveries.length}`,
  );

  // IHB03: Walk Player B to Gate Chest (10.5, 21.0, unopened by B!), fill 30/30 inventory in PostgreSQL,
  // Expect INVENTORY_FULL rejection, ZERO partial DB writes, chest stays UNLOCKED; then free 2 slots -> opens cleanly!
  await walkToTarget(brB, 10.5, 21.0, 2.2, 16000);
  const invRow = await prisma.inventory.findUnique({
    where: { characterId: pB.character.id },
    include: { items: true },
  });
  const usedSlots = new Set(invRow.items.map((i) => i.slotIndex));
  const fillerCreates = [];
  for (let s = 0; s < invRow.capacity; s++) {
    if (!usedSlots.has(s)) {
      fillerCreates.push({ inventoryId: invRow.id, slotIndex: s, itemId: "equip_apprentice_sword", quantity: 1 });
    }
  }
  if (fillerCreates.length > 0) {
    await prisma.inventoryItem.createMany({ data: fillerCreates });
  }
  // Cap existing potion/timber stacks at maxStack so reward truly requires free slots!
  await prisma.inventoryItem.updateMany({
    where: { inventoryId: invRow.id, itemId: "item_minor_health_potion" },
    data: { quantity: 20 },
  });
  await prisma.inventoryItem.updateMany({
    where: { inventoryId: invRow.id, itemId: "item_aethelgard_timber" },
    data: { quantity: 99 },
  });

  const dbBeforeFullChest = await prisma.character.findUnique({
    where: { id: pB.character.id },
    include: { progression: true, worldDiscoveries: true, inventory: { include: { items: true } } },
  });
  await brB.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  await sleep(900);
  await brB.screenshot("02_inventory_full_rejected_safely.png");

  const stateAfterFullReject = await brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_chest_common_01"]`);
  const toastFull = await brB.evalJs(`document.querySelector('[data-testid="world-interact-toast"]')?.textContent ?? ""`);
  const dbAfterFullReject = await prisma.character.findUnique({
    where: { id: pB.character.id },
    include: { progression: true, worldDiscoveries: true, inventory: { include: { items: true } } },
  });

  // Now free 2 slots (slots 28, 29) and open the SAME chest -> MUST succeed atomically!
  await prisma.inventoryItem.deleteMany({
    where: { inventoryId: invRow.id, slotIndex: { in: [28, 29] } },
  });
  await brB.evalJs(`window.__IRO_ENGINE__.triggerNearestWorldInteract()`);
  const chestOpenedAfterFree = await waitFor(
    () => brB.evalJs(`window.__IRO_ENGINE__.getWorldInteractionDiagnostics().states["int_f1_city_chest_common_01"] === "OPENED"`),
    6000,
    150,
  );
  await sleep(600);
  await brB.screenshot("03_chest_opened_after_freeing_slots.png");
  const dbAfterFreeOpen = await prisma.character.findUnique({
    where: { id: pB.character.id },
    include: { progression: true, worldDiscoveries: true, inventory: { include: { items: true } } },
  });

  dbEvidence.ihb03_inventoryFull = {
    beforeFull: { gold: dbBeforeFullChest.gold, exp: dbBeforeFullChest.progression.exp, disc: dbBeforeFullChest.worldDiscoveries.length, slots: dbBeforeFullChest.inventory.items.length },
    afterReject: { gold: dbAfterFullReject.gold, exp: dbAfterFullReject.progression.exp, disc: dbAfterFullReject.worldDiscoveries.length, chestState: stateAfterFullReject, toast: toastFull },
    afterFreeOpen: { gold: dbAfterFreeOpen.gold, exp: dbAfterFreeOpen.progression.exp, disc: dbAfterFreeOpen.worldDiscoveries.length, slots: dbAfterFreeOpen.inventory.items.length },
  };

  const fullSafeOk =
    stateAfterFullReject === "UNLOCKED" &&
    /Túi đồ đã đầy/i.test(toastFull) &&
    dbAfterFullReject.gold === dbBeforeFullChest.gold &&
    dbAfterFullReject.progression.exp === dbBeforeFullChest.progression.exp &&
    dbAfterFullReject.worldDiscoveries.length === dbBeforeFullChest.worldDiscoveries.length &&
    Boolean(chestOpenedAfterFree) &&
    dbAfterFreeOpen.gold === dbBeforeFullChest.gold + 25 &&
    dbAfterFreeOpen.worldDiscoveries.length === dbBeforeFullChest.worldDiscoveries.length + 1;

  record(
    "IHB03",
    "Full 30/30 inventory rejects chest cleanly (0 partial DB writes, chest preserved) & succeeds once slots freed",
    fullSafeOk,
    `rejectState=${stateAfterFullReject}, toast="${toastFull.slice(0, 42)}", gold=${dbBeforeFullChest.gold}->reject:${dbAfterFullReject.gold}->freeOpen:${dbAfterFreeOpen.gold}, disc=${dbAfterFullReject.worldDiscoveries.length}->${dbAfterFreeOpen.worldDiscoveries.length}`,
  );

  // Close client B cleanly before 20-cycle Post-GC check
  await brB.evalJs(`window.__IRO_ENGINE__?.realtimeClient?.disconnect?.()`).catch(() => {});
  brB.close();
  await waitFor(
    () => brA.evalJs(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`),
    15000,
    200,
  );
  await sleep(500);

  // IHB04: 20-cycle Floor 1 <-> Dungeon Post-GC zero-leak verification
  await brA.evalJs(`window.__IRO_ENGINE__.setDebugCameraLookAt(0, 4, 2, -Math.PI / 2, 1.22, 28)`);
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
    "IHB04",
    "20-cycle Floor 1 <-> Dungeon post-GC resource counts stable & 0 leaks",
    zeroLeaks,
    `meshes=${before20.meshes}->${after20.meshes}, mats=${before20.materials}->${after20.materials}, lights=${after20.lights}, heap=${before20.heapMB}->${after20.heapMB}MB (${heapDelta}MB)`,
  );

  record(
    "IHB05",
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
        dbEvidence,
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
  await prisma.$disconnect();
}

const failed = results.filter((r) => !r.pass);
console.log(`\nTASK 019-I-HF BROWSER SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
