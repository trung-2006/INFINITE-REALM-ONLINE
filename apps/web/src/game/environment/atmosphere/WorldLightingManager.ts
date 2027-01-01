import { Color3, DirectionalLight, HemisphericLight, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import type {
  AtmosphereBiomeId,
  AtmosphereDefinition,
  RGBTuple,
  WeatherModifiers,
} from "./AtmosphereTypes";

const TIME_TRANSITION_RATE = 4.0;
const LIGHTING_TRANSITION_RATE = 4.0;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function wrap24(hours: number): number {
  return ((hours % 24) + 24) % 24;
}

function blendColor3(target: Color3, to: RGBTuple, rate: number): void {
  target.r = lerp(target.r, to[0], rate);
  target.g = lerp(target.g, to[1], rate);
  target.b = lerp(target.b, to[2], rate);
}

/**
 * Reusable directional sunlight, ambient hemispheric lighting, shadow & Day/Night
 * controller with FPS-independent exponential transitions.
 * Modulates MapManager's existing 2 lights (strictly zero extra lights).
 */
export class WorldLightingManager {
  private readonly scene: Scene;
  private readonly definition: AtmosphereDefinition;
  private readonly hemiLight: HemisphericLight;
  private readonly sunLight: DirectionalLight;
  private readonly shadowGenerator: ShadowGenerator;
  private currentTimeOfDay: number;
  private targetTimeOfDay: number;
  private readonly currentSunDirection = new Vector3(-0.35, -1.25, -0.3).normalize();
  private currentShadowDarkness = 0.28;

  constructor(
    scene: Scene,
    definition: AtmosphereDefinition,
    hemiLight: HemisphericLight,
    sunLight: DirectionalLight,
    shadowGenerator: ShadowGenerator,
  ) {
    this.scene = scene;
    this.definition = definition;
    this.currentTimeOfDay = wrap24(definition.defaultTimeOfDay);
    this.targetTimeOfDay = this.currentTimeOfDay;
    this.hemiLight = hemiLight;
    this.sunLight = sunLight;
    this.shadowGenerator = shadowGenerator;
    this.currentSunDirection.copyFrom(this.computeTargetSunDirection(this.currentTimeOfDay));
    this.applyImmediate(definition.defaultBiome, {
      weather: "CLEAR",
      rainIntensity: 0,
      fogMultiplier: 1,
      windStrength: 0.2,
      cloudOpacity: 0.42,
      sunDimFactor: 1,
      skyDesaturation: 0,
    });
  }

  /**
   * Sets target time of day (0..24h). Does NOT jump lighting instantaneously;
   * update(biome, weather, dt) smoothly interpolates currentTimeOfDay and all light state.
   */
  public setTimeOfDay(hours: number): void {
    this.targetTimeOfDay = wrap24(hours);
  }

  public getTimeOfDay(): number {
    return this.targetTimeOfDay;
  }

  public getCurrentTimeOfDay(): number {
    return this.currentTimeOfDay;
  }

  public isNight(): boolean {
    return (
      this.definition.allowSkyDome &&
      (this.currentTimeOfDay < 6.0 || this.currentTimeOfDay >= 19.5)
    );
  }

  public getDaylightFactor(): number {
    if (!this.definition.allowSkyDome) return 0;
    const t = this.currentTimeOfDay;
    // 6.0 -> 8.0 sunrise, 8.0 -> 17.0 full day, 17.0 -> 19.5 sunset, 19.5 -> 6.0 night
    if (t >= 8.0 && t <= 17.0) return 1.0;
    if (t > 6.0 && t < 8.0) return (t - 6.0) / 2.0;
    if (t > 17.0 && t < 19.5) return 1.0 - (t - 17.0) / 2.5;
    return 0.0;
  }

  public getSunsetFactor(): number {
    if (!this.definition.allowSkyDome) return 0;
    const t = this.currentTimeOfDay;
    const dawn = Math.max(0, 1 - Math.abs(t - 6.8) / 1.4);
    const dusk = Math.max(0, 1 - Math.abs(t - 18.2) / 1.5);
    return Math.max(dawn, dusk);
  }

  public getSunDirection(): Vector3 {
    return this.currentSunDirection;
  }

  public getSunLightIntensity(): number {
    return this.sunLight.intensity;
  }

  public getHemiLightIntensity(): number {
    return this.hemiLight.intensity;
  }

  public applyImmediate(biome: AtmosphereBiomeId, weather: WeatherModifiers): void {
    this.currentTimeOfDay = this.targetTimeOfDay;
    this.currentSunDirection.copyFrom(this.computeTargetSunDirection(this.currentTimeOfDay));
    this.apply(biome, weather, 1.0);
  }

  public update(biome: AtmosphereBiomeId, weather: WeatherModifiers, dt: number): void {
    if (dt <= 0) return;

    if (this.definition.dayCycleSpeed > 0) {
      this.targetTimeOfDay = wrap24(this.targetTimeOfDay + this.definition.dayCycleSpeed * dt);
    }

    // FPS-independent shortest-path clock interpolation
    const deltaHours = ((this.targetTimeOfDay - this.currentTimeOfDay + 36) % 24) - 12;
    if (Math.abs(deltaHours) < 0.002) {
      this.currentTimeOfDay = this.targetTimeOfDay;
    } else {
      const timeRate = clamp01(1 - Math.exp(-TIME_TRANSITION_RATE * dt));
      this.currentTimeOfDay = wrap24(this.currentTimeOfDay + deltaHours * timeRate);
    }

    const lightRate = clamp01(1 - Math.exp(-LIGHTING_TRANSITION_RATE * dt));
    this.apply(biome, weather, lightRate);
  }

  private computeTargetSunDirection(hours: number): Vector3 {
    if (!this.definition.allowSkyDome) {
      return new Vector3(-0.35, -1.25, -0.3).normalize();
    }
    const dayT = clamp01((hours - 6) / 12);
    const angle = dayT * Math.PI;
    const dirX = -Math.cos(angle) * 0.72;
    const dirY = -(0.35 + Math.sin(angle) * 0.85);
    const dirZ = -0.38;
    return new Vector3(dirX, dirY, dirZ).normalize();
  }

  private apply(biome: AtmosphereBiomeId, weather: WeatherModifiers, rate: number): void {
    const profile = this.definition.biomes[biome];
    const daylight = this.getDaylightFactor();
    const sunset = this.getSunsetFactor();

    if (!this.definition.allowSkyDome) {
      // Dungeon / indoor lighting: preserve dark atmospheric visibility cleanly
      this.sunLight.intensity = lerp(this.sunLight.intensity, profile.sunIntensity, rate);
      this.hemiLight.intensity = lerp(this.hemiLight.intensity, profile.hemiIntensity, rate);
      blendColor3(this.sunLight.diffuse, profile.sunDiffuse, rate);
      blendColor3(this.hemiLight.diffuse, profile.hemiDiffuse, rate);
      blendColor3(this.hemiLight.groundColor, profile.hemiGround, rate);
      blendColor3(this.scene.ambientColor, profile.ambientColor, rate);
      blendColor3(this.scene.fogColor, profile.fogColor, rate);
      this.scene.fogDensity = lerp(this.scene.fogDensity, profile.fogDensity, rate);
      this.scene.clearColor.set(
        this.scene.fogColor.r,
        this.scene.fogColor.g,
        this.scene.fogColor.b,
        1,
      );
      return;
    }

    // Overworld Anime Fantasy Day/Night + Biome + Weather lighting
    const targetSunDir = this.computeTargetSunDirection(this.currentTimeOfDay);
    this.currentSunDirection.set(
      lerp(this.currentSunDirection.x, targetSunDir.x, rate),
      lerp(this.currentSunDirection.y, targetSunDir.y, rate),
      lerp(this.currentSunDirection.z, targetSunDir.z, rate),
    ).normalize();
    this.sunLight.direction.copyFrom(this.currentSunDirection);
    this.sunLight.position.set(
      -this.currentSunDirection.x * 55,
      -this.currentSunDirection.y * 55,
      -this.currentSunDirection.z * 55,
    );

    const nightSunIntensity = 0.42;
    const nightHemiIntensity = 0.48;
    const targetSunInt =
      lerp(nightSunIntensity, profile.sunIntensity, daylight) * weather.sunDimFactor;
    const targetHemiInt =
      lerp(nightHemiIntensity, profile.hemiIntensity, daylight) *
      (1 - (1 - weather.sunDimFactor) * 0.45);

    const sunTarget: RGBTuple = [
      lerp(0.54, lerp(profile.sunDiffuse[0], 1.0, sunset * 0.65), daylight),
      lerp(0.68, lerp(profile.sunDiffuse[1], 0.68, sunset * 0.65), daylight),
      lerp(0.96, lerp(profile.sunDiffuse[2], 0.48, sunset * 0.65), daylight),
    ];
    const hemiTarget: RGBTuple = [
      lerp(0.32, profile.hemiDiffuse[0], daylight),
      lerp(0.42, profile.hemiDiffuse[1], daylight),
      lerp(0.72, profile.hemiDiffuse[2], daylight),
    ];
    const groundTarget: RGBTuple = [
      lerp(0.11, profile.hemiGround[0], daylight),
      lerp(0.14, profile.hemiGround[1], daylight),
      lerp(0.24, profile.hemiGround[2], daylight),
    ];
    const fogTarget: RGBTuple = [
      lerp(0.08, lerp(profile.fogColor[0], 0.88, sunset * 0.45), daylight),
      lerp(0.12, lerp(profile.fogColor[1], 0.56, sunset * 0.45), daylight),
      lerp(0.25, lerp(profile.fogColor[2], 0.46, sunset * 0.45), daylight),
    ];

    // Clamp max fog density so gameplay visibility is never obscured even in FOG/HEAVY_RAIN
    const targetFogDensity = Math.min(0.0085, profile.fogDensity * weather.fogMultiplier);

    this.sunLight.intensity = lerp(this.sunLight.intensity, targetSunInt, rate);
    this.hemiLight.intensity = lerp(this.hemiLight.intensity, targetHemiInt, rate);
    blendColor3(this.sunLight.diffuse, sunTarget, rate);
    blendColor3(this.hemiLight.diffuse, hemiTarget, rate);
    blendColor3(this.hemiLight.groundColor, groundTarget, rate);
    blendColor3(this.scene.ambientColor, profile.ambientColor, rate);
    blendColor3(this.scene.fogColor, fogTarget, rate);
    this.scene.fogDensity = lerp(this.scene.fogDensity, targetFogDensity, rate);
    this.scene.clearColor.set(
      this.scene.fogColor.r,
      this.scene.fogColor.g,
      this.scene.fogColor.b,
      1,
    );
    const targetDarkness = lerp(0.55, 0.28, daylight);
    this.currentShadowDarkness = lerp(this.currentShadowDarkness, targetDarkness, rate);
    this.shadowGenerator.darkness = this.currentShadowDarkness;
  }
}
