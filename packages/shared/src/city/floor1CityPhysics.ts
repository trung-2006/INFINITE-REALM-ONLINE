/**
 * TASK 019-F-HF — Shared Single Source of Truth for Floor 1 Sanctuary Capital:
 * - True 700m x 700m footprint (x in [-350, 350], z in [-668, 32], zero z > 34 overlap)
 * - Controlled playable bounds across all 8 districts + Outskirts/Forest/Dungeon Gate
 * - Deterministic building footprints & exact client/server structural colliders
 *
 * Pure TypeScript (zero Babylon.js / DOM dependency) so @infinite-realm/web and
 * @infinite-realm/realtime share 100% identical collision geometry and bounds.
 */

export type SharedCityDistrictId =
  | "CENTRAL_PLAZA"
  | "GATE_DISTRICT"
  | "CRAFTING_DISTRICT"
  | "COMMERCIAL_DISTRICT"
  | "GUILD_DISTRICT"
  | "RESIDENTIAL_DISTRICT"
  | "CATHEDRAL_DISTRICT"
  | "ROYAL_DISTRICT";

export type SharedCityBuildingArchetype =
  | "MEDIEVAL_HOUSE"
  | "MULTI_FLOOR_TOWNHOUSE"
  | "SHOP"
  | "INN"
  | "BLACKSMITH_WORKSHOP"
  | "GUILD_HALL"
  | "WATCH_TOWER"
  | "CASTLE_KEEP"
  | "RELIGIOUS_CHAPEL"
  | "WAREHOUSE";

export type SharedCityRoofStyle =
  | "GABLE"
  | "HIPPED"
  | "SPIRE"
  | "DOME"
  | "BATTLEMENT"
  | "SHED";

export interface SharedBounds2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface SharedBoxCollider {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxY: number;
}

export interface SharedCylinderCollider {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly maxY: number;
}

export interface SharedWalkablePlatform {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly topY: number;
  readonly maxStepUp?: number;
  readonly cylinderRadius?: number;
}

export interface SharedCityBuildingBlueprint {
  readonly id: string;
  readonly districtId: SharedCityDistrictId;
  readonly archetype: SharedCityBuildingArchetype;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly floorHeight: number;
  readonly rotY: number;
  readonly roofStyle: SharedCityRoofStyle;
  readonly roofVariant: number;
  readonly wallVariant: number;
  readonly hasAwning: boolean;
  readonly hasBalcony: boolean;
  readonly hasChimney: boolean;
  readonly hasDormers: boolean;
  readonly hasTowerAnnex: boolean;
  readonly hasButtresses: boolean;
  readonly isPlayableCore: boolean;
}

export interface SharedCityDistrictBounds {
  readonly id: SharedCityDistrictId;
  readonly name: string;
  readonly displayName: string;
  readonly role: string;
  readonly bounds: SharedBounds2D;
  readonly centerX: number;
  readonly centerZ: number;
  readonly walkableTestPoint: { readonly x: number; readonly z: number };
  readonly isPlayableCore: boolean;
}

/** True 700m x 700m Sanctuary Capital footprint (maxX-minX = 700, maxZ-minZ = 700, maxZ = 32 <= 34). */
export const FLOOR_01_CITY_FOOTPRINT = {
  width: 700,
  depth: 700,
  bounds: {
    minX: -350,
    maxX: 350,
    minZ: -668,
    maxZ: 32,
  } as SharedBounds2D,
} as const;

/**
 * Controlled playable bounds covering all 8 Sanctuary Capital districts ([-344..344, -662..32])
 * plus Emerald Outskirts, Lumina Mystic Forest & Dungeon Gate ([-64..64, 34..124]).
 * Outskirts lateral guard boxes enforce x in [-64, 64] for z > 34.
 */
export const FLOOR_01_PLAYABLE_BOUNDS: SharedBounds2D = {
  minX: -344,
  maxX: 344,
  minZ: -662,
  maxZ: 124.0,
};

export const FLOOR_01_CITY_SEED = 101906;

export const FLOOR_01_CITY_DISTRICTS: readonly SharedCityDistrictBounds[] = [
  {
    id: "CENTRAL_PLAZA",
    name: "Sanctuary Central Plaza",
    displayName: "Sanctuary Central Plaza",
    role: "Player spawn, Sun Fountain, main crossroads, NPC Aeliana",
    bounds: { minX: -34, maxX: 34, minZ: -30, maxZ: 32 },
    centerX: 0,
    centerZ: 1,
    walkableTestPoint: { x: 0, z: -7 },
    isPlayableCore: true,
  },
  {
    id: "GATE_DISTRICT",
    name: "Northern Bastion & Gate District",
    displayName: "North Gate & Bastion",
    role: "Monumental North Gate to Emerald Outskirts, watchtowers, defensive walls",
    bounds: { minX: -140, maxX: 140, minZ: 10, maxZ: 32 },
    centerX: 0,
    centerZ: 24,
    walkableTestPoint: { x: 0, z: 24 },
    isPlayableCore: false,
  },
  {
    id: "CRAFTING_DISTRICT",
    name: "Sunfire Crafting & Forge Quarter",
    displayName: "Crafting & Forge Quarter",
    role: "Blacksmith workshops, foundries, apothecaries, NPC Blacksmith",
    bounds: { minX: 42, maxX: 330, minZ: -145, maxZ: 22 },
    centerX: 165,
    centerZ: -55,
    walkableTestPoint: { x: 115, z: -48 },
    isPlayableCore: false,
  },
  {
    id: "COMMERCIAL_DISTRICT",
    name: "Dawnmarket Commercial District",
    displayName: "Dawnmarket District",
    role: "Grand Market Hall, merchant guilds, striped trade stalls, warehouses",
    bounds: { minX: 28, maxX: 330, minZ: -340, maxZ: -145 },
    centerX: 145,
    centerZ: -240,
    walkableTestPoint: { x: 115, z: -200 },
    isPlayableCore: false,
  },
  {
    id: "GUILD_DISTRICT",
    name: "Hall of Oaths Guild Quarter",
    displayName: "Guild Quarter",
    role: "Adventurer Guild cloisters, Arcane Library, NPC Scholar, training halls",
    bounds: { minX: -195, maxX: -42, minZ: -175, maxZ: 22 },
    centerX: -118,
    centerZ: -72,
    walkableTestPoint: { x: -118, z: -52 },
    isPlayableCore: false,
  },
  {
    id: "RESIDENTIAL_DISTRICT",
    name: "Garden Terraces Residential Quarter",
    displayName: "Residential Quarter",
    role: "Multi-story timber townhouses, inns, cobblestone alleys, neighborhood squares",
    bounds: { minX: -335, maxX: -195, minZ: -420, maxZ: 22 },
    centerX: -265,
    centerZ: -195,
    walkableTestPoint: { x: -255, z: -165 },
    isPlayableCore: false,
  },
  {
    id: "CATHEDRAL_DISTRICT",
    name: "Cathedral of Dawn Sacred Quarter",
    displayName: "Cathedral Quarter",
    role: "Cathedral of Dawn, Dawn Obelisk, monastic chapels, sacred forecourt",
    bounds: { minX: -245, maxX: -55, minZ: -540, maxZ: -295 },
    centerX: -145,
    centerZ: -415,
    walkableTestPoint: { x: -145, z: -360 },
    isPlayableCore: false,
  },
  {
    id: "ROYAL_DISTRICT",
    name: "Dawnspire Royal Citadel District",
    displayName: "Royal Citadel District",
    role: "Dawnspire Citadel (Grand Castle), City Hall, Royal Avenue, aristocratic keeps",
    bounds: { minX: -180, maxX: 325, minZ: -655, maxZ: -355 },
    centerX: 25,
    centerZ: -520,
    walkableTestPoint: { x: 0, z: -460 },
    isPlayableCore: false,
  },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildFloor01BuildingBlueprints(seed: number): readonly SharedCityBuildingBlueprint[] {
  const rng = mulberry32(seed);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;

  const list: SharedCityBuildingBlueprint[] = [
    // 6 Playable Core Buildings (exact Task 005/017/019-E footprint)
    {
      id: "guild_hall",
      districtId: "CENTRAL_PLAZA",
      archetype: "GUILD_HALL",
      x: 20,
      z: 15,
      width: 9.2,
      depth: 7.4,
      floors: 2,
      floorHeight: 2.6,
      rotY: -Math.PI / 2,
      roofStyle: "GABLE",
      roofVariant: 0,
      wallVariant: 0,
      hasAwning: true,
      hasBalcony: true,
      hasChimney: false,
      hasDormers: true,
      hasTowerAnnex: true,
      hasButtresses: false,
      isPlayableCore: true,
    },
    {
      id: "adventurer_inn",
      districtId: "CENTRAL_PLAZA",
      archetype: "INN",
      x: -20,
      z: -11,
      width: 8.6,
      depth: 6.8,
      floors: 2,
      floorHeight: 2.4,
      rotY: Math.PI / 2,
      roofStyle: "GABLE",
      roofVariant: 1,
      wallVariant: 1,
      hasAwning: true,
      hasBalcony: true,
      hasChimney: true,
      hasDormers: true,
      hasTowerAnnex: false,
      hasButtresses: false,
      isPlayableCore: true,
    },
    {
      id: "apothecary_forge",
      districtId: "CENTRAL_PLAZA",
      archetype: "BLACKSMITH_WORKSHOP",
      x: 20,
      z: -11,
      width: 8.0,
      depth: 6.4,
      floors: 2,
      floorHeight: 2.25,
      rotY: -Math.PI / 2,
      roofStyle: "GABLE",
      roofVariant: 2,
      wallVariant: 2,
      hasAwning: true,
      hasBalcony: false,
      hasChimney: true,
      hasDormers: false,
      hasTowerAnnex: false,
      hasButtresses: false,
      isPlayableCore: true,
    },
    {
      id: "arcane_library",
      districtId: "CENTRAL_PLAZA",
      archetype: "GUILD_HALL",
      x: -24,
      z: 2,
      width: 7.4,
      depth: 7.0,
      floors: 2,
      floorHeight: 2.7,
      rotY: Math.PI / 2,
      roofStyle: "HIPPED",
      roofVariant: 0,
      wallVariant: 0,
      hasAwning: false,
      hasBalcony: false,
      hasChimney: false,
      hasDormers: false,
      hasTowerAnnex: true,
      hasButtresses: true,
      isPlayableCore: true,
    },
    {
      id: "merchant_pavilion",
      districtId: "CENTRAL_PLAZA",
      archetype: "SHOP",
      x: 24,
      z: 2,
      width: 7.4,
      depth: 6.6,
      floors: 2,
      floorHeight: 2.2,
      rotY: -Math.PI / 2,
      roofStyle: "GABLE",
      roofVariant: 1,
      wallVariant: 1,
      hasAwning: true,
      hasBalcony: false,
      hasChimney: false,
      hasDormers: true,
      hasTowerAnnex: false,
      hasButtresses: false,
      isPlayableCore: true,
    },
    {
      id: "south_watchhouse",
      districtId: "CENTRAL_PLAZA",
      archetype: "WATCH_TOWER",
      x: -11,
      z: -23,
      width: 7.6,
      depth: 5.8,
      floors: 2,
      floorHeight: 2.3,
      rotY: 0,
      roofStyle: "HIPPED",
      roofVariant: 2,
      wallVariant: 0,
      hasAwning: false,
      hasBalcony: false,
      hasChimney: true,
      hasDormers: false,
      hasTowerAnnex: false,
      hasButtresses: false,
      isPlayableCore: true,
    },
  ];

  const addBlock = (
    districtId: SharedCityDistrictId,
    prefix: string,
    coords: readonly [number, number, number][],
    archetypes: readonly SharedCityBuildingArchetype[],
    roofs: readonly SharedCityRoofStyle[],
    roofVariants: number,
    wallVariants: number,
    sizeRange: { minW: number; maxW: number; minD: number; maxD: number; minF: number; maxF: number },
  ): void => {
    coords.forEach(([x, z, rotY], idx) => {
      const archetype = pick(archetypes);
      const w = +(sizeRange.minW + rng() * (sizeRange.maxW - sizeRange.minW)).toFixed(1);
      const d = +(sizeRange.minD + rng() * (sizeRange.maxD - sizeRange.minD)).toFixed(1);
      const floors =
        sizeRange.minF + Math.floor(rng() * (sizeRange.maxF - sizeRange.minF + 1));
      list.push({
        id: `${prefix}_${idx}`,
        districtId,
        archetype,
        x,
        z,
        width: w,
        depth: d,
        floors,
        floorHeight: archetype === "WAREHOUSE" ? 3.2 : 3.0,
        rotY,
        roofStyle: pick(roofs),
        roofVariant: Math.floor(rng() * roofVariants),
        wallVariant: Math.floor(rng() * wallVariants),
        hasAwning: archetype === "SHOP" || archetype === "INN" || rng() > 0.65,
        hasBalcony: floors >= 2 && rng() > 0.45,
        hasChimney: rng() > 0.35,
        hasDormers: floors >= 2 && rng() > 0.5,
        hasTowerAnnex: archetype === "CASTLE_KEEP" || archetype === "GUILD_HALL" || rng() > 0.86,
        hasButtresses: archetype === "RELIGIOUS_CHAPEL" || archetype === "CASTLE_KEEP" || rng() > 0.82,
        isPlayableCore: false,
      });
    });
  };

  // 2. GATE_DISTRICT — flanking guardhouses & garrison watchtowers (z <= 22)
  addBlock(
    "GATE_DISTRICT",
    "gate_garrison",
    [
      [-64, 16, 0],
      [-92, 16, 0],
      [-120, 16, 0],
      [64, 16, 0],
      [92, 16, 0],
      [120, 16, 0],
    ],
    ["WATCH_TOWER", "CASTLE_KEEP", "WAREHOUSE"],
    ["BATTLEMENT", "HIPPED", "SPIRE"],
    2,
    2,
    { minW: 11, maxW: 15, minD: 10, maxD: 13, minF: 2, maxF: 4 },
  );

  // 3. CRAFTING_DISTRICT — East Forge Quarter (clear road at z = -48 and z = 2)
  addBlock(
    "CRAFTING_DISTRICT",
    "craft_forge",
    [
      [66, -18, Math.PI],
      [96, -18, Math.PI],
      [128, -18, Math.PI],
      [162, -18, Math.PI],
      [196, -18, Math.PI],
      [232, -18, Math.PI],
      [268, -18, Math.PI],
      [66, -78, 0],
      [98, -78, 0],
      [130, -78, 0],
      [164, -78, 0],
      [198, -78, 0],
      [234, -78, 0],
      [270, -78, 0],
      [164, -118, 0],
      [204, -118, 0],
      [244, -118, 0],
      [284, -118, 0],
    ],
    ["BLACKSMITH_WORKSHOP", "WAREHOUSE", "SHOP"],
    ["GABLE", "SHED", "HIPPED"],
    3,
    3,
    { minW: 14, maxW: 20, minD: 11, maxD: 15, minF: 1, maxF: 3 },
  );

  // 4. COMMERCIAL_DISTRICT — Southeast Dawnmarket around Market Hall (115, -235)
  addBlock(
    "COMMERCIAL_DISTRICT",
    "market_bldg",
    [
      [48, -172, Math.PI / 2],
      [48, -206, Math.PI / 2],
      [48, -242, Math.PI / 2],
      [48, -278, Math.PI / 2],
      [178, -172, -Math.PI / 2],
      [178, -206, -Math.PI / 2],
      [178, -242, -Math.PI / 2],
      [178, -278, -Math.PI / 2],
      [216, -176, 0],
      [252, -176, 0],
      [288, -176, 0],
      [216, -222, Math.PI],
      [252, -222, Math.PI],
      [288, -222, Math.PI],
      [216, -276, 0],
      [252, -276, 0],
      [288, -276, 0],
      [74, -308, 0],
      [114, -308, 0],
      [154, -308, 0],
      [194, -308, 0],
    ],
    ["SHOP", "INN", "MULTI_FLOOR_TOWNHOUSE", "WAREHOUSE"],
    ["GABLE", "HIPPED"],
    3,
    2,
    { minW: 12, maxW: 18, minD: 10, maxD: 14, minF: 2, maxF: 4 },
  );

  // 5. GUILD_DISTRICT — Southwest Hall of Oaths around Cloister (-118, -52)
  addBlock(
    "GUILD_DISTRICT",
    "guild_bldg",
    [
      [-64, -18, Math.PI],
      [-94, -18, Math.PI],
      [-126, -18, Math.PI],
      [-158, -18, Math.PI],
      [-64, -92, 0],
      [-94, -92, 0],
      [-126, -92, 0],
      [-158, -92, 0],
      [-172, -56, Math.PI / 2],
      [-64, -138, 0],
      [-98, -138, 0],
      [-134, -138, 0],
      [-168, -138, 0],
      [-152, 12, Math.PI],
      [-182, 12, Math.PI],
      [-92, -162, 0],
    ],
    ["GUILD_HALL", "RELIGIOUS_CHAPEL", "WATCH_TOWER", "MULTI_FLOOR_TOWNHOUSE"],
    ["HIPPED", "DOME", "SPIRE", "GABLE"],
    3,
    2,
    { minW: 13, maxW: 19, minD: 11, maxD: 15, minF: 2, maxF: 4 },
  );

  // 6. RESIDENTIAL_DISTRICT — West Garden Terraces (spine at x = -255 clear!)
  addBlock(
    "RESIDENTIAL_DISTRICT",
    "res_house",
    [
      [-216, -16, -Math.PI / 2],
      [-216, -78, -Math.PI / 2],
      [-216, -118, -Math.PI / 2],
      [-216, -158, -Math.PI / 2],
      [-216, -198, -Math.PI / 2],
      [-216, -242, -Math.PI / 2],
      [-216, -286, -Math.PI / 2],
      [-216, -330, -Math.PI / 2],
      [-216, -374, -Math.PI / 2],
      [-284, -16, Math.PI / 2],
      [-284, -78, Math.PI / 2],
      [-284, -118, Math.PI / 2],
      [-284, -158, Math.PI / 2],
      [-284, -198, Math.PI / 2],
      [-284, -242, Math.PI / 2],
      [-284, -286, Math.PI / 2],
      [-284, -330, Math.PI / 2],
      [-284, -374, Math.PI / 2],
      [-316, -16, Math.PI / 2],
      [-316, -78, Math.PI / 2],
      [-316, -118, Math.PI / 2],
      [-316, -158, Math.PI / 2],
      [-316, -198, Math.PI / 2],
      [-316, -242, Math.PI / 2],
      [-316, -286, Math.PI / 2],
      [-316, -330, Math.PI / 2],
      [-316, -374, Math.PI / 2],
      [-284, -408, 0],
      [-316, -408, 0],
    ],
    ["MEDIEVAL_HOUSE", "MULTI_FLOOR_TOWNHOUSE", "INN", "SHOP"],
    ["GABLE", "HIPPED"],
    4,
    2,
    { minW: 10, maxW: 15, minD: 9, maxD: 13, minF: 2, maxF: 4 },
  );

  // 7. CATHEDRAL_DISTRICT — Monastic chapels around Cathedral of Dawn (-145, -425)
  addBlock(
    "CATHEDRAL_DISTRICT",
    "cathedral_chapel",
    [
      [-215, -365, Math.PI / 2],
      [-215, -415, Math.PI / 2],
      [-215, -465, Math.PI / 2],
      [-82, -415, -Math.PI / 2],
      [-82, -465, -Math.PI / 2],
      [-115, -512, 0],
      [-155, -512, 0],
      [-195, -512, 0],
    ],
    ["RELIGIOUS_CHAPEL", "GUILD_HALL", "WATCH_TOWER"],
    ["SPIRE", "DOME", "GABLE"],
    2,
    1,
    { minW: 14, maxW: 19, minD: 12, maxD: 15, minF: 2, maxF: 4 },
  );

  // 8. ROYAL_DISTRICT — Aristocratic keeps & ministerial halls flanking Dawnspire (0, -560)
  addBlock(
    "ROYAL_DISTRICT",
    "royal_estate",
    [
      [-48, -210, Math.PI / 2],
      [-48, -260, Math.PI / 2],
      [48, -385, -Math.PI / 2],
      [92, -385, 0],
      [142, -385, 0],
      [194, -385, 0],
      [246, -385, 0],
      [294, -385, 0],
      [212, -460, -Math.PI / 2],
      [258, -460, -Math.PI / 2],
      [300, -460, -Math.PI / 2],
      [145, -545, 0],
      [196, -545, 0],
      [246, -545, 0],
      [294, -545, 0],
      [-118, -615, 0],
      [118, -615, 0],
      [-172, -615, 0],
      [172, -615, 0],
    ],
    ["CASTLE_KEEP", "GUILD_HALL", "MULTI_FLOOR_TOWNHOUSE", "WATCH_TOWER"],
    ["HIPPED", "SPIRE", "DOME", "BATTLEMENT"],
    3,
    1,
    { minW: 15, maxW: 22, minD: 13, maxD: 17, minF: 3, maxF: 5 },
  );

  return list;
}

export const FLOOR_01_CITY_BUILDING_BLUEPRINTS: readonly SharedCityBuildingBlueprint[] =
  buildFloor01BuildingBlueprints(FLOOR_01_CITY_SEED);

function buildBuildingBoxCollider(b: SharedCityBuildingBlueprint): SharedBoxCollider {
  const cos = Math.abs(Math.cos(b.rotY));
  const sin = Math.abs(Math.sin(b.rotY));
  const halfX = (b.width * cos + b.depth * sin) / 2 + 0.25;
  const halfZ = (b.width * sin + b.depth * cos) / 2 + 0.25;
  const maxY = b.floors * b.floorHeight + 4;
  return {
    id: `building_${b.id}`,
    minX: +(b.x - halfX).toFixed(2),
    maxX: +(b.x + halfX).toFixed(2),
    minZ: +(b.z - halfZ).toFixed(2),
    maxZ: +(b.z + halfZ).toFixed(2),
    maxY: +maxY.toFixed(1),
  };
}

/**
 * Complete shared Floor 1 City Box Colliders used identically by BOTH client
 * (CityColliderManager -> GroundPhysics) and server (ServerPhysicsWorld).
 *
 * Includes:
 * - Clock Tower
 * - All 123 buildings (6 playable core + 117 outer-district buildings)
 * - Inner curtain walls with open South/West/East/North archways connecting all 8 districts
 * - Outer 700m x 700m defensive perimeter walls (x = ±346, z = -664, north wings z = 30)
 * - Major outer landmarks (Dawnspire Citadel, Cathedral of Dawn, Dawnmarket Hall, City Hall, Dawn Obelisk)
 * - Outskirts lateral guard bounds (keeps z > 34 strictly within x in [-64, 64])
 */
export const FLOOR_01_CITY_BOX_COLLIDERS: readonly SharedBoxCollider[] = [
  // Clock Tower (x=-19, z=15, 6x6)
  { id: "clock_tower", minX: -22, maxX: -16, minZ: 12, maxZ: 18, maxY: 22 },

  // All 123 City Buildings (6 core + 117 outer districts)
  ...FLOOR_01_CITY_BUILDING_BLUEPRINTS.map(buildBuildingBoxCollider),

  // Inner Curtain Walls with 4 open cardinal archways (North z=32, South z=-30, West x=-34, East x=34)
  { id: "wall_north_w", minX: -34, maxX: -9, minZ: 30.9, maxZ: 33.1, maxY: 6.7 },
  { id: "wall_north_e", minX: 9, maxX: 34, minZ: 30.9, maxZ: 33.1, maxY: 6.7 },
  { id: "wall_west_s", minX: -35.1, maxX: -32.9, minZ: -30, maxZ: -5, maxY: 6.7 },
  { id: "wall_west_n", minX: -35.1, maxX: -32.9, minZ: 9, maxZ: 32, maxY: 6.7 },
  { id: "wall_east_s", minX: 32.9, maxX: 35.1, minZ: -30, maxZ: -5, maxY: 6.7 },
  { id: "wall_east_n", minX: 32.9, maxX: 35.1, minZ: 9, maxZ: 32, maxY: 6.7 },
  { id: "wall_south_w", minX: -34, maxX: -8, minZ: -31.1, maxZ: -28.9, maxY: 5.9 },
  { id: "wall_south_e", minX: 8, maxX: 34, minZ: -31.1, maxZ: -28.9, maxY: 5.9 },

  // Outer 700m x 700m Defensive Perimeter Walls (z <= 32, zero z > 34 overlap)
  { id: "outer_wall_west", minX: -348.5, maxX: -343.5, minZ: -666, maxZ: 32, maxY: 16 },
  { id: "outer_wall_east", minX: 343.5, maxX: 348.5, minZ: -666, maxZ: 32, maxY: 16 },
  { id: "outer_wall_south", minX: -348.5, maxX: 348.5, minZ: -666.5, maxZ: -661.5, maxY: 16 },
  { id: "outer_wall_north_w", minX: -348.5, maxX: -34, minZ: 28, maxZ: 32, maxY: 14 },
  { id: "outer_wall_north_e", minX: 34, maxX: 348.5, minZ: 28, maxZ: 32, maxY: 14 },

  // Major Outer District Landmarks (solid structural footprints, approaches unobstructed)
  { id: "landmark_dawnspire_citadel", minX: -62, maxX: 62, minZ: -604, maxZ: -516, maxY: 112 },
  { id: "landmark_cathedral_of_dawn", minX: -166, maxX: -124, minZ: -457, maxZ: -393, maxY: 72 },
  { id: "landmark_main_market_hall", minX: 96, maxX: 134, minZ: -247, maxZ: -223, maxY: 22 },
  { id: "landmark_city_hall", minX: 123, maxX: 167, minZ: -475, maxZ: -445, maxY: 26 },
  { id: "landmark_dawn_obelisk", minX: -112, maxX: -98, minZ: -342, maxZ: -328, maxY: 28 },

  // Outskirts lateral guard bounds: keeps z > 34 strictly within x in [-64, 64]
  { id: "outskirts_bound_west", minX: -352, maxX: -64, minZ: 34, maxZ: 128, maxY: 20 },
  { id: "outskirts_bound_east", minX: 64, maxX: 352, minZ: 34, maxZ: 128, maxY: 20 },
];

/** Exact 33 playable-core city cylinder colliders (fountain, north gate towers, 14 lamps, 8 planters, 8 trees). */
export const FLOOR_01_CITY_CYLINDER_COLLIDERS: readonly SharedCylinderCollider[] = [
  { id: "city_fountain", x: 0, z: 2, radius: 2.75, maxY: 4.5 },
  { id: "north_gate_tower_W", x: -6.8, z: 32, radius: 2.35, maxY: 12 },
  { id: "north_gate_tower_E", x: 6.8, z: 32, radius: 2.35, maxY: 12 },
  { id: "lamp_0", x: -5.2, z: -16, radius: 0.25, maxY: 4.0 },
  { id: "lamp_1", x: 5.2, z: -16, radius: 0.25, maxY: 4.0 },
  { id: "lamp_2", x: -5.2, z: -8, radius: 0.25, maxY: 4.0 },
  { id: "lamp_3", x: 5.2, z: -8, radius: 0.25, maxY: 4.0 },
  { id: "lamp_4", x: -11.5, z: -5, radius: 0.25, maxY: 4.0 },
  { id: "lamp_5", x: 11.5, z: -5, radius: 0.25, maxY: 4.0 },
  { id: "lamp_6", x: -11.5, z: 9, radius: 0.25, maxY: 4.0 },
  { id: "lamp_7", x: 11.5, z: 9, radius: 0.25, maxY: 4.0 },
  { id: "lamp_8", x: -5.2, z: 16, radius: 0.25, maxY: 4.0 },
  { id: "lamp_9", x: 5.2, z: 16, radius: 0.25, maxY: 4.0 },
  { id: "lamp_10", x: -5.2, z: 25, radius: 0.25, maxY: 4.0 },
  { id: "lamp_11", x: 5.2, z: 25, radius: 0.25, maxY: 4.0 },
  { id: "lamp_12", x: -16, z: 2, radius: 0.25, maxY: 4.0 },
  { id: "lamp_13", x: 16, z: 2, radius: 0.25, maxY: 4.0 },
  { id: "planter_0", x: -9.2, z: -9.2, radius: 1.15, maxY: 1.1 },
  { id: "planter_1", x: 9.2, z: -9.2, radius: 1.15, maxY: 1.1 },
  { id: "planter_2", x: -9.2, z: 13.2, radius: 1.15, maxY: 1.1 },
  { id: "planter_3", x: 9.2, z: 13.2, radius: 1.15, maxY: 1.1 },
  { id: "planter_4", x: -12.5, z: -2.5, radius: 1.15, maxY: 1.1 },
  { id: "planter_5", x: 12.5, z: -2.5, radius: 1.15, maxY: 1.1 },
  { id: "planter_6", x: -12.5, z: 6.5, radius: 1.15, maxY: 1.1 },
  { id: "planter_7", x: 12.5, z: 6.5, radius: 1.15, maxY: 1.1 },
  { id: "city_tree_0", x: -12, z: 23, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_1", x: 12, z: 23, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_2", x: -27, z: 23, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_3", x: 27, z: 23, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_4", x: -27, z: -21, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_5", x: 27, z: -21, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_6", x: -16, z: -18, radius: 0.45, maxY: 5.0 },
  { id: "city_tree_7", x: 16, z: -24, radius: 0.45, maxY: 5.0 },
];

export const FLOOR_01_CITY_PLATFORMS: readonly SharedWalkablePlatform[] = [
  { id: "overlook_step1", minX: 9.1, maxX: 13.9, minZ: -17.0, maxZ: -15.4, topY: 0.45, maxStepUp: 0.46 },
  { id: "overlook_step2", minX: 9.1, maxX: 13.9, minZ: -19.0, maxZ: -17.0, topY: 0.9, maxStepUp: 0.46 },
  { id: "overlook_deck", minX: 8.1, maxX: 14.9, minZ: -24.0, maxZ: -19.0, topY: 1.35, maxStepUp: 0.46 },
];
