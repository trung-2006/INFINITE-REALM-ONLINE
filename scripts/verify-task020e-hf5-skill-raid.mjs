/**
 * TASK 020-E-HF5 — Skill-Based Boss Combat, Real 10-Player Raid, Anti-Leech, SIGKILL Restart & 60s Benchmark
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
  console.log("=== TASK 020-E-HF5 VERIFICATION ===");

  await runTest("HF5-1", "Perfect Parry Window (Early / Late / Valid)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf5_parry_win";
    const raid = raidSim.createRaid(raidId);
    const p = makeSimPlayer("pw1");
    raidSim.joinParticipant(raidId, p);
    raidSim.startRaid(raidId);

    raid.activeTelegraphs.push({
      id: "tel_pw_1",
      skillId: "vanguard_halberd_sweep",
      x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
      z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
      radius: 5.5,
      remainingSeconds: 1.4,
      damageMultiplier: 1.5,
      parryable: true,
    });
    // Too early (1.4s > 0.85s)
    assert.equal(raidSim.triggerParryOrCounter(raidId, p, "tel_pw_1").reason, "PARRY_TOO_EARLY");
    assert.equal(raid.staggerCount, 0);

    // Advance into Perfect Parry Window (0.65s <= 0.85s)
    raid.activeTelegraphs[0].remainingSeconds = 0.65;
    const snapOpen = raidSim.getSnapshot(raidId);
    assert.equal(snapOpen.activeTelegraphs[0].parryWindowOpen, true);
    const ok = raidSim.triggerParryOrCounter(raidId, p, "tel_pw_1");
    assert.equal(ok.reason, undefined);
    assert.equal(ok.staggerCount, 1);
    assert.equal(raid.activeTelegraphs[0].damageMultiplier, 0.75);

    // Expired -> too late / no parryable telegraph
    raid.activeTelegraphs[0].remainingSeconds = 0;
    assert.equal(raidSim.triggerParryOrCounter(raidId, p, "tel_pw_1").reason, "NO_PARRYABLE_TELEGRAPH");
    return `early=PARRY_TOO_EARLY, valid(0.65s)=stagger 1 & mult 1.5->0.75, late=NO_PARRYABLE_TELEGRAPH`;
  });

  await runTest("HF5-2", "3 Distinct Boss Phases (P1 Halberd -> P2 Shield/Twin -> P3 Cataclysm+Aftershock)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf5_phases";
    const raid = raidSim.createRaid(raidId);
    const p = makeSimPlayer("ph1");
    raidSim.joinParticipant(raidId, p);
    raidSim.startRaid(raidId);

    raidSim.step(raidId, 3.2);
    assert.equal(raid.bossPhase, 1);
    assert.equal(raid.activeTelegraphs[0].skillId, "vanguard_halberd_sweep");

    // Drop to Phase 2 (<= 65%)
    raid.activeTelegraphs.length = 0;
    raid.bossHp = Math.round(raid.bossMaxHp * 0.6);
    raid.bossPhase = 2;
    raid.telegraphCooldownRemaining = 0;
    raidSim.step(raidId, 0.1);
    const p2Skill = raid.activeTelegraphs[0].skillId;
    assert.ok(p2Skill === "iron_shield_bash" || p2Skill === "vanguard_twin_cleave", `Unexpected P2 skill: ${p2Skill}`);

    // Drop to Phase 3 (<= 30%)
    raid.activeTelegraphs.length = 0;
    raid.bossHp = Math.round(raid.bossMaxHp * 0.25);
    raid.bossPhase = 3;
    raid.telegraphCooldownRemaining = 0;
    raidSim.step(raidId, 0.1);
    const p3Skills = raid.activeTelegraphs.map((t) => t.skillId);
    assert.ok(p3Skills.includes("iron_cataclysm") && p3Skills.includes("crimson_aftershock"), `Expected P3 combo, got ${p3Skills}`);
    return `P1=${"vanguard_halberd_sweep"}, P2=${p2Skill}, P3=${p3Skills.join("+")}`;
  });

  await runTest("HF5-3", "Raid Reward Anti-Leech (Min Duration + Min Contribution + Support)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf5_antileech";
    raidSim.createRaid(raidId);
    const t0 = Date.now();

    const realDmg = makeSimPlayer("dmg");
    const supportOnly = makeSimPlayer("sup");
    const leech1Dmg = makeSimPlayer("leech");
    const lateJoiner = makeSimPlayer("late");

    raidSim.joinParticipant(raidId, realDmg, t0);
    raidSim.joinParticipant(raidId, supportOnly, t0);
    raidSim.joinParticipant(raidId, leech1Dmg, t0);
    raidSim.joinParticipant(raidId, lateJoiner, t0 + 4500);

    raidSim.attackBossAuthoritative(raidId, realDmg, "skill_crescent_slash", t0 + 1000);
    raidSim.attackBossAuthoritative(raidId, realDmg, "basic_attack", t0 + 2000);
    raidSim.recordSupportContribution(raidId, supportOnly, 30, t0 + 1500);
    // Leech only gets 1 contribution (< 25)
    raidSim.recordSupportContribution(raidId, leech1Dmg, 1, t0 + 1500);
    raidSim.attackBossAuthoritative(raidId, lateJoiner, "skill_crescent_slash", t0 + 5000);

    const eligible = raidSim.getEligibleRewardCharacterIds(raidId, t0 + 6000);
    assert.deepEqual(eligible.sort(), [realDmg.characterId, supportOnly.characterId].sort());
    return `eligible=[dmg, support], excluded=[1-dmg leecher, <5s late joiner]`;
  });

  await runTest("HF5-4", "Real 10-Player Colyseus Raid + Global Clear + SIGKILL Restart Persistence", async () => {
    const prevFloor = await prisma.floorProgression.findUnique({ where: { floorId: "floor_01" } });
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

      // Create 10 real accounts & characters (placed at Overworld Labyrinth Portal)
      const accounts = [];
      for (let i = 1; i <= 10; i++) {
        const rnd = `${Date.now().toString(36).slice(-4)}${i}`;
        const username = `hf5_p${i}_${rnd}`.slice(0, 20);
        const reg = await fetch(`${API_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
        }).then((r) => r.json());
        cleanupUserIds.push(reg.user.id);
        const charName = `R${i}_${rnd}`.slice(0, 16);
        const ch = await fetch(`${API_URL}/api/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
          body: JSON.stringify({ name: charName, className: "Swordsman" }),
        }).then((r) => r.json());
        // Give Lv10 + STR 35 so 10 real players can slay Kaelen through P1->P2->P3 in a fast E2E window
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
          data: { str: 55, vit: 80, currentHp: 900, currentMp: 200 },
        });
        accounts.push({ username, charName, charId: ch.character.id, token: reg.token });
      }

      const colyseus = new ColyseusClient(RT_WS);
      const rooms = [];
      const latestRaidByIdx = new Array(10).fill(null);
      let defeatedEventCount = 0;

      const latestRejectByIdx = new Array(10).fill(null);
      for (let i = 0; i < 10; i++) {
        const rm = await colyseus.joinOrCreate("world", {
          token: accounts[i].token,
          characterId: accounts[i].charId,
        });
        rm.onMessage(SERVER_EVENT_TYPES.RAID_STATE_SYNC, (s) => {
          latestRaidByIdx[i] = s;
        });
        rm.onMessage(SERVER_EVENT_TYPES.RAID_BOSS_DEFEATED, () => {
          defeatedEventCount += 1;
        });
        rm.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (r) => {
          latestRejectByIdx[i] = r;
        });
        rooms.push(rm);
      }

      // All 10 enter Labyrinth & join Raid & Start Raid
      for (const rm of rooms) rm.send(CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER, {});
      await sleep(300);
      for (const rm of rooms) rm.send(CLIENT_MESSAGE_TYPES.RAID_JOIN, {});
      await waitFor(() => latestRaidByIdx[0]?.participants?.length === 10, 8000);
      rooms[0].send(CLIENT_MESSAGE_TYPES.RAID_START, {});
      await sleep(200);

      // Steer all 10 into Boss Chamber (around pillar -> central arch x=0,z=46 -> z=73) via 20Hz PLAYER_INPUT
      const seqByIdx = new Array(10).fill(1);
      const steerAllTo = async (tx, tz, maxTicks) => {
        for (let t = 0; t < maxTicks; t++) {
          let allArrived = true;
          for (let i = 0; i < 10; i++) {
            const p = rooms[i].state?.players?.get?.(rooms[i].sessionId);
            const dx = p ? tx - p.x : 0;
            const dz = p ? tz - p.z : 0;
            const dist = Math.hypot(dx, dz);
            if (!p || dist > 1.8) {
              allArrived = false;
              const mx = dist > 0.1 ? dx / dist : 0;
              const mz = dist > 0.1 ? dz / dist : 1;
              rooms[i].send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
                seq: seqByIdx[i]++,
                timestamp: Date.now(),
                moveX: mx,
                moveZ: mz,
                sprint: true,
                jump: false,
                facingYaw: 0,
              });
            }
          }
          if (allArrived) break;
          await sleep(55);
        }
      };
      await steerAllTo(0, -22, 60);
      await steerAllTo(9, -10, 50);
      await steerAllTo(0, 43, 180);
      // Walk north into Boss Chamber until z >= 72.0 (right in front of Boss at z=76), then stop
      for (let t = 0; t < 100; t++) {
        let allInRange = true;
        for (let i = 0; i < 10; i++) {
          const p = rooms[i].state?.players?.get?.(rooms[i].sessionId);
          if (!p || p.z < 72.0) {
            allInRange = false;
            rooms[i].send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
              seq: seqByIdx[i]++,
              timestamp: Date.now(),
              moveX: p && p.x > 1 ? -0.3 : p && p.x < -1 ? 0.3 : 0,
              moveZ: 1,
              sprint: true,
              jump: false,
              facingYaw: 0,
            });
          } else {
            rooms[i].send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
              seq: seqByIdx[i]++,
              timestamp: Date.now(),
              moveX: 0,
              moveZ: 0,
              sprint: false,
              jump: false,
              facingYaw: 0,
            });
          }
        }
        if (allInRange) break;
        await sleep(55);
      }

      // Wait >5s minimum participation & fight Boss down through P1 -> P2 -> P3 -> DEFEATED!
      const seenPhases = new Set();
      const fightDeadline = Date.now() + 45000;
      while (Date.now() < fightDeadline) {
        const snap = latestRaidByIdx[0];
        if (snap) {
          seenPhases.add(snap.bossPhase);
          if (snap.state === "DEFEATED") break;
        }
        const bp = snap?.bossPosition;
        for (let i = 0; i < rooms.length; i++) {
          const p = rooms[i].state?.players?.get?.(rooms[i].sessionId);
          if (p && bp) {
            const dx = bp.x - p.x;
            const dz = bp.z - p.z;
            const dist = Math.hypot(dx, dz);
            const yaw = Math.atan2(dx, dz);
            rooms[i].send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
              seq: seqByIdx[i]++,
              timestamp: Date.now(),
              moveX: dist > 3.2 ? dx / dist : 0,
              moveZ: dist > 3.2 ? dz / dist : 0,
              sprint: true,
              jump: false,
              facingYaw: yaw,
            });
          }
          rooms[i].send(CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS, { skillId: "skill_crescent_slash" });
          rooms[i].send(CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS, { skillId: "basic_attack" });
        }
        await sleep(650);
      }

      const p0State = rooms[0].state?.players?.get?.(rooms[0].sessionId);
      assert.equal(
        latestRaidByIdx[0]?.state,
        "DEFEATED",
        `10 real players must defeat Kaelen (hp=${latestRaidByIdx[0]?.bossHp}/${latestRaidByIdx[0]?.bossMaxHp}, p0=${p0State?.x?.toFixed(1)},${p0State?.z?.toFixed(1)}, reject=${JSON.stringify(latestRejectByIdx[0])})`,
      );
      assert.ok(seenPhases.has(1) && seenPhases.has(2) && seenPhases.has(3), `Expected Phases 1,2,3; saw ${[...seenPhases]}`);

      await waitFor(async () => {
        const fp = await prisma.floorProgression.findUnique({ where: { floorId: "floor_01" } });
        return fp?.cleared && fp?.floor2Unlocked ? fp : null;
      }, 8000);

      const completionsCount = await prisma.floorBossRaidCompletion.count({
        where: { characterId: { in: accounts.map((a) => a.charId) } },
      });
      assert.equal(completionsCount, 10, `Expected 10 unique raid completions, got ${completionsCount}`);

      // SIGKILL Realtime Server process & spawn fresh one!
      for (const rm of rooms) await rm.leave().catch(() => {});
      await killProc(rtProc);
      await sleep(500);
      rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
      await waitFor(async () => {
        try {
          return (await fetch(`${RT_HTTP}/health`)).ok;
        } catch {
          return false;
        }
      }, 20000, 300);

      // Reconnect Client 0 at Overworld Portal -> verify Boss is STILL DEFEATED, Floor 2 UNLOCKED, and RAID_JOIN rejected!
      await prisma.character.update({
        where: { id: accounts[0].charId },
        data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 1 },
      });
      let postRestartRaid = null;
      let postRestartReject = null;
      const reRm = await colyseus.joinOrCreate("world", {
        token: accounts[0].token,
        characterId: accounts[0].charId,
      });
      reRm.onMessage(SERVER_EVENT_TYPES.RAID_STATE_SYNC, (s) => {
        postRestartRaid = s;
      });
      reRm.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (r) => {
        postRestartReject = r;
      });
      reRm.send(CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER, {});
      await waitFor(() => postRestartRaid, 8000);
      assert.equal(postRestartRaid.state, "DEFEATED", "Boss must remain DEFEATED after SIGKILL restart");
      assert.equal(postRestartRaid.bossHp, 0);
      reRm.send(CLIENT_MESSAGE_TYPES.RAID_JOIN, {});
      await waitFor(() => postRestartReject?.code === "RAID_NOT_ACTIVE", 5000);
      const pgAfterRestart = await prisma.floorProgression.findUnique({ where: { floorId: "floor_01" } });
      assert.equal(pgAfterRestart?.cleared, true);
      assert.equal(pgAfterRestart?.floor2Unlocked, true);
      await reRm.leave();

      // Cleanup test floor_01 row or restore
      await prisma.floorBossRaidCompletion.deleteMany({
        where: { characterId: { in: accounts.map((a) => a.charId) } },
      });
      await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
      if (prevFloor) await prisma.floorProgression.create({ data: prevFloor });

      return `10 real Colyseus players cleared Boss (phases 1->2->3), completions=10, SIGKILL restart kept state=DEFEATED & floor2Unlocked=true`;
    } finally {
      await killProc(rtProc);
      await killProc(apiProc);
    }
  });

  await runTest("HF5-5", "1-Chrome GPU 60s Benchmark inside Tower Labyrinth", async () => {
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

      const rnd = Date.now().toString(36).slice(-5);
      const username = `hf5_perf_${rnd}`.slice(0, 20);
      const reg = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
      }).then((r) => r.json());
      cleanupUserIds.push(reg.user.id);
      const charName = `P5_${rnd}`.slice(0, 16);
      const ch = await fetch(`${API_URL}/api/characters`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
        body: JSON.stringify({ name: charName, className: "Swordsman" }),
      }).then((r) => r.json());
      await prisma.character.update({
        where: { id: ch.character.id },
        data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 2 },
      });

      const prof = path.join(os.tmpdir(), `hf5-perf-${Date.now()}`);
      fs.mkdirSync(prof, { recursive: true });
      const cp = spawn(
        CHROME_PATH,
        ["--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist", "--remote-debugging-port=9361", `--user-data-dir=${prof}`, "--window-size=1280,720", "about:blank"],
        { stdio: "ignore" },
      );
      const wsUrl = await waitFor(async () => {
        try {
          const list = await fetch("http://127.0.0.1:9361/json").then((r) => r.json());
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

      try {
        await cdp("Page.navigate", { url: WEB_URL });
        await waitFor(() => evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`), 20000);
        await evalJS(`(() => {
          const set = (id, val) => {
            const el = document.querySelector('[data-testid="' + id + '"]');
            Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          set('login-identifier-input', ${JSON.stringify(username)});
          set('login-password-input', 'Password123!');
          document.querySelector('[data-testid="login-submit-btn"]').click();
        })()`);
        await waitFor(() => evalJS(`Boolean(document.querySelector('[data-testid="enter-world-btn-${charName}"]'))`), 20000);
        await evalJS(`document.querySelector('[data-testid="enter-world-btn-${charName}"]').click()`);
        await waitFor(() => evalJS(`Boolean(document.querySelector('canvas') && document.querySelector('[data-testid="hud-authority-mode"]')?.textContent?.includes("ONLINE"))`), 45000);
        await waitFor(() => evalJS(`Boolean(document.querySelector('[data-testid="enter-labyrinth-btn"]'))`), 12000);
        await evalJS(`document.querySelector('[data-testid="enter-labyrinth-btn"]').click()`);
        await waitFor(() => evalJS(`Boolean(document.querySelector('[data-testid="raid-join-btn"]'))`), 12000);
        await evalJS(`document.querySelector('[data-testid="raid-join-btn"]').click()`);
        await sleep(2000); // warm-up

        const perf = await evalJS(`new Promise((resolve) => {
          const frames = [];
          let last = performance.now();
          const start = last;
          const step = (now) => {
            const dt = now - last;
            last = now;
            if (dt > 0) frames.push(1000 / dt);
            if (now - start >= 60000) {
              const canvas = document.querySelector('canvas');
              const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
              const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
              const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'WebGL';
              const avg = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length);
              const min = Math.min(...frames);
              const heapMB = performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null;
              resolve({ renderer, avgFPS: Number(avg.toFixed(1)), minFPS: Number(min.toFixed(1)), heapMB, frameCount: frames.length });
            } else {
              requestAnimationFrame(step);
            }
          };
          requestAnimationFrame(step);
        })`);
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf5_perf_1chrome_60s.json"), JSON.stringify(perf, null, 2));
        const shot = await cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf5_labyrinth_perf.png"), Buffer.from(shot.data, "base64"));
        assert.equal(errs.length, 0, `Errors: ${errs.join("; ")}`);
        return `1-Chrome 60s GPU(${perf.renderer}): avg=${perf.avgFPS} FPS, min=${perf.minFPS} FPS, heap=${perf.heapMB} MB, 0 errors`;
      } finally {
        try { ws.close(); } catch {}
        await killProc(cp);
        try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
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

  fs.writeFileSync(path.join(EVIDENCE_DIR, "hf5_results.json"), JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== TASK 020-E-HF5 SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
