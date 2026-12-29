import type { SkillConfig, SkillId, SkillSlotNumber } from "../types/Skill.types";

export const PLAYER_MP_CONFIG = {
  maxMp: 100,
  initialMp: 100,
  regenPerSecond: 5,
} as const;

/**
 * Four core Active Skills for Task 009.
 * Every skill has a distinct icon, unlock level, MP cost, cooldown, targeting mode, and formula.
 */
export const SKILL_CONFIGS: readonly SkillConfig[] = [
  {
    id: "skill_crescent_slash",
    slot: 1,
    keyLabel: "1",
    name: "Crescent Slash",
    shortName: "Crescent",
    description: "Chém năng lượng hình cung gây 1.8× sát thương cho quái vật phía trước (3.5m).",
    icon: "☽",
    accentColor: "#38bdf8",
    unlockLevel: 1,
    mpCost: 20,
    cooldownSeconds: 5,
    targetingMode: "FRONT_CONE",
    range: 3.5,
    minFacingDot: 0.25,
    damageMultiplier: 1.8,
  },
  {
    id: "skill_arcane_bolt",
    slot: 2,
    keyLabel: "2",
    name: "Arcane Bolt",
    shortName: "Arcane",
    description: "Bắn đạn phép màu xanh (18 m/s, tầm 14m) gây 1.4× sát thương đơn mục tiêu.",
    icon: "✦",
    accentColor: "#60a5fa",
    unlockLevel: 2,
    mpCost: 15,
    cooldownSeconds: 4,
    targetingMode: "SINGLE_PROJECTILE",
    range: 14,
    projectileSpeed: 18,
    minFacingDot: 0.35,
    damageMultiplier: 1.4,
  },
  {
    id: "skill_whirlwind",
    slot: 3,
    keyLabel: "3",
    name: "Whirlwind",
    shortName: "Whirlwind",
    description: "Vòng chém xoáy gây 1.1× sát thương cho toàn bộ quái vật trong bán kính 4m.",
    icon: "❂",
    accentColor: "#c084fc",
    unlockLevel: 3,
    mpCost: 35,
    cooldownSeconds: 9,
    targetingMode: "SELF_AOE",
    range: 4.0,
    damageMultiplier: 1.1,
  },
  {
    id: "skill_battle_focus",
    slot: 4,
    keyLabel: "4",
    name: "Battle Focus",
    shortName: "Focus",
    description: "Kích hoạt aura tăng 50% sát thương trong 8 giây (không cộng dồn).",
    icon: "⚔",
    accentColor: "#fbbf24",
    unlockLevel: 5,
    mpCost: 30,
    cooldownSeconds: 20,
    targetingMode: "SELF_BUFF",
    range: 0,
    damageMultiplier: 0,
    buffDurationSeconds: 8,
    buffDamageBonus: 0.5,
  },
];

export const SKILL_BY_ID: Readonly<Record<SkillId, SkillConfig>> = {
  skill_crescent_slash: SKILL_CONFIGS[0]!,
  skill_arcane_bolt: SKILL_CONFIGS[1]!,
  skill_whirlwind: SKILL_CONFIGS[2]!,
  skill_battle_focus: SKILL_CONFIGS[3]!,
};

export function getSkillBySlot(slot: SkillSlotNumber): SkillConfig | null {
  return SKILL_CONFIGS.find((s) => s.slot === slot) ?? null;
}
