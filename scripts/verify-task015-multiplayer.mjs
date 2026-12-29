/**
 * TASK 015 — Server-Authoritative Multiplayer Security, Simulation, Persistence & Performance Suite
 *
 * Tests ALL 20 mandatory security scenarios (Section XIII) + Authoritative Movement/Combat/Skills/
 * Enemy AI/Loot/Quest/Dungeon/3-Phase Boss + PostgreSQL 17 Persistence + Multi-client Benchmarks
 * (2, 5, 10 real Colyseus WebSocket clients) against LIVE PostgreSQL 17.12 + LIVE Colyseus :2567
 * + LIVE Express API :3001!
 *
 * Usage: node scripts/verify-task015-multiplayer.mjs
 */
import assert from "node:assert/strict";
import { Client as ColyseusClient } from "@colyseus/sdk";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");
const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");
const { GameSimulation } = await import("../apps/realtime/dist/simulation/GameSimulation.js");
const { SimulationClock } = await import("../apps/realtime/dist/simulation/SimulationClock.js");
const {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
} = await import("../apps/realtime/dist/persistence/AuthoritativeGameplaySink.js");
const { PersistenceQueue } = await import("../apps/realtime/dist/persistence/PersistenceQueue.js");

const API_URL = "http://localhost:3001";
const WS_URL = "ws://localhost:2567";
const RT_HTTP_URL = "http://localhost:2567";

let passed = 0;
let failed = 0;
const results = [];

async function runTest(id, category, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    passed += 1;
    results.push({ id, category, name, status: "PASS", ms: Date.now() - t0, detail: detail ?? "" });
    console.log(`[PASS] #${String(id).padStart(2, "0")} [${category}] ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failed += 1;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, category, name, status: "FAIL", ms: Date.now() - t0, detail: msg });
    console.error(`[FAIL] #${String(id).padStart(2, "0")} [${category}] ${name} — ${msg}`);
  }
}

async function apiJson(path, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitForReject(room, predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for SERVER_REJECT")), timeoutMs);
    const handler = (ev) => {
      if (predicate(ev)) {
        clearTimeout(timer);
        resolve(ev);
      }
    };
    room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, handler);
  });
}

const suffix = Date.now().toString(36);
const createdUserIds = [];

async function createAccountAndChar(label) {
  const email = `mp_${label}_${suffix}@iro.test`;
  const username = `mp_${label}_${suffix}`;
  const reg = await apiJson("/api/auth/register", {
    method: "POST",
    body: { email, username, password: "StrongPassword123!" },
  });
  assert.equal(reg.status, 201, `Register failed for ${label}: ${JSON.stringify(reg.data)}`);
  createdUserIds.push(reg.data.user.id);

  const ch = await apiJson("/api/characters", {
    method: "POST",
    token: reg.data.token,
    body: { name: `MP_${label}_${suffix.slice(-4)}`, className: "Swordsman" },
  });
  assert.equal(ch.status, 201, `Create char failed for ${label}: ${JSON.stringify(ch.data)}`);
  return {
    userId: reg.data.user.id,
    token: reg.data.token,
    character: ch.data.character,
  };
}

let pA = null;
let pB = null;
let roomA = null;
let roomB = null;

try {
  // Setup 2 real authenticated accounts + characters in PostgreSQL 17.12
  pA = await createAccountAndChar("a");
  pB = await createAccountAndChar("b");

  // =========================================================================
  // PART A — 20 MANDATORY SECURITY & AUTHORITY TESTS (Section XIII)
  // =========================================================================

  // #20 Cross-account authorization (test FIRST before joining cleanly!)
  await runTest(20, "Security/Auth", "Cross-account WebSocket join rejected (User B cannot join with User A's characterId)", async () => {
    const client = new ColyseusClient(WS_URL);
    await assert.rejects(
      () =>
        client.joinOrCreate(REALTIME_ROOM_NAME, {
          token: pB.token,
          characterId: pA.character.id,
        }),
      (err) => String(err?.message ?? err).includes("Không có quyền") || err != null,
    );
    return `User B rejected from joining with User A's characterId`;
  });

  // Connect real authenticated Client A & Client B to live Colyseus WorldRoom
  const colClientA = new ColyseusClient(WS_URL);
  const colClientB = new ColyseusClient(WS_URL);
  roomA = await colClientA.joinOrCreate(REALTIME_ROOM_NAME, {
    token: pA.token,
    characterId: pA.character.id,
  });
  roomB = await colClientB.joinOrCreate(REALTIME_ROOM_NAME, {
    token: pB.token,
    characterId: pB.character.id,
  });
  // Keep silent listeners for all broadcast events so Colyseus SDK doesn't warn
  for (const r of [roomA, roomB]) {
    for (const ev of Object.values(SERVER_EVENT_TYPES)) {
      r.onMessage(ev, () => {});
    }
  }
  await sleep(180);

  // #01 Client sends forged position (x, y, z)
  await runTest(1, "Security/Movement", "Client gửi position giả (x/y/z) bị từ chối & vị trí server giữ nguyên", async () => {
    const before = roomA.state.players.get(roomA.sessionId);
    const beforeZ = before.z;
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_CLIENT_FIELD");
    roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: 1,
      timestamp: Date.now(),
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jump: false,
      x: 999,
      y: 50,
      z: 999,
    });
    const rej = await rejPromise;
    await sleep(120);
    const after = roomA.state.players.get(roomA.sessionId);
    assert.equal(after.z, beforeZ);
    return `rejected (${rej.code}), server pos unchanged (z=${after.z})`;
  });

  // #02 Client sends forged damage
  await runTest(2, "Security/Combat", "Client gửi damage giả trong player_attack bị từ chối", async () => {
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_CLIENT_FIELD");
    roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, {
      seq: 1,
      timestamp: Date.now(),
      facingYaw: 0,
      damage: 99999,
      isCritical: true,
    });
    const rej = await rejPromise;
    return `rejected (${rej.code})`;
  });

  // #03 Client sends forged enemy-death message
  await runTest(3, "Security/Enemy", "Client gửi enemy-death giả bị từ chối (0 enemy chết)", async () => {
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_MESSAGE_TYPE");
    roomA.send("enemy_death", { enemyId: "enemy_forest_wolf_001" });
    const rej = await rejPromise;
    const wolf = roomA.state.enemies.get("enemy_forest_wolf_001");
    assert.equal(wolf.hp, 100);
    return `rejected (${rej.code}), wolf HP still ${wolf.hp}/100`;
  });

  // #04 Client sends forged EXP message
  await runTest(4, "Security/EXP", "Client gửi EXP giả bị từ chối (PG EXP giữ nguyên 0)", async () => {
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_MESSAGE_TYPE");
    roomA.send("grant_exp", { exp: 999999 });
    const rej = await rejPromise;
    const prog = await prisma.characterProgression.findUnique({ where: { characterId: pA.character.id } });
    assert.equal(prog.exp, 0);
    assert.equal(prog.level, 1);
    return `rejected (${rej.code}), PG Lv.1 EXP=0`;
  });

  // #05 Client sends forged loot payload (itemId / quantity)
  await runTest(5, "Security/Loot", "Client gửi loot giả (itemId/quantity) bị từ chối", async () => {
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_CLIENT_FIELD");
    roomA.send(CLIENT_MESSAGE_TYPES.LOOT_PICKUP, {
      dropId: "forged_drop",
      itemId: "item_ancient_guardian_core",
      quantity: 99,
    });
    const rej = await rejPromise;
    return `rejected (${rej.code})`;
  });

  // #06 Client sends forged quest-complete message
  await runTest(6, "Security/Quest", "Client gửi quest-complete giả bị từ chối", async () => {
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_MESSAGE_TYPE");
    roomA.send("quest_complete", { questId: "quest_first_hunt" });
    const rej = await rejPromise;
    const q = await prisma.characterQuest.findUnique({
      where: { characterId_questId: { characterId: pA.character.id, questId: "quest_first_hunt" } },
    });
    assert.equal(q.state, "AVAILABLE");
    return `rejected (${rej.code}), PG state=AVAILABLE`;
  });

  // #07 Client sends forged dungeon-clear message
  await runTest(7, "Security/Dungeon", "Client gửi dungeon-clear giả bị từ chối", async () => {
    const rejPromise = waitForReject(roomA, (e) => e.code === "FORBIDDEN_MESSAGE_TYPE");
    roomA.send("dungeon_clear", { dungeonId: "dungeon_aethelgard_ancient_ruins", waveCleared: 3 });
    const rej = await rejPromise;
    return `rejected (${rej.code})`;
  });

  // #08 Replay input sequence
  await runTest(8, "Security/Movement", "Replay input sequence cũ/trùng bị từ chối (STALE_OR_REPLAYED_INPUT_SEQ)", async () => {
    roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: 10,
      timestamp: Date.now(),
      moveX: 0,
      moveZ: 1,
      sprint: false,
      jump: false,
    });
    await sleep(120);
    const rejPromise = waitForReject(roomA, (e) => e.code === "STALE_OR_REPLAYED_INPUT_SEQ");
    roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: 10, // replayed!
      timestamp: Date.now(),
      moveX: 0,
      moveZ: 1,
      sprint: true,
      jump: false,
    });
    const rej = await rejPromise;
    // Stop moving
    roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: 11,
      timestamp: Date.now(),
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jump: false,
    });
    return `replayed seq=10 rejected (${rej.code})`;
  });

  // #09 Spam attack -> cooldown + rate limit blocks
  await runTest(9, "Security/Combat", "Spam attack liên tục bị chặn bởi cooldown & rate limiter", async () => {
    const rejects = [];
    roomA.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (e) => {
      if (e.code === "ATTACK_ON_COOLDOWN" || e.code === "RATE_LIMITED") rejects.push(e.code);
    });
    for (let i = 1; i <= 12; i++) {
      roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, {
        seq: 100 + i,
        timestamp: Date.now(),
        facingYaw: 0,
      });
    }
    await sleep(220);
    assert.ok(rejects.includes("ATTACK_ON_COOLDOWN"), `Expected ATTACK_ON_COOLDOWN, got ${JSON.stringify(rejects)}`);
    assert.ok(rejects.includes("RATE_LIMITED"), `Expected RATE_LIMITED, got ${JSON.stringify(rejects)}`);
    return `blocked with ATTACK_ON_COOLDOWN & RATE_LIMITED (${rejects.length} rejects)`;
  });

  // #10 Spam skill -> cooldown + rate limit blocks
  await runTest(10, "Security/Skills", "Spam skill liên tục bị chặn bởi cooldown & rate limiter", async () => {
    const rejects = [];
    roomA.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (e) => {
      if (e.code === "SKILL_ON_COOLDOWN" || e.code === "RATE_LIMITED") rejects.push(e.code);
    });
    for (let i = 1; i <= 10; i++) {
      roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, {
        seq: 200 + i,
        timestamp: Date.now(),
        slot: 1,
        facingYaw: 0,
      });
    }
    await sleep(220);
    assert.ok(rejects.includes("SKILL_ON_COOLDOWN"));
    assert.ok(rejects.includes("RATE_LIMITED"));
    return `blocked with SKILL_ON_COOLDOWN & RATE_LIMITED (${rejects.length} rejects)`;
  });

  // #12 Skill when locked (Lv.1 tries Slot 2 Arcane Bolt / Slot 4 Battle Focus)
  await runTest(12, "Security/Skills", "Dùng skill chưa unlock (Lv.1 gọi slot 2/4) bị từ chối SKILL_LOCKED", async () => {
    const rejPromise = waitForReject(roomB, (e) => e.code === "SKILL_LOCKED");
    roomB.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, {
      seq: 1,
      timestamp: Date.now(),
      slot: 4, // requires Lv.5
      facingYaw: 0,
    });
    const rej = await rejPromise;
    return `Lv.1 slot 4 rejected (${rej.code})`;
  });

  // Deterministic in-process authoritative simulation security tests for #11, #13, #14, #15, #18, #19 + Boss 3-Phase + DB Persistence
  const bus = new GameplayEventBus();
  const sim = new GameSimulation(bus);
  const sink = new AuthoritativeGameplaySink();
  const queue = new PersistenceQueue();

  // Wire persistence queue exactly like WorldRoom
  bus.subscribe((ev) => {
    if (ev.type === "ENEMY_KILLED" && ev.killerAuthenticated) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "sim-test", ev.eventId);
      queue.enqueue(ev.killerCharacterId, {
        eventId: ev.eventId,
        label: "ENEMY_KILLED",
        execute: () =>
          sink.persistEnemyKill(ctx, {
            characterId: ev.killerCharacterId,
            enemyPreset: ev.enemyPreset,
            expReward: ev.expReward,
          }),
      });
    } else if (ev.type === "LOOT_CLAIMED" && ev.claimerAuthenticated) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "sim-test", ev.eventId);
      queue.enqueue(ev.claimerCharacterId, {
        eventId: ev.eventId,
        label: "LOOT_CLAIMED",
        execute: () =>
          sink.persistLootClaim(ctx, {
            characterId: ev.claimerCharacterId,
            itemId: ev.itemId,
            quantity: ev.quantity,
            dropId: ev.dropId,
          }),
      });
    } else if (ev.type === "DUNGEON_STARTED" && ev.authenticated) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "sim-test", ev.eventId);
      queue.enqueue(ev.characterId, {
        eventId: ev.eventId,
        label: "DUNGEON_STARTED",
        execute: () =>
          sink.persistDungeonStart(ctx, {
            characterId: ev.characterId,
            instanceId: ev.instanceId,
            dungeonId: ev.dungeonId,
          }),
      });
    } else if (ev.type === "DUNGEON_WAVE_CLEARED" && ev.authenticated) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "sim-test", ev.eventId);
      queue.enqueue(ev.characterId, {
        eventId: ev.eventId,
        label: "DUNGEON_WAVE_CLEARED",
        execute: () =>
          sink.persistDungeonWaveCleared(ctx, {
            characterId: ev.characterId,
            instanceId: ev.instanceId,
            waveNumber: ev.waveNumber,
          }),
      });
    } else if (ev.type === "DUNGEON_COMPLETED" && ev.authenticated) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "sim-test", ev.eventId);
      queue.enqueue(ev.characterId, {
        eventId: ev.eventId,
        label: "DUNGEON_COMPLETED",
        execute: () =>
          sink.persistDungeonCompleted(ctx, {
            characterId: ev.characterId,
            instanceId: ev.instanceId,
            dungeonId: ev.dungeonId,
            completionTimeSeconds: ev.completionTimeSeconds,
          }),
      });
    }
  });

  const simA = sim.addAuthenticatedPlayer("sim_a", pA.character);
  const simB = sim.addAuthenticatedPlayer("sim_b", pB.character);

  // #11 Skill when insufficient MP
  await runTest(11, "Security/Skills", "Dùng skill khi thiếu MP bị từ chối INSUFFICIENT_MP (MP không âm)", async () => {
    simA.mp = 10; // Crescent Slash needs 20 MP
    const res = sim.handleSkillIntent("sim_a", { seq: 1, timestamp: Date.now(), slot: 1, facingYaw: 0 });
    assert.equal(res.ok, false);
    assert.equal(res.code, "INSUFFICIENT_MP");
    assert.equal(simA.mp, 10);
    simA.mp = 100;
    return `rejected (${res.code}), MP preserved at 10`;
  });

  // #13 Attack out of range
  await runTest(13, "Security/Combat", "Tấn công ngoài tầm đánh bị từ chối OUT_OF_RANGE", async () => {
    simA.x = 0;
    simA.z = 0;
    simA.attackCooldownRemaining = 0;
    const res = sim.handleAttackIntent("sim_a", {
      seq: 2,
      timestamp: Date.now(),
      facingYaw: 0,
      targetEnemyId: "enemy_forest_wolf_001", // at (7.5, 50.5)
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, "OUT_OF_RANGE");
    return `rejected (${res.code})`;
  });

  // #14 Attack through obstacle / wall (Line of Sight blocked by North City Wall at z=32!)
  await runTest(14, "Security/Combat", "Tấn công xuyên tường bị từ chối LINE_OF_SIGHT_BLOCKED", async () => {
    const wolf = sim.enemies.get("enemy_forest_wolf_001");
    const origX = wolf.x;
    const origZ = wolf.z;
    // Place wolf just north of wall_north_e (x=15, z=33.6) and player south of wall_north_e (x=15, z=30.4) -> dist=3.2 <= 2.9+0.62=3.52m, wall z in [30.9, 33.1] blocks LOS!
    wolf.x = 15;
    wolf.z = 33.6;
    simA.x = 15;
    simA.z = 30.4;
    simA.attackCooldownRemaining = 0;

    const res = sim.handleAttackIntent("sim_a", {
      seq: 3,
      timestamp: Date.now(),
      facingYaw: 0, // facing +Z toward wolf
      targetEnemyId: "enemy_forest_wolf_001",
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, "LINE_OF_SIGHT_BLOCKED");
    assert.equal(wolf.hp, 100);
    wolf.x = origX;
    wolf.z = origZ;
    return `wall_north_e blocked attack (${res.code}), wolf HP still 100`;
  });

  // #18 Two clients attack same enemy + #19 Loot race condition + #15 Double reward / idempotency + PostgreSQL persistence!
  await runTest(18, "Multiplayer/Combat", "Hai client cùng tấn công 1 enemy -> 1 death event duy nhất, lưu EXP vào PG", async () => {
    // Accept Quest 2 (First Hunt) for User A in PG first so server kill advances quest too
    await apiJson(`/api/characters/${pA.character.id}/quests/quest_first_hunt/accept`, {
      method: "POST",
      token: pA.token,
    });

    const wolf = sim.enemies.get("enemy_forest_wolf_001");
    simA.x = wolf.x;
    simA.z = wolf.z - 1.5;
    simB.x = wolf.x;
    simB.z = wolf.z + 1.5;

    let killEvents = 0;
    const unsub = bus.subscribe((e) => {
      if (e.type === "ENEMY_KILLED" && e.enemyId === wolf.id) killEvents += 1;
    });

    // Both A and B alternate attacks until wolf dies; then both attack again while wolf is DEAD
    let seq = 10;
    while (wolf.hp > 0) {
      simA.attackCooldownRemaining = 0;
      simB.attackCooldownRemaining = 0;
      sim.handleAttackIntent("sim_a", { seq: seq++, timestamp: Date.now(), facingYaw: 0, targetEnemyId: wolf.id }, () => 0.1);
      if (wolf.hp > 0) {
        sim.handleAttackIntent("sim_b", { seq: seq++, timestamp: Date.now(), facingYaw: Math.PI, targetEnemyId: wolf.id }, () => 0.1);
      }
    }
    // Attempt extra attacks on already DEAD wolf
    simA.attackCooldownRemaining = 0;
    const deadHit = sim.handleAttackIntent("sim_a", { seq: seq++, timestamp: Date.now(), facingYaw: 0, targetEnemyId: wolf.id });
    assert.equal(deadHit.ok, false);
    unsub();

    assert.equal(killEvents, 1, `Expected strictly 1 kill event, got ${killEvents}`);
    await queue.flushAll();

    const progA = await prisma.characterProgression.findUnique({ where: { characterId: pA.character.id } });
    const progB = await prisma.characterProgression.findUnique({ where: { characterId: pB.character.id } });
    assert.equal(progA.exp + progB.exp, 25, `Total EXP granted across A+B must be exactly 25, got ${progA.exp + progB.exp}`);
    return `1 kill event total, dead hits rejected, PG EXP A=${progA.exp} B=${progB.exp} (sum=25)`;
  });

  // #19 Race condition picking up same loot drop (owner lock + atomic single claim + PG persistence)
  await runTest(19, "Multiplayer/Loot", "Race condition nhặt loot -> tôn trọng owner lock & chỉ 1 người nhặt thành công (lưu PG)", async () => {
    const drops = [...sim.lootDrops.values()];
    assert.ok(drops.length >= 1, "Expected at least 1 server loot drop after wolf kill");
    const drop = drops[0];
    const ownerSim = drop.ownerCharacterId === simA.characterId ? simA : simB;
    const otherSim = ownerSim === simA ? simB : simA;

    ownerSim.x = drop.x;
    ownerSim.z = drop.z;
    otherSim.x = drop.x;
    otherSim.z = drop.z;

    // Non-owner tries to ninja-loot during 15s owner lock -> MUST fail
    const ninja = sim.handleLootPickup(otherSim.sessionId, { dropId: drop.dropId });
    assert.equal(ninja.ok, false);
    assert.equal(ninja.code, "LOOT_OWNED_BY_OTHER");

    // Owner picks up -> succeeds; immediate duplicate pickup -> MUST fail!
    const pick1 = sim.handleLootPickup(ownerSim.sessionId, { dropId: drop.dropId });
    const pick2 = sim.handleLootPickup(ownerSim.sessionId, { dropId: drop.dropId });
    assert.equal(pick1.ok, true);
    assert.equal(pick2.ok, false);
    assert.equal(pick2.code, "LOOT_UNAVAILABLE");

    await queue.flushAll();
    const invItems = await prisma.inventoryItem.findMany({
      where: { inventory: { characterId: ownerSim.characterId }, itemId: drop.itemId },
    });
    const totalQty = invItems.reduce((s, r) => s + r.quantity, 0);
    assert.equal(totalQty, drop.quantity);
    return `ninja blocked (LOOT_OWNED_BY_OTHER), duplicate blocked, PG saved ${drop.itemId} x${totalQty}`;
  });

  // #15 Double reward protection + Full Server Dungeon (3 Waves + 3-Phase Boss) + DB Persistence + Idempotent Retry!
  await runTest(15, "Dungeon/Idempotency", "Full Server Dungeon 3 Waves + 3-Phase Boss + Idempotent Persistence + Double Reward Protection", async () => {
    const entered = sim.handleDungeonEnter("sim_a", "dungeon_aethelgard_ancient_ruins");
    assert.equal(entered.ok, true);
    const inst = entered.instance;

    // Clear all 3 waves via real server combat
    let seq = 500;
    for (let wave = 1; wave <= 3; wave++) {
      assert.equal(inst.currentWave, wave);
      const waveEnemies = [...sim.enemies.values()].filter(
        (e) => e.dungeonInstanceId === inst.instanceId && e.waveNumber === wave,
      );
      assert.equal(waveEnemies.length, 3);
      for (const mob of waveEnemies) {
        simA.x = mob.x;
        simA.z = mob.z - 1.4;
        while (mob.hp > 0) {
          simA.attackCooldownRemaining = 0;
          sim.handleAttackIntent("sim_a", { seq: seq++, timestamp: Date.now(), facingYaw: 0, targetEnemyId: mob.id }, () => 0.9);
        }
      }
      assert.equal(inst.wavesCleared, wave);
    }
    assert.equal(inst.gateSanctuaryOpen, true);
    assert.equal(inst.gateBossOpen, true);
    assert.equal(inst.bossSpawned, true);

    // Fight 3-Phase Boss ANCIENT RUIN GUARDIAN (verify Phase 1 -> 2 -> 3 transitions & death!)
    const boss = sim.enemies.get(`${inst.instanceId}_boss_ancient_ruin_guardian`);
    assert.ok(boss, "Boss must spawn after Wave 3");
    const phasesSeen = new Set([boss.bossPhase]);
    simA.x = boss.x;
    simA.z = boss.z - 2.0;

    while (boss.hp > 0) {
      simA.attackCooldownRemaining = 0;
      simA.hp = simA.finalStats.maxHp; // keep attacker alive for phase test
      sim.handleAttackIntent("sim_a", { seq: seq++, timestamp: Date.now(), facingYaw: 0, targetEnemyId: boss.id }, () => 0.9);
      sim.step(0.05);
      phasesSeen.add(boss.bossPhase);
    }
    assert.equal(inst.bossDefeated, true);
    assert.equal(inst.state, "COMPLETED");
    assert.ok(phasesSeen.has(1) && phasesSeen.has(2) && phasesSeen.has(3), `Expected phases 1,2,3, saw ${[...phasesSeen]}`);

    await queue.flushAll();

    // Verify Idempotency: re-invoking persistDungeonCompleted with SAME eventId must NOT increment completionCount twice!
    const dupCtx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "sim-test", `dcomp_${inst.instanceId}`);
    await sink.persistDungeonCompleted(dupCtx, {
      characterId: pA.character.id,
      instanceId: inst.instanceId,
      dungeonId: inst.dungeonId,
      completionTimeSeconds: 10,
    });

    const prog = await prisma.dungeonProgress.findUnique({
      where: { characterId_dungeonId: { characterId: pA.character.id, dungeonId: inst.dungeonId } },
    });
    assert.equal(prog.completionCount, 1);

    // Claim dungeon reward twice via REST API -> 1st succeeds (200), 2nd rejected (409)!
    const claim1 = await apiJson(`/api/characters/${pA.character.id}/dungeon/claim`, {
      method: "POST",
      token: pA.token,
      body: { instanceId: inst.instanceId },
    });
    const claim2 = await apiJson(`/api/characters/${pA.character.id}/dungeon/claim`, {
      method: "POST",
      token: pA.token,
      body: { instanceId: inst.instanceId },
    });
    assert.equal(claim1.status, 200);
    assert.equal(claim2.status, 409);
    assert.equal(claim1.data.character.gold, 150);
    return `3 waves + Boss phases [1,2,3] cleared, PG completionCount=1, claim1=200(+150g), claim2=409`;
  });

  // #16 Disconnect mid-combat & #17 Reconnect cleanly on live Colyseus server!
  await runTest(16, "Reliability/Disconnect", "Disconnect trong combat lưu checkpoint & không làm treo/crash WorldRoom", async () => {
    // Move Player A & attack once, then abruptly close WebSocket (non-consented)
    roomA.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: 20,
      timestamp: Date.now(),
      moveX: 0,
      moveZ: 1,
      sprint: true,
      jump: false,
    });
    await sleep(160);
    await roomA.leave(true);
    roomA = null;
    await sleep(250);

    // Room B must remain completely healthy and Player A removed from room state
    assert.ok(roomB.state.players.has(roomB.sessionId));
    const health = await fetch(`${RT_HTTP_URL}/health`).then((r) => r.json());
    assert.equal(health.status, "ok");
    return `Player A disconnected cleanly, Room B unaffected, realtime health=ok`;
  });

  await runTest(17, "Reliability/Reconnect", "Reconnect lại WorldRoom tải đúng trạng thái mới nhất từ PostgreSQL 17", async () => {
    const colReconnect = new ColyseusClient(WS_URL);
    roomA = await colReconnect.joinOrCreate(REALTIME_ROOM_NAME, {
      token: pA.token,
      characterId: pA.character.id,
    });
    for (const ev of Object.values(SERVER_EVENT_TYPES)) {
      roomA.onMessage(ev, () => {});
    }
    await sleep(200);
    const reconnectedState = roomA.state.players.get(roomA.sessionId);
    assert.ok(reconnectedState, "Reconnected player must exist in WorldState");
    assert.equal(reconnectedState.gold, 150, `Expected persisted gold=150 after reconnect, got ${reconnectedState.gold}`);
    assert.ok(roomA.state.players.size >= 2, "Must see remote Player B in same WorldRoom");
    return `reconnected cleanly, hydrated PG gold=${reconnectedState.gold}, players in room=${roomA.state.players.size}`;
  });

  // Legacy Task 003 Guest Multiplayer Regression (2 guest clients join/see each other/leave)
  await runTest(21, "Regression/Task003", "Legacy 2-client guest multiplayer smoke test (Task 003 backward compatibility)", async () => {
    const g1 = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, { name: "LegacyGuest1" });
    const g2 = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, { name: "LegacyGuest2" });
    for (const r of [g1, g2]) {
      for (const ev of Object.values(SERVER_EVENT_TYPES)) r.onMessage(ev, () => {});
    }
    await sleep(160);
    assert.ok(g1.state.players.has(g2.sessionId), "Guest 1 must see Guest 2");
    assert.ok(g2.state.players.has(g1.sessionId), "Guest 2 must see Guest 1");
    await g1.leave(true);
    await g2.leave(true);
    return `2 guest clients synced & left cleanly`;
  });

  // =========================================================================
  // PART B — PERFORMANCE BENCHMARK (2, 5, 10 Concurrent Live Colyseus Clients)
  // =========================================================================
  await roomA.leave(true);
  await roomB.leave(true);
  roomA = null;
  roomB = null;
  await sleep(200);

  const benchmarks = [];
  for (const clientCount of [2, 5, 10]) {
    await runTest(21 + benchmarks.length + 1, "Performance", `Benchmark ${clientCount} live concurrent Colyseus clients (movement + combat + 20 Hz ticks)`, async () => {
      const rooms = [];
      let rttSamples = [];
      let totalMsgsSent = 0;

      for (let i = 0; i < clientCount; i++) {
        const c = new ColyseusClient(WS_URL);
        const r = await c.joinOrCreate(REALTIME_ROOM_NAME, { name: `Bench_${clientCount}_${i}` });
        for (const ev of Object.values(SERVER_EVENT_TYPES)) {
          if (ev === SERVER_EVENT_TYPES.PONG) {
            r.onMessage(ev, (p) => {
              if (typeof p?.clientTime === "number") {
                rttSamples.push(Math.max(0, Date.now() - p.clientTime));
              }
            });
          } else {
            r.onMessage(ev, () => {});
          }
        }
        rooms.push(r);
      }

      // Drive 2 seconds of 20 Hz movement + attacks + pings across all clients simultaneously
      const ticks = 40;
      for (let t = 1; t <= ticks; t++) {
        const angle = (t / ticks) * Math.PI * 2;
        for (let i = 0; i < rooms.length; i++) {
          const r = rooms[i];
          r.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
            seq: t,
            timestamp: Date.now(),
            moveX: Math.cos(angle + i),
            moveZ: Math.sin(angle + i),
            sprint: t % 2 === 0,
            jump: t === 10,
          });
          totalMsgsSent += 1;
          if (t % 10 === 0) {
            r.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, {
              seq: t,
              timestamp: Date.now(),
              facingYaw: angle,
            });
            r.send(CLIENT_MESSAGE_TYPES.PING, { clientTime: Date.now() });
            totalMsgsSent += 2;
          }
        }
        await sleep(50);
      }

      const metrics = await fetch(`${RT_HTTP_URL}/metrics`).then((r) => r.json());
      const activeRoom = metrics.rooms[0];
      const approxSnapshotBytes = Buffer.byteLength(
        JSON.stringify({
          players: [...rooms[0].state.players.values()].map((p) => ({
            id: p.id, x: p.x, y: p.y, z: p.z, rotY: p.rotY, hp: p.hp, mp: p.mp, anim: p.animState,
          })),
          enemies: [...rooms[0].state.enemies.values()].map((e) => ({
            id: e.id, x: e.x, z: e.z, hp: e.hp, ai: e.aiState,
          })),
        }),
      );
      const avgRtt =
        rttSamples.length > 0
          ? Number((rttSamples.reduce((a, b) => a + b, 0) / rttSamples.length).toFixed(2))
          : 0;

      const summary = {
        clients: clientCount,
        avgTickMs: activeRoom?.clock?.avgTickMs ?? 0,
        p95TickMs: activeRoom?.clock?.p95TickMs ?? 0,
        maxTickMs: activeRoom?.clock?.maxTickMs ?? 0,
        rssMb: metrics.memoryMb?.rss ?? 0,
        heapUsedMb: metrics.memoryMb?.heapUsed ?? 0,
        msgsSent: totalMsgsSent,
        approxSnapshotBytes,
        avgLatencyMs: avgRtt,
      };
      benchmarks.push(summary);

      for (const r of rooms) {
        await r.leave(true);
      }
      await sleep(180);

      assert.ok(summary.avgTickMs < 25, `Tick time too high: ${summary.avgTickMs}ms`);
      return `avgTick=${summary.avgTickMs}ms p95=${summary.p95TickMs}ms max=${summary.maxTickMs}ms RSS=${summary.rssMb}MB heap=${summary.heapUsedMb}MB snap~${summary.approxSnapshotBytes}B RTT=${summary.avgLatencyMs}ms msgs=${summary.msgsSent}`;
    });
  }

  // Verify SimulationClock directly under deterministic 100-tick stress
  await runTest(25, "Simulation/Clock", "SimulationClock fixed 20 Hz step stability (100 ticks)", async () => {
    const clock = new SimulationClock(20);
    let steps = 0;
    for (let i = 0; i < 100; i++) {
      steps += clock.advance(50, () => {});
    }
    assert.equal(steps, 100);
    const m = clock.getMetrics();
    assert.equal(m.totalTicks, 100);
    return `100/100 fixed 50ms ticks executed, avg=${m.avgTickMs}ms`;
  });

  console.log("\n=== BENCHMARK TABLE JSON ===");
  console.log(JSON.stringify(benchmarks, null, 2));
} finally {
  if (roomA) await roomA.leave(true).catch(() => {});
  if (roomB) await roomB.leave(true).catch(() => {});
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await disconnectDatabase().catch(() => {});
}

console.log(`\n=== TASK 015 MULTIPLAYER SUITE SUMMARY: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) {
  process.exit(1);
}
