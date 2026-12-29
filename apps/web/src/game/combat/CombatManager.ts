import type { Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { EnemyTargetSnapshot } from "../enemy/types/Enemy.types";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { EquipmentManager } from "../equipment/EquipmentManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { ProgressionManager } from "../progression/ProgressionManager";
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
  readonly onPlayerLevelUp?: (newLevel: number, pointsGained: number) => void;
  readonly onEnemyKilled?: (enemy: EnemyEntity) => void;
}

/**
 * Coordinates player normal attacks, derived stats (STR/AGI/DEX), critical hits,
 * EXP kill rewards, enemy melee hits, cooldowns, range/facing/LOS checks, and HUD feedback.
 */
export class CombatManager {
  private readonly enemyManager: EnemyManager;
  private readonly playerHealth: PlayerHealth;
  private readonly physics: GroundPhysics;
  private readonly progression?: ProgressionManager;
  private readonly equipment?: EquipmentManager;
  private readonly effects?: CombatEffects;
  private readonly attackConfig: PlayerAttackConfig;
  private readonly authority: ICombatAuthority;
  private readonly callbacks: CombatCallbacks;

  private attackCooldownRemaining = 0;
  private damageBonusMultiplier = 1;
  private lastEngagedEnemyId: string | null = null;
  private eventSeq = 0;
  private readonly recentEvents: CombatLogEvent[] = [];
  private lastCriticalText: string | null = null;
  private lastCriticalTimestamp: number | null = null;

  constructor(
    enemyManager: EnemyManager,
    playerHealth: PlayerHealth,
    physics: GroundPhysics,
    options: {
      readonly progression?: ProgressionManager;
      readonly equipment?: EquipmentManager;
      readonly effects?: CombatEffects;
      readonly attackConfig?: PlayerAttackConfig;
      readonly authority?: ICombatAuthority;
      readonly callbacks?: CombatCallbacks;
    } = {},
  ) {
    this.enemyManager = enemyManager;
    this.playerHealth = playerHealth;
    this.physics = physics;
    this.progression = options.progression;
    this.equipment = options.equipment;
    this.effects = options.effects;
    this.attackConfig = options.attackConfig ?? DEFAULT_PLAYER_ATTACK_CONFIG;
    this.authority = options.authority ?? new ClientPrototypeCombatAuthority();
    this.callbacks = options.callbacks ?? {};
  }

  public getAttackCooldownRemaining(): number {
    return Math.max(0, this.attackCooldownRemaining);
  }

  public getCurrentCooldownTotal(): number {
    return this.getEffectiveStats().attackCooldown;
  }

  private getEffectiveStats(): {
    readonly attackDamage: number;
    readonly attackCooldown: number;
    readonly critChance: number;
    readonly critMultiplier: number;
    readonly defense: number;
  } {
    if (this.equipment) {
      const finalStats = this.equipment.getFinalStats();
      return {
        attackDamage: finalStats.attackDamage,
        attackCooldown: finalStats.attackCooldown,
        critChance: finalStats.critChance,
        critMultiplier: finalStats.critMultiplier,
        defense: finalStats.defense,
      };
    }
    const derived = this.progression?.getDerivedStats();
    return {
      attackDamage: derived ? derived.attackDamage : this.attackConfig.baseDamage,
      attackCooldown: derived ? derived.attackCooldown : this.attackConfig.cooldownSeconds,
      critChance: derived ? derived.critChance : 0,
      critMultiplier: derived ? derived.critMultiplier : 2,
      defense: 0,
    };
  }

  public setDamageBonusMultiplier(multiplier: number): void {
    this.damageBonusMultiplier = Math.max(0.1, multiplier);
  }

  public getDamageBonusMultiplier(): number {
    return this.damageBonusMultiplier;
  }

  public pushSystemEvent(text: string): void {
    this.pushEvent("system", text);
  }

  public clearTargetEnemy(): void {
    this.lastEngagedEnemyId = null;
  }

  public update(dt: number): void {
    if (this.attackCooldownRemaining > 0) {
      this.attackCooldownRemaining = Math.max(0, this.attackCooldownRemaining - dt);
    }
  }

  /**
   * Executes a player normal melee attack using live derived stats (STR, AGI, DEX):
   * - Rejects when player is DEAD, action-blocked (e.g. dialogue open), or on cooldown
   * - Checks melee range, player facing cone, and wall line-of-sight
   * - Supports x2 Critical Hits and awards EXP on kill (guaranteed single-claim per death)
   */
  public tryPlayerAttack(
    playerPos: Vector3,
    playerYaw: number,
    isActionBlocked: boolean,
    critRollOverride?: number,
  ): PlayerAttackOutcome {
    if (this.playerHealth.isDead()) {
      return {
        performed: false,
        hitCount: 0,
        totalDamage: 0,
        hadCritical: false,
        expGained: 0,
        levelsGained: 0,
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
        hadCritical: false,
        expGained: 0,
        levelsGained: 0,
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
        hadCritical: false,
        expGained: 0,
        levelsGained: 0,
        hitEnemyIds: [],
        killedEnemyIds: [],
        reason: "COOLDOWN",
      };
    }

    const stats = this.getEffectiveStats();
    const effectiveDamage = stats.attackDamage;
    const effectiveCooldown = stats.attackCooldown;
    const effectiveCritChance = stats.critChance;
    const effectiveCritMultiplier = stats.critMultiplier;

    this.attackCooldownRemaining = effectiveCooldown;
    this.callbacks.onPlayerAttackAnim?.();
    this.effects?.spawnPlayerSlash(playerPos, playerYaw);

    const forwardX = Math.sin(playerYaw);
    const forwardZ = Math.cos(playerYaw);

    const hitEnemyIds: string[] = [];
    const killedEnemyIds: string[] = [];
    let totalDamage = 0;
    let hadCritical = false;
    let totalExpGained = 0;
    let totalLevelsGained = 0;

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

      const calc = this.authority.resolveDamage({
        baseDamage: effectiveDamage,
        multiplier: this.damageBonusMultiplier,
        critChance: effectiveCritChance,
        critMultiplier: effectiveCritMultiplier,
        critRoll: critRollOverride,
      });
      const { applied, killed } = enemy.receiveDamage(calc.finalDamage);
      if (applied <= 0) {
        continue;
      }

      hitEnemyIds.push(enemy.getId());
      totalDamage += applied;
      if (calc.isCritical) {
        hadCritical = true;
        this.lastCriticalText = `CRITICAL HIT! -${applied} HP`;
        this.lastCriticalTimestamp = Date.now();
      }
      this.lastEngagedEnemyId = enemy.getId();
      this.effects?.spawnHitBurst(ePos, calc.isCritical);

      if (calc.isCritical) {
        this.pushEvent(
          "crit",
          `CRITICAL HIT! Đánh trúng ${enemy.config.name}: -${applied} HP (${enemy.health.getCurrentHp()}/${enemy.health.maxHp})`,
          applied,
          true,
        );
      } else {
        this.pushEvent(
          "player",
          `Đánh trúng ${enemy.config.name}: -${applied} HP (${enemy.health.getCurrentHp()}/${enemy.health.maxHp})`,
          applied,
          false,
        );
      }

      if (killed) {
        killedEnemyIds.push(enemy.getId());
        this.enemyManager.notifyEnemyKilled(enemy);
        this.callbacks.onEnemyKilled?.(enemy);
        this.effects?.spawnDeathBurst(ePos);
        this.pushEvent(
          "system",
          enemy.config.disableRespawn
            ? `${enemy.config.name} đã bị tiêu diệt!`
            : `${enemy.config.name} đã bị tiêu diệt! (Hồi sinh sau ${enemy.config.respawnSeconds}s)`,
        );

        // Award EXP exactly once per death via EnemyEntity.claimKillReward()
        const rewardExp = enemy.claimKillReward();
        if (rewardExp > 0 && this.progression) {
          const expResult = this.progression.grantExp(rewardExp, true);
          totalExpGained += expResult.expGained;
          totalLevelsGained += expResult.levelsGained;
          this.pushEvent("exp", `+${expResult.expGained} EXP từ ${enemy.config.name}`);

          if (expResult.levelsGained > 0) {
            this.effects?.spawnLevelUpBurst(playerPos);
            this.pushEvent(
              "levelup",
              `LÊN CẤP! Đạt Level ${expResult.newLevel} (+${expResult.attributePointsGained} điểm thuộc tính)`,
            );
            this.callbacks.onPlayerLevelUp?.(expResult.newLevel, expResult.attributePointsGained);
          }
        }
      }
    }

    return {
      performed: true,
      hitCount: hitEnemyIds.length,
      totalDamage,
      hadCritical,
      expGained: totalExpGained,
      levelsGained: totalLevelsGained,
      hitEnemyIds,
      killedEnemyIds,
      reason: hitEnemyIds.length > 0 ? "HIT" : "MISS",
    };
  }

  /**
   * Resolves a validated active skill hit on a single living enemy through the unified
   * combat authority (STR + DEX Crit x2 + Battle Focus bonus + claimKillReward EXP).
   */
  public applySkillHitOnEnemy(
    enemy: EnemyEntity,
    skillName: string,
    skillDamageMultiplier: number,
    playerPos: Vector3,
    critRollOverride?: number,
  ): {
    readonly applied: number;
    readonly isCritical: boolean;
    readonly killed: boolean;
    readonly expGained: number;
    readonly levelsGained: number;
  } {
    if (enemy.isDead() || enemy.isDisposed() || this.playerHealth.isDead()) {
      return { applied: 0, isCritical: false, killed: false, expGained: 0, levelsGained: 0 };
    }

    const stats = this.getEffectiveStats();
    const effectiveBaseDamage = stats.attackDamage;
    const effectiveCritChance = stats.critChance;
    const effectiveCritMultiplier = stats.critMultiplier;

    const calc = this.authority.resolveDamage({
      baseDamage: effectiveBaseDamage,
      multiplier: skillDamageMultiplier * this.damageBonusMultiplier,
      critChance: effectiveCritChance,
      critMultiplier: effectiveCritMultiplier,
      critRoll: critRollOverride,
    });

    const { applied, killed } = enemy.receiveDamage(calc.finalDamage);
    if (applied <= 0) {
      return { applied: 0, isCritical: false, killed: false, expGained: 0, levelsGained: 0 };
    }

    const ePos = enemy.getPosition();
    this.lastEngagedEnemyId = enemy.getId();
    this.effects?.spawnHitBurst(ePos, calc.isCritical);

    if (calc.isCritical) {
      this.lastCriticalText = `CRITICAL ${skillName}! -${applied} HP`;
      this.lastCriticalTimestamp = Date.now();
      this.pushEvent(
        "crit",
        `CRITICAL ${skillName}! Trúng ${enemy.config.name}: -${applied} HP (${enemy.health.getCurrentHp()}/${enemy.health.maxHp})`,
        applied,
        true,
      );
    } else {
      this.pushEvent(
        "player",
        `${skillName} trúng ${enemy.config.name}: -${applied} HP (${enemy.health.getCurrentHp()}/${enemy.health.maxHp})`,
        applied,
        false,
      );
    }

    let expGained = 0;
    let levelsGained = 0;
    if (killed) {
      this.enemyManager.notifyEnemyKilled(enemy);
      this.callbacks.onEnemyKilled?.(enemy);
      this.effects?.spawnDeathBurst(ePos);
      this.pushEvent(
        "system",
        enemy.config.disableRespawn
          ? `${enemy.config.name} đã bị tiêu diệt!`
          : `${enemy.config.name} đã bị tiêu diệt! (Hồi sinh sau ${enemy.config.respawnSeconds}s)`,
      );

      const rewardExp = enemy.claimKillReward();
      if (rewardExp > 0 && this.progression) {
        const expResult = this.progression.grantExp(rewardExp, true);
        expGained = expResult.expGained;
        levelsGained = expResult.levelsGained;
        this.pushEvent("exp", `+${expResult.expGained} EXP từ ${enemy.config.name}`);

        if (expResult.levelsGained > 0) {
          this.effects?.spawnLevelUpBurst(playerPos);
          this.pushEvent(
            "levelup",
            `LÊN CẤP! Đạt Level ${expResult.newLevel} (+${expResult.attributePointsGained} điểm thuộc tính)`,
          );
          this.callbacks.onPlayerLevelUp?.(expResult.newLevel, expResult.attributePointsGained);
        }
      }
    }

    return { applied, isCritical: calc.isCritical, killed, expGained, levelsGained };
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

    const playerDefense = this.getEffectiveStats().defense;
    const calc = this.authority.resolveDamage({
      baseDamage: enemy.config.damage,
      defense: playerDefense,
    });
    const applied = this.playerHealth.takeDamage(calc.finalDamage);
    if (applied <= 0) {
      return 0;
    }

    this.lastEngagedEnemyId = enemy.getId();
    this.effects?.spawnHitBurst(playerPos, false);
    this.pushEvent(
      "enemy",
      `${enemy.config.name} tấn công bạn: -${applied} HP (${this.playerHealth.getCurrentHp()}/${this.playerHealth.getMaxHp()})`,
      applied,
      false,
    );

    if (this.playerHealth.isDead()) {
      this.pushEvent("system", "Bạn đã bị hạ gục (DEAD).");
      this.callbacks.onPlayerDeath?.();
    } else {
      this.callbacks.onPlayerHurtAnim?.();
    }

    return applied;
  }

  /**
   * Resolves a validated Boss melee or telegraphed skill strike onto the player
   * through the unified combat authority (respecting Defense & triggering player death).
   */
  public applyBossAttackOnPlayer(
    bossId: string,
    bossName: string,
    baseDamage: number,
    playerPos: Vector3,
    skillLabel?: string,
  ): number {
    if (this.playerHealth.isDead() || baseDamage <= 0) {
      return 0;
    }

    const playerDefense = this.getEffectiveStats().defense;
    const calc = this.authority.resolveDamage({
      baseDamage,
      defense: playerDefense,
    });
    const applied = this.playerHealth.takeDamage(calc.finalDamage);
    if (applied <= 0) {
      return 0;
    }

    this.lastEngagedEnemyId = bossId;
    this.effects?.spawnHitBurst(playerPos, Boolean(skillLabel));
    const attackSource = skillLabel ? `${bossName} [${skillLabel}]` : bossName;
    this.pushEvent(
      "enemy",
      `${attackSource} đánh trúng bạn: -${applied} HP (${this.playerHealth.getCurrentHp()}/${this.playerHealth.getMaxHp()})`,
      applied,
      false,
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

  public recordServerCritical(damage: number): void {
    this.lastCriticalText = `CRITICAL HIT! -${damage} HP`;
    this.lastCriticalTimestamp = Date.now();
  }

  public getHUDState(
    playerPos: Vector3,
    targetOverride?: EnemyTargetSnapshot | null,
  ): CombatHUDState {
    const targetEnemy =
      targetOverride !== undefined
        ? targetOverride
        : (() => {
            const local = this.selectDisplayTarget(playerPos);
            return local ? local.toTargetSnapshot(playerPos) : null;
          })();
    const critStillFresh =
      this.lastCriticalTimestamp !== null && Date.now() - this.lastCriticalTimestamp < 1600;

    return {
      playerHealth: this.playerHealth.getSnapshot(),
      targetEnemy,
      attackCooldownRemaining: this.getAttackCooldownRemaining(),
      attackCooldownTotal: this.getCurrentCooldownTotal(),
      recentEvents: [...this.recentEvents],
      lastCriticalText: critStillFresh ? this.lastCriticalText : null,
      lastCriticalTimestamp: critStillFresh ? this.lastCriticalTimestamp : null,
    };
  }

  private selectDisplayTarget(playerPos: Vector3): EnemyEntity | null {
    if (this.lastEngagedEnemyId) {
      const engaged = this.enemyManager.getEnemyById(this.lastEngagedEnemyId);
      if (engaged && engaged.getDistanceXZ(playerPos.x, playerPos.z) <= 15) {
        return engaged;
      }
    }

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

  private pushEvent(
    source: CombatLogEvent["source"],
    text: string,
    damage?: number,
    isCritical?: boolean,
  ): void {
    this.recentEvents.unshift({
      id: ++this.eventSeq,
      timestamp: Date.now(),
      source,
      text,
      damage,
      isCritical,
    });
    if (this.recentEvents.length > 6) {
      this.recentEvents.length = 6;
    }
  }
}
