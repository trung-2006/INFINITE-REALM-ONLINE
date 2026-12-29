import type {
  AbstractMesh,
  AnimationGroup,
  AssetContainer,
  InstantiatedEntries,
  Material,
  Skeleton,
  TransformNode,
} from "@babylonjs/core";

export interface DisposableHandle {
  dispose(): void;
}

/**
 * Deterministic resource disposal utility preventing GPU memory, mesh, skeleton,
 * animation group, material, and texture leaks across Zone load/unload cycles.
 */
export class AssetDisposalManager {
  private readonly tracked = new Set<DisposableHandle>();

  public track<T extends DisposableHandle>(resource: T): T {
    this.tracked.add(resource);
    return resource;
  }

  public untrack(resource: DisposableHandle): void {
    this.tracked.delete(resource);
  }

  public disposeInstantiatedEntries(
    entries: InstantiatedEntries | null,
    rootNode: TransformNode | null,
    extraMeshes: readonly AbstractMesh[] = [],
  ): void {
    if (entries) {
      for (const ag of entries.animationGroups) {
        ag.stop();
        ag.dispose();
      }
      for (const sk of entries.skeletons) {
        sk.dispose();
      }
      for (const node of entries.rootNodes) {
        // Explicitly dispose per-instance MorphTargetManagers (which own GPU RawTexture2DArrays)
        const childMeshes = node.getChildMeshes(false);
        for (const m of childMeshes) {
          if (m.morphTargetManager) {
            m.morphTargetManager.dispose();
            m.morphTargetManager = null;
          }
        }
        // Dispose meshes & transform nodes WITHOUT destroying shared container materials/textures
        node.dispose(false, false);
      }
    }

    for (const mesh of extraMeshes) {
      if (!mesh.isDisposed()) {
        mesh.dispose(false, false);
      }
    }

    if (rootNode && !rootNode.isDisposed()) {
      rootNode.dispose(false, false);
    }
  }

  public disposeContainer(container: AssetContainer | null): void {
    if (!container) return;
    for (const ag of container.animationGroups) {
      ag.stop();
    }
    container.dispose();
  }

  public disposeLooseGroup(
    meshes: readonly AbstractMesh[],
    skeletons: readonly Skeleton[],
    animationGroups: readonly AnimationGroup[],
    materials: readonly Material[] = [],
  ): void {
    for (const ag of animationGroups) {
      ag.stop();
      ag.dispose();
    }
    for (const sk of skeletons) {
      sk.dispose();
    }
    for (const mesh of meshes) {
      if (!mesh.isDisposed()) {
        mesh.dispose(false, false);
      }
    }
    for (const mat of materials) {
      mat.dispose(false, true);
    }
  }

  public disposeAllTracked(): void {
    for (const item of Array.from(this.tracked)) {
      try {
        item.dispose();
      } catch {
        // Best-effort cleanup so one disposed resource never blocks remaining cleanups
      }
    }
    this.tracked.clear();
  }

  public getTrackedCount(): number {
    return this.tracked.size;
  }
}
