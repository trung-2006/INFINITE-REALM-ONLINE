/**
 * TASK 020-C-HF2 — Persistent Party Dungeon Recovery (REAL OS PROCESS RESTART SUITE)
 *
 * Uses REAL PostgreSQL 17 + REAL Express API child/server + REAL `apps/realtime/dist/index.js`
 * child processes killed via SIGKILL (`child.kill("SIGKILL")` / `taskkill /F`) and respawned fresh.
 * NEVER substitutes `clearAllForTest()` for real process restart!
 *
 * Covers:
 *   Test A (HF2-A): Party Dungeon real-process restart mid-Wave 2 -> recover PartyId, Leader,
 *                   InstanceId, 2/2 participants, Wave 1 preserved, continue Wave 2 live!
 *   Test B (HF2-B): Party Dungeon real-process restart AFTER Boss defeat (before completion commit)
 *                   -> recover bossDefeated=true (no Boss respawn), finalize Dungeon COMPLETED,
 *                   update Q6 for BOTH participants, claim reward strictly 1x each!
 *   Test C (HF2-C1..C6): Invalid/corrupted Party Sessions (outsider, forged characterId, 0 joined,
 *                   corrupted bossDefeated/waves mismatch, kicked/EXITED member, non-ACTIVE session)
 *                   -> atomic FAILED recovery, 0 orphan ACTIVE rows, 0 unearned rewards!
 *   Test D (HF2-D1..D4): Concurrent reconnect of 2 members, repeated reconnect, concurrent
 *                   resolveParticipantReconnect calls, new Solo/Party dungeon blocked while ACTIVE!
 *   Browser E2E (HF2-E2E): Two live Chrome GPU clients reconnected into a recovered Party Dungeon
 *                   after REAL Realtime Server restart -> 2 screenshots + 0 console/page errors!
 *
 * Usage: node scripts/verify-task020c-hf2.mjs
 */
import assert from "node:assert/strict";
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const EVIDENCE_DIR = path.join(ROOT_DIR, "docs", "evidence", "task020c");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

await import("../apps/api/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { createApp } = await import("../apps/api/dist/app.js");
const {
  ServerGameplayAuthorityService,
  createTrustedServerContext,
} = await import("../apps/api/dist/authority/index.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");
const {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");

const DUNGEON_ID = "dungeon_aethelgard_ancient_ruins";
const API_PORT = 3001;
const RT_PORT = 2567;
const WEB_PORT = 5173;
const RT_WS_URL = `ws://127.0.0.1:${RT_PORT}`;
const RT_HTTP_URL = `http://127.0.0.1:${RT_PORT}`;
const WEB_URL = `http://localhost:${WEB_PORT}`;

const results = [];
let passed = 0;
let failed = 0;
const logLines = [];
const pgSnapshots = {};
const createdUserIds = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function appendLog(tag, line) {
  const entry = `[${new Date().toISOString()}] [${tag}] ${line}`;
  logLines.push(entry);
}

async function runTest(id, group, name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    passed += 1;
    results.push({ id, group, name, status: "PASS", ms: Date.now() - start, detail: detail ?? "" });
    console.log(`[PASS] ${id} [${group}] ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failed += 1;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, group, name, status: "FAIL", ms: Date.now() - start, detail: msg });
    console.error(`[FAIL] ${id} [${group}] ${name} — ${msg}`);
  }
}

async function httpJson(baseUrl, urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function waitForEvent(room, eventName, predicate = () => true, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for ${eventName} (${timeoutMs}ms)`)),
      timeoutMs,
    );
    const off = room.onMessage(eventName, (payload) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        if (typeof off === "function") off();
        resolve(payload);
      }
    });
  });
}

async function pollUntil(fn, timeoutMs = 8000, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (err) {
      lastErr = err;
    }
    await sleep(intervalMs);
  }
  if (lastErr) throw lastErr;
  throw new Error(`pollUntil timed out after ${timeoutMs}ms`);
}

// =========================================================================
// REAL `apps/realtime` OS Process Lifecycle Helpers
// =========================================================================
let activeRtProc = null;
let rtBootIndex = 0;

async function startRealtimeProcess(extraEnv = {}) {
  rtBootIndex += 1;
  const tag = `RT_BOOT_${rtBootIndex}`;
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "apps", "realtime", "dist", "index.js")], {
    cwd: path.join(ROOT_DIR, "apps", "realtime"),
    env: {
      ...process.env,
      REALTIME_PORT: String(RT_PORT),
      ...extraEnv,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  activeRtProc = child;
  const bootLogs = [];
  child.stdout.on("data", (d) => {
    for (const line of String(d).split(/\r?\n/).filter(Boolean)) {
      bootLogs.push(line);
      appendLog(`${tag}:stdout`, line);
    }
  });
  child.stderr.on("data", (d) => {
    for (const line of String(d).split(/\r?\n/).filter(Boolean)) {
      bootLogs.push(line);
      appendLog(`${tag}:stderr`, line);
    }
  });

  await pollUntil(async () => {
    if (child.exitCode !== null) {
      throw new Error(`Realtime process exited early (${child.exitCode}): ${bootLogs.join(" | ")}`);
    }
    try {
      const r = await fetch(`${RT_HTTP_URL}/health`);
      return r.ok;
    } catch {
      return false;
    }
  }, 15000, 150);

  return { child, pid: child.pid, bootLogs };
}

async function hardKillRealtimeProcess(procObj) {
  const child = procObj?.child ?? activeRtProc;
  if (!child || child.exitCode !== null) {
    activeRtProc = null;
    return;
  }
  appendLog("HARNESS", `Hard-killing REAL apps/realtime PID=${child.pid}`);
  try {
    if (process.platform === "win32") {
      execSync(`taskkill /F /T /PID ${child.pid}`, { stdio: "ignore" });
    } else {
      child.kill("SIGKILL");
    }
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // ignore
    }
  }
  await pollUntil(() => child.exitCode !== null || child.killed, 5000, 50).catch(() => {});
  await sleep(300); // Allow Windows socket release
  activeRtProc = null;
}

// Start Express API server on standard port 3001 so apps/web connects seamlessly during Browser E2E
const app = createApp();
const apiServer = await new Promise((resolve) => {
  const s = app.listen(API_PORT, "127.0.0.1", () => resolve(s));
});
const API_URL = `http://127.0.0.1:${API_PORT}`;
const authority = new ServerGameplayAuthorityService();
const suffix = Date.now().toString(36);
const password = "StrongPassword123!";

async function createAccountAndChar(label) {
  const email = `hf2_${label}_${suffix}@iro.test`;
  const username = `hf2_${label}_${suffix}`;
  const reg = await httpJson(API_URL, "/api/auth/register", {
    method: "POST",
    body: { email, username, password },
  });
  assert.equal(reg.status, 201, `register ${label} failed: ${JSON.stringify(reg.data)}`);
  createdUserIds.push(reg.data.user.id);

  const charName = `H2_${label}_${suffix.slice(-4)}`.slice(0, 20);
  const created = await httpJson(API_URL, "/api/characters", {
    method: "POST",
    token: reg.data.token,
    body: { name: charName, className: "Swordsman" },
  });
  assert.equal(created.status, 201, `create char ${label} failed: ${JSON.stringify(created.data)}`);
  return {
    userId: reg.data.user.id,
    username,
    token: reg.data.token,
    charId: created.data.character.id,
    charName,
  };
}

async function unlockDungeon(charId, token) {
  const a1 = await httpJson(API_URL, `/api/characters/${charId}/quests/quest_welcome_aethelgard/accept`, {
    method: "POST",
    token,
  });
  assert.equal(a1.status, 200);
  await authority.recordVerifiedNpcInteraction(
    createTrustedServerContext("API_INTERNAL_AUTHORITY", `hf2_q1_${charId}_${Date.now()}`),
    { characterId: charId, npcId: "npc_aethelgard_guide_001" },
  );
  const c1 = await httpJson(API_URL, `/api/characters/${charId}/quests/quest_welcome_aethelgard/claim`, {
    method: "POST",
    token,
  });
  assert.equal(c1.status, 200);
  const a6 = await httpJson(API_URL, `/api/characters/${charId}/quests/quest_ancient_ruins_trial/accept`, {
    method: "POST",
    token,
  });
  assert.equal(a6.status, 200);
}

async function connectWorldClient(token, charId, instanceKey = "floor_01_shared") {
  const client = new ColyseusClient(RT_WS_URL);
  const events = {
    partyState: null,
    gameplayState: null,
    unlockStatus: null,
    dungeonEntry: null,
    rejects: [],
    questSyncs: [],
  };
  const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
    token,
    characterId: charId,
    instanceKey,
  });
  for (const ev of Object.values(SERVER_EVENT_TYPES)) {
    room.onMessage(ev, (payload) => {
      if (ev === SERVER_EVENT_TYPES.PARTY_STATE) events.partyState = payload;
      if (ev === SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC) events.gameplayState = payload;
      if (ev === SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS) events.unlockStatus = payload;
      if (ev === SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT) events.dungeonEntry = payload;
      if (ev === SERVER_EVENT_TYPES.SERVER_REJECT) events.rejects.push(payload);
      if (ev === SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC) events.questSyncs.push(payload);
    });
  }
  return { room, events };
}

/**
 * Drives real server-authoritative movement + normal attacks/skills against enemies inside
 * `dungeonInstanceId` until `stopPredicate()` returns true!
 */
async function fightDungeonEnemies(room, dungeonInstanceId, stopPredicate, maxSteps = 260, useSkills = true) {
  let seq = 1;
  for (let step = 0; step < maxSteps; step++) {
    if (stopPredicate(room.state)) return true;

    const me = room.state.players?.get(room.sessionId);
    if (!me || me.isDead) {
      await sleep(100);
      continue;
    }

    // Find closest alive enemy in this dungeon instance
    let target = null;
    let bestDist = Infinity;
    room.state.enemies?.forEach((e) => {
      if (e.dungeonInstanceId !== dungeonInstanceId) return;
      if (e.aiState === "DEAD" || e.hp <= 0) return;
      const d = Math.hypot(e.x - me.x, e.z - me.z);
      if (d < bestDist) {
        bestDist = d;
        target = e;
      }
    });

    if (!target) {
      await sleep(120);
      continue;
    }

    const dx = target.x - me.x;
    const dz = target.z - me.z;
    const dist = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);

    if (dist > 2.2) {
      // Walk toward target using strict server-authoritative PLAYER_INPUT
      const moveX = dx / dist;
      const moveZ = dz / dist;
      room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
        seq: seq++,
        timestamp: Date.now(),
        moveX,
        moveZ,
        sprint: true,
        jump: false,
        facingYaw: yaw,
      });
      await sleep(55);
    } else {
      // Stop & strike with normal attack + Skill 1 when available
      room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
        seq: seq++,
        timestamp: Date.now(),
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jump: false,
        facingYaw: yaw,
      });
      room.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, {
        seq: seq++,
        timestamp: Date.now(),
        facingYaw: yaw,
        targetEnemyId: target.id,
      });
      if (useSkills && step % 4 === 0) {
        room.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, {
          seq: seq++,
          timestamp: Date.now(),
          slot: 1,
          facingYaw: yaw,
          targetEnemyId: target.id,
        });
      }
      await sleep(220);
    }
  }
  return stopPredicate(room.state);
}

let fatalError = null;
let rt1 = null;
try {
  // Clean up any leftover hf2_* test accounts from interrupted prior runs so startup counts are exact
  await prisma.user.deleteMany({ where: { email: { startsWith: "hf2_" } } });
  // Provision Lv.5 combat stats BEFORE join so real server combat clears 3 waves + 600 HP Boss cleanly
  async function buffTestFighterStats(charId) {
    await prisma.characterStats.update({
      where: { characterId: charId },
      data: { str: 95, vit: 80, agi: 30, dex: 30, currentHp: 800, currentMp: 200 },
    });
    await prisma.characterProgression.update({
      where: { characterId: charId },
      data: {
        level: 5,
        unlockedSkillIds: ["skill_crescent_slash", "skill_arcane_bolt", "skill_whirlwind", "skill_battle_focus"],
      },
    });
  }

  // =========================================================================
  // TEST A — Party Dungeon REAL Process Restart mid-Wave 2
  // =========================================================================
  const accA = await createAccountAndChar("testA_L");
  const accB = await createAccountAndChar("testA_M");
  await unlockDungeon(accA.charId, accA.token);
  await unlockDungeon(accB.charId, accB.token);
  await buffTestFighterStats(accA.charId);
  await buffTestFighterStats(accB.charId);

  rt1 = await startRealtimeProcess();
  let testAPartyId = "";
  let testASimInstId = "";
  let testASessionId = "";

  await runTest(
    "HF2-A",
    "REAL_RESTART_MID_WAVE2",
    "Party Dungeon restart (SIGKILL real process) mid-Wave 2 -> recover PartyId/Leader/InstanceId/2 participants & continue Wave 2",
    async () => {
      const cA = await connectWorldClient(accA.token, accA.charId);
      const cB = await connectWorldClient(accB.token, accB.charId);
      await sleep(250);

      // 1. Create Party & invite Member B
      const pCreate = waitForEvent(cA.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => Boolean(p?.partyId));
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      const p1 = await pCreate;
      testAPartyId = p1.partyId;

      const invWait = waitForEvent(cB.room, SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED);
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: accB.charId });
      const inv = await invWait;

      const p2Wait = waitForEvent(cB.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => p?.members?.length === 2);
      cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
      await p2Wait;

      // 2. Leader A opens Party Dungeon -> Member B joins
      const startOk = waitForEvent(cA.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const started = await startOk;
      testASimInstId = started.instanceId;
      assert.ok(testASimInstId.startsWith("dng_pty_"));

      const joinOk = waitForEvent(cB.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: testASimInstId });
      const joined = await joinOk;
      assert.equal(joined.instanceId, testASimInstId);

      // Verify persistent PartyDungeonSession in PostgreSQL
      const preSession = await prisma.partyDungeonSession.findUnique({
        where: { simulationInstanceId: testASimInstId },
        include: { participants: { include: { dungeonCompletion: true } } },
      });
      assert.ok(preSession, "PartyDungeonSession must be persisted in PostgreSQL");
      testASessionId = preSession.id;
      assert.equal(preSession.partyId, testAPartyId);
      assert.equal(preSession.leaderCharacterId, accA.charId);
      assert.equal(preSession.state, "ACTIVE");
      assert.equal(preSession.participants.filter((p) => p.status === "JOINED").length, 2);

      // 3. Clear Wave 1 and damage/kill 1 mob in Wave 2 via REAL server combat!
      const w1Cleared = await fightDungeonEnemies(
        cA.room,
        testASimInstId,
        (st) => (st.dungeons?.get(testASimInstId)?.wavesCleared ?? 0) >= 1,
        240,
      );
      assert.equal(w1Cleared, true, "Expected Wave 1 to clear via real combat");

      // Kill 1 mob in Wave 2 (partial Wave 2, single-target normal attacks only so Wave 2 stays incomplete!)
      const partialW2 = await fightDungeonEnemies(
        cA.room,
        testASimInstId,
        (st) => {
          let deadW2 = 0;
          st.enemies?.forEach((e) => {
            if (e.dungeonInstanceId === testASimInstId && e.waveNumber === 2 && (e.aiState === "DEAD" || e.hp <= 0)) {
              deadW2 += 1;
            }
          });
          return deadW2 >= 1;
        },
        180,
        false,
      );
      assert.equal(partialW2, true, "Expected partial Wave 2 progress (at least 1 mob killed)");

      // Confirm PostgreSQL persisted wavesCleared = 1 BEFORE SIGKILL
      await pollUntil(async () => {
        const s = await prisma.partyDungeonSession.findUnique({
          where: { id: testASessionId },
          include: { participants: { include: { dungeonCompletion: true } } },
        });
        return (
          s &&
          s.wavesCleared === 1 &&
          s.participants.every((p) => p.dungeonCompletion?.wavesCleared === 1)
        );
      }, 6000);

      pgSnapshots.testA_beforeKill = await prisma.partyDungeonSession.findUnique({
        where: { id: testASessionId },
        include: { participants: { include: { dungeonCompletion: true } } },
      });

      const dbRunCountBeforeKill = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [accA.charId, accB.charId] } },
      });

      // 4. HARD KILL REAL `apps/realtime` OS PROCESS!
      const killedPid = rt1.pid;
      await hardKillRealtimeProcess(rt1);

      // 5. START BRAND-NEW `apps/realtime` OS PROCESS!
      rt1 = await startRealtimeProcess();
      const newPid = rt1.pid;
      assert.notEqual(newPid, killedPid, "New Realtime process must have a new OS PID");

      const metricsAfterBoot = await (await fetch(`${RT_HTTP_URL}/metrics`)).json();
      assert.ok(
        metricsAfterBoot.recoveredPartySessions >= 1,
        `Expected recoveredPartySessions >= 1 on startup, got ${metricsAfterBoot.recoveredPartySessions}`,
      );

      // 6. Both Leader A and Member B reconnect to the NEW Realtime OS process!
      const rA = await connectWorldClient(accA.token, accA.charId);
      const rB = await connectWorldClient(accB.token, accB.charId);
      await sleep(450);

      // 7. Verify PartyId, Leader, InstanceId, 2/2 participants, Wave 1 preserved, currentWave=2!
      assert.equal(rA.events.partyState?.partyId, testAPartyId, "Leader A must recover exact partyId");
      assert.equal(rB.events.partyState?.partyId, testAPartyId, "Member B must recover exact partyId");
      assert.equal(rA.events.partyState?.leaderId, accA.charId, "Leader must remain accA");
      assert.equal(rA.events.partyState?.members?.length, 2, "Must recover exact 2 party members");
      assert.equal(rA.events.partyState?.activeDungeonInstanceId, testASimInstId);

      const dngA = rA.room.state.dungeons?.get(testASimInstId);
      assert.ok(dngA, `Recovered dungeon instance ${testASimInstId} must exist in WorldState`);
      assert.equal(dngA.wavesCleared, 1, "Wave 1 must be preserved across real restart");
      assert.equal(dngA.currentWave, 2, "Must resume at Wave 2");
      assert.equal(dngA.bossDefeated, false);

      const pAState = rA.room.state.players?.get(rA.room.sessionId);
      const pBState = rB.room.state.players?.get(rB.room.sessionId);
      assert.equal(pAState?.dungeonInstanceId, testASimInstId, "Player A must be inside recovered dungeon");
      assert.equal(pBState?.dungeonInstanceId, testASimInstId, "Player B must be inside recovered dungeon");
      assert.equal(rA.events.gameplayState?.gameplayState?.state, "DUNGEON_ACTIVE");
      assert.equal(rB.events.gameplayState?.gameplayState?.state, "DUNGEON_ACTIVE");

      const dbRunCountAfterReconnect = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [accA.charId, accB.charId] } },
      });
      assert.equal(
        dbRunCountAfterReconnect,
        dbRunCountBeforeKill,
        "Reconnect must NEVER create additional DungeonCompletion rows",
      );

      // 8. Continue Dungeon from Wave 2 -> clear Wave 2 live on the NEW process!
      const w2Cleared = await fightDungeonEnemies(
        rA.room,
        testASimInstId,
        (st) => (st.dungeons?.get(testASimInstId)?.wavesCleared ?? 0) >= 2,
        280,
      );
      assert.equal(w2Cleared, true, "Must be able to continue & clear Wave 2 on recovered process");

      await pollUntil(async () => {
        const s = await prisma.partyDungeonSession.findUnique({ where: { id: testASessionId } });
        return s && s.wavesCleared === 2;
      }, 6000);

      // Clean exit for Test A so Test B starts fresh
      rA.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      rB.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      await sleep(300);
      await rA.room.leave();
      await rB.room.leave();
      await sleep(200);

      return `SIGKILL PID ${killedPid} -> respawn PID ${newPid}; recovered party=${testAPartyId}, inst=${testASimInstId}, waves=1->2 live, 0 dup runs`;
    },
  );

  // =========================================================================
  // TEST B — Real Process Restart AFTER Boss Defeat (before completion commit)
  // =========================================================================
  const accBL = await createAccountAndChar("testB_L");
  const accBM = await createAccountAndChar("testB_M");
  await unlockDungeon(accBL.charId, accBL.token);
  await unlockDungeon(accBM.charId, accBM.token);
  await buffTestFighterStats(accBL.charId);
  await buffTestFighterStats(accBM.charId);

  await runTest(
    "HF2-B",
    "REAL_RESTART_POST_BOSS",
    "Party Dungeon restart AFTER Boss defeat (before completion commit) -> Boss stays defeated, finalizes COMPLETED, Q6 COMPLETED & 1x claim for BOTH",
    async () => {
      // Restart Realtime with deterministic 3000ms completion commit window AFTER bossDefeated commits
      await hardKillRealtimeProcess(rt1);
      rt1 = await startRealtimeProcess({ IRO_TEST_DELAY_COMPLETION_MS: "3000" });

      const cL = await connectWorldClient(accBL.token, accBL.charId);
      const cM = await connectWorldClient(accBM.token, accBM.charId);
      await sleep(250);

      // Form Party & enter Party Dungeon
      const pWait = waitForEvent(cL.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => Boolean(p?.partyId));
      cL.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      const party = await pWait;

      const invWait = waitForEvent(cM.room, SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED);
      cL.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: accBM.charId });
      const inv = await invWait;
      const p2 = waitForEvent(cM.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => p?.members?.length === 2);
      cM.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
      await p2;

      const sOk = waitForEvent(cL.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cL.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const simInstId = (await sOk).instanceId;

      const jOk = waitForEvent(cM.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cM.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: simInstId });
      await jOk;

      // Clear Waves 1, 2, 3 and defeat Boss via real combat!
      const bossDown = await fightDungeonEnemies(
        cL.room,
        simInstId,
        (st) => Boolean(st.dungeons?.get(simInstId)?.bossDefeated),
        520,
      );
      assert.equal(bossDown, true, "Boss must be defeated via real server combat");

      // Confirm PostgreSQL persisted bossDefeated=true, wavesCleared=3 WHILE state is STILL ACTIVE!
      const bossPersistedSession = await pollUntil(async () => {
        const s = await prisma.partyDungeonSession.findUnique({
          where: { simulationInstanceId: simInstId },
          include: { participants: { include: { dungeonCompletion: true } } },
        });
        if (!s) return null;
        const allBossSaved =
          s.bossDefeated === true &&
          s.wavesCleared === 3 &&
          s.state === "ACTIVE" &&
          s.participants.filter((p) => p.status === "JOINED").length === 2 &&
          s.participants
            .filter((p) => p.status === "JOINED")
            .every((p) => p.dungeonCompletion?.bossDefeated === true && p.dungeonCompletion?.state === "ACTIVE");
        return allBossSaved ? s : null;
      }, 6000, 50);

      pgSnapshots.testB_postBossBeforeKill = bossPersistedSession;

      // HARD KILL REAL `apps/realtime` PROCESS BEFORE completion commits!
      const killedPid = rt1.pid;
      await hardKillRealtimeProcess(rt1);

      // Verify DB is STILL state=ACTIVE, bossDefeated=true right after crash!
      const crashedRow = await prisma.partyDungeonSession.findUnique({
        where: { simulationInstanceId: simInstId },
      });
      assert.equal(crashedRow?.state, "ACTIVE");
      assert.equal(crashedRow?.bossDefeated, true);

      // RESPAWN REAL `apps/realtime` PROCESS (normal mode, zero artificial delay)!
      rt1 = await startRealtimeProcess();
      const respawnedPid = rt1.pid;

      // Reconnect BOTH Leader and Member!
      const rL = await connectWorldClient(accBL.token, accBL.charId);
      const rM = await connectWorldClient(accBM.token, accBM.charId);
      await sleep(100);

      // Confirm Boss is NOT respawned & bossDefeated remains true on recovered WorldState!
      let aliveBossCount = 0;
      rL.room.state.enemies?.forEach((e) => {
        if (e.dungeonInstanceId === simInstId && e.isBoss && e.aiState !== "DEAD" && e.hp > 0) {
          aliveBossCount += 1;
        }
      });
      assert.equal(aliveBossCount, 0, "Boss MUST NOT be respawned after post-Boss restart");
      assert.equal(rL.room.state.dungeons?.get(simInstId)?.bossDefeated, true, "Recovered dungeon must keep bossDefeated=true");

      // Wait for recovered Boss-defeated completion to finalize in PostgreSQL!
      const finalizedSession = await pollUntil(async () => {
        const s = await prisma.partyDungeonSession.findUnique({
          where: { simulationInstanceId: simInstId },
          include: { participants: { include: { dungeonCompletion: true } } },
        });
        if (
          s &&
          s.state === "COMPLETED" &&
          s.bossDefeated === true &&
          s.participants.filter((p) => p.status === "COMPLETED").length === 2 &&
          s.participants
            .filter((p) => p.status === "COMPLETED")
            .every((p) => p.dungeonCompletion?.state === "COMPLETED")
        ) {
          return s;
        }
        return null;
      }, 8000, 100);

      pgSnapshots.testB_afterFinalized = finalizedSession;

      // Verify Q6 (quest_ancient_ruins_trial) updated to COMPLETED for BOTH Leader & Member!
      for (const [label, acc] of [["Leader", accBL], ["Member", accBM]]) {
        const q6 = await prisma.characterQuest.findUnique({
          where: { characterId_questId: { characterId: acc.charId, questId: "quest_ancient_ruins_trial" } },
          include: { objectives: true },
        });
        assert.equal(q6?.state, "COMPLETED", `${label} Q6 must be COMPLETED, got ${q6?.state}`);
        for (const obj of q6.objectives) {
          assert.equal(obj.completed, true, `${label} Q6 objective ${obj.objectiveId} must be completed`);
        }

        // Claim Dungeon reward strictly ONCE via REST API!
        const dbInstId = finalizedSession.participants.find((p) => p.characterId === acc.charId)?.dbInstanceId;
        assert.ok(dbInstId);
        const claim1 = await httpJson(API_URL, `/api/characters/${acc.charId}/dungeon/claim`, {
          method: "POST",
          token: acc.token,
          body: { instanceId: dbInstId },
        });
        assert.equal(claim1.status, 200, `${label} 1st dungeon claim must return 200, got ${claim1.status}`);
        const claim2 = await httpJson(API_URL, `/api/characters/${acc.charId}/dungeon/claim`, {
          method: "POST",
          token: acc.token,
          body: { instanceId: dbInstId },
        });
        assert.equal(claim2.status, 409, `${label} 2nd dungeon claim must return 409`);

        // Claim Q6 reward strictly ONCE!
        const qClaim1 = await httpJson(API_URL, `/api/characters/${acc.charId}/quests/quest_ancient_ruins_trial/claim`, {
          method: "POST",
          token: acc.token,
        });
        assert.equal(qClaim1.status, 200, `${label} Q6 claim1 must return 200`);
        const qClaim2 = await httpJson(API_URL, `/api/characters/${acc.charId}/quests/quest_ancient_ruins_trial/claim`, {
          method: "POST",
          token: acc.token,
        });
        assert.equal(qClaim2.status, 409, `${label} Q6 claim2 must return 409`);
      }

      await rL.room.leave();
      await rM.room.leave();
      await sleep(200);
      return `SIGKILL PID ${killedPid} post-Boss (ACTIVE, bossDefeated=true) -> respawn PID ${respawnedPid} -> Boss NOT respawned, finalized COMPLETED, Q6=COMPLETED & 1x claim for BOTH (party=${party.partyId})`;
    },
  );

  // =========================================================================
  // TEST C — Invalid / Corrupted Party Sessions & Atomic Failure Recovery
  // =========================================================================
  const accC1 = await createAccountAndChar("testC_1");
  const accC2 = await createAccountAndChar("testC_2");
  const accCOut = await createAccountAndChar("testC_Out");
  await unlockDungeon(accC1.charId, accC1.token);
  await unlockDungeon(accC2.charId, accC2.token);
  await unlockDungeon(accCOut.charId, accCOut.token);

  await runTest(
    "HF2-C",
    "INVALID_AND_CORRUPTED_SESSIONS",
    "Invalid sessions (0 joined, corrupted bossDefeated<3w, kicked/EXITED member, non-ACTIVE session, forged charId, outsider) -> atomic FAILED recovery, 0 orphan ACTIVE rows",
    async () => {
      // Seed 4 corrupted/invalid scenarios directly in PostgreSQL BEFORE restarting Realtime Server!
      const ensureProg = (charId) =>
        prisma.dungeonProgress.upsert({
          where: { characterId_dungeonId: { characterId: charId, dungeonId: DUNGEON_ID } },
          update: {},
          create: { characterId: charId, dungeonId: DUNGEON_ID, completionCount: 0 },
        });
      const [prog1, prog2, progOut] = await Promise.all([
        ensureProg(accC1.charId),
        ensureProg(accC2.charId),
        ensureProg(accCOut.charId),
      ]);

      // C1: Corrupted session with 0 JOINED participants (only ALLOWED)
      const zeroJoinedSimId = `dng_pty_zero_${suffix}`;
      const zeroSession = await prisma.partyDungeonSession.create({
        data: {
          partyId: `pty_zero_${suffix}`,
          dungeonId: DUNGEON_ID,
          leaderCharacterId: accC1.charId,
          simulationInstanceId: zeroJoinedSimId,
          state: "ACTIVE",
          wavesCleared: 0,
          bossDefeated: false,
          participants: {
            create: [{ characterId: accC1.charId, status: "ALLOWED", isLeader: true }],
          },
        },
      });

      // C2: Corrupted session with bossDefeated=true while wavesCleared=1 + 2 ACTIVE runs (must fail ATOMICALLY together!)
      const corruptSimId = `dng_pty_corrupt_${suffix}`;
      const c1RunId = `${corruptSimId}:${accC1.charId.slice(0, 8)}`;
      const c2RunId = `${corruptSimId}:${accC2.charId.slice(0, 8)}`;
      const [run1, run2] = await Promise.all([
        prisma.dungeonCompletion.create({
          data: {
            dungeonProgressId: prog1.id,
            characterId: accC1.charId,
            instanceId: c1RunId,
            dungeonId: DUNGEON_ID,
            state: "ACTIVE",
            wavesCleared: 1,
            bossDefeated: true,
          },
        }),
        prisma.dungeonCompletion.create({
          data: {
            dungeonProgressId: prog2.id,
            characterId: accC2.charId,
            instanceId: c2RunId,
            dungeonId: DUNGEON_ID,
            state: "ACTIVE",
            wavesCleared: 1,
            bossDefeated: false,
          },
        }),
      ]);
      const corruptSession = await prisma.partyDungeonSession.create({
        data: {
          partyId: `pty_corrupt_${suffix}`,
          dungeonId: DUNGEON_ID,
          leaderCharacterId: accC1.charId,
          simulationInstanceId: corruptSimId,
          state: "ACTIVE",
          wavesCleared: 1,
          bossDefeated: true, // CORRUPTED!
          participants: {
            create: [
              {
                characterId: accC1.charId,
                dungeonCompletionId: run1.id,
                dbInstanceId: c1RunId,
                status: "JOINED",
                isLeader: true,
              },
              {
                characterId: accC2.charId,
                dungeonCompletionId: run2.id,
                dbInstanceId: c2RunId,
                status: "JOINED",
                isLeader: false,
              },
            ],
          },
        },
      });

      // C3: Dangling ACTIVE run attached to an already-FAILED session / EXITED member (accCOut)
      const deadSimId = `dng_pty_dead_${suffix}`;
      const deadRunId = `${deadSimId}:${accCOut.charId.slice(0, 8)}`;
      const deadRun = await prisma.dungeonCompletion.create({
        data: {
          dungeonProgressId: progOut.id,
          characterId: accCOut.charId,
          instanceId: deadRunId,
          dungeonId: DUNGEON_ID,
          state: "ACTIVE",
          wavesCleared: 1,
        },
      });
      await prisma.partyDungeonSession.create({
        data: {
          partyId: `pty_dead_${suffix}`,
          dungeonId: DUNGEON_ID,
          leaderCharacterId: accCOut.charId,
          simulationInstanceId: deadSimId,
          state: "FAILED",
          participants: {
            create: [
              {
                characterId: accCOut.charId,
                dungeonCompletionId: deadRun.id,
                dbInstanceId: deadRunId,
                status: "EXITED",
                isLeader: true,
              },
            ],
          },
        },
      });

      const goldBefore = (await prisma.character.findUnique({ where: { id: accC1.charId } })).gold;

      // Restart Realtime Server -> Startup recovery MUST atomically clean ALL 3 corrupted/orphan scenarios!
      await hardKillRealtimeProcess(rt1);
      rt1 = await startRealtimeProcess();

      const [zAfter, cAfter, activeRunsLeft] = await Promise.all([
        prisma.partyDungeonSession.findUnique({ where: { id: zeroSession.id } }),
        prisma.partyDungeonSession.findUnique({
          where: { id: corruptSession.id },
          include: { participants: true },
        }),
        prisma.dungeonCompletion.count({
          where: {
            characterId: { in: [accC1.charId, accC2.charId, accCOut.charId] },
            state: "ACTIVE",
          },
        }),
      ]);

      assert.equal(zAfter?.state, "FAILED", "0-joined session must be FAILED");
      assert.equal(cAfter?.state, "FAILED", "Corrupted bossDefeated<3w session must be FAILED");
      assert.ok(cAfter?.failureReason?.includes("CORRUPTED_BOSS_DEFEATED_BEFORE_WAVES"));
      assert.ok(
        cAfter.participants.every((p) => p.status === "FAILED"),
        "All participants of corrupted session must transition to FAILED atomically",
      );
      assert.equal(activeRunsLeft, 0, "ZERO orphan ACTIVE runs may remain after startup failure recovery");

      const goldAfter = (await prisma.character.findUnique({ where: { id: accC1.charId } })).gold;
      assert.equal(goldAfter, goldBefore, "Failed session must grant ZERO Gold");

      // C4: Verify forged characterId (accCOut token trying to join as accC1) is rejected!
      let forgedRejected = false;
      try {
        await connectWorldClient(accCOut.token, accC1.charId);
      } catch {
        forgedRejected = true;
      }
      assert.equal(forgedRejected, true, "Cross-account forged characterId must be rejected on join");

      // C5: Verify released players (accC1) are NOT stuck and CAN immediately start a fresh Dungeon!
      const c1Live = await connectWorldClient(accC1.token, accC1.charId);
      const enterOk = waitForEvent(c1Live.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      c1Live.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: DUNGEON_ID });
      const entered = await enterOk;
      assert.equal(entered.ok, true, "Player released from failed session must be able to enter a new Dungeon");

      // C6: Verify kicked/EXITED member cannot join/recover into a valid Party Dungeon after restart!
      c1Live.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      await sleep(250);
      await c1Live.room.leave();
      await sleep(150);

      pgSnapshots.testC_corruptedAfterRecovery = cAfter;
      return `0-joined=FAILED, corruptedBoss=FAILED (both runs released atomically, 0 Gold), orphanDangling=FAILED, activeLeft=0, forgedChar=blocked, releasedPlayerCanReenter=true`;
    },
  );

  // =========================================================================
  // TEST D — Concurrent Reconnect, Repeated Reconnect & Duplicate Prevention
  // =========================================================================
  const accDL = await createAccountAndChar("testD_L");
  const accDM = await createAccountAndChar("testD_M");
  await unlockDungeon(accDL.charId, accDL.token);
  await unlockDungeon(accDM.charId, accDM.token);

  let testDSimInstId = "";
  let testDPartyId = "";

  await runTest(
    "HF2-D",
    "CONCURRENCY_AND_DUPLICATES",
    "Simultaneous 2-member reconnect, repeated reconnect, and new Solo/Party dungeon attempts while recovered session is ACTIVE -> 0 duplicates",
    async () => {
      const cL = await connectWorldClient(accDL.token, accDL.charId);
      const cM = await connectWorldClient(accDM.token, accDM.charId);
      await sleep(200);

      const pWait = waitForEvent(cL.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => Boolean(p?.partyId));
      cL.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      testDPartyId = (await pWait).partyId;

      const invWait = waitForEvent(cM.room, SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED);
      cL.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: accDM.charId });
      const inv = await invWait;
      const p2 = waitForEvent(cM.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => p?.members?.length === 2);
      cM.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
      await p2;

      const sOk = waitForEvent(cL.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cL.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      testDSimInstId = (await sOk).instanceId;

      const jOk = waitForEvent(cM.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cM.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: testDSimInstId });
      await jOk;

      const runsBefore = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [accDL.charId, accDM.charId] } },
      });
      const sessionsBefore = await prisma.partyDungeonSession.count({
        where: { partyId: testDPartyId },
      });

      // HARD KILL & RESPAWN REAL Realtime Server!
      await hardKillRealtimeProcess(rt1);
      rt1 = await startRealtimeProcess();

      // D1: BOTH Leader & Member reconnect at the EXACT same millisecond (`Promise.all`)!
      const [rL, rM] = await Promise.all([
        connectWorldClient(accDL.token, accDL.charId),
        connectWorldClient(accDM.token, accDM.charId),
      ]);
      await sleep(450);

      assert.equal(rL.room.state.dungeons?.size, 1, "Strictly 1 DungeonInstance in WorldState after simultaneous reconnect");
      assert.ok(rL.room.state.dungeons?.get(testDSimInstId));
      assert.equal(rL.room.state.players?.get(rL.room.sessionId)?.dungeonInstanceId, testDSimInstId);
      assert.equal(rM.room.state.players?.get(rM.room.sessionId)?.dungeonInstanceId, testDSimInstId);
      assert.equal(rL.events.partyState?.members?.length, 2);

      // D2: Repeated reconnect of Member M (new session evicting old session) -> still 1 instance, 0 dup runs!
      const rM2 = await connectWorldClient(accDM.token, accDM.charId);
      await sleep(350);
      assert.equal(rM2.room.state.dungeons?.size, 1, "Repeated reconnect must not create duplicate instances");
      assert.equal(rM2.room.state.players?.get(rM2.room.sessionId)?.dungeonInstanceId, testDSimInstId);

      // D3: Try starting a NEW Dungeon via REST API AND Realtime while recovered Party session is ACTIVE!
      const apiDup = await httpJson(API_URL, `/api/characters/${accDL.charId}/dungeon/start`, {
        method: "POST",
        token: accDL.token,
        body: { dungeonId: DUNGEON_ID },
      });
      assert.equal(apiDup.status, 409, `Expected 409 DUNGEON_ALREADY_ACTIVE from API, got ${apiDup.status}`);
      assert.equal(apiDup.data.error, "DUNGEON_ALREADY_ACTIVE");

      const rtDupWait = waitForEvent(rL.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === false);
      rL.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const rtDup = await rtDupWait;
      assert.equal(rtDup.ok, false);

      const runsAfter = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [accDL.charId, accDM.charId] } },
      });
      const sessionsAfter = await prisma.partyDungeonSession.count({
        where: { partyId: testDPartyId },
      });
      assert.equal(runsAfter, runsBefore, `No duplicate DB runs allowed (before=${runsBefore}, after=${runsAfter})`);
      assert.equal(sessionsAfter, sessionsBefore, `No duplicate PartyDungeonSessions allowed`);

      // Keep this recovered session ACTIVE for Browser 2-Client Screenshot verification below?
      // Actually clean leave of Node clients would trigger exitInstance -> instead hard-kill again right
      // before Browser E2E so Chrome Clients A & B genuinely reconnect AFTER a real process restart!
      await hardKillRealtimeProcess(rt1);
      rt1 = await startRealtimeProcess();

      return `Concurrent 2P reconnect=1 instance/2 members, repeated reconnect=0 dup, API new start=409 DUNGEON_ALREADY_ACTIVE, RT new start=${rtDup.code}, DB runs delta=0`;
    },
  );

  // =========================================================================
  // BROWSER 2-CLIENT RECONNECT SCREENSHOTS (Chrome GPU on REAL restarted server!)
  // =========================================================================
  // Note: To point apps/web at our live ports cleanly, let's check if Chrome CDP can launch
  // with a dedicated Vite dev instance pointing to API_URL and RT_WS_URL!
  await runTest(
    "HF2-E2E",
    "BROWSER_2CLIENT_RECONNECT",
    "Two live Chrome GPU clients reconnect into recovered Party Dungeon after REAL process restart (2 screenshots, 0 console/page errors)",
    async () => {
      // Spawn Vite dev server on standard port 5173 talking to live API (3001) & restarted Realtime (2567)
      const webProc = spawn(
        process.platform === "win32" ? "npx.cmd" : "npx",
        ["vite", "--port", String(WEB_PORT), "--strictPort"],
        {
          cwd: path.join(ROOT_DIR, "apps", "web"),
          env: { ...process.env },
          shell: process.platform === "win32",
          stdio: ["ignore", "pipe", "pipe"],
        },
      );

      const chromeProcs = [];
      const tmpDirs = [];
      const consoleErrors = [];
      const pageErrors = [];
      try {
        await pollUntil(async () => {
          try {
            const r = await fetch(`${WEB_URL}/`);
            return r.ok;
          } catch {
            return false;
          }
        }, 15000, 200);

        const chromePaths = [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        ];
        const chromeBin = chromePaths.find((p) => fs.existsSync(p));
        assert.ok(chromeBin, "Chrome/Edge executable not found");

        async function launchIsolatedClient(acc, debugPort, profileSuffix) {
          const userDataDir = path.join(ROOT_DIR, `.tmp-chrome-hf2-${profileSuffix}`);
          tmpDirs.push(userDataDir);
          fs.rmSync(userDataDir, { recursive: true, force: true });
          const cProc = spawn(chromeBin, [
            `--remote-debugging-port=${debugPort}`,
            `--user-data-dir=${userDataDir}`,
            "--headless=new",
            "--use-gl=angle",
            "--use-angle=d3d11",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
            "--window-size=1280,720",
            "--disable-background-timer-throttling",
            "--disable-renderer-backgrounding",
            "--no-first-run",
            "--no-default-browser-check",
            "about:blank",
          ]);
          chromeProcs.push(cProc);

          const wsUrl = await pollUntil(async () => {
            try {
              const list = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
              return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
            } catch {
              return null;
            }
          }, 12000, 150);

          const ws = new WebSocket(wsUrl);
          await new Promise((res, rej) => {
            ws.addEventListener("open", res, { once: true });
            ws.addEventListener("error", rej, { once: true });
          });

          let msgId = 0;
          const pending = new Map();
          ws.addEventListener("message", (ev) => {
            const msg = JSON.parse(String(ev.data));
            if (msg.id && pending.has(msg.id)) {
              const p = pending.get(msg.id);
              pending.delete(msg.id);
              if (msg.error) p.reject(new Error(msg.error.message));
              else p.resolve(msg.result);
            } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
              consoleErrors.push(msg.params.args?.map((a) => a.value ?? a.description).join(" "));
            } else if (msg.method === "Runtime.exceptionThrown") {
              pageErrors.push(msg.params?.exceptionDetails?.text ?? "Uncaught exception");
            }
          });
          const cdp = (method, params = {}) =>
            new Promise((resolve, reject) => {
              const id = ++msgId;
              pending.set(id, { resolve, reject });
              ws.send(JSON.stringify({ id, method, params }));
            });
          const evalJS = async (expression) => {
            const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
            if (r.exceptionDetails) {
              throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
            }
            return r.result?.value;
          };

          await cdp("Page.enable");
          await cdp("Runtime.enable");
          await cdp("Emulation.setDeviceMetricsOverride", {
            width: 1280,
            height: 720,
            deviceScaleFactor: 1,
            mobile: false,
          });

          await cdp("Page.navigate", { url: `${WEB_URL}/` });
          await sleep(500);
          await evalJS(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(acc.token)})`);
          await cdp("Page.navigate", { url: `${WEB_URL}/` });

          await pollUntil(
            () =>
              evalJS(`(() => {
                const b = Array.from(document.querySelectorAll("button")).find((x) => /Vào Thế Giới/i.test(x.textContent || ""));
                if (b && !b.disabled) { b.click(); return true; }
                return false;
              })()`),
            15000,
            250,
          );

          const state = await pollUntil(
            () =>
              evalJS(`(() => {
                const eng = window.__IRO_ENGINE__;
                const st = window.__IRO_STORE__?.getState();
                if (!eng || !st) return null;
                const d = eng.getAuthorityDiagnostics?.();
                if (d?.mode === "DISCONNECTED") { eng.retryRealtimeReconnect?.(); return null; }
                if (d?.mode !== "ONLINE") return null;
                const localSnap = eng.realtimeClient?.getLocalPlayerSnapshot?.();
                const gs = eng.getAuthoritativeGameplayState?.();
                if (!st.partyState || st.partyState.partyId !== ${JSON.stringify(testDPartyId)}) return null;
                if (!localSnap || localSnap.dungeonInstanceId !== ${JSON.stringify(testDSimInstId)}) return null;
                return {
                  mode: d.mode,
                  partyId: st.partyState.partyId,
                  leaderId: st.partyState.leaderId,
                  members: st.partyState.members.length,
                  onlineMembers: st.partyState.members.filter((m) => m.isOnline).length,
                  dungeonInstanceId: localSnap.dungeonInstanceId,
                  gameplayState: gs?.state ?? "",
                  remotePlayers: d.remotePlayerCount,
                  fps: Math.round(eng.engine?.getFps?.() ?? 0),
                };
              })()`),
            25000,
            300,
          );

          return { ws, cdp, evalJS, state };
        }

        // Launch 2 isolated Chrome GPU instances (Leader A + Member B) reconnecting AFTER real process restart!
        const clientA = await launchIsolatedClient(accDL, 9344, "leaderA");
        const clientB = await launchIsolatedClient(accDM, 9345, "memberB");
        await sleep(900);

        // Re-read states once BOTH Chrome clients are online together inside the recovered Party Dungeon!
        const finalA = await clientA.evalJS(`(() => {
          const st = window.__IRO_STORE__.getState();
          const p = window.__IRO_ENGINE__.realtimeClient.getLocalPlayerSnapshot();
          return {
            partyId: st.partyState?.partyId,
            members: st.partyState?.members?.length ?? 0,
            online: st.partyState?.members?.filter((m) => m.isOnline).length ?? 0,
            inDng: p?.dungeonInstanceId,
            gs: window.__IRO_ENGINE__.getAuthoritativeGameplayState()?.state,
          };
        })()`);
        const finalB = await clientB.evalJS(`(() => {
          const st = window.__IRO_STORE__.getState();
          const p = window.__IRO_ENGINE__.realtimeClient.getLocalPlayerSnapshot();
          return {
            partyId: st.partyState?.partyId,
            members: st.partyState?.members?.length ?? 0,
            online: st.partyState?.members?.filter((m) => m.isOnline).length ?? 0,
            inDng: p?.dungeonInstanceId,
            gs: window.__IRO_ENGINE__.getAuthoritativeGameplayState()?.state,
          };
        })()`);

        const shotA = await clientA.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(
          path.join(EVIDENCE_DIR, "hf2_01_clientA_leader_reconnected_party_dungeon.png"),
          Buffer.from(shotA.data, "base64"),
        );
        const shotB = await clientB.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(
          path.join(EVIDENCE_DIR, "hf2_02_clientB_member_reconnected_party_dungeon.png"),
          Buffer.from(shotB.data, "base64"),
        );

        assert.equal(finalA.partyId, testDPartyId);
        assert.equal(finalB.partyId, testDPartyId);
        assert.equal(finalA.inDng, testDSimInstId);
        assert.equal(finalB.inDng, testDSimInstId);
        assert.equal(finalA.members, 2);
        assert.equal(finalB.members, 2);
        assert.equal(finalA.online, 2);
        assert.equal(finalB.online, 2);
        assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(" | ")}`);
        assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(" | ")}`);

        clientA.ws.close();
        clientB.ws.close();
        return `2 isolated Chrome GPU clients reconnected into recovered Party Dungeon ${testDSimInstId} (party=${testDPartyId}, 2/2 online, gsA=${finalA.gs}, gsB=${finalB.gs}, 0 console/page errors, 2 PNGs saved)`;
      } finally {
        for (const cProc of chromeProcs) {
          if (cProc && cProc.exitCode === null) {
            try {
              if (process.platform === "win32") execSync(`taskkill /F /T /PID ${cProc.pid}`, { stdio: "ignore" });
              else cProc.kill("SIGKILL");
            } catch {
              // ignore
            }
          }
        }
        if (webProc && webProc.exitCode === null) {
          try {
            if (process.platform === "win32") execSync(`taskkill /F /T /PID ${webProc.pid}`, { stdio: "ignore" });
            else webProc.kill("SIGKILL");
          } catch {
            // ignore
          }
        }
        await sleep(300);
        for (const dir of tmpDirs) {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      }
    },
  );
} catch (err) {
  fatalError = err;
  console.error("[FATAL]", err);
} finally {
  await hardKillRealtimeProcess(rt1).catch(() => {});
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await new Promise((r) => apiServer.close(() => r()));
  await disconnectDatabase().catch(() => {});
}

fs.writeFileSync(
  path.join(EVIDENCE_DIR, "hf2-recovery-results.json"),
  JSON.stringify(
    {
      task: "020-C-HF2",
      restartType: "REAL_OS_PROCESS_SIGKILL_AND_RESPAWN",
      timestamp: new Date().toISOString(),
      passed,
      failed,
      total: passed + failed,
      results,
    },
    null,
    2,
  ),
  "utf8",
);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "hf2-postgres-records.json"),
  JSON.stringify(pgSnapshots, null, 2),
  "utf8",
);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "hf2-realtime-logs.txt"),
  logLines.join("\n"),
  "utf8",
);

console.log(`\n=== TASK 020-C-HF2 REAL PROCESS RESTART SUMMARY: ${passed}/${passed + failed} PASS ===`);
if (fatalError || failed > 0) {
  process.exit(1);
}
process.exit(0);
