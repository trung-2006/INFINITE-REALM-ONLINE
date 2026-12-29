import type { MapConfig } from "./config/MapConfig";
import type { SpawnPointConfig, ZoneId } from "./config/ZoneConfig";

export class SpawnManager {
  private readonly spawnByZone = new Map<ZoneId, SpawnPointConfig>();
  private defaultSpawn: SpawnPointConfig | null = null;

  public loadFromMap(mapConfig: MapConfig): void {
    this.spawnByZone.clear();
    for (const zone of mapConfig.zones) {
      this.spawnByZone.set(zone.id, zone.spawnPoint);
    }
    this.defaultSpawn =
      this.spawnByZone.get(mapConfig.defaultZoneId) ?? mapConfig.zones[0]?.spawnPoint ?? null;
  }

  public getDefaultSpawn(): SpawnPointConfig | null {
    return this.defaultSpawn;
  }

  public getSpawnForZone(zoneId: ZoneId): SpawnPointConfig | null {
    return this.spawnByZone.get(zoneId) ?? this.defaultSpawn;
  }

  public getAllSpawns(): SpawnPointConfig[] {
    return Array.from(this.spawnByZone.values());
  }

  public dispose(): void {
    this.spawnByZone.clear();
    this.defaultSpawn = null;
  }
}
