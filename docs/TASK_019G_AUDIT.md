# TASK 019-G AUDIT — FLOOR 1 FOLIAGE & ENVIRONMENT DETAILS

- **Baseline Commit:** `6af7baad729d2c7715117d652cab9931af74d781` (Task 019-E + 019-E-HF + 019-F + 019-F-HF Accepted)
- **Graphify Pre-Flight Snapshot:** `4,630` nodes, `12,362` edges, `0` import cycles.

## 1. Existing World & Lifecycle Dependencies
- **`TerrainWorldBuilder`** (`apps/web/src/game/terrain/TerrainWorldBuilder.ts`): owns `TerrainHeightProvider`, `TerrainChunkManager` (42 chunks covering `x ∈ [-96, 96], z ∈ [-64, 160]`), `TerrainWaterManager` (Mirrowater Lake, Silverbrook River, Lumina Stream), `TerrainColliderManager` (14 water boundary cylinders), and `TerrainDisposalManager`.
- **`CityWorldBuilder`** (`apps/web/src/game/city/CityWorldBuilder.ts`): builds 700 m × 700 m Sanctuary Capital (`x ∈ [-350, 350], z ∈ [-668, 32]`) with 8 districts, 123 buildings, 10 landmarks, 144 shared city box colliders, 33 core cylinder colliders (including 8 plaza trees & 8 planters), and 7 unobstructed `CityInteriorSlot` doorways.
- **`OutdoorZoneBuilder`** (`apps/web/src/game/world/builders/OutdoorZoneBuilder.ts`): builds Pond, Pier, Windmill, Forest Shrine, and legacy outdoor props/colliders inside `MapManager`'s `"map"` scope.
- **`MapManager`** (`apps/web/src/game/world/MapManager.ts`): orchestrates map load/unload inside `this.physics.runInScope("map", ...)`, ensuring `clearScope("map")` and section `dispose()` cleanly release all map resources on Floor 1 ↔ Dungeon transitions.
- **`ServerPhysicsWorld`** (`apps/realtime/src/simulation/ServerPhysicsWorld.ts`): shares Floor 1 terrain height (`getFloor1TerrainHeightAt`), slope limit (`constrainHorizontalStepToWalkableSlope`), water colliders (`getFloor1WaterBoundaryColliders`), and city colliders (`FLOOR_01_CITY_BOX_COLLIDERS`, `FLOOR_01_CITY_CYLINDER_COLLIDERS`, `FLOOR_01_CITY_PLATFORMS`) via `@infinite-realm/shared`.

## 2. Key Risks Identified & Mitigations
1. **Floating or Underwater Foliage:** All foliage placements MUST sample `TerrainHeightProvider.getHeightAt(x, z)`, `getSlopeAt(x, z)`, and `isWaterAt(x, z)`, rejecting water bodies, steep cliffs (`slope > 0.72`), and out-of-bounds coordinates.
2. **Blocking Roads, Doorways, Spawns, Portals, or NPCs:** Placement generator MUST enforce exclusion zones against `FLOOR_01_CITY_BOX_COLLIDERS`, main avenues, merchant road (`|x| < 7.5` for `z ∈ [32, 126]`), Dungeon Gate courtyard, NPC positions (`Aeliana`, `Blacksmith`, `Scholar`), and all 7 `CityInteriorSlot` doorways.
3. **Client/Server Collision Drift:** Only major hero tree trunks & ancient boulders receive colliders, defined deterministically in `packages/shared/src/environment/floor1FoliageData.ts` and consumed identically by client `FoliageColliderManager` and server `ServerPhysicsWorld`. Zero colliders for grass, flowers, ferns, mushrooms, moss, vines, or small shrubs.
4. **Draw Call & FPS Budget on Intel UHD Graphics:** Use Babylon.js **Thin Instances** (`thinInstanceSetBuffer("matrix")` + `"color"`) grouped by spatial chunk (`128 m × 128 m`, `41` chunks) and species (`18` species sharing geometry across chunks), with distance LOD (`LOD0 ≤ 115 m`, `LOD1 ≤ 240 m`, `clutterCull = 145 m`, `treeCull = 380 m`), `19` shared frozen PBR materials (`13` procedural textures), and zero shadow casting on foliage clutter.
