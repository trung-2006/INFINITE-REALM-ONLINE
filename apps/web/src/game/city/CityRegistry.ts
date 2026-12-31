import { FLOOR_01_SANCTUARY_CAPITAL_CONFIG } from "./CityConfig";
import type { CityDefinition } from "./CityTypes";

const CITY_BY_MAP_ID = new Map<string, CityDefinition>([
  [FLOOR_01_SANCTUARY_CAPITAL_CONFIG.mapId, FLOOR_01_SANCTUARY_CAPITAL_CONFIG],
]);

const CITY_BY_FLOOR_ID = new Map<string, CityDefinition>([
  [FLOOR_01_SANCTUARY_CAPITAL_CONFIG.floorId, FLOOR_01_SANCTUARY_CAPITAL_CONFIG],
]);

/**
 * Extensible 100-Floor City Registry.
 * Future Floors 2-100 register their CityDefinition here without modifying CityWorldBuilder.
 */
export function getCityDefinitionForMap(mapId: string): CityDefinition | null {
  return CITY_BY_MAP_ID.get(mapId) ?? null;
}

export function getCityDefinitionForFloor(floorId: string): CityDefinition | null {
  return CITY_BY_FLOOR_ID.get(floorId) ?? null;
}

export function listRegisteredCityDefinitions(): readonly CityDefinition[] {
  return Array.from(CITY_BY_MAP_ID.values());
}
