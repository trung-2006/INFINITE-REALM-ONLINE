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
}

export interface DamageCalculationResult {
  readonly finalDamage: number;
  readonly rawDamage: number;
  readonly mitigated: number;
}

export interface CombatLogEvent {
  readonly id: number;
  readonly timestamp: number;
  readonly source: "player" | "enemy" | "system";
  readonly text: string;
  readonly damage?: number;
}

export interface CombatHUDState {
  readonly playerHealth: PlayerHealthSnapshot;
  readonly targetEnemy: EnemyTargetSnapshot | null;
  readonly attackCooldownRemaining: number;
  readonly attackCooldownTotal: number;
  readonly recentEvents: readonly CombatLogEvent[];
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
