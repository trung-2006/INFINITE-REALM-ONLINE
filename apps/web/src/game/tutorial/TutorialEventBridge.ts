import type { Floor1TutorialStepId } from "@infinite-realm/shared";
import type { ClientUxObservations, TutorialNotificationItem } from "./TutorialTypes";

const NOTIFICATION_DURATION_MS = 4500;

/**
 * Tracks lightweight non-blocking client UX milestones (WASD, Camera, B/V/J, Combat)
 * and maintains a deduplicated single-slot notification queue so tutorials NEVER
 * spam repeated or stacked popups.
 */
export class TutorialEventBridge {
  private ux: ClientUxObservations = {
    movedWasd: false,
    rotatedCamera: false,
    sprinted: false,
    jumped: false,
    openedInventory: false,
    openedEquipment: false,
    openedQuestJournal: false,
    engagedCombat: false,
    visitedZoneIds: ["STARTING_CITY"],
  };

  private readonly shownNotificationIds = new Set<string>();
  private activeNotification: TutorialNotificationItem | null = null;
  private clearTimer: ReturnType<typeof setTimeout> | null = null;
  private onChangeCallback: (() => void) | null = null;

  public setOnChange(cb: (() => void) | null): void {
    this.onChangeCallback = cb;
  }

  public getUxObservations(): ClientUxObservations {
    return this.ux;
  }

  public reset(): void {
    this.clearNotificationTimer();
    this.activeNotification = null;
    this.shownNotificationIds.clear();
    this.ux = {
      movedWasd: false,
      rotatedCamera: false,
      sprinted: false,
      jumped: false,
      openedInventory: false,
      openedEquipment: false,
      openedQuestJournal: false,
      engagedCombat: false,
      visitedZoneIds: ["STARTING_CITY"],
    };
  }

  public markInitialCompletedStepsAsNotified(stepIds: readonly Floor1TutorialStepId[]): void {
    for (const id of stepIds) {
      this.shownNotificationIds.add(`step:${id}`);
    }
  }

  public recordMovement(input: {
    readonly moved: boolean;
    readonly sprinted: boolean;
    readonly jumped: boolean;
    readonly zoneId: string;
  }): boolean {
    let changed = false;
    const nextVisited = this.ux.visitedZoneIds.includes(input.zoneId)
      ? this.ux.visitedZoneIds
      : [...this.ux.visitedZoneIds, input.zoneId];

    if (
      (input.moved && !this.ux.movedWasd) ||
      (input.sprinted && !this.ux.sprinted) ||
      (input.jumped && !this.ux.jumped) ||
      nextVisited !== this.ux.visitedZoneIds
    ) {
      this.ux = {
        ...this.ux,
        movedWasd: this.ux.movedWasd || input.moved,
        sprinted: this.ux.sprinted || input.sprinted,
        jumped: this.ux.jumped || input.jumped,
        visitedZoneIds: nextVisited,
      };
      changed = true;
    }
    return changed;
  }

  public recordCameraRotated(): boolean {
    if (this.ux.rotatedCamera) return false;
    this.ux = { ...this.ux, rotatedCamera: true };
    return true;
  }

  public recordPanelOpened(panel: "INVENTORY" | "EQUIPMENT" | "QUEST"): boolean {
    if (panel === "INVENTORY" && !this.ux.openedInventory) {
      this.ux = { ...this.ux, openedInventory: true };
      return true;
    }
    if (panel === "EQUIPMENT" && !this.ux.openedEquipment) {
      this.ux = { ...this.ux, openedEquipment: true };
      return true;
    }
    if (panel === "QUEST" && !this.ux.openedQuestJournal) {
      this.ux = { ...this.ux, openedQuestJournal: true };
      return true;
    }
    return false;
  }

  public recordCombatEngagement(): boolean {
    if (this.ux.engagedCombat) return false;
    this.ux = { ...this.ux, engagedCombat: true };
    return true;
  }

  public pushNotificationOnce(item: Omit<TutorialNotificationItem, "createdAt">): boolean {
    if (this.shownNotificationIds.has(item.id)) {
      return false;
    }
    this.shownNotificationIds.add(item.id);
    this.clearNotificationTimer();
    this.activeNotification = {
      ...item,
      createdAt: Date.now(),
    };
    this.clearTimer = setTimeout(() => {
      this.activeNotification = null;
      this.clearTimer = null;
      this.onChangeCallback?.();
    }, NOTIFICATION_DURATION_MS);
    return true;
  }

  public dismissNotification(): void {
    this.clearNotificationTimer();
    if (this.activeNotification) {
      this.activeNotification = null;
      this.onChangeCallback?.();
    }
  }

  public getActiveNotification(): TutorialNotificationItem | null {
    return this.activeNotification;
  }

  public dispose(): void {
    this.clearNotificationTimer();
    this.onChangeCallback = null;
  }

  private clearNotificationTimer(): void {
    if (this.clearTimer !== null) {
      clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
  }
}
