import type { Scene, ShadowGenerator } from "@babylonjs/core";
import { getCityDefinitionForMap } from "../../city/CityRegistry";
import { CityWorldBuilder } from "../../city/CityWorldBuilder";
import type { GroundPhysics } from "../../physics/GroundPhysics";
import type { WorldMaterialPalette } from "./SharedMaterials";
import type { BuiltSectionHandles } from "./TerrainBuilder";

/**
 * Floor 1 Sanctuary Capital builder — delegates to the modular 100-Floor
 * CityWorldBuilder system (Task 019-F) while preserving full Task 005–019-E-HF
 * playable-zone collider, NPC, spawn, and portal parity.
 */
export function buildStartingCity(
  scene: Scene,
  physics: GroundPhysics,
  _palette: WorldMaterialPalette,
  shadowGenerator: ShadowGenerator,
  mapId = "floor_01_aethelgard",
): BuiltSectionHandles {
  const definition = getCityDefinitionForMap(mapId);
  if (!definition) {
    return {
      meshes: [],
      dispose: () => {},
    };
  }

  const city = new CityWorldBuilder(scene, physics, definition, shadowGenerator);
  const meshes = [...city.build()];

  return {
    meshes,
    city,
    updateAmbient: (elapsedSeconds: number) => {
      city.update(elapsedSeconds);
    },
    dispose: () => {
      city.dispose();
    },
  };
}
