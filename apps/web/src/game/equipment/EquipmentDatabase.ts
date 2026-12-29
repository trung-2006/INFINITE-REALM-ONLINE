import type { ItemDefinition } from "../inventory/types/Item.types";
import { EQUIPMENT_CONFIGS } from "./config/EquipmentConfig";
import type { EquipmentDefinition, EquipmentSlotType } from "./types/Equipment.types";

/**
 * Read-only registry for all Equipment definitions.
 * Also converts equipment records to Inventory-compatible ItemDefinition entries
 * so ItemDatabase stays synchronized with zero duplication.
 */
export class EquipmentDatabase {
  private readonly byId = new Map<string, EquipmentDefinition>();

  constructor(definitions: readonly EquipmentDefinition[] = EQUIPMENT_CONFIGS) {
    for (const def of definitions) {
      if (this.byId.has(def.id)) {
        console.warn(`[equipment] Duplicate equipment id "${def.id}" ignored.`);
        continue;
      }
      this.byId.set(def.id, def);
    }
  }

  public getEquipment(itemId: string): EquipmentDefinition | null {
    return this.byId.get(itemId) ?? null;
  }

  public isEquipment(itemId: string): boolean {
    return this.byId.has(itemId);
  }

  public getAllEquipment(): readonly EquipmentDefinition[] {
    return Array.from(this.byId.values());
  }

  public getBySlot(slot: EquipmentSlotType): readonly EquipmentDefinition[] {
    return this.getAllEquipment().filter((e) => e.slot === slot);
  }

  public toItemDefinitions(): readonly ItemDefinition[] {
    return this.getAllEquipment().map((eq) => ({
      id: eq.id,
      name: eq.name,
      description: eq.description,
      type: "EQUIPMENT" as const,
      rarity: eq.rarity,
      icon: eq.icon,
      stackable: false,
      maxStack: 1,
      sellValue: eq.sellValue,
    }));
  }
}

export const DEFAULT_EQUIPMENT_DATABASE = new EquipmentDatabase();
