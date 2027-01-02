import {
  constrainHorizontalStepToWalkableSlope,
  FLOOR_01_LABYRINTH_BOUNDS,
  FLOOR_01_LABYRINTH_BOX_COLLIDERS,
  FLOOR_01_TERRAIN_MAX_SLOPE,
  FLOOR_01_TERRAIN_SEED,
  getFloor1FoliageColliders,
  getFloor1TerrainHeightAt,
  getFloor1TerrainSlopeAt,
  getFloor1WaterBoundaryColliders,
} from "@infinite-realm/shared";
import {
  DUNGEON_BOUNDS,
  DUNGEON_GATE_COLLIDERS,
  DUNGEON_STATIC_BOX_COLLIDERS,
  FLOOR_01_BOUNDS,
  FLOOR_01_BOX_COLLIDERS,
  FLOOR_01_CYLINDER_COLLIDERS,
  FLOOR_01_PLATFORMS,
  MOVEMENT_PHYSICS_CONFIG,
  type SimBoxCollider,
  type SimCylinderCollider,
  type SimWalkablePlatform,
  type SimWorldBounds,
} from "../config/WorldSimulationConfig.js";

export interface Vec3Mutable {
  x: number;
  y: number;
  z: number;
}

export interface ServerTerrainHeightProvider {
  readonly getHeightAt: (x: number, z: number) => number;
  readonly getSlopeAt: (x: number, z: number) => number;
}

/**
 * Pure TypeScript, Babylon-free port of GroundPhysics for authoritative server simulation.
 * Guarantees server movement collision, shared deterministic Floor 1 terrain elevation/slope,
 * WalkablePlatform stepping, WorldBounds clamping, and Line-of-Sight checks match client physics.
 */
export class ServerPhysicsWorld {
  private readonly baseGroundY = 0;
  private readonly terrainProvider: ServerTerrainHeightProvider | null;
  private readonly bounds: SimWorldBounds;
  private readonly boxes: SimBoxCollider[];
  private readonly cylinders: SimCylinderCollider[];
  private readonly platforms: SimWalkablePlatform[];

  constructor(
    bounds: SimWorldBounds,
    boxes: readonly SimBoxCollider[],
    cylinders: readonly SimCylinderCollider[],
    platforms: readonly SimWalkablePlatform[],
    terrainProvider: ServerTerrainHeightProvider | null = null,
  ) {
    this.bounds = bounds;
    this.boxes = [...boxes];
    this.cylinders = [...cylinders];
    this.platforms = [...platforms];
    this.terrainProvider = terrainProvider;
  }

  public static createOverworldFloor1(seed: number = FLOOR_01_TERRAIN_SEED): ServerPhysicsWorld {
    const waterColliders: readonly SimCylinderCollider[] = getFloor1WaterBoundaryColliders();
    const foliageColliders: readonly SimCylinderCollider[] = getFloor1FoliageColliders();
    return new ServerPhysicsWorld(
      FLOOR_01_BOUNDS,
      FLOOR_01_BOX_COLLIDERS,
      [...FLOOR_01_CYLINDER_COLLIDERS, ...waterColliders, ...foliageColliders],
      FLOOR_01_PLATFORMS,
      {
        getHeightAt: (x, z) => getFloor1TerrainHeightAt(x, z, seed),
        getSlopeAt: (x, z) => getFloor1TerrainSlopeAt(x, z, seed),
      },
    );
  }

  public static createDungeonInstance(
    gateSanctuaryOpen = false,
    gateBossOpen = false,
  ): ServerPhysicsWorld {
    const boxes: SimBoxCollider[] = [...DUNGEON_STATIC_BOX_COLLIDERS];
    if (!gateSanctuaryOpen && DUNGEON_GATE_COLLIDERS.dungeon_gate_sanctuary) {
      boxes.push(DUNGEON_GATE_COLLIDERS.dungeon_gate_sanctuary);
    }
    if (!gateBossOpen && DUNGEON_GATE_COLLIDERS.dungeon_gate_boss) {
      boxes.push(DUNGEON_GATE_COLLIDERS.dungeon_gate_boss);
    }
    return new ServerPhysicsWorld(DUNGEON_BOUNDS, boxes, [], [], null);
  }

  public static createLabyrinthFloor1(): ServerPhysicsWorld {
    return new ServerPhysicsWorld(
      FLOOR_01_LABYRINTH_BOUNDS,
      FLOOR_01_LABYRINTH_BOX_COLLIDERS,
      [],
      [],
      null,
    );
  }

  public getTerrainHeightAt(x: number, z: number): number {
    return this.terrainProvider ? this.terrainProvider.getHeightAt(x, z) : this.baseGroundY;
  }

  public constrainToWalkableSlope(
    pos: Vec3Mutable,
    previousX: number,
    previousZ: number,
    maxSlope = FLOOR_01_TERRAIN_MAX_SLOPE,
  ): boolean {
    if (!this.terrainProvider) return false;
    const provider = this.terrainProvider;
    const res = constrainHorizontalStepToWalkableSlope({
      previousX,
      previousZ,
      targetX: pos.x,
      targetZ: pos.z,
      maxSlope,
      getHeightAt: provider.getHeightAt,
      getSlopeAt: provider.getSlopeAt,
    });
    pos.x = res.x;
    pos.z = res.z;
    return res.blocked;
  }

  public removeBoxCollider(id: string): void {
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      if (this.boxes[i]?.id === id) {
        this.boxes.splice(i, 1);
      }
    }
  }

  public hasLineOfSightXZ(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    minBlockingHeight = 1.6,
  ): boolean {
    for (const box of this.boxes) {
      if (box.maxY < minBlockingHeight) continue;
      if (segmentIntersectsAABB2D(x1, z1, x2, z2, box.minX, box.maxX, box.minZ, box.maxZ)) {
        return false;
      }
    }
    return true;
  }

  public getGroundHeightAt(x: number, z: number, currentY: number, radius = 0.25): number {
    let highest = this.getTerrainHeightAt(x, z);
    const margin = Math.min(radius, 0.18);
    for (const p of this.platforms) {
      if (!isInsidePlatform(p, x, z, margin)) continue;
      const stepUp = p.maxStepUp ?? MOVEMENT_PHYSICS_CONFIG.defaultStepUpTolerance;
      if (currentY + stepUp >= p.topY && p.topY > highest) {
        highest = p.topY;
      }
    }
    return highest;
  }

  public resolveHorizontalCollisions(pos: Vec3Mutable, radius: number): boolean {
    let collided = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const box of this.boxes) {
        if (pos.y >= box.maxY - 0.15) continue;
        if (resolveBoxPush(pos, box.minX, box.maxX, box.minZ, box.maxZ, radius)) {
          collided = true;
        }
      }
      for (const cyl of this.cylinders) {
        if (pos.y >= cyl.maxY - 0.15) continue;
        if (resolveCylinderPush(pos, cyl.x, cyl.z, cyl.radius, radius)) {
          collided = true;
        }
      }
      for (const p of this.platforms) {
        const stepUp = p.maxStepUp ?? MOVEMENT_PHYSICS_CONFIG.defaultStepUpTolerance;
        if (pos.y + stepUp >= p.topY) continue;
        if (p.cylinderRadius !== undefined) {
          const cx = (p.minX + p.maxX) / 2;
          const cz = (p.minZ + p.maxZ) / 2;
          if (resolveCylinderPush(pos, cx, cz, p.cylinderRadius, radius)) collided = true;
        } else if (resolveBoxPush(pos, p.minX, p.maxX, p.minZ, p.maxZ, radius)) {
          collided = true;
        }
      }
    }
    return collided;
  }

  public stepVertical(
    pos: Vec3Mutable,
    vy: number,
    colliderRadius: number,
    dt: number,
    wasGrounded = false,
    maxStepDown = 0,
  ): { readonly y: number; readonly vy: number; readonly grounded: boolean } {
    const groundY = this.getGroundHeightAt(pos.x, pos.z, pos.y, colliderRadius);
    if (vy <= 0 && pos.y < groundY - 1e-4) {
      const steppedY = Math.min(groundY, pos.y + MOVEMENT_PHYSICS_CONFIG.stepUpSpeed * dt);
      return { y: steppedY, vy: 0, grounded: true };
    }
    if (
      wasGrounded &&
      vy <= 0 &&
      pos.y > groundY &&
      maxStepDown > 0 &&
      pos.y - groundY <= maxStepDown
    ) {
      return { y: groundY, vy: 0, grounded: true };
    }
    const nextVy = Math.max(
      MOVEMENT_PHYSICS_CONFIG.maxFallSpeed,
      vy + MOVEMENT_PHYSICS_CONFIG.gravity * dt,
    );
    const nextY = pos.y + nextVy * dt;
    if (nextY <= groundY + MOVEMENT_PHYSICS_CONFIG.groundedEpsilon && nextVy <= 0) {
      return { y: groundY, vy: 0, grounded: true };
    }
    return { y: Math.max(groundY, nextY), vy: nextVy, grounded: false };
  }

  public clampToBounds(pos: Vec3Mutable): void {
    pos.x = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, pos.x));
    pos.z = Math.max(this.bounds.minZ, Math.min(this.bounds.maxZ, pos.z));
  }
}

function isInsidePlatform(p: SimWalkablePlatform, x: number, z: number, margin: number): boolean {
  if (p.cylinderRadius !== undefined) {
    const cx = (p.minX + p.maxX) / 2;
    const cz = (p.minZ + p.maxZ) / 2;
    const r = p.cylinderRadius + margin;
    const dx = x - cx;
    const dz = z - cz;
    return dx * dx + dz * dz <= r * r;
  }
  return (
    x >= p.minX - margin &&
    x <= p.maxX + margin &&
    z >= p.minZ - margin &&
    z <= p.maxZ + margin
  );
}

function resolveBoxPush(
  pos: Vec3Mutable,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  radius: number,
): boolean {
  const closestX = Math.max(minX, Math.min(pos.x, maxX));
  const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return false;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
  } else {
    const penL = Math.abs(pos.x - minX);
    const penR = Math.abs(maxX - pos.x);
    const penB = Math.abs(pos.z - minZ);
    const penF = Math.abs(maxZ - pos.z);
    const m = Math.min(penL, penR, penB, penF);
    if (m === penL) pos.x = minX - radius;
    else if (m === penR) pos.x = maxX + radius;
    else if (m === penB) pos.z = minZ - radius;
    else pos.z = maxZ + radius;
  }
  return true;
}

function resolveCylinderPush(
  pos: Vec3Mutable,
  cx: number,
  cz: number,
  cylRadius: number,
  radius: number,
): boolean {
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const minDist = cylRadius + radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return false;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = minDist - dist;
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
  } else {
    pos.x += minDist;
  }
  return true;
}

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
    if (Math.abs(p) < 1e-8) return q >= 0;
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
