import { Vector3 } from "@babylonjs/core";

export interface WalkablePlatform {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly topY: number;
}

export interface VerticalPhysicsResult {
  readonly y: number;
  readonly verticalVelocity: number;
  readonly isGrounded: boolean;
  readonly groundHeight: number;
}

export class GroundPhysics {
  private readonly baseGroundY: number;
  private readonly platforms: WalkablePlatform[] = [];
  private readonly stepUpTolerance = 0.25;

  constructor(baseGroundY = 0) {
    this.baseGroundY = baseGroundY;
  }

  public addPlatform(platform: WalkablePlatform): void {
    this.platforms.push(platform);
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

  public clampToWorldBounds(position: Vector3, maxRadius: number): void {
    const distSq = position.x * position.x + position.z * position.z;
    if (distSq > maxRadius * maxRadius) {
      const dist = Math.sqrt(distSq);
      const scale = maxRadius / dist;
      position.x *= scale;
      position.z *= scale;
    }
  }
}
