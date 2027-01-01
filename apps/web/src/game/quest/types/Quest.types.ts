import type { SharedQuestObjectiveType } from "@infinite-realm/shared";

export type QuestObjectiveType = SharedQuestObjectiveType | "REACH_ZONE";

export type QuestStatus = "LOCKED" | "AVAILABLE" | "ACTIVE" | "COMPLETED" | "CLAIMED";

export interface QuestObjectiveConfig {
  readonly id: string;
  readonly type: QuestObjectiveType;
  readonly description: string;
  readonly targetId: string;
  readonly requiredCount: number;
  /**
   * When false (default), COLLECT_ITEM only counts items newly collected AFTER accepting the quest.
   */
  readonly countExistingInventoryOnAccept?: boolean;
}

export interface QuestRewardItem {
  readonly itemId: string;
  readonly quantity: number;
}

export interface QuestRewardConfig {
  readonly exp: number;
  readonly gold: number;
  readonly items: readonly QuestRewardItem[];
}

export interface QuestDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly giverNpcId: string;
  readonly turnInNpcId: string;
  readonly requiredLevel: number;
  readonly prerequisiteQuestIds: readonly string[];
  readonly objectives: readonly QuestObjectiveConfig[];
  readonly rewards: QuestRewardConfig;
}

export interface QuestObjectiveProgressSnapshot {
  readonly id: string;
  readonly type: QuestObjectiveType;
  readonly description: string;
  readonly targetId: string;
  readonly currentCount: number;
  readonly requiredCount: number;
  readonly isCompleted: boolean;
}

export interface QuestRuntimeSnapshot {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly giverNpcId: string;
  readonly turnInNpcId: string;
  readonly requiredLevel: number;
  readonly prerequisiteQuestIds: readonly string[];
  readonly status: QuestStatus;
  readonly objectives: readonly QuestObjectiveProgressSnapshot[];
  readonly rewards: QuestRewardConfig;
  readonly allObjectivesCompleted: boolean;
}

export type QuestNotificationKind = "ACCEPTED" | "PROGRESS" | "COMPLETED" | "CLAIMED" | "ERROR";

export interface QuestNotificationSnapshot {
  readonly id: number;
  readonly kind: QuestNotificationKind;
  readonly title: string;
  readonly message: string;
  readonly timestamp: number;
}

export interface QuestHUDState {
  readonly quests: readonly QuestRuntimeSnapshot[];
  readonly activeQuests: readonly QuestRuntimeSnapshot[];
  readonly completedQuests: readonly QuestRuntimeSnapshot[];
  readonly claimedQuests: readonly QuestRuntimeSnapshot[];
  readonly availableQuests: readonly QuestRuntimeSnapshot[];
  readonly trackedQuestId: string | null;
  readonly notification: QuestNotificationSnapshot | null;
}

export type QuestActionReason =
  | "OK"
  | "NOT_FOUND"
  | "ALREADY_ACTIVE"
  | "ALREADY_CLAIMED"
  | "LOCKED"
  | "LEVEL_TOO_LOW"
  | "NOT_COMPLETED"
  | "INVENTORY_FULL"
  | "PLAYER_DEAD";

export interface QuestActionResult {
  readonly ok: boolean;
  readonly questId: string | null;
  readonly reason: QuestActionReason;
  readonly message: string;
  readonly expGranted?: number;
  readonly goldGranted?: number;
  readonly levelsGained?: number;
}

export type QuestEvent =
  | { readonly type: "NPC_INTERACT"; readonly npcId: string }
  | {
      readonly type: "ENEMY_KILLED";
      readonly enemyInstanceId: string;
      readonly enemyPreset: string;
      readonly enemyName: string;
      readonly deathCycleId: number;
      readonly isBoss?: boolean;
    }
  | { readonly type: "ITEM_COLLECTED"; readonly itemId: string; readonly quantityAdded: number }
  | { readonly type: "ZONE_ENTERED"; readonly zoneId: string }
  | { readonly type: "QUEST_COMPLETED"; readonly questId: string }
  | { readonly type: "RESOURCE_GATHERED"; readonly interactableId: string; readonly kind: string }
  | { readonly type: "LOCATION_DISCOVERED"; readonly interactableId: string; readonly kind: string }
  | { readonly type: "DUNGEON_CLEARED"; readonly dungeonId: string };

/**
 * Future seam for server-authoritative quest state sync & database persistence.
 * Task 012 operates strictly client-side in-session.
 */
export interface IQuestSyncAdapter {
  readonly mode: "client-prototype";
  onQuestStateChanged?: (snapshot: QuestHUDState) => void;
}
