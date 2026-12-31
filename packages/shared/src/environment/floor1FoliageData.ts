/**
 * TASK 019-G — Shared Single Source of Truth for Floor 1 Collidable Hero Foliage
 * (major tree trunks & mossy ancient boulders only).
 *
 * Grass, flowers, ferns, mushrooms, moss, vines, and small shrubs NEVER register colliders.
 * Every entry here is guaranteed clear of roads, doorways, spawns, portals, water, and NPCs,
 * and is registered identically by Client (FoliageColliderManager) and Server (ServerPhysicsWorld).
 */

import type { SharedCylinderCollider } from "../city/floor1CityPhysics.js";

export type SharedFoliageBiomeId =
  | "SANCTUARY_CAPITAL"
  | "EMERALD_OUTSKIRTS"
  | "LUMINA_MYSTIC_FOREST"
  | "ANCIENT_RUINS";

export interface SharedFoliageHeroNode {
  readonly id: string;
  readonly biome: SharedFoliageBiomeId;
  readonly kind:
    | "CITY_BLOSSOM_TREE"
    | "OUTSKIRTS_OAK_TREE"
    | "LUMINA_ELDER_TREE"
    | "RUINS_DEAD_TREE"
    | "MOSSY_BOULDER";
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly scale: number;
  readonly rotY: number;
  readonly maxY: number;
}

/**
 * 24 deterministic collidable hero trees & mossy boulders across all 4 Floor 1 biomes.
 * Strictly clear of all roads, doorways, spawns, NPCs, wolf meadow, pond, and Dungeon Gate.
 */
export const FLOOR_01_FOLIAGE_HERO_NODES: readonly SharedFoliageHeroNode[] = [
  // A. SANCTUARY CAPITAL — Outer Garden & Boulevard Ornamental Trees (6)
  { id: "foliage_city_blossom_01", biome: "SANCTUARY_CAPITAL", kind: "CITY_BLOSSOM_TREE", x: -24, z: -64, radius: 0.65, scale: 1.15, rotY: 0.4, maxY: 7.0 },
  { id: "foliage_city_blossom_02", biome: "SANCTUARY_CAPITAL", kind: "CITY_BLOSSOM_TREE", x: 24, z: -64, radius: 0.65, scale: 1.12, rotY: 1.7, maxY: 7.0 },
  { id: "foliage_city_blossom_03", biome: "SANCTUARY_CAPITAL", kind: "CITY_BLOSSOM_TREE", x: -24, z: -120, radius: 0.65, scale: 1.2, rotY: 2.5, maxY: 7.0 },
  { id: "foliage_city_blossom_04", biome: "SANCTUARY_CAPITAL", kind: "CITY_BLOSSOM_TREE", x: 24, z: -120, radius: 0.65, scale: 1.18, rotY: 3.8, maxY: 7.0 },
  { id: "foliage_city_blossom_05", biome: "SANCTUARY_CAPITAL", kind: "CITY_BLOSSOM_TREE", x: -242, z: -58, radius: 0.65, scale: 1.1, rotY: 5.1, maxY: 7.0 },
  { id: "foliage_city_blossom_06", biome: "SANCTUARY_CAPITAL", kind: "CITY_BLOSSOM_TREE", x: -102, z: -315, radius: 0.65, scale: 1.22, rotY: 0.9, maxY: 7.0 },

  // B. EMERALD OUTSKIRTS — Hero Oak Trees & Field Boulders (6, clear of road/pond/windmill/wolves)
  { id: "foliage_outskirts_oak_01", biome: "EMERALD_OUTSKIRTS", kind: "OUTSKIRTS_OAK_TREE", x: -28, z: 39, radius: 0.72, scale: 1.25, rotY: 0.6, maxY: 8.5 },
  { id: "foliage_outskirts_oak_02", biome: "EMERALD_OUTSKIRTS", kind: "OUTSKIRTS_OAK_TREE", x: 32, z: 40, radius: 0.72, scale: 1.2, rotY: 2.1, maxY: 8.5 },
  { id: "foliage_outskirts_oak_03", biome: "EMERALD_OUTSKIRTS", kind: "OUTSKIRTS_OAK_TREE", x: -31, z: 64, radius: 0.75, scale: 1.32, rotY: 3.4, maxY: 9.0 },
  { id: "foliage_outskirts_oak_04", biome: "EMERALD_OUTSKIRTS", kind: "OUTSKIRTS_OAK_TREE", x: 34, z: 62, radius: 0.72, scale: 1.28, rotY: 4.7, maxY: 9.0 },
  { id: "foliage_outskirts_rock_01", biome: "EMERALD_OUTSKIRTS", kind: "MOSSY_BOULDER", x: -14, z: 39, radius: 1.05, scale: 1.15, rotY: 1.2, maxY: 2.5 },
  { id: "foliage_outskirts_rock_02", biome: "EMERALD_OUTSKIRTS", kind: "MOSSY_BOULDER", x: 16, z: 65, radius: 1.1, scale: 1.2, rotY: 2.9, maxY: 2.5 },

  // C. LUMINA MYSTIC FOREST — Ancient Elder Trees & Mossy Boulders (6, clear of path & shrine)
  { id: "foliage_lumina_elder_01", biome: "LUMINA_MYSTIC_FOREST", kind: "LUMINA_ELDER_TREE", x: -18, z: 78, radius: 0.85, scale: 1.35, rotY: 0.3, maxY: 11.0 },
  { id: "foliage_lumina_elder_02", biome: "LUMINA_MYSTIC_FOREST", kind: "LUMINA_ELDER_TREE", x: -26, z: 94, radius: 0.85, scale: 1.4, rotY: 1.8, maxY: 11.5 },
  { id: "foliage_lumina_elder_03", biome: "LUMINA_MYSTIC_FOREST", kind: "LUMINA_ELDER_TREE", x: 16, z: 76, radius: 0.82, scale: 1.3, rotY: 3.1, maxY: 10.5 },
  { id: "foliage_lumina_elder_04", biome: "LUMINA_MYSTIC_FOREST", kind: "LUMINA_ELDER_TREE", x: 30, z: 98, radius: 0.85, scale: 1.38, rotY: 4.4, maxY: 11.0 },
  { id: "foliage_lumina_rock_01", biome: "LUMINA_MYSTIC_FOREST", kind: "MOSSY_BOULDER", x: -12, z: 89, radius: 1.1, scale: 1.2, rotY: 0.8, maxY: 2.6 },
  { id: "foliage_lumina_rock_02", biome: "LUMINA_MYSTIC_FOREST", kind: "MOSSY_BOULDER", x: 11, z: 100, radius: 1.05, scale: 1.15, rotY: 2.4, maxY: 2.6 },

  // D. ANCIENT RUINS — Gnarled Dead Trees & Ruin Stones (6, clear of Dungeon Gate courtyard)
  { id: "foliage_ruins_dead_01", biome: "ANCIENT_RUINS", kind: "RUINS_DEAD_TREE", x: -22, z: 112, radius: 0.72, scale: 1.25, rotY: 0.5, maxY: 8.0 },
  { id: "foliage_ruins_dead_02", biome: "ANCIENT_RUINS", kind: "RUINS_DEAD_TREE", x: 22, z: 112, radius: 0.72, scale: 1.28, rotY: 2.2, maxY: 8.0 },
  { id: "foliage_ruins_dead_03", biome: "ANCIENT_RUINS", kind: "RUINS_DEAD_TREE", x: -30, z: 120, radius: 0.75, scale: 1.3, rotY: 3.9, maxY: 8.5 },
  { id: "foliage_ruins_dead_04", biome: "ANCIENT_RUINS", kind: "RUINS_DEAD_TREE", x: 30, z: 120, radius: 0.75, scale: 1.32, rotY: 5.2, maxY: 8.5 },
  { id: "foliage_ruins_rock_01", biome: "ANCIENT_RUINS", kind: "MOSSY_BOULDER", x: -16, z: 116, radius: 1.15, scale: 1.25, rotY: 1.4, maxY: 2.8 },
  { id: "foliage_ruins_rock_02", biome: "ANCIENT_RUINS", kind: "MOSSY_BOULDER", x: 16, z: 116, radius: 1.15, scale: 1.25, rotY: 4.1, maxY: 2.8 },
];

export function getFloor1FoliageColliders(): readonly SharedCylinderCollider[] {
  return FLOOR_01_FOLIAGE_HERO_NODES.map((n) => ({
    id: n.id,
    x: n.x,
    z: n.z,
    radius: n.radius,
    maxY: n.maxY,
  }));
}
