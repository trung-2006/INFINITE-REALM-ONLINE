import { Mesh, Scene, ShadowGenerator } from "@babylonjs/core";
import { generateCityBuildingParts } from "./CityBuildingGenerator";
import type { CityMaterialManager } from "./CityMaterialManager";
import type { CityBuildingSpec, CityDistrictId, CityLODLevel, CityMaterialKey } from "./CityTypes";

export interface BuiltDistrictBatch {
  readonly districtId: CityDistrictId;
  readonly lod0Meshes: Mesh[];
  readonly lod1Meshes: Mesh[];
  readonly lod2Meshes: Mesh[];
  readonly buildingCount: number;
}

/**
 * Builds and statically merges buildings per (district, lod, material) bucket via
 * Mesh.MergeMeshes so 120+ multi-part fantasy buildings render with minimal draw calls.
 */
export class CityBuildingFactory {
  private readonly scene: Scene;
  private readonly materials: CityMaterialManager;
  private readonly shadowGenerator?: ShadowGenerator;

  constructor(
    scene: Scene,
    materials: CityMaterialManager,
    shadowGenerator?: ShadowGenerator,
  ) {
    this.scene = scene;
    this.materials = materials;
    this.shadowGenerator = shadowGenerator;
  }

  public buildDistrictBuildings(
    districtId: CityDistrictId,
    buildings: readonly CityBuildingSpec[],
    isPlayableCore: boolean,
  ): BuiltDistrictBatch {
    const lod0Meshes = this.buildMergedLod(districtId, buildings, 0, isPlayableCore);
    const lod1Meshes = isPlayableCore ? [] : this.buildMergedLod(districtId, buildings, 1, false);
    const lod2Meshes = isPlayableCore ? [] : this.buildMergedLod(districtId, buildings, 2, false);

    return {
      districtId,
      lod0Meshes,
      lod1Meshes,
      lod2Meshes,
      buildingCount: buildings.length,
    };
  }

  private buildMergedLod(
    districtId: CityDistrictId,
    buildings: readonly CityBuildingSpec[],
    lod: CityLODLevel,
    enableShadows: boolean,
  ): Mesh[] {
    if (buildings.length === 0) return [];
    const buckets = new Map<CityMaterialKey, Mesh[]>();

    for (const spec of buildings) {
      const parts = generateCityBuildingParts(this.scene, spec, lod);
      for (const part of parts) {
        let arr = buckets.get(part.matKey);
        if (!arr) {
          arr = [];
          buckets.set(part.matKey, arr);
        }
        arr.push(part.mesh);
      }
    }

    const mergedMeshes: Mesh[] = [];
    for (const [matKey, list] of buckets.entries()) {
      if (list.length === 0) continue;
      let finalMesh: Mesh;
      if (list.length === 1) {
        finalMesh = list[0]!;
        finalMesh.name = `city_${districtId}_lod${lod}_${matKey}`;
      } else {
        const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false);
        if (!merged) continue;
        merged.name = `city_${districtId}_lod${lod}_${matKey}`;
        finalMesh = merged;
      }
      finalMesh.material = this.materials.get(matKey);
      finalMesh.isPickable = false;
      finalMesh.receiveShadows = enableShadows;
      finalMesh.doNotSyncBoundingInfo = true;
      finalMesh.freezeWorldMatrix();
      if (enableShadows && this.shadowGenerator && matKey !== "window_warm" && matKey !== "stained_glass") {
        this.shadowGenerator.addShadowCaster(finalMesh);
      }
      mergedMeshes.push(finalMesh);
    }

    return mergedMeshes;
  }
}
