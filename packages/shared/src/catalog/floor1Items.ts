import type { EquipmentSlotDTO } from "../types.js";

export type SharedItemType = "CONSUMABLE" | "MATERIAL" | "EQUIPMENT" | "QUEST";
export type SharedItemRarity = "COMMON" | "UNCOMMON" | "RARE" | "EPIC" | "LEGENDARY";

export interface SharedItemUseEffect {
  readonly kind: "HEAL_HP" | "HEAL_MP";
  readonly amount: number;
}

export interface SharedEquipmentVisualSpec {
  readonly preset:
    | "apprentice_sword"
    | "novice_helmet"
    | "novice_armor"
    | "leather_gloves"
    | "traveler_boots"
    | "wolf_fang_necklace";
  readonly primaryColor: readonly [number, number, number];
  readonly accentColor: readonly [number, number, number];
}

export interface SharedEquipmentSpec {
  readonly slot: EquipmentSlotDTO;
  readonly requiredLevel: number;
  readonly str: number;
  readonly vit: number;
  readonly agi: number;
  readonly dex: number;
  readonly attackBonus: number;
  readonly defenseBonus: number;
  readonly hpBonus: number;
  readonly critBonus: number;
  readonly visual: SharedEquipmentVisualSpec;
}

export interface SharedItemCatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly type: SharedItemType;
  readonly rarity: SharedItemRarity;
  readonly icon: string;
  readonly stackable: boolean;
  readonly maxStack: number;
  readonly sellValue: number;
  readonly useEffect?: SharedItemUseEffect;
  readonly equipment?: SharedEquipmentSpec;
}

/**
 * Single Source of Truth for all Floor 1 Items & Equipment (Task 020-B).
 * Consolidates apps/web ItemConfig + EquipmentConfig, apps/api SERVER_ITEM_CATALOG,
 * and apps/realtime SIM_ITEM_STACK_RULES + SIM_EQUIPMENT_BONUSES.
 * Preserves 100% of existing item IDs and stats for zero character data loss.
 */
export const FLOOR_01_SHARED_ITEMS: readonly SharedItemCatalogEntry[] = [
  // ======================== CONSUMABLES ========================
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
    useEffect: { kind: "HEAL_HP", amount: 50 },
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
    useEffect: { kind: "HEAL_MP", amount: 40 },
  },

  // ======================== MATERIALS ========================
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

  // ======================== EQUIPMENT ========================
  {
    id: "equip_apprentice_sword",
    name: "Apprentice Sword",
    description: "Thanh kiếm thép tập sự rèn tại Aethelgard. Tăng lực đánh và sức mạnh cơ bản.",
    type: "EQUIPMENT",
    rarity: "COMMON",
    icon: "⚔️",
    stackable: false,
    maxStack: 1,
    sellValue: 15,
    equipment: {
      slot: "WEAPON",
      requiredLevel: 1,
      str: 3,
      vit: 0,
      agi: 0,
      dex: 0,
      attackBonus: 5,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
      visual: {
        preset: "apprentice_sword",
        primaryColor: [0.84, 0.9, 0.98],
        accentColor: [0.95, 0.78, 0.28],
      },
    },
  },
  {
    id: "equip_novice_helmet",
    name: "Novice Helmet",
    description: "Mũ giáp nhẹ của lính gác tân thủ. Bảo vệ vùng đầu và tăng sinh lực tối đa.",
    type: "EQUIPMENT",
    rarity: "COMMON",
    icon: "🪖",
    stackable: false,
    maxStack: 1,
    sellValue: 12,
    equipment: {
      slot: "HELMET",
      requiredLevel: 1,
      str: 0,
      vit: 2,
      agi: 0,
      dex: 0,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 10,
      critBonus: 0,
      visual: {
        preset: "novice_helmet",
        primaryColor: [0.68, 0.76, 0.88],
        accentColor: [0.92, 0.74, 0.3],
      },
    },
  },
  {
    id: "equip_novice_armor",
    name: "Novice Armor",
    description: "Áo giáp ngực gia cố bằng tấm thép mỏng. Tăng thể lực và giảm sát thương nhận vào.",
    type: "EQUIPMENT",
    rarity: "COMMON",
    icon: "🛡️",
    stackable: false,
    maxStack: 1,
    sellValue: 18,
    equipment: {
      slot: "CHEST",
      requiredLevel: 1,
      str: 0,
      vit: 3,
      agi: 0,
      dex: 0,
      attackBonus: 0,
      defenseBonus: 5,
      hpBonus: 0,
      critBonus: 0,
      visual: {
        preset: "novice_armor",
        primaryColor: [0.36, 0.54, 0.84],
        accentColor: [0.94, 0.78, 0.34],
      },
    },
  },
  {
    id: "equip_leather_gloves",
    name: "Leather Gloves",
    description: "Găng tay da mềm giúp vung vũ khí linh hoạt hơn và giảm thời gian hồi đòn.",
    type: "EQUIPMENT",
    rarity: "COMMON",
    icon: "🧤",
    stackable: false,
    maxStack: 1,
    sellValue: 10,
    equipment: {
      slot: "GLOVES",
      requiredLevel: 1,
      str: 0,
      vit: 0,
      agi: 2,
      dex: 0,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
      visual: {
        preset: "leather_gloves",
        primaryColor: [0.58, 0.34, 0.18],
        accentColor: [0.88, 0.7, 0.36],
      },
    },
  },
  {
    id: "equip_traveler_boots",
    name: "Traveler Boots",
    description: "Đôi giày lữ hành viền ngọc lục bảo giúp bước chân nhẹ nhàng và chuẩn xác hơn.",
    type: "EQUIPMENT",
    rarity: "UNCOMMON",
    icon: "🥾",
    stackable: false,
    maxStack: 1,
    sellValue: 16,
    equipment: {
      slot: "BOOTS",
      requiredLevel: 1,
      str: 0,
      vit: 0,
      agi: 2,
      dex: 1,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
      visual: {
        preset: "traveler_boots",
        primaryColor: [0.22, 0.56, 0.4],
        accentColor: [0.46, 0.94, 0.64],
      },
    },
  },
  {
    id: "equip_wolf_fang_necklace",
    name: "Wolf Fang Necklace",
    description:
      "Vòng cổ chế tác từ nanh Forest Wolf. Đòi hỏi kinh nghiệm Level 2 để khống chế linh lực.",
    type: "EQUIPMENT",
    rarity: "UNCOMMON",
    icon: "📿",
    stackable: false,
    maxStack: 1,
    sellValue: 24,
    equipment: {
      slot: "ACCESSORY",
      requiredLevel: 2,
      str: 2,
      vit: 0,
      agi: 0,
      dex: 2,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
      visual: {
        preset: "wolf_fang_necklace",
        primaryColor: [0.95, 0.94, 0.86],
        accentColor: [0.28, 0.92, 0.58],
      },
    },
  },
];

export const SHARED_ITEM_BY_ID: Readonly<Record<string, SharedItemCatalogEntry>> =
  Object.fromEntries(FLOOR_01_SHARED_ITEMS.map((item) => [item.id, item]));

export const SHARED_NON_EQUIPMENT_ITEMS: readonly SharedItemCatalogEntry[] =
  FLOOR_01_SHARED_ITEMS.filter((item) => item.type !== "EQUIPMENT");

export const SHARED_EQUIPMENT_ITEMS: readonly (SharedItemCatalogEntry & {
  readonly equipment: SharedEquipmentSpec;
})[] = FLOOR_01_SHARED_ITEMS.filter(
  (item): item is SharedItemCatalogEntry & { readonly equipment: SharedEquipmentSpec } =>
    item.type === "EQUIPMENT" && item.equipment !== undefined,
);

export const SHARED_STARTER_INVENTORY_ITEMS: readonly {
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
}[] = [
  { slotIndex: 0, itemId: "item_minor_health_potion", quantity: 3 },
  { slotIndex: 1, itemId: "item_minor_mana_potion", quantity: 3 },
  { slotIndex: 2, itemId: "equip_apprentice_sword", quantity: 1 },
  { slotIndex: 3, itemId: "equip_novice_helmet", quantity: 1 },
  { slotIndex: 4, itemId: "equip_novice_armor", quantity: 1 },
  { slotIndex: 5, itemId: "equip_leather_gloves", quantity: 1 },
  { slotIndex: 6, itemId: "equip_traveler_boots", quantity: 1 },
  { slotIndex: 7, itemId: "equip_wolf_fang_necklace", quantity: 1 },
];

export const SHARED_STARTER_CONSUMABLES: readonly {
  readonly itemId: string;
  readonly quantity: number;
}[] = [
  { itemId: "item_minor_health_potion", quantity: 3 },
  { itemId: "item_minor_mana_potion", quantity: 3 },
];

export const SHARED_STARTER_EQUIPMENT_IDS: readonly string[] = [
  "equip_apprentice_sword",
  "equip_novice_helmet",
  "equip_novice_armor",
  "equip_leather_gloves",
  "equip_traveler_boots",
  "equip_wolf_fang_necklace",
];

export interface SharedInventorySlotSnapshot {
  readonly id: string;
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
}

export interface SharedInventoryPlacementPlan {
  readonly ok: boolean;
  readonly updates: readonly { readonly rowId: string; readonly nextQuantity: number }[];
  readonly creates: readonly {
    readonly slotIndex: number;
    readonly itemId: string;
    readonly quantity: number;
  }[];
  readonly overflowItemId?: string;
  readonly overflowQuantity?: number;
}

/**
 * Pure multi-item inventory capacity planner shared by API & Realtime (Task 019-I-HF / 020-B).
 * Validates stacking into partial stacks and empty slot allocation across ALL incoming items
 * BEFORE any PostgreSQL write so overflow NEVER causes silent item discard.
 */
export function planSharedMultiItemInventoryPlacement(
  capacity: number,
  existingItems: readonly SharedInventorySlotSnapshot[],
  incomingItems: readonly { readonly itemId: string; readonly quantity: number }[],
  itemCatalog: Readonly<
    Record<string, { readonly name: string; readonly stackable: boolean; readonly maxStack: number }>
  > = SHARED_ITEM_BY_ID,
): SharedInventoryPlacementPlan {
  const virtualRows = existingItems.map((row) => ({ ...row }));
  const occupiedSlots = new Set<number>(virtualRows.map((r) => r.slotIndex));
  const updatedByRowId = new Map<string, number>();
  const creates: { slotIndex: number; itemId: string; quantity: number }[] = [];

  for (const drop of incomingItems) {
    const spec = itemCatalog[drop.itemId];
    if (!spec || !Number.isInteger(drop.quantity) || drop.quantity <= 0) {
      return {
        ok: false,
        updates: [],
        creates: [],
        overflowItemId: drop.itemId,
        overflowQuantity: drop.quantity,
      };
    }

    let remaining = drop.quantity;

    if (spec.stackable) {
      for (const row of virtualRows) {
        if (remaining <= 0) break;
        if (row.itemId === drop.itemId && row.quantity < spec.maxStack) {
          const add = Math.min(remaining, spec.maxStack - row.quantity);
          row.quantity += add;
          if (row.id) {
            updatedByRowId.set(row.id, row.quantity);
          } else {
            const pendingCreate = creates.find((c) => c.slotIndex === row.slotIndex);
            if (pendingCreate) pendingCreate.quantity = row.quantity;
          }
          remaining -= add;
        }
      }
    }

    for (let slot = 0; slot < capacity && remaining > 0; slot++) {
      if (occupiedSlots.has(slot)) continue;
      const add = spec.stackable ? Math.min(remaining, spec.maxStack) : 1;
      occupiedSlots.add(slot);
      creates.push({ slotIndex: slot, itemId: drop.itemId, quantity: add });
      virtualRows.push({ id: "", slotIndex: slot, itemId: drop.itemId, quantity: add });
      remaining -= add;
    }

    if (remaining > 0) {
      return {
        ok: false,
        updates: [],
        creates: [],
        overflowItemId: drop.itemId,
        overflowQuantity: remaining,
      };
    }
  }

  const updates = [...updatedByRowId.entries()].map(([rowId, nextQuantity]) => ({
    rowId,
    nextQuantity,
  }));
  return { ok: true, updates, creates };
}
