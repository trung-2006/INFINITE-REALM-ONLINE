import { getFloor1TerrainLodLevel } from "@infinite-realm/shared";
import type { TerrainChunk } from "./TerrainChunk";

export class TerrainLODManager {
  private readonly lod0Distance: number;
  private readonly lod1Distance: number;
  private readonly lodCounts = { lod0: 0, lod1: 0, lod2: 0 };

  constructor(lod0Distance: number, lod1Distance: number) {
    this.lod0Distance = lod0Distance;
    this.lod1Distance = lod1Distance;
  }

  public computeLod(centerX: number, centerZ: number, cameraX: number, cameraZ: number): number {
    const dist = Math.hypot(centerX - cameraX, centerZ - cameraZ);
    return getFloor1TerrainLodLevel(dist, this.lod0Distance, this.lod1Distance);
  }

  public update(chunks: readonly TerrainChunk[], cameraX: number, cameraZ: number): {
    readonly lod0: number;
    readonly lod1: number;
    readonly lod2: number;
  } {
    this.lodCounts.lod0 = 0;
    this.lodCounts.lod1 = 0;
    this.lodCounts.lod2 = 0;
    for (const chunk of chunks) {
      const lod = this.computeLod(chunk.spec.centerX, chunk.spec.centerZ, cameraX, cameraZ);
      chunk.setActiveLod(lod);
      if (lod === 0) this.lodCounts.lod0++;
      else if (lod === 1) this.lodCounts.lod1++;
      else this.lodCounts.lod2++;
    }
    return { ...this.lodCounts };
  }
}
