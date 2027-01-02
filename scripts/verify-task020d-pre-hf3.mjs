/**
 * TASK 020-D-PRE-HF3 — Online Equipment Authority Fix Verification
 *
 * Tests:
 *  HF3-1: ONLINE REST equip & unequip rejected with 409 CHARACTER_ONLINE_REALTIME_REQUIRED
 *  HF3-2: ONLINE Colyseus EQUIP_ITEM & UNEQUIP_SLOT update PostgreSQL + SimPlayer RAM + private sync
 *  HF3-3: OFFLINE REST equip & unequip succeed (200) with DB consistency
 *  HF3-4: Forged payloads (fake itemId, wrong slot, extra characterId, cross-owner REST) rejected
 *  HF3-5: 2-Client private isolation (A & B never receive each other's private inventory/equipment)
 *  HF3-6: Concurrent equip/unequip (10 rapid requests) causes zero item loss or duplication
 *  HF3-7: Reconnect & SIGKILL Realtime server restart preserve equipped gear in DB & SimPlayer
 *  HF3-8: Chrome GPU E2E UI equip routes over Colyseus (0 REST /equipment calls) + screenshot
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const envPath = path.join(ROOT, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([^#][^=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
    }
  }
}

const { prisma } = await import("../packages/database/dist/index.js");
const {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");

const API_URL = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";
const RT_WS = "ws://localhost:2567";
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020d-pre");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanupUserIds = [];
const results = [];
let passed = 0;
let failed = 0;

async function runTest(id, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - t0;
    results.push({ id, name, status: "PASS", ms, detail });
    passed += 1;
    console.log(`  [PASS] ${id} ${name} (${ms}ms) — ${detail}`);
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, status: "FAIL", ms, error: msg });
    failed += 1;
    console.error(`  [FAIL] ${id} ${name} (${ms}ms) — ${msg}`);
  }
}

async function httpJson(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function waitFor(predicate, timeoutMs = 15000, intervalMs = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms`);
}

function startNodeService(entry, extraEnv = {}) {
  const child = spawn("node", [entry], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...extraEnv },
  });
  child.stdout.on("data", (d) => {
    if (process.env.DEBUG_SERVERS === "1") process.stdout.write(`[${entry}] ${d}`);
  });
  child.stderr.on("data", (d) => {
    if (process.env.DEBUG_SERVERS === "1") process.stderr.write(`[${entry}:err] ${d}`);
  });
  return child;
}

function startService(name, args, extraEnv = {}) {
  const child = spawn("npm", args, {
    cwd: ROOT,
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...extraEnv },
  });
  child.stdout.on("data", (d) => {
    if (process.env.DEBUG_SERVERS === "1") process.stdout.write(`[${name}] ${d}`);
  });
  child.stderr.on("data", (d) => {
    if (process.env.DEBUG_SERVERS === "1") process.stderr.write(`[${name}:err] ${d}`);
  });
  return child;
}

async function killProcTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const k = spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
      k.on("close", resolve);
      k.on("error", resolve);
    });
  } else {
    child.kill("SIGKILL");
  }
}

async function createAccountAndChar(tag) {
  const rnd = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `hf3_${tag}_${rnd}@test.local`;
  const username = `hf3_${tag}_${rnd}`.slice(0, 20);
  const reg = await httpJson("/api/auth/register", {
    method: "POST",
    body: { email, username, password: "Password123!" },
  });
  assert.equal(reg.status, 201, `register failed: ${JSON.stringify(reg.data)}`);
  const token = reg.data.token;
  cleanupUserIds.push(reg.data.user.id);

  const charName = `HF3_${tag}_${rnd}`.slice(0, 16);
  const cr = await httpJson("/api/characters", {
    method: "POST",
    token,
    body: { name: charName, className: "Swordsman" },
  });
  assert.equal(cr.status, 201, `create char failed: ${JSON.stringify(cr.data)}`);
  return { token, userId: reg.data.user.id, username, charName, charId: cr.data.character.id };
}

async function joinWorld(token, charId) {
  const client = new ColyseusClient(RT_WS);
  const progEvents = [];
  const errors = [];
  const room = await client.joinOrCreate(REALTIME_ROOM_NAME, { token, characterId: charId });
  room.onMessage(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, (p) => progEvents.push(p));
  room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (e) => errors.push(e));
  await waitFor(() => progEvents.some((p) => p.reason === "INITIAL_JOIN"), 10000, 50);
  return { client, room, progEvents, errors };
}

async function main() {
  console.log("=== TASK 020-D-PRE-HF3: ONLINE EQUIPMENT AUTHORITY VERIFICATION ===");
  const apiProc = startNodeService("apps/api/dist/index.js");
  let rtProc = startNodeService("apps/realtime/dist/index.js");
  let webProc = null;

  try {
    await waitFor(async () => {
      try {
        const [a, r] = await Promise.all([
          fetch(`${API_URL}/api/health`).then((x) => x.ok),
          fetch(`${RT_HTTP}/health`).then((x) => x.ok),
        ]);
        return a && r;
      } catch {
        return false;
      }
    }, 20000, 200);

    const accA = await createAccountAndChar("a");
    const accB = await createAccountAndChar("b");

    const invA = await prisma.inventory.findUnique({
      where: { characterId: accA.charId },
      include: { items: true },
    });
    assert.ok(invA, "inventory A missing");
    if (!invA.items.some((i) => i.itemId === "equip_apprentice_sword")) {
      await prisma.inventoryItem.create({
        data: { inventoryId: invA.id, slotIndex: 10, itemId: "equip_apprentice_sword", quantity: 1 },
      });
    }

    let sessionA = await joinWorld(accA.token, accA.charId);

    await runTest("HF3-1", "ONLINE REST equip rejected with 409 CHARACTER_ONLINE_REALTIME_REQUIRED", async () => {
      const res = await httpJson(`/api/characters/${accA.charId}/equipment/equip`, {
        method: "POST",
        token: accA.token,
        body: { itemId: "equip_apprentice_sword", slot: "WEAPON" },
      });
      assert.equal(res.status, 409, `Expected 409, got ${res.status}: ${JSON.stringify(res.data)}`);
      const rawJson = JSON.stringify(res.data);
      assert.ok(rawJson.includes("CHARACTER_ONLINE_REALTIME_REQUIRED"), `Missing code in ${rawJson}`);
      const dbEquip = await prisma.equipment.findMany({ where: { characterId: accA.charId } });
      assert.equal(dbEquip.length, 0);
      return `REST equip blocked 409 (CHARACTER_ONLINE_REALTIME_REQUIRED), DB equipment=0`;
    });

    await runTest("HF3-2", "ONLINE Colyseus EQUIP_ITEM & UNEQUIP_SLOT sync DB + RAM + REST unequip 409", async () => {
      const baseAtk = sessionA.progEvents[0].finalStats.attackDamage;
      const beforeLen = sessionA.progEvents.length;
      sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "equip_apprentice_sword", slot: "WEAPON" });

      const equipSync = await waitFor(
        () => sessionA.progEvents.slice(beforeLen).find((e) => e.reason === "EQUIPMENT_CHANGED"),
        8000,
        50,
      );
      assert.ok(equipSync.equipment?.some((e) => e.slot === "WEAPON" && e.itemId === "equip_apprentice_sword"));
      assert.ok(equipSync.finalStats.attackDamage > baseAtk, "attackDamage should increase after equipping sword");

      const dbEquip = await prisma.equipment.findMany({ where: { characterId: accA.charId } });
      assert.equal(dbEquip.length, 1);
      assert.equal(dbEquip[0].itemId, "equip_apprentice_sword");

      const schemaPlayer = await waitFor(() => {
        const sp = sessionA.room.state?.players?.get(sessionA.room.sessionId);
        return sp?.equippedSlots?.includes("WEAPON:equip_apprentice_sword") ? sp : null;
      }, 3000, 30);
      assert.ok(schemaPlayer?.equippedSlots?.includes("WEAPON:equip_apprentice_sword"), `Schema equippedSlots=${schemaPlayer?.equippedSlots}`);

      const restUnequip = await httpJson(`/api/characters/${accA.charId}/equipment/unequip`, {
        method: "POST",
        token: accA.token,
        body: { slot: "WEAPON" },
      });
      assert.equal(restUnequip.status, 409, `Expected 409 on ONLINE unequip, got ${restUnequip.status}`);
      assert.ok(JSON.stringify(restUnequip.data).includes("CHARACTER_ONLINE_REALTIME_REQUIRED"));

      const beforeUnequip = sessionA.progEvents.length;
      sessionA.room.send(CLIENT_MESSAGE_TYPES.UNEQUIP_SLOT, { slot: "WEAPON" });
      const unequipSync = await waitFor(
        () => sessionA.progEvents.slice(beforeUnequip).find((e) => e.reason === "EQUIPMENT_CHANGED"),
        8000,
        50,
      );
      assert.equal(unequipSync.equipment?.length ?? 0, 0);
      assert.equal(unequipSync.finalStats.attackDamage, baseAtk);
      const dbEquipAfter = await prisma.equipment.findMany({ where: { characterId: accA.charId } });
      assert.equal(dbEquipAfter.length, 0);
      return `Colyseus equip attackDamage ${baseAtk}->${equipSync.finalStats.attackDamage}->${unequipSync.finalStats.attackDamage}, REST unequip blocked 409`;
    });

    await runTest("HF3-4", "Forged itemId / slot / extra fields / cross-owner rejected", async () => {
      const errBefore = sessionA.errors.length;
      sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "item_god_blade_999" });
      sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "equip_apprentice_sword", slot: "HELMET" });
      sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "equip_apprentice_sword", characterId: accB.charId });

      await waitFor(() => sessionA.errors.length >= errBefore + 3, 6000, 50);
      const codes = sessionA.errors.slice(errBefore).map((e) => e.code);
      assert.ok(codes.includes("ITEM_NOT_FOUND"), `Missing ITEM_NOT_FOUND in ${codes}`);
      assert.ok(codes.includes("SLOT_MISMATCH"), `Missing SLOT_MISMATCH in ${codes}`);
      assert.ok(codes.includes("FORBIDDEN_CLIENT_FIELD"), `Missing FORBIDDEN_CLIENT_FIELD in ${codes}`);

      const crossRest = await httpJson(`/api/characters/${accA.charId}/equipment/equip`, {
        method: "POST",
        token: accB.token,
        body: { itemId: "equip_apprentice_sword" },
      });
      assert.ok(crossRest.status === 403 || crossRest.status === 404, `Expected 403/404, got ${crossRest.status}`);
      return `Rejected codes=${codes.join(",")}, crossRest=${crossRest.status}`;
    });

    await runTest("HF3-5", "2-Client private isolation (A & B never see each other private inventory/equipment)", async () => {
      const sessionB = await joinWorld(accB.token, accB.charId);
      const bBefore = sessionB.progEvents.length;
      const aBefore = sessionA.progEvents.length;

      sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "equip_apprentice_sword", slot: "WEAPON" });
      await waitFor(() => sessionA.progEvents.slice(aBefore).some((e) => e.reason === "EQUIPMENT_CHANGED"), 6000, 50);
      await sleep(300);

      const leakedToB = sessionB.progEvents.slice(bBefore).some((e) => e.characterId === accA.charId);
      assert.equal(leakedToB, false, "Client B must never receive Client A's private CHARACTER_PROGRESSION_SYNC");
      const schemaA = sessionB.room.state?.players?.get(sessionA.room.sessionId);
      assert.ok(schemaA?.equippedSlots?.includes("WEAPON:equip_apprentice_sword"), "Public visual equippedSlots should replicate");
      await sessionB.room.leave();
      return "Client B received 0 private syncs for A; public equippedSlots replicated";
    });

    await runTest("HF3-6", "Concurrent equip/unequip (10 rapid requests) preserves exact item count=1", async () => {
      for (let i = 0; i < 5; i++) {
        sessionA.room.send(CLIENT_MESSAGE_TYPES.UNEQUIP_SLOT, { slot: "WEAPON" });
        sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "equip_apprentice_sword", slot: "WEAPON" });
      }
      await sleep(1200);
      const [dbEquip, dbInv] = await Promise.all([
        prisma.equipment.findMany({ where: { characterId: accA.charId, itemId: "equip_apprentice_sword" } }),
        prisma.inventoryItem.findMany({ where: { inventoryId: invA.id, itemId: "equip_apprentice_sword" } }),
      ]);
      const total = dbEquip.length + dbInv.reduce((acc, r) => acc + r.quantity, 0);
      assert.equal(total, 1, `Expected strictly 1 sword across equipment+inventory, got ${total}`);
      return `10 concurrent ops -> total sword count=${total} (equip=${dbEquip.length}, inv=${dbInv.length})`;
    });

    await runTest("HF3-3", "OFFLINE REST equip & unequip work (200) after clean lease release", async () => {
      const before = sessionA.progEvents.length;
      sessionA.room.send(CLIENT_MESSAGE_TYPES.UNEQUIP_SLOT, { slot: "WEAPON" });
      await waitFor(() => sessionA.progEvents.slice(before).some((e) => e.reason === "EQUIPMENT_CHANGED"), 6000, 50);
      await sessionA.room.leave();

      await waitFor(async () => {
        const res = await httpJson(`/api/characters/${accA.charId}/equipment/equip`, {
          method: "POST",
          token: accA.token,
          body: { itemId: "equip_apprentice_sword", slot: "WEAPON" },
        });
        if (res.status === 200) return res;
        return null;
      }, 10000, 200);

      const dbEquip = await prisma.equipment.findMany({ where: { characterId: accA.charId } });
      assert.equal(dbEquip.length, 1);

      const unequip = await httpJson(`/api/characters/${accA.charId}/equipment/unequip`, {
        method: "POST",
        token: accA.token,
        body: { slot: "WEAPON" },
      });
      assert.equal(unequip.status, 200);
      const dbEquip2 = await prisma.equipment.findMany({ where: { characterId: accA.charId } });
      assert.equal(dbEquip2.length, 0);
      return "OFFLINE REST equip=200 & unequip=200 verified";
    });

    await runTest("HF3-7", "Reconnect & SIGKILL Realtime restart preserve equipped gear", async () => {
      sessionA = await joinWorld(accA.token, accA.charId);
      const b1 = sessionA.progEvents.length;
      sessionA.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, { itemId: "equip_apprentice_sword", slot: "WEAPON" });
      await waitFor(() => sessionA.progEvents.slice(b1).some((e) => e.reason === "EQUIPMENT_CHANGED"), 6000, 50);
      await sessionA.room.leave();

      const reconnected = await joinWorld(accA.token, accA.charId);
      assert.ok(reconnected.progEvents[0].equipment?.some((e) => e.itemId === "equip_apprentice_sword"));
      await reconnected.room.leave();

      await killProcTree(rtProc);
      rtProc = startNodeService("apps/realtime/dist/index.js");
      await waitFor(async () => {
        try {
          return await fetch(`${RT_HTTP}/health`).then((x) => x.ok);
        } catch {
          return false;
        }
      }, 25000, 300);

      const afterRestart = await joinWorld(accA.token, accA.charId);
      assert.ok(afterRestart.progEvents[0].equipment?.some((e) => e.itemId === "equip_apprentice_sword"));
      const schemaPlayer = afterRestart.room.state?.players?.get(afterRestart.room.sessionId);
      assert.ok(schemaPlayer?.equippedSlots?.includes("WEAPON:equip_apprentice_sword"));
      await afterRestart.room.leave();
      return "Equipped WEAPON:equip_apprentice_sword preserved across reconnect & SIGKILL restart";
    });

    await runTest("HF3-8", "Chrome GPU E2E real UI Equip (B) & Unequip (V) + Reload (0 REST /equipment calls)", async () => {
      const accUI = await createAccountAndChar("ui");
      webProc = startService("web", ["run", "dev", "-w", "@infinite-realm/web"]);
      await waitFor(async () => {
        try {
          return await fetch(WEB_URL).then((x) => x.ok);
        } catch {
          return false;
        }
      }, 30000, 400);

      const profileDir = path.join(os.tmpdir(), `iro-hf3-chrome-${Date.now()}`);
      fs.mkdirSync(profileDir, { recursive: true });
      const cdpPort = 9299;
      const chromeProc = spawn(
        CHROME_PATH,
        [
          "--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl",
          "--ignore-gpu-blocklist", "--no-first-run", "--no-default-browser-check",
          `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profileDir}`,
          "--window-size=1366,768", "about:blank",
        ],
        { stdio: "ignore" },
      );

      try {
        const wsUrl = await waitFor(async () => {
          try {
            const list = await fetch(`http://127.0.0.1:${cdpPort}/json`).then((r) => r.json());
            return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
          } catch {
            return null;
          }
        }, 15000, 200);
        const ws = new WebSocket(wsUrl);
        await new Promise((resolve) => ws.addEventListener("open", resolve, { once: true }));

        let msgId = 0;
        const pending = new Map();
        const consoleErrors = [];
        const pageErrors = [];
        const restEquipCalls = [];
        ws.addEventListener("message", (ev) => {
          const msg = JSON.parse(String(ev.data));
          if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
          } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
            consoleErrors.push(msg.params.args?.map((a) => a.value ?? a.description).join(" ") ?? "console.error");
          } else if (msg.method === "Runtime.exceptionThrown") {
            pageErrors.push(msg.params?.exceptionDetails?.text ?? "exception");
          } else if (msg.method === "Network.requestWillBeSent") {
            const url = msg.params?.request?.url ?? "";
            if (url.includes("/api/characters/") && url.includes("/equipment")) {
              restEquipCalls.push(`${msg.params.request.method} ${url}`);
            }
          }
        });
        const cdp = (method, params = {}) =>
          new Promise((resolve, reject) => {
            const id = ++msgId;
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
          });
        const evalJs = async (expression) => {
          const res = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
          if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
          return res.result?.value;
        };
        const pressKey = async (code, key) => {
          await cdp("Input.dispatchKeyEvent", { type: "keyDown", code, key });
          await sleep(80);
          await cdp("Input.dispatchKeyEvent", { type: "keyUp", code, key });
        };

        await cdp("Page.enable");
        await cdp("Runtime.enable");
        await cdp("Network.enable");
        await cdp("Page.navigate", { url: WEB_URL });

        const enterBtn = `enter-world-btn-${accUI.charName}`;
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`), 20000, 200);
        await evalJs(`(() => {
          const set = (id, val) => {
            const el = document.querySelector('[data-testid="' + id + '"]');
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          set('login-identifier-input', ${JSON.stringify(accUI.username)});
          set('login-password-input', 'Password123!');
          document.querySelector('[data-testid="login-submit-btn"]').click();
        })()`);
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`), 20000, 200);
        await evalJs(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
        await waitFor(() => evalJs(`Boolean(document.querySelector('canvas'))`), 20000, 200);
        await sleep(3000);

        // 1. Read baseline Attack Damage & 0/6 equipment via V
        await pressKey("KeyV", "v");
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="equipment-panel"]'))`), 5000, 100);
        const initCount = await evalJs(`document.querySelector('[data-testid="equipment-count"]')?.textContent?.trim()`);
        assert.equal(initCount, "0 / 6", `Expected 0 / 6 initially, got ${initCount}`);
        const baseAtk = Number(await evalJs(`document.querySelector('[data-testid="equip-stat-atk"]')?.textContent?.trim()`));
        assert.ok(Number.isFinite(baseAtk) && baseAtk > 0, `Invalid baseAtk: ${baseAtk}`);
        await pressKey("KeyV", "v");
        await waitFor(() => evalJs(`!document.querySelector('[data-testid="equipment-panel"]')`), 5000, 100);

        // 2. Open Inventory via B, select Apprentice Sword, click Equip button
        await pressKey("KeyB", "b");
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`), 5000, 100);
        const swordFound = await evalJs(`(() => {
          const slot = document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]');
          if (!slot) return false;
          slot.click();
          return true;
        })()`);
        assert.equal(swordFound, true, "Apprentice Sword slot not found in Inventory UI");

        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="inventory-equip-btn"]'))`), 5000, 100);
        const equipClicked = await evalJs(`(() => {
          const btn = document.querySelector('[data-testid="inventory-equip-btn"]');
          if (!btn || btn.disabled) return false;
          btn.click();
          return true;
        })()`);
        assert.equal(equipClicked, true, "Inventory Equip button missing or disabled");

        // 3. Wait for server confirmation: sword leaves inventory & DB equipment updates
        await waitFor(
          () => evalJs(`!document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]')`),
          8000,
          100,
        );
        const dbEquipped = await prisma.equipment.findMany({ where: { characterId: accUI.charId } });
        assert.equal(dbEquipped.length, 1, "DB equipment should have 1 item after UI Equip");
        assert.equal(dbEquipped[0].itemId, "equip_apprentice_sword");

        // 4. Close Inventory (B), open Equipment (V), verify Apprentice Sword + Attack Damage increase
        await pressKey("KeyB", "b");
        await waitFor(() => evalJs(`!document.querySelector('[data-testid="inventory-panel"]')`), 5000, 100);
        await pressKey("KeyV", "v");
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="equipment-panel"]'))`), 5000, 100);

        const eqCount = await evalJs(`document.querySelector('[data-testid="equipment-count"]')?.textContent?.trim()`);
        assert.equal(eqCount, "1 / 6", `Expected 1 / 6 after equip, got ${eqCount}`);
        const eqName = await evalJs(`document.querySelector('[data-testid="equipment-selected-name"]')?.textContent?.trim()`);
        assert.equal(eqName, "Apprentice Sword", `Expected Apprentice Sword in Equipment UI, got ${eqName}`);
        const equippedAtk = Number(await evalJs(`document.querySelector('[data-testid="equip-stat-atk"]')?.textContent?.trim()`));
        assert.ok(equippedAtk > baseAtk, `Expected equippedAtk (${equippedAtk}) > baseAtk (${baseAtk})`);

        const equippedShot = await cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf3_online_equipment_equipped.png"), Buffer.from(equippedShot.data, "base64"));
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf3_online_equipment_e2e.png"), Buffer.from(equippedShot.data, "base64"));

        // 5. Click Unequip in Equipment UI & verify revert in UI + DB
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="equipment-unequip-btn"]'))`), 5000, 100);
        const unequipClicked = await evalJs(`(() => {
          const btn = document.querySelector('[data-testid="equipment-unequip-btn"]');
          if (!btn || btn.disabled) return false;
          btn.click();
          return true;
        })()`);
        assert.equal(unequipClicked, true, "Equipment Unequip button missing or disabled");

        await waitFor(
          () => evalJs(`document.querySelector('[data-testid="equipment-count"]')?.textContent?.trim() === "0 / 6"`),
          8000,
          100,
        );
        const revertedAtk = Number(await evalJs(`document.querySelector('[data-testid="equip-stat-atk"]')?.textContent?.trim()`));
        assert.equal(revertedAtk, baseAtk, `Expected ATK to revert to ${baseAtk}, got ${revertedAtk}`);

        const dbUnequipped = await prisma.equipment.findMany({ where: { characterId: accUI.charId } });
        assert.equal(dbUnequipped.length, 0, "DB equipment should be 0 after UI Unequip");

        const unequippedShot = await cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf3_online_equipment_unequipped.png"), Buffer.from(unequippedShot.data, "base64"));

        // 6. Verify sword is back in Inventory (B)
        await pressKey("KeyV", "v");
        await waitFor(() => evalJs(`!document.querySelector('[data-testid="equipment-panel"]')`), 5000, 100);
        await pressKey("KeyB", "b");
        await waitFor(
          () => evalJs(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]'))`),
          5000,
          100,
        );

        // 7. Reload page & verify latest unequipped state persists cleanly
        await cdp("Page.reload", { ignoreCache: true });
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`), 20000, 200);
        await evalJs(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
        await waitFor(() => evalJs(`Boolean(document.querySelector('canvas'))`), 20000, 200);
        await sleep(2500);

        await pressKey("KeyV", "v");
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="equipment-panel"]'))`), 5000, 100);
        const reloadCount = await evalJs(`document.querySelector('[data-testid="equipment-count"]')?.textContent?.trim()`);
        const reloadAtk = Number(await evalJs(`document.querySelector('[data-testid="equip-stat-atk"]')?.textContent?.trim()`));
        assert.equal(reloadCount, "0 / 6");
        assert.equal(reloadAtk, baseAtk);
        await pressKey("KeyV", "v");
        await pressKey("KeyB", "b");
        await waitFor(
          () => evalJs(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]'))`),
          5000,
          100,
        );
        ws.close();

        assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join("; ")}`);
        assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join("; ")}`);
        assert.equal(restEquipCalls.length, 0, `Unexpected REST equip calls: ${restEquipCalls.join(", ")}`);
        return `UI Equip(B)->ATK ${baseAtk}->${equippedAtk}->Unequip(V)->${revertedAtk} + Reload persisted (0 errors, 0 REST /equipment)`;
      } finally {
        await killProcTree(chromeProc);
        await sleep(300);
        try {
          fs.rmSync(profileDir, { recursive: true, force: true });
        } catch {}
      }
    });
  } finally {
    await killProcTree(webProc);
    await killProcTree(rtProc);
    await killProcTree(apiProc);
    if (cleanupUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  const outPath = path.join(EVIDENCE_DIR, "hf3_results.json");
  fs.writeFileSync(outPath, JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
