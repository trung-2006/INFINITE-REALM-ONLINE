import {
  FLOOR_01_CITY_BOX_COLLIDERS,
  type SharedBoxCollider,
} from "@infinite-realm/shared";
import type { TerrainHeightProvider } from "../../terrain/TerrainHeightProvider";
import type {
  FoliageBiomeId,
  FoliageChunkData,
  FoliageDefinition,
  FoliagePlacement,
  FoliageSpeciesId,
} from "./FoliageTypes";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TREE_SPECIES = new Set<FoliageSpeciesId>([
  "CITY_BLOSSOM_TREE",
  "CITY_CYPRESS_TREE",
  "OUTSKIRTS_OAK_TREE",
  "OUTSKIRTS_BIRCH_TREE",
  "LUMINA_ELDER_TREE",
  "LUMINA_SPIRIT_PINE",
  "RUINS_DEAD_TREE",
]);

function isTreeSpecies(s: FoliageSpeciesId): boolean {
  return TREE_SPECIES.has(s);
}

function hitsBox(boxes: readonly SharedBoxCollider[], x: number, z: number, pad: number): boolean {
  for (const b of boxes) {
    if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
      return true;
    }
  }
  return false;
}

function isExcludedPosition(
  biome: FoliageBiomeId,
  species: FoliageSpeciesId,
  x: number,
  z: number,
  heightProvider: TerrainHeightProvider,
): boolean {
  const isLarge = isTreeSpecies(species) || species === "MOSSY_BOULDER" || species === "FALLEN_LOG";

  // 1. Never place underwater or on steep cliffs
  if (heightProvider.isWaterAt(x, z)) return true;
  const slope = heightProvider.getSlopeAt(x, z);
  if (slope > (isLarge ? 0.58 : 0.78)) return true;

  // 2. Keep main merchant road (z in [28, 126]) & Dungeon Gate courtyard completely clear
  if (z >= 28 && z <= 126 && Math.abs(x) < (isLarge ? 10.5 : 6.2)) return true;
  if (z >= 106 && z <= 128 && Math.abs(x) < (isLarge ? 15.0 : 9.5)) return true;

  // 3. Keep Outskirts Pond (-22, 52, r=11), Windmill (24, 50, r=7), Wolf Meadow (8, 56), Shrine (20, 88) clear
  if (Math.hypot(x - -22, z - 52) < 12.2) return true;
  if (Math.hypot(x - 24, z - 50) < 7.2) return true;
  if (isLarge && Math.hypot(x - 8, z - 56) < 10.0) return true;
  if (Math.hypot(x - 20, z - 88) < 7.5) return true;

  // 4. Sanctuary Capital rules: preserve Central Plaza, roads, avenues, doorways, landmarks & buildings
  if (biome === "SANCTUARY_CAPITAL") {
    // Keep playable Central Plaza core clear of new large trees; allow only peripheral small shrubs/flowers
    if (x >= -36 && x <= 36 && z >= -32 && z <= 34) {
      if (isLarge) return true;
      if (Math.hypot(x, z - 2) < 15.5) return true; // Central Sun Mosaic plaza
      if (Math.abs(x) < 6.0 || Math.abs(z - 2) < 5.0) return true; // Main cross boulevards
    }
    // Keep Grand Royal Avenue (x in [-17, 17], z < -28), Cross-Boulevard (z in [-5, 9]), Ring Roads clear
    if (Math.abs(x) < (isLarge ? 18.5 : 13.5) && z < -28) return true;
    if (Math.abs(z - 2) < (isLarge ? 8.5 : 5.5)) return true;
    if (Math.abs(z - -48) < (isLarge ? 11.0 : 8.5)) return true;
    if (Math.abs(z - -152) < (isLarge ? 10.0 : 7.5)) return true;
    if (Math.abs(z - -345) < (isLarge ? 10.5 : 8.0)) return true;
    if (Math.abs(x - -255) < (isLarge ? 11.0 : 8.5) && z < 16 && z > -425) return true;
    if (Math.abs(x - 115) < (isLarge ? 10.5 : 8.0) && z < -45 && z > -210) return true;
    // Keep Citadel, Cathedral, and Market forecourts open
    if (Math.hypot(x, z - -485) < 42) return true;
    if (Math.hypot(x - -145, z - -365) < 30) return true;
    if (Math.abs(x - 115) < 40 && Math.abs(z - -235) < 34) return true;
    // Never overlap any city building, wall, or landmark collider
    if (hitsBox(FLOOR_01_CITY_BOX_COLLIDERS, x, z, isLarge ? 3.8 : 1.6)) return true;
  }

  return false;
}

function getScaleAndColor(
  species: FoliageSpeciesId,
  biome: FoliageBiomeId,
  rng: () => number,
): { sx: number; sy: number; sz: number; r: number; g: number; b: number } {
  const s = 0.78 + rng() * 0.52;
  const tint = 0.86 + rng() * 0.28;

  if (species === "WILDFLOWER_PATCH" || species === "CITY_FLOWER_BED") {
    const palettes: readonly [number, number, number][] = [
      [1.0, 0.86, 0.35],
      [0.98, 0.62, 0.78],
      [0.62, 0.84, 1.0],
      [1.0, 0.96, 0.86],
    ];
    const p = palettes[Math.floor(rng() * palettes.length)]!;
    return { sx: s, sy: 0.8 + rng() * 0.45, sz: s, r: p[0], g: p[1], b: p[2] };
  }

  if (species === "LUMINA_MUSHROOM") {
    const cyan = rng() > 0.4;
    return {
      sx: 0.7 + rng() * 0.65,
      sy: 0.7 + rng() * 0.75,
      sz: 0.7 + rng() * 0.65,
      r: cyan ? 0.55 : 0.85,
      g: cyan ? 0.95 : 0.55,
      b: 1.0,
    };
  }

  if (species === "GRASS_CLUSTER" && biome === "ANCIENT_RUINS") {
    return { sx: s, sy: 0.65 + rng() * 0.45, sz: s, r: 0.82 * tint, g: 0.78 * tint, b: 0.54 * tint };
  }

  if (isTreeSpecies(species)) {
    const hScale = 0.82 + rng() * 0.56;
    const wScale = 0.84 + rng() * 0.38;
    return { sx: wScale, sy: hScale, sz: wScale, r: tint, g: tint, b: tint };
  }

  return { sx: s, sy: 0.8 + rng() * 0.45, sz: s, r: tint, g: tint, b: tint };
}

/**
 * Deterministically generates chunked foliage placements grounded directly on
 * TerrainHeightProvider (height + surface normal tilt + water/slope/road exclusion).
 */
export function generateFloor1FoliageChunks(
  definition: FoliageDefinition,
  heightProvider: TerrainHeightProvider,
): readonly FoliageChunkData[] {
  const rng = mulberry32(definition.seed);
  const chunkMap = new Map<string, { cx: number; cz: number; list: FoliagePlacement[] }>();

  const pushPlacement = (p: FoliagePlacement): void => {
    const cx = Math.floor(p.x / definition.chunkSize);
    const cz = Math.floor(p.z / definition.chunkSize);
    const key = `${cx}_${cz}`;
    let entry = chunkMap.get(key);
    if (!entry) {
      entry = { cx, cz, list: [] };
      chunkMap.set(key, entry);
    }
    entry.list.push(p);
  };

  // 1. Deterministic shared collidable hero trees & mossy boulders (guaranteed 1-to-1 with ServerPhysicsWorld)
  for (const hero of definition.heroNodes) {
    const y = heightProvider.getHeightAt(hero.x, hero.z);
    const n = heightProvider.getNormalAt(hero.x, hero.z);
    pushPlacement({
      species: hero.kind,
      biome: hero.biome,
      x: hero.x,
      y,
      z: hero.z,
      rotY: hero.rotY,
      tiltX: hero.kind === "MOSSY_BOULDER" ? n.z * 0.35 : n.z * 0.12,
      tiltZ: hero.kind === "MOSSY_BOULDER" ? -n.x * 0.35 : -n.x * 0.12,
      scaleX: hero.scale,
      scaleY: hero.scale,
      scaleZ: hero.scale,
      colorR: 1,
      colorG: 1,
      colorB: 1,
    });
  }

  // 2. Biome-budgeted deterministic procedural scatter
  for (const budget of definition.biomes) {
    const speciesEntries = Object.entries(budget.speciesCounts) as [FoliageSpeciesId, number][];
    for (const [species, targetCount] of speciesEntries) {
      let placed = 0;
      const maxAttempts = targetCount * 8;
      for (let attempt = 0; attempt < maxAttempts && placed < targetCount; attempt++) {
        let u = rng();
        let v = rng();
        // In Emerald Outskirts, ramp tree density smoothly toward Lumina Forest (z -> 70)
        if (budget.biome === "EMERALD_OUTSKIRTS" && isTreeSpecies(species)) {
          v = Math.pow(v, 0.72);
        }
        const x = budget.minX + u * (budget.maxX - budget.minX);
        const z = budget.minZ + v * (budget.maxZ - budget.minZ);
        if (isExcludedPosition(budget.biome, species, x, z, heightProvider)) {
          continue;
        }
        const y = heightProvider.getHeightAt(x, z);
        const n = heightProvider.getNormalAt(x, z);
        const sc = getScaleAndColor(species, budget.biome, rng);
        const tiltFactor = isTreeSpecies(species) ? 0.12 : 0.45;
        pushPlacement({
          species,
          biome: budget.biome,
          x,
          y,
          z,
          rotY: rng() * Math.PI * 2,
          tiltX: n.z * tiltFactor,
          tiltZ: -n.x * tiltFactor,
          scaleX: sc.sx,
          scaleY: sc.sy,
          scaleZ: sc.sz,
          colorR: sc.r,
          colorG: sc.g,
          colorB: sc.b,
        });
        placed++;
      }
    }
  }

  const chunks: FoliageChunkData[] = [];
  for (const [chunkId, data] of chunkMap.entries()) {
    chunks.push({
      chunkId,
      chunkX: data.cx,
      chunkZ: data.cz,
      centerX: (data.cx + 0.5) * definition.chunkSize,
      centerZ: (data.cz + 0.5) * definition.chunkSize,
      placements: data.list,
    });
  }
  return chunks;
}
