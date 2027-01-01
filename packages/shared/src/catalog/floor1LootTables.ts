export interface SharedLootDropEntry {
  readonly itemId: string;
  readonly dropChance: number;
  readonly minQuantity: number;
  readonly maxQuantity: number;
}

export interface SharedEnemyLootTable {
  readonly enemyPreset: string;
  readonly entries: readonly SharedLootDropEntry[];
}

/**
 * Single Source of Truth for Floor 1 Enemy Loot Tables & EXP Rewards (Task 020-B).
 * Consolidates apps/api SERVER_ENEMY_LOOT_TABLE, apps/realtime SIM_LOOT_TABLE,
 * and apps/web LOOT_TABLE_BY_ENEMY_PRESET.
 * Random loot rolling remains strictly server-authoritative in online gameplay.
 */
export const FLOOR_01_SHARED_ENEMY_LOOT_TABLES: Readonly<Record<string, SharedEnemyLootTable>> = {
  forest_wolf: {
    enemyPreset: "forest_wolf",
    entries: [
      { itemId: "item_wolf_fang", dropChance: 0.6, minQuantity: 1, maxQuantity: 2 },
      { itemId: "item_wolf_pelt", dropChance: 0.25, minQuantity: 1, maxQuantity: 1 },
    ],
  },
  dungeon_wolf: {
    enemyPreset: "dungeon_wolf",
    entries: [
      { itemId: "item_wolf_fang", dropChance: 0.5, minQuantity: 1, maxQuantity: 1 },
      { itemId: "item_ancient_fragment", dropChance: 0.35, minQuantity: 1, maxQuantity: 1 },
    ],
  },
  skeleton_guard: {
    enemyPreset: "skeleton_guard",
    entries: [{ itemId: "item_ancient_fragment", dropChance: 0.55, minQuantity: 1, maxQuantity: 2 }],
  },
  ancient_guardian_elite: {
    enemyPreset: "ancient_guardian_elite",
    entries: [
      { itemId: "item_ancient_fragment", dropChance: 0.8, minQuantity: 1, maxQuantity: 2 },
      { itemId: "item_guardian_armor_fragment", dropChance: 0.45, minQuantity: 1, maxQuantity: 1 },
    ],
  },
  ancient_ruin_guardian_boss: {
    enemyPreset: "ancient_ruin_guardian_boss",
    entries: [{ itemId: "item_ancient_guardian_core", dropChance: 1.0, minQuantity: 1, maxQuantity: 1 }],
  },
};

export const FLOOR_01_SHARED_ENEMY_EXP: Readonly<Record<string, number>> = {
  forest_wolf: 25,
  dungeon_wolf: 30,
  skeleton_guard: 35,
  ancient_guardian_elite: 65,
  ancient_ruin_guardian_boss: 150,
};

export function rollSharedEnemyLoot(
  enemyPreset: string,
  rng: () => number = Math.random,
): { readonly itemId: string; readonly quantity: number }[] {
  const table = FLOOR_01_SHARED_ENEMY_LOOT_TABLES[enemyPreset];
  if (!table) return [];
  const drops: { itemId: string; quantity: number }[] = [];
  for (const entry of table.entries) {
    if (rng() <= entry.dropChance) {
      const span = Math.max(0, entry.maxQuantity - entry.minQuantity);
      const quantity = entry.minQuantity + (span > 0 ? Math.floor(rng() * (span + 1)) : 0);
      if (quantity > 0) {
        drops.push({ itemId: entry.itemId, quantity });
      }
    }
  }
  return drops;
}
