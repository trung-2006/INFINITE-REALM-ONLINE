export type AttributeKey = "str" | "vit" | "agi" | "dex";

export interface CharacterAttributeValues {
  readonly str: number;
  readonly vit: number;
  readonly agi: number;
  readonly dex: number;
}

export interface DerivedStats {
  readonly maxHp: number;
  readonly attackDamage: number;
  readonly attackCooldown: number;
  /** Critical hit chance as a ratio in [0, 0.5] (0% to 50%). */
  readonly critChance: number;
  readonly critMultiplier: number;
}

export interface ProgressionConfig {
  readonly maxLevel: number;
  readonly initialLevel: number;
  readonly initialExp: number;
  readonly initialAttributePoints: number;
  readonly attributePointsPerLevel: number;
  readonly initialAttributes: CharacterAttributeValues;
  readonly maxAttributeValue: number;
  readonly expBasePerLevel: number;
  readonly baseAttackDamage: number;
  readonly damagePerStr: number;
  readonly baseMaxHp: number;
  readonly hpPerVit: number;
  readonly baseAttackCooldown: number;
  readonly cooldownReductionPerAgi: number;
  readonly minAttackCooldown: number;
  readonly critChancePerDex: number;
  readonly maxCritChance: number;
  readonly critMultiplier: number;
  readonly healOnLevelUp: boolean;
}

export interface ExpGainResult {
  readonly expGained: number;
  readonly levelsGained: number;
  readonly previousLevel: number;
  readonly newLevel: number;
  readonly attributePointsGained: number;
  readonly cappedAtMaxLevel: boolean;
}

export interface AttributeAllocationResult {
  readonly allocated: boolean;
  readonly attribute: AttributeKey;
  readonly newValue: number;
  readonly remainingPoints: number;
  readonly derivedStats: DerivedStats;
  readonly reason?: "NO_POINTS" | "MAX_REACHED" | "PLAYER_DEAD" | "OK";
}

export interface ProgressionSnapshot {
  readonly level: number;
  readonly maxLevel: number;
  readonly exp: number;
  readonly expRequired: number;
  readonly expProgressRatio: number;
  readonly attributePoints: number;
  readonly attributes: CharacterAttributeValues;
  readonly maxAttributeValue: number;
  readonly derivedStats: DerivedStats;
  readonly totalKills: number;
  readonly lastLevelUpTimestamp: number | null;
}

/**
 * Persistence seam prepared for future PostgreSQL + Prisma + server-authoritative progression.
 * Task 008 operates strictly in-session on the client without faking durable storage.
 */
export interface IProgressionPersistenceAdapter {
  readonly mode: "in-memory-session" | "server-authoritative";
  onProgressionChanged?(snapshot: ProgressionSnapshot): void;
}
