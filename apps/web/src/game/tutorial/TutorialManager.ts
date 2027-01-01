import {
  createDefaultTutorialProgressDTO,
  FLOOR_01_SHARED_NPCS,
  FLOOR_01_TRANSITION_PORTALS,
  FLOOR_01_WORLD_INTERACTABLES,
  getDefaultSpawnForZone,
  getPortalsForZone,
  normalizeZoneKey,
  SHARED_NPC_BY_ID,
  type AuthoritativeGameplayStateSnapshotDTO,
  type CharacterTutorialProgressDTO,
  type DungeonUnlockStatusDTO,
  type Floor1TutorialStepId,
} from "@infinite-realm/shared";
import type { CombatHUDState } from "../combat/Combat.types";
import type { DungeonHUDState } from "../dungeon/types/Dungeon.types";
import type { WorldInteractionHUDState } from "../interaction";
import type { NearbyLootInfo } from "../inventory/types/Item.types";
import type { NearbyNPCInfo } from "../npc/types/NPC.types";
import type { QuestHUDState, QuestRuntimeSnapshot } from "../quest/types/Quest.types";
import { FLOOR_01_ZONE_LABELS, getDungeonGuideForLiveState } from "./TutorialConfig";
import { evaluateFloor1Tutorial } from "./TutorialConditionEvaluator";
import { TutorialEventBridge } from "./TutorialEventBridge";
import {
  TutorialProgressAdapter,
  type TutorialPersistenceTransport,
} from "./TutorialProgressAdapter";
import { TutorialStepRegistry } from "./TutorialStepRegistry";
import type {
  ContextualGuideItem,
  GuidedObjectiveSummary,
  NavigationGuideState,
  TutorialHUDState,
} from "./TutorialTypes";

export interface TutorialSyncContext {
  readonly questState: QuestHUDState;
  readonly dungeonState: DungeonHUDState;
  readonly combatState: CombatHUDState;
  readonly gameplayState: AuthoritativeGameplayStateSnapshotDTO | null;
  readonly dungeonUnlock: DungeonUnlockStatusDTO | null;
  readonly nearbyNpc: NearbyNPCInfo | null;
  readonly nearbyLoot: NearbyLootInfo | null;
  readonly worldInteraction: WorldInteractionHUDState | null;
  readonly totalKills: number;
  readonly playerX: number;
  readonly playerZ: number;
  readonly cameraAlpha: number;
  readonly currentZoneId: string;
}

const DIRECTION_ARROWS = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"] as const;

function pickArrowGlyph(relativeDeg: number): string {
  const norm = ((relativeDeg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return DIRECTION_ARROWS[idx] ?? "↑";
}

/**
 * Floor 1 Tutorial & Guided HUD Orchestrator (Task 020-D).
 *
 * Pure presentation/guidance coordinator over authoritative server state:
 * - Reads coordinates exclusively from `@infinite-realm/shared` catalogs.
 * - Never invents a second Quest System or Gameplay State Machine.
 * - Persists character-scoped UI progress via `TutorialProgressAdapter` without polling.
 */
export class TutorialManager {
  private readonly registry = new TutorialStepRegistry();
  private readonly bridge = new TutorialEventBridge();
  private readonly adapter: TutorialProgressAdapter;

  private characterId: string | null = null;
  private initialized = false;
  private currentStepId: Floor1TutorialStepId = "tut_f1_welcome_controls";
  private completedStepIds: Floor1TutorialStepId[] = [];
  private dismissedHintIds: string[] = [];
  private skipped = false;
  private paused = false;
  private completed = false;
  private showCompletionBanner = false;

  private lastContext: TutorialSyncContext | null = null;
  private lastHudState: TutorialHUDState;
  private lastHudFingerprint = "";
  private onStateChange: ((state: TutorialHUDState) => void) | null = null;

  constructor(transport: TutorialPersistenceTransport | null) {
    this.adapter = new TutorialProgressAdapter(transport);
    this.bridge.setOnChange(() => {
      this.emitState();
    });
    this.lastHudState = this.buildHudState();
  }

  public setOnStateChange(cb: ((state: TutorialHUDState) => void) | null): void {
    this.onStateChange = cb;
  }

  public hydrateCharacter(input: {
    readonly authToken: string | null;
    readonly characterId: string | null;
    readonly initialProgress?: CharacterTutorialProgressDTO | null;
  }): TutorialHUDState {
    this.bridge.reset();
    const persisted = this.adapter.hydrate(input);
    this.characterId = input.characterId;
    this.initialized = true;
    this.currentStepId = persisted.currentStepId;
    this.completedStepIds = [...persisted.completedStepIds];
    this.dismissedHintIds = [...persisted.dismissedHintIds];
    this.skipped = persisted.skipped;
    this.paused = persisted.paused;
    this.completed = persisted.completed;
    this.showCompletionBanner = false;

    // Prevent re-notifying steps already persisted as completed across reload/reconnect!
    this.bridge.markInitialCompletedStepsAsNotified(this.completedStepIds);
    if (this.completed) {
      this.bridge.markInitialCompletedStepsAsNotified(["tut_f1_complete"]);
    }

    return this.emitState();
  }

  public sync(ctx: TutorialSyncContext): TutorialHUDState {
    this.lastContext = ctx;
    if (!this.initialized) {
      this.initialized = true;
    }

    const evalResult = evaluateFloor1Tutorial({
      persistedCompletedStepIds: this.completedStepIds,
      persistedCompleted: this.completed,
      questState: ctx.questState,
      dungeonState: ctx.dungeonState,
      gameplayState: ctx.gameplayState,
      dungeonUnlock: ctx.dungeonUnlock,
      totalKills: ctx.totalKills,
      worldDiscoveredCount: ctx.worldInteraction?.discovery.discoveredCount ?? 0,
      currentZoneId: ctx.currentZoneId,
      ux: this.bridge.getUxObservations(),
    });

    const prevStepId = this.currentStepId;
    const prevCompleted = this.completed;
    const hasNewSteps = evalResult.newlyCompletedStepIds.length > 0;
    const stepChanged = evalResult.activeStepId !== prevStepId;
    const completionChanged = evalResult.isCompleted && !prevCompleted;

    if (hasNewSteps) {
      this.completedStepIds = [...evalResult.completedStepIds];
      // Notify only once for the highest newly completed step (no stacked popups)
      if (!this.skipped && !this.paused) {
        const latestDoneId =
          evalResult.newlyCompletedStepIds[evalResult.newlyCompletedStepIds.length - 1]!;
        const spec = this.registry.getById(latestDoneId);
        if (spec) {
          this.bridge.pushNotificationOnce({
            id: `step:${spec.id}`,
            stepId: spec.id,
            title:
              spec.id === "tut_f1_complete"
                ? "Hoàn Thành Hướng Dẫn Tầng 1"
                : `${spec.phaseLabel} · Hoàn Tất`,
            message: spec.completionNotification,
            tone:
              spec.id === "tut_f1_complete"
                ? "complete"
                : spec.id === "tut_f1_ancient_ruins_unlock"
                  ? "unlock"
                  : "step",
          });
        }
      }
    }

    if (stepChanged) {
      this.currentStepId = evalResult.activeStepId;
    }

    if (completionChanged) {
      this.completed = true;
      this.showCompletionBanner = !this.skipped;
    }

    if (hasNewSteps || stepChanged || completionChanged) {
      this.adapter.queuePersist({
        currentStepId: this.currentStepId,
        completeStepIds: hasNewSteps ? evalResult.newlyCompletedStepIds : undefined,
        completed: completionChanged ? true : undefined,
      });
    }

    return this.emitState();
  }

  public recordMovement(input: {
    readonly moved: boolean;
    readonly sprinted: boolean;
    readonly jumped: boolean;
    readonly zoneId: string;
  }): void {
    const changed = this.bridge.recordMovement(input);
    if (changed && this.lastContext) {
      this.sync(this.lastContext);
    }
  }

  public recordCameraRotated(): void {
    const changed = this.bridge.recordCameraRotated();
    if (changed && this.lastContext) {
      this.sync(this.lastContext);
    }
  }

  public recordPanelOpened(panel: "INVENTORY" | "EQUIPMENT" | "QUEST"): void {
    const changed = this.bridge.recordPanelOpened(panel);
    if (changed && this.lastContext) {
      this.sync(this.lastContext);
    }
  }

  public recordCombatEngagement(): void {
    const changed = this.bridge.recordCombatEngagement();
    if (changed && this.lastContext) {
      this.sync(this.lastContext);
    }
  }

  public pause(): TutorialHUDState {
    if (this.paused) return this.lastHudState;
    this.paused = true;
    this.adapter.queuePersist({ paused: true }, true);
    return this.emitState();
  }

  public resume(): TutorialHUDState {
    if (!this.paused && !this.skipped) return this.lastHudState;
    this.paused = false;
    this.skipped = false;
    this.adapter.queuePersist({ paused: false, skipped: false }, true);
    return this.emitState();
  }

  public skip(): TutorialHUDState {
    if (this.skipped) return this.lastHudState;
    this.skipped = true;
    this.paused = false;
    this.showCompletionBanner = false;
    this.bridge.dismissNotification();
    this.adapter.queuePersist({ skipped: true, paused: false }, true);
    return this.emitState();
  }

  public dismissHint(hintId: string): TutorialHUDState {
    if (!this.dismissedHintIds.includes(hintId)) {
      this.dismissedHintIds = [...this.dismissedHintIds, hintId];
      this.adapter.queuePersist({ dismissHintIds: [hintId] });
    }
    return this.emitState();
  }

  public dismissCompletionBanner(): TutorialHUDState {
    this.showCompletionBanner = false;
    return this.emitState();
  }

  public dismissNotification(): void {
    this.bridge.dismissNotification();
  }

  public getHUDState(): TutorialHUDState {
    return this.lastHudState;
  }

  public async flushPersistence(): Promise<void> {
    await this.adapter.flush();
  }

  public dispose(): void {
    this.bridge.dispose();
    this.adapter.dispose();
    this.onStateChange = null;
  }

  private emitState(): TutorialHUDState {
    const next = this.buildHudState();
    const fingerprint = this.computeStateFingerprint(next);
    if (fingerprint === this.lastHudFingerprint) {
      return this.lastHudState;
    }
    this.lastHudFingerprint = fingerprint;
    this.lastHudState = next;
    this.onStateChange?.(next);
    return next;
  }

  private computeStateFingerprint(s: TutorialHUDState): string {
    const nav = s.navigation;
    const obj = s.objective;
    const ctx = s.contextualGuide;
    const dng = s.dungeonGuide;
    const unl = s.dungeonUnlock;
    const notif = s.notification;
    return [
      s.initialized ? 1 : 0,
      s.characterId ?? "",
      s.currentStepId,
      s.completedStepIds.join(","),
      s.dismissedHintIds.join(","),
      s.skipped ? 1 : 0,
      s.paused ? 1 : 0,
      s.completed ? 1 : 0,
      s.showTutorialCard ? 1 : 0,
      s.showCompletionBanner ? 1 : 0,
      obj ? `${obj.source}:${obj.questId}:${obj.statusLabel}:${obj.rows.map((r) => `${r.id}=${r.currentCount}/${r.requiredCount}`).join(";")}` : "",
      nav ? `${nav.targetId}:${nav.targetZoneId}:${Math.round(nav.distanceMeters)}:${nav.arrowGlyph}:${nav.viaPortalLabel ?? ""}:${nav.showWorldMarker ? 1 : 0}` : "",
      ctx ? `${ctx.id}:${ctx.title}` : "",
      dng ? `${dng.stageLabel}:${dng.title}` : "",
      unl ? `${unl.unlocked ? 1 : 0}:${unl.reasonCode}:${unl.missingRequirements.join(",")}` : "",
      s.gameplayState ? `${s.gameplayState.state}:${s.gameplayState.dungeonPhase}` : "",
      notif ? notif.id : "",
    ].join("|");
  }

  private buildHudState(): TutorialHUDState {
    const step = this.registry.getById(this.currentStepId) ?? this.registry.getDefaultStep();
    const totalPhases = this.registry.getAll().length;
    const completedCount = this.completedStepIds.length;
    const progressPercent = Math.min(100, Math.round((completedCount / Math.max(1, totalPhases)) * 100));

    const ctx = this.lastContext;
    const dungeonUnlock = ctx?.dungeonUnlock ?? ctx?.gameplayState?.dungeonUnlock ?? null;
    const objective = ctx ? this.buildGuidedObjective(ctx, step.id) : null;
    const navigation = ctx ? this.buildNavigationGuide(ctx, step.id, dungeonUnlock) : null;
    const contextualGuide = ctx ? this.buildContextualGuide(ctx, dungeonUnlock) : null;
    const dungeonGuide =
      ctx?.dungeonState.isInDungeon
        ? getDungeonGuideForLiveState({
            currentWave: ctx.dungeonState.wave.currentWave,
            totalWaves: ctx.dungeonState.wave.totalWaves,
            allWavesCleared: ctx.dungeonState.wave.allWavesCleared,
            bossActive: Boolean(ctx.dungeonState.boss),
            bossPhase: ctx.dungeonState.boss?.phase ?? 1,
            bossName: ctx.dungeonState.boss?.name ?? "Ancient Ruin Guardian",
            bossDefeated:
              ctx.dungeonState.state === "COMPLETED" ||
              ctx.gameplayState?.state === "BOSS_DEFEATED" ||
              ctx.gameplayState?.dungeonPhase === "BOSS_DEFEATED",
          })
        : null;

    const showTutorialCard = !this.skipped && !this.completed;

    return {
      initialized: this.initialized,
      characterId: this.characterId,
      floorId: "floor_01",
      currentStepId: this.currentStepId,
      currentStep: step,
      completedStepIds: [...this.completedStepIds],
      dismissedHintIds: [...this.dismissedHintIds],
      totalPhases,
      completedCount,
      progressPercent,
      skipped: this.skipped,
      paused: this.paused,
      completed: this.completed,
      showTutorialCard,
      showCompletionBanner: this.showCompletionBanner && this.completed && !this.skipped,
      objective,
      navigation,
      contextualGuide,
      dungeonGuide,
      dungeonUnlock,
      gameplayState: ctx?.gameplayState ?? null,
      notification: this.bridge.getActiveNotification(),
      persistedSnapshot:
        this.adapter.getPersistedSnapshot() ??
        createDefaultTutorialProgressDTO(this.characterId ?? "offline_local"),
    };
  }

  private buildGuidedObjective(
    ctx: TutorialSyncContext,
    activeStepId: Floor1TutorialStepId,
  ): GuidedObjectiveSummary | null {
    const qState = ctx.questState;
    const tracked: QuestRuntimeSnapshot | null =
      (qState.trackedQuestId
        ? qState.quests.find(
            (q) =>
              q.id === qState.trackedQuestId &&
              (q.status === "ACTIVE" || q.status === "COMPLETED"),
          )
        : null) ??
      qState.completedQuests[0] ??
      qState.activeQuests[0] ??
      null;

    if (tracked) {
      const turnInNpc = SHARED_NPC_BY_ID[tracked.giverNpcId] ?? FLOOR_01_SHARED_NPCS[0]!;
      const zoneName = FLOOR_01_ZONE_LABELS[turnInNpc.zoneId] ?? "Sanctuary Plaza";
      const nextUnfinished = tracked.objectives.find((o) => !o.isCompleted);
      const nextGoal =
        tracked.status === "COMPLETED"
          ? `Quay lại gặp ${turnInNpc.name} hoặc mở [J] để nhận thưởng`
          : nextUnfinished?.description ?? tracked.description;

      return {
        source: "QUEST",
        questId: tracked.id,
        title: tracked.name.toUpperCase(),
        subtitle: tracked.status === "COMPLETED" ? "Hoàn thành — Sẵn sàng trả nhiệm vụ" : "Nhiệm vụ chính đang theo dõi",
        statusLabel: tracked.status === "COMPLETED" ? "HOÀN THÀNH" : "ĐANG LÀM",
        isReadyToTurnIn: tracked.status === "COMPLETED",
        zoneName,
        nextGoal,
        rows: tracked.objectives.map((o) => ({
          id: o.id,
          text: o.description,
          currentCount: o.currentCount,
          requiredCount: o.requiredCount,
          completed: o.isCompleted,
        })),
      };
    }

    // If no active quest yet, guide the player directly via the active Tutorial step
    if (!this.skipped && !this.completed) {
      const spec = this.registry.getById(activeStepId) ?? this.registry.getDefaultStep();
      const zoneName = FLOOR_01_ZONE_LABELS[spec.navigationHint.zoneId] ?? "Sanctuary Plaza";
      return {
        source: "TUTORIAL",
        questId: spec.relatedQuestIds[0] ?? null,
        title: spec.title.toUpperCase(),
        subtitle: spec.phaseLabel,
        statusLabel: this.paused ? "TẠM DỪNG" : "HƯỚNG DẪN",
        isReadyToTurnIn: false,
        zoneName,
        nextGoal: spec.instructions[0] ?? spec.summary,
        rows: [
          {
            id: spec.id,
            text: spec.shortTitle,
            currentCount: this.completedStepIds.includes(spec.id) ? 1 : 0,
            requiredCount: 1,
            completed: this.completedStepIds.includes(spec.id),
          },
        ],
      };
    }

    return null;
  }

  private buildNavigationGuide(
    ctx: TutorialSyncContext,
    activeStepId: Floor1TutorialStepId,
    dungeonUnlock: DungeonUnlockStatusDTO | null,
  ): NavigationGuideState | null {
    // Inside Dungeon: hide overworld waypoint to avoid wall/terrain clipping confusion
    if (ctx.dungeonState.isInDungeon) {
      return null;
    }

    const qState = ctx.questState;
    const readyQuest = qState.completedQuests[0] ?? null;
    const trackedQuest =
      (qState.trackedQuestId
        ? qState.quests.find((q) => q.id === qState.trackedQuestId && q.status === "ACTIVE")
        : null) ??
      qState.activeQuests[0] ??
      null;

    // Resolve target coordinates strictly from `@infinite-realm/shared` catalogs!
    let targetId = "npc_aethelgard_guide_001";
    let targetName = "Aeliana";
    let targetZoneId = "STARTING_CITY";
    let targetX = SHARED_NPC_BY_ID["npc_aethelgard_guide_001"]?.position.x ?? 3.4;
    let targetZ = SHARED_NPC_BY_ID["npc_aethelgard_guide_001"]?.position.z ?? -4.2;

    if (readyQuest) {
      const npc = SHARED_NPC_BY_ID[readyQuest.giverNpcId] ?? FLOOR_01_SHARED_NPCS[0]!;
      targetId = npc.id;
      targetName = `${npc.name} (Trả Q)`;
      targetZoneId = npc.zoneId;
      targetX = npc.position.x;
      targetZ = npc.position.z;
    } else if (dungeonUnlock?.unlocked && activeStepId === "tut_f1_ancient_ruins_unlock") {
      const portal = FLOOR_01_TRANSITION_PORTALS.find((p) => p.id === "portal_gate_to_dungeon");
      if (portal) {
        targetId = portal.id;
        targetName = "Cổng Hầm Ngục Ancient Ruins";
        targetZoneId = "DUNGEON_GATE";
        targetX = portal.position.x;
        targetZ = portal.position.z;
      }
    } else if (trackedQuest) {
      const nextObj = trackedQuest.objectives.find((o) => !o.isCompleted);
      if (nextObj?.type === "KILL_ENEMY" || nextObj?.type === "COLLECT_ITEM") {
        const spawn = getDefaultSpawnForZone("EMERALD_OUTSKIRTS");
        targetId = "EMERALD_OUTSKIRTS";
        targetName = "Emerald Outskirts · Forest Wolf";
        targetZoneId = "OUTSKIRTS";
        targetX = spawn?.position.x ?? 0;
        targetZ = (spawn?.position.z ?? 39) + 10;
      } else if (nextObj?.type === "CLEAR_DUNGEON" || nextObj?.type === "DEFEAT_BOSS") {
        const portal = FLOOR_01_TRANSITION_PORTALS.find((p) => p.id === "portal_gate_to_dungeon");
        targetId = portal?.id ?? "portal_gate_to_dungeon";
        targetName = "Cổng Hầm Ngục Ancient Ruins";
        targetZoneId = "DUNGEON_GATE";
        targetX = portal?.position.x ?? 0;
        targetZ = portal?.position.z ?? 118.5;
      } else if (nextObj?.type === "GATHER_RESOURCE" || nextObj?.type === "DISCOVER_LOCATION") {
        const interactable =
          FLOOR_01_WORLD_INTERACTABLES.find((i) =>
            nextObj.type === "DISCOVER_LOCATION"
              ? i.kind === "EXPLORATION_POINT"
              : i.kind.startsWith("RESOURCE_"),
          ) ?? FLOOR_01_WORLD_INTERACTABLES[0]!;
        targetId = interactable.id;
        targetName = interactable.name;
        targetZoneId = interactable.zoneId;
        targetX = interactable.x;
        targetZ = interactable.z;
      } else {
        const npc = SHARED_NPC_BY_ID[trackedQuest.giverNpcId] ?? FLOOR_01_SHARED_NPCS[0]!;
        targetId = npc.id;
        targetName = npc.name;
        targetZoneId = npc.zoneId;
        targetX = npc.position.x;
        targetZ = npc.position.z;
      }
    } else if (!this.skipped && !this.completed) {
      const spec = this.registry.getById(activeStepId);
      if (spec?.navigationHint.kind === "PORTAL") {
        const portal = FLOOR_01_TRANSITION_PORTALS.find((p) => p.id === spec.navigationHint.targetId);
        if (portal) {
          targetId = portal.id;
          targetName = spec.navigationHint.label;
          targetZoneId = spec.navigationHint.zoneId;
          targetX = portal.position.x;
          targetZ = portal.position.z;
        }
      } else if (spec?.navigationHint.kind === "INTERACTABLE") {
        const node = FLOOR_01_WORLD_INTERACTABLES.find((i) => i.id === spec.navigationHint.targetId);
        if (node) {
          targetId = node.id;
          targetName = node.name;
          targetZoneId = node.zoneId;
          targetX = node.x;
          targetZ = node.z;
        }
      } else if (spec?.navigationHint.kind === "ZONE") {
        const spawn = getDefaultSpawnForZone(spec.navigationHint.targetId);
        if (spawn) {
          targetId = spec.navigationHint.targetId;
          targetName = spec.navigationHint.label;
          targetZoneId = spec.navigationHint.zoneId;
          targetX = spawn.position.x;
          targetZ = spawn.position.z;
        }
      }
    } else {
      return null;
    }

    // If target is in another zone, guide toward the next northbound/southbound transition portal
    const currentCanon = normalizeZoneKey(ctx.currentZoneId);
    const targetCanon = normalizeZoneKey(targetZoneId);
    let viaPortalLabel: string | null = null;
    let routeX = targetX;
    let routeZ = targetZ;

    if (currentCanon && targetCanon && currentCanon !== targetCanon) {
      const zonePortals = getPortalsForZone(currentCanon);
      const directPortal = zonePortals.find((p) => p.destinationZoneKey === targetCanon);
      const stepPortal =
        directPortal ??
        zonePortals.find((p) =>
          targetZ > ctx.playerZ ? p.position.z >= ctx.playerZ : p.position.z <= ctx.playerZ,
        ) ??
        zonePortals[0];
      if (stepPortal) {
        viaPortalLabel = stepPortal.label;
        routeX = stepPortal.position.x;
        routeZ = stepPortal.position.z;
      }
    }

    const dx = routeX - ctx.playerX;
    const dz = routeZ - ctx.playerZ;
    const dist = Math.hypot(dx, dz);

    // Camera forward vector in Babylon ArcRotateCamera: (-cos(alpha), -sin(alpha))
    const camFwdX = -Math.cos(ctx.cameraAlpha);
    const camFwdZ = -Math.sin(ctx.cameraAlpha);
    const camRightX = camFwdZ;
    const camRightZ = -camFwdX;
    const forwardDot = dx * camFwdX + dz * camFwdZ;
    const rightDot = dx * camRightX + dz * camRightZ;
    const relativeAngleDeg = (Math.atan2(rightDot, forwardDot) * 180) / Math.PI;

    return {
      active: true,
      targetId,
      targetName,
      targetZoneId,
      targetZoneName: FLOOR_01_ZONE_LABELS[targetZoneId] ?? targetZoneId,
      worldX: routeX,
      worldZ: routeZ,
      distanceMeters: Number(dist.toFixed(1)),
      relativeAngleDeg,
      arrowGlyph: pickArrowGlyph(relativeAngleDeg),
      viaPortalLabel,
      // Only show 3D marker when target is in current zone (or at the zone's own portal) and >= 2.6m away
      showWorldMarker: dist >= 2.6 && dist <= 95,
    };
  }

  private buildContextualGuide(
    ctx: TutorialSyncContext,
    dungeonUnlock: DungeonUnlockStatusDTO | null,
  ): ContextualGuideItem | null {
    if (this.skipped || this.paused) {
      return null;
    }

    const isDismissed = (id: string) => this.dismissedHintIds.includes(id);

    // 1. Live Dungeon Boss / Wave hint
    if (ctx.dungeonState.isInDungeon) {
      if (ctx.dungeonState.boss && !isDismissed("ctx:dungeon_boss")) {
        return {
          id: "ctx:dungeon_boss",
          kind: "DUNGEON_BOSS",
          keyHint: "1–4 / WASD",
          title: `Boss Phase ${ctx.dungeonState.boss.phase}/3 — ${ctx.dungeonState.boss.name}`,
          detail: "Né vùng cảnh báo đỏ dưới mặt đất và kết hợp Skill [1–4]!",
          accentColor: "#f87171",
        };
      }
      if (!isDismissed(`ctx:dungeon_wave_${ctx.dungeonState.wave.currentWave}`)) {
        return {
          id: `ctx:dungeon_wave_${ctx.dungeonState.wave.currentWave}`,
          kind: "DUNGEON_WAVE",
          keyHint: "LMB / 1–4",
          title: `Hầm Ngục · Đợt ${Math.max(1, ctx.dungeonState.wave.currentWave)}/${ctx.dungeonState.wave.totalWaves}`,
          detail: "Tiêu diệt toàn bộ quái để mở Cổng Phong Ấn tiếp theo.",
          accentColor: "#a78bfa",
        };
      }
      return null;
    }

    // 2. Nearby NPC -> Press E
    if (ctx.nearbyNpc && !isDismissed(`ctx:npc:${ctx.nearbyNpc.id}`)) {
      return {
        id: `ctx:npc:${ctx.nearbyNpc.id}`,
        kind: "NEARBY_NPC",
        keyHint: "E",
        title: `Tương tác cùng ${ctx.nearbyNpc.name}`,
        detail: "Nhấn [E] để mở hội thoại, nhận hoặc trả nhiệm vụ.",
        accentColor: "#7ad3ff",
      };
    }

    // 3. Nearby Loot -> Press E
    if (ctx.nearbyLoot && !isDismissed("ctx:loot_pickup")) {
      return {
        id: "ctx:loot_pickup",
        kind: "NEARBY_LOOT",
        keyHint: "E",
        title: `Vật phẩm rơi: ${ctx.nearbyLoot.itemName}`,
        detail: "Nhấn [E] để nhặt vật phẩm vào túi đồ [B].",
        accentColor: "#fbbf24",
      };
    }

    // 4. Nearby World Resource / Exploration / Chest -> Press E
    if (ctx.worldInteraction?.nearby?.canInteract && !isDismissed("ctx:world_interact")) {
      return {
        id: "ctx:world_interact",
        kind: "NEARBY_WORLD_INTERACTABLE",
        keyHint: "E",
        title: ctx.worldInteraction.nearby.name,
        detail: `Nhấn [E] để ${ctx.worldInteraction.nearby.promptAction.toLowerCase()}.`,
        accentColor: "#34d399",
      };
    }

    // 5. Targeted Enemy -> Combat controls
    if (ctx.combatState.targetEnemy && !isDismissed("ctx:combat_enemy")) {
      return {
        id: "ctx:combat_enemy",
        kind: "COMBAT_ENEMY",
        keyHint: "LMB / F / 1–4",
        title: `Đang giao chiến: ${ctx.combatState.targetEnemy.name}`,
        detail: "Nhấn Chuột Trái [LMB] hoặc [F] đánh thường, [1–4] dùng kỹ năng.",
        accentColor: "#fb7185",
      };
    }

    // 6. Quest Completed -> Return to NPC
    const readyQuest = ctx.questState.completedQuests[0];
    if (readyQuest && !isDismissed(`ctx:turnin:${readyQuest.id}`)) {
      return {
        id: `ctx:turnin:${readyQuest.id}`,
        kind: "QUEST_READY_TURN_IN",
        keyHint: "J / E",
        title: `Hoàn thành: ${readyQuest.name}`,
        detail: "Quay lại gặp Aeliana hoặc nhấn [J] để nhận phần thưởng!",
        accentColor: "#fde047",
      };
    }

    // 7. Dungeon Unlocked -> Guide to Dungeon Gate
    if (
      dungeonUnlock?.unlocked &&
      !this.completed &&
      !isDismissed("ctx:dungeon_unlocked")
    ) {
      return {
        id: "ctx:dungeon_unlocked",
        kind: "DUNGEON_UNLOCKED",
        keyHint: "N → Gate",
        title: "Ancient Ruins Dungeon Đã Mở Khóa!",
        detail: "Đi lên phía Bắc tới Aethelgard Dungeon Gate và nhấn [E] để vào hầm ngục.",
        accentColor: "#38bdf8",
      };
    }

    return null;
  }
}
