export type ZoneId = "STARTING_CITY" | "OUTSKIRTS" | "MYSTIC_FOREST" | "DUNGEON_GATE";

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
    bounds: { minX: -35, maxX: 35, minZ: -34, maxZ: 34 },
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
    bounds: { minX: -70, maxX: 70, minZ: -34, maxZ: 70 },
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
