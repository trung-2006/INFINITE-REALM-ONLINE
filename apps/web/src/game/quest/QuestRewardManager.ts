import type { EquipmentManager } from "../equipment/EquipmentManager";
import type { InventoryManager } from "../inventory/InventoryManager";
import type { ProgressionManager } from "../progression/ProgressionManager";
import { QuestValidator } from "./QuestValidator";
import type { QuestDefinition } from "./types/Quest.types";

export interface QuestRewardGrantResult {
  readonly ok: boolean;
  readonly reason: "OK" | "INVENTORY_FULL";
  readonly expGranted: number;
  readonly goldGranted: number;
  readonly levelsGained: number;
  readonly itemsGranted: readonly { readonly itemId: string; readonly quantity: number }[];
  readonly message: string;
}

/**
 * Atomic Quest Reward transaction manager.
 * Guarantees:
 * - Pre-checks Inventory capacity for ALL reward items before granting any EXP, Gold, or items
 * - Defensive rollback if an item insertion fails so zero partial rewards are ever left behind
 * - Routes strictly through ProgressionManager, InventoryManager, and EquipmentManager
 */
export class QuestRewardManager {
  private readonly progression: ProgressionManager;
  private readonly inventory: InventoryManager;
  private readonly equipment?: EquipmentManager;

  constructor(
    progression: ProgressionManager,
    inventory: InventoryManager,
    equipment?: EquipmentManager,
  ) {
    this.progression = progression;
    this.inventory = inventory;
    this.equipment = equipment;
  }

  public grantRewardsAtomically(quest: QuestDefinition): QuestRewardGrantResult {
    const { exp, gold, items } = quest.rewards;

    // Step 1: Atomic pre-flight check for all reward items
    if (!QuestValidator.canInventoryFitAllRewards(this.inventory, items)) {
      return {
        ok: false,
        reason: "INVENTORY_FULL",
        expGranted: 0,
        goldGranted: 0,
        levelsGained: 0,
        itemsGranted: [],
        message: `Túi đồ đã đầy — không thể nhận vật phẩm thưởng của "${quest.name}".`,
      };
    }

    // Step 2: Insert all reward items (emitCollectEvent = false so reward items NEVER trigger COLLECT_ITEM)
    const addedSoFar: { itemId: string; quantity: number }[] = [];
    for (const rewardItem of items) {
      const addRes = this.inventory.addItem(rewardItem.itemId, rewardItem.quantity, true, false);
      if (!addRes.fullyAdded) {
        if (addRes.added > 0) {
          this.inventory.removeItem(rewardItem.itemId, addRes.added);
        }
        for (const prev of addedSoFar) {
          this.inventory.removeItem(prev.itemId, prev.quantity);
        }
        return {
          ok: false,
          reason: "INVENTORY_FULL",
          expGranted: 0,
          goldGranted: 0,
          levelsGained: 0,
          itemsGranted: [],
          message: `Túi đồ đã đầy — đã giữ nguyên trạng thái chờ nhận thưởng cho "${quest.name}".`,
        };
      }
      addedSoFar.push({ itemId: rewardItem.itemId, quantity: addRes.added });
    }

    // Step 3: Grant Gold
    const goldGranted = gold > 0 ? this.inventory.addGold(gold) : 0;

    // Step 4: Grant EXP (triggers progression listeners & level-up naturally)
    let expGranted = 0;
    let levelsGained = 0;
    if (exp > 0) {
      const expRes = this.progression.grantExp(exp, false);
      expGranted = expRes.expGained;
      levelsGained = expRes.levelsGained;
    }

    // Step 5: Keep equipment panel snapshot synced in case level-up unlocked gear requirements
    if (levelsGained > 0) {
      this.equipment?.notifyProgressionChanged();
    }

    const parts: string[] = [];
    if (expGranted > 0) parts.push(`+${expGranted} EXP`);
    if (goldGranted > 0) parts.push(`+${goldGranted} Gold`);
    for (const g of addedSoFar) {
      const name = this.inventory.itemDb.getItem(g.itemId)?.name ?? g.itemId;
      parts.push(`${name} ×${g.quantity}`);
    }

    return {
      ok: true,
      reason: "OK",
      expGranted,
      goldGranted,
      levelsGained,
      itemsGranted: addedSoFar,
      message: `Nhận thưởng "${quest.name}": ${parts.join(" · ")}`,
    };
  }
}
