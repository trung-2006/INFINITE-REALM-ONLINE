import type {
  AuthoritativeGameplayStateSnapshotDTO,
  CharacterTutorialProgressDTO,
  DungeonUnlockStatusDTO,
  Floor1TutorialStepId,
  TutorialStepSpec,
} from "@infinite-realm/shared";

export interface ClientUxObservations {
  readonly movedWasd: boolean;
  readonly rotatedCamera: boolean;
  readonly sprinted: boolean;
  readonly jumped: boolean;
  readonly openedInventory: boolean;
  readonly openedEquipment: boolean;
  readonly openedQuestJournal: boolean;
  readonly engagedCombat: boolean;
  readonly visitedZoneIds: readonly string[];
}

export interface NavigationGuideState {
  readonly active: boolean;
  readonly targetId: string;
  readonly targetName: string;
  readonly targetZoneId: string;
  readonly targetZoneName: string;
  readonly worldX: number;
  readonly worldZ: number;
  readonly distanceMeters: number;
  readonly relativeAngleDeg: number;
  readonly arrowGlyph: string;
  readonly viaPortalLabel: string | null;
  readonly showWorldMarker: boolean;
}

export type ContextualGuideKind =
  | "NEARBY_NPC"
  | "NEARBY_LOOT"
  | "NEARBY_WORLD_INTERACTABLE"
  | "COMBAT_ENEMY"
  | "QUEST_READY_TURN_IN"
  | "DUNGEON_UNLOCKED"
  | "DUNGEON_WAVE"
  | "DUNGEON_BOSS";

export interface ContextualGuideItem {
  readonly id: string;
  readonly kind: ContextualGuideKind;
  readonly keyHint: string;
  readonly title: string;
  readonly detail: string;
  readonly accentColor: string;
}

export interface DungeonGuideTip {
  readonly stageLabel: string;
  readonly title: string;
  readonly tips: readonly string[];
  readonly isBossStage: boolean;
}

export interface GuidedObjectiveRow {
  readonly id: string;
  readonly text: string;
  readonly currentCount: number;
  readonly requiredCount: number;
  readonly completed: boolean;
}

export interface GuidedObjectiveSummary {
  readonly source: "QUEST" | "TUTORIAL" | "DUNGEON";
  readonly questId: string | null;
  readonly title: string;
  readonly subtitle: string;
  readonly statusLabel: string;
  readonly isReadyToTurnIn: boolean;
  readonly zoneName: string;
  readonly nextGoal: string;
  readonly rows: readonly GuidedObjectiveRow[];
}

export interface TutorialNotificationItem {
  readonly id: string;
  readonly stepId: Floor1TutorialStepId;
  readonly title: string;
  readonly message: string;
  readonly tone: "step" | "unlock" | "complete";
  readonly createdAt: number;
}

export interface TutorialHUDState {
  readonly initialized: boolean;
  readonly characterId: string | null;
  readonly floorId: string;
  readonly currentStepId: Floor1TutorialStepId;
  readonly currentStep: TutorialStepSpec;
  readonly completedStepIds: readonly Floor1TutorialStepId[];
  readonly dismissedHintIds: readonly string[];
  readonly totalPhases: number;
  readonly completedCount: number;
  readonly progressPercent: number;
  readonly skipped: boolean;
  readonly paused: boolean;
  readonly completed: boolean;
  readonly showTutorialCard: boolean;
  readonly showCompletionBanner: boolean;
  readonly objective: GuidedObjectiveSummary | null;
  readonly navigation: NavigationGuideState | null;
  readonly contextualGuide: ContextualGuideItem | null;
  readonly dungeonGuide: DungeonGuideTip | null;
  readonly dungeonUnlock: DungeonUnlockStatusDTO | null;
  readonly gameplayState: AuthoritativeGameplayStateSnapshotDTO | null;
  readonly notification: TutorialNotificationItem | null;
  readonly persistedSnapshot: CharacterTutorialProgressDTO | null;
}

export interface SupportedControlItem {
  readonly keys: string;
  readonly label: string;
  readonly group: "movement" | "combat" | "ui";
}
