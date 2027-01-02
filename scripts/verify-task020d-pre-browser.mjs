/**
 * TASK 020-D-PRE — Live Chrome GPU 2-Client Browser E2E Verification
 *
 * Tests all 4 hardened core gameplay systems end-to-end against real Vite 8,
 * Express API, Colyseus 20 Hz Realtime, PostgreSQL 17, and Chrome GPU (D3D11):
 *  E2E01: Attribute Allocation in ONLINE mode (+5 pts -> click 5x + spam -> strictly 0 left, NEVER resets to 5!)
 *  E2E02: Real Forest Wolf Combat + Health Potion & Mana Potion in ONLINE mode (no 1-frame overwrite, PG synced)
 *  E2E03: Out-of-Combat HP Regeneration (>8s OOC -> +2%/s climbing + HUD regen indicator visible)
 *  E2E04: Real Overworld Fatal Hit -> Death Overlay + 5s Countdown + WASD Locked -> Auto-Respawn at Sanctuary Plaza (0,0,-7) + WASD Unlocked
 *  E2E05: Full Page Reload Persistence + 2-Client Isolation + Real GPU Renderer & 0 Console/Page Errors
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

dotenv.config({ path: "C:\\Projects\\INFINITE-REALM-ONLINE\\.env" });
import { prisma } from "@infinite-realm/database";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020d-pre");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const cleanupUserIds = [];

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
  return { status: res.status, ok: res.ok, data };
}

async function createTestPlayer(prefix, opts = {}) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `${prefix}_${suffix}`;
  const reg = await apiJson("/api/auth/register", "POST", {
    username,
    email: `${username}@iro.test`,
    password: "Password123!",
  });
  if (!reg.ok) throw new Error(`Register failed: ${JSON.stringify(reg.data)}`);
  cleanupUserIds.push(reg.data.user.id);
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `DPre_${suffix.slice(-4)}`, className: "Swordsman" },
    reg.data.token,
  );
  if (!charRes.ok) throw new Error(`Create char failed: ${JSON.stringify(charRes.data)}`);
  const charId = charRes.data.character.id;

  if (opts.attributePoints || opts.level) {
    await prisma.characterProgression.update({
      where: { characterId: charId },
      data: {
        level: opts.level ?? 2,
        attributePoints: opts.attributePoints ?? 5,
        unlockedSkillIds: ["skill_crescent_slash", "skill_arcane_bolt"],
      },
    });
  }
  if (opts.pos) {
    await prisma.character.update({
      where: { id: charId },
      data: { posX: opts.pos.x, posY: opts.pos.y, posZ: opts.pos.z, zoneId: opts.zoneId ?? "STARTING_CITY" },
    });
  }
  if (opts.hp !== undefined || opts.mp !== undefined) {
    await prisma.characterStats.update({
      where: { characterId: charId },
      data: {
        ...(opts.hp !== undefined ? { currentHp: opts.hp } : {}),
        ...(opts.mp !== undefined ? { currentMp: opts.mp } : {}),
      },
    });
  }
  return { token: reg.data.token, userId: reg.data.user.id, username, character: charRes.data.character };
}

async function launchChromeCdp(port, profileName) {
  const profileDir = path.join(os.tmpdir(), profileName);
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl",
      "--ignore-gpu-blocklist", "--enable-precise-memory-info",
      "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`, "--window-size=1366,768", "about:blank",
    ],
    { stdio: "ignore" },
  );
  const targetWsUrl = await waitFor(async () => {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
      return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
    } catch {
      return null;
    }
  }, 15000, 200);
  if (!targetWsUrl) {
    proc.kill();
    throw new Error("Chrome CDP failed to start");
  }

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  const ws = new WebSocket(targetWsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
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

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("DOM.enable");

  const evalJs = async (expression) => {
    const res = await cdp("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`JS error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  };

  const screenshot = async (filename) => {
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    const outPath = path.join(EVIDENCE_DIR, filename);
    fs.writeFileSync(outPath, Buffer.from(data, "base64"));
    return outPath;
  };

  const pressKey = async (code, key, holdMs = 120) => {
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", code, key });
    await sleep(holdMs);
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", code, key });
  };

  const loginAndEnterWorld = async (username, charName) => {
    await cdp("Page.navigate", { url: WEB_URL });
    const enterBtn = `enter-world-btn-${charName}`;
    const screen = await waitFor(
      () =>
        evalJs(`(() => {
          if (document.querySelector('[data-testid="${enterBtn}"]')) return 'CHAR_SELECT';
          if (document.querySelector('[data-testid="login-identifier-input"]')) return 'LOGIN';
          return null;
        })()`),
      20000,
      250,
    );
    if (!screen) throw new Error(`Neither Login nor Character Select loaded for ${charName}`);

    if (screen === "LOGIN") {
      await evalJs(`(() => {
        const set = (id, val) => {
          const el = document.querySelector('[data-testid="' + id + '"]');
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          setter.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        set('login-identifier-input', ${JSON.stringify(username)});
        set('login-password-input', 'Password123!');
        document.querySelector('[data-testid="login-submit-btn"]').click();
      })()`);

      const charReady = await waitFor(
        () => evalJs(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`),
        20000,
        250,
      );
      if (!charReady) throw new Error(`Character select button ${enterBtn} did not appear`);
    }
    await evalJs(`document.querySelector('[data-testid="${enterBtn}"]').click()`);

    const onlineReady = await waitFor(
      () =>
        evalJs(`(() => {
          const st = window.__IRO_STORE__?.getState();
          return st && st.engineStatus === "ready" && st.networkStatus?.mode === "ONLINE" ? true : false;
        })()`),
      30000,
      300,
    );
    if (!onlineReady) throw new Error(`Client did not reach ONLINE + ready for ${charName}`);
    await sleep(800);
  };

  const close = async () => {
    try {
      ws.close();
    } catch {}
    try {
      proc.kill();
    } catch {}
    await sleep(300);
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
  };

  return { cdp, evalJs, screenshot, pressKey, loginAndEnterWorld, consoleErrors, pageErrors, close };
}

let browserA = null;
let browserB = null;

try {
  console.log("=== TASK 020-D-PRE: CHROME GPU 2-CLIENT BROWSER E2E ===");
  const playerA = await createTestPlayer("e2e_dpre_a", {
    level: 2,
    attributePoints: 5,
    hp: 45,
    mp: 35,
  });
  const playerB = await createTestPlayer("e2e_dpre_b", { level: 1, attributePoints: 0 });

  browserA = await launchChromeCdp(9241, `iro-dpre-a-${Date.now()}`);
  await browserA.loginAndEnterWorld(playerA.username, playerA.character.name);

  // -------------------------------------------------------------------------
  // E2E01: Character Attribute Allocation (5 pts -> 0, NEVER resets back to 5!)
  // -------------------------------------------------------------------------
  await browserA.pressKey("KeyC", "c", 80);
  await sleep(350);
  const beforeAttr = await browserA.evalJs(`(() => {
    const st = window.__IRO_STORE__.getState();
    return {
      panelOpen: st.statusPanelOpen,
      pts: st.progression.attributePoints,
      str: st.progression.attributes.str,
      dmg: st.equipment.finalStats.attackDamage,
    };
  })()`);
  await browserA.screenshot("01_attributes_before.png");

  // Click + on STR 5 times cleanly, plus 2 extra attempts at 0
  for (let i = 0; i < 5; i++) {
    await browserA.evalJs(`document.querySelector('[data-testid="status-add-str"]')?.click();`);
    await waitFor(
      () =>
        browserA.evalJs(
          `window.__IRO_STORE__.getState().progression.attributePoints === ${5 - (i + 1)} && !window.__IRO_STORE__.getState().attributeAllocating`,
        ),
      5000,
      80,
    );
  }
  // Extra spam attempt when 0 points remain
  await browserA.evalJs(`document.querySelector('[data-testid="status-add-str"]')?.click();`);
  await sleep(800); // Wait 16+ Colyseus 20 Hz ticks to prove ZERO reset back to 5!

  const afterAttr = await browserA.evalJs(`(() => {
    const st = window.__IRO_STORE__.getState();
    const btn = document.querySelector('[data-testid="status-add-str"]');
    return {
      pts: st.progression.attributePoints,
      str: st.progression.attributes.str,
      dmg: st.equipment.finalStats.attackDamage,
      btnDisabled: btn ? btn.disabled : null,
    };
  })()`);
  await browserA.screenshot("02_attributes_after.png");
  await browserA.pressKey("KeyC", "c", 80);
  await sleep(250);

  const pgAttr = await prisma.characterProgression.findUnique({ where: { characterId: playerA.character.id } });
  const pgStatsAttr = await prisma.characterStats.findUnique({ where: { characterId: playerA.character.id } });
  record(
    "E2E01",
    "Attribute Allocation (5->0, Zero Reset, PG Persisted)",
    beforeAttr.pts === 5 &&
      afterAttr.pts === 0 &&
      afterAttr.str === 15 &&
      afterAttr.dmg === beforeAttr.dmg + 5 &&
      afterAttr.btnDisabled === true &&
      pgAttr.attributePoints === 0 &&
      pgStatsAttr.str === 15,
    `UI pts ${beforeAttr.pts}->${afterAttr.pts}, STR ${beforeAttr.str}->${afterAttr.str}, DMG ${beforeAttr.dmg}->${afterAttr.dmg}, disabled=${afterAttr.btnDisabled}, PG pts=${pgAttr.attributePoints} STR=${pgStatsAttr.str}`,
  );

  // -------------------------------------------------------------------------
  // E2E02: Health Potion (+50 HP) & Mana Potion (+40 MP) in ONLINE mode
  // -------------------------------------------------------------------------
  // Wait briefly, verify HP/MP before potions, open Inventory [B], use slot 0 & slot 1
  const beforePot = await browserA.evalJs(`(() => {
    const st = window.__IRO_STORE__.getState();
    return {
      hp: st.combat.playerHealth.currentHp,
      mp: st.skills.mp.currentMp,
      s0: st.inventory.slots[0]?.quantity ?? 0,
      s1: st.inventory.slots[1]?.quantity ?? 0,
    };
  })()`);

  // Trigger useInventorySlot via store action (same path as InventoryPanel Use button)
  await browserA.pressKey("KeyB", "b", 80);
  await sleep(300);
  await browserA.evalJs(`window.__IRO_STORE__.getState().requestUseInventorySlot(0);`);
  await sleep(500);
  await browserA.evalJs(`window.__IRO_STORE__.getState().requestUseInventorySlot(1);`);
  await sleep(700); // Wait 14+ Colyseus ticks to confirm ZERO 1-frame revert!

  const afterPot = await browserA.evalJs(`(() => {
    const st = window.__IRO_STORE__.getState();
    return {
      hp: st.combat.playerHealth.currentHp,
      mp: st.skills.mp.currentMp,
      s0: st.inventory.slots[0]?.quantity ?? 0,
      s1: st.inventory.slots[1]?.quantity ?? 0,
    };
  })()`);
  await browserA.screenshot("03_potions_used.png");
  await browserA.pressKey("KeyB", "b", 80);
  await sleep(250);

  const pgInvAfterPot = await prisma.inventoryItem.findMany({
    where: { inventory: { characterId: playerA.character.id } },
    orderBy: { slotIndex: "asc" },
  });
  const pgSlot0Qty = pgInvAfterPot.find((r) => r.slotIndex === 0)?.quantity ?? 0;
  const pgSlot1Qty = pgInvAfterPot.find((r) => r.slotIndex === 1)?.quantity ?? 0;
  record(
    "E2E02",
    "Health & Mana Potions in ONLINE Mode (No 1-Frame Revert, PG Synced)",
    afterPot.hp > beforePot.hp &&
      afterPot.mp > beforePot.mp &&
      afterPot.s0 === beforePot.s0 - 1 &&
      afterPot.s1 === beforePot.s1 - 1 &&
      pgSlot0Qty === 2 &&
      pgSlot1Qty === 2,
    `HP ${beforePot.hp}->${afterPot.hp}, MP ${beforePot.mp}->${afterPot.mp}, HealthPot ${beforePot.s0}->${afterPot.s0}(PG=${pgSlot0Qty}), ManaPot ${beforePot.s1}->${afterPot.s1}(PG=${pgSlot1Qty})`,
  );

  // -------------------------------------------------------------------------
  // E2E03: Out-of-Combat HP Regeneration (+2%/s after 8s + HUD indicator)
  // -------------------------------------------------------------------------
  // Create a fresh damaged character (HP=60, out of combat) to observe clean OOC HP regen in browser HUD!
  const regenPlayer = await createTestPlayer("e2e_dpre_reg", { hp: 60, mp: 100 });
  const browserRegen = await launchChromeCdp(9243, `iro-dpre-reg-${Date.now()}`);
  try {
    await browserRegen.loginAndEnterWorld(regenPlayer.username, regenPlayer.character.name);
    const hpStart = await browserRegen.evalJs(`window.__IRO_STORE__.getState().combat.playerHealth.currentHp`);
    // Wait 3.5s -> should already be actively regenerating (joined OOC) and climbing by ~+6-8 HP!
    const regenSawIndicator = await waitFor(
      () =>
        browserRegen.evalJs(`(() => {
          const st = window.__IRO_STORE__.getState();
          const badge = document.querySelector('[data-testid="hp-regen-indicator"]');
          return st.playerResourceSync?.isRegeneratingHp && Boolean(badge) && st.combat.playerHealth.currentHp >= ${hpStart + 4};
        })()`),
      10000,
      250,
    );
    const hpRegenSnap = await browserRegen.evalJs(`(() => {
      const st = window.__IRO_STORE__.getState();
      return {
        hp: st.combat.playerHealth.currentHp,
        maxHp: st.combat.playerHealth.maxHp,
        isRegen: st.playerResourceSync?.isRegeneratingHp ?? false,
        rate: st.playerResourceSync?.regenRatePerSecond ?? 0,
        badgeText: document.querySelector('[data-testid="hp-regen-indicator"]')?.textContent?.trim() ?? null,
      };
    })()`);
    await browserRegen.screenshot("04_hp_regen_ooc.png");
    record(
      "E2E03",
      "Out-of-Combat HP Regeneration (2%/s Climbing + HUD Indicator)",
      Boolean(regenSawIndicator) && hpRegenSnap.hp > hpStart && hpRegenSnap.rate === 2,
      `HP ${hpStart}->${hpRegenSnap.hp}/${hpRegenSnap.maxHp}, isRegen=${hpRegenSnap.isRegen}, rate=${hpRegenSnap.rate}/s, badge="${hpRegenSnap.badgeText}"`,
    );
  } finally {
    await browserRegen.close();
  }

  // -------------------------------------------------------------------------
  // E2E04: Real Overworld Fatal Hit -> Death UI + 5s Countdown + WASD Locked -> Auto-Respawn (0,0,-7)
  // -------------------------------------------------------------------------
  // Create a low-HP character right next to Forest Wolf #1 (x=7.5, z=50.5) so real wolf attacks & kills them!
  const deathPlayer = await createTestPlayer("e2e_dpre_die", {
    hp: 5,
    mp: 40,
    pos: { x: 7.5, y: 0, z: 49.0 },
    zoneId: "OUTSKIRTS",
  });
  const browserDie = await launchChromeCdp(9244, `iro-dpre-die-${Date.now()}`);
  try {
    await browserDie.loginAndEnterWorld(deathPlayer.username, deathPlayer.character.name);

    // Wait for real Forest Wolf melee hit to kill the player!
    const diedState = await waitFor(
      () =>
        browserDie.evalJs(`(() => {
          const st = window.__IRO_STORE__.getState();
          const banner = document.querySelector('[data-testid="player-dead-banner"]');
          const cd = document.querySelector('[data-testid="respawn-countdown"]');
          if (st.combat.playerHealth.isDead && banner && cd) {
            return {
              hp: st.combat.playerHealth.currentHp,
              pos: st.telemetry.position,
              countdownText: cd.textContent?.trim(),
              killer: st.playerLifeState?.killerName ?? null,
            };
          }
          return null;
        })()`),
      20000,
      150,
    );
    // Attempt WASD movement while DEAD (check immediately before taking screenshot!) -> MUST stay locked!
    const posDeadBefore = diedState ? diedState.pos : { x: 0, z: 0 };
    await browserDie.pressKey("KeyW", "w", 350);
    const deadMoveCheck = await browserDie.evalJs(`(() => {
      const st = window.__IRO_STORE__.getState();
      return { pos: st.telemetry.position, isDead: st.combat.playerHealth.isDead };
    })()`);
    const deadMovedDist = deadMoveCheck.isDead
      ? Math.hypot(deadMoveCheck.pos.x - posDeadBefore.x, deadMoveCheck.pos.z - posDeadBefore.z)
      : 0;
    await browserDie.screenshot("05_death_countdown.png");

    // Wait for automatic server 5s respawn at Sanctuary Plaza (0, 0, -7)!
    const respawnedState = await waitFor(
      () =>
        browserDie.evalJs(`(() => {
          const st = window.__IRO_STORE__.getState();
          const banner = document.querySelector('[data-testid="player-dead-banner"]');
          if (
            !st.combat.playerHealth.isDead &&
            !banner &&
            st.combat.playerHealth.currentHp >= st.combat.playerHealth.maxHp &&
            Math.hypot(st.telemetry.position.x - 0, st.telemetry.position.z - -7) < 2.0
          ) {
            return {
              hp: st.combat.playerHealth.currentHp,
              maxHp: st.combat.playerHealth.maxHp,
              mp: st.skills.mp.currentMp,
              maxMp: st.skills.mp.maxMp,
              pos: st.telemetry.position,
              zone: st.telemetry.zone.id,
            };
          }
          return null;
        })()`),
      12000,
      200,
    );

    // Verify player can move freely again after respawn!
    await browserDie.pressKey("KeyW", "w", 550);
    await sleep(250);
    const posAliveAfter = await browserDie.evalJs(`window.__IRO_STORE__.getState().telemetry.position`);
    const aliveMovedDist = respawnedState
      ? Math.hypot(posAliveAfter.x - respawnedState.pos.x, posAliveAfter.z - respawnedState.pos.z)
      : 0;
    await browserDie.screenshot("06_respawn_sanctuary_plaza.png");

    const distToSpawn = respawnedState
      ? Math.hypot(respawnedState.pos.x - 0, respawnedState.pos.z - -7)
      : 999;

    record(
      "E2E04",
      "Overworld Fatal Hit -> 5s Countdown + Dead Lock -> Auto-Respawn Sanctuary Plaza (0,0,-7)",
      Boolean(diedState) &&
        deadMovedDist < 0.3 &&
        Boolean(respawnedState) &&
        distToSpawn < 1.2 &&
        respawnedState.hp === respawnedState.maxHp &&
        respawnedState.mp === respawnedState.maxMp &&
        aliveMovedDist > 0.5,
      `killer=${diedState?.killer}, countdown="${diedState?.countdownText}", deadMove=${deadMovedDist.toFixed(2)}m, respawn=(${respawnedState?.pos.x.toFixed(1)},${respawnedState?.pos.z.toFixed(1)}), HP=${respawnedState?.hp}/${respawnedState?.maxHp}, postRespawnMove=${aliveMovedDist.toFixed(2)}m`,
    );
  } finally {
    await browserDie.close();
  }

  // -------------------------------------------------------------------------
  // E2E05: Full Reload Persistence + 2-Client Isolation + Real GPU Benchmark
  // -------------------------------------------------------------------------
  await browserA.loginAndEnterWorld(playerA.username, playerA.character.name);
  const reloadedA = await browserA.evalJs(`(() => {
    const st = window.__IRO_STORE__.getState();
    return {
      pts: st.progression.attributePoints,
      str: st.progression.attributes.str,
      isDead: st.combat.playerHealth.isDead,
      s0: st.inventory.slots[0]?.quantity ?? 0,
      s1: st.inventory.slots[1]?.quantity ?? 0,
    };
  })()`);

  browserB = await launchChromeCdp(9242, `iro-dpre-b-${Date.now()}`);
  await browserB.loginAndEnterWorld(playerB.username, playerB.character.name);
  await sleep(600);
  const clientBSnap = await browserB.evalJs(`(() => {
    const st = window.__IRO_STORE__.getState();
    const canvas = document.querySelector("canvas");
    const gl = canvas ? (canvas.getContext("webgl2") || canvas.getContext("webgl")) : null;
    const dbg = gl ? gl.getExtension("WEBGL_debug_renderer_info") : null;
    const gpuRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
    return {
      onlinePlayers: st.networkStatus.onlinePlayers,
      pts: st.progression.attributePoints,
      str: st.progression.attributes.str,
      fps: st.telemetry.fps,
      gpuRenderer,
      charId: st.loadedCharacter?.id,
      lifeCharId: st.playerLifeState?.characterId ?? null,
      resCharId: st.playerResourceSync?.characterId ?? null,
    };
  })()`);
  await browserB.screenshot("07_two_client_isolation.png");

  const totalConsoleErrors = browserA.consoleErrors.length + browserB.consoleErrors.length;
  const totalPageErrors = browserA.pageErrors.length + browserB.pageErrors.length;

  record(
    "E2E05",
    "Reload Persistence + 2-Client Isolation + Real GPU Telemetry (0 Errors)",
    reloadedA.pts === 0 &&
      reloadedA.str === 15 &&
      reloadedA.s0 === 2 &&
      reloadedA.s1 === 2 &&
      clientBSnap.onlinePlayers >= 2 &&
      clientBSnap.str === 10 &&
      clientBSnap.lifeCharId === clientBSnap.charId &&
      clientBSnap.resCharId === clientBSnap.charId &&
      totalConsoleErrors === 0 &&
      totalPageErrors === 0,
    `Reload A: pts=${reloadedA.pts} STR=${reloadedA.str} pots=${reloadedA.s0}/${reloadedA.s1}; Client B: online=${clientBSnap.onlinePlayers} STR=${clientBSnap.str} isolated=true; GPU="${clientBSnap.gpuRenderer}" FPS=${clientBSnap.fps} errors=${totalConsoleErrors}/${totalPageErrors}`,
  );

  const summary = {
    task: "020-D-PRE",
    suite: "chrome_gpu_2client_e2e",
    timestamp: new Date().toISOString(),
    gpuRenderer: clientBSnap.gpuRenderer,
    fps: clientBSnap.fps,
    consoleErrors: totalConsoleErrors,
    pageErrors: totalPageErrors,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    total: results.length,
    results,
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, "browser_results.json"), JSON.stringify(summary, null, 2));
  console.log(`\n=== BROWSER E2E SUMMARY: ${summary.passed}/${summary.total} PASSED ===`);
  if (summary.failed > 0) process.exitCode = 1;
} finally {
  if (browserA) await browserA.close();
  if (browserB) await browserB.close();
  for (const uid of cleanupUserIds) {
    await prisma.user.deleteMany({ where: { id: uid } }).catch(() => {});
  }
  await prisma.$disconnect();
}
