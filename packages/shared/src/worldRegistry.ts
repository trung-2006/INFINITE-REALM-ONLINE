/**
 * Configuration-Driven World Hierarchy (Task 017):
 * World -> Floor -> Map -> Zone -> SpawnPoint & TransitionPortal
 *
 * Single source of truth shared between `apps/realtime` and `apps/web` so Map IDs,
 * Zone IDs, Spawn Points, Bounds, Capacities, Instance Policies, and Portals are
 * never hardcoded across simulation or room code.
 */

export type CanonicalFloor1ZoneKey =
  | "SANCTUARY_PLAZA"
  | "EMERALD_OUTSKIRTS"
  | "LUMINA_MYSTIC_FOREST"
  | "AETHELGARD_DUNGEON_GATE"
  | "AETHELGARD_ANCIENT_RUINS";

export type LegacyZoneId =
  | "STARTING_CITY"
  | "OUTSKIRTS"
  | "MYSTIC_FOREST"
  | "DUNGEON_GATE"
  | "DUNGEON_ENTRANCE"
  | "DUNGEON_CORRIDOR"
  | "DUNGEON_SANCTUARY"
  | "DUNGEON_BOSS_CHAMBER";

export type ZoneInstancePolicy = "SHARDED_ZONE" | "SHARED_OVERWORLD" | "PRIVATE_DUNGEON";

export interface WorldVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface WorldRectBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface WorldSpawnPointDef {
  readonly id: string;
  readonly zoneKey: CanonicalFloor1ZoneKey;
  readonly legacyZoneId: LegacyZoneId;
  readonly label: string;
  readonly position: WorldVec3;
  readonly rotationY: number;
}

export interface WorldTransitionPortalDef {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly sourceZoneKey: CanonicalFloor1ZoneKey;
  readonly destinationZoneKey: CanonicalFloor1ZoneKey;
  readonly destinationSpawnPointId: string;
  readonly position: WorldVec3;
  readonly interactRadius: number;
  readonly minLevel: number;
  readonly requireAlive: boolean;
  readonly isDungeonPortal?: boolean;
  readonly dungeonId?: string;
}

export interface WorldZoneDef {
  readonly id: CanonicalFloor1ZoneKey;
  readonly legacyZoneId: LegacyZoneId;
  readonly name: string;
  readonly subtitle: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly priority: number;
  readonly bounds: WorldRectBounds;
  readonly collisionProfileId: "floor_01_overworld" | "dungeon_aethelgard_ruins";
  readonly recommendedLevel: number;
  readonly minLevel: number;
  readonly requireAliveToEnter: boolean;
  readonly playerCapacity: number;
  readonly instancePolicy: ZoneInstancePolicy;
  readonly defaultSpawnPointId: string;
  readonly spawnPoints: readonly WorldSpawnPointDef[];
  readonly npcIds: readonly string[];
  readonly enemySpawnIds: readonly string[];
}

export interface WorldMapDef {
  readonly id: string;
  readonly floorId: string;
  readonly name: string;
  readonly subtitle: string;
  readonly defaultZoneKey: CanonicalFloor1ZoneKey;
  readonly playableBounds: WorldRectBounds;
  readonly zones: readonly WorldZoneDef[];
}

export interface WorldFloorDef {
  readonly id: string;
  readonly floorNumber: number;
  readonly name: string;
  readonly subtitle: string;
  readonly maps: readonly WorldMapDef[];
}

export interface WorldHierarchyConfig {
  readonly id: string;
  readonly name: string;
  readonly defaultFloorId: string;
  readonly defaultMapId: string;
  readonly defaultZoneKey: CanonicalFloor1ZoneKey;
  readonly floors: readonly WorldFloorDef[];
  readonly transitionPortals: readonly WorldTransitionPortalDef[];
}

export const FLOOR_01_ZONES_REGISTRY: readonly WorldZoneDef[] = [
  {
    id: "SANCTUARY_PLAZA",
    legacyZoneId: "STARTING_CITY",
    name: "Sanctuary Plaza",
    subtitle: "Thành Khởi Đầu · Tầng 1",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    priority: 10,
    bounds: { minX: -35, maxX: 35, minZ: -34, maxZ: 34 },
    collisionProfileId: "floor_01_overworld",
    recommendedLevel: 1,
    minLevel: 1,
    requireAliveToEnter: false,
    playerCapacity: 30,
    instancePolicy: "SHARDED_ZONE",
    defaultSpawnPointId: "spawn_starting_city",
    spawnPoints: [
      {
        id: "spawn_starting_city",
        zoneKey: "SANCTUARY_PLAZA",
        legacyZoneId: "STARTING_CITY",
        label: "Quảng Trường Trung Tâm",
        position: { x: 0, y: 0, z: -7 },
        rotationY: 0,
      },
      {
        id: "spawn_city_north_gate",
        zoneKey: "SANCTUARY_PLAZA",
        legacyZoneId: "STARTING_CITY",
        label: "Bên Trong Cổng Bắc",
        position: { x: 0, y: 0, z: 26 },
        rotationY: Math.PI,
      },
    ],
    npcIds: ["npc_aethelgard_guide_001", "npc_blacksmith", "npc_scholar"],
    enemySpawnIds: [],
  },
  {
    id: "EMERALD_OUTSKIRTS",
    legacyZoneId: "OUTSKIRTS",
    name: "Emerald Outskirts",
    subtitle: "Ngoại Ô Thảo Nguyên · Tầng 1",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    priority: 20,
    bounds: { minX: -70, maxX: 70, minZ: -34, maxZ: 70 },
    collisionProfileId: "floor_01_overworld",
    recommendedLevel: 1,
    minLevel: 1,
    requireAliveToEnter: true,
    playerCapacity: 30,
    instancePolicy: "SHARDED_ZONE",
    defaultSpawnPointId: "spawn_outskirts",
    spawnPoints: [
      {
        id: "spawn_outskirts",
        zoneKey: "EMERALD_OUTSKIRTS",
        legacyZoneId: "OUTSKIRTS",
        label: "Cổng Bắc Thảo Nguyên",
        position: { x: 0, y: 0, z: 39 },
        rotationY: 0,
      },
      {
        id: "spawn_outskirts_north",
        zoneKey: "EMERALD_OUTSKIRTS",
        legacyZoneId: "OUTSKIRTS",
        label: "Bìa Bắc Thảo Nguyên",
        position: { x: 0, y: 0, z: 63 },
        rotationY: Math.PI,
      },
    ],
    npcIds: [],
    enemySpawnIds: [
      "enemy_forest_wolf_001",
      "enemy_forest_wolf_002",
      "enemy_forest_wolf_003",
    ],
  },
  {
    id: "LUMINA_MYSTIC_FOREST",
    legacyZoneId: "MYSTIC_FOREST",
    name: "Lumina Mystic Forest",
    subtitle: "Rừng Huyền Bí · Tầng 1",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    priority: 30,
    bounds: { minX: -70, maxX: 70, minZ: 70, maxZ: 106 },
    collisionProfileId: "floor_01_overworld",
    recommendedLevel: 2,
    minLevel: 1,
    requireAliveToEnter: true,
    playerCapacity: 25,
    instancePolicy: "SHARDED_ZONE",
    defaultSpawnPointId: "spawn_mystic_forest",
    spawnPoints: [
      {
        id: "spawn_mystic_forest",
        zoneKey: "LUMINA_MYSTIC_FOREST",
        legacyZoneId: "MYSTIC_FOREST",
        label: "Lối Vào Rừng Huyền Bí",
        position: { x: 0, y: 0, z: 75 },
        rotationY: 0,
      },
      {
        id: "spawn_mystic_forest_north",
        zoneKey: "LUMINA_MYSTIC_FOREST",
        legacyZoneId: "MYSTIC_FOREST",
        label: "Lối Ra Phía Bắc Rừng",
        position: { x: 0, y: 0, z: 99 },
        rotationY: Math.PI,
      },
    ],
    npcIds: [],
    enemySpawnIds: [],
  },
  {
    id: "AETHELGARD_DUNGEON_GATE",
    legacyZoneId: "DUNGEON_GATE",
    name: "Aethelgard Dungeon Gate",
    subtitle: "Cổng Hầm Ngục · Tầng 1",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    priority: 40,
    bounds: { minX: -70, maxX: 70, minZ: 106, maxZ: 136 },
    collisionProfileId: "floor_01_overworld",
    recommendedLevel: 2,
    minLevel: 1,
    requireAliveToEnter: true,
    playerCapacity: 25,
    instancePolicy: "SHARDED_ZONE",
    defaultSpawnPointId: "spawn_dungeon_gate",
    spawnPoints: [
      {
        id: "spawn_dungeon_gate",
        zoneKey: "AETHELGARD_DUNGEON_GATE",
        legacyZoneId: "DUNGEON_GATE",
        label: "Sân Chờ Cổng Hầm Ngục",
        position: { x: 0, y: 0, z: 111 },
        rotationY: 0,
      },
      {
        id: "spawn_dungeon_exit_return",
        zoneKey: "AETHELGARD_DUNGEON_GATE",
        legacyZoneId: "DUNGEON_GATE",
        label: "Trước Cổng Cổ Đại",
        position: { x: 0, y: 0, z: 113.5 },
        rotationY: Math.PI,
      },
    ],
    npcIds: [],
    enemySpawnIds: [],
  },
];

export const FLOOR_01_DUNGEON_ZONE_DEF: WorldZoneDef = {
  id: "AETHELGARD_ANCIENT_RUINS",
  legacyZoneId: "DUNGEON_ENTRANCE",
  name: "Aethelgard Ancient Ruins",
  subtitle: "Hầm Ngục Tầng 1 · Di Tích Cổ Đại",
  floorId: "floor_01",
  mapId: "dungeon_aethelgard_ruins",
  priority: 10,
  bounds: { minX: -24, maxX: 24, minZ: -35, maxZ: 108 },
  collisionProfileId: "dungeon_aethelgard_ruins",
  recommendedLevel: 2,
  minLevel: 1,
  requireAliveToEnter: true,
  playerCapacity: 5,
  instancePolicy: "PRIVATE_DUNGEON",
  defaultSpawnPointId: "spawn_dungeon_entrance",
  spawnPoints: [
    {
      id: "spawn_dungeon_entrance",
      zoneKey: "AETHELGARD_ANCIENT_RUINS",
      legacyZoneId: "DUNGEON_ENTRANCE",
      label: "Tiền Sảnh Cổ Tháp",
      position: { x: 0, y: 0, z: -28 },
      rotationY: 0,
    },
  ],
  npcIds: [],
  enemySpawnIds: [
    "dng_w1_wolf_01",
    "dng_w1_wolf_02",
    "dng_w1_wolf_03",
    "dng_w2_skel_01",
    "dng_w2_skel_02",
    "dng_w2_skel_03",
    "dng_w3_skel_01",
    "dng_w3_skel_02",
    "dng_w3_elite_01",
    "boss_ancient_ruin_guardian",
  ],
};

export const FLOOR_01_TRANSITION_PORTALS: readonly WorldTransitionPortalDef[] = [
  {
    id: "portal_city_to_outskirts",
    label: "Cổng Bắc → Emerald Outskirts",
    description: "Chuyển sang vùng ngoại ô thảo nguyên (Emerald Outskirts · Lv.1)",
    sourceZoneKey: "SANCTUARY_PLAZA",
    destinationZoneKey: "EMERALD_OUTSKIRTS",
    destinationSpawnPointId: "spawn_outskirts",
    position: { x: 0, y: 0, z: 32 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: true,
  },
  {
    id: "portal_outskirts_to_city",
    label: "Cổng Thành → Sanctuary Plaza",
    description: "Quay về quảng trường thành khởi đầu (Sanctuary Plaza)",
    sourceZoneKey: "EMERALD_OUTSKIRTS",
    destinationZoneKey: "SANCTUARY_PLAZA",
    destinationSpawnPointId: "spawn_city_north_gate",
    position: { x: 0, y: 0, z: 36 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: false,
  },
  {
    id: "portal_outskirts_to_forest",
    label: "Lối Bắc → Lumina Mystic Forest",
    description: "Tiến vào Rừng Huyền Bí (Lumina Mystic Forest · Lv.2)",
    sourceZoneKey: "EMERALD_OUTSKIRTS",
    destinationZoneKey: "LUMINA_MYSTIC_FOREST",
    destinationSpawnPointId: "spawn_mystic_forest",
    position: { x: 0, y: 0, z: 68 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: true,
  },
  {
    id: "portal_forest_to_outskirts",
    label: "Lối Nam → Emerald Outskirts",
    description: "Quay về Ngoại Ô Thảo Nguyên (Emerald Outskirts)",
    sourceZoneKey: "LUMINA_MYSTIC_FOREST",
    destinationZoneKey: "EMERALD_OUTSKIRTS",
    destinationSpawnPointId: "spawn_outskirts_north",
    position: { x: 0, y: 0, z: 72 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: true,
  },
  {
    id: "portal_forest_to_gate",
    label: "Đường Cổ → Aethelgard Dungeon Gate",
    description: "Đi tới Cổng Hầm Ngục Tầng 1 (Aethelgard Dungeon Gate · Lv.2)",
    sourceZoneKey: "LUMINA_MYSTIC_FOREST",
    destinationZoneKey: "AETHELGARD_DUNGEON_GATE",
    destinationSpawnPointId: "spawn_dungeon_gate",
    position: { x: 0, y: 0, z: 104 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: true,
  },
  {
    id: "portal_gate_to_forest",
    label: "Lối Về → Lumina Mystic Forest",
    description: "Quay lại Rừng Huyền Bí (Lumina Mystic Forest)",
    sourceZoneKey: "AETHELGARD_DUNGEON_GATE",
    destinationZoneKey: "LUMINA_MYSTIC_FOREST",
    destinationSpawnPointId: "spawn_mystic_forest_north",
    position: { x: 0, y: 0, z: 108 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: true,
  },
  {
    id: "portal_gate_to_dungeon",
    label: "Cổng Hầm Ngục → Aethelgard Ancient Ruins",
    description: "Tiến vào Hầm Ngục Aethelgard Ancient Ruins (Instance)",
    sourceZoneKey: "AETHELGARD_DUNGEON_GATE",
    destinationZoneKey: "AETHELGARD_ANCIENT_RUINS",
    destinationSpawnPointId: "spawn_dungeon_entrance",
    position: { x: 0, y: 0, z: 118.5 },
    interactRadius: 6.5,
    minLevel: 1,
    requireAlive: true,
    isDungeonPortal: true,
    dungeonId: "dungeon_aethelgard_ancient_ruins",
  },
];

export const WORLD_HIERARCHY_CONFIG: WorldHierarchyConfig = {
  id: "world_infinite_realm",
  name: "INFINITE REALM ONLINE",
  defaultFloorId: "floor_01",
  defaultMapId: "floor_01_aethelgard",
  defaultZoneKey: "SANCTUARY_PLAZA",
  floors: [
    {
      id: "floor_01",
      floorNumber: 1,
      name: "Aethelgard",
      subtitle: "Tầng 1 — Vùng Đất Khởi Đầu",
      maps: [
        {
          id: "floor_01_aethelgard",
          floorId: "floor_01",
          name: "Aethelgard — Floor 1",
          subtitle: "Overworld Tầng 1",
          defaultZoneKey: "SANCTUARY_PLAZA",
          playableBounds: { minX: -64, maxX: 64, minZ: -30, maxZ: 124.0 },
          zones: FLOOR_01_ZONES_REGISTRY,
        },
        {
          id: "dungeon_aethelgard_ruins",
          floorId: "floor_01",
          name: "Aethelgard Ancient Ruins",
          subtitle: "Hầm Ngục Tầng 1 · Instance",
          defaultZoneKey: "AETHELGARD_ANCIENT_RUINS",
          playableBounds: { minX: -22.5, maxX: 22.5, minZ: -32.5, maxZ: 103.5 },
          zones: [FLOOR_01_DUNGEON_ZONE_DEF],
        },
      ],
    },
  ],
  transitionPortals: FLOOR_01_TRANSITION_PORTALS,
};

const ALL_ZONES: readonly WorldZoneDef[] = [
  ...FLOOR_01_ZONES_REGISTRY,
  FLOOR_01_DUNGEON_ZONE_DEF,
];

const LEGACY_TO_CANONICAL: Readonly<Record<string, CanonicalFloor1ZoneKey>> = {
  STARTING_CITY: "SANCTUARY_PLAZA",
  SANCTUARY_PLAZA: "SANCTUARY_PLAZA",
  OUTSKIRTS: "EMERALD_OUTSKIRTS",
  EMERALD_OUTSKIRTS: "EMERALD_OUTSKIRTS",
  MYSTIC_FOREST: "LUMINA_MYSTIC_FOREST",
  LUMINA_MYSTIC_FOREST: "LUMINA_MYSTIC_FOREST",
  DUNGEON_GATE: "AETHELGARD_DUNGEON_GATE",
  AETHELGARD_DUNGEON_GATE: "AETHELGARD_DUNGEON_GATE",
  DUNGEON_ENTRANCE: "AETHELGARD_ANCIENT_RUINS",
  DUNGEON_CORRIDOR: "AETHELGARD_ANCIENT_RUINS",
  DUNGEON_SANCTUARY: "AETHELGARD_ANCIENT_RUINS",
  DUNGEON_BOSS_CHAMBER: "AETHELGARD_ANCIENT_RUINS",
  AETHELGARD_ANCIENT_RUINS: "AETHELGARD_ANCIENT_RUINS",
};

export function normalizeZoneKey(zoneIdOrKey: string): CanonicalFloor1ZoneKey | null {
  return LEGACY_TO_CANONICAL[zoneIdOrKey] ?? null;
}

export function getZoneDefinition(zoneIdOrKey: string): WorldZoneDef | null {
  const key = normalizeZoneKey(zoneIdOrKey);
  if (!key) return null;
  return ALL_ZONES.find((z) => z.id === key) ?? null;
}

export function getAllZoneDefinitions(): readonly WorldZoneDef[] {
  return ALL_ZONES;
}

export function getSpawnPointById(spawnPointId: string): WorldSpawnPointDef | null {
  for (const zone of ALL_ZONES) {
    const found = zone.spawnPoints.find((s) => s.id === spawnPointId);
    if (found) return found;
  }
  return null;
}

export function getDefaultSpawnForZone(zoneIdOrKey: string): WorldSpawnPointDef | null {
  const zone = getZoneDefinition(zoneIdOrKey);
  if (!zone) return null;
  return (
    zone.spawnPoints.find((s) => s.id === zone.defaultSpawnPointId) ??
    zone.spawnPoints[0] ??
    null
  );
}

export function getTransitionPortalById(portalId: string): WorldTransitionPortalDef | null {
  return FLOOR_01_TRANSITION_PORTALS.find((p) => p.id === portalId) ?? null;
}

export function getPortalsForZone(zoneIdOrKey: string): readonly WorldTransitionPortalDef[] {
  const key = normalizeZoneKey(zoneIdOrKey);
  if (!key) return [];
  return FLOOR_01_TRANSITION_PORTALS.filter((p) => p.sourceZoneKey === key);
}
