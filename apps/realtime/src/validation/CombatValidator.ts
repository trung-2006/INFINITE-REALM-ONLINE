import type { SimSkillSpec } from "../config/WorldSimulationConfig.js";
import type { ServerPhysicsWorld } from "../simulation/ServerPhysicsWorld.js";

export interface CombatEntityView {
  readonly x: number;
  readonly z: number;
  readonly colliderRadius: number;
  readonly isDead: boolean;
  readonly dungeonInstanceId: string;
}

export class CombatValidator {
  public validatePlayerCanAct(player: {
    readonly isDead: boolean;
  }): { readonly ok: true } | { readonly ok: false; readonly code: string; readonly message: string } {
    if (player.isDead) {
      return { ok: false, code: "PLAYER_DEAD", message: "Nhân vật đã gục, không thể chiến đấu." };
    }
    return { ok: true };
  }

  public validateAttackCooldown(
    cooldownRemaining: number,
  ): { readonly ok: true } | { readonly ok: false; readonly code: string; readonly message: string } {
    if (cooldownRemaining > 0.01) {
      return {
        ok: false,
        code: "ATTACK_ON_COOLDOWN",
        message: `Đòn đánh thường đang hồi (${cooldownRemaining.toFixed(2)}s).`,
      };
    }
    return { ok: true };
  }

  public validateSkillCast(input: {
    readonly playerLevel: number;
    readonly playerMp: number;
    readonly skill: SimSkillSpec;
    readonly cooldownRemaining: number;
  }): { readonly ok: true } | { readonly ok: false; readonly code: string; readonly message: string } {
    if (input.playerLevel < input.skill.unlockLevel) {
      return {
        ok: false,
        code: "SKILL_LOCKED",
        message: `${input.skill.name} yêu cầu Level ${input.skill.unlockLevel} (hiện tại Level ${input.playerLevel}).`,
      };
    }
    if (input.cooldownRemaining > 0.01) {
      return {
        ok: false,
        code: "SKILL_ON_COOLDOWN",
        message: `${input.skill.name} đang hồi chiêu (${input.cooldownRemaining.toFixed(1)}s).`,
      };
    }
    if (input.playerMp < input.skill.mpCost) {
      return {
        ok: false,
        code: "INSUFFICIENT_MP",
        message: `Không đủ MP để dùng ${input.skill.name} (cần ${input.skill.mpCost} MP).`,
      };
    }
    return { ok: true };
  }

  public checkTargetHitValidity(input: {
    readonly attackerX: number;
    readonly attackerZ: number;
    readonly facingYaw: number;
    readonly attackerDungeonId: string;
    readonly target: CombatEntityView;
    readonly maxRange: number;
    readonly minFacingDot?: number;
    readonly physics: ServerPhysicsWorld;
  }): { readonly valid: true; readonly distance: number } | { readonly valid: false; readonly reason: string } {
    if (input.target.isDead) {
      return { valid: false, reason: "TARGET_DEAD" };
    }
    if (input.attackerDungeonId !== input.target.dungeonInstanceId) {
      return { valid: false, reason: "DIFFERENT_INSTANCE" };
    }

    const dx = input.target.x - input.attackerX;
    const dz = input.target.z - input.attackerZ;
    const dist = Math.hypot(dx, dz);
    const effectiveRange = input.maxRange + input.target.colliderRadius;
    if (dist > effectiveRange) {
      return { valid: false, reason: "OUT_OF_RANGE" };
    }

    if (input.minFacingDot !== undefined && dist > 0.25) {
      const fx = Math.sin(input.facingYaw);
      const fz = Math.cos(input.facingYaw);
      const dot = (dx * fx + dz * fz) / dist;
      if (dot < input.minFacingDot) {
        return { valid: false, reason: "OUT_OF_FACING_ARC" };
      }
    }

    if (!input.physics.hasLineOfSightXZ(input.attackerX, input.attackerZ, input.target.x, input.target.z)) {
      return { valid: false, reason: "LINE_OF_SIGHT_BLOCKED" };
    }

    return { valid: true, distance: dist };
  }
}
