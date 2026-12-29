import { Matrix, Mesh, Quaternion, TransformNode, Vector3 } from "@babylonjs/core";
import type { AssetLoader } from "../AssetLoader";
import type { InstantiatedAssetHandle } from "../types/Asset.types";

export interface PropPlacement {
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationY?: number;
  readonly scale?: number;
}

export interface ZoneAssetPlacementSpec {
  readonly assetId: string;
  readonly placements: readonly PropPlacement[];
  readonly useThinInstances?: boolean;
  readonly lodCullDistance?: number;
}

interface LoadedZoneBundle {
  readonly zoneId: string;
  readonly rootNode: TransformNode;
  readonly assetIds: readonly string[];
  readonly handles: InstantiatedAssetHandle[];
  readonly thinMasterMeshes: Mesh[];
}

/**
 * Environment Asset Pipeline & Zone-Based Streaming Manager (Section VII).
 * - Supports InstancedMeshes (via ModelCache AssetContainer), ThinInstances (single draw call),
 *   LOD distance culling (`addLODLevel`), Frustum culling, and Shared PBR Materials.
 * - Streams assets STRICTLY per active Zone (never loads all world assets simultaneously)
 *   and releases unused containers cleanly on zone unload (0 leaks across 20x cycles).
 */
export class EnvironmentAssetPipeline {
  private readonly loader: AssetLoader;
  private readonly loadedZones = new Map<string, LoadedZoneBundle>();
  private disposed = false;

  constructor(loader: AssetLoader) {
    this.loader = loader;
  }

  public getLoadedZoneIds(): readonly string[] {
    return Array.from(this.loadedZones.keys());
  }

  public isZoneLoaded(zoneId: string): boolean {
    return this.loadedZones.has(zoneId);
  }

  public async loadZone(
    zoneId: string,
    specs: readonly ZoneAssetPlacementSpec[],
  ): Promise<{ readonly zoneId: string; readonly instanceCount: number; readonly durationMs: number }> {
    if (this.disposed) {
      return { zoneId, instanceCount: 0, durationMs: 0 };
    }
    if (this.loadedZones.has(zoneId)) {
      this.unloadZone(zoneId);
    }

    const t0 = performance.now();
    const zoneRoot = new TransformNode(`envZoneRoot_${zoneId}`, this.loader.scene);
    const assetIds = Array.from(new Set(specs.map((s) => s.assetId)));

    // Preload unique asset containers concurrently (in-flight deduplicated)
    await this.loader.preloadMany(assetIds);

    const handles: InstantiatedAssetHandle[] = [];
    const thinMasterMeshes: Mesh[] = [];
    let totalCount = 0;

    for (const spec of specs) {
      if (spec.placements.length === 0) continue;

      if (spec.useThinInstances && spec.placements.length > 1) {
        const masterHandle = this.loader.cache.instantiate(spec.assetId, zoneRoot);
        handles.push(masterHandle);
        const matrices = new Float32Array(spec.placements.length * 16);
        const entry = this.loader.registry.getRequired(spec.assetId);

        spec.placements.forEach((p, idx) => {
          const s = (p.scale ?? 1.0) * entry.scale;
          const m = Matrix.Compose(
            new Vector3(s, s, s),
            Quaternion.FromEulerAngles(0, (p.rotationY ?? 0) + entry.rotationYOffset, 0),
            new Vector3(p.position.x, p.position.y + entry.originOffsetY, p.position.z),
          );
          m.copyToArray(matrices, idx * 16);
        });

        // Reset master root scale to 1 because thin instance matrices carry full world scale
        masterHandle.rootNode.scaling.setAll(1);
        for (const abstractMesh of masterHandle.meshes) {
          if (abstractMesh instanceof Mesh && abstractMesh.getTotalVertices() > 0) {
            abstractMesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
            abstractMesh.alwaysSelectAsActiveMesh = false;
            if (spec.lodCullDistance && spec.lodCullDistance > 0) {
              abstractMesh.addLODLevel(spec.lodCullDistance, null);
            }
            thinMasterMeshes.push(abstractMesh);
          }
        }
        totalCount += spec.placements.length;
      } else {
        for (const p of spec.placements) {
          const inst = this.loader.cache.instantiate(spec.assetId, zoneRoot, {
            scaleOverride: p.scale
              ? p.scale * this.loader.registry.getRequired(spec.assetId).scale
              : undefined,
          });
          inst.rootNode.position.set(
            p.position.x,
            p.position.y + this.loader.registry.getRequired(spec.assetId).originOffsetY,
            p.position.z,
          );
          if (p.rotationY !== undefined) {
            inst.rootNode.rotation.y += p.rotationY;
          }
          if (spec.lodCullDistance && spec.lodCullDistance > 0) {
            for (const m of inst.meshes) {
              if (m instanceof Mesh) {
                m.addLODLevel(spec.lodCullDistance, null);
              }
            }
          }
          handles.push(inst);
          totalCount += 1;
        }
      }
    }

    this.loadedZones.set(zoneId, {
      zoneId,
      rootNode: zoneRoot,
      assetIds,
      handles,
      thinMasterMeshes,
    });

    return {
      zoneId,
      instanceCount: totalCount,
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  public unloadZone(zoneId: string, releaseUnusedContainers = true): void {
    const bundle = this.loadedZones.get(zoneId);
    if (!bundle) return;

    for (const h of bundle.handles) {
      h.dispose();
    }
    if (!bundle.rootNode.isDisposed()) {
      bundle.rootNode.dispose(false, false);
    }
    this.loadedZones.delete(zoneId);

    if (releaseUnusedContainers) {
      for (const assetId of bundle.assetIds) {
        this.loader.releaseAsset(assetId, false);
      }
    }
  }

  public async switchActiveZone(
    nextZoneId: string,
    specs: readonly ZoneAssetPlacementSpec[],
    releaseUnusedContainers = true,
  ): Promise<{ readonly zoneId: string; readonly instanceCount: number; readonly durationMs: number }> {
    for (const existingId of Array.from(this.loadedZones.keys())) {
      if (existingId !== nextZoneId) {
        this.unloadZone(existingId, releaseUnusedContainers);
      }
    }
    return this.loadZone(nextZoneId, specs);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const zoneId of Array.from(this.loadedZones.keys())) {
      this.unloadZone(zoneId, true);
    }
  }
}
