import type { Floor1TerrainMaterialProfileId } from "@infinite-realm/shared";
import { FLOOR_01_TERRAIN_DEFINITION } from "./TerrainConfig";
import type { TerrainDefinition, TerrainProfileConfig } from "./TerrainTypes";

const REGISTRY: ReadonlyMap<string, TerrainDefinition> = new Map([
  [FLOOR_01_TERRAIN_DEFINITION.mapId, FLOOR_01_TERRAIN_DEFINITION],
]);

export function getTerrainDefinitionForMap(mapId: string): TerrainDefinition | null {
  return REGISTRY.get(mapId) ?? null;
}

export function getTerrainProfileForPoint(
  definition: TerrainDefinition,
  x: number,
  z: number,
): TerrainProfileConfig {
  for (const profile of definition.profiles) {
    const b = profile.bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return profile;
    }
  }
  return definition.profiles[definition.profiles.length - 1]!;
}

export function getProfileLayers(
  definition: TerrainDefinition,
  profileId: Floor1TerrainMaterialProfileId,
) {
  return definition.materialLayers[profileId];
}

export function makeTerrainChunkId(
  instanceKey: string,
  chunkX: number,
  chunkZ: number,
): string {
  return `terrain_${instanceKey}_c${chunkX}_${chunkZ}`;
}
