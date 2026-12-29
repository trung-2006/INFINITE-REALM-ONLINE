export type ItemType = "CONSUMABLE" | "MATERIAL" | "EQUIPMENT" | "QUEST";

export type ItemRarity = "COMMON" | "UNCOMMON" | "RARE" | "EPIC" | "LEGENDARY";

export type ItemUseEffect =
  | { readonly kind: "HEAL_HP"; readonly amount: number }
  | { readonly kind: "HEAL_MP"; readonly amount: number };

export interface ItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly type: ItemType;
  readonly rarity: ItemRarity;
  readonly icon: string;
  readonly stackable: boolean;
  readonly maxStack: number;
  readonly sellValue: number;
  readonly useEffect?: ItemUseEffect;
}

export interface InventorySlotSnapshot {
  readonly slotIndex: number;
  readonly itemId: string | null;
  readonly quantity: number;
  readonly item: ItemDefinition | null;
}

export type InventoryAddFailReason =
  | "OK"
  | "INVALID_ITEM"
  | "INVALID_QUANTITY"
  | "INVENTORY_FULL"
  | "PARTIAL_FULL";

export interface InventoryAddResult {
  readonly added: number;
  readonly remaining: number;
  readonly fullyAdded: boolean;
  readonly reason: InventoryAddFailReason;
  readonly message: string;
}

export type InventoryRemoveFailReason =
  | "OK"
  | "INVALID_ITEM"
  | "INVALID_SLOT"
  | "EMPTY_SLOT"
  | "INVALID_QUANTITY"
  | "INSUFFICIENT_QUANTITY";

export interface InventoryRemoveResult {
  readonly removed: number;
  readonly success: boolean;
  readonly reason: InventoryRemoveFailReason;
  readonly message: string;
}

export type ItemUseFailReason =
  | "OK"
  | "INVALID_SLOT"
  | "EMPTY_SLOT"
  | "INVALID_ITEM"
  | "NOT_CONSUMABLE"
  | "PLAYER_DEAD"
  | "HP_FULL"
  | "MP_FULL";

export interface ItemUseResult {
  readonly used: boolean;
  readonly itemId: string | null;
  readonly effectApplied: number;
  readonly reason: ItemUseFailReason;
  readonly message: string;
}

export interface LootTableEntry {
  readonly itemId: string;
  readonly dropChance: number; // 0..1
  readonly minQuantity: number;
  readonly maxQuantity: number;
}

export interface LootTableConfig {
  readonly enemyPreset: string;
  readonly entries: readonly LootTableEntry[];
}

export interface RolledLootItem {
  readonly itemId: string;
  readonly quantity: number;
}

export interface NearbyLootInfo {
  readonly dropId: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly icon: string;
  readonly rarity: ItemRarity;
  readonly quantity: number;
  readonly distance: number;
  readonly promptText: string;
}

export interface LootPickupResult {
  readonly pickedUp: boolean;
  readonly dropId: string | null;
  readonly itemId: string | null;
  readonly quantityPicked: number;
  readonly quantityRemainingOnGround: number;
  readonly reason: "OK" | "NO_LOOT" | "OUT_OF_RANGE" | "NO_LOS" | "INVENTORY_FULL" | "PARTIAL_PICKUP";
  readonly message: string;
}

export interface InventoryHUDState {
  readonly capacity: number;
  readonly usedSlots: number;
  readonly isFull: boolean;
  readonly gold: number;
  readonly slots: readonly InventorySlotSnapshot[];
  readonly feedbackMessage: string | null;
  readonly feedbackIsError: boolean;
  readonly feedbackTimestamp: number | null;
  readonly activeDropCount: number;
}

/**
 * Future seam for PostgreSQL/Prisma persistence and multiplayer inventory sync.
 * Task 010 runs strictly in client-prototype mode.
 */
export interface IInventoryPersistenceAdapter {
  readonly mode: "client-prototype";
  onInventoryChanged?: (snapshot: InventoryHUDState) => void;
}

/**
 * Future seam for server-authoritative loot generation & pickup validation.
 * Task 010 runs strictly in client-prototype mode.
 */
export interface ILootAuthority {
  readonly mode: "client-prototype";
  onLootSpawned?: (dropId: string, itemId: string, quantity: number) => void;
  onLootPickedUp?: (dropId: string, itemId: string, quantity: number) => void;
}
