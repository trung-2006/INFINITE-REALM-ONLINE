import type {
  EquipmentDefinition,
  EquipmentSlotType,
  EquipmentStatBonus,
} from "../types/Equipment.types";

export const ZERO_EQUIPMENT_BONUS: EquipmentStatBonus = {
  str: 0,
  vit: 0,
  agi: 0,
  dex: 0,
  attackBonus: 0,
  defenseBonus: 0,
  hpBonus: 0,
  critBonus: 0,
};

export const EQUIPMENT_SLOT_LABELS: Readonly<Record<EquipmentSlotType, string>> = {
  WEAPON: "Vũ khí",
  HELMET: "Mũ giáp",
  CHEST: "Giáp thân",
  GLOVES: "Găng tay",
  BOOTS: "Giày",
  ACCESSORY: "Phụ kiện",
};

export const EQUIPMENT_SLOT_PLACEHOLDER_ICONS: Readonly<Record<EquipmentSlotType, string>> = {
  WEAPON: "⚔️",
  HELMET: "🪖",
  CHEST: "🛡️",
  GLOVES: "🧤",
  BOOTS: "🥾",
  ACCESSORY: "📿",
};

/**
 * Six prototype Equipment items defined in Task 011.
 * Balanced strictly as early Floor 1 starter gear.
 */
export const EQUIPMENT_CONFIGS: readonly EquipmentDefinition[] = [
  {
    id: "equip_apprentice_sword",
    name: "Apprentice Sword",
    description: "Thanh kiếm thép tập sự rèn tại Aethelgard. Tăng lực đánh và sức mạnh cơ bản.",
    slot: "WEAPON",
    rarity: "COMMON",
    requiredLevel: 1,
    stats: {
      str: 3,
      vit: 0,
      agi: 0,
      dex: 0,
      attackBonus: 5,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
    },
    icon: "⚔️",
    sellValue: 15,
    visual: {
      preset: "apprentice_sword",
      primaryColor: [0.84, 0.9, 0.98],
      accentColor: [0.95, 0.78, 0.28],
    },
  },
  {
    id: "equip_novice_helmet",
    name: "Novice Helmet",
    description: "Mũ giáp nhẹ của lính gác tân thủ. Bảo vệ vùng đầu và tăng sinh lực tối đa.",
    slot: "HELMET",
    rarity: "COMMON",
    requiredLevel: 1,
    stats: {
      str: 0,
      vit: 2,
      agi: 0,
      dex: 0,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 10,
      critBonus: 0,
    },
    icon: "🪖",
    sellValue: 12,
    visual: {
      preset: "novice_helmet",
      primaryColor: [0.68, 0.76, 0.88],
      accentColor: [0.92, 0.74, 0.3],
    },
  },
  {
    id: "equip_novice_armor",
    name: "Novice Armor",
    description: "Áo giáp ngực gia cố bằng tấm thép mỏng. Tăng thể lực và giảm sát thương nhận vào.",
    slot: "CHEST",
    rarity: "COMMON",
    requiredLevel: 1,
    stats: {
      str: 0,
      vit: 3,
      agi: 0,
      dex: 0,
      attackBonus: 0,
      defenseBonus: 5,
      hpBonus: 0,
      critBonus: 0,
    },
    icon: "🛡️",
    sellValue: 18,
    visual: {
      preset: "novice_armor",
      primaryColor: [0.36, 0.54, 0.84],
      accentColor: [0.94, 0.78, 0.34],
    },
  },
  {
    id: "equip_leather_gloves",
    name: "Leather Gloves",
    description: "Găng tay da mềm giúp vung vũ khí linh hoạt hơn và giảm thời gian hồi đòn.",
    slot: "GLOVES",
    rarity: "COMMON",
    requiredLevel: 1,
    stats: {
      str: 0,
      vit: 0,
      agi: 2,
      dex: 0,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
    },
    icon: "🧤",
    sellValue: 10,
    visual: {
      preset: "leather_gloves",
      primaryColor: [0.58, 0.34, 0.18],
      accentColor: [0.88, 0.7, 0.36],
    },
  },
  {
    id: "equip_traveler_boots",
    name: "Traveler Boots",
    description: "Đôi giày lữ hành viền ngọc lục bảo giúp bước chân nhẹ nhàng và chuẩn xác hơn.",
    slot: "BOOTS",
    rarity: "UNCOMMON",
    requiredLevel: 1,
    stats: {
      str: 0,
      vit: 0,
      agi: 2,
      dex: 1,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
    },
    icon: "🥾",
    sellValue: 16,
    visual: {
      preset: "traveler_boots",
      primaryColor: [0.22, 0.56, 0.4],
      accentColor: [0.46, 0.94, 0.64],
    },
  },
  {
    id: "equip_wolf_fang_necklace",
    name: "Wolf Fang Necklace",
    description: "Vòng cổ chế tác từ nanh Forest Wolf. Đòi hỏi kinh nghiệm Level 2 để khống chế linh lực.",
    slot: "ACCESSORY",
    rarity: "UNCOMMON",
    requiredLevel: 2,
    stats: {
      str: 2,
      vit: 0,
      agi: 0,
      dex: 2,
      attackBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      critBonus: 0,
    },
    icon: "📿",
    sellValue: 24,
    visual: {
      preset: "wolf_fang_necklace",
      primaryColor: [0.95, 0.94, 0.86],
      accentColor: [0.28, 0.92, 0.58],
    },
  },
];

/**
 * Starter prototype gear placed in the player's satchel on session start
 * so Equipment, stat comparison, level-lock (Lv.2 necklace) and 3D visual gear can be tested immediately
 * without Shop/Crafting (out of scope in Task 011).
 */
export const STARTER_EQUIPMENT_ITEMS: readonly string[] = [
  "equip_apprentice_sword",
  "equip_novice_helmet",
  "equip_novice_armor",
  "equip_leather_gloves",
  "equip_traveler_boots",
  "equip_wolf_fang_necklace",
];
