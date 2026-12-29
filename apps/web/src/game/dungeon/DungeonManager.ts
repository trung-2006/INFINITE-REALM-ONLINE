import type { Scene, Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { InventoryManager } from "../inventory/InventoryManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { ProgressionManager } from "../progression/ProgressionManager";
import type { CombatManager } from "../combat/CombatManager";
import { BossManager } from "./BossManager";
import { DungeonDatabase } from "./DungeonDatabase";
import { DungeonInstanceManager } from "./DungeonInstanceManager";
import { DungeonObjectiveManager } from "./DungeonObjectiveManager";
import { DungeonRewardManager, type DungeonRewardClaimResult } from "./DungeonRewardManager";
import { DungeonSpawnManager } from "./DungeonSpawnManager";
import { DungeonTransitionManager, type DungeonTransitionDeps } from "./DungeonTransitionManager";
import type {
  DungeonDefinition,
  DungeonHUDState,
  IDungeonSyncAdapter,
} from "./types/Dungeon.types";

export interface DungeonManagerOptions {
  readonly database?: DungeonDatabase;
  readonly syncAdapter?: IDungeonSyncAdapter;
  readonly onLevelUpFromDungeon?: (newLevel: number, pointsGained: number) => void;
  readonly onDungeonStateNotification?: (text: string) => void;
}

type DungeonHUDListener = (snapshot: DungeonHUDState) => void;

/**
 * Central coordinator for the Task 013 Dungeon Gameplay & Boss System.
 * Connects DungeonDatabase, InstanceManager, TransitionManager, SpawnManager,
 * ObjectiveManager, RewardManager, and BossManager cleanly without duplicating combat logic.
 */
export class DungeonManager {
  public readonly database: DungeonDatabase;
  public readonly instanceManager: DungeonInstanceManager;
  public readonly transitionManager: DungeonTransitionManager;
  public readonly spawnManager: DungeonSpawnManager;
  public readonly objectiveManager: DungeonObjectiveManager;
  public readonly rewardManager: DungeonRewardManager;
  public readonly bossManager: BossManager;

  private readonly combatManager: CombatManager;
  private readonly syncAdapter: IDungeonSyncAdapter;
  private readonly onLevelUpFromDungeon?: (newLevel: number, pointsGained: number) => void;
  private readonly onDungeonStateNotification?: (text: string) => void;
  private readonly listeners = new Set<DungeonHUDListener>();

  private activeDefinition: DungeonDefinition | null = null;
  private entryPanelOpen = false;
  private exitConfirmOpen = false;
  private resultModalOpen = false;
  private nearExitPortal = false;
  private currentAreaName = "Sanctuary Plaza";
  private currentAreaIndex = 0;
  private feedbackMessage: string | null = null;
  private feedbackIsError = false;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    enemyManager: EnemyManager,
    combatManager: CombatManager,
    progressionManager: ProgressionManager,
    inventoryManager: InventoryManager,
    transitionDeps: DungeonTransitionDeps,
    options: DungeonManagerOptions = {},
  ) {
    this.combatManager = combatManager;
    this.database = options.database ?? new DungeonDatabase();
    this.syncAdapter = options.syncAdapter ?? { mode: "client-prototype" };
    this.onLevelUpFromDungeon = options.onLevelUpFromDungeon;
    this.onDungeonStateNotification = options.onDungeonStateNotification;

    this.instanceManager = new DungeonInstanceManager();
    this.transitionManager = new DungeonTransitionManager(transitionDeps);
    this.objectiveManager = new DungeonObjectiveManager();
    this.rewardManager = new DungeonRewardManager(progressionManager, inventoryManager);

    this.bossManager = new BossManager(scene, physics, enemyManager, combatManager, {
      onBossSpawned: (boss) => {
        this.pushFeedback(`Boss ${boss.config.name} đã thức tỉnh trong Boss Chamber!`, false);
      },
      onBossPhaseChanged: (phase) => {
        this.syncAdapter.onBossPhaseChanged?.(
          this.instanceManager.getActiveInstance()?.instanceId ?? "",
          this.activeDefinition?.bossId ?? "",
          phase.phase,
        );
        this.notifyListeners();
      },
      onBossDefeated: () => {
        this.objectiveManager.markBossDefeated();
        const completed = this.instanceManager.markCompleted();
        if (completed) {
          this.syncAdapter.onDungeonStateChanged?.(completed.instanceId, completed.state);
        }
        this.resultModalOpen = true;
        this.pushFeedback(
          "CHIẾN THẮNG! Ancient Ruin Guardian đã bị hạ gục — Hãy nhận thưởng và thoát Dungeon!",
          false,
        );
        this.notifyListeners();
      },
    });

    this.spawnManager = new DungeonSpawnManager(scene, physics, enemyManager, {
      onWaveStarted: (waveNum, title, count) => {
        this.pushFeedback(`${title} đã xuất hiện (${count} quái vật)!`, false);
        this.notifyListeners();
      },
      onWaveCleared: (waveNum, title) => {
        this.objectiveManager.markWaveCleared(waveNum);
        this.pushFeedback(`Hoàn thành ${title}!`, false);
        this.notifyListeners();
      },
      onGateUnlocked: (_gateId, gateName) => {
        this.pushFeedback(`${gateName} đã được mở khóa!`, false);
        this.notifyListeners();
      },
      onAllWavesCleared: () => {
        if (!this.activeDefinition) {
          return;
        }
        const bossCfg = this.database.getBossById(this.activeDefinition.bossId);
        if (bossCfg) {
          this.bossManager.spawnBoss(bossCfg);
        }
        this.notifyListeners();
      },
    });
  }

  public isInDungeon(): boolean {
    return this.instanceManager.isInDungeon();
  }

  public isAnyDungeonModalOpen(): boolean {
    return this.entryPanelOpen || this.exitConfirmOpen || this.resultModalOpen;
  }

  public isResultModalOpen(): boolean {
    return this.resultModalOpen;
  }

  public setResultModalOpen(open: boolean): void {
    const state = this.instanceManager.getState();
    const canOpen = state === "COMPLETED" || state === "FAILED";
    const next = open && canOpen;
    if (this.resultModalOpen === next) {
      return;
    }
    this.resultModalOpen = next;
    this.notifyListeners();
  }

  public isEntryPanelOpen(): boolean {
    return this.entryPanelOpen;
  }

  public isExitConfirmOpen(): boolean {
    return this.exitConfirmOpen;
  }

  public openEntryPanel(dungeonId?: string): boolean {
    if (this.disposed || this.isInDungeon() || this.instanceManager.isTransitionLocked()) {
      return false;
    }
    const def = dungeonId
      ? this.database.getDungeonById(dungeonId)
      : (this.database.getAllDungeons()[0] ?? null);
    if (!def) {
      return false;
    }
    this.activeDefinition = def;
    this.entryPanelOpen = true;
    this.exitConfirmOpen = false;
    this.feedbackMessage = null;
    this.notifyListeners();
    return true;
  }

  public closeEntryPanel(): void {
    if (!this.entryPanelOpen) {
      return;
    }
    this.entryPanelOpen = false;
    if (!this.isInDungeon()) {
      this.activeDefinition = null;
    }
    this.notifyListeners();
  }

  /**
   * Enters the specified dungeon cleanly.
   * Rejects duplicate entry if already inside or transitioning.
   */
  public enterDungeon(dungeonId?: string): boolean {
    if (this.disposed || this.isInDungeon() || this.instanceManager.isTransitionLocked()) {
      return false;
    }
    const def = dungeonId
      ? this.database.getDungeonById(dungeonId)
      : (this.activeDefinition ?? this.database.getAllDungeons()[0] ?? null);
    if (!def) {
      return false;
    }

    const instance = this.instanceManager.beginInstance(
      def,
      def.overworldMapId,
      def.overworldReturnPosition,
    );
    if (!instance) {
      return false;
    }

    this.activeDefinition = def;
    this.entryPanelOpen = false;
    this.exitConfirmOpen = false;
    this.resultModalOpen = false;
    this.nearExitPortal = false;
    this.feedbackMessage = null;
    this.feedbackIsError = false;
    this.notifyListeners();

    // Load dungeon map & initialize waves/objectives/rewards
    this.transitionManager.enterDungeonMap(def);
    this.objectiveManager.reset(def);
    this.rewardManager.prepareForDungeon(def.rewards);
    this.bossManager.disposeRuntime();
    this.spawnManager.initializeForDungeon(def);

    const active = this.instanceManager.markActive();
    this.currentAreaName = def.areas[0]?.name ?? "Entrance Hall";
    this.currentAreaIndex = 1;
    if (active) {
      this.syncAdapter.onDungeonEntered?.(active.instanceId, def.id);
      this.syncAdapter.onDungeonStateChanged?.(active.instanceId, active.state);
    }

    this.pushFeedback(`Đã tiến vào ${def.name}! Hãy tiêu diệt các đợt quái canh gác.`, false);
    this.notifyListeners();
    return true;
  }

  public openExitConfirmation(): boolean {
    if (this.disposed || !this.isInDungeon()) {
      return false;
    }
    this.exitConfirmOpen = true;
    this.notifyListeners();
    return true;
  }

  public cancelExitConfirmation(): void {
    if (!this.exitConfirmOpen) {
      return;
    }
    this.exitConfirmOpen = false;
    this.notifyListeners();
  }

  /**
   * Claims Dungeon completion rewards atomically (single claim, bag-full retry safe,
   * emitCollectEvent = false).
   */
  public claimDungeonRewards(isPlayerDead = false): DungeonRewardClaimResult {
    if (this.instanceManager.getState() !== "COMPLETED") {
      return {
        ok: false,
        reason: "NO_REWARD",
        message: "Chỉ có thể nhận thưởng sau khi hoàn thành Dungeon.",
        expGained: 0,
        goldGained: 0,
        levelsGained: 0,
        newLevel: 1,
        attributePointsGained: 0,
      };
    }

    const result = this.rewardManager.claimRewards(isPlayerDead);
    if (result.ok) {
      this.objectiveManager.markRewardClaimed();
      this.pushFeedback(result.message, false);
      if (result.levelsGained > 0) {
        this.onLevelUpFromDungeon?.(result.newLevel, result.attributePointsGained);
      }
    } else {
      this.pushFeedback(result.message, true);
    }
    this.notifyListeners();
    return result;
  }

  /**
   * Exits the current dungeon instance cleanly, disposing ALL dungeon gates, Boss telegraphs,
   * VFX, exit portal, enemies, and ground loot before restoring Floor 1 Overworld.
   */
  public exitDungeon(): boolean {
    if (this.disposed) {
      return false;
    }
    const current = this.instanceManager.getActiveInstance();
    if (!current || !this.isInDungeon()) {
      return false;
    }

    // 1. Dispose all dungeon-scoped runtime resources FIRST
    this.bossManager.disposeRuntime();
    this.spawnManager.disposeRuntime();
    this.objectiveManager.reset(null);
    this.rewardManager.prepareForDungeon(null);

    // 2. Transition instance to EXITED -> notify sync -> restore Overworld
    const exited = this.instanceManager.markExited();
    if (exited) {
      this.syncAdapter.onDungeonStateChanged?.(exited.instanceId, exited.state);
      this.syncAdapter.onDungeonExited?.(exited.instanceId);
    }

    this.transitionManager.exitToOverworld(current);

    this.activeDefinition = null;
    this.entryPanelOpen = false;
    this.exitConfirmOpen = false;
    this.resultModalOpen = false;
    this.nearExitPortal = false;
    this.currentAreaName = "Sanctuary Plaza";
    this.currentAreaIndex = 0;
    this.feedbackMessage = "Đã trở về thế giới bên ngoài tại Cổng Hầm Ngục Aethelgard.";
    this.feedbackIsError = false;
    this.combatManager.pushSystemEvent(this.feedbackMessage);

    this.notifyListeners();
    return true;
  }

  public onEnemyKilled(enemy: EnemyEntity): void {
    if (!this.isInDungeon() || !this.activeDefinition) {
      return;
    }
    if (this.bossManager.onEnemyKilled(enemy, this.activeDefinition.exitPortalPosition)) {
      return;
    }
    if (this.spawnManager.onEnemyKilled(enemy)) {
      this.notifyListeners();
    }
  }

  public onPlayerDied(): void {
    if (!this.isInDungeon()) {
      return;
    }
    const failed = this.instanceManager.markFailed("Nhân vật đã bị hạ gục trong Dungeon.");
    if (failed) {
      this.bossManager.getSkillManager()?.clearTelegraphs();
      this.exitConfirmOpen = false;
      this.resultModalOpen = true;
      this.syncAdapter.onDungeonStateChanged?.(failed.instanceId, failed.state);
      this.pushFeedback("THẤT BẠI! Bạn đã gục ngã trong Aethelgard Ancient Ruins.", true);
      this.notifyListeners();
    }
  }

  public update(
    dt: number,
    elapsedSeconds: number,
    playerPos: Vector3,
    isPlayerAlive: boolean,
  ): boolean {
    if (this.disposed || !this.isInDungeon() || !this.activeDefinition) {
      return false;
    }

    let dirty = false;

    // 1. Update dungeon countdown timer while ACTIVE
    if (this.instanceManager.tickTimer(dt)) {
      this.bossManager.getSkillManager()?.clearTelegraphs();
      this.resultModalOpen = true;
      this.pushFeedback("THẤT BẠI! Hết thời gian chinh phục Dungeon.", true);
      dirty = true;
    }

    // 2. Track current Dungeon Area (1..4)
    const area = this.objectiveManager.getCurrentArea(playerPos.z);
    if (area && area.areaIndex !== this.currentAreaIndex) {
      this.currentAreaIndex = area.areaIndex;
      this.currentAreaName = area.name;
      dirty = true;
    }

    // 3. Update Wave Spawns & Dynamic Gate Barrier animations
    this.spawnManager.update(elapsedSeconds, playerPos.z);

    // 4. Update Boss AI, Phase transitions, Telegraphs, and Exit Portal
    if (this.bossManager.update(dt, elapsedSeconds, playerPos, isPlayerAlive)) {
      dirty = true;
    }

    // 5. Check proximity to Exit Portal (after Boss defeated)
    const nextNearExit = this.bossManager.isNearExitPortal(
      playerPos,
      this.activeDefinition.exitPortalRadius,
    );
    if (nextNearExit !== this.nearExitPortal) {
      this.nearExitPortal = nextNearExit;
      dirty = true;
    }

    if (dirty) {
      this.notifyListeners();
    }
    return dirty;
  }

  public getHUDState(): DungeonHUDState {
    const def = this.activeDefinition ?? this.database.getAllDungeons()[0];
    const inst = this.instanceManager.getActiveInstance();
    const waveHud = this.spawnManager.getWaveHUDState();

    return {
      isInDungeon: this.isInDungeon(),
      instanceId: inst?.instanceId ?? null,
      dungeonId: def?.id ?? null,
      dungeonName: def?.name ?? "AETHELGARD ANCIENT RUINS",
      dungeonSubtitle: def?.subtitle ?? "Hầm Ngục Tầng 1 · Di Tích Cổ Đại",
      recommendedLevel: def?.recommendedLevel ?? 2,
      state: this.instanceManager.getState(),
      currentAreaName: this.currentAreaName,
      currentAreaIndex: this.currentAreaIndex,
      elapsedSeconds: inst?.elapsedSeconds ?? 0,
      timeLimitSeconds: inst?.timeLimitSeconds ?? (def?.timeLimitSeconds ?? 600),
      remainingSeconds: this.instanceManager.getRemainingSeconds(),
      objectives: this.objectiveManager.getObjectives(waveHud),
      wave: waveHud,
      boss: this.bossManager.getBossHUDState(),
      bossPhaseNotification: this.bossManager.getPhaseNotification(),
      rewards: this.rewardManager.getHUDState(),
      entryPanelOpen: this.entryPanelOpen,
      exitConfirmOpen: this.exitConfirmOpen,
      resultModalOpen: this.resultModalOpen,
      exitPortalActive: this.bossManager.isExitPortalActive(),
      nearExitPortal: this.nearExitPortal,
      failReason: inst?.failReason ?? null,
      feedbackMessage: this.feedbackMessage,
      feedbackIsError: this.feedbackIsError,
    };
  }

  public subscribe(listener: DungeonHUDListener): () => void {
    this.listeners.add(listener);
    listener(this.getHUDState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.bossManager.disposeRuntime();
    this.spawnManager.disposeRuntime();
    this.objectiveManager.reset(null);
    this.rewardManager.prepareForDungeon(null);
    this.instanceManager.resetToIdle();
    this.listeners.clear();
  }

  private pushFeedback(message: string, isError: boolean): void {
    this.feedbackMessage = message;
    this.feedbackIsError = isError;
    this.combatManager.pushSystemEvent(message);
    this.onDungeonStateNotification?.(message);
  }

  private notifyListeners(): void {
    const snap = this.getHUDState();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
