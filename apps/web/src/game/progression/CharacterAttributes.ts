import { DEFAULT_PROGRESSION_CONFIG } from "./config/ProgressionConfig";
import type {
  AttributeKey,
  CharacterAttributeValues,
  ProgressionConfig,
} from "./types/Progression.types";

/**
 * Manages base attributes (STR, VIT, AGI, DEX) and unspent attribute points
 * with strict bounds validation.
 */
export class CharacterAttributes {
  private readonly config: ProgressionConfig;
  private values: { str: number; vit: number; agi: number; dex: number };
  private availablePoints: number;

  constructor(config: ProgressionConfig = DEFAULT_PROGRESSION_CONFIG) {
    this.config = config;
    this.values = { ...config.initialAttributes };
    this.availablePoints = config.initialAttributePoints;
  }

  public getValues(): CharacterAttributeValues {
    return { ...this.values };
  }

  public getValue(key: AttributeKey): number {
    return this.values[key];
  }

  public getAvailablePoints(): number {
    return this.availablePoints;
  }

  public addAvailablePoints(points: number): void {
    if (points > 0) {
      this.availablePoints += Math.floor(points);
    }
  }

  public hydrate(values: CharacterAttributeValues, availablePoints: number): void {
    const clampAttr = (v: number) => Math.max(1, Math.min(this.config.maxAttributeValue, Math.floor(v)));
    this.values = {
      str: clampAttr(values.str),
      vit: clampAttr(values.vit),
      agi: clampAttr(values.agi),
      dex: clampAttr(values.dex),
    };
    this.availablePoints = Math.max(0, Math.floor(availablePoints));
  }

  public allocate(
    key: AttributeKey,
    isBlocked = false,
  ): { readonly ok: boolean; readonly reason: "OK" | "NO_POINTS" | "MAX_REACHED" | "PLAYER_DEAD" } {
    if (isBlocked) {
      return { ok: false, reason: "PLAYER_DEAD" };
    }
    if (this.availablePoints <= 0) {
      return { ok: false, reason: "NO_POINTS" };
    }
    if (this.values[key] >= this.config.maxAttributeValue) {
      return { ok: false, reason: "MAX_REACHED" };
    }

    this.values[key] += 1;
    this.availablePoints -= 1;
    return { ok: true, reason: "OK" };
  }
}
