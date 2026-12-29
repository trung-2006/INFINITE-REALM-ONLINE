import type { ItemDatabase } from "./ItemDatabase";
import type { InventorySlotSnapshot } from "./types/Item.types";

/**
 * Represents a single inventory slot with strict non-negative quantity invariants.
 */
export class InventorySlot {
  public readonly slotIndex: number;
  private itemId: string | null = null;
  private quantity = 0;

  constructor(slotIndex: number) {
    this.slotIndex = slotIndex;
  }

  public getItemId(): string | null {
    return this.itemId;
  }

  public getQuantity(): number {
    return this.quantity;
  }

  public isEmpty(): boolean {
    return this.itemId === null || this.quantity <= 0;
  }

  public set(itemId: string, quantity: number): void {
    const safeQty = Math.floor(quantity);
    if (!itemId || safeQty <= 0) {
      this.clear();
      return;
    }
    this.itemId = itemId;
    this.quantity = safeQty;
  }

  public addQuantity(delta: number, maxStack: number): number {
    if (this.isEmpty() || delta <= 0) {
      return 0;
    }
    const safeDelta = Math.floor(delta);
    const space = Math.max(0, maxStack - this.quantity);
    const added = Math.min(space, safeDelta);
    this.quantity += added;
    return added;
  }

  public removeQuantity(delta: number): number {
    if (this.isEmpty() || delta <= 0) {
      return 0;
    }
    const safeDelta = Math.floor(delta);
    const removed = Math.min(this.quantity, safeDelta);
    this.quantity -= removed;
    if (this.quantity <= 0) {
      this.clear();
    }
    return removed;
  }

  public clear(): void {
    this.itemId = null;
    this.quantity = 0;
  }

  public toSnapshot(itemDb: ItemDatabase): InventorySlotSnapshot {
    if (this.isEmpty() || !this.itemId) {
      return {
        slotIndex: this.slotIndex,
        itemId: null,
        quantity: 0,
        item: null,
      };
    }
    return {
      slotIndex: this.slotIndex,
      itemId: this.itemId,
      quantity: this.quantity,
      item: itemDb.getItem(this.itemId),
    };
  }
}
