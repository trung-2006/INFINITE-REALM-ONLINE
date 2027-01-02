import type { CombatSimulation } from "./CombatSimulation.js";
import type { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";
import type { SimEnemy, SimPlayer } from "./SimEntities.js";

/**
 * Authoritative 7-state Server Enemy AI FSM:
 * IDLE -> PATROL -> CHASE -> ATTACK -> HURT -> DEAD -> RETURN.
 * Controls aggro, target tracking, movement with collision & territory bounds,
 * attack cooldowns, player damage, death, and 8s respawn for overworld enemies.
 */
export class EnemySimulation {
  private readonly combat: CombatSimulation;

  constructor(combat: CombatSimulation) {
    this.combat = combat;
  }

  public stepEnemy(
    enemy: SimEnemy,
    players: Iterable<SimPlayer>,
    physics: ServerPhysicsWorld,
    dt: number,
    allEnemies?: Iterable<SimEnemy>,
  ): void {
    if (enemy.spec.isBoss) {
      // Boss AI is orchestrated by DungeonSimulation (3 phases + telegraph skills)
      return;
    }

    if (enemy.attackCooldownRemaining > 0) {
      enemy.attackCooldownRemaining = Math.max(0, enemy.attackCooldownRemaining - dt);
    }
    if (enemy.telegraphCooldownRemaining && enemy.telegraphCooldownRemaining > 0) {
      enemy.telegraphCooldownRemaining = Math.max(0, enemy.telegraphCooldownRemaining - dt);
    }
    if (enemy.vulnerableRemaining && enemy.vulnerableRemaining > 0) {
      enemy.vulnerableRemaining = Math.max(0, enemy.vulnerableRemaining - dt);
    }

    // 1. DEAD state: tick respawn timer for overworld mobs (dungeon mobs have respawnSeconds === 0)
    if (enemy.aiState === "DEAD") {
      if (enemy.spec.respawnSeconds > 0) {
        enemy.respawnTimer -= dt;
        if (enemy.respawnTimer <= 0) {
          enemy.hp = enemy.maxHp;
          enemy.x = enemy.spec.x;
          enemy.y = 0;
          enemy.z = enemy.spec.z;
          enemy.rotY = enemy.spec.rotY;
          enemy.aiState = "IDLE";
          enemy.targetSessionId = null;
          enemy.attackCooldownRemaining = 0;
        }
      }
      return;
    }

    // 2. HURT hit-stun brief window
    if (enemy.aiState === "HURT") {
      enemy.hurtTimer -= dt;
      if (enemy.hurtTimer <= 0) {
        enemy.aiState = enemy.targetSessionId ? "CHASE" : "IDLE";
      }
      return;
    }

    // 3. Acquire or validate target player in same dungeonInstanceId
    const target = this.resolveTargetPlayer(enemy, players, physics);
    const distFromSpawn = Math.hypot(enemy.x - enemy.spec.x, enemy.z - enemy.spec.z);

    if (enemy.aiState === "RETURN") {
      if (distFromSpawn <= 0.6) {
        enemy.x = enemy.spec.x;
        enemy.z = enemy.spec.z;
        enemy.hp = enemy.maxHp;
        enemy.aiState = "IDLE";
        enemy.targetSessionId = null;
      } else {
        this.moveTowards(enemy, enemy.spec.x, enemy.spec.z, enemy.spec.runSpeed, physics, dt);
      }
      return;
    }

    if (!target || distFromSpawn > enemy.spec.returnDistance) {
      enemy.targetSessionId = null;
      if (distFromSpawn > 1.5) {
        enemy.aiState = "RETURN";
        return;
      }
      // IDLE / PATROL cycle
      enemy.patrolTimer -= dt;
      if (enemy.aiState === "IDLE" && enemy.patrolTimer <= 0 && enemy.spec.patrolRadius > 0) {
        const angle = (enemy.deathCycle + Date.now() * 0.001) % (Math.PI * 2);
        const r = enemy.spec.patrolRadius * 0.7;
        enemy.patrolTargetX = enemy.spec.x + Math.cos(angle) * r;
        enemy.patrolTargetZ = enemy.spec.z + Math.sin(angle) * r;
        enemy.aiState = "PATROL";
        enemy.patrolTimer = 3.5;
      } else if (enemy.aiState === "PATROL") {
        const d = Math.hypot(enemy.patrolTargetX - enemy.x, enemy.patrolTargetZ - enemy.z);
        if (d <= 0.45 || enemy.patrolTimer <= 0) {
          enemy.aiState = "IDLE";
          enemy.patrolTimer = 2.4;
        } else {
          this.moveTowards(
            enemy,
            enemy.patrolTargetX,
            enemy.patrolTargetZ,
            enemy.spec.walkSpeed,
            physics,
            dt,
          );
        }
      }
      return;
    }

    // 4. Target locked -> Archetype AI (PACK_HUNTER / STALKER / SENTINEL / GUARDIAN)
    enemy.targetSessionId = target.sessionId;
    const distToTarget = Math.hypot(target.x - enemy.x, target.z - enemy.z);
    const effectiveAttackRange = enemy.spec.attackRange + 0.35;
    const tSkill = enemy.spec.telegraphSkill;
    const archetype = enemy.spec.archetype ?? "PACK_HUNTER";

    // PACK_HUNTER: alert nearby pack allies within 8.5m to coordinate hunt
    if (archetype === "PACK_HUNTER" && allEnemies) {
      for (const ally of allEnemies) {
        if (ally.id === enemy.id || ally.aiState === "DEAD" || ally.hp <= 0) continue;
        if ((ally.spec.archetype ?? "PACK_HUNTER") !== "PACK_HUNTER") continue;
        if (ally.dungeonInstanceId !== enemy.dungeonInstanceId || ally.targetSessionId) continue;
        if (Math.hypot(ally.x - enemy.x, ally.z - enemy.z) <= 8.5) {
          ally.targetSessionId = target.sessionId;
          ally.aiState = "CHASE";
        }
      }
    }

    // GUARDIAN: briefly raises defensive brace when below 60% HP (50% damage reduction)
    if (
      archetype === "GUARDIAN" &&
      enemy.hp < enemy.maxHp * 0.6 &&
      (!enemy.telegraphCooldownRemaining || enemy.telegraphCooldownRemaining <= 0) &&
      enemy.activeSkillId !== "guardian_brace"
    ) {
      enemy.activeSkillId = "guardian_brace";
      enemy.telegraphWindupRemaining = 1.1;
      enemy.telegraphCooldownRemaining = 7.0;
    }

    // Resolve active Hell Mode telegraph skill windup (gives player dodge + counter-attack window)
    if (enemy.telegraphWindupRemaining && enemy.telegraphWindupRemaining > 0 && tSkill) {
      enemy.telegraphWindupRemaining = Math.max(0, enemy.telegraphWindupRemaining - dt);
      enemy.aiState = "ATTACK";
      if (enemy.telegraphWindupRemaining <= 0) {
        enemy.activeSkillId = "";
        if (distToTarget <= tSkill.aoeRadius) {
          this.combat.applyEnemyDamageToPlayer({
            attackerId: enemy.id,
            attackerName: enemy.spec.name,
            attackerType: "ENEMY",
            attackerLevel: enemy.spec.level,
            baseDamage: Math.round(enemy.spec.damage * tSkill.damageMultiplier),
            skillId: tSkill.id,
            player: target,
          });
        } else {
          // Player dodged the telegraphed strike -> open counter-attack window!
          enemy.vulnerableRemaining = tSkill.vulnerableSeconds;
        }
        enemy.attackCooldownRemaining = enemy.spec.attackCooldown;
      }
      return;
    }

    if (distToTarget <= effectiveAttackRange) {
      enemy.aiState = "ATTACK";
      enemy.rotY = Math.atan2(target.x - enemy.x, target.z - enemy.z);
      if (
        tSkill &&
        (!enemy.telegraphCooldownRemaining || enemy.telegraphCooldownRemaining <= 0) &&
        enemy.attackCooldownRemaining <= 0
      ) {
        enemy.telegraphWindupRemaining = tSkill.windupSeconds;
        enemy.telegraphCooldownRemaining = tSkill.cooldownSeconds;
        enemy.activeSkillId = tSkill.id;
        return;
      }
      if (enemy.attackCooldownRemaining <= 0) {
        enemy.attackCooldownRemaining = enemy.spec.attackCooldown;
        this.combat.applyEnemyDamageToPlayer({
          attackerId: enemy.id,
          attackerName: enemy.spec.name,
          attackerType: "ENEMY",
          attackerLevel: enemy.spec.level,
          baseDamage: enemy.spec.damage,
          player: target,
        });
      }
    } else {
      enemy.aiState = "CHASE";
      let chaseSpeed = enemy.spec.runSpeed;
      // STALKER: sprints 25% faster to ambush when target is facing away
      if (archetype === "STALKER" && distToTarget > 0.1) {
        const toEnemyX = (enemy.x - target.x) / distToTarget;
        const toEnemyZ = (enemy.z - target.z) / distToTarget;
        const playerFwdX = Math.sin(target.rotY);
        const playerFwdZ = Math.cos(target.rotY);
        const dot = playerFwdX * toEnemyX + playerFwdZ * toEnemyZ;
        if (dot < 0.15) {
          chaseSpeed *= 1.25;
        }
      }
      this.moveTowards(enemy, target.x, target.z, chaseSpeed, physics, dt);
    }
  }

  private resolveTargetPlayer(
    enemy: SimEnemy,
    players: Iterable<SimPlayer>,
    physics: ServerPhysicsWorld,
  ): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestDist = Infinity;

    for (const p of players) {
      if (p.isDead || p.disconnected) continue;
      if (p.dungeonInstanceId !== enemy.dungeonInstanceId) continue;

      const dist = Math.hypot(p.x - enemy.x, p.z - enemy.z);
      const isCurrentTarget = enemy.targetSessionId === p.sessionId;
      const detectLimit = isCurrentTarget
        ? enemy.spec.detectionRange * 1.45
        : enemy.spec.detectionRange;

      if (dist > detectLimit) continue;
      if (!physics.hasLineOfSightXZ(enemy.x, enemy.z, p.x, p.z)) continue;

      if (dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }

    return best;
  }

  private moveTowards(
    enemy: SimEnemy,
    tx: number,
    tz: number,
    speed: number,
    physics: ServerPhysicsWorld,
    dt: number,
  ): void {
    const dx = tx - enemy.x;
    const dz = tz - enemy.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return;
    const step = Math.min(dist, speed * dt);
    const pos = {
      x: enemy.x + (dx / dist) * step,
      y: enemy.y,
      z: enemy.z + (dz / dist) * step,
    };
    physics.resolveHorizontalCollisions(pos, enemy.spec.colliderRadius);
    physics.clampToBounds(pos);

    // Clamp to enemy's configured territory bounds so mobs never wander into safe city
    const tb = enemy.spec.territoryBounds;
    pos.x = Math.max(tb.minX, Math.min(tb.maxX, pos.x));
    pos.z = Math.max(tb.minZ, Math.min(tb.maxZ, pos.z));

    enemy.x = pos.x;
    enemy.z = pos.z;
    enemy.y = physics.getGroundHeightAt(pos.x, pos.z, enemy.y, enemy.spec.colliderRadius);
    enemy.rotY = Math.atan2(dx, dz);
  }
}
