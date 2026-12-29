import type { InventoryManager } from "../inventory/InventoryManager";
import type {
  QuestActionReason,
  QuestDefinition,
  QuestRewardItem,
  QuestStatus,
} from "./types/Quest.types";

export interface QuestValidationResult {
  readonly ok: boolean;
  readonly reason: QuestActionReason;
  readonly message: string;
}

/**
 * Pure validation helper for Quest prerequisites, acceptance, and atomic reward claiming.
 */
export class QuestValidator {
  public static arePrerequisitesMet(
    quest: QuestDefinition,
    statuses: ReadonlyMap<string, QuestStatus>,
  ): boolean {
    for (const prereqId of quest.prerequisiteQuestIds) {
      const st = statuses.get(prereqId);
      if (st !== "COMPLETED" && st !== "CLAIMED") {
        return false;
      }
    }
    return true;
  }

  public static canAccept(params: {
    readonly quest: QuestDefinition | null;
    readonly currentStatus: QuestStatus | null;
    readonly statuses: ReadonlyMap<string, QuestStatus>;
    readonly playerLevel: number;
    readonly isPlayerDead: boolean;
  }): QuestValidationResult {
    const { quest, currentStatus, statuses, playerLevel, isPlayerDead } = params;

    if (!quest || !currentStatus) {
      return { ok: false, reason: "NOT_FOUND", message: "Nhiệm vụ không tồn tại." };
    }
    if (isPlayerDead) {
      return {
        ok: false,
        reason: "PLAYER_DEAD",
        message: "Không thể nhận nhiệm vụ khi nhân vật đang DEAD.",
      };
    }
    if (currentStatus === "ACTIVE" || currentStatus === "COMPLETED") {
      return {
        ok: false,
        reason: "ALREADY_ACTIVE",
        message: `Bạn đã nhận nhiệm vụ "${quest.name}" rồi.`,
      };
    }
    if (currentStatus === "CLAIMED") {
      return {
        ok: false,
        reason: "ALREADY_CLAIMED",
        message: `Nhiệm vụ "${quest.name}" đã được hoàn thành và nhận thưởng.`,
      };
    }
    if (currentStatus === "LOCKED" || !this.arePrerequisitesMet(quest, statuses)) {
      return {
        ok: false,
        reason: "LOCKED",
        message: `Cần hoàn thành các nhiệm vụ tiên quyết trước khi nhận "${quest.name}".`,
      };
    }
    if (playerLevel < quest.requiredLevel) {
      return {
        ok: false,
        reason: "LEVEL_TOO_LOW",
        message: `Nhiệm vụ "${quest.name}" yêu cầu Level ${quest.requiredLevel}.`,
      };
    }

    return { ok: true, reason: "OK", message: "OK" };
  }

  /**
   * Simulates whether ALL reward items can fit simultaneously in Inventory without mutating state.
   */
  public static canInventoryFitAllRewards(
    inventory: InventoryManager,
    rewardItems: readonly QuestRewardItem[],
  ): boolean {
    if (rewardItems.length === 0) {
      return true;
    }

    const snap = inventory.getInventorySnapshot();
    const simSlots = snap.slots.map((s) => ({
      itemId: s.itemId,
      quantity: s.quantity,
    }));

    for (const reward of rewardItems) {
      const def = inventory.itemDb.getItem(reward.itemId);
      if (!def || reward.quantity <= 0) {
        return false;
      }
      const maxStack = def.stackable ? Math.max(1, def.maxStack) : 1;
      let remaining = reward.quantity;

      if (def.stackable) {
        for (const s of simSlots) {
          if (remaining <= 0) break;
          if (s.itemId === def.id && s.quantity < maxStack) {
            const add = Math.min(maxStack - s.quantity, remaining);
            s.quantity += add;
            remaining -= add;
          }
        }
      }

      for (const s of simSlots) {
        if (remaining <= 0) break;
        if (s.itemId === null || s.quantity <= 0) {
          const add = Math.min(maxStack, remaining);
          s.itemId = def.id;
          s.quantity = add;
          remaining -= add;
        }
      }

      if (remaining > 0) {
        return false;
      }
    }

    return true;
  }

  public static canClaim(params: {
    readonly quest: QuestDefinition | null;
    readonly currentStatus: QuestStatus | null;
    readonly allObjectivesCompleted: boolean;
    readonly isPlayerDead: boolean;
    readonly inventory: InventoryManager;
  }): QuestValidationResult {
    const { quest, currentStatus, allObjectivesCompleted, isPlayerDead, inventory } = params;

    if (!quest || !currentStatus) {
      return { ok: false, reason: "NOT_FOUND", message: "Nhiệm vụ không tồn tại." };
    }
    if (isPlayerDead) {
      return {
        ok: false,
        reason: "PLAYER_DEAD",
        message: "Không thể nhận thưởng khi nhân vật đang DEAD.",
      };
    }
    if (currentStatus === "CLAIMED") {
      return {
        ok: false,
        reason: "ALREADY_CLAIMED",
        message: `Phần thưởng của "${quest.name}" đã được nhận trước đó.`,
      };
    }
    if (currentStatus !== "COMPLETED" || !allObjectivesCompleted) {
      return {
        ok: false,
        reason: "NOT_COMPLETED",
        message: `Bạn chưa hoàn thành tất cả mục tiêu của "${quest.name}".`,
      };
    }
    if (!this.canInventoryFitAllRewards(inventory, quest.rewards.items)) {
      return {
        ok: false,
        reason: "INVENTORY_FULL",
        message: `Túi đồ đã đầy — hãy dọn chỗ trống để nhận vật phẩm thưởng của "${quest.name}".`,
      };
    }

    return { ok: true, reason: "OK", message: "OK" };
  }
}
