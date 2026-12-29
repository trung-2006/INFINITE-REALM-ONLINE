import type { ItemRarity } from "../../inventory/types/Item.types";
import type { CharacterAttributeValues } from "../../progression/types/Progression.types";

export type EquipmentSlotType =
  | "WEAPON"
  | "HELMET"
  | "CHEST"
  | "GLOVES"
  | "BOOTS"
  | "ACCESSORY";

export const EQUIPMENT_SLOT_ORDER: readonly EquipmentSlotType[] = [
  "WEAPON",
  "HELMET",
  "CHEST",
  "GLOVES",
  "BOOTS",
  "ACCESSORY",
];

export interface EquipmentStatBonus {
  readonly str: number;
  readonly vit: number;
  readonly agi: number;
  readonly dex: number;
  readonly attackBonus: number;
  readonly defenseBonus: number;
  readonly hpBonus: number;
  /** Flat critical hit chance bonus as ratio (e.g. 0.02 = +2%). */
  readonly critBonus: number;
}

export interface EquipmentVisualRef {
  readonly preset: string;
  readonly primaryColor: readonly [number, number, number];
  readonly accentColor: readonly [number, number, number];
  /** Future GLB/GLTF mesh asset path seam. */
  readonly gltfAssetPath?: string;
}

export interface EquipmentDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly slot: EquipmentSlotType;
  readonly rarity: ItemRarity;
  readonly requiredLevel: number;
  readonly stats: EquipmentStatBonus;
  readonly icon: string;
  readonly sellValue: number;
  readonly visual?: EquipmentVisualRef;
}

export type EquippedSlotsMap = Readonly<Record<EquipmentSlotType, EquipmentDefinition | null>>;

export interface FinalCharacterStats {
  readonly baseAttributes: CharacterAttributeValues;
  readonly finalAttributes: CharacterAttributeValues;
  readonly maxHp: number;
  readonly attackDamage: number;
  readonly attackCooldown: number;
  readonly critChance: number;
  readonly critMultiplier: number;
  readonly defense: number;
}

export interface EquipmentStatComparison {
  readonly before: FinalCharacterStats;
  readonly after: FinalCharacterStats;
  readonly delta: {
    readonly str: number;
    readonly vit: number;
    readonly agi: number;
    readonly dex: number;
    readonly maxHp: number;
    readonly attackDamage: number;
    readonly attackCooldown: number;
    readonly critChance: number;
    readonly defense: number;
  };
}

export type EquipmentActionReason =
  | "OK"
  | "INVALID_ITEM"
  | "NOT_EQUIPMENT"
  | "WRONG_SLOT"
  | "LEVEL_TOO_LOW"
  | "NOT_IN_INVENTORY"
  | "SLOT_EMPTY"
  | "INVENTORY_FULL"
  | "PLAYER_DEAD";

export interface EquipmentActionResult {
  readonly ok: boolean;
  readonly slot: EquipmentSlotType | null;
  readonly itemId: string | null;
  readonly replacedItemId: string | null;
  readonly reason: EquipmentActionReason;
  readonly message: string;
}

export interface EquipmentHUDState {
  readonly equipped: EquippedSlotsMap;
  readonly bonus: EquipmentStatBonus;
  readonly finalStats: FinalCharacterStats;
  readonly equippedCount: number;
  readonly feedbackMessage: string | null;
  readonly feedbackIsError: boolean;
  readonly feedbackTimestamp: number | null;
}

/**
 * Future seam for server-authoritative equipment sync & DB persistence.
 * Task 011 runs strictly in client-prototype mode.
 */
export interface IEquipmentSyncAdapter {
  readonly mode: "client-prototype";
  onEquipmentChanged?: (snapshot: EquipmentHUDState) => void;
}
