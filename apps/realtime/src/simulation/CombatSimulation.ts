import crypto from "node:crypto";
import {
  computeHellModeExpReward,
  computeLevelGapCombatModifier,
  PLAYER_RECOVERY_CONFIG,
} from "@infinite-realm/shared";
import {
  applySimExpGain,
  calculateAuthoritativeDamage,
  PROGRESSION_RULES,
  SIM_ITEM_STACK_RULES,
  SIM_LOOT_TABLE,
} from "../config/WorldSimulationConfig.js";
import { REALTIME_ENV } from "../config/env.js";
import type { GameplayEventBus } from "../events/GameplayEventBus.js";
import type { CombatValidator } from "../validation/CombatValidator.js";
import type { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";
import type { SimEnemy, SimLootDrop, SimPlayer } from "./SimEntities.js";

export interface AttackAttemptResult {
  readonly ok: boolean;
  readonly code?: string;
  readonly message?: string;
  readonly hitEnemyId?: string;
  readonly damage?: number;
  readonly isCritical?: boolean;
  readonly killed?: boolean;
}

/**
 * Authoritative Server Combat Simulation:
 * Validates alive status, cooldown, range, facing arc, line-of-sight against walls,
 * calculates damage strictly from server-held BaseStats + Equipment + Buff + Crit - EnemyDefense,
 * and emits exactly one unique ENEMY_KILLED event + server-rolled loot per death cycle.
 */
export interface PlayerDeathDungeonOutcome {
  readonly dungeonFailed: boolean;
  readonly dbInstanceId?: string;
  readonly simulationInstanceId?: string;
  readonly instanceClosed?: boolean;
  readonly partyId?: string | null;
}

export class CombatSimulation {
  private readonly validator: CombatValidator;
  private readonly eventBus: GameplayEventBus;
  private onPlayerDeathHandler: ((player: SimPlayer) => PlayerDeathDungeonOutcome) | null = null;

  constructor(validator: CombatValidator, eventBus: GameplayEventBus) {
    this.validator = validator;
    this.eventBus = eventBus;
  }

  public setOnPlayerDeath(handler: (player: SimPlayer) => PlayerDeathDungeonOutcome): void {
    this.onPlayerDeathHandler = handler;
  }

  public executeNormalAttack(input: {
    readonly player: SimPlayer;
    readonly facingYaw: number;
    readonly targetEnemyId?: string;
    readonly enemies: Iterable<SimEnemy>;
    readonly physics: ServerPhysicsWorld;
    readonly lootDrops: Map<string, SimLootDrop>;
    readonly onEnemyDeath?: (enemy: SimEnemy, killer: SimPlayer) => void;
    readonly rng?: () => number;
  }): AttackAttemptResult {
    const canAct = this.validator.validatePlayerCanAct(input.player);
    if (!canAct.ok) return canAct;

    const cdCheck = this.validator.validateAttackCooldown(input.player.attackCooldownRemaining);
    if (!cdCheck.ok) return cdCheck;

    input.player.rotY = input.facingYaw;

    // Pick best valid target (prefer explicitly requested target if valid, else nearest valid in arc & range & LOS)
    let chosen: SimEnemy | null = null;
    let bestDist = Infinity;
    let lastRejectReason = "NO_TARGET_IN_RANGE";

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
        maxRange: PROGRESSION_RULES.normalAttackRange,
        minFacingDot: PROGRESSION_RULES.normalAttackMinFacingDot,
        physics: input.physics,
      });

      if (!check.valid) {
        if (input.targetEnemyId === enemy.id || lastRejectReason === "NO_TARGET_IN_RANGE") {
          lastRejectReason = check.reason;
        }
        continue;
      }

      if (check.distance < bestDist) {
        bestDist = check.distance;
        chosen = enemy;
      }
    }

    // Start cooldown even on whiff if no explicit target blocked? Better: reject cleanly on explicit LOS/Range violation
    // while still imposing cooldown on actual swing to prevent spam-probing!
    input.player.attackCooldownRemaining = input.player.finalStats.attackCooldown;

    if (!chosen) {
      return {
        ok: false,
        code: lastRejectReason,
        message:
          lastRejectReason === "LINE_OF_SIGHT_BLOCKED"
            ? "Mục tiêu bị tường chắn tầm nhìn."
            : lastRejectReason === "OUT_OF_RANGE"
              ? "Mục tiêu nằm ngoài tầm đánh."
              : "Không có mục tiêu hợp lệ trong tầm đánh.",
      };
    }

    const hit = this.applyPlayerDamageToEnemy({
      attacker: input.player,
      enemy: chosen,
      damageMultiplier: 1.0,
      lootDrops: input.lootDrops,
      onEnemyDeath: input.onEnemyDeath,
      rng: input.rng,
    });

    return {
      ok: true,
      hitEnemyId: chosen.id,
      damage: hit.damage,
      isCritical: hit.isCritical,
      killed: hit.killed,
    };
  }

  public applyPlayerDamageToEnemy(input: {
    readonly attacker: SimPlayer;
    readonly enemy: SimEnemy;
    readonly damageMultiplier: number;
    readonly skillId?: string;
    readonly lootDrops: Map<string, SimLootDrop>;
    readonly onEnemyDeath?: (enemy: SimEnemy, killer: SimPlayer) => void;
    readonly rng?: () => number;
  }): { readonly damage: number; readonly isCritical: boolean; readonly killed: boolean } {
    if (input.enemy.aiState === "DEAD" || input.enemy.hp <= 0) {
      return { damage: 0, isCritical: false, killed: false };
    }

    const buffMult = input.attacker.battleFocusRemaining > 0 ? 1.5 : 1.0;
    const raidMult = input.attacker.effectiveStatMultiplier ?? 1.0;
    const enemyLevel = input.enemy.spec.level ?? 1;
    const levelGapMult = computeLevelGapCombatModifier(input.attacker.level, enemyLevel).outgoingDamageMult;
    const counterMult =
      input.enemy.vulnerableRemaining && input.enemy.vulnerableRemaining > 0 ? 1.25 : 1.0;
    const guardMult = input.enemy.activeSkillId === "guardian_brace" ? 0.5 : 1.0;
    const calc = calculateAuthoritativeDamage({
      baseDamage: input.attacker.finalStats.attackDamage * raidMult,
      multiplier: input.damageMultiplier * buffMult * levelGapMult * counterMult * guardMult,
      defense: input.enemy.spec.defense,
      critChance: input.attacker.finalStats.critChance * raidMult,
      critMultiplier: input.attacker.finalStats.critMultiplier,
      rng: input.rng,
    });

    input.enemy.hp = Math.max(0, input.enemy.hp - calc.finalDamage);
    input.enemy.targetSessionId = input.attacker.sessionId;
    const now = Date.now();
    // Dealing damage resets out-of-combat HP regeneration timer (Task 020-D-PRE)
    input.attacker.lastCombatAt = now;
    input.attacker.isRegeneratingHp = false;
    input.attacker.hpRegenCarry = 0;

    this.eventBus.emit({
      type: "COMBAT_HIT",
      eventId: `hit_${crypto.randomBytes(6).toString("hex")}`,
      dungeonInstanceId: input.enemy.dungeonInstanceId,
      payload: {
        eventId: `hit_${crypto.randomBytes(6).toString("hex")}`,
        attackerId: input.attacker.sessionId,
        attackerType: "PLAYER",
        targetId: input.enemy.id,
        targetType: "ENEMY",
        damage: calc.finalDamage,
        isCritical: calc.isCritical,
        remainingHp: input.enemy.hp,
        maxHp: input.enemy.maxHp,
        skillId: input.skillId,
        x: input.enemy.x,
        y: input.enemy.y + 1.2,
        z: input.enemy.z,
        timestamp: now,
      },
    });

    if (input.enemy.hp <= 0) {
      // Atomic single-death transition: guards against double kill / double EXP / double Loot
      input.enemy.aiState = "DEAD";
      input.enemy.deathCycle += 1;
      input.enemy.respawnTimer = input.enemy.spec.respawnSeconds;
      input.enemy.targetSessionId = null;
      input.enemy.activeSkillId = "";

      const killEventId = `kill_${input.enemy.id}_${input.enemy.deathCycle}_${crypto.randomBytes(4).toString("hex")}`;

      // Update live simulation progression immediately (DB persistence runs async & idempotently)
      const scaledExpReward = computeHellModeExpReward(
        input.enemy.spec.expReward,
        input.enemy.spec.tier ?? "NORMAL",
        input.attacker.level,
        input.enemy.spec.level ?? 1,
      );
      const nextProg = applySimExpGain(
        input.attacker.level,
        input.attacker.exp,
        input.attacker.attributePoints,
        scaledExpReward,
      );
      input.attacker.level = nextProg.level;
      input.attacker.exp = nextProg.exp;
      input.attacker.attributePoints = nextProg.attributePoints;

      this.eventBus.emit({
        type: "ENEMY_KILLED",
        eventId: killEventId,
        killerSessionId: input.attacker.sessionId,
        killerCharacterId: input.attacker.characterId,
        killerAuthenticated: input.attacker.authenticated,
        enemyId: input.enemy.id,
        enemyPreset: input.enemy.spec.preset,
        enemyName: input.enemy.spec.name,
        expReward: scaledExpReward,
        x: input.enemy.x,
        z: input.enemy.z,
        dungeonInstanceId: input.enemy.dungeonInstanceId,
        isBoss: Boolean(input.enemy.spec.isBoss),
        timestamp: now,
      });

      this.spawnServerLootDrops(input.enemy, input.attacker, input.lootDrops, now, input.rng);
      input.onEnemyDeath?.(input.enemy, input.attacker);
      return { damage: calc.finalDamage, isCritical: calc.isCritical, killed: true };
    }

    if (!input.enemy.spec.isBoss) {
      input.enemy.aiState = "HURT";
      input.enemy.hurtTimer = 0.22;
    }

    return { damage: calc.finalDamage, isCritical: calc.isCritical, killed: false };
  }

  public applyEnemyDamageToPlayer(input: {
    readonly attackerId: string;
    readonly attackerName: string;
    readonly attackerType: "ENEMY" | "BOSS";
    readonly attackerLevel?: number;
    readonly baseDamage: number;
    readonly skillId?: string;
    readonly player: SimPlayer;
  }): number {
    if (input.player.isDead) return 0;

    const levelGapMult =
      input.attackerLevel !== undefined
        ? computeLevelGapCombatModifier(input.player.level, input.attackerLevel).incomingDamageMult
        : 1.0;
    const raidMult = input.player.effectiveStatMultiplier ?? 1.0;
    const calc = calculateAuthoritativeDamage({
      baseDamage: input.baseDamage,
      multiplier: levelGapMult,
      defense: Math.floor(input.player.finalStats.defense * raidMult),
      critChance: 0,
    });

    input.player.hp = Math.max(0, input.player.hp - calc.finalDamage);
    input.player.resourceRevision += 1;
    const now = Date.now();
    // Taking damage resets out-of-combat HP regeneration timer (Task 020-D-PRE)
    input.player.lastCombatAt = now;
    input.player.isRegeneratingHp = false;
    input.player.hpRegenCarry = 0;

    this.eventBus.emit({
      type: "COMBAT_HIT",
      eventId: `ehit_${crypto.randomBytes(6).toString("hex")}`,
      dungeonInstanceId: input.player.dungeonInstanceId,
      payload: {
        eventId: `ehit_${crypto.randomBytes(6).toString("hex")}`,
        attackerId: input.attackerId,
        attackerType: input.attackerType,
        targetId: input.player.sessionId,
        targetType: "PLAYER",
        damage: calc.finalDamage,
        isCritical: false,
        remainingHp: input.player.hp,
        maxHp: input.player.finalStats.maxHp,
        skillId: input.skillId,
        x: input.player.x,
        y: input.player.y + 1.2,
        z: input.player.z,
        timestamp: now,
      },
    });

    if (input.player.hp <= 0) {
      const countdownMs = PLAYER_RECOVERY_CONFIG.RESPAWN_COUNTDOWN_SECONDS * 1000;
      const dungeonOutcome = this.onPlayerDeathHandler
        ? this.onPlayerDeathHandler(input.player)
        : { dungeonFailed: false };
      input.player.isDead = true;
      input.player.hp = 0;
      input.player.diedAt = now;
      input.player.respawnAt = now + countdownMs;
      input.player.dungeonFailedOnDeath = dungeonOutcome.dungeonFailed;
      input.player.vx = 0;
      input.player.vz = 0;
      input.player.animState = "IDLE";
      input.player.isRegeneratingHp = false;
      input.player.hpRegenCarry = 0;
      this.eventBus.emit({
        type: "PLAYER_DIED",
        eventId: `pdie_${crypto.randomBytes(6).toString("hex")}`,
        sessionId: input.player.sessionId,
        characterId: input.player.characterId,
        authenticated: input.player.authenticated,
        killerName: input.attackerName,
        diedAt: now,
        respawnAt: input.player.respawnAt,
        dungeonFailed: dungeonOutcome.dungeonFailed,
        dbInstanceId: dungeonOutcome.dbInstanceId,
        simulationInstanceId: dungeonOutcome.simulationInstanceId,
        instanceClosed: dungeonOutcome.instanceClosed,
        partyId: dungeonOutcome.partyId,
        timestamp: now,
      });
    }

    return calc.finalDamage;
  }

  private spawnServerLootDrops(
    enemy: SimEnemy,
    killer: SimPlayer,
    lootDrops: Map<string, SimLootDrop>,
    now: number,
    rng: () => number = Math.random,
  ): void {
    const entries = SIM_LOOT_TABLE[enemy.spec.preset];
    if (!entries || entries.length === 0) return;

    let offsetIdx = 0;
    for (const entry of entries) {
      if (rng() > entry.chance) continue;
      const span = Math.max(0, entry.maxQty - entry.minQty);
      const quantity = entry.minQty + (span > 0 ? Math.floor(rng() * (span + 1)) : 0);
      if (quantity <= 0) continue;

      const dropId = `loot_${crypto.randomBytes(8).toString("hex")}`;
      const angle = offsetIdx * 2.1;
      const dx = Math.cos(angle) * 0.7;
      const dz = Math.sin(angle) * 0.7;
      offsetIdx += 1;

      const itemMeta = SIM_ITEM_STACK_RULES[entry.itemId];
      const drop: SimLootDrop = {
        dropId,
        itemId: entry.itemId,
        itemName: itemMeta?.name ?? entry.itemId,
        quantity,
        x: enemy.x + dx,
        y: enemy.y,
        z: enemy.z + dz,
        ownerCharacterId: killer.characterId,
        dungeonInstanceId: enemy.dungeonInstanceId,
        createdAt: now,
        ownerLockUntil: now + REALTIME_ENV.LOOT_OWNER_LOCK_MS,
        expiresAt: now + REALTIME_ENV.LOOT_EXPIRE_MS,
        claimed: false,
      };
      lootDrops.set(dropId, drop);

      this.eventBus.emit({
        type: "LOOT_SPAWNED",
        eventId: `lspawn_${dropId}`,
        dropId,
        itemId: drop.itemId,
        itemName: drop.itemName,
        quantity: drop.quantity,
        x: drop.x,
        z: drop.z,
        ownerCharacterId: drop.ownerCharacterId,
        dungeonInstanceId: drop.dungeonInstanceId,
        timestamp: now,
      });
    }
  }
}
