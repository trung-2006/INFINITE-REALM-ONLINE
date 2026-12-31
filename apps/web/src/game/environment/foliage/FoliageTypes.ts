import type {
  SharedCylinderCollider,
  SharedFoliageBiomeId,
  SharedFoliageHeroNode,
} from "@infinite-realm/shared";

export type FoliageBiomeId = SharedFoliageBiomeId;

export type FoliageSpeciesId =
  | "CITY_BLOSSOM_TREE"
  | "CITY_CYPRESS_TREE"
  | "OUTSKIRTS_OAK_TREE"
  | "OUTSKIRTS_BIRCH_TREE"
  | "LUMINA_ELDER_TREE"
  | "LUMINA_SPIRIT_PINE"
  | "RUINS_DEAD_TREE"
  | "GRASS_CLUSTER"
  | "WILDFLOWER_PATCH"
  | "CITY_FLOWER_BED"
  | "SHRUB_BUSH"
  | "FOREST_FERN"
  | "LUMINA_MUSHROOM"
  | "MOSSY_BOULDER"
  | "EXPOSED_ROOT"
  | "MOSS_CARPET"
  | "RUIN_VINE"
  | "FALLEN_LOG";

export type FoliageMaterialKey =
  | "bark_oak"
  | "bark_birch"
  | "bark_ancient"
  | "bark_dead"
  | "canopy_blossom"
  | "canopy_cypress"
  | "canopy_oak"
  | "canopy_lumina_teal"
  | "canopy_lumina_violet"
  | "grass_blade"
  | "wildflower"
  | "shrub_leaf"
  | "fern_frond"
  | "mushroom_glow"
  | "mossy_rock"
  | "moss_mat"
  | "vine_leaf";

export type FoliageLODLevel = 0 | 1 | 2;
export type FoliageDebugMode = "off" | "lod";

export interface FoliagePlacement {
  readonly species: FoliageSpeciesId;
  readonly biome: FoliageBiomeId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly colorR: number;
  readonly colorG: number;
  readonly colorB: number;
}

export interface FoliageChunkData {
  readonly chunkId: string;
  readonly chunkX: number;
  readonly chunkZ: number;
  readonly centerX: number;
  readonly centerZ: number;
  readonly placements: readonly FoliagePlacement[];
}

export interface FoliageBiomeBudget {
  readonly biome: FoliageBiomeId;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly speciesCounts: Readonly<Partial<Record<FoliageSpeciesId, number>>>;
}

export interface FoliageDefinition {
  readonly id: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly seed: number;
  readonly chunkSize: number;
  readonly lodDistances: {
    readonly lod0: number;
    readonly lod1: number;
    readonly clutterCull: number;
    readonly treeCull: number;
  };
  readonly biomes: readonly FoliageBiomeBudget[];
  readonly heroNodes: readonly SharedFoliageHeroNode[];
  readonly colliders: readonly SharedCylinderCollider[];
}

export interface FoliageStats {
  readonly foliageId: string;
  readonly seed: number;
  readonly chunkCount: number;
  readonly totalInstances: number;
  readonly masterMeshCount: number;
  readonly materialCount: number;
  readonly textureCount: number;
  readonly colliderCount: number;
  readonly debugMode: FoliageDebugMode;
  readonly activeLodCounts: { readonly lod0: number; readonly lod1: number; readonly culled: number };
  readonly instancesByBiome: Readonly<Record<FoliageBiomeId, number>>;
  readonly speciesCount: number;
}
