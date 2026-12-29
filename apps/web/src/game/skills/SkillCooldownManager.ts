import type { SkillId } from "./types/Skill.types";

/**
 * Tracks per-skill active cooldown timers cleanly separated from UI.
 */
export class SkillCooldownManager {
  private readonly remainingBySkill = new Map<SkillId, number>();

  public startCooldown(skillId: SkillId, durationSeconds: number): void {
    if (durationSeconds > 0) {
      this.remainingBySkill.set(skillId, durationSeconds);
    }
  }

  public isOnCooldown(skillId: SkillId): boolean {
    return (this.remainingBySkill.get(skillId) ?? 0) > 1e-4;
  }

  public getRemaining(skillId: SkillId): number {
    return Math.max(0, this.remainingBySkill.get(skillId) ?? 0);
  }

  public update(dt: number): void {
    if (dt <= 0) {
      return;
    }
    for (const [id, rem] of this.remainingBySkill.entries()) {
      const next = rem - dt;
      if (next <= 0) {
        this.remainingBySkill.delete(id);
      } else {
        this.remainingBySkill.set(id, next);
      }
    }
  }

  public clear(): void {
    this.remainingBySkill.clear();
  }
}
