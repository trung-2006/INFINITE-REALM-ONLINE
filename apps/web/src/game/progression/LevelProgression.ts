import { calculateExpRequired, DEFAULT_PROGRESSION_CONFIG } from "./config/ProgressionConfig";
import type { ExpGainResult, ProgressionConfig } from "./types/Progression.types";

/**
 * Manages Character Level & EXP accumulation with multi-level-up and level cap support.
 * Formula: EXP_REQUIRED = 100 * LEVEL.
 */
export class LevelProgression {
  private readonly config: ProgressionConfig;
  private level: number;
  private exp: number;

  constructor(config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG) {
    this.config = config;
    this.level = config.initialLevel;
    this.exp = config.initialExp;
  }

  public getLevel(): number {
    return this.level;
  }

  public getExp(): number {
    return this.exp;
  }

  public getExpRequired(): number {
    return calculateExpRequired(this.level, this.config);
  }

  public getProgressRatio(): number {
    if (this.level >= this.config.maxLevel) {
      return 1;
    }
    return Math.max(0, Math.min(1, this.exp / Math.max(1, this.getExpRequired())));
  }

  public hydrate(level: number, exp: number): void {
    this.level = Math.max(1, Math.min(this.config.maxLevel, Math.floor(level)));
    this.exp = this.level >= this.config.maxLevel ? 0 : Math.max(0, Math.floor(exp));
  }

  public grantExp(amount: number): ExpGainResult {
    const safeAmount = Math.max(0, Math.floor(amount));
    const previousLevel = this.level;

    if (safeAmount <= 0 || this.level >= this.config.maxLevel) {
      if (this.level >= this.config.maxLevel) {
        this.exp = 0;
      }
      return {
        expGained: 0,
        levelsGained: 0,
        previousLevel,
        newLevel: this.level,
        attributePointsGained: 0,
        cappedAtMaxLevel: this.level >= this.config.maxLevel,
      };
    }

    this.exp += safeAmount;
    let levelsGained = 0;

    while (this.level < this.config.maxLevel) {
      const required = this.getExpRequired();
      if (this.exp < required) {
        break;
      }
      this.exp -= required;
      this.level += 1;
      levelsGained += 1;
    }

    const cappedAtMaxLevel = this.level >= this.config.maxLevel;
    if (cappedAtMaxLevel) {
      this.exp = 0;
    }

    return {
      expGained: safeAmount,
      levelsGained,
      previousLevel,
      newLevel: this.level,
      attributePointsGained: levelsGained * this.config.attributePointsPerLevel,
      cappedAtMaxLevel,
    };
  }
}
