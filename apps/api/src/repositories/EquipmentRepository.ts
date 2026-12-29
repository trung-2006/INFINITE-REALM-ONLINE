import { EquipmentSlot, prisma } from "@infinite-realm/database";
import type { EquipmentSlotDTO } from "@infinite-realm/shared";
import { SERVER_ITEM_CATALOG } from "../config/gameCatalog.js";
import { AppError } from "../utils/errors.js";
import type { DbClient } from "./CharacterRepository.js";
import { InventoryRepository } from "./InventoryRepository.js";

const VALID_SLOTS = new Set<string>(Object.values(EquipmentSlot));

export class EquipmentRepository {
  private readonly inventoryRepo = new InventoryRepository();

  public async listEquipped(characterId: string, db: DbClient = prisma) {
    return db.equipment.findMany({
      where: { characterId },
    });
  }

  /**
   * Authoritatively equips an item from the character's inventory into its matching slot:
   * - Validates item exists in Item Catalog and is type EQUIPMENT
   * - Validates slot matches item's equipment.slot (cannot equip helmet into WEAPON slot)
   * - Validates character.progression.level >= item.equipment.requiredLevel
   * - Atomically swaps previous equipped item back into inventory (no item loss, no duplication)
   */
  public async equipFromInventory(
    characterId: string,
    itemId: string,
    expectedSlot: EquipmentSlotDTO | undefined,
    characterLevel: number,
    db: DbClient = prisma,
  ): Promise<void> {
    const spec = SERVER_ITEM_CATALOG[itemId];
    if (!spec || spec.type !== "EQUIPMENT" || !spec.equipment) {
      throw new AppError(400, "NOT_EQUIPMENT", `Vật phẩm "${itemId}" không phải trang bị hợp lệ.`);
    }

    const targetSlot = spec.equipment.slot;
    if (expectedSlot && expectedSlot !== targetSlot) {
      throw new AppError(
        400,
        "SLOT_MISMATCH",
        `${spec.name} chỉ có thể trang bị vào ô ${targetSlot}, không thể lắp vào ${expectedSlot}.`,
      );
    }

    if (characterLevel < spec.equipment.requiredLevel) {
      throw new AppError(
        400,
        "LEVEL_TOO_LOW",
        `${spec.name} yêu cầu Level ${spec.equipment.requiredLevel} (hiện tại Level ${characterLevel}).`,
      );
    }

    // 1. Remove exactly 1 copy of the new gear from inventory (guarantees player owns it)
    await this.inventoryRepo.removeOneByItemId(characterId, itemId, db);

    // 2. Check if slot already holds an item -> return old gear cleanly into inventory
    const existing = await db.equipment.findUnique({
      where: {
        characterId_slot: {
          characterId,
          slot: targetSlot as EquipmentSlot,
        },
      },
    });

    if (existing) {
      await db.equipment.update({
        where: { id: existing.id },
        data: { itemId, equippedAt: new Date() },
      });
      await this.inventoryRepo.addItemStrict(characterId, existing.itemId, 1, undefined, db);
    } else {
      await db.equipment.create({
        data: {
          characterId,
          slot: targetSlot as EquipmentSlot,
          itemId,
        },
      });
    }
  }

  /**
   * Authoritatively unequips a slot back into inventory.
   * Rejects cleanly (preserving equipped state) if inventory has no empty slot.
   */
  public async unequipSlot(
    characterId: string,
    slot: EquipmentSlotDTO,
    db: DbClient = prisma,
  ): Promise<void> {
    if (!VALID_SLOTS.has(slot)) {
      throw new AppError(400, "INVALID_SLOT", `Slot trang bị "${slot}" không hợp lệ.`);
    }

    const existing = await db.equipment.findUnique({
      where: {
        characterId_slot: {
          characterId,
          slot: slot as EquipmentSlot,
        },
      },
    });

    if (!existing) {
      throw new AppError(404, "SLOT_EMPTY", `Ô trang bị ${slot} hiện đang trống.`);
    }

    // Ensure inventory has room BEFORE removing equipment
    const emptySlot = await this.inventoryRepo.findFirstEmptySlot(characterId, db);
    if (emptySlot === null) {
      throw new AppError(409, "INVENTORY_FULL", "Túi đồ đã đầy — không thể tháo trang bị.");
    }

    await db.equipment.delete({ where: { id: existing.id } });
    await this.inventoryRepo.addItemStrict(characterId, existing.itemId, 1, undefined, db);
  }
}
