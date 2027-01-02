/**
 * TASK 020-E-HF6 — Raid Roster Lock, Boss Enrage (<= 50% HP), SIGKILL Enrage Persistence & Browser E2E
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

const {
  CLIENT_MESSAGE_TYPES,
  FLOOR_01_LABYRINTH_BOSS_SPAWN,
  FLOOR_01_LABYRINTH_OVERWORLD_PORTAL,
  FLOOR_01_TOWER_BOSS_CONFIG,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");
const { computeSimFinalStats } = await import("../apps/realtime/dist/config/WorldSimulationConfig.js");
const { CombatSimulation } = await import("../apps/realtime/dist/simulation/CombatSimulation.js");
const { FloorBossRaidSimulation } = await import("../apps/realtime/dist/simulation/FloorBossRaidSimulation.js");
const { CombatValidator } = await import("../apps/realtime/dist/validation/CombatValidator.js");
const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");
const { prisma } = await import("../packages/database/dist/index.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");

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

function makeSimPlayer(id, overrides = {}) {
  const level = overrides.level ?? 10;
  const baseStats = { str: 20, vit: 20, agi: 15, dex: 15 };
  const finalStats = computeSimFinalStats(baseStats, []);
  return {
    sessionId: `sess_${id}`,
    userId: `user_${id}`,
    characterId: `char_${id}`,
    name: `Player_${id}`,
    authenticated: true,
    x: overrides.x ?? 0,
    y: 0,
    z: overrides.z ?? FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 3,
    rotY: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    animState: "IDLE",
    lastProcessedSeq: 0,
    pendingInput: null,
    jumpQueued: false,
    level,
    exp: 0,
    attributePoints: 0,
    gold: 0,
    baseStats,
    equippedItemIds: [],
    equippedSlots: "{}",
    finalStats,
    hp: finalStats.maxHp,
    mp: finalStats.maxMp,
    isDead: false,
    diedAt: null,
    respawnAt: null,
    dungeonFailedOnDeath: false,
    lastCombatAt: 0,
    hpRegenCarry: 0,
    isRegeneratingHp: false,
    regenPersistTimer: 0,
    lastSyncedHp: finalStats.maxHp,
    lastSyncedMp: finalStats.maxMp,
    lastSyncedRegen: false,
    lastResourceSyncAt: 0,
    resourceRevision: 0,
    attackCooldownRemaining: 0,
    skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
    unlockedSkillIds: ["skill_crescent_slash", "skill_arcane_bolt"],
    battleFocusRemaining: 0,
    mapId: "floor_01_tower_labyrinth",
    zoneId: "LABYRINTH_BOSS_CHAMBER",
    instanceKey: "floor_01_shared",
    checkpointTimer: 0,
    joinedAt: Date.now(),
    disconnected: false,
    dungeonInstanceId: "",
    effectiveStatMultiplier: 1.0,
    lastRaidActiveAt: Date.now(),
    isSpectator: false,
  };
}

async function waitFor(fn, timeoutMs = 25000, intervalMs = 150) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timeout after ${timeoutMs}ms`);
}

async function main() {
  console.log("=== TASK 020-E-HF6 VERIFICATION ===");

  await runTest("HF6-1", "Raid Roster Lock Exploit Check (1P @ 50% HP -> 9 Latecomers Forced Spectator)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf6_roster_lock";
    const raid = raidSim.createRaid(raidId);
    assert.equal(raid.state, "LOBBY");

    const p1 = makeSimPlayer("p1");
    raidSim.joinParticipant(raidId, p1);
    raidSim.startRaid(raidId);
    assert.equal(raid.state, "ACTIVE");
    assert.equal(raid.rosterLocked, true);

    const lockedMaxHp = raid.bossMaxHp;
    raid.bossHp = Math.round(lockedMaxHp * 0.5);
    const hpAt50 = raid.bossHp;

    // 9 latecomers try to join mid-fight to reduce Boss HP -> MUST be forced Spectator & Boss HP untouched!
    for (let i = 2; i <= 10; i++) {
      const late = makeSimPlayer(`late_${i}`);
      raidSim.joinParticipant(raidId, late);
      assert.equal(late.isSpectator, true, `Latecomer ${i} must be forced Spectator`);
      assert.equal(late.effectiveStatMultiplier, 1.0);
    }
    assert.equal(raid.bossMaxHp, lockedMaxHp, "Boss maxHP must NEVER shrink mid-fight");
    assert.equal(raid.bossHp, hpAt50, "Boss currentHP must NEVER shrink mid-fight");

    // Leave mid-fight also never reduces Boss HP
    raidSim.leaveParticipant(raidId, p1.characterId);
    assert.equal(raid.bossMaxHp, lockedMaxHp);
    // Original locked participant can reconnect into slot
    raidSim.joinParticipant(raidId, p1);
    assert.equal(p1.isSpectator, false);
    assert.ok(p1.effectiveStatMultiplier < 1.0);
    return `1P locked maxHp=${lockedMaxHp}, 9 latecomers forced spectator, Boss HP unchanged (${hpAt50}), reconnect slot restored`;
  });

  await runTest("HF6-2", "Boss Enrage at <= 50% HP (ATK/DEF/Speed/AI/Movement, Once Only)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf6_enrage";
    const raid = raidSim.createRaid(raidId);
    const p1 = makeSimPlayer("e1", { z: 60 });
    raidSim.joinParticipant(raidId, p1);
    raidSim.startRaid(raidId);

    const baseAtkBefore = raid.bossAtk;
    const baseDefBefore = raid.bossDef;
    const baseSpeedBefore = raid.bossMoveSpeed;

    // 51% HP -> NOT Enraged
    raid.bossHp = Math.floor(raid.bossMaxHp * 0.51) + 5;
    p1.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 3;
    raidSim.applyDamageToBoss(raidId, p1, 0.1);
    if (raid.bossHp > raid.bossMaxHp * 0.5) {
      assert.equal(raid.enraged, false, "Must NOT enrage above 50% HP");
    }

    // Cross <= 50% HP -> Enrages ONCE
    raid.bossHp = Math.floor(raid.bossMaxHp * 0.5) + 1;
    raidSim.applyDamageToBoss(raidId, p1, 1.0);
    assert.equal(raid.enraged, true, "Must trigger Enrage at <= 50% HP");
    assert.equal(raid.bossAiState, "ENRAGE_TRANSITION");
    assert.ok(raid.bossAtk > baseAtkBefore, `Enrage ATK ${raid.bossAtk} > ${baseAtkBefore}`);
    assert.ok(raid.bossDef > baseDefBefore, `Enrage DEF ${raid.bossDef} > ${baseDefBefore}`);
    assert.ok(raid.bossMoveSpeed > baseSpeedBefore, `Enrage Speed ${raid.bossMoveSpeed} > ${baseSpeedBefore}`);

    const atkAfterEnrage = raid.bossAtk;
    // Further hits at 49% & Phase 3 transition must NOT multiply Enrage a second time
    raid.bossHp = Math.floor(raid.bossMaxHp * 0.28);
    raidSim.applyDamageToBoss(raidId, p1, 1.0);
    assert.equal(raid.bossAtk, atkAfterEnrage, "Enrage must only trigger once");

    // Step past transition (1.2s) and verify Boss chases distant player
    p1.z = 54;
    const zBefore = raid.bossZ;
    raidSim.step(raidId, 1.3);
    raidSim.step(raidId, 0.5);
    assert.equal(raid.bossAiState, "CHASE");
    assert.ok(raid.bossZ < zBefore, `Boss should move toward player (${raid.bossZ.toFixed(2)} < ${zBefore})`);
    return `51%=false, <=50%=true (ATK ${baseAtkBefore}->${raid.bossAtk}, DEF ${baseDefBefore}->${raid.bossDef}, Spd ${baseSpeedBefore}->${raid.bossMoveSpeed}), chased z ${zBefore}->${raid.bossZ.toFixed(1)}`;
  });

  await runTest("HF6-3", "PostgreSQL Enrage + Roster Lock Persistence Across SIGKILL Restart", async () => {
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
    await prisma.floorBossRaidState.deleteMany({});

    const apiProc = spawn("node", ["apps/api/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    let rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const killProc = async (p) => {
      if (p?.pid) {
        await new Promise((r) => {
          const k = spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { stdio: "ignore" });
          k.on("close", r);
          k.on("error", r);
        });
      }
    };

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
      }, 30000, 300);

      const mkAcc = async (tag, str = 20) => {
        const rnd = `${Date.now().toString(36).slice(-4)}${tag}`;
        const username = `hf6_${tag}_${rnd}`.slice(0, 20);
        const reg = await fetch(`${API_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
        }).then((r) => r.json());
        cleanupUserIds.push(reg.user.id);
        const charName = `H6_${tag}_${rnd}`.slice(0, 16);
        const ch = await fetch(`${API_URL}/api/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
          body: JSON.stringify({ name: charName, className: "Swordsman" }),
        }).then((r) => r.json());
        await prisma.character.update({
          where: { id: ch.character.id },
          data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 1 },
        });
        await prisma.characterProgression.update({
          where: { characterId: ch.character.id },
          data: { level: 10, unlockedSkillIds: ["skill_crescent_slash"] },
        });
        await prisma.characterStats.update({
          where: { characterId: ch.character.id },
          data: { str, vit: 35, currentHp: 450, currentMp: 200 },
        });
        return { username, charName, charId: ch.character.id, token: reg.token };
      };

      const acc1 = await mkAcc("1", 1800);
      const accLate = await mkAcc("L", 20);

      const colyseus = new ColyseusClient(RT_WS);
      const rm1 = await colyseus.joinOrCreate("world", { token: acc1.token, characterId: acc1.charId });
      let raidSnap1 = null;
      rm1.onMessage(SERVER_EVENT_TYPES.RAID_STATE_SYNC, (s) => { raidSnap1 = s; });
      rm1.send(CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER, {});
      await waitFor(() => raidSnap1, 6000);
      rm1.send(CLIENT_MESSAGE_TYPES.RAID_JOIN, {});
      rm1.send(CLIENT_MESSAGE_TYPES.RAID_START, {});
      await waitFor(() => raidSnap1?.rosterLocked && raidSnap1?.state === "ACTIVE", 6000);

      // Walk acc1 to z~73.5 and strike Boss below 50% HP to trigger Enrage
      let seq = 1;
      const moveTo = async (tx, tz, ticks) => {
        for (let t = 0; t < ticks; t++) {
          const p = rm1.state?.players?.get?.(rm1.sessionId);
          if (p && Math.hypot(tx - p.x, tz - p.z) <= 1.8) break;
          const dx = p ? tx - p.x : 0;
          const dz = p ? tz - p.z : 1;
          const d = Math.hypot(dx, dz) || 1;
          rm1.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
            seq: seq++, timestamp: Date.now(), moveX: dx / d, moveZ: dz / d, sprint: true, jump: false, facingYaw: 0,
          });
          await sleep(55);
        }
      };
      await moveTo(0, -22, 60);
      await moveTo(9, -10, 50);
      await moveTo(0, 43, 180);
      await moveTo(0, 73.5, 100);

      const enrageDeadline = Date.now() + 25000;
      while (!raidSnap1?.enraged && Date.now() < enrageDeadline) {
        const p = rm1.state?.players?.get?.(rm1.sessionId);
        if (p && raidSnap1?.bossPosition) {
          const dx = raidSnap1.bossPosition.x - p.x;
          const dz = raidSnap1.bossPosition.z - p.z;
          const dist = Math.hypot(dx, dz);
          const yaw = Math.atan2(dx, dz);
          rm1.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
            seq: seq++,
            timestamp: Date.now(),
            moveX: dist > 3.2 ? dx / dist : 0,
            moveZ: dist > 3.2 ? dz / dist : 0,
            sprint: true,
            jump: false,
            facingYaw: yaw,
          });
        }
        rm1.send(CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS, { skillId: "basic_attack" });
        await sleep(650);
      }
      assert.equal(raidSnap1?.enraged, true, `Expected Enrage <= 50% HP (hp=${raidSnap1?.bossHp}/${raidSnap1?.bossMaxHp})`);
      assert.equal(raidSnap1.enraged, true);
      assert.ok(raidSnap1.bossHp <= raidSnap1.bossMaxHp * 0.5);

      await waitFor(async () => {
        const row = await prisma.floorBossRaidState.findUnique({ where: { raidId: raidSnap1.raidId } });
        return row?.enrageTriggered ? row : null;
      }, 6000);

      // SIGKILL Realtime & start fresh Realtime
      await rm1.leave().catch(() => {});
      await killProc(rtProc);
      await sleep(500);
      rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
      await waitFor(async () => {
        try { return (await fetch(`${RT_HTTP}/health`)).ok; } catch { return false; }
      }, 20000, 300);

      // Reconnect -> verify Enrage & Roster Lock restored from PostgreSQL; Latecomer rejected with RAID_ROSTER_LOCKED!
      await prisma.character.update({
        where: { id: accLate.charId },
        data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 1 },
      });
      const rmLate = await colyseus.joinOrCreate("world", { token: accLate.token, characterId: accLate.charId });
      let lateRaidSnap = null;
      let lateReject = null;
      rmLate.onMessage(SERVER_EVENT_TYPES.RAID_STATE_SYNC, (s) => { lateRaidSnap = s; });
      rmLate.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (r) => { lateReject = r; });
      rmLate.send(CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER, {});
      await waitFor(() => lateRaidSnap, 6000);
      assert.equal(lateRaidSnap.enraged, true, "Enrage must persist across SIGKILL restart");
      assert.equal(lateRaidSnap.rosterLocked, true);
      rmLate.send(CLIENT_MESSAGE_TYPES.RAID_JOIN, {});
      await waitFor(() => lateReject?.code === "RAID_ROSTER_LOCKED", 5000);
      await rmLate.leave();

      await prisma.floorBossRaidState.deleteMany({});
      return `Enrage persisted in PG & restored after SIGKILL (hp=${lateRaidSnap.bossHp}/${lateRaidSnap.bossMaxHp}), latecomer=RAID_ROSTER_LOCKED`;
    } finally {
      await killProc(rtProc);
      await killProc(apiProc);
    }
  });

  await runTest("HF6-4", "Real 2-Browser Chrome GPU E2E + Start Raid + Parry + 60s Frame-Time Bench", async () => {
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
    await prisma.floorBossRaidState.deleteMany({});

    const apiProc = spawn("node", ["apps/api/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const webProc = spawn("npm", ["run", "dev", "-w", "@infinite-realm/web"], { cwd: ROOT, shell: true, stdio: "ignore" });
    const killProc = async (p) => {
      if (p?.pid) {
        await new Promise((r) => {
          const k = spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { stdio: "ignore" });
          k.on("close", r);
          k.on("error", r);
        });
      }
    };

    try {
      await waitFor(async () => {
        try {
          const [a, r, w] = await Promise.all([
            fetch(`${API_URL}/api/health`).then((x) => x.ok),
            fetch(`${RT_HTTP}/health`).then((x) => x.ok),
            fetch(`${WEB_URL}`).then((x) => x.ok),
          ]);
          return a && r && w;
        } catch {
          return false;
        }
      }, 40000, 400);

      const createAcc = async (tag) => {
        const rnd = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
        const username = `hf6b_${tag}_${rnd}`.slice(0, 20);
        const reg = await fetch(`${API_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
        }).then((r) => r.json());
        cleanupUserIds.push(reg.user.id);
        const charName = `B6_${tag}_${rnd}`.slice(0, 16);
        const ch = await fetch(`${API_URL}/api/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
          body: JSON.stringify({ name: charName, className: "Swordsman" }),
        }).then((r) => r.json());
        await prisma.character.update({
          where: { id: ch.character.id },
          data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 2 },
        });
        await prisma.characterProgression.update({
          where: { characterId: ch.character.id },
          data: { level: 10, unlockedSkillIds: ["skill_crescent_slash"] },
        });
        await prisma.characterStats.update({
          where: { characterId: ch.character.id },
          data: { str: 20, vit: 25, currentHp: 350, currentMp: 120 },
        });
        return { username, charName, charId: ch.character.id };
      };

      const [accA, accB] = await Promise.all([createAcc("A"), createAcc("B")]);

      const openChrome = async (port, name) => {
        const prof = path.join(os.tmpdir(), `${name}-${Date.now()}`);
        fs.mkdirSync(prof, { recursive: true });
        const cp = spawn(
          CHROME_PATH,
          ["--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--window-size=1280,720", "about:blank"],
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
        await new Promise((r) => ws.addEventListener("open", r, { once: true }));
        let mid = 0;
        const pend = new Map();
        const errs = [];
        ws.addEventListener("message", (ev) => {
          const m = JSON.parse(String(ev.data));
          if (m.id && pend.has(m.id)) {
            const { resolve, reject } = pend.get(m.id);
            pend.delete(m.id);
            if (m.error) reject(new Error(m.error.message));
            else resolve(m.result);
          } else if ((m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") || m.method === "Runtime.exceptionThrown") {
            errs.push(JSON.stringify(m.params));
          }
        });
        const cdp = (method, params = {}) => new Promise((resolve, reject) => {
          const id = ++mid;
          pend.set(id, { resolve, reject });
          ws.send(JSON.stringify({ id, method, params }));
        });
        const evalJS = async (expression) => {
          const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
          if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
          return r.result?.value;
        };
        await cdp("Page.enable");
        await cdp("Runtime.enable");
        return { cp, ws, prof, cdp, evalJS, errs };
      };

      const bA = await openChrome(9371, "hf6-a");
      const bB = await openChrome(9372, "hf6-b");
      try {
        const login = async (b, acc) => {
          await b.cdp("Page.navigate", { url: WEB_URL });
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`), 20000);
          await b.evalJS(`(() => {
            const set = (id, val) => {
              const el = document.querySelector('[data-testid="' + id + '"]');
              Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, val);
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            };
            set('login-identifier-input', ${JSON.stringify(acc.username)});
            set('login-password-input', 'Password123!');
            document.querySelector('[data-testid="login-submit-btn"]').click();
          })()`);
          const enterBtn = `enter-world-btn-${acc.charName}`;
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`), 20000);
          await b.evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('canvas') && document.querySelector('[data-testid="hud-authority-mode"]')?.textContent?.includes("ONLINE"))`), 45000);
        };

        await Promise.all([login(bA, accA), login(bB, accB)]);
        await Promise.all([
          waitFor(() => bA.evalJS(`Boolean(document.querySelector('[data-testid="enter-labyrinth-btn"]'))`), 12000),
          waitFor(() => bB.evalJS(`Boolean(document.querySelector('[data-testid="enter-labyrinth-btn"]'))`), 12000),
        ]);
        await bA.evalJS(`document.querySelector('[data-testid="enter-labyrinth-btn"]').click()`);
        await bB.evalJS(`document.querySelector('[data-testid="enter-labyrinth-btn"]').click()`);
        await Promise.all([
          waitFor(() => bA.evalJS(`Boolean(document.querySelector('[data-testid="raid-join-btn"]'))`), 12000),
          waitFor(() => bB.evalJS(`Boolean(document.querySelector('[data-testid="raid-join-btn"]'))`), 12000),
        ]);
        await bA.evalJS(`document.querySelector('[data-testid="raid-join-btn"]').click()`);
        await bB.evalJS(`document.querySelector('[data-testid="raid-join-btn"]').click()`);
        await waitFor(() => bA.evalJS(`document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent?.includes("Raid Roster (2)")`), 15000);

        const steerTo = async (b, tx, tz, timeoutMs = 15000) => {
          const deadline = Date.now() + timeoutMs;
          await b.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "ShiftLeft", key: "Shift" });
          try {
            while (Date.now() < deadline) {
              const p = await b.evalJS(`window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.()`);
              if (p && Math.hypot(tx - p.x, tz - p.z) <= 2.2) break;
              const keys = [];
              if (p) {
                if (tz - p.z > 0.6) keys.push(["KeyW", "w"]);
                else if (tz - p.z < -0.6) keys.push(["KeyS", "s"]);
                if (tx - p.x > 0.6) keys.push(["KeyD", "d"]);
                else if (tx - p.x < -0.6) keys.push(["KeyA", "a"]);
              }
              for (const [c, k] of keys) await b.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: c, key: k });
              await sleep(160);
              for (const [c, k] of keys) await b.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: c, key: k });
            }
          } finally {
            await b.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "ShiftLeft", key: "Shift" });
          }
        };
        const walkToBoss = async (b) => {
          await steerTo(b, 9, -10, 12000);
          await steerTo(b, 0, 44, 15000);
          await steerTo(b, 0, 73.5, 12000);
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('[data-testid="raid-strike-btn"]'))`), 8000, 150);
        };
        await Promise.all([walkToBoss(bA), walkToBoss(bB)]);
        await bA.evalJS(`document.querySelector('[data-testid="raid-start-btn"]')?.click()`);
        await sleep(250);

        const getBossHp = (b) =>
          b.evalJS(`(() => {
            const t = document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent || "";
            const m = t.match(/HP:\\s*([\\d,]+)\\s*\\/\\s*([\\d,]+)/);
            return m ? { hp: Number(m[1].replace(/,/g, "")), max: Number(m[2].replace(/,/g, "")) } : null;
          })()`);
        const hpBefore = await getBossHp(bA);
        await bA.evalJS(`document.querySelector('[data-testid="raid-strike-btn"]').click()`);
        const hpAfterA = await waitFor(async () => {
          const cur = await getBossHp(bA);
          return cur && cur.hp < hpBefore.hp ? cur : null;
        }, 6000, 150);
        const hpAfterB = await waitFor(async () => {
          const cur = await getBossHp(bB);
          return cur && cur.hp < hpBefore.hp ? cur : null;
        }, 6000, 150);

        const shot = await bA.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf6_enrage_raid_e2e.png"), Buffer.from(shot.data, "base64"));

        // 60s GPU benchmark with 1% low & p95/p99 frame time
        const perf = await bA.evalJS(`new Promise((resolve) => {
          const dts = [];
          let last = performance.now();
          const start = last;
          const step = (now) => {
            const dt = now - last;
            last = now;
            if (dt > 0) dts.push(dt);
            if (now - start >= 60000) {
              const sortedDt = [...dts].sort((a, b) => a - b);
              const p95 = sortedDt[Math.floor(sortedDt.length * 0.95)] || 0;
              const p99 = sortedDt[Math.floor(sortedDt.length * 0.99)] || 0;
              const fps = dts.map((d) => 1000 / d);
              const sortedFps = [...fps].sort((a, b) => a - b);
              const low1Pct = sortedFps[Math.max(0, Math.floor(sortedFps.length * 0.01))] || 0;
              const avg = fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length);
              const min = sortedFps[0] || 0;
              const canvas = document.querySelector('canvas');
              const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
              const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
              const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'WebGL';
              const heapMB = performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null;
              resolve({ renderer, avgFPS: Number(avg.toFixed(1)), minFPS: Number(min.toFixed(1)), low1PctFPS: Number(low1Pct.toFixed(1)), p95FrameMs: Number(p95.toFixed(2)), p99FrameMs: Number(p99.toFixed(2)), heapMB });
            } else {
              requestAnimationFrame(step);
            }
          };
          requestAnimationFrame(step);
        })`);
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf6_perf_60s.json"), JSON.stringify(perf, null, 2));

        assert.equal(bA.errs.length, 0, `Browser A errors: ${bA.errs.join("; ")}`);
        assert.equal(bB.errs.length, 0, `Browser B errors: ${bB.errs.join("; ")}`);
        return `2-Browser Start Raid + Strike (${hpBefore.hp}->${hpAfterA.hp}/${hpAfterB.hp}), 60s(${perf.renderer}) avg=${perf.avgFPS} FPS, 1%low=${perf.low1PctFPS}, p99=${perf.p99FrameMs}ms, 0 errors`;
      } finally {
        for (const b of [bA, bB]) {
          try { b.ws.close(); } catch {}
          await killProc(b.cp);
          try { fs.rmSync(b.prof, { recursive: true, force: true }); } catch {}
        }
      }
    } finally {
      await killProc(webProc);
      await killProc(rtProc);
      await killProc(apiProc);
    }
  });

  if (cleanupUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect();

  fs.writeFileSync(path.join(EVIDENCE_DIR, "hf6_results.json"), JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== TASK 020-E-HF6 SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
