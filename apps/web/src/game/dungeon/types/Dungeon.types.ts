import type { EnemyConfig } from "../../enemy/types/Enemy.types";
import type { ZoneId } from "../../world/config/ZoneConfig";
import type { BossHUDState, BossPhaseNotificationState } from "./Boss.types";
import type { DungeonInstanceState } from "./DungeonInstance.types";

export interface DungeonRewardItemSpec {
  readonly itemId: string;
  readonly quantity: number;
}

export interface DungeonRewardSpec {
  readonly exp: number;
  readonly gold: number;
  readonly items: readonly DungeonRewardItemSpec[];
}

export interface DungeonGateConfig {
  readonly id: string;
  readonly name: string;
  readonly z: number;
  readonly halfWidth: number;
  readonly height: number;
  readonly accentRgb: readonly [number, number, number];
  readonly unlockAfterWaveNumber: number;
}

export interface DungeonWaveConfig {
  readonly waveNumber: number;
  readonly areaZoneId: ZoneId;
  readonly title: string;
  readonly triggerMinZ: number;
  readonly enemies: readonly EnemyConfig[];
  readonly unlocksGateId?: string;
}

export interface DungeonAreaConfig {
  readonly areaIndex: 1 | 2 | 3 | 4;
  readonly zoneId: ZoneId;
  readonly name: string;
  readonly subtitle: string;
  readonly minZ: number;
  readonly maxZ: number;
  readonly halfWidth: number;
}

export interface DungeonDefinition {
  readonly id: string;
  readonly floorNumber: number;
  readonly name: string;
  readonly subtitle: string;
  readonly description: string;
  readonly recommendedLevel: number;
  readonly mapId: string;
  readonly overworldMapId: string;
  readonly entryPortalMarkerId: string;
  readonly playerSpawn: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rotationY: number;
  };
  readonly overworldReturnPosition: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rotationY: number;
  };
  readonly exitPortalPosition: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly exitPortalRadius: number;
  readonly timeLimitSeconds: number;
  readonly areas: readonly DungeonAreaConfig[];
  readonly gates: readonly DungeonGateConfig[];
  readonly waves: readonly DungeonWaveConfig[];
  readonly bossId: string;
  readonly rewards: DungeonRewardSpec;
}

export interface DungeonObjectiveItem {
  readonly id: string;
  readonly label: string;
  readonly current: number;
  readonly target: number;
  readonly completed: boolean;
  readonly active: boolean;
}

export interface DungeonWaveHUDState {
  readonly currentWave: number;
  readonly totalWaves: number;
  readonly waveTitle: string;
  readonly enemiesRemaining: number;
  readonly enemiesTotal: number;
  readonly allWavesCleared: boolean;
  readonly unlockedGateIds: readonly string[];
}

export interface DungeonRewardItemPreview {
  readonly itemId: string;
  readonly name: string;
  readonly icon: string;
  readonly rarity: string;
  readonly quantity: number;
}

export interface DungeonRewardHUDState {
  readonly exp: number;
  readonly gold: number;
  readonly items: readonly DungeonRewardItemPreview[];
  readonly claimed: boolean;
  readonly claimError: string | null;
}

export interface DungeonHUDState {
  readonly isInDungeon: boolean;
  readonly instanceId: string | null;
  readonly dungeonId: string | null;
  readonly dungeonName: string;
  readonly dungeonSubtitle: string;
  readonly recommendedLevel: number;
  readonly state: DungeonInstanceState;
  readonly currentAreaName: string;
  readonly currentAreaIndex: number;
  readonly elapsedSeconds: number;
  readonly timeLimitSeconds: number;
  readonly remainingSeconds: number;
  readonly objectives: readonly DungeonObjectiveItem[];
  readonly wave: DungeonWaveHUDState;
  readonly boss: BossHUDState | null;
  readonly bossPhaseNotification: BossPhaseNotificationState | null;
  readonly rewards: DungeonRewardHUDState | null;
  readonly entryPanelOpen: boolean;
  readonly exitConfirmOpen: boolean;
  readonly resultModalOpen: boolean;
  readonly exitPortalActive: boolean;
  readonly nearExitPortal: boolean;
  readonly failReason: string | null;
  readonly feedbackMessage: string | null;
  readonly feedbackIsError: boolean;
}

/**
 * Future multiplayer / server-authoritative sync seam (client-prototype in Task 013).
 */
export interface IDungeonSyncAdapter {
  readonly mode: "client-prototype" | "server-authoritative";
  onDungeonEntered?(instanceId: string, dungeonId: string): void;
  onDungeonStateChanged?(instanceId: string, state: DungeonInstanceState): void;
  onBossPhaseChanged?(instanceId: string, bossId: string, phase: 1 | 2 | 3): void;
  onDungeonExited?(instanceId: string): void;
}
