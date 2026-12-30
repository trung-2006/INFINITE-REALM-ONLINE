import {
  getFloor1TerrainSampleAt,
  selectFloor1TerrainLayer,
  type Floor1TerrainLayerId,
} from "@infinite-realm/shared";
import type { TerrainChunkGeometry } from "./TerrainTypes";

/**
 * Pure deterministic chunk mesh generator. Shared edge heights come from the same
 * deterministic height field so adjacent chunks meet seamlessly; perimeter skirts hide
 * any sub-pixel crack between neighboring LOD levels.
 */
export function generateTerrainChunkGeometry(
  x0: number,
  z0: number,
  size: number,
  resolution: number,
  seed: number,
  layers: readonly Floor1TerrainLayerId[],
): TerrainChunkGeometry {
  const n = Math.max(3, resolution);
  const step = size / (n - 1);
  const mainVertexCount = n * n;

  // Perimeter loop: top row -> right column -> bottom row reversed -> left column reversed
  const perimeter: number[] = [];
  for (let c = 0; c < n; c++) perimeter.push(c);
  for (let r = 1; r < n; r++) perimeter.push(r * n + (n - 1));
  for (let c = n - 2; c >= 0; c--) perimeter.push((n - 1) * n + c);
  for (let r = n - 2; r >= 1; r--) perimeter.push(r * n);

  const totalVertices = mainVertexCount + perimeter.length;
  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);

  const writeVertex = (
    index: number,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
  ): void => {
    const p = index * 3;
    positions[p] = x;
    positions[p + 1] = y;
    positions[p + 2] = z;
    normals[p] = nx;
    normals[p + 1] = ny;
    normals[p + 2] = nz;
    const u = index * 2;
    uvs[u] = x / 6;
    uvs[u + 1] = z / 6;
  };

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = x0 + c * step;
      const z = z0 + r * step;
      const sample = getFloor1TerrainSampleAt(x, z, seed);
      writeVertex(r * n + c, x, sample.height, z, sample.normalX, sample.normalY, sample.normalZ);
    }
  }

  // Perimeter skirt vertices (2.2 m drop) hide cracks at LOD boundaries.
  for (let i = 0; i < perimeter.length; i++) {
    const src = perimeter[i]!;
    const p = src * 3;
    writeVertex(
      mainVertexCount + i,
      positions[p]!,
      positions[p + 1]! - 2.2,
      positions[p + 2]!,
      normals[p]!,
      normals[p + 1]!,
      normals[p + 2]!,
    );
  }

  const layerIndexByLayer = new Map<Floor1TerrainLayerId, number>();
  layers.forEach((layer, index) => layerIndexByLayer.set(layer, index));
  const fallbackBucket = layerIndexByLayer.get("rock") ?? 0;
  const bucketIndices: number[][] = layers.map(() => []);

  const pushTriangle = (bucket: number, a: number, b: number, c: number): void => {
    const arr = bucketIndices[bucket]!;
    arr.push(a, b, c);
  };

  const getLayerBucket = (worldX: number, worldZ: number): number => {
    const layer = selectFloor1TerrainLayer(worldX, worldZ, seed);
    return layerIndexByLayer.get(layer) ?? 0;
  };

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const a = r * n + c;
      const b = (r + 1) * n + c;
      const cc = r * n + (c + 1);
      const d = (r + 1) * n + (c + 1);

      const ax = positions[a * 3]!;
      const az = positions[a * 3 + 2]!;
      const bx = positions[b * 3]!;
      const bz = positions[b * 3 + 2]!;
      const cx = positions[cc * 3]!;
      const cz = positions[cc * 3 + 2]!;
      const dx = positions[d * 3]!;
      const dz = positions[d * 3 + 2]!;

      const bucket1 = getLayerBucket((ax + bx + cx) / 3, (az + bz + cz) / 3);
      const bucket2 = getLayerBucket((bx + dx + cx) / 3, (bz + dz + cz) / 3);
      pushTriangle(bucket1, a, b, cc);
      pushTriangle(bucket2, b, d, cc);
    }
  }

  // Skirt triangles around perimeter
  const m = perimeter.length;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const vi = perimeter[i]!;
    const vj = perimeter[j]!;
    const si = mainVertexCount + i;
    const sj = mainVertexCount + j;
    pushTriangle(fallbackBucket, vi, si, vj);
    pushTriangle(fallbackBucket, vj, si, sj);
  }

  const indices: number[] = [];
  const buckets: { layerIndex: number; startIndex: number; indexCount: number }[] = [];
  let cursor = 0;
  for (let layerIndex = 0; layerIndex < layers.length; layerIndex++) {
    const arr = bucketIndices[layerIndex]!;
    if (arr.length === 0) continue;
    buckets.push({ layerIndex, startIndex: cursor, indexCount: arr.length });
    for (const idx of arr) indices.push(idx);
    cursor += arr.length;
  }

  return {
    positions,
    normals,
    uvs,
    indices,
    buckets,
    vertexCount: totalVertices,
    triangleCount: indices.length / 3,
  };
}
