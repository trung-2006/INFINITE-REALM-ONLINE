/**
 * TASK 019-HF — Unit Verification Suite (HF01-HF08):
 * Smooth Day/Night & Weather Transitions, FPS-Independence, Indoor Override & Zero Cycles.
 */
import fs from "node:fs";
import path from "node:path";
import { Color3, Color4, Vector3 } from "@babylonjs/core";
import { getAtmosphereDefinitionForMap } from "../apps/web/src/game/environment/atmosphere/AtmosphereRegistry";
import { WeatherManager } from "../apps/web/src/game/environment/atmosphere/WeatherManager";
import { WorldLightingManager } from "../apps/web/src/game/environment/atmosphere/WorldLightingManager";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019hf");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

function createMockLightingRig(def) {
  const scene = {
    ambientColor: new Color3(0.2, 0.2, 0.2),
    fogColor: new Color3(0.5, 0.5, 0.5),
    fogDensity: 0.002,
    clearColor: new Color4(0.5, 0.5, 0.5, 1),
  };
  const hemi = {
    intensity: 0.85,
    diffuse: new Color3(1, 1, 1),
    groundColor: new Color3(0.3, 0.3, 0.3),
  };
  const sun = {
    intensity: 1.0,
    diffuse: new Color3(1, 1, 1),
    direction: new Vector3(-0.35, -1.25, -0.3).normalize(),
    position: new Vector3(20, 40, 20),
  };
  const shadow = { darkness: 0.28 };
  const lighting = new WorldLightingManager(scene, def, hemi, sun, shadow);
  return { scene, hemi, sun, shadow, lighting };
}

const f1 = getAtmosphereDefinitionForMap("floor_01_aethelgard");
const dng = getAtmosphereDefinitionForMap("dungeon_aethelgard_ruins");
const clearMods = {
  weather: "CLEAR",
  rainIntensity: 0,
  fogMultiplier: 1,
  windStrength: 0.2,
  cloudOpacity: 0.42,
  sunDimFactor: 1,
  skyDesaturation: 0,
};

// HF01: Day -> Night and Night -> Day smooth transition (no instant jump)
{
  const { lighting, sun } = createMockLightingRig(f1);
  const startSun = sun.intensity;
  const startClock = lighting.getCurrentTimeOfDay();
  lighting.setTimeOfDay(22.5);
  const immediateSun = sun.intensity;
  const immediateClock = lighting.getCurrentTimeOfDay();

  // Advance 0.25s (mid transition)
  for (let i = 0; i < 15; i++) lighting.update("SANCTUARY_CAPITAL", clearMods, 1 / 60);
  const midSun = sun.intensity;
  const midClock = lighting.getCurrentTimeOfDay();

  // Advance to 2.0s total (settled night)
  for (let i = 0; i < 105; i++) lighting.update("SANCTUARY_CAPITAL", clearMods, 1 / 60);
  const nightSun = sun.intensity;
  const nightClock = lighting.getCurrentTimeOfDay();

  // Reverse Night -> Day (13.5h)
  lighting.setTimeOfDay(13.5);
  const revImmediateClock = lighting.getCurrentTimeOfDay();
  for (let i = 0; i < 15; i++) lighting.update("SANCTUARY_CAPITAL", clearMods, 1 / 60);
  const revMidClock = lighting.getCurrentTimeOfDay();
  for (let i = 0; i < 105; i++) lighting.update("SANCTUARY_CAPITAL", clearMods, 1 / 60);
  const revEndClock = lighting.getCurrentTimeOfDay();
  const revEndSun = sun.intensity;

  const noInstantJump =
    Math.abs(immediateSun - startSun) < 1e-6 &&
    Math.abs(immediateClock - startClock) < 1e-6 &&
    Math.abs(revImmediateClock - nightClock) < 1e-6;
  const smoothMid =
    midClock > startClock + 2 &&
    midClock < 22.0 &&
    midSun < startSun &&
    midSun > nightSun &&
    revMidClock < nightClock - 2 &&
    revMidClock > 14.0;
  const settled =
    Math.abs(nightClock - 22.5) < 0.05 &&
    lighting.isNight() === false &&
    Math.abs(revEndClock - 13.5) < 0.05 &&
    Math.abs(revEndSun - startSun) < 0.02;

  record(
    "HF01",
    "Day->Night and Night->Day smoothly interpolate without instant jump",
    noInstantJump && smoothMid && settled,
    `day->night: clock=${startClock.toFixed(2)}->${midClock.toFixed(2)}->${nightClock.toFixed(2)}, sun=${startSun.toFixed(2)}->${midSun.toFixed(2)}->${nightSun.toFixed(2)} | rev: ${revMidClock.toFixed(2)}->${revEndClock.toFixed(2)}`,
  );
}

// HF02: CLEAR -> HEAVY_RAIN smooth transition
{
  const wm = new WeatherManager(f1);
  wm.setWeather("HEAVY_RAIN", "EMERALD_OUTSKIRTS");
  const t0 = wm.getModifiers();
  const tMid = wm.update("EMERALD_OUTSKIRTS", 0.25);
  let tEnd = tMid;
  for (let i = 0; i < 20; i++) tEnd = wm.update("EMERALD_OUTSKIRTS", 0.15);

  const ok =
    t0.rainIntensity === 0 &&
    tMid.rainIntensity > 0.3 &&
    tMid.rainIntensity < 0.85 &&
    tMid.fogMultiplier > 1.1 &&
    tMid.fogMultiplier < 1.7 &&
    tMid.sunDimFactor < 0.95 &&
    tMid.sunDimFactor > 0.55 &&
    tMid.cloudOpacity > 0.5 &&
    tMid.cloudOpacity < 0.92 &&
    tMid.skyDesaturation > 0.15 &&
    tMid.skyDesaturation < 0.5 &&
    Math.abs(tEnd.rainIntensity - 1.0) < 0.005 &&
    Math.abs(tEnd.fogMultiplier - 1.75) < 0.005;

  record(
    "HF02",
    "CLEAR -> HEAVY_RAIN smoothly interpolates rain, fog, sun, clouds & sky desaturation",
    ok,
    `rain=${t0.rainIntensity.toFixed(2)}->${tMid.rainIntensity.toFixed(2)}->${tEnd.rainIntensity.toFixed(2)}, fog=${tMid.fogMultiplier.toFixed(2)}->${tEnd.fogMultiplier.toFixed(2)}, desat=${tMid.skyDesaturation.toFixed(2)}->${tEnd.skyDesaturation.toFixed(2)}`,
  );
}

// HF03: HEAVY_RAIN -> CLEAR smooth transition with zero residual state
{
  const wm = new WeatherManager(f1);
  wm.setWeather("HEAVY_RAIN", "EMERALD_OUTSKIRTS");
  for (let i = 0; i < 30; i++) wm.update("EMERALD_OUTSKIRTS", 0.1);
  wm.setWeather("CLEAR", "EMERALD_OUTSKIRTS");
  const t0 = wm.getModifiers();
  const tMid = wm.update("EMERALD_OUTSKIRTS", 0.25);
  let tEnd = tMid;
  for (let i = 0; i < 30; i++) tEnd = wm.update("EMERALD_OUTSKIRTS", 0.15);

  const ok =
    t0.rainIntensity === 1.0 &&
    tMid.rainIntensity > 0.2 &&
    tMid.rainIntensity < 0.7 &&
    tEnd.rainIntensity === 0 &&
    tEnd.fogMultiplier === 1.0 &&
    tEnd.sunDimFactor === 1.0 &&
    tEnd.skyDesaturation === 0;

  record(
    "HF03",
    "HEAVY_RAIN -> CLEAR smoothly clears with zero residual weather state",
    ok,
    `rain=${t0.rainIntensity.toFixed(2)}->${tMid.rainIntensity.toFixed(2)}->${tEnd.rainIntensity}, fog=${tEnd.fogMultiplier}, desat=${tEnd.skyDesaturation}`,
  );
}

// HF04: HEAVY_RAIN -> FOG smooth transition
{
  const wm = new WeatherManager(f1);
  wm.setWeather("HEAVY_RAIN", "EMERALD_OUTSKIRTS");
  for (let i = 0; i < 30; i++) wm.update("EMERALD_OUTSKIRTS", 0.1);
  wm.setWeather("FOG", "EMERALD_OUTSKIRTS");
  const tMid = wm.update("EMERALD_OUTSKIRTS", 0.25);
  let tEnd = tMid;
  for (let i = 0; i < 30; i++) tEnd = wm.update("EMERALD_OUTSKIRTS", 0.15);

  const ok =
    tMid.rainIntensity > 0.2 &&
    tMid.rainIntensity < 0.7 &&
    tMid.fogMultiplier > 1.85 &&
    tMid.fogMultiplier < 2.3 &&
    tEnd.rainIntensity === 0 &&
    tEnd.fogMultiplier === 2.35;

  record(
    "HF04",
    "HEAVY_RAIN -> FOG smoothly drops rain to 0 while ramping fog multiplier",
    ok,
    `mid(rain=${tMid.rainIntensity.toFixed(2)}, fog=${tMid.fogMultiplier.toFixed(2)}) -> end(rain=${tEnd.rainIntensity}, fog=${tEnd.fogMultiplier})`,
  );
}

// HF05: FPS-independent transitions (10 FPS vs 60 FPS vs 120 FPS over 0.5s total)
{
  const runAtFps = (fps) => {
    const steps = Math.round(fps * 0.5);
    const dt = 0.5 / steps;
    const wm = new WeatherManager(f1);
    const { lighting, sun } = createMockLightingRig(f1);
    wm.setWeather("HEAVY_RAIN", "EMERALD_OUTSKIRTS");
    lighting.setTimeOfDay(22.5);
    let mods = wm.getModifiers();
    for (let i = 0; i < steps; i++) {
      mods = wm.update("EMERALD_OUTSKIRTS", dt);
      lighting.update("EMERALD_OUTSKIRTS", mods, dt);
    }
    return {
      clock: lighting.getCurrentTimeOfDay(),
      rain: mods.rainIntensity,
      fog: mods.fogMultiplier,
      sunInt: sun.intensity,
    };
  };
  const r10 = runAtFps(10);
  const r60 = runAtFps(60);
  const r120 = runAtFps(120);
  const maxClockDiff = Math.max(Math.abs(r10.clock - r60.clock), Math.abs(r60.clock - r120.clock));
  const maxRainDiff = Math.max(Math.abs(r10.rain - r60.rain), Math.abs(r60.rain - r120.rain));
  const maxFogDiff = Math.max(Math.abs(r10.fog - r60.fog), Math.abs(r60.fog - r120.fog));
  const ok = maxClockDiff < 0.005 && maxRainDiff < 0.002 && maxFogDiff < 0.002;
  record(
    "HF05",
    "Transitions are strictly FPS-independent across 10 FPS, 60 FPS, and 120 FPS",
    ok,
    `clockDiff=${maxClockDiff.toFixed(5)}, rainDiff=${maxRainDiff.toFixed(5)}, fogDiff=${maxFogDiff.toFixed(5)}`,
  );
}

// HF06: Indoor override suppresses rain immediately & restores requestedWeather on exit
{
  const wm = new WeatherManager(f1);
  wm.setWeather("HEAVY_RAIN", "SANCTUARY_CAPITAL");
  for (let i = 0; i < 30; i++) wm.update("SANCTUARY_CAPITAL", 0.1);
  const outdoorRain = wm.getModifiers().rainIntensity;

  wm.setIndoorOverride(true, "SANCTUARY_CAPITAL");
  const indoorMods = wm.getModifiers();
  const indoorReq = wm.getRequestedWeather();
  const indoorActive = wm.getActiveWeather();
  const indoorAllowed = wm.isOutdoorWeatherAllowed();

  wm.setIndoorOverride(false, "SANCTUARY_CAPITAL");
  const restoredActive = wm.getActiveWeather();
  const restoredMid = wm.update("SANCTUARY_CAPITAL", 0.25);
  let restoredEnd = restoredMid;
  for (let i = 0; i < 25; i++) restoredEnd = wm.update("SANCTUARY_CAPITAL", 0.15);

  const ok =
    outdoorRain === 1.0 &&
    indoorMods.rainIntensity === 0 &&
    indoorReq === "HEAVY_RAIN" &&
    indoorActive === "CLEAR" &&
    indoorAllowed === false &&
    restoredActive === "HEAVY_RAIN" &&
    restoredMid.rainIntensity > 0.3 &&
    restoredMid.rainIntensity < 0.85 &&
    restoredEnd.rainIntensity === 1.0;

  record(
    "HF06",
    "Indoor override suppresses rain immediately, preserves requestedWeather, and restores smoothly outdoors",
    ok,
    `indoor(rain=${indoorMods.rainIntensity}, active=${indoorActive}, req=${indoorReq}) -> outdoor(active=${restoredActive}, midRain=${restoredMid.rainIntensity.toFixed(2)}, endRain=${restoredEnd.rainIntensity})`,
  );
}

// HF07: Dungeon always suppresses outdoor weather
{
  const wm = new WeatherManager(dng);
  wm.setIndoorOverride(false, "DUNGEON_INTERIOR");
  const applied = wm.setWeather("HEAVY_RAIN", "DUNGEON_INTERIOR");
  const mods = wm.update("DUNGEON_INTERIOR", 1.0);
  const ok = applied === "CLEAR" && mods.rainIntensity === 0 && wm.isOutdoorWeatherAllowed() === false;
  record(
    "HF07",
    "Dungeon strictly blocks outdoor weather even when indoorOverride=false",
    ok,
    `applied=${applied}, rain=${mods.rainIntensity}, allowed=${wm.isOutdoorWeatherAllowed()}`,
  );
}

// HF08: Zero circular imports across atmosphere modules
{
  const dir = path.join(ROOT, "apps", "web", "src", "game", "environment", "atmosphere");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "index.ts");
  const adj = new Map();
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), "utf-8");
    const deps = [];
    for (const m of src.matchAll(/from\s+["']\.\/([^"']+)["']/g)) {
      deps.push(`${m[1].replace(/\.ts$/, "")}.ts`);
    }
    adj.set(f, deps);
  }
  const visited = new Set();
  const stack = new Set();
  let hasCycle = false;
  const dfs = (u) => {
    visited.add(u);
    stack.add(u);
    for (const v of adj.get(u) ?? []) {
      if (!visited.has(v)) dfs(v);
      else if (stack.has(v)) hasCycle = true;
    }
    stack.delete(u);
  };
  for (const f of files) if (!visited.has(f)) dfs(f);
  record(
    "HF08",
    "Zero circular imports across atmosphere subsystem modules",
    !hasCycle,
    `modules=${files.length}, hasCycle=${hasCycle}`,
  );
}

fs.writeFileSync(
  path.join(EVIDENCE_DIR, "unit-results.json"),
  JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2),
);
const failed = results.filter((r) => !r.pass);
console.log(`TASK 019-HF UNIT SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
