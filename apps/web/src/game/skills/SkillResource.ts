import { PLAYER_MP_CONFIG } from "./config/SkillConfig";
import type { PlayerMPSnapshot } from "./types/Skill.types";

/**
 * Independent Player MP resource separated from PlayerHealth.
 * Guarantees:
 * - Current MP is strictly in [0, maxMp]
 * - Regenerates at regenPerSecond * dt ONLY while player is alive
 * - Never consumes MP if insufficient
 */
export class SkillResource {
  public readonly maxMp: number;
  public readonly regenPerSecond: number;
  private currentMp: number;

  constructor(
    maxMp: number = PLAYER_MP_CONFIG.maxMp,
    regenPerSecond: number = PLAYER_MP_CONFIG.regenPerSecond,
  ) {
    this.maxMp = Math.max(1, maxMp);
    this.regenPerSecond = Math.max(0, regenPerSecond);
    this.currentMp = this.maxMp;
  }

  public getCurrentMp(): number {
    return this.currentMp;
  }

  public setCurrentMp(value: number): void {
    if (!Number.isFinite(value)) {
      return;
    }
    this.currentMp = Math.max(0, Math.min(this.maxMp, value));
  }

  public hasEnough(cost: number): boolean {
    return cost >= 0 && this.currentMp >= cost - 1e-6;
  }

  public consume(cost: number): boolean {
    if (cost < 0 || !this.hasEnough(cost)) {
      return false;
    }
    this.currentMp = Math.max(0, this.currentMp - cost);
    return true;
  }

  public regenerate(dt: number, isPlayerDead: boolean): void {
    if (isPlayerDead || dt <= 0 || this.currentMp >= this.maxMp) {
      return;
    }
    this.currentMp = Math.min(this.maxMp, this.currentMp + this.regenPerSecond * dt);
  }

  /**
   * Instant MP restoration (e.g., Mana Potion) while player is alive, clamped to maxMp.
   */
  public restore(amount: number, isPlayerDead: boolean): number {
    if (isPlayerDead || amount <= 0 || this.currentMp >= this.maxMp - 1e-6) {
      return 0;
    }
    const missing = this.maxMp - this.currentMp;
    const restored = Math.min(missing, amount);
    this.currentMp = Math.min(this.maxMp, this.currentMp + restored);
    return Math.round(restored);
  }

  public getSnapshot(): PlayerMPSnapshot {
    return {
      currentMp: Math.floor(this.currentMp),
      maxMp: this.maxMp,
      regenPerSecond: this.regenPerSecond,
      ratio: Math.max(0, Math.min(1, this.currentMp / this.maxMp)),
    };
  }
}
