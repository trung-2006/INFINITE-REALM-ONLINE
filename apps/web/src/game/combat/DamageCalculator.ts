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

  // Defense reduces incoming damage by 0.5 per Defense, capped at 75% mitigation
  // and always leaves at least 1 damage so neither negative damage nor immortality can occur.
  const defense = Math.max(0, input.defense ?? 0);
  const maxMitigation = Math.min(Math.max(0, rawDamage - 1), rawDamage * 0.75);
  const mitigated = Math.min(maxMitigation, defense * 0.5);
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
