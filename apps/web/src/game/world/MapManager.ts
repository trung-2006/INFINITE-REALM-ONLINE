import {
  Color3,
  Color4,
  DirectionalLight,
  HemisphericLight,
  Scene,
  ShadowGenerator,
  Vector3,
} from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { buildAethelgardDungeonMap } from "../dungeon/DungeonMapBuilder";
import { buildDungeonGate } from "./builders/DungeonGateBuilder";
import { buildOutdoorAndMysticForest } from "./builders/OutdoorZoneBuilder";
import {
  createWorldMaterialPalette,
  type WorldMaterialPalette,
} from "./builders/SharedMaterials";
import { buildStartingCity } from "./builders/StartingCityBuilder";
import { buildTerrainAndBackdrop, type BuiltSectionHandles } from "./builders/TerrainBuilder";
import type { MapConfig } from "./config/MapConfig";
import type { CityWorldBuilder } from "../city/CityWorldBuilder";
import { getAtmosphereDefinitionForMap } from "../environment/atmosphere/AtmosphereRegistry";
import { AtmosphereWorldBuilder } from "../environment/atmosphere/AtmosphereWorldBuilder";
import type { TerrainWorldBuilder } from "../terrain/TerrainWorldBuilder";

export interface LoadedMapRuntime {
  readonly config: MapConfig;
  readonly shadowGenerator: ShadowGenerator;
  readonly terrain: TerrainWorldBuilder | null;
  readonly city: CityWorldBuilder | null;
  readonly atmosphere: AtmosphereWorldBuilder | null;
  readonly updateAmbient: (
    elapsedSeconds: number,
    playerX?: number,
    playerY?: number,
    playerZ?: number,
  ) => void;
  readonly dispose: () => void;
}

export class MapManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private readonly shadowMapSize: number;
  private activeMap: LoadedMapRuntime | null = null;

  constructor(scene: Scene, physics: GroundPhysics, shadowMapSize = 1024) {
    this.scene = scene;
    this.physics = physics;
    this.shadowMapSize = shadowMapSize;
  }

  public getActiveMap(): LoadedMapRuntime | null {
    return this.activeMap;
  }

  public loadMap(mapConfig: MapConfig): LoadedMapRuntime {
    this.unloadCurrentMap();
    this.physics.setWorldBounds(mapConfig.playableBounds);

    // 1. Atmosphere & Lighting (strictly 2 lights total for optimal FPS)
    const atm = mapConfig.atmosphere;
    this.scene.clearColor = new Color4(
      atm.clearColor[0],
      atm.clearColor[1],
      atm.clearColor[2],
      atm.clearColor[3],
    );
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = atm.fogDensity;
    this.scene.fogColor = new Color3(atm.fogColor[0], atm.fogColor[1], atm.fogColor[2]);

    const hemiLight = new HemisphericLight(
      `${mapConfig.id}_hemiLight`,
      new Vector3(0.1, 1, 0.15),
      this.scene,
    );
    hemiLight.intensity = atm.hemiIntensity;
    hemiLight.diffuse = new Color3(0.88, 0.94, 1.0);
    hemiLight.groundColor = new Color3(0.24, 0.3, 0.34);

    const sunLight = new DirectionalLight(
      `${mapConfig.id}_sunLight`,
      new Vector3(atm.sunDirection[0], atm.sunDirection[1], atm.sunDirection[2]),
      this.scene,
    );
    sunLight.position = new Vector3(atm.sunPosition[0], atm.sunPosition[1], atm.sunPosition[2]);
    sunLight.intensity = atm.sunIntensity;
    sunLight.diffuse = new Color3(1.0, 0.96, 0.88);

    const shadowGenerator = new ShadowGenerator(this.shadowMapSize, sunLight);
    shadowGenerator.useBlurExponentialShadowMap = true;
    shadowGenerator.blurKernel = 12;

    // 1b. Modular Atmosphere, Lighting, Sky, Weather, Particles & Ambient Audio (Task 019-H)
    const atmDef = getAtmosphereDefinitionForMap(mapConfig.id);
    const activeAtmosphere = atmDef
      ? new AtmosphereWorldBuilder(this.scene, atmDef, hemiLight, sunLight, shadowGenerator)
      : null;
    activeAtmosphere?.build();

    // 2. Shared Material Palette + Modular Zone Builders (all map colliders scoped to "map")
    const palette: WorldMaterialPalette = createWorldMaterialPalette(this.scene);
    const sections: BuiltSectionHandles[] = [];
    let activeTerrain: TerrainWorldBuilder | null = null;
    let activeCity: CityWorldBuilder | null = null;

    this.physics.runInScope("map", () => {
      if (mapConfig.id === "floor_01_aethelgard") {
        const terrainSection = buildTerrainAndBackdrop(
          this.scene,
          mapConfig,
          palette,
          this.physics,
        );
        activeTerrain = terrainSection.terrain ?? null;
        sections.push(terrainSection);
        const citySection = buildStartingCity(
          this.scene,
          this.physics,
          palette,
          shadowGenerator,
          mapConfig.id,
        );
        activeCity = citySection.city ?? null;
        sections.push(citySection);
        sections.push(buildOutdoorAndMysticForest(this.scene, this.physics, palette, shadowGenerator));
        sections.push(buildDungeonGate(this.scene, this.physics, palette, shadowGenerator));
      } else if (mapConfig.id === "dungeon_aethelgard_ruins") {
        sections.push(buildAethelgardDungeonMap(this.scene, this.physics, shadowGenerator));
      } else {
        // Fallback generic terrain for future maps until dedicated floor builders are added
        const fallbackSection = buildTerrainAndBackdrop(this.scene, mapConfig, palette, this.physics);
        activeTerrain = fallbackSection.terrain ?? null;
        sections.push(fallbackSection);
      }
    });

    let runtimeDisposed = false;
    const runtime: LoadedMapRuntime = {
      config: mapConfig,
      shadowGenerator,
      terrain: activeTerrain,
      city: activeCity,
      atmosphere: activeAtmosphere,
      updateAmbient: (elapsedSeconds: number, playerX = 0, playerY = 0, playerZ = 0) => {
        activeAtmosphere?.update(playerX, playerY, playerZ, elapsedSeconds);
        for (const section of sections) {
          section.updateAmbient?.(elapsedSeconds);
        }
      },
      dispose: () => {
        if (runtimeDisposed) return;
        runtimeDisposed = true;
        activeAtmosphere?.dispose();
        for (const section of sections) {
          section.dispose();
        }
        this.physics.clearScope("map");
        this.physics.setTerrainHeightProvider(null);
        palette.dispose();
        shadowGenerator.dispose();
        hemiLight.dispose();
        sunLight.dispose();
      },
    };

    this.activeMap = runtime;
    return runtime;
  }

  public unloadCurrentMap(): void {
    if (!this.activeMap) {
      return;
    }
    this.activeMap.dispose();
    this.activeMap = null;
  }

  public dispose(): void {
    this.unloadCurrentMap();
  }
}
