import type {
  ComputedFinalStatsDTO,
  EquipmentSlotDTO,
  PersistedBaseStatsDTO,
} from "@infinite-realm/shared";

export const PROGRESSION_RULES = {
  maxLevel: 100,
  initialLevel: 1,
  initialExp: 0,
  initialAttributePoints: 0,
  attributePointsPerLevel: 5,
  initialStats: { str: 10, vit: 10, agi: 10, dex: 10 },
  maxAttributeValue: 200,
  expBasePerLevel: 100,
  baseAttackDamage: 15,
  damagePerStr: 1,
  hpPerVit: 10,
  maxMp: 100,
  baseAttackCooldown: 0.6,
  cooldownReductionPerAgi: 0.005,
  minAttackCooldown: 0.25,
  critChancePerDex: 0.005,
  maxCritChance: 0.5,
  critMultiplier: 2,
  inventoryCapacity: 30,
} as const;

export const SKILL_UNLOCK_TABLE: readonly { readonly id: string; readonly unlockLevel: number }[] =
  [
    { id: "skill_crescent_slash", unlockLevel: 1 },
    { id: "skill_arcane_bolt", unlockLevel: 2 },
    { id: "skill_whirlwind", unlockLevel: 3 },
    { id: "skill_battle_focus", unlockLevel: 5 },
  ];

export function getUnlockedSkillsForLevel(level: number): string[] {
  return SKILL_UNLOCK_TABLE.filter((s) => level >= s.unlockLevel).map((s) => s.id);
}

export function calculateExpRequired(level: number): number {
  return PROGRESSION_RULES.expBasePerLevel * Math.max(1, Math.floor(level));
}

export function applyExpGain(
  currentLevel: number,
  currentExp: number,
  currentAttributePoints: number,
  expToAdd: number,
): {
  readonly level: number;
  readonly exp: number;
  readonly attributePoints: number;
  readonly levelsGained: number;
  readonly unlockedSkillIds: string[];
} {
  let level = Math.max(1, Math.min(PROGRESSION_RULES.maxLevel, currentLevel));
  let exp = Math.max(0, currentExp + Math.max(0, Math.floor(expToAdd)));
  let attributePoints = Math.max(0, currentAttributePoints);
  let levelsGained = 0;

  while (level < PROGRESSION_RULES.maxLevel) {
    const req = calculateExpRequired(level);
    if (exp < req) {
      break;
    }
    exp -= req;
    level += 1;
    levelsGained += 1;
    attributePoints += PROGRESSION_RULES.attributePointsPerLevel;
  }

  if (level >= PROGRESSION_RULES.maxLevel) {
    exp = 0;
  }

  return {
    level,
    exp,
    attributePoints,
    levelsGained,
    unlockedSkillIds: getUnlockedSkillsForLevel(level),
  };
}

export interface ServerItemSpec {
  readonly id: string;
  readonly name: string;
  readonly type: "CONSUMABLE" | "MATERIAL" | "EQUIPMENT" | "QUEST";
  readonly stackable: boolean;
  readonly maxStack: number;
  readonly useEffect?: { readonly kind: "HEAL_HP" | "HEAL_MP"; readonly amount: number };
  readonly equipment?: {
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
  };
}

export const SERVER_ITEM_CATALOG: Readonly<Record<string, ServerItemSpec>> = {
  item_minor_health_potion: {
    id: "item_minor_health_potion",
    name: "Minor Health Potion",
    type: "CONSUMABLE",
    stackable: true,
    maxStack: 20,
    useEffect: { kind: "HEAL_HP", amount: 50 },
  },
  item_minor_mana_potion: {
    id: "item_minor_mana_potion",
    name: "Minor Mana Potion",
    type: "CONSUMABLE",
    stackable: true,
    maxStack: 20,
    useEffect: { kind: "HEAL_MP", amount: 40 },
  },
  item_wolf_fang: {
    id: "item_wolf_fang",
    name: "Wolf Fang",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  item_wolf_pelt: {
    id: "item_wolf_pelt",
    name: "Wolf Pelt",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  item_ancient_guardian_core: {
    id: "item_ancient_guardian_core",
    name: "Ancient Guardian Core",
    type: "MATERIAL",
    stackable: true,
    maxStack: 20,
  },
  item_ancient_fragment: {
    id: "item_ancient_fragment",
    name: "Ancient Fragment",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  item_guardian_armor_fragment: {
    id: "item_guardian_armor_fragment",
    name: "Guardian Armor Fragment",
    type: "MATERIAL",
    stackable: true,
    maxStack: 20,
  },
  item_aethelgard_timber: {
    id: "item_aethelgard_timber",
    name: "Aethelgard Timber",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  item_silver_ore: {
    id: "item_silver_ore",
    name: "Silverbrook Ore",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  item_lumina_herb: {
    id: "item_lumina_herb",
    name: "Lumina Glow Herb",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  item_runestone_shard: {
    id: "item_runestone_shard",
    name: "Ancient Runestone Shard",
    type: "MATERIAL",
    stackable: true,
    maxStack: 99,
  },
  equip_apprentice_sword: {
    id: "equip_apprentice_sword",
    name: "Apprentice Sword",
    type: "EQUIPMENT",
    stackable: false,
    maxStack: 1,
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
    },
  },
  equip_novice_helmet: {
    id: "equip_novice_helmet",
    name: "Novice Helmet",
    type: "EQUIPMENT",
    stackable: false,
    maxStack: 1,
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
    },
  },
  equip_novice_armor: {
    id: "equip_novice_armor",
    name: "Novice Armor",
    type: "EQUIPMENT",
    stackable: false,
    maxStack: 1,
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
    },
  },
  equip_leather_gloves: {
    id: "equip_leather_gloves",
    name: "Leather Gloves",
    type: "EQUIPMENT",
    stackable: false,
    maxStack: 1,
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
    },
  },
  equip_traveler_boots: {
    id: "equip_traveler_boots",
    name: "Traveler Boots",
    type: "EQUIPMENT",
    stackable: false,
    maxStack: 1,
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
    },
  },
  equip_wolf_fang_necklace: {
    id: "equip_wolf_fang_necklace",
    name: "Wolf Fang Necklace",
    type: "EQUIPMENT",
    stackable: false,
    maxStack: 1,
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
    },
  },
};

export const STARTER_INVENTORY_ITEMS: readonly {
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

export type ServerQuestObjectiveType =
  | "TALK_TO_NPC"
  | "KILL_ENEMY"
  | "COLLECT_ITEM"
  | "COMPLETE_QUEST";

export interface ServerQuestSpec {
  readonly id: string;
  readonly prerequisiteQuestIds: readonly string[];
  readonly objectives: readonly {
    readonly id: string;
    readonly type: ServerQuestObjectiveType;
    readonly targetId: string;
    readonly requiredCount: number;
  }[];
  readonly rewards: {
    readonly exp: number;
    readonly gold: number;
    readonly items: readonly { readonly itemId: string; readonly quantity: number }[];
  };
}

export const SERVER_QUEST_CATALOG: readonly ServerQuestSpec[] = [
  {
    id: "quest_welcome_aethelgard",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_talk_aeliana",
        type: "TALK_TO_NPC",
        targetId: "npc_aethelgard_guide_001",
        requiredCount: 1,
      },
    ],
    rewards: { exp: 50, gold: 20, items: [] },
  },
  {
    id: "quest_first_hunt",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_kill_forest_wolf",
        type: "KILL_ENEMY",
        targetId: "forest_wolf",
        requiredCount: 3,
      },
    ],
    rewards: { exp: 100, gold: 40, items: [] },
  },
  {
    id: "quest_wolf_hunter",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_collect_wolf_fang",
        type: "COLLECT_ITEM",
        targetId: "item_wolf_fang",
        requiredCount: 3,
      },
    ],
    rewards: { exp: 150, gold: 60, items: [] },
  },
  {
    id: "quest_new_beginning",
    prerequisiteQuestIds: ["quest_welcome_aethelgard", "quest_first_hunt", "quest_wolf_hunter"],
    objectives: [
      { id: "obj_done_q1", type: "COMPLETE_QUEST", targetId: "quest_welcome_aethelgard", requiredCount: 1 },
      { id: "obj_done_q2", type: "COMPLETE_QUEST", targetId: "quest_first_hunt", requiredCount: 1 },
      { id: "obj_done_q3", type: "COMPLETE_QUEST", targetId: "quest_wolf_hunter", requiredCount: 1 },
      {
        id: "obj_report_aeliana",
        type: "TALK_TO_NPC",
        targetId: "npc_aethelgard_guide_001",
        requiredCount: 1,
      },
    ],
    rewards: {
      exp: 200,
      gold: 100,
      items: [{ itemId: "equip_wolf_fang_necklace", quantity: 1 }],
    },
  },
];

export const SERVER_QUEST_BY_ID: Readonly<Record<string, ServerQuestSpec>> = Object.fromEntries(
  SERVER_QUEST_CATALOG.map((q) => [q.id, q]),
);

export interface ServerDungeonWaveSpec {
  readonly waveNumber: number;
  readonly enemies: Readonly<Record<string, number>>;
}

export interface ServerDungeonSpec {
  readonly id: string;
  readonly totalWaves: number;
  readonly waves: readonly ServerDungeonWaveSpec[];
  readonly bossPreset: string;
  readonly rewards: {
    readonly exp: number;
    readonly gold: number;
    readonly items: readonly { readonly itemId: string; readonly quantity: number }[];
  };
}

export const SERVER_DUNGEON_CATALOG: Readonly<Record<string, ServerDungeonSpec>> = {
  dungeon_aethelgard_ancient_ruins: {
    id: "dungeon_aethelgard_ancient_ruins",
    totalWaves: 3,
    waves: [
      { waveNumber: 1, enemies: { dungeon_wolf: 3 } },
      { waveNumber: 2, enemies: { dungeon_wolf: 2, skeleton_guard: 2 } },
      { waveNumber: 3, enemies: { skeleton_guard: 2, ancient_guardian_elite: 1 } },
    ],
    bossPreset: "ancient_ruin_guardian_boss",
    rewards: {
      exp: 350,
      gold: 150,
      items: [
        { itemId: "item_ancient_guardian_core", quantity: 1 },
        { itemId: "item_ancient_fragment", quantity: 3 },
        { itemId: "item_guardian_armor_fragment", quantity: 1 },
      ],
    },
  },
};

export const SERVER_ENEMY_EXP_BY_PRESET: Readonly<Record<string, number>> = {
  forest_wolf: 25,
  dungeon_wolf: 30,
  skeleton_guard: 35,
  ancient_guardian_elite: 65,
  ancient_ruin_guardian_boss: 150,
};

export interface ServerLootTableEntry {
  readonly itemId: string;
  readonly dropChance: number;
  readonly minQuantity: number;
  readonly maxQuantity: number;
}

export const SERVER_ENEMY_LOOT_TABLE: Readonly<Record<string, readonly ServerLootTableEntry[]>> = {
  forest_wolf: [
    { itemId: "item_wolf_fang", dropChance: 0.6, minQuantity: 1, maxQuantity: 2 },
    { itemId: "item_wolf_pelt", dropChance: 0.25, minQuantity: 1, maxQuantity: 1 },
  ],
  dungeon_wolf: [
    { itemId: "item_wolf_fang", dropChance: 0.5, minQuantity: 1, maxQuantity: 1 },
    { itemId: "item_ancient_fragment", dropChance: 0.35, minQuantity: 1, maxQuantity: 1 },
  ],
  skeleton_guard: [
    { itemId: "item_ancient_fragment", dropChance: 0.55, minQuantity: 1, maxQuantity: 2 },
  ],
  ancient_guardian_elite: [
    { itemId: "item_ancient_fragment", dropChance: 0.8, minQuantity: 1, maxQuantity: 2 },
    { itemId: "item_guardian_armor_fragment", dropChance: 0.45, minQuantity: 1, maxQuantity: 1 },
  ],
  ancient_ruin_guardian_boss: [
    { itemId: "item_ancient_guardian_core", dropChance: 1.0, minQuantity: 1, maxQuantity: 1 },
  ],
};

export function rollServerLootForEnemy(
  enemyPreset: string,
  rng: () => number = Math.random,
): { readonly itemId: string; readonly quantity: number }[] {
  const entries = SERVER_ENEMY_LOOT_TABLE[enemyPreset];
  if (!entries) {
    return [];
  }
  const drops: { itemId: string; quantity: number }[] = [];
  for (const entry of entries) {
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

export const SERVER_NPC_CATALOG: Readonly<Record<string, { readonly id: string; readonly zoneId: string }>> = {
  npc_aethelgard_guide_001: { id: "npc_aethelgard_guide_001", zoneId: "STARTING_CITY" },
  npc_blacksmith_001: { id: "npc_blacksmith_001", zoneId: "STARTING_CITY" },
  npc_scholar_001: { id: "npc_scholar_001", zoneId: "STARTING_CITY" },
};

/**
 * Authoritative Final Stats computation:
 * Final Stats = Base Character Stats + Equipped Item Bonuses.
 * Always recomputed from persisted Base Stats & Equipment on load (never stored redundantly).
 */
export function computeFinalCharacterStats(
  baseStats: Pick<PersistedBaseStatsDTO, "str" | "vit" | "agi" | "dex">,
  equippedItemIds: readonly string[],
): ComputedFinalStatsDTO {
  let bonusStr = 0;
  let bonusVit = 0;
  let bonusAgi = 0;
  let bonusDex = 0;
  let attackBonus = 0;
  let defenseBonus = 0;
  let hpBonus = 0;
  let critBonus = 0;

  for (const itemId of equippedItemIds) {
    const spec = SERVER_ITEM_CATALOG[itemId];
    if (!spec?.equipment) {
      continue;
    }
    bonusStr += spec.equipment.str;
    bonusVit += spec.equipment.vit;
    bonusAgi += spec.equipment.agi;
    bonusDex += spec.equipment.dex;
    attackBonus += spec.equipment.attackBonus;
    defenseBonus += spec.equipment.defenseBonus;
    hpBonus += spec.equipment.hpBonus;
    critBonus += spec.equipment.critBonus;
  }

  const totalStr = baseStats.str + bonusStr;
  const totalVit = baseStats.vit + bonusVit;
  const totalAgi = baseStats.agi + bonusAgi;
  const totalDex = baseStats.dex + bonusDex;

  const maxHp = Math.max(1, totalVit * PROGRESSION_RULES.hpPerVit + hpBonus);
  const attackDamage =
    PROGRESSION_RULES.baseAttackDamage + totalStr * PROGRESSION_RULES.damagePerStr + attackBonus;
  const rawCd =
    PROGRESSION_RULES.baseAttackCooldown - totalAgi * PROGRESSION_RULES.cooldownReductionPerAgi;
  const attackCooldown = Number(
    Math.max(PROGRESSION_RULES.minAttackCooldown, rawCd).toFixed(4),
  );
  const critChance = Number(
    Math.min(
      PROGRESSION_RULES.maxCritChance,
      totalDex * PROGRESSION_RULES.critChancePerDex + critBonus,
    ).toFixed(4),
  );

  return {
    totalStr,
    totalVit,
    totalAgi,
    totalDex,
    maxHp,
    maxMp: PROGRESSION_RULES.maxMp,
    attackDamage,
    defense: Math.max(0, defenseBonus),
    attackCooldown,
    critChance,
    critMultiplier: PROGRESSION_RULES.critMultiplier,
  };
}
