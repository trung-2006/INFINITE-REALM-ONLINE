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
 * Thin orchestrator for Floor 1 World Atmosphere & Environmental Polish (Task 019-H / 019-HF).
 * Coordinates reusable WorldLighting, SkyAtmosphere, Weather, EnvironmentalParticles,
 * and AmbientAudio with FPS-independent smooth transitions, runtime indoor weather
 * suppression, and deterministic idempotent LIFO disposal.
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
  private hasUpdated = false;
  private lastFocusX = 0;
  private lastFocusY = 0;
  private lastFocusZ = 0;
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
    const mods = this.weather.update(this.activeBiome, 0);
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
    const rawDt = this.hasUpdated ? elapsedSeconds - this.lastElapsed : 0;
    const dt = rawDt > 0 ? Math.min(0.1, rawDt) : 0;
    this.lastElapsed = elapsedSeconds;
    this.hasUpdated = true;

    const cam = this.scene.activeCamera as unknown as { target?: { x: number; z: number } } | null;
    const focusX = cam?.target ? cam.target.x : playerX;
    const focusZ = cam?.target ? cam.target.z : playerZ;
    this.lastFocusX = focusX;
    this.lastFocusY = playerY;
    this.lastFocusZ = focusZ;

    this.activeBiome = resolveAtmosphereBiome(this.definition.mapId, focusX, focusZ);
    const mods = this.weather.update(this.activeBiome, dt);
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
      this.weather.isOutdoorWeatherAllowed(),
    );
    this.audio.update(playerX, playerZ, this.activeBiome, this.lighting.isNight(), mods);
  }

  /**
   * Sets target time of day (0..24h). Smoothly transitions via update() — never snaps immediately.
   */
  public setTimeOfDay(hours: number): void {
    this.lighting.setTimeOfDay(hours);
  }

  /**
   * Sets target weather. Smoothly transitions via update() — never snaps immediately.
   */
  public setWeather(weather: WeatherType): WeatherType {
    return this.weather.setWeather(weather, this.activeBiome);
  }

  /**
   * Runtime indoor weather suppression toggle.
   * When indoor=true, outdoor rain emission is immediately suppressed while preserving requestedWeather.
   * When indoor=false, previously requested outdoor weather smoothly restores.
   */
  public setIndoorOverride(isIndoor: boolean): WeatherType {
    const applied = this.weather.setIndoorOverride(isIndoor, this.activeBiome);
    if (isIndoor && !this.disposed) {
      const mods = this.weather.getModifiers();
      this.particles.update(
        this.lastFocusX,
        this.lastFocusY,
        this.lastFocusZ,
        this.activeBiome,
        this.lighting.isNight(),
        mods,
        this.weather.isOutdoorWeatherAllowed(),
      );
    }
    return applied;
  }

  public isIndoorOverride(): boolean {
    return this.weather.isIndoorOverride();
  }

  public getRequestedWeather(): WeatherType {
    return this.weather.getRequestedWeather();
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
      currentTimeOfDay: +this.lighting.getCurrentTimeOfDay().toFixed(3),
      isNight: this.lighting.isNight(),
      weather: this.weather.getActiveWeather(),
      requestedWeather: this.weather.getRequestedWeather(),
      indoorOverride: this.weather.isIndoorOverride(),
      allowOutdoorWeather: this.weather.isOutdoorWeatherAllowed(),
      skyMeshCount: this.sky.getMeshCount(),
      particleSystemCount: this.particles.getSystemCount(),
      activeParticleBudget: this.particles.getActiveParticleBudget(),
      rainEmitRate: this.particles.getRainEmitRate(),
      fogDensity: +this.scene.fogDensity.toFixed(5),
      sunIntensity: +this.lighting.getDaylightFactor().toFixed(3),
      sunLightIntensity: +this.lighting.getSunLightIntensity().toFixed(4),
      hemiIntensity: +Math.hypot(
        this.scene.ambientColor.r,
        this.scene.ambientColor.g,
        this.scene.ambientColor.b,
      ).toFixed(3),
      hemiLightIntensity: +this.lighting.getHemiLightIntensity().toFixed(4),
      weatherModifiers: this.weather.getModifiers(),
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
