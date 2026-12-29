import type { PlayerHealthSnapshot } from "./Combat.types";

/**
 * Pure Player Health state.
 * Guarantees HP never drops below 0 and transitions to DEAD at 0 HP.
 * (No automatic player respawn in Task 007 per specification.)
 */
export class PlayerHealth {
  public readonly maxHp: number;
  private currentHp: number;

  constructor(maxHp = 100) {
    this.maxHp = Math.max(1, maxHp);
    this.currentHp = this.maxHp;
  }

  public getCurrentHp(): number {
    return this.currentHp;
  }

  public isDead(): boolean {
    return this.currentHp <= 0;
  }

  public takeDamage(amount: number): number {
    if (this.isDead() || amount <= 0) {
      return 0;
    }
    const applied = Math.min(this.currentHp, Math.round(amount));
    this.currentHp = Math.max(0, this.currentHp - applied);
    return applied;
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
