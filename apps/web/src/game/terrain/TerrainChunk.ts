import {
  Mesh,
  Scene,
  SubMesh,
  VertexData,
} from "@babylonjs/core";
import type {
  Floor1TerrainLayerId,
  Floor1TerrainMaterialProfileId,
} from "@infinite-realm/shared";
import { generateTerrainChunkGeometry } from "./TerrainGenerator";
import type { TerrainMaterialManager } from "./TerrainMaterialManager";
import type { TerrainDebugMode } from "./TerrainTypes";

export interface TerrainChunkSpec {
  readonly id: string;
  readonly chunkX: number;
  readonly chunkZ: number;
  readonly x0: number;
  readonly z0: number;
  readonly size: number;
  readonly centerX: number;
  readonly centerZ: number;
}

interface LodInfo {
  readonly mesh: Mesh;
  readonly vertexCount: number;
  readonly triangleCount: number;
}

export class TerrainChunk {
  public readonly spec: TerrainChunkSpec;
  public readonly profileId: Floor1TerrainMaterialProfileId;
  private readonly lods: LodInfo[];
  private activeLod = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    spec: TerrainChunkSpec,
    seed: number,
    profileId: Floor1TerrainMaterialProfileId,
    layers: readonly Floor1TerrainLayerId[],
    materialManager: TerrainMaterialManager,
    resolutions: { readonly lod0: number; readonly lod1: number; readonly lod2: number },
  ) {
    this.spec = spec;
    this.profileId = profileId;
    const multiMaterial = materialManager.getMultiMaterial(profileId);
    const resList = [resolutions.lod0, resolutions.lod1, resolutions.lod2];
    this.lods = resList.map((resolution, lodIndex) => {
      const geometry = generateTerrainChunkGeometry(
        spec.x0,
        spec.z0,
        spec.size,
        resolution,
        seed,
        layers,
      );
      const mesh = new Mesh(`${spec.id}_lod${lodIndex}`, scene);
      const vertexData = new VertexData();
      vertexData.positions = geometry.positions;
      vertexData.normals = geometry.normals;
      vertexData.uvs = geometry.uvs;
      vertexData.indices = geometry.indices;
      vertexData.applyToMesh(mesh, false);

      mesh.material = multiMaterial;
      mesh.subMeshes = [];
      for (const bucket of geometry.buckets) {
        new SubMesh(
          bucket.layerIndex,
          0,
          geometry.vertexCount,
          bucket.startIndex,
          bucket.indexCount,
          mesh,
        );
      }

      mesh.isPickable = false;
      mesh.receiveShadows = true;
      mesh.alwaysSelectAsActiveMesh = false;
      mesh.setEnabled(lodIndex === 0);
      return {
        mesh,
        vertexCount: geometry.vertexCount,
        triangleCount: geometry.triangleCount,
      };
    });
  }

  public getActiveLod(): number {
    return this.activeLod;
  }

  public setActiveLod(lod: number): void {
    const next = Math.max(0, Math.min(this.lods.length - 1, lod));
    if (next === this.activeLod || this.disposed) return;
    this.lods[this.activeLod]?.mesh.setEnabled(false);
    this.lods[next]?.mesh.setEnabled(true);
    this.activeLod = next;
  }

  public getActiveVertexCount(): number {
    return this.lods[this.activeLod]?.vertexCount ?? 0;
  }

  public getActiveTriangleCount(): number {
    return this.lods[this.activeLod]?.triangleCount ?? 0;
  }

  public getTotalMeshCount(): number {
    return this.lods.length;
  }

  public setDebugMode(mode: TerrainDebugMode): void {
    const showBox = mode === "lod";
    for (const lod of this.lods) {
      lod.mesh.showBoundingBox = showBox;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const lod of this.lods) {
      lod.mesh.dispose();
    }
  }
}
