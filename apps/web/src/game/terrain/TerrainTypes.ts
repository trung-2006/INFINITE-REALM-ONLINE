import type {
  Floor1TerrainLayerId,
  Floor1TerrainMaterialProfileId,
  Floor1WaterBodyDef,
} from "@infinite-realm/shared";

export type TerrainDebugMode = "off" | "height" | "material" | "lod";

export interface TerrainProfileConfig {
  readonly id: Floor1TerrainMaterialProfileId;
  readonly zoneKey: string;
  readonly name: string;
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
}

export interface TerrainDefinition {
  readonly id: string;
  readonly mapId: string;
  readonly seed: number;
  readonly chunkSize: number;
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
  readonly lodDistances: { readonly lod0: number; readonly lod1: number };
  readonly lodResolutions: { readonly lod0: number; readonly lod1: number; readonly lod2: number };
  readonly maxSlope: number;
  readonly profiles: readonly TerrainProfileConfig[];
  readonly materialLayers: Readonly<Record<Floor1TerrainMaterialProfileId, readonly Floor1TerrainLayerId[]>>;
  readonly waterBodies: readonly Floor1WaterBodyDef[];
}

export interface TerrainChunkStats {
  readonly chunkCount: number;
  readonly activeLodCounts: { readonly lod0: number; readonly lod1: number; readonly lod2: number };
  readonly meshCount: number;
  readonly vertexCount: number;
  readonly triangleCount: number;
  readonly colliderCount: number;
  readonly materialCount: number;
  readonly textureCount: number;
  readonly waterBodyCount: number;
}

export interface TerrainLayerBucket {
  readonly layerIndex: number;
  readonly startIndex: number;
  readonly indexCount: number;
}

export interface TerrainChunkGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: number[];
  readonly buckets: readonly TerrainLayerBucket[];
  readonly vertexCount: number;
  readonly triangleCount: number;
}

export interface TerrainBuildOptions {
  readonly instanceKey?: string;
}
