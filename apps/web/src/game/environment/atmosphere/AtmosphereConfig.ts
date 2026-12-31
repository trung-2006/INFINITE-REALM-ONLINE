import type { AtmosphereBiomeId, AtmosphereDefinition, BiomeLightingProfile } from "./AtmosphereTypes";

const FLOOR_01_BIOMES: Readonly<Record<AtmosphereBiomeId, BiomeLightingProfile>> = {
  SANCTUARY_CAPITAL: {
    biome: "SANCTUARY_CAPITAL",
    sunDiffuse: [1.0, 0.95, 0.84],
    sunIntensity: 1.24,
    hemiDiffuse: [0.92, 0.95, 1.0],
    hemiGround: [0.28, 0.3, 0.34],
    hemiIntensity: 0.94,
    ambientColor: [0.16, 0.17, 0.2],
    fogColor: [0.64, 0.78, 0.93],
    fogDensity: 0.0018,
    skyZenith: [0.18, 0.44, 0.84],
    skyHorizon: [0.72, 0.86, 0.97],
    defaultWeather: "CLEAR",
    allowedWeathers: ["CLEAR", "CLOUDY", "LIGHT_RAIN", "HEAVY_RAIN", "FOG", "WIND"],
  },
  EMERALD_OUTSKIRTS: {
    biome: "EMERALD_OUTSKIRTS",
    sunDiffuse: [1.0, 0.97, 0.88],
    sunIntensity: 1.28,
    hemiDiffuse: [0.88, 0.96, 1.0],
    hemiGround: [0.24, 0.34, 0.26],
    hemiIntensity: 0.92,
    ambientColor: [0.14, 0.18, 0.16],
    fogColor: [0.6, 0.79, 0.89],
    fogDensity: 0.0021,
    skyZenith: [0.15, 0.46, 0.82],
    skyHorizon: [0.68, 0.87, 0.95],
    defaultWeather: "CLEAR",
    allowedWeathers: ["CLEAR", "CLOUDY", "LIGHT_RAIN", "HEAVY_RAIN", "FOG", "WIND"],
  },
  LUMINA_MYSTIC_FOREST: {
    biome: "LUMINA_MYSTIC_FOREST",
    sunDiffuse: [0.84, 0.98, 0.96],
    sunIntensity: 1.02,
    hemiDiffuse: [0.72, 0.92, 0.98],
    hemiGround: [0.18, 0.28, 0.36],
    hemiIntensity: 0.98,
    ambientColor: [0.14, 0.2, 0.24],
    fogColor: [0.36, 0.62, 0.74],
    fogDensity: 0.0032,
    skyZenith: [0.12, 0.34, 0.64],
    skyHorizon: [0.46, 0.74, 0.84],
    defaultWeather: "CLEAR",
    allowedWeathers: ["CLEAR", "CLOUDY", "LIGHT_RAIN", "FOG", "WIND"],
  },
  ANCIENT_RUINS: {
    biome: "ANCIENT_RUINS",
    sunDiffuse: [0.9, 0.88, 0.96],
    sunIntensity: 1.04,
    hemiDiffuse: [0.78, 0.82, 0.94],
    hemiGround: [0.22, 0.23, 0.28],
    hemiIntensity: 0.86,
    ambientColor: [0.15, 0.15, 0.2],
    fogColor: [0.44, 0.5, 0.66],
    fogDensity: 0.0034,
    skyZenith: [0.16, 0.26, 0.54],
    skyHorizon: [0.54, 0.6, 0.74],
    defaultWeather: "CLEAR",
    allowedWeathers: ["CLEAR", "CLOUDY", "LIGHT_RAIN", "HEAVY_RAIN", "FOG", "WIND"],
  },
  DUNGEON_INTERIOR: {
    biome: "DUNGEON_INTERIOR",
    sunDiffuse: [0.68, 0.76, 0.96],
    sunIntensity: 0.85,
    hemiDiffuse: [0.58, 0.64, 0.86],
    hemiGround: [0.12, 0.13, 0.2],
    hemiIntensity: 0.68,
    ambientColor: [0.08, 0.09, 0.15],
    fogColor: [0.08, 0.09, 0.16],
    fogDensity: 0.0082,
    skyZenith: [0.05, 0.06, 0.11],
    skyHorizon: [0.08, 0.09, 0.16],
    defaultWeather: "CLEAR",
    allowedWeathers: ["CLEAR"],
  },
};

export const FLOOR_01_ATMOSPHERE_CONFIG: AtmosphereDefinition = {
  id: "atmosphere_floor_01_aethelgard",
  floorId: "floor_01",
  mapId: "floor_01_aethelgard",
  allowSkyDome: true,
  allowOutdoorWeather: true,
  defaultTimeOfDay: 13.5,
  dayCycleSpeed: 0,
  defaultBiome: "SANCTUARY_CAPITAL",
  biomes: FLOOR_01_BIOMES,
  waterAudioSources: [
    { id: "water_sun_fountain", x: 0, z: 2, maxDistance: 24, baseGain: 0.45 },
    { id: "water_outskirts_pond", x: -22, z: 52, maxDistance: 30, baseGain: 0.75 },
    { id: "water_silverbrook_mid", x: -42, z: 58, maxDistance: 36, baseGain: 0.85 },
    { id: "water_mirrowater_lake", x: -50, z: 78, maxDistance: 42, baseGain: 0.9 },
    { id: "water_lumina_stream", x: 46, z: 88, maxDistance: 28, baseGain: 0.65 },
  ],
};

export const DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG: AtmosphereDefinition = {
  id: "atmosphere_dungeon_aethelgard_ruins",
  floorId: "floor_01",
  mapId: "dungeon_aethelgard_ruins",
  allowSkyDome: false,
  allowOutdoorWeather: false,
  defaultTimeOfDay: 0,
  dayCycleSpeed: 0,
  defaultBiome: "DUNGEON_INTERIOR",
  biomes: FLOOR_01_BIOMES,
  waterAudioSources: [],
};

export function resolveAtmosphereBiome(
  mapId: string,
  x: number,
  z: number,
): AtmosphereBiomeId {
  if (mapId === "dungeon_aethelgard_ruins") {
    return "DUNGEON_INTERIOR";
  }
  if (z >= 106) return "ANCIENT_RUINS";
  if (z >= 70) return "LUMINA_MYSTIC_FOREST";
  if (z >= 34) return "EMERALD_OUTSKIRTS";
  void x;
  return "SANCTUARY_CAPITAL";
}
