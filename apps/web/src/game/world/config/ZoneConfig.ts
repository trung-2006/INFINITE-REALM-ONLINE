export type ZoneId =
  | "STARTING_CITY"
  | "OUTSKIRTS"
  | "MYSTIC_FOREST"
  | "DUNGEON_GATE"
  | "DUNGEON_ENTRANCE"
  | "DUNGEON_CORRIDOR"
  | "DUNGEON_SANCTUARY"
  | "DUNGEON_BOSS_CHAMBER";

export interface ZoneBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface SpawnPointConfig {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly label: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationY: number;
}

export interface ZoneConfig {
  readonly id: ZoneId;
  readonly name: string;
  readonly subtitle: string;
  readonly priority: number;
  readonly bounds: ZoneBounds;
  readonly spawnPoint: SpawnPointConfig;
  readonly accentColor: string;
}

export const FLOOR_01_ZONES: readonly ZoneConfig[] = [
  {
    id: "STARTING_CITY",
    name: "Sanctuary Plaza",
    subtitle: "Thành Khởi Đầu · Tầng 1",
    priority: 10,
    bounds: { minX: -350, maxX: 350, minZ: -668, maxZ: 34 },
    spawnPoint: {
      id: "spawn_starting_city",
      zoneId: "STARTING_CITY",
      label: "Quảng Trường Trung Tâm",
      position: { x: 0, y: 0, z: -7 },
      rotationY: 0,
    },
    accentColor: "#7ad3ff",
  },
  {
    id: "OUTSKIRTS",
    name: "Emerald Outskirts",
    subtitle: "Ngoại Ô Thảo Nguyên · Tầng 1",
    priority: 20,
    bounds: { minX: -70, maxX: 70, minZ: 34, maxZ: 70 },
    spawnPoint: {
      id: "spawn_outskirts",
      zoneId: "OUTSKIRTS",
      label: "Cổng Bắc Thảo Nguyên",
      position: { x: 0, y: 0, z: 39 },
      rotationY: 0,
    },
    accentColor: "#6ee7b7",
  },
  {
    id: "MYSTIC_FOREST",
    name: "Lumina Mystic Forest",
    subtitle: "Rừng Huyền Bí · Tầng 1",
    priority: 30,
    bounds: { minX: -70, maxX: 70, minZ: 70, maxZ: 106 },
    spawnPoint: {
      id: "spawn_mystic_forest",
      zoneId: "MYSTIC_FOREST",
      label: "Lối Vào Rừng Huyền Bí",
      position: { x: 0, y: 0, z: 75 },
      rotationY: 0,
    },
    accentColor: "#a78bfa",
  },
  {
    id: "DUNGEON_GATE",
    name: "Aethelgard Dungeon Gate",
    subtitle: "Cổng Hầm Ngục · Tầng 1",
    priority: 40,
    bounds: { minX: -70, maxX: 70, minZ: 106, maxZ: 136 },
    spawnPoint: {
      id: "spawn_dungeon_gate",
      zoneId: "DUNGEON_GATE",
      label: "Sân Chờ Cổng Hầm Ngục",
      position: { x: 0, y: 0, z: 111 },
      rotationY: 0,
    },
    accentColor: "#f472b6",
  },
];

export const DUNGEON_AETHELGARD_ZONES: readonly ZoneConfig[] = [
  {
    id: "DUNGEON_ENTRANCE",
    name: "Entrance Hall",
    subtitle: "Khu 1 · Tiền Sảnh Cổ Tháp",
    priority: 10,
    bounds: { minX: -24, maxX: 24, minZ: -35, maxZ: -14 },
    spawnPoint: {
      id: "spawn_dungeon_entrance",
      zoneId: "DUNGEON_ENTRANCE",
      label: "Cổng Vào Aethelgard Ruins",
      position: { x: 0, y: 0, z: -28 },
      rotationY: 0,
    },
    accentColor: "#38bdf8",
  },
  {
    id: "DUNGEON_CORRIDOR",
    name: "Ruined Corridor",
    subtitle: "Khu 2 · Hành Lang Đổ Nát",
    priority: 20,
    bounds: { minX: -24, maxX: 24, minZ: -14, maxZ: 24 },
    spawnPoint: {
      id: "spawn_dungeon_corridor",
      zoneId: "DUNGEON_CORRIDOR",
      label: "Đầu Hành Lang Cổ",
      position: { x: 0, y: 0, z: -10 },
      rotationY: 0,
    },
    accentColor: "#a78bfa",
  },
  {
    id: "DUNGEON_SANCTUARY",
    name: "Ancient Sanctuary",
    subtitle: "Khu 3 · Thánh Điện Cổ Đại",
    priority: 30,
    bounds: { minX: -24, maxX: 24, minZ: 24, maxZ: 62 },
    spawnPoint: {
      id: "spawn_dungeon_sanctuary",
      zoneId: "DUNGEON_SANCTUARY",
      label: "Trung Tâm Thánh Điện",
      position: { x: 0, y: 0, z: 30 },
      rotationY: 0,
    },
    accentColor: "#f59e0b",
  },
  {
    id: "DUNGEON_BOSS_CHAMBER",
    name: "Boss Chamber",
    subtitle: "Khu 4 · Đấu Trường Ancient Guardian",
    priority: 40,
    bounds: { minX: -24, maxX: 24, minZ: 62, maxZ: 108 },
    spawnPoint: {
      id: "spawn_dungeon_boss_chamber",
      zoneId: "DUNGEON_BOSS_CHAMBER",
      label: "Cửa Đấu Trường Boss",
      position: { x: 0, y: 0, z: 66 },
      rotationY: 0,
    },
    accentColor: "#fb7185",
  },
];
