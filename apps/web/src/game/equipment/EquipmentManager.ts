import type { InventoryManager } from "../inventory/InventoryManager";
import type { ProgressionManager } from "../progression/ProgressionManager";
import type { CharacterAttributeValues } from "../progression/types/Progression.types";
import { DEFAULT_EQUIPMENT_DATABASE, type EquipmentDatabase } from "./EquipmentDatabase";
import {
  calculateEquipmentBonus,
  calculateFinalCharacterStats,
} from "./EquipmentStatsCalculator";
import { EquipmentValidator } from "./EquipmentValidator";
import {
  EQUIPMENT_SLOT_ORDER,
  type EquipmentActionResult,
  type EquipmentDefinition,
  type EquipmentHUDState,
  type EquipmentSlotType,
  type EquipmentStatBonus,
  type EquippedSlotsMap,
  type FinalCharacterStats,
  type IEquipmentSyncAdapter,
} from "./types/Equipment.types";

export interface EquipmentManagerOptions {
  readonly equipmentDatabase?: EquipmentDatabase;
  readonly syncAdapter?: IEquipmentSyncAdapter;
  readonly onVisualSlotChanged?: (
    slot: EquipmentSlotType,
    equipment: EquipmentDefinition | null,
  ) => void;
}

export type EquipmentChangeListener = (snapshot: EquipmentHUDState) => void;

/**
 * Manages the 6 character equipment slots (WEAPON, HELMET, CHEST, GLOVES, BOOTS, ACCESSORY),
 * atomic Inventory swaps without item loss/duplication, Final Character Stats derivation,
 * and visual attachment hooks.
 */
export class EquipmentManager {
  public readonly equipmentDb: EquipmentDatabase;
  private readonly inventory: InventoryManager;
  private readonly progression: ProgressionManager;
  private readonly syncAdapter: IEquipmentSyncAdapter;
  private readonly onVisualSlotChanged?: (
    slot: EquipmentSlotType,
    equipment: EquipmentDefinition | null,
  ) => void;
  private readonly listeners = new Set<EquipmentChangeListener>();

  private readonly equipped: Record<EquipmentSlotType, EquipmentDefinition | null> = {
    WEAPON: null,
    HELMET: null,
    CHEST: null,
    GLOVES: null,
    BOOTS: null,
    ACCESSORY: null,
  };

  private feedbackMessage: string | null = null;
  private feedbackIsError = false;
  private feedbackTimestamp: number | null = null;
  private disposed = false;

  constructor(
    inventory: InventoryManager,
    progression: ProgressionManager,
    options: EquipmentManagerOptions = {},
  ) {
    this.inventory = inventory;
    this.progression = progression;
    this.equipmentDb = options.equipmentDatabase ?? DEFAULT_EQUIPMENT_DATABASE;
    this.syncAdapter = options.syncAdapter ?? { mode: "client-prototype" };
    this.onVisualSlotChanged = options.onVisualSlotChanged;
  }

  public getEquippedItem(slot: EquipmentSlotType): EquipmentDefinition | null {
    return this.equipped[slot];
  }

  public getEquippedMap(): EquippedSlotsMap {
    return { ...this.equipped };
  }

  /**
   * Hydrates equipped gear directly from authoritative backend snapshot and refreshes 3D visuals.
   */
  public hydrate(
    entries: readonly { readonly slot: EquipmentSlotType; readonly itemId: string }[],
  ): void {
    for (const slot of EQUIPMENT_SLOT_ORDER) {
      this.equipped[slot] = null;
      this.onVisualSlotChanged?.(slot, null);
    }
    for (const entry of entries) {
      const def = this.equipmentDb.getEquipment(entry.itemId);
      if (def && def.slot === entry.slot) {
        this.equipped[entry.slot] = def;
        this.onVisualSlotChanged?.(entry.slot, def);
      }
    }
    const snap = this.getEquipmentSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public calculateEquipmentBonus(): EquipmentStatBonus {
    return calculateEquipmentBonus(this.equipped);
  }

  public getFinalStats(overrideBaseAttributes?: CharacterAttributeValues): FinalCharacterStats {
    const base = overrideBaseAttributes ?? this.progression.getSnapshot().attributes;
    return calculateFinalCharacterStats(
      base,
      this.calculateEquipmentBonus(),
      this.progression.config,
    );
  }

  public canEquip(
    itemId: string,
    targetSlot?: EquipmentSlotType,
    isPlayerDead = false,
  ): EquipmentActionResult {
    const playerLevel = this.progression.getSnapshot().level;
    const validation = EquipmentValidator.validateEquip({
      itemId,
      targetSlot,
      playerLevel,
      isPlayerDead,
      requireInInventory: true,
      inventory: this.inventory,
      equipmentDb: this.equipmentDb,
    });

    return {
      ok: validation.ok,
      slot: validation.equipment?.slot ?? null,
      itemId: validation.equipment?.id ?? itemId,
      replacedItemId: validation.equipment ? (this.equipped[validation.equipment.slot]?.id ?? null) : null,
      reason: validation.reason,
      message: validation.message,
    };
  }

  /**
   * Equips an equipment item by ID from Inventory into its matching slot (or validated `targetSlot`).
   * Atomically swaps any existing item in that slot back into Inventory without losing or duplicating items.
   */
  public equipItem(
    itemId: string,
    targetSlot?: EquipmentSlotType,
    isPlayerDead = false,
  ): EquipmentActionResult {
    if (this.disposed) {
      return this.fail(null, itemId, "INVALID_ITEM", "Hệ thống trang bị đã bị hủy.");
    }

    const playerLevel = this.progression.getSnapshot().level;
    const validation = EquipmentValidator.validateEquip({
      itemId,
      targetSlot,
      playerLevel,
      isPlayerDead,
      requireInInventory: true,
      inventory: this.inventory,
      equipmentDb: this.equipmentDb,
    });

    if (!validation.ok || !validation.equipment) {
      return this.fail(
        validation.equipment?.slot ?? null,
        itemId,
        validation.reason,
        validation.message,
      );
    }

    return this.executeAtomicEquip(validation.equipment, null);
  }

  /**
   * Equips an equipment item directly from a specific Inventory slot index.
   */
  public equipFromInventorySlot(
    slotIndex: number,
    isPlayerDead = false,
  ): EquipmentActionResult {
    if (this.disposed) {
      return this.fail(null, null, "INVALID_ITEM", "Hệ thống trang bị đã bị hủy.");
    }

    const invSlot = this.inventory.getItem(slotIndex);
    if (!invSlot || !invSlot.itemId || invSlot.quantity <= 0) {
      return this.fail(null, null, "NOT_IN_INVENTORY", "Ô túi đồ đang trống.");
    }

    const playerLevel = this.progression.getSnapshot().level;
    const validation = EquipmentValidator.validateEquip({
      itemId: invSlot.itemId,
      playerLevel,
      isPlayerDead,
      requireInInventory: true,
      inventory: this.inventory,
      equipmentDb: this.equipmentDb,
    });

    if (!validation.ok || !validation.equipment) {
      return this.fail(
        validation.equipment?.slot ?? null,
        invSlot.itemId,
        validation.reason,
        validation.message,
      );
    }

    return this.executeAtomicEquip(validation.equipment, slotIndex);
  }

  /**
   * Unequips an item from `slot` and returns it to Inventory.
   * Rejects cleanly and keeps gear equipped if Inventory is full.
   */
  public unequipItem(slot: EquipmentSlotType, isPlayerDead = false): EquipmentActionResult {
    if (this.disposed) {
      return this.fail(slot, null, "SLOT_EMPTY", "Hệ thống trang bị đã bị hủy.");
    }

    const validation = EquipmentValidator.validateUnequip({
      slot,
      equipped: this.equipped,
      isPlayerDead,
      inventory: this.inventory,
    });

    if (!validation.ok || !validation.equipment) {
      return this.fail(slot, validation.equipment?.id ?? null, validation.reason, validation.message);
    }

    const current = validation.equipment;
    const addRes = this.inventory.addItem(current.id, 1, true, false);
    if (!addRes.fullyAdded) {
      return this.fail(
        slot,
        current.id,
        "INVENTORY_FULL",
        `Túi đồ đã đầy — không thể tháo ${current.name}.`,
      );
    }

    this.equipped[slot] = null;
    this.onVisualSlotChanged?.(slot, null);

    const msg = `Đã tháo ${current.name} và đưa về túi đồ.`;
    this.setFeedback(msg, false);
    this.inventory.setFeedback(msg, false);
    this.emit();

    return {
      ok: true,
      slot,
      itemId: current.id,
      replacedItemId: null,
      reason: "OK",
      message: msg,
    };
  }

  public getEquipmentSnapshot(): EquipmentHUDState {
    const equippedMap = this.getEquippedMap();
    const bonus = calculateEquipmentBonus(equippedMap);
    const finalStats = this.getFinalStats();
    let equippedCount = 0;
    for (const slot of EQUIPMENT_SLOT_ORDER) {
      if (equippedMap[slot] !== null) {
        equippedCount++;
      }
    }

    const feedbackFresh =
      this.feedbackTimestamp !== null && Date.now() - this.feedbackTimestamp < 3200;

    return {
      equipped: equippedMap,
      bonus,
      finalStats,
      equippedCount,
      feedbackMessage: feedbackFresh ? this.feedbackMessage : null,
      feedbackIsError: feedbackFresh ? this.feedbackIsError : false,
      feedbackTimestamp: feedbackFresh ? this.feedbackTimestamp : null,
    };
  }

  public subscribe(listener: EquipmentChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public notifyProgressionChanged(): void {
    this.emit();
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.listeners.clear();
  }

  private executeAtomicEquip(
    equipment: EquipmentDefinition,
    fromSlotIndex: number | null,
  ): EquipmentActionResult {
    const slot = equipment.slot;
    const previous = this.equipped[slot];

    // Step 1: Remove exactly 1 item from Inventory
    const removeRes =
      fromSlotIndex !== null
        ? this.inventory.removeItemAtSlot(fromSlotIndex, 1)
        : this.inventory.removeItem(equipment.id, 1);

    if (!removeRes.success || removeRes.removed !== 1) {
      return this.fail(
        slot,
        equipment.id,
        "NOT_IN_INVENTORY",
        `Không tìm thấy ${equipment.name} trong túi đồ.`,
      );
    }

    // Step 2: If a previous item was equipped in this slot, return it safely to Inventory.
    // Because EQUIPMENT items are non-stackable (maxStack=1), Step 1 freed a slot even in a 30/30 bag.
    // Defensive rollback guarantees zero item loss or duplication if Inventory still cannot accept `previous`.
    if (previous) {
      const returnRes = this.inventory.addItem(previous.id, 1, true, false);
      if (!returnRes.fullyAdded) {
        // Atomic rollback: restore removed item back to Inventory and keep `previous` equipped
        this.inventory.addItem(equipment.id, 1, true, false);
        return this.fail(
          slot,
          equipment.id,
          "INVENTORY_FULL",
          `Túi đồ đã đầy — không thể đổi sang ${equipment.name}.`,
        );
      }
    }

    // Step 3: Commit new equipment & sync 3D visual
    this.equipped[slot] = equipment;
    this.onVisualSlotChanged?.(slot, equipment);

    const msg = previous
      ? `Đã trang bị ${equipment.name} (trả ${previous.name} về túi đồ).`
      : `Đã trang bị ${equipment.name}.`;
    this.setFeedback(msg, false);
    this.inventory.setFeedback(msg, false);
    this.emit();

    return {
      ok: true,
      slot,
      itemId: equipment.id,
      replacedItemId: previous?.id ?? null,
      reason: "OK",
      message: msg,
    };
  }

  private setFeedback(message: string, isError: boolean): void {
    this.feedbackMessage = message;
    this.feedbackIsError = isError;
    this.feedbackTimestamp = Date.now();
  }

  private fail(
    slot: EquipmentSlotType | null,
    itemId: string | null,
    reason: EquipmentActionResult["reason"],
    message: string,
  ): EquipmentActionResult {
    this.setFeedback(message, true);
    this.inventory.setFeedback(message, true);
    this.emit();
    return {
      ok: false,
      slot,
      itemId,
      replacedItemId: null,
      reason,
      message,
    };
  }

  private emit(): void {
    if (this.disposed) {
      return;
    }
    const snapshot = this.getEquipmentSnapshot();
    this.syncAdapter.onEquipmentChanged?.(snapshot);
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
