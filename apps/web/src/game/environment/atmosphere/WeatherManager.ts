import type {
  AtmosphereBiomeId,
  AtmosphereDefinition,
  WeatherModifiers,
  WeatherType,
} from "./AtmosphereTypes";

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

/**
 * Extensible biome-aware weather controller.
 * Enforces indoor/dungeon weather suppression (never rains inside dungeons or interiors).
 */
export class WeatherManager {
  private readonly definition: AtmosphereDefinition;
  private requestedWeather: WeatherType = "CLEAR";
  private activeWeather: WeatherType = "CLEAR";
  private indoorOverride = false;

  constructor(definition: AtmosphereDefinition) {
    this.definition = definition;
    this.requestedWeather = definition.biomes[definition.defaultBiome].defaultWeather;
    this.activeWeather = this.resolveEffectiveWeather(definition.defaultBiome);
  }

  public setWeather(weather: WeatherType, currentBiome: AtmosphereBiomeId): WeatherType {
    this.requestedWeather = weather;
    this.activeWeather = this.resolveEffectiveWeather(currentBiome);
    return this.activeWeather;
  }

  public setIndoorOverride(isIndoor: boolean, currentBiome: AtmosphereBiomeId): void {
    this.indoorOverride = isIndoor;
    this.activeWeather = this.resolveEffectiveWeather(currentBiome);
  }

  public updateForBiome(biome: AtmosphereBiomeId): WeatherModifiers {
    this.activeWeather = this.resolveEffectiveWeather(biome);
    return WEATHER_PRESETS[this.activeWeather];
  }

  public getActiveWeather(): WeatherType {
    return this.activeWeather;
  }

  public getModifiers(): WeatherModifiers {
    return WEATHER_PRESETS[this.activeWeather];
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
