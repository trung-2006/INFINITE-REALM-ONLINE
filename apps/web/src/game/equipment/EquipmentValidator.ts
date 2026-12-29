import type { InventoryManager } from "../inventory/InventoryManager";
import { EQUIPMENT_SLOT_LABELS } from "./config/EquipmentConfig";
import type { EquipmentDatabase } from "./EquipmentDatabase";
import type {
  EquipmentActionReason,
  EquipmentDefinition,
  EquipmentSlotType,
  EquippedSlotsMap,
} from "./types/Equipment.types";

export interface EquipValidationResult {
  readonly ok: boolean;
  readonly equipment: EquipmentDefinition | null;
  readonly reason: EquipmentActionReason;
  readonly message: string;
}

/**
 * Pure validation helper for Equipment equip/unequip operations.
 */
export class EquipmentValidator {
  public static validateEquip(params: {
    readonly itemId: string;
    readonly targetSlot?: EquipmentSlotType;
    readonly playerLevel: number;
    readonly isPlayerDead: boolean;
    readonly requireInInventory: boolean;
    readonly inventory: InventoryManager;
    readonly equipmentDb: EquipmentDatabase;
  }): EquipValidationResult {
    const {
      itemId,
      targetSlot,
      playerLevel,
      isPlayerDead,
      requireInInventory,
      inventory,
      equipmentDb,
    } = params;

    if (isPlayerDead) {
      return {
        ok: false,
        equipment: null,
        reason: "PLAYER_DEAD",
        message: "Không thể thay đổi trang bị khi nhân vật đang DEAD.",
      };
    }

    const baseItem = inventory.itemDb.getItem(itemId);
    const equipment = equipmentDb.getEquipment(itemId);

    if (!baseItem && !equipment) {
      return {
        ok: false,
        equipment: null,
        reason: "INVALID_ITEM",
        message: `Vật phẩm "${itemId}" không tồn tại.`,
      };
    }

    if (!equipment || (baseItem && baseItem.type !== "EQUIPMENT")) {
      return {
        ok: false,
        equipment: null,
        reason: "NOT_EQUIPMENT",
        message: `${baseItem?.name ?? itemId} không phải là trang bị.`,
      };
    }

    if (targetSlot && equipment.slot !== targetSlot) {
      return {
        ok: false,
        equipment,
        reason: "WRONG_SLOT",
        message: `${equipment.name} thuộc vị trí ${EQUIPMENT_SLOT_LABELS[equipment.slot]}, không thể gắn vào ${EQUIPMENT_SLOT_LABELS[targetSlot]}.`,
      };
    }

    if (playerLevel < equipment.requiredLevel) {
      return {
        ok: false,
        equipment,
        reason: "LEVEL_TOO_LOW",
        message: `${equipment.name} yêu cầu Level ${equipment.requiredLevel} (hiện tại Lv.${playerLevel}).`,
      };
    }

    if (requireInInventory && inventory.countItem(equipment.id) <= 0) {
      return {
        ok: false,
        equipment,
        reason: "NOT_IN_INVENTORY",
        message: `Không tìm thấy ${equipment.name} trong túi đồ.`,
      };
    }

    return {
      ok: true,
      equipment,
      reason: "OK",
      message: "OK",
    };
  }

  public static validateUnequip(params: {
    readonly slot: EquipmentSlotType;
    readonly equipped: EquippedSlotsMap;
    readonly isPlayerDead: boolean;
    readonly inventory: InventoryManager;
  }): EquipValidationResult {
    const { slot, equipped, isPlayerDead, inventory } = params;

    if (isPlayerDead) {
      return {
        ok: false,
        equipment: null,
        reason: "PLAYER_DEAD",
        message: "Không thể tháo trang bị khi nhân vật đang DEAD.",
      };
    }

    const current = equipped[slot];
    if (!current) {
      return {
        ok: false,
        equipment: null,
        reason: "SLOT_EMPTY",
        message: `Vị trí ${EQUIPMENT_SLOT_LABELS[slot]} hiện đang trống.`,
      };
    }

    if (!inventory.canAddItem(current.id, 1)) {
      return {
        ok: false,
        equipment: current,
        reason: "INVENTORY_FULL",
        message: `Túi đồ đã đầy — không thể tháo ${current.name}.`,
      };
    }

    return {
      ok: true,
      equipment: current,
      reason: "OK",
      message: "OK",
    };
  }
}
