/**
 * TASK 020-C — Authoritative Gameplay State Machine, Dungeon Unlock & Security Verification
 *
 * Covers:
 * - Unit tests (UT01-UT06): All 10 states, valid & invalid transitions, exact Dungeon Unlock rules
 *   (Q1 complete + Q6 accepted, never requiring Q6 complete), InputValidator anti-spoofing,
 *   GameSimulation duplicate-entry guard.
 * - Database & API Integration tests (DB01-DB09): Locked fresh char (403), Q1-only locked (403),
 *   Q1+Q6 unlocked (201) + double entry blocked (409), 3 waves + 3-phase Boss + Q6 update,
 *   1x reward + 8x concurrent claim race, cross-account 403, forged dungeonId 404,
 *   server restart recovery, unauthorized tampered DB run recovery block.
 * - Realtime Security & Sync tests (RT01-RT07): Locked DUNGEON_ENTER + zero cross-player leakage,
 *   forged dungeonId/characterId/boss_defeated/dungeon_completed rejection, direct room join &
 *   party dungeon bypass blocks, unlock -> enter -> duplicate entry -> rate limit -> mid-dungeon reconnect.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

dotenv.config({ path: "C:\\Projects\\INFINITE-REALM-ONLINE\\.env" });

import { DungeonRunState, prisma, QuestState } from "@infinite-realm/database";
import {
  ALL_AUTHORITATIVE_GAMEPLAY_STATES,
  CLIENT_MESSAGE_TYPES,
  deriveAuthoritativeGameplayState,
  evaluateDungeonUnlockStatus,
  isValidGameplayStateTransition,
  SERVER_EVENT_TYPES,
} from "@infinite-realm/shared";

import { GameplayEventBus } from "../apps/realtime/dist/events/GameplayEventBus.js";
import { GameSimulation } from "../apps/realtime/dist/simulation/GameSimulation.js";
import { InputValidator } from "../apps/realtime/dist/validation/InputValidator.js";
import { Client as ColyseusClient } from "@colyseus/sdk";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020c");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const API_PORT = 3211;
const RT_PORT = 2777;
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
    { name: `C20_${suffix.slice(-4)}`, className: "Swordsman" },
    reg.data.token,
  );
  if (!ch.ok) throw new Error(`Create character failed: ${JSON.stringify(ch.data)}`);
  return { token: reg.data.token, userId: reg.data.user.id, character: ch.data.character };
}

async function unlockQ1AndAcceptQ6ViaOfficialFlow(characterId, token) {
  // 1. Accept Q1 via official REST
  const a1 = await apiJson(`/api/characters/${characterId}/quests/quest_welcome_aethelgard/accept`, "POST", {}, token);
  if (!a1.ok) throw new Error(`Accept Q1 failed: ${JSON.stringify(a1.data)}`);
  // 2. Complete Q1 via authoritative ServerGameplayAuthorityService (same as verified NPC talk)
  const { ServerGameplayAuthorityService } = await import(
    "../apps/api/dist/authority/ServerGameplayAuthorityService.js"
  );
  const { createTrustedServerContext } = await import(
    "../apps/api/dist/authority/TrustedServerContext.js"
  );
  const authority = new ServerGameplayAuthorityService();
  await authority.recordVerifiedNpcInteraction(
    createTrustedServerContext("COLYSEUS_WORLD_ROOM", "verify_020c_room"),
    { characterId, npcId: "npc_aethelgard_guide_001" },
  );
  // 3. Accept Q6 via official REST (Q6 is now AVAILABLE because Q1 is COMPLETED!)
  const a6 = await apiJson(`/api/characters/${characterId}/quests/quest_ancient_ruins_trial/accept`, "POST", {}, token);
  if (!a6.ok) throw new Error(`Accept Q6 failed: ${JSON.stringify(a6.data)}`);
}

function runUnitTests() {
  // UT01: All 10 states exist & valid transition path passes
  const validChain = [
    ["INITIALIZING", "CHARACTER_READY"],
    ["CHARACTER_READY", "WORLD_ENTERED"],
    ["WORLD_ENTERED", "QUEST_ACTIVE"],
    ["QUEST_ACTIVE", "QUEST_OBJECTIVES_COMPLETE"],
    ["QUEST_OBJECTIVES_COMPLETE", "QUEST_READY_TO_TURN_IN"],
    ["QUEST_READY_TO_TURN_IN", "QUEST_COMPLETED"],
    ["QUEST_COMPLETED", "DUNGEON_UNLOCKED"],
    ["DUNGEON_UNLOCKED", "DUNGEON_ACTIVE"],
    ["DUNGEON_ACTIVE", "BOSS_DEFEATED"],
    ["BOSS_DEFEATED", "DUNGEON_UNLOCKED"],
  ];
  const allValidOk =
    ALL_AUTHORITATIVE_GAMEPLAY_STATES.length === 10 &&
    validChain.every(([from, to]) => isValidGameplayStateTransition(from, to));
  record(
    "UT01",
    "UNIT",
    "All 10 Authoritative Gameplay States & valid transitions verified",
    allValidOk,
    `states=${ALL_AUTHORITATIVE_GAMEPLAY_STATES.length} validTransitions=${validChain.length}/${validChain.length}`,
  );

  // UT02: Invalid / skipped transitions strictly rejected
  const invalidPairs = [
    ["INITIALIZING", "WORLD_ENTERED"],
    ["INITIALIZING", "DUNGEON_ACTIVE"],
    ["INITIALIZING", "BOSS_DEFEATED"],
    ["CHARACTER_READY", "QUEST_ACTIVE"],
    ["CHARACTER_READY", "DUNGEON_UNLOCKED"],
    ["WORLD_ENTERED", "DUNGEON_ACTIVE"],
    ["WORLD_ENTERED", "BOSS_DEFEATED"],
    ["QUEST_ACTIVE", "DUNGEON_ACTIVE"],
    ["QUEST_ACTIVE", "BOSS_DEFEATED"],
    ["QUEST_COMPLETED", "DUNGEON_ACTIVE"],
    ["DUNGEON_UNLOCKED", "BOSS_DEFEATED"],
  ];
  const allInvalidBlocked = invalidPairs.every(([from, to]) => !isValidGameplayStateTransition(from, to));
  record(
    "UT02",
    "UNIT",
    "All invalid/shortcut gameplay state jumps strictly rejected",
    allInvalidBlocked,
    `invalidBlocked=${invalidPairs.length}/${invalidPairs.length}`,
  );

  // UT03: Floor 1 Dungeon Unlock exact rules (Q1 complete + Q6 active; NOT requiring Q6 complete!)
  const fresh = evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "AVAILABLE" },
    { questId: "quest_ancient_ruins_trial", state: "LOCKED" },
  ]);
  const q1DoneQ6Available = evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "COMPLETED" },
    { questId: "quest_ancient_ruins_trial", state: "AVAILABLE" },
  ]);
  const q1DoneQ6Active = evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "COMPLETED" },
    { questId: "quest_ancient_ruins_trial", state: "ACTIVE" },
  ]);
  const q1ClaimedQ6Active = evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", [
    { questId: "quest_welcome_aethelgard", state: "CLAIMED" },
    { questId: "quest_ancient_ruins_trial", state: "ACTIVE" },
  ]);
  const unknownDng = evaluateDungeonUnlockStatus("dungeon_fake_999", []);
  record(
    "UT03",
    "UNIT",
    "Dungeon Unlock rules: fresh=LOCKED, Q1-only=LOCKED, Q1+Q6(ACTIVE)=UNLOCKED, unknown=NOT_FOUND",
    !fresh.unlocked &&
      fresh.reasonCode === "DUNGEON_LOCKED_Q1_INCOMPLETE" &&
      !q1DoneQ6Available.unlocked &&
      q1DoneQ6Available.reasonCode === "DUNGEON_LOCKED_Q6_NOT_ACCEPTED" &&
      q1DoneQ6Active.unlocked &&
      q1DoneQ6Active.reasonCode === "UNLOCKED" &&
      q1ClaimedQ6Active.unlocked &&
      !unknownDng.unlocked &&
      unknownDng.reasonCode === "DUNGEON_NOT_FOUND",
    `fresh=${fresh.reasonCode} q1Only=${q1DoneQ6Available.reasonCode} q1+q6Active=${q1DoneQ6Active.unlocked} unknown=${unknownDng.reasonCode}`,
  );

  // UT04: Anti-spoofing InputValidator rejects forged characterId, unlocked, bossDefeated, gameplayState
  const validator = new InputValidator();
  const rChar = validator.validateDungeonEnter({ dungeonId: "dungeon_aethelgard_ancient_ruins", characterId: "spoof" });
  const rUnl = validator.validateDungeonEnter({ dungeonId: "dungeon_aethelgard_ancient_ruins", dungeonUnlocked: true });
  const rBoss = validator.validateCharacterStateSyncRequest({ bossDefeated: true });
  const rState = validator.validateCharacterStateSyncRequest({ gameplayState: "BOSS_DEFEATED" });
  const rOk = validator.validateDungeonEnter({ dungeonId: "dungeon_aethelgard_ancient_ruins" });
  record(
    "UT04",
    "UNIT",
    "InputValidator rejects forged characterId/unlocked/bossDefeated/gameplayState fields",
    !rChar.ok &&
      rChar.code === "FORBIDDEN_CLIENT_FIELD" &&
      !rUnl.ok &&
      rUnl.code === "FORBIDDEN_CLIENT_FIELD" &&
      !rBoss.ok &&
      rBoss.code === "FORBIDDEN_CLIENT_FIELD" &&
      !rState.ok &&
      rState.code === "FORBIDDEN_CLIENT_FIELD" &&
      rOk.ok,
    `rejects=[${rChar.code},${rUnl.code},${rBoss.code},${rState.code}] valid=${rOk.ok}`,
  );

  // UT05: deriveAuthoritativeGameplayState projection across lifecycle milestones
  const sInit = deriveAuthoritativeGameplayState({ characterId: "c1", characterLoaded: false, worldEntered: false, quests: [] });
  const sChar = deriveAuthoritativeGameplayState({ characterId: "c1", characterLoaded: true, worldEntered: false, quests: [] });
  const sWorld = deriveAuthoritativeGameplayState({ characterId: "c1", characterLoaded: true, worldEntered: true, quests: [] });
  const sQAct = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: [{ questId: "quest_first_hunt", state: "ACTIVE", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [{ objectiveId: "o1", currentCount: 1, requiredCount: 3, completed: false }] }],
  });
  const sQObj = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: [{ questId: "quest_first_hunt", state: "ACTIVE", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [{ objectiveId: "o1", currentCount: 3, requiredCount: 3, completed: true }] }],
  });
  const sQTurn = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: [{ questId: "quest_welcome_aethelgard", state: "COMPLETED", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [{ objectiveId: "o1", currentCount: 1, requiredCount: 1, completed: true }] }],
  });
  const sQComp = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: [{ questId: "quest_welcome_aethelgard", state: "CLAIMED", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [{ objectiveId: "o1", currentCount: 1, requiredCount: 1, completed: true }] }],
  });
  const sDngUnl = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: [
      { questId: "quest_welcome_aethelgard", state: "CLAIMED", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [] },
      { questId: "quest_ancient_ruins_trial", state: "ACTIVE", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [] },
    ],
  });
  const sDngAct = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: sDngUnl.activeQuestIds.length ? [
      { questId: "quest_welcome_aethelgard", state: "CLAIMED", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [] },
      { questId: "quest_ancient_ruins_trial", state: "ACTIVE", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [] },
    ] : [],
    activeDungeonInstanceId: "dng_srv_abc",
  });
  const sBoss = deriveAuthoritativeGameplayState({
    characterId: "c1", characterLoaded: true, worldEntered: true,
    quests: [
      { questId: "quest_welcome_aethelgard", state: "CLAIMED", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [] },
      { questId: "quest_ancient_ruins_trial", state: "COMPLETED", acceptedAt: null, completedAt: null, claimedAt: null, objectives: [] },
    ],
    dungeonProgress: [{ dungeonId: "dungeon_aethelgard_ancient_ruins", completionCount: 1 }],
  });
  const projOk =
    sInit.state === "INITIALIZING" &&
    sChar.state === "CHARACTER_READY" &&
    sWorld.state === "WORLD_ENTERED" &&
    sQAct.state === "QUEST_ACTIVE" &&
    sQObj.state === "QUEST_OBJECTIVES_COMPLETE" &&
    sQTurn.state === "QUEST_READY_TO_TURN_IN" &&
    sQComp.state === "QUEST_COMPLETED" &&
    sDngUnl.state === "DUNGEON_UNLOCKED" &&
    sDngAct.state === "DUNGEON_ACTIVE" &&
    sBoss.state === "BOSS_DEFEATED";
  record(
    "UT05",
    "UNIT",
    "deriveAuthoritativeGameplayState deterministically derives all 10 states + orthogonal sub-phases",
    projOk,
    `derived=[${[sInit, sChar, sWorld, sQAct, sQObj, sQTurn, sQComp, sDngUnl, sDngAct, sBoss].map((x) => x.state).join("->")}]`,
  );

  // UT06: GameSimulation prevents duplicate dungeon entry in same active run & invalid dungeonId
  const sim = new GameSimulation(new GameplayEventBus());
  const p = sim.addGuestPlayer("g_ut06", "UnitHero");
  const badId = sim.handleDungeonEnter(p.sessionId, "dungeon_fake");
  const firstEnter = sim.handleDungeonEnter(p.sessionId, "dungeon_aethelgard_ancient_ruins");
  const secondEnter = sim.handleDungeonEnter(p.sessionId, "dungeon_aethelgard_ancient_ruins");
  record(
    "UT06",
    "UNIT",
    "GameSimulation rejects invalid dungeonId & blocks entering Dungeon twice in same run",
    !badId.ok && badId.code === "DUNGEON_NOT_FOUND" && firstEnter.ok && !secondEnter.ok && secondEnter.code === "ALREADY_IN_DUNGEON",
    `badId=${badId.code} first=${firstEnter.ok} second=${secondEnter.code}`,
  );
}

async function runApiAndDbAndRealtimeTests() {
  const apiProc = spawn("node", ["apps/api/dist/index.js"], {
    cwd: ROOT,
    env: { ...process.env, API_PORT: String(API_PORT), PORT: String(API_PORT) },
    stdio: "ignore",
  });
  let rtProc = spawn("node", ["apps/realtime/dist/index.js"], {
    cwd: ROOT,
    env: { ...process.env, REALTIME_PORT: String(RT_PORT) },
    stdio: "ignore",
  });

  try {
    const ready = (await waitForHttp(`${API_URL}/api/health`)) && (await waitForHttp(`${RT_HTTP}/health`));
    if (!ready) throw new Error("API or Realtime failed to boot");

    const { ServerGameplayAuthorityService } = await import(
      "../apps/api/dist/authority/ServerGameplayAuthorityService.js"
    );
    const { createTrustedServerContext } = await import(
      "../apps/api/dist/authority/TrustedServerContext.js"
    );
    const authority = new ServerGameplayAuthorityService();

    // ==================== DATABASE & API INTEGRATION TESTS ====================
    const pA = await createHttpPlayer("db20cA");
    const pB = await createHttpPlayer("db20cB");

    // DB01: Fresh character blocked from Dungeon via REST API (403 DUNGEON_LOCKED)
    const gsFresh = await apiJson(`/api/characters/${pA.character.id}/gameplay-state`, "GET", null, pA.token);
    const startFresh = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_aethelgard_ancient_ruins" },
      pA.token,
    );
    record(
      "DB01",
      "DATABASE",
      "Fresh character blocked from Dungeon API (403 DUNGEON_LOCKED) & gameplay-state synced",
      gsFresh.ok &&
        gsFresh.data.dungeonUnlockStatus.unlocked === false &&
        gsFresh.data.dungeonUnlockStatus.reasonCode === "DUNGEON_LOCKED_Q1_INCOMPLETE" &&
        startFresh.status === 403 &&
        startFresh.data.error === "DUNGEON_LOCKED",
      `status=${startFresh.status} error=${startFresh.data.error} reason=${gsFresh.data.dungeonUnlockStatus.reasonCode}`,
    );

    // DB02: Q1 complete but Q6 NOT accepted -> still blocked (403 DUNGEON_LOCKED)
    await apiJson(`/api/characters/${pA.character.id}/quests/quest_welcome_aethelgard/accept`, "POST", {}, pA.token);
    await authority.recordVerifiedNpcInteraction(
      createTrustedServerContext("COLYSEUS_WORLD_ROOM", "db02_room"),
      { characterId: pA.character.id, npcId: "npc_aethelgard_guide_001" },
    );
    const gsQ1Only = await apiJson(`/api/characters/${pA.character.id}/gameplay-state`, "GET", null, pA.token);
    const startQ1Only = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_aethelgard_ancient_ruins" },
      pA.token,
    );
    record(
      "DB02",
      "DATABASE",
      "Q1 completed without accepting Q6 -> still blocked (403 DUNGEON_LOCKED)",
      gsQ1Only.data.dungeonUnlockStatus.unlocked === false &&
        gsQ1Only.data.dungeonUnlockStatus.reasonCode === "DUNGEON_LOCKED_Q6_NOT_ACCEPTED" &&
        startQ1Only.status === 403 &&
        startQ1Only.data.error === "DUNGEON_LOCKED",
      `status=${startQ1Only.status} reason=${gsQ1Only.data.dungeonUnlockStatus.reasonCode}`,
    );

    // DB03: Accept Q6 -> Dungeon UNLOCKED -> start succeeds (201) -> duplicate start blocked (409) & forged extra field blocked (400)
    await apiJson(`/api/characters/${pA.character.id}/quests/quest_ancient_ruins_trial/accept`, "POST", {}, pA.token);
    const gsUnl = await apiJson(`/api/characters/${pA.character.id}/gameplay-state`, "GET", null, pA.token);
    const forgedStart = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_aethelgard_ancient_ruins", unlocked: true },
      pA.token,
    );
    const startOk = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_aethelgard_ancient_ruins" },
      pA.token,
    );
    const startDup = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_aethelgard_ancient_ruins" },
      pA.token,
    );
    record(
      "DB03",
      "DATABASE",
      "Q1 complete + Q6 active unlocks Dungeon (201), blocks double entry (409) & forged payload (400)",
      gsUnl.data.dungeonUnlockStatus.unlocked === true &&
        gsUnl.data.gameplayState.state === "DUNGEON_UNLOCKED" &&
        forgedStart.status === 400 &&
        startOk.status === 201 &&
        startDup.status === 409 &&
        startDup.data.error === "DUNGEON_ALREADY_ACTIVE",
      `state=${gsUnl.data.gameplayState.state} forged=${forgedStart.status} start=${startOk.status} dup=${startDup.status}(${startDup.data.error})`,
    );

    // DB04: Complete 3 waves + Boss -> Q6 (CLEAR_DUNGEON + DEFEAT_BOSS) updated & gameplayState = BOSS_DEFEATED
    const { serverDungeonStateRegistry } = await import(
      "../apps/api/dist/repositories/DungeonRepository.js"
    );
    const instId = startOk.data.instanceId;
    serverDungeonStateRegistry.initialize(instId, pA.character.id, "dungeon_aethelgard_ancient_ruins");
    const kills = [
      "dungeon_wolf", "dungeon_wolf", "dungeon_wolf",
      "dungeon_wolf", "dungeon_wolf", "skeleton_guard", "skeleton_guard",
      "skeleton_guard", "skeleton_guard", "ancient_guardian_elite",
      "ancient_ruin_guardian_boss",
    ];
    for (let i = 0; i < kills.length; i++) {
      await authority.recordVerifiedEnemyKill(
        createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "db04_dng"),
        { characterId: pA.character.id, enemyPreset: kills[i], enemyInstanceId: `db04_${i}`, dungeonInstanceId: instId, rng: () => 0.99 },
      );
    }
    await authority.completeVerifiedDungeonRun(
      createTrustedServerContext("COLYSEUS_DUNGEON_ROOM", "db04_dng"),
      { characterId: pA.character.id, instanceId: instId },
    );
    const gsBoss = await apiJson(`/api/characters/${pA.character.id}/gameplay-state`, "GET", null, pA.token);
    const q6Row = await prisma.characterQuest.findUnique({
      where: { characterId_questId: { characterId: pA.character.id, questId: "quest_ancient_ruins_trial" } },
      include: { objectives: true },
    });
    const clearDone = q6Row.objectives.find((o) => o.objectiveId === "obj_clear_ancient_ruins")?.completed;
    const bossDone = q6Row.objectives.find((o) => o.objectiveId === "obj_defeat_ancient_guardian")?.completed;
    record(
      "DB04",
      "DATABASE",
      "3 waves + Boss defeat completes Dungeon, updates Q6 (CLEAR_DUNGEON + DEFEAT_BOSS) & BOSS_DEFEATED state",
      q6Row.state === QuestState.COMPLETED &&
        clearDone === true &&
        bossDone === true &&
        gsBoss.data.gameplayState.state === "BOSS_DEFEATED",
      `q6=${q6Row.state} clear=${clearDone} boss=${bossDone} state=${gsBoss.data.gameplayState.state}`,
    );

    // DB05: Concurrent reward claims (8 simultaneous dungeon/claim + 8 simultaneous Q6/claim) -> strictly 1 each!
    const dngClaimRaces = await Promise.all(
      Array.from({ length: 8 }, () =>
        apiJson(`/api/characters/${pA.character.id}/dungeon/claim`, "POST", { instanceId: instId }, pA.token),
      ),
    );
    const q6ClaimRaces = await Promise.all(
      Array.from({ length: 8 }, () =>
        apiJson(`/api/characters/${pA.character.id}/quests/quest_ancient_ruins_trial/claim`, "POST", {}, pA.token),
      ),
    );
    const dngWins = dngClaimRaces.filter((r) => r.status === 200).length;
    const q6Wins = q6ClaimRaces.filter((r) => r.status === 200).length;
    const charAfterClaims = await prisma.character.findUnique({ where: { id: pA.character.id } });
    // Dungeon reward gold = 150, Q6 reward gold = 150 -> exact 300 Gold (zero duplication!)
    record(
      "DB05",
      "DATABASE",
      "8x concurrent Dungeon claim & 8x concurrent Q6 claim grant rewards strictly once (300 Gold exact)",
      dngWins === 1 && q6Wins === 1 && charAfterClaims.gold === 300,
      `dngWins=${dngWins}/8 q6Wins=${q6Wins}/8 gold=${charAfterClaims.gold}`,
    );

    // DB06 & DB07: Cross-account characterId spoofing (403) & forged dungeonId (404)
    const crossStart = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_aethelgard_ancient_ruins" },
      pB.token,
    );
    const crossGs = await apiJson(`/api/characters/${pA.character.id}/gameplay-state`, "GET", null, pB.token);
    const badDungeonStart = await apiJson(
      `/api/characters/${pA.character.id}/dungeon/start`,
      "POST",
      { dungeonId: "dungeon_fake_999" },
      pA.token,
    );
    record(
      "DB06",
      "DATABASE",
      "Cross-account characterId spoof blocked (403) & forged dungeonId blocked (404)",
      crossStart.status === 403 && crossGs.status === 403 && badDungeonStart.status === 404,
      `crossStart=${crossStart.status} crossGs=${crossGs.status} badDungeon=${badDungeonStart.status}`,
    );

    // ==================== REALTIME SECURITY & SYNC TESTS ====================
    const rtA = await createHttpPlayer("rt20cA");
    const rtB = await createHttpPlayer("rt20cB");

    const clientA = new ColyseusClient(RT_URL);
    const clientB = new ColyseusClient(RT_URL);

    const eventsA = { state: [], unlock: [], entry: [], reject: [], quest: [] };
    const eventsB = { state: [], unlock: [], entry: [], reject: [], quest: [] };

    const attach = (room, bag) => {
      room.onMessage(SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC, (p) => bag.state.push(p));
      room.onMessage(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, (p) => bag.unlock.push(p));
      room.onMessage(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, (p) => bag.entry.push(p));
      room.onMessage(SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC, (p) => bag.quest.push(p));
      room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (p) => bag.reject.push(p));
    };

    const roomA = await clientA.joinOrCreate("world", { token: rtA.token, characterId: rtA.character.id });
    attach(roomA, eventsA);
    const roomB = await clientB.joinOrCreate("world", { token: rtB.token, characterId: rtB.character.id });
    attach(roomB, eventsB);
    await sleep(600);
    const bCountBefore = eventsB.state.length + eventsB.unlock.length + eventsB.entry.length + eventsB.quest.length;

    // RT01: Locked player DUNGEON_ENTER blocked + zero leakage to Client B
    roomA.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    await sleep(500);
    const lockedEntry = eventsA.entry.find((e) => !e.ok && e.code === "DUNGEON_LOCKED");
    const aInDng1 = roomA.state.players.get(roomA.sessionId)?.dungeonInstanceId;
    const bCountAfter = eventsB.state.length + eventsB.unlock.length + eventsB.entry.length + eventsB.quest.length;
    record(
      "RT01",
      "REALTIME",
      "Locked Client A rejected DUNGEON_LOCKED with point-to-point DUNGEON_ENTRY_RESULT & 0 leakage to Client B",
      Boolean(lockedEntry) && !aInDng1 && bCountAfter === bCountBefore,
      `entryCode=${lockedEntry?.code} aInDng="${aInDng1}" bDelta=${bCountAfter - bCountBefore}`,
    );

    // RT02: Forged dungeonId, forged characterId, forged boss_defeated & dungeon_completed rejected
    const rejStart = eventsA.reject.length;
    roomA.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_forged_999" });
    roomA.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins", characterId: rtB.character.id });
    roomA.send("boss_defeated", { bossId: "ancient_ruin_guardian_boss" });
    roomA.send("dungeon_completed", { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    await sleep(500);
    const newRejs = eventsA.reject.slice(rejStart).map((r) => r.code);
    record(
      "RT02",
      "REALTIME",
      "Forged dungeonId, characterId, boss_defeated & dungeon_completed strictly rejected",
      newRejs.includes("DUNGEON_NOT_FOUND") &&
        newRejs.includes("FORBIDDEN_CLIENT_FIELD") &&
        newRejs.filter((c) => c === "FORBIDDEN_MESSAGE_TYPE").length >= 2,
      `rejectCodes=[${newRejs.join(",")}]`,
    );

    // RT03: Direct Dungeon room join bypass & Portal bypass & Party Dungeon bypass blocked
    let directRoomBlocked = false;
    try {
      const badRoom = await clientA.joinOrCreate("world", {
        token: rtA.token,
        characterId: rtA.character.id,
        zoneKey: "AETHELGARD_ANCIENT_RUINS",
        instanceKey: "inst_f1_aethelgard_ancient_ruins_01",
      });
      await badRoom.leave(true);
    } catch (err) {
      directRoomBlocked = String(err).includes("DUNGEON_DIRECT_ROOM_FORBIDDEN");
    }
    const rejBeforeBypass = eventsA.reject.length;
    roomA.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, { portalId: "portal_gate_to_dungeon" });
    roomA.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
    await sleep(250);
    roomA.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    await sleep(500);
    const bypassCodes = eventsA.reject.slice(rejBeforeBypass).map((r) => r.code);
    record(
      "RT03",
      "REALTIME",
      "Direct Dungeon room join, portal bypass & locked Party Dungeon start all strictly blocked",
      directRoomBlocked &&
        bypassCodes.includes("USE_DUNGEON_ENTER_FLOW") &&
        bypassCodes.includes("DUNGEON_LOCKED"),
      `directRoomBlocked=${directRoomBlocked} bypassCodes=[${bypassCodes.join(",")}]`,
    );

    // RT04: Unlock Q1 + Q6 -> CHARACTER_STATE_SYNC_REQUEST -> DUNGEON_UNLOCKED -> DUNGEON_ENTER succeeds!
    await unlockQ1AndAcceptQ6ViaOfficialFlow(rtA.character.id, rtA.token);
    roomA.send(CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST, { reason: "QUEST_ACCEPTED" });
    await sleep(500);
    const unlockedSync = eventsA.state.find((s) => s.gameplayState?.state === "DUNGEON_UNLOCKED");
    // Wait for rate limit window to clear before legitimate entry
    await sleep(4600);
    roomA.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    await sleep(600);
    const okEntry = eventsA.entry.find((e) => e.ok && e.instanceId?.startsWith("dng_srv_"));
    const activeSync = eventsA.state.find((s) => s.gameplayState?.state === "DUNGEON_ACTIVE");
    record(
      "RT04",
      "REALTIME",
      "After Q1+Q6 unlock: GAMEPLAY_STATE_SYNC=DUNGEON_UNLOCKED -> DUNGEON_ENTER succeeds -> DUNGEON_ACTIVE",
      Boolean(unlockedSync && okEntry && activeSync),
      `unlockedSync=${Boolean(unlockedSync)} instance=${okEntry?.instanceId} activeSync=${Boolean(activeSync)}`,
    );

    // RT05: Duplicate DUNGEON_ENTER while inside Dungeon blocked (ALREADY_IN_DUNGEON)
    const entryCountBeforeDup = eventsA.entry.length;
    roomA.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    await sleep(400);
    const dupEntry = eventsA.entry.slice(entryCountBeforeDup).find((e) => !e.ok && e.code === "ALREADY_IN_DUNGEON");
    record(
      "RT05",
      "REALTIME",
      "Duplicate DUNGEON_ENTER while inside active Dungeon rejected (ALREADY_IN_DUNGEON)",
      Boolean(dupEntry),
      `code=${dupEntry?.code}`,
    );

    // RT06: Rate limit on rapid DUNGEON_ENTER spam enforced
    const rejBeforeSpam = eventsA.reject.length;
    for (let i = 0; i < 6; i++) {
      roomA.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, { dungeonId: "dungeon_aethelgard_ancient_ruins" });
    }
    await sleep(400);
    const rlHit = eventsA.reject.slice(rejBeforeSpam).some((r) => r.code === "RATE_LIMITED");
    record(
      "RT06",
      "REALTIME",
      "Rate limiter blocks rapid DUNGEON_ENTER message spam",
      rlHit,
      `rateLimited=${rlHit}`,
    );

    // DB08 / RT07: Real server restart mid-dungeon recovery!
    // Advance wavesCleared=2 in PostgreSQL for active run, then abruptly restart Realtime server (WITHOUT consented leave,
    // which would legitimately exit the dungeon), then reconnect Client A!
    await prisma.dungeonCompletion.updateMany({
      where: { characterId: rtA.character.id, state: DungeonRunState.ACTIVE },
      data: { wavesCleared: 2 },
    });
    rtProc.kill();
    await sleep(800);

    // Restart Realtime server from scratch (zero in-memory state!)
    rtProc = spawn("node", ["apps/realtime/dist/index.js"], {
      cwd: ROOT,
      env: { ...process.env, REALTIME_PORT: String(RT_PORT) },
      stdio: "ignore",
    });
    const rtRebooted = await waitForHttp(`${RT_HTTP}/health`, 15000);
    if (!rtRebooted) throw new Error("Realtime failed to restart");

    const reconEventsA = { state: [], unlock: [], entry: [], reject: [], quest: [] };
    const roomA2 = await clientA.joinOrCreate("world", { token: rtA.token, characterId: rtA.character.id });
    attach(roomA2, reconEventsA);
    await sleep(700);
    const recoveredPlayer = roomA2.state.players.get(roomA2.sessionId);
    const recoveredDng = recoveredPlayer?.dungeonInstanceId
      ? roomA2.state.dungeons.get(recoveredPlayer.dungeonInstanceId)
      : null;
    const reconState = reconEventsA.state.find((s) => s.gameplayState?.state === "DUNGEON_ACTIVE");
    record(
      "DB08",
      "RECOVERY",
      "Server restart & reconnect restores authorized active Dungeon run (wavesCleared=2, gateSanctuaryOpen=true, DUNGEON_ACTIVE)",
      Boolean(recoveredPlayer?.dungeonInstanceId && recoveredDng?.wavesCleared === 2 && recoveredDng?.gateSanctuaryOpen && reconState),
      `inst=${recoveredPlayer?.dungeonInstanceId} wavesCleared=${recoveredDng?.wavesCleared} gateSanctuaryOpen=${recoveredDng?.gateSanctuaryOpen} state=${reconState?.gameplayState?.state}`,
    );

    // DB09: Tampered/unauthorized active Dungeon row in PG for LOCKED Client B is refused on reconnect & marked FAILED!
    const dpB = await prisma.dungeonProgress.upsert({
      where: { characterId_dungeonId: { characterId: rtB.character.id, dungeonId: "dungeon_aethelgard_ancient_ruins" } },
      update: {},
      create: { characterId: rtB.character.id, dungeonId: "dungeon_aethelgard_ancient_ruins", completionCount: 0 },
    });
    const tamperedInst = `dng_srv_tampered_${Date.now()}`;
    await prisma.dungeonCompletion.create({
      data: {
        dungeonProgressId: dpB.id,
        characterId: rtB.character.id,
        instanceId: tamperedInst,
        dungeonId: "dungeon_aethelgard_ancient_ruins",
        state: DungeonRunState.ACTIVE,
        wavesCleared: 2,
        bossDefeated: false,
      },
    });
    const roomB2 = await clientB.joinOrCreate("world", { token: rtB.token, characterId: rtB.character.id });
    await sleep(700);
    const pBRec = roomB2.state.players.get(roomB2.sessionId);
    const tamperedAfter = await prisma.dungeonCompletion.findUnique({ where: { instanceId: tamperedInst } });
    record(
      "DB09",
      "RECOVERY",
      "Unauthorized active Dungeon row in PG for locked player is refused on reconnect & marked FAILED",
      pBRec?.dungeonInstanceId === "" && tamperedAfter?.state === DungeonRunState.FAILED,
      `bInDng="${pBRec?.dungeonInstanceId}" tamperedDbState=${tamperedAfter?.state}`,
    );

    await roomA2.leave(true);
    await roomB2.leave(true);
  } finally {
    apiProc.kill();
    rtProc.kill();
  }
}

async function main() {
  try {
    runUnitTests();
    await runApiAndDbAndRealtimeTests();
  } finally {
    for (const userId of cleanupUserIds) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.pass).length;
  const total = results.length;
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "unit-db-realtime-results.json"),
    JSON.stringify(
      {
        task: "020-C",
        suite: "unit-db-realtime",
        timestamp: new Date().toISOString(),
        passed,
        total,
        allPassed: passed === total,
        results,
      },
      null,
      2,
    ),
  );
  console.log(`\nTASK 020-C UNIT+DB+REALTIME SUMMARY: ${passed}/${total} PASS`);
  if (passed !== total) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
