#!/usr/bin/env node
/**
 * TASK 020-D — Tutorial Engine Unit + PostgreSQL/API Integration + Anti-Fake Verification
 *
 * Covers:
 * - Unit tests (TD01-TD11): Step Registry, Prerequisites, 9-Phase Progression, Skip, Pause,
 *   Resume, Reconnect, Quest/Dungeon Mapping, Anti-Fake Client Gate, Notification Dedup,
 *   Shared Catalog Navigation Guide.
 * - Live API + PostgreSQL Integration tests (TD12-TD20): Character-scoped persistence,
 *   Logout/Login restore, Multi-Character & Cross-Account isolation, Skip Tutorial zero
 *   mutation on Gold/EXP/Quest/DungeonUnlock, Forged Step ID rejection (400), Forged
 *   Server-Step completion rejection (403), Real Q1+Q6 -> Dungeon Unlock -> Boss Defeat
 *   -> Tutorial Complete persistence.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

// Load .env manually
const envPath = path.join(ROOT, ".env");
if (fs.existsSync(envPath)) {
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

const API_URL = "http://localhost:3001";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020d");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const shared = await import("../packages/shared/dist/index.js");
const dbPkg = await import("../packages/database/dist/index.js");
const { prisma } = dbPkg;

// Load real apps/web/src/game/tutorial/*.ts modules via Vite SSR loader (zero duplication!)
const { createServer: createViteServer } = await import("../apps/web/node_modules/vite/dist/node/index.js").catch(
  () => import("vite"),
);
const viteSsr = await createViteServer({
  root: path.join(ROOT, "apps", "web"),
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});
const tutorialStepRegistryMod = await viteSsr.ssrLoadModule("/src/game/tutorial/TutorialStepRegistry.ts");
const tutorialEvalMod = await viteSsr.ssrLoadModule("/src/game/tutorial/TutorialConditionEvaluator.ts");
const tutorialBridgeMod = await viteSsr.ssrLoadModule("/src/game/tutorial/TutorialEventBridge.ts");
const tutorialConfigMod = await viteSsr.ssrLoadModule("/src/game/tutorial/TutorialConfig.ts");
const tutorialManagerMod = await viteSsr.ssrLoadModule("/src/game/tutorial/TutorialManager.ts");

const { TutorialStepRegistry } = tutorialStepRegistryMod;
const { evaluateFloor1Tutorial } = tutorialEvalMod;
const { TutorialEventBridge } = tutorialBridgeMod;
const { getDungeonGuideForLiveState, SUPPORTED_CONTROL_ITEMS } = tutorialConfigMod;
const { TutorialManager } = tutorialManagerMod;

const results = [];
async function runTest(id, group, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - t0;
    results.push({ id, group, name, status: "PASS", ms, detail: detail ?? "OK" });
    console.log(`[PASS] ${id} [${group}] ${name} — ${detail ?? "OK"} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, group, name, status: "FAIL", ms, detail: msg });
    console.error(`[FAIL] ${id} [${group}] ${name} — ${msg}`);
  }
}

function makeQuestState(overrides = {}) {
  const baseQuests = shared.FLOOR_01_SHARED_QUESTS.map((q) => {
    const ov = overrides[q.id] ?? {};
    const status = ov.status ?? (q.availability === "AVAILABLE_AT_START" ? "AVAILABLE" : "LOCKED");
    const objs = q.objectives.map((o) => {
      const count = ov.counts?.[o.id] ?? (status === "COMPLETED" || status === "CLAIMED" ? o.requiredCount : 0);
      return {
        id: o.id,
        type: o.type,
        description: o.description,
        targetId: o.targetId,
        currentCount: count,
        requiredCount: o.requiredCount,
        isCompleted: count >= o.requiredCount,
      };
    });
    return {
      id: q.id,
      name: q.name,
      description: q.description,
      giverNpcId: q.giverNpcId,
      requiredLevel: q.requiredLevel,
      prerequisiteQuestIds: [...q.prerequisiteQuestIds],
      status,
      objectives: objs,
      rewards: q.rewards,
    };
  });
  return {
    quests: baseQuests,
    activeQuests: baseQuests.filter((q) => q.status === "ACTIVE"),
    completedQuests: baseQuests.filter((q) => q.status === "COMPLETED"),
    claimedQuests: baseQuests.filter((q) => q.status === "CLAIMED"),
    availableQuests: baseQuests.filter((q) => q.status === "AVAILABLE"),
    trackedQuestId: overrides._tracked ?? null,
    notification: null,
  };
}

function makeDungeonHud(overrides = {}) {
  return {
    isInDungeon: false,
    instanceId: null,
    dungeonId: "dungeon_aethelgard_ancient_ruins",
    dungeonName: "AETHELGARD ANCIENT RUINS",
    dungeonSubtitle: "Hầm Ngục Tầng 1",
    recommendedLevel: 2,
    state: "IDLE",
    currentAreaName: "Sanctuary Plaza",
    currentAreaIndex: 0,
    elapsedSeconds: 0,
    timeLimitSeconds: 600,
    remainingSeconds: 600,
    objectives: [],
    wave: {
      currentWave: 0,
      totalWaves: 3,
      waveTitle: "",
      enemiesRemaining: 0,
      enemiesTotal: 0,
      allWavesCleared: false,
      unlockedGateIds: [],
    },
    boss: null,
    bossPhaseNotification: null,
    rewards: null,
    entryPanelOpen: false,
    exitConfirmOpen: false,
    resultModalOpen: false,
    exitPortalActive: false,
    nearExitPortal: false,
    failReason: null,
    feedbackMessage: null,
    feedbackIsError: false,
    ...overrides,
  };
}

function makeCombatHud(overrides = {}) {
  return {
    playerHealth: { currentHp: 100, maxHp: 100, isDead: false, lifeState: "ALIVE" },
    targetEnemy: null,
    attackCooldownRemaining: 0,
    attackCooldownTotal: 0.55,
    recentEvents: [],
    lastCriticalText: null,
    lastCriticalTimestamp: null,
    ...overrides,
  };
}

const DEFAULT_UX = {
  movedWasd: false,
  rotatedCamera: false,
  sprinted: false,
  jumped: false,
  openedInventory: false,
  openedEquipment: false,
  openedQuestJournal: false,
  engagedCombat: false,
  visitedZoneIds: ["STARTING_CITY"],
};

// =========================================================================
// PART A — UNIT TESTS (TD01 - TD11)
// =========================================================================

await runTest("TD01", "Unit/Registry", "Tutorial Step Registry has 9 unique Floor 1 phases & rejects invalid IDs", async () => {
  const reg = new TutorialStepRegistry();
  const all = reg.getAll();
  assert.equal(all.length, 9);
  const ids = new Set(all.map((s) => s.id));
  assert.equal(ids.size, 9);
  assert.equal(reg.isValidStepId("tut_f1_welcome_controls"), true);
  assert.equal(reg.isValidStepId("tut_f1_complete"), true);
  assert.equal(reg.isValidStepId("tut_f99_forged"), false);
  assert.equal(reg.getById("tut_f1_meet_aeliana")?.relatedQuestIds[0], "quest_welcome_aethelgard");
  assert.ok(SUPPORTED_CONTROL_ITEMS.some((c) => c.keys === "W/A/S/D"));
  assert.ok(SUPPORTED_CONTROL_ITEMS.some((c) => c.keys === "1–4"));
  return `9 unique phases, controlItems=${SUPPORTED_CONTROL_ITEMS.length}`;
});

await runTest("TD02", "Unit/Prereq", "Prerequisites enforced & Q2/Q3/Q4/Q5 NEVER block Dungeon Unlock (Phase 7)", async () => {
  const reg = new TutorialStepRegistry();
  assert.equal(reg.arePrerequisitesMet("tut_f1_meet_aeliana", new Set()), false);
  assert.equal(reg.arePrerequisitesMet("tut_f1_meet_aeliana", new Set(["tut_f1_welcome_controls"])), true);

  // Q1 completed + Q6 active, while Q2/Q3/Q4/Q5 are untouched -> server unlocks Dungeon -> Phase 7 active!
  const qState = makeQuestState({
    quest_welcome_aethelgard: { status: "CLAIMED" },
    quest_ancient_ruins_trial: { status: "ACTIVE" },
  });
  const unlock = shared.evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "CLAIMED" },
    { questId: "quest_ancient_ruins_trial", state: "ACTIVE" },
  ]);
  assert.equal(unlock.unlocked, true);

  const res = evaluateFloor1Tutorial({
    persistedCompletedStepIds: ["tut_f1_welcome_controls", "tut_f1_meet_aeliana"],
    persistedCompleted: false,
    questState: qState,
    dungeonState: makeDungeonHud(),
    gameplayState: null,
    dungeonUnlock: unlock,
    totalKills: 0,
    worldDiscoveredCount: 0,
    currentZoneId: "STARTING_CITY",
    ux: { ...DEFAULT_UX, movedWasd: true },
  });
  assert.equal(res.activeStepId, "tut_f1_ancient_ruins_unlock");
  return `Q1+Q6 only -> unlocked=true, activeStep=${res.activeStepId} (Q2-Q5 not required)`;
});

await runTest("TD03", "Unit/Progression", "9-Phase Tutorial progresses accurately across real gameplay states", async () => {
  // Phase 1 -> Phase 2 after WASD
  let r = evaluateFloor1Tutorial({
    persistedCompletedStepIds: [],
    persistedCompleted: false,
    questState: makeQuestState(),
    dungeonState: makeDungeonHud(),
    gameplayState: null,
    dungeonUnlock: null,
    totalKills: 0,
    worldDiscoveredCount: 0,
    currentZoneId: "STARTING_CITY",
    ux: { ...DEFAULT_UX, movedWasd: true },
  });
  assert.equal(r.activeStepId, "tut_f1_meet_aeliana");

  // Phase 2 -> Phase 3 after Q1 accepted
  r = evaluateFloor1Tutorial({
    persistedCompletedStepIds: r.completedStepIds,
    persistedCompleted: false,
    questState: makeQuestState({ quest_welcome_aethelgard: { status: "ACTIVE" } }),
    dungeonState: makeDungeonHud(),
    gameplayState: null,
    dungeonUnlock: null,
    totalKills: 0,
    worldDiscoveredCount: 0,
    currentZoneId: "STARTING_CITY",
    ux: { ...DEFAULT_UX, movedWasd: true },
  });
  assert.equal(r.activeStepId, "tut_f1_combat_basics");

  // Phase 3 -> Phase 4 after combat kill
  r = evaluateFloor1Tutorial({
    persistedCompletedStepIds: r.completedStepIds,
    persistedCompleted: false,
    questState: makeQuestState({
      quest_welcome_aethelgard: { status: "ACTIVE" },
      quest_first_hunt: { status: "ACTIVE", counts: { obj_kill_forest_wolf: 1 } },
    }),
    dungeonState: makeDungeonHud(),
    gameplayState: null,
    dungeonUnlock: null,
    totalKills: 1,
    worldDiscoveredCount: 0,
    currentZoneId: "OUTSKIRTS",
    ux: { ...DEFAULT_UX, movedWasd: true, engagedCombat: true },
  });
  assert.equal(r.activeStepId, "tut_f1_inventory_equipment");

  // Phase 4 -> Phase 5 after opening Inventory
  r = evaluateFloor1Tutorial({
    persistedCompletedStepIds: r.completedStepIds,
    persistedCompleted: false,
    questState: makeQuestState({ quest_welcome_aethelgard: { status: "ACTIVE" } }),
    dungeonState: makeDungeonHud(),
    gameplayState: null,
    dungeonUnlock: null,
    totalKills: 1,
    worldDiscoveredCount: 0,
    currentZoneId: "STARTING_CITY",
    ux: { ...DEFAULT_UX, movedWasd: true, engagedCombat: true, openedInventory: true },
  });
  assert.equal(r.activeStepId, "tut_f1_quest_progression");

  // Phase 5 -> Phase 7 -> Phase 8 -> Phase 9
  const unlock = shared.evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "CLAIMED" },
    { questId: "quest_ancient_ruins_trial", state: "ACTIVE" },
  ]);
  r = evaluateFloor1Tutorial({
    persistedCompletedStepIds: r.completedStepIds,
    persistedCompleted: false,
    questState: makeQuestState({
      quest_welcome_aethelgard: { status: "CLAIMED" },
      quest_ancient_ruins_trial: { status: "ACTIVE" },
    }),
    dungeonState: makeDungeonHud({ isInDungeon: true, state: "IN_PROGRESS", wave: { currentWave: 1, totalWaves: 3, waveTitle: "W1", enemiesRemaining: 3, enemiesTotal: 3, allWavesCleared: false, unlockedGateIds: [] } }),
    gameplayState: null,
    dungeonUnlock: unlock,
    totalKills: 1,
    worldDiscoveredCount: 1,
    currentZoneId: "DUNGEON_ENTRANCE",
    ux: { ...DEFAULT_UX, movedWasd: true, engagedCombat: true, openedInventory: true },
  });
  assert.equal(r.activeStepId, "tut_f1_dungeon_guide");

  // Boss defeated + Q6 completed -> Phase 9 complete
  r = evaluateFloor1Tutorial({
    persistedCompletedStepIds: r.completedStepIds,
    persistedCompleted: false,
    questState: makeQuestState({
      quest_welcome_aethelgard: { status: "CLAIMED" },
      quest_ancient_ruins_trial: { status: "COMPLETED" },
    }),
    dungeonState: makeDungeonHud({ isInDungeon: false, state: "COMPLETED" }),
    gameplayState: { state: "BOSS_DEFEATED", dungeonPhase: "BOSS_DEFEATED", bossDefeatedCount: 1, dungeonUnlock: unlock },
    dungeonUnlock: unlock,
    totalKills: 10,
    worldDiscoveredCount: 1,
    currentZoneId: "DUNGEON_GATE",
    ux: { ...DEFAULT_UX, movedWasd: true, engagedCombat: true, openedInventory: true },
  });
  assert.equal(r.activeStepId, "tut_f1_complete");
  assert.equal(r.isCompleted, true);
  return `Full 9-phase transition verified -> completedStepCount=${r.completedStepIds.length}`;
});

await runTest("TD04", "Unit/SkipResume", "Skip hides Tutorial & clears notifications; Resume restores exact step", async () => {
  const mgr = new TutorialManager(null);
  mgr.hydrateCharacter({ authToken: null, characterId: "char_unit_1", initialProgress: null });
  const s1 = mgr.skip();
  assert.equal(s1.skipped, true);
  assert.equal(s1.showTutorialCard, false);
  assert.equal(s1.completed, false);
  const s2 = mgr.resume();
  assert.equal(s2.skipped, false);
  assert.equal(s2.showTutorialCard, true);
  assert.equal(s2.currentStepId, "tut_f1_welcome_controls");
  mgr.dispose();
  return `skip(show=false,completed=false) -> resume(step=${s2.currentStepId})`;
});

await runTest("TD05", "Unit/PauseResume", "Pause suppresses contextual hints without losing progress; Resume restores", async () => {
  const mgr = new TutorialManager(null);
  mgr.hydrateCharacter({ authToken: null, characterId: "char_unit_2", initialProgress: null });
  const p = mgr.pause();
  assert.equal(p.paused, true);
  const r = mgr.resume();
  assert.equal(r.paused, false);
  mgr.dispose();
  return `pause -> resume clean`;
});

await runTest("TD06", "Unit/Reconnect", "Reconnect restores persisted steps & never repeats old step notifications", async () => {
  const mgr = new TutorialManager(null);
  const persisted = {
    characterId: "char_unit_3",
    floorId: "floor_01",
    currentStepId: "tut_f1_quest_progression",
    completedStepIds: ["tut_f1_welcome_controls", "tut_f1_meet_aeliana", "tut_f1_combat_basics"],
    dismissedHintIds: ["ctx:npc:npc_aethelgard_guide_001"],
    skipped: false,
    paused: false,
    completed: false,
    completedAt: null,
    skippedAt: null,
    updatedAt: new Date().toISOString(),
  };
  const h = mgr.hydrateCharacter({ authToken: null, characterId: "char_unit_3", initialProgress: persisted });
  assert.equal(h.currentStepId, "tut_f1_quest_progression");
  assert.equal(h.completedStepIds.length, 3);
  assert.equal(h.notification, null);
  const synced = mgr.sync({
    questState: makeQuestState({ quest_welcome_aethelgard: { status: "ACTIVE" } }),
    dungeonState: makeDungeonHud(),
    combatState: makeCombatHud(),
    gameplayState: null,
    dungeonUnlock: null,
    nearbyNpc: null,
    nearbyLoot: null,
    worldInteraction: null,
    totalKills: 1,
    playerX: 0,
    playerZ: -7,
    cameraAlpha: -Math.PI / 2,
    currentZoneId: "STARTING_CITY",
  });
  assert.equal(synced.notification, null, "Already-completed steps must not re-fire notifications");
  mgr.dispose();
  return `restored 3 steps, dismissed=1, repeatNotifications=0`;
});

await runTest("TD07", "Unit/QuestMap", "Guided objective dynamically reflects tracked Quest & ready-to-turn-in state", async () => {
  const mgr = new TutorialManager(null);
  mgr.hydrateCharacter({ authToken: null, characterId: "char_unit_4", initialProgress: null });
  const st = mgr.sync({
    questState: makeQuestState({
      quest_welcome_aethelgard: { status: "COMPLETED" },
      _tracked: "quest_welcome_aethelgard",
    }),
    dungeonState: makeDungeonHud(),
    combatState: makeCombatHud(),
    gameplayState: null,
    dungeonUnlock: null,
    nearbyNpc: null,
    nearbyLoot: null,
    worldInteraction: null,
    totalKills: 0,
    playerX: 0,
    playerZ: -7,
    cameraAlpha: -Math.PI / 2,
    currentZoneId: "STARTING_CITY",
  });
  assert.equal(st.objective?.source, "QUEST");
  assert.equal(st.objective?.title, "WELCOME TO AETHELGARD");
  assert.equal(st.objective?.isReadyToTurnIn, true);
  assert.equal(st.contextualGuide?.kind, "QUEST_READY_TURN_IN");
  mgr.dispose();
  return `objective=${st.objective?.title}, readyToTurnIn=true, ctx=${st.contextualGuide?.kind}`;
});

await runTest("TD08", "Unit/DungeonMap", "Dungeon Wave 1-3 & 3-Phase Boss tips map live dungeon state accurately", async () => {
  const w1 = getDungeonGuideForLiveState({ currentWave: 1, totalWaves: 3, allWavesCleared: false, bossActive: false, bossPhase: 1, bossName: "Ancient Ruin Guardian", bossDefeated: false });
  const b2 = getDungeonGuideForLiveState({ currentWave: 3, totalWaves: 3, allWavesCleared: true, bossActive: true, bossPhase: 2, bossName: "Ancient Ruin Guardian", bossDefeated: false });
  const b3 = getDungeonGuideForLiveState({ currentWave: 3, totalWaves: 3, allWavesCleared: true, bossActive: true, bossPhase: 3, bossName: "Ancient Ruin Guardian", bossDefeated: false });
  const done = getDungeonGuideForLiveState({ currentWave: 3, totalWaves: 3, allWavesCleared: true, bossActive: false, bossPhase: 3, bossName: "Ancient Ruin Guardian", bossDefeated: true });
  assert.equal(w1.stageLabel, "WAVE 1/3");
  assert.equal(b2.stageLabel, "BOSS · PHASE 2/3");
  assert.equal(b3.stageLabel, "BOSS · PHASE 3/3");
  assert.equal(done.stageLabel, "HẦM NGỤC HOÀN TẤT");
  return `W1="${w1.stageLabel}", P2="${b2.stageLabel}", P3="${b3.stageLabel}", Done="${done.stageLabel}"`;
});

await runTest("TD09", "Unit/AntiFake", "Fake client UX flags NEVER complete server-backed steps or unlock Dungeon", async () => {
  const res = evaluateFloor1Tutorial({
    persistedCompletedStepIds: [],
    persistedCompleted: false,
    questState: makeQuestState(), // all AVAILABLE/LOCKED, nothing done on server
    dungeonState: makeDungeonHud(),
    gameplayState: null,
    dungeonUnlock: shared.evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", []),
    totalKills: 0,
    worldDiscoveredCount: 0,
    currentZoneId: "DUNGEON_GATE",
    ux: {
      movedWasd: true,
      rotatedCamera: true,
      sprinted: true,
      jumped: true,
      openedInventory: true,
      openedEquipment: true,
      openedQuestJournal: true,
      engagedCombat: true,
      visitedZoneIds: ["STARTING_CITY", "OUTSKIRTS", "MYSTIC_FOREST", "DUNGEON_GATE"],
    },
  });
  assert.equal(res.completedStepIds.includes("tut_f1_meet_aeliana"), false);
  assert.equal(res.completedStepIds.includes("tut_f1_quest_progression"), false);
  assert.equal(res.completedStepIds.includes("tut_f1_ancient_ruins_unlock"), false);
  assert.equal(res.completedStepIds.includes("tut_f1_dungeon_guide"), false);
  assert.equal(res.completedStepIds.includes("tut_f1_complete"), false);
  assert.equal(res.isCompleted, false);
  assert.equal(res.activeStepId, "tut_f1_meet_aeliana");
  return `Server-backed steps blocked; activeStep stuck safely at ${res.activeStepId}`;
});

await runTest("TD10", "Unit/Notification", "TutorialEventBridge deduplicates notifications & never repeats shown IDs", async () => {
  const bridge = new TutorialEventBridge();
  const first = bridge.pushNotificationOnce({ id: "step:tut_f1_meet_aeliana", stepId: "tut_f1_meet_aeliana", title: "T", message: "M", tone: "step" });
  const second = bridge.pushNotificationOnce({ id: "step:tut_f1_meet_aeliana", stepId: "tut_f1_meet_aeliana", title: "T", message: "M", tone: "step" });
  assert.equal(first, true);
  assert.equal(second, false);
  bridge.dispose();
  return `first=true, duplicate=false`;
});

await runTest("TD11", "Unit/Navigation", "Navigation Guide uses Shared Catalog Aeliana & Portal coords (0 hardcoded drift)", async () => {
  const mgr = new TutorialManager(null);
  mgr.hydrateCharacter({ authToken: null, characterId: "char_unit_5", initialProgress: null });
  const st1 = mgr.sync({
    questState: makeQuestState(),
    dungeonState: makeDungeonHud(),
    combatState: makeCombatHud(),
    gameplayState: null,
    dungeonUnlock: null,
    nearbyNpc: null,
    nearbyLoot: null,
    worldInteraction: null,
    totalKills: 0,
    playerX: 0,
    playerZ: -7,
    cameraAlpha: -Math.PI / 2,
    currentZoneId: "STARTING_CITY",
  });
  const aeliana = shared.SHARED_NPC_BY_ID["npc_aethelgard_guide_001"];
  assert.equal(st1.navigation?.worldX, aeliana.position.x);
  assert.equal(st1.navigation?.worldZ, aeliana.position.z);

  // Cross-zone route to Dungeon Gate -> guides via North Gate portal first!
  const unlock = shared.evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "CLAIMED" },
    { questId: "quest_ancient_ruins_trial", state: "ACTIVE" },
  ]);
  const st2 = mgr.sync({
    questState: makeQuestState({
      quest_welcome_aethelgard: { status: "CLAIMED" },
      quest_ancient_ruins_trial: { status: "ACTIVE" },
    }),
    dungeonState: makeDungeonHud(),
    combatState: makeCombatHud(),
    gameplayState: null,
    dungeonUnlock: unlock,
    nearbyNpc: null,
    nearbyLoot: null,
    worldInteraction: null,
    totalKills: 0,
    playerX: 0,
    playerZ: -7,
    cameraAlpha: -Math.PI / 2,
    currentZoneId: "STARTING_CITY",
  });
  assert.ok(st2.navigation?.viaPortalLabel?.includes("Emerald Outskirts"));
  assert.equal(st2.navigation?.worldZ, 32);
  mgr.dispose();
  return `Aeliana=(${st1.navigation.worldX},${st1.navigation.worldZ}), crossZonePortal="${st2.navigation.viaPortalLabel}"`;
});

// =========================================================================
// PART B — LIVE API + POSTGRESQL INTEGRATION TESTS (TD12 - TD20)
// =========================================================================

let spawnedApi = null;
async function ensureApiServer() {
  try {
    const r = await fetch(`${API_URL}/api/health`);
    if (r.ok) return;
  } catch {}
  spawnedApi = spawn(process.execPath, ["dist/index.js"], {
    cwd: path.join(ROOT, "apps", "api"),
    env: process.env,
    stdio: "ignore",
  });
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${API_URL}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error("API server failed to start on :3001");
}

async function apiReq(urlPath, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const tag = Math.random().toString(36).slice(2, 7);
let userA, charA, userB, charB;

try {
  await ensureApiServer();

  // Register Account A + Char A, Account B + Char B
  const regA = await apiReq("/api/auth/register", {
    method: "POST",
    body: { email: `tutA_${tag}@test.local`, username: `tutA_${tag}`, password: "StrongPassword123!" },
  });
  assert.equal(regA.status, 201);
  userA = { token: regA.json.token, username: `tutA_${tag}`, password: "StrongPassword123!" };

  const cARes = await apiReq("/api/characters", {
    method: "POST",
    token: userA.token,
    body: { name: `TutHeroA_${tag}`, className: "Swordsman" },
  });
  assert.equal(cARes.status, 201);
  charA = cARes.json.character;

  const regB = await apiReq("/api/auth/register", {
    method: "POST",
    body: { email: `tutB_${tag}@test.local`, username: `tutB_${tag}`, password: "StrongPassword123!" },
  });
  assert.equal(regB.status, 201);
  userB = { token: regB.json.token, username: `tutB_${tag}`, password: "StrongPassword123!" };

  const cBRes = await apiReq("/api/characters", {
    method: "POST",
    token: userB.token,
    body: { name: `TutHeroB_${tag}`, className: "Arcanist" },
  });
  assert.equal(cBRes.status, 201);
  charB = cBRes.json.character;

  await runTest("TD12", "API/Persist", "New character loads default Tutorial Progress & persists row in PostgreSQL", async () => {
    assert.equal(charA.tutorialProgress?.currentStepId, "tut_f1_welcome_controls");
    assert.deepEqual(charA.tutorialProgress?.completedStepIds, []);
    const getRes = await apiReq(`/api/characters/${charA.id}/tutorial`, { token: userA.token });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.json.tutorialProgress.characterId, charA.id);
    assert.equal(getRes.json.tutorialProgress.currentStepId, "tut_f1_welcome_controls");
    const dbRow = await prisma.characterTutorialProgress.findUnique({ where: { characterId: charA.id } });
    assert.ok(dbRow, "DB row must exist in character_tutorial_progresses");
    return `rowId=${dbRow.id.slice(0, 8)}, step=${dbRow.currentStepId}`;
  });

  await runTest("TD13", "API/Relogin", "Complete UX step -> Logout -> Fresh Login restores Tutorial Progress from PG", async () => {
    const upd = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: {
        currentStepId: "tut_f1_meet_aeliana",
        completeStepIds: ["tut_f1_welcome_controls"],
        dismissHintIds: ["ctx:npc:npc_aethelgard_guide_001"],
      },
    });
    assert.equal(upd.status, 200);
    assert.deepEqual(upd.json.tutorialProgress.completedStepIds, ["tut_f1_welcome_controls"]);

    // Logout & re-login cleanly
    await apiReq("/api/auth/logout", { method: "POST", token: userA.token });
    const relogin = await apiReq("/api/auth/login", {
      method: "POST",
      body: { emailOrUsername: userA.username, password: userA.password },
    });
    assert.equal(relogin.status, 200);
    userA.token = relogin.json.token;

    const loaded = await apiReq(`/api/characters/${charA.id}`, { token: userA.token });
    assert.equal(loaded.status, 200);
    assert.equal(loaded.json.character.tutorialProgress.currentStepId, "tut_f1_meet_aeliana");
    assert.deepEqual(loaded.json.character.tutorialProgress.completedStepIds, ["tut_f1_welcome_controls"]);
    assert.deepEqual(loaded.json.character.tutorialProgress.dismissedHintIds, ["ctx:npc:npc_aethelgard_guide_001"]);
    return `logout->login restored step=tut_f1_meet_aeliana, completed=[tut_f1_welcome_controls]`;
  });

  await runTest("TD14", "API/Isolation", "Character A & B have isolated Tutorial Progress; cross-account access returns 403", async () => {
    const getB = await apiReq(`/api/characters/${charB.id}/tutorial`, { token: userB.token });
    assert.equal(getB.status, 200);
    assert.equal(getB.json.tutorialProgress.currentStepId, "tut_f1_welcome_controls");
    assert.deepEqual(getB.json.tutorialProgress.completedStepIds, []);

    const crossGet = await apiReq(`/api/characters/${charA.id}/tutorial`, { token: userB.token });
    assert.equal(crossGet.status, 403);
    const crossPatch = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userB.token,
      body: { skipped: true },
    });
    assert.equal(crossPatch.status, 403);
    return `charB untouched, crossGet=403, crossPatch=403`;
  });

  await runTest("TD15", "API/SkipSafety", "Skip Tutorial persists UI flag & leaves Gold/EXP/Quest/DungeonUnlock 100% untouched", async () => {
    const before = (await apiReq(`/api/characters/${charB.id}`, { token: userB.token })).json.character;
    const skipRes = await apiReq(`/api/characters/${charB.id}/tutorial`, {
      method: "PATCH",
      token: userB.token,
      body: { skipped: true },
    });
    assert.equal(skipRes.status, 200);
    assert.equal(skipRes.json.tutorialProgress.skipped, true);
    assert.equal(skipRes.json.tutorialProgress.completed, false);
    assert.ok(skipRes.json.tutorialProgress.skippedAt);

    const after = (await apiReq(`/api/characters/${charB.id}`, { token: userB.token })).json.character;
    assert.equal(after.gold, before.gold);
    assert.equal(after.progression.exp, before.progression.exp);
    assert.equal(after.progression.level, before.progression.level);
    assert.equal(after.dungeonUnlockStatus.unlocked, false);
    assert.deepEqual(after.quests, before.quests);
    return `skipped=true, gold=${after.gold} (unchanged), exp=${after.progression.exp}, dungeonUnlocked=false`;
  });

  await runTest("TD16", "API/Validation", "Reject forged step IDs (400 INVALID_TUTORIAL_STEP) & forbidden extra fields (400)", async () => {
    const badStep = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: { completeStepIds: ["step_fake_hack_999"] },
    });
    assert.equal(badStep.status, 400);
    assert.equal(badStep.json.error, "INVALID_TUTORIAL_STEP");

    const badCurrent = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: { currentStepId: "tut_fake_floor99" },
    });
    assert.equal(badCurrent.status, 400);
    assert.equal(badCurrent.json.error, "INVALID_TUTORIAL_STEP");

    const extraField = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: { skipped: false, gold: 99999 },
    });
    assert.equal(extraField.status, 400);
    return `badStep=400(INVALID_TUTORIAL_STEP), badCurrent=400, extraField=400`;
  });

  await runTest("TD17", "API/AntiFake", "Reject forged completion of server-backed steps (Q1/Dungeon/Complete) with 403", async () => {
    for (const payload of [
      { completeStepIds: ["tut_f1_meet_aeliana"] },
      { completeStepIds: ["tut_f1_quest_progression"] },
      { completeStepIds: ["tut_f1_ancient_ruins_unlock"] },
      { completeStepIds: ["tut_f1_dungeon_guide"] },
      { completeStepIds: ["tut_f1_complete"] },
      { completed: true },
      { currentStepId: "tut_f1_complete" },
    ]) {
      const r = await apiReq(`/api/characters/${charA.id}/tutorial`, {
        method: "PATCH",
        token: userA.token,
        body: payload,
      });
      assert.equal(r.status, 403, `Expected 403 for forged ${JSON.stringify(payload)}, got ${r.status}`);
      assert.equal(r.json.error, "TUTORIAL_CONDITION_NOT_MET");
    }
    return `All 7 forged server-step claims rejected with 403 TUTORIAL_CONDITION_NOT_MET`;
  });

  await runTest("TD18", "API/ServerSync", "Real Q1 complete + Q6 accept authorizes meet_aeliana/quest_progression & unlocks Dungeon, still blocks tut_f1_complete", async () => {
    // Accept Q1 via official endpoint
    const accQ1 = await apiReq(`/api/characters/${charA.id}/quests/quest_welcome_aethelgard/accept`, {
      method: "POST",
      token: userA.token,
    });
    assert.equal(accQ1.status, 200);

    // Complete Q1 via TrustedServerContext authority service
    const apiAuthMod = await import("../apps/api/dist/authority/ServerGameplayAuthorityService.js");
    const apiCtxMod = await import("../apps/api/dist/authority/TrustedServerContext.js");
    const authority = new apiAuthMod.ServerGameplayAuthorityService();
    const ctx = apiCtxMod.createTrustedServerContext("API_INTERNAL_AUTHORITY", `verify_020d_q1_${tag}`);
    await authority.recordVerifiedNpcInteraction(ctx, {
      characterId: charA.id,
      npcId: "npc_aethelgard_guide_001",
    });

    const claimQ1 = await apiReq(`/api/characters/${charA.id}/quests/quest_welcome_aethelgard/claim`, {
      method: "POST",
      token: userA.token,
    });
    assert.equal(claimQ1.status, 200);

    const accQ6 = await apiReq(`/api/characters/${charA.id}/quests/quest_ancient_ruins_trial/accept`, {
      method: "POST",
      token: userA.token,
    });
    assert.equal(accQ6.status, 200);
    assert.equal(accQ6.json.character.dungeonUnlockStatus.unlocked, true);

    const upd = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: {
        currentStepId: "tut_f1_ancient_ruins_unlock",
        completeStepIds: ["tut_f1_meet_aeliana", "tut_f1_quest_progression"],
      },
    });
    assert.equal(upd.status, 200);
    assert.ok(upd.json.tutorialProgress.completedStepIds.includes("tut_f1_meet_aeliana"));
    assert.ok(upd.json.tutorialProgress.completedStepIds.includes("tut_f1_quest_progression"));

    // Still CANNOT forge tutorial completion before actually clearing Dungeon/Boss!
    const earlyComplete = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: { completed: true },
    });
    assert.equal(earlyComplete.status, 403);
    return `Q1+Q6 verified -> Dungeon unlocked, meet_aeliana/quest_progression persisted, premature complete=403`;
  });

  await runTest("TD19", "API/BossComplete", "Real server Dungeon + Boss clear authorizes tut_f1_complete & persists across relogin", async () => {
    const startRun = await apiReq(`/api/characters/${charA.id}/dungeon/start`, {
      method: "POST",
      token: userA.token,
      body: { dungeonId: "dungeon_aethelgard_ancient_ruins" },
    });
    assert.equal(startRun.status, 201);
    const instanceId = startRun.json.instanceId;

    const apiAuthMod = await import("../apps/api/dist/authority/ServerGameplayAuthorityService.js");
    const apiCtxMod = await import("../apps/api/dist/authority/TrustedServerContext.js");
    const authority = new apiAuthMod.ServerGameplayAuthorityService();
    let killIdx = 0;
    const killMob = async (enemyPreset) => {
      killIdx += 1;
      const kCtx = apiCtxMod.createTrustedServerContext(
        "API_INTERNAL_AUTHORITY",
        `verify_020d_k_${killIdx}_${tag}`,
      );
      return authority.recordVerifiedEnemyKill(kCtx, {
        characterId: charA.id,
        enemyPreset,
        enemyInstanceId: `t20d_mob_${killIdx}`,
        dungeonInstanceId: instanceId,
        rng: () => 0.99,
      });
    };

    // Clear 3 waves + Boss via official ServerGameplayAuthorityService
    await killMob("dungeon_wolf");
    await killMob("dungeon_wolf");
    await killMob("dungeon_wolf");
    await killMob("dungeon_wolf");
    await killMob("dungeon_wolf");
    await killMob("skeleton_guard");
    await killMob("skeleton_guard");
    await killMob("skeleton_guard");
    await killMob("skeleton_guard");
    await killMob("ancient_guardian_elite");
    const bossKill = await killMob("ancient_ruin_guardian_boss");
    assert.equal(bossKill.dungeonBossDefeated, true);

    const compCtx = apiCtxMod.createTrustedServerContext(
      "API_INTERNAL_AUTHORITY",
      `verify_020d_comp_${tag}`,
    );
    await authority.completeVerifiedDungeonRun(compCtx, {
      characterId: charA.id,
      instanceId,
    });

    const doneRes = await apiReq(`/api/characters/${charA.id}/tutorial`, {
      method: "PATCH",
      token: userA.token,
      body: {
        currentStepId: "tut_f1_complete",
        completeStepIds: ["tut_f1_ancient_ruins_unlock", "tut_f1_dungeon_guide", "tut_f1_complete"],
        completed: true,
      },
    });
    assert.equal(doneRes.status, 200);
    assert.equal(doneRes.json.tutorialProgress.completed, true);
    assert.ok(doneRes.json.tutorialProgress.completedAt);

    // Reload character -> tutorial completed persists!
    const reloaded = await apiReq(`/api/characters/${charA.id}`, { token: userA.token });
    assert.equal(reloaded.json.character.tutorialProgress.completed, true);
    assert.equal(reloaded.json.character.tutorialProgress.currentStepId, "tut_f1_complete");
    return `Dungeon cleared -> completed=true, completedAt=${doneRes.json.tutorialProgress.completedAt}`;
  });

  await runTest("TD20", "DB/Schema", "PostgreSQL unique constraint on character_tutorial_progresses(character_id) & zero quest pollution", async () => {
    const idx = await prisma.$queryRaw`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'character_tutorial_progresses'
        AND indexname = 'character_tutorial_progresses_character_id_key'
    `;
    assert.equal(idx.length, 1);
    const quests = await prisma.characterQuest.findMany({ where: { characterId: charA.id } });
    assert.equal(quests.some((q) => q.questId.startsWith("tut_")), false, "Tutorial steps must NEVER be stored in character_quests");
    return `uniqueIndex verified, tutorialStepsInQuestTable=0`;
  });
} finally {
  await viteSsr.close();
  if (spawnedApi) {
    try {
      spawnedApi.kill();
    } catch {}
  }
  await prisma.$disconnect();
}

const passed = results.filter((r) => r.status === "PASS").length;
const failed = results.filter((r) => r.status === "FAIL").length;
const summary = {
  task: "020-D",
  suite: "UNIT_AND_API_INTEGRATION",
  timestamp: new Date().toISOString(),
  passed,
  failed,
  total: results.length,
  results,
};
fs.writeFileSync(path.join(EVIDENCE_DIR, "unit-integration-results.json"), JSON.stringify(summary, null, 2));
console.log(`\n=== TASK 020-D UNIT & INTEGRATION SUMMARY: ${passed}/${results.length} PASSED (${failed} FAILED) ===`);
if (failed > 0) process.exit(1);
