import {
  AbstractMesh,
  AssetContainer,
  MeshBuilder,
  Scene,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { AssetDisposalManager } from "./AssetDisposalManager";
import {
  optimizeLoadedAssetContainer,
  type ContainerOptimizationStats,
} from "./ContainerMeshOptimizer";
import { MaterialManager } from "./MaterialManager";
import type {
  AssetManifestEntry,
  CachedAssetRecord,
  CachedContainerDiagnostic,
  InstantiatedAssetHandle,
} from "./types/Asset.types";

/**
 * Stores loaded Babylon.js AssetContainers keyed by assetId so multiple entities
 * share GPU buffers, materials, and textures without reloading or duplicating textures.
 */
export class ModelCache {
  private readonly scene: Scene;
  private readonly disposal: AssetDisposalManager;
  private readonly materialManager: MaterialManager;
  private readonly records = new Map<string, CachedAssetRecord>();
  private readonly optimizationStats = new Map<string, ContainerOptimizationStats>();
  private readonly activeInstances = new Set<InstantiatedAssetHandle>();
  private instanceSeq = 0;
  private cacheHits = 0;
  private cacheMisses = 0;
  private duplicatePutBlockedCount = 0;
  private disposedContainers = 0;

  constructor(
    scene: Scene,
    disposal: AssetDisposalManager,
    materialManager: MaterialManager,
  ) {
    this.scene = scene;
    this.disposal = disposal;
    this.materialManager = materialManager;
  }

  public has(assetId: string): boolean {
    return this.records.has(assetId);
  }

  public getRecord(assetId: string): CachedAssetRecord | undefined {
    const rec = this.records.get(assetId);
    if (rec) {
      this.cacheHits += 1;
    } else {
      this.cacheMisses += 1;
    }
    return rec;
  }

  public peekRecord(assetId: string): CachedAssetRecord | undefined {
    return this.records.get(assetId);
  }

  public put(
    entry: AssetManifestEntry,
    container: AssetContainer | null,
    loadDurationMs: number,
    isFallback: boolean,
  ): CachedAssetRecord {
    const existing = this.records.get(entry.id);
    if (existing) {
      this.duplicatePutBlockedCount += 1;
      this.disposal.disposeContainer(container);
      return existing;
    }

    // Optimize loaded GLB container ONCE before caching: deduplicates identical skeletons
    // and merges same-(parent, skeleton, material) non-morph primitives without modifying .glb files.
    if (container && !isFallback) {
      const optStats = optimizeLoadedAssetContainer(entry.id, container);
      this.optimizationStats.set(entry.id, optStats);
    }

    // Ensure container stays out of scene until instantiated
    container?.removeAllFromScene();

    const record: CachedAssetRecord = {
      entry,
      container,
      isFallback,
      loadedAtMs: performance.now(),
      loadDurationMs,
      refCount: 0,
    };
    this.records.set(entry.id, record);
    return record;
  }

  /**
   * Creates an independent scene instance from a cached AssetContainer while sharing
   * underlying materials and textures (zero duplicate texture allocations).
   */
  public instantiate(
    assetId: string,
    parent?: TransformNode | null,
    options?: {
      readonly scaleOverride?: number;
      readonly cloneMaterials?: boolean;
    },
  ): InstantiatedAssetHandle {
    const record = this.records.get(assetId);
    if (!record) {
      throw new Error(`[ModelCache] Asset "${assetId}" is not loaded in cache.`);
    }

    this.instanceSeq += 1;
    const instanceId = `${assetId}_inst_${this.instanceSeq}`;
    const rootNode = new TransformNode(`${instanceId}_root`, this.scene);
    if (parent) {
      rootNode.parent = parent;
    }

    const scale = options?.scaleOverride ?? record.entry.scale;
    rootNode.scaling.setAll(scale);
    rootNode.rotation.y = record.entry.rotationYOffset;
    rootNode.position.y = record.entry.originOffsetY;

    record.refCount += 1;

    if (!record.container || record.isFallback) {
      return this.buildFallbackHandle(record, instanceId, rootNode);
    }

    const instantiated = record.container.instantiateModelsToScene(
      (sourceName) => `${instanceId}_${sourceName}`,
      Boolean(options?.cloneMaterials),
      { doNotInstantiate: false },
    );

    const meshes: AbstractMesh[] = [];
    for (const rNode of instantiated.rootNodes) {
      rNode.parent = rootNode;
      if (rNode instanceof AbstractMesh) {
        rNode.isPickable = false;
        rNode.alwaysSelectAsActiveMesh = false;
        meshes.push(rNode);
      }
      for (const childMesh of rNode.getChildMeshes(false)) {
        childMesh.isPickable = false;
        childMesh.alwaysSelectAsActiveMesh = false;
        meshes.push(childMesh);
      }
    }

    // Keep world bounding box synced with entity root transform so non-origin entities remain in camera frustum
    for (const m of meshes) {
      if (m.skeleton) {
        m.doNotSyncBoundingInfo = false;
      }
    }

    // Stop auto-started animations until AnimationAssetManager explicitly drives them
    for (const ag of instantiated.animationGroups) {
      ag.stop();
    }

    let disposed = false;
    const handle: InstantiatedAssetHandle = {
      assetId,
      instanceId,
      rootNode,
      meshes,
      skeletons: instantiated.skeletons,
      animationGroups: instantiated.animationGroups,
      entries: instantiated,
      isFallback: false,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        this.activeInstances.delete(handle);
        this.disposal.disposeInstantiatedEntries(instantiated, rootNode);
        record.refCount = Math.max(0, record.refCount - 1);
      },
    };

    this.activeInstances.add(handle);
    return handle;
  }

  /**
   * Unloads and disposes a cached AssetContainer if no live instances remain (or if forced).
   */
  public releaseContainer(assetId: string, force = false): boolean {
    const record = this.records.get(assetId);
    if (!record) return false;
    if (!force && record.refCount > 0) {
      return false;
    }
    if (record.container) {
      this.disposedContainers += 1;
    }
    this.disposal.disposeContainer(record.container);
    this.records.delete(assetId);
    return true;
  }

  public getOptimizationStats(): readonly ContainerOptimizationStats[] {
    return Array.from(this.optimizationStats.values());
  }

  public getContainerDetails(): Record<string, CachedContainerDiagnostic> {
    const out: Record<string, CachedContainerDiagnostic> = {};
    for (const [assetId, rec] of this.records.entries()) {
      out[assetId] = {
        assetId,
        refCount: rec.refCount,
        isFallback: rec.isFallback,
        containerPresent: rec.isFallback || rec.container !== null,
        loadDurationMs: rec.loadDurationMs,
      };
    }
    return out;
  }

  public getStats(): {
    readonly cachedContainers: number;
    readonly activeInstances: number;
    readonly fallbackInstances: number;
    readonly cacheHits: number;
    readonly cacheMisses: number;
    readonly duplicatePutBlockedCount: number;
    readonly disposedContainers: number;
  } {
    let fallbackInstances = 0;
    for (const inst of this.activeInstances) {
      if (inst.isFallback) fallbackInstances += 1;
    }
    return {
      cachedContainers: this.records.size,
      activeInstances: this.activeInstances.size,
      fallbackInstances,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      duplicatePutBlockedCount: this.duplicatePutBlockedCount,
      disposedContainers: this.disposedContainers,
    };
  }

  public dispose(): void {
    for (const inst of Array.from(this.activeInstances)) {
      inst.dispose();
    }
    this.activeInstances.clear();

    for (const rec of this.records.values()) {
      if (rec.container) {
        this.disposedContainers += 1;
      }
      this.disposal.disposeContainer(rec.container);
    }
    this.records.clear();
    this.optimizationStats.clear();
  }

  private buildFallbackHandle(
    record: CachedAssetRecord,
    instanceId: string,
    rootNode: TransformNode,
  ): InstantiatedAssetHandle {
    const fallbackMat = this.materialManager.getOrCreatePbrMaterial({
      key: "asset_fallback_magenta_pbr",
      baseColor: [0.92, 0.22, 0.68],
      metallic: 0.1,
      roughness: 0.55,
      emissive: [0.25, 0.04, 0.18],
    });
    const proxy = MeshBuilder.CreateBox(
      `${instanceId}_fallbackMesh`,
      { width: 0.7, height: 1.4, depth: 0.7 },
      this.scene,
    );
    proxy.parent = rootNode;
    proxy.position.y = 0.7;
    proxy.material = fallbackMat;
    proxy.isPickable = false;
    proxy.alwaysSelectAsActiveMesh = false;

    // Reset scale to 1 for fallback proxy so it stays legible regardless of source asset scale
    rootNode.scaling.setAll(1);
    rootNode.position.y = 0;

    let disposed = false;
    const handle: InstantiatedAssetHandle = {
      assetId: record.entry.id,
      instanceId,
      rootNode,
      meshes: [proxy],
      skeletons: [],
      animationGroups: [],
      entries: null,
      isFallback: true,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        this.activeInstances.delete(handle);
        if (!proxy.isDisposed()) {
          proxy.parent = null;
          proxy.material = null;
        }
        this.disposal.disposeInstantiatedEntries(null, rootNode, [proxy]);
        record.refCount = Math.max(0, record.refCount - 1);
      },
    };
    // Explicitly register fallback handle so ModelCache.dispose() / AssetLoader.dispose() cleans it up with 0 leaks
    this.activeInstances.add(handle);
    return handle;
  }
}

export function getEstimatedAssetVector(): Vector3 {
  return Vector3.Zero();
}
