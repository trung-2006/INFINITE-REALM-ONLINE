import type {
  DamageCalculationInput,
  DamageCalculationResult,
  ICombatAuthority,
} from "./Combat.types";

/**
 * Pure damage calculation utility strictly decoupled from UI and rendering.
 * Can be reused on the Colyseus server when moving to server-authoritative combat.
 */
export function calculateDamage(input: DamageCalculationInput): DamageCalculationResult {
  const safeBase = Math.max(0, input.baseDamage);
  const multiplier = Math.max(0, input.multiplier ?? 1);
  const rawDamage = safeBase * multiplier;

  if (rawDamage <= 0) {
    return { finalDamage: 0, rawDamage: 0, mitigated: 0 };
  }

  const defense = Math.max(0, input.defense ?? 0);
  const mitigated = Math.min(rawDamage - 1, defense * 0.5);
  const finalDamage = Math.max(1, Math.round(rawDamage - mitigated));

  return {
    finalDamage,
    rawDamage: Math.round(rawDamage),
    mitigated: Math.round(mitigated),
  };
}

/**
 * Default Task 007 client-side prototype combat authority.
 */
export class ClientPrototypeCombatAuthority implements ICombatAuthority {
  public readonly mode = "client-prototype" as const;

  public resolveDamage(input: DamageCalculationInput): DamageCalculationResult {
    return calculateDamage(input);
  }
}
