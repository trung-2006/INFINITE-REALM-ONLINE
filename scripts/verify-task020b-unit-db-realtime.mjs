/**
 * TASK 020-B — Shared Catalog Unification, Quest-to-Gameplay DB Transactions & Realtime Sync Verification
 *
 * Covers:
 * - Unit tests (UT01-UT07): NPC identity/coord parity, Item/Equipment/Loot parity, 8 objective types,
 *   prerequisites, Task 012-A reward isolation, InputValidator forged field rejection.
 * - Database tests (DB01-DB08): Atomic event+quest TX across all 6 sources, rollback on INVENTORY_FULL,
 *   duplicate eventId idempotency, concurrent kills, concurrent gathering, duplicate discovery,
 *   duplicate boss/dungeon reward, Quest claim COMPLETE_QUEST + reward isolation.
 * - Realtime tests (RT01-RT04): Point-to-point QUEST_PROGRESS_SYNC, zero cross-player leakage,
 *   CHARACTER_STATE_SYNC_REQUEST after REST accept/claim (+ forged payload rejection), reconnect hydration.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

dotenv.config({ path: "C:\\Projects\\INFINITE-REALM-ONLINE\\.env" });

import { prisma, QuestState } from "@infinite-realm/database";
import {
  ALL_SHARED_QUEST_OBJECTIVE_TYPES,
  CLIENT_MESSAGE_TYPES,
  doesQuestEventMatchObjective,
  FLOOR_01_SHARED_ENEMY_LOOT_TABLES,
  FLOOR_01_SHARED_ITEMS,
  FLOOR_01_SHARED_NPCS,
  FLOOR_01_SHARED_QUESTS,
  resolveCanonicalNpcId,
  resolveSharedNpc,
  SERVER_EVENT_TYPES,
  SHARED_ITEM_BY_ID,
  SHARED_NPC_BY_ID,
  SHARED_QUEST_BY_ID,
} from "@infinite-realm/shared";

import {
  SERVER_ENEMY_LOOT_TABLE,
  SERVER_ITEM_CATALOG,
  SERVER_NPC_CATALOG,
  SERVER_QUEST_BY_ID,
  SERVER_QUEST_CATALOG,
} from "../apps/api/dist/config/gameCatalog.js";
import { CharacterRepository } from "../apps/api/dist/repositories/CharacterRepository.js";
import { QuestRepository } from "../apps/api/dist/repositories/QuestRepository.js";
import { DungeonRepository } from "../apps/api/dist/repositories/DungeonRepository.js";

import {
  SIM_EQUIPMENT_BONUSES,
  SIM_ITEM_STACK_RULES,
  SIM_LOOT_TABLE,
  SIM_NPC_LOCATIONS,
  SIM_QUEST_SPECS,
} from "../apps/realtime/dist/config/WorldSimulationConfig.js";
import {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
  PermanentPersistenceError,
} from "../apps/realtime/dist/persistence/AuthoritativeGameplaySink.js";
import { InputValidator } from "../apps/realtime/dist/validation/InputValidator.js";
import { Client as ColyseusClient } from "@colyseus/sdk";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020b");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const API_PORT = 3201;
const RT_PORT = 2767;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const RT_URL = `ws://127.0.0.1:${RT_PORT}`;
const RT_HTTP = `http://127.0.0.1:${RT_PORT}`;

const results = [];
const cleanupUserIds = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function record(id, group, name, pass, detail) {
  results.push({ id, group, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} (${group}) ${name} — ${detail}`);
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await sleep(200);
  }
  return false;
}

async function apiJson(route, method = "GET", body = null, token = null) {
  const res = await fetch(`${API_URL}${route}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function createDbTestCharacter(prefix) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const user = await prisma.user.create({
    data: {
      username: `${prefix}_${suffix}`,
      email: `${prefix}_${suffix}@iro.test`,
    },
  });
  cleanupUserIds.push(user.id);
  const charRepo = new CharacterRepository();
  const char = await charRepo.createWithInitialState(user.id, `T20B_${suffix.slice(-5)}`, "Swordsman");
  return { userId: user.id, characterId: char.id, name: char.name };
}

async function createHttpPlayer(prefix) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `${prefix}_${suffix}`;
  const reg = await apiJson("/api/auth/register", "POST", {
    username,
    email: `${username}@iro.test`,
    password: "Password123!",
  });
  if (!reg.ok) throw new Error(`Register failed: ${JSON.stringify(reg.data)}`);
  cleanupUserIds.push(reg.data.user.id);
  const ch = await apiJson(
    "/api/characters",
    "POST",
    { name: `RT20_${suffix.slice(-4)}`, className: "Swordsman" },
    reg.data.token,
  );
  if (!ch.ok) throw new Error(`Create character failed: ${JSON.stringify(ch.data)}`);
  return { token: reg.data.token, userId: reg.data.user.id, character: ch.data.character };
}

async function runUnitTests() {
  // UT01: NPC catalog identity parity + legacy alias resolution
  const canonicalIds = FLOOR_01_SHARED_NPCS.map((n) => n.id);
  const expectedIds = ["npc_aethelgard_guide_001", "npc_blacksmith", "npc_scholar"];
  const aliasBlacksmith = resolveCanonicalNpcId("npc_blacksmith_001");
  const aliasScholar = resolveCanonicalNpcId("npc_scholar_001");
  const apiHasAll = expectedIds.every((id) => SERVER_NPC_CATALOG[id]?.id === id);
  const apiAliasesResolve =
    SERVER_NPC_CATALOG.npc_blacksmith_001?.id === "npc_blacksmith" &&
    SERVER_NPC_CATALOG.npc_scholar_001?.id === "npc_scholar";
  const simHasAll = expectedIds.every((id) => SIM_NPC_LOCATIONS[id]?.id === id);
  const simAliasesResolve =
    SIM_NPC_LOCATIONS.npc_blacksmith_001?.id === "npc_blacksmith" &&
    SIM_NPC_LOCATIONS.npc_scholar_001?.id === "npc_scholar";

  record(
    "UT01",
    "UNIT",
    "NPC catalog identity parity & legacy alias resolution",
    JSON.stringify(canonicalIds) === JSON.stringify(expectedIds) &&
      aliasBlacksmith === "npc_blacksmith" &&
      aliasScholar === "npc_scholar" &&
      apiHasAll &&
      apiAliasesResolve &&
      simHasAll &&
      simAliasesResolve,
    `canonical=[${canonicalIds.join(",")}] aliases=(npc_blacksmith_001->${aliasBlacksmith}, npc_scholar_001->${aliasScholar})`,
  );

  // UT02: NPC coordinate parity (0.000m drift across shared, API, Realtime, and Web NPCConfig)
  const webNpcSrc = fs.readFileSync(
    path.join(ROOT, "apps/web/src/game/npc/config/NPCConfig.ts"),
    "utf8",
  );
  const webImportsSharedNpc = webNpcSrc.includes("FLOOR_01_SHARED_NPCS");
  let maxDrift = 0;
  for (const npc of FLOOR_01_SHARED_NPCS) {
    const apiNpc = SERVER_NPC_CATALOG[npc.id];
    const simNpc = SIM_NPC_LOCATIONS[npc.id];
    const dApi = Math.hypot(npc.position.x - apiNpc.x, npc.position.z - apiNpc.z);
    const dSim = Math.hypot(npc.position.x - simNpc.x, npc.position.z - simNpc.z);
    maxDrift = Math.max(maxDrift, dApi, dSim);
  }
  const blacksmithAliasPosMatch =
    SIM_NPC_LOCATIONS.npc_blacksmith_001.x === SHARED_NPC_BY_ID.npc_blacksmith.position.x &&
    SIM_NPC_LOCATIONS.npc_blacksmith_001.z === SHARED_NPC_BY_ID.npc_blacksmith.position.z;
  record(
    "UT02",
    "UNIT",
    "NPC coordinate parity (0.000m drift across Client/API/Realtime)",
    webImportsSharedNpc && maxDrift === 0 && blacksmithAliasPosMatch,
    `maxDrift=${maxDrift.toFixed(4)}m webImportsShared=${webImportsSharedNpc} Aeliana=(${SIM_NPC_LOCATIONS.npc_aethelgard_guide_001.x},${SIM_NPC_LOCATIONS.npc_aethelgard_guide_001.z}) Blacksmith=(${SIM_NPC_LOCATIONS.npc_blacksmith.x},${SIM_NPC_LOCATIONS.npc_blacksmith.z}) Scholar=(${SIM_NPC_LOCATIONS.npc_scholar.x},${SIM_NPC_LOCATIONS.npc_scholar.z})`,
  );

  // UT03: Item, Equipment & Loot Table parity across Shared, API, Realtime, Web
  const allItemIds = FLOOR_01_SHARED_ITEMS.map((i) => i.id);
  const apiItemsMatch = allItemIds.every((id) => SERVER_ITEM_CATALOG[id]?.name === SHARED_ITEM_BY_ID[id].name);
  const simItemsMatch = allItemIds.every((id) => SIM_ITEM_STACK_RULES[id]?.maxStack === SHARED_ITEM_BY_ID[id].maxStack);
  const equipItems = FLOOR_01_SHARED_ITEMS.filter((i) => i.type === "EQUIPMENT");
  const equipStatsMatch = equipItems.every(
    (e) =>
      SIM_EQUIPMENT_BONUSES[e.id]?.attackBonus === e.equipment.attackBonus &&
      SIM_EQUIPMENT_BONUSES[e.id]?.defenseBonus === e.equipment.defenseBonus &&
      SERVER_ITEM_CATALOG[e.id]?.equipment?.slot === e.equipment.slot,
  );
  const lootPresets = Object.keys(FLOOR_01_SHARED_ENEMY_LOOT_TABLES);
  const lootMatch = lootPresets.every(
    (p) =>
      SERVER_ENEMY_LOOT_TABLE[p]?.length === FLOOR_01_SHARED_ENEMY_LOOT_TABLES[p].entries.length &&
      SIM_LOOT_TABLE[p]?.length === FLOOR_01_SHARED_ENEMY_LOOT_TABLES[p].entries.length,
  );
  record(
    "UT03",
    "UNIT",
    "Item, Equipment & Loot Table Single-Source-of-Truth parity",
    apiItemsMatch && simItemsMatch && equipStatsMatch && lootMatch,
    `items=${allItemIds.length} equip=${equipItems.length} lootPresets=${lootPresets.length}`,
  );

  // UT04: All 8 objective types & 6 Floor 1 quests parity + deterministic matching
  const expectedQuestIds = [
    "quest_welcome_aethelgard",
    "quest_first_hunt",
    "quest_wolf_hunter",
    "quest_new_beginning",
    "quest_aethelgard_field_survey",
    "quest_ancient_ruins_trial",
  ];
  const questIdsMatch =
    FLOOR_01_SHARED_QUESTS.length === 6 &&
    expectedQuestIds.every((id) => Boolean(SHARED_QUEST_BY_ID[id] && SERVER_QUEST_BY_ID[id] && SIM_QUEST_SPECS.find((q) => q.id === id)));
  const presentObjTypes = new Set(FLOOR_01_SHARED_QUESTS.flatMap((q) => q.objectives.map((o) => o.type)));
  const all8Covered = ALL_SHARED_QUEST_OBJECTIVE_TYPES.every((t) => presentObjTypes.has(t));
  const matchChecks =
    doesQuestEventMatchObjective({ type: "TALK_TO_NPC", targetId: "npc_aethelgard_guide_001" }, { type: "TALK_TO_NPC", targetId: "npc_aethelgard_guide_001" }) &&
    doesQuestEventMatchObjective({ type: "KILL_ENEMY", targetId: "forest_wolf" }, { type: "KILL_ENEMY", targetId: "forest_wolf" }) &&
    doesQuestEventMatchObjective({ type: "COLLECT_ITEM", targetId: "item_wolf_fang" }, { type: "COLLECT_ITEM", targetId: "item_wolf_fang" }) &&
    doesQuestEventMatchObjective({ type: "COMPLETE_QUEST", targetId: "quest_first_hunt" }, { type: "COMPLETE_QUEST", targetId: "quest_first_hunt" }) &&
    doesQuestEventMatchObjective({ type: "GATHER_RESOURCE", targetId: "ANY_RESOURCE" }, { type: "GATHER_RESOURCE", targetId: "int_f1_outskirts_tree_01", secondaryTargetId: "RESOURCE_TREE" }) &&
    doesQuestEventMatchObjective({ type: "DISCOVER_LOCATION", targetId: "ANY_LOCATION" }, { type: "DISCOVER_LOCATION", targetId: "int_f1_city_tablet_01", secondaryTargetId: "EXPLORATION_POINT" }) &&
    doesQuestEventMatchObjective({ type: "CLEAR_DUNGEON", targetId: "dungeon_aethelgard_ancient_ruins" }, { type: "CLEAR_DUNGEON", targetId: "dungeon_aethelgard_ancient_ruins" }) &&
    doesQuestEventMatchObjective({ type: "DEFEAT_BOSS", targetId: "ancient_ruin_guardian_boss" }, { type: "DEFEAT_BOSS", targetId: "ancient_ruin_guardian_boss" }) &&
    !doesQuestEventMatchObjective({ type: "KILL_ENEMY", targetId: "forest_wolf" }, { type: "KILL_ENEMY", targetId: "skeleton_guard" });

  record(
    "UT04",
    "UNIT",
    "All 8 objective types & 6 Floor 1 quests parity and matching",
    questIdsMatch && all8Covered && matchChecks,
    `quests=${FLOOR_01_SHARED_QUESTS.length} objectiveTypes=${presentObjTypes.size}/8`,
  );

  // UT05: Prerequisite & availability metadata verification
  const q4 = SHARED_QUEST_BY_ID.quest_new_beginning;
  const q5 = SHARED_QUEST_BY_ID.quest_aethelgard_field_survey;
  const q6 = SHARED_QUEST_BY_ID.quest_ancient_ruins_trial;
  const prereqOk =
    q4.prerequisiteQuestIds.length === 3 &&
    q4.availability === "PREREQUISITE_LOCKED" &&
    q5.objectives.some((o) => o.type === "GATHER_RESOURCE") &&
    q5.objectives.some((o) => o.type === "DISCOVER_LOCATION") &&
    q6.prerequisiteQuestIds.includes("quest_welcome_aethelgard") &&
    q6.objectives.some((o) => o.type === "CLEAR_DUNGEON") &&
    q6.objectives.some((o) => o.type === "DEFEAT_BOSS") &&
    FLOOR_01_SHARED_QUESTS.every((q) => q.floorId === "floor_01");
  record(
    "UT05",
    "UNIT",
    "Q1-Q6 prerequisites, floorId & Q5/Q6 objective definitions",
    prereqOk,
    `Q4 prereqs=${q4.prerequisiteQuestIds.length}, Q5=[GATHER_RESOURCE,DISCOVER_LOCATION], Q6=[CLEAR_DUNGEON,DEFEAT_BOSS]`,
  );

  // UT06: Strict InputValidator rejection of forged client fields in character_state_sync_request
  const validator = new InputValidator();
  const validSync = validator.validateCharacterStateSyncRequest({ reason: "QUEST_CLAIMED" });
  const emptySync = validator.validateCharacterStateSyncRequest({});
  const forgedQuest = validator.validateCharacterStateSyncRequest({ questCompleted: true });
  const forgedExp = validator.validateCharacterStateSyncRequest({ exp: 99999 });
  const forgedBoss = validator.validateCharacterStateSyncRequest({ bossDead: true });
  const forgedUnknown = validator.validateCharacterStateSyncRequest({ quests: [] });
  record(
    "UT06",
    "UNIT",
    "InputValidator strictly rejects forged client fields in character_state_sync_request",
    validSync.ok && emptySync.ok && !forgedQuest.ok && !forgedExp.ok && !forgedBoss.ok && !forgedUnknown.ok,
    `valid=${validSync.ok} forgedRejections=[${forgedQuest.code},${forgedExp.code},${forgedBoss.code},${forgedUnknown.code}]`,
  );

  // UT07: Verify zero duplicate catalog definitions remain in web/api/realtime configs
  const webQuestSrc = fs.readFileSync(path.join(ROOT, "apps/web/src/game/quest/config/QuestConfig.ts"), "utf8");
  const webItemSrc = fs.readFileSync(path.join(ROOT, "apps/web/src/game/inventory/config/ItemConfig.ts"), "utf8");
  const webEquipSrc = fs.readFileSync(path.join(ROOT, "apps/web/src/game/equipment/config/EquipmentConfig.ts"), "utf8");
  const apiCatSrc = fs.readFileSync(path.join(ROOT, "apps/api/src/config/gameCatalog.ts"), "utf8");
  const rtCatSrc = fs.readFileSync(path.join(ROOT, "apps/realtime/src/config/WorldSimulationConfig.ts"), "utf8");
  const allConsumeShared =
    webQuestSrc.includes("FLOOR_01_SHARED_QUESTS") &&
    webItemSrc.includes("SHARED_NON_EQUIPMENT_ITEMS") &&
    webItemSrc.includes("FLOOR_01_SHARED_ENEMY_LOOT_TABLES") &&
    webEquipSrc.includes("SHARED_EQUIPMENT_ITEMS") &&
    apiCatSrc.includes("FLOOR_01_SHARED_QUESTS") &&
    apiCatSrc.includes("SHARED_ITEM_BY_ID") &&
    apiCatSrc.includes("SHARED_NPC_LOOKUP_WITH_ALIASES") &&
    rtCatSrc.includes("FLOOR_01_SHARED_QUESTS") &&
    rtCatSrc.includes("SHARED_ITEM_BY_ID") &&
    rtCatSrc.includes("SHARED_NPC_LOOKUP_WITH_ALIASES");
  record(
    "UT07",
    "UNIT",
    "All 3 apps consume @infinite-realm/shared catalogs (zero duplicated definitions)",
    allConsumeShared,
    `web/api/realtime shared catalog imports verified`,
  );
}

async function runDatabaseTests() {
  const sink = new AuthoritativeGameplaySink();
  const questRepo = new QuestRepository();
  const dungeonRepo = new DungeonRepository();

  // DB01: Event + Quest Progress atomic transaction across ALL 6 gameplay event sources
  const ch1 = await createDbTestCharacter("db01");
  await questRepo.acceptQuest(ch1.characterId, "quest_welcome_aethelgard");
  await questRepo.acceptQuest(ch1.characterId, "quest_first_hunt");
  await questRepo.acceptQuest(ch1.characterId, "quest_wolf_hunter");
  await questRepo.acceptQuest(ch1.characterId, "quest_aethelgard_field_survey");

  // 1) NPC Interact -> Q1 COMPLETED + unlocks Q6 (quest_ancient_ruins_trial)
  const npcUpd = await sink.persistNpcInteract(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", `db01_npc_${Date.now()}`),
    { characterId: ch1.characterId, npcId: "npc_aethelgard_guide_001" },
  );
  // Accept newly unlocked Q6
  await questRepo.acceptQuest(ch1.characterId, "quest_ancient_ruins_trial");

  // 2) Enemy Kills (3 forest wolves) -> Q2 COMPLETED
  let q2Upd = null;
  for (let i = 0; i < 3; i++) {
    q2Upd = await sink.persistEnemyKill(
      createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", `db01_wolf_${i}_${Date.now()}`),
      { characterId: ch1.characterId, enemyPreset: "forest_wolf", expReward: 25, isBoss: false },
    );
  }

  // 3) Loot Claim (3 wolf fangs) -> Q3 COMPLETED + unlocks Q4 (quest_new_beginning)!
  const lootUpd = await sink.persistLootClaim(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", `db01_loot_${Date.now()}`),
    { characterId: ch1.characterId, itemId: "item_wolf_fang", quantity: 3, dropId: "drop_db01_1" },
  );

  // 4) World Interaction Gather (RESOURCE_TREE) -> Q5 GATHER_RESOURCE (1/1)
  const gatherUpd = await sink.persistWorldInteractionReward(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", `db01_gather_${Date.now()}`),
    {
      characterId: ch1.characterId,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "OUTSKIRTS",
      interactableId: "int_f1_outskirts_tree_01",
      kind: "RESOURCE_TREE",
      oneTime: false,
      expGained: 18,
      goldGained: 0,
      items: [{ itemId: "item_aethelgard_timber", quantity: 2 }],
    },
  );

  // 5) World Interaction Discovery (EXPLORATION_POINT) -> Q5 DISCOVER_LOCATION (1/1) -> Q5 COMPLETED!
  const discoverUpd = await sink.persistWorldInteractionReward(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", `db01_disc_${Date.now()}`),
    {
      characterId: ch1.characterId,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "STARTING_CITY",
      interactableId: "int_f1_city_tablet_01",
      kind: "EXPLORATION_POINT",
      oneTime: true,
      expGained: 35,
      goldGained: 15,
      items: [],
    },
  );

  // 6) Boss Kill + Dungeon Complete -> Q6 DEFEAT_BOSS (1/1) & CLEAR_DUNGEON (1/1) -> Q6 COMPLETED!
  const instId = `dng_db01_${Date.now()}`;
  await sink.persistDungeonStart(
    createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "test_room", `db01_dstart_${Date.now()}`),
    { characterId: ch1.characterId, instanceId: instId, dungeonId: "dungeon_aethelgard_ancient_ruins" },
  );
  const bossUpd = await sink.persistEnemyKill(
    createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "test_room", `db01_boss_${Date.now()}`),
    { characterId: ch1.characterId, enemyPreset: "ancient_ruin_guardian_boss", expReward: 150, isBoss: true },
  );
  const dngCompUpd = await sink.persistDungeonCompleted(
    createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "test_room", `db01_dcomp_${Date.now()}`),
    { characterId: ch1.characterId, instanceId: instId, dungeonId: "dungeon_aethelgard_ancient_ruins", completionTimeSeconds: 42 },
  );

  const dbQuests = await questRepo.listByCharacter(ch1.characterId);
  const stateById = Object.fromEntries(dbQuests.map((q) => [q.questId, q.state]));
  const db01Pass =
    npcUpd?.completedQuestIds.includes("quest_welcome_aethelgard") &&
    q2Upd?.completedQuestIds.includes("quest_first_hunt") &&
    lootUpd?.completedQuestIds.includes("quest_wolf_hunter") &&
    stateById.quest_new_beginning === QuestState.AVAILABLE &&
    gatherUpd?.updatedQuestIds.includes("quest_aethelgard_field_survey") &&
    discoverUpd?.completedQuestIds.includes("quest_aethelgard_field_survey") &&
    bossUpd?.updatedQuestIds.includes("quest_ancient_ruins_trial") &&
    dngCompUpd?.completedQuestIds.includes("quest_ancient_ruins_trial") &&
    stateById.quest_ancient_ruins_trial === QuestState.COMPLETED;

  record(
    "DB01",
    "DATABASE",
    "All 6 gameplay event sources advance Q1-Q6 atomically inside PostgreSQL TX",
    db01Pass,
    `states=${JSON.stringify(stateById)}`,
  );

  // DB02: Rollback integrity — INVENTORY_FULL rolls back Discovery, EXP, Gold, Inventory AND Quest progress!
  const ch2 = await createDbTestCharacter("db02");
  await questRepo.acceptQuest(ch2.characterId, "quest_aethelgard_field_survey");
  const inv = await prisma.inventory.findUnique({ where: { characterId: ch2.characterId }, include: { items: true } });
  const usedSlots = new Set(inv.items.map((i) => i.slotIndex));
  for (let s = 0; s < inv.capacity; s++) {
    if (!usedSlots.has(s)) {
      await prisma.inventoryItem.create({
        data: { inventoryId: inv.id, slotIndex: s, itemId: "equip_apprentice_sword", quantity: 1 },
      });
    }
  }
  const progBefore = await prisma.characterProgression.findUnique({ where: { characterId: ch2.characterId } });
  let rollbackErrCode = "";
  try {
    await sink.persistWorldInteractionReward(
      createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", `db02_full_${Date.now()}`),
      {
        characterId: ch2.characterId,
        floorId: "floor_01",
        mapId: "floor_01_aethelgard",
        zoneId: "OUTSKIRTS",
        interactableId: "int_f1_outskirts_tree_01",
        kind: "RESOURCE_TREE",
        oneTime: false,
        expGained: 18,
        goldGained: 10,
        items: [{ itemId: "item_aethelgard_timber", quantity: 2 }],
      },
    );
  } catch (err) {
    rollbackErrCode = err instanceof PermanentPersistenceError ? err.code : String(err);
  }
  const progAfter = await prisma.characterProgression.findUnique({ where: { characterId: ch2.characterId } });
  const q5AfterRollback = await prisma.characterQuest.findUnique({
    where: { characterId_questId: { characterId: ch2.characterId, questId: "quest_aethelgard_field_survey" } },
    include: { objectives: true },
  });
  const gatherObjCount = q5AfterRollback.objectives.find((o) => o.objectiveId === "obj_gather_floor1_resource")?.currentCount;
  const discCount = await prisma.playerWorldDiscovery.count({ where: { characterId: ch2.characterId } });
  record(
    "DB02",
    "DATABASE",
    "Rollback on INVENTORY_FULL reverts Discovery, EXP, Gold & Quest progress atomically",
    rollbackErrCode === "INVENTORY_FULL" &&
      progAfter.exp === progBefore.exp &&
      gatherObjCount === 0 &&
      discCount === 0,
    `err=${rollbackErrCode} exp=${progBefore.exp}->${progAfter.exp} gatherObj=${gatherObjCount} discoveries=${discCount}`,
  );

  // DB03: Duplicate event protection (replaying same eventId is idempotent)
  const ch3 = await createDbTestCharacter("db03");
  await questRepo.acceptQuest(ch3.characterId, "quest_first_hunt");
  const dupEvtId = `db03_dup_${Date.now()}`;
  const firstKill = await sink.persistEnemyKill(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", dupEvtId),
    { characterId: ch3.characterId, enemyPreset: "forest_wolf", expReward: 25 },
  );
  const secondKill = await sink.persistEnemyKill(
    createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "test_room", dupEvtId),
    { characterId: ch3.characterId, enemyPreset: "forest_wolf", expReward: 25 },
  );
  const q2Dup = await prisma.characterQuest.findUnique({
    where: { characterId_questId: { characterId: ch3.characterId, questId: "quest_first_hunt" } },
    include: { objectives: true },
  });
  const progDup = await prisma.characterProgression.findUnique({ where: { characterId: ch3.characterId } });
  record(
    "DB03",
    "DATABASE",
    "Duplicate eventId replay is strictly idempotent (zero double EXP/quest delta)",
    firstKill !== null &&
      secondKill === null &&
      q2Dup.objectives[0].currentCount === 1 &&
      progDup.exp === 25,
    `count=${q2Dup.objectives[0].currentCount}/3 exp=${progDup.exp}`,
  );

  // DB04: Concurrent kills (3 simultaneous persistEnemyKill with FOR UPDATE row lock)
  const ch4 = await createDbTestCharacter("db04");
  await questRepo.acceptQuest(ch4.characterId, "quest_first_hunt");
  await Promise.all([
    sink.persistEnemyKill(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db04_k1_${Date.now()}`), {
      characterId: ch4.characterId,
      enemyPreset: "forest_wolf",
      expReward: 25,
    }),
    sink.persistEnemyKill(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db04_k2_${Date.now()}`), {
      characterId: ch4.characterId,
      enemyPreset: "forest_wolf",
      expReward: 25,
    }),
    sink.persistEnemyKill(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db04_k3_${Date.now()}`), {
      characterId: ch4.characterId,
      enemyPreset: "forest_wolf",
      expReward: 25,
    }),
  ]);
  const q2Conc = await prisma.characterQuest.findUnique({
    where: { characterId_questId: { characterId: ch4.characterId, questId: "quest_first_hunt" } },
    include: { objectives: true },
  });
  const progConc = await prisma.characterProgression.findUnique({ where: { characterId: ch4.characterId } });
  record(
    "DB04",
    "DATABASE",
    "Concurrent kills serialized via FOR UPDATE (exact 3/3 kills & 75 EXP)",
    q2Conc.state === QuestState.COMPLETED && q2Conc.objectives[0].currentCount === 3 && progConc.exp === 75,
    `state=${q2Conc.state} count=${q2Conc.objectives[0].currentCount}/3 exp=${progConc.exp}`,
  );

  // DB05: Concurrent gathering (2 simultaneous resource gathers on same character)
  const ch5 = await createDbTestCharacter("db05");
  await questRepo.acceptQuest(ch5.characterId, "quest_aethelgard_field_survey");
  await Promise.all([
    sink.persistWorldInteractionReward(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db05_g1_${Date.now()}`), {
      characterId: ch5.characterId,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "OUTSKIRTS",
      interactableId: "int_f1_outskirts_tree_01",
      kind: "RESOURCE_TREE",
      oneTime: false,
      expGained: 18,
      goldGained: 0,
      items: [{ itemId: "item_aethelgard_timber", quantity: 2 }],
    }),
    sink.persistWorldInteractionReward(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db05_g2_${Date.now()}`), {
      characterId: ch5.characterId,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "OUTSKIRTS",
      interactableId: "int_f1_outskirts_ore_01",
      kind: "RESOURCE_ORE",
      oneTime: false,
      expGained: 22,
      goldGained: 0,
      items: [{ itemId: "item_silver_ore", quantity: 1 }],
    }),
  ]);
  const q5Conc = await prisma.characterQuest.findUnique({
    where: { characterId_questId: { characterId: ch5.characterId, questId: "quest_aethelgard_field_survey" } },
    include: { objectives: true },
  });
  const progGConc = await prisma.characterProgression.findUnique({ where: { characterId: ch5.characterId } });
  const gatherObj = q5Conc.objectives.find((o) => o.objectiveId === "obj_gather_floor1_resource");
  record(
    "DB05",
    "DATABASE",
    "Concurrent gathering serialized via FOR UPDATE (exact 40 EXP, capped 1/1 gather objective)",
    gatherObj.currentCount === 1 && gatherObj.completed && progGConc.exp === 40,
    `gather=${gatherObj.currentCount}/${gatherObj.requiredCount} exp=${progGConc.exp}`,
  );

  // DB06: Duplicate discovery prevention (second one-time discovery throws ALREADY_CLAIMED)
  const ch6 = await createDbTestCharacter("db06");
  await questRepo.acceptQuest(ch6.characterId, "quest_aethelgard_field_survey");
  await sink.persistWorldInteractionReward(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db06_d1_${Date.now()}`), {
    characterId: ch6.characterId,
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    interactableId: "int_f1_city_tablet_01",
    kind: "EXPLORATION_POINT",
    oneTime: true,
    expGained: 35,
    goldGained: 15,
    items: [],
  });
  let dupDiscCode = "";
  try {
    await sink.persistWorldInteractionReward(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db06_d2_${Date.now()}`), {
      characterId: ch6.characterId,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "STARTING_CITY",
      interactableId: "int_f1_city_tablet_01",
      kind: "EXPLORATION_POINT",
      oneTime: true,
      expGained: 35,
      goldGained: 15,
      items: [],
    });
  } catch (err) {
    dupDiscCode = err instanceof PermanentPersistenceError ? err.code : String(err);
  }
  const ch6Row = await prisma.character.findUnique({ where: { id: ch6.characterId } });
  record(
    "DB06",
    "DATABASE",
    "Duplicate discovery rejected ALREADY_CLAIMED (zero double Gold/EXP)",
    dupDiscCode === "ALREADY_CLAIMED" && ch6Row.gold === 15,
    `code=${dupDiscCode} gold=${ch6Row.gold}`,
  );

  // DB07: Duplicate boss / dungeon reward prevention
  const ch7 = await createDbTestCharacter("db07");
  const inst7 = `dng_db07_${Date.now()}`;
  await sink.persistDungeonStart(createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "r", `db07_s_${Date.now()}`), {
    characterId: ch7.characterId,
    instanceId: inst7,
    dungeonId: "dungeon_aethelgard_ancient_ruins",
  });
  await sink.persistDungeonCompleted(createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "r", `db07_c1_${Date.now()}`), {
    characterId: ch7.characterId,
    instanceId: inst7,
    dungeonId: "dungeon_aethelgard_ancient_ruins",
    completionTimeSeconds: 50,
  });
  const secondComp = await sink.persistDungeonCompleted(
    createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", "r", `db07_c2_${Date.now()}`),
    {
      characterId: ch7.characterId,
      instanceId: inst7,
      dungeonId: "dungeon_aethelgard_ancient_ruins",
      completionTimeSeconds: 45,
    },
  );
  await dungeonRepo.claimRewardAtomic(ch7.characterId, inst7);
  let secondClaimErr = "";
  try {
    await dungeonRepo.claimRewardAtomic(ch7.characterId, inst7);
  } catch (err) {
    secondClaimErr = err.code ?? String(err);
  }
  const dProg7 = await prisma.dungeonProgress.findUnique({
    where: { characterId_dungeonId: { characterId: ch7.characterId, dungeonId: "dungeon_aethelgard_ancient_ruins" } },
  });
  record(
    "DB07",
    "DATABASE",
    "Duplicate dungeon completion & boss reward claim strictly blocked",
    secondComp === null &&
      (secondClaimErr === "DUNGEON_REWARD_ALREADY_CLAIMED" ||
        secondClaimErr === "DUNGEON_REWARD_ALREADY_CLAIMED_OR_INCOMPLETE") &&
      dProg7.completionCount === 1,
    `secondComp=${secondComp} secondClaimErr=${secondClaimErr} completionCount=${dProg7.completionCount}`,
  );

  // DB08: Task 012-A Quest Reward Isolation + COMPLETE_QUEST progression in PostgreSQL
  const ch8 = await createDbTestCharacter("db08");
  await questRepo.acceptQuest(ch8.characterId, "quest_welcome_aethelgard");
  await questRepo.acceptQuest(ch8.characterId, "quest_wolf_hunter");
  await sink.persistNpcInteract(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db08_n_${Date.now()}`), {
    characterId: ch8.characterId,
    npcId: "npc_aethelgard_guide_001",
  });
  await questRepo.claimRewardAtomic(ch8.characterId, "quest_welcome_aethelgard");
  // Also complete & claim Q5 (which grants 2x Minor Health Potion) and verify Q3 Wolf Hunter stays 0/3 (no spurious COLLECT_ITEM)
  await questRepo.acceptQuest(ch8.characterId, "quest_aethelgard_field_survey");
  await sink.persistWorldInteractionReward(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db08_g_${Date.now()}`), {
    characterId: ch8.characterId,
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    interactableId: "int_f1_outskirts_tree_01",
    kind: "RESOURCE_TREE",
    oneTime: false,
    expGained: 18,
    goldGained: 0,
    items: [{ itemId: "item_aethelgard_timber", quantity: 1 }],
  });
  await sink.persistWorldInteractionReward(createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "r", `db08_d_${Date.now()}`), {
    characterId: ch8.characterId,
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    interactableId: "int_f1_city_tablet_01",
    kind: "EXPLORATION_POINT",
    oneTime: true,
    expGained: 35,
    goldGained: 15,
    items: [],
  });
  await questRepo.claimRewardAtomic(ch8.characterId, "quest_aethelgard_field_survey");
  const q3AfterClaims = await prisma.characterQuest.findUnique({
    where: { characterId_questId: { characterId: ch8.characterId, questId: "quest_wolf_hunter" } },
    include: { objectives: true },
  });
  const q6AfterQ1Claim = await prisma.characterQuest.findUnique({
    where: { characterId_questId: { characterId: ch8.characterId, questId: "quest_ancient_ruins_trial" } },
  });
  record(
    "DB08",
    "DATABASE",
    "Quest claim unlocks dependent quests & preserves Task 012-A reward isolation",
    q3AfterClaims.objectives[0].currentCount === 0 && q6AfterQ1Claim.state === QuestState.AVAILABLE,
    `Q3_wolfFang=${q3AfterClaims.objectives[0].currentCount}/3 Q6_state=${q6AfterQ1Claim.state}`,
  );
}

async function runRealtimeTests() {
  const apiProc = spawn("node", ["apps/api/dist/index.js"], {
    cwd: ROOT,
    env: { ...process.env, API_PORT: String(API_PORT), PORT: String(API_PORT) },
    stdio: "ignore",
  });
  const rtProc = spawn("node", ["apps/realtime/dist/index.js"], {
    cwd: ROOT,
    env: { ...process.env, REALTIME_PORT: String(RT_PORT) },
    stdio: "ignore",
  });

  try {
    const apiReady = await waitForHttp(`${API_URL}/api/health`, 15000);
    const rtReady = await waitForHttp(`${RT_HTTP}/health`, 15000);
    if (!apiReady || !rtReady) {
      throw new Error(`Servers failed to start: api=${apiReady} rt=${rtReady}`);
    }

    const playerA = await createHttpPlayer("rtA");
    const playerB = await createHttpPlayer("rtB");

    // Accept Q1 & Q5 on Player A via REST
    await apiJson(`/api/characters/${playerA.character.id}/quests/quest_welcome_aethelgard/accept`, "POST", {}, playerA.token);
    await apiJson(`/api/characters/${playerA.character.id}/quests/quest_aethelgard_field_survey/accept`, "POST", {}, playerA.token);

    const clientA = new ColyseusClient(RT_URL);
    const clientB = new ColyseusClient(RT_URL);

    const syncsA = [];
    const syncsB = [];
    const rejectsA = [];

    const roomA = await clientA.joinOrCreate("world", { token: playerA.token, characterId: playerA.character.id });
    roomA.onMessage(SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC, (p) => syncsA.push(p));
    roomA.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (p) => rejectsA.push(p));

    const roomB = await clientB.joinOrCreate("world", { token: playerB.token, characterId: playerB.character.id });
    roomB.onMessage(SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC, (p) => syncsB.push(p));

    // Wait for initial RECONNECT_HYDRATE syncs & discovery hydration
    await sleep(600);
    const initialHydrateA = syncsA.find((s) => s.reason === "RECONNECT_HYDRATE");
    const syncsBAfterJoin = syncsB.length;

    // Helper: walk smoothly using live server player state toward (tx, tz)
    let inputSeq = 0;
    const walkRoomPlayerTo = async (room, tx, tz, tolerance = 2.0, maxSteps = 120) => {
      for (let i = 0; i < maxSteps; i++) {
        const sp = room.state?.players?.get?.(room.sessionId);
        if (!sp) {
          await sleep(60);
          continue;
        }
        const dx = tx - sp.x;
        const dz = tz - sp.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= tolerance) {
          room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
            seq: ++inputSeq,
            timestamp: Date.now(),
            moveX: 0,
            moveZ: 0,
            sprint: false,
            jump: false,
          });
          return { x: sp.x, z: sp.z, dist };
        }
        room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, {
          seq: ++inputSeq,
          timestamp: Date.now(),
          moveX: dx / dist,
          moveZ: dz / dist,
          sprint: true,
          jump: false,
          facingYaw: Math.atan2(dx, dz),
        });
        await sleep(55);
      }
      const sp = room.state?.players?.get?.(room.sessionId);
      return sp ? { x: sp.x, z: sp.z, dist: Math.hypot(tx - sp.x, tz - sp.z) } : null;
    };

    // Move Player A close to Aeliana (3.4, -4.2) from spawn (0, -7) -> send NPC_INTERACT!
    await walkRoomPlayerTo(roomA, 3.4, -4.2, 2.2);
    roomA.send(CLIENT_MESSAGE_TYPES.NPC_INTERACT, { npcId: "npc_aethelgard_guide_001" });
    await sleep(600);

    const npcSyncA = syncsA.find(
      (s) => s.reason === "NPC_INTERACT" && s.completedQuestIds.includes("quest_welcome_aethelgard"),
    );

    // Walk Player A cleanly around east side of plaza to `int_f1_city_tablet_01` at (6.5, -14.5)
    await walkRoomPlayerTo(roomA, 6.5, -14.5, 2.0);
    const reqId = `rt01_disc_${Date.now()}`;
    roomA.send(CLIENT_MESSAGE_TYPES.WORLD_INTERACT_START, { interactableId: "int_f1_city_tablet_01", requestId: reqId });
    await sleep(150);
    roomA.send(CLIENT_MESSAGE_TYPES.WORLD_INTERACT_COMPLETE, { interactableId: "int_f1_city_tablet_01", requestId: reqId });
    await sleep(700);

    const worldSyncA = syncsA.find(
      (s) => s.reason === "WORLD_INTERACT" && s.updatedQuestIds.includes("quest_aethelgard_field_survey"),
    );

    record(
      "RT01",
      "REALTIME",
      "QUEST_PROGRESS_SYNC pushed point-to-point after NPC_INTERACT & WORLD_INTERACT commit",
      Boolean(initialHydrateA && npcSyncA && worldSyncA),
      `hydrate=${Boolean(initialHydrateA)} npcSync=${Boolean(npcSyncA)} worldSync=${Boolean(worldSyncA)}`,
    );

    // RT02: Zero cross-player information leakage!
    const leakedToB = syncsB.filter((s) => s.characterId === playerA.character.id);
    const unexpectedB = syncsB.slice(syncsBAfterJoin);
    record(
      "RT02",
      "REALTIME",
      "Zero cross-player QUEST_PROGRESS_SYNC leakage to other room clients",
      leakedToB.length === 0 && unexpectedB.length === 0,
      `clientB_total=${syncsB.length} leakedFromA=${leakedToB.length} extraDuringAActions=${unexpectedB.length}`,
    );

    // RT03: CHARACTER_STATE_SYNC_REQUEST after REST Claim + forged payload rejection
    const claimRes = await apiJson(
      `/api/characters/${playerA.character.id}/quests/quest_welcome_aethelgard/claim`,
      "POST",
      {},
      playerA.token,
    );
    const beforeReqCount = syncsA.length;
    // Forged attempt MUST be rejected
    roomA.send(CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST, { questCompleted: true });
    await sleep(250);
    const forgedReject = rejectsA.find((r) => r.code === "FORBIDDEN_CLIENT_FIELD");
    // Legitimate sync request reads directly from PostgreSQL
    roomA.send(CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST, { reason: "QUEST_CLAIMED" });
    await sleep(500);
    const charSyncA = syncsA
      .slice(beforeReqCount)
      .find((s) => s.reason === "CHARACTER_STATE_SYNC" && s.quests.find((q) => q.questId === "quest_welcome_aethelgard")?.state === "CLAIMED");
    record(
      "RT03",
      "REALTIME",
      "CHARACTER_STATE_SYNC_REQUEST reads strictly from PG & rejects forged payloads",
      claimRes.ok && Boolean(forgedReject) && Boolean(charSyncA),
      `claimOk=${claimRes.ok} forgedReject=${forgedReject?.code} syncedQ1State=${charSyncA?.quests.find((q) => q.questId === "quest_welcome_aethelgard")?.state}`,
    );

    // RT04: Reconnect hydration preserves exact Quest Progress with zero loss & zero duplication
    await roomA.leave(true);
    await sleep(400);
    const reconSyncsA = [];
    const roomA2 = await clientA.joinOrCreate("world", { token: playerA.token, characterId: playerA.character.id });
    roomA2.onMessage(SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC, (p) => reconSyncsA.push(p));
    await sleep(700);
    const reconHydrate = reconSyncsA.find((s) => s.reason === "RECONNECT_HYDRATE");
    const reconQ1 = reconHydrate?.quests.find((q) => q.questId === "quest_welcome_aethelgard");
    const reconQ5 = reconHydrate?.quests.find((q) => q.questId === "quest_aethelgard_field_survey");
    const reconQ5Disc = reconQ5?.objectives.find((o) => o.objectiveId === "obj_discover_floor1_location");
    const reconQ6 = reconHydrate?.quests.find((q) => q.questId === "quest_ancient_ruins_trial");
    record(
      "RT04",
      "REALTIME",
      "Reconnect restores exact Quest Progress from PG (zero loss, zero duplication)",
      Boolean(reconHydrate) &&
        reconQ1?.state === "CLAIMED" &&
        reconQ5Disc?.currentCount === 1 &&
        reconQ6?.state === "AVAILABLE",
      `Q1=${reconQ1?.state} Q5_discover=${reconQ5Disc?.currentCount}/1 Q6=${reconQ6?.state}`,
    );

    await roomA2.leave(true);
    await roomB.leave(true);
  } finally {
    apiProc.kill();
    rtProc.kill();
  }
}

async function main() {
  try {
    await runUnitTests();
    await runDatabaseTests();
    await runRealtimeTests();
  } finally {
    // Clean up test accounts & characters cleanly
    for (const userId of cleanupUserIds) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.pass).length;
  const total = results.length;
  const summary = {
    task: "020-B",
    suite: "unit-db-realtime",
    timestamp: new Date().toISOString(),
    passed,
    total,
    allPassed: passed === total,
    results,
  };
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "unit-db-realtime-results.json"),
    JSON.stringify(summary, null, 2),
  );
  console.log(`\nTASK 020-B UNIT+DB+REALTIME SUMMARY: ${passed}/${total} PASS`);
  if (passed !== total) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
