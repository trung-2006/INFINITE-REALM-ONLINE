import type { EnemyConfig } from "../../enemy/types/Enemy.types";

export type BossPhaseNumber = 1 | 2 | 3;

export type BossFSMState =
  | "INTRO"
  | "IDLE"
  | "CHASE"
  | "MELEE_ATTACK"
  | "TELEGRAPHING"
  | "SKILL_EXECUTE"
  | "PHASE_TRANSITION"
  | "DEAD";

export type BossSkillId = "skill_ruin_shockwave" | "skill_ancient_energy_eruption";

export interface BossSkillConfig {
  readonly id: BossSkillId;
  readonly name: string;
  readonly minPhase: BossPhaseNumber;
  readonly damage: number;
  readonly radius: number;
  readonly telegraphSeconds: number;
  readonly cooldownSeconds: number;
  readonly zoneCount: number;
  readonly maxCastRange: number;
  readonly colorRgb: readonly [number, number, number];
  readonly description: string;
}

export interface BossPhaseConfig {
  readonly phase: BossPhaseNumber;
  readonly title: string;
  readonly subtitle: string;
  readonly hpThresholdRatio: number;
  readonly moveSpeed: number;
  readonly meleeDamage: number;
  readonly meleeCooldownSeconds: number;
  readonly unlockedSkills: readonly BossSkillId[];
  readonly accentColor: string;
}

export interface BossConfig {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly level: number;
  readonly arenaBounds: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  };
  readonly aggroRange: number;
  readonly meleeRange: number;
  readonly introDurationSeconds: number;
  readonly phaseTransitionDurationSeconds: number;
  readonly enemyConfig: EnemyConfig;
  readonly phases: readonly [BossPhaseConfig, BossPhaseConfig, BossPhaseConfig];
  readonly skills: readonly BossSkillConfig[];
}

export interface ActiveTelegraphZone {
  readonly id: string;
  readonly skillId: BossSkillId;
  readonly skillName: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly duration: number;
  readonly elapsed: number;
  readonly damage: number;
}

export interface BossHUDState {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly level: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly hpRatio: number;
  readonly phase: BossPhaseNumber;
  readonly phaseTitle: string;
  readonly phaseAccentColor: string;
  readonly fsmState: BossFSMState;
  readonly isDead: boolean;
  readonly activeSkillCast: {
    readonly skillName: string;
    readonly progressRatio: number;
    readonly remainingSeconds: number;
  } | null;
}

export interface BossPhaseNotificationState {
  readonly phase: BossPhaseNumber;
  readonly title: string;
  readonly subtitle: string;
  readonly accentColor: string;
  readonly timestamp: number;
}
