import type { ServerWorldInteractResultDTO, WorldInteractableDefinition } from "@infinite-realm/shared";
import type { ActiveLoreModal, WorldInteractionToast } from "./WorldInteractionTypes";

/**
 * Manages transient visual/HUD feedback for world interactions (toasts & lore inspection modal)
 * with automatic expiration and zero Babylon mesh/observer allocations.
 */
export class WorldInteractionFeedback {
  private activeLore: ActiveLoreModal | null = null;
  private toast: WorldInteractionToast | null = null;
  private toastSeq = 0;

  public showResult(
    def: WorldInteractableDefinition,
    result: ServerWorldInteractResultDTO,
    nowMs = Date.now(),
  ): void {
    const parts: string[] = [];
    if (result.expGained > 0) parts.push(`+${result.expGained} EXP`);
    if (result.goldGained > 0) parts.push(`+${result.goldGained} Gold`);
    for (const item of result.items) {
      parts.push(`${item.itemName} ×${item.quantity}`);
    }

    this.toast = {
      id: `wtoast_${++this.toastSeq}`,
      title:
        def.kind === "EXPLORATION_POINT"
          ? `Khám phá mới: ${def.name}`
          : def.kind === "TREASURE_CHEST"
            ? `Đã mở: ${def.name}`
            : `Thu thập: ${def.name}`,
      detail: parts.length > 0 ? parts.join(" · ") : "Tương tác thành công",
      tone: "success",
      items: result.items,
      expiresAt: nowMs + 4200,
    };

    if (result.loreTitle && result.loreBody) {
      this.activeLore = {
        interactableId: def.id,
        title: result.loreTitle,
        body: result.loreBody,
        subtitle: def.subtitle,
        firstDiscovery: result.firstDiscovery,
        expGained: result.expGained,
        goldGained: result.goldGained,
      };
    }
  }

  public showNotice(
    title: string,
    detail: string,
    tone: "info" | "warning" = "info",
    nowMs = Date.now(),
  ): void {
    this.toast = {
      id: `wtoast_${++this.toastSeq}`,
      title,
      detail,
      tone,
      expiresAt: nowMs + 3000,
    };
  }

  public closeLore(): void {
    this.activeLore = null;
  }

  public getActiveLore(): ActiveLoreModal | null {
    return this.activeLore;
  }

  public getToast(nowMs = Date.now()): WorldInteractionToast | null {
    if (this.toast && nowMs >= this.toast.expiresAt) {
      this.toast = null;
    }
    return this.toast;
  }

  public reset(): void {
    this.activeLore = null;
    this.toast = null;
  }
}
