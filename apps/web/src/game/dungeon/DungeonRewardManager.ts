import type { InventoryManager } from "../inventory/InventoryManager";
import type { ProgressionManager } from "../progression/ProgressionManager";
import type {
  DungeonRewardHUDState,
  DungeonRewardItemPreview,
  DungeonRewardSpec,
} from "./types/Dungeon.types";

export interface DungeonRewardClaimResult {
  readonly ok: boolean;
  readonly reason: "OK" | "ALREADY_CLAIMED" | "INVENTORY_FULL" | "NO_REWARD" | "PLAYER_DEAD";
  readonly message: string;
  readonly expGained: number;
  readonly goldGained: number;
  readonly levelsGained: number;
  readonly newLevel: number;
  readonly attributePointsGained: number;
}

/**
 * Handles atomic Dungeon completion reward granting:
 * - Single-claim guard per instance (cannot claim twice)
 * - Pre-flight bag capacity validation across ALL reward items (so nothing is lost or partially granted)
 * - Strictly passes emitCollectEvent = false (Task 012-A isolation rule) so direct dungeon reward
 *   items never falsely increment COLLECT_ITEM quest objectives
 * - Rollback safety if any item insertion unexpectedly fails
 */
export class DungeonRewardManager {
  private readonly progression: ProgressionManager;
  private readonly inventory: InventoryManager;

  private activeRewardSpec: DungeonRewardSpec | null = null;
  private claimed = false;
  private lastClaimError: string | null = null;

  constructor(progression: ProgressionManager, inventory: InventoryManager) {
    this.progression = progression;
    this.inventory = inventory;
  }

  public prepareForDungeon(spec: DungeonRewardSpec | null): void {
    this.activeRewardSpec = spec;
    this.claimed = false;
    this.lastClaimError = null;
  }

  public isClaimed(): boolean {
    return this.claimed;
  }

  public canFitAllRewardItems(spec: DungeonRewardSpec): boolean {
    if (spec.items.length === 0) {
      return true;
    }
    const snapshot = this.inventory.getInventorySnapshot();
    const simSlots = snapshot.slots.map((s) => ({
      itemId: s.itemId,
      quantity: s.quantity,
    }));

    for (const rewardItem of spec.items) {
      const def = this.inventory.itemDb.getItem(rewardItem.itemId);
      if (!def || rewardItem.quantity <= 0) {
        return false;
      }
      let remaining = rewardItem.quantity;

      if (def.stackable) {
        for (const slot of simSlots) {
          if (slot.itemId === def.id && slot.quantity < def.maxStack) {
            const addable = Math.min(remaining, def.maxStack - slot.quantity);
            slot.quantity += addable;
            remaining -= addable;
            if (remaining <= 0) {
              break;
            }
          }
        }
      }

      for (const slot of simSlots) {
        if (remaining <= 0) {
          break;
        }
        if (slot.itemId === null) {
          const addable = def.stackable ? Math.min(remaining, def.maxStack) : 1;
          slot.itemId = def.id;
          slot.quantity = addable;
          remaining -= addable;
        }
      }

      if (remaining > 0) {
        return false;
      }
    }

    return true;
  }

  public claimRewards(isPlayerDead = false): DungeonRewardClaimResult {
    if (!this.activeRewardSpec) {
      return {
        ok: false,
        reason: "NO_REWARD",
        message: "Không có phần thưởng Dungeon để nhận.",
        expGained: 0,
        goldGained: 0,
        levelsGained: 0,
        newLevel: this.progression.getSnapshot().level,
        attributePointsGained: 0,
      };
    }

    if (this.claimed) {
      return {
        ok: false,
        reason: "ALREADY_CLAIMED",
        message: "Phần thưởng Dungeon đã được nhận trước đó.",
        expGained: 0,
        goldGained: 0,
        levelsGained: 0,
        newLevel: this.progression.getSnapshot().level,
        attributePointsGained: 0,
      };
    }

    if (isPlayerDead) {
      const msg = "Không thể nhận thưởng khi nhân vật đang DEAD.";
      this.lastClaimError = msg;
      return {
        ok: false,
        reason: "PLAYER_DEAD",
        message: msg,
        expGained: 0,
        goldGained: 0,
        levelsGained: 0,
        newLevel: this.progression.getSnapshot().level,
        attributePointsGained: 0,
      };
    }

    if (!this.canFitAllRewardItems(this.activeRewardSpec)) {
      const msg = "Túi đồ không đủ chỗ trống! Hãy dọn túi đồ rồi nhấn Nhận thưởng lại.";
      this.lastClaimError = msg;
      return {
        ok: false,
        reason: "INVENTORY_FULL",
        message: msg,
        expGained: 0,
        goldGained: 0,
        levelsGained: 0,
        newLevel: this.progression.getSnapshot().level,
        attributePointsGained: 0,
      };
    }

    // 1. Add all items atomically with emitCollectEvent = false (Task 012-A isolation guarantee)
    const addedRollback: { itemId: string; quantity: number }[] = [];
    for (const rewardItem of this.activeRewardSpec.items) {
      const res = this.inventory.addItem(rewardItem.itemId, rewardItem.quantity, true, false);
      if (res.added < rewardItem.quantity) {
        if (res.added > 0) {
          addedRollback.push({ itemId: rewardItem.itemId, quantity: res.added });
        }
        for (const rb of addedRollback) {
          this.inventory.removeItem(rb.itemId, rb.quantity);
        }
        const msg = "Túi đồ không đủ chỗ cho toàn bộ phần thưởng Dungeon.";
        this.lastClaimError = msg;
        return {
          ok: false,
          reason: "INVENTORY_FULL",
          message: msg,
          expGained: 0,
          goldGained: 0,
          levelsGained: 0,
          newLevel: this.progression.getSnapshot().level,
          attributePointsGained: 0,
        };
      }
      addedRollback.push({ itemId: rewardItem.itemId, quantity: res.added });
    }

    // 2. Grant Gold & EXP only after all items succeed
    const goldGained =
      this.activeRewardSpec.gold > 0 ? this.inventory.addGold(this.activeRewardSpec.gold) : 0;

    let expGained = 0;
    let levelsGained = 0;
    let newLevel = this.progression.getSnapshot().level;
    let attributePointsGained = 0;
    if (this.activeRewardSpec.exp > 0) {
      const expRes = this.progression.grantExp(this.activeRewardSpec.exp, false);
      expGained = expRes.expGained;
      levelsGained = expRes.levelsGained;
      newLevel = expRes.newLevel;
      attributePointsGained = expRes.attributePointsGained;
    }

    this.claimed = true;
    this.lastClaimError = null;

    const itemSummary = this.activeRewardSpec.items
      .map((entry) => {
        const def = this.inventory.itemDb.getItem(entry.itemId);
        return `${def?.name ?? entry.itemId} ×${entry.quantity}`;
      })
      .join(", ");

    return {
      ok: true,
      reason: "OK",
      message: `Nhận thưởng Dungeon: +${expGained} EXP, +${goldGained} Gold, ${itemSummary}!`,
      expGained,
      goldGained,
      levelsGained,
      newLevel,
      attributePointsGained,
    };
  }

  public getHUDState(): DungeonRewardHUDState | null {
    if (!this.activeRewardSpec) {
      return null;
    }
    const items: DungeonRewardItemPreview[] = this.activeRewardSpec.items.map((entry) => {
      const def = this.inventory.itemDb.getItem(entry.itemId);
      return {
        itemId: entry.itemId,
        name: def?.name ?? entry.itemId,
        icon: def?.icon ?? "🎁",
        rarity: def?.rarity ?? "COMMON",
        quantity: entry.quantity,
      };
    });
    return {
      exp: this.activeRewardSpec.exp,
      gold: this.activeRewardSpec.gold,
      items,
      claimed: this.claimed,
      claimError: this.lastClaimError,
    };
  }
}
