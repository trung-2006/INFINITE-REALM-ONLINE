# TASK 019-G DESIGN — FLOOR 1 FOLIAGE & ENVIRONMENT DETAILS

## 1. Architecture (`apps/web/src/game/environment/foliage/` + `packages/shared/src/environment/`)
- **`packages/shared/src/environment/floor1FoliageData.ts`**: Single source of truth for deterministic collidable hero trees & mossy boulders (`FLOOR_01_FOLIAGE_COLLIDERS`, 24 shared `CylinderCollider`s strictly clear of roads/doors/portals/spawns/NPCs) consumed by both Client (`FoliageColliderManager`) and Server (`ServerPhysicsWorld`).
- **`apps/web/src/game/environment/foliage/`** (10 focused modules + `index.ts`):
  1. `FoliageTypes.ts` — Biome, species, chunk, LOD, placement & stats interfaces.
  2. `FoliageConfig.ts` — Floor 1 biome density budgets (`seed = 101907`, `chunkSize = 128 m`, `41` spatial chunks, `2,399` Thin Instances: `SANCTUARY_CAPITAL: 570`, `EMERALD_OUTSKIRTS: 630`, `LUMINA_MYSTIC_FOREST: 830`, `ANCIENT_RUINS: 369`), `18` distinct species (`7` tree species + `11` environment/ground-clutter species) across 4 biomes, LOD distances (`lod0 = 115 m`, `lod1 = 240 m`, `clutterCull = 145 m`, `treeCull = 380 m`).
  3. `FoliageRegistry.ts` — Extensible 100-Floor registry (`getFoliageDefinitionForMap`, `getFoliageDefinitionForFloor`).
  4. `FoliageMaterialManager.ts` — `19` isolated frozen `PBRMaterial`s (`17` biome/species materials + `2` LOD debug materials) + `13` procedural `128×128` `DynamicTexture`s (oak/birch/ancient/dead bark, blossom/cypress/oak/lumina-teal/lumina-violet canopies, grass, wildflowers, shrub, fern, glowing mushroom, mossy stone, moss, vines).
  5. `FoliagePlacementGenerator.ts` — Seeded deterministic (`mulberry32(101907)`) placement grouped into `128 m × 128 m` spatial chunks, querying `TerrainHeightProvider` for exact height, surface normal tilt, slope filtering, water avoidance, and road/building/NPC/portal exclusion.
  6. `FoliageInstanceBuilder.ts` — Multi-part sculpted procedural master meshes (shared GPU `Geometry` per species LOD cloned across chunks) for LOD0 & LOD1 using **Babylon.js Thin Instances** with per-instance `matrix` and `color` buffers (`452` chunk master meshes total).
  7. `FoliageLODManager.ts` — Per-chunk distance LOD switcher (`LOD0` / `LOD1` / `CULLED`) + debug mode (`off` | `lod`) for visual LOD verification.
  8. `FoliageColliderManager.ts` — Registers shared `FLOOR_01_FOLIAGE_COLLIDERS` (`24` hero trunks & mossy boulders) in `GroundPhysics` `"map"` scope with idempotent `dispose()`.
  9. `FoliageDisposalManager.ts` — Deterministic idempotent disposal of all chunk meshes, thin instance buffers, materials, offscreen canvases/textures, and colliders.
  10. `FoliageWorldBuilder.ts` — Thin orchestrator integrated with `TerrainWorldBuilder.heightProvider` and `MapManager`.

## 2. Four Distinct Floor 1 Biomes
- **A. Sanctuary Capital (`z ≤ 30`):** Cherry blossom & royal ornamental garden trees along outer avenues/terraces, city flowerbeds, clipped shrubs, and grass strips — zero obstruction of Central Plaza, roads, doorways, or landmarks.
- **B. Emerald Outskirts (`z ∈ [34, 70]`):** Broadleaf oak & meadow trees (3 variations), dense grass clusters, multi-color wildflowers, meadow bushes, mossy field rocks, and fallen logs; density ramps smoothly toward Lumina Forest.
- **C. Lumina Mystic Forest (`z ∈ [70, 106]`):** Tall luminous teal pines, spirit violet-tipped oaks, wide ancient canopy elders, giant ferns, glowing cyan/violet mushrooms, exposed gnarled roots, moss patches, forest shrubs, and fallen trunks.
- **D. Ancient Ruins (`z ∈ [106, 138]`):** Gnarled dead trees, mossy ancient stones, creeping vines, ancient roots, sparse dry grass, and small ruin bushes — preserving full Dungeon Gate visibility and clear approach corridor.
