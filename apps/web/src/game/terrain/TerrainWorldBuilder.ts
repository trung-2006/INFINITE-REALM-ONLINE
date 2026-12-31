import type { Scene } from "@babylonjs/core";
import { getFoliageDefinitionForMap } from "../environment/foliage/FoliageRegistry";
import { FoliageWorldBuilder } from "../environment/foliage/FoliageWorldBuilder";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { TerrainChunkManager } from "./TerrainChunkManager";
import { TerrainColliderManager } from "./TerrainColliderManager";
import { TerrainDisposalManager } from "./TerrainDisposalManager";
import { TerrainHeightProvider } from "./TerrainHeightProvider";
import { TerrainMaterialManager } from "./TerrainMaterialManager";
import { TerrainTextureManager } from "./TerrainTextureManager";
import type {
  TerrainBuildOptions,
  TerrainChunkStats,
  TerrainDebugMode,
  TerrainDefinition,
} from "./TerrainTypes";
import { TerrainWaterManager } from "./TerrainWaterManager";

export interface TerrainWorldStats extends TerrainChunkStats {
  readonly waterMeshCount: number;
}

/**
 * Orchestrates the Floor 1 terrain subsystem. Intentionally thin: all heavy logic lives
 * in focused modules (chunk, LOD, material, texture, height, water, collider, disposal).
 */
export class TerrainWorldBuilder {
  public readonly definition: TerrainDefinition;
  public readonly heightProvider: TerrainHeightProvider;
  public readonly textureManager: TerrainTextureManager;
  public readonly materialManager: TerrainMaterialManager;
  public readonly chunkManager: TerrainChunkManager;
  public readonly waterManager: TerrainWaterManager;
  public readonly colliderManager: TerrainColliderManager;
  public readonly disposalManager: TerrainDisposalManager;
  public readonly foliageBuilder: FoliageWorldBuilder | null;

  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    definition: TerrainDefinition,
    options: TerrainBuildOptions = {},
  ) {
    this.scene = scene;
    this.physics = physics;
    this.definition = definition;
    this.heightProvider = new TerrainHeightProvider(definition.seed);
    this.textureManager = new TerrainTextureManager(scene);
    this.materialManager = new TerrainMaterialManager(
      scene,
      this.textureManager,
      definition.materialLayers,
    );
    this.chunkManager = new TerrainChunkManager(
      scene,
      definition,
      this.materialManager,
      options.instanceKey ?? "inst_f1_floor_01_overworld_01",
    );
    this.waterManager = new TerrainWaterManager(scene, definition.waterBodies);
    this.colliderManager = new TerrainColliderManager(physics, definition);
    this.disposalManager = new TerrainDisposalManager();

    const foliageDef = getFoliageDefinitionForMap(definition.mapId);
    this.foliageBuilder = foliageDef
      ? new FoliageWorldBuilder(scene, physics, this.heightProvider, foliageDef)
      : null;

    this.physics.setTerrainHeightProvider(this.heightProvider);
  }

  public build(): void {
    this.chunkManager.buildAll();
    this.waterManager.build();
    this.colliderManager.register();
    this.foliageBuilder?.build();
    this.chunkManager.update(0, 0);
  }

  public update(cameraX: number, cameraZ: number, elapsedSeconds: number): void {
    if (this.disposed) return;
    this.chunkManager.update(cameraX, cameraZ);
    this.waterManager.update(elapsedSeconds);
    this.foliageBuilder?.update(cameraX, cameraZ);
  }

  public getFoliageBuilder(): FoliageWorldBuilder | null {
    return this.foliageBuilder;
  }

  public setDebugMode(mode: TerrainDebugMode): void {
    this.materialManager.setDebugMode(mode);
    this.chunkManager.setDebugMode(mode);
  }

  public getDebugMode(): TerrainDebugMode {
    return this.materialManager.getDebugMode();
  }

  public getStats(): TerrainWorldStats {
    const chunkStats = this.chunkManager.getStats();
    return {
      ...chunkStats,
      colliderCount: this.colliderManager.getColliderCount(),
      textureCount: this.textureManager.getTextureCount(),
      waterBodyCount: this.waterManager.getBodyCount(),
      waterMeshCount: this.waterManager.getMeshCount(),
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.physics.setTerrainHeightProvider(null);
    this.foliageBuilder?.dispose();
    this.colliderManager.dispose();
    this.chunkManager.dispose();
    this.waterManager.dispose();
    this.materialManager.dispose();
    this.textureManager.dispose();
    this.disposalManager.disposeAll();
  }
}

export { TerrainHeightProvider } from "./TerrainHeightProvider";
export { TerrainChunkManager } from "./TerrainChunkManager";
export { TerrainMaterialManager } from "./TerrainMaterialManager";
export { TerrainTextureManager } from "./TerrainTextureManager";
export { TerrainWaterManager } from "./TerrainWaterManager";
export { TerrainColliderManager } from "./TerrainColliderManager";
export { TerrainDisposalManager } from "./TerrainDisposalManager";
export { TerrainLODManager } from "./TerrainLODManager";
export { TerrainChunk } from "./TerrainChunk";
export * from "./TerrainTypes";
export * from "./TerrainConfig";
