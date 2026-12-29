import { CharacterAttributes } from "./CharacterAttributes";
import { DEFAULT_PROGRESSION_CONFIG } from "./config/ProgressionConfig";
import { calculateDerivedStats } from "./DerivedStatsCalculator";
import { LevelProgression } from "./LevelProgression";
import type {
  AttributeAllocationResult,
  AttributeKey,
  DerivedStats,
  ExpGainResult,
  IProgressionPersistenceAdapter,
  ProgressionConfig,
  ProgressionSnapshot,
} from "./types/Progression.types";

export type ProgressionChangeListener = (snapshot: ProgressionSnapshot) => void;

/**
 * Central coordinator for character level, EXP, attributes, and dynamically derived stats.
 */
export class ProgressionManager {
  public readonly config: ProgressionConfig;
  private readonly levelProgression: LevelProgression;
  private readonly attributes: CharacterAttributes;
  private readonly persistence: IProgressionPersistenceAdapter;
  private readonly listeners = new Set<ProgressionChangeListener>();
  private totalKills = 0;
  private lastLevelUpTimestamp: number | null = null;

  constructor(
    config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG,
    persistence: IProgressionPersistenceAdapter = { mode: "in-memory-session" },
  ) {
    this.config = config;
    this.persistence = persistence;
    this.levelProgression = new LevelProgression(config);
    this.attributes = new CharacterAttributes(config);
  }

  public subscribe(listener: ProgressionChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getDerivedStats(): DerivedStats {
    return calculateDerivedStats(this.attributes.getValues(), this.config);
  }

  public grantExp(amount: number, fromKill = false): ExpGainResult {
    const result = this.levelProgression.grantExp(amount);
    if (fromKill) {
      this.totalKills += 1;
    }
    if (result.attributePointsGained > 0) {
      this.attributes.addAvailablePoints(result.attributePointsGained);
      this.lastLevelUpTimestamp = Date.now();
    }
    if (result.expGained > 0 || fromKill) {
      this.emitChange();
    }
    return result;
  }

  public allocateAttribute(key: AttributeKey, isPlayerDead = false): AttributeAllocationResult {
    const allocation = this.attributes.allocate(key, isPlayerDead);
    const derivedStats = this.getDerivedStats();

    if (allocation.ok) {
      this.emitChange();
    }

    return {
      allocated: allocation.ok,
      attribute: key,
      newValue: this.attributes.getValue(key),
      remainingPoints: this.attributes.getAvailablePoints(),
      derivedStats,
      reason: allocation.reason,
    };
  }

  public getSnapshot(): ProgressionSnapshot {
    const attrValues = this.attributes.getValues();
    const derivedStats = calculateDerivedStats(attrValues, this.config);

    return {
      level: this.levelProgression.getLevel(),
      maxLevel: this.config.maxLevel,
      exp: this.levelProgression.getExp(),
      expRequired: this.levelProgression.getExpRequired(),
      expProgressRatio: this.levelProgression.getProgressRatio(),
      attributePoints: this.attributes.getAvailablePoints(),
      attributes: attrValues,
      maxAttributeValue: this.config.maxAttributeValue,
      derivedStats,
      totalKills: this.totalKills,
      lastLevelUpTimestamp: this.lastLevelUpTimestamp,
    };
  }

  public dispose(): void {
    this.listeners.clear();
  }

  /**
   * Hydrates progression state directly from authoritative backend character data.
   */
  public hydrate(data: {
    readonly level: number;
    readonly exp: number;
    readonly attributePoints: number;
    readonly totalKills: number;
    readonly attributes: {
      readonly str: number;
      readonly vit: number;
      readonly agi: number;
      readonly dex: number;
    };
  }): void {
    this.levelProgression.hydrate(data.level, data.exp);
    this.attributes.hydrate(data.attributes, data.attributePoints);
    this.totalKills = Math.max(0, Math.floor(data.totalKills));
    this.lastLevelUpTimestamp = null;
    this.emitChange();
  }

  private emitChange(): void {
    const snapshot = this.getSnapshot();
    this.persistence.onProgressionChanged?.(snapshot);
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
