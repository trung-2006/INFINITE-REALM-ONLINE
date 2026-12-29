import { DEFAULT_PROGRESSION_CONFIG } from "../progression/config/ProgressionConfig";
import type {
  CharacterAttributeValues,
  ProgressionConfig,
} from "../progression/types/Progression.types";
import { ZERO_EQUIPMENT_BONUS } from "./config/EquipmentConfig";
import {
  EQUIPMENT_SLOT_ORDER,
  type EquipmentDefinition,
  type EquipmentStatBonus,
  type EquipmentStatComparison,
  type EquippedSlotsMap,
  type FinalCharacterStats,
} from "./types/Equipment.types";

/**
 * Pure Equipment & Final Character Stats calculator.
 * Guarantees:
 * - Never mutates base character attributes (STR/VIT/AGI/DEX)
 * - Always sums equipped slots fresh from scratch -> impossible to double-count bonuses
 * - Enforces minAttackCooldown (0.25s) and maxCritChance (50%)
 */
export function calculateEquipmentBonus(equipped: EquippedSlotsMap): EquipmentStatBonus {
  let str = 0;
  let vit = 0;
  let agi = 0;
  let dex = 0;
  let attackBonus = 0;
  let defenseBonus = 0;
  let hpBonus = 0;
  let critBonus = 0;

  for (const slot of EQUIPMENT_SLOT_ORDER) {
    const item = equipped[slot];
    if (!item) {
      continue;
    }
    str += item.stats.str;
    vit += item.stats.vit;
    agi += item.stats.agi;
    dex += item.stats.dex;
    attackBonus += item.stats.attackBonus;
    defenseBonus += item.stats.defenseBonus;
    hpBonus += item.stats.hpBonus;
    critBonus += item.stats.critBonus;
  }

  return {
    str,
    vit,
    agi,
    dex,
    attackBonus,
    defenseBonus,
    hpBonus,
    critBonus: +critBonus.toFixed(4),
  };
}

export function calculateFinalCharacterStats(
  baseAttributes: CharacterAttributeValues,
  bonus: EquipmentStatBonus = ZERO_EQUIPMENT_BONUS,
  config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG,
): FinalCharacterStats {
  const finalAttributes: CharacterAttributeValues = {
    str: baseAttributes.str + bonus.str,
    vit: baseAttributes.vit + bonus.vit,
    agi: baseAttributes.agi + bonus.agi,
    dex: baseAttributes.dex + bonus.dex,
  };

  const maxHp = Math.max(
    1,
    Math.round(config.baseMaxHp + finalAttributes.vit * config.hpPerVit + bonus.hpBonus),
  );
  const attackDamage = Math.max(
    1,
    Math.round(
      config.baseAttackDamage + finalAttributes.str * config.damagePerStr + bonus.attackBonus,
    ),
  );
  const rawCooldown =
    config.baseAttackCooldown - finalAttributes.agi * config.cooldownReductionPerAgi;
  const attackCooldown = Math.max(config.minAttackCooldown, +rawCooldown.toFixed(4));
  const rawCritChance = finalAttributes.dex * config.critChancePerDex + bonus.critBonus;
  const critChance = Math.min(config.maxCritChance, Math.max(0, +rawCritChance.toFixed(4)));
  const defense = Math.max(0, Math.round(bonus.defenseBonus));

  return {
    baseAttributes: { ...baseAttributes },
    finalAttributes,
    maxHp,
    attackDamage,
    attackCooldown,
    critChance,
    critMultiplier: config.critMultiplier,
    defense,
  };
}

/**
 * Pure before/after comparison when previewing equipping `candidate` into its slot.
 */
export function compareEquipStats(
  baseAttributes: CharacterAttributeValues,
  currentEquipped: EquippedSlotsMap,
  candidate: EquipmentDefinition,
  config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG,
): EquipmentStatComparison {
  const beforeBonus = calculateEquipmentBonus(currentEquipped);
  const before = calculateFinalCharacterStats(baseAttributes, beforeBonus, config);

  const simulated: EquippedSlotsMap = {
    ...currentEquipped,
    [candidate.slot]: candidate,
  };
  const afterBonus = calculateEquipmentBonus(simulated);
  const after = calculateFinalCharacterStats(baseAttributes, afterBonus, config);

  return {
    before,
    after,
    delta: {
      str: after.finalAttributes.str - before.finalAttributes.str,
      vit: after.finalAttributes.vit - before.finalAttributes.vit,
      agi: after.finalAttributes.agi - before.finalAttributes.agi,
      dex: after.finalAttributes.dex - before.finalAttributes.dex,
      maxHp: after.maxHp - before.maxHp,
      attackDamage: after.attackDamage - before.attackDamage,
      attackCooldown: +(after.attackCooldown - before.attackCooldown).toFixed(4),
      critChance: +(after.critChance - before.critChance).toFixed(4),
      defense: after.defense - before.defense,
    },
  };
}
