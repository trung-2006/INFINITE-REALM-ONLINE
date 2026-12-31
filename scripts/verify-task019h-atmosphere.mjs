/**
 * TASK 019-H — Floor 1 World Atmosphere Unit Verification (AT01–AT07).
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const ATM_DIR = path.join(ROOT, "apps", "web", "src", "game", "environment", "atmosphere");
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019h");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

const {
  FLOOR_01_ATMOSPHERE_CONFIG,
  DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG,
  resolveAtmosphereBiome,
} = await import(pathToFileURL(path.join(ATM_DIR, "AtmosphereConfig.ts")).href);
const { getAtmosphereDefinitionForMap, getAtmosphereDefinitionForFloor } = await import(
  pathToFileURL(path.join(ATM_DIR, "AtmosphereRegistry.ts")).href
);
const { WeatherManager } = await import(pathToFileURL(path.join(ATM_DIR, "WeatherManager.ts")).href);
const { AmbientAudioManager } = await import(
  pathToFileURL(path.join(ATM_DIR, "AmbientAudioManager.ts")).href
);

// AT01: Registry & Biome resolution across Floor 1 + Dungeon
const byF1 = getAtmosphereDefinitionForMap("floor_01_aethelgard");
const byDng = getAtmosphereDefinitionForMap("dungeon_aethelgard_ruins");
const byFloor = getAtmosphereDefinitionForFloor("floor_01");
const biomesOk =
  resolveAtmosphereBiome("floor_01_aethelgard", 0, -7) === "SANCTUARY_CAPITAL" &&
  resolveAtmosphereBiome("floor_01_aethelgard", 0, 50) === "EMERALD_OUTSKIRTS" &&
  resolveAtmosphereBiome("floor_01_aethelgard", 0, 88) === "LUMINA_MYSTIC_FOREST" &&
  resolveAtmosphereBiome("floor_01_aethelgard", 0, 118) === "ANCIENT_RUINS" &&
  resolveAtmosphereBiome("dungeon_aethelgard_ruins", 0, 0) === "DUNGEON_INTERIOR";
record(
  "AT01",
  "AtmosphereRegistry & biome resolver map all 4 Floor 1 biomes + Dungeon",
  byF1?.id === FLOOR_01_ATMOSPHERE_CONFIG.id &&
    byDng?.id === DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG.id &&
    byFloor?.id === FLOOR_01_ATMOSPHERE_CONFIG.id &&
    biomesOk,
  `f1=${byF1?.id}, dng=${byDng?.id}, biomesOk=${biomesOk}`,
);

// AT02: Distinct lighting/fog/sky profile per Floor 1 biome
const f1Biomes = ["SANCTUARY_CAPITAL", "EMERALD_OUTSKIRTS", "LUMINA_MYSTIC_FOREST", "ANCIENT_RUINS"];
const fogSigs = new Set(f1Biomes.map((b) => FLOOR_01_ATMOSPHERE_CONFIG.biomes[b].fogColor.join(",")));
const sunSigs = new Set(f1Biomes.map((b) => FLOOR_01_ATMOSPHERE_CONFIG.biomes[b].sunDiffuse.join(",")));
record(
  "AT02",
  "Each Floor 1 biome has distinct lighting, fog, and sky identity",
  fogSigs.size === 4 && sunSigs.size === 4,
  `uniqueFogColors=${fogSigs.size}/4, uniqueSunTints=${sunSigs.size}/4`,
);

// AT03: Weather system supports all 6 types on Overworld and blocks rain in Dungeon/Indoors
const wmF1 = new WeatherManager(FLOOR_01_ATMOSPHERE_CONFIG);
const all6 = ["CLEAR", "CLOUDY", "LIGHT_RAIN", "HEAVY_RAIN", "FOG", "WIND"];
const f1Applied = all6.map((w) => wmF1.setWeather(w, "EMERALD_OUTSKIRTS"));
const wmDng = new WeatherManager(DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG);
const dngRain = wmDng.setWeather("HEAVY_RAIN", "DUNGEON_INTERIOR");
wmF1.setIndoorOverride(true, "SANCTUARY_CAPITAL");
const indoorRain = wmF1.setWeather("HEAVY_RAIN", "SANCTUARY_CAPITAL");
record(
  "AT03",
  "Weather supports CLEAR/CLOUDY/LIGHT_RAIN/HEAVY_RAIN/FOG/WIND and suppresses rain in Dungeon & Indoors",
  f1Applied.every((w, i) => w === all6[i]) && dngRain === "CLEAR" && indoorRain === "CLEAR",
  `overworld=${f1Applied.join(",")}, dungeonRain=${dngRain}, indoorRain=${indoorRain}`,
);

// AT04: AmbientAudioManager zone crossfading, distance attenuation & volume/mute config
const audio = new AmbientAudioManager(FLOOR_01_ATMOSPHERE_CONFIG);
audio.setVolume(0.6);
audio.update(0, 2, "SANCTUARY_CAPITAL", false, wmF1.getModifiers());
const nearFountain = audio.getSnapshot();
audio.update(0, -250, "SANCTUARY_CAPITAL", false, wmF1.getModifiers());
const farFromWater = audio.getSnapshot();
audio.update(0, 88, "LUMINA_MYSTIC_FOREST", false, {
  weather: "LIGHT_RAIN",
  rainIntensity: 0.55,
  fogMultiplier: 1.45,
  windStrength: 0.52,
  cloudOpacity: 0.85,
  sunDimFactor: 0.64,
  skyDesaturation: 0.42,
});
const inForestRain = audio.getSnapshot();
audio.setMuted(true);
const mutedSnap = audio.getSnapshot();
audio.dispose();
audio.dispose(); // idempotent
record(
  "AT04",
  "AmbientAudioManager supports zone layers, water distance attenuation, rain ambience, volume/mute & idempotent dispose",
  nearFountain.layerGains.city > 0 &&
    nearFountain.layerGains.water > farFromWater.layerGains.water &&
    farFromWater.layerGains.water === 0 &&
    inForestRain.layerGains.forest > 0 &&
    inForestRain.layerGains.weather > 0 &&
    nearFountain.masterVolume === 0.6 &&
    mutedSnap.muted === true,
  `fountainWater=${nearFountain.layerGains.water}, farWater=${farFromWater.layerGains.water}, forest=${inForestRain.layerGains.forest}, rain=${inForestRain.layerGains.weather}`,
);

// AT05: Dungeon atmosphere disables sky dome and outdoor weather
record(
  "AT05",
  "Dungeon atmosphere config disables outdoor sky dome & outdoor weather",
  DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG.allowSkyDome === false &&
    DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG.allowOutdoorWeather === false,
  `allowSkyDome=${DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG.allowSkyDome}, allowOutdoorWeather=${DUNGEON_AETHELGARD_ATMOSPHERE_CONFIG.allowOutdoorWeather}`,
);

// AT06: Zero circular imports across atmosphere subsystem
const files = fs.readdirSync(ATM_DIR).filter((f) => f.endsWith(".ts") && f !== "index.ts");
const graph = new Map();
for (const file of files) {
  const src = fs.readFileSync(path.join(ATM_DIR, file), "utf8");
  const imports = [...src.matchAll(/from\s+["']\.\/([^"']+)["']/g)].map((m) => `${m[1]}.ts`);
  graph.set(file, imports.filter((imp) => files.includes(imp)));
}
const visiting = new Set();
const visited = new Set();
let hasCycle = false;
function dfs(n) {
  if (visiting.has(n)) { hasCycle = true; return; }
  if (visited.has(n)) return;
  visiting.add(n);
  for (const nxt of graph.get(n) ?? []) dfs(nxt);
  visiting.delete(n);
  visited.add(n);
}
for (const f of files) dfs(f);
record(
  "AT06",
  "Zero circular imports across atmosphere subsystem modules",
  !hasCycle && files.length === 9,
  `modules=${files.length}, hasCycle=${hasCycle}`,
);

const failed = results.filter((r) => !r.pass);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "unit-results.json"),
  JSON.stringify({ total: results.length, passed: results.length - failed.length, results }, null, 2),
);
console.log(`\nTASK 019-H UNIT SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
