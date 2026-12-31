import { FLOOR_01_PLAYABLE_BOUNDS } from "@infinite-realm/shared";
import {
  DUNGEON_AETHELGARD_ZONES,
  FLOOR_01_ZONES,
  type ZoneConfig,
  type ZoneId,
} from "./ZoneConfig";

export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface InteractionMarkerConfig {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly label: string;
  readonly description: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly radius: number;
}

export interface MapAtmosphereConfig {
  readonly clearColor: readonly [number, number, number, number];
  readonly fogColor: readonly [number, number, number];
  readonly fogDensity: number;
  readonly sunDirection: readonly [number, number, number];
  readonly sunPosition: readonly [number, number, number];
  readonly sunIntensity: number;
  readonly hemiIntensity: number;
}

export interface MapConfig {
  readonly id: string;
  readonly floorNumber: number;
  readonly name: string;
  readonly subtitle: string;
  readonly defaultZoneId: ZoneId;
  readonly playableBounds: WorldBounds;
  readonly terrainSize: { readonly width: number; readonly depth: number; readonly centerZ: number };
  readonly atmosphere: MapAtmosphereConfig;
  readonly zones: readonly ZoneConfig[];
  readonly interactionMarkers: readonly InteractionMarkerConfig[];
}

export const FLOOR_01_MAP_CONFIG: MapConfig = {
  id: "floor_01_aethelgard",
  floorNumber: 1,
  name: "Aethelgard — Floor 1",
  subtitle: "Vùng Đất Khởi Đầu",
  defaultZoneId: "STARTING_CITY",
  playableBounds: FLOOR_01_PLAYABLE_BOUNDS,
  terrainSize: {
    width: 190,
    depth: 220,
    centerZ: 46,
  },
  atmosphere: {
    clearColor: [0.16, 0.28, 0.48, 1],
    fogColor: [0.22, 0.35, 0.56],
    fogDensity: 0.0048,
    sunDirection: [-0.55, -1.15, -0.45],
    sunPosition: [28, 48, 22],
    sunIntensity: 1.15,
    hemiIntensity: 0.92,
  },
  zones: FLOOR_01_ZONES,
  interactionMarkers: [
    {
      id: "dungeon_floor_01_portal",
      zoneId: "DUNGEON_GATE",
      label: "Aethelgard Ancient Ruins — Floor 1 Dungeon",
      description: "Nhấn [E] để mở bảng vào Dungeon và đối đầu Ancient Ruin Guardian.",
      position: { x: 0, y: 0, z: 118.5 },
      radius: 4.2,
    },
  ],
};

export const DUNGEON_AETHELGARD_MAP_CONFIG: MapConfig = {
  id: "dungeon_aethelgard_ruins",
  floorNumber: 1,
  name: "Aethelgard Ancient Ruins",
  subtitle: "Hầm Ngục Tầng 1 · Instance",
  defaultZoneId: "DUNGEON_ENTRANCE",
  playableBounds: {
    minX: -22.5,
    maxX: 22.5,
    minZ: -32.5,
    maxZ: 103.5,
  },
  terrainSize: {
    width: 72,
    depth: 164,
    centerZ: 36,
  },
  atmosphere: {
    clearColor: [0.05, 0.06, 0.11, 1],
    fogColor: [0.08, 0.09, 0.16],
    fogDensity: 0.0082,
    sunDirection: [-0.35, -1.25, -0.3],
    sunPosition: [16, 42, 40],
    sunIntensity: 0.85,
    hemiIntensity: 0.68,
  },
  zones: DUNGEON_AETHELGARD_ZONES,
  interactionMarkers: [],
};
