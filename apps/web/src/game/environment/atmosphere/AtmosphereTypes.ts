export type AtmosphereBiomeId =
  | "SANCTUARY_CAPITAL"
  | "EMERALD_OUTSKIRTS"
  | "LUMINA_MYSTIC_FOREST"
  | "ANCIENT_RUINS"
  | "DUNGEON_INTERIOR";

export type WeatherType =
  | "CLEAR"
  | "CLOUDY"
  | "LIGHT_RAIN"
  | "HEAVY_RAIN"
  | "FOG"
  | "WIND";

export type RGBTuple = readonly [number, number, number];

export interface BiomeLightingProfile {
  readonly biome: AtmosphereBiomeId;
  readonly sunDiffuse: RGBTuple;
  readonly sunIntensity: number;
  readonly hemiDiffuse: RGBTuple;
  readonly hemiGround: RGBTuple;
  readonly hemiIntensity: number;
  readonly ambientColor: RGBTuple;
  readonly fogColor: RGBTuple;
  readonly fogDensity: number;
  readonly skyZenith: RGBTuple;
  readonly skyHorizon: RGBTuple;
  readonly defaultWeather: WeatherType;
  readonly allowedWeathers: readonly WeatherType[];
}

export interface WeatherModifiers {
  readonly weather: WeatherType;
  readonly rainIntensity: number;
  readonly fogMultiplier: number;
  readonly windStrength: number;
  readonly cloudOpacity: number;
  readonly sunDimFactor: number;
  readonly skyDesaturation: number;
}

export interface WaterAudioSource {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly maxDistance: number;
  readonly baseGain: number;
}

export interface AtmosphereDefinition {
  readonly id: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly allowSkyDome: boolean;
  readonly allowOutdoorWeather: boolean;
  readonly defaultTimeOfDay: number; // 0..24 hours (13.5 = bright anime fantasy day)
  readonly dayCycleSpeed: number; // 0 = static default unless advanced/configured
  readonly defaultBiome: AtmosphereBiomeId;
  readonly biomes: Readonly<Record<AtmosphereBiomeId, BiomeLightingProfile>>;
  readonly waterAudioSources: readonly WaterAudioSource[];
}

export interface AmbientAudioSnapshot {
  readonly initialized: boolean;
  readonly muted: boolean;
  readonly masterVolume: number;
  readonly activeBiome: AtmosphereBiomeId;
  readonly layerGains: Readonly<{
    city: number;
    forest: number;
    wind: number;
    birds: number;
    water: number;
    ruins: number;
    weather: number;
  }>;
}

export interface AtmosphereStats {
  readonly atmosphereId: string;
  readonly mapId: string;
  readonly activeBiome: AtmosphereBiomeId;
  readonly timeOfDay: number;
  readonly currentTimeOfDay: number;
  readonly isNight: boolean;
  readonly weather: WeatherType;
  readonly requestedWeather: WeatherType;
  readonly indoorOverride: boolean;
  readonly allowOutdoorWeather: boolean;
  readonly skyMeshCount: number;
  readonly particleSystemCount: number;
  readonly activeParticleBudget: number;
  readonly rainEmitRate: number;
  readonly fogDensity: number;
  readonly sunIntensity: number;
  readonly sunLightIntensity: number;
  readonly hemiIntensity: number;
  readonly hemiLightIntensity: number;
  readonly weatherModifiers: WeatherModifiers;
  readonly audio: AmbientAudioSnapshot;
}
