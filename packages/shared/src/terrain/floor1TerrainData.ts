import {
  FLOOR_01_TERRAIN_SEED,
  fbm2D,
  getFloor1TerrainHeightAt,
  getFloor1TerrainSampleAt,
  getForestStreamX,
  getSilverbrookRiverX,
  type Floor1TerrainMaterialProfileId,
} from "./floor1TerrainHeight.js";

export type Floor1TerrainLayerId =
  | "grass"
  | "dirt"
  | "rock"
  | "limestone"
  | "sand"
  | "gravel"
  | "wet_soil"
  | "riverbed";

export interface Floor1WaterBodyDef {
  readonly id: string;
  readonly name: string;
  readonly kind: "river" | "lake" | "stream";
  readonly waterLevel: number;
  readonly colliderRadius: number;
  readonly centerX?: number;
  readonly centerZ?: number;
  readonly radius?: number;
  readonly minZ?: number;
  readonly maxZ?: number;
  readonly halfWidth?: number;
}

export const FLOOR_01_TERRAIN_MAX_SLOPE = 0.85;
export const FLOOR_01_CHUNK_SIZE = 32;
export const FLOOR_01_LOD_DISTANCES = { lod0: 72, lod1: 150 } as const;
export const FLOOR_01_LOD_RESOLUTIONS = { lod0: 17, lod1: 9, lod2: 5 } as const;

export const FLOOR_01_TERRAIN_BOUNDS = {
  minX: -96,
  maxX: 96,
  minZ: -64,
  maxZ: 160,
} as const;

export const FLOOR_01_WATER_BODIES: readonly Floor1WaterBodyDef[] = [
  {
    id: "water_mirrowater_lake",
    name: "Mirrowater Lake",
    kind: "lake",
    waterLevel: -0.45,
    colliderRadius: 8.5,
    centerX: -50,
    centerZ: 78,
    radius: 13.5,
  },
  {
    id: "water_silverbrook_river",
    name: "Silverbrook River",
    kind: "river",
    waterLevel: -0.35,
    colliderRadius: 4.2,
    minZ: 16,
    maxZ: 128,
    halfWidth: 6.0,
  },
  {
    id: "water_lumina_stream",
    name: "Lumina Forest Stream",
    kind: "stream",
    waterLevel: -0.25,
    colliderRadius: 1.8,
    minZ: 68,
    maxZ: 112,
    halfWidth: 2.8,
  },
];

export interface Floor1TerrainColliderDef {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly maxY: number;
}

/**
 * Deterministic water-boundary cylinder colliders shared between client
 * TerrainColliderManager and authoritative ServerPhysicsWorld.
 */
export function getFloor1WaterBoundaryColliders(
  waterBodies: readonly Floor1WaterBodyDef[] = FLOOR_01_WATER_BODIES,
): Floor1TerrainColliderDef[] {
  const out: Floor1TerrainColliderDef[] = [];
  for (const body of waterBodies) {
    if (body.kind === "lake") {
      out.push({
        id: `terrain_collider_${body.id}`,
        x: body.centerX ?? 0,
        z: body.centerZ ?? 0,
        radius: body.colliderRadius,
        maxY: 2.5,
      });
    } else if (body.kind === "river") {
      const minZ = body.minZ ?? 16;
      const maxZ = body.maxZ ?? 128;
      for (let z = minZ + 8; z <= maxZ - 8; z += 12) {
        out.push({
          id: `terrain_collider_${body.id}_${z}`,
          x: getSilverbrookRiverX(z),
          z,
          radius: body.colliderRadius,
          maxY: 1.8,
        });
      }
    } else {
      const minZ = body.minZ ?? 68;
      const maxZ = body.maxZ ?? 112;
      for (let z = minZ + 6; z <= maxZ - 6; z += 10) {
        out.push({
          id: `terrain_collider_${body.id}_${z}`,
          x: getForestStreamX(z),
          z,
          radius: body.colliderRadius,
          maxY: 1.2,
        });
      }
    }
  }
  return out;
}

export function getFloor1WaterBodyAt(x: number, z: number): Floor1WaterBodyDef | null {
  for (const body of FLOOR_01_WATER_BODIES) {
    if (body.kind === "lake") {
      const cx = body.centerX ?? 0;
      const cz = body.centerZ ?? 0;
      const r = body.radius ?? 0;
      if (Math.hypot(x - cx, z - cz) <= r) return body;
    } else if (body.kind === "river") {
      if (z >= (body.minZ ?? 0) && z <= (body.maxZ ?? 0)) {
        const cx = getSilverbrookRiverX(z);
        if (Math.abs(x - cx) <= (body.halfWidth ?? 0)) return body;
      }
    } else if (body.kind === "stream") {
      if (z >= (body.minZ ?? 0) && z <= (body.maxZ ?? 0)) {
        const cx = getForestStreamX(z);
        if (Math.abs(x - cx) <= (body.halfWidth ?? 0)) return body;
      }
    }
  }
  return null;
}

export function getFloor1WaterLevelAt(x: number, z: number): number | null {
  return getFloor1WaterBodyAt(x, z)?.waterLevel ?? null;
}

export function getFloor1WaterDepthAt(
  x: number,
  z: number,
  seed: number = FLOOR_01_TERRAIN_SEED,
): number {
  const body = getFloor1WaterBodyAt(x, z);
  if (!body) return 0;
  const h = getFloor1TerrainHeightAt(x, z, seed);
  return Math.max(0, body.waterLevel - h);
}

export const FLOOR_01_MATERIAL_LAYERS_BY_PROFILE: Readonly<
  Record<Floor1TerrainMaterialProfileId, readonly Floor1TerrainLayerId[]>
> = {
  AETHELGARD_CITY: ["grass", "dirt", "limestone", "gravel", "rock"],
  EMERALD_OUTSKIRTS: ["grass", "dirt", "gravel", "sand", "riverbed", "wet_soil"],
  LUMINA_FOREST: ["grass", "dirt", "wet_soil", "rock", "riverbed"],
  ANCIENT_RUINS: ["limestone", "rock", "gravel", "sand", "dirt"],
};

/**
 * Deterministic material layer selection based on elevation, slope and biome profile.
 */
export function getFloor1TerrainLodLevel(
  distance: number,
  lod0Distance: number = FLOOR_01_LOD_DISTANCES.lod0,
  lod1Distance: number = FLOOR_01_LOD_DISTANCES.lod1,
): 0 | 1 | 2 {
  if (distance <= lod0Distance) return 0;
  if (distance <= lod1Distance) return 1;
  return 2;
}

export function getFloor1TerrainChunkCount(): number {
  const countX = Math.ceil((FLOOR_01_TERRAIN_BOUNDS.maxX - FLOOR_01_TERRAIN_BOUNDS.minX) / FLOOR_01_CHUNK_SIZE);
  const countZ = Math.ceil((FLOOR_01_TERRAIN_BOUNDS.maxZ - FLOOR_01_TERRAIN_BOUNDS.minZ) / FLOOR_01_CHUNK_SIZE);
  return countX * countZ;
}

export function selectFloor1TerrainLayer(
  x: number,
  z: number,
  seed: number = FLOOR_01_TERRAIN_SEED,
): Floor1TerrainLayerId {
  const sample = getFloor1TerrainSampleAt(x, z, seed);
  const layers = FLOOR_01_MATERIAL_LAYERS_BY_PROFILE[sample.materialProfileId];
  const has = (layer: Floor1TerrainLayerId) => layers.includes(layer);
  const pick = (...candidates: Floor1TerrainLayerId[]): Floor1TerrainLayerId => {
    for (const c of candidates) {
      if (has(c)) return c;
    }
    return layers[0] ?? "grass";
  };

  const water = getFloor1WaterBodyAt(x, z);
  if (sample.height < -0.75 || (water && sample.height < water.waterLevel - 0.15)) {
    return pick("riverbed", "wet_soil", "sand", "gravel");
  }
  if (sample.height < -0.2 || (water && sample.height < water.waterLevel + 0.35)) {
    return pick("wet_soil", "sand", "gravel", "dirt");
  }
  if (sample.slope > 0.58) {
    return pick("rock", "limestone", "gravel");
  }
  if (sample.materialProfileId === "ANCIENT_RUINS") {
    if (sample.height > 2.2 || sample.slope > 0.3) return pick("limestone", "rock", "gravel");
    return pick("gravel", "dirt", "sand");
  }
  if (sample.materialProfileId === "LUMINA_FOREST") {
    if (sample.slope > 0.32) return pick("rock", "dirt", "grass");
    const n = fbm2D(x * 0.12, z * 0.12, seed + 301, 2);
    return n > 0.62 ? pick("dirt", "wet_soil", "grass") : pick("grass", "wet_soil", "dirt");
  }
  if (sample.materialProfileId === "AETHELGARD_CITY") {
    if (sample.slope > 0.3) return pick("limestone", "rock", "gravel");
    const n = fbm2D(x * 0.1, z * 0.1, seed + 211, 2);
    return n > 0.64 ? pick("dirt", "gravel", "grass") : pick("grass", "limestone", "dirt");
  }
  // EMERALD_OUTSKIRTS
  if (sample.slope > 0.36) return pick("limestone", "gravel", "rock", "dirt");
  if (sample.height > 3.6) return pick("gravel", "dirt", "grass");
  const n = fbm2D(x * 0.09 + 4.2, z * 0.09 - 1.7, seed + 401, 2);
  if (n > 0.66) return pick("dirt", "gravel", "grass");
  if (n < 0.34) return pick("grass", "wet_soil", "dirt");
  return pick("grass", "dirt", "gravel");
}
