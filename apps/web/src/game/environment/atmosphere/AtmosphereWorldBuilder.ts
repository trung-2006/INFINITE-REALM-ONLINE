import type { DirectionalLight, HemisphericLight, Scene, ShadowGenerator } from "@babylonjs/core";
import { AmbientAudioManager } from "./AmbientAudioManager";
import { resolveAtmosphereBiome } from "./AtmosphereConfig";
import type {
  AtmosphereBiomeId,
  AtmosphereDefinition,
  AtmosphereStats,
  WeatherType,
} from "./AtmosphereTypes";
import { EnvironmentalParticleManager } from "./EnvironmentalParticleManager";
import { SkyAtmosphereManager } from "./SkyAtmosphereManager";
import { WeatherManager } from "./WeatherManager";
import { WorldLightingManager } from "./WorldLightingManager";

/**
 * Thin orchestrator for Floor 1 World Atmosphere & Environmental Polish (Task 019-H).
 * Coordinates reusable WorldLighting, SkyAtmosphere, Weather, EnvironmentalParticles,
 * and AmbientAudio with deterministic, idempotent LIFO disposal.
 */
export class AtmosphereWorldBuilder {
  private readonly scene: Scene;
  private readonly definition: AtmosphereDefinition;
  private readonly lighting: WorldLightingManager;
  private readonly sky: SkyAtmosphereManager;
  private readonly weather: WeatherManager;
  private readonly particles: EnvironmentalParticleManager;
  private readonly audio: AmbientAudioManager;

  private activeBiome: AtmosphereBiomeId;
  private lastElapsed = 0;
  private built = false;
  private disposed = false;

  constructor(
    scene: Scene,
    definition: AtmosphereDefinition,
    hemiLight: HemisphericLight,
    sunLight: DirectionalLight,
    shadowGenerator: ShadowGenerator,
  ) {
    this.scene = scene;
    this.definition = definition;
    this.activeBiome = definition.defaultBiome;
    this.weather = new WeatherManager(definition);
    this.lighting = new WorldLightingManager(
      scene,
      definition,
      hemiLight,
      sunLight,
      shadowGenerator,
    );
    this.sky = new SkyAtmosphereManager(scene, definition);
    this.particles = new EnvironmentalParticleManager(scene, definition);
    this.audio = new AmbientAudioManager(definition);
  }

  public build(): void {
    if (this.built) return;
    this.built = true;
    this.sky.build();
    this.particles.build();
    const mods = this.weather.updateForBiome(this.activeBiome);
    this.lighting.applyImmediate(this.activeBiome, mods);
    this.sky.update(
      this.activeBiome,
      this.lighting.getDaylightFactor(),
      this.lighting.getSunsetFactor(),
      this.lighting.getSunDirection(),
      mods,
      0,
    );
  }

  public update(playerX: number, playerY: number, playerZ: number, elapsedSeconds: number): void {
    if (this.disposed) return;
    const dt = Math.min(0.1, Math.max(0.001, elapsedSeconds - this.lastElapsed));
    this.lastElapsed = elapsedSeconds;

    const cam = this.scene.activeCamera as unknown as { target?: { x: number; z: number } } | null;
    const focusX = cam?.target ? cam.target.x : playerX;
    const focusZ = cam?.target ? cam.target.z : playerZ;

    this.activeBiome = resolveAtmosphereBiome(this.definition.mapId, focusX, focusZ);
    const mods = this.weather.updateForBiome(this.activeBiome);
    this.lighting.update(this.activeBiome, mods, dt);
    this.sky.update(
      this.activeBiome,
      this.lighting.getDaylightFactor(),
      this.lighting.getSunsetFactor(),
      this.lighting.getSunDirection(),
      mods,
      elapsedSeconds,
    );
    this.particles.update(
      focusX,
      playerY,
      focusZ,
      this.activeBiome,
      this.lighting.isNight(),
      mods,
    );
    this.audio.update(playerX, playerZ, this.activeBiome, this.lighting.isNight(), mods);
  }

  public setTimeOfDay(hours: number): void {
    this.lighting.setTimeOfDay(hours);
    const mods = this.weather.getModifiers();
    this.lighting.applyImmediate(this.activeBiome, mods);
    this.sky.update(
      this.activeBiome,
      this.lighting.getDaylightFactor(),
      this.lighting.getSunsetFactor(),
      this.lighting.getSunDirection(),
      mods,
      this.lastElapsed,
    );
  }

  public setWeather(weather: WeatherType): WeatherType {
    const applied = this.weather.setWeather(weather, this.activeBiome);
    const mods = this.weather.getModifiers();
    this.lighting.applyImmediate(this.activeBiome, mods);
    this.sky.update(
      this.activeBiome,
      this.lighting.getDaylightFactor(),
      this.lighting.getSunsetFactor(),
      this.lighting.getSunDirection(),
      mods,
      this.lastElapsed,
    );
    return applied;
  }

  public setAudioVolume(volume: number): void {
    this.audio.setVolume(volume);
  }

  public setAudioMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public getStats(): AtmosphereStats {
    return {
      atmosphereId: this.definition.id,
      mapId: this.definition.mapId,
      activeBiome: this.activeBiome,
      timeOfDay: this.lighting.getTimeOfDay(),
      isNight: this.lighting.isNight(),
      weather: this.weather.getActiveWeather(),
      allowOutdoorWeather: this.weather.isOutdoorWeatherAllowed(),
      skyMeshCount: this.sky.getMeshCount(),
      particleSystemCount: this.particles.getSystemCount(),
      activeParticleBudget: this.particles.getActiveParticleBudget(),
      fogDensity: +this.scene.fogDensity.toFixed(5),
      sunIntensity: +this.lighting.getDaylightFactor().toFixed(3),
      hemiIntensity: +Math.hypot(
        this.scene.ambientColor.r,
        this.scene.ambientColor.g,
        this.scene.ambientColor.b,
      ).toFixed(3),
      audio: this.audio.getSnapshot(),
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.particles.dispose();
    this.sky.dispose();
    this.audio.dispose();
  }
}
