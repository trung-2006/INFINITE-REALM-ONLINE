import type { AbstractMesh } from "@babylonjs/core";
import type { CityDistrictId, CityLODLevel } from "./CityTypes";

export interface CityLODGroup {
  readonly districtId: CityDistrictId;
  readonly centerX: number;
  readonly centerZ: number;
  readonly alwaysVisible: boolean;
  readonly lod0Meshes: readonly AbstractMesh[];
  readonly lod1Meshes: readonly AbstractMesh[];
  readonly lod2Meshes: readonly AbstractMesh[];
  activeLod: CityLODLevel;
}

/**
 * Distance-based LOD controller for city district batches and landmarks.
 * Keeps near districts in full architectural detail (LOD0), mid-range in simplified
 * massing (LOD1), and far skyline silhouettes lightweight (LOD2).
 */
export class CityLODManager {
  private readonly lod0Distance: number;
  private readonly lod1Distance: number;
  private readonly groups: CityLODGroup[] = [];

  constructor(lod0Distance = 120, lod1Distance = 260) {
    this.lod0Distance = lod0Distance;
    this.lod1Distance = lod1Distance;
  }

  public registerGroup(group: Omit<CityLODGroup, "activeLod">): void {
    const entry: CityLODGroup = { ...group, activeLod: 0 };
    this.groups.push(entry);
    this.applyLod(entry, 0);
  }

  public update(cameraX: number, cameraZ: number): void {
    for (const group of this.groups) {
      const dist = Math.hypot(cameraX - group.centerX, cameraZ - group.centerZ);
      const nextLod: CityLODLevel =
        group.alwaysVisible || dist <= this.lod0Distance
          ? 0
          : dist <= this.lod1Distance
            ? 1
            : 2;
      if (nextLod !== group.activeLod) {
        this.applyLod(group, nextLod);
      }
    }
  }

  public getActiveLodForDistrict(districtId: CityDistrictId): CityLODLevel {
    const g = this.groups.find((x) => x.districtId === districtId);
    return g?.activeLod ?? 0;
  }

  public getActiveLodCounts(): { readonly lod0: number; readonly lod1: number; readonly lod2: number } {
    let lod0 = 0;
    let lod1 = 0;
    let lod2 = 0;
    for (const g of this.groups) {
      if (g.activeLod === 0) lod0++;
      else if (g.activeLod === 1) lod1++;
      else lod2++;
    }
    return { lod0, lod1, lod2 };
  }

  public clear(): void {
    this.groups.length = 0;
  }

  private applyLod(group: CityLODGroup, level: CityLODLevel): void {
    group.activeLod = level;
    const hasLod1 = group.lod1Meshes.length > 0;
    const hasLod2 = group.lod2Meshes.length > 0;
    const effective: CityLODLevel =
      level === 2 ? (hasLod2 ? 2 : hasLod1 ? 1 : 0) : level === 1 ? (hasLod1 ? 1 : 0) : 0;

    for (const m of group.lod0Meshes) m.setEnabled(effective === 0);
    for (const m of group.lod1Meshes) m.setEnabled(effective === 1);
    for (const m of group.lod2Meshes) m.setEnabled(effective === 2);
  }
}
