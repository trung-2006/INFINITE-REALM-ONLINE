import { Vector3 } from "@babylonjs/core";
import type { WorldBounds } from "../world/config/MapConfig";

export interface WalkablePlatform {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly topY: number;
}

export interface BoxCollider {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxY: number;
}

export interface CylinderCollider {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly maxY: number;
}

export interface VerticalPhysicsResult {
  readonly y: number;
  readonly verticalVelocity: number;
  readonly isGrounded: boolean;
  readonly groundHeight: number;
}

export interface PhysicsStats {
  readonly platformCount: number;
  readonly boxColliderCount: number;
  readonly cylinderColliderCount: number;
}

export class GroundPhysics {
  private readonly baseGroundY: number;
  private readonly platforms: WalkablePlatform[] = [];
  private readonly boxColliders: BoxCollider[] = [];
  private readonly cylinderColliders: CylinderCollider[] = [];
  private worldBounds: WorldBounds | null = null;
  private readonly stepUpTolerance = 0.28;

  constructor(baseGroundY = 0) {
    this.baseGroundY = baseGroundY;
  }

  public clear(): void {
    this.platforms.length = 0;
    this.boxColliders.length = 0;
    this.cylinderColliders.length = 0;
    this.worldBounds = null;
  }

  public setWorldBounds(bounds: WorldBounds): void {
    this.worldBounds = bounds;
  }

  public addPlatform(platform: WalkablePlatform): void {
    this.platforms.push(platform);
  }

  public addBoxCollider(collider: BoxCollider): void {
    this.boxColliders.push(collider);
  }

  public addCylinderCollider(collider: CylinderCollider): void {
    this.cylinderColliders.push(collider);
  }

  public getStats(): PhysicsStats {
    return {
      platformCount: this.platforms.length,
      boxColliderCount: this.boxColliders.length,
      cylinderColliderCount: this.cylinderColliders.length,
    };
  }

  public getGroundHeightAt(x: number, z: number, currentY: number, radius = 0.25): number {
    let highestGround = this.baseGroundY;

    for (const platform of this.platforms) {
      const withinX = x >= platform.minX - radius && x <= platform.maxX + radius;
      const withinZ = z >= platform.minZ - radius && z <= platform.maxZ + radius;
      if (withinX && withinZ && currentY + this.stepUpTolerance >= platform.topY) {
        if (platform.topY > highestGround) {
          highestGround = platform.topY;
        }
      }
    }

    return highestGround;
  }

  public getSurfaceHeightForCamera(x: number, z: number): number {
    let highest = this.baseGroundY;
    for (const platform of this.platforms) {
      if (x >= platform.minX && x <= platform.maxX && z >= platform.minZ && z <= platform.maxZ) {
        if (platform.topY > highest) {
          highest = platform.topY;
        }
      }
    }
    return highest;
  }

  /**
   * Resolves horizontal circle-vs-AABB and circle-vs-circle obstacle collisions
   * with 2 relaxation passes so the character slides smoothly along walls and never gets stuck.
   */
  public resolveHorizontalCollisions(position: Vector3, characterRadius: number): boolean {
    let collided = false;

    for (let pass = 0; pass < 2; pass++) {
      // 1. Box colliders (buildings, walls, pillars, platforms taller than step height)
      for (const box of this.boxColliders) {
        if (position.y >= box.maxY - 0.15) {
          continue;
        }

        const closestX = Math.max(box.minX, Math.min(position.x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(position.z, box.maxZ));
        const dx = position.x - closestX;
        const dz = position.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < characterRadius * characterRadius) {
          collided = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = characterRadius - dist;
            position.x += (dx / dist) * push;
            position.z += (dz / dist) * push;
          } else {
            // Center is inside AABB: push out along nearest edge
            const penLeft = Math.abs(position.x - box.minX);
            const penRight = Math.abs(box.maxX - position.x);
            const penBack = Math.abs(position.z - box.minZ);
            const penFront = Math.abs(box.maxZ - position.z);
            const minPen = Math.min(penLeft, penRight, penBack, penFront);

            if (minPen === penLeft) {
              position.x = box.minX - characterRadius;
            } else if (minPen === penRight) {
              position.x = box.maxX + characterRadius;
            } else if (minPen === penBack) {
              position.z = box.minZ - characterRadius;
            } else {
              position.z = box.maxZ + characterRadius;
            }
          }
        }
      }

      // 2. Cylinder colliders (tree trunks, boulders, fountain, lamp posts, crystals)
      for (const cyl of this.cylinderColliders) {
        if (position.y >= cyl.maxY - 0.15) {
          continue;
        }

        const dx = position.x - cyl.x;
        const dz = position.z - cyl.z;
        const minDist = cyl.radius + characterRadius;
        const distSq = dx * dx + dz * dz;

        if (distSq < minDist * minDist) {
          collided = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = minDist - dist;
            position.x += (dx / dist) * push;
            position.z += (dz / dist) * push;
          } else {
            position.x += minDist;
          }
        }
      }
    }

    return collided;
  }

  public stepVertical(
    position: Vector3,
    verticalVelocity: number,
    gravity: number,
    maxFallSpeed: number,
    groundedEpsilon: number,
    colliderRadius: number,
    dt: number,
  ): VerticalPhysicsResult {
    const nextVelocity = Math.max(maxFallSpeed, verticalVelocity + gravity * dt);
    const nextY = position.y + nextVelocity * dt;
    const groundHeight = this.getGroundHeightAt(position.x, position.z, position.y, colliderRadius);

    if (nextY <= groundHeight + groundedEpsilon && nextVelocity <= 0) {
      return {
        y: groundHeight,
        verticalVelocity: 0,
        isGrounded: true,
        groundHeight,
      };
    }

    return {
      y: Math.max(groundHeight, nextY),
      verticalVelocity: nextVelocity,
      isGrounded: false,
      groundHeight,
    };
  }

  public clampToWorldBounds(position: Vector3, fallbackRadius: number): void {
    if (this.worldBounds) {
      position.x = Math.max(this.worldBounds.minX, Math.min(this.worldBounds.maxX, position.x));
      position.z = Math.max(this.worldBounds.minZ, Math.min(this.worldBounds.maxZ, position.z));
      return;
    }

    const distSq = position.x * position.x + position.z * position.z;
    if (distSq > fallbackRadius * fallbackRadius) {
      const dist = Math.sqrt(distSq);
      const scale = fallbackRadius / dist;
      position.x *= scale;
      position.z *= scale;
    }
  }
}
