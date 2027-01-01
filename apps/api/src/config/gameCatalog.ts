import {
  FLOOR_01_SHARED_ENEMY_EXP,
  FLOOR_01_SHARED_ENEMY_LOOT_TABLES,
  FLOOR_01_SHARED_QUESTS,
  rollSharedEnemyLoot,
  SHARED_ITEM_BY_ID,
  SHARED_NPC_LOOKUP_WITH_ALIASES,
  SHARED_STARTER_INVENTORY_ITEMS,
  type ComputedFinalStatsDTO,
  type EquipmentSlotDTO,
  type PersistedBaseStatsDTO,
  type SharedQuestObjectiveType,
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

/**
 * Re-exported from `@infinite-realm/shared` Single Source of Truth (Task 020-B).
 */
export const SERVER_ITEM_CATALOG: Readonly<Record<string, ServerItemSpec>> = Object.fromEntries(
  Object.values(SHARED_ITEM_BY_ID).map((item) => [
    item.id,
    {
      id: item.id,
      name: item.name,
      type: item.type,
      stackable: item.stackable,
      maxStack: item.maxStack,
      ...(item.useEffect ? { useEffect: { ...item.useEffect } } : {}),
      ...(item.equipment
        ? {
            equipment: {
              slot: item.equipment.slot,
              requiredLevel: item.equipment.requiredLevel,
              str: item.equipment.str,
              vit: item.equipment.vit,
              agi: item.equipment.agi,
              dex: item.equipment.dex,
              attackBonus: item.equipment.attackBonus,
              defenseBonus: item.equipment.defenseBonus,
              hpBonus: item.equipment.hpBonus,
              critBonus: item.equipment.critBonus,
            },
          }
        : {}),
    },
  ]),
);

export const STARTER_INVENTORY_ITEMS = SHARED_STARTER_INVENTORY_ITEMS;

export type ServerQuestObjectiveType = SharedQuestObjectiveType;

export interface ServerQuestSpec {
  readonly id: string;
  readonly floorId: string;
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

/**
 * Re-exported from `@infinite-realm/shared` Single Source of Truth (Task 020-B).
 */
export const SERVER_QUEST_CATALOG: readonly ServerQuestSpec[] = FLOOR_01_SHARED_QUESTS.map(
  (q) => ({
    id: q.id,
    floorId: q.floorId,
    prerequisiteQuestIds: [...q.prerequisiteQuestIds],
    objectives: q.objectives.map((o) => ({
      id: o.id,
      type: o.type,
      targetId: o.targetId,
      requiredCount: o.requiredCount,
    })),
    rewards: {
      exp: q.rewards.exp,
      gold: q.rewards.gold,
      items: q.rewards.items.map((it) => ({ ...it })),
    },
  }),
);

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

export const SERVER_ENEMY_EXP_BY_PRESET: Readonly<Record<string, number>> =
  FLOOR_01_SHARED_ENEMY_EXP;

export interface ServerLootTableEntry {
  readonly itemId: string;
  readonly dropChance: number;
  readonly minQuantity: number;
  readonly maxQuantity: number;
}

export const SERVER_ENEMY_LOOT_TABLE: Readonly<Record<string, readonly ServerLootTableEntry[]>> =
  Object.fromEntries(
    Object.entries(FLOOR_01_SHARED_ENEMY_LOOT_TABLES).map(([preset, table]) => [
      preset,
      table.entries,
    ]),
  );

export function rollServerLootForEnemy(
  enemyPreset: string,
  rng: () => number = Math.random,
): { readonly itemId: string; readonly quantity: number }[] {
  return rollSharedEnemyLoot(enemyPreset, rng);
}

/**
 * Unified NPC lookup supporting canonical IDs (`npc_aethelgard_guide_001`, `npc_blacksmith`,
 * `npc_scholar`) AND legacy aliases (`npc_blacksmith_001`, `npc_scholar_001`),
 * all mapping to the exact canonical ID and coordinates from `@infinite-realm/shared`.
 */
export const SERVER_NPC_CATALOG: Readonly<
  Record<
    string,
    {
      readonly id: string;
      readonly zoneId: string;
      readonly mapId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
    }
  >
> = Object.fromEntries(
  Object.entries(SHARED_NPC_LOOKUP_WITH_ALIASES).map(([lookupKey, npc]) => [
    lookupKey,
    {
      id: npc.id,
      zoneId: npc.zoneId,
      mapId: npc.mapId,
      x: npc.position.x,
      y: npc.position.y,
      z: npc.position.z,
    },
  ]),
);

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
