import {
  FLOOR_01_SHARED_ENEMY_LOOT_TABLES,
  SHARED_NON_EQUIPMENT_ITEMS,
  SHARED_STARTER_CONSUMABLES,
} from "@infinite-realm/shared";
import type { ItemDefinition, ItemRarity, LootTableConfig } from "../types/Item.types";

export const INVENTORY_CAPACITY = 30;
export const LOOT_PICKUP_RADIUS = 2.6;
export const LOOT_DESPAWN_SECONDS = 60;

export const RARITY_COLORS: Readonly<Record<ItemRarity, string>> = {
  COMMON: "#cbd5e1",
  UNCOMMON: "#4ade80",
  RARE: "#38bdf8",
  EPIC: "#c084fc",
  LEGENDARY: "#fbbf24",
};

export const RARITY_LABELS: Readonly<Record<ItemRarity, string>> = {
  COMMON: "Phổ thông",
  UNCOMMON: "Ít gặp",
  RARE: "Hiếm",
  EPIC: "Sử thi",
  LEGENDARY: "Huyền thoại",
};

/**
 * Non-equipment Item catalog derived strictly from `@infinite-realm/shared` (Task 020-B).
 */
export const ITEM_CONFIGS: readonly ItemDefinition[] = SHARED_NON_EQUIPMENT_ITEMS.map((item) => ({
  id: item.id,
  name: item.name,
  description: item.description,
  type: item.type,
  rarity: item.rarity,
  icon: item.icon,
  stackable: item.stackable,
  maxStack: item.maxStack,
  sellValue: item.sellValue,
  ...(item.useEffect ? { useEffect: { ...item.useEffect } } : {}),
}));

/**
 * Decoupled Enemy Loot Tables derived strictly from `@infinite-realm/shared` (Task 020-B).
 * Server remains the authoritative roller in online mode.
 */
export const LOOT_TABLE_BY_ENEMY_PRESET: Readonly<Record<string, LootTableConfig>> =
  Object.fromEntries(
    Object.entries(FLOOR_01_SHARED_ENEMY_LOOT_TABLES).map(([preset, table]) => [
      preset,
      {
        enemyPreset: table.enemyPreset,
        entries: table.entries.map((entry) => ({ ...entry })),
      },
    ]),
  );

export const STARTER_CONSUMABLES: readonly { readonly itemId: string; readonly quantity: number }[] =
  SHARED_STARTER_CONSUMABLES;
