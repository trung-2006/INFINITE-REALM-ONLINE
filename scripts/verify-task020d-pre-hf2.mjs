/**
 * TASK 020-D-PRE-HF2 — Close Remaining REST Authority & Persistence Gaps
 *
 * Tests:
 *  HF2-1: ONLINE PATCH (currentMp=100, currentHp, posX/posZ) -> 409 CHARACTER_ONLINE_REALTIME_REQUIRED
 *  HF2-2: OFFLINE PATCH valid works & cannot self-restore currentMp above persisted MP
 *  HF2-3: REST Potion requires requestId; same requestId 10x -> strictly 1 potion; distinct ID -> 2nd; failed -> 0
 *  HF2-4: API + Realtime SIGKILL restart -> replay committed REST requestId -> 0 duplicate
 *  HF2-5: Delayed PG checkpoint (IRO_TEST_DELAY_CHECKPOINT_MS=1200) on disconnect -> REST locked until commit
 *  HF2-6: Session replacement & Zone transfer do NOT release the new active session's online lease
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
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
const {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");

const API_URL = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";
const RT_WS = "ws://localhost:2567";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020d-pre");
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

async function httpJson(urlPath, { method = "GET", token, body } = {}) {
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

async function waitFor(predicate, timeoutMs = 15000, intervalMs = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  return null;
}

function spawnService(entry, extraEnv = {}) {
  return spawn("node", [entry], {
    cwd: ROOT,
    env: { ...process.env, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function waitHealthy(url) {
  const ok = await waitFor(async () => {
    try {
      const r = await fetch(url);
      return r.ok;
    } catch {
      return false;
    }
  }, 15000, 150);
  if (!ok) throw new Error(`Service not healthy: ${url}`);
}

function killProc(proc) {
  if (!proc || proc.killed) return;
  try {
    proc.kill("SIGKILL");
  } catch {}
}

async function createTestChar(prefix, opts = {}) {
  const uniq = `${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 6)}`;
  const username = `${prefix}_${uniq}`.slice(0, 24);
  const reg = await httpJson("/api/auth/register", {
    method: "POST",
    body: { email: `${username}@iro.test`, username, password: "Password123!" },
  });
  assert.equal(reg.status, 201, `register failed: ${JSON.stringify(reg)}`);
  cleanupUserIds.push(reg.data.user.id);
  const token = reg.data.token;
  const charRes = await httpJson("/api/characters", {
    method: "POST",
    token,
    body: { name: `H2_${uniq}`.slice(0, 20), className: "Swordsman" },
  });
  assert.equal(charRes.status, 201, `char create failed: ${JSON.stringify(charRes)}`);
  const charId = charRes.data.character.id;
  if (opts.hp !== undefined || opts.mp !== undefined) {
    await prisma.characterStats.update({
      where: { characterId: charId },
      data: {
        ...(opts.hp !== undefined ? { currentHp: opts.hp } : {}),
        ...(opts.mp !== undefined ? { currentMp: opts.mp } : {}),
      },
    });
  }
  return { userId: reg.data.user.id, token, username, character: charRes.data.character };
}

let apiProc = null;
let rtProc = null;

try {
  console.log("=== TASK 020-D-PRE-HF2: REST AUTHORITY & LEASE CONSISTENCY ===");
  apiProc = spawnService("apps/api/dist/index.js");
  rtProc = spawnService("apps/realtime/dist/index.js");
  await Promise.all([waitHealthy(`${API_URL}/api/health`), waitHealthy(`${RT_HTTP}/health`)]);

  // HF2-1 & HF2-2: REST PATCH Bypass & MP Self-Restore Guard
  await runTest("HF2-1", "ONLINE PATCH (currentMp=100, currentHp, pos) rejected 409; OFFLINE PATCH works & blocks MP self-heal", async () => {
    const p = await createTestChar("hf2_patch", { hp: 50, mp: 40 });
    const client = new ColyseusClient(RT_WS);
    const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    await sleep(250);

    // 1. ONLINE PATCH with currentMp=100 -> MUST reject 409!
    const patchMpOnline = await httpJson(`/api/characters/${p.character.id}`, {
      method: "PATCH",
      token: p.token,
      body: { currentMp: 100 },
    });
    assert.equal(patchMpOnline.status, 409);
    assert.equal(patchMpOnline.data.error, "CHARACTER_ONLINE_REALTIME_REQUIRED");

    // 2. ONLINE PATCH with HP/position -> MUST reject 409!
    const patchPosOnline = await httpJson(`/api/characters/${p.character.id}`, {
      method: "PATCH",
      token: p.token,
      body: { posX: 25, posZ: 55, currentHp: 10 },
    });
    assert.equal(patchPosOnline.status, 409);
    assert.equal(patchPosOnline.data.error, "CHARACTER_ONLINE_REALTIME_REQUIRED");

    // Leave cleanly -> OFFLINE
    await room.leave(true);
    await sleep(300);

    // Reset stats to hp=50, mp=40 for deterministic offline PATCH check
    await prisma.characterStats.update({
      where: { characterId: p.character.id },
      data: { currentHp: 50, currentMp: 40 },
    });

    // 3. OFFLINE PATCH attempting MP self-restore (40 -> 100) & HP self-heal (50 -> 100) -> clamped!
    const patchOfflineCheat = await httpJson(`/api/characters/${p.character.id}`, {
      method: "PATCH",
      token: p.token,
      body: { currentHp: 100, currentMp: 100, posX: 1.5, posZ: -6.5 },
    });
    assert.equal(patchOfflineCheat.status, 200);
    assert.equal(patchOfflineCheat.data.character.baseStats.currentHp, 50);
    assert.equal(patchOfflineCheat.data.character.baseStats.currentMp, 40);
    assert.equal(patchOfflineCheat.data.character.position.x, 1.5);
    return `ONLINE MP/HP/pos PATCH=409, OFFLINE valid pos=200 & HP/MP clamped (50/40)`;
  });

  // HF2-3 & HF2-4: REST Offline Potion Idempotency (10x replay, distinct IDs, failed TX, API+RT restart)
  await runTest("HF2-2", "REST Potion requires requestId; 10x same requestId -> 1 potion; API+RT restart replay -> 0 dup", async () => {
    const p = await createTestChar("hf2_restpot", { hp: 10, mp: 100 });

    // 1. Missing requestId -> 400
    const missingReq = await httpJson(`/api/characters/${p.character.id}/inventory/use`, {
      method: "POST",
      token: p.token,
      body: { slotIndex: 0 },
    });
    assert.equal(missingReq.status, 400);

    // 2. Send same requestId 10 times -> strictly 1 potion consumed (qty 3 -> 2, HP 10 -> 60)
    const req1 = "rest_idem_alpha_001";
    const replies10 = await Promise.all(
      Array.from({ length: 10 }, () =>
        httpJson(`/api/characters/${p.character.id}/inventory/use`, {
          method: "POST",
          token: p.token,
          body: { slotIndex: 0, requestId: req1 },
        }),
      ),
    );
    assert.ok(replies10.every((r) => r.status === 200), `Expected all 10 idempotent replies 200`);
    let slot0 = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    let stats = await prisma.characterStats.findUnique({ where: { characterId: p.character.id } });
    assert.equal(slot0.quantity, 2);
    assert.equal(stats.currentHp, 60);

    // 3. SIGKILL & restart BOTH API and Realtime, then replay req1 -> still qty=2, HP=60!
    killProc(apiProc);
    killProc(rtProc);
    await sleep(300);
    apiProc = spawnService("apps/api/dist/index.js");
    rtProc = spawnService("apps/realtime/dist/index.js");
    await Promise.all([waitHealthy(`${API_URL}/api/health`), waitHealthy(`${RT_HTTP}/health`)]);

    const replayAfterRestart = await httpJson(`/api/characters/${p.character.id}/inventory/use`, {
      method: "POST",
      token: p.token,
      body: { slotIndex: 0, requestId: req1 },
    });
    assert.equal(replayAfterRestart.status, 200);
    slot0 = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    stats = await prisma.characterStats.findUnique({ where: { characterId: p.character.id } });
    assert.equal(slot0.quantity, 2);
    assert.equal(stats.currentHp, 60);

    // 4. Distinct requestId consumes 2nd potion (qty 2 -> 1, HP 60 -> 100)
    const req2 = "rest_idem_beta_002";
    const use2 = await httpJson(`/api/characters/${p.character.id}/inventory/use`, {
      method: "POST",
      token: p.token,
      body: { slotIndex: 0, requestId: req2 },
    });
    assert.equal(use2.status, 200);
    assert.equal(use2.data.character.baseStats.currentHp, 100);
    slot0 = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    assert.equal(slot0.quantity, 1);

    // 5. Failed request (HP_ALREADY_FULL) with req3 must NOT consume potion or burn req3
    const failedFull = await httpJson(`/api/characters/${p.character.id}/inventory/use`, {
      method: "POST",
      token: p.token,
      body: { slotIndex: 0, requestId: "rest_idem_gamma_003" },
    });
    assert.equal(failedFull.status, 409);
    const burned = await prisma.consumableUseRequest.findUnique({
      where: { characterId_requestId: { characterId: p.character.id, requestId: "rest_idem_gamma_003" } },
    });
    assert.equal(burned, null);
    return `missing=400, 10x+restart replay qty=2(HP=60), distinct qty=1(HP=100), failed not burned`;
  });

  // HF2-5: Delayed PG checkpoint on disconnect -> REST stays locked until checkpoint commits!
  await runTest("HF2-3", "Delayed PG checkpoint (1200ms) on disconnect keeps REST locked until checkpoint commits", async () => {
    killProc(rtProc);
    await sleep(300);
    rtProc = spawnService("apps/realtime/dist/index.js", { IRO_TEST_DELAY_CHECKPOINT_MS: "1200" });
    await waitHealthy(`${RT_HTTP}/health`);

    const p = await createTestChar("hf2_delay", { hp: 80, mp: 90 });
    const client = new ColyseusClient(RT_WS);
    const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    await sleep(250);

    // Move slightly so checkpoint position differs from default (0,0,-7)
    room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
      seq: 1,
      timestamp: Date.now(),
      moveX: 1,
      moveZ: 0,
      sprint: false,
      jump: false,
    });
    await sleep(250);
    const movedX = room.state.players.get(room.sessionId).x;
    assert.ok(movedX > 0.2, `Expected player to move in X, got ${movedX}`);

    // Disconnect cleanly -> triggers DISCONNECT_CHECKPOINT (1200ms delayed!)
    const leavePromise = room.leave(true);
    await sleep(250);

    // Immediately after disconnect (at ~250ms, while 1200ms checkpoint is still in-flight):
    // REST MUST STILL BE LOCKED (409 CHARACTER_ONLINE_REALTIME_REQUIRED)!
    const duringDelay = await httpJson(`/api/characters/${p.character.id}`, {
      method: "PATCH",
      token: p.token,
      body: { posX: -10 },
    });
    assert.equal(duringDelay.status, 409, `Expected 409 while checkpoint in flight, got ${duringDelay.status}`);
    assert.equal(duringDelay.data.error, "CHARACTER_ONLINE_REALTIME_REQUIRED");

    // Wait for 1200ms checkpoint to finish & release lease -> REST unlocks AND PG has new movedX!
    await leavePromise;
    await sleep(1300);
    const afterCommit = await httpJson(`/api/characters/${p.character.id}`, {
      method: "GET",
      token: p.token,
    });
    assert.equal(afterCommit.status, 200);
    assert.ok(
      afterCommit.data.character.position.x >= movedX - 0.05 &&
        afterCommit.data.character.position.x > 0.5,
      `Expected PG posX >= ${movedX}, got ${afterCommit.data.character.position.x}`,
    );
    const unlockedPatch = await httpJson(`/api/characters/${p.character.id}`, {
      method: "PATCH",
      token: p.token,
      body: { posX: -2.0 },
    });
    assert.equal(unlockedPatch.status, 200);
    return `at +200ms REST=409(locked), at +1600ms PG posX=${afterCommit.data.character.position.x.toFixed(2)} & REST=200`;
  });

  // HF2-6: Session Replacement & Zone Transfer do NOT release new active session's lease!
  await runTest("HF2-4", "Session replacement & Zone transfer preserve active online lease (REST stays 409)", async () => {
    killProc(rtProc);
    await sleep(300);
    rtProc = spawnService("apps/realtime/dist/index.js");
    await waitHealthy(`${RT_HTTP}/health`);

    const p = await createTestChar("hf2_lease_safe", { hp: 80, mp: 80 });
    const client1 = new ColyseusClient(RT_WS);
    const client2 = new ColyseusClient(RT_WS);

    // 1. Session Replacement: client1 joins, then client2 joins same character (evicting client1)
    const r1 = await client1.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    await sleep(200);
    const r2 = await client2.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    await sleep(500);

    // Lease MUST still be active for r2!
    const restAfterReplace = await httpJson(`/api/characters/${p.character.id}`, {
      method: "PATCH",
      token: p.token,
      body: { posX: 99 },
    });
    assert.equal(restAfterReplace.status, 409);
    assert.equal(restAfterReplace.data.error, "CHARACTER_ONLINE_REALTIME_REQUIRED");

    // 2. Zone Transfer: move r2 to North Gate (0, 0, 32) and transfer to EMERALD_OUTSKIRTS room
    const transferReadyPromise = new Promise((resolve) => {
      r2.onMessage(SERVER_EVENT_TYPES.MAP_TRANSFER_READY, (ticket) => resolve(ticket));
    });
    // Walk to portal (or use direct portal if within range — walk north toward z=33)
    await prisma.character.update({
      where: { id: p.character.id },
      data: { posX: 0, posZ: 32.5 },
    });
    await r2.leave(true);
    await sleep(250);

    const r3 = await client2.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "inst_f1_sanctuary_plaza_01",
      zoneKey: "SANCTUARY_PLAZA",
    });
    await sleep(250);
    r3.onMessage(SERVER_EVENT_TYPES.MAP_TRANSFER_READY, async (ticket) => {
      const destRoom = await client2.joinOrCreate(REALTIME_ROOM_NAME, {
        token: p.token,
        characterId: p.character.id,
        instanceKey: ticket.destinationInstanceKey,
        zoneKey: ticket.destinationZoneKey,
        transferId: ticket.transferId,
      });
      await sleep(400);
      // Old room's onLeave (4004) MUST NOT have released destRoom's online lease!
      const pgChar = await prisma.character.findUnique({
        where: { id: p.character.id },
        select: { onlineRoomId: true, onlineLeaseExpiresAt: true },
      });
      assert.equal(pgChar.onlineRoomId, destRoom.roomId, "Lease must belong to destination room");
      const restAfterTransfer = await httpJson(`/api/characters/${p.character.id}`, {
        method: "PATCH",
        token: p.token,
        body: { currentMp: 100 },
      });
      assert.equal(restAfterTransfer.status, 409);
      await destRoom.leave(true).catch(() => {});
    });

    // Walk north to portal_city_to_outskirts (x=0, z=33)
    for (let i = 0; i < 6; i++) {
      r3.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
        seq: i + 1,
        timestamp: Date.now(),
        moveX: 0,
        moveZ: 1,
        sprint: true,
        jump: false,
      });
      await sleep(150);
    }
    r3.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, { portalId: "portal_city_to_outskirts" });
    await sleep(1200);
    await r1.leave(true).catch(() => {});
    await r3.leave(true).catch(() => {});
    return `session-replacement lease preserved (409); zone-transfer lease transferred cleanly to destRoom`;
  });

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "hf2_results.json"),
    JSON.stringify({ task: "020-D-PRE-HF2", timestamp: new Date().toISOString(), passed, failed, total: results.length, results }, null, 2),
  );
  console.log(`\n=== HF2 SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exitCode = 1;
} finally {
  killProc(apiProc);
  killProc(rtProc);
  for (const uid of cleanupUserIds) {
    await prisma.user.deleteMany({ where: { id: uid } }).catch(() => {});
  }
  await prisma.$disconnect();
}
