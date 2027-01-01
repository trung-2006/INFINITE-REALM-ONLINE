import {
  SHARED_EQUIPMENT_ITEMS,
  SHARED_STARTER_EQUIPMENT_IDS,
} from "@infinite-realm/shared";
import type {
  EquipmentDefinition,
  EquipmentSlotType,
  EquipmentStatBonus,
} from "../types/Equipment.types";

export const ZERO_EQUIPMENT_BONUS: EquipmentStatBonus = {
  str: 0,
  vit: 0,
  agi: 0,
  dex: 0,
  attackBonus: 0,
  defenseBonus: 0,
  hpBonus: 0,
  critBonus: 0,
};

export const EQUIPMENT_SLOT_LABELS: Readonly<Record<EquipmentSlotType, string>> = {
  WEAPON: "Vũ khí",
  HELMET: "Mũ giáp",
  CHEST: "Giáp thân",
  GLOVES: "Găng tay",
  BOOTS: "Giày",
  ACCESSORY: "Phụ kiện",
};

export const EQUIPMENT_SLOT_PLACEHOLDER_ICONS: Readonly<Record<EquipmentSlotType, string>> = {
  WEAPON: "⚔️",
  HELMET: "🪖",
  CHEST: "🛡️",
  GLOVES: "🧤",
  BOOTS: "🥾",
  ACCESSORY: "📿",
};

/**
 * Equipment catalog derived strictly from `@infinite-realm/shared` (Task 020-B).
 */
export const EQUIPMENT_CONFIGS: readonly EquipmentDefinition[] = SHARED_EQUIPMENT_ITEMS.map(
  (item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    slot: item.equipment.slot,
    rarity: item.rarity,
    requiredLevel: item.equipment.requiredLevel,
    stats: {
      str: item.equipment.str,
      vit: item.equipment.vit,
      agi: item.equipment.agi,
      dex: item.equipment.dex,
      attackBonus: item.equipment.attackBonus,
      defenseBonus: item.equipment.defenseBonus,
      hpBonus: item.equipment.hpBonus,
      critBonus: item.equipment.critBonus,
    },
    icon: item.icon,
    sellValue: item.sellValue,
    visual: {
      preset: item.equipment.visual.preset,
      primaryColor: [...item.equipment.visual.primaryColor] as [number, number, number],
      accentColor: [...item.equipment.visual.accentColor] as [number, number, number],
    },
  }),
);

export const STARTER_EQUIPMENT_ITEMS: readonly string[] = SHARED_STARTER_EQUIPMENT_IDS;
