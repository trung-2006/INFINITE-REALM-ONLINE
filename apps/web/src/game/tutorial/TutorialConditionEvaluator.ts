import {
  FLOOR_01_TUTORIAL_STEP_IDS,
  type AuthoritativeGameplayStateSnapshotDTO,
  type DungeonUnlockStatusDTO,
  type Floor1TutorialStepId,
} from "@infinite-realm/shared";
import type { DungeonHUDState } from "../dungeon/types/Dungeon.types";
import type { QuestHUDState, QuestRuntimeSnapshot } from "../quest/types/Quest.types";
import type { ClientUxObservations } from "./TutorialTypes";

export interface TutorialEvaluationInput {
  readonly persistedCompletedStepIds: readonly Floor1TutorialStepId[];
  readonly persistedCompleted: boolean;
  readonly questState: QuestHUDState;
  readonly dungeonState: DungeonHUDState;
  readonly gameplayState: AuthoritativeGameplayStateSnapshotDTO | null;
  readonly dungeonUnlock: DungeonUnlockStatusDTO | null;
  readonly totalKills: number;
  readonly worldDiscoveredCount: number;
  readonly currentZoneId: string;
  readonly ux: ClientUxObservations;
}

export interface TutorialEvaluationResult {
  readonly completedStepIds: readonly Floor1TutorialStepId[];
  readonly activeStepId: Floor1TutorialStepId;
  readonly newlyCompletedStepIds: readonly Floor1TutorialStepId[];
  readonly isCompleted: boolean;
}

function getQuest(questState: QuestHUDState, questId: string): QuestRuntimeSnapshot | null {
  return questState.quests.find((q) => q.id === questId) ?? null;
}

function isQuestAtLeastAccepted(q: QuestRuntimeSnapshot | null): boolean {
  return q !== null && (q.status === "ACTIVE" || q.status === "COMPLETED" || q.status === "CLAIMED");
}

function isQuestCompletedOrClaimed(q: QuestRuntimeSnapshot | null): boolean {
  return q !== null && (q.status === "COMPLETED" || q.status === "CLAIMED");
}

/**
 * Pure, deterministic evaluator mapping authoritative server truth
 * (`gameplayState`, `dungeonUnlock`, `questState`, `dungeonState`) + non-blocking
 * client UX milestones (`ux`) into Floor 1 Tutorial step progress.
 *
 * Strictly enforces:
 * - Server-backed steps (`meet_aeliana`, `quest_progression`, `ancient_ruins_unlock`,
 *   `dungeon_guide`, `complete`) ONLY complete when authoritative Quest/Dungeon state proves it.
 * - Q2/Q3/Q4/Q5 are NEVER required to unlock Ancient Ruins (matches Task 020-C: Q1 + Q6 only).
 * - Never acts as a second Gameplay State Machine — strictly a read-only projection.
 */
export function evaluateFloor1Tutorial(input: TutorialEvaluationInput): TutorialEvaluationResult {
  const prevCompleted = new Set<Floor1TutorialStepId>(input.persistedCompletedStepIds);
  const completed = new Set<Floor1TutorialStepId>(input.persistedCompletedStepIds);

  const q1 = getQuest(input.questState, "quest_welcome_aethelgard");
  const q2 = getQuest(input.questState, "quest_first_hunt");
  const q3 = getQuest(input.questState, "quest_wolf_hunter");
  const q4 = getQuest(input.questState, "quest_new_beginning");
  const q5 = getQuest(input.questState, "quest_aethelgard_field_survey");
  const q6 = getQuest(input.questState, "quest_ancient_ruins_trial");

  const q1Accepted = isQuestAtLeastAccepted(q1);
  const q1Done = isQuestCompletedOrClaimed(q1);
  const q6Done = isQuestCompletedOrClaimed(q6);

  // Authoritative Dungeon states from Task 020-C (NEVER computed from fake client flags!)
  const serverDungeonUnlocked = Boolean(
    input.dungeonUnlock?.unlocked ||
      input.gameplayState?.dungeonUnlock.unlocked ||
      input.gameplayState?.dungeonPhase === "DUNGEON_UNLOCKED" ||
      input.gameplayState?.dungeonPhase === "DUNGEON_ACTIVE" ||
      input.gameplayState?.dungeonPhase === "BOSS_DEFEATED",
  );
  const inDungeon =
    input.dungeonState.isInDungeon ||
    input.gameplayState?.dungeonPhase === "DUNGEON_ACTIVE" ||
    Boolean(input.gameplayState?.activeDungeonInstanceId);
  const bossDefeatedAuthoritative =
    input.gameplayState?.state === "BOSS_DEFEATED" ||
    input.gameplayState?.dungeonPhase === "BOSS_DEFEATED" ||
    (input.gameplayState?.bossDefeatedCount ?? 0) > 0 ||
    q6Done;

  // Phase 1: Welcome & Controls (CLIENT_UX; also satisfied if server already has Q1 accepted)
  if (input.ux.movedWasd || q1Accepted || bossDefeatedAuthoritative) {
    completed.add("tut_f1_welcome_controls");
  }

  // Phase 2: Meet Aeliana & Accept Q1 (strictly SERVER_QUEST)
  if (completed.has("tut_f1_welcome_controls") && (q1Accepted || bossDefeatedAuthoritative)) {
    completed.add("tut_f1_meet_aeliana");
  }

  // Phase 3: Combat Basics (SERVER_HYBRID — real combat / kills / Q2/Q3 progress)
  const hasCombatProgress =
    input.totalKills > 0 ||
    input.ux.engagedCombat ||
    isQuestCompletedOrClaimed(q2) ||
    isQuestCompletedOrClaimed(q3) ||
    (q2?.objectives.some((o) => o.currentCount > 0) ?? false) ||
    (q3?.objectives.some((o) => o.currentCount > 0) ?? false);
  if (completed.has("tut_f1_meet_aeliana") && (hasCombatProgress || bossDefeatedAuthoritative)) {
    completed.add("tut_f1_combat_basics");
  }

  // Phase 4: Inventory & Equipment (CLIENT_UX — opening Bag [B] or Gear [V], zero fake items)
  if (
    completed.has("tut_f1_meet_aeliana") &&
    (input.ux.openedInventory || input.ux.openedEquipment || bossDefeatedAuthoritative)
  ) {
    completed.add("tut_f1_inventory_equipment");
  }

  // Phase 5: Quest Progression (strictly SERVER_QUEST — Q1 completed/claimed or Q4 progressed)
  const anyStarterQuestDone =
    q1Done ||
    isQuestAtLeastAccepted(q4) ||
    input.questState.completedQuests.length > 0 ||
    input.questState.claimedQuests.length > 0;
  if (completed.has("tut_f1_meet_aeliana") && (anyStarterQuestDone || bossDefeatedAuthoritative)) {
    completed.add("tut_f1_quest_progression");
  }

  // Phase 6: Explore Aethelgard (optional SERVER_HYBRID — NEVER blocks Phase 7!)
  const visitedOutsideCity =
    input.currentZoneId !== "STARTING_CITY" ||
    input.ux.visitedZoneIds.some((z) => z !== "STARTING_CITY") ||
    input.worldDiscoveredCount > 0 ||
    isQuestCompletedOrClaimed(q5) ||
    (q5?.objectives.some((o) => o.currentCount > 0) ?? false);
  if (
    completed.has("tut_f1_quest_progression") &&
    (visitedOutsideCity || inDungeon || bossDefeatedAuthoritative)
  ) {
    completed.add("tut_f1_explore_aethelgard");
  }

  // Phase 7: Ancient Ruins Unlock (strictly SERVER_DUNGEON — completes once entered/cleared Dungeon)
  if (serverDungeonUnlocked && (inDungeon || bossDefeatedAuthoritative)) {
    completed.add("tut_f1_ancient_ruins_unlock");
  }

  // Phase 8: Dungeon Guide (strictly SERVER_DUNGEON — completes ONLY when Boss/Q6 server-confirmed)
  if (bossDefeatedAuthoritative) {
    completed.add("tut_f1_dungeon_guide");
  }

  // Phase 9: Tutorial Completion (strictly SERVER_DUNGEON — Q6 COMPLETED/CLAIMED or BOSS_DEFEATED)
  const isCompleted = input.persistedCompleted || bossDefeatedAuthoritative;
  if (isCompleted) {
    completed.add("tut_f1_complete");
  }

  // Select active step with server-truth priority:
  // 1. Completed -> Phase 9
  // 2. Inside Dungeon -> Phase 8 (live wave & boss guide)
  // 3. Server confirmed Dungeon Unlocked (Q1 done + Q6 accepted) -> Phase 7 immediately
  //    (even if optional Phases 3, 4, 6 were not done!)
  // 4. Otherwise walk phases 1..7 in canonical order.
  let activeStepId: Floor1TutorialStepId = "tut_f1_welcome_controls";
  if (isCompleted) {
    activeStepId = "tut_f1_complete";
  } else if (inDungeon) {
    activeStepId = "tut_f1_dungeon_guide";
  } else if (serverDungeonUnlocked && !completed.has("tut_f1_ancient_ruins_unlock")) {
    activeStepId = "tut_f1_ancient_ruins_unlock";
  } else {
    const orderedFlow: readonly Floor1TutorialStepId[] = [
      "tut_f1_welcome_controls",
      "tut_f1_meet_aeliana",
      "tut_f1_combat_basics",
      "tut_f1_inventory_equipment",
      "tut_f1_quest_progression",
      "tut_f1_explore_aethelgard",
      "tut_f1_ancient_ruins_unlock",
      "tut_f1_dungeon_guide",
      "tut_f1_complete",
    ];
    activeStepId =
      orderedFlow.find((id) => !completed.has(id)) ?? "tut_f1_ancient_ruins_unlock";
  }

  const completedStepIds = FLOOR_01_TUTORIAL_STEP_IDS.filter((id) => completed.has(id));
  const newlyCompletedStepIds = completedStepIds.filter((id) => !prevCompleted.has(id));

  return {
    completedStepIds,
    activeStepId,
    newlyCompletedStepIds,
    isCompleted,
  };
}
