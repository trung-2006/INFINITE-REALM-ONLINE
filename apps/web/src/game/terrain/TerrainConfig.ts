import {
  FLOOR_01_CHUNK_SIZE,
  FLOOR_01_LOD_DISTANCES,
  FLOOR_01_LOD_RESOLUTIONS,
  FLOOR_01_MATERIAL_LAYERS_BY_PROFILE,
  FLOOR_01_TERRAIN_BOUNDS,
  FLOOR_01_TERRAIN_MAX_SLOPE,
  FLOOR_01_TERRAIN_SEED,
  FLOOR_01_WATER_BODIES,
} from "@infinite-realm/shared";
import type { TerrainDefinition } from "./TerrainTypes";

export const FLOOR_01_TERRAIN_DEFINITION: TerrainDefinition = {
  id: "terrain_floor_01_aethelgard",
  mapId: "floor_01_aethelgard",
  seed: FLOOR_01_TERRAIN_SEED,
  chunkSize: FLOOR_01_CHUNK_SIZE,
  bounds: FLOOR_01_TERRAIN_BOUNDS,
  lodDistances: FLOOR_01_LOD_DISTANCES,
  lodResolutions: FLOOR_01_LOD_RESOLUTIONS,
  maxSlope: FLOOR_01_TERRAIN_MAX_SLOPE,
  profiles: [
    {
      id: "AETHELGARD_CITY",
      zoneKey: "SANCTUARY_CAPITAL",
      name: "Sanctuary Capital Terrain",
      bounds: { minX: -96, maxX: 96, minZ: -64, maxZ: 38 },
    },
    {
      id: "EMERALD_OUTSKIRTS",
      zoneKey: "EMERALD_OUTSKIRTS",
      name: "Emerald Outskirts Terrain",
      bounds: { minX: -96, maxX: 96, minZ: 38, maxZ: 70 },
    },
    {
      id: "LUMINA_FOREST",
      zoneKey: "LUMINA_MYSTIC_FOREST",
      name: "Lumina Mystic Forest Terrain",
      bounds: { minX: -96, maxX: 96, minZ: 70, maxZ: 106 },
    },
    {
      id: "ANCIENT_RUINS",
      zoneKey: "ANCIENT_RUINS",
      name: "Ancient Ruins & Dungeon Gate Terrain",
      bounds: { minX: -96, maxX: 96, minZ: 106, maxZ: 160 },
    },
  ],
  materialLayers: FLOOR_01_MATERIAL_LAYERS_BY_PROFILE,
  waterBodies: FLOOR_01_WATER_BODIES,
};
