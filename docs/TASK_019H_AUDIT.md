# TASK 019-H AUDIT — FLOOR 1 WORLD ATMOSPHERE & ENVIRONMENTAL POLISH

- **Baseline Commit:** `2fa641c3649954a5cca0fda7d9de2e37314a3bad` (Task 019-G-HF Accepted)
- **Graphify Pre-Flight Snapshot:** `4,819` nodes, `12,792` edges, `0` import cycles.

## 1. Current Lighting, Sky, Weather, Particle & Audio State
- **`MapManager.ts`** (`apps/web/src/game/world/MapManager.ts`):
  - Creates static `HemisphericLight` (`hemiLight`), `DirectionalLight` (`sunLight`), `ShadowGenerator` (`blurKernel = 12`), and static `scene.clearColor` / `scene.fogColor` / `scene.fogDensity` from `MapConfig.atmosphere`.
  - No dynamic biome lighting transitions, no Day/Night foundation, no sky dome, no clouds, no sun disc, no weather system, no environmental particles, and no ambient audio system exist yet.
- **`WorldManager.ts`**: calls `activeMapRuntime?.updateAmbient(elapsedSeconds)` every frame and tracks active `ZoneId` (`STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE`, `DUNGEON_*`).
- **Existing Audio:** Zero existing `*Audio*` modules under `apps/web/src/game/`.

## 2. Lifecycle & Regression Constraints Identified
1. **Strict 2-Light Budget:** `MapManager` and `verify-task019g-hf-heap.mjs` expect `scene.lights.length === 2` (`hemiLight` + `sunLight`). `WorldLightingManager` MUST modulate the existing 2 lights rather than adding extra lights.
2. **Zero-Leak Disposal across 20/50/100 Load/Unload Cycles:** All new sky meshes, cloud meshes, particle systems, procedural `DynamicTexture`s (with zero-size `<canvas>` cleanup), and Web Audio nodes/contexts MUST be deterministically disposed inside `MapManager` when switching between Floor 1 and Dungeon.
3. **Zero Rain/Sky Indoors or in Dungeon:** `dungeon_aethelgard_ruins` MUST disable outdoor sky, clouds, and rain weather, while using dark dungeon ambient lighting & cavern audio only.
4. **Zero Gameplay Obstruction & Zero Unlicensed Assets:** Fog/haze and particles must remain visually readable without obscuring combat, NPCs, or landmarks; all textures and ambient soundscapes are 100% original procedural synthesis (Canvas2D + Web Audio API).
