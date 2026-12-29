import { Scene, Vector3 } from "@babylonjs/core";
import type { CombatManager } from "../combat/CombatManager";
import type { PlayerHealth } from "../combat/PlayerHealth";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { ProgressionManager } from "../progression/ProgressionManager";
import { getSkillBySlot, SKILL_BY_ID, SKILL_CONFIGS } from "./config/SkillConfig";
import { SkillCooldownManager } from "./SkillCooldownManager";
import { SkillEffectFactory } from "./SkillEffectFactory";
import { SkillProjectile } from "./SkillProjectile";
import { SkillResource } from "./SkillResource";
import {
  findArcaneBoltTarget,
  findCrescentSlashTargets,
  findWhirlwindTargets,
} from "./SkillTargeting";
import type {
  ActiveBuffSnapshot,
  ISkillExecutionAuthority,
  SkillCastResult,
  SkillConfig,
  SkillFailReason,
  SkillHUDState,
  SkillId,
  SkillSlotNumber,
  SkillSlotSnapshot,
} from "./types/Skill.types";

export interface SkillManagerOptions {
  readonly authority?: ISkillExecutionAuthority;
  readonly onPlayerCastAnim?: () => void;
}

/**
 * Coordinates Active Skill validation, MP resource, cooldowns, targeting,
 * projectiles, non-stacking Battle Focus buff, VFX lifecycle, and HUD snapshots.
 */
export class SkillManager {
  public readonly mp: SkillResource;
  public readonly cooldowns: SkillCooldownManager;
  public readonly effects: SkillEffectFactory;
  private readonly enemyManager: EnemyManager;
  private readonly combatManager: CombatManager;
  private readonly progressionManager: ProgressionManager;
  private readonly playerHealth: PlayerHealth;
  private readonly physics: GroundPhysics;
  private readonly authority: ISkillExecutionAuthority;
  private readonly onPlayerCastAnim?: () => void;

  private readonly projectiles: SkillProjectile[] = [];
  private focusBuffRemaining = 0;
  private focusBuffTotal = 8;
  private focusDamageBonus = 0.5;
  private lastSkillEvent: string | null = null;
  private feedbackMessage: string | null = null;
  private feedbackIsError = false;
  private feedbackTimestamp: number | null = null;
  private disposed = false;

  constructor(
    scene: Scene,
    enemyManager: EnemyManager,
    combatManager: CombatManager,
    progressionManager: ProgressionManager,
    playerHealth: PlayerHealth,
    physics: GroundPhysics,
    options: SkillManagerOptions = {},
  ) {
    this.enemyManager = enemyManager;
    this.combatManager = combatManager;
    this.progressionManager = progressionManager;
    this.playerHealth = playerHealth;
    this.physics = physics;
    this.authority = options.authority ?? { mode: "client-prototype" };
    this.onPlayerCastAnim = options.onPlayerCastAnim;

    this.mp = new SkillResource();
    this.cooldowns = new SkillCooldownManager();
    this.effects = new SkillEffectFactory(scene);
  }

  public getActiveDamageMultiplier(): number {
    return this.focusBuffRemaining > 0 ? 1 + this.focusDamageBonus : 1;
  }

  public getActiveProjectileCount(): number {
    return this.projectiles.length;
  }

  public tryUseSkillBySlot(
    slot: SkillSlotNumber,
    playerPos: Vector3,
    playerYaw: number,
    isActionBlocked: boolean,
    critRollOverride?: number,
  ): SkillCastResult {
    const skill = getSkillBySlot(slot);
    if (!skill) {
      return this.fail(null, "SKILL_NOT_FOUND", "Kỹ năng không tồn tại.");
    }
    return this.tryUseSkill(skill.id, playerPos, playerYaw, isActionBlocked, critRollOverride);
  }

  public tryUseSkill(
    skillId: SkillId,
    playerPos: Vector3,
    playerYaw: number,
    isActionBlocked: boolean,
    critRollOverride?: number,
  ): SkillCastResult {
    const skill = SKILL_BY_ID[skillId];
    if (!skill || this.disposed) {
      return this.fail(skillId, "SKILL_NOT_FOUND", "Kỹ năng không tồn tại.");
    }

    // 1. Alive check
    if (this.playerHealth.isDead()) {
      return this.fail(skill.id, "PLAYER_DEAD", "Không thể dùng kỹ năng khi nhân vật đã DEAD.");
    }

    // 2–3. Dialogue / action lock check
    if (isActionBlocked) {
      return this.fail(skill.id, "ACTION_BLOCKED", "Không thể dùng kỹ năng lúc này.");
    }

    // 4. Level unlock check
    const playerLevel = this.progressionManager.getSnapshot().level;
    if (playerLevel < skill.unlockLevel) {
      return this.fail(
        skill.id,
        "LOCKED_LEVEL",
        `${skill.name} mở khóa ở Level ${skill.unlockLevel} (hiện tại Lv.${playerLevel}).`,
      );
    }

    // 5. Cooldown check
    if (this.cooldowns.isOnCooldown(skill.id)) {
      const rem = this.cooldowns.getRemaining(skill.id).toFixed(1);
      return this.fail(skill.id, "ON_COOLDOWN", `${skill.name} đang hồi chiêu (${rem}s).`);
    }

    // 6. MP check
    if (!this.mp.hasEnough(skill.mpCost)) {
      return this.fail(
        skill.id,
        "INSUFFICIENT_MP",
        `Không đủ MP cho ${skill.name} (cần ${skill.mpCost} MP).`,
      );
    }

    // 7–10. Target, range, LOS, alive validation BEFORE consuming MP or starting cooldown
    const aliveEnemies = this.enemyManager.getAliveEnemies();

    if (skill.targetingMode === "FRONT_CONE") {
      const targets = findCrescentSlashTargets(
        playerPos,
        playerYaw,
        skill.range,
        skill.minFacingDot ?? 0.25,
        aliveEnemies,
        this.physics,
      );
      if (targets.length === 0) {
        return this.fail(
          skill.id,
          "NO_VALID_TARGET",
          `Không có quái vật hợp lệ trong tầm ${skill.name} (${skill.range}m).`,
        );
      }

      // Confirmed valid -> spend MP & start cooldown
      this.commitExecution(skill);
      this.onPlayerCastAnim?.();
      this.effects.spawnCrescentSlash(playerPos, playerYaw, skill.range);

      let totalDamage = 0;
      let totalExp = 0;
      let hitCount = 0;
      for (const enemy of targets) {
        const hit = this.combatManager.applySkillHitOnEnemy(
          enemy,
          skill.name,
          skill.damageMultiplier,
          playerPos,
          critRollOverride,
        );
        if (hit.applied > 0) {
          hitCount++;
          totalDamage += hit.applied;
          totalExp += hit.expGained;
        }
      }

      const msg = `${skill.name} trúng ${hitCount} mục tiêu (-${totalDamage} HP)`;
      this.recordSuccess(msg);
      return {
        success: true,
        skillId: skill.id,
        mpSpent: skill.mpCost,
        hitCount,
        totalDamage,
        expGained: totalExp,
        feedbackMessage: msg,
      };
    }

    if (skill.targetingMode === "SINGLE_PROJECTILE") {
      const target = findArcaneBoltTarget(
        playerPos,
        playerYaw,
        skill.range,
        skill.minFacingDot ?? 0.35,
        aliveEnemies,
        this.physics,
      );
      if (!target) {
        return this.fail(
          skill.id,
          "NO_VALID_TARGET",
          `Không có mục tiêu hợp lệ trong tầm ${skill.name} (${skill.range}m).`,
        );
      }

      this.commitExecution(skill);
      this.onPlayerCastAnim?.();

      const origin = new Vector3(
        playerPos.x + Math.sin(playerYaw) * 0.65,
        playerPos.y + 1.15,
        playerPos.z + Math.cos(playerYaw) * 0.65,
      );
      const tPos = target.getPosition();
      const dir = new Vector3(tPos.x - origin.x, 0, tPos.z - origin.z);
      if (dir.lengthSquared() < 1e-6) {
        dir.set(Math.sin(playerYaw), 0, Math.cos(playerYaw));
      }
      const mesh = this.effects.createArcaneBoltMesh(origin);
      this.projectiles.push(
        new SkillProjectile({
          skillName: skill.name,
          damageMultiplier: skill.damageMultiplier,
          origin,
          direction: dir,
          speed: skill.projectileSpeed ?? 18,
          maxRange: skill.range,
          mesh,
          targetEnemy: target,
        }),
      );

      const msg = `Bắn ${skill.name} về phía ${target.config.name}!`;
      this.recordSuccess(msg);
      return {
        success: true,
        skillId: skill.id,
        mpSpent: skill.mpCost,
        hitCount: 0,
        totalDamage: 0,
        expGained: 0,
        feedbackMessage: msg,
      };
    }

    if (skill.targetingMode === "SELF_AOE") {
      const targets = findWhirlwindTargets(playerPos, skill.range, aliveEnemies, this.physics);
      if (targets.length === 0) {
        return this.fail(
          skill.id,
          "NO_VALID_TARGET",
          `Không có quái vật hợp lệ trong bán kính ${skill.name} (${skill.range}m).`,
        );
      }

      this.commitExecution(skill);
      this.onPlayerCastAnim?.();
      this.effects.spawnWhirlwind(playerPos, skill.range);

      let totalDamage = 0;
      let totalExp = 0;
      let hitCount = 0;
      for (const enemy of targets) {
        const hit = this.combatManager.applySkillHitOnEnemy(
          enemy,
          skill.name,
          skill.damageMultiplier,
          playerPos,
          critRollOverride,
        );
        if (hit.applied > 0) {
          hitCount++;
          totalDamage += hit.applied;
          totalExp += hit.expGained;
        }
      }

      const msg = `${skill.name} quét trúng ${hitCount} mục tiêu (-${totalDamage} HP)`;
      this.recordSuccess(msg);
      return {
        success: true,
        skillId: skill.id,
        mpSpent: skill.mpCost,
        hitCount,
        totalDamage,
        expGained: totalExp,
        feedbackMessage: msg,
      };
    }

    // SELF_BUFF (Battle Focus — requires no enemy target, never stacks!)
    this.commitExecution(skill);
    this.focusBuffTotal = skill.buffDurationSeconds ?? 8;
    this.focusBuffRemaining = this.focusBuffTotal; // refreshes duration; bonus stays strictly +50% (no stack)
    this.focusDamageBonus = skill.buffDamageBonus ?? 0.5;
    this.combatManager.setDamageBonusMultiplier(this.getActiveDamageMultiplier());
    this.effects.setBattleFocusAura(true, playerPos);

    const msg = `${skill.name} kích hoạt! +50% sát thương trong ${this.focusBuffTotal}s`;
    this.recordSuccess(msg);
    this.combatManager.pushSystemEvent(msg);
    return {
      success: true,
      skillId: skill.id,
      mpSpent: skill.mpCost,
      hitCount: 0,
      totalDamage: 0,
      expGained: 0,
      feedbackMessage: msg,
    };
  }

  public update(dt: number, playerPos: Vector3, critRollOverride?: number): boolean {
    if (this.disposed || dt <= 0) {
      return false;
    }

    let combatDirty = false;
    const isDead = this.playerHealth.isDead();

    // 1. Single MP regen tick per frame (halted when player is DEAD)
    this.mp.regenerate(dt, isDead);

    // 2. Cooldowns
    this.cooldowns.update(dt);

    // 3. Battle Focus buff timer (clears cleanly on expiry or player death)
    if (this.focusBuffRemaining > 0) {
      if (isDead) {
        this.focusBuffRemaining = 0;
      } else {
        this.focusBuffRemaining = Math.max(0, this.focusBuffRemaining - dt);
      }

      if (this.focusBuffRemaining <= 0) {
        this.combatManager.setDamageBonusMultiplier(1);
        this.effects.setBattleFocusAura(false, playerPos);
        combatDirty = true;
      } else {
        this.combatManager.setDamageBonusMultiplier(this.getActiveDamageMultiplier());
      }
    }

    // 4. Advance active projectiles (Arcane Bolt)
    const aliveEnemies = this.enemyManager.getAliveEnemies();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i]!;
      const stepRes = proj.update(dt, aliveEnemies, this.physics);
      if (stepRes.expired) {
        this.projectiles.splice(i, 1);
        if (stepRes.hitEnemy) {
          this.effects.spawnArcaneBoltImpact(stepRes.impactPosition);
          this.combatManager.applySkillHitOnEnemy(
            stepRes.hitEnemy,
            proj.skillName,
            proj.damageMultiplier,
            playerPos,
            critRollOverride,
          );
          combatDirty = true;
        } else if (stepRes.hitWall) {
          this.effects.spawnArcaneBoltImpact(stepRes.impactPosition);
        }
      }
    }

    // 5. Update & auto-dispose VFX
    this.effects.update(dt, playerPos);

    return combatDirty;
  }

  public getHUDState(): SkillHUDState {
    const playerLevel = this.progressionManager.getSnapshot().level;
    const currentMp = this.mp.getCurrentMp();

    const slots: SkillSlotSnapshot[] = SKILL_CONFIGS.map((skill) => {
      const cdRem = this.cooldowns.getRemaining(skill.id);
      const isBuffActive = skill.id === "skill_battle_focus" && this.focusBuffRemaining > 0;
      return {
        id: skill.id,
        slot: skill.slot,
        keyLabel: skill.keyLabel,
        name: skill.name,
        shortName: skill.shortName,
        icon: skill.icon,
        accentColor: skill.accentColor,
        unlockLevel: skill.unlockLevel,
        isUnlocked: playerLevel >= skill.unlockLevel,
        mpCost: skill.mpCost,
        hasEnoughMp: currentMp >= skill.mpCost - 1e-6,
        cooldownRemaining: +cdRem.toFixed(1),
        cooldownTotal: skill.cooldownSeconds,
        isOnCooldown: cdRem > 1e-4,
        isBuffActive,
        buffRemaining: isBuffActive ? +this.focusBuffRemaining.toFixed(1) : 0,
      };
    });

    const activeBuff: ActiveBuffSnapshot | null =
      this.focusBuffRemaining > 0
        ? {
            skillId: "skill_battle_focus",
            name: "Battle Focus",
            damageBonusPercent: Math.round(this.focusDamageBonus * 100),
            remainingSeconds: +this.focusBuffRemaining.toFixed(1),
            totalDurationSeconds: this.focusBuffTotal,
          }
        : null;

    const feedbackFresh =
      this.feedbackTimestamp !== null && Date.now() - this.feedbackTimestamp < 2600;

    return {
      mp: this.mp.getSnapshot(),
      slots,
      activeBuff,
      lastSkillEvent: this.lastSkillEvent,
      feedbackMessage: feedbackFresh ? this.feedbackMessage : null,
      feedbackIsError: feedbackFresh ? this.feedbackIsError : false,
      feedbackTimestamp: feedbackFresh ? this.feedbackTimestamp : null,
    };
  }

  public clearTransientEffects(): void {
    for (const proj of this.projectiles) {
      proj.dispose();
    }
    this.projectiles.length = 0;
    this.effects.clearTransientEffects();
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const proj of this.projectiles) {
      proj.dispose();
    }
    this.projectiles.length = 0;
    this.focusBuffRemaining = 0;
    this.cooldowns.clear();
    this.effects.dispose();
  }

  private commitExecution(skill: SkillConfig): void {
    this.mp.consume(skill.mpCost);
    this.cooldowns.startCooldown(skill.id, skill.cooldownSeconds);
    this.authority.onSkillExecuted?.(skill.id, skill.mpCost);
  }

  private recordSuccess(message: string): void {
    this.lastSkillEvent = message;
    this.feedbackMessage = message;
    this.feedbackIsError = false;
    this.feedbackTimestamp = Date.now();
  }

  private fail(skillId: SkillId | null, reason: SkillFailReason, message: string): SkillCastResult {
    this.feedbackMessage = message;
    this.feedbackIsError = true;
    this.feedbackTimestamp = Date.now();
    return {
      success: false,
      skillId,
      mpSpent: 0,
      hitCount: 0,
      totalDamage: 0,
      expGained: 0,
      reason,
      feedbackMessage: message,
    };
  }
}
