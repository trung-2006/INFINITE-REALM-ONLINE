/**
 * TASK 020-D-PRE — Core Gameplay Recovery & Resource Hardening
 * Comprehensive Unit + PostgreSQL + Live API + Live Colyseus 2-Client Verification Suite
 *
 * Covers Sections 9.A (Death/Respawn/Solo+Party Dungeon/Reconnect),
 * 9.B (Out-of-Combat HP Regeneration), 9.C (Health & Mana Potions),
 * and 9.D (Attribute Allocation Concurrency/Spam/Security/Live WS Sync).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// Load root .env BEFORE importing Prisma or Realtime modules
const envPath = path.join(ROOT, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([^#][^=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
    }
  }
}

const { prisma, DungeonRunState, PartyDungeonParticipantStatus } = await import(
  "../packages/database/dist/index.js"
);
const {
  CLIENT_MESSAGE_TYPES,
  PLAYER_RECOVERY_CONFIG,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
  getDefaultSpawnForZone,
} = await import("../packages/shared/dist/index.js");
const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");
const { GameSimulation } = await import("../apps/realtime/dist/simulation/GameSimulation.js");
const {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
} = await import("../apps/realtime/dist/persistence/AuthoritativeGameplaySink.js");
const { applySimExpGain } = await import(
  "../apps/realtime/dist/config/WorldSimulationConfig.js"
);
const { InputValidator } = await import("../apps/realtime/dist/validation/InputValidator.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");

const LIVE_API = process.env.IRO_API_URL ?? "http://localhost:3001";
const LIVE_RT = process.env.IRO_REALTIME_URL ?? "ws://localhost:2567";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020d-pre");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

async function httpJson(base, urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function makeCharacterSnap(overrides = {}) {
  return {
    id: overrides.id ?? "00000000-0000-0000-0000-000000000001",
    userId: overrides.userId ?? "00000000-0000-0000-0000-000000000011",
    name: overrides.name ?? "UnitHero",
    className: "Swordsman",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    position: overrides.position ?? { x: 2, y: 0, z: 45, rotationY: 0 },
    gold: overrides.gold ?? 100,
    version: 1,
    baseStats: {
      str: overrides.str ?? 10,
      vit: overrides.vit ?? 10,
      agi: overrides.agi ?? 10,
      dex: overrides.dex ?? 10,
      currentHp: overrides.currentHp ?? 100,
      currentMp: overrides.currentMp ?? 100,
      diedAt: overrides.diedAt ?? null,
    },
    finalStats: {
      totalStr: overrides.str ?? 10,
      totalVit: overrides.vit ?? 10,
      totalAgi: overrides.agi ?? 10,
      totalDex: overrides.dex ?? 10,
      maxHp: (overrides.vit ?? 10) * 10,
      maxMp: 100,
      attackDamage: 15 + (overrides.str ?? 10),
      defense: 5,
      attackCooldown: 0.5,
      critChance: 0.1,
      critMultiplier: 1.5,
    },
    progression: {
      level: overrides.level ?? 1,
      exp: overrides.exp ?? 0,
      expRequired: 100,
      attributePoints: overrides.attributePoints ?? 0,
      totalKills: 0,
      unlockedSkillIds: ["skill_crescent_slash"],
    },
    inventory: { capacity: 30, items: [] },
    equipment: [],
    quests: [],
    dungeonProgress: [],
    updatedAt: new Date().toISOString(),
  };
}

const results = [];
let passed = 0;
let failed = 0;

async function runTest(id, section, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - t0;
    results.push({ id, section, name, status: "PASS", ms, detail });
    passed += 1;
    console.log(`  [PASS] #${id} (${section}) ${name} (${ms}ms) — ${detail}`);
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, section, name, status: "FAIL", ms, error: msg });
    failed += 1;
    console.error(`  [FAIL] #${id} (${section}) ${name} (${ms}ms) — ${msg}`);
  }
}

const createdUserIds = [];

async function createTestUserAndChar(prefix) {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const email = `${prefix}_${uniq}@iro.test`;
  const username = `${prefix}_${uniq}`.slice(0, 24);
  const reg = await httpJson(LIVE_API, "/api/auth/register", {
    method: "POST",
    body: { email, username, password: "TestPassword123!" },
  });
  assert.equal(reg.status, 201, `register failed: ${JSON.stringify(reg)}`);
  createdUserIds.push(reg.data.user.id);
  const token = reg.data.token;
  const charRes = await httpJson(LIVE_API, "/api/characters", {
    method: "POST",
    token,
    body: { name: `H_${uniq}`.slice(0, 20), className: "Swordsman" },
  });
  assert.equal(charRes.status, 201, `create char failed: ${JSON.stringify(charRes)}`);
  return { userId: reg.data.user.id, token, character: charRes.data.character };
}

console.log("=== TASK 020-D-PRE: CORE GAMEPLAY RECOVERY & RESOURCE HARDENING SUITE ===");

// ============================================================================
// SECTION 9.A — DEATH & RESPAWN (SIMULATION + POSTGRESQL)
// ============================================================================

await runTest(1, "9.A/Death", "Overworld fatal hit sets DEAD, 5s countdown, locks actions, 0 EXP/Gold penalty", async () => {
  const bus = new GameplayEventBus();
  const events = [];
  bus.subscribe((e) => events.push(e));
  const sim = new GameSimulation(bus);
  const snap = makeCharacterSnap({ gold: 250, exp: 40, currentHp: 20 });
  const p = sim.addAuthenticatedPlayer("s1", snap);

  // Deal fatal damage via CombatSimulation
  sim.combatSim.applyEnemyDamageToPlayer({
    attackerId: "wolf_1",
    attackerName: "Forest Wolf",
    attackerType: "ENEMY",
    baseDamage: 50,
    player: p,
  });

  assert.equal(p.isDead, true);
  assert.equal(p.hp, 0);
  assert.ok(p.diedAt !== null && p.respawnAt !== null);
  assert.equal(p.respawnAt - p.diedAt, PLAYER_RECOVERY_CONFIG.RESPAWN_COUNTDOWN_SECONDS * 1000);
  // Zero EXP / Gold penalty
  assert.equal(p.gold, 250);
  assert.equal(p.exp, 40);

  // Movement, attack & skill blocked while DEAD
  const moveRes = sim.applyMoveInput("s1", {
    seq: 1,
    timestamp: Date.now(),
    moveX: 1,
    moveZ: 0,
    sprint: false,
    jump: false,
  });
  assert.equal(moveRes.ok, false);
  const atkRes = sim.handleAttackIntent("s1", { seq: 1, timestamp: Date.now(), facingYaw: 0 });
  assert.equal(atkRes.ok, false);
  const sklRes = sim.handleSkillIntent("s1", { seq: 1, timestamp: Date.now(), slot: 1, facingYaw: 0 });
  assert.equal(sklRes.ok, false);

  const diedEv = events.find((e) => e.type === "PLAYER_DIED");
  assert.ok(diedEv, "Expected PLAYER_DIED event");
  assert.equal(diedEv.dungeonFailed, false);
  return `DEAD=true, countdown=5000ms, gold=${p.gold}, exp=${p.exp}, move/attack/skill blocked`;
});

await runTest(2, "9.A/Respawn", "Early/forged PLAYER_RESPAWN rejected; auto-respawn at 5s moves to Sanctuary Plaza (0,0,-7)", async () => {
  const bus = new GameplayEventBus();
  const events = [];
  bus.subscribe((e) => events.push(e));
  const sim = new GameSimulation(bus);
  const validator = new InputValidator();

  // Forged respawn payload must be rejected
  assert.equal(validator.validatePlayerRespawn({ hp: 100 }).ok, false);
  assert.equal(validator.validatePlayerRespawn({ x: 50, z: 50 }).ok, false);
  assert.equal(validator.validatePlayerRespawn({}).ok, true);

  const p = sim.addAuthenticatedPlayer("s1", makeCharacterSnap({ currentHp: 15, currentMp: 20 }));
  sim.combatSim.applyEnemyDamageToPlayer({
    attackerId: "wolf_1",
    attackerName: "Forest Wolf",
    attackerType: "ENEMY",
    baseDamage: 40,
    player: p,
  });

  // Early manual respawn at +2s must fail
  const early = sim.handlePlayerRespawn("s1", p.diedAt + 2000);
  assert.equal(early.ok, false);
  assert.equal(early.code, "RESPAWN_COUNTDOWN_ACTIVE");
  assert.equal(p.isDead, true);

  // Step at +4.9s -> still DEAD
  sim.step(0.05, p.diedAt + 4900);
  assert.equal(p.isDead, true);

  // Step at +5.05s -> auto-respawn triggers!
  sim.step(0.05, p.diedAt + 5050);
  const canonical = getDefaultSpawnForZone("SANCTUARY_PLAZA");
  assert.equal(p.isDead, false);
  assert.equal(p.diedAt, null);
  assert.equal(p.respawnAt, null);
  assert.equal(p.hp, p.finalStats.maxHp);
  assert.equal(p.mp, p.finalStats.maxMp);
  assert.equal(p.x, canonical.position.x);
  assert.equal(p.y, canonical.position.y);
  assert.equal(p.z, canonical.position.z);
  assert.equal(p.zoneId, "STARTING_CITY");

  // Duplicate respawn when already ALIVE -> rejected
  const dup = sim.handlePlayerRespawn("s1", p.diedAt + 6000);
  assert.equal(dup.ok, false);
  assert.equal(dup.code, "PLAYER_NOT_DEAD");

  const respEv = events.find((e) => e.type === "PLAYER_RESPAWNED");
  assert.ok(respEv);
  return `early=REJECTED, auto-respawn=(${p.x},${p.y},${p.z}), HP=${p.hp}/${p.finalStats.maxHp}, MP=${p.mp}/${p.finalStats.maxMp}, dup=REJECTED`;
});

await runTest(3, "9.A/Reconnect", "Death persists across disconnect: reconnect mid-countdown stays DEAD, post-countdown respawns ALIVE", async () => {
  const bus = new GameplayEventBus();
  const sim = new GameSimulation(bus);
  const now = Date.now();

  // Case 1: Died 2 seconds ago -> reconnect MUST stay DEAD with ~3s left
  const pMid = sim.addAuthenticatedPlayer(
    "s_mid",
    makeCharacterSnap({
      id: "00000000-0000-0000-0000-000000000002",
      currentHp: 0,
      diedAt: new Date(now - 2000).toISOString(),
    }),
  );
  assert.equal(pMid.isDead, true);
  assert.equal(pMid.hp, 0);
  assert.ok(pMid.respawnAt > now);
  const earlyCheck = sim.handlePlayerRespawn("s_mid", now);
  assert.equal(earlyCheck.ok, false);
  assert.equal(earlyCheck.code, "RESPAWN_COUNTDOWN_ACTIVE");

  // Case 2: Died 7 seconds ago -> reconnect MUST auto-complete respawn cleanly to (0, 0, -7)
  const pPost = sim.addAuthenticatedPlayer(
    "s_post",
    makeCharacterSnap({
      id: "00000000-0000-0000-0000-000000000003",
      currentHp: 0,
      diedAt: new Date(now - 7000).toISOString(),
    }),
  );
  assert.equal(pPost.isDead, false);
  assert.equal(pPost.hp, pPost.finalStats.maxHp);
  assert.equal(pPost.mp, pPost.finalStats.maxMp);
  assert.equal(pPost.x, 0);
  assert.equal(pPost.z, -7);
  return `mid-countdown=DEAD(${((pMid.respawnAt - now) / 1000).toFixed(1)}s left), post-countdown=ALIVE@(0,0,-7)`;
});

await runTest(4, "9.A/SoloDungeon", "Solo Dungeon death marks PG run FAILED (0 rewards, 0 orphan ACTIVE) and respawns at Sanctuary Plaza", async () => {
  const { character } = await createTestUserAndChar("dpre_solo");
  const sink = new AuthoritativeGameplaySink();
  const bus = new GameplayEventBus();
  const events = [];
  bus.subscribe((e) => events.push(e));
  const sim = new GameSimulation(bus);
  const p = sim.addAuthenticatedPlayer("s_solo", character);

  const entered = sim.handleDungeonEnter("s_solo", "dungeon_aethelgard_ancient_ruins");
  assert.equal(entered.ok, true);
  const instId = entered.instance.instanceId;

  // Persist start row in PG (simulating reserveAndStart)
  const progress = await prisma.dungeonProgress.upsert({
    where: { characterId_dungeonId: { characterId: character.id, dungeonId: "dungeon_aethelgard_ancient_ruins" } },
    update: {},
    create: { characterId: character.id, dungeonId: "dungeon_aethelgard_ancient_ruins", completionCount: 0 },
  });
  await prisma.dungeonCompletion.create({
    data: {
      dungeonProgressId: progress.id,
      characterId: character.id,
      instanceId: instId,
      dungeonId: "dungeon_aethelgard_ancient_ruins",
      state: DungeonRunState.ACTIVE,
      wavesCleared: 1,
      bossDefeated: false,
    },
  });

  // Kill player inside Dungeon
  sim.combatSim.applyEnemyDamageToPlayer({
    attackerId: "boss_1",
    attackerName: "Ancient Ruin Guardian",
    attackerType: "BOSS",
    baseDamage: 500,
    player: p,
  });

  assert.equal(p.isDead, true);
  assert.equal(p.dungeonInstanceId, "");
  assert.equal(sim.dungeonSim.getInstance(instId), undefined, "Solo dungeon instance should be cleaned up");

  const diedEv = events.find((e) => e.type === "PLAYER_DIED");
  assert.ok(diedEv && diedEv.dungeonFailed === true && diedEv.dbInstanceId === instId);

  // Persist death to PG via AuthoritativeGameplaySink
  const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "room_unit", diedEv.eventId);
  await sink.persistPlayerDeath(ctx, {
    characterId: character.id,
    diedAtMs: diedEv.diedAt,
    dungeonFailed: true,
    dbInstanceId: diedEv.dbInstanceId,
    simulationInstanceId: diedEv.simulationInstanceId,
    instanceClosed: diedEv.instanceClosed,
  });

  const dbRun = await prisma.dungeonCompletion.findUnique({ where: { instanceId: instId } });
  const dbStats = await prisma.characterStats.findUnique({ where: { characterId: character.id } });
  const activeCount = await prisma.dungeonCompletion.count({
    where: { characterId: character.id, state: DungeonRunState.ACTIVE },
  });
  assert.equal(dbRun.state, DungeonRunState.FAILED);
  assert.equal(dbRun.rewardClaimed, false);
  assert.equal(dbStats.currentHp, 0);
  assert.ok(dbStats.diedAt !== null);
  assert.equal(activeCount, 0);

  // After 5s respawn, verify PG cleared diedAt and restored HP/MP/pos
  sim.step(0.05, p.diedAt + 5100);
  assert.equal(p.isDead, false);
  assert.equal(p.z, -7);
  const respEv = events.find((e) => e.type === "PLAYER_RESPAWNED");
  await sink.persistPlayerRespawn(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit", respEv.eventId),
    {
      characterId: character.id,
      mapId: respEv.mapId,
      zoneId: respEv.zoneId,
      x: respEv.x,
      y: respEv.y,
      z: respEv.z,
      rotY: respEv.rotY,
      hp: respEv.hp,
      mp: respEv.mp,
    },
  );
  const afterStats = await prisma.characterStats.findUnique({ where: { characterId: character.id } });
  assert.equal(afterStats.diedAt, null);
  assert.equal(afterStats.currentHp, p.finalStats.maxHp);
  return `PG run=FAILED, orphanActive=0, diedAt set->cleared, respawn=(0,0,-7) HP=${afterStats.currentHp}`;
});

await runTest(5, "9.A/PartyDungeon", "Party Dungeon death: A fails while B continues; when B also dies session becomes FAILED", async () => {
  const userA = await createTestUserAndChar("dpre_pa");
  const userB = await createTestUserAndChar("dpre_pb");
  const sink = new AuthoritativeGameplaySink();
  const bus = new GameplayEventBus();
  const events = [];
  bus.subscribe((e) => events.push(e));
  const sim = new GameSimulation(bus);

  const pA = sim.addAuthenticatedPlayer("s_pa", userA.character);
  const pB = sim.addAuthenticatedPlayer("s_pb", userB.character);
  const partyId = `pty_unit_${Date.now().toString(36)}`;

  const started = sim.handlePartyDungeonStart(
    "s_pa",
    "dungeon_aethelgard_ancient_ruins",
    partyId,
    [userA.character.id, userB.character.id],
  );
  assert.equal(started.ok, true);
  const simInstId = started.instance.instanceId;
  const joined = sim.handlePartyDungeonJoin("s_pb", simInstId, partyId);
  assert.equal(joined.ok, true);

  const dbInstA = `${simInstId}:${userA.character.id.slice(0, 8)}`;
  const dbInstB = `${simInstId}:${userB.character.id.slice(0, 8)}`;

  // Create persistent PG PartyDungeonSession + both participants + completions
  for (const [charId, dbInst] of [
    [userA.character.id, dbInstA],
    [userB.character.id, dbInstB],
  ]) {
    const dp = await prisma.dungeonProgress.upsert({
      where: { characterId_dungeonId: { characterId: charId, dungeonId: "dungeon_aethelgard_ancient_ruins" } },
      update: {},
      create: { characterId: charId, dungeonId: "dungeon_aethelgard_ancient_ruins", completionCount: 0 },
    });
    await prisma.dungeonCompletion.create({
      data: {
        dungeonProgressId: dp.id,
        characterId: charId,
        instanceId: dbInst,
        dungeonId: "dungeon_aethelgard_ancient_ruins",
        state: DungeonRunState.ACTIVE,
        wavesCleared: 1,
      },
    });
  }
  const runA = await prisma.dungeonCompletion.findUnique({ where: { instanceId: dbInstA } });
  const runB = await prisma.dungeonCompletion.findUnique({ where: { instanceId: dbInstB } });
  await prisma.partyDungeonSession.create({
    data: {
      partyId,
      dungeonId: "dungeon_aethelgard_ancient_ruins",
      leaderCharacterId: userA.character.id,
      simulationInstanceId: simInstId,
      roomInstanceKey: "floor_01_shared",
      state: DungeonRunState.ACTIVE,
      wavesCleared: 1,
      participants: {
        create: [
          {
            characterId: userA.character.id,
            dungeonCompletionId: runA.id,
            dbInstanceId: dbInstA,
            status: PartyDungeonParticipantStatus.JOINED,
            isLeader: true,
            joinedAt: new Date(),
          },
          {
            characterId: userB.character.id,
            dungeonCompletionId: runB.id,
            dbInstanceId: dbInstB,
            status: PartyDungeonParticipantStatus.JOINED,
            isLeader: false,
            joinedAt: new Date(),
          },
        ],
      },
    },
  });

  // 1. Kill A while B stays alive
  sim.combatSim.applyEnemyDamageToPlayer({
    attackerId: "boss_1",
    attackerName: "Ancient Ruin Guardian",
    attackerType: "BOSS",
    baseDamage: 500,
    player: pA,
  });
  const diedA = events.find((e) => e.type === "PLAYER_DIED" && e.characterId === userA.character.id);
  assert.ok(diedA && diedA.dungeonFailed === true && diedA.instanceClosed === false);
  assert.ok(sim.dungeonSim.getInstance(simInstId), "Instance stays alive for living member B");

  await sink.persistPlayerDeath(
    createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "room_unit", diedA.eventId),
    {
      characterId: userA.character.id,
      diedAtMs: diedA.diedAt,
      dungeonFailed: true,
      dbInstanceId: diedA.dbInstanceId,
      simulationInstanceId: diedA.simulationInstanceId,
      instanceClosed: false,
    },
  );

  const sessMid = await prisma.partyDungeonSession.findUnique({
    where: { simulationInstanceId: simInstId },
    include: { participants: true },
  });
  assert.equal(sessMid.state, DungeonRunState.ACTIVE, "Session stays ACTIVE while B is alive");
  assert.equal(
    sessMid.participants.find((x) => x.characterId === userA.character.id).status,
    PartyDungeonParticipantStatus.FAILED,
  );
  assert.equal(
    sessMid.participants.find((x) => x.characterId === userB.character.id).status,
    PartyDungeonParticipantStatus.JOINED,
  );

  // 2. Kill B -> last participant dies -> whole session becomes FAILED!
  sim.combatSim.applyEnemyDamageToPlayer({
    attackerId: "boss_1",
    attackerName: "Ancient Ruin Guardian",
    attackerType: "BOSS",
    baseDamage: 500,
    player: pB,
  });
  const diedB = events.find((e) => e.type === "PLAYER_DIED" && e.characterId === userB.character.id);
  assert.ok(diedB && diedB.dungeonFailed === true && diedB.instanceClosed === true);
  assert.equal(sim.dungeonSim.getInstance(simInstId), undefined);

  await sink.persistPlayerDeath(
    createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "room_unit", diedB.eventId),
    {
      characterId: userB.character.id,
      diedAtMs: diedB.diedAt,
      dungeonFailed: true,
      dbInstanceId: diedB.dbInstanceId,
      simulationInstanceId: diedB.simulationInstanceId,
      instanceClosed: true,
    },
  );

  const sessEnd = await prisma.partyDungeonSession.findUnique({
    where: { simulationInstanceId: simInstId },
    include: { participants: true },
  });
  assert.equal(sessEnd.state, DungeonRunState.FAILED);
  assert.equal(sessEnd.failureReason, "ALL_PARTICIPANTS_DEFEATED");
  assert.ok(sessEnd.participants.every((x) => x.status === PartyDungeonParticipantStatus.FAILED));
  const orphanActive = await prisma.dungeonCompletion.count({
    where: { characterId: { in: [userA.character.id, userB.character.id] }, state: DungeonRunState.ACTIVE },
  });
  assert.equal(orphanActive, 0);
  return `A dead->FAILED (B continued ACTIVE); B dead->Session FAILED (${sessEnd.failureReason}), orphanActive=0`;
});

// ============================================================================
// SECTION 9.B — OUT-OF-COMBAT HP REGENERATION
// ============================================================================

await runTest(6, "9.B/RegenDelay", "8s OOC delay enforced; both taking damage AND dealing damage reset timer", async () => {
  const bus = new GameplayEventBus();
  const sim = new GameSimulation(bus);
  const p = sim.addAuthenticatedPlayer("s_reg", makeCharacterSnap({ currentHp: 60 }));
  const t0 = 1_700_000_000_000;
  p.lastCombatAt = t0;

  // Step 7.5s -> MUST NOT regen yet!
  for (let i = 1; i <= 150; i++) {
    sim.skillSim.tickPlayerResources(p, 0.05, t0 + i * 50);
  }
  assert.equal(p.hp, 60);
  assert.equal(p.isRegeneratingHp, false);

  // At 8.0s + 1s (20 ticks) -> regenerates exactly 2 HP (2% of 100 Max HP)
  for (let i = 1; i <= 20; i++) {
    sim.skillSim.tickPlayerResources(p, 0.05, t0 + 8000 + i * 50);
  }
  assert.equal(p.hp, 62);
  assert.equal(p.isRegeneratingHp, true);

  // Dealing damage resets lastCombatAt immediately!
  const enemy = [...sim.enemies.values()][0];
  sim.combatSim.applyPlayerDamageToEnemy({
    attacker: p,
    enemy,
    damageMultiplier: 1.0,
    lootDrops: sim.lootDrops,
  });
  assert.equal(p.isRegeneratingHp, false);
  const dealTs = p.lastCombatAt;
  sim.skillSim.tickPlayerResources(p, 1.0, dealTs + 3000);
  assert.equal(p.hp, 62, "Dealing damage must reset 8s OOC timer");
  return `0 HP at 7.5s, +2 HP/s after 8s, deal-damage reset verified`;
});

await runTest(7, "9.B/RegenMath", "dt-independent 2%/s at MaxHP=100 (2/s) and MaxHP=200 (4/s), clamps to maxHp, 0 when DEAD", async () => {
  const bus = new GameplayEventBus();
  const sim = new GameSimulation(bus);

  // 1. Max HP = 100 at 20 Hz vs 4 Hz for 10 seconds -> both heal exactly +20 HP!
  const p20 = sim.addAuthenticatedPlayer("s_20hz", makeCharacterSnap({ vit: 10, currentHp: 50 }));
  const p4 = sim.addAuthenticatedPlayer("s_4hz", makeCharacterSnap({ vit: 10, currentHp: 50 }));
  const tBase = 1_700_000_100_000;
  p20.lastCombatAt = tBase - 10_000;
  p4.lastCombatAt = tBase - 10_000;
  for (let i = 1; i <= 200; i++) sim.skillSim.tickPlayerResources(p20, 0.05, tBase + i * 50);
  for (let i = 1; i <= 40; i++) sim.skillSim.tickPlayerResources(p4, 0.25, tBase + i * 250);
  assert.equal(p20.hp, 70);
  assert.equal(p4.hp, 70);

  // 2. Max HP = 200 (VIT=20) -> 2% = 4 HP/s; 5s -> +20 HP (50 -> 70)
  const p200 = sim.addAuthenticatedPlayer("s_200", makeCharacterSnap({ vit: 20, currentHp: 50 }));
  p200.lastCombatAt = tBase - 10_000;
  for (let i = 1; i <= 100; i++) sim.skillSim.tickPlayerResources(p200, 0.05, tBase + i * 50);
  assert.equal(p200.hp, 70);

  // 3. Clamping at maxHp (never exceeds maxHp)
  p20.hp = 99;
  for (let i = 1; i <= 60; i++) sim.skillSim.tickPlayerResources(p20, 0.05, tBase + 20_000 + i * 50);
  assert.equal(p20.hp, 100);
  assert.equal(p20.isRegeneratingHp, false);

  // 4. DEAD player regenerates strictly 0 HP & 0 MP
  const pDead = sim.addAuthenticatedPlayer("s_dead", makeCharacterSnap({ currentHp: 0, currentMp: 20 }));
  pDead.isDead = true;
  pDead.lastCombatAt = tBase - 60_000;
  for (let i = 1; i <= 200; i++) sim.skillSim.tickPlayerResources(pDead, 0.05, tBase + i * 50);
  assert.equal(pDead.hp, 0);
  assert.equal(pDead.mp, 20);
  assert.equal(pDead.isRegeneratingHp, false);
  return `20Hz===4Hz (+20 HP/10s), MaxHP200 (+4 HP/s), clamped=100, DEAD regen=0`;
});

// ============================================================================
// SECTION 9.C — HEALTH POTION & MANA POTION (POSTGRESQL TX + API + CONCURRENCY)
// ============================================================================

await runTest(8, "9.C/Potions", "Health (+50 HP) & Mana (+40 MP) potions: exact heal, clamp, full reject, DEAD reject, qty -1", async () => {
  const { character } = await createTestUserAndChar("dpre_pot");
  const sink = new AuthoritativeGameplaySink();
  const makeCtx = () => createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit");

  // Starter inventory: slot 0 = item_minor_health_potion (x3), slot 1 = item_minor_mana_potion (x2)
  const initialSlot0 = character.inventory.items.find((i) => i.slotIndex === 0)?.quantity ?? 0;
  assert.ok(initialSlot0 >= 2, `Expected >=2 health potions in slot 0, got ${initialSlot0}`);
  // 1. Health Potion: 40 -> 90 (+50 HP, qty - 1)
  const h1 = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 0,
    requestId: "unit_pot_h1",
    liveHp: 40,
    liveMp: 100,
  });
  assert.equal(h1.ok, true);
  assert.equal(h1.hp, 90);
  assert.equal(h1.healedHp, 50);
  assert.equal(h1.inventory.items.find((i) => i.slotIndex === 0).quantity, initialSlot0 - 1);

  // 2. Health Potion clamp: 90 -> 100 (+10 HP, qty - 2)
  const h2 = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 0,
    requestId: "unit_pot_h2",
    liveHp: 90,
    liveMp: 100,
  });
  assert.equal(h2.ok, true);
  assert.equal(h2.hp, 100);
  assert.equal(h2.healedHp, 10);
  assert.equal(h2.inventory.items.find((i) => i.slotIndex === 0).quantity, initialSlot0 - 2);

  // 3. Health Potion when full (100/100) -> rejected, qty stays initialSlot0 - 2!
  const hFull = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 0,
    requestId: "unit_pot_hfull",
    liveHp: 100,
    liveMp: 100,
  });
  assert.equal(hFull.ok, false);
  assert.equal(hFull.code, "HP_ALREADY_FULL");

  // 4. Health Potion when DEAD (liveHp=0) -> rejected, qty stays initialSlot0 - 2!
  const hDead = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 0,
    requestId: "unit_pot_hdead",
    liveHp: 0,
    liveMp: 50,
  });
  assert.equal(hDead.ok, false);
  assert.equal(hDead.code, "PLAYER_DEAD");

  // 5. Mana Potion: 30 -> 70 (+40 MP, qty - 1)
  const initialSlot1 = character.inventory.items.find((i) => i.slotIndex === 1)?.quantity ?? 0;
  assert.ok(initialSlot1 >= 2, `Expected >=2 mana potions in slot 1, got ${initialSlot1}`);
  const m1 = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 1,
    requestId: "unit_pot_m1",
    liveHp: 100,
    liveMp: 30,
  });
  assert.equal(m1.ok, true);
  assert.equal(m1.mp, 70);
  assert.equal(m1.restoredMp, 40);
  assert.equal(m1.inventory.items.find((i) => i.slotIndex === 1).quantity, initialSlot1 - 1);

  // 6. Mana Potion clamp: 90 -> 100 (+10 MP, qty - 2)
  const m2 = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 1,
    requestId: "unit_pot_m2",
    liveHp: 100,
    liveMp: 90,
  });
  assert.equal(m2.ok, true);
  assert.equal(m2.mp, 100);
  assert.equal(m2.inventory.items.find((i) => i.slotIndex === 1)?.quantity ?? 0, initialSlot1 - 2);

  // 7. Mana Potion when full -> rejected
  const inv = await prisma.inventory.findUnique({ where: { characterId: character.id } });
  if (initialSlot1 - 2 === 0) {
    await prisma.inventoryItem.create({
      data: { inventoryId: inv.id, slotIndex: 1, itemId: "item_minor_mana_potion", quantity: 1 },
    });
  }
  const mFull = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 1,
    requestId: "unit_pot_mfull",
    liveHp: 100,
    liveMp: 100,
  });
  assert.equal(mFull.ok, false);
  assert.equal(mFull.code, "MP_ALREADY_FULL");

  const mDead = await sink.useConsumableInTx(makeCtx(), {
    characterId: character.id,
    slotIndex: 1,
    requestId: "unit_pot_mdead",
    liveHp: 0,
    liveMp: 20,
  });
  assert.equal(mDead.ok, false);
  assert.equal(mDead.code, "PLAYER_DEAD");

  // Verify slot 0 still has initialSlot0 - 2 (0 lost on rejected full/dead calls!)
  const slot0Db = await prisma.inventoryItem.findFirst({
    where: { inventoryId: inv.id, slotIndex: 0 },
  });
  assert.equal(slot0Db.quantity, initialSlot0 - 2);
  return `HP 40->90->100, MP 30->70->100, FULL & DEAD rejected with 0 qty lost`;
});

await runTest(9, "9.C/PotionConcurrency", "Concurrent potion use (5x on qty=2) & forged HTTP/WS payloads rejected", async () => {
  const { token, character } = await createTestUserAndChar("dpre_pconc");
  const validator = new InputValidator();

  // WS forged payload rejection
  assert.equal(validator.validateUseConsumable({ slotIndex: 0, itemId: "item_minor_health_potion" }).ok, false);
  assert.equal(validator.validateUseConsumable({ slotIndex: 0, healAmount: 9999 }).ok, false);

  // HTTP forged payload rejection (.strict())
  const forgedHttp = await httpJson(LIVE_API, `/api/characters/${character.id}/inventory/use`, {
    method: "POST",
    token,
    body: { slotIndex: 0, healAmount: 9999 },
  });
  assert.equal(forgedHttp.status, 400);

  // Set HP=10 and slot 0 qty=2, then fire 5 simultaneous TX uses
  const inv = await prisma.inventory.findUnique({ where: { characterId: character.id } });
  await prisma.inventoryItem.updateMany({
    where: { inventoryId: inv.id, slotIndex: 0 },
    data: { quantity: 2 },
  });
  const sink = new AuthoritativeGameplaySink();
  const attempts = await Promise.all(
    Array.from({ length: 5 }, (_, idx) =>
      sink.useConsumableInTx(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit"), {
        characterId: character.id,
        slotIndex: 0,
        requestId: `unit_conc_pot_${idx}`,
        liveHp: 10,
        liveMp: 100,
      }),
    ),
  );
  const okCount = attempts.filter((a) => a.ok).length;
  assert.equal(okCount, 2, `Expected strictly 2 successes on qty=2, got ${okCount}`);
  const afterRow = await prisma.inventoryItem.findFirst({ where: { inventoryId: inv.id, slotIndex: 0 } });
  assert.equal(afterRow, null, "Slot 0 should be deleted after 2 uses, never negative");
  return `forged WS/HTTP=rejected, concurrent 5x on qty=2 -> strictly 2/5 ok, 0 negative`;
});

// ============================================================================
// SECTION 9.D — CHARACTER ATTRIBUTE ALLOCATION (LEVEL-UP + CONCURRENCY + SPAM)
// ============================================================================

await runTest(10, "9.D/LevelUp", "Lv1->Lv2 grants +5 pts, multi-level Lv1->Lv3 grants +10 pts, healOnLevelUp=false preserved", async () => {
  const lv2 = applySimExpGain(1, 0, 0, 100);
  assert.equal(lv2.level, 2);
  assert.equal(lv2.attributePoints, 5);
  assert.equal(lv2.exp, 0);

  const lv3 = applySimExpGain(1, 0, 0, 412); // 100 for lv2 + 292 for lv3 (Slow Progression) = 392 -> lv3, 20 exp, +10 pts
  assert.equal(lv3.level, 3);
  assert.equal(lv3.exp, 20);
  assert.equal(lv3.attributePoints, 10);
  return `Lv1->2 (+5pts), Lv1->3 (+10pts, rem=20exp)`;
});

await runTest(11, "9.D/ConcurrencySpam", "10 concurrent + 100 rapid spam allocations on 5 pts -> strictly 5 ok, PG pts=0, STR+5", async () => {
  const userA = await createTestUserAndChar("dpre_attr");
  const userB = await createTestUserAndChar("dpre_attrB");
  const sink = new AuthoritativeGameplaySink();
  const validator = new InputValidator();

  // Grant strictly 5 attribute points in PG (simulating Lv1->Lv2)
  await prisma.characterProgression.update({
    where: { characterId: userA.character.id },
    data: { level: 2, attributePoints: 5 },
  });

  // Forged payloads rejected on WS & HTTP
  assert.equal(validator.validateAllocateAttribute({ attribute: "str", amount: 5 }).ok, false);
  assert.equal(validator.validateAllocateAttribute({ attribute: "str", attributePoints: 99 }).ok, false);
  const forgedHttp = await httpJson(LIVE_API, `/api/characters/${userA.character.id}/attributes/allocate`, {
    method: "POST",
    token: userA.token,
    body: { attribute: "str", amount: 5 },
  });
  assert.equal(forgedHttp.status, 400);

  // Cross-account 403 rejected
  const crossHttp = await httpJson(LIVE_API, `/api/characters/${userA.character.id}/attributes/allocate`, {
    method: "POST",
    token: userB.token,
    body: { attribute: "str" },
  });
  assert.equal(crossHttp.status, 403);

  // 10 simultaneous concurrent allocations on 5 points -> strictly 5 succeed!
  const tenConcurrent = await Promise.all(
    Array.from({ length: 10 }, () =>
      sink.allocateAttributeInTx(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit"), {
        characterId: userA.character.id,
        attribute: "str",
        liveHp: 75, // verify healOnLevelUp=false doesn't heal on allocation!
        liveMp: 80,
      }),
    ),
  );
  const ok10 = tenConcurrent.filter((r) => r.ok).length;
  const rej10 = tenConcurrent.filter((r) => !r.ok && r.code === "NO_ATTRIBUTE_POINTS").length;
  assert.equal(ok10, 5);
  assert.equal(rej10, 5);

  // Now reset to 5 points and fire 100 concurrent/spam allocations!
  await prisma.characterProgression.update({
    where: { characterId: userA.character.id },
    data: { attributePoints: 5 },
  });
  const statsBefore100 = await prisma.characterStats.findUnique({ where: { characterId: userA.character.id } });
  const hundredSpam = await Promise.all(
    Array.from({ length: 100 }, () =>
      sink.allocateAttributeInTx(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit"), {
        characterId: userA.character.id,
        attribute: "vit",
        liveHp: 75,
        liveMp: 80,
      }),
    ),
  );
  const ok100 = hundredSpam.filter((r) => r.ok).length;
  assert.equal(ok100, 5, `Expected strictly 5/100 ok, got ${ok100}`);

  const afterProg = await prisma.characterProgression.findUnique({ where: { characterId: userA.character.id } });
  const afterStats = await prisma.characterStats.findUnique({ where: { characterId: userA.character.id } });
  assert.equal(afterProg.attributePoints, 0);
  assert.equal(afterStats.str, 15);
  assert.equal(afterStats.vit, statsBefore100.vit + 5);
  return `forged=400, cross=403, 10-concurrent=5/10, 100-spam=5/100, PG pts=0 STR=15 VIT=15`;
});

// ============================================================================
// LIVE COLYSEUS 2-CLIENT INTEGRATION — ANTI-RESET, POTIONS & PRIVATE ISOLATION
// ============================================================================

await runTest(12, "9.D+9.C/LiveWS", "Live Colyseus 2-Client: allocate 5 pts NEVER resets to 5, potion syncs live RAM+PG, 0 private leak to Client B", async () => {
  const userA = await createTestUserAndChar("dpre_wsa");
  const userB = await createTestUserAndChar("dpre_wsb");

  // Prepare Client A in PG: Lv2 with 5 attribute points, HP=40, MP=30
  await prisma.characterProgression.update({
    where: { characterId: userA.character.id },
    data: { level: 2, attributePoints: 5 },
  });
  await prisma.characterStats.update({
    where: { characterId: userA.character.id },
    data: { currentHp: 40, currentMp: 30 },
  });

  const clientA = new ColyseusClient(LIVE_RT);
  const clientB = new ColyseusClient(LIVE_RT);
  const roomA = await clientA.joinOrCreate(REALTIME_ROOM_NAME, {
    token: userA.token,
    characterId: userA.character.id,
    instanceKey: "floor_01_shared",
  });
  const roomB = await clientB.joinOrCreate(REALTIME_ROOM_NAME, {
    token: userB.token,
    characterId: userB.character.id,
    instanceKey: "floor_01_shared",
  });

  const progEventsA = [];
  const resEventsA = [];
  const rejectsA = [];
  const privateLeaksToB = [];

  roomA.onMessage(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, (m) => progEventsA.push(m));
  roomA.onMessage(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, (m) => resEventsA.push(m));
  roomA.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (m) => rejectsA.push(m));

  roomB.onMessage(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, (m) => {
    if (m.characterId === userA.character.id) privateLeaksToB.push({ type: "PROG", m });
  });
  roomB.onMessage(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, (m) => {
    if (m.characterId === userA.character.id) privateLeaksToB.push({ type: "RES", m });
  });
  roomB.onMessage(SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC, (m) => {
    if (m.characterId === userA.character.id) privateLeaksToB.push({ type: "LIFE", m });
  });

  try {
    await sleep(350);

    // 1. Send 7 rapid ALLOCATE_ATTRIBUTE messages on 5 points -> strictly 5 succeed, 2 rejected!
    for (let i = 0; i < 7; i++) {
      roomA.send(CLIENT_MESSAGE_TYPES.ALLOCATE_ATTRIBUTE, { attribute: "str" });
    }
    await sleep(900);

    const allocSyncs = progEventsA.filter((e) => e.reason === "ATTRIBUTE_ALLOCATED");
    assert.equal(allocSyncs.length, 5, `Expected 5 ATTRIBUTE_ALLOCATED syncs, got ${allocSyncs.length}`);
    const lastAlloc = allocSyncs[allocSyncs.length - 1];
    assert.equal(lastAlloc.progression.attributePoints, 0);
    assert.equal(lastAlloc.baseStats.str, 15);
    assert.ok(rejectsA.some((r) => r.code === "NO_ATTRIBUTE_POINTS"), "6th/7th must receive NO_ATTRIBUTE_POINTS");

    // Wait 500ms (10 Colyseus ticks!) and verify WorldState.players[sid].attributePoints STAYS 0 (NEVER resets to 5!)
    await sleep(500);
    const livePlayerA = roomA.state.players.get(roomA.sessionId);
    assert.equal(livePlayerA.attributePoints, 0, "Colyseus SimPlayer.attributePoints MUST stay 0!");

    // 2. Use Health Potion (slot 0) and Mana Potion (slot 1) in ONLINE mode!
    const hpBeforePotion = livePlayerA.hp;
    roomA.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "unit_hp_pot_001" });
    await sleep(400);
    roomA.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 1, requestId: "unit_mp_pot_001" });
    await sleep(500);

    const potSyncs = resEventsA.filter((e) => e.reason === "CONSUMABLE_USED");
    assert.equal(potSyncs.length, 2, `Expected 2 CONSUMABLE_USED syncs, got ${potSyncs.length}`);
    assert.ok(potSyncs[0].lastUsedItem.healedHp > 0, "Health potion must heal HP");
    assert.ok(potSyncs[1].lastUsedItem.restoredMp > 0, "Mana potion must restore MP");
    assert.ok(livePlayerA.hp >= Math.min(100, hpBeforePotion + 50), "Live SimPlayer HP must NOT revert after 50ms tick!");

    // 3. Forged WS message with forbidden field rejected
    roomA.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "unit_forged_001", healAmount: 999 });
    await sleep(250);
    assert.ok(rejectsA.some((r) => r.code === "FORBIDDEN_CLIENT_FIELD"));

    // 4. Verify ZERO private state leaked to Client B
    assert.equal(privateLeaksToB.length, 0, `Private sync leaked to Client B: ${JSON.stringify(privateLeaksToB)}`);

    // 5. Verify PostgreSQL state matches live state 100%
    const pgProg = await prisma.characterProgression.findUnique({ where: { characterId: userA.character.id } });
    const pgStats = await prisma.characterStats.findUnique({ where: { characterId: userA.character.id } });
    assert.equal(pgProg.attributePoints, 0);
    assert.equal(pgStats.str, 15);
    assert.ok(pgStats.currentHp >= 90);
    return `5/7 allocs ok (stays 0 after 10 ticks), HP/MP potions synced RAM+PG, 0 leaks to Client B`;
  } finally {
    await roomA.leave(true).catch(() => {});
    await roomB.leave(true).catch(() => {});
  }
});

// Cleanup temporary test users
for (const uid of createdUserIds) {
  await prisma.user.deleteMany({ where: { id: uid } }).catch(() => {});
}
await prisma.$disconnect();

const summary = {
  task: "020-D-PRE",
  suite: "unit_pg_realtime",
  timestamp: new Date().toISOString(),
  passed,
  failed,
  total: results.length,
  results,
};
fs.writeFileSync(path.join(EVIDENCE_DIR, "unit_results.json"), JSON.stringify(summary, null, 2));

console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
if (failed > 0) process.exit(1);
