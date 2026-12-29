import { Mesh, Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { GroundPhysics } from "../physics/GroundPhysics";

export interface SkillProjectileHitResult {
  readonly expired: boolean;
  readonly hitEnemy: EnemyEntity | null;
  readonly hitWall: boolean;
  readonly impactPosition: Vector3;
}

/**
 * Active moving magic projectile (e.g. Arcane Bolt at 18 m/s).
 * Guarantees:
 * - Stops & expires cleanly on wall impact (never passes or damages through walls)
 * - Hits living enemies on contact
 * - Always expires & disposes after maxRange so no projectile lives forever
 */
export class SkillProjectile {
  public readonly skillName: string;
  public readonly damageMultiplier: number;
  public readonly position: Vector3;
  private readonly direction: Vector3;
  private readonly speed: number;
  private readonly maxRange: number;
  private readonly mesh: Mesh | null;
  private readonly targetEnemy: EnemyEntity | null;
  private traveled = 0;
  private disposed = false;

  constructor(options: {
    readonly skillName: string;
    readonly damageMultiplier: number;
    readonly origin: Vector3;
    readonly direction: Vector3;
    readonly speed: number;
    readonly maxRange: number;
    readonly mesh: Mesh | null;
    readonly targetEnemy: EnemyEntity | null;
  }) {
    this.skillName = options.skillName;
    this.damageMultiplier = options.damageMultiplier;
    this.position = options.origin.clone();
    this.direction = options.direction.clone().normalize();
    this.speed = options.speed;
    this.maxRange = options.maxRange;
    this.mesh = options.mesh;
    this.targetEnemy = options.targetEnemy;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public update(
    dt: number,
    aliveEnemies: readonly EnemyEntity[],
    physics: GroundPhysics,
  ): SkillProjectileHitResult {
    if (this.disposed) {
      return {
        expired: true,
        hitEnemy: null,
        hitWall: false,
        impactPosition: this.position.clone(),
      };
    }

    // Gentle homing toward locked valid target if still alive so moving wolves are hit reliably
    if (this.targetEnemy && !this.targetEnemy.isDead() && !this.targetEnemy.isDisposed()) {
      const tPos = this.targetEnemy.getPosition();
      const dx = tPos.x - this.position.x;
      const dz = tPos.z - this.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-4) {
        this.direction.set(dx / d, 0, dz / d);
      }
    }

    const step = this.speed * dt;
    const prevX = this.position.x;
    const prevZ = this.position.z;
    const nextX = prevX + this.direction.x * step;
    const nextZ = prevZ + this.direction.z * step;

    // 1. Check wall collision along step segment (never passes through walls!)
    if (!physics.hasLineOfSightXZ(prevX, prevZ, nextX, nextZ)) {
      const impact = new Vector3(prevX, this.position.y, prevZ);
      this.dispose();
      return { expired: true, hitEnemy: null, hitWall: true, impactPosition: impact };
    }

    this.position.x = nextX;
    this.position.z = nextZ;
    this.traveled += step;

    if (this.mesh) {
      this.mesh.position.copyFrom(this.position);
      this.mesh.rotation.y += 10 * dt;
    }

    // 2. Check collision with any living enemy
    const hitRadius = 0.52;
    for (const enemy of aliveEnemies) {
      if (enemy.isDead() || enemy.isDisposed()) {
        continue;
      }
      const ePos = enemy.getPosition();
      const dist = Math.hypot(ePos.x - this.position.x, ePos.z - this.position.z);
      if (dist <= enemy.config.colliderRadius + hitRadius) {
        const impact = new Vector3(ePos.x, this.position.y, ePos.z);
        this.dispose();
        return { expired: true, hitEnemy: enemy, hitWall: false, impactPosition: impact };
      }
    }

    // 3. Auto-expire at maxRange so projectiles never exist indefinitely
    if (this.traveled >= this.maxRange) {
      const impact = this.position.clone();
      this.dispose();
      return { expired: true, hitEnemy: null, hitWall: false, impactPosition: impact };
    }

    return {
      expired: false,
      hitEnemy: null,
      hitWall: false,
      impactPosition: this.position.clone(),
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.mesh?.dispose();
  }
}
