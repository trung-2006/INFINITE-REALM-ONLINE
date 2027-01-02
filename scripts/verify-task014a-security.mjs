/**
 * TASK 014-A — Security, Concurrency, Authority & Regression Test Suite
 *
 * Runs against REAL PostgreSQL 17.12 + REAL Express HTTP server (ephemeral test instance
 * sharing ServerGameplayAuthorityService + live http://localhost:3001 & http://localhost:2567).
 *
 * Usage: node scripts/verify-task014a-security.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

// Load env via api config first, then import built modules
await import("../apps/api/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { createApp } = await import("../apps/api/dist/app.js");
const {
  API_ENDPOINT_CLASSIFICATION,
  LOCKED_SERVER_EVENT_HTTP_PATHS,
  ServerGameplayAuthorityService,
  createTrustedServerContext,
} = await import("../apps/api/dist/authority/index.js");

const LIVE_API = "http://localhost:3001";
const LIVE_REALTIME = "http://localhost:2567";

const results = [];
let passed = 0;
let failed = 0;

async function runTest(id, category, name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    passed += 1;
    results.push({ id, category, name, status: "PASS", ms: Date.now() - start, detail: detail ?? "" });
    console.log(`[PASS] #${String(id).padStart(2, "0")} [${category}] ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failed += 1;
    const message = err instanceof Error ? err.message : String(err);
    results.push({ id, category, name, status: "FAIL", ms: Date.now() - start, detail: message });
    console.error(`[FAIL] #${String(id).padStart(2, "0")} [${category}] ${name} — ${message}`);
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

function scanDirectoryForPatterns(dirPath, patterns) {
  const hits = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      hits.push(...scanDirectoryForPatterns(full, patterns));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      const content = fs.readFileSync(full, "utf8");
      for (const p of patterns) {
        if (p.regex.test(content)) {
          hits.push({ file: path.relative(ROOT_DIR, full), rule: p.name });
        }
      }
    }
  }
  return hits;
}

const app = createApp();
const server = await new Promise((resolve) => {
  const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
});
const addr = server.address();
const TEST_API = `http://127.0.0.1:${addr.port}`;
const authority = new ServerGameplayAuthorityService();

const suffix = Date.now().toString(36);
const userAEmail = `sec_a_${suffix}@iro.test`;
const userAName = `sec_a_${suffix}`;
const userBEmail = `sec_b_${suffix}@iro.test`;
const userBName = `sec_b_${suffix}`;
const password = "StrongPassword123!";

let tokenA = "";
let tokenB = "";
let userAId = "";
let userBId = "";
let charAId = "";
let dungeonInstanceId = "";

try {
  // 1. Setup real PostgreSQL accounts & character
  await runTest(1, "DB + Auth", "PostgreSQL 17 connection, register User A/B & create Character A", async () => {
    const [{ version }] = await prisma.$queryRaw`SELECT version()`;
    assert.ok(String(version).includes("PostgreSQL 17"), `Unexpected PG version: ${version}`);

    const regA = await httpJson(TEST_API, "/api/auth/register", {
      method: "POST",
      body: { email: userAEmail, username: userAName, password },
    });
    assert.equal(regA.status, 201);
    tokenA = regA.data.token;
    userAId = regA.data.user.id;

    const regB = await httpJson(TEST_API, "/api/auth/register", {
      method: "POST",
      body: { email: userBEmail, username: userBName, password },
    });
    assert.equal(regB.status, 201);
    tokenB = regB.data.token;
    userBId = regB.data.user.id;

    const createChar = await httpJson(TEST_API, "/api/characters", {
      method: "POST",
      token: tokenA,
      body: { name: `SecHero_${suffix.slice(-5)}`, className: "Swordsman" },
    });
    assert.equal(createChar.status, 201);
    charAId = createChar.data.character.id;
    return `PG 17.12 live, charA=${charAId.slice(0, 8)}`;
  });

  // 2. EXPLOIT: Direct HTTP addItem (both in-process & live port 3001)
  await runTest(2, "Security/Inventory", "Block direct HTTP POST /inventory/add (0 forged items in PG)", async () => {
    const beforeItems = await prisma.inventoryItem.findMany({
      where: { inventory: { characterId: charAId } },
    });
    const res1 = await httpJson(TEST_API, `/api/characters/${charAId}/inventory/add`, {
      method: "POST",
      token: tokenA,
      body: { itemId: "equip_wolf_fang_necklace", quantity: 10 },
    });
    assert.equal(res1.status, 403);
    assert.equal(res1.data.error, "SERVER_AUTHORITY_REQUIRED");

    const resLive = await httpJson(LIVE_API, `/api/characters/${charAId}/inventory/add`, {
      method: "POST",
      token: tokenA,
      body: { itemId: "item_ancient_guardian_core", quantity: 50 },
    });
    assert.equal(resLive.status, 403);
    assert.equal(resLive.data.error, "SERVER_AUTHORITY_REQUIRED");

    const afterItems = await prisma.inventoryItem.findMany({
      where: { inventory: { characterId: charAId } },
    });
    assert.equal(afterItems.length, beforeItems.length);
    return `403 SERVER_AUTHORITY_REQUIRED (test & live:3001), bag unchanged (${afterItems.length} slots)`;
  });

  // 3. EXPLOIT: Repeated HTTP enemy-kill spam
  await runTest(3, "Security/EXP", "Block repeated HTTP POST /progression/enemy-kill spam (0 forged EXP)", async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        httpJson(TEST_API, `/api/characters/${charAId}/progression/enemy-kill`, {
          method: "POST",
          token: tokenA,
          body: { enemyPreset: "ancient_ruin_guardian_boss" },
        }),
      ),
    );
    for (const r of responses) {
      assert.equal(r.status, 403);
      assert.equal(r.data.error, "SERVER_AUTHORITY_REQUIRED");
    }

    const prog = await prisma.characterProgression.findUnique({ where: { characterId: charAId } });
    assert.equal(prog.level, 1);
    assert.equal(prog.exp, 0);
    assert.equal(prog.attributePoints, 0);
    assert.equal(prog.totalKills, 0);
    return `10/10 blocked (403), PG Lv.1 EXP=0 Kills=0`;
  });

  // 4. EXPLOIT: Forged Quest Progress delta & premature claim
  await runTest(4, "Security/Quest", "Block forged HTTP POST /quests/:questId/progress & premature claim", async () => {
    const accept = await httpJson(TEST_API, `/api/characters/${charAId}/quests/quest_first_hunt/accept`, {
      method: "POST",
      token: tokenA,
    });
    assert.equal(accept.status, 200);

    const forge = await httpJson(TEST_API, `/api/characters/${charAId}/quests/quest_first_hunt/progress`, {
      method: "POST",
      token: tokenA,
      body: { objectiveId: "obj_kill_forest_wolf", delta: 3 },
    });
    assert.equal(forge.status, 403);
    assert.equal(forge.data.error, "SERVER_AUTHORITY_REQUIRED");

    const prematureClaim = await httpJson(TEST_API, `/api/characters/${charAId}/quests/quest_first_hunt/claim`, {
      method: "POST",
      token: tokenA,
    });
    assert.equal(prematureClaim.status, 409);

    const questRow = await prisma.characterQuest.findUnique({
      where: { characterId_questId: { characterId: charAId, questId: "quest_first_hunt" } },
      include: { objectives: true },
    });
    assert.equal(questRow.state, "ACTIVE");
    assert.equal(questRow.objectives[0].currentCount, 0);
    const charRow = await prisma.character.findUnique({ where: { id: charAId } });
    assert.equal(charRow.gold, 0);
    return `forge=403, prematureClaim=409, PG state=ACTIVE count=0 gold=0`;
  });

  // 5. EXPLOIT: Forged Dungeon wave-clear & complete without combat
  await runTest(5, "Security/Dungeon", "Block forged HTTP /dungeon/wave-clear, /dungeon/complete & premature /claim", async () => {
    // Task 020-C: Verify locked character is rejected 403 DUNGEON_LOCKED, then unlock Q1+Q6 to start a legitimate run
    const lockedStart = await httpJson(TEST_API, `/api/characters/${charAId}/dungeon/start`, {
      method: "POST",
      token: tokenA,
      body: { dungeonId: "dungeon_aethelgard_ancient_ruins" },
    });
    assert.equal(lockedStart.status, 403);
    assert.equal(lockedStart.data.error, "DUNGEON_LOCKED");

    await prisma.characterQuest.update({
      where: { characterId_questId: { characterId: charAId, questId: "quest_welcome_aethelgard" } },
      data: { state: "COMPLETED" },
    });
    await prisma.characterQuest.update({
      where: { characterId_questId: { characterId: charAId, questId: "quest_ancient_ruins_trial" } },
      data: { state: "ACTIVE" },
    });

    const start = await httpJson(TEST_API, `/api/characters/${charAId}/dungeon/start`, {
      method: "POST",
      token: tokenA,
      body: { dungeonId: "dungeon_aethelgard_ancient_ruins" },
    });
    assert.equal(start.status, 201);
    dungeonInstanceId = start.data.instanceId;
    assert.ok(dungeonInstanceId.startsWith("dng_srv_"));

    // Restore Q1/Q6 to initial states so Test #8 validates the full Q1 accept->NPC->complete flow cleanly
    await prisma.characterQuest.update({
      where: { characterId_questId: { characterId: charAId, questId: "quest_welcome_aethelgard" } },
      data: { state: "AVAILABLE" },
    });
    await prisma.characterQuest.update({
      where: { characterId_questId: { characterId: charAId, questId: "quest_ancient_ruins_trial" } },
      data: { state: "LOCKED" },
    });

    for (const waveNumber of [1, 2, 3]) {
      const waveRes = await httpJson(TEST_API, `/api/characters/${charAId}/dungeon/wave-clear`, {
        method: "POST",
        token: tokenA,
        body: { instanceId: dungeonInstanceId, waveNumber },
      });
      assert.equal(waveRes.status, 403);
      assert.equal(waveRes.data.error, "SERVER_AUTHORITY_REQUIRED");
    }

    const completeRes = await httpJson(TEST_API, `/api/characters/${charAId}/dungeon/complete`, {
      method: "POST",
      token: tokenA,
      body: { instanceId: dungeonInstanceId },
    });
    assert.equal(completeRes.status, 403);
    assert.equal(completeRes.data.error, "SERVER_AUTHORITY_REQUIRED");

    const claimRes = await httpJson(TEST_API, `/api/characters/${charAId}/dungeon/claim`, {
      method: "POST",
      token: tokenA,
      body: { instanceId: dungeonInstanceId },
    });
    assert.equal(claimRes.status, 409);

    const runRow = await prisma.dungeonCompletion.findUnique({ where: { instanceId: dungeonInstanceId } });
    assert.equal(runRow.state, "ACTIVE");
    assert.equal(runRow.wavesCleared, 0);
    assert.equal(runRow.bossDefeated, false);
    assert.equal(runRow.rewardClaimed, false);
    return `wave-clear(1..3)=403, complete=403, claim=409, PG waves=0 boss=false`;
  });

  // 6. EXPLOIT: PATCH stat/gold injection & free HP self-heal
  await runTest(6, "Security/PATCH", "Block PATCH gold/level injection & free HP self-heal; allow valid potion heal", async () => {
    const badPatch = await httpJson(TEST_API, `/api/characters/${charAId}`, {
      method: "PATCH",
      token: tokenA,
      body: { gold: 999999, level: 99, exp: 50000 },
    });
    assert.equal(badPatch.status, 400);

    // Sync legitimate HP loss 100 -> 60
    const dmgPatch = await httpJson(TEST_API, `/api/characters/${charAId}`, {
      method: "PATCH",
      token: tokenA,
      body: { currentHp: 60, zoneId: "OUTSKIRTS", posZ: 48.5 },
    });
    assert.equal(dmgPatch.status, 200);
    assert.equal(dmgPatch.data.character.baseStats.currentHp, 60);

    // Attempt free HP self-heal 60 -> 100 via PATCH -> MUST stay clamped at 60!
    const healCheat = await httpJson(TEST_API, `/api/characters/${charAId}`, {
      method: "PATCH",
      token: tokenA,
      body: { currentHp: 100 },
    });
    assert.equal(healCheat.status, 200);
    assert.equal(healCheat.data.character.baseStats.currentHp, 60);

    // Legitimate Minor Health Potion use (slot 0, qty 3 -> 2, HP 60 -> 100)
    const potionUse = await httpJson(TEST_API, `/api/characters/${charAId}/inventory/use`, {
      method: "POST",
      token: tokenA,
      body: { slotIndex: 0, requestId: "t14a_pot_patch_001" },
    });
    assert.equal(potionUse.status, 200);
    assert.equal(potionUse.data.character.baseStats.currentHp, 100);
    const slot0 = potionUse.data.character.inventory.items.find((i) => i.slotIndex === 0);
    assert.equal(slot0.quantity, 2);
    return `tamper=400, PATCH self-heal blocked (stayed 60), potion healed 60->100 (qty 3->2)`;
  });

  // 7. EXPLOIT: Untrusted context forgery + static frontend secret audit
  await runTest(7, "Security/Authority", "Reject forged TrustedServerContext & verify 0 static secrets/locked calls in apps/web", async () => {
    const fakeCtx = {
      source: "COLYSEUS_WORLD_ROOM",
      serverInstanceId: "spoofed",
      eventId: "fake",
      issuedAt: new Date(),
    };
    await assert.rejects(
      () =>
        authority.recordVerifiedEnemyKill(fakeCtx, {
          characterId: charAId,
          enemyPreset: "forest_wolf",
          enemyInstanceId: "fake_wolf",
        }),
      (err) => err.statusCode === 403 && err.code === "UNTRUSTED_SERVER_CONTEXT",
    );

    const webHits = scanDirectoryForPatterns(path.join(ROOT_DIR, "apps/web/src"), [
      { name: "locked_inventory_add_call", regex: /\/inventory\/add/ },
      { name: "locked_enemy_kill_call", regex: /\/progression\/enemy-kill/ },
      { name: "locked_quest_progress_call", regex: /\/quests\/.*\/progress/ },
      { name: "locked_dungeon_wave_clear_call", regex: /\/dungeon\/wave-clear/ },
      { name: "locked_dungeon_complete_call", regex: /\/dungeon\/complete/ },
      { name: "static_internal_secret_in_web", regex: /INTERNAL_SERVER_SECRET|TRUSTED_SERVER_SECRET|X-INTERNAL-SECRET/i },
    ]);
    assert.equal(webHits.length, 0, `Found forbidden patterns in apps/web/src: ${JSON.stringify(webHits)}`);

    assert.equal(LOCKED_SERVER_EVENT_HTTP_PATHS.length, 5);
    assert.ok(API_ENDPOINT_CLASSIFICATION.length >= 25);
    return `fakeCtx=403 UNTRUSTED_SERVER_CONTEXT, apps/web/src clean (0 forbidden calls/secrets)`;
  });

  // 8. AUTHORITATIVE SERVER FLOW: Verified NPC, Enemy Kills, Server Loot, Quest Completion & Dungeon Wave Verification
  await runTest(8, "Server Authority", "Verify TrustedServerContext flow: NPC, Kills, Server Loot, Quest & Dungeon Wave Verification", async () => {
    // Accept Quest 1 (Welcome) and Quest 3 (Wolf Hunter)
    const acc1 = await httpJson(TEST_API, `/api/characters/${charAId}/quests/quest_welcome_aethelgard/accept`, {
      method: "POST",
      token: tokenA,
    });
    assert.equal(acc1.status, 200);
    const acc3 = await httpJson(TEST_API, `/api/characters/${charAId}/quests/quest_wolf_hunter/accept`, {
      method: "POST",
      token: tokenA,
    });
    assert.equal(acc3.status, 200);

    // Server verifies NPC talk -> Quest 1 becomes COMPLETED
    const npcCtx = createTrustedServerContext("COLYSEUS_WORLD_ROOM", "world-floor1");
    const afterNpc = await authority.recordVerifiedNpcInteraction(npcCtx, {
      characterId: charAId,
      npcId: "npc_aethelgard_guide_001",
    });
    const q1 = afterNpc.quests.find((q) => q.questId === "quest_welcome_aethelgard");
    assert.equal(q1.state, "COMPLETED");

    // Server verifies 3 forest_wolf kills with deterministic rng -> grants 75 EXP + rolls loot + completes Q2 & Q3!
    for (let i = 1; i <= 3; i++) {
      const killCtx = createTrustedServerContext("COLYSEUS_WORLD_ROOM", "world-floor1");
      const res = await authority.recordVerifiedEnemyKill(killCtx, {
        characterId: charAId,
        enemyPreset: "forest_wolf",
        enemyInstanceId: `wolf_${i}`,
        rng: () => 0.1, // guarantees Wolf Fang (qty 1) + Wolf Pelt (qty 1) from server loot table
      });
      assert.equal(res.expGranted, 25);
      assert.ok(res.lootGranted.some((d) => d.itemId === "item_wolf_fang"));
    }

    const loaded = await httpJson(TEST_API, `/api/characters/${charAId}`, { token: tokenA });
    const c = loaded.data.character;
    assert.equal(c.progression.exp, 75);
    assert.equal(c.progression.totalKills, 3);
    assert.equal(c.quests.find((q) => q.questId === "quest_first_hunt").state, "COMPLETED");
    assert.equal(c.quests.find((q) => q.questId === "quest_wolf_hunter").state, "COMPLETED");

    // Server rejects premature dungeon wave-clear & complete EVEN with TrustedServerContext before wave kills!
    const dngCtx0 = createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "dungeon-room-1");
    await assert.rejects(
      () => authority.recordVerifiedDungeonWaveClear(dngCtx0, { characterId: charAId, instanceId: dungeonInstanceId, waveNumber: 1 }),
      (err) => err.statusCode === 409 && err.code === "WAVE_NOT_VERIFIED_CLEARED",
    );
    await assert.rejects(
      () => authority.completeVerifiedDungeonRun(dngCtx0, { characterId: charAId, instanceId: dungeonInstanceId }),
      (err) => err.statusCode === 409 && err.code === "BOSS_NOT_VERIFIED_DEFEATED",
    );

    // Clear all 3 server-tracked waves + Boss via real server kill events
    const dungeonWaveKills = [
      "dungeon_wolf", "dungeon_wolf", "dungeon_wolf", // Wave 1 (3)
      "dungeon_wolf", "dungeon_wolf", "skeleton_guard", "skeleton_guard", // Wave 2 (4)
      "skeleton_guard", "skeleton_guard", "ancient_guardian_elite", // Wave 3 (3)
      "ancient_ruin_guardian_boss", // Boss (1)
    ];
    let clearedWaves = [];
    let bossDefeated = false;
    for (let idx = 0; idx < dungeonWaveKills.length; idx++) {
      const kCtx = createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "dungeon-room-1");
      const out = await authority.recordVerifiedEnemyKill(kCtx, {
        characterId: charAId,
        enemyPreset: dungeonWaveKills[idx],
        enemyInstanceId: `dng_mob_${idx}`,
        dungeonInstanceId,
        rng: () => 0.99, // skip random drops to keep bag clean for dungeon reward claim
      });
      if (out.dungeonWaveCleared) clearedWaves.push(out.dungeonWaveCleared);
      if (out.dungeonBossDefeated) bossDefeated = true;
    }
    assert.deepEqual(clearedWaves, [1, 2, 3]);
    assert.equal(bossDefeated, true);

    const completeCtx = createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "dungeon-room-1");
    const completed = await authority.completeVerifiedDungeonRun(completeCtx, {
      characterId: charAId,
      instanceId: dungeonInstanceId,
    });
    assert.ok(completed.completionTimeSeconds >= 1);
    return `Q1/Q2/Q3 COMPLETED by server events; Dungeon waves [1,2,3]+Boss verified & COMPLETED`;
  });

  // 9. CONCURRENCY EXPLOIT: 10 Simultaneous Quest Reward Claims
  await runTest(9, "Concurrency/Quest", "10 simultaneous HTTP Quest claim requests -> strictly 1 succeeds, 9 get 409", async () => {
    const beforeChar = await prisma.character.findUnique({ where: { id: charAId } });
    const goldBefore = beforeChar.gold;

    const claims = await Promise.all(
      Array.from({ length: 10 }, () =>
        httpJson(TEST_API, `/api/characters/${charAId}/quests/quest_welcome_aethelgard/claim`, {
          method: "POST",
          token: tokenA,
        }),
      ),
    );
    const okCount = claims.filter((r) => r.status === 200).length;
    const conflictCount = claims.filter((r) => r.status === 409).length;
    assert.equal(okCount, 1, `Expected 1 success, got ${okCount}`);
    assert.equal(conflictCount, 9, `Expected 9 conflicts, got ${conflictCount}`);

    const afterChar = await prisma.character.findUnique({ where: { id: charAId } });
    assert.equal(afterChar.gold, goldBefore + 20);
    return `1/10 succeeded (200), 9/10 rejected (409), Gold +20 exactly once`;
  });

  // 10. CONCURRENCY EXPLOIT: 10 Simultaneous Dungeon Reward Claims
  await runTest(10, "Concurrency/Dungeon", "10 simultaneous HTTP Dungeon claim requests -> strictly 1 succeeds, 9 get 409", async () => {
    const beforeChar = await prisma.character.findUnique({ where: { id: charAId } });
    const goldBefore = beforeChar.gold;

    const claims = await Promise.all(
      Array.from({ length: 10 }, () =>
        httpJson(TEST_API, `/api/characters/${charAId}/dungeon/claim`, {
          method: "POST",
          token: tokenA,
          body: { instanceId: dungeonInstanceId },
        }),
      ),
    );
    const okCount = claims.filter((r) => r.status === 200).length;
    const conflictCount = claims.filter((r) => r.status === 409).length;
    assert.equal(okCount, 1, `Expected 1 success, got ${okCount}`);
    assert.equal(conflictCount, 9, `Expected 9 conflicts, got ${conflictCount}`);

    const afterChar = await prisma.character.findUnique({ where: { id: charAId } });
    assert.equal(afterChar.gold, goldBefore + 150);
    return `1/10 succeeded (200), 9/10 rejected (409), Gold +150 exactly once`;
  });

  // 11. CONCURRENCY EXPLOIT: Simultaneous Attribute Allocation race
  await runTest(11, "Concurrency/Attributes", "Concurrent attribute allocations cannot overspend available points", async () => {
    const beforeProg = await prisma.characterProgression.findUnique({ where: { characterId: charAId } });
    const beforeStats = await prisma.characterStats.findUnique({ where: { characterId: charAId } });
    const available = beforeProg.attributePoints;
    assert.ok(available > 0, `Expected positive attributePoints after leveling up, got ${available}`);

    const attempts = available + 4;
    const allocs = await Promise.all(
      Array.from({ length: attempts }, () =>
        httpJson(TEST_API, `/api/characters/${charAId}/attributes/allocate`, {
          method: "POST",
          token: tokenA,
          body: { attribute: "str" },
        }),
      ),
    );
    const okCount = allocs.filter((r) => r.status === 200).length;
    const conflictCount = allocs.filter((r) => r.status === 409).length;
    assert.equal(okCount, available);
    assert.equal(conflictCount, 4);

    const afterProg = await prisma.characterProgression.findUnique({ where: { characterId: charAId } });
    const afterStats = await prisma.characterStats.findUnique({ where: { characterId: charAId } });
    assert.equal(afterProg.attributePoints, 0);
    assert.equal(afterStats.str, beforeStats.str + available);
    return `${okCount}/${attempts} succeeded, 4/4 overflow blocked (409), PG points=0 STR+${available}`;
  });

  // 12. REGRESSION: Valid Player Actions, Ownership 403, Live API & Colyseus
  await runTest(12, "Regression", "Equip/Unequip, Drop Item, Cross-Account 403, Auth Logout, Live API & Colyseus", async () => {
    // Equip Apprentice Sword
    const eq = await httpJson(TEST_API, `/api/characters/${charAId}/equipment/equip`, {
      method: "POST",
      token: tokenA,
      body: { itemId: "equip_apprentice_sword", slot: "WEAPON" },
    });
    assert.equal(eq.status, 200);
    assert.equal(eq.data.character.equipment.length, 1);

    // Unequip back to inventory
    const uneq = await httpJson(TEST_API, `/api/characters/${charAId}/equipment/unequip`, {
      method: "POST",
      token: tokenA,
      body: { slot: "WEAPON" },
    });
    assert.equal(uneq.status, 200);
    assert.equal(uneq.data.character.equipment.length, 0);

    // Drop 1 mana potion from slot 1
    const drop = await httpJson(TEST_API, `/api/characters/${charAId}/inventory/remove`, {
      method: "POST",
      token: tokenA,
      body: { slotIndex: 1, quantity: 1 },
    });
    assert.equal(drop.status, 200);

    // Cross-account access must still be 403
    const cross = await httpJson(TEST_API, `/api/characters/${charAId}`, { token: tokenB });
    assert.equal(cross.status, 403);

    // Logout revokes tokenB
    const out = await httpJson(TEST_API, "/api/auth/logout", { method: "POST", token: tokenB });
    assert.equal(out.status, 200);
    const afterLogout = await httpJson(TEST_API, "/api/auth/me", { token: tokenB });
    assert.equal(afterLogout.status, 401);

    // Live API & Colyseus regression
    const liveHealth = await httpJson(LIVE_API, "/api/health");
    assert.equal(liveHealth.status, 200);
    assert.equal(liveHealth.data.status, "ok");

    const colyseusHealth = await httpJson(LIVE_REALTIME, "/health");
    assert.equal(colyseusHealth.status, 200);
    assert.equal(colyseusHealth.data.status, "ok");

    return `equip/unequip/drop OK, cross=403, logout->401, live API & Colyseus OK`;
  });

  // 13. CONCURRENCY EXPLOIT: Simultaneous Consumable Use cannot double-consume or go negative
  await runTest(13, "Concurrency/Inventory", "5 simultaneous HTTP potion uses on qty=2 -> at most 2 succeed, qty never negative", async () => {
    // Drop HP down to 10 so multiple heals are valid
    const dmg = await httpJson(TEST_API, `/api/characters/${charAId}`, {
      method: "PATCH",
      token: tokenA,
      body: { currentHp: 10 },
    });
    assert.equal(dmg.status, 200);

    // Slot 0 currently has 2 Minor Health Potions left
    const uses = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        httpJson(TEST_API, `/api/characters/${charAId}/inventory/use`, {
          method: "POST",
          token: tokenA,
          body: { slotIndex: 0, requestId: `t14a_pot_conc_${idx}` },
        }),
      ),
    );
    const okCount = uses.filter((r) => r.status === 200).length;
    assert.ok(okCount >= 1 && okCount <= 2, `Expected 1..2 successes, got ${okCount}`);

    const slot0After = await prisma.inventoryItem.findFirst({
      where: { inventory: { characterId: charAId }, slotIndex: 0 },
    });
    if (slot0After) {
      assert.ok(slot0After.quantity >= 0);
      assert.equal(slot0After.quantity, 2 - okCount);
    } else {
      assert.equal(okCount, 2);
    }
    return `${okCount}/5 succeeded, remaining qty=${slot0After?.quantity ?? 0} (0 negative/duplication)`;
  });

  // 14. TRANSACTION ROLLBACK: Full-bag Quest/Dungeon reward rolls back atomically with 0 Gold/EXP leak
  await runTest(14, "Transaction/Rollback", "Full inventory rolls back reward claim atomically (0 Gold/EXP/state leak)", async () => {
    // Create fresh character, verify bag-full rollback on Dungeon reward claim
    const c2Res = await httpJson(TEST_API, "/api/characters", {
      method: "POST",
      token: tokenA,
      body: { name: `Rollback_${suffix.slice(-5)}`, className: "Guardian" },
    });
    assert.equal(c2Res.status, 201);
    const char2Id = c2Res.data.character.id;

    // Task 020-C: Legitimately unlock Dungeon (Q1 COMPLETED + Q6 ACTIVE) before starting run
    await prisma.characterQuest.update({
      where: { characterId_questId: { characterId: char2Id, questId: "quest_welcome_aethelgard" } },
      data: { state: "COMPLETED" },
    });
    await prisma.characterQuest.update({
      where: { characterId_questId: { characterId: char2Id, questId: "quest_ancient_ruins_trial" } },
      data: { state: "ACTIVE" },
    });

    // Start & complete dungeon legitimately via server authority
    const st = await httpJson(TEST_API, `/api/characters/${char2Id}/dungeon/start`, {
      method: "POST",
      token: tokenA,
      body: { dungeonId: "dungeon_aethelgard_ancient_ruins" },
    });
    const inst2 = st.data.instanceId;
    const kills = [
      "dungeon_wolf", "dungeon_wolf", "dungeon_wolf",
      "dungeon_wolf", "dungeon_wolf", "skeleton_guard", "skeleton_guard",
      "skeleton_guard", "skeleton_guard", "ancient_guardian_elite",
      "ancient_ruin_guardian_boss",
    ];
    for (let i = 0; i < kills.length; i++) {
      await authority.recordVerifiedEnemyKill(
        createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "dungeon-room-rb"),
        { characterId: char2Id, enemyPreset: kills[i], enemyInstanceId: `rb_${i}`, dungeonInstanceId: inst2, rng: () => 0.99 },
      );
    }
    await authority.completeVerifiedDungeonRun(
      createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "dungeon-room-rb"),
      { characterId: char2Id, instanceId: inst2 },
    );

    // Fill all remaining inventory slots directly in PG to test full-bag transaction rollback
    const inv = await prisma.inventory.findUnique({ where: { characterId: char2Id }, include: { items: true } });
    const used = new Set(inv.items.map((x) => x.slotIndex));
    for (let s = 0; s < inv.capacity; s++) {
      if (!used.has(s)) {
        await prisma.inventoryItem.create({
          data: { inventoryId: inv.id, slotIndex: s, itemId: "equip_apprentice_sword", quantity: 1 },
        });
      }
    }

    const claimFull = await httpJson(TEST_API, `/api/characters/${char2Id}/dungeon/claim`, {
      method: "POST",
      token: tokenA,
      body: { instanceId: inst2 },
    });
    assert.equal(claimFull.status, 409);
    assert.equal(claimFull.data.error, "INVENTORY_FULL");

    const runAfter = await prisma.dungeonCompletion.findUnique({ where: { instanceId: inst2 } });
    const charAfter = await prisma.character.findUnique({ where: { id: char2Id } });
    assert.equal(runAfter.rewardClaimed, false);
    assert.equal(charAfter.gold, 0);
    return `409 INVENTORY_FULL -> PG rolled back cleanly (rewardClaimed=false, gold=0)`;
  });
} finally {
  // Clean up test accounts (cascades cleanly to all test rows)
  if (userAId || userBId) {
    await prisma.user
      .deleteMany({ where: { id: { in: [userAId, userBId].filter(Boolean) } } })
      .catch(() => {});
  }
  await new Promise((resolve) => server.close(() => resolve()));
  await disconnectDatabase().catch(() => {});
}

console.log(`\n=== TASK 014-A SECURITY SUITE SUMMARY: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) {
  process.exit(1);
}
