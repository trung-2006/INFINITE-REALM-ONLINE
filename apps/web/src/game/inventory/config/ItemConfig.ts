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
  {
    id: "item_ancient_guardian_core",
    name: "Ancient Guardian Core",
    description:
      "Lõi năng lượng cổ đại tỏa sáng từ Ancient Ruin Guardian. Vật phẩm quý hiếm của hầm ngục Tầng 1.",
    type: "MATERIAL",
    rarity: "RARE",
    icon: "💠",
    stackable: true,
    maxStack: 20,
    sellValue: 65,
  },
  {
    id: "item_ancient_fragment",
    name: "Ancient Fragment",
    description: "Mảnh đá khắc cổ ngữ thu được tại Aethelgard Ancient Ruins.",
    type: "MATERIAL",
    rarity: "UNCOMMON",
    icon: "🪨",
    stackable: true,
    maxStack: 99,
    sellValue: 18,
  },
  {
    id: "item_guardian_armor_fragment",
    name: "Guardian Armor Fragment",
    description:
      "Mảnh giáp cổ cực bền của Người Gác Đền. Nguyên liệu hiếm dùng để chế tác trang bị về sau.",
    type: "MATERIAL",
    rarity: "RARE",
    icon: "🛡️",
    stackable: true,
    maxStack: 20,
    sellValue: 45,
  },
  {
    id: "item_aethelgard_timber",
    name: "Aethelgard Timber",
    description: "Gỗ sồi rắn chắc thu thập từ Emerald Outskirts & Lumina Forest.",
    type: "MATERIAL",
    rarity: "COMMON",
    icon: "🪵",
    stackable: true,
    maxStack: 99,
    sellValue: 4,
  },
  {
    id: "item_silver_ore",
    name: "Silverbrook Ore",
    description: "Quặng bạc thô khai thác dọc thung lũng Silverbrook và Phế Tích Cổ.",
    type: "MATERIAL",
    rarity: "UNCOMMON",
    icon: "⛏️",
    stackable: true,
    maxStack: 99,
    sellValue: 9,
  },
  {
    id: "item_lumina_herb",
    name: "Lumina Glow Herb",
    description: "Thảo dược phát sáng quý hiếm chỉ mọc trong Rừng Lumina.",
    type: "MATERIAL",
    rarity: "UNCOMMON",
    icon: "🌿",
    stackable: true,
    maxStack: 99,
    sellValue: 11,
  },
  {
    id: "item_runestone_shard",
    name: "Ancient Runestone Shard",
    description: "Mảnh cổ ngữ phát quang thu thập từ các di tích cổ đại trên Tầng 1.",
    type: "MATERIAL",
    rarity: "RARE",
    icon: "💎",
    stackable: true,
    maxStack: 99,
    sellValue: 16,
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
  dungeon_wolf: {
    enemyPreset: "dungeon_wolf",
    entries: [
      {
        itemId: "item_wolf_fang",
        dropChance: 0.45,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        itemId: "item_ancient_fragment",
        dropChance: 0.3,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  skeleton_guard: {
    enemyPreset: "skeleton_guard",
    entries: [
      {
        itemId: "item_ancient_fragment",
        dropChance: 0.35,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  ancient_guardian_elite: {
    enemyPreset: "ancient_guardian_elite",
    entries: [
      {
        itemId: "item_ancient_fragment",
        dropChance: 0.85,
        minQuantity: 1,
        maxQuantity: 2,
      },
    ],
  },
  ancient_ruin_guardian_boss: {
    enemyPreset: "ancient_ruin_guardian_boss",
    entries: [
      {
        itemId: "item_ancient_fragment",
        dropChance: 1.0,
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
