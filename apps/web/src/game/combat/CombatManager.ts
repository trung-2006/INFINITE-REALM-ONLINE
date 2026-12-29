import type { Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type {
  CombatHUDState,
  CombatLogEvent,
  ICombatAuthority,
  PlayerAttackConfig,
  PlayerAttackOutcome,
} from "./Combat.types";
import type { CombatEffects } from "./CombatEffects";
import { ClientPrototypeCombatAuthority } from "./DamageCalculator";
import type { PlayerHealth } from "./PlayerHealth";

export const DEFAULT_PLAYER_ATTACK_CONFIG: PlayerAttackConfig = {
  baseDamage: 25,
  range: 2.9,
  cooldownSeconds: 0.55,
  minFacingDot: 0.25,
};

export interface CombatCallbacks {
  readonly onPlayerAttackAnim?: () => void;
  readonly onPlayerHurtAnim?: () => void;
  readonly onPlayerDeath?: () => void;
}

/**
 * Coordinates player normal attacks, enemy melee hits, cooldowns, range/facing/LOS checks,
 * target tracking, and combat feedback snapshots cleanly separated from React UI.
 */
export class CombatManager {
  private readonly enemyManager: EnemyManager;
  private readonly playerHealth: PlayerHealth;
  private readonly physics: GroundPhysics;
  private readonly effects?: CombatEffects;
  private readonly attackConfig: PlayerAttackConfig;
  private readonly authority: ICombatAuthority;
  private readonly callbacks: CombatCallbacks;

  private attackCooldownRemaining = 0;
  private lastEngagedEnemyId: string | null = null;
  private eventSeq = 0;
  private readonly recentEvents: CombatLogEvent[] = [];

  constructor(
    enemyManager: EnemyManager,
    playerHealth: PlayerHealth,
    physics: GroundPhysics,
    options: {
      readonly effects?: CombatEffects;
      readonly attackConfig?: PlayerAttackConfig;
      readonly authority?: ICombatAuthority;
      readonly callbacks?: CombatCallbacks;
    } = {},
  ) {
    this.enemyManager = enemyManager;
    this.playerHealth = playerHealth;
    this.physics = physics;
    this.effects = options.effects;
    this.attackConfig = options.attackConfig ?? DEFAULT_PLAYER_ATTACK_CONFIG;
    this.authority = options.authority ?? new ClientPrototypeCombatAuthority();
    this.callbacks = options.callbacks ?? {};
  }

  public getAttackCooldownRemaining(): number {
    return Math.max(0, this.attackCooldownRemaining);
  }

  public update(dt: number): void {
    if (this.attackCooldownRemaining > 0) {
      this.attackCooldownRemaining = Math.max(0, this.attackCooldownRemaining - dt);
    }
  }

  /**
   * Executes a player normal melee attack when valid:
   * - Rejects when player is DEAD, action-blocked (e.g. dialogue open), or on cooldown
   * - Checks melee range, player facing cone, and wall line-of-sight
   */
  public tryPlayerAttack(
    playerPos: Vector3,
    playerYaw: number,
    isActionBlocked: boolean,
  ): PlayerAttackOutcome {
    if (this.playerHealth.isDead()) {
      return {
        performed: false,
        hitCount: 0,
        totalDamage: 0,
        hitEnemyIds: [],
        killedEnemyIds: [],
        reason: "PLAYER_DEAD",
      };
    }

    if (isActionBlocked) {
      return {
        performed: false,
        hitCount: 0,
        totalDamage: 0,
        hitEnemyIds: [],
        killedEnemyIds: [],
        reason: "ACTION_BLOCKED",
      };
    }

    if (this.attackCooldownRemaining > 0) {
      return {
        performed: false,
        hitCount: 0,
        totalDamage: 0,
        hitEnemyIds: [],
        killedEnemyIds: [],
        reason: "COOLDOWN",
      };
    }

    this.attackCooldownRemaining = this.attackConfig.cooldownSeconds;
    this.callbacks.onPlayerAttackAnim?.();
    this.effects?.spawnPlayerSlash(playerPos, playerYaw);

    const forwardX = Math.sin(playerYaw);
    const forwardZ = Math.cos(playerYaw);

    const hitEnemyIds: string[] = [];
    const killedEnemyIds: string[] = [];
    let totalDamage = 0;

    for (const enemy of this.enemyManager.getAliveEnemies()) {
      const ePos = enemy.getPosition();
      const dx = ePos.x - playerPos.x;
      const dz = ePos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > this.attackConfig.range + enemy.config.colliderRadius) {
        continue;
      }

      // Direction check (front attack cone)
      if (dist > 1e-4) {
        const dot = (dx / dist) * forwardX + (dz / dist) * forwardZ;
        if (dot < this.attackConfig.minFacingDot) {
          continue;
        }
      }

      // Prevent damaging enemies through walls or buildings
      if (!this.physics.hasLineOfSightXZ(playerPos.x, playerPos.z, ePos.x, ePos.z)) {
        continue;
      }

      const calc = this.authority.resolveDamage({ baseDamage: this.attackConfig.baseDamage });
      const { applied, killed } = enemy.receiveDamage(calc.finalDamage);
      if (applied <= 0) {
        continue;
      }

      hitEnemyIds.push(enemy.getId());
      totalDamage += applied;
      this.lastEngagedEnemyId = enemy.getId();
      this.effects?.spawnHitBurst(ePos);

      this.pushEvent(
        "player",
        `Đánh trúng ${enemy.config.name}: -${applied} HP (${enemy.health.getCurrentHp()}/${enemy.health.maxHp})`,
        applied,
      );

      if (killed) {
        killedEnemyIds.push(enemy.getId());
        this.enemyManager.notifyEnemyKilled(enemy);
        this.effects?.spawnDeathBurst(ePos);
        this.pushEvent(
          "system",
          `${enemy.config.name} đã bị tiêu diệt! (Hồi sinh sau ${enemy.config.respawnSeconds}s)`,
        );
      }
    }

    return {
      performed: true,
      hitCount: hitEnemyIds.length,
      totalDamage,
      hitEnemyIds,
      killedEnemyIds,
      reason: hitEnemyIds.length > 0 ? "HIT" : "MISS",
    };
  }

  /**
   * Resolves a validated enemy attack strike onto the player.
   */
  public applyEnemyAttackOnPlayer(enemy: EnemyEntity, playerPos: Vector3): number {
    if (enemy.isDead() || enemy.isDisposed() || this.playerHealth.isDead()) {
      return 0;
    }

    const ePos = enemy.getPosition();
    const dist = Math.hypot(ePos.x - playerPos.x, ePos.z - playerPos.z);
    if (dist > enemy.config.attackRange * 1.45) {
      return 0;
    }

    if (!this.physics.hasLineOfSightXZ(ePos.x, ePos.z, playerPos.x, playerPos.z)) {
      return 0;
    }

    const calc = this.authority.resolveDamage({ baseDamage: enemy.config.damage });
    const applied = this.playerHealth.takeDamage(calc.finalDamage);
    if (applied <= 0) {
      return 0;
    }

    this.lastEngagedEnemyId = enemy.getId();
    this.effects?.spawnHitBurst(playerPos);
    this.pushEvent(
      "enemy",
      `${enemy.config.name} tấn công bạn: -${applied} HP (${this.playerHealth.getCurrentHp()}/${this.playerHealth.maxHp})`,
      applied,
    );

    if (this.playerHealth.isDead()) {
      this.pushEvent("system", "Bạn đã bị hạ gục (DEAD).");
      this.callbacks.onPlayerDeath?.();
    } else {
      this.callbacks.onPlayerHurtAnim?.();
    }

    return applied;
  }

  public notifyEnemyRespawned(enemy: EnemyEntity): void {
    this.effects?.spawnRespawnShimmer(enemy.getPosition());
    this.pushEvent("system", `${enemy.config.name} đã hồi sinh tại Emerald Outskirts.`);
  }

  public getHUDState(playerPos: Vector3): CombatHUDState {
    const targetEnemy = this.selectDisplayTarget(playerPos);
    return {
      playerHealth: this.playerHealth.getSnapshot(),
      targetEnemy: targetEnemy ? targetEnemy.toTargetSnapshot(playerPos) : null,
      attackCooldownRemaining: this.getAttackCooldownRemaining(),
      attackCooldownTotal: this.attackConfig.cooldownSeconds,
      recentEvents: [...this.recentEvents],
    };
  }

  private selectDisplayTarget(playerPos: Vector3): EnemyEntity | null {
    // 1. Prefer the last engaged enemy if still nearby (even briefly right after death so 0/100 HP is visible)
    if (this.lastEngagedEnemyId) {
      const engaged = this.enemyManager.getEnemyById(this.lastEngagedEnemyId);
      if (engaged && engaged.getDistanceXZ(playerPos.x, playerPos.z) <= 15) {
        return engaged;
      }
    }

    // 2. Otherwise select the closest alive enemy within 13m with clear LOS
    let best: EnemyEntity | null = null;
    let bestDist = 13.0;
    for (const enemy of this.enemyManager.getAliveEnemies()) {
      const dist = enemy.getDistanceXZ(playerPos.x, playerPos.z);
      if (dist <= bestDist) {
        const ePos = enemy.getPosition();
        if (this.physics.hasLineOfSightXZ(playerPos.x, playerPos.z, ePos.x, ePos.z)) {
          bestDist = dist;
          best = enemy;
        }
      }
    }
    return best;
  }

  private pushEvent(source: CombatLogEvent["source"], text: string, damage?: number): void {
    this.recentEvents.unshift({
      id: ++this.eventSeq,
      timestamp: Date.now(),
      source,
      text,
      damage,
    });
    if (this.recentEvents.length > 5) {
      this.recentEvents.length = 5;
    }
  }
}
