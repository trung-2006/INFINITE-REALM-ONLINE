/**
 * Task 019-E — Deterministic Floor 1 (Aethelgard) terrain height field.
 *
 * Pure TypeScript (no Babylon / DOM dependency) so it can be unit-tested in Node and
 * reused by client physics, terrain meshing, water placement and future server terrain sync.
 *
 * Design contract:
 * - Gameplay corridor (city plateau, merchant road, wolf meadow, pond/pier, windmill,
 *   forest shrine clearing, dungeon courtyard) is deterministically flattened to y = 0,
 *   preserving all Task 017 spawns, portals, NPCs, enemies and authoritative y = 0 physics.
 * - Surrounding landscape has real multi-scale elevation: rolling hills, valleys, limestone
 *   ridges, Silverbrook river valley, Mirrowater lake basin and Ancient Ruins plateau.
 */

export type Floor1TerrainMaterialProfileId =
  | "AETHELGARD_CITY"
  | "EMERALD_OUTSKIRTS"
  | "LUMINA_FOREST"
  | "ANCIENT_RUINS";

export type Floor1TerrainZoneKey =
  | "SANCTUARY_CAPITAL"
  | "EMERALD_OUTSKIRTS"
  | "LUMINA_MYSTIC_FOREST"
  | "ANCIENT_RUINS";

export const FLOOR_01_TERRAIN_SEED = 1019;
export const FLOOR_01_TERRAIN_WIDTH = 190;
export const FLOOR_01_TERRAIN_DEPTH = 220;
export const FLOOR_01_TERRAIN_CENTER_Z = 46;

export const FLOOR_01_MIRROWATER_LAKE_CENTER = { x: -50, z: 78, radius: 13.5 } as const;
export const FLOOR_01_FOREST_STREAM_RANGE = { minZ: 68, maxZ: 112, halfWidth: 4.2 } as const;

export function getSilverbrookRiverX(z: number): number {
  return -42 + Math.sin(z * 0.085) * 6.5;
}

export function getForestStreamX(z: number): number {
  return 46 + Math.sin(z * 0.19) * 3.2;
}

export function getFloor1TerrainZoneKey(x: number, z: number): Floor1TerrainZoneKey {
  if (z >= 106) return "ANCIENT_RUINS";
  if (z >= 70) return "LUMINA_MYSTIC_FOREST";
  if (x >= -38 && x <= 38 && z <= 36) return "SANCTUARY_CAPITAL";
  return "EMERALD_OUTSKIRTS";
}

export function getFloor1TerrainMaterialProfile(
  x: number,
  z: number,
): Floor1TerrainMaterialProfileId {
  switch (getFloor1TerrainZoneKey(x, z)) {
    case "SANCTUARY_CAPITAL":
      return "AETHELGARD_CITY";
    case "LUMINA_MYSTIC_FOREST":
      return "LUMINA_FOREST";
    case "ANCIENT_RUINS":
      return "ANCIENT_RUINS";
    default:
      return "EMERALD_OUTSKIRTS";
  }
}

function hash2(ix: number, iz: number, seed: number): number {
  let h =
    Math.imul(ix | 0, 374761393) ^
    Math.imul(iz | 0, 668265263) ^
    Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function smoothCurve(t: number): number {
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothStep(edge0: number, edge1: number, value: number): number {
  if (edge0 === edge1) return value < edge0 ? 0 : 1;
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothCurve(x - ix);
  const fz = smoothCurve(z - iz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fz;
}

export function fbm2D(
  x: number,
  z: number,
  seed: number,
  octaves = 4,
  lacunarity = 2.0,
  gain = 0.5,
): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * frequency, z * frequency, seed + i * 97) * amplitude;
    norm += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

function rectFlattenMask(
  x: number,
  z: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  falloff: number,
): number {
  const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0;
  const dz = z < minZ ? minZ - z : z > maxZ ? z - maxZ : 0;
  const d = Math.hypot(dx, dz);
  return 1 - smoothStep(0, falloff, d);
}

function discFlattenMask(x: number, z: number, cx: number, cz: number, radius: number, falloff: number): number {
  const d = Math.hypot(x - cx, z - cz);
  return 1 - smoothStep(radius, radius + falloff, d);
}

function segmentFlattenMask(
  x: number,
  z: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  halfWidth: number,
  falloff: number,
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? clamp01(((x - x1) * vx + (z - z1) * vz) / lenSq) : 0;
  const px = x1 + vx * t;
  const pz = z1 + vz * t;
  const d = Math.hypot(x - px, z - pz);
  return 1 - smoothStep(halfWidth, halfWidth + falloff, d);
}

function getMerchantRoadX(z: number): number {
  if (z <= 34) return 0;
  return 1.6 * Math.sin((z - 34) * 0.105);
}

/**
 * Returns deterministic terrain height (Y) for Floor 1 — Aethelgard at world (x, z).
 */
export function getFloor1TerrainHeightAt(
  x: number,
  z: number,
  seed: number = FLOOR_01_TERRAIN_SEED,
): number {
  // 1. Multi-scale base landscape: rolling hills + valleys
  const rolling =
    (fbm2D(x * 0.022 + 11.7, z * 0.022 - 4.3, seed, 4) - 0.5) * 2 * 5.4;
  const broadValley =
    (fbm2D(x * 0.011 - 23.1, z * 0.011 + 7.7, seed + 19, 3) - 0.5) * 2 * 3.2;
  let height = rolling + broadValley;

  // 2. Limestone ridge formations on outer east / west flanks
  const ridgeRaw = valueNoise2D(x * 0.017 + 31.3, z * 0.017 - 12.7, seed + 47);
  const ridge = Math.pow(1 - Math.abs(ridgeRaw * 2 - 1), 2.4);
  const outerFlank = smoothStep(26, 58, Math.abs(x));
  height += ridge * 7.2 * outerFlank;

  // 3. Ancient Ruins plateau (north, outside the flat dungeon courtyard corridor)
  const ruinsPlateau = smoothStep(104, 132, z) * smoothStep(72, 38, Math.abs(x));
  height += ruinsPlateau * 3.6;
  const cliffBand = smoothStep(108, 114, z) * (1 - smoothStep(116, 124, z)) * smoothStep(20, 30, Math.abs(x));
  height += cliffBand * 2.4;

  // 4. Mirrowater Lake basin
  const lakeD = Math.hypot(x - FLOOR_01_MIRROWATER_LAKE_CENTER.x, z - FLOOR_01_MIRROWATER_LAKE_CENTER.z);
  if (lakeD < FLOOR_01_MIRROWATER_LAKE_CENTER.radius + 7) {
    const basin = 1 - smoothStep(4, FLOOR_01_MIRROWATER_LAKE_CENTER.radius + 7, lakeD);
    height = height * (1 - basin * 0.85) - 2.25 * basin;
  }

  // 5. Silverbrook River valley carving
  if (z >= 8 && z <= 132) {
    const riverD = Math.abs(x - getSilverbrookRiverX(z));
    if (riverD < 13) {
      const riverMask = 1 - smoothStep(3.2, 13, riverD);
      height = height * (1 - riverMask) - 1.95 * riverMask;
    }
  }

  // 6. Forest stream channel
  if (z >= FLOOR_01_FOREST_STREAM_RANGE.minZ && z <= FLOOR_01_FOREST_STREAM_RANGE.maxZ) {
    const streamD = Math.abs(x - getForestStreamX(z));
    if (streamD < 6.5) {
      const streamMask = 1 - smoothStep(1.2, 6.5, streamD);
      height = height * (1 - streamMask) - 0.85 * streamMask;
    }
  }

  // 7. Gameplay-safe flatten masks (preserve Task 017 runtime coordinates at y = 0
  //    and flatten the full 700m x 700m Sanctuary Capital plateau z <= 26 without affecting z > 34)
  const cityMask = rectFlattenMask(x, z, -42, 42, -36, 38, 9);
  const sanctuaryCapitalPlateauMask = rectFlattenMask(x, z, -352, 352, -670, 26, 6);
  const roadX = getMerchantRoadX(z);
  const roadMask =
    z >= -36 && z <= 132
      ? 1 - smoothStep(9.5, 21.5, Math.abs(x - roadX))
      : 0;
  const pondMask = discFlattenMask(x, z, -19, 52, 15, 9);
  const windmillMask = discFlattenMask(x, z, 24, 50, 7, 6);
  const wolfMeadowMask = discFlattenMask(x, z, 8, 56, 16, 9);
  const shrineMask = discFlattenMask(x, z, 20, 88, 9, 7);
  const shrinePathMask = segmentFlattenMask(x, z, 2, 88, 20, 88, 5, 6);
  const dungeonCourtyardMask = discFlattenMask(x, z, 0, 115.5, 17, 8);

  const flatten = Math.max(
    cityMask,
    sanctuaryCapitalPlateauMask,
    roadMask,
    pondMask,
    windmillMask,
    wolfMeadowMask,
    shrineMask,
    shrinePathMask,
    dungeonCourtyardMask,
  );
  height *= 1 - flatten;

  // 8. Shallow basin under the existing Outskirts pond (keeps pier approach at y ~ 0)
  const pondD = Math.hypot(x + 23, z - 52);
  if (pondD < 9.0) {
    const pondBasin = 1 - smoothStep(6.5, 9.0, pondD);
    height -= 0.55 * pondBasin;
  }

  return Math.abs(height) < 1e-5 ? 0 : height;
}

export interface Floor1TerrainSample {
  readonly height: number;
  readonly slope: number;
  readonly normalX: number;
  readonly normalY: number;
  readonly normalZ: number;
  readonly zoneKey: Floor1TerrainZoneKey;
  readonly materialProfileId: Floor1TerrainMaterialProfileId;
}

export function getFloor1TerrainSampleAt(
  x: number,
  z: number,
  seed: number = FLOOR_01_TERRAIN_SEED,
): Floor1TerrainSample {
  const eps = 0.75;
  const height = getFloor1TerrainHeightAt(x, z, seed);
  const dhx =
    (getFloor1TerrainHeightAt(x + eps, z, seed) - getFloor1TerrainHeightAt(x - eps, z, seed)) /
    (2 * eps);
  const dhz =
    (getFloor1TerrainHeightAt(x, z + eps, seed) - getFloor1TerrainHeightAt(x, z - eps, seed)) /
    (2 * eps);
  const invLen = 1 / Math.hypot(dhx, 1, dhz);
  return {
    height,
    slope: Math.hypot(dhx, dhz),
    normalX: -dhx * invLen,
    normalY: invLen,
    normalZ: -dhz * invLen,
    zoneKey: getFloor1TerrainZoneKey(x, z),
    materialProfileId: getFloor1TerrainMaterialProfile(x, z),
  };
}

export function getFloor1TerrainSlopeAt(
  x: number,
  z: number,
  seed: number = FLOOR_01_TERRAIN_SEED,
): number {
  return getFloor1TerrainSampleAt(x, z, seed).slope;
}

export interface WalkableSlopeConstraintInput {
  readonly previousX: number;
  readonly previousZ: number;
  readonly targetX: number;
  readonly targetZ: number;
  readonly maxSlope: number;
  readonly getHeightAt: (x: number, z: number) => number;
  readonly getSlopeAt: (x: number, z: number) => number;
}

export interface WalkableSlopeConstraintResult {
  readonly blocked: boolean;
  readonly x: number;
  readonly z: number;
  readonly slid: boolean;
}

/**
 * Deterministic, frame-rate-independent walkable slope constraint shared between
 * client GroundPhysics and authoritative ServerPhysicsWorld.
 *
 * - Always allows flat or downhill movement (dh <= 0).
 * - Always allows uphill movement when both local terrain slope and directional
 *   climb slope (dh / horizontalDistance) stay within maxSlope.
 * - On steep uphill approach (> maxSlope), attempts a non-ascending contour slide
 *   along the slope tangent for diagonal input; reverts to previous XZ when pushing
 *   straight into a cliff or concave corner.
 */
export function constrainHorizontalStepToWalkableSlope(
  input: WalkableSlopeConstraintInput,
): WalkableSlopeConstraintResult {
  const { previousX, previousZ, targetX, targetZ, maxSlope, getHeightAt, getSlopeAt } = input;
  const dx = targetX - previousX;
  const dz = targetZ - previousZ;
  const horizDist = Math.hypot(dx, dz);
  if (horizDist < 1e-6) {
    return { blocked: false, x: targetX, z: targetZ, slid: false };
  }

  const fromH = getHeightAt(previousX, previousZ);
  const isSteepUphill = (toX: number, toZ: number): boolean => {
    const toH = getHeightAt(toX, toZ);
    const dh = toH - fromH;
    if (dh <= 1e-4) return false;
    const stepDist = Math.hypot(toX - previousX, toZ - previousZ);
    if (stepDist < 1e-6) return false;
    const directionalSlope = dh / stepDist;
    const targetSlope = getSlopeAt(toX, toZ);
    return targetSlope > maxSlope || directionalSlope > maxSlope;
  };

  const midX = previousX + dx * 0.5;
  const midZ = previousZ + dz * 0.5;
  if (!isSteepUphill(targetX, targetZ) && !isSteepUphill(midX, midZ)) {
    return { blocked: false, x: targetX, z: targetZ, slid: false };
  }

  // Attempt smooth non-ascending contour slide perpendicular to uphill gradient
  const eps = 0.5;
  const gx = getHeightAt(targetX + eps, targetZ) - getHeightAt(targetX - eps, targetZ);
  const gz = getHeightAt(targetX, targetZ + eps) - getHeightAt(targetX, targetZ - eps);
  const gLen = Math.hypot(gx, gz);
  if (gLen > 1e-6) {
    const ux = gx / gLen;
    const uz = gz / gLen;
    const uphillDot = dx * ux + dz * uz;
    if (uphillDot > 0) {
      const slideDx = dx - uphillDot * ux;
      const slideDz = dz - uphillDot * uz;
      const slideLen = Math.hypot(slideDx, slideDz);
      if (slideLen > horizDist * 0.2) {
        const sx = previousX + slideDx;
        const sz = previousZ + slideDz;
        const slideMidX = previousX + slideDx * 0.5;
        const slideMidZ = previousZ + slideDz * 0.5;
        if (
          getHeightAt(sx, sz) <= fromH + 1e-4 &&
          !isSteepUphill(sx, sz) &&
          !isSteepUphill(slideMidX, slideMidZ)
        ) {
          return { blocked: false, x: sx, z: sz, slid: true };
        }
      }
    }
  }

  return { blocked: true, x: previousX, z: previousZ, slid: false };
}
