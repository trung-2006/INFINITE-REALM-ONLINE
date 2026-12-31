import { FLOOR_01_FOLIAGE_CONFIG } from "./FoliageConfig";
import type { FoliageDefinition } from "./FoliageTypes";

const FOLIAGE_BY_MAP_ID = new Map<string, FoliageDefinition>([
  [FLOOR_01_FOLIAGE_CONFIG.mapId, FLOOR_01_FOLIAGE_CONFIG],
]);

const FOLIAGE_BY_FLOOR_ID = new Map<string, FoliageDefinition>([
  [FLOOR_01_FOLIAGE_CONFIG.floorId, FLOOR_01_FOLIAGE_CONFIG],
]);

/**
 * Extensible 100-Floor Foliage Registry.
 */
export function getFoliageDefinitionForMap(mapId: string): FoliageDefinition | null {
  return FOLIAGE_BY_MAP_ID.get(mapId) ?? null;
}

export function getFoliageDefinitionForFloor(floorId: string): FoliageDefinition | null {
  return FOLIAGE_BY_FLOOR_ID.get(floorId) ?? null;
}
