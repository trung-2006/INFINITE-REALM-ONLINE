import type { PlayerHealthSnapshot } from "./Combat.types";

/**
 * Pure Player Health state integrated with VIT-derived Max HP.
 * Guarantees:
 * - Current HP is always in [0, maxHp]
 * - Increasing maxHp updates maxHp without over-inflating or reviving a DEAD player
 * - Transitions to DEAD at 0 HP (no automatic respawn)
 */
export class PlayerHealth {
  private maxHp: number;
  private currentHp: number;

  constructor(maxHp = 100) {
    this.maxHp = Math.max(1, Math.round(maxHp));
    this.currentHp = this.maxHp;
  }

  public getMaxHp(): number {
    return this.maxHp;
  }

  public getCurrentHp(): number {
    return this.currentHp;
  }

  public isDead(): boolean {
    return this.currentHp <= 0;
  }

  public setMaxHp(nextMaxHp: number): void {
    const safeMax = Math.max(1, Math.round(nextMaxHp));
    this.maxHp = safeMax;
    // Keep currentHp valid within [0, maxHp]; never revive a DEAD player (0 stays 0)
    this.currentHp = Math.max(0, Math.min(this.currentHp, this.maxHp));
  }

  public takeDamage(amount: number): number {
    if (this.isDead() || amount <= 0) {
      return 0;
    }
    const applied = Math.min(this.currentHp, Math.round(amount));
    this.currentHp = Math.max(0, this.currentHp - applied);
    return applied;
  }

  /**
   * Restores HP while player is alive, strictly clamped to maxHp.
   * Never revives a DEAD player and never exceeds maxHp.
   */
  public heal(amount: number): number {
    if (this.isDead() || amount <= 0 || this.currentHp >= this.maxHp) {
      return 0;
    }
    const missing = this.maxHp - this.currentHp;
    const restored = Math.min(missing, Math.round(amount));
    this.currentHp = Math.min(this.maxHp, this.currentHp + restored);
    return restored;
  }

  /**
   * Explicitly revives a defeated player back to full HP (used when exiting a FAILED dungeon instance).
   */
  public reviveFull(): void {
    this.currentHp = this.maxHp;
  }

  public hydrate(currentHp: number, maxHp: number): void {
    this.maxHp = Math.max(1, Math.round(maxHp));
    this.currentHp = Math.max(0, Math.min(this.maxHp, Math.round(currentHp)));
  }

  public getSnapshot(): PlayerHealthSnapshot {
    const dead = this.isDead();
    return {
      currentHp: this.currentHp,
      maxHp: this.maxHp,
      isDead: dead,
      lifeState: dead ? "DEAD" : "ALIVE",
    };
  }
}
