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

export const ITEM_CONFIGS: readonly ItemDefinition[] = [
  {
    id: "item_minor_health_potion",
    name: "Minor Health Potion",
    description: "Bình dược thảo đỏ tinh chế tại Aethelgard. Hồi ngay 50 HP khi sử dụng.",
    type: "CONSUMABLE",
    rarity: "COMMON",
    icon: "🧪",
    stackable: true,
    maxStack: 20,
    sellValue: 5,
    useEffect: {
      kind: "HEAL_HP",
      amount: 50,
    },
  },
  {
    id: "item_minor_mana_potion",
    name: "Minor Mana Potion",
    description: "Tinh chất Aether lam trong suốt. Hồi ngay 40 MP cho kỹ năng chiến đấu.",
    type: "CONSUMABLE",
    rarity: "COMMON",
    icon: "💧",
    stackable: true,
    maxStack: 20,
    sellValue: 5,
    useEffect: {
      kind: "HEAL_MP",
      amount: 40,
    },
  },
  {
    id: "item_wolf_fang",
    name: "Wolf Fang",
    description: "Nanh sắc của Forest Wolf tại Emerald Outskirts. Nguyên liệu cơ bản.",
    type: "MATERIAL",
    rarity: "COMMON",
    icon: "🦴",
    stackable: true,
    maxStack: 99,
    sellValue: 3,
  },
  {
    id: "item_wolf_pelt",
    name: "Wolf Pelt",
    description: "Bộ lông dày óng ánh của Forest Wolf. Nguyên liệu ít gặp có giá trị cao hơn.",
    type: "MATERIAL",
    rarity: "UNCOMMON",
    icon: "🐾",
    stackable: true,
    maxStack: 99,
    sellValue: 8,
  },
];

/**
 * Decoupled Enemy Loot Tables keyed by enemy visual preset (kept outside EnemyEntity).
 * Forest Wolf:
 * - Wolf Fang: 60% drop chance, quantity 1–2
 * - Wolf Pelt: 25% drop chance, quantity 1
 */
export const LOOT_TABLE_BY_ENEMY_PRESET: Readonly<Record<string, LootTableConfig>> = {
  forest_wolf: {
    enemyPreset: "forest_wolf",
    entries: [
      {
        itemId: "item_wolf_fang",
        dropChance: 0.6,
        minQuantity: 1,
        maxQuantity: 2,
      },
      {
        itemId: "item_wolf_pelt",
        dropChance: 0.25,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
};

/**
 * Starter adventurer consumables granted on new session start (shop is out of scope in Task 010).
 */
export const STARTER_CONSUMABLES: readonly { readonly itemId: string; readonly quantity: number }[] =
  [
    { itemId: "item_minor_health_potion", quantity: 3 },
    { itemId: "item_minor_mana_potion", quantity: 3 },
  ];
