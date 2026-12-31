import { Vector3 } from "@babylonjs/core";
import {
  constrainHorizontalStepToWalkableSlope,
  FLOOR_01_TERRAIN_MAX_SLOPE,
} from "@infinite-realm/shared";
import type { WorldBounds } from "../world/config/MapConfig";

export interface WalkablePlatform {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly topY: number;
  /** Controlled per-platform step-up limit (falls back to defaultStepUpTolerance = 0.28). */
  readonly maxStepUp?: number;
  /** Optional circular footprint radius centered at ((minX+maxX)/2, (minZ+maxZ)/2). */
  readonly cylinderRadius?: number;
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

export interface PhysicsColliderIdsSnapshot {
  readonly platforms: readonly string[];
  readonly boxes: readonly string[];
  readonly cylinders: readonly string[];
}

export interface TerrainHeightProviderLike {
  getHeightAt(x: number, z: number): number;
  getSlopeAt?(x: number, z: number): number;
  getSurfaceHeightForCamera?(x: number, z: number): number;
}

interface ScopedPlatform extends WalkablePlatform {
  readonly scope: string;
}

interface ScopedBoxCollider extends BoxCollider {
  readonly scope: string;
}

interface ScopedCylinderCollider extends CylinderCollider {
  readonly scope: string;
}

export class GroundPhysics {
  private readonly baseGroundY: number;
  private terrainHeightProvider: TerrainHeightProviderLike | null = null;
  private readonly platforms: ScopedPlatform[] = [];
  private readonly boxColliders: ScopedBoxCollider[] = [];
  private readonly cylinderColliders: ScopedCylinderCollider[] = [];
  private activeScope = "external";
  private worldBounds: WorldBounds | null = null;
  private readonly defaultStepUpTolerance = 0.28;
  private readonly stepUpSpeed = 9.0;

  constructor(baseGroundY = 0) {
    this.baseGroundY = baseGroundY;
  }

  public clear(): void {
    this.platforms.length = 0;
    this.boxColliders.length = 0;
    this.cylinderColliders.length = 0;
    this.worldBounds = null;
  }

  public runInScope<T>(scope: string, fn: () => T): T {
    const previous = this.activeScope;
    this.activeScope = scope;
    try {
      return fn();
    } finally {
      this.activeScope = previous;
    }
  }

  public clearScope(scope: string): void {
    for (let i = this.platforms.length - 1; i >= 0; i--) {
      if (this.platforms[i]?.scope === scope) {
        this.platforms.splice(i, 1);
      }
    }
    for (let i = this.boxColliders.length - 1; i >= 0; i--) {
      if (this.boxColliders[i]?.scope === scope) {
        this.boxColliders.splice(i, 1);
      }
    }
    for (let i = this.cylinderColliders.length - 1; i >= 0; i--) {
      if (this.cylinderColliders[i]?.scope === scope) {
        this.cylinderColliders.splice(i, 1);
      }
    }
  }

  public setTerrainHeightProvider(provider: TerrainHeightProviderLike | null): void {
    this.terrainHeightProvider = provider;
  }

  public getTerrainHeightAt(x: number, z: number): number {
    return this.terrainHeightProvider ? this.terrainHeightProvider.getHeightAt(x, z) : this.baseGroundY;
  }

  private getTerrainHeight(x: number, z: number): number {
    return this.getTerrainHeightAt(x, z);
  }

  public setWorldBounds(bounds: WorldBounds): void {
    this.worldBounds = bounds;
  }

  public addPlatform(platform: WalkablePlatform): void {
    const entry: ScopedPlatform = { ...platform, scope: this.activeScope };
    const existingIdx = this.platforms.findIndex((p) => p.id === platform.id);
    if (existingIdx >= 0) {
      this.platforms[existingIdx] = entry;
    } else {
      this.platforms.push(entry);
    }
  }

  public removePlatform(id: string): void {
    for (let i = this.platforms.length - 1; i >= 0; i--) {
      if (this.platforms[i]?.id === id) {
        this.platforms.splice(i, 1);
      }
    }
  }

  public addBoxCollider(collider: BoxCollider): void {
    const entry: ScopedBoxCollider = { ...collider, scope: this.activeScope };
    const existingIdx = this.boxColliders.findIndex((b) => b.id === collider.id);
    if (existingIdx >= 0) {
      this.boxColliders[existingIdx] = entry;
    } else {
      this.boxColliders.push(entry);
    }
  }

  public removeBoxCollider(id: string): void {
    for (let i = this.boxColliders.length - 1; i >= 0; i--) {
      if (this.boxColliders[i]?.id === id) {
        this.boxColliders.splice(i, 1);
      }
    }
  }

  public addCylinderCollider(collider: CylinderCollider): void {
    const entry: ScopedCylinderCollider = { ...collider, scope: this.activeScope };
    const existingIdx = this.cylinderColliders.findIndex((c) => c.id === collider.id);
    if (existingIdx >= 0) {
      this.cylinderColliders[existingIdx] = entry;
    } else {
      this.cylinderColliders.push(entry);
    }
  }

  public removeCylinderCollider(id: string): void {
    for (let i = this.cylinderColliders.length - 1; i >= 0; i--) {
      if (this.cylinderColliders[i]?.id === id) {
        this.cylinderColliders.splice(i, 1);
      }
    }
  }

  public getStats(): PhysicsStats {
    return {
      platformCount: this.platforms.length,
      boxColliderCount: this.boxColliders.length,
      cylinderColliderCount: this.cylinderColliders.length,
    };
  }

  public getColliderIds(): PhysicsColliderIdsSnapshot {
    return {
      platforms: this.platforms.map((p) => p.id),
      boxes: this.boxColliders.map((b) => b.id),
      cylinders: this.cylinderColliders.map((c) => c.id),
    };
  }

  /**
   * Checks whether the horizontal line segment (x1, z1) -> (x2, z2) is unobstructed by tall BoxColliders
   * (such as building walls or city perimeter walls). Prevents interacting with NPCs through walls.
   */
  public hasLineOfSightXZ(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    minBlockingHeight = 1.6,
  ): boolean {
    for (const box of this.boxColliders) {
      if (box.maxY < minBlockingHeight) {
        continue;
      }
      if (segmentIntersectsAABB2D(x1, z1, x2, z2, box.minX, box.maxX, box.minZ, box.maxZ)) {
        return false;
      }
    }
    return true;
  }

  private getPlatformStepUp(platform: WalkablePlatform): number {
    return platform.maxStepUp ?? this.defaultStepUpTolerance;
  }

  private isInsidePlatformFootprint(
    platform: WalkablePlatform,
    x: number,
    z: number,
    margin: number,
  ): boolean {
    if (platform.cylinderRadius !== undefined) {
      const cx = (platform.minX + platform.maxX) / 2;
      const cz = (platform.minZ + platform.maxZ) / 2;
      const r = platform.cylinderRadius + margin;
      const dx = x - cx;
      const dz = z - cz;
      return dx * dx + dz * dz <= r * r;
    }

    return (
      x >= platform.minX - margin &&
      x <= platform.maxX + margin &&
      z >= platform.minZ - margin &&
      z <= platform.maxZ + margin
    );
  }

  public getGroundHeightAt(x: number, z: number, currentY: number, radius = 0.25): number {
    let highestGround = this.getTerrainHeight(x, z);
    const supportMargin = Math.min(radius, 0.18);

    for (const platform of this.platforms) {
      if (!this.isInsidePlatformFootprint(platform, x, z, supportMargin)) {
        continue;
      }

      const stepUp = this.getPlatformStepUp(platform);
      if (currentY + stepUp >= platform.topY && platform.topY > highestGround) {
        highestGround = platform.topY;
      }
    }

    return highestGround;
  }

  public getSurfaceHeightForCamera(x: number, z: number): number {
    let highest = this.terrainHeightProvider?.getSurfaceHeightForCamera?.(x, z) ??
      this.getTerrainHeight(x, z);
    for (const platform of this.platforms) {
      if (this.isInsidePlatformFootprint(platform, x, z, 0) && platform.topY > highest) {
        highest = platform.topY;
      }
    }
    return highest;
  }

  /**
   * Blocks uphill horizontal movement on slopes steeper than maxSlope using the
   * shared deterministic slope solver. Returns true when movement was fully blocked
   * and the caller should stop horizontal momentum.
   */
  public constrainToWalkableSlope(
    position: Vector3,
    previousX: number,
    previousZ: number,
    maxSlope = FLOOR_01_TERRAIN_MAX_SLOPE,
  ): boolean {
    const provider = this.terrainHeightProvider;
    if (!provider?.getSlopeAt) return false;
    const getSlopeAt = provider.getSlopeAt.bind(provider);
    const res = constrainHorizontalStepToWalkableSlope({
      previousX,
      previousZ,
      targetX: position.x,
      targetZ: position.z,
      maxSlope,
      getHeightAt: (x, z) => provider.getHeightAt(x, z),
      getSlopeAt,
    });
    position.x = res.x;
    position.z = res.z;
    return res.blocked;
  }

  /**
   * Resolves horizontal circle-vs-AABB, circle-vs-circle, and WalkablePlatform side collisions
   * with 2 relaxation passes so the character slides smoothly along walls and never clips into tall platform sides.
   */
  public resolveHorizontalCollisions(position: Vector3, characterRadius: number): boolean {
    let collided = false;

    for (let pass = 0; pass < 2; pass++) {
      // 1. Box colliders (buildings, walls, pillars, cliffs)
      for (const box of this.boxColliders) {
        if (position.y >= box.maxY - 0.15) {
          continue;
        }
        if (this.resolveBoxPush(position, box.minX, box.maxX, box.minZ, box.maxZ, characterRadius)) {
          collided = true;
        }
      }

      // 2. Cylinder colliders (tree trunks, boulders, fountain, lamp posts, crystals, obelisks)
      for (const cyl of this.cylinderColliders) {
        if (position.y >= cyl.maxY - 0.15) {
          continue;
        }
        if (this.resolveCylinderPush(position, cyl.x, cyl.z, cyl.radius, characterRadius)) {
          collided = true;
        }
      }

      // 3. WalkablePlatform side walls: block horizontal entry whenever the character is too low to step up
      for (const platform of this.platforms) {
        const stepUp = this.getPlatformStepUp(platform);
        if (position.y + stepUp >= platform.topY) {
          continue;
        }

        if (platform.cylinderRadius !== undefined) {
          const cx = (platform.minX + platform.maxX) / 2;
          const cz = (platform.minZ + platform.maxZ) / 2;
          if (this.resolveCylinderPush(position, cx, cz, platform.cylinderRadius, characterRadius)) {
            collided = true;
          }
        } else if (
          this.resolveBoxPush(
            position,
            platform.minX,
            platform.maxX,
            platform.minZ,
            platform.maxZ,
            characterRadius,
          )
        ) {
          collided = true;
        }
      }
    }

    return collided;
  }

  private resolveBoxPush(
    position: Vector3,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    characterRadius: number,
  ): boolean {
    const closestX = Math.max(minX, Math.min(position.x, maxX));
    const closestZ = Math.max(minZ, Math.min(position.z, maxZ));
    const dx = position.x - closestX;
    const dz = position.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq >= characterRadius * characterRadius) {
      return false;
    }

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = characterRadius - dist;
      position.x += (dx / dist) * push;
      position.z += (dz / dist) * push;
    } else {
      const penLeft = Math.abs(position.x - minX);
      const penRight = Math.abs(maxX - position.x);
      const penBack = Math.abs(position.z - minZ);
      const penFront = Math.abs(maxZ - position.z);
      const minPen = Math.min(penLeft, penRight, penBack, penFront);

      if (minPen === penLeft) {
        position.x = minX - characterRadius;
      } else if (minPen === penRight) {
        position.x = maxX + characterRadius;
      } else if (minPen === penBack) {
        position.z = minZ - characterRadius;
      } else {
        position.z = maxZ + characterRadius;
      }
    }

    return true;
  }

  private resolveCylinderPush(
    position: Vector3,
    cx: number,
    cz: number,
    radius: number,
    characterRadius: number,
  ): boolean {
    const dx = position.x - cx;
    const dz = position.z - cz;
    const minDist = radius + characterRadius;
    const distSq = dx * dx + dz * dz;

    if (distSq >= minDist * minDist) {
      return false;
    }

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = minDist - dist;
      position.x += (dx / dist) * push;
      position.z += (dz / dist) * push;
    } else {
      position.x += minDist;
    }

    return true;
  }

  public stepVertical(
    position: Vector3,
    verticalVelocity: number,
    gravity: number,
    maxFallSpeed: number,
    groundedEpsilon: number,
    colliderRadius: number,
    dt: number,
    wasGrounded = false,
    maxStepDown = 0,
  ): VerticalPhysicsResult {
    const groundHeight = this.getGroundHeightAt(position.x, position.z, position.y, colliderRadius);

    // Smooth controlled step-up onto a reachable platform or uphill slope without teleport-pop
    if (verticalVelocity <= 0 && position.y < groundHeight - 1e-4) {
      const steppedY = Math.min(groundHeight, position.y + this.stepUpSpeed * dt);
      return {
        y: steppedY,
        verticalVelocity: 0,
        isGrounded: true,
        groundHeight,
      };
    }

    // Keep character smoothly grounded while walking/running down a valid slope without floating
    if (
      wasGrounded &&
      verticalVelocity <= 0 &&
      position.y > groundHeight &&
      maxStepDown > 0 &&
      position.y - groundHeight <= maxStepDown
    ) {
      return {
        y: groundHeight,
        verticalVelocity: 0,
        isGrounded: true,
        groundHeight,
      };
    }

    const nextVelocity = Math.max(maxFallSpeed, verticalVelocity + gravity * dt);
    const nextY = position.y + nextVelocity * dt;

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

/**
 * Liang-Barsky slab test for 2D segment intersection with an axis-aligned bounding box.
 */
function segmentIntersectsAABB2D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tMin = 0;
  let tMax = 1;

  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-8) {
      return q >= 0;
    }
    const r = q / p;
    if (p < 0) {
      if (r > tMax) return false;
      if (r > tMin) tMin = r;
    } else {
      if (r < tMin) return false;
      if (r < tMax) tMax = r;
    }
    return true;
  };

  return (
    clip(-dx, x1 - minX) &&
    clip(dx, maxX - x1) &&
    clip(-dz, z1 - minZ) &&
    clip(dz, maxZ - z1)
  );
}
