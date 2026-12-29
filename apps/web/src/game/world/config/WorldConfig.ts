import {
  DUNGEON_AETHELGARD_MAP_CONFIG,
  FLOOR_01_MAP_CONFIG,
  type MapConfig,
} from "./MapConfig";

export interface WorldConfig {
  readonly worldName: string;
  readonly maxFloorsPlanned: number;
  readonly defaultMapId: string;
  readonly shadowMapSize: number;
  readonly maps: readonly MapConfig[];
}

export const DEFAULT_WORLD_CONFIG: WorldConfig = {
  worldName: "Aethelgard Realm",
  maxFloorsPlanned: 100,
  defaultMapId: FLOOR_01_MAP_CONFIG.id,
  shadowMapSize: 1024,
  maps: [FLOOR_01_MAP_CONFIG, DUNGEON_AETHELGARD_MAP_CONFIG],
};
