import type { Mesh, Scene, ShadowGenerator } from "@babylonjs/core";
import { CityBuildingFactory, type BuiltDistrictBatch } from "./CityBuildingFactory";
import type { CityLODManager } from "./CityLODManager";
import type { CityMaterialManager } from "./CityMaterialManager";
import type {
  CityBuildingSpec,
  CityDistrictDef,
  CityDistrictId,
  CityDistrictStats,
} from "./CityTypes";

/**
 * Coordinates building batching and LOD registration across all city districts.
 */
export class CityDistrictManager {
  private readonly factory: CityBuildingFactory;
  private readonly lodManager: CityLODManager;
  private readonly districts: readonly CityDistrictDef[];
  private readonly batches = new Map<CityDistrictId, BuiltDistrictBatch>();
  private readonly allMeshes: Mesh[] = [];

  constructor(
    scene: Scene,
    materials: CityMaterialManager,
    lodManager: CityLODManager,
    districts: readonly CityDistrictDef[],
    shadowGenerator?: ShadowGenerator,
  ) {
    this.factory = new CityBuildingFactory(scene, materials, shadowGenerator);
    this.lodManager = lodManager;
    this.districts = districts;
  }

  public buildAll(buildings: readonly CityBuildingSpec[]): readonly Mesh[] {
    const byDistrict = new Map<CityDistrictId, CityBuildingSpec[]>();
    for (const d of this.districts) {
      byDistrict.set(d.id, []);
    }
    for (const b of buildings) {
      byDistrict.get(b.districtId)?.push(b);
    }

    for (const district of this.districts) {
      const list = byDistrict.get(district.id) ?? [];
      const batch = this.factory.buildDistrictBuildings(
        district.id,
        list,
        district.isPlayableCore,
      );
      this.batches.set(district.id, batch);

      this.allMeshes.push(...batch.lod0Meshes, ...batch.lod1Meshes, ...batch.lod2Meshes);

      this.lodManager.registerGroup({
        districtId: district.id,
        centerX: district.centerX,
        centerZ: district.centerZ,
        alwaysVisible: district.isPlayableCore,
        lod0Meshes: batch.lod0Meshes,
        lod1Meshes: batch.lod1Meshes,
        lod2Meshes: batch.lod2Meshes,
      });
    }

    return this.allMeshes;
  }

  public getDistrictDefs(): readonly CityDistrictDef[] {
    return this.districts;
  }

  public getDistrictStats(): readonly CityDistrictStats[] {
    return this.districts.map((d) => {
      const batch = this.batches.get(d.id);
      const meshCount = batch
        ? batch.lod0Meshes.length + batch.lod1Meshes.length + batch.lod2Meshes.length
        : 0;
      return {
        id: d.id,
        name: d.displayName,
        buildingCount: batch?.buildingCount ?? 0,
        meshCount,
        activeLod: this.lodManager.getActiveLodForDistrict(d.id),
      };
    });
  }

  public dispose(): void {
    for (const mesh of this.allMeshes) {
      mesh.dispose();
    }
    this.allMeshes.length = 0;
    this.batches.clear();
  }
}
