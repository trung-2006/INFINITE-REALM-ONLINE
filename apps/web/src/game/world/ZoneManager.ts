import type { ZoneConfig, ZoneId } from "./config/ZoneConfig";

export type ZoneChangeListener = (nextZone: ZoneConfig, previousZone: ZoneConfig | null) => void;

export class ZoneManager {
  private zones: readonly ZoneConfig[] = [];
  private currentZone: ZoneConfig | null = null;
  private readonly listeners = new Set<ZoneChangeListener>();

  public loadZones(zones: readonly ZoneConfig[], defaultZoneId?: ZoneId): void {
    this.zones = [...zones].sort((a, b) => a.priority - b.priority);
    this.currentZone =
      this.zones.find((z) => z.id === defaultZoneId) ?? this.zones[0] ?? null;
  }

  public getZones(): readonly ZoneConfig[] {
    return this.zones;
  }

  public getZoneById(zoneId: ZoneId): ZoneConfig | undefined {
    return this.zones.find((z) => z.id === zoneId);
  }

  public getCurrentZone(): ZoneConfig | null {
    return this.currentZone;
  }

  public resolveZoneAt(x: number, z: number): ZoneConfig | null {
    for (const zone of this.zones) {
      const b = zone.bounds;
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        return zone;
      }
    }
    return this.currentZone ?? this.zones[0] ?? null;
  }

  public updatePlayerPosition(x: number, z: number): ZoneConfig | null {
    const resolved = this.resolveZoneAt(x, z);
    if (resolved && resolved.id !== this.currentZone?.id) {
      const previous = this.currentZone;
      this.currentZone = resolved;
      for (const listener of this.listeners) {
        listener(resolved, previous);
      }
    }
    return this.currentZone;
  }

  public onZoneChange(listener: ZoneChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    this.listeners.clear();
    this.zones = [];
    this.currentZone = null;
  }
}
