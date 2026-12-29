import type {
  DamageCalculationInput,
  DamageCalculationResult,
  ICombatAuthority,
} from "./Combat.types";

/**
 * Pure damage calculation utility strictly decoupled from UI and rendering.
 * Supports critical hits (default x2 multiplier, crit chance clamped to [0, 0.5]).
 */
export function calculateDamage(input: DamageCalculationInput): DamageCalculationResult {
  const safeBase = Math.max(0, input.baseDamage);
  const multiplier = Math.max(0, input.multiplier ?? 1);
  const rawDamage = safeBase * multiplier;

  if (rawDamage <= 0) {
    return { finalDamage: 0, rawDamage: 0, mitigated: 0, isCritical: false };
  }

  const defense = Math.max(0, input.defense ?? 0);
  const mitigated = Math.min(rawDamage - 1, defense * 0.5);
  const normalFinal = Math.max(1, Math.round(rawDamage - mitigated));

  const clampedCritChance = Math.min(0.5, Math.max(0, input.critChance ?? 0));
  const roll = input.critRoll !== undefined ? input.critRoll : Math.random();
  const isCritical = clampedCritChance > 0 && roll < clampedCritChance;
  const critMultiplier = Math.max(1, input.critMultiplier ?? 2);
  const finalDamage = isCritical ? Math.round(normalFinal * critMultiplier) : normalFinal;

  return {
    finalDamage,
    rawDamage: Math.round(rawDamage),
    mitigated: Math.round(mitigated),
    isCritical,
  };
}

/**
 * Default client-side prototype combat authority.
 */
export class ClientPrototypeCombatAuthority implements ICombatAuthority {
  public readonly mode = "client-prototype" as const;

  public resolveDamage(input: DamageCalculationInput): DamageCalculationResult {
    return calculateDamage(input);
  }
}
