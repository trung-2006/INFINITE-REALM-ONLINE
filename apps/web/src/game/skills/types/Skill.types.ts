export type SkillId =
  | "skill_crescent_slash"
  | "skill_arcane_bolt"
  | "skill_whirlwind"
  | "skill_battle_focus";

export type SkillSlotNumber = 1 | 2 | 3 | 4;

export type SkillTargetingMode = "FRONT_CONE" | "SINGLE_PROJECTILE" | "SELF_AOE" | "SELF_BUFF";

export interface SkillConfig {
  readonly id: SkillId;
  readonly slot: SkillSlotNumber;
  readonly keyLabel: string;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly unlockLevel: number;
  readonly mpCost: number;
  readonly cooldownSeconds: number;
  readonly targetingMode: SkillTargetingMode;
  readonly range: number;
  readonly damageMultiplier: number;
  readonly projectileSpeed?: number;
  readonly minFacingDot?: number;
  readonly buffDurationSeconds?: number;
  readonly buffDamageBonus?: number;
}

export interface PlayerMPSnapshot {
  readonly currentMp: number;
  readonly maxMp: number;
  readonly regenPerSecond: number;
  readonly ratio: number;
}

export interface ActiveBuffSnapshot {
  readonly skillId: SkillId;
  readonly name: string;
  readonly damageBonusPercent: number;
  readonly remainingSeconds: number;
  readonly totalDurationSeconds: number;
}

export interface SkillSlotSnapshot {
  readonly id: SkillId;
  readonly slot: SkillSlotNumber;
  readonly keyLabel: string;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly unlockLevel: number;
  readonly isUnlocked: boolean;
  readonly mpCost: number;
  readonly hasEnoughMp: boolean;
  readonly cooldownRemaining: number;
  readonly cooldownTotal: number;
  readonly isOnCooldown: boolean;
  readonly isBuffActive: boolean;
  readonly buffRemaining: number;
}

export type SkillFailReason =
  | "PLAYER_DEAD"
  | "ACTION_BLOCKED"
  | "SKILL_NOT_FOUND"
  | "LOCKED_LEVEL"
  | "INSUFFICIENT_MP"
  | "ON_COOLDOWN"
  | "NO_VALID_TARGET";

export interface SkillCastResult {
  readonly success: boolean;
  readonly skillId: SkillId | null;
  readonly mpSpent: number;
  readonly hitCount: number;
  readonly totalDamage: number;
  readonly expGained: number;
  readonly reason?: SkillFailReason;
  readonly feedbackMessage: string;
}

export interface SkillHUDState {
  readonly mp: PlayerMPSnapshot;
  readonly slots: readonly SkillSlotSnapshot[];
  readonly activeBuff: ActiveBuffSnapshot | null;
  readonly lastSkillEvent: string | null;
  readonly feedbackMessage: string | null;
  readonly feedbackIsError: boolean;
  readonly feedbackTimestamp: number | null;
}

/**
 * Seam for future server-authoritative skill validation & execution via Colyseus.
 * Task 009 executes strictly client-side prototype logic.
 */
export interface ISkillExecutionAuthority {
  readonly mode: "client-prototype" | "server-authoritative";
  onSkillExecuted?(skillId: SkillId, mpSpent: number): void;
}
