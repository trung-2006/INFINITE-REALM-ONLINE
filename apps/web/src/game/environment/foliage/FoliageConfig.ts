import {
  FLOOR_01_FOLIAGE_HERO_NODES,
  getFloor1FoliageColliders,
} from "@infinite-realm/shared";
import type { FoliageDefinition } from "./FoliageTypes";

export const FLOOR_01_FOLIAGE_SEED = 101907;

export const FLOOR_01_FOLIAGE_CONFIG: FoliageDefinition = {
  id: "foliage_floor_01_aethelgard",
  floorId: "floor_01",
  mapId: "floor_01_aethelgard",
  seed: FLOOR_01_FOLIAGE_SEED,
  chunkSize: 128,
  lodDistances: {
    lod0: 115,
    lod1: 240,
    clutterCull: 145,
    treeCull: 380,
  },
  biomes: [
    // A. SANCTUARY CAPITAL — Gardens, cherry blossoms, cypresses, flowerbeds, shrubs, grass strips
    {
      biome: "SANCTUARY_CAPITAL",
      minX: -332,
      maxX: 332,
      minZ: -645,
      maxZ: 24,
      speciesCounts: {
        CITY_BLOSSOM_TREE: 68,
        CITY_CYPRESS_TREE: 76,
        CITY_FLOWER_BED: 120,
        SHRUB_BUSH: 140,
        GRASS_CLUSTER: 160,
      },
    },
    // B. EMERALD OUTSKIRTS — Meadows, oak/birch trees, wildflowers, grass, bushes, field rocks, logs
    {
      biome: "EMERALD_OUTSKIRTS",
      minX: -88,
      maxX: 88,
      minZ: 34,
      maxZ: 70,
      speciesCounts: {
        OUTSKIRTS_OAK_TREE: 46,
        OUTSKIRTS_BIRCH_TREE: 38,
        GRASS_CLUSTER: 260,
        WILDFLOWER_PATCH: 160,
        SHRUB_BUSH: 78,
        MOSSY_BOULDER: 28,
        FALLEN_LOG: 14,
      },
    },
    // C. LUMINA MYSTIC FOREST — Dense luminous canopy, spirit pines, ferns, glowing mushrooms, roots, moss
    {
      biome: "LUMINA_MYSTIC_FOREST",
      minX: -88,
      maxX: 88,
      minZ: 70,
      maxZ: 106,
      speciesCounts: {
        LUMINA_ELDER_TREE: 52,
        LUMINA_SPIRIT_PINE: 64,
        FOREST_FERN: 190,
        LUMINA_MUSHROOM: 140,
        EXPOSED_ROOT: 42,
        MOSS_CARPET: 110,
        SHRUB_BUSH: 88,
        FALLEN_LOG: 18,
        GRASS_CLUSTER: 120,
      },
    },
    // D. ANCIENT RUINS — Gnarled dead trees, mossy stones, vines, ancient roots, sparse dry grass
    {
      biome: "ANCIENT_RUINS",
      minX: -84,
      maxX: 84,
      minZ: 106,
      maxZ: 138,
      speciesCounts: {
        RUINS_DEAD_TREE: 32,
        MOSSY_BOULDER: 44,
        RUIN_VINE: 56,
        EXPOSED_ROOT: 36,
        MOSS_CARPET: 68,
        GRASS_CLUSTER: 85,
        SHRUB_BUSH: 42,
      },
    },
  ],
  heroNodes: FLOOR_01_FOLIAGE_HERO_NODES,
  colliders: getFloor1FoliageColliders(),
};
