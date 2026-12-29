import type { EnemyTargetSnapshot } from "../enemy/types/Enemy.types";

export type PlayerLifeState = "ALIVE" | "DEAD";

export interface PlayerHealthSnapshot {
  readonly currentHp: number;
  readonly maxHp: number;
  readonly isDead: boolean;
  readonly lifeState: PlayerLifeState;
}

export interface DamageCalculationInput {
  readonly baseDamage: number;
  readonly defense?: number;
  readonly multiplier?: number;
  /** Critical hit probability in [0, 0.5]. */
  readonly critChance?: number;
  /** Critical hit damage multiplier (default 2x). */
  readonly critMultiplier?: number;
  /** Optional deterministic roll in [0, 1) for testing. */
  readonly critRoll?: number;
}

export interface DamageCalculationResult {
  readonly finalDamage: number;
  readonly rawDamage: number;
  readonly mitigated: number;
  readonly isCritical: boolean;
}

export interface CombatLogEvent {
  readonly id: number;
  readonly timestamp: number;
  readonly source: "player" | "crit" | "enemy" | "exp" | "levelup" | "system";
  readonly text: string;
  readonly damage?: number;
  readonly isCritical?: boolean;
}

export interface CombatHUDState {
  readonly playerHealth: PlayerHealthSnapshot;
  readonly targetEnemy: EnemyTargetSnapshot | null;
  readonly attackCooldownRemaining: number;
  readonly attackCooldownTotal: number;
  readonly recentEvents: readonly CombatLogEvent[];
  readonly lastCriticalText: string | null;
  readonly lastCriticalTimestamp: number | null;
}

export interface PlayerAttackConfig {
  readonly baseDamage: number;
  readonly range: number;
  readonly cooldownSeconds: number;
  /** Minimum cos(angle) between player forward vector and direction to enemy (0.25 ≈ 75° cone). */
  readonly minFacingDot: number;
}

export interface PlayerAttackOutcome {
  readonly performed: boolean;
  readonly hitCount: number;
  readonly totalDamage: number;
  readonly hadCritical: boolean;
  readonly expGained: number;
  readonly levelsGained: number;
  readonly hitEnemyIds: readonly string[];
  readonly killedEnemyIds: readonly string[];
  readonly reason?: "COOLDOWN" | "ACTION_BLOCKED" | "PLAYER_DEAD" | "MISS" | "HIT";
}

/**
 * Abstraction seam allowing combat resolution to transition from client-side prototype
 * to server-authoritative Colyseus validation in a future task without changing UI or controllers.
 */
export interface ICombatAuthority {
  readonly mode: "client-prototype" | "server-authoritative";
  resolveDamage(input: DamageCalculationInput): DamageCalculationResult;
}
