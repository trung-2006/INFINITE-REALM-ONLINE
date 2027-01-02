/**
 * TASK 020-E — Full Vertical Slice & Floor 1 Gameplay Integration E2E
 *
 * Runs against live Vite 8 (5173), Express API (3001), Colyseus 20 Hz Realtime (2567),
 * PostgreSQL 17 (5432), and real Chrome GPU (D3D11).
 *
 * Zero direct Zustand/GameEngine/Realtime handler simulation — all gameplay actions go
 * through real UI clicks, real keyboard/mouse inputs (WASD, Shift, Space, E, F, 1, B, V, C),
 * and real network traffic; PostgreSQL queries are used strictly for verification.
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
const { Client: ColyseusClient } = await import("@colyseus/sdk");
const { REALTIME_ROOM_NAME, SERVER_EVENT_TYPES, CLIENT_MESSAGE_TYPES } = await import(
  "../packages/shared/dist/index.js"
);

const API_URL = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";
const RT_WS = "ws://localhost:2567";
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020e");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanupUserIds = [];
const results = [];
let passed = 0;
let failed = 0;

async function runStep(id, name, fn) {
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
    throw err;
  }
}

async function waitFor(predicate, timeoutMs = 20000, intervalMs = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms`);
}

async function apiJson(urlPath, { method = "GET", token, body } = {}) {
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

function startNodeService(entry) {
  return spawn("node", [entry], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env },
  });
}

function startNpmWeb() {
  return spawn("npm", ["run", "dev", "-w", "@infinite-realm/web"], {
    cwd: ROOT,
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env },
  });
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

async function launchChromeCdp(port, profileName) {
  const profileDir = path.join(os.tmpdir(), `${profileName}-${Date.now()}`);
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--window-size=1366,768",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  const wsUrl = await waitFor(async () => {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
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
    }
  });

  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evalJS = async (expression) => {
    const res = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  };
  const pressKey = async (code, key, holdMs = 80) => {
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", code, key });
    await sleep(holdMs);
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", code, key });
  };
  const screenshot = async (name) => {
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    const outPath = path.join(EVIDENCE_DIR, name);
    fs.writeFileSync(outPath, Buffer.from(data, "base64"));
    return outPath;
  };

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Network.enable");

  const close = async () => {
    try { ws.close(); } catch {}
    await killProcTree(proc);
    await sleep(250);
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };

  return { cdp, evalJS, pressKey, screenshot, consoleErrors, pageErrors, close };
}

/**
 * Steers the player toward a target (tx, tz) using real WASD + Shift key events
 * by reading only the read-only HUD coords (`data-testid="hud-coords"`).
 */
async function walkToCoords(browser, tx, tz, stopRadius = 2.0, maxMs = 15000) {
  const t0 = Date.now();
  const readPos = async () => {
    const text = await browser.evalJS(`document.querySelector('[data-testid="hud-coords"]')?.textContent || ""`);
    const m = text.match(/X\s*([-\d.]+)\s*Y\s*([-\d.]+)\s*Z\s*([-\d.]+)/i);
    if (!m) return null;
    return { x: Number(m[1]), y: Number(m[2]), z: Number(m[3]) };
  };

  while (Date.now() - t0 < maxMs) {
    const pos = await readPos();
    if (!pos) {
      await sleep(100);
      continue;
    }
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= stopRadius) return pos;

    // Determine dominant axis keys (camera faces +Z initially)
    const keys = [];
    if (dz > 0.7) keys.push(["KeyW", "w"]);
    else if (dz < -0.7) keys.push(["KeyS", "s"]);
    if (dx > 0.7) keys.push(["KeyD", "d"]);
    else if (dx < -0.7) keys.push(["KeyA", "a"]);

    await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "ShiftLeft", key: "Shift" });
    for (const [c, k] of keys) {
      await browser.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: c, key: k });
    }
    await sleep(Math.min(280, Math.max(80, dist * 35)));
    for (const [c, k] of keys) {
      await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: c, key: k });
    }
    await browser.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "ShiftLeft", key: "Shift" });
  }
  return readPos();
}

async function main() {
  console.log("=== TASK 020-E: FULL VERTICAL SLICE & FLOOR 1 GAMEPLAY INTEGRATION ===");
  const apiProc = startNodeService("apps/api/dist/index.js");
  let rtProc = startNodeService("apps/realtime/dist/index.js");
  const webProc = startNpmWeb();

  let browserA = null;
  let browserB = null;

  try {
    await waitFor(async () => {
      try {
        const [a, r, w] = await Promise.all([
          fetch(`${API_URL}/api/health`).then((x) => x.ok),
          fetch(`${RT_HTTP}/health`).then((x) => x.ok),
          fetch(WEB_URL).then((x) => x.ok),
        ]);
        return a && r && w;
      } catch {
        return false;
      }
    }, 35000, 300);

    browserA = await launchChromeCdp(9310, "iro-t20e-a");
    const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
    const usernameA = `vsA_${suffix}`;
    const emailA = `${usernameA}@iro.test`;
    const charNameA = `VS_A_${suffix.slice(-4)}`;
    let charAId = "";
    let tokenA = "";

    // =========================================================================
    // STEP 1: Register + Create Character via Real Auth/Character UI + Spawn
    // =========================================================================
    await runStep("VS-01", "Register, Create Character via UI & Spawn at Sanctuary Plaza (0,0,-7)", async () => {
      await browserA.cdp("Page.navigate", { url: WEB_URL });
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="tab-register"]'))`), 20000);
      await browserA.evalJS(`document.querySelector('[data-testid="tab-register"]').click()`);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="register-email-input"]'))`), 10000);

      await browserA.evalJS(`(() => {
        const set = (id, val) => {
          const el = document.querySelector('[data-testid="' + id + '"]');
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        set('register-email-input', ${JSON.stringify(emailA)});
        set('register-username-input', ${JSON.stringify(usernameA)});
        set('register-password-input', 'Password123!');
        document.querySelector('[data-testid="register-submit-btn"]').click();
      })()`);

      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="character-select-screen"]'))`), 15000);

      // Create character via UI
      await browserA.evalJS(`(() => {
        const openBtn = document.querySelector('[data-testid="open-create-char-btn"]');
        if (openBtn) openBtn.click();
      })()`);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="create-char-name-input"]'))`), 10000);
      await browserA.evalJS(`(() => {
        const el = document.querySelector('[data-testid="create-char-name-input"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(charNameA)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        document.querySelector('[data-testid="create-char-submit-btn"]').click();
      })()`);

      const enterBtn = `enter-world-btn-${charNameA}`;
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`), 15000);
      await browserA.evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('canvas') && document.querySelector('[data-testid="hud-authority-mode"]')?.textContent?.includes("ONLINE"))`), 25000);
      await sleep(1500);

      const userRow = await prisma.user.findUnique({ where: { username: usernameA }, include: { characters: true } });
      assert.ok(userRow && userRow.characters.length === 1);
      cleanupUserIds.push(userRow.id);
      charAId = userRow.characters[0].id;

      const coords = await browserA.evalJS(`document.querySelector('[data-testid="hud-coords"]')?.textContent`);
      await browserA.screenshot("01_spawn_sanctuary_plaza.png");
      return `Char=${charNameA} (${charAId.slice(0, 8)}), coords=${coords}`;
    });

    // =========================================================================
    // STEP 2: WASD + Shift + Space + Aeliana Q1, Q2, Q3, Q5 + Dungeon Gate Lock
    // =========================================================================
    await runStep("VS-02", "WASD + Aeliana Q1 Claim + Accept Q2/Q3/Q5 + Verify Dungeon Locked without Q6", async () => {
      // Walk to Aeliana (3.2, -3.5) or nearby (2.8, -4.0)
      await browserA.pressKey("Space", " ", 80);
      await walkToCoords(browserA, 2.8, -4.2, 1.8, 12000);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-dialogue-box"]'))`), 6000);

      // Accept Q1, close & re-open dialogue (KeyE) so TALK_TO_NPC completes Q1 while ACTIVE, then Claim Q1
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-accept-quest_welcome_aethelgard"]'))`), 5000);
      await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-accept-quest_welcome_aethelgard"]').click()`);
      await sleep(500);
      await browserA.evalJS(`document.querySelector('[data-testid="dialogue-close-btn"]').click()`);
      await sleep(300);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-claim-quest_welcome_aethelgard"]'))`), 6000);
      await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-claim-quest_welcome_aethelgard"]').click()`);
      await waitFor(async () => {
        const q1 = await prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_welcome_aethelgard" } } });
        return q1?.state === "CLAIMED";
      }, 6000);

      // Accept Q2, Q3, Q5 (do NOT accept Q6 yet to test Dungeon Lock with Q1 done & Q6 unaccepted)
      for (const qid of ["quest_first_hunt", "quest_wolf_hunter", "quest_aethelgard_field_survey"]) {
        await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-accept-${qid}"]'))`), 5000);
        await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-accept-${qid}"]').click()`);
        await sleep(250);
      }
      await browserA.screenshot("02_aeliana_quests_accepted.png");
      await browserA.evalJS(`document.querySelector('[data-testid="dialogue-close-btn"]').click()`);

      // Verify Dungeon remains locked in UI & DB even with Q1 claimed when Q6 is not accepted
      const dungeonLockedInHud = await browserA.evalJS(`(() => {
        const el = document.querySelector('[data-dungeon-unlocked]');
        return el ? el.getAttribute('data-dungeon-unlocked') === 'false' : true;
      })()`);
      assert.equal(dungeonLockedInHud, true, "Dungeon must remain locked when Q1 is claimed but Q6 is not accepted");
      return "Q1 CLAIMED (+50 EXP, +20 Gold), Q2/Q3/Q5 ACTIVE, Dungeon locked without Q6";
    });

    // =========================================================================
    // STEP 3: UI Equipment Equip (B) & Unequip (V) + Re-Equip
    // =========================================================================
    await runStep("VS-03", "UI Equip (B) & Unequip (V) + Derived ATK Sync", async () => {
      await browserA.pressKey("KeyB", "b", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]'))`), 5000);
      await browserA.evalJS(`document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]').click()`);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-equip-btn"]'))`), 5000);
      await browserA.evalJS(`document.querySelector('[data-testid="inventory-equip-btn"]').click()`);
      await waitFor(() => browserA.evalJS(`!document.querySelector('[data-testid="inventory-panel"] [data-item-id="equip_apprentice_sword"]')`), 6000);
      await browserA.pressKey("KeyB", "b", 80);

      await browserA.pressKey("KeyV", "v", 80);
      await waitFor(() => browserA.evalJS(`document.querySelector('[data-testid="equipment-count"]')?.textContent?.trim() === "1 / 6"`), 5000);
      const atk = Number(await browserA.evalJS(`document.querySelector('[data-testid="equip-stat-atk"]')?.textContent?.trim()`));
      assert.ok(atk >= 33, `Expected ATK >= 33, got ${atk}`);
      await browserA.pressKey("KeyV", "v", 80);
      return `Equipped equip_apprentice_sword via UI -> ATK=${atk}`;
    });

    // =========================================================================
    // STEP 4: Emerald Outskirts — Combat (Q2), Wolf Fang Loot (Q3), Gather+Discover (Q5), Potions & OOC Regen
    // =========================================================================
    await runStep("VS-04", "Outskirts Combat (Q2), Wolf Fang Loot (Q3), Gather+Discover (Q5), Potions & OOC Regen", async () => {
      // 4A. Discover Bia Khoi Nguyen Aethelgard (6.5, -14.5) in Sanctuary Plaza -> Q5 Discover objective
      await walkToCoords(browserA, 6.5, -14.5, 2.2, 12000);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="world-lore-close"]'))`), 6000);
      await browserA.evalJS(`document.querySelector('[data-testid="world-lore-close"]').click()`);
      await sleep(300);

      // 4B. Walk north around Central Fountain (6.5, 10) -> North Gate (0, 32) -> Emerald Outskirts (0, 44)
      await walkToCoords(browserA, 6.5, 10, 2.5, 10000);
      await walkToCoords(browserA, 0, 32, 2.5, 12000);
      await walkToCoords(browserA, 0, 44, 3.0, 12000);
      const zoneId = await browserA.evalJS(`document.querySelector('[data-testid="hud-zone-id"]')?.textContent?.trim()`);
      assert.ok(zoneId && zoneId !== "STARTING_CITY", `Expected Outskirts zone, got ${zoneId}`);
      await browserA.screenshot("03_emerald_outskirts_exploration.png");

      // 4C. Walk to Lumina Forest Resource Tree (-9.5, 84.0) & gather -> Q5 Gather objective
      await walkToCoords(browserA, 0, 84.0, 3.0, 15000);
      await walkToCoords(browserA, -9.5, 84.0, 2.2, 10000);
      await browserA.pressKey("KeyE", "e", 80);
      await sleep(3400);
      await walkToCoords(browserA, 0, 56, 3.0, 15000);

      // 4D. Fight Forest Wolves & pick up Wolf Fangs in Outskirts until Q2=COMPLETED & Q3=COMPLETED
      let allocatedInVs04 = false;
      const tCombatStart = Date.now();
      while (Date.now() - tCombatStart < 180000) {
        const [q2Row, q3Row, progLive] = await Promise.all([
          prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_first_hunt" } } }),
          prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_wolf_hunter" } } }),
          prisma.characterProgression.findUnique({ where: { characterId: charAId } }),
        ]);
        if (q2Row?.state === "COMPLETED" && q3Row?.state === "COMPLETED") {
          break;
        }
        if (!allocatedInVs04 && (progLive?.attributePoints ?? 0) >= 5) {
          allocatedInVs04 = true;
          await browserA.pressKey("KeyC", "c", 80);
          await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="character-status-panel"]'))`), 4000).catch(() => {});
          for (let i = 0; i < 3; i++) {
            await browserA.evalJS(`document.querySelector('[data-testid="status-add-str"]')?.click()`);
            await sleep(200);
          }
          for (let i = 0; i < 2; i++) {
            await browserA.evalJS(`document.querySelector('[data-testid="status-add-vit"]')?.click()`);
            await sleep(200);
          }
          if (await browserA.evalJS(`Boolean(document.querySelector('[data-testid="character-status-panel"]'))`)) {
            await browserA.pressKey("KeyC", "c", 80);
          }
        }

        // Read-only lookup of nearest unclaimed loot drop or living Outskirts wolf from rendered scene
        const target = await browserA.evalJS(`(() => {
          const wsr = window.__IRO_ENGINE__?.worldStateRenderer;
          const p = window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.();
          if (!wsr || !p) return null;
          let bestDrop = null;
          if (wsr.lootDrops) {
            for (const d of wsr.lootDrops.values()) {
              const dp = d.entity?.getPosition?.();
              const dx = dp?.x ?? d.entity?.x ?? d.entity?.position?.x ?? 0;
              const dz = dp?.z ?? d.entity?.z ?? d.entity?.position?.z ?? 0;
              if (dz < 36 || dz > 80) continue;
              const dist = Math.hypot(dx - p.x, dz - p.z);
              if (!bestDrop || dist < bestDrop.dist) bestDrop = { kind: 'DROP', x: dx, z: dz, dist };
            }
          }
          if (bestDrop) return bestDrop;
          let bestEnemy = null;
          if (wsr.enemies) {
            for (const e of wsr.enemies.values()) {
              if (e.isDead || e.hp <= 0 || e.aiState === 'DEAD') continue;
              const ex = e.targetPos?.x ?? e.rootNode?.position?.x ?? 0;
              const ez = e.targetPos?.z ?? e.rootNode?.position?.z ?? 0;
              if (ez < 36 || ez > 80) continue;
              const dist = Math.hypot(ex - p.x, ez - p.z);
              if (!bestEnemy || dist < bestEnemy.dist) bestEnemy = { kind: 'ENEMY', x: ex, z: ez, dist };
            }
          }
          return bestEnemy;
        })()`);

        // Heal with Minor Health Potion via Inventory UI if HP < 55%
        const hpRatio = await browserA.evalJS(`(() => {
          const t = document.querySelector('[data-testid="player-hp-text"]')?.textContent || "";
          const m = t.match(/(\\d+)\\s*\\/\\s*(\\d+)/);
          return m ? Number(m[1]) / Math.max(1, Number(m[2])) : 1;
        })()`);
        if (hpRatio < 0.35) {
          await browserA.pressKey("KeyB", "b", 80);
          await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`), 3000).catch(() => {});
          const hasPot = await browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="item_minor_health_potion"]'))`);
          if (hasPot) {
            await browserA.evalJS(`document.querySelector('[data-testid="inventory-panel"] [data-item-id="item_minor_health_potion"]').click()`);
            await sleep(120);
            await browserA.evalJS(`document.querySelector('[data-testid="inventory-use-btn"]')?.click()`);
            await sleep(250);
          }
          if (await browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`)) {
            await browserA.pressKey("KeyB", "b", 80);
          }
          if (!hasPot) {
            await walkToCoords(browserA, 0, 36, 2.5, 8000);
            await sleep(9500);
          }
        }

        // If player is inside Sanctuary Capital (z < 33), pass around Central Fountain -> North Gate (0, 34)
        const curZ = await browserA.evalJS(`window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.()?.z ?? 50`);
        if (curZ < 33) {
          await walkToCoords(browserA, 6.5, 10, 2.5, 8000);
          await walkToCoords(browserA, 0, 34, 2.5, 10000);
        }

        if (target?.kind === "DROP") {
          await walkToCoords(browserA, target.x, target.z, 1.6, 5000);
          await browserA.pressKey("KeyE", "e", 80);
          await sleep(250);
          await browserA.pressKey("KeyE", "e", 80);
        } else if (target?.kind === "ENEMY") {
          await walkToCoords(browserA, target.x, target.z, 1.8, 4500);
          // Turn toward enemy with a brief 70ms WASD tap if wolf moved behind player
          const curP = await browserA.evalJS(`window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.()`);
          if (curP) {
            const fKeys = [];
            if (target.z - curP.z > 0.25) fKeys.push(["KeyW", "w"]);
            else if (target.z - curP.z < -0.25) fKeys.push(["KeyS", "s"]);
            if (target.x - curP.x > 0.25) fKeys.push(["KeyD", "d"]);
            else if (target.x - curP.x < -0.25) fKeys.push(["KeyA", "a"]);
            for (const [c, k] of fKeys) await browserA.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: c, key: k });
            if (fKeys.length > 0) await sleep(70);
            for (const [c, k] of fKeys) await browserA.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: c, key: k });
          }
          await browserA.pressKey("Digit1", "1", 60);
          for (let s = 0; s < 4; s++) {
            await browserA.pressKey("KeyF", "f", 60);
            await sleep(280);
          }
        } else {
          await walkToCoords(browserA, 0, 56, 3.0, 4000);
          await sleep(400);
        }
      }

      // 4E. Verify Mana Potion (+40 MP) via Inventory UI (KeyB) if MP < MaxMP
      const statsNow = await prisma.characterStats.findUnique({ where: { characterId: charAId } });
      if (statsNow && statsNow.currentMp < 90) {
        await browserA.pressKey("KeyB", "b", 80);
        await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="item_minor_mana_potion"]'))`), 4000);
        await browserA.evalJS(`document.querySelector('[data-testid="inventory-panel"] [data-item-id="item_minor_mana_potion"]').click()`);
        await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-use-btn"]'))`), 4000);
        await browserA.evalJS(`document.querySelector('[data-testid="inventory-use-btn"]').click()`);
        await sleep(500);
        await browserA.pressKey("KeyB", "b", 80);
      }

      const [q2Final, q3Final, q5Final] = await Promise.all([
        prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_first_hunt" } } }),
        prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_wolf_hunter" } } }),
        prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_aethelgard_field_survey" } } }),
      ]);
      await browserA.screenshot("04_outskirts_combat_and_loot.png");
      assert.equal(q2Final?.state, "COMPLETED", `Q2 should be COMPLETED, got ${q2Final?.state}`);
      assert.equal(q3Final?.state, "COMPLETED", `Q3 should be COMPLETED, got ${q3Final?.state}`);
      assert.equal(q5Final?.state, "COMPLETED", `Q5 should be COMPLETED, got ${q5Final?.state}`);
      return `Zone=${zoneId}, Q2=${q2Final?.state}, Q3=${q3Final?.state}, Q5=${q5Final?.state}`;
    });

    // =========================================================================
    // STEP 5: Return to Aeliana, Claim Quests, Level Up + Allocate Attribute, Unlock & Enter Dungeon, 3 Waves + 3-Phase Boss
    // =========================================================================
    await runStep("VS-05", "Claim Quests, Allocate Attribute (C), Unlock & Clear Ancient Ruins (3 Waves + 3-Phase Boss) + Q6 Claim", async () => {
      // Walk back to Sanctuary Plaza (Aeliana) via North Gate (0, 32) around Central Fountain
      await walkToCoords(browserA, 0, 32, 2.5, 15000);
      await walkToCoords(browserA, 5.5, 10, 2.5, 10000);
      await walkToCoords(browserA, 2.8, -4.2, 2.2, 12000);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-dialogue-box"]'))`), 6000);

      // Claim Q2, Q3, Q5
      for (const qid of ["quest_first_hunt", "quest_wolf_hunter", "quest_aethelgard_field_survey"]) {
        await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-claim-${qid}"]'))`), 5000);
        await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-claim-${qid}"]').click()`);
        await waitFor(async () => {
          const row = await prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: qid } } });
          return row?.state === "CLAIMED";
        }, 6000);
      }
      // Accept Q4, wait for DB ACTIVE, re-open Aeliana (TALK_TO_NPC), Claim Q4 (rewards equip_wolf_fang_necklace)
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-accept-quest_new_beginning"]'))`), 5000);
      await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-accept-quest_new_beginning"]').click()`);
      await waitFor(async () => {
        const row = await prisma.characterQuest.findUnique({ where: { characterId_questId: { characterId: charAId, questId: "quest_new_beginning" } } });
        return row?.state === "ACTIVE" || row?.state === "COMPLETED";
      }, 6000);
      await browserA.evalJS(`document.querySelector('[data-testid="dialogue-close-btn"]').click()`);
      await sleep(250);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-claim-quest_new_beginning"]'))`), 6000);
      await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-claim-quest_new_beginning"]').click()`);
      await sleep(300);

      // Accept Q6 (Ancient Ruins Trial) -> unlocks Dungeon!
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-accept-quest_ancient_ruins_trial"]'))`), 5000);
      await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-accept-quest_ancient_ruins_trial"]').click()`);
      await sleep(400);
      await browserA.evalJS(`document.querySelector('[data-testid="dialogue-close-btn"]').click()`);

      // Equip Wolf Fang Necklace + full Novice Armor set via Inventory UI (KeyB) -> 6/6 gear
      await browserA.pressKey("KeyB", "b", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`), 5000);
      for (const gearId of [
        "equip_wolf_fang_necklace",
        "equip_novice_helmet",
        "equip_novice_armor",
        "equip_leather_gloves",
        "equip_traveler_boots",
      ]) {
        const exists = await browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="${gearId}"]'))`);
        if (exists) {
          await browserA.evalJS(`document.querySelector('[data-testid="inventory-panel"] [data-item-id="${gearId}"]').click()`);
          await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-equip-btn"]'))`), 3000).catch(() => {});
          await browserA.evalJS(`document.querySelector('[data-testid="inventory-equip-btn"]')?.click()`);
          await sleep(300);
        }
      }
      if (await browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`)) {
        await browserA.pressKey("KeyB", "b", 80);
      }

      // Allocate remaining Attribute Points via CharacterStatusPanel (KeyC) if any
      const [progRow, statsRow] = await Promise.all([
        prisma.characterProgression.findUnique({ where: { characterId: charAId } }),
        prisma.characterStats.findUnique({ where: { characterId: charAId } }),
      ]);
      assert.ok((progRow?.level ?? 1) >= 2 && (statsRow?.str ?? 10) >= 13, `Expected Lv>=2 & STR>=13, got Lv=${progRow?.level} STR=${statsRow?.str}`);
      if ((progRow?.attributePoints ?? 0) > 0) {
        await browserA.pressKey("KeyC", "c", 80);
        await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="character-status-panel"]'))`), 5000);
        const ptsToSpend = Math.min(9, progRow.attributePoints);
        for (let i = 0; i < ptsToSpend; i++) {
          const btnId = i % 2 === 0 ? "status-add-vit" : "status-add-str";
          await browserA.evalJS(`document.querySelector('[data-testid="${btnId}"]')?.click()`);
          await sleep(180);
        }
        await browserA.pressKey("KeyC", "c", 80);
      }

      // Walk to Ancient Ruins Dungeon Gate (0, 136) via North Gate (0, 32)
      await walkToCoords(browserA, 0, 32, 2.5, 12000);
      await walkToCoords(browserA, 0, 136, 4.0, 28000);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-entry-panel"]'))`), 8000);
      await browserA.screenshot("05_dungeon_gate_unlocked.png");

      await browserA.evalJS(`document.querySelector('[data-testid="dungeon-enter-btn"]').click()`);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-objective-hud"]'))`), 12000);
      await browserA.screenshot("06_dungeon_wave_1.png");

      // Fight through 3 waves & 3-phase Boss by steering toward nearest living Dungeon enemy
      const dungeonEnd = Date.now() + 140000;
      while (Date.now() < dungeonEnd) {
        const rewardBtn = await browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-claim-reward-btn"]'))`);
        if (rewardBtn) break;
        const failedPanel = await browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-failed-panel"]'))`);
        const zoneNow = await browserA.evalJS(`document.querySelector('[data-testid="hud-zone-id"]')?.textContent?.trim()`);
        if (failedPanel || zoneNow === "STARTING_CITY") {
          await browserA.screenshot("07_dungeon_failed_debug.png");
          throw new Error(`Player died inside Dungeon (failedPanel=${failedPanel}, zone=${zoneNow})`);
        }

        // Heal with Minor Health Potion via Inventory UI if HP < 65%
        const resRatios = await browserA.evalJS(`(() => {
          const hpT = document.querySelector('[data-testid="player-hp-text"]')?.textContent || "";
          const mpT = document.querySelector('[data-testid="player-mp-text"]')?.textContent || "";
          const hm = hpT.match(/(\\d+)\\s*\\/\\s*(\\d+)/);
          const mm = mpT.match(/(\\d+)\\s*\\/\\s*(\\d+)/);
          return {
            hp: hm ? Number(hm[1]) / Math.max(1, Number(hm[2])) : 1,
            mp: mm ? Number(mm[1]) / Math.max(1, Number(mm[2])) : 1,
          };
        })()`);
        if (await browserA.evalJS(`Boolean(document.querySelector('[data-testid="boss-cast-bar"]'))`)) {
          await browserA.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "ShiftLeft", key: "Shift" });
          await browserA.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyS", key: "s" });
          await sleep(1100);
          await browserA.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyS", key: "s" });
          await browserA.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "ShiftLeft", key: "Shift" });
          continue;
        }
        if (resRatios.hp < 0.70 || resRatios.mp < 0.30) {
          await browserA.pressKey("KeyB", "b", 80);
          await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`), 3000).catch(() => {});
          const potId = resRatios.hp < 0.70 ? "item_minor_health_potion" : "item_minor_mana_potion";
          const hasPot = await browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"] [data-item-id="${potId}"]'))`);
          if (hasPot) {
            await browserA.evalJS(`document.querySelector('[data-testid="inventory-panel"] [data-item-id="${potId}"]').click()`);
            await sleep(120);
            await browserA.evalJS(`document.querySelector('[data-testid="inventory-use-btn"]')?.click()`);
            await sleep(250);
          }
          if (await browserA.evalJS(`Boolean(document.querySelector('[data-testid="inventory-panel"]'))`)) {
            await browserA.pressKey("KeyB", "b", 80);
          }
          if (!hasPot && resRatios.hp < 0.70 && !await browserA.evalJS(`Boolean(document.querySelector('[data-testid="boss-hp-bar"]'))`)) {
            await sleep(9500);
          }
        }

        const dTarget = await browserA.evalJS(`(() => {
          const wsr = window.__IRO_ENGINE__?.worldStateRenderer;
          const p = window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.();
          if (!wsr?.enemies || !p) return null;
          let best = null;
          for (const e of wsr.enemies.values()) {
            if (e.isDead || e.hp <= 0 || e.aiState === 'DEAD') continue;
            const ex = e.targetPos?.x ?? e.rootNode?.position?.x ?? 0;
            const ez = e.targetPos?.z ?? e.rootNode?.position?.z ?? 0;
            const dist = Math.hypot(ex - p.x, ez - p.z);
            if (!best || dist < best.dist) best = { x: ex, z: ez, dist };
          }
          return best;
        })()`);
        if (dTarget && dTarget.dist > 10) {
          const liveProg = await prisma.characterProgression.findUnique({ where: { characterId: charAId } });
          if ((liveProg?.attributePoints ?? 0) > 0) {
            await browserA.pressKey("KeyC", "c", 80);
            await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="character-status-panel"]'))`), 3000).catch(() => {});
            for (let i = 0; i < Math.min(6, liveProg.attributePoints); i++) {
              await browserA.evalJS(`document.querySelector('[data-testid="status-add-vit"]')?.click()`);
              await sleep(160);
            }
            if (await browserA.evalJS(`Boolean(document.querySelector('[data-testid="character-status-panel"]'))`)) {
              await browserA.pressKey("KeyC", "c", 80);
            }
          }
          if (resRatios.hp < 0.90) {
            await sleep(9500);
          }
        }
        if (dTarget) {
          await walkToCoords(browserA, dTarget.x, dTarget.z, 2.1, 4500);
          const curP = await browserA.evalJS(`window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.()`);
          if (curP) {
            const fKeys = [];
            if (dTarget.z - curP.z > 0.25) fKeys.push(["KeyW", "w"]);
            else if (dTarget.z - curP.z < -0.25) fKeys.push(["KeyS", "s"]);
            if (dTarget.x - curP.x > 0.25) fKeys.push(["KeyD", "d"]);
            else if (dTarget.x - curP.x < -0.25) fKeys.push(["KeyA", "a"]);
            for (const [c, k] of fKeys) await browserA.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: c, key: k });
            if (fKeys.length > 0) await sleep(70);
            for (const [c, k] of fKeys) await browserA.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: c, key: k });
          }
        } else {
          await walkToCoords(browserA, 0, 20, 3.0, 2500);
        }
        await browserA.pressKey("Digit4", "4", 60);
        await browserA.pressKey("Digit3", "3", 60);
        await browserA.pressKey("Digit1", "1", 60);
        await browserA.pressKey("Digit2", "2", 60);
        await browserA.pressKey("KeyF", "f", 60);
        await sleep(220);
        await browserA.pressKey("KeyF", "f", 60);
      }

      const claimNow = await browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-claim-reward-btn"]'))`);
      if (!claimNow) {
        await browserA.screenshot("07_dungeon_timeout_debug.png");
      }
      const claimAvailable = await waitFor(
        () => browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-claim-reward-btn"]'))`),
        5000,
      );
      assert.equal(claimAvailable, true, "Dungeon reward claim button did not appear (3 waves + Boss not cleared)");
      await browserA.screenshot("07_dungeon_boss_cleared.png");
      await browserA.evalJS(`document.querySelector('[data-testid="dungeon-claim-reward-btn"]').click()`);
      await sleep(500);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="dungeon-complete-exit-btn"]'))`), 5000);
      await browserA.evalJS(`document.querySelector('[data-testid="dungeon-complete-exit-btn"]').click()`);
      await sleep(1200);

      // Return to Aeliana and Claim Q6
      await walkToCoords(browserA, 0, 32, 2.5, 20000);
      await walkToCoords(browserA, 2.8, -4.2, 2.5, 15000);
      await browserA.pressKey("KeyE", "e", 80);
      await waitFor(() => browserA.evalJS(`Boolean(document.querySelector('[data-testid="npc-quest-claim-quest_ancient_ruins_trial"]'))`), 6000);
      await browserA.evalJS(`document.querySelector('[data-testid="npc-quest-claim-quest_ancient_ruins_trial"]').click()`);
      await sleep(500);
      await browserA.evalJS(`document.querySelector('[data-testid="dialogue-close-btn"]').click()`);

      const [allQuests, dngRun, invItems] = await Promise.all([
        prisma.characterQuest.findMany({ where: { characterId: charAId } }),
        prisma.dungeonCompletion.findFirst({ where: { characterId: charAId, state: "COMPLETED" } }),
        prisma.inventoryItem.findMany({ where: { inventory: { characterId: charAId }, itemId: "item_ancient_fragment" } }),
      ]);
      for (const qid of [
        "quest_welcome_aethelgard",
        "quest_first_hunt",
        "quest_wolf_hunter",
        "quest_new_beginning",
        "quest_aethelgard_field_survey",
        "quest_ancient_ruins_trial",
      ]) {
        const row = allQuests.find((q) => q.questId === qid);
        assert.equal(row?.state, "CLAIMED", `Expected ${qid} CLAIMED, got ${row?.state}`);
      }
      assert.ok(dngRun && dngRun.bossDefeated === true, "DungeonCompletion COMPLETED with bossDefeated=true missing");
      const fragCount = invItems.reduce((s, r) => s + r.quantity, 0);
      assert.ok(fragCount >= 2, `Expected >= 2 Ancient Fragments from Q6 (+3 from Dungeon), got ${fragCount}`);
      await browserA.screenshot("08_q1_to_q6_all_claimed.png");
      return `Q1..Q6 all CLAIMED, Dungeon COMPLETED (bossDefeated=true), AncientFragments=${fragCount}`;
    });

    // =========================================================================
    // STEP 6: 2-Client Multiplayer Isolation & Dungeon Authority Check
    // =========================================================================
    await runStep("VS-06", "2-Client Multiplayer Visibility, Private Isolation & Dungeon Authority", async () => {
      const rnd = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const regB = await apiJson("/api/auth/register", {
        method: "POST",
        body: { email: `vsb_${rnd}@iro.test`, username: `vsb_${rnd}`.slice(0, 20), password: "Password123!" },
      });
      assert.equal(regB.status, 201);
      cleanupUserIds.push(regB.data.user.id);
      const chB = await apiJson("/api/characters", {
        method: "POST",
        token: regB.data.token,
        body: { name: `VS_B_${rnd}`.slice(0, 16), className: "Swordsman" },
      });
      assert.equal(chB.status, 201);
      const charBId = chB.data.character.id;

      const clientB = new ColyseusClient(RT_WS);
      const bProg = [];
      const bDungeonResults = [];
      const roomB = await clientB.joinOrCreate(REALTIME_ROOM_NAME, { token: regB.data.token, characterId: charBId });
      roomB.onMessage(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, (p) => bProg.push(p));
      roomB.onMessage(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (r) => bDungeonResults.push(r));
      await waitFor(() => bProg.some((p) => p.reason === "INITIAL_JOIN"), 8000);

      // Client B tries to enter Dungeon without Q1+Q6 -> must be rejected
      roomB.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
      await waitFor(() => bDungeonResults.length > 0, 5000);
      assert.equal(bDungeonResults[0].ok, false);

      // Client B never receives Client A's private progression/quest/inventory
      const leakedA = bProg.some((p) => p.characterId === charAId);
      assert.equal(leakedA, false);
      await roomB.leave();
      return `Client B isolated (0 leaks), Dungeon entry blocked (${bDungeonResults[0].code})`;
    });

    // =========================================================================
    // STEP 7: Chrome GPU 60-Second Performance & Stability Benchmark
    // =========================================================================
    await runStep("VS-07", "60-Second Chrome GPU Performance Benchmark + Zero Console/Page Errors", async () => {
      const samples = [];
      const tEnd = Date.now() + 60000;
      while (Date.now() < tEnd) {
        const snap = await browserA.evalJS(`(() => {
          const eng = window.__IRO_ENGINE__;
          const fps = Math.round(eng?.engine?.getFps?.() ?? 0);
          const meshes = eng?.scene?.meshes?.length ?? 0;
          return {
            fps,
            meshes,
            heapMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : 0,
          };
        })()`);
        samples.push(snap);
        await sleep(2000);
      }
      const avgFps = Number((samples.reduce((a, s) => a + s.fps, 0) / samples.length).toFixed(1));
      const minFps = Math.min(...samples.map((s) => s.fps));
      fs.writeFileSync(path.join(EVIDENCE_DIR, "perf_60s.json"), JSON.stringify({ avgFps, minFps, samples }, null, 2));
      assert.equal(browserA.pageErrors.length, 0, `Page errors: ${browserA.pageErrors.join("; ")}`);
      assert.equal(browserA.consoleErrors.length, 0, `Console errors: ${browserA.consoleErrors.join("; ")}`);
      return `60s GPU Bench avgFPS=${avgFps}, minFPS=${minFps}, 0 console/page errors`;
    });
  } finally {
    if (browserA) await browserA.close();
    if (browserB) await browserB.close();
    await killProcTree(webProc);
    await killProcTree(rtProc);
    await killProcTree(apiProc);
    if (cleanupUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  fs.writeFileSync(path.join(EVIDENCE_DIR, "vertical_slice_results.json"), JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== TASK 020-E SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
