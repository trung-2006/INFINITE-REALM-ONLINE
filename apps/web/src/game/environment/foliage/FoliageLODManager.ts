import type { BuiltFoliageChunk } from "./FoliageInstanceBuilder";
import type { FoliageMaterialManager } from "./FoliageMaterialManager";
import type { FoliageDebugMode, FoliageLODLevel } from "./FoliageTypes";

interface ManagedFoliageChunk {
  readonly chunk: BuiltFoliageChunk;
  treeLod: FoliageLODLevel;
  clutterVisible: boolean;
}

/**
 * Per-chunk distance LOD & clutter culling manager for Floor 1 foliage.
 * Keeps near chunks in full LOD0 detail, mid-range trees in LOD1 silhouettes,
 * and culls small ground clutter beyond clutterCull distance for high FPS.
 */
export class FoliageLODManager {
  private readonly lod0Dist: number;
  private readonly lod1Dist: number;
  private readonly clutterCullDist: number;
  private readonly treeCullDist: number;
  private readonly materials: FoliageMaterialManager;
  private readonly entries: ManagedFoliageChunk[] = [];
  private debugMode: FoliageDebugMode = "off";

  constructor(
    materials: FoliageMaterialManager,
    distances: {
      readonly lod0: number;
      readonly lod1: number;
      readonly clutterCull: number;
      readonly treeCull: number;
    },
  ) {
    this.materials = materials;
    this.lod0Dist = distances.lod0;
    this.lod1Dist = distances.lod1;
    this.clutterCullDist = distances.clutterCull;
    this.treeCullDist = distances.treeCull;
  }

  public registerChunks(chunks: readonly BuiltFoliageChunk[]): void {
    for (const chunk of chunks) {
      const entry: ManagedFoliageChunk = {
        chunk,
        treeLod: 2,
        clutterVisible: false,
      };
      this.entries.push(entry);
      this.applyState(entry, 0, true);
    }
  }

  public update(cameraX: number, cameraZ: number): void {
    for (const entry of this.entries) {
      const dist = Math.hypot(cameraX - entry.chunk.centerX, cameraZ - entry.chunk.centerZ);
      const nextTreeLod: FoliageLODLevel =
        dist <= this.lod0Dist ? 0 : dist <= this.treeCullDist ? 1 : 2;
      const nextClutter = dist <= this.clutterCullDist;
      if (nextTreeLod !== entry.treeLod || nextClutter !== entry.clutterVisible) {
        this.applyState(entry, nextTreeLod, nextClutter);
      }
    }
    void this.lod1Dist;
  }

  public setDebugMode(mode: FoliageDebugMode): void {
    if (this.debugMode === mode) return;
    this.debugMode = mode;
    for (const entry of this.entries) {
      for (const item of entry.chunk.treeLod0Meshes) {
        item.mesh.material =
          mode === "lod" ? this.materials.getLodDebugMaterial(0) : this.materials.get(item.baseMat);
      }
      for (const item of entry.chunk.treeLod1Meshes) {
        item.mesh.material =
          mode === "lod" ? this.materials.getLodDebugMaterial(1) : this.materials.get(item.baseMat);
      }
      for (const item of entry.chunk.clutterMeshes) {
        item.mesh.material =
          mode === "lod" ? this.materials.getLodDebugMaterial(0) : this.materials.get(item.baseMat);
      }
    }
  }

  public getDebugMode(): FoliageDebugMode {
    return this.debugMode;
  }

  public getActiveLodCounts(): { readonly lod0: number; readonly lod1: number; readonly culled: number } {
    let lod0 = 0;
    let lod1 = 0;
    let culled = 0;
    for (const e of this.entries) {
      if (e.treeLod === 0) lod0++;
      else if (e.treeLod === 1) lod1++;
      else culled++;
    }
    return { lod0, lod1, culled };
  }

  public clear(): void {
    this.entries.length = 0;
  }

  private applyState(
    entry: ManagedFoliageChunk,
    treeLod: FoliageLODLevel,
    clutterVisible: boolean,
  ): void {
    entry.treeLod = treeLod;
    entry.clutterVisible = clutterVisible;
    for (const item of entry.chunk.treeLod0Meshes) {
      item.mesh.setEnabled(treeLod === 0);
    }
    for (const item of entry.chunk.treeLod1Meshes) {
      item.mesh.setEnabled(treeLod === 1);
    }
    for (const item of entry.chunk.clutterMeshes) {
      item.mesh.setEnabled(clutterVisible);
    }
  }
}
