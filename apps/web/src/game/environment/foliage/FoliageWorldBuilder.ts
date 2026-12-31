import type { Scene } from "@babylonjs/core";
import type { GroundPhysics } from "../../physics/GroundPhysics";
import type { TerrainHeightProvider } from "../../terrain/TerrainHeightProvider";
import { FoliageColliderManager } from "./FoliageColliderManager";
import { FoliageDisposalManager } from "./FoliageDisposalManager";
import { FoliageInstanceBuilder } from "./FoliageInstanceBuilder";
import { FoliageLODManager } from "./FoliageLODManager";
import { FoliageMaterialManager } from "./FoliageMaterialManager";
import { generateFloor1FoliageChunks } from "./FoliagePlacementGenerator";
import type {
  FoliageBiomeId,
  FoliageDebugMode,
  FoliageDefinition,
  FoliageStats,
} from "./FoliageTypes";

/**
 * Thin orchestrator for Floor 1 Foliage & Environment Details (Task 019-G).
 * Integrates directly with TerrainWorldBuilder's TerrainHeightProvider, GroundPhysics,
 * and MapManager lifecycle with zero leaks on unload.
 */
export class FoliageWorldBuilder {
  private readonly scene: Scene;
  private readonly definition: FoliageDefinition;
  private readonly heightProvider: TerrainHeightProvider;
  private readonly materials: FoliageMaterialManager;
  private readonly instanceBuilder: FoliageInstanceBuilder;
  private readonly lodManager: FoliageLODManager;
  private readonly colliderManager: FoliageColliderManager;
  private readonly disposalManager: FoliageDisposalManager;

  private built = false;
  private chunkCount = 0;
  private totalInstances = 0;
  private speciesCount = 0;
  private instancesByBiome: Record<FoliageBiomeId, number> = {
    SANCTUARY_CAPITAL: 0,
    EMERALD_OUTSKIRTS: 0,
    LUMINA_MYSTIC_FOREST: 0,
    ANCIENT_RUINS: 0,
  };

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    heightProvider: TerrainHeightProvider,
    definition: FoliageDefinition,
  ) {
    this.scene = scene;
    this.definition = definition;
    this.heightProvider = heightProvider;
    this.materials = new FoliageMaterialManager(scene, definition.id);
    this.instanceBuilder = new FoliageInstanceBuilder(scene, this.materials);
    this.lodManager = new FoliageLODManager(this.materials, definition.lodDistances);
    this.colliderManager = new FoliageColliderManager(physics, definition.colliders);
    this.disposalManager = new FoliageDisposalManager();
  }

  public build(): void {
    if (this.built) return;
    this.built = true;

    // 1. Register shared collidable hero trees & mossy boulders (100% ServerPhysicsWorld parity)
    this.colliderManager.register();
    this.disposalManager.register(() => this.colliderManager.dispose());

    // 2. Generate deterministic terrain-grounded placements grouped by 128m spatial chunks
    const chunkData = generateFloor1FoliageChunks(this.definition, this.heightProvider);
    this.chunkCount = chunkData.length;
    const speciesSet = new Set<string>();
    for (const c of chunkData) {
      for (const p of c.placements) {
        this.totalInstances++;
        this.instancesByBiome[p.biome]++;
        speciesSet.add(p.species);
      }
    }
    this.speciesCount = speciesSet.size;

    // 3. Build Thin Instance meshes per chunk & register with LOD manager
    const builtChunks = this.instanceBuilder.buildChunks(chunkData);
    this.lodManager.registerChunks(builtChunks);
    this.lodManager.update(0, -7);

    // 4. Register deterministic cleanup (LIFO order: lod -> meshes -> materials)
    this.disposalManager.register(() => this.materials.dispose());
    this.disposalManager.register(() => this.instanceBuilder.dispose());
    this.disposalManager.register(() => this.lodManager.clear());
  }

  public update(cameraX?: number, cameraZ?: number): void {
    if (this.disposalManager.isDisposed()) return;
    const cam = this.scene.activeCamera;
    const cx = cameraX ?? cam?.position.x ?? 0;
    const cz = cameraZ ?? cam?.position.z ?? -7;
    this.lodManager.update(cx, cz);
  }

  public setDebugMode(mode: FoliageDebugMode): void {
    this.lodManager.setDebugMode(mode);
  }

  public getStats(): FoliageStats {
    return {
      foliageId: this.definition.id,
      seed: this.definition.seed,
      chunkCount: this.chunkCount,
      totalInstances: this.totalInstances,
      masterMeshCount: this.instanceBuilder.getMasterMeshCount(),
      materialCount: this.materials.getMaterialCount(),
      textureCount: this.materials.getTextureCount(),
      colliderCount: this.colliderManager.getColliderCount(),
      debugMode: this.lodManager.getDebugMode(),
      activeLodCounts: this.lodManager.getActiveLodCounts(),
      instancesByBiome: { ...this.instancesByBiome },
      speciesCount: this.speciesCount,
    };
  }

  public dispose(): void {
    this.disposalManager.disposeAll();
  }
}
