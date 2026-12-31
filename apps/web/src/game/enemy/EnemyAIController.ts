import { Vector3 } from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { EnemyAIState, EnemyConfig } from "./types/Enemy.types";

export interface EnemyAIUpdateResult {
  readonly state: EnemyAIState;
  readonly moveSpeed: number;
  readonly didAttackStrike: boolean;
  readonly stateTimer: number;
}

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * 7-State Enemy AI Finite State Machine:
 * IDLE -> PATROL -> CHASE -> ATTACK -> HURT -> DEAD -> RETURN.
 * Guarantees:
 * - Respects wall/obstacle collisions & territory bounds
 * - Enforces attack cooldown (never attacks every frame)
 * - Halts completely when DEAD
 * - Leashes back to spawnPosition when player leaves returnDistance or dies
 */
export class EnemyAIController {
  private readonly config: EnemyConfig;
  private state: EnemyAIState = "IDLE";
  private stateTimer = 0;
  private idleDuration = 2.0;
  private attackCooldownTimer = 0;
  private attackWindupActive = false;
  private patrolTargetX: number;
  private patrolTargetZ: number;
  private patrolSeed: number;

  constructor(config: EnemyConfig) {
    this.config = config;
    this.patrolTargetX = config.spawnPosition.x;
    this.patrolTargetZ = config.spawnPosition.z;
    // Deterministic per-enemy patrol seed based on id characters
    let hash = 17;
    for (let i = 0; i < config.id.length; i++) {
      hash = (hash * 31 + config.id.charCodeAt(i)) % 997;
    }
    this.patrolSeed = hash;
  }

  public getState(): EnemyAIState {
    return this.state;
  }

  public getStateTimer(): number {
    return this.stateTimer;
  }

  public getAttackCooldownRemaining(): number {
    return Math.max(0, this.attackCooldownTimer);
  }

  public notifyDamaged(isNowDead: boolean): void {
    if (isNowDead) {
      this.transitionTo("DEAD");
      return;
    }
    if (this.state === "DEAD") {
      return;
    }
    this.transitionTo("HURT");
  }

  public resetToSpawn(): void {
    this.transitionTo("IDLE");
    this.attackCooldownTimer = 0;
    this.attackWindupActive = false;
  }

  public update(
    dt: number,
    position: Vector3,
    currentYaw: number,
    setYaw: (yaw: number) => void,
    playerPos: Vector3,
    isPlayerAlive: boolean,
    physics: GroundPhysics,
    onReturnedHome?: () => void,
  ): EnemyAIUpdateResult {
    this.stateTimer += dt;
    if (this.attackCooldownTimer > 0) {
      this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt);
    }

    // DEAD: halt all AI behavior completely
    if (this.state === "DEAD") {
      return {
        state: "DEAD",
        moveSpeed: 0,
        didAttackStrike: false,
        stateTimer: this.stateTimer,
      };
    }

    const distToPlayer = Math.hypot(playerPos.x - position.x, playerPos.z - position.z);
    const distFromHome = Math.hypot(
      position.x - this.config.spawnPosition.x,
      position.z - this.config.spawnPosition.z,
    );
    const playerDistFromHome = Math.hypot(
      playerPos.x - this.config.spawnPosition.x,
      playerPos.z - this.config.spawnPosition.z,
    );
    const playerInTerritory = this.isInsideTerritory(playerPos.x, playerPos.z);
    const hasLOS = physics.hasLineOfSightXZ(position.x, position.z, playerPos.x, playerPos.z);

    let moveSpeed = 0;
    let didAttackStrike = false;

    if (this.state === "HURT") {
      // Brief flinch reaction before engaging
      if (this.stateTimer >= 0.32) {
        if (
          isPlayerAlive &&
          playerInTerritory &&
          playerDistFromHome <= this.config.returnDistance
        ) {
          this.transitionTo("CHASE");
        } else {
          this.transitionTo("RETURN");
        }
      }
      return {
        state: this.state,
        moveSpeed: 0,
        didAttackStrike: false,
        stateTimer: this.stateTimer,
      };
    }

    if (this.state === "IDLE") {
      if (
        isPlayerAlive &&
        playerInTerritory &&
        distToPlayer <= this.config.detectionRange &&
        hasLOS
      ) {
        this.transitionTo("CHASE");
      } else if (this.config.patrolRadius > 0 && this.stateTimer >= this.idleDuration) {
        this.pickNextPatrolWaypoint();
        this.transitionTo("PATROL");
      }
    } else if (this.state === "PATROL") {
      if (
        isPlayerAlive &&
        playerInTerritory &&
        distToPlayer <= this.config.detectionRange &&
        hasLOS
      ) {
        this.transitionTo("CHASE");
      } else {
        const distToWaypoint = Math.hypot(
          this.patrolTargetX - position.x,
          this.patrolTargetZ - position.z,
        );
        if (distToWaypoint <= 0.45 || this.stateTimer > 5.0) {
          this.idleDuration = 1.8 + (this.nextPseudoRandom() * 1.4);
          this.transitionTo("IDLE");
        } else {
          moveSpeed = this.moveToward(
            position,
            currentYaw,
            setYaw,
            this.patrolTargetX,
            this.patrolTargetZ,
            this.config.walkSpeed,
            dt,
            physics,
          );
        }
      }
    } else if (this.state === "CHASE") {
      if (
        !isPlayerAlive ||
        !playerInTerritory ||
        distFromHome > this.config.returnDistance ||
        playerDistFromHome > this.config.returnDistance + 2.0
      ) {
        this.transitionTo("RETURN");
      } else if (distToPlayer <= this.config.attackRange && hasLOS) {
        this.transitionTo("ATTACK");
      } else {
        moveSpeed = this.moveToward(
          position,
          currentYaw,
          setYaw,
          playerPos.x,
          playerPos.z,
          this.config.runSpeed,
          dt,
          physics,
        );
      }
    } else if (this.state === "ATTACK") {
      if (!isPlayerAlive || !playerInTerritory || distFromHome > this.config.returnDistance) {
        this.transitionTo("RETURN");
      } else if (distToPlayer > this.config.attackRange * 1.3 || !hasLOS) {
        this.transitionTo("CHASE");
      } else {
        // Face player while attacking
        this.turnToward(position, currentYaw, setYaw, playerPos.x, playerPos.z, dt);
        if (this.attackCooldownTimer <= 0) {
          this.attackCooldownTimer = this.config.attackCooldown;
          this.stateTimer = 0; // restarts attack lunge animation cleanly
          this.attackWindupActive = true;
          didAttackStrike = true;
        }
      }
    } else if (this.state === "RETURN") {
      if (distFromHome <= 0.5) {
        position.x = this.config.spawnPosition.x;
        position.z = this.config.spawnPosition.z;
        onReturnedHome?.();
        this.idleDuration = 1.6;
        this.transitionTo("IDLE");
      } else {
        moveSpeed = this.moveToward(
          position,
          currentYaw,
          setYaw,
          this.config.spawnPosition.x,
          this.config.spawnPosition.z,
          this.config.walkSpeed * 1.25,
          dt,
          physics,
        );
      }
    }

    void this.attackWindupActive;
    return {
      state: this.state,
      moveSpeed,
      didAttackStrike,
      stateTimer: this.stateTimer,
    };
  }

  private transitionTo(next: EnemyAIState): void {
    this.state = next;
    this.stateTimer = 0;
  }

  private isInsideTerritory(x: number, z: number): boolean {
    const b = this.config.territoryBounds;
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  }

  private clampToTerritory(position: Vector3): void {
    const b = this.config.territoryBounds;
    position.x = Math.max(b.minX, Math.min(b.maxX, position.x));
    position.z = Math.max(b.minZ, Math.min(b.maxZ, position.z));
  }

  private turnToward(
    position: Vector3,
    currentYaw: number,
    setYaw: (yaw: number) => void,
    targetX: number,
    targetZ: number,
    dt: number,
  ): void {
    const dx = targetX - position.x;
    const dz = targetZ - position.z;
    if (dx * dx + dz * dz < 1e-6) {
      return;
    }
    const targetYaw = Math.atan2(dx, dz);
    const delta = normalizeAngleDelta(targetYaw - currentYaw);
    const lerp = 1 - Math.exp(-10 * dt);
    setYaw(currentYaw + delta * lerp);
  }

  private moveToward(
    position: Vector3,
    currentYaw: number,
    setYaw: (yaw: number) => void,
    targetX: number,
    targetZ: number,
    speed: number,
    dt: number,
    physics: GroundPhysics,
  ): number {
    const dx = targetX - position.x;
    const dz = targetZ - position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) {
      return 0;
    }

    const step = Math.min(dist, speed * dt);
    const dirX = dx / dist;
    const dirZ = dz / dist;

    const prevX = position.x;
    const prevZ = position.z;

    position.x += dirX * step;
    position.z += dirZ * step;

    // Prevent walking through walls, trees, rocks, or outside valid zone bounds
    physics.resolveHorizontalCollisions(position, this.config.colliderRadius);
    physics.clampToWorldBounds(position, 64);
    this.clampToTerritory(position);
    physics.resolveHorizontalCollisions(position, this.config.colliderRadius);
    position.y = physics.getGroundHeightAt(position.x, position.z, position.y, this.config.colliderRadius);

    this.turnToward(position, currentYaw, setYaw, targetX, targetZ, dt);

    const actualDist = Math.hypot(position.x - prevX, position.z - prevZ);
    return dt > 0 ? actualDist / dt : 0;
  }

  private pickNextPatrolWaypoint(): void {
    const angle = this.nextPseudoRandom() * Math.PI * 2;
    const radius = 0.45 * this.config.patrolRadius + this.nextPseudoRandom() * 0.55 * this.config.patrolRadius;
    const b = this.config.territoryBounds;
    this.patrolTargetX = Math.max(
      b.minX + 1,
      Math.min(b.maxX - 1, this.config.spawnPosition.x + Math.cos(angle) * radius),
    );
    this.patrolTargetZ = Math.max(
      b.minZ + 1,
      Math.min(b.maxZ - 1, this.config.spawnPosition.z + Math.sin(angle) * radius),
    );
  }

  private nextPseudoRandom(): number {
    this.patrolSeed = (this.patrolSeed * 1664525 + 1013904223) % 4294967296;
    return this.patrolSeed / 4294967296;
  }
}
