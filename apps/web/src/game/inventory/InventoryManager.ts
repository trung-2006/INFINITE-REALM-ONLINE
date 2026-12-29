import { INVENTORY_CAPACITY } from "./config/ItemConfig";
import { InventorySlot } from "./InventorySlot";
import { InventoryValidator } from "./InventoryValidator";
import { DEFAULT_ITEM_DATABASE, type ItemDatabase } from "./ItemDatabase";
import type { ItemUseManager } from "./ItemUseManager";
import type {
  IInventoryPersistenceAdapter,
  InventoryAddResult,
  InventoryHUDState,
  InventoryRemoveResult,
  InventorySlotSnapshot,
  ItemUseResult,
} from "./types/Item.types";

export interface InventoryManagerOptions {
  readonly capacity?: number;
  readonly itemDatabase?: ItemDatabase;
  readonly itemUseManager?: ItemUseManager;
  readonly persistenceAdapter?: IInventoryPersistenceAdapter;
  readonly onItemAdded?: (itemId: string, quantityAdded: number) => void;
}

export type InventoryListener = (snapshot: InventoryHUDState) => void;

/**
 * Core 30-slot Inventory & Gold wallet manager.
 * Guarantees:
 * - Automatic stacking up to maxStack for stackable items
 * - Zero negative quantities, zero negative Gold, zero invalid slots
 * - Clear added/remaining split when inventory is partially or completely full (no silent item loss)
 * - Snapshot-based unidirectional flow to Zustand / React UI
 */
export class InventoryManager {
  public readonly capacity: number;
  public readonly itemDb: ItemDatabase;
  private readonly slots: InventorySlot[];
  private itemUseManager?: ItemUseManager;
  private onItemAdded?: (itemId: string, quantityAdded: number) => void;
  private readonly persistenceAdapter: IInventoryPersistenceAdapter;
  private readonly listeners = new Set<InventoryListener>();

  private gold = 0;
  private activeDropCount = 0;
  private feedbackMessage: string | null = null;
  private feedbackIsError = false;
  private feedbackTimestamp: number | null = null;
  private disposed = false;

  constructor(options: InventoryManagerOptions = {}) {
    this.capacity = Math.max(1, Math.floor(options.capacity ?? INVENTORY_CAPACITY));
    this.itemDb = options.itemDatabase ?? DEFAULT_ITEM_DATABASE;
    this.itemUseManager = options.itemUseManager;
    this.onItemAdded = options.onItemAdded;
    this.persistenceAdapter = options.persistenceAdapter ?? { mode: "client-prototype" };

    this.slots = Array.from({ length: this.capacity }, (_, i) => new InventorySlot(i));
  }

  public setItemUseManager(useManager: ItemUseManager): void {
    this.itemUseManager = useManager;
  }

  public setOnItemAddedListener(listener: ((itemId: string, quantityAdded: number) => void) | undefined): void {
    this.onItemAdded = listener;
  }

  public setActiveDropCount(count: number): void {
    const next = Math.max(0, Math.floor(count));
    if (next !== this.activeDropCount) {
      this.activeDropCount = next;
      this.emit();
    }
  }

  public setFeedback(message: string, isError: boolean): void {
    this.feedbackMessage = message;
    this.feedbackIsError = isError;
    this.feedbackTimestamp = Date.now();
    this.emit();
  }

  // --- Gold Wallet (guaranteed >= 0) ---

  public getGold(): number {
    return this.gold;
  }

  /**
   * Hydrates exact persisted 30-slot inventory & gold from authoritative backend snapshot
   * without emitting false ITEM_COLLECTED quest events.
   */
  public hydrate(
    items: readonly { readonly slotIndex: number; readonly itemId: string; readonly quantity: number }[],
    gold: number,
  ): void {
    for (const slot of this.slots) {
      slot.clear();
    }
    for (const entry of items) {
      if (entry.slotIndex < 0 || entry.slotIndex >= this.capacity || entry.quantity <= 0) {
        continue;
      }
      if (!this.itemDb.hasItem(entry.itemId)) {
        continue;
      }
      const slot = this.slots[entry.slotIndex];
      slot?.set(entry.itemId, entry.quantity);
    }
    this.gold = Math.max(0, Math.floor(gold));
    this.emit();
  }

  public addGold(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) {
      return 0;
    }
    const safeAdd = Math.floor(amount);
    if (safeAdd <= 0) {
      return 0;
    }
    this.gold += safeAdd;
    this.emit();
    return safeAdd;
  }

  public removeGold(amount: number): boolean {
    if (!Number.isFinite(amount) || amount <= 0) {
      return false;
    }
    const safeRemove = Math.floor(amount);
    if (safeRemove <= 0 || safeRemove > this.gold) {
      return false;
    }
    this.gold = Math.max(0, this.gold - safeRemove);
    this.emit();
    return true;
  }

  // --- Inventory Operations ---

  public canAddItem(itemId: string, quantity = 1): boolean {
    const check = InventoryValidator.validateAdd(this.slots, itemId, quantity, this.itemDb);
    return check.valid && check.maxAddable >= quantity;
  }

  public getMaxAddable(itemId: string): number {
    const check = InventoryValidator.validateAdd(this.slots, itemId, 1, this.itemDb);
    return check.maxAddable;
  }

  public addItem(
    itemId: string,
    quantity = 1,
    silent = false,
    emitCollectEvent = true,
  ): InventoryAddResult {
    const check = InventoryValidator.validateAdd(this.slots, itemId, quantity, this.itemDb);
    if (!check.valid || !check.item) {
      if (!silent) {
        this.setFeedback(check.message, true);
      }
      return {
        added: 0,
        remaining: Math.max(0, Number.isFinite(quantity) ? Math.floor(quantity) : 0),
        fullyAdded: false,
        reason: check.reason,
        message: check.message,
      };
    }

    const item = check.item;
    const effectiveMaxStack = item.stackable ? Math.max(1, item.maxStack) : 1;
    let remaining = quantity;

    // Pass 1: stack onto existing partial stacks of the same itemId
    if (item.stackable) {
      for (const slot of this.slots) {
        if (remaining <= 0) {
          break;
        }
        if (!slot.isEmpty() && slot.getItemId() === item.id) {
          const addedHere = slot.addQuantity(remaining, effectiveMaxStack);
          remaining -= addedHere;
        }
      }
    }

    // Pass 2: fill empty slots up to effectiveMaxStack
    for (const slot of this.slots) {
      if (remaining <= 0) {
        break;
      }
      if (slot.isEmpty()) {
        const place = Math.min(effectiveMaxStack, remaining);
        slot.set(item.id, place);
        remaining -= place;
      }
    }

    const added = quantity - remaining;
    const fullyAdded = remaining === 0;
    const reason = fullyAdded ? "OK" : added > 0 ? "PARTIAL_FULL" : "INVENTORY_FULL";
    const message = fullyAdded
      ? `Đã thêm ${item.name} ×${added} vào túi đồ.`
      : added > 0
        ? `Túi đồ đã đầy: chỉ nhận ${item.name} ×${added}, còn lại ×${remaining}.`
        : "Túi đồ đã đầy — không thể thêm vật phẩm.";

    if (!silent) {
      this.feedbackMessage = message;
      this.feedbackIsError = !fullyAdded;
      this.feedbackTimestamp = Date.now();
    }
    this.emit();

    if (added > 0 && emitCollectEvent) {
      this.onItemAdded?.(item.id, added);
    }

    return {
      added,
      remaining,
      fullyAdded,
      reason,
      message,
    };
  }

  /**
   * Removes `quantity` of a given `itemId` across inventory slots (starting from last stacks first).
   */
  public removeItem(itemId: string, quantity = 1): InventoryRemoveResult {
    if (!this.itemDb.hasItem(itemId)) {
      return {
        removed: 0,
        success: false,
        reason: "INVALID_ITEM",
        message: `Vật phẩm "${itemId}" không tồn tại.`,
      };
    }
    if (!InventoryValidator.isValidPositiveInt(quantity)) {
      return {
        removed: 0,
        success: false,
        reason: "INVALID_QUANTITY",
        message: "Số lượng xóa phải là số nguyên dương.",
      };
    }

    const available = this.countItem(itemId);
    if (available < quantity) {
      return {
        removed: 0,
        success: false,
        reason: "INSUFFICIENT_QUANTITY",
        message: `Không đủ số lượng để xóa (hiện có ${available}, cần ${quantity}).`,
      };
    }

    let toRemove = quantity;
    for (let i = this.slots.length - 1; i >= 0 && toRemove > 0; i--) {
      const slot = this.slots[i]!;
      if (!slot.isEmpty() && slot.getItemId() === itemId) {
        const removedHere = slot.removeQuantity(toRemove);
        toRemove -= removedHere;
      }
    }

    const item = this.itemDb.getItem(itemId);
    const msg = `Đã bỏ ${item?.name ?? itemId} ×${quantity}.`;
    this.setFeedback(msg, false);
    return {
      removed: quantity,
      success: true,
      reason: "OK",
      message: msg,
    };
  }

  /**
   * Removes `quantity` from a specific slot index (used by InventoryPanel Drop button).
   */
  public removeItemAtSlot(slotIndex: number, quantity = 1): InventoryRemoveResult {
    if (!InventoryValidator.isValidSlotIndex(this.slots, slotIndex)) {
      return {
        removed: 0,
        success: false,
        reason: "INVALID_SLOT",
        message: "Vị trí ô túi đồ không hợp lệ.",
      };
    }
    if (!InventoryValidator.isValidPositiveInt(quantity)) {
      return {
        removed: 0,
        success: false,
        reason: "INVALID_QUANTITY",
        message: "Số lượng bỏ phải là số nguyên dương.",
      };
    }
    const slot = this.slots[slotIndex]!;
    if (slot.isEmpty()) {
      return {
        removed: 0,
        success: false,
        reason: "EMPTY_SLOT",
        message: "Ô túi đồ đang trống.",
      };
    }

    const itemId = slot.getItemId();
    const item = itemId ? this.itemDb.getItem(itemId) : null;
    const removed = slot.removeQuantity(quantity);
    const msg = `Đã bỏ ${item?.name ?? itemId ?? "vật phẩm"} ×${removed}.`;
    this.setFeedback(msg, false);
    return {
      removed,
      success: removed > 0,
      reason: "OK",
      message: msg,
    };
  }

  public getItem(slotIndex: number): InventorySlotSnapshot | null {
    if (!InventoryValidator.isValidSlotIndex(this.slots, slotIndex)) {
      return null;
    }
    return this.slots[slotIndex]!.toSnapshot(this.itemDb);
  }

  public countItem(itemId: string): number {
    let total = 0;
    for (const slot of this.slots) {
      if (!slot.isEmpty() && slot.getItemId() === itemId) {
        total += slot.getQuantity();
      }
    }
    return total;
  }

  public useItem(slotIndex: number, overrideUseManager?: ItemUseManager): ItemUseResult {
    if (!InventoryValidator.isValidSlotIndex(this.slots, slotIndex)) {
      const msg = "Vị trí ô túi đồ không hợp lệ.";
      this.setFeedback(msg, true);
      return {
        used: false,
        itemId: null,
        effectApplied: 0,
        reason: "INVALID_SLOT",
        message: msg,
      };
    }

    const useMgr = overrideUseManager ?? this.itemUseManager;
    if (!useMgr) {
      const msg = "Hệ thống sử dụng vật phẩm chưa được khởi tạo.";
      this.setFeedback(msg, true);
      return {
        used: false,
        itemId: null,
        effectApplied: 0,
        reason: "INVALID_ITEM",
        message: msg,
      };
    }

    const slot = this.slots[slotIndex]!;
    const result = useMgr.useFromSlot(slot);
    this.setFeedback(result.message, !result.used);
    return result;
  }

  public clearInventory(resetGold = false): void {
    for (const slot of this.slots) {
      slot.clear();
    }
    if (resetGold) {
      this.gold = 0;
    }
    this.feedbackMessage = null;
    this.feedbackIsError = false;
    this.feedbackTimestamp = null;
    this.emit();
  }

  public getInventorySnapshot(): InventoryHUDState {
    let usedSlots = 0;
    const slotSnapshots: InventorySlotSnapshot[] = [];
    for (const slot of this.slots) {
      const snap = slot.toSnapshot(this.itemDb);
      if (snap.itemId !== null && snap.quantity > 0) {
        usedSlots++;
      }
      slotSnapshots.push(snap);
    }

    const feedbackFresh =
      this.feedbackTimestamp !== null && Date.now() - this.feedbackTimestamp < 3200;

    return {
      capacity: this.capacity,
      usedSlots,
      isFull: usedSlots >= this.capacity,
      gold: this.gold,
      slots: slotSnapshots,
      feedbackMessage: feedbackFresh ? this.feedbackMessage : null,
      feedbackIsError: feedbackFresh ? this.feedbackIsError : false,
      feedbackTimestamp: feedbackFresh ? this.feedbackTimestamp : null,
      activeDropCount: this.activeDropCount,
    };
  }

  public subscribe(listener: InventoryListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.listeners.clear();
  }

  private emit(): void {
    if (this.disposed) {
      return;
    }
    const snapshot = this.getInventorySnapshot();
    this.persistenceAdapter.onInventoryChanged?.(snapshot);
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
