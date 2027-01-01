import type { ServerQuestProgressSyncDTO } from "@infinite-realm/shared";
import type { EquipmentManager } from "../equipment/EquipmentManager";
import type { InventoryManager } from "../inventory/InventoryManager";
import type { ProgressionManager } from "../progression/ProgressionManager";
import { DEFAULT_QUEST_DATABASE, type QuestDatabase } from "./QuestDatabase";
import { QuestEventBus } from "./QuestEventBus";
import { QuestObjectiveTracker } from "./QuestObjectiveTracker";
import { QuestRewardManager } from "./QuestRewardManager";
import { QuestValidator } from "./QuestValidator";
import type {
  IQuestSyncAdapter,
  QuestActionResult,
  QuestEvent,
  QuestHUDState,
  QuestNotificationKind,
  QuestNotificationSnapshot,
  QuestRuntimeSnapshot,
  QuestStatus,
} from "./types/Quest.types";

export interface QuestManagerOptions {
  readonly questDatabase?: QuestDatabase;
  readonly eventBus?: QuestEventBus;
  readonly equipment?: EquipmentManager;
  readonly syncAdapter?: IQuestSyncAdapter;
  readonly onLevelUpFromQuest?: (newLevel: number, pointsGained: number) => void;
}

export type QuestChangeListener = (snapshot: QuestHUDState) => void;

/**
 * Central event-driven Quest & Mission coordinator.
 * - Subscribes to QuestEventBus (zero per-frame polling)
 * - Enforces single-accept, prerequisite unlock, and atomic single-claim rewards
 * - Emits immutable QuestHUDState snapshots to Zustand / React UI
 */
export class QuestManager {
  public readonly questDb: QuestDatabase;
  public readonly eventBus: QuestEventBus;
  private readonly progression: ProgressionManager;
  private readonly inventory: InventoryManager;
  private readonly tracker = new QuestObjectiveTracker();
  private readonly rewardManager: QuestRewardManager;
  private readonly syncAdapter: IQuestSyncAdapter;
  private readonly onLevelUpFromQuest?: (newLevel: number, pointsGained: number) => void;
  private readonly statuses = new Map<string, QuestStatus>();
  private readonly listeners = new Set<QuestChangeListener>();
  private unsubscribeBus: (() => void) | null = null;

  private trackedQuestId: string | null = null;
  private notifSeq = 0;
  private lastNotification: QuestNotificationSnapshot | null = null;
  private disposed = false;

  constructor(
    progression: ProgressionManager,
    inventory: InventoryManager,
    options: QuestManagerOptions = {},
  ) {
    this.progression = progression;
    this.inventory = inventory;
    this.questDb = options.questDatabase ?? DEFAULT_QUEST_DATABASE;
    this.eventBus = options.eventBus ?? new QuestEventBus();
    this.syncAdapter = options.syncAdapter ?? { mode: "client-prototype" };
    this.onLevelUpFromQuest = options.onLevelUpFromQuest;
    this.rewardManager = new QuestRewardManager(progression, inventory, options.equipment);

    // Initialize quest statuses: AVAILABLE if no prerequisites, LOCKED otherwise
    for (const quest of this.questDb.getAllQuests()) {
      this.tracker.initializeQuest(quest);
      const initialStatus: QuestStatus =
        quest.prerequisiteQuestIds.length === 0 ? "AVAILABLE" : "LOCKED";
      this.statuses.set(quest.id, initialStatus);
    }

    this.unsubscribeBus = this.eventBus.subscribe((event) => {
      this.handleEvent(event);
    });
  }

  public getQuestStatus(questId: string): QuestStatus | null {
    return this.statuses.get(questId) ?? null;
  }

  public getQuestSnapshot(questId: string): QuestRuntimeSnapshot | null {
    const def = this.questDb.getQuest(questId);
    const status = this.statuses.get(questId);
    if (!def || !status) {
      return null;
    }
    const objectives = this.tracker.getObjectiveSnapshots(def);
    return {
      id: def.id,
      name: def.name,
      description: def.description,
      giverNpcId: def.giverNpcId,
      turnInNpcId: def.turnInNpcId,
      requiredLevel: def.requiredLevel,
      prerequisiteQuestIds: def.prerequisiteQuestIds,
      status,
      objectives,
      rewards: def.rewards,
      allObjectivesCompleted: this.tracker.isQuestComplete(def),
    };
  }

  public getQuestsForNpc(npcId: string): readonly QuestRuntimeSnapshot[] {
    return this.questDb
      .getQuestsByGiverNpc(npcId)
      .map((q) => this.getQuestSnapshot(q.id))
      .filter((s): s is QuestRuntimeSnapshot => s !== null);
  }

  public setTrackedQuest(questId: string | null): void {
    if (questId !== null && !this.questDb.hasQuest(questId)) {
      return;
    }
    this.trackedQuestId = questId;
    this.emitChange();
  }

  /**
   * Hydrates persisted quest states & objective counts from authoritative backend snapshot.
   */
  public hydrate(
    persistedQuests: readonly {
      readonly questId: string;
      readonly state: QuestStatus;
      readonly objectives: readonly {
        readonly objectiveId: string;
        readonly currentCount: number;
      }[];
    }[],
  ): void {
    for (const pq of persistedQuests) {
      const def = this.questDb.getQuest(pq.questId);
      if (!def) {
        continue;
      }
      this.statuses.set(def.id, pq.state);
      for (const obj of pq.objectives) {
        this.tracker.setObjectiveCount(def, obj.objectiveId, obj.currentCount);
      }
    }
    const firstActive = persistedQuests.find((q) => q.state === "ACTIVE" || q.state === "COMPLETED");
    this.trackedQuestId = firstActive?.questId ?? null;
    this.emitChange();
  }

  /**
   * Task 020-B: Applies a point-to-point server-authoritative QUEST_PROGRESS_SYNC payload
   * directly to QuestManager & HUD with live toast notifications (zero page reload).
   */
  public applyAuthoritativeSync(sync: ServerQuestProgressSyncDTO): void {
    if (this.disposed) return;

    const prevStatuses = new Map(this.statuses);
    for (const pq of sync.quests) {
      const def = this.questDb.getQuest(pq.questId);
      if (!def) continue;
      this.statuses.set(def.id, pq.state);
      for (const obj of pq.objectives) {
        this.tracker.setObjectiveCount(def, obj.objectiveId, obj.currentCount);
      }
    }

    if (sync.completedQuestIds.length > 0) {
      const completedDef = this.questDb.getQuest(sync.completedQuestIds[0]!);
      if (completedDef && prevStatuses.get(completedDef.id) !== "COMPLETED") {
        this.pushNotification(
          "COMPLETED",
          "Hoàn thành nhiệm vụ!",
          `"${completedDef.name}" đã xong — gặp Aeliana hoặc mở [J] để nhận thưởng.`,
        );
      }
    } else if (sync.updatedQuestIds.length > 0) {
      const updatedDef = this.questDb.getQuest(sync.updatedQuestIds[0]!);
      if (updatedDef && this.statuses.get(updatedDef.id) === "ACTIVE") {
        const objSnap = this.tracker.getObjectiveSnapshots(updatedDef);
        const summary = objSnap.map((o) => `${o.currentCount}/${o.requiredCount}`).join(", ");
        this.pushNotification("PROGRESS", updatedDef.name, `Tiến độ cập nhật (${summary})`);
      }
    }

    // Keep current tracked quest if still ACTIVE/COMPLETED; otherwise track newly updated or first active
    const curTrackedStatus = this.trackedQuestId ? this.statuses.get(this.trackedQuestId) : null;
    if (curTrackedStatus !== "ACTIVE" && curTrackedStatus !== "COMPLETED") {
      const nextTracked =
        sync.updatedQuestIds.find((id) => {
          const st = this.statuses.get(id);
          return st === "ACTIVE" || st === "COMPLETED";
        }) ??
        sync.quests.find((q) => q.state === "ACTIVE" || q.state === "COMPLETED")?.questId ??
        null;
      this.trackedQuestId = nextTracked;
    }

    this.emitChange();
  }

  public acceptQuest(questId: string, isPlayerDead = false): QuestActionResult {
    if (this.disposed) {
      return {
        ok: false,
        questId,
        reason: "NOT_FOUND",
        message: "Hệ thống nhiệm vụ đã bị hủy.",
      };
    }

    const quest = this.questDb.getQuest(questId);
    const currentStatus = this.statuses.get(questId) ?? null;
    const playerLevel = this.progression.getSnapshot().level;

    const validation = QuestValidator.canAccept({
      quest,
      currentStatus,
      statuses: this.statuses,
      playerLevel,
      isPlayerDead,
    });

    if (!validation.ok || !quest) {
      this.pushNotification("ERROR", "Không thể nhận nhiệm vụ", validation.message);
      this.emitChange();
      return {
        ok: false,
        questId,
        reason: validation.reason,
        message: validation.message,
      };
    }

    this.statuses.set(quest.id, "ACTIVE");
    this.tracker.syncOnAccept(quest, this.statuses, (itemId) => this.inventory.countItem(itemId));

    // Automatically track the newly accepted quest if none is actively tracked (or switch to it)
    this.trackedQuestId = quest.id;

    // If all objectives were already satisfied upon accept (rare, e.g., COMPLETE_QUEST-only quest), transition cleanly
    if (this.tracker.isQuestComplete(quest)) {
      this.markQuestCompleted(quest.id);
      const msg = `Nhận & hoàn thành nhiệm vụ "${quest.name}"!`;
      this.pushNotification("COMPLETED", "Hoàn thành nhiệm vụ", msg);
      this.emitChange();
      return { ok: true, questId: quest.id, reason: "OK", message: msg };
    }

    const msg = `Đã nhận nhiệm vụ: ${quest.name}`;
    this.pushNotification("ACCEPTED", "Nhận nhiệm vụ mới", msg);
    this.emitChange();
    return { ok: true, questId: quest.id, reason: "OK", message: msg };
  }

  public claimReward(questId: string, isPlayerDead = false): QuestActionResult {
    if (this.disposed) {
      return {
        ok: false,
        questId,
        reason: "NOT_FOUND",
        message: "Hệ thống nhiệm vụ đã bị hủy.",
      };
    }

    const quest = this.questDb.getQuest(questId);
    const currentStatus = this.statuses.get(questId) ?? null;
    const allCompleted = quest ? this.tracker.isQuestComplete(quest) : false;

    const validation = QuestValidator.canClaim({
      quest,
      currentStatus,
      allObjectivesCompleted: allCompleted,
      isPlayerDead,
      inventory: this.inventory,
    });

    if (!validation.ok || !quest) {
      this.pushNotification("ERROR", "Không thể nhận thưởng", validation.message);
      this.emitChange();
      return {
        ok: false,
        questId,
        reason: validation.reason,
        message: validation.message,
      };
    }

    const grantRes = this.rewardManager.grantRewardsAtomically(quest);
    if (!grantRes.ok) {
      // Keep status strictly COMPLETED so player can free inventory space and retry
      this.pushNotification("ERROR", "Túi đồ đã đầy", grantRes.message);
      this.emitChange();
      return {
        ok: false,
        questId: quest.id,
        reason: "INVENTORY_FULL",
        message: grantRes.message,
      };
    }

    // Commit CLAIMED only after atomic reward transaction succeeds
    this.statuses.set(quest.id, "CLAIMED");
    this.refreshLockedQuests();
    this.selectNextTrackedQuestIfNeeded(quest.id);

    if (grantRes.levelsGained > 0) {
      const snap = this.progression.getSnapshot();
      this.onLevelUpFromQuest?.(
        snap.level,
        grantRes.levelsGained * this.progression.config.attributePointsPerLevel,
      );
    }

    this.pushNotification("CLAIMED", "Đã nhận phần thưởng", grantRes.message);
    this.emitChange();

    return {
      ok: true,
      questId: quest.id,
      reason: "OK",
      message: grantRes.message,
      expGranted: grantRes.expGranted,
      goldGranted: grantRes.goldGranted,
      levelsGained: grantRes.levelsGained,
    };
  }

  public getHUDState(): QuestHUDState {
    const quests: QuestRuntimeSnapshot[] = [];
    const activeQuests: QuestRuntimeSnapshot[] = [];
    const completedQuests: QuestRuntimeSnapshot[] = [];
    const claimedQuests: QuestRuntimeSnapshot[] = [];
    const availableQuests: QuestRuntimeSnapshot[] = [];

    for (const def of this.questDb.getAllQuests()) {
      const snap = this.getQuestSnapshot(def.id);
      if (!snap) continue;
      quests.push(snap);
      if (snap.status === "ACTIVE") activeQuests.push(snap);
      else if (snap.status === "COMPLETED") completedQuests.push(snap);
      else if (snap.status === "CLAIMED") claimedQuests.push(snap);
      else if (snap.status === "AVAILABLE") availableQuests.push(snap);
    }

    const notifFresh =
      this.lastNotification !== null && Date.now() - this.lastNotification.timestamp < 3600;

    return {
      quests,
      activeQuests,
      completedQuests,
      claimedQuests,
      availableQuests,
      trackedQuestId: this.trackedQuestId,
      notification: notifFresh ? this.lastNotification : null,
    };
  }

  public subscribe(listener: QuestChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.unsubscribeBus?.();
    this.unsubscribeBus = null;
    this.eventBus.clear();
    this.tracker.clear();
    this.listeners.clear();
  }

  private handleEvent(event: QuestEvent): void {
    if (this.disposed) {
      return;
    }

    let anyChanged = false;
    const newlyCompleted: string[] = [];

    for (const quest of this.questDb.getAllQuests()) {
      if (this.statuses.get(quest.id) !== "ACTIVE") {
        continue;
      }

      if (this.tracker.applyEvent(quest, event)) {
        anyChanged = true;
        if (this.tracker.isQuestComplete(quest)) {
          newlyCompleted.push(quest.id);
        } else {
          const objSnap = this.tracker.getObjectiveSnapshots(quest);
          const summary = objSnap.map((o) => `${o.currentCount}/${o.requiredCount}`).join(", ");
          this.pushNotification("PROGRESS", quest.name, `Tiến độ cập nhật (${summary})`);
        }
      }
    }

    for (const completedId of newlyCompleted) {
      this.markQuestCompleted(completedId);
      const q = this.questDb.getQuest(completedId);
      if (q) {
        this.pushNotification(
          "COMPLETED",
          "Hoàn thành nhiệm vụ!",
          `"${q.name}" đã xong — gặp Aeliana hoặc mở [J] để nhận thưởng.`,
        );
      }
    }

    if (anyChanged || newlyCompleted.length > 0) {
      this.emitChange();
    }
  }

  private markQuestCompleted(questId: string): void {
    this.statuses.set(questId, "COMPLETED");
    this.refreshLockedQuests();
    this.eventBus.emit({ type: "QUEST_COMPLETED", questId });
  }

  private refreshLockedQuests(): void {
    for (const quest of this.questDb.getAllQuests()) {
      if (this.statuses.get(quest.id) === "LOCKED") {
        if (QuestValidator.arePrerequisitesMet(quest, this.statuses)) {
          this.statuses.set(quest.id, "AVAILABLE");
        }
      }
    }
  }

  private selectNextTrackedQuestIfNeeded(claimedQuestId: string): void {
    if (this.trackedQuestId !== claimedQuestId) {
      return;
    }
    const nextCandidate = this.questDb.getAllQuests().find((q) => {
      const st = this.statuses.get(q.id);
      return st === "COMPLETED" || st === "ACTIVE";
    });
    this.trackedQuestId = nextCandidate?.id ?? null;
  }

  private pushNotification(kind: QuestNotificationKind, title: string, message: string): void {
    this.lastNotification = {
      id: ++this.notifSeq,
      kind,
      title,
      message,
      timestamp: Date.now(),
    };
  }

  private emitChange(): void {
    if (this.disposed) {
      return;
    }
    const snapshot = this.getHUDState();
    this.syncAdapter.onQuestStateChanged?.(snapshot);
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
