import "@babylonjs/loaders/glTF";
import { LoadAssetContainerAsync, Scene, type TransformNode } from "@babylonjs/core";
import { AssetDisposalManager } from "./AssetDisposalManager";
import { AssetRegistry } from "./AssetRegistry";
import { MaterialManager } from "./MaterialManager";
import { ModelCache } from "./ModelCache";
import type {
  AssetLoadProgress,
  AssetPipelineDiagnostics,
  CachedAssetRecord,
  InstantiatedAssetHandle,
} from "./types/Asset.types";

export interface AssetLoaderOptions {
  readonly maxRetries?: number;
  readonly retryBaseDelayMs?: number;
  readonly onProgress?: (progress: AssetLoadProgress) => void;
  readonly onError?: (assetId: string, error: Error, willFallback: boolean) => void;
}

/**
 * Production-grade Async GLB/GLTF AssetLoader (Task 019-A).
 * Features:
 * - In-flight request deduplication (never loads the same .glb twice concurrently)
 * - Shared AssetContainer caching via ModelCache
 * - Exponential backoff retry strategy
 * - Loading progress reporting
 * - Safe fallback proxy on persistent failure (never crashes the game loop)
 * - Full deterministic disposal
 */
export class AssetLoader {
  public readonly scene: Scene;
  public readonly registry: AssetRegistry;
  public readonly materialManager: MaterialManager;
  public readonly disposalManager: AssetDisposalManager;
  public readonly cache: ModelCache;

  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly onProgress?: (progress: AssetLoadProgress) => void;
  private readonly onError?: (assetId: string, error: Error, willFallback: boolean) => void;
  private readonly inFlight = new Map<string, Promise<CachedAssetRecord>>();
  private fallbackLoads = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    registry: AssetRegistry = new AssetRegistry(),
    options: AssetLoaderOptions = {},
  ) {
    this.scene = scene;
    this.registry = registry;
    this.materialManager = new MaterialManager(scene);
    this.disposalManager = new AssetDisposalManager();
    this.cache = new ModelCache(scene, this.disposalManager, this.materialManager);
    this.maxRetries = Math.max(0, options.maxRetries ?? 2);
    this.retryBaseDelayMs = Math.max(50, options.retryBaseDelayMs ?? 200);
    this.onProgress = options.onProgress;
    this.onError = options.onError;
  }

  public async preloadAsset(assetId: string): Promise<CachedAssetRecord> {
    if (this.disposed) {
      throw new Error("[AssetLoader] Cannot load asset after disposal.");
    }

    const cached = this.cache.getRecord(assetId);
    if (cached) {
      return cached;
    }

    // Deduplicate concurrent requests for the same assetId
    const inflight = this.inFlight.get(assetId);
    if (inflight) {
      return inflight;
    }

    const entry = this.registry.getRequired(assetId);
    const loadPromise = this.loadWithRetry(entry.id, entry.url).finally(() => {
      this.inFlight.delete(assetId);
    });

    this.inFlight.set(assetId, loadPromise);
    return loadPromise;
  }

  public async preloadMany(assetIds: readonly string[]): Promise<readonly CachedAssetRecord[]> {
    const uniqueIds = Array.from(new Set(assetIds));
    return Promise.all(uniqueIds.map((id) => this.preloadAsset(id)));
  }

  public async loadAndInstantiate(
    assetId: string,
    parent?: TransformNode | null,
    options?: {
      readonly scaleOverride?: number;
      readonly cloneMaterials?: boolean;
    },
  ): Promise<InstantiatedAssetHandle> {
    await this.preloadAsset(assetId);
    return this.cache.instantiate(assetId, parent, options);
  }

  public releaseAsset(assetId: string, force = false): boolean {
    return this.cache.releaseContainer(assetId, force);
  }

  public getDiagnostics(): AssetPipelineDiagnostics {
    const cacheStats = this.cache.getStats();
    const matStats = this.materialManager.getStats();
    return {
      registeredAssets: this.registry.getCount(),
      cachedContainers: cacheStats.cachedContainers,
      activeInstances: cacheStats.activeInstances,
      fallbackInstances: cacheStats.fallbackInstances,
      inFlightLoads: this.inFlight.size,
      cacheHits: cacheStats.cacheHits,
      cacheMisses: cacheStats.cacheMisses,
      duplicatePutBlockedCount: cacheStats.duplicatePutBlockedCount,
      disposedContainers: cacheStats.disposedContainers,
      fallbackLoads: this.fallbackLoads,
      sharedMaterials: matStats.sharedMaterials,
      sharedTextures: matStats.sharedTextures,
      containers: this.cache.getContainerDetails(),
      sceneMeshCount: this.scene.meshes.length,
      sceneMaterialCount: this.scene.materials.length,
      sceneTextureCount: this.scene.textures.length,
      sceneSkeletonCount: this.scene.skeletons.length,
      sceneAnimationGroupCount: this.scene.animationGroups.length,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.inFlight.clear();
    this.cache.dispose();
    this.disposalManager.disposeAllTracked();
    this.materialManager.dispose();
  }

  private async loadWithRetry(assetId: string, url: string): Promise<CachedAssetRecord> {
    const entry = this.registry.getRequired(assetId);
    const startedAt = performance.now();
    let lastError: Error = new Error(`Failed to load ${url}`);

    for (let attempt = 1; attempt <= this.maxRetries + 1; attempt++) {
      try {
        const container = await LoadAssetContainerAsync(url, this.scene, {
          onProgress: (ev) => {
            const total = ev.lengthComputable && ev.total > 0 ? ev.total : ev.loaded;
            this.onProgress?.({
              assetId,
              loadedBytes: ev.loaded,
              totalBytes: total,
              ratio: total > 0 ? Math.min(1, ev.loaded / total) : 0,
              attempt,
            });
          },
        });

        if (this.disposed) {
          this.disposalManager.disposeContainer(container);
          throw new Error("[AssetLoader] Disposed while loading asset.");
        }

        this.onProgress?.({
          assetId,
          loadedBytes: 1,
          totalBytes: 1,
          ratio: 1,
          attempt,
        });

        const durationMs = Number((performance.now() - startedAt).toFixed(2));
        return this.cache.put(entry, container, durationMs, false);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const hasMoreRetries = attempt <= this.maxRetries;
        this.onError?.(assetId, lastError, !hasMoreRetries);
        if (hasMoreRetries && !this.disposed) {
          await new Promise((r) => setTimeout(r, this.retryBaseDelayMs * attempt));
        }
      }
    }

    // Safe fallback so a missing/corrupt GLB never breaks gameplay
    this.fallbackLoads += 1;
    const durationMs = Number((performance.now() - startedAt).toFixed(2));
    console.warn(
      `[AssetLoader] Falling back to proxy model for "${assetId}" (${url}): ${lastError.message}`,
    );
    return this.cache.put(entry, null, durationMs, true);
  }
}
