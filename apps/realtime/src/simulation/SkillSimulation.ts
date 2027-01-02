import crypto from "node:crypto";
import { PLAYER_RECOVERY_CONFIG } from "@infinite-realm/shared";
import {
  PROGRESSION_RULES,
  SIM_SKILL_BY_SLOT,
} from "../config/WorldSimulationConfig.js";
import type { GameplayEventBus } from "../events/GameplayEventBus.js";
import type { CombatValidator } from "../validation/CombatValidator.js";
import type { CombatSimulation } from "./CombatSimulation.js";
import type { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";
import type { SimEnemy, SimLootDrop, SimPlayer, SimProjectile } from "./SimEntities.js";

export interface SkillCastResult {
  readonly ok: boolean;
  readonly code?: string;
  readonly message?: string;
  readonly skillId?: string;
  readonly hits?: number;
}

/**
 * Authoritative Server Skill Simulation:
 * Validates unlock level, MP, cooldown, target, range, and LOS.
 * Executes Crescent Slash (cone), Arcane Bolt (server projectile with wall collision),
 * Whirlwind (4m AoE), and Battle Focus (+50% dmg buff for 8s, non-stacking).
 */
export class SkillSimulation {
  private readonly validator: CombatValidator;
  private readonly combat: CombatSimulation;
  private readonly eventBus: GameplayEventBus;

  constructor(validator: CombatValidator, combat: CombatSimulation, eventBus: GameplayEventBus) {
    this.validator = validator;
    this.combat = combat;
    this.eventBus = eventBus;
  }

  public tickPlayerResources(player: SimPlayer, dt: number, nowMs = Date.now()): void {
    if (player.attackCooldownRemaining > 0) {
      player.attackCooldownRemaining = Math.max(0, player.attackCooldownRemaining - dt);
    }
    for (const slot of [1, 2, 3, 4] as const) {
      if (player.skillCooldowns[slot] > 0) {
        player.skillCooldowns[slot] = Math.max(0, player.skillCooldowns[slot] - dt);
      }
    }
    if (player.battleFocusRemaining > 0) {
      player.battleFocusRemaining = Math.max(0, player.battleFocusRemaining - dt);
    }

    // Strictly disable HP and MP regeneration while DEAD (Task 020-D-PRE)
    if (player.isDead || player.hp <= 0) {
      player.isRegeneratingHp = false;
      player.hpRegenCarry = 0;
      return;
    }

    if (player.mp < player.finalStats.maxMp) {
      player.mp = Math.min(
        player.finalStats.maxMp,
        player.mp + PROGRESSION_RULES.mpRegenPerSecond * dt,
      );
      player.resourceRevision += 1;
    }

    // Out-of-Combat HP Regeneration: 2% Max HP / s after 8s with no damage taken OR dealt (dt-independent)
    const oocDelayMs = PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS * 1000;
    const elapsedSinceCombatMs =
      player.lastCombatAt > 0 ? Math.max(0, nowMs - player.lastCombatAt) : Number.POSITIVE_INFINITY;

    if (elapsedSinceCombatMs >= oocDelayMs && player.hp < player.finalStats.maxHp) {
      player.isRegeneratingHp = true;
      const healDelta =
        player.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND * dt;
      player.hpRegenCarry += healDelta;
      const wholeHeal = Math.floor(player.hpRegenCarry + 1e-9);
      if (wholeHeal >= 1) {
        player.hp = Math.min(player.finalStats.maxHp, player.hp + wholeHeal);
        player.hpRegenCarry = Math.max(0, player.hpRegenCarry - wholeHeal);
        player.resourceRevision += 1;
      }
      if (player.hp >= player.finalStats.maxHp) {
        player.hp = player.finalStats.maxHp;
        player.hpRegenCarry = 0;
        player.isRegeneratingHp = false;
      }
    } else {
      player.isRegeneratingHp = false;
      player.hpRegenCarry = 0;
    }
  }

  public executeSkill(input: {
    readonly player: SimPlayer;
    readonly slot: 1 | 2 | 3 | 4;
    readonly facingYaw: number;
    readonly targetEnemyId?: string;
    readonly enemies: Iterable<SimEnemy>;
    readonly projectiles: SimProjectile[];
    readonly physics: ServerPhysicsWorld;
    readonly lootDrops: Map<string, SimLootDrop>;
    readonly onEnemyDeath?: (enemy: SimEnemy, killer: SimPlayer) => void;
    readonly rng?: () => number;
  }): SkillCastResult {
    const canAct = this.validator.validatePlayerCanAct(input.player);
    if (!canAct.ok) return canAct;

    const skill = SIM_SKILL_BY_SLOT[input.slot];
    const valid = this.validator.validateSkillCast({
      playerLevel: input.player.level,
      playerMp: input.player.mp,
      skill,
      cooldownRemaining: input.player.skillCooldowns[input.slot],
    });
    if (!valid.ok) return valid;

    input.player.rotY = input.facingYaw;
    const dirX = Math.sin(input.facingYaw);
    const dirZ = Math.cos(input.facingYaw);
    const now = Date.now();

    if (skill.mode === "SELF_BUFF") {
      // Battle Focus: consumes MP, starts cooldown, sets buff duration (non-stacking)
      input.player.mp = Math.max(0, input.player.mp - skill.mpCost);
      input.player.resourceRevision += 1;
      input.player.skillCooldowns[input.slot] = skill.cooldownSeconds;
      input.player.battleFocusRemaining = skill.buffDurationSeconds ?? 8;

      this.eventBus.emit({
        type: "SKILL_CAST",
        eventId: `scast_${crypto.randomBytes(6).toString("hex")}`,
        dungeonInstanceId: input.player.dungeonInstanceId,
        payload: {
          eventId: `scast_${crypto.randomBytes(6).toString("hex")}`,
          casterId: input.player.sessionId,
          skillId: skill.id,
          slot: input.slot,
          originX: input.player.x,
          originY: input.player.y + 1.1,
          originZ: input.player.z,
          dirX,
          dirZ,
          timestamp: now,
        },
      });
      return { ok: true, skillId: skill.id, hits: 0 };
    }

    if (skill.mode === "SINGLE_PROJECTILE") {
      // Arcane Bolt: find valid target in range & LOS (or fire straight ahead in facing direction)
      let lockedTarget: SimEnemy | null = null;
      let bestDist = Infinity;
      let explicitFailure: string | null = null;

      for (const enemy of input.enemies) {
        if (enemy.dungeonInstanceId !== input.player.dungeonInstanceId) continue;
        if (enemy.aiState === "DEAD" || enemy.hp <= 0) continue;
        if (input.targetEnemyId && enemy.id !== input.targetEnemyId) continue;

        const check = this.validator.checkTargetHitValidity({
          attackerX: input.player.x,
          attackerZ: input.player.z,
          facingYaw: input.facingYaw,
          attackerDungeonId: input.player.dungeonInstanceId,
          target: {
            x: enemy.x,
            z: enemy.z,
            colliderRadius: enemy.spec.colliderRadius,
            isDead: false,
            dungeonInstanceId: enemy.dungeonInstanceId,
          },
          maxRange: skill.range,
          minFacingDot: skill.minFacingDot,
          physics: input.physics,
        });

        if (!check.valid) {
          if (input.targetEnemyId === enemy.id) explicitFailure = check.reason;
          continue;
        }
        if (check.distance < bestDist) {
          bestDist = check.distance;
          lockedTarget = enemy;
        }
      }

      if (!lockedTarget) {
        return {
          ok: false,
          code: explicitFailure ?? "NO_VALID_TARGET",
          message:
            explicitFailure === "LINE_OF_SIGHT_BLOCKED"
              ? "Arcane Bolt bị tường chắn tầm nhìn."
              : "Không tìm thấy mục tiêu hợp lệ trong tầm Arcane Bolt.",
        };
      }

      // Consume MP & start cooldown ONLY on validated cast!
      input.player.mp = Math.max(0, input.player.mp - skill.mpCost);
      input.player.resourceRevision += 1;
      input.player.skillCooldowns[input.slot] = skill.cooldownSeconds;

      const dx = lockedTarget.x - input.player.x;
      const dz = lockedTarget.z - input.player.z;
      const len = Math.max(0.001, Math.hypot(dx, dz));
      const pDirX = dx / len;
      const pDirZ = dz / len;

      input.projectiles.push({
        id: `proj_${crypto.randomBytes(6).toString("hex")}`,
        casterSessionId: input.player.sessionId,
        skillId: skill.id,
        dungeonInstanceId: input.player.dungeonInstanceId,
        x: input.player.x + pDirX * 0.6,
        y: input.player.y + 1.25,
        z: input.player.z + pDirZ * 0.6,
        dirX: pDirX,
        dirZ: pDirZ,
        speed: skill.projectileSpeed ?? 18.0,
        maxRange: skill.range,
        traveled: 0,
        damageMultiplier: skill.damageMultiplier,
        targetEnemyId: lockedTarget.id,
      });

      this.eventBus.emit({
        type: "SKILL_CAST",
        eventId: `scast_${crypto.randomBytes(6).toString("hex")}`,
        dungeonInstanceId: input.player.dungeonInstanceId,
        payload: {
          eventId: `scast_${crypto.randomBytes(6).toString("hex")}`,
          casterId: input.player.sessionId,
          skillId: skill.id,
          slot: input.slot,
          originX: input.player.x,
          originY: input.player.y + 1.25,
          originZ: input.player.z,
          dirX: pDirX,
          dirZ: pDirZ,
          targetX: lockedTarget.x,
          targetZ: lockedTarget.z,
          timestamp: now,
        },
      });
      return { ok: true, skillId: skill.id, hits: 0 };
    }

    // FRONT_CONE (Crescent Slash) or SELF_AOE (Whirlwind)
    const matchedTargets: SimEnemy[] = [];
    for (const enemy of input.enemies) {
      if (enemy.dungeonInstanceId !== input.player.dungeonInstanceId) continue;
      if (enemy.aiState === "DEAD" || enemy.hp <= 0) continue;

      const check = this.validator.checkTargetHitValidity({
        attackerX: input.player.x,
        attackerZ: input.player.z,
        facingYaw: input.facingYaw,
        attackerDungeonId: input.player.dungeonInstanceId,
        target: {
          x: enemy.x,
          z: enemy.z,
          colliderRadius: enemy.spec.colliderRadius,
          isDead: false,
          dungeonInstanceId: enemy.dungeonInstanceId,
        },
        maxRange: skill.range,
        minFacingDot: skill.mode === "FRONT_CONE" ? skill.minFacingDot : undefined,
        physics: input.physics,
      });
      if (check.valid) {
        matchedTargets.push(enemy);
      }
    }

    input.player.mp = Math.max(0, input.player.mp - skill.mpCost);
    input.player.resourceRevision += 1;
    input.player.skillCooldowns[input.slot] = skill.cooldownSeconds;

    for (const enemy of matchedTargets) {
      this.combat.applyPlayerDamageToEnemy({
        attacker: input.player,
        enemy,
        damageMultiplier: skill.damageMultiplier,
        skillId: skill.id,
        lootDrops: input.lootDrops,
        onEnemyDeath: input.onEnemyDeath,
        rng: input.rng,
      });
    }

    this.eventBus.emit({
      type: "SKILL_CAST",
      eventId: `scast_${crypto.randomBytes(6).toString("hex")}`,
      dungeonInstanceId: input.player.dungeonInstanceId,
      payload: {
        eventId: `scast_${crypto.randomBytes(6).toString("hex")}`,
        casterId: input.player.sessionId,
        skillId: skill.id,
        slot: input.slot,
        originX: input.player.x,
        originY: input.player.y + 1.1,
        originZ: input.player.z,
        dirX,
        dirZ,
        timestamp: now,
      },
    });

    return { ok: true, skillId: skill.id, hits: matchedTargets.length };
  }

  public stepProjectiles(input: {
    readonly projectiles: SimProjectile[];
    readonly players: Map<string, SimPlayer>;
    readonly enemies: Map<string, SimEnemy>;
    readonly getPhysics: (dungeonInstanceId: string) => ServerPhysicsWorld;
    readonly lootDrops: Map<string, SimLootDrop>;
    readonly onEnemyDeath?: (enemy: SimEnemy, killer: SimPlayer) => void;
    readonly dt: number;
  }): void {
    for (let i = input.projectiles.length - 1; i >= 0; i--) {
      const proj = input.projectiles[i]!;
      const caster = input.players.get(proj.casterSessionId);
      if (!caster || caster.isDead) {
        input.projectiles.splice(i, 1);
        continue;
      }

      const prevX = proj.x;
      const prevZ = proj.z;
      const stepDist = proj.speed * input.dt;
      proj.x += proj.dirX * stepDist;
      proj.z += proj.dirZ * stepDist;
      proj.traveled += stepDist;

      const physics = input.getPhysics(proj.dungeonInstanceId);
      // Wall collision destroys projectile cleanly — never deals damage through walls!
      if (!physics.hasLineOfSightXZ(prevX, prevZ, proj.x, proj.z)) {
        input.projectiles.splice(i, 1);
        continue;
      }

      let hitEnemy: SimEnemy | null = null;
      for (const enemy of input.enemies.values()) {
        if (enemy.dungeonInstanceId !== proj.dungeonInstanceId) continue;
        if (enemy.aiState === "DEAD" || enemy.hp <= 0) continue;
        const dist = Math.hypot(enemy.x - proj.x, enemy.z - proj.z);
        if (dist <= enemy.spec.colliderRadius + 0.55) {
          hitEnemy = enemy;
          break;
        }
      }

      if (hitEnemy) {
        this.combat.applyPlayerDamageToEnemy({
          attacker: caster,
          enemy: hitEnemy,
          damageMultiplier: proj.damageMultiplier,
          skillId: proj.skillId,
          lootDrops: input.lootDrops,
          onEnemyDeath: input.onEnemyDeath,
        });
        input.projectiles.splice(i, 1);
        continue;
      }

      if (proj.traveled >= proj.maxRange) {
        input.projectiles.splice(i, 1);
      }
    }
  }
}
