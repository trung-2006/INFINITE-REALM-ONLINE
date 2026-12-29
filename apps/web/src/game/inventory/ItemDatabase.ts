import { DEFAULT_EQUIPMENT_DATABASE } from "../equipment/EquipmentDatabase";
import { ITEM_CONFIGS } from "./config/ItemConfig";
import type { ItemDefinition } from "./types/Item.types";

/**
 * Read-only registry of all valid game items (Consumables, Materials, Equipment, Quest).
 * Automatically includes Equipment definitions from EquipmentDatabase with zero duplication.
 */
export class ItemDatabase {
  private readonly itemsById = new Map<string, ItemDefinition>();

  constructor(
    definitions: readonly ItemDefinition[] = [
      ...ITEM_CONFIGS,
      ...DEFAULT_EQUIPMENT_DATABASE.toItemDefinitions(),
    ],
  ) {
    for (const def of definitions) {
      if (this.itemsById.has(def.id)) {
        console.warn(`[inventory] Duplicate item definition id "${def.id}" ignored.`);
        continue;
      }
      this.itemsById.set(def.id, def);
    }
  }

  public getItem(itemId: string): ItemDefinition | null {
    return this.itemsById.get(itemId) ?? null;
  }

  public hasItem(itemId: string): boolean {
    return this.itemsById.has(itemId);
  }

  public getAllItems(): readonly ItemDefinition[] {
    return Array.from(this.itemsById.values());
  }
}

export const DEFAULT_ITEM_DATABASE = new ItemDatabase();
