import type { ProgressionConfig } from "../types/Progression.types";

/**
 * Central configuration for Character Stats & Progression (Task 008).
 *
 * Baseline verification at Level 1 (STR=10, VIT=10, AGI=10, DEX=10):
 * - EXP required for Level 2: 100 * 1 = 100 EXP (4 Forest Wolves @ 25 EXP)
 * - Attack Damage: 15 + 10 * 1 = 25 (+1 per STR)
 * - Max HP: 0 + 10 * 10 = 100 (+10 per VIT)
 * - Attack Cooldown: max(0.25, 0.60 - 10 * 0.005) = 0.55s (-0.005s per AGI, min 0.25s)
 * - Critical Chance: min(0.50, 10 * 0.005) = 5.0% (+0.5% per DEX, max 50%)
 * - Critical Multiplier: 2.0x
 */
export const DEFAULT_PROGRESSION_CONFIG: ProgressionConfig = {
  maxLevel: 100,
  initialLevel: 1,
  initialExp: 0,
  initialAttributePoints: 0,
  attributePointsPerLevel: 5,
  initialAttributes: {
    str: 10,
    vit: 10,
    agi: 10,
    dex: 10,
  },
  maxAttributeValue: 200,
  expBasePerLevel: 100,
  baseAttackDamage: 15,
  damagePerStr: 1,
  baseMaxHp: 0,
  hpPerVit: 10,
  baseAttackCooldown: 0.6,
  cooldownReductionPerAgi: 0.005,
  minAttackCooldown: 0.25,
  critChancePerDex: 0.005,
  maxCritChance: 0.5,
  critMultiplier: 2,
  healOnLevelUp: false,
};

export function calculateExpRequired(
  level: number,
  config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG,
): number {
  return config.expBasePerLevel * Math.max(1, Math.floor(level));
}
