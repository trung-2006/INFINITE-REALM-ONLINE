import { prisma, Prisma } from "@infinite-realm/database";
import { SERVER_ITEM_CATALOG } from "../config/gameCatalog.js";
import { AppError } from "../utils/errors.js";
import type { DbClient } from "./CharacterRepository.js";

export class InventoryRepository {
  public async getInventoryWithItems(characterId: string, db: DbClient = prisma) {
    return db.inventory.findUnique({
      where: { characterId },
      include: {
        items: { orderBy: { slotIndex: "asc" } },
      },
    });
  }

  /**
   * Atomically adds an item into the character's 30-slot inventory with stacking & maxStack rules.
   * Throws AppError(409, "INVENTORY_FULL") if all items cannot fit (safe for transaction rollback).
   */
  public async addItemStrict(
    characterId: string,
    itemId: string,
    quantity: number,
    metadata?: Record<string, unknown>,
    db: DbClient = prisma,
  ): Promise<void> {
    const spec = SERVER_ITEM_CATALOG[itemId];
    if (!spec) {
      throw new AppError(400, "INVALID_ITEM", `Item "${itemId}" không tồn tại trong Item Database.`);
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(400, "INVALID_QUANTITY", "Số lượng vật phẩm phải là số nguyên dương.");
    }

    const inventory = await this.getInventoryWithItems(characterId, db);
    if (!inventory) {
      throw new AppError(404, "INVENTORY_NOT_FOUND", "Không tìm thấy túi đồ nhân vật.");
    }

    const occupied = new Map(inventory.items.map((row) => [row.slotIndex, { ...row }]));

    // Pre-validate total available capacity BEFORE any DB writes so INVENTORY_FULL is 100% side-effect free
    let capacityNeeded = quantity;
    if (spec.stackable) {
      for (const row of inventory.items) {
        if (capacityNeeded <= 0) break;
        if (row.itemId === itemId && row.quantity < spec.maxStack) {
          capacityNeeded -= Math.min(capacityNeeded, spec.maxStack - row.quantity);
        }
      }
    }
    if (capacityNeeded > 0) {
      let emptySlots = 0;
      for (let slot = 0; slot < inventory.capacity; slot++) {
        if (!occupied.has(slot)) emptySlots += 1;
      }
      const perSlotCapacity = spec.stackable ? spec.maxStack : 1;
      if (emptySlots * perSlotCapacity < capacityNeeded) {
        throw new AppError(
          409,
          "INVENTORY_FULL",
          `Túi đồ đã đầy (${inventory.capacity} ô) — không thể thêm ${spec.name} ×${quantity}.`,
        );
      }
    }

    let remaining = quantity;

    // 1. Fill existing stacks if stackable
    if (spec.stackable) {
      for (const row of inventory.items) {
        if (remaining <= 0) break;
        if (row.itemId === itemId && row.quantity < spec.maxStack) {
          const addable = Math.min(remaining, spec.maxStack - row.quantity);
          await db.inventoryItem.update({
            where: { id: row.id },
            data: { quantity: row.quantity + addable },
          });
          remaining -= addable;
        }
      }
    }

    // 2. Place remaining into empty slots 0..(capacity - 1)
    for (let slot = 0; slot < inventory.capacity && remaining > 0; slot++) {
      if (occupied.has(slot)) {
        continue;
      }
      const addable = spec.stackable ? Math.min(remaining, spec.maxStack) : 1;
      await db.inventoryItem.create({
        data: {
          inventoryId: inventory.id,
          slotIndex: slot,
          itemId,
          quantity: addable,
          metadata: metadata ? (metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
        },
      });
      occupied.set(slot, {
        id: "",
        inventoryId: inventory.id,
        slotIndex: slot,
        itemId,
        quantity: addable,
        metadata: null,
        updatedAt: new Date(),
      });
      remaining -= addable;
    }

    if (remaining > 0) {
      throw new AppError(
        409,
        "INVENTORY_FULL",
        `Túi đồ đã đầy (${inventory.capacity} ô) — không thể thêm ${spec.name} ×${quantity}.`,
      );
    }
  }

  public async removeItemBySlot(
    characterId: string,
    slotIndex: number,
    quantity: number,
    db: DbClient = prisma,
  ): Promise<{ readonly itemId: string; readonly removed: number }> {
    if (!Number.isInteger(slotIndex) || slotIndex < 0) {
      throw new AppError(400, "INVALID_SLOT", "Vị trí ô túi đồ không hợp lệ.");
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError(400, "INVALID_QUANTITY", "Số lượng cần bỏ phải lớn hơn 0.");
    }

    const inventory = await this.getInventoryWithItems(characterId, db);
    if (!inventory) {
      throw new AppError(404, "INVENTORY_NOT_FOUND", "Không tìm thấy túi đồ nhân vật.");
    }
    if (slotIndex >= inventory.capacity) {
      throw new AppError(400, "INVALID_SLOT", `Vị trí ô vượt quá sức chứa (${inventory.capacity}).`);
    }

    const row = inventory.items.find((i) => i.slotIndex === slotIndex);
    if (!row || row.quantity < quantity) {
      throw new AppError(400, "INSUFFICIENT_ITEM", "Ô túi đồ không có đủ số lượng vật phẩm.");
    }

    if (row.quantity === quantity) {
      await db.inventoryItem.delete({ where: { id: row.id } });
    } else {
      await db.inventoryItem.update({
        where: { id: row.id },
        data: { quantity: row.quantity - quantity },
      });
    }

    return { itemId: row.itemId, removed: quantity };
  }

  public async removeOneByItemId(
    characterId: string,
    itemId: string,
    db: DbClient = prisma,
  ): Promise<number> {
    const inventory = await this.getInventoryWithItems(characterId, db);
    if (!inventory) {
      throw new AppError(404, "INVENTORY_NOT_FOUND", "Không tìm thấy túi đồ nhân vật.");
    }
    const row = inventory.items.find((i) => i.itemId === itemId && i.quantity > 0);
    if (!row) {
      throw new AppError(400, "ITEM_NOT_IN_INVENTORY", `Không tìm thấy "${itemId}" trong túi đồ.`);
    }
    if (row.quantity === 1) {
      await db.inventoryItem.delete({ where: { id: row.id } });
    } else {
      await db.inventoryItem.update({
        where: { id: row.id },
        data: { quantity: row.quantity - 1 },
      });
    }
    return row.slotIndex;
  }

  public async findFirstEmptySlot(characterId: string, db: DbClient = prisma): Promise<number | null> {
    const inventory = await this.getInventoryWithItems(characterId, db);
    if (!inventory) {
      return null;
    }
    const occupied = new Set(inventory.items.map((r) => r.slotIndex));
    for (let s = 0; s < inventory.capacity; s++) {
      if (!occupied.has(s)) return s;
    }
    return null;
  }
}
