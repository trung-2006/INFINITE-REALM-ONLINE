import { DEFAULT_PROGRESSION_CONFIG } from "./config/ProgressionConfig";
import type {
  CharacterAttributeValues,
  DerivedStats,
  ProgressionConfig,
} from "./types/Progression.types";

/**
 * Pure calculator deriving combat & health stats directly from base attributes.
 * Never duplicates state so derived stats are always strictly consistent with STR/VIT/AGI/DEX.
 */
export function calculateDerivedStats(
  attributes: CharacterAttributeValues,
  config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG,
): DerivedStats {
  const maxHp = Math.max(1, Math.round(config.baseMaxHp + attributes.vit * config.hpPerVit));
  const attackDamage = Math.max(
    1,
    Math.round(config.baseAttackDamage + attributes.str * config.damagePerStr),
  );
  const rawCooldown = config.baseAttackCooldown - attributes.agi * config.cooldownReductionPerAgi;
  const attackCooldown = Math.max(config.minAttackCooldown, +rawCooldown.toFixed(4));
  const rawCritChance = attributes.dex * config.critChancePerDex;
  const critChance = Math.min(config.maxCritChance, Math.max(0, +rawCritChance.toFixed(4)));

  return {
    maxHp,
    attackDamage,
    attackCooldown,
    critChance,
    critMultiplier: config.critMultiplier,
  };
}
