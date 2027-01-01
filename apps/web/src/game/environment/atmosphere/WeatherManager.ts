import type {
  AtmosphereBiomeId,
  AtmosphereDefinition,
  WeatherModifiers,
  WeatherType,
} from "./AtmosphereTypes";

const WEATHER_TRANSITION_RATE = 3.2;

const WEATHER_PRESETS: Readonly<Record<WeatherType, WeatherModifiers>> = {
  CLEAR: {
    weather: "CLEAR",
    rainIntensity: 0,
    fogMultiplier: 1.0,
    windStrength: 0.2,
    cloudOpacity: 0.42,
    sunDimFactor: 1.0,
    skyDesaturation: 0.0,
  },
  CLOUDY: {
    weather: "CLOUDY",
    rainIntensity: 0,
    fogMultiplier: 1.25,
    windStrength: 0.38,
    cloudOpacity: 0.78,
    sunDimFactor: 0.78,
    skyDesaturation: 0.28,
  },
  LIGHT_RAIN: {
    weather: "LIGHT_RAIN",
    rainIntensity: 0.55,
    fogMultiplier: 1.45,
    windStrength: 0.52,
    cloudOpacity: 0.85,
    sunDimFactor: 0.64,
    skyDesaturation: 0.42,
  },
  HEAVY_RAIN: {
    weather: "HEAVY_RAIN",
    rainIntensity: 1.0,
    fogMultiplier: 1.75,
    windStrength: 0.82,
    cloudOpacity: 0.94,
    sunDimFactor: 0.5,
    skyDesaturation: 0.55,
  },
  FOG: {
    weather: "FOG",
    rainIntensity: 0,
    fogMultiplier: 2.35,
    windStrength: 0.16,
    cloudOpacity: 0.68,
    sunDimFactor: 0.68,
    skyDesaturation: 0.45,
  },
  WIND: {
    weather: "WIND",
    rainIntensity: 0,
    fogMultiplier: 1.1,
    windStrength: 0.95,
    cloudOpacity: 0.56,
    sunDimFactor: 0.92,
    skyDesaturation: 0.1,
  },
};

interface MutableWeatherModifiers {
  weather: WeatherType;
  rainIntensity: number;
  fogMultiplier: number;
  windStrength: number;
  cloudOpacity: number;
  sunDimFactor: number;
  skyDesaturation: number;
}

function approach(current: number, target: number, alpha: number): number {
  const next = current + (target - current) * alpha;
  return Math.abs(target - next) < 0.0005 ? target : next;
}

/**
 * Extensible biome-aware weather controller with FPS-independent exponential
 * transitions and strict indoor/dungeon weather suppression.
 */
export class WeatherManager {
  private readonly definition: AtmosphereDefinition;
  private requestedWeather: WeatherType = "CLEAR";
  private activeWeather: WeatherType = "CLEAR";
  private indoorOverride = false;
  private readonly currentModifiers: MutableWeatherModifiers;

  constructor(definition: AtmosphereDefinition) {
    this.definition = definition;
    this.requestedWeather = definition.biomes[definition.defaultBiome].defaultWeather;
    this.activeWeather = this.resolveEffectiveWeather(definition.defaultBiome);
    this.currentModifiers = { ...WEATHER_PRESETS[this.activeWeather] };
  }

  public setWeather(weather: WeatherType, currentBiome: AtmosphereBiomeId): WeatherType {
    this.requestedWeather = weather;
    this.activeWeather = this.resolveEffectiveWeather(currentBiome);
    this.currentModifiers.weather = this.activeWeather;
    return this.activeWeather;
  }

  public setIndoorOverride(isIndoor: boolean, currentBiome: AtmosphereBiomeId): WeatherType {
    this.indoorOverride = isIndoor;
    this.activeWeather = this.resolveEffectiveWeather(currentBiome);
    this.currentModifiers.weather = this.activeWeather;
    if (isIndoor || !this.definition.allowOutdoorWeather) {
      // Immediately suppress rain emission upon entering an indoor space
      this.currentModifiers.rainIntensity = 0;
    }
    return this.activeWeather;
  }

  public update(biome: AtmosphereBiomeId, dt: number): WeatherModifiers {
    this.activeWeather = this.resolveEffectiveWeather(biome);
    const target = WEATHER_PRESETS[this.activeWeather];
    const outdoorAllowed = this.isOutdoorWeatherAllowed() && biome !== "DUNGEON_INTERIOR";

    if (dt > 0) {
      const alpha = Math.min(1, Math.max(0, 1 - Math.exp(-WEATHER_TRANSITION_RATE * dt)));
      this.currentModifiers.rainIntensity = outdoorAllowed
        ? approach(this.currentModifiers.rainIntensity, target.rainIntensity, alpha)
        : 0;
      this.currentModifiers.fogMultiplier = approach(
        this.currentModifiers.fogMultiplier,
        target.fogMultiplier,
        alpha,
      );
      this.currentModifiers.windStrength = approach(
        this.currentModifiers.windStrength,
        target.windStrength,
        alpha,
      );
      this.currentModifiers.cloudOpacity = approach(
        this.currentModifiers.cloudOpacity,
        target.cloudOpacity,
        alpha,
      );
      this.currentModifiers.sunDimFactor = approach(
        this.currentModifiers.sunDimFactor,
        target.sunDimFactor,
        alpha,
      );
      this.currentModifiers.skyDesaturation = approach(
        this.currentModifiers.skyDesaturation,
        target.skyDesaturation,
        alpha,
      );
    } else if (!outdoorAllowed) {
      this.currentModifiers.rainIntensity = 0;
    }

    this.currentModifiers.weather = this.activeWeather;
    return { ...this.currentModifiers };
  }

  public updateForBiome(biome: AtmosphereBiomeId, dt = 0): WeatherModifiers {
    return this.update(biome, dt);
  }

  public getRequestedWeather(): WeatherType {
    return this.requestedWeather;
  }

  public getActiveWeather(): WeatherType {
    return this.activeWeather;
  }

  public isIndoorOverride(): boolean {
    return this.indoorOverride;
  }

  public getModifiers(): WeatherModifiers {
    return { ...this.currentModifiers };
  }

  public isOutdoorWeatherAllowed(): boolean {
    return this.definition.allowOutdoorWeather && !this.indoorOverride;
  }

  private resolveEffectiveWeather(biome: AtmosphereBiomeId): WeatherType {
    if (!this.definition.allowOutdoorWeather || this.indoorOverride || biome === "DUNGEON_INTERIOR") {
      return "CLEAR";
    }
    const profile = this.definition.biomes[biome];
    if (profile.allowedWeathers.includes(this.requestedWeather)) {
      return this.requestedWeather;
    }
    return profile.defaultWeather;
  }
}
