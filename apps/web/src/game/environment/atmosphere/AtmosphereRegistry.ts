import {
  DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG,
  FLOOR_01_ATMOSPHERE_CONFIG,
} from "./AtmosphereConfig";
import type { AtmosphereDefinition } from "./AtmosphereTypes";

const ATMOSPHERE_BY_MAP_ID = new Map<string, AtmosphereDefinition>([
  [FLOOR_01_ATMOSPHERE_CONFIG.mapId, FLOOR_01_ATMOSPHERE_CONFIG],
  [DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG.mapId, DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG],
]);

const ATMOSPHERE_BY_FLOOR_ID = new Map<string, AtmosphereDefinition>([
  [FLOOR_01_ATMOSPHERE_CONFIG.floorId, FLOOR_01_ATMOSPHERE_CONFIG],
]);

/**
 * Extensible 100-Floor Atmosphere Registry.
 */
export function getAtmosphereDefinitionForMap(mapId: string): AtmosphereDefinition | null {
  return ATMOSPHERE_BY_MAP_ID.get(mapId) ?? null;
}

export function getAtmosphereDefinitionForFloor(floorId: string): AtmosphereDefinition | null {
  return ATMOSPHERE_BY_FLOOR_ID.get(floorId) ?? null;
}
