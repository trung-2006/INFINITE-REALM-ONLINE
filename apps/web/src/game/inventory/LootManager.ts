import { LOOT_TABLE_BY_ENEMY_PRESET } from "./config/ItemConfig";
import { DEFAULT_ITEM_DATABASE, type ItemDatabase } from "./ItemDatabase";
import type { LootTableConfig, RolledLootItem } from "./types/Item.types";

export type RandomNumberGenerator = () => number;

/**
 * Deterministic Mulberry32 PRNG factory for reproducible loot probability tests.
 */
export function createSeededRng(seed: number): RandomNumberGenerator {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure data-driven Loot Table roller, completely decoupled from EnemyEntity.
 */
export class LootManager {
  private readonly lootTables: Readonly<Record<string, LootTableConfig>>;
  private readonly itemDb: ItemDatabase;
  private readonly defaultRng: RandomNumberGenerator;

  constructor(
    options: {
      readonly lootTables?: Readonly<Record<string, LootTableConfig>>;
      readonly itemDatabase?: ItemDatabase;
      readonly rng?: RandomNumberGenerator;
    } = {},
  ) {
    this.lootTables = options.lootTables ?? LOOT_TABLE_BY_ENEMY_PRESET;
    this.itemDb = options.itemDatabase ?? DEFAULT_ITEM_DATABASE;
    this.defaultRng = options.rng ?? Math.random;
  }

  public getLootTable(enemyPreset: string): LootTableConfig | null {
    return this.lootTables[enemyPreset] ?? null;
  }

  public rollLootForEnemy(
    enemyPreset: string,
    rngOverride?: RandomNumberGenerator,
  ): RolledLootItem[] {
    const table = this.getLootTable(enemyPreset);
    if (!table) {
      return [];
    }

    const rng = rngOverride ?? this.defaultRng;
    const dropped: RolledLootItem[] = [];

    for (const entry of table.entries) {
      if (!this.itemDb.hasItem(entry.itemId)) {
        continue;
      }

      const roll = rng();
      if (roll < entry.dropChance) {
        const minQ = Math.max(1, Math.floor(entry.minQuantity));
        const maxQ = Math.max(minQ, Math.floor(entry.maxQuantity));
        const span = maxQ - minQ + 1;
        const quantity = span === 1 ? minQ : minQ + Math.min(span - 1, Math.floor(rng() * span));
        dropped.push({ itemId: entry.itemId, quantity });
      }
    }

    return dropped;
  }
}
