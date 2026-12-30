import type { Scene } from "@babylonjs/core";
import { getFloor1TerrainMaterialProfile } from "@infinite-realm/shared";
import { TerrainChunk, type TerrainChunkSpec } from "./TerrainChunk";
import { TerrainLODManager } from "./TerrainLODManager";
import type { TerrainMaterialManager } from "./TerrainMaterialManager";
import { getProfileLayers, makeTerrainChunkId } from "./TerrainRegistry";
import type { TerrainChunkStats, TerrainDebugMode, TerrainDefinition } from "./TerrainTypes";

export class TerrainChunkManager {
  private readonly scene: Scene;
  private readonly definition: TerrainDefinition;
  private readonly materialManager: TerrainMaterialManager;
  private readonly lodManager: TerrainLODManager;
  private readonly instanceKey: string;
  private readonly specs: TerrainChunkSpec[] = [];
  private readonly chunks = new Map<string, TerrainChunk>();
  private debugMode: TerrainDebugMode = "off";
  private lodCounts = { lod0: 0, lod1: 0, lod2: 0 };

  constructor(
    scene: Scene,
    definition: TerrainDefinition,
    materialManager: TerrainMaterialManager,
    instanceKey = "inst_f1_floor_01_overworld_01",
  ) {
    this.scene = scene;
    this.definition = definition;
    this.materialManager = materialManager;
    this.instanceKey = instanceKey;
    this.lodManager = new TerrainLODManager(
      definition.lodDistances.lod0,
      definition.lodDistances.lod1,
    );
    this.buildSpecs();
  }

  private buildSpecs(): void {
    const { bounds, chunkSize } = this.definition;
    const countX = Math.ceil((bounds.maxX - bounds.minX) / chunkSize);
    const countZ = Math.ceil((bounds.maxZ - bounds.minZ) / chunkSize);
    for (let cz = 0; cz < countZ; cz++) {
      for (let cx = 0; cx < countX; cx++) {
        const x0 = bounds.minX + cx * chunkSize;
        const z0 = bounds.minZ + cz * chunkSize;
        const centerX = x0 + chunkSize / 2;
        const centerZ = z0 + chunkSize / 2;
        this.specs.push({
          id: makeTerrainChunkId(this.instanceKey, cx, cz),
          chunkX: cx,
          chunkZ: cz,
          x0,
          z0,
          size: chunkSize,
          centerX,
          centerZ,
        });
      }
    }
  }

  public buildAll(): void {
    for (const spec of this.specs) {
      this.loadChunk(spec);
    }
  }

  public loadChunk(spec: TerrainChunkSpec): TerrainChunk {
    const existing = this.chunks.get(spec.id);
    if (existing) return existing;
    const profile = getFloor1TerrainMaterialProfile(spec.centerX, spec.centerZ);
    const layers = getProfileLayers(this.definition, profile);
    const chunk = new TerrainChunk(
      this.scene,
      spec,
      this.definition.seed,
      profile,
      layers,
      this.materialManager,
      this.definition.lodResolutions,
    );
    chunk.setDebugMode(this.debugMode);
    this.chunks.set(spec.id, chunk);
    return chunk;
  }

  public unloadChunk(chunkX: number, chunkZ: number): boolean {
    const spec = this.specs.find((s) => s.chunkX === chunkX && s.chunkZ === chunkZ);
    if (!spec) return false;
    const chunk = this.chunks.get(spec.id);
    if (!chunk) return false;
    chunk.dispose();
    this.chunks.delete(spec.id);
    return true;
  }

  public reloadChunk(chunkX: number, chunkZ: number): TerrainChunk | null {
    const spec = this.specs.find((s) => s.chunkX === chunkX && s.chunkZ === chunkZ);
    if (!spec) return null;
    this.unloadChunk(chunkX, chunkZ);
    return this.loadChunk(spec);
  }

  public update(cameraX: number, cameraZ: number): void {
    this.lodCounts = this.lodManager.update(Array.from(this.chunks.values()), cameraX, cameraZ);
  }

  public setDebugMode(mode: TerrainDebugMode): void {
    this.debugMode = mode;
    for (const chunk of this.chunks.values()) {
      chunk.setDebugMode(mode);
    }
  }

  public getChunks(): readonly TerrainChunk[] {
    return Array.from(this.chunks.values());
  }

  public getLoadedChunkCount(): number {
    return this.chunks.size;
  }

  public getStats(): TerrainChunkStats {
    let meshCount = 0;
    let vertexCount = 0;
    let triangleCount = 0;
    for (const chunk of this.chunks.values()) {
      meshCount += chunk.getTotalMeshCount();
      vertexCount += chunk.getActiveVertexCount();
      triangleCount += chunk.getActiveTriangleCount();
    }
    return {
      chunkCount: this.chunks.size,
      activeLodCounts: { ...this.lodCounts },
      meshCount,
      vertexCount,
      triangleCount,
      colliderCount: 0,
      materialCount: this.materialManager.getMaterialCount(),
      textureCount: 0,
      waterBodyCount: this.definition.waterBodies.length,
    };
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      chunk.dispose();
    }
    this.chunks.clear();
  }
}
