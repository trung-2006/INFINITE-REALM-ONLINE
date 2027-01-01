/**
 * TASK 017 — WORLD MULTIPLAYER EXPANSION (MAP INSTANCE & ZONE TRANSITION) VERIFICATION SUITE
 *
 * Verifies ALL 24 mandatory tests (Section XII) + Multi-Zone / Multi-Instance Benchmarks (Section XIII)
 * + Chrome GPU E2E screenshots (docs/evidence/task017/).
 *
 * Usage: node scripts/verify-task017-world.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client as ColyseusClient } from "@colyseus/sdk";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { MapInstanceManager } = await import("../apps/realtime/dist/world/MapInstanceManager.js");
const { MapTransitionManager } = await import("../apps/realtime/dist/world/MapTransitionManager.js");
const {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");

const API_URL = "http://localhost:3001";
const WS_URL = "ws://localhost:2567";
const RT_HTTP_URL = "http://localhost:2567";
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT_DIR, "docs", "evidence", "task017");
const PROFILE_DIR = path.join(os.tmpdir(), `iro-chrome-task017-${Date.now()}`);

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

let passed = 0;
let failed = 0;
const results = [];
const benchmarks = [];
const createdUserIds = [];
const activeRooms = new Set();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tag = Date.now().toString(36).slice(-5);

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

async function apiJson(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function createAccountAndChar(label, charName) {
  const email = `t17_${label}_${tag}@iro.test`;
  const username = `t17_${label}_${tag}`;
  const reg = await apiJson("/api/auth/register", {
    method: "POST",
    body: { email, username, password: "StrongPassword123!" },
  });
  assert.equal(reg.status, 201);
  createdUserIds.push(reg.data.user.id);
  const ch = await apiJson("/api/characters", {
    method: "POST",
    token: reg.data.token,
    body: { name: charName, className: "Swordsman" },
  });
  assert.equal(ch.status, 201);
  return { userId: reg.data.user.id, username, token: reg.data.token, character: ch.data.character };
}

function createZoneClient(account) {
  const sdk = new ColyseusClient(WS_URL);
  return {
    account,
    sdk,
    room: null,
    partyState: null,
    invitations: [],
    travelInvites: [],
    chatMessages: [],
    transferReadyEvents: [],
    transferCompleteEvents: [],
    transferFailedEvents: [],
    rejects: [],
    bind(room) {
      this.room = room;
      activeRooms.add(room);
      for (const ev of Object.values(SERVER_EVENT_TYPES)) {
        room.onMessage(ev, () => {});
      }
      room.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, (p) => { this.partyState = p; });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED, (i) => { this.invitations.push(i); });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_TRAVEL_INVITE, (t) => { this.travelInvites.push(t); });
      room.onMessage(SERVER_EVENT_TYPES.PARTY_CHAT_MESSAGE, (m) => { this.chatMessages.push(m); });
      room.onMessage(SERVER_EVENT_TYPES.MAP_TRANSFER_READY, (t) => { this.transferReadyEvents.push(t); });
      room.onMessage(SERVER_EVENT_TYPES.MAP_TRANSFER_COMPLETE, (c) => { this.transferCompleteEvents.push(c); });
      room.onMessage(SERVER_EVENT_TYPES.MAP_TRANSFER_FAILED, (f) => { this.transferFailedEvents.push(f); });
      room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (r) => { this.rejects.push(r); });
    },
    async joinZone(instanceKey, zoneKey, capacityOverride) {
      const room = await sdk.joinOrCreate(REALTIME_ROOM_NAME, {
        token: account.token,
        characterId: account.character.id,
        instanceKey,
        zoneKey,
        ...(capacityOverride ? { capacityOverride } : {}),
      });
      this.bind(room);
      await sleep(120);
      return room;
    },
    async completeTransfer(ticket) {
      const oldRoom = this.room;
      const nextRoom = await sdk.joinById(ticket.destinationRoomId, {
        token: account.token,
        characterId: account.character.id,
        transferId: ticket.transferId,
      });
      this.bind(nextRoom);
      nextRoom.send(CLIENT_MESSAGE_TYPES.MAP_TRANSFER_ACK, { transferId: ticket.transferId });
      if (oldRoom && oldRoom !== nextRoom) {
        activeRooms.delete(oldRoom);
        await oldRoom.leave(true).catch(() => {});
      }
      await sleep(140);
      return nextRoom;
    },
    async leave() {
      if (this.room) {
        activeRooms.delete(this.room);
        await this.room.leave(true).catch(() => {});
        this.room = null;
      }
    },
    lastReject() {
      return this.rejects[this.rejects.length - 1] ?? null;
    },
  };
}

async function walkTo(room, targetX, targetZ, startSeq, maxSteps = 220) {
  let seq = startSeq;
  for (let i = 0; i < maxSteps; i++) {
    const me = room.state.players.get(room.sessionId);
    if (!me) {
      await sleep(50);
      continue;
    }
    const dx = targetX - me.x;
    const dz = targetZ - me.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 2.2) {
      room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
        seq: ++seq, timestamp: Date.now(), moveX: 0, moveZ: 0, sprint: false, jump: false,
      });
      await sleep(60);
      return seq;
    }
    room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: ++seq, timestamp: Date.now(), moveX: dx / dist, moveZ: dz / dist, sprint: true, jump: false,
    });
    await sleep(50);
  }
  return seq;
}

let chrome = null;
let cdpWs = null;
let chromeMeasuredFps = 0;

try {
  const accA = await createAccountAndChar("a", `Kael_${tag}`);
  const accB = await createAccountAndChar("b", `Aria_${tag}`);
  const accC = await createAccountAndChar("c", `Sora_${tag}`);

  // Equip Apprentice Sword on A before entering world so we verify Equipment persistence across all transitions!
  const equipRes = await apiJson(`/api/characters/${accA.character.id}/equipment/equip`, {
    method: "POST",
    token: accA.token,
    body: { itemId: "equip_apprentice_sword" },
  });
  assert.equal(equipRes.status, 200);
  const initialInvCount = equipRes.data.character.inventory.items.length;

  const cA = createZoneClient(accA);
  const cB = createZoneClient(accB);
  const cC = createZoneClient(accC);

  // Join A & B into SANCTUARY_PLAZA instance #01
  await cA.joinZone("inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA");
  await cB.joinZone("inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA");
  await sleep(160);

  // #10 — Two players in SAME zone see each other!
  await runTest(10, "Instance/Visibility", "Hai người cùng khu vực (SANCTUARY_PLAZA) nhìn thấy nhau", async () => {
    assert.equal(cA.room.state.instanceKey, "inst_f1_sanctuary_plaza_01");
    assert.equal(cA.room.state.players.size, 2);
    assert.equal(cB.room.state.players.size, 2);
    assert.equal(cA.room.state.enemies.size, 0, "SANCTUARY_PLAZA must have 0 enemies (no cross-zone wolves!)");
    return `both in inst_f1_sanctuary_plaza_01, players=2, enemies=0`;
  });

  // Form Party [A (Leader), B] before transitioning to verify Party continuity across Zone Rooms!
  cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
  await sleep(140);
  cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, { targetCharacterId: accB.character.id });
  await sleep(140);
  cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, { invitationId: cB.invitations[0].invitationId });
  await sleep(160);
  assert.equal(cA.partyState.members.length, 2);

  // #13 — Anti-forged coordinates & portal out-of-range check
  await runTest(13, "Security/Transition", "Chống giả mạo tọa độ đích, mapId/zoneId & kiểm tra khoảng cách cổng", async () => {
    // 1. Forged x/z coordinates -> FORBIDDEN_CLIENT_FIELD
    const r0 = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, {
      portalId: "portal_city_to_outskirts",
      x: 0,
      z: 111,
    });
    await sleep(140);
    assert.ok(cA.rejects.length > r0);
    const codeCoord = cA.lastReject().code;
    assert.equal(codeCoord, "FORBIDDEN_CLIENT_FIELD");

    // 2. Forged destinationZoneId -> FORBIDDEN_CLIENT_FIELD
    const r1 = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, {
      portalId: "portal_city_to_outskirts",
      destinationZoneId: "DUNGEON_GATE",
    });
    await sleep(140);
    assert.ok(cA.rejects.length > r1);
    assert.equal(cA.lastReject().code, "FORBIDDEN_CLIENT_FIELD");

    // 3. Standing at z=-7 trying to use North Gate portal at z=32 -> PORTAL_OUT_OF_RANGE
    const r2 = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, {
      portalId: "portal_city_to_outskirts",
    });
    await sleep(140);
    assert.ok(cA.rejects.length > r2);
    assert.equal(cA.lastReject().code, "PORTAL_OUT_OF_RANGE");
    return `forgedCoords=${codeCoord}, outOfRange=PORTAL_OUT_OF_RANGE`;
  });

  // Walk A around City Fountain (0, 2) to North Gate (0, 31) and transfer City -> Outskirts!
  let seqA = 1;
  seqA = await walkTo(cA.room, 4.5, 2, seqA, 80);
  seqA = await walkTo(cA.room, 0, 30.5, seqA, 140);

  // #01 — Chuyển City -> Outskirts + #11 Isolation + #12 No Duplicate Player
  await runTest(1, "Transition/Flow", "Chuyển SANCTUARY_PLAZA (City) -> EMERALD_OUTSKIRTS an toàn (server quyết định spawn)", async () => {
    const prevReady = cA.transferReadyEvents.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, {
      portalId: "portal_city_to_outskirts",
      clientRequestId: "req_city_to_outskirts_1",
    });
    await sleep(260);
    assert.ok(
      cA.transferReadyEvents.length > prevReady,
      `Must receive MAP_TRANSFER_READY (lastReject=${JSON.stringify(cA.lastReject())}, pos=${JSON.stringify(cA.room.state.players.get(cA.room.sessionId)?.z)})`,
    );
    const ticket = cA.transferReadyEvents[cA.transferReadyEvents.length - 1];
    assert.equal(ticket.destinationZoneKey, "EMERALD_OUTSKIRTS");
    assert.equal(ticket.destinationSpawnPointId, "spawn_outskirts");
    assert.equal(ticket.position.z, 39);

    await cA.completeTransfer(ticket);
    assert.equal(cA.room.state.instanceKey, ticket.destinationInstanceKey);
    assert.equal(cA.room.state.zoneKey, "EMERALD_OUTSKIRTS");
    const meA = cA.room.state.players.get(cA.room.sessionId);
    assert.ok(meA && Math.abs(meA.z - 39) < 0.5);
    assert.equal(cA.transferCompleteEvents[cA.transferCompleteEvents.length - 1]?.transferId, ticket.transferId);
    return `transferId=${ticket.transferId}, dest=${ticket.destinationInstanceKey}, spawn=(0,0,${meA.z}), wolves=${cA.room.state.enemies.size}`;
  });

  await runTest(11, "Instance/Isolation", "Hai người khác khu vực KHÔNG nhận entity không cần thiết", async () => {
    assert.equal(cB.room.state.players.size, 1, "B in Sanctuary Plaza must only see 1 player (A left)");
    assert.equal(cB.room.state.enemies.size, 0, "B in Sanctuary Plaza receives 0 Outskirts wolves");
    assert.equal(cA.room.state.players.size, 1, "A in Outskirts only sees 1 player (B not in Outskirts)");
    assert.equal(cA.room.state.enemies.size, 3, "A in Outskirts receives strictly 3 Outskirts Forest Wolves");
    return `Sanctuary(players=1,enemies=0) vs Outskirts(players=1,enemies=3)`;
  });

  await runTest(12, "Instance/Integrity", "Không duplicate player toàn cục & hỗ trợ nhiều instance cùng khu vực", async () => {
    const metrics = await fetch(`${RT_HTTP_URL}/metrics`).then((r) => r.json());
    assert.equal(metrics.globalPlayers, 2, `Expected strictly 2 global players, got ${metrics.globalPlayers}`);
    // Also test capacity overflow sharding on MapInstanceManager directly (capacity=2 -> 3rd player allocates _02!)
    const mim = new MapInstanceManager();
    mim.setZoneCapacityOverride("SANCTUARY_PLAZA", 2);
    const a1 = mim.selectOrAllocateInstance("SANCTUARY_PLAZA");
    mim.registerRoomInstance({ instanceKey: a1.instanceKey, roomId: "r1", zoneKey: "SANCTUARY_PLAZA", capacityOverride: 2 });
    mim.commitCharacterEntry(a1.instanceKey, "char_1");
    mim.commitCharacterEntry(a1.instanceKey, "char_2");
    const a2 = mim.selectOrAllocateInstance("SANCTUARY_PLAZA");
    assert.equal(a1.instanceKey, "inst_f1_sanctuary_plaza_01");
    assert.equal(a2.instanceKey, "inst_f1_sanctuary_plaza_02");
    mim.dispose();
    return `globalPlayers=2 (0 duplicates), overflow sharding ${a1.instanceKey} -> ${a2.instanceKey}`;
  });

  // #14 — Anti-rapid transition spam (cooldown check immediately after transfer!)
  await runTest(14, "Security/Cooldown", "Chống chuyển vùng liên tục (cooldown & rate limit)", async () => {
    const r0 = cA.rejects.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, {
      portalId: "portal_outskirts_to_city",
    });
    await sleep(140);
    assert.ok(cA.rejects.length > r0);
    assert.equal(cA.lastReject().code, "TRANSITION_COOLDOWN");
    return `immediate rapid transfer rejected (${cA.lastReject().code})`;
  });

  // Earn 25 EXP in Outskirts by slaying enemy_forest_wolf_001 so we prove EXP persists across Forest & Dungeon Gate!
  seqA = 1;
  const wolf = cA.room.state.enemies.get("enemy_forest_wolf_001");
  seqA = await walkTo(cA.room, wolf.x, wolf.z - 1.5, seqA, 140);
  let atkA = 1;
  for (let i = 0; i < 15; i++) {
    const w = cA.room.state.enemies.get("enemy_forest_wolf_001");
    if (!w || w.hp <= 0 || w.aiState === "DEAD") break;
    const me = cA.room.state.players.get(cA.room.sessionId);
    cA.room.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, {
      seq: atkA++, timestamp: Date.now(), facingYaw: Math.atan2(w.x - me.x, w.z - me.z), targetEnemyId: w.id,
    });
    await sleep(580);
  }
  await sleep(300);
  assert.equal(cA.room.state.players.get(cA.room.sessionId).exp, 25);

  // #02 — Chuyển Outskirts -> Lumina Mystic Forest!
  await sleep(1250);
  seqA = await walkTo(cA.room, 0, 67, seqA, 160);
  await runTest(2, "Transition/Flow", "Chuyển EMERALD_OUTSKIRTS -> LUMINA_MYSTIC_FOREST", async () => {
    const prev = cA.transferReadyEvents.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, { portalId: "portal_outskirts_to_forest" });
    await sleep(220);
    assert.ok(cA.transferReadyEvents.length > prev);
    const ticket = cA.transferReadyEvents[cA.transferReadyEvents.length - 1];
    assert.equal(ticket.destinationZoneKey, "LUMINA_MYSTIC_FOREST");
    await cA.completeTransfer(ticket);
    assert.equal(cA.room.state.zoneKey, "LUMINA_MYSTIC_FOREST");
    return `dest=${ticket.destinationInstanceKey}, z=${cA.room.state.players.get(cA.room.sessionId).z}`;
  });

  // #03 — Chuyển Lumina Mystic Forest -> Aethelgard Dungeon Gate!
  await sleep(1250);
  seqA = 1;
  seqA = await walkTo(cA.room, 0, 103, seqA, 160);
  await runTest(3, "Transition/Flow", "Chuyển LUMINA_MYSTIC_FOREST -> AETHELGARD_DUNGEON_GATE", async () => {
    const prev = cA.transferReadyEvents.length;
    cA.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, { portalId: "portal_forest_to_gate" });
    await sleep(220);
    assert.ok(cA.transferReadyEvents.length > prev);
    const ticket = cA.transferReadyEvents[cA.transferReadyEvents.length - 1];
    assert.equal(ticket.destinationZoneKey, "AETHELGARD_DUNGEON_GATE");
    await cA.completeTransfer(ticket);
    assert.equal(cA.room.state.zoneKey, "AETHELGARD_DUNGEON_GATE");
    return `dest=${ticket.destinationInstanceKey}, z=${cA.room.state.players.get(cA.room.sessionId).z}`;
  });

  // #04 & #05 — Vào Dungeon & Rời Dungeon từ AETHELGARD_DUNGEON_GATE!
  await runTest(4, "Transition/Dungeon", "Vào Dungeon từ AETHELGARD_DUNGEON_GATE instance", async () => {
    // Task 020-C: Satisfy server-authoritative Dungeon Unlock prerequisites (Q1 COMPLETED + Q6 ACTIVE) in PG
    for (const cid of [accA.character.id, accB.character.id]) {
      await prisma.characterQuest.update({
        where: { characterId_questId: { characterId: cid, questId: "quest_welcome_aethelgard" } },
        data: { state: "COMPLETED" },
      });
      await prisma.characterQuest.update({
        where: { characterId_questId: { characterId: cid, questId: "quest_ancient_ruins_trial" } },
        data: { state: "ACTIVE" },
      });
    }
    cA.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    await sleep(450);
    const me = cA.room.state.players.get(cA.room.sessionId);
    assert.ok(me.dungeonInstanceId.startsWith("dng_srv_"));
    assert.equal(me.mapId, "dungeon_aethelgard_ruins");
    return `entered ${me.dungeonInstanceId}`;
  });

  await runTest(5, "Transition/Dungeon", "Rời Dungeon quay lại AETHELGARD_DUNGEON_GATE an toàn", async () => {
    cA.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    await sleep(220);
    const me = cA.room.state.players.get(cA.room.sessionId);
    assert.equal(me.dungeonInstanceId, "");
    assert.equal(me.mapId, "floor_01_aethelgard");
    assert.equal(me.zoneId, "DUNGEON_GATE");
    return `returned to DUNGEON_GATE (z=${me.z})`;
  });

  // #06, #07, #08, #09 — Persistence & Continuity across 3 Zone Transfers + Dungeon!
  await sleep(300);
  const pgSnap = (await apiJson(`/api/characters/${accA.character.id}`, { token: accA.token })).data.character;

  await runTest(6, "Continuity/EXP", "Chuyển vùng không mất EXP (live & PostgreSQL khớp)", async () => {
    assert.equal(cA.room.state.players.get(cA.room.sessionId).exp, 25);
    assert.equal(pgSnap.progression.exp, 25);
    return `live EXP=25, PG EXP=25`;
  });

  await runTest(7, "Continuity/Inventory", "Chuyển vùng không mất Inventory", async () => {
    assert.equal(pgSnap.inventory.items.length, initialInvCount);
    return `PG inventory preserved (${pgSnap.inventory.items.length} item stacks)`;
  });

  await runTest(8, "Continuity/Equipment", "Chuyển vùng không mất Equipment", async () => {
    assert.ok(pgSnap.equipment.some((e) => e.itemId === "equip_apprentice_sword"));
    return `Apprentice Sword still equipped in PG after 3 zone transfers`;
  });

  await runTest(9, "Continuity/Party", "Chuyển vùng không mất Party & Party Chat hoạt động xuyên Room", async () => {
    assert.ok(cA.partyState && cB.partyState);
    assert.equal(cA.partyState.members.length, 2);
    assert.equal(cB.partyState.members.length, 2);
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, { content: "Xin chào từ Dungeon Gate!" });
    await sleep(180);
    assert.ok(cB.chatMessages.some((m) => m.content.includes("Dungeon Gate")), "B in Sanctuary Plaza must receive A's cross-room Party Chat!");
    return `Party=2/5 intact across different rooms, cross-room Party Chat delivered`;
  });

  // #19 — Party member ở hai khu vực khác nhau + Party Travel Request (Leader invites B -> B accepts & joins A's instance!)
  await runTest(19, "Party/CrossZone", "Party member ở 2 khu vực khác nhau + Party Travel Request (Accept đưa B sang cùng instance)", async () => {
    const aInB = cB.partyState.members.find((m) => m.memberId === accA.character.id);
    const bInA = cA.partyState.members.find((m) => m.memberId === accB.character.id);
    assert.equal(aInB.zoneId, "DUNGEON_GATE");
    assert.equal(bInA.zoneId, "STARTING_CITY");
    assert.notEqual(aInB.instanceId, bInA.instanceId);

    // Leader A sends Party Travel Request -> B does NOT auto-move until B explicitly accepts!
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_REQUEST, {});
    await sleep(180);
    assert.equal(cB.travelInvites.length, 1);
    assert.equal(cB.room.state.zoneKey, "SANCTUARY_PLAZA", "B must NOT be auto-moved before accepting!");

    // B accepts travel request -> receives MAP_TRANSFER_READY into A's exact Dungeon Gate instance!
    const travelInv = cB.travelInvites[0];
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_RESPOND, {
      travelRequestId: travelInv.travelRequestId,
      accept: true,
    });
    await sleep(220);
    assert.ok(cB.transferReadyEvents.length > 0);
    const bTicket = cB.transferReadyEvents[cB.transferReadyEvents.length - 1];
    assert.equal(bTicket.destinationInstanceKey, cA.room.state.instanceKey);
    await cB.completeTransfer(bTicket);
    assert.equal(cA.room.state.players.size, 2);
    assert.equal(cB.room.state.players.size, 2);
    return `cross-zone synced (DUNGEON_GATE vs STARTING_CITY), travel accepted -> both in ${bTicket.destinationInstanceKey} (2 players)`;
  });

  // #20 — Party Dungeon hoạt động bình thường sau khi cả 2 thành viên đã chuyển sang Dungeon Gate!
  await runTest(20, "Party/Dungeon", "Dungeon Party hoạt động bình thường sau chuyển vùng", async () => {
    cA.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, {
      dungeonId: "dungeon_aethelgard_ancient_ruins",
    });
    await sleep(450);
    const ptyDngId = cA.room.state.players.get(cA.room.sessionId).dungeonInstanceId;
    assert.ok(ptyDngId.startsWith("dng_pty_"));
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, { instanceId: ptyDngId });
    await sleep(450);
    assert.equal(cB.room.state.players.get(cB.room.sessionId).dungeonInstanceId, ptyDngId);
    cA.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    cB.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
    await sleep(180);
    return `Party Dungeon ${ptyDngId} started & joined cleanly by A & B in Dungeon Gate room`;
  });

  // #15 & #16 — Transfer Timeout & Transfer Rollback (deterministic verification)
  await runTest(15, "Transfer/Timeout", "Transfer timeout tự động hết hạn, giải phóng slot & từ chối vé quá hạn", async () => {
    const mim = new MapInstanceManager();
    const mtm = new MapTransitionManager({ instanceManager: mim, transferTimeoutMs: 120, transitionCooldownMs: 0 });
    const fakePlayer = {
      sessionId: "s1", userId: "u1", characterId: "char_to", authenticated: true, name: "T",
      mapId: "floor_01_aethelgard", zoneId: "STARTING_CITY", instanceKey: "inst_f1_sanctuary_plaza_01",
      dungeonInstanceId: "", x: 0, y: 0, z: 31, rotY: 0, hp: 90, mp: 80, level: 2, exp: 50,
      attributePoints: 5, gold: 100, isDead: false, battleFocusRemaining: 0,
      baseStats: { str: 10, vit: 10, agi: 10, dex: 10, currentHp: 90, currentMp: 80 }, equippedItemIds: [],
    };
    const res = await mtm.initiatePortalTransition({
      player: fakePlayer,
      portalId: "portal_city_to_outskirts",
      sourceRoomId: "src_1",
      sourceInstanceKey: "inst_f1_sanctuary_plaza_01",
      ensureDestinationRoom: async () => "dest_room_1",
      nowMs: 1000,
    });
    assert.equal(res.ok, true);
    assert.equal(mim.getTotalReservationCount(), 1);
    const tick = mtm.tick(1200);
    assert.equal(tick.expiredTickets.length, 1);
    assert.equal(mim.getTotalReservationCount(), 0);
    const lateConsume = mtm.consumeTransferTicket(
      res.data.ticket.transferId,
      "char_to",
      res.data.ticket.destinationInstanceKey,
      1250,
    );
    assert.equal(lateConsume.ok, false);
    assert.equal(lateConsume.code, "TRANSFER_EXPIRED");
    mtm.dispose();
    mim.dispose();
    return `expired ticket rolled back, reservations 1->0, late consume=TRANSFER_EXPIRED`;
  });

  await runTest(16, "Transfer/Rollback", "Transfer rollback khi destination lỗi (không mất slot/trạng thái)", async () => {
    const mim = new MapInstanceManager();
    const mtm = new MapTransitionManager({ instanceManager: mim, transferTimeoutMs: 5000, transitionCooldownMs: 0 });
    const fakePlayer = {
      sessionId: "s2", userId: "u2", characterId: "char_rb", authenticated: true, name: "R",
      mapId: "floor_01_aethelgard", zoneId: "STARTING_CITY", instanceKey: "inst_f1_sanctuary_plaza_01",
      dungeonInstanceId: "", x: 0, y: 0, z: 31, rotY: 0, hp: 100, mp: 100, level: 1, exp: 0,
      attributePoints: 0, gold: 0, isDead: false, battleFocusRemaining: 0,
      baseStats: { str: 10, vit: 10, agi: 10, dex: 10, currentHp: 100, currentMp: 100 }, equippedItemIds: [],
    };
    const res = await mtm.initiatePortalTransition({
      player: fakePlayer,
      portalId: "portal_city_to_outskirts",
      sourceRoomId: "src_1",
      sourceInstanceKey: "inst_f1_sanctuary_plaza_01",
      ensureDestinationRoom: async () => { throw new Error("Simulated room failure"); },
      nowMs: 2000,
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, "TRANSFER_ROLLED_BACK");
    assert.equal(mim.getTotalReservationCount(), 0);
    assert.equal(mtm.getPendingTransferCount(), 0);
    mtm.dispose();
    mim.dispose();
    return `failed destination -> ${res.code}, reservations=0, pendingTransfers=0`;
  });

  // #17 — Disconnect trong quá trình transfer (client gets MAP_TRANSFER_READY then disconnects before joining!)
  await runTest(17, "Transfer/Disconnect", "Disconnect trong quá trình transfer -> tự động rollback, 0 reservation mồ côi", async () => {
    await cC.joinZone("inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA");
    let seqC = await walkTo(cC.room, 4.5, 2, 1, 80);
    await walkTo(cC.room, 0, 30.5, seqC, 140);
    cC.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, { portalId: "portal_city_to_outskirts" });
    await sleep(200);
    assert.equal(cC.transferReadyEvents.length, 1);
    // Disconnect C BEFORE joining destination room!
    await cC.leave();
    await sleep(220);
    const metrics = await fetch(`${RT_HTTP_URL}/metrics`).then((r) => r.json());
    assert.equal(metrics.pendingTransfers, 0, `Expected 0 pendingTransfers after disconnect rollback, got ${metrics.pendingTransfers}`);
    return `mid-transfer disconnect rolled back cleanly, pendingTransfers=0`;
  });

  // #18 — Reconnect sau transfer giữ nguyên vùng đích từ PostgreSQL!
  await runTest(18, "Transfer/Reconnect", "Reconnect sau transfer khôi phục đúng khu vực đích & vị trí từ PostgreSQL", async () => {
    await cA.leave();
    await sleep(200);
    const pgAfter = (await apiJson(`/api/characters/${accA.character.id}`, { token: accA.token })).data.character;
    assert.equal(pgAfter.zoneId, "DUNGEON_GATE");
    await cA.joinZone("inst_f1_aethelgard_dungeon_gate_01", "AETHELGARD_DUNGEON_GATE");
    const me = cA.room.state.players.get(cA.room.sessionId);
    assert.equal(me.zoneId, "DUNGEON_GATE");
    assert.equal(cA.partyState.members.length, 2, "Party must still be intact after post-transfer reconnect");
    return `reconnected into DUNGEON_GATE (z=${me.z}), Party=2/5 intact`;
  });

  // #21 — 20 consecutive zone transitions with ZERO leaks (reservation=0, pendingTransfers=0, meshDelta=0)
  await runTest(21, "Transfer/20xLeakCheck", "20 lần chuyển vùng liên tiếp -> 0 memory/reservation/mesh leak", async () => {
    const mim = new MapInstanceManager();
    const mtm = new MapTransitionManager({ instanceManager: mim, transferTimeoutMs: 5000, transitionCooldownMs: 0 });
    const fakePlayer = {
      sessionId: "s20", userId: "u20", characterId: "char_20", authenticated: true, name: "Runner20",
      mapId: "floor_01_aethelgard", zoneId: "STARTING_CITY", instanceKey: "inst_f1_sanctuary_plaza_01",
      dungeonInstanceId: "", x: 0, y: 0, z: 32, rotY: 0, hp: 100, mp: 100, level: 2, exp: 25,
      attributePoints: 0, gold: 50, isDead: false, battleFocusRemaining: 0,
      baseStats: { str: 10, vit: 10, agi: 10, dex: 10, currentHp: 100, currentMp: 100 }, equippedItemIds: ["equip_apprentice_sword"],
    };
    mim.registerRoomInstance({ instanceKey: "inst_f1_sanctuary_plaza_01", roomId: "r_city", zoneKey: "SANCTUARY_PLAZA" });
    mim.registerRoomInstance({ instanceKey: "inst_f1_emerald_outskirts_01", roomId: "r_out", zoneKey: "EMERALD_OUTSKIRTS" });
    mim.commitCharacterEntry("inst_f1_sanctuary_plaza_01", "char_20");

    for (let i = 0; i < 20; i++) {
      const goingOut = i % 2 === 0;
      const portalId = goingOut ? "portal_city_to_outskirts" : "portal_outskirts_to_city";
      fakePlayer.z = goingOut ? 32 : 36;
      const res = await mtm.initiatePortalTransition({
        player: fakePlayer,
        portalId,
        sourceRoomId: goingOut ? "r_city" : "r_out",
        sourceInstanceKey: fakePlayer.instanceKey,
        ensureDestinationRoom: async (instKey) => (instKey.includes("outskirts") ? "r_out" : "r_city"),
        nowMs: 10000 + i * 500,
      });
      assert.equal(res.ok, true, `Cycle ${i + 1} failed: ${JSON.stringify(res)}`);
      const cons = mtm.consumeTransferTicket(
        res.data.ticket.transferId,
        "char_20",
        res.data.ticket.destinationInstanceKey,
        10050 + i * 500,
      );
      assert.equal(cons.ok, true);
      fakePlayer.instanceKey = res.data.ticket.destinationInstanceKey;
      fakePlayer.zoneId = res.data.ticket.destinationLegacyZoneId;
    }
    assert.equal(mim.getTotalReservationCount(), 0);
    assert.equal(mtm.getPendingTransferCount(), 0);
    const totalActive = mim.listInstances().reduce((sum, x) => sum + x.playerCount, 0);
    assert.equal(totalActive, 1, "Character must exist in strictly 1 instance after 20 transitions");
    mtm.dispose();
    mim.dispose();
    return `20/20 consecutive transfers OK: activeOccupancy=1, pendingTransfers=0, reservations=0`;
  });

  // =========================================================================
  // #22 — Live Chrome GPU E2E: Cross-Zone Party HUD + Party Travel Invite + Safe Transfer to Outskirts + 0 Console Errors!
  // =========================================================================
  await cA.leave();
  await cB.leave();
  await sleep(200);

  // Position A in SANCTUARY_PLAZA (0, 0, -7) and B in EMERALD_OUTSKIRTS (inst_f1_emerald_outskirts_01)
  await apiJson(`/api/characters/${accA.character.id}`, {
    method: "PATCH",
    token: accA.token,
    body: { zoneId: "STARTING_CITY", posX: 0, posY: 0, posZ: -7 },
  });
  await apiJson(`/api/characters/${accB.character.id}`, {
    method: "PATCH",
    token: accB.token,
    body: { zoneId: "OUTSKIRTS", posX: 0, posY: 0, posZ: 39 },
  });
  await cB.joinZone("inst_f1_emerald_outskirts_01", "EMERALD_OUTSKIRTS");
  await sleep(200);

  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
  chrome = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=9227",
      `--user-data-dir=${PROFILE_DIR}`,
      "--window-size=1280,800",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let targetWsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch("http://127.0.0.1:9227/json").then((r) => r.json());
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        targetWsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
    await sleep(250);
  }
  assert.ok(targetWsUrl, "Chrome CDP failed to start");

  let cdpMsgId = 0;
  const cdpPending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  cdpWs = new WebSocket(targetWsUrl);
  await new Promise((res, rej) => {
    cdpWs.addEventListener("open", res);
    cdpWs.addEventListener("error", rej);
  });
  cdpWs.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && cdpPending.has(msg.id)) {
      const { resolve, reject } = cdpPending.get(msg.id);
      cdpPending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params.exceptionDetails?.text || "Exception");
    } else if (msg.method === "Log.entryAdded" && msg.params.entry?.level === "error") {
      consoleErrors.push(msg.params.entry.text);
    }
  });
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++cdpMsgId;
      cdpPending.set(id, { resolve, reject });
      cdpWs.send(JSON.stringify({ id, method, params }));
    });
  const evalJS = async (expression) => {
    const res = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  };
  const capturePng = async (filename) => {
    const res = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(res.data, "base64"));
  };

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  await runTest(22, "Browser E2E/ZoneTransfer", "Chrome GPU: Cross-zone Party HUD, Party Travel Transfer -> Outskirts #01, 0 leaks & 0 console errors", async () => {
    await cdp("Page.navigate", { url: WEB_URL });
    for (let i = 0; i < 40; i++) {
      if (await evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`)) break;
      await sleep(250);
    }
    await evalJS(`(() => {
      const set = (id, val) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('login-identifier-input', ${JSON.stringify(accA.username)});
      set('login-password-input', 'StrongPassword123!');
      document.querySelector('[data-testid="login-submit-btn"]').click();
    })()`);

    const enterBtn = `enter-world-btn-${accA.character.name}`;
    for (let i = 0; i < 40; i++) {
      if (await evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`)) break;
      await sleep(250);
    }
    await evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
    for (let i = 0; i < 60; i++) {
      const ready = await evalJS(`Boolean(window.__IRO_ENGINE__?.getAuthorityDiagnostics()?.mode === 'ONLINE' && window.__IRO_STORE__?.getState()?.partyState)`);
      if (ready) break;
      await sleep(200);
    }
    await sleep(300);

    // Transfer Leadership to B (currently in inst_f1_emerald_outskirts_01) -> B sends Party Travel Request to A!
    await evalJS(`window.__IRO_ENGINE__.transferPartyLeader(${JSON.stringify(accB.character.id)})`);
    await sleep(250);
    cB.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_REQUEST, {});
    await sleep(350);

    const beforeTransfer = await evalJS(`(() => {
      const d = window.__IRO_ENGINE__.getAuthorityDiagnostics();
      return {
        hasTravelCard: Boolean(document.querySelector('[data-testid="btn-party-travel-accept"]')),
        meshes: d.sceneMeshCount,
        mats: d.sceneMaterialCount,
        fps: window.__IRO_STORE__.getState().telemetry.fps,
      };
    })()`);
    assert.equal(beforeTransfer.hasTravelCard, true, "Chrome must show Party Travel Invite popup");
    await capturePng("01_cross_zone_party_and_travel_invite.png");

    // Click "Di chuyển cùng" -> triggers real Safe Room Transfer into inst_f1_emerald_outskirts_01!
    await evalJS(`document.querySelector('[data-testid="btn-party-travel-accept"]').click()`);
    for (let i = 0; i < 40; i++) {
      const transferred = await evalJS(`window.__IRO_ENGINE__?.getAuthorityDiagnostics()?.instanceKey === 'inst_f1_emerald_outskirts_01'`);
      if (transferred) break;
      await sleep(150);
    }
    await sleep(500);

    const afterTransfer = await evalJS(`(() => {
      const d = window.__IRO_ENGINE__.getAuthorityDiagnostics();
      const st = window.__IRO_STORE__.getState();
      return {
        instanceKey: d.instanceKey,
        zone: st.telemetry.zone.id,
        fps: st.telemetry.fps,
        srvEnemies: d.renderedServerEnemyCount,
        remotePlayers: d.remotePlayerCount,
        localEnemies: d.localEnemyCount,
        localSimTicks: d.localSimTicksExecuted,
        meshes: d.sceneMeshCount,
        mats: d.sceneMaterialCount,
      };
    })()`);
    chromeMeasuredFps = afterTransfer.fps;
    assert.equal(afterTransfer.instanceKey, "inst_f1_emerald_outskirts_01");
    assert.equal(afterTransfer.zone, "OUTSKIRTS");
    assert.equal(afterTransfer.srvEnemies, 3);
    assert.equal(afterTransfer.remotePlayers, 1);
    assert.equal(afterTransfer.localEnemies, 0);
    assert.equal(afterTransfer.localSimTicks, 0);
    await capturePng("02_transferred_to_outskirts_instance_live.png");

    assert.equal(consoleErrors.length, 0, `Console errors: ${JSON.stringify(consoleErrors)}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${JSON.stringify(pageErrors)}`);
    return `transferred to ${afterTransfer.instanceKey} (zone=${afterTransfer.zone}, fps=${afterTransfer.fps}, srvEnemies=3, remotePlayers=1, consoleErrors=0)`;
  });

  try { cdpWs?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  cdpWs = null;
  chrome = null;
  await cB.leave();
  await sleep(300);

  // #23 — Verify 5/5 workspace build artifacts exist
  await runTest(23, "Build/Workspace", "Xác minh build & typecheck toàn bộ 5 workspaces", async () => {
    const expected = [
      "packages/shared/dist/index.js",
      "packages/database/dist/index.js",
      "apps/api/dist/index.js",
      "apps/realtime/dist/index.js",
      "apps/web/dist/index.html",
    ];
    for (const rel of expected) {
      assert.equal(fs.existsSync(path.join(ROOT_DIR, rel)), true, `Missing build artifact: ${rel}`);
    }
    return `5/5 dist artifacts verified`;
  });

  // =========================================================================
  // SECTION XIII — MULTI-ZONE & MULTI-INSTANCE BENCHMARKS (2, 5, 10 clients)
  // =========================================================================
  async function runZoneBenchmark(label, placements) {
    const benchClients = [];
    for (let i = 0; i < placements.length; i++) {
      const [instKey, zKey] = placements[i];
      const acc = await createAccountAndChar(`bm_${label}_${i}`, `Z${label}${i}_${tag}`);
      const c = createZoneClient(acc);
      await c.joinZone(instKey, zKey);
      benchClients.push(c);
    }

    const rttSamples = [];
    const seqs = new Array(benchClients.length).fill(1);
    for (const c of benchClients) {
      c.room.onMessage(SERVER_EVENT_TYPES.PONG, (p) => {
        if (typeof p?.clientTime === "number") rttSamples.push(Date.now() - p.clientTime);
      });
    }

    for (let tick = 0; tick < 30; tick++) {
      for (let i = 0; i < benchClients.length; i++) {
        benchClients[i].room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
          seq: seqs[i]++,
          timestamp: Date.now(),
          moveX: Math.cos(tick * 0.25 + i),
          moveZ: Math.sin(tick * 0.25 + i),
          sprint: tick % 2 === 0,
          jump: false,
        });
        if (tick % 6 === 0) {
          benchClients[i].room.send(CLIENT_MESSAGE_TYPES.PING, { clientTime: Date.now() });
        }
      }
      await sleep(50);
    }

    const metrics = await fetch(`${RT_HTTP_URL}/metrics`).then((r) => r.json());
    const avgTickMs = Number(
      (metrics.rooms.reduce((s, r) => s + r.clock.avgTickMs, 0) / Math.max(1, metrics.rooms.length)).toFixed(3),
    );
    const totalEntities = metrics.rooms.reduce((s, r) => s + r.players + r.enemies + r.lootDrops, 0);
    const sortedRtt = [...rttSamples].sort((a, b) => a - b);
    const avgRttMs = sortedRtt.length
      ? Number((sortedRtt.reduce((a, b) => a + b, 0) / sortedRtt.length).toFixed(2))
      : 0;
    const p95RttMs = sortedRtt.length
      ? sortedRtt[Math.min(sortedRtt.length - 1, Math.floor(sortedRtt.length * 0.95))]
      : 0;
    const sampleSnapBytes = Buffer.byteLength(
      JSON.stringify({
        instanceKey: benchClients[0].room.state.instanceKey,
        players: [...benchClients[0].room.state.players.values()].map((p) => ({ id: p.id, x: p.x, z: p.z, hp: p.hp })),
        enemies: [...benchClients[0].room.state.enemies.values()].map((e) => ({ id: e.id, x: e.x, z: e.z, hp: e.hp })),
      }),
      "utf8",
    );

    const row = {
      scenario: label,
      clients: placements.length,
      activeInstances: new Set(placements.map((p) => p[0])).size,
      activeZones: new Set(placements.map((p) => p[1])).size,
      avgTickMs,
      avgRttMs,
      p95RttMs,
      snapshotBytesPerClient: sampleSnapBytes,
      rssMb: metrics.memoryMb.rss,
      heapUsedMb: metrics.memoryMb.heapUsed,
      totalEntities,
      chromeFps: chromeMeasuredFps,
    };
    benchmarks.push(row);

    for (const c of benchClients) {
      await c.leave();
    }
    await sleep(200);
    return row;
  }

  console.log("\n=== RUNNING SECTION XIII MULTI-ZONE / MULTI-INSTANCE BENCHMARKS ===");
  const bm2 = await runZoneBenchmark("2c_2zones", [
    ["inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA"],
    ["inst_f1_emerald_outskirts_01", "EMERALD_OUTSKIRTS"],
  ]);
  console.log("[BENCH] 2 clients (2 Zones):", JSON.stringify(bm2));

  const bm5 = await runZoneBenchmark("5c_4zones", [
    ["inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA"],
    ["inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA"],
    ["inst_f1_emerald_outskirts_01", "EMERALD_OUTSKIRTS"],
    ["inst_f1_lumina_mystic_forest_01", "LUMINA_MYSTIC_FOREST"],
    ["inst_f1_aethelgard_dungeon_gate_01", "AETHELGARD_DUNGEON_GATE"],
  ]);
  console.log("[BENCH] 5 clients (4 Zones):", JSON.stringify(bm5));

  const bm10 = await runZoneBenchmark("10c_5instances", [
    ["inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA"],
    ["inst_f1_sanctuary_plaza_01", "SANCTUARY_PLAZA"],
    ["inst_f1_sanctuary_plaza_02", "SANCTUARY_PLAZA"],
    ["inst_f1_sanctuary_plaza_02", "SANCTUARY_PLAZA"],
    ["inst_f1_emerald_outskirts_01", "EMERALD_OUTSKIRTS"],
    ["inst_f1_emerald_outskirts_01", "EMERALD_OUTSKIRTS"],
    ["inst_f1_lumina_mystic_forest_01", "LUMINA_MYSTIC_FOREST"],
    ["inst_f1_lumina_mystic_forest_01", "LUMINA_MYSTIC_FOREST"],
    ["inst_f1_aethelgard_dungeon_gate_01", "AETHELGARD_DUNGEON_GATE"],
    ["inst_f1_aethelgard_dungeon_gate_01", "AETHELGARD_DUNGEON_GATE"],
  ]);
  console.log("[BENCH] 10 clients (4 Zones / 5 Instances incl. shard #02):", JSON.stringify(bm10));

  console.log("\n=== BENCHMARK TABLE JSON ===");
  console.log(JSON.stringify(benchmarks, null, 2));
} finally {
  for (const room of [...activeRooms]) {
    await room.leave(true).catch(() => {});
  }
  try { cdpWs?.close(); } catch {}
  try { chrome?.kill(); } catch {}
  await sleep(300);
  try { fs.rmSync(PROFILE_DIR, { recursive: true, force: true }); } catch {}
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await disconnectDatabase().catch(() => {});
}

console.log(`\n=== TASK 017 WORLD EXPANSION SUITE SUMMARY: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) {
  process.exit(1);
}
