/**
 * TASK 020-C-HF3 — WorldRoom Affinity & Party Dungeon Reconnect Routing (REAL PROCESS RESTART)
 *
 * Verifies cross-shard Party Dungeon recovery across at least 2 distinct WorldRoom shards:
 *   - Shard A: `inst_f1_aethelgard_dungeon_gate_01`
 *   - Shard B: `inst_f1_aethelgard_dungeon_gate_02`
 *
 * Uses REAL PostgreSQL 17 + REAL Express API + REAL `apps/realtime/dist/index.js` child processes
 * hard-killed via `taskkill /F /T` / `SIGKILL` and respawned fresh.
 *
 * Covers:
 *   HF3-A:    Restart & reconnect into correct Shard A -> exact instance & 2 participants, 0 new DB runs
 *   HF3-B:    Reconnect into wrong Shard B (and floor_01_shared) -> structured WRONG_ROOM redirect,
 *             Shard B creates 0 Dungeon Instances, DB stays ACTIVE, valid Shard A socket NOT evicted!
 *   HF3-C:    Concurrent cross-shard reconnect (A->Shard A, B->Shard B + repeated probes) -> strictly
 *             1 Dungeon Instance globally (Shard A=1, Shard B=0), 0 dup participants, 0 dup runs, 0 leak
 *   HF3-UNIT: Direct defense-in-depth check on `PartyDungeonRecoveryService.resolveParticipantReconnect()`
 *             with mismatched roomInstanceKey -> returns WRONG_WORLD_ROOM, 0 instance calls, DB untouched
 *   HF3-E2E:  2 isolated Chrome GPU clients boot on default `floor_01_shared` after REAL server restart
 *             -> `RealtimeClient` AUTOMATICALLY reroutes both to Shard A (`inst_f1_aethelgard_dungeon_gate_01`)
 *             -> 2 screenshots + metrics proof (Shard B dungeons=0, Shard A dungeons=1) + 0 console/page errors!
 *
 * Usage: node scripts/verify-task020c-hf3.mjs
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
const { PartyDungeonRecoveryService } = await import(
  "../apps/realtime/dist/dungeon/PartyDungeonRecoveryService.js"
);
const { PartyManager } = await import("../apps/realtime/dist/party/PartyManager.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");
const {
  CLIENT_MESSAGE_TYPES,
  parsePartyDungeonRoomRedirectError,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");

const DUNGEON_ID = "dungeon_aethelgard_ancient_ruins";
const SHARD_A = "inst_f1_aethelgard_dungeon_gate_01";
const SHARD_B = "inst_f1_aethelgard_dungeon_gate_02";
const SHARED_OVERWORLD = "floor_01_shared";

const API_PORT = 3001;
const RT_PORT = 2567;
const WEB_PORT = 5173;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const RT_WS_URL = `ws://127.0.0.1:${RT_PORT}`;
const RT_HTTP_URL = `http://127.0.0.1:${RT_PORT}`;
const WEB_URL = `http://localhost:${WEB_PORT}`;

const results = [];
let passed = 0;
let failed = 0;
const logLines = [];
const pgSnapshots = {};
const metricsSnapshots = {};
const createdUserIds = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function appendLog(tag, line) {
  logLines.push(`[${new Date().toISOString()}] [${tag}] ${line}`);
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

async function pollUntil(fn, timeoutMs = 10000, intervalMs = 120) {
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

let activeRtProc = null;
let rtBootIndex = 0;

async function startRealtimeProcess() {
  rtBootIndex += 1;
  const tag = `HF3_RT_BOOT_${rtBootIndex}`;
  const child = spawn(process.execPath, [path.join(ROOT_DIR, "apps", "realtime", "dist", "index.js")], {
    cwd: path.join(ROOT_DIR, "apps", "realtime"),
    env: { ...process.env, REALTIME_PORT: String(RT_PORT) },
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
      throw new Error(`Realtime exited early (${child.exitCode}): ${bootLogs.join(" | ")}`);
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
  await sleep(300);
  activeRtProc = null;
}

async function fetchMetrics() {
  return (await fetch(`${RT_HTTP_URL}/metrics`)).json();
}

const app = createApp();
const apiServer = await new Promise((resolve) => {
  const s = app.listen(API_PORT, "127.0.0.1", () => resolve(s));
});
const authority = new ServerGameplayAuthorityService();
const suffix = Date.now().toString(36);
const password = "StrongPassword123!";

async function createAccountAndChar(label) {
  const email = `hf3_${label}_${suffix}@iro.test`;
  const username = `hf3_${label}_${suffix}`;
  const reg = await httpJson(API_URL, "/api/auth/register", {
    method: "POST",
    body: { email, username, password },
  });
  assert.equal(reg.status, 201, `register ${label} failed: ${JSON.stringify(reg.data)}`);
  createdUserIds.push(reg.data.user.id);

  const charName = `H3_${label}_${suffix.slice(-4)}`.slice(0, 20);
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
    createTrustedServerContext("API_INTERNAL_AUTHORITY", `hf3_q1_${charId}_${Date.now()}`),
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

async function connectWorldShard(token, charId, instanceKey, zoneKey = "AETHELGARD_DUNGEON_GATE") {
  const client = new ColyseusClient(RT_WS_URL);
  const events = {
    partyState: null,
    gameplayState: null,
    dungeonUpdates: [],
    rejects: [],
    leftCode: null,
  };
  const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
    token,
    characterId: charId,
    instanceKey,
    zoneKey,
  });
  for (const ev of Object.values(SERVER_EVENT_TYPES)) {
    room.onMessage(ev, (payload) => {
      if (ev === SERVER_EVENT_TYPES.PARTY_STATE) events.partyState = payload;
      if (ev === SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC) events.gameplayState = payload;
      if (ev === SERVER_EVENT_TYPES.DUNGEON_UPDATE) events.dungeonUpdates.push(payload);
      if (ev === SERVER_EVENT_TYPES.SERVER_REJECT) events.rejects.push(payload);
    });
  }
  room.onLeave((code) => {
    events.leftCode = code;
  });
  return { room, events };
}

let fatalError = null;
let rt = null;
try {
  // Clean up any leftover hf3_* accounts from prior interrupted runs
  await prisma.user.deleteMany({ where: { email: { startsWith: "hf3_" } } });

  const leader = await createAccountAndChar("Lead");
  const member = await createAccountAndChar("Memb");
  const outsider = await createAccountAndChar("OutB");
  await unlockDungeon(leader.charId, leader.token);
  await unlockDungeon(member.charId, member.token);
  await unlockDungeon(outsider.charId, outsider.token);

  rt = await startRealtimeProcess();
  let partyId = "";
  let simInstId = "";
  let sessionId = "";
  let runsCountBaseline = 0;

  // =========================================================================
  // TEST A — Restart & reconnect into CORRECT Shard A
  // =========================================================================
  await runTest(
    "HF3-A",
    "CROSS_SHARD_SAME_SHARD",
    "Party Dungeon created on Shard A -> REAL process SIGKILL & respawn -> reconnect to Shard A recovers exact instance & 2 participants (0 new DB runs)",
    async () => {
      const cA = await connectWorldShard(leader.token, leader.charId, SHARD_A);
      const cB = await connectWorldShard(member.token, member.charId, SHARD_A);
      await sleep(200);

      // 1. Form Party on Shard A
      const pWait = waitForEvent(cA.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => Boolean(p?.partyId));
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      partyId = (await pWait).partyId;

      const invWait = waitForEvent(cB.room, SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED);
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: member.charId });
      const inv = await invWait;
      const p2Wait = waitForEvent(cB.room, SERVER_EVENT_TYPES.PARTY_STATE, (p) => p?.members?.length === 2);
      cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
      await p2Wait;

      // 2. Open & join Party Dungeon on Shard A
      const sOk = waitForEvent(cA.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      simInstId = (await sOk).instanceId;
      assert.ok(simInstId.startsWith("dng_pty_"));

      const jOk = waitForEvent(cB.room, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => m?.ok === true);
      cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: simInstId });
      await jOk;

      // 3. Record PostgreSQL `roomInstanceKey`
      const dbSession = await prisma.partyDungeonSession.findUnique({
        where: { simulationInstanceId: simInstId },
        include: { participants: { include: { dungeonCompletion: true } } },
      });
      assert.ok(dbSession, "PartyDungeonSession must exist in PG");
      sessionId = dbSession.id;
      assert.equal(dbSession.roomInstanceKey, SHARD_A, `Expected roomInstanceKey=${SHARD_A}, got ${dbSession.roomInstanceKey}`);
      assert.equal(dbSession.state, "ACTIVE");
      assert.equal(dbSession.participants.filter((p) => p.status === "JOINED").length, 2);
      pgSnapshots.testA_createdOnShardA = dbSession;

      runsCountBaseline = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [leader.charId, member.charId] } },
      });

      // 4. Hard-kill REAL `apps/realtime` process & respawn!
      const killedPid = rt.pid;
      await hardKillRealtimeProcess(rt);
      rt = await startRealtimeProcess();
      const respawnedPid = rt.pid;
      assert.notEqual(respawnedPid, killedPid);

      // 5. Reconnect BOTH Leader & Member to Shard A
      const rA = await connectWorldShard(leader.token, leader.charId, SHARD_A);
      const rB = await connectWorldShard(member.token, member.charId, SHARD_A);
      await sleep(350);

      assert.equal(rA.room.state.instanceKey, SHARD_A);
      assert.equal(rA.room.state.dungeons?.size, 1);
      assert.ok(rA.room.state.dungeons?.get(simInstId));
      assert.equal(rA.room.state.players?.get(rA.room.sessionId)?.dungeonInstanceId, simInstId);
      assert.equal(rB.room.state.players?.get(rB.room.sessionId)?.dungeonInstanceId, simInstId);
      assert.equal(rA.events.partyState?.partyId, partyId);
      assert.equal(rA.events.partyState?.members?.length, 2);

      const runsAfter = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [leader.charId, member.charId] } },
      });
      assert.equal(runsAfter, runsCountBaseline, "Reconnect must create 0 new DB runs");

      return `roomInstanceKey=${SHARD_A}, SIGKILL PID ${killedPid} -> PID ${respawnedPid}, recovered ${simInstId} with 2/2 participants, 0 new DB runs`;
    },
  );

  // =========================================================================
  // TEST B — Reconnect into WRONG Shard B (plus valid Shard A socket non-eviction!)
  // =========================================================================
  await runTest(
    "HF3-B",
    "CROSS_SHARD_WRONG_SHARD",
    "Reconnect into wrong Shard B rejected with server-verified redirect, Shard B creates 0 Dungeon Instances, DB stays ACTIVE, valid Shard A socket NOT evicted",
    async () => {
      // Restart Realtime Server cleanly while Party Dungeon remains ACTIVE on Shard A!
      const killedPid = rt.pid;
      await hardKillRealtimeProcess(rt);
      rt = await startRealtimeProcess();
      const respawnedPid = rt.pid;

      // Connect outsider observer onto Shard B so Shard B is live and inspectable
      const obsB = await connectWorldShard(outsider.token, outsider.charId, SHARD_B);
      await sleep(200);
      assert.equal(obsB.room.state.dungeons?.size ?? 0, 0, "Shard B must start with 0 Dungeon Instances");

      // 1. Leader A mistakenly tries to reconnect into Shard B -> MUST be rejected with PARTY_DUNGEON_WRONG_ROOM:SHARD_A:simInstId!
      let errB = null;
      try {
        await connectWorldShard(leader.token, leader.charId, SHARD_B);
      } catch (e) {
        errB = e;
      }
      assert.ok(errB, "Expected wrong-shard join to Shard B to be rejected");
      const parsedRedirect = parsePartyDungeonRoomRedirectError(String(errB.message ?? errB));
      assert.ok(parsedRedirect, `Expected structured PARTY_DUNGEON_WRONG_ROOM redirect, got: ${errB.message}`);
      assert.equal(parsedRedirect.targetInstanceKey, SHARD_A);
      assert.equal(parsedRedirect.simulationInstanceId, simInstId);

      // 2. Member B mistakenly tries to reconnect into `floor_01_shared` -> ALSO redirected to SHARD_A!
      let errShared = null;
      try {
        await connectWorldShard(member.token, member.charId, SHARED_OVERWORLD, "SANCTUARY_PLAZA");
      } catch (e) {
        errShared = e;
      }
      assert.ok(errShared, "Expected wrong-room join to floor_01_shared to be rejected");
      const parsedShared = parsePartyDungeonRoomRedirectError(String(errShared.message ?? errShared));
      assert.equal(parsedShared?.targetInstanceKey, SHARD_A);

      // 3. Verify Shard B created ZERO Dungeon Instances and zero leakage to outsider!
      await sleep(150);
      assert.equal(obsB.room.state.dungeons?.size ?? 0, 0, "Shard B MUST have 0 Dungeon Instances");
      assert.equal(obsB.events.partyState, null, "Outsider on Shard B must receive 0 Party state");
      assert.equal(obsB.events.dungeonUpdates.length, 0, "Outsider on Shard B must receive 0 Dungeon updates");

      const mAfterWrong = await fetchMetrics();
      const shardBMetric = mAfterWrong.rooms.find((r) => r.instanceKey === SHARD_B);
      assert.equal(shardBMetric?.dungeons ?? 0, 0, "Metrics must confirm Shard B has 0 dungeons");
      metricsSnapshots.testB_afterWrongShardAttempt = mAfterWrong;

      // 4. Verify PostgreSQL state is STILL untouched ACTIVE!
      const dbStillActive = await prisma.partyDungeonSession.findUnique({
        where: { id: sessionId },
        include: { participants: { include: { dungeonCompletion: true } } },
      });
      assert.equal(dbStillActive?.state, "ACTIVE", "Wrong-shard attempt must NOT alter ACTIVE session");
      assert.ok(
        dbStillActive.participants.every((p) => p.status === "JOINED" && p.dungeonCompletion?.state === "ACTIVE"),
        "Wrong-shard attempt must NOT alter ACTIVE participant runs",
      );

      // 5. Follow server-verified redirect target -> reconnect into Shard A succeeds!
      const validA = await connectWorldShard(leader.token, leader.charId, parsedRedirect.targetInstanceKey);
      const validB = await connectWorldShard(member.token, member.charId, parsedShared.targetInstanceKey);
      await sleep(300);
      assert.equal(validA.room.state.players?.get(validA.room.sessionId)?.dungeonInstanceId, simInstId);
      assert.equal(validB.room.state.players?.get(validB.room.sessionId)?.dungeonInstanceId, simInstId);

      // 6. CRITICAL SESSION BINDING CHECK: While Leader A has a valid active socket on Shard A,
      //    a mistaken join attempt by Leader A into Shard B MUST be rejected WITHOUT evicting validA!
      let errNoEvict = null;
      try {
        await connectWorldShard(leader.token, leader.charId, SHARD_B);
      } catch (e) {
        errNoEvict = e;
      }
      assert.ok(parsePartyDungeonRoomRedirectError(String(errNoEvict?.message ?? "")));
      await sleep(250);
      assert.equal(validA.events.leftCode, null, "Valid Shard A socket MUST NOT be evicted by a wrong-shard join attempt!");
      assert.equal(validA.room.state.players?.get(validA.room.sessionId)?.dungeonInstanceId, simInstId);
      assert.equal(obsB.room.state.dungeons?.size ?? 0, 0, "Shard B MUST STILL have 0 dungeons");

      return `PID ${killedPid}->${respawnedPid}; Shard B & floor_01_shared redirected -> ${SHARD_A}, Shard B dungeons=0, DB stayed ACTIVE, valid Shard A socket preserved (leftCode=null)`;
    },
  );

  // =========================================================================
  // TEST C — Concurrent Cross-Shard Reconnect + Repeated Probes
  // =========================================================================
  await runTest(
    "HF3-C",
    "CONCURRENT_CROSS_SHARD",
    "Simultaneous cross-shard reconnect (A->Shard A, B->Shard B + repeated probes) -> strictly 1 Dungeon Instance globally (Shard A=1, Shard B=0), 0 dup participants/runs/leakage",
    async () => {
      await hardKillRealtimeProcess(rt);
      rt = await startRealtimeProcess();

      // Keep outsider live on Shard B
      const obsB = await connectWorldShard(outsider.token, outsider.charId, SHARD_B);
      await sleep(150);

      // Fire 4 concurrent cross-shard join requests at the exact same millisecond!
      const [resA_correct, resB_wrongB, resA_wrongB, resB_wrongShared] = await Promise.allSettled([
        connectWorldShard(leader.token, leader.charId, SHARD_A),
        connectWorldShard(member.token, member.charId, SHARD_B),
        connectWorldShard(leader.token, leader.charId, SHARD_B),
        connectWorldShard(member.token, member.charId, SHARED_OVERWORLD, "SANCTUARY_PLAZA"),
      ]);

      assert.equal(resA_correct.status, "fulfilled", `Leader->Shard A must succeed: ${resA_correct.reason}`);
      assert.equal(resB_wrongB.status, "rejected", "Member->Shard B must reject with redirect");
      assert.equal(resA_wrongB.status, "rejected", "Leader->Shard B must reject with redirect");
      assert.equal(resB_wrongShared.status, "rejected", "Member->floor_01_shared must reject with redirect");

      const redirB = parsePartyDungeonRoomRedirectError(String(resB_wrongB.reason?.message ?? resB_wrongB.reason));
      assert.equal(redirB?.targetInstanceKey, SHARD_A);

      // Member follows redirect to Shard A AND sends a repeated reconnect to Shard A (SESSION_REPLACED)
      const cB1 = await connectWorldShard(member.token, member.charId, redirB.targetInstanceKey);
      const cB2 = await connectWorldShard(member.token, member.charId, SHARD_A);
      await sleep(350);

      const m = await fetchMetrics();
      metricsSnapshots.testC_afterConcurrentCrossShard = m;
      const roomA = m.rooms.find((r) => r.instanceKey === SHARD_A);
      const roomB = m.rooms.find((r) => r.instanceKey === SHARD_B);
      const totalDungeonsAcrossAllRooms = m.rooms.reduce((sum, r) => sum + (r.dungeons ?? 0), 0);

      assert.equal(roomA?.dungeons, 1, `Shard A must have strictly 1 Dungeon Instance, got ${roomA?.dungeons}`);
      assert.equal(roomB?.dungeons ?? 0, 0, `Shard B must have strictly 0 Dungeon Instances, got ${roomB?.dungeons}`);
      assert.equal(totalDungeonsAcrossAllRooms, 1, `Total Dungeon Instances across all rooms must be 1, got ${totalDungeonsAcrossAllRooms}`);
      assert.equal(roomA?.players, 2, `Shard A must have strictly 2 unique players (no dupes), got ${roomA?.players}`);

      // Verify zero duplicate DB runs & zero leakage to Shard B outsider
      const runsAfter = await prisma.dungeonCompletion.count({
        where: { characterId: { in: [leader.charId, member.charId] } },
      });
      assert.equal(runsAfter, runsCountBaseline, "Zero new DB runs may be created");
      assert.equal(obsB.room.state.dungeons?.size ?? 0, 0);
      assert.equal(obsB.events.partyState, null);
      assert.equal(cB2.events.partyState?.members?.length, 2);
      assert.equal(resA_correct.value.events.leftCode, null, "Leader A's valid Shard A socket stayed alive through concurrent Shard B probe");

      pgSnapshots.testC_afterConcurrentCrossShard = await prisma.partyDungeonSession.findUnique({
        where: { id: sessionId },
        include: { participants: { include: { dungeonCompletion: true } } },
      });

      return `totalDungeons=1 (Shard A=1, Shard B=0), playersOnShardA=2 (0 dupes), DB runs delta=0, outsiderLeak=0, cB1 evicted cleanly by cB2 (leftCode=${cB1.events.leftCode})`;
    },
  );

  // =========================================================================
  // DIRECT UNIT DEFENSE-IN-DEPTH CHECK ON resolveParticipantReconnect()
  // =========================================================================
  await runTest(
    "HF3-UNIT",
    "RECOVERY_SERVICE_GUARD",
    "Direct call to PartyDungeonRecoveryService.resolveParticipantReconnect() with mismatched roomInstanceKey returns WRONG_WORLD_ROOM, 0 restore calls, DB untouched",
    async () => {
      const service = new PartyDungeonRecoveryService();
      const dummyPartyMgr = new PartyManager();
      let restoreCalls = 0;
      const fakeDungeonSim = {
        restoreRecoveredPartyInstance: () => {
          restoreCalls += 1;
          throw new Error("MUST NOT BE CALLED ON WRONG ROOM");
        },
      };
      const runRow = await prisma.dungeonCompletion.findFirst({
        where: { characterId: leader.charId, state: "ACTIVE" },
      });
      assert.ok(runRow);

      const res = await service.resolveParticipantReconnect({
        characterId: leader.charId,
        activeRunId: runRow.id,
        activeRunInstanceId: runRow.instanceId,
        partySessionId: sessionId,
        roomInstanceKey: SHARD_B,
        dungeonSim: fakeDungeonSim,
        enemies: new Map(),
        partyManager: dummyPartyMgr,
      });

      assert.equal(res.ok, false);
      assert.equal(res.code, "WRONG_WORLD_ROOM");
      assert.equal(res.targetRoomInstanceKey, SHARD_A);
      assert.equal(res.simulationInstanceId, simInstId);
      assert.equal(restoreCalls, 0, "restoreRecoveredPartyInstance MUST NOT be called when roomInstanceKey mismatches");

      const stillActive = await prisma.dungeonCompletion.findUnique({ where: { id: runRow.id } });
      assert.equal(stillActive?.state, "ACTIVE", "DB run must stay ACTIVE");
      return `code=WRONG_WORLD_ROOM, targetRoom=${res.targetRoomInstanceKey}, restoreCalls=0, DB=ACTIVE`;
    },
  );

  // =========================================================================
  // TEST E2E — 2 Isolated Chrome GPU Clients AUTO-REROUTED from default room -> Shard A!
  // =========================================================================
  await runTest(
    "HF3-E2E",
    "BROWSER_AUTO_REROUTE",
    "Two live Chrome GPU clients start on default floor_01_shared after REAL restart -> RealtimeClient auto-reroutes BOTH to Shard A (2 PNGs, Shard B=0 dungeons, 0 errors)",
    async () => {
      // Fresh REAL process restart so both Chrome clients truly reconnect post-restart!
      await hardKillRealtimeProcess(rt);
      rt = await startRealtimeProcess();

      // Keep outsider live on Shard B to prove Shard B remains at 0 dungeons throughout Browser E2E!
      const obsB = await connectWorldShard(outsider.token, outsider.charId, SHARD_B);
      await sleep(150);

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
        assert.ok(chromeBin, "Chrome executable not found");

        async function bootAutoReroutedChrome(acc, debugPort, profileSuffix) {
          const userDataDir = path.join(ROOT_DIR, `.tmp-chrome-hf3-${profileSuffix}`);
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

          // Client boots cleanly on default `floor_01_shared` -> MUST auto-redirect to SHARD_A!
          await cdp("Page.navigate", { url: `${WEB_URL}/` });
          await sleep(450);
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

          const landed = await pollUntil(
            () =>
              evalJS(`(() => {
                const eng = window.__IRO_ENGINE__;
                const st = window.__IRO_STORE__?.getState();
                if (!eng || !st) return null;
                const d = eng.getAuthorityDiagnostics?.();
                if (d?.mode !== "ONLINE") return null;
                const p = eng.realtimeClient?.getLocalPlayerSnapshot?.();
                if (!p || p.dungeonInstanceId !== ${JSON.stringify(simInstId)}) return null;
                if (d.instanceKey !== ${JSON.stringify(SHARD_A)}) return null;
                if (!st.partyState || st.partyState.partyId !== ${JSON.stringify(partyId)}) return null;
                return {
                  instanceKey: d.instanceKey,
                  dungeonInstanceId: p.dungeonInstanceId,
                  partyId: st.partyState.partyId,
                  members: st.partyState.members.length,
                  online: st.partyState.members.filter((m) => m.isOnline).length,
                  gs: eng.getAuthoritativeGameplayState?.()?.state ?? "",
                };
              })()`),
            25000,
            250,
          );

          return { ws, cdp, evalJS, landed };
        }

        const cLead = await bootAutoReroutedChrome(leader, 9354, "leadA");
        const cMemb = await bootAutoReroutedChrome(member, 9355, "membB");
        await sleep(900);

        const [finA, finB] = await Promise.all([
          cLead.evalJS(`(() => {
            const st = window.__IRO_STORE__.getState();
            const d = window.__IRO_ENGINE__.getAuthorityDiagnostics();
            return {
              instanceKey: d.instanceKey,
              partyId: st.partyState?.partyId,
              online: st.partyState?.members?.filter((m) => m.isOnline).length ?? 0,
              gs: window.__IRO_ENGINE__.getAuthoritativeGameplayState()?.state,
            };
          })()`),
          cMemb.evalJS(`(() => {
            const st = window.__IRO_STORE__.getState();
            const d = window.__IRO_ENGINE__.getAuthorityDiagnostics();
            return {
              instanceKey: d.instanceKey,
              partyId: st.partyState?.partyId,
              online: st.partyState?.members?.filter((m) => m.isOnline).length ?? 0,
              gs: window.__IRO_ENGINE__.getAuthoritativeGameplayState()?.state,
            };
          })()`),
        ]);

        const shotA = await cLead.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(
          path.join(EVIDENCE_DIR, "hf3_01_clientA_leader_shardA_reconnected.png"),
          Buffer.from(shotA.data, "base64"),
        );
        const shotB = await cMemb.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(
          path.join(EVIDENCE_DIR, "hf3_02_clientB_member_auto_rerouted_shardA.png"),
          Buffer.from(shotB.data, "base64"),
        );

        const mE2E = await fetchMetrics();
        metricsSnapshots.testE2E_chromeBothRerouted = mE2E;
        const mShardA = mE2E.rooms.find((r) => r.instanceKey === SHARD_A);
        const mShardB = mE2E.rooms.find((r) => r.instanceKey === SHARD_B);

        assert.equal(finA.instanceKey, SHARD_A);
        assert.equal(finB.instanceKey, SHARD_A);
        assert.equal(finA.online, 2);
        assert.equal(finB.online, 2);
        assert.equal(mShardA?.dungeons, 1, "Shard A must hold the sole Dungeon Instance");
        assert.equal(mShardB?.dungeons ?? 0, 0, "Shard B must hold 0 Dungeon Instances");
        assert.equal(obsB.room.state.dungeons?.size ?? 0, 0);
        assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(" | ")}`);
        assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(" | ")}`);

        cLead.ws.close();
        cMemb.ws.close();
        await obsB.room.leave();

        return `Both Chrome GPU clients auto-rerouted floor_01_shared -> ${SHARD_A} (${simInstId}, 2/2 online, Shard A dungeons=1, Shard B dungeons=0, 0 console/page errors, 2 PNGs saved)`;
      } finally {
        for (const cp of chromeProcs) {
          if (cp && cp.exitCode === null) {
            try {
              if (process.platform === "win32") execSync(`taskkill /F /T /PID ${cp.pid}`, { stdio: "ignore" });
              else cp.kill("SIGKILL");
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
  await hardKillRealtimeProcess(rt).catch(() => {});
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await new Promise((r) => apiServer.close(() => r()));
  await disconnectDatabase().catch(() => {});
}

fs.writeFileSync(
  path.join(EVIDENCE_DIR, "hf3-cross-shard-results.json"),
  JSON.stringify(
    {
      task: "020-C-HF3",
      restartType: "REAL_OS_PROCESS_SIGKILL_AND_RESPAWN",
      shards: { shardA: SHARD_A, shardB: SHARD_B, sharedOverworld: SHARED_OVERWORLD },
      timestamp: new Date().toISOString(),
      passed,
      failed,
      total: passed + failed,
      results,
      metricsSnapshots,
    },
    null,
    2,
  ),
  "utf8",
);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "hf3-postgres-records.json"),
  JSON.stringify(pgSnapshots, null, 2),
  "utf8",
);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "hf3-realtime-logs.txt"),
  logLines.join("\n"),
  "utf8",
);

console.log(`\n=== TASK 020-C-HF3 CROSS-SHARD AFFINITY SUMMARY: ${passed}/${passed + failed} PASS ===`);
if (fatalError || failed > 0) {
  process.exit(1);
}
process.exit(0);
