import type { InventorySlot } from "./InventorySlot";
import type { ItemDatabase } from "./ItemDatabase";
import type { ItemDefinition } from "./types/Item.types";

export interface AddValidationResult {
  readonly valid: boolean;
  readonly item: ItemDefinition | null;
  readonly maxAddable: number;
  readonly reason: "OK" | "INVALID_ITEM" | "INVALID_QUANTITY" | "INVENTORY_FULL";
  readonly message: string;
}

/**
 * Pure validation helper for Inventory operations.
 * Computes exact capacity & stack headroom without mutating slot state.
 */
export class InventoryValidator {
  public static validateAdd(
    slots: readonly InventorySlot[],
    itemId: string,
    quantity: number,
    itemDb: ItemDatabase,
  ): AddValidationResult {
    const item = itemDb.getItem(itemId);
    if (!item) {
      return {
        valid: false,
        item: null,
        maxAddable: 0,
        reason: "INVALID_ITEM",
        message: `Vật phẩm "${itemId}" không tồn tại trong ItemDatabase.`,
      };
    }

    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
      return {
        valid: false,
        item,
        maxAddable: 0,
        reason: "INVALID_QUANTITY",
        message: "Số lượng vật phẩm phải là số nguyên dương.",
      };
    }

    const effectiveMaxStack = item.stackable ? Math.max(1, item.maxStack) : 1;
    let maxAddable = 0;

    for (const slot of slots) {
      if (slot.isEmpty()) {
        maxAddable += effectiveMaxStack;
      } else if (item.stackable && slot.getItemId() === item.id) {
        maxAddable += Math.max(0, effectiveMaxStack - slot.getQuantity());
      }
    }

    if (maxAddable <= 0) {
      return {
        valid: false,
        item,
        maxAddable: 0,
        reason: "INVENTORY_FULL",
        message: "Túi đồ đã đầy — không thể thêm vật phẩm.",
      };
    }

    return {
      valid: true,
      item,
      maxAddable,
      reason: "OK",
      message: "OK",
    };
  }

  public static isValidSlotIndex(slots: readonly InventorySlot[], slotIndex: number): boolean {
    return Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < slots.length;
  }

  public static isValidPositiveInt(value: number): boolean {
    return Number.isFinite(value) && Number.isInteger(value) && value > 0;
  }
}
