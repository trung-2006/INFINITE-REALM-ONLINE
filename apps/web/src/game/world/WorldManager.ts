import type { Scene, ShadowGenerator } from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { InteractionMarkerConfig, MapConfig } from "./config/MapConfig";
import { DEFAULT_WORLD_CONFIG, type WorldConfig } from "./config/WorldConfig";
import type { SpawnPointConfig, ZoneConfig, ZoneId } from "./config/ZoneConfig";
import { MapManager, type LoadedMapRuntime } from "./MapManager";
import { SpawnManager } from "./SpawnManager";
import { ZoneManager, type ZoneChangeListener } from "./ZoneManager";

export interface WorldUpdateSnapshot {
  readonly map: MapConfig;
  readonly zone: ZoneConfig | null;
  readonly nearbyInteraction: InteractionMarkerConfig | null;
}

export class WorldManager {
  public readonly config: WorldConfig;
  public readonly mapManager: MapManager;
  public readonly zoneManager: ZoneManager;
  public readonly spawnManager: SpawnManager;

  private readonly mapsById = new Map<string, MapConfig>();
  private activeMapRuntime: LoadedMapRuntime | null = null;
  private readonly mapLoadedListeners = new Set<(runtime: LoadedMapRuntime) => void>();

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    worldConfig: WorldConfig = DEFAULT_WORLD_CONFIG,
  ) {
    this.config = worldConfig;
    for (const map of worldConfig.maps) {
      this.mapsById.set(map.id, map);
    }

    this.mapManager = new MapManager(scene, physics, worldConfig.shadowMapSize);
    this.zoneManager = new ZoneManager();
    this.spawnManager = new SpawnManager();

    this.loadMap(worldConfig.defaultMapId);
  }

  public loadMap(mapId: string): LoadedMapRuntime {
    const mapConfig = this.mapsById.get(mapId);
    if (!mapConfig) {
      throw new Error(`Map "${mapId}" is not registered in WorldConfig`);
    }

    const runtime = this.mapManager.loadMap(mapConfig);
    this.activeMapRuntime = runtime;
    this.zoneManager.loadZones(mapConfig.zones, mapConfig.defaultZoneId);
    this.spawnManager.loadFromMap(mapConfig);
    for (const listener of this.mapLoadedListeners) {
      listener(runtime);
    }
    return runtime;
  }

  public onMapLoaded(listener: (runtime: LoadedMapRuntime) => void): () => void {
    this.mapLoadedListeners.add(listener);
    return () => {
      this.mapLoadedListeners.delete(listener);
    };
  }

  public getActiveMapConfig(): MapConfig {
    if (!this.activeMapRuntime) {
      throw new Error("WorldManager has no active map loaded");
    }
    return this.activeMapRuntime.config;
  }

  public getShadowGenerator(): ShadowGenerator | undefined {
    return this.activeMapRuntime?.shadowGenerator;
  }

  public getTerrainBuilder() {
    return this.activeMapRuntime?.terrain ?? null;
  }

  public getCityBuilder() {
    return this.activeMapRuntime?.city ?? null;
  }

  public getAtmosphereBuilder() {
    return this.activeMapRuntime?.atmosphere ?? null;
  }

  public setAtmosphereIndoorOverride(isIndoor: boolean): boolean {
    const atm = this.activeMapRuntime?.atmosphere;
    if (!atm) return false;
    atm.setIndoorOverride(isIndoor);
    return atm.isIndoorOverride();
  }

  public isAtmosphereIndoorOverride(): boolean {
    return this.activeMapRuntime?.atmosphere?.isIndoorOverride() ?? false;
  }

  public getDefaultSpawn(): SpawnPointConfig {
    const spawn = this.spawnManager.getDefaultSpawn();
    if (!spawn) {
      throw new Error("WorldManager has no default spawn point configured");
    }
    return spawn;
  }

  public getSpawnForZone(zoneId: ZoneId): SpawnPointConfig | null {
    return this.spawnManager.getSpawnForZone(zoneId);
  }

  public getZones(): readonly ZoneConfig[] {
    return this.zoneManager.getZones();
  }

  public onZoneChange(listener: ZoneChangeListener): () => void {
    return this.zoneManager.onZoneChange(listener);
  }

  public update(
    playerX: number,
    playerZ: number,
    elapsedSeconds: number,
    playerY = 0,
  ): WorldUpdateSnapshot {
    this.activeMapRuntime?.updateAmbient(elapsedSeconds, playerX, playerY, playerZ);
    const zone = this.zoneManager.updatePlayerPosition(playerX, playerZ);
    const map = this.getActiveMapConfig();
    const nearbyInteraction = this.findNearbyInteraction(map, playerX, playerZ);

    return {
      map,
      zone,
      nearbyInteraction,
    };
  }

  public dispose(): void {
    this.mapLoadedListeners.clear();
    this.zoneManager.dispose();
    this.spawnManager.dispose();
    this.mapManager.dispose();
    this.activeMapRuntime = null;
  }

  private findNearbyInteraction(
    map: MapConfig,
    x: number,
    z: number,
  ): InteractionMarkerConfig | null {
    for (const marker of map.interactionMarkers) {
      const dx = x - marker.position.x;
      const dz = z - marker.position.z;
      if (dx * dx + dz * dz <= marker.radius * marker.radius) {
        return marker;
      }
    }
    return null;
  }
}
