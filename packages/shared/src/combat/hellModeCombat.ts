/**
 * TASK 020-E-HF1 — Hell Mode Combat, Level Gap & Slow Progression Math
 *
 * Single source of truth shared across API, Realtime Simulation, and Verification Suites.
 * All constants are configurable via HELL_MODE_CONFIG (never hardcoded per enemy).
 */

export type EnemyTier =
  | "NORMAL"
  | "ELITE"
  | "MINI_BOSS"
  | "DUNGEON_BOSS"
  | "FLOOR_BOSS";

export type EnemyAIArchetype =
  | "PACK_HUNTER"
  | "SENTINEL"
  | "STALKER"
  | "GUARDIAN"
  | "FLOOR_BOSS";

export interface HellModeCombatConfig {
  readonly slowProgression: {
    readonly expBase: number;
    readonly expExponent: number;
    readonly maxLevel: number;
    readonly tierExpMultiplier: Readonly<Record<EnemyTier, number>>;
    readonly lowLevelFarmPenalty: {
      readonly gap0Mult: number;
      readonly gap1Mult: number;
      readonly gap2Mult: number;
      readonly gap3Mult: number;
      readonly gap5Mult: number;
      readonly gap10Mult: number;
      readonly higherMobBonusPerLevel: number;
      readonly maxHigherMobBonus: number;
    };
  };
  readonly levelGapCombat: {
    readonly underdogOutMultPerLevel: number;
    readonly underdogMinOutMult: number;
    readonly underdogInMultPerLevel: number;
    readonly underdogMaxInMult: number;
    readonly overlevelOutMultPerLevel: number;
    readonly overlevelMaxOutMult: number;
    readonly overlevelInMultPerLevel: number;
    readonly overlevelMinInMult: number;
  };
}

export const HELL_MODE_CONFIG: HellModeCombatConfig = {
  slowProgression: {
    expBase: 100,
    expExponent: 1.55,
    maxLevel: 100,
    tierExpMultiplier: {
      NORMAL: 1.0,
      ELITE: 2.8,
      MINI_BOSS: 6.0,
      DUNGEON_BOSS: 12.0,
      FLOOR_BOSS: 25.0,
    },
    lowLevelFarmPenalty: {
      gap0Mult: 1.0,
      gap1Mult: 0.8,
      gap2Mult: 0.55,
      gap3Mult: 0.3,
      gap5Mult: 0.1,
      gap10Mult: 0.02,
      higherMobBonusPerLevel: 0.08,
      maxHigherMobBonus: 1.32,
    },
  },
  levelGapCombat: {
    underdogOutMultPerLevel: 0.12,
    underdogMinOutMult: 0.15,
    underdogInMultPerLevel: 0.16,
    underdogMaxInMult: 2.6,
    overlevelOutMultPerLevel: 0.06,
    overlevelMaxOutMult: 1.45,
    overlevelInMultPerLevel: 0.05,
    overlevelMinInMult: 0.55,
  },
};

/**
 * Non-linear slow progression EXP curve:
 * Lv1->2 = 100, Lv2->3 = 292, Lv3->4 = 549, Lv5->6 = 1210, Lv10->11 = 3548.
 */
export function computeExpRequiredForLevel(
  level: number,
  cfg: HellModeCombatConfig = HELL_MODE_CONFIG,
): number {
  const lv = Math.max(1, Math.min(cfg.slowProgression.maxLevel, Math.floor(level)));
  if (lv === 1) return cfg.slowProgression.expBase;
  return Math.floor(cfg.slowProgression.expBase * Math.pow(lv, cfg.slowProgression.expExponent));
}

/**
 * Computes Hell Mode EXP reward factoring in enemy tier and level gap anti-farm penalty.
 */
export function computeHellModeExpReward(
  baseExp: number,
  tier: EnemyTier,
  playerLevel: number,
  enemyLevel: number,
  cfg: HellModeCombatConfig = HELL_MODE_CONFIG,
): number {
  const safeBase = Math.max(0, baseExp);
  if (safeBase === 0) return 0;

  const tierMult = cfg.slowProgression.tierExpMultiplier[tier] ?? 1.0;
  const gap = Math.floor(playerLevel) - Math.floor(enemyLevel);
  const p = cfg.slowProgression.lowLevelFarmPenalty;

  let gapMult = p.gap0Mult;
  if (gap < 0) {
    gapMult = Math.min(p.maxHigherMobBonus, 1 + Math.abs(gap) * p.higherMobBonusPerLevel);
  } else if (gap === 1) {
    gapMult = p.gap1Mult;
  } else if (gap === 2) {
    gapMult = p.gap2Mult;
  } else if (gap === 3) {
    gapMult = p.gap3Mult;
  } else if (gap === 4) {
    gapMult = (p.gap3Mult + p.gap5Mult) / 2;
  } else if (gap >= 5 && gap < 10) {
    const t = (gap - 5) / 5;
    gapMult = p.gap5Mult + (p.gap10Mult - p.gap5Mult) * t;
  } else if (gap >= 10) {
    gapMult = p.gap10Mult;
  }

  return Math.max(1, Math.floor(safeBase * tierMult * gapMult));
}

export interface LevelGapCombatModifier {
  readonly levelDiff: number;
  readonly outgoingDamageMult: number;
  readonly incomingDamageMult: number;
}

/**
 * Computes combat damage modifiers based on attackerLevel vs targetLevel.
 * - Fighting higher-level targets (`levelDiff < 0`) reduces outgoing damage and increases incoming damage.
 * - Noticeable at 1-2 levels, severe at 3-5+, extreme at 10+.
 */
export function computeLevelGapCombatModifier(
  attackerLevel: number,
  targetLevel: number,
  cfg: HellModeCombatConfig = HELL_MODE_CONFIG,
): LevelGapCombatModifier {
  const diff = Math.floor(attackerLevel) - Math.floor(targetLevel);
  const c = cfg.levelGapCombat;

  if (diff === 0) {
    return { levelDiff: 0, outgoingDamageMult: 1, incomingDamageMult: 1 };
  }
  if (diff < 0) {
    const abs = Math.abs(diff);
    const outgoingDamageMult = Number(
      Math.max(c.underdogMinOutMult, 1 - abs * c.underdogOutMultPerLevel).toFixed(4),
    );
    const incomingDamageMult = Number(
      Math.min(c.underdogMaxInMult, 1 + abs * c.underdogInMultPerLevel).toFixed(4),
    );
    return { levelDiff: diff, outgoingDamageMult, incomingDamageMult };
  }
  const outgoingDamageMult = Number(
    Math.min(c.overlevelMaxOutMult, 1 + diff * c.overlevelOutMultPerLevel).toFixed(4),
  );
  const incomingDamageMult = Number(
    Math.max(c.overlevelMinInMult, 1 - diff * c.overlevelInMultPerLevel).toFixed(4),
  );
  return { levelDiff: diff, outgoingDamageMult, incomingDamageMult };
}
