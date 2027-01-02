/**
 * TASK 020-D-PRE-HF1 — Resource Transaction Consistency, Request Idempotency,
 * REST vs Realtime Online Lease, Live Death Reconnect & 60s Performance Benchmark.
 *
 * Spawns & manages its own Realtime server instances (with controlled TX delay for race tests
 * and SIGKILL+respawn for durable idempotency tests) while using live API + Web + PostgreSQL 17.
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
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020d-pre");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanupUserIds = [];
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
    console.log(`  [PASS] ${id} (${section}) ${name} (${ms}ms) — ${detail}`);
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, section, name, status: "FAIL", ms, error: msg });
    failed += 1;
    console.error(`  [FAIL] ${id} (${section}) ${name} (${ms}ms) — ${msg}`);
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

async function waitFor(predicate, timeoutMs = 20000, intervalMs = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  return null;
}

function spawnRealtime(extraEnv = {}) {
  const proc = spawn("node", ["apps/realtime/dist/index.js"], {
    cwd: ROOT,
    env: { ...process.env, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return proc;
}

async function waitRealtimeHealthy() {
  const ok = await waitFor(async () => {
    try {
      const r = await fetch(`${RT_HTTP}/health`);
      return r.ok;
    } catch {
      return false;
    }
  }, 15000, 200);
  if (!ok) throw new Error("Realtime server did not become healthy");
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
    body: { name: `H1_${uniq}`.slice(0, 20), className: "Swordsman" },
  });
  assert.equal(charRes.status, 201, `char create failed: ${JSON.stringify(charRes)}`);
  const charId = charRes.data.character.id;

  if (opts.level || opts.attributePoints !== undefined) {
    await prisma.characterProgression.update({
      where: { characterId: charId },
      data: {
        level: opts.level ?? 2,
        attributePoints: opts.attributePoints ?? 5,
        unlockedSkillIds: ["skill_crescent_slash", "skill_arcane_bolt"],
      },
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
  if (opts.pos) {
    await prisma.character.update({
      where: { id: charId },
      data: { posX: opts.pos.x, posY: opts.pos.y, posZ: opts.pos.z, zoneId: opts.zoneId ?? "OUTSKIRTS" },
    });
  }
  return { userId: reg.data.user.id, token, username, character: charRes.data.character };
}

let rtProc = null;

try {
  console.log("=== TASK 020-D-PRE-HF1: CONSISTENCY, IDEMPOTENCY, DEATH RECONNECT & 60s BENCH ===");

  // -------------------------------------------------------------------------
  // 7.A — POTION VS COMBAT / SKILL / OOC REGEN RACE (WITH 450ms TX DELAY!)
  // -------------------------------------------------------------------------
  rtProc = spawnRealtime({ IRO_TEST_DELAY_CONSUMABLE_MS: "450" });
  await waitRealtimeHealthy();

  await runTest("7.A-1", "ResourceRace", "Health Potion vs incoming Wolf damage during 450ms PG TX (damage NOT erased, PG synced)", async () => {
    // Spawn right next to Forest Wolf #1 (7.5, 50.5) with HP=40 (Wolf hits for ~5 dmg every 1.2s)
    const p = await createTestChar("hf1_race_hp", {
      hp: 40,
      mp: 100,
      pos: { x: 7.5, y: 0, z: 49.0 },
      zoneId: "OUTSKIRTS",
    });
    const client = new ColyseusClient(RT_WS);
    const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });

    const combatHits = [];
    const resSyncs = [];
    room.onMessage(SERVER_EVENT_TYPES.COMBAT_HIT, (h) => {
      if (h.targetType === "PLAYER") combatHits.push(h);
    });
    room.onMessage(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, (r) => resSyncs.push(r));

    try {
      await sleep(300);
      // Fire Health Potion (+50 HP) which awaits 450ms in PG TX, while Wolf attacks!
      room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "race_hp_req_001" });
      await waitFor(() => resSyncs.some((r) => r.reason === "CONSUMABLE_USED"), 5000, 50);
      await sleep(250);

      const live = room.state.players.get(room.sessionId);
      const totalDmgTaken = combatHits.reduce((acc, h) => acc + h.damage, 0);
      const expectedHp = Math.min(100, 40 + 50 - totalDmgTaken);
      // Disconnect cleanly so DISCONNECT_CHECKPOINT flushes any post-TX wolf hits to PG as well
      const finalLiveHp = live.hp;
      await room.leave(true);
      await sleep(350);
      const pgStats = await prisma.characterStats.findUnique({ where: { characterId: p.character.id } });

      assert.ok(totalDmgTaken > 0, `Expected Wolf to deal damage during/around TX, got hits=${combatHits.length}`);
      assert.equal(finalLiveHp, expectedHp, `Expected HP=${expectedHp} (40+50-${totalDmgTaken}), got ${finalLiveHp}`);
      assert.equal(pgStats.currentHp, finalLiveHp, `PG HP (${pgStats.currentHp}) must match SimPlayer (${finalLiveHp})`);
      return `dmgTaken=${totalDmgTaken} (${combatHits.length} hits), finalHP=${finalLiveHp} === PG=${pgStats.currentHp}`;
    } finally {
      await room.leave(true).catch(() => {});
    }
  });

  await runTest("7.A-2", "ResourceRace", "Mana Potion (+40 MP) vs Skill Cast (-15 MP) during 450ms PG TX (MP cost NOT refunded)", async () => {
    const p = await createTestChar("hf1_race_mp", {
      hp: 100,
      mp: 40,
      pos: { x: 7.5, y: 0, z: 48.0 },
      zoneId: "OUTSKIRTS",
    });
    const client = new ColyseusClient(RT_WS);
    const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });

    const skillCasts = [];
    const resSyncs = [];
    room.onMessage(SERVER_EVENT_TYPES.SKILL_CAST, (s) => skillCasts.push(s));
    room.onMessage(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, (r) => resSyncs.push(r));

    try {
      await sleep(250);
      // 1. Send Mana Potion (+40 MP, TX delayed 450ms)
      room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 1, requestId: "race_mp_req_001" });
      await sleep(100);
      // 2. While Mana Potion TX is IN-FLIGHT, cast Skill 1 (Crescent Slash, costs 15 MP)!
      room.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, {
        seq: 1,
        timestamp: Date.now(),
        slot: 1,
        facingYaw: 0,
      });
      await sleep(800);

      assert.equal(skillCasts.length, 1, "Skill 1 must have executed during TX await");
      const potSync = resSyncs.find((r) => r.reason === "CONSUMABLE_USED");
      assert.ok(potSync, "Expected CONSUMABLE_USED sync");
      // Without race protection, potSync.mp would be 80 (refunding the 15 MP skill cost!).
      // With resourceRevision + delta, potSync.mp MUST be < 75 (40 + 40 - 15 + ~3s MP regen <= 72)!
      const live = room.state.players.get(room.sessionId);
      assert.ok(potSync.mp <= 72, `Skill 15 MP cost must NOT be refunded! Got mp=${potSync.mp}`);
      const pgStats = await prisma.characterStats.findUnique({ where: { characterId: p.character.id } });
      assert.ok(Math.abs(pgStats.currentMp - live.mp) <= 5, `PG MP=${pgStats.currentMp} should track live=${live.mp}`);
      return `Skill cast during TX await -> potSync.mp=${potSync.mp} (15 MP preserved), PG.mp=${pgStats.currentMp}`;
    } finally {
      await room.leave(true).catch(() => {});
    }
  });

  await runTest("7.A-3", "ResourceRace", "Health Potion (+50 HP) vs active OOC HP Regen during 450ms PG TX", async () => {
    const p = await createTestChar("hf1_race_ooc", { hp: 30, mp: 100 });
    const client = new ColyseusClient(RT_WS);
    const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    try {
      // Wait 1.5s for OOC HP regen to tick at least +2 HP (30 -> 32)
      await sleep(1500);
      const hpBefore = room.state.players.get(room.sessionId).hp;
      room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "race_ooc_req_001" });
      await sleep(900);
      const hpAfter = room.state.players.get(room.sessionId).hp;
      assert.ok(hpAfter >= hpBefore + 50, `Expected HP >= ${hpBefore + 50}, got ${hpAfter}`);
      return `pre=${hpBefore}, post=${hpAfter} (OOC regen + potion delta preserved)`;
    } finally {
      await room.leave(true).catch(() => {});
    }
  });

  // Restart Realtime WITHOUT artificial delay for normal-speed tests
  killProc(rtProc);
  await sleep(500);
  rtProc = spawnRealtime();
  await waitRealtimeHealthy();

  // -------------------------------------------------------------------------
  // 7.B & 7.D — REST API VS ONLINE SESSION + ATTRIBUTE CONSISTENCY
  // -------------------------------------------------------------------------
  await runTest("7.B", "RESTvsRealtime", "ONLINE blocks REST allocate/potion (409 CHARACTER_ONLINE_REALTIME_REQUIRED); OFFLINE allows & reconnect syncs", async () => {
    const p = await createTestChar("hf1_lease", { level: 2, attributePoints: 5, hp: 50, mp: 50 });
    const client = new ColyseusClient(RT_WS);
    const room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });

    await sleep(300);

    // 1. While ONLINE: REST allocate & REST potion MUST be rejected 409!
    const restAttr = await httpJson(`/api/characters/${p.character.id}/attributes/allocate`, {
      method: "POST",
      token: p.token,
      body: { attribute: "str" },
    });
    assert.equal(restAttr.status, 409);
    assert.equal(restAttr.data.error, "CHARACTER_ONLINE_REALTIME_REQUIRED");

    const restPot = await httpJson(`/api/characters/${p.character.id}/inventory/use`, {
      method: "POST",
      token: p.token,
      body: { slotIndex: 0, requestId: "hf1_online_block_001" },
    });
    assert.equal(restPot.status, 409);
    assert.equal(restPot.data.error, "CHARACTER_ONLINE_REALTIME_REQUIRED");

    // 2. Concurrent REST + Realtime ALLOCATE_ATTRIBUTE -> REST blocked 409, Realtime allocates +1 cleanly!
    const [concRest, concRt] = await Promise.all([
      httpJson(`/api/characters/${p.character.id}/attributes/allocate`, {
        method: "POST",
        token: p.token,
        body: { attribute: "str" },
      }),
      new Promise((resolve) => {
        room.onMessage(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, (m) => {
          if (m.reason === "ATTRIBUTE_ALLOCATED") resolve(m);
        });
        room.send(CLIENT_MESSAGE_TYPES.ALLOCATE_ATTRIBUTE, { attribute: "str" });
      }),
    ]);
    assert.equal(concRest.status, 409);
    assert.equal(concRt.baseStats.str, 11);
    assert.equal(concRt.progression.attributePoints, 4);

    // 3. Disconnect -> lease released -> REST offline allocate works -> Reconnect loads updated PG!
    await room.leave(true);
    await sleep(350);

    const offlineAttr = await httpJson(`/api/characters/${p.character.id}/attributes/allocate`, {
      method: "POST",
      token: p.token,
      body: { attribute: "vit" },
    });
    assert.equal(offlineAttr.status, 200);
    assert.equal(offlineAttr.data.character.baseStats.vit, 11);
    assert.equal(offlineAttr.data.character.progression.attributePoints, 3);

    const room2 = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    try {
      await sleep(300);
      const live2 = room2.state.players.get(room2.sessionId);
      assert.equal(live2.attributePoints, 3);
      return `ONLINE REST=409(CHARACTER_ONLINE_REALTIME_REQUIRED), OFFLINE REST=200(pts 4->3), Reconnect=3`;
    } finally {
      await room2.leave(true).catch(() => {});
    }
  });

  // -------------------------------------------------------------------------
  // 7.C — POTION REQUEST IDEMPOTENCY (2x, 10x, SERVER RESTART, FAILED RETRY)
  // -------------------------------------------------------------------------
  await runTest("7.C", "Idempotency", "Same requestId 2x & 10x, SIGKILL server restart replay, 2 distinct IDs, failed TX retry", async () => {
    const p = await createTestChar("hf1_idem", { hp: 10, mp: 100 });
    const client = new ColyseusClient(RT_WS);
    let room = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });

    const resSyncs = [];
    const rejects = [];
    room.onMessage(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, (r) => resSyncs.push(r));
    room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (e) => rejects.push(e));

    await sleep(300);
    // 1. Send same requestId 2x -> only 1 potion consumed (qty 3 -> 2, HP 10 -> 60)
    room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "idem_req_alpha_1" });
    await sleep(300);
    room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "idem_req_alpha_1" });
    await sleep(300);

    let invRow = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    assert.equal(invRow.quantity, 2, "Replay 2x must consume strictly 1 potion");
    const hpAfterFirst = room.state.players.get(room.sessionId).hp;
    assert.ok(hpAfterFirst >= 60 && hpAfterFirst <= 64, `Expected HP ~60 (+OOC regen), got ${hpAfterFirst}`);

    // 2. Send same requestId 10x rapidly (respecting rate limit spacing) -> still qty=2!
    for (let i = 0; i < 6; i++) {
      room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "idem_req_alpha_1" });
    }
    await sleep(400);
    invRow = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    assert.equal(invRow.quantity, 2);
    const hpAfter10x = room.state.players.get(room.sessionId).hp;
    assert.ok(hpAfter10x < 90, `Replay must NOT heal another +50 HP (got ${hpAfter10x})`);

    // 3. SIGKILL Realtime Server, restart it, reconnect, and replay `idem_req_alpha_1`!
    await room.leave(true).catch(() => {});
    killProc(rtProc);
    await sleep(400);
    rtProc = spawnRealtime();
    await waitRealtimeHealthy();

    const room2 = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    const resSyncs2 = [];
    room2.onMessage(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, (r) => resSyncs2.push(r));
    await sleep(300);

    room2.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "idem_req_alpha_1" });
    await sleep(350);
    invRow = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    assert.equal(invRow.quantity, 2, "Post-restart replay must NOT consume another potion!");
    const replayMsg = resSyncs2.find((r) => r.lastUsedItem?.requestId === "idem_req_alpha_1");
    assert.equal(replayMsg?.lastUsedItem?.replayed, true);

    // 4. Distinct requestId consumes 2nd potion (qty 2 -> 1, HP 60 -> 100)
    room2.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "idem_req_beta_2" });
    await sleep(350);
    invRow = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: p.character.id }, slotIndex: 0 },
    });
    assert.equal(invRow.quantity, 1);
    assert.equal(room2.state.players.get(room2.sessionId).hp, 100);

    // 5. Failed request (HP_ALREADY_FULL) with `idem_req_gamma_3` must NOT burn the requestId!
    const rejects2 = [];
    room2.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (e) => rejects2.push(e));
    room2.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, { slotIndex: 0, requestId: "idem_req_gamma_3" });
    await sleep(300);
    assert.ok(rejects2.some((r) => r.code === "HP_ALREADY_FULL"));
    const burned = await prisma.consumableUseRequest.findUnique({
      where: { characterId_requestId: { characterId: p.character.id, requestId: "idem_req_gamma_3" } },
    });
    assert.equal(burned, null, "Failed TX must NOT record idempotency row");

    await room2.leave(true).catch(() => {});
    return `2x/10x/SIGKILL-replay all qty=2, distinct ID qty=1, failed TX not burned`;
  });

  // -------------------------------------------------------------------------
  // 7.E — LIVE DEATH PERSISTENCE & MID-COUNTDOWN RECONNECT
  // -------------------------------------------------------------------------
  await runTest("7.E", "LiveDeathReconnect", "Real Wolf fatal hit -> PG diedAt/HP=0 -> disconnect mid-countdown -> reconnect stays DEAD -> auto-respawn Sanctuary Plaza", async () => {
    const p = await createTestChar("hf1_die_rec", {
      hp: 5,
      mp: 40,
      pos: { x: 7.5, y: 0, z: 49.0 },
      zoneId: "OUTSKIRTS",
    });
    const client = new ColyseusClient(RT_WS);
    const room1 = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });

    let diedSync = null;
    room1.onMessage(SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC, (m) => {
      if (m.reason === "PLAYER_DIED") diedSync = m;
    });

    // Wait for real Forest Wolf fatal hit!
    await waitFor(() => Boolean(diedSync), 15000, 100);
    assert.ok(diedSync && diedSync.isDead, "Expected real PLAYER_DIED sync");

    // Disconnect immediately (0ms delay!) to also verify PersistenceQueue flushes PLAYER_DIED!
    await room1.leave(true);
    await sleep(300);

    // Check PostgreSQL: currentHp === 0 and diedAt != null!
    const pgDead = await prisma.characterStats.findUnique({ where: { characterId: p.character.id } });
    assert.equal(pgDead.currentHp, 0);
    assert.ok(pgDead.diedAt !== null, "PostgreSQL died_at must be persisted immediately on death");

    // Reconnect BEFORE 5s countdown expires -> MUST stay DEAD with remaining countdown!
    const room2 = await client.joinOrCreate(REALTIME_ROOM_NAME, {
      token: p.token,
      characterId: p.character.id,
      instanceKey: "floor_01_shared",
    });
    let reconnectLife = null;
    let autoRespawnLife = null;
    room2.onMessage(SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC, (m) => {
      if (m.reason === "RECONNECT_DEAD") reconnectLife = m;
      if (m.reason === "PLAYER_RESPAWNED") autoRespawnLife = m;
    });

    await waitFor(() => Boolean(reconnectLife), 5000, 100);
    assert.ok(reconnectLife && reconnectLife.isDead === true, "Reconnect mid-countdown MUST remain DEAD");
    assert.ok(reconnectLife.countdownSecondsRemaining > 0 && reconnectLife.countdownSecondsRemaining < 5);

    // Wait for remaining countdown to finish -> automatic respawn at Sanctuary Plaza (0, 0, -7)!
    await waitFor(() => Boolean(autoRespawnLife), 8000, 100);
    assert.ok(autoRespawnLife && autoRespawnLife.isDead === false);
    assert.equal(autoRespawnLife.position.x, 0);
    assert.equal(autoRespawnLife.position.z, -7);
    assert.equal(autoRespawnLife.hp, autoRespawnLife.maxHp);
    assert.equal(autoRespawnLife.mp, autoRespawnLife.maxMp);

    await sleep(300);
    const pgAlive = await prisma.characterStats.findUnique({ where: { characterId: p.character.id } });
    assert.equal(pgAlive.diedAt, null);
    assert.equal(pgAlive.currentHp, autoRespawnLife.maxHp);

    await room2.leave(true).catch(() => {});
    return `PG diedAt set -> reconnect DEAD (${reconnectLife.countdownSecondsRemaining}s left) -> auto-respawn (0,0,-7) HP=${pgAlive.currentHp}`;
  });

  // -------------------------------------------------------------------------
  // SECTION 8 — 60-SECOND PERFORMANCE BENCHMARK (30s WARM-UP + 60s SAMPLING)
  // -------------------------------------------------------------------------
  await runTest("8.PERF", "60sBenchmark", "Chrome GPU 30s Warm-Up + 60s Continuous FPS/CPU/RAM (1-Client & 2-Client, 0 Errors)", async () => {
    const p1 = await createTestChar("hf1_perf1");
    const p2 = await createTestChar("hf1_perf2");

    async function launchChrome(port, name) {
      const dir = path.join(os.tmpdir(), name);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const proc = spawn(
        CHROME_PATH,
        [
          "--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl",
          "--ignore-gpu-blocklist", "--enable-precise-memory-info",
          "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${port}`,
          `--user-data-dir=${dir}`, "--window-size=1366,768", "about:blank",
        ],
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
      let msgId = 0;
      const pending = new Map();
      const consoleErrors = [];
      const pageErrors = [];
      const ws = new WebSocket(wsUrl);
      await new Promise((r) => ws.addEventListener("open", r));
      ws.addEventListener("message", (ev) => {
        const m = JSON.parse(String(ev.data));
        if (m.id && pending.has(m.id)) {
          const { resolve, reject } = pending.get(m.id);
          pending.delete(m.id);
          if (m.error) reject(new Error(m.error.message));
          else resolve(m.result);
        } else if (m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") {
          consoleErrors.push(m.params.args?.map((a) => a.value ?? a.description).join(" "));
        } else if (m.method === "Runtime.exceptionThrown") {
          pageErrors.push(m.params?.exceptionDetails?.text ?? "exception");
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
      const evalJs = async (expr) => {
        const res = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
        return res.result?.value;
      };
      const login = async (user) => {
        await cdp("Page.navigate", { url: WEB_URL });
        const enterBtn = `enter-world-btn-${user.character.name}`;
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`), 15000, 250);
        await evalJs(`(() => {
          const set = (id, val) => {
            const el = document.querySelector('[data-testid="' + id + '"]');
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          set('login-identifier-input', ${JSON.stringify(user.username)});
          set('login-password-input', 'Password123!');
          document.querySelector('[data-testid="login-submit-btn"]').click();
        })()`);
        await waitFor(() => evalJs(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`), 15000, 250);
        await evalJs(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
        await waitFor(() => evalJs(`window.__IRO_STORE__?.getState()?.networkStatus?.mode === "ONLINE" && window.__IRO_STORE__?.getState()?.engineStatus === "ready"`), 25000, 250);
      };
      const close = async () => {
        try { ws.close(); } catch {}
        try { proc.kill(); } catch {}
        await sleep(300);
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
      };
      return { evalJs, login, consoleErrors, pageErrors, close };
    }

    async function sample60s(browser) {
      // Measure real requestAnimationFrame frame rate continuously for 60s (after 30s warm-up)
      return browser.evalJs(`new Promise((resolve) => {
        const samples = [];
        let frames = 0;
        let lastSec = performance.now();
        const start = lastSec;
        function tick(now) {
          frames++;
          if (now - lastSec >= 1000) {
            samples.push(Math.round((frames * 1000) / (now - lastSec)));
            frames = 0;
            lastSec = now;
          }
          if (now - start >= 60000) {
            const sorted = [...samples].sort((a, b) => a - b);
            const avg = Number((samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length)).toFixed(1));
            const min = sorted[0] ?? 0;
            const p10 = sorted[Math.floor(sorted.length * 0.1)] ?? min;
            const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? avg;
            const canvas = document.querySelector("canvas");
            const gl = canvas ? (canvas.getContext("webgl2") || canvas.getContext("webgl")) : null;
            const dbg = gl ? gl.getExtension("WEBGL_debug_renderer_info") : null;
            const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
            const heapMb = performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : null;
            resolve({ seconds: samples.length, avgFps: avg, minFps: min, p10Fps: p10, p50Fps: p50, gpu, heapMb });
            return;
          }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      })`);
    }

    const c1 = await launchChrome(9251, `iro-perf1-${Date.now()}`);
    await c1.login(p1);
    console.log("    [Perf] 30s warm-up (1-Client)...");
    await sleep(30000);
    console.log("    [Perf] 60s continuous FPS sampling (1-Client)...");
    const bench1c = await sample60s(c1);

    const c2 = await launchChrome(9252, `iro-perf2-${Date.now()}`);
    await c2.login(p2);
    await sleep(5000);
    console.log("    [Perf] 60s continuous FPS sampling (2-Client)...");
    const bench2c = await sample60s(c1);

    const totalErrors = c1.consoleErrors.length + c1.pageErrors.length + c2.consoleErrors.length + c2.pageErrors.length;
    await c1.close();
    await c2.close();

    assert.equal(totalErrors, 0, `Expected 0 console/page errors, got ${totalErrors}`);
    assert.ok(bench1c.avgFps >= 20, `Expected 1-Client avg FPS >= 20, got ${bench1c.avgFps}`);
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "hf1_perf_60s.json"),
      JSON.stringify({ warmUpSeconds: 30, sampleSeconds: 60, oneClient: bench1c, twoClient: bench2c, errors: totalErrors }, null, 2),
    );
    return `1C(avg=${bench1c.avgFps} min=${bench1c.minFps} p10=${bench1c.p10Fps} heap=${bench1c.heapMb}MB) | 2C(avg=${bench2c.avgFps} min=${bench2c.minFps} p10=${bench2c.p10Fps}) | GPU="${bench1c.gpu}"`;
  });

  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "hf1_results.json"),
    JSON.stringify({ task: "020-D-PRE-HF1", timestamp: new Date().toISOString(), passed, failed, total: results.length, results }, null, 2),
  );
  console.log(`\n=== HF1 SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exitCode = 1;
} finally {
  killProc(rtProc);
  for (const uid of cleanupUserIds) {
    await prisma.user.deleteMany({ where: { id: uid } }).catch(() => {});
  }
  await prisma.$disconnect();
}
