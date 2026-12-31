# TASK 019-H DESIGN — FLOOR 1 WORLD ATMOSPHERE & ENVIRONMENTAL POLISH

## 1. Modular Architecture (`apps/web/src/game/environment/atmosphere/`)
Reusable across 100 Floors via `AtmosphereRegistry` (9 focused modules + `index.ts`):

1. **`AtmosphereTypes.ts`** — Biome atmosphere profiles, Day/Night time-of-day state (`0..24h`), weather states (`CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `HEAVY_RAIN`, `FOG`, `WIND`), particle layer budgets, audio layer & zone attenuation types, diagnostics snapshot.
2. **`AtmosphereConfig.ts`** — Floor 1 (`floor_01_aethelgard`) biome profiles (`SANCTUARY_CAPITAL`, `EMERALD_OUTSKIRTS`, `LUMINA_MYSTIC_FOREST`, `ANCIENT_RUINS`) + Dungeon (`dungeon_aethelgard_ruins`) indoor/underground profile (`allowOutdoorWeather: false`, `allowSkyDome: false`).
3. **`AtmosphereRegistry.ts`** — Extensible 100-Floor registry (`getAtmosphereDefinitionForMap`, `getAtmosphereDefinitionForFloor`).
4. **`WorldLightingManager.ts`** — Drives `hemiLight`, `sunLight`, `shadowGenerator`, and `scene.ambientColor` smoothly by `(biome, timeOfDay, weather)`:
   - Day/Night solar arc (`timeOfDay` 0..24h; presets: Dawn `6.5`, Day `13.5`, Sunset `18.0`, Night `22.5`).
   - Biome tinting: warm golden Sanctuary Capital, crisp sunlit Emerald Outskirts, mystical teal-violet Lumina Forest, cool desaturated Ancient Ruins.
   - Weather attenuation (cloudy/rain/fog dim sunlight and shift ambient balance).
5. **`SkyAtmosphereManager.ts`** — Anime Fantasy procedural sky & horizon system (overworld only):
   - Unlit sky dome (`backFaceCulling = false`, `infiniteDistance = true`, `isPickable = false`) with procedural sky gradient `DynamicTexture` (zenith → mid-sky → horizon glow → nadir), updated smoothly on Day/Night/Weather changes.
   - Sun/Moon celestial disc + halo tracking solar arc.
   - Soft drifting cloud ring (`DynamicTexture` with alpha clouds rotating slowly overhead).
   - Atmospheric `FOGMODE_EXP2` distance haze & horizon color blending (clamped safely so gameplay stays crystal clear).
6. **`WeatherManager.ts`** — Extensible biome-aware weather controller supporting `CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `HEAVY_RAIN`, `FOG`, `WIND`:
   - Enforces `allowOutdoorWeather` (forces `CLEAR` / zero rain indoors or in Dungeon).
   - Exposes normalized `rainIntensity`, `fogMultiplier`, `windStrength`, `cloudOpacity`, `lightDimFactor`.
7. **`EnvironmentalParticleManager.ts`** — Budgeted Babylon.js `ParticleSystem`s sharing a single `64×64` soft-glow procedural `DynamicTexture` (zero extra mesh per particle!):
   - `pollen` (max 60, Sanctuary Capital & Outskirts daytime)
   - `fireflies` (max 70, Lumina Forest & Nighttime)
   - `dust` (max 50, Ancient Ruins & Dungeon motes)
   - `leaves` (max 45, Outskirts & Forest)
   - `rain` (max 240, overworld `LIGHT_RAIN` / `HEAVY_RAIN` only; 0 in Dungeon)
   - `magic` (max 55, Lumina Forest & Sanctuary Sun Fountain / Ancient Ruins)
   - Total active particle budget strictly capped (`<= 350` active particles at once).
8. **`AmbientAudioManager.ts`** — 100% original procedural Web Audio API soundscape engine (zero unlicensed audio files):
   - Layers: `city`, `forest`, `wind`, `birds`, `water`, `ruins`, `weather` (rain).
   - Zone-based crossfading + distance attenuation to Floor 1 water landmarks (Sun Fountain `(0,2)`, Outskirts Pond `(-22,52)`, Silverbrook River, Mirrowater Lake `(-50,78)`).
   - Master & ambience volume config, mute toggle, headless/autoplay-safe initialization, clean node/context disposal on map unload.
9. **`AtmosphereWorldBuilder.ts`** — Thin orchestrator owned by `MapManager`, updating lighting, sky, weather, particles, and audio from player/camera position & active zone, with strict LIFO `dispose()`.

## 2. Runtime Integration
- **`MapManager.ts`**: creates `AtmosphereWorldBuilder` from `getAtmosphereDefinitionForMap(mapConfig.id)`, passes `(hemiLight, sunLight, shadowGenerator)`, exposes `atmosphere` on `LoadedMapRuntime`, and disposes it before lights on `unloadCurrentMap()`.
- **`WorldManager.ts`**: passes `(playerX, playerZ, zoneId, elapsedSeconds)` into `activeMapRuntime.updateAmbient(...)` and exposes `getAtmosphereBuilder()`.
- **`GameEngine.ts`**: exposes `getAtmosphereDiagnostics()`, `setAtmosphereTimeOfDay(hours)`, `setAtmosphereWeather(weather)`, and `setAtmosphereAudioVolume(volume)` for testing, benchmarks, and future settings UI.
