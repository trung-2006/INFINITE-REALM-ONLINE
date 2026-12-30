import {
  getFloor1TerrainSampleAt,
  getFloor1TerrainSlopeAt,
  type Floor1TerrainSample,
} from "@infinite-realm/shared";
import { FLOOR_01_WATER_BODIES, getFloor1WaterBodyAt } from "@infinite-realm/shared";

/**
 * High-level terrain height provider consumed by GroundPhysics, camera clearance,
 * loot placement and future gameplay systems. Never relies on a constant y = 0.
 */
export class TerrainHeightProvider {
  private readonly seed: number;
  private readonly cache = new Map<string, Floor1TerrainSample>();
  private readonly cacheLimit = 4096;

  constructor(seed: number) {
    this.seed = seed;
  }

  public getHeightAt(x: number, z: number): number {
    return getFloor1TerrainSampleAt(x, z, this.seed).height;
  }

  public getSampleAt(x: number, z: number): Floor1TerrainSample {
    const key = `${Math.round(x * 4)}:${Math.round(z * 4)}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const sample = getFloor1TerrainSampleAt(x, z, this.seed);
    if (this.cache.size >= this.cacheLimit) {
      const first = this.cache.keys().next().value;
      if (first !== undefined) this.cache.delete(first);
    }
    this.cache.set(key, sample);
    return sample;
  }

  public getSlopeAt(x: number, z: number): number {
    return getFloor1TerrainSlopeAt(x, z, this.seed);
  }

  public getNormalAt(x: number, z: number): { x: number; y: number; z: number } {
    const s = this.getSampleAt(x, z);
    return { x: s.normalX, y: s.normalY, z: s.normalZ };
  }

  public getWaterBodyAt(x: number, z: number) {
    return getFloor1WaterBodyAt(x, z);
  }

  public getWaterLevelAt(x: number, z: number): number | null {
    return getFloor1WaterBodyAt(x, z)?.waterLevel ?? null;
  }

  public getWaterDepthAt(x: number, z: number): number {
    const body = getFloor1WaterBodyAt(x, z);
    if (!body) return 0;
    return Math.max(0, body.waterLevel - this.getHeightAt(x, z));
  }

  public isWaterAt(x: number, z: number): boolean {
    return getFloor1WaterBodyAt(x, z) !== null;
  }

  public getSurfaceHeightForCamera(x: number, z: number): number {
    const terrain = this.getHeightAt(x, z);
    const water = this.getWaterLevelAt(x, z);
    return water !== null ? Math.max(terrain, water) : terrain;
  }

  public getWaterBodyCount(): number {
    return FLOOR_01_WATER_BODIES.length;
  }
}
