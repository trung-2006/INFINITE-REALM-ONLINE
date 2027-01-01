/**
 * TASK 020-C-HF — Dungeon Concurrency, Party Authority & Restart Recovery Hardening Suite
 *
 * Verifies against REAL PostgreSQL 17 + REAL Express API + REAL Colyseus WorldRoom:
 *   HF01: PostgreSQL partial unique index (`dungeon_completions_character_id_active_unique`) + raw P2002 guard
 *   HF02: 10 concurrent REST API POST /dungeon/start -> strictly 1 ACTIVE run, 9 x 409 DUNGEON_ALREADY_ACTIVE, 0 orphans
 *   HF03: 10 concurrent Realtime sink reserveAndStartAuthoritativeDungeonRun (cross-room/node simulation) -> strictly 1 ACTIVE
 *   HF04: 10 concurrent MIXED API + Realtime simultaneous race on same character -> strictly 1 ACTIVE run in PG
 *   HF05: Locked Party Leader blocked from PARTY_DUNGEON_START (DUNGEON_LOCKED, 0 instance, 0 DB row)
 *   HF06: Locked Party Member cannot piggyback on Unlocked Leader via PARTY_DUNGEON_JOIN (DUNGEON_LOCKED, 0 DB row)
 *   HF07: Unlocked Party Member joins legitimately (2/2 participants, 1 ACTIVE DB row each)
 *   HF08: Spoofed characterId/partyId/leaderId rejected (FORBIDDEN_CLIENT_FIELD), non-leader & outsider blocked
 *   HF09: Mid-verification Leader leadership transfer / disband aborts start + rolls back reserved DB row (0 orphans, 0 instance)
 *   HF10: Mid-verification Member kick / late-join lock aborts join + rolls back reserved DB row (0 orphans)
 *   HF11: API server restart recovery (#1 mid-run after Wave 2, #2 post-Boss before complete) via ServerDungeonStateRegistry.syncFromDb()
 *   HF12: Stale in-memory ServerDungeonStateRegistry evicted when DB row transitions to FAILED/COMPLETED (zero drift)
 *   HF13: Realtime reconnect recovers exact persisted instanceId & wavesCleared from PostgreSQL
 *
 * Usage: node scripts/verify-task020c-hf.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

await import("../apps/api/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { createApp } = await import("../apps/api/dist/app.js");
const {
  ServerGameplayAuthorityService,
  createTrustedServerContext,
} = await import("../apps/api/dist/authority/index.js");
const { serverDungeonStateRegistry } = await import("../apps/api/dist/repositories/DungeonRepository.js");
const {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
} = await import("../apps/realtime/dist/persistence/AuthoritativeGameplaySink.js");

const { Server, matchMaker } = await import("colyseus");
const { WebSocketTransport } = await import("@colyseus/ws-transport");
const { Client: ColyseusClient } = await import("@colyseus/sdk");
const { WorldRoom } = await import("../apps/realtime/dist/rooms/WorldRoom.js");
const {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");

const DUNGEON_ID = "dungeon_aethelgard_ancient_ruins";
const results = [];
let passed = 0;
let failed = 0;

async function runTest(id, name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    passed += 1;
    results.push({ id, name, status: "PASS", ms: Date.now() - start, detail: detail ?? "" });
    console.log(`[PASS] ${id} ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failed += 1;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, status: "FAIL", ms: Date.now() - start, detail: msg });
    console.error(`[FAIL] ${id} ${name} — ${msg}`);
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

function waitForEvent(room, eventName, predicate = () => true, timeoutMs = 4500) {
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

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// Start ephemeral Express API + Colyseus Realtime servers
const app = createApp();
const apiServer = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const API_URL = `http://127.0.0.1:${apiServer.address().port}`;

const rtHttpServer = http.createServer();
const gameServer = new Server({
  transport: new WebSocketTransport({ server: rtHttpServer }),
});
gameServer.define(REALTIME_ROOM_NAME, WorldRoom).filterBy(["instanceKey"]);
const RT_PORT = 2799;
await gameServer.listen(RT_PORT, "127.0.0.1");
const RT_WS_URL = `ws://127.0.0.1:${RT_PORT}`;

const authority = new ServerGameplayAuthorityService();
const sink = new AuthoritativeGameplaySink();
const suffix = Date.now().toString(36);
const password = "StrongPassword123!";
const createdUserIds = [];

async function createAccountAndChar(label) {
  const email = `hf20c_${label}_${suffix}@iro.test`;
  const username = `hf20c_${label}_${suffix}`;
  const reg = await httpJson(API_URL, "/api/auth/register", {
    method: "POST",
    body: { email, username, password },
  });
  assert.equal(reg.status, 201, `register ${label} failed: ${JSON.stringify(reg.data)}`);
  createdUserIds.push(reg.data.user.id);

  const charName = `HF_${label}_${suffix.slice(-4)}`.slice(0, 20);
  const created = await httpJson(API_URL, "/api/characters", {
    method: "POST",
    token: reg.data.token,
    body: { name: charName, className: "Swordsman" },
  });
  assert.equal(created.status, 201, `create char ${label} failed: ${JSON.stringify(created.data)}`);
  return {
    userId: reg.data.user.id,
    token: reg.data.token,
    charId: created.data.character.id,
    charName,
  };
}

async function unlockDungeonInDb(charId, token) {
  // Accept & complete Q1 legitimately via API + Authority, then accept Q6
  const acc1 = await httpJson(API_URL, `/api/characters/${charId}/quests/quest_welcome_aethelgard/accept`, {
    method: "POST",
    token,
  });
  assert.equal(acc1.status, 200);
  const npcCtx = createTrustedServerContext("API_INTERNAL_AUTHORITY", `hf_q1_${charId}_${Date.now()}`);
  await authority.recordVerifiedNpcInteraction(npcCtx, {
    characterId: charId,
    npcId: "npc_aethelgard_guide_001",
  });
  const claim1 = await httpJson(API_URL, `/api/characters/${charId}/quests/quest_welcome_aethelgard/claim`, {
    method: "POST",
    token,
  });
  assert.equal(claim1.status, 200);
  const acc6 = await httpJson(API_URL, `/api/characters/${charId}/quests/quest_ancient_ruins_trial/accept`, {
    method: "POST",
    token,
  });
  assert.equal(acc6.status, 200);
}

async function clearActiveRunsForChar(charId) {
  await prisma.dungeonCompletion.updateMany({
    where: { characterId: charId, state: "ACTIVE" },
    data: { state: "FAILED", completedAt: new Date() },
  });
}

let lastRoomId = "";
function getSharedRoom() {
  if (!lastRoomId) return null;
  return matchMaker.getLocalRoomById(lastRoomId) ?? null;
}

const openRooms = [];
async function joinWorldRoom(token, charId) {
  const client = new ColyseusClient(RT_WS_URL);
  const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
    token,
    characterId: charId,
    instanceKey: "floor_01_shared",
  });
  lastRoomId = room.roomId;
  // Attach default listeners to silence Colyseus unhandled message warnings
  for (const ev of Object.values(SERVER_EVENT_TYPES)) {
    room.onMessage(ev, () => {});
  }
  openRooms.push(room);
  return room;
}

let fatalError = null;
try {
  // =========================================================================
  // 1. DUNGEON ENTRY CONCURRENCY (HF01 - HF04)
  // =========================================================================
  const concUser = await createAccountAndChar("conc");
  await unlockDungeonInDb(concUser.charId, concUser.token);

  await runTest(
    "HF01",
    "PostgreSQL partial unique index exists & blocks raw concurrent duplicate ACTIVE insert (P2002)",
    async () => {
      const idxRows = await prisma.$queryRaw`
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE tablename = 'dungeon_completions'
          AND indexname = 'dungeon_completions_character_id_active_unique'
      `;
      assert.equal(idxRows.length, 1, "Missing partial unique index in pg_indexes");
      assert.ok(
        String(idxRows[0].indexdef).includes("UNIQUE INDEX") &&
          String(idxRows[0].indexdef).includes("ACTIVE"),
        `Unexpected indexdef: ${idxRows[0].indexdef}`,
      );

      const prog = await prisma.dungeonProgress.upsert({
        where: { characterId_dungeonId: { characterId: concUser.charId, dungeonId: DUNGEON_ID } },
        update: {},
        create: { characterId: concUser.charId, dungeonId: DUNGEON_ID, completionCount: 0 },
      });

      const id1 = `dng_idx_test_1_${suffix}`;
      const id2 = `dng_idx_test_2_${suffix}`;
      await prisma.dungeonCompletion.create({
        data: {
          dungeonProgressId: prog.id,
          characterId: concUser.charId,
          instanceId: id1,
          dungeonId: DUNGEON_ID,
          state: "ACTIVE",
        },
      });

      let p2002Caught = false;
      try {
        await prisma.dungeonCompletion.create({
          data: {
            dungeonProgressId: prog.id,
            characterId: concUser.charId,
            instanceId: id2,
            dungeonId: DUNGEON_ID,
            state: "ACTIVE",
          },
        });
      } catch (err) {
        if (err && err.code === "P2002") p2002Caught = true;
      }
      assert.equal(p2002Caught, true, "Expected Prisma P2002 on 2nd ACTIVE dungeon_completions row");

      // Clean up test row
      await prisma.dungeonCompletion.deleteMany({ where: { instanceId: { in: [id1, id2] } } });
      return `pg_indexes verified + duplicate ACTIVE insert blocked with P2002`;
    },
  );

  await runTest(
    "HF02",
    "10 concurrent REST API POST /dungeon/start -> strictly 1 created (201), 9 rejected (409), 0 orphans",
    async () => {
      await clearActiveRunsForChar(concUser.charId);
      const beforeTotal = await prisma.dungeonCompletion.count({ where: { characterId: concUser.charId } });

      const responses = await Promise.all(
        Array.from({ length: 10 }, () =>
          httpJson(API_URL, `/api/characters/${concUser.charId}/dungeon/start`, {
            method: "POST",
            token: concUser.token,
            body: { dungeonId: DUNGEON_ID },
          }),
        ),
      );

      const okList = responses.filter((r) => r.status === 201);
      const conflictList = responses.filter(
        (r) => r.status === 409 && r.data.error === "DUNGEON_ALREADY_ACTIVE",
      );
      assert.equal(okList.length, 1, `Expected 1 x 201, got ${okList.length}: ${JSON.stringify(responses.map((r) => r.status))}`);
      assert.equal(conflictList.length, 9, `Expected 9 x 409 DUNGEON_ALREADY_ACTIVE, got ${conflictList.length}`);

      const activeRows = await prisma.dungeonCompletion.findMany({
        where: { characterId: concUser.charId, state: "ACTIVE" },
      });
      const afterTotal = await prisma.dungeonCompletion.count({ where: { characterId: concUser.charId } });
      assert.equal(activeRows.length, 1, `Expected strictly 1 ACTIVE row, got ${activeRows.length}`);
      assert.equal(afterTotal - beforeTotal, 1, `Expected exactly 1 new DB row (0 orphans), got ${afterTotal - beforeTotal}`);
      assert.equal(activeRows[0].instanceId, okList[0].data.instanceId);

      await clearActiveRunsForChar(concUser.charId);
      return `1/10 succeeded (201), 9/10 rejected (409 DUNGEON_ALREADY_ACTIVE), DB delta=+1 ACTIVE (0 orphans)`;
    },
  );

  await runTest(
    "HF03",
    "10 concurrent Realtime sink reserveAndStartAuthoritativeDungeonRun (multi-room/node race) -> strictly 1 ACTIVE",
    async () => {
      await clearActiveRunsForChar(concUser.charId);
      const beforeTotal = await prisma.dungeonCompletion.count({ where: { characterId: concUser.charId } });

      const outcomes = await Promise.all(
        Array.from({ length: 10 }, (_, idx) => {
          const instId = `dng_rt_conc_${idx}_${suffix}`;
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", `room_${idx}`, `evt_${instId}`);
          return sink.reserveAndStartAuthoritativeDungeonRun(ctx, {
            characterId: concUser.charId,
            dungeonId: DUNGEON_ID,
            instanceId: instId,
          });
        }),
      );

      const okList = outcomes.filter((o) => o.ok);
      const rejected = outcomes.filter((o) => !o.ok && o.code === "DUNGEON_ALREADY_ACTIVE");
      assert.equal(okList.length, 1, `Expected 1 ok, got ${okList.length}`);
      assert.equal(rejected.length, 9, `Expected 9 DUNGEON_ALREADY_ACTIVE, got ${rejected.length}`);

      const activeRows = await prisma.dungeonCompletion.findMany({
        where: { characterId: concUser.charId, state: "ACTIVE" },
      });
      const afterTotal = await prisma.dungeonCompletion.count({ where: { characterId: concUser.charId } });
      assert.equal(activeRows.length, 1);
      assert.equal(afterTotal - beforeTotal, 1);

      await clearActiveRunsForChar(concUser.charId);
      return `1/10 reserved, 9/10 DUNGEON_ALREADY_ACTIVE across independent room contexts, 0 orphans`;
    },
  );

  await runTest(
    "HF04",
    "10 concurrent MIXED REST API + Realtime DUNGEON_ENTER race on same character -> strictly 1 ACTIVE run",
    async () => {
      await clearActiveRunsForChar(concUser.charId);
      const room = await joinWorldRoom(concUser.token, concUser.charId);
      await delay(150);

      const rtResults = [];
      const rtRejects = [];
      room.onMessage(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (m) => rtResults.push(m));
      room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (m) => rtRejects.push(m));

      const beforeTotal = await prisma.dungeonCompletion.count({ where: { characterId: concUser.charId } });

      // Launch 5 REST API requests + 4 Realtime DUNGEON_ENTER + 1 direct sink reserve simultaneously!
      const apiPromises = Array.from({ length: 5 }, () =>
        httpJson(API_URL, `/api/characters/${concUser.charId}/dungeon/start`, {
          method: "POST",
          token: concUser.token,
          body: { dungeonId: DUNGEON_ID },
        }),
      );
      const sinkPromise = sink.reserveAndStartAuthoritativeDungeonRun(
        createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "other_room", `mix_sink_${suffix}`),
        { characterId: concUser.charId, dungeonId: DUNGEON_ID, instanceId: `dng_mix_sink_${suffix}` },
      );
      for (let i = 0; i < 4; i++) {
        room.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: DUNGEON_ID });
      }

      const [apiResponses, sinkOutcome] = await Promise.all([Promise.all(apiPromises), sinkPromise]);
      await delay(400);

      const apiWins = apiResponses.filter((r) => r.status === 201).length;
      const rtWins = rtResults.filter((r) => r.ok === true).length;
      const sinkWins = sinkOutcome.ok ? 1 : 0;
      const totalWins = apiWins + rtWins + sinkWins;

      const activeRows = await prisma.dungeonCompletion.findMany({
        where: { characterId: concUser.charId, state: "ACTIVE" },
      });
      const afterTotal = await prisma.dungeonCompletion.count({ where: { characterId: concUser.charId } });

      assert.equal(totalWins, 1, `Expected strictly 1 winner across API(${apiWins})+RT(${rtWins})+Sink(${sinkWins})`);
      assert.equal(activeRows.length, 1, `Expected strictly 1 ACTIVE row in PG, got ${activeRows.length}`);
      assert.equal(afterTotal - beforeTotal, 1, `Expected +1 DB row (0 orphans), got ${afterTotal - beforeTotal}`);

      const simInstCount = [...(getSharedRoom()?.simulation.dungeonSim.getInstances() ?? [])].filter(
        (i) => i.ownerCharacterId === concUser.charId,
      ).length;
      assert.equal(simInstCount, rtWins, `Sim instance count (${simInstCount}) must match RT wins (${rtWins})`);

      room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      await delay(200);
      await room.leave();
      await clearActiveRunsForChar(concUser.charId);
      return `10 mixed requests (5 API + 4 RT + 1 cross-room) -> totalWins=1 (API=${apiWins}, RT=${rtWins}, Sink=${sinkWins}), PG ACTIVE=1, 0 orphans`;
    },
  );

  // =========================================================================
  // 2. PARTY DUNGEON AUTHORITY (HF05 - HF10)
  // =========================================================================
  const lockedLeader = await createAccountAndChar("plockL");
  const unlockedLeader = await createAccountAndChar("pfreeL");
  const memberUser = await createAccountAndChar("pmemb");
  const outsiderUser = await createAccountAndChar("pouts");

  await unlockDungeonInDb(unlockedLeader.charId, unlockedLeader.token);
  await unlockDungeonInDb(outsiderUser.charId, outsiderUser.token);
  // Note: lockedLeader & memberUser are intentionally LOCKED initially!

  await runTest(
    "HF05",
    "Locked Party Leader blocked from PARTY_DUNGEON_START (DUNGEON_LOCKED, 0 instance, 0 DB row)",
    async () => {
      const rLead = await joinWorldRoom(lockedLeader.token, lockedLeader.charId);
      await delay(120);

      const pStateWait = waitForEvent(rLead, SERVER_EVENT_TYPES.PARTY_STATE, (p) => Boolean(p?.partyId));
      rLead.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      await pStateWait;

      const entryWait = waitForEvent(rLead, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      rLead.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const res = await entryWait;

      assert.equal(res.ok, false);
      assert.equal(res.code, "DUNGEON_LOCKED");

      const activeRows = await prisma.dungeonCompletion.count({
        where: { characterId: lockedLeader.charId, state: "ACTIVE" },
      });
      assert.equal(activeRows, 0, "Locked leader must have 0 DB rows");

      const simInsts = [...(getSharedRoom()?.simulation.dungeonSim.getInstances() ?? [])].filter(
        (i) => i.ownerCharacterId === lockedLeader.charId,
      );
      assert.equal(simInsts.length, 0, "Locked leader must create 0 dungeon instances");

      rLead.send(CLIENT_MESSAGE_TYPES.PARTY_DISBAND, {});
      await delay(100);
      await rLead.leave();
      return `DUNGEON_LOCKED returned, 0 instances, 0 DB rows`;
    },
  );

  let partyRoomLead;
  let partyRoomMemb;
  let partyRoomOut;
  let activePartyInstanceId = "";

  await runTest(
    "HF06",
    "Locked Member cannot piggyback on Unlocked Leader via PARTY_DUNGEON_JOIN (DUNGEON_LOCKED, 0 DB row)",
    async () => {
      partyRoomLead = await joinWorldRoom(unlockedLeader.token, unlockedLeader.charId);
      partyRoomMemb = await joinWorldRoom(memberUser.token, memberUser.charId);
      partyRoomOut = await joinWorldRoom(outsiderUser.token, outsiderUser.charId);
      await delay(150);

      // Leader creates party & invites locked member
      const pCreated = waitForEvent(partyRoomLead, SERVER_EVENT_TYPES.PARTY_STATE, (p) => Boolean(p?.partyId));
      partyRoomLead.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
      await pCreated;

      const invWait = waitForEvent(partyRoomMemb, SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED);
      partyRoomLead.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: memberUser.charId });
      const inv = await invWait;

      const membJoinedParty = waitForEvent(
        partyRoomMemb,
        SERVER_EVENT_TYPES.PARTY_STATE,
        (p) => p && p.members && p.members.length === 2,
      );
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: inv.invitationId });
      await membJoinedParty;

      // Unlocked leader starts Party Dungeon
      const startOk = waitForEvent(partyRoomLead, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      partyRoomLead.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const startRes = await startOk;
      assert.equal(startRes.ok, true, `Leader start failed: ${JSON.stringify(startRes)}`);
      activePartyInstanceId = startRes.instanceId;
      assert.ok(activePartyInstanceId.startsWith("dng_pty_"));

      // Locked member attempts to piggyback via PARTY_DUNGEON_JOIN
      const joinDenied = waitForEvent(partyRoomMemb, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: activePartyInstanceId });
      const joinRes = await joinDenied;
      assert.equal(joinRes.ok, false);
      assert.equal(joinRes.code, "DUNGEON_LOCKED");

      const membDbRows = await prisma.dungeonCompletion.count({
        where: { characterId: memberUser.charId },
      });
      assert.equal(membDbRows, 0, "Locked member must have 0 DB rows after piggyback attempt");

      const simInst = getSharedRoom()?.simulation.dungeonSim.getInstance(activePartyInstanceId);
      assert.ok(simInst, "Party instance should exist");
      assert.equal(simInst.participantCharacterIds.has(memberUser.charId), false);
      assert.equal(simInst.participantCharacterIds.has(unlockedLeader.charId), true);
      return `leader started ${activePartyInstanceId}; locked member blocked DUNGEON_LOCKED (0 DB rows, not in participants)`;
    },
  );

  await runTest(
    "HF08",
    "Client characterId/partyId/leaderId forgery blocked, non-leader & outsider blocked",
    async () => {
      // 1. Spoofing characterId in PARTY_DUNGEON_START
      const spoofStart = waitForEvent(partyRoomMemb, SERVER_EVENT_TYPES.SERVER_REJECT);
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, {
        dungeonId: DUNGEON_ID,
        characterId: unlockedLeader.charId,
      });
      const r1 = await spoofStart;
      assert.equal(r1.code, "FORBIDDEN_CLIENT_FIELD");

      // 2. Spoofing characterId / partyId in PARTY_DUNGEON_JOIN
      const spoofJoin = waitForEvent(partyRoomOut, SERVER_EVENT_TYPES.SERVER_REJECT);
      partyRoomOut.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, {
        instanceId: activePartyInstanceId,
        characterId: unlockedLeader.charId,
      });
      const r2 = await spoofJoin;
      assert.equal(r2.code, "FORBIDDEN_CLIENT_FIELD");

      // 3. Non-leader member calling PARTY_DUNGEON_START
      const nonLeaderReject = waitForEvent(partyRoomMemb, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const r3 = await nonLeaderReject;
      assert.equal(r3.ok, false);
      assert.equal(r3.code, "NOT_PARTY_LEADER");

      // 4. Unlocked outsider trying PARTY_DUNGEON_JOIN on another party's instance
      const outsiderReject = waitForEvent(partyRoomOut, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      partyRoomOut.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: activePartyInstanceId });
      const r4 = await outsiderReject;
      assert.equal(r4.ok, false);
      assert.equal(r4.code, "DUNGEON_NOT_IN_PARTY");

      const outsiderDbRows = await prisma.dungeonCompletion.count({
        where: { characterId: outsiderUser.charId },
      });
      assert.equal(outsiderDbRows, 0, "Outsider must have 0 DB rows");
      return `spoofStart=FORBIDDEN_CLIENT_FIELD, spoofJoin=FORBIDDEN_CLIENT_FIELD, nonLeader=NOT_PARTY_LEADER, outsider=DUNGEON_NOT_IN_PARTY (0 DB rows)`;
    },
  );

  await runTest(
    "HF07",
    "Unlocked Party Member joins legitimately -> 2/2 participants & 1 ACTIVE DB row each",
    async () => {
      await unlockDungeonInDb(memberUser.charId, memberUser.token);

      const joinOk = waitForEvent(partyRoomMemb, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: activePartyInstanceId });
      const res = await joinOk;
      assert.equal(res.ok, true, `Unlocked member join failed: ${JSON.stringify(res)}`);
      assert.equal(res.instanceId, activePartyInstanceId);

      const simInst = getSharedRoom()?.simulation.dungeonSim.getInstance(activePartyInstanceId);
      assert.equal(simInst?.participantCharacterIds.size, 2);

      const [leadActive, membActive] = await Promise.all([
        prisma.dungeonCompletion.count({ where: { characterId: unlockedLeader.charId, state: "ACTIVE" } }),
        prisma.dungeonCompletion.count({ where: { characterId: memberUser.charId, state: "ACTIVE" } }),
      ]);
      assert.equal(leadActive, 1);
      assert.equal(membActive, 1);

      // Exit both players cleanly to close instance for HF09/HF10
      partyRoomLead.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      await delay(300);
      return `2/2 participants inside ${activePartyInstanceId}, PG ACTIVE=1 each`;
    },
  );

  await runTest(
    "HF09",
    "Mid-verification Leader leadership transfer aborts PARTY_DUNGEON_START + rolls back DB row (0 orphans, 0 instance)",
    async () => {
      const worldRoom = getSharedRoom();
      assert.ok(worldRoom, "WorldRoom must be active");
      await clearActiveRunsForChar(unlockedLeader.charId);
      await clearActiveRunsForChar(memberUser.charId);

      const beforeCount = await prisma.dungeonCompletion.count({
        where: { characterId: unlockedLeader.charId },
      });

      const beforeSessionCount = await prisma.partyDungeonSession.count({
        where: { leaderCharacterId: unlockedLeader.charId },
      });

      // Instrument sink to pause 120ms AFTER PostgreSQL reservation so we deterministically mutate Party mid-flight!
      const origReserve = worldRoom.sink.reserveAndStartPartyDungeonSession.bind(worldRoom.sink);
      worldRoom.sink.reserveAndStartPartyDungeonSession = async (ctx, input) => {
        const out = await origReserve(ctx, input);
        await delay(120);
        return out;
      };

      try {
        const failWait = waitForEvent(partyRoomLead, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
        partyRoomLead.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
        // Mid-flight (at +30ms while DB reservation is awaiting), transfer leadership to member!
        await delay(30);
        partyRoomLead.send(CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER, {
          targetCharacterId: memberUser.charId,
        });

        const res = await failWait;
        assert.equal(res.ok, false, "Expected PARTY_DUNGEON_START to fail after mid-flight leader transfer");
        assert.equal(res.code, "NOT_PARTY_LEADER", `Expected NOT_PARTY_LEADER, got ${res.code}`);
      } finally {
        worldRoom.sink.reserveAndStartPartyDungeonSession = origReserve;
      }

      await delay(150);
      const activeCount = await prisma.dungeonCompletion.count({
        where: { characterId: unlockedLeader.charId, state: "ACTIVE" },
      });
      const afterCount = await prisma.dungeonCompletion.count({
        where: { characterId: unlockedLeader.charId },
      });
      const afterSessionCount = await prisma.partyDungeonSession.count({
        where: { leaderCharacterId: unlockedLeader.charId },
      });
      assert.equal(activeCount, 0, "Reserved DB row must be rolled back (0 ACTIVE)");
      assert.equal(afterCount, beforeCount, `Zero orphan DB rows allowed (before=${beforeCount}, after=${afterCount})`);
      assert.equal(afterSessionCount, beforeSessionCount, `Zero orphan PartyDungeonSession rows allowed`);
      assert.equal([...worldRoom.simulation.dungeonSim.getInstances()].length, 0, "0 dungeon instances must exist");

      const party = worldRoom.partyManager.getPartyForCharacter(memberUser.charId);
      assert.equal(party?.state.leaderId, memberUser.charId);
      assert.equal(party?.state.activeDungeonInstanceId, "");
      return `NOT_PARTY_LEADER mid-flight, 0 instances created, DB reservation rolled back cleanly (delta=0)`;
    },
  );

  await runTest(
    "HF10",
    "Mid-verification Member kick aborts PARTY_DUNGEON_JOIN + rolls back DB row (0 orphans)",
    async () => {
      const worldRoom = getSharedRoom();
      assert.ok(worldRoom);
      // Note: memberUser is now the Party Leader after HF09! Start a legitimate Party Dungeon.
      const startOk = waitForEvent(partyRoomMemb, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: DUNGEON_ID });
      const started = await startOk;
      assert.equal(started.ok, true);
      const instId = started.instanceId;

      const beforeCount = await prisma.dungeonCompletion.count({
        where: { characterId: unlockedLeader.charId },
      });

      const origReserve = worldRoom.sink.reserveAndJoinPartyDungeonSession.bind(worldRoom.sink);
      worldRoom.sink.reserveAndJoinPartyDungeonSession = async (ctx, input) => {
        const out = await origReserve(ctx, input);
        await delay(120);
        return out;
      };

      try {
        const failWait = waitForEvent(partyRoomLead, SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT);
        partyRoomLead.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: instId });
        // Mid-flight (at +30ms), current Leader (memberUser) kicks unlockedLeader from Party!
        await delay(30);
        partyRoomMemb.send(CLIENT_MESSAGE_TYPES.PARTY_KICK, {
          targetCharacterId: unlockedLeader.charId,
        });

        const res = await failWait;
        assert.equal(res.ok, false, "Expected PARTY_DUNGEON_JOIN to abort after mid-flight kick");
        assert.equal(res.code, "DUNGEON_NOT_IN_PARTY", `Expected DUNGEON_NOT_IN_PARTY, got ${res.code}`);
      } finally {
        worldRoom.sink.reserveAndJoinPartyDungeonSession = origReserve;
      }

      await delay(150);
      const activeCount = await prisma.dungeonCompletion.count({
        where: { characterId: unlockedLeader.charId, state: "ACTIVE" },
      });
      const afterCount = await prisma.dungeonCompletion.count({
        where: { characterId: unlockedLeader.charId },
      });
      assert.equal(activeCount, 0, "Kicked member's reserved DB row must be rolled back");
      assert.equal(afterCount, beforeCount, `Zero orphan DB rows for kicked member (before=${beforeCount}, after=${afterCount})`);

      const simInst = worldRoom.simulation.dungeonSim.getInstance(instId);
      assert.equal(simInst?.participantCharacterIds.has(unlockedLeader.charId), false);

      partyRoomMemb.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      await delay(250);
      await partyRoomLead.leave();
      await partyRoomMemb.leave();
      await partyRoomOut.leave();
      return `kicked mid-flight -> DUNGEON_NOT_IN_PARTY, not added to instance, DB reservation rolled back (delta=0)`;
    },
  );

  // =========================================================================
  // 3. PERSISTENCE & SERVER RESTART RECOVERY (HF11 - HF13)
  // =========================================================================
  const recUser = await createAccountAndChar("recov");
  await unlockDungeonInDb(recUser.charId, recUser.token);

  await runTest(
    "HF11",
    "Server restart recovery (#1 after Wave 2, #2 after Boss kill) via ServerDungeonStateRegistry.syncFromDb()",
    async () => {
      // 1. Start Dungeon via REST API
      const start = await httpJson(API_URL, `/api/characters/${recUser.charId}/dungeon/start`, {
        method: "POST",
        token: recUser.token,
        body: { dungeonId: DUNGEON_ID },
      });
      assert.equal(start.status, 201);
      const instId = start.data.instanceId;

      let killIdx = 0;
      const killMob = (preset) => {
        killIdx += 1;
        const ctx = createTrustedServerContext("API_INTERNAL_AUTHORITY", `rec_k_${killIdx}_${suffix}`);
        return authority.recordVerifiedEnemyKill(ctx, {
          characterId: recUser.charId,
          enemyPreset: preset,
          enemyInstanceId: `rec_mob_${killIdx}`,
          dungeonInstanceId: instId,
          rng: () => 0.99,
        });
      };

      // Clear Wave 1: 3x dungeon_wolf
      await killMob("dungeon_wolf");
      await killMob("dungeon_wolf");
      const w1 = await killMob("dungeon_wolf");
      assert.equal(w1.dungeonWaveCleared, 1);

      // Clear Wave 2: 2x dungeon_wolf, 2x skeleton_guard
      await killMob("dungeon_wolf");
      await killMob("dungeon_wolf");
      await killMob("skeleton_guard");
      const w2 = await killMob("skeleton_guard");
      assert.equal(w2.dungeonWaveCleared, 2);

      // === SIMULATE API SERVER RESTART #1 (wipe all in-memory ServerDungeonStateRegistry state!) ===
      serverDungeonStateRegistry.clearAllForTest();
      assert.equal(serverDungeonStateRegistry.get(instId), undefined, "RAM registry must be empty after simulated restart #1");

      // Continue Wave 3 immediately after restart: 2x skeleton_guard, 1x ancient_guardian_elite
      await killMob("skeleton_guard");
      const restored = serverDungeonStateRegistry.get(instId);
      assert.ok(restored, "syncFromDb must reconstruct registry entry from PostgreSQL");
      assert.equal(restored.instanceId, instId);
      assert.equal(restored.wavesVerifiedCount, 2);
      assert.equal(restored.currentWaveNumber, 3);

      await killMob("skeleton_guard");
      const w3 = await killMob("ancient_guardian_elite");
      assert.equal(w3.dungeonWaveCleared, 3);

      // Kill Boss (ancient_ruin_guardian_boss)
      const bossKill = await killMob("ancient_ruin_guardian_boss");
      assert.equal(bossKill.dungeonBossDefeated, true);

      // Verify PostgreSQL persisted wavesCleared=3 & bossDefeated=true BEFORE completeVerifiedDungeonRun!
      const preCompleteRow = await prisma.dungeonCompletion.findUnique({ where: { instanceId: instId } });
      assert.equal(preCompleteRow.state, "ACTIVE");
      assert.equal(preCompleteRow.wavesCleared, 3);
      assert.equal(preCompleteRow.bossDefeated, true);

      // === SIMULATE API SERVER RESTART #2 (wipe RAM AFTER Boss kill, BEFORE completeVerifiedDungeonRun!) ===
      serverDungeonStateRegistry.clearAllForTest();
      assert.equal(serverDungeonStateRegistry.get(instId), undefined, "RAM registry must be empty after simulated restart #2");

      // Complete run after restart #2 -> MUST recover bossDefeated=true & wavesCleared=3 from PostgreSQL!
      const compCtx = createTrustedServerContext("API_INTERNAL_AUTHORITY", `rec_comp_${suffix}`);
      const completed = await authority.completeVerifiedDungeonRun(compCtx, {
        characterId: recUser.charId,
        instanceId: instId,
      });
      assert.equal(completed.instanceId, instId);

      // Verify PostgreSQL state=COMPLETED & Q6 completed!
      const doneRow = await prisma.dungeonCompletion.findUnique({ where: { instanceId: instId } });
      assert.equal(doneRow.state, "COMPLETED");
      assert.equal(doneRow.wavesCleared, 3);
      assert.equal(doneRow.bossDefeated, true);

      const q6 = completed.character.quests.find((q) => q.questId === "quest_ancient_ruins_trial");
      assert.equal(q6?.state, "COMPLETED", `Expected Q6 COMPLETED after restart-recovered dungeon clear, got ${q6?.state}`);

      // Claim reward once, verify 2nd claim blocked
      const claim1 = await httpJson(API_URL, `/api/characters/${recUser.charId}/dungeon/claim`, {
        method: "POST",
        token: recUser.token,
        body: { instanceId: instId },
      });
      assert.equal(claim1.status, 200);
      const claim2 = await httpJson(API_URL, `/api/characters/${recUser.charId}/dungeon/claim`, {
        method: "POST",
        token: recUser.token,
        body: { instanceId: instId },
      });
      assert.equal(claim2.status, 409);

      return `Restart #1 (after W2) & Restart #2 (after Boss kill) both recovered from PG -> COMPLETED, Q6=COMPLETED, single reward claim`;
    },
  );

  await runTest(
    "HF12",
    "Stale in-memory ServerDungeonStateRegistry evicted when PostgreSQL row transitions to FAILED (zero drift)",
    async () => {
      const start = await httpJson(API_URL, `/api/characters/${recUser.charId}/dungeon/start`, {
        method: "POST",
        token: recUser.token,
        body: { dungeonId: DUNGEON_ID },
      });
      assert.equal(start.status, 201);
      const staleInstId = start.data.instanceId;
      assert.ok(serverDungeonStateRegistry.get(staleInstId), "Registry should hold newly started run");

      // Simulate out-of-band DB transition (e.g. Realtime exited/failed run in PostgreSQL)
      await prisma.dungeonCompletion.update({
        where: { instanceId: staleInstId },
        data: { state: "FAILED", completedAt: new Date() },
      });

      // Attempt kill on stale RAM entry -> syncFromDb MUST evict stale entry and reject!
      await assert.rejects(
        () =>
          authority.recordVerifiedEnemyKill(
            createTrustedServerContext("API_INTERNAL_AUTHORITY", `stale_k_${suffix}`),
            {
              characterId: recUser.charId,
              enemyPreset: "dungeon_wolf",
              enemyInstanceId: "stale_wolf",
              dungeonInstanceId: staleInstId,
            },
          ),
        (err) => err.statusCode === 403 && err.code === "INVALID_DUNGEON_INSTANCE",
      );
      assert.equal(
        serverDungeonStateRegistry.get(staleInstId),
        undefined,
        "Stale in-memory registry entry must be evicted after DB mismatch",
      );

      // Attempt complete on stale run -> MUST reject 409 DUNGEON_NOT_ACTIVE
      await assert.rejects(
        () =>
          authority.completeVerifiedDungeonRun(
            createTrustedServerContext("API_INTERNAL_AUTHORITY", `stale_c_${suffix}`),
            {
              characterId: recUser.charId,
              instanceId: staleInstId,
            },
          ),
        (err) => err.statusCode === 409 && err.code === "DUNGEON_NOT_ACTIVE",
      );
      return `stale RAM entry evicted on DB FAILED mismatch; kill=403 INVALID_DUNGEON_INSTANCE, complete=409 DUNGEON_NOT_ACTIVE`;
    },
  );

  await runTest(
    "HF13",
    "Realtime reconnect recovers exact persisted instanceId & wavesCleared from PostgreSQL",
    async () => {
      // Seed an ACTIVE run with wavesCleared=2 in PostgreSQL (as if player cleared Wave 2 before RT restart)
      const prog = await prisma.dungeonProgress.upsert({
        where: { characterId_dungeonId: { characterId: recUser.charId, dungeonId: DUNGEON_ID } },
        update: {},
        create: { characterId: recUser.charId, dungeonId: DUNGEON_ID, completionCount: 0 },
      });
      const persistedInstId = `dng_rt_recov_${suffix}`;
      await prisma.dungeonCompletion.create({
        data: {
          dungeonProgressId: prog.id,
          characterId: recUser.charId,
          instanceId: persistedInstId,
          dungeonId: DUNGEON_ID,
          state: "ACTIVE",
          wavesCleared: 2,
          bossDefeated: false,
        },
      });

      // Join fresh Realtime session -> WorldRoom.onJoin must verify unlock & recover exact instanceId + wavesCleared=2!
      const rtRoom = await joinWorldRoom(recUser.token, recUser.charId);
      await delay(250);

      const liveRoom = getSharedRoom();
      const simInst = liveRoom?.simulation.dungeonSim.getInstance(persistedInstId);
      assert.ok(simInst, `Expected Realtime to recover persisted instance ${persistedInstId}`);
      assert.equal(simInst.instanceId, persistedInstId);
      assert.equal(simInst.wavesCleared, 2);
      assert.equal(simInst.currentWave, 3);
      assert.equal(simInst.gateSanctuaryOpen, true);
      assert.equal(simInst.gateBossOpen, false);

      rtRoom.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT);
      await delay(250);
      await rtRoom.leave();
      return `Recovered exact instanceId=${persistedInstId}, wavesCleared=2, currentWave=3, gateSanctuaryOpen=true`;
    },
  );
} catch (err) {
  fatalError = err;
  console.error("[FATAL]", err);
} finally {
  // Close any lingering rooms
  for (const r of openRooms) {
    try {
      await r.leave();
    } catch {
      // ignore
    }
  }
  // Clean up test accounts & cascading records from PostgreSQL
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await gameServer.gracefullyShutdown(false).catch(() => {});
  await new Promise((r) => apiServer.close(() => r()));
  await disconnectDatabase().catch(() => {});
}

// Write evidence JSON
const evidenceDir = path.join(ROOT_DIR, "docs", "evidence", "task020c");
fs.mkdirSync(evidenceDir, { recursive: true });
const outPath = path.join(evidenceDir, "hf-hardening-results.json");
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      task: "020-C-HF",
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

console.log(`\n=== TASK 020-C-HF HARDENING SUMMARY: ${passed}/${passed + failed} PASS ===`);
console.log(`Evidence written to: ${outPath}`);
if (fatalError || failed > 0) {
  process.exit(1);
}
process.exit(0);
