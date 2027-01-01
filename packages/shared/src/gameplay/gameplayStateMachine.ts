import type {
  PersistedDungeonProgressDTO,
  PersistedQuestDTO,
  QuestStateDTO,
} from "../types.js";

/**
 * Canonical 10-state Authoritative Gameplay State Machine (Task 020-A / 020-C).
 * State transitions are strictly evaluated and enforced server-side from PostgreSQL
 * and authoritative Colyseus simulation state — NEVER mutated directly by clients.
 */
export type AuthoritativeGameplayState =
  | "INITIALIZING"
  | "CHARACTER_READY"
  | "WORLD_ENTERED"
  | "QUEST_ACTIVE"
  | "QUEST_OBJECTIVES_COMPLETE"
  | "QUEST_READY_TO_TURN_IN"
  | "QUEST_COMPLETED"
  | "DUNGEON_UNLOCKED"
  | "DUNGEON_ACTIVE"
  | "BOSS_DEFEATED";

export const ALL_AUTHORITATIVE_GAMEPLAY_STATES: readonly AuthoritativeGameplayState[] = [
  "INITIALIZING",
  "CHARACTER_READY",
  "WORLD_ENTERED",
  "QUEST_ACTIVE",
  "QUEST_OBJECTIVES_COMPLETE",
  "QUEST_READY_TO_TURN_IN",
  "QUEST_COMPLETED",
  "DUNGEON_UNLOCKED",
  "DUNGEON_ACTIVE",
  "BOSS_DEFEATED",
] as const;

/**
 * Orthogonal sub-state projections so Character, Quest, and Dungeon lifecycles
 * remain independently inspectable while staying strictly consistent with the
 * canonical 10-state milestone machine.
 */
export type CharacterLifecycleSubState = "INITIALIZING" | "CHARACTER_READY" | "WORLD_ENTERED";

export type QuestLifecycleSubState =
  | "NONE"
  | "QUEST_ACTIVE"
  | "QUEST_OBJECTIVES_COMPLETE"
  | "QUEST_READY_TO_TURN_IN"
  | "QUEST_COMPLETED";

export type DungeonLifecycleSubState =
  | "LOCKED"
  | "DUNGEON_UNLOCKED"
  | "DUNGEON_ACTIVE"
  | "BOSS_DEFEATED";

/**
 * Valid directed transitions for the Authoritative Gameplay State Machine.
 * Prevents illegal jumps (e.g. INITIALIZING -> BOSS_DEFEATED or WORLD_ENTERED -> DUNGEON_ACTIVE).
 */
export const VALID_GAMEPLAY_STATE_TRANSITIONS: Readonly<
  Record<AuthoritativeGameplayState, readonly AuthoritativeGameplayState[]>
> = {
  INITIALIZING: ["CHARACTER_READY"],
  CHARACTER_READY: ["WORLD_ENTERED"],
  WORLD_ENTERED: ["QUEST_ACTIVE", "DUNGEON_UNLOCKED"],
  QUEST_ACTIVE: ["QUEST_OBJECTIVES_COMPLETE", "QUEST_READY_TO_TURN_IN", "DUNGEON_UNLOCKED"],
  QUEST_OBJECTIVES_COMPLETE: ["QUEST_READY_TO_TURN_IN", "QUEST_COMPLETED", "DUNGEON_UNLOCKED"],
  QUEST_READY_TO_TURN_IN: ["QUEST_COMPLETED", "DUNGEON_UNLOCKED"],
  QUEST_COMPLETED: ["QUEST_ACTIVE", "QUEST_READY_TO_TURN_IN", "DUNGEON_UNLOCKED"],
  DUNGEON_UNLOCKED: ["DUNGEON_ACTIVE", "QUEST_ACTIVE", "QUEST_READY_TO_TURN_IN"],
  DUNGEON_ACTIVE: ["BOSS_DEFEATED", "DUNGEON_UNLOCKED"],
  BOSS_DEFEATED: ["DUNGEON_UNLOCKED", "DUNGEON_ACTIVE", "QUEST_READY_TO_TURN_IN", "QUEST_COMPLETED"],
};

export function isValidGameplayStateTransition(
  from: AuthoritativeGameplayState,
  to: AuthoritativeGameplayState,
): boolean {
  if (from === to) return true;
  return VALID_GAMEPLAY_STATE_TRANSITIONS[from].includes(to);
}

export interface DungeonUnlockQuestRequirementSpec {
  readonly questId: string;
  readonly allowedStates: readonly QuestStateDTO[];
  readonly label: string;
}

export interface DungeonUnlockRuleSpec {
  readonly dungeonId: string;
  readonly floorId: string;
  readonly name: string;
  readonly questRequirements: readonly DungeonUnlockQuestRequirementSpec[];
}

/**
 * Configuration-driven Dungeon Unlock registry (extensible to Floors 2-100).
 * Floor 1 (`dungeon_aethelgard_ancient_ruins`):
 *  1. Complete Q1 (`quest_welcome_aethelgard`: COMPLETED or CLAIMED)
 *  2. Accept Q6 (`quest_ancient_ruins_trial`: ACTIVE, COMPLETED, or CLAIMED — NEVER requires Q6 completion to enter!)
 */
export const DUNGEON_UNLOCK_RULES: Readonly<Record<string, DungeonUnlockRuleSpec>> = {
  dungeon_aethelgard_ancient_ruins: {
    dungeonId: "dungeon_aethelgard_ancient_ruins",
    floorId: "floor_01",
    name: "Aethelgard Ancient Ruins",
    questRequirements: [
      {
        questId: "quest_welcome_aethelgard",
        allowedStates: ["COMPLETED", "CLAIMED"],
        label: "Hoàn thành nhiệm vụ Q1: Welcome to Aethelgard",
      },
      {
        questId: "quest_ancient_ruins_trial",
        allowedStates: ["ACTIVE", "COMPLETED", "CLAIMED"],
        label: "Nhận nhiệm vụ Q6: Ancient Ruins Trial",
      },
    ],
  },
};

export type DungeonUnlockReasonCode =
  | "UNLOCKED"
  | "DUNGEON_NOT_FOUND"
  | "DUNGEON_LOCKED_Q1_INCOMPLETE"
  | "DUNGEON_LOCKED_Q6_NOT_ACCEPTED"
  | "DUNGEON_LOCKED_PREREQUISITES_NOT_MET";

export interface DungeonUnlockRequirementStatusDTO {
  readonly questId: string;
  readonly label: string;
  readonly allowedStates: readonly QuestStateDTO[];
  readonly currentState: QuestStateDTO | "MISSING";
  readonly satisfied: boolean;
}

export interface DungeonUnlockStatusDTO {
  readonly dungeonId: string;
  readonly floorId: string;
  readonly unlocked: boolean;
  readonly reasonCode: DungeonUnlockReasonCode;
  readonly message: string;
  readonly requirements: readonly DungeonUnlockRequirementStatusDTO[];
  readonly missingRequirements: readonly string[];
  readonly evaluatedAt: number;
}

/**
 * Pure server-authoritative Dungeon Unlock evaluator.
 * Evaluates strictly against authoritative persisted quest records (PostgreSQL).
 */
export function evaluateDungeonUnlockStatus(
  dungeonId: string,
  quests: readonly Pick<PersistedQuestDTO, "questId" | "state">[],
  nowMs = Date.now(),
): DungeonUnlockStatusDTO {
  const rule = DUNGEON_UNLOCK_RULES[dungeonId];
  if (!rule) {
    return {
      dungeonId,
      floorId: "unknown",
      unlocked: false,
      reasonCode: "DUNGEON_NOT_FOUND",
      message: `Dungeon "${dungeonId}" không tồn tại trong hệ thống.`,
      requirements: [],
      missingRequirements: [`Dungeon "${dungeonId}" không hợp lệ.`],
      evaluatedAt: nowMs,
    };
  }

  const questStateById = new Map<string, QuestStateDTO>(quests.map((q) => [q.questId, q.state]));
  const requirements: DungeonUnlockRequirementStatusDTO[] = rule.questRequirements.map((req) => {
    const currentState = questStateById.get(req.questId) ?? "MISSING";
    const satisfied =
      currentState !== "MISSING" && req.allowedStates.includes(currentState as QuestStateDTO);
    return {
      questId: req.questId,
      label: req.label,
      allowedStates: req.allowedStates,
      currentState,
      satisfied,
    };
  });

  const missing = requirements.filter((r) => !r.satisfied);
  if (missing.length === 0) {
    return {
      dungeonId: rule.dungeonId,
      floorId: rule.floorId,
      unlocked: true,
      reasonCode: "UNLOCKED",
      message: `Đã mở khóa ${rule.name}.`,
      requirements,
      missingRequirements: [],
      evaluatedAt: nowMs,
    };
  }

  const q1Missing = missing.some((m) => m.questId === "quest_welcome_aethelgard");
  const q6Missing = missing.some((m) => m.questId === "quest_ancient_ruins_trial");

  let reasonCode: DungeonUnlockReasonCode = "DUNGEON_LOCKED_PREREQUISITES_NOT_MET";
  if (q1Missing && !q6Missing) {
    reasonCode = "DUNGEON_LOCKED_Q1_INCOMPLETE";
  } else if (!q1Missing && q6Missing) {
    reasonCode = "DUNGEON_LOCKED_Q6_NOT_ACCEPTED";
  } else if (q1Missing && q6Missing) {
    reasonCode = "DUNGEON_LOCKED_Q1_INCOMPLETE";
  }

  return {
    dungeonId: rule.dungeonId,
    floorId: rule.floorId,
    unlocked: false,
    reasonCode,
    message: `Chưa mở khóa ${rule.name}: ${missing.map((m) => m.label).join("; ")}.`,
    requirements,
    missingRequirements: missing.map((m) => m.label),
    evaluatedAt: nowMs,
  };
}

export interface AuthoritativeGameplayStateInput {
  readonly characterId: string;
  readonly floorId?: string;
  readonly dungeonId?: string;
  readonly characterLoaded: boolean;
  readonly worldEntered: boolean;
  readonly quests: readonly PersistedQuestDTO[];
  readonly dungeonProgress?: readonly Pick<
    PersistedDungeonProgressDTO,
    "dungeonId" | "completionCount"
  >[];
  readonly activeDungeonInstanceId?: string | null;
  readonly bossDefeatedInActiveRun?: boolean;
  readonly nowMs?: number;
}

export interface AuthoritativeGameplayStateSnapshotDTO {
  readonly characterId: string;
  readonly floorId: string;
  readonly state: AuthoritativeGameplayState;
  readonly characterPhase: CharacterLifecycleSubState;
  readonly questPhase: QuestLifecycleSubState;
  readonly dungeonPhase: DungeonLifecycleSubState;
  readonly dungeonUnlock: DungeonUnlockStatusDTO;
  readonly activeDungeonInstanceId: string | null;
  readonly activeQuestIds: readonly string[];
  readonly readyToTurnInQuestIds: readonly string[];
  readonly bossDefeatedCount: number;
  readonly evaluatedAt: number;
}

/**
 * Deterministically derives the Authoritative Gameplay State Machine snapshot
 * from PostgreSQL-persisted Character/Quest/Dungeon records plus live authoritative
 * room state. Because this is a pure projection over server truth, state CANNOT
 * drift across reconnects, room transfers, or server restarts.
 */
export function deriveAuthoritativeGameplayState(
  input: AuthoritativeGameplayStateInput,
): AuthoritativeGameplayStateSnapshotDTO {
  const nowMs = input.nowMs ?? Date.now();
  const floorId = input.floorId ?? "floor_01";
  const dungeonId = input.dungeonId ?? "dungeon_aethelgard_ancient_ruins";

  const dungeonUnlock = evaluateDungeonUnlockStatus(dungeonId, input.quests, nowMs);
  const activeDungeonInstanceId = input.activeDungeonInstanceId?.trim() || null;

  const progressForDungeon = (input.dungeonProgress ?? []).find((d) => d.dungeonId === dungeonId);
  const bossDefeatedCount = progressForDungeon?.completionCount ?? 0;

  // 1. Character Phase
  const characterPhase: CharacterLifecycleSubState = !input.characterLoaded
    ? "INITIALIZING"
    : !input.worldEntered
      ? "CHARACTER_READY"
      : "WORLD_ENTERED";

  // 2. Quest Phase
  const activeQuests = input.quests.filter((q) => q.state === "ACTIVE");
  const completedUnclaimedQuests = input.quests.filter((q) => q.state === "COMPLETED");
  const claimedQuests = input.quests.filter((q) => q.state === "CLAIMED");

  const activeAllObjectivesComplete = activeQuests.some(
    (q) => q.objectives.length > 0 && q.objectives.every((o) => o.completed || o.currentCount >= o.requiredCount),
  );

  let questPhase: QuestLifecycleSubState = "NONE";
  if (completedUnclaimedQuests.length > 0) {
    questPhase = "QUEST_READY_TO_TURN_IN";
  } else if (activeAllObjectivesComplete) {
    questPhase = "QUEST_OBJECTIVES_COMPLETE";
  } else if (activeQuests.length > 0) {
    questPhase = "QUEST_ACTIVE";
  } else if (claimedQuests.length > 0) {
    questPhase = "QUEST_COMPLETED";
  }

  // 3. Dungeon Phase
  let dungeonPhase: DungeonLifecycleSubState = "LOCKED";
  if (input.bossDefeatedInActiveRun || bossDefeatedCount > 0) {
    dungeonPhase = activeDungeonInstanceId && !input.bossDefeatedInActiveRun ? "DUNGEON_ACTIVE" : "BOSS_DEFEATED";
  } else if (activeDungeonInstanceId) {
    dungeonPhase = "DUNGEON_ACTIVE";
  } else if (dungeonUnlock.unlocked) {
    dungeonPhase = "DUNGEON_UNLOCKED";
  }

  // 4. Canonical Milestone State
  let state: AuthoritativeGameplayState = characterPhase;
  if (characterPhase === "WORLD_ENTERED") {
    if (dungeonPhase === "BOSS_DEFEATED") {
      state = "BOSS_DEFEATED";
    } else if (dungeonPhase === "DUNGEON_ACTIVE") {
      state = "DUNGEON_ACTIVE";
    } else if (dungeonPhase === "DUNGEON_UNLOCKED") {
      state = "DUNGEON_UNLOCKED";
    } else if (questPhase === "QUEST_READY_TO_TURN_IN") {
      state = "QUEST_READY_TO_TURN_IN";
    } else if (questPhase === "QUEST_OBJECTIVES_COMPLETE") {
      state = "QUEST_OBJECTIVES_COMPLETE";
    } else if (questPhase === "QUEST_ACTIVE") {
      state = "QUEST_ACTIVE";
    } else if (questPhase === "QUEST_COMPLETED") {
      state = "QUEST_COMPLETED";
    } else {
      state = "WORLD_ENTERED";
    }
  }

  return {
    characterId: input.characterId,
    floorId,
    state,
    characterPhase,
    questPhase,
    dungeonPhase,
    dungeonUnlock,
    activeDungeonInstanceId,
    activeQuestIds: activeQuests.map((q) => q.questId),
    readyToTurnInQuestIds: completedUnclaimedQuests.map((q) => q.questId),
    bossDefeatedCount,
    evaluatedAt: nowMs,
  };
}
