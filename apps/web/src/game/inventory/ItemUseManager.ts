import type { PlayerHealth } from "../combat/PlayerHealth";
import type { SkillResource } from "../skills/SkillResource";
import type { InventorySlot } from "./InventorySlot";
import type { ItemDatabase } from "./ItemDatabase";
import type { ItemUseResult } from "./types/Item.types";

/**
 * Executes consumable item effects against PlayerHealth and SkillResource.
 * Guarantees:
 * - Never uses items when player is DEAD
 * - Never uses HP potion when HP is already full
 * - Never uses MP potion when MP is already full
 * - Consumes exactly 1 item ONLY when effect succeeds
 */
export class ItemUseManager {
  private readonly itemDb: ItemDatabase;
  private readonly playerHealth: PlayerHealth;
  private readonly skillResource: SkillResource;

  constructor(
    itemDb: ItemDatabase,
    playerHealth: PlayerHealth,
    skillResource: SkillResource,
  ) {
    this.itemDb = itemDb;
    this.playerHealth = playerHealth;
    this.skillResource = skillResource;
  }

  public useFromSlot(slot: InventorySlot): ItemUseResult {
    if (slot.isEmpty()) {
      return {
        used: false,
        itemId: null,
        effectApplied: 0,
        reason: "EMPTY_SLOT",
        message: "Ô túi đồ đang trống.",
      };
    }

    const itemId = slot.getItemId();
    if (!itemId) {
      return {
        used: false,
        itemId: null,
        effectApplied: 0,
        reason: "EMPTY_SLOT",
        message: "Ô túi đồ đang trống.",
      };
    }

    const item = this.itemDb.getItem(itemId);
    if (!item) {
      return {
        used: false,
        itemId,
        effectApplied: 0,
        reason: "INVALID_ITEM",
        message: `Vật phẩm "${itemId}" không hợp lệ.`,
      };
    }

    if (item.type !== "CONSUMABLE" || !item.useEffect) {
      return {
        used: false,
        itemId: item.id,
        effectApplied: 0,
        reason: "NOT_CONSUMABLE",
        message: `${item.name} không phải vật phẩm tiêu hao.`,
      };
    }

    if (this.playerHealth.isDead()) {
      return {
        used: false,
        itemId: item.id,
        effectApplied: 0,
        reason: "PLAYER_DEAD",
        message: `Không thể dùng ${item.name} khi nhân vật đã DEAD.`,
      };
    }

    if (item.useEffect.kind === "HEAL_HP") {
      if (this.playerHealth.getCurrentHp() >= this.playerHealth.getMaxHp()) {
        return {
          used: false,
          itemId: item.id,
          effectApplied: 0,
          reason: "HP_FULL",
          message: `HP đã đầy (${this.playerHealth.getCurrentHp()}/${this.playerHealth.getMaxHp()}) — không cần dùng ${item.name}.`,
        };
      }
      const healed = this.playerHealth.heal(item.useEffect.amount);
      if (healed <= 0) {
        return {
          used: false,
          itemId: item.id,
          effectApplied: 0,
          reason: "HP_FULL",
          message: `HP đã đầy — không thể dùng ${item.name}.`,
        };
      }
      slot.removeQuantity(1);
      return {
        used: true,
        itemId: item.id,
        effectApplied: healed,
        reason: "OK",
        message: `Đã dùng ${item.name}: hồi +${healed} HP.`,
      };
    }

    // HEAL_MP
    if (this.skillResource.getCurrentMp() >= this.skillResource.maxMp - 1e-4) {
      return {
        used: false,
        itemId: item.id,
        effectApplied: 0,
        reason: "MP_FULL",
        message: `MP đã đầy (${Math.floor(this.skillResource.getCurrentMp())}/${this.skillResource.maxMp}) — không cần dùng ${item.name}.`,
      };
    }
    const restored = this.skillResource.restore(item.useEffect.amount, false);
    if (restored <= 0) {
      return {
        used: false,
        itemId: item.id,
        effectApplied: 0,
        reason: "MP_FULL",
        message: `MP đã đầy — không thể dùng ${item.name}.`,
      };
    }
    slot.removeQuantity(1);
    return {
      used: true,
      itemId: item.id,
      effectApplied: restored,
      reason: "OK",
      message: `Đã dùng ${item.name}: hồi +${restored} MP.`,
    };
  }
}
