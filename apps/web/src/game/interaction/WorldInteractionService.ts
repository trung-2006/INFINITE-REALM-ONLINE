import type { Scene } from "@babylonjs/core";
import {
  isOneTimeWorldInteractable,
  type ServerWorldInteractResultDTO,
  type ServerWorldInteractStartedDTO,
  type WorldDiscoveryProgressDTO,
  type WorldInteractableDefinition,
  type WorldInteractableRuntimeSnapshotDTO,
} from "@infinite-realm/shared";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { TerrainHeightProvider } from "../terrain/TerrainHeightProvider";
import {
  createWorldInteractableMaterialPool,
  disposeWorldInteractableMaterialPool,
  WorldInteractable,
  type WorldInteractableMaterialPool,
} from "./WorldInteractable";
import { findBestWorldInteractable } from "./WorldInteractionDetector";
import { WorldInteractionFeedback } from "./WorldInteractionFeedback";
import {
  DEFAULT_WORLD_INTERACTION_REGISTRY,
  type WorldInteractionRegistry,
} from "./WorldInteractionRegistry";
import type {
  ActiveGatherState,
  NearbyWorldInteractableInfo,
  WorldInteractionHUDState,
} from "./WorldInteractionTypes";

export interface WorldInteractionTransport {
  isOnline(): boolean;
  sendWorldInteractStart(interactableId: string, requestId: string): boolean;
  sendWorldInteractComplete(interactableId: string, requestId: string): boolean;
  requestWorldDiscoverySync(floorId?: string): boolean;
}

export interface WorldInteractionRewardHooks {
  onGrantOfflineRewards?: (result: ServerWorldInteractResultDTO) => void;
  onOnlineRewardConfirmed?: (result: ServerWorldInteractResultDTO) => void;
}

/**
 * Client-side orchestrator for Task 019-I World Interaction & Exploration System.
 * Coordinates 3D WorldInteractables, proximity/priority detection, timed gathering,
 * server-authoritative sync (ONLINE) or deterministic local preview (OFFLINE),
 * and clean zero-leak disposal on map change.
 */
export class WorldInteractionService {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private readonly registry: WorldInteractionRegistry;
  private readonly transport: WorldInteractionTransport;
  private readonly hooks: WorldInteractionRewardHooks;
  private readonly feedback = new WorldInteractionFeedback();

  private mapId = "";
  private floorId = "floor_01";
  private pool: WorldInteractableMaterialPool | null = null;
  private readonly interactables = new Map<string, WorldInteractable>();
  private currentNearby: NearbyWorldInteractableInfo | null = null;
  private currentNearestEntity: WorldInteractable | null = null;
  private activeGather: ActiveGatherState | null = null;
  private requestSeq = 0;

  private discovery: WorldDiscoveryProgressDTO = {
    floorId: "floor_01",
    discoveredIds: [],
    openedChestIds: [],
    gatheredResourceCounts: {},
    entries: [],
    totalInteractables: 0,
    discoveredCount: 0,
    completionPercent: 0,
  };
  private readonly pendingNodeSnapshots = new Map<string, WorldInteractableRuntimeSnapshotDTO>();
  private readonly offlineClaims = new Map<string, number>();

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    transport: WorldInteractionTransport,
    hooks: WorldInteractionRewardHooks = {},
    registry: WorldInteractionRegistry = DEFAULT_WORLD_INTERACTION_REGISTRY,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.transport = transport;
    this.hooks = hooks;
    this.registry = registry;
  }

  public loadForMap(
    mapId: string,
    heightProvider?: TerrainHeightProvider | null,
  ): void {
    this.unloadMap();
    this.mapId = mapId;
    const defs = this.registry.getForMap(mapId);
    if (defs.length === 0) {
      this.discovery = { ...this.discovery, totalInteractables: 0 };
      return;
    }

    this.floorId = defs[0]!.floorId;
    this.pool = createWorldInteractableMaterialPool(this.scene, mapId);
    for (const def of defs) {
      const groundY = heightProvider ? heightProvider.getHeightAt(def.x, def.z) : 0;
      const entity = new WorldInteractable(this.scene, def, groundY, this.pool);
      this.interactables.set(def.id, entity);
    }

    this.discovery = { ...this.discovery, floorId: this.floorId, totalInteractables: defs.length };
    this.applyDiscoveryStatesToEntities();
    for (const snap of this.pendingNodeSnapshots.values()) {
      this.applyNodeSnapshot(snap);
    }
  }

  public unloadMap(): void {
    this.activeGather = null;
    this.currentNearby = null;
    this.currentNearestEntity = null;
    for (const entity of this.interactables.values()) {
      entity.dispose();
    }
    this.interactables.clear();
    if (this.pool) {
      disposeWorldInteractableMaterialPool(this.pool);
      this.pool = null;
    }
  }

  public update(
    playerX: number,
    playerZ: number,
    elapsedSeconds: number,
    isBlocked: boolean,
    nowMs = Date.now(),
  ): NearbyWorldInteractableInfo | null {
    // 1. Update animations & offline respawn timers
    for (const entity of this.interactables.values()) {
      if (!this.transport.isOnline() && entity.getState() === "DEPLETED") {
        if (entity.getRespawnRemainingSeconds(nowMs) <= 0) {
          entity.setState("AVAILABLE", 0);
        }
      }
      entity.update(elapsedSeconds, nowMs);
    }

    // 2. Advance timed gathering progress
    if (this.activeGather) {
      const entity = this.interactables.get(this.activeGather.interactableId);
      if (!entity || entity.getDistanceXZ(playerX, playerZ) > entity.definition.interactionRadius + 1.4) {
        this.activeGather = null;
        this.feedback.showNotice("Đã hủy thu thập", "Bạn đã di chuyển ra khỏi phạm vi.", "warning", nowMs);
      } else {
        const elapsed = Math.max(0, nowMs - this.activeGather.startedAt);
        const progress =
          this.activeGather.durationMs > 0
            ? Math.min(1, elapsed / this.activeGather.durationMs)
            : 1;
        this.activeGather = { ...this.activeGather, progress };

        if (progress >= 1) {
          const { interactableId, requestId } = this.activeGather;
          this.activeGather = null;
          if (this.transport.isOnline()) {
            this.transport.sendWorldInteractComplete(interactableId, requestId);
          } else {
            this.completeOffline(entity.definition, requestId, nowMs);
          }
        }
      }
    }

    // 3. Detect best nearby interactable
    const list = [...this.interactables.values()];
    const match = findBestWorldInteractable(
      playerX,
      playerZ,
      list,
      isBlocked || this.feedback.getActiveLore() !== null,
      (x1, z1, x2, z2) => this.physics.hasLineOfSightXZ(x1, z1, x2, z2),
      nowMs,
    );

    this.currentNearestEntity = match?.interactable ?? null;
    this.currentNearby = match?.info ?? null;

    for (const entity of list) {
      entity.setHighlighted(entity === this.currentNearestEntity && Boolean(match?.info.canInteract));
    }

    return this.currentNearby;
  }

  public tryInteractNearest(nowMs = Date.now()): boolean {
    if (this.activeGather) return false;
    const entity = this.currentNearestEntity;
    if (!entity || !this.currentNearby?.canInteract) return false;

    const def = entity.definition;
    const requestId = `wreq_${Date.now().toString(36)}_${++this.requestSeq}`;
    entity.triggerFeedbackPulse(nowMs);

    if (this.transport.isOnline()) {
      if (def.gatherDurationMs > 0) {
        this.activeGather = {
          interactableId: def.id,
          name: def.name,
          promptAction: def.promptAction,
          requestId,
          startedAt: nowMs,
          durationMs: def.gatherDurationMs,
          progress: 0,
        };
        this.transport.sendWorldInteractStart(def.id, requestId);
      } else {
        // Instant exploration / chest open (server still validates distance, state & one-time claim)
        this.transport.sendWorldInteractComplete(def.id, requestId);
      }
      return true;
    }

    // Offline local preview mode
    if (def.gatherDurationMs > 0) {
      entity.setState("GATHERING");
      this.activeGather = {
        interactableId: def.id,
        name: def.name,
        promptAction: def.promptAction,
        requestId,
        startedAt: nowMs,
        durationMs: def.gatherDurationMs,
        progress: 0,
      };
    } else {
      this.completeOffline(def, requestId, nowMs);
    }
    return true;
  }

  public handleServerInteractStarted(dto: ServerWorldInteractStartedDTO): void {
    if (this.activeGather && this.activeGather.requestId === dto.requestId) {
      this.activeGather = {
        ...this.activeGather,
        startedAt: Date.now(),
        durationMs: dto.gatherDurationMs + 80,
      };
    }
  }

  public handleServerInteractResult(dto: ServerWorldInteractResultDTO): void {
    const entity = this.interactables.get(dto.interactableId);
    const def = entity?.definition ?? this.registry.getById(dto.interactableId);
    if (entity) {
      if (dto.state === "DEPLETED") {
        entity.setState("DEPLETED", dto.respawnAt ?? 0);
      } else if (dto.state === "OPENED") {
        entity.setState("OPENED");
      } else if (dto.state === "DISCOVERED") {
        entity.setState("DISCOVERED");
      }
      entity.triggerFeedbackPulse();
    }
    if (def) {
      this.feedback.showResult(def, dto);
    }
    this.hooks.onOnlineRewardConfirmed?.(dto);
  }

  public handleServerDiscoverySync(progress: WorldDiscoveryProgressDTO): void {
    this.discovery = progress;
    this.applyDiscoveryStatesToEntities();
  }

  public handleServerNodeStates(nodes: readonly WorldInteractableRuntimeSnapshotDTO[]): void {
    for (const snap of nodes) {
      this.pendingNodeSnapshots.set(snap.interactableId, snap);
      this.applyNodeSnapshot(snap);
    }
  }

  public handleServerReject(code: string, message: string): void {
    if (
      code.startsWith("INTERACT") ||
      code === "CHEST_ALREADY_OPENED" ||
      code === "ALREADY_DISCOVERED" ||
      code === "ALREADY_CLAIMED" ||
      code === "GATHER_TOO_EARLY" ||
      code === "DUPLICATE_REQUEST" ||
      code === "DISCOVERY_NOT_READY" ||
      code === "INVENTORY_FULL" ||
      code === "PLAYER_DEAD" ||
      code === "PERSISTENCE_FAILED"
    ) {
      this.activeGather = null;
      this.feedback.showNotice("Không thể tương tác", message, "warning");
    }
  }

  public closeLoreModal(): void {
    this.feedback.closeLore();
  }

  public getHUDState(nowMs = Date.now()): WorldInteractionHUDState {
    return {
      nearby: this.currentNearby,
      gathering: this.activeGather,
      activeLore: this.feedback.getActiveLore(),
      toast: this.feedback.getToast(nowMs),
      discovery: this.discovery,
    };
  }

  public getDiagnostics(): Record<string, unknown> {
    const states: Record<string, string> = {};
    for (const [id, ent] of this.interactables.entries()) {
      states[id] = ent.getState();
    }
    return {
      mapId: this.mapId,
      floorId: this.floorId,
      interactableCount: this.interactables.size,
      nearby: this.currentNearby,
      gathering: this.activeGather,
      activeLore: this.feedback.getActiveLore(),
      discovery: this.discovery,
      states,
    };
  }

  public dispose(): void {
    this.unloadMap();
    this.feedback.reset();
    this.pendingNodeSnapshots.clear();
  }

  private applyDiscoveryStatesToEntities(): void {
    const discovered = new Set(this.discovery.discoveredIds);
    const opened = new Set(this.discovery.openedChestIds);
    for (const [id, entity] of this.interactables.entries()) {
      if (entity.definition.kind === "EXPLORATION_POINT" && discovered.has(id)) {
        entity.setState("DISCOVERED");
      } else if (entity.definition.kind === "TREASURE_CHEST" && opened.has(id)) {
        entity.setState("OPENED");
      }
    }
  }

  private applyNodeSnapshot(snap: WorldInteractableRuntimeSnapshotDTO): void {
    const entity = this.interactables.get(snap.interactableId);
    if (!entity || isOneTimeWorldInteractable(entity.definition.kind)) return;
    entity.setState(snap.state, snap.respawnAt);
  }

  private completeOffline(
    def: WorldInteractableDefinition,
    requestId: string,
    nowMs: number,
  ): void {
    const prev = this.offlineClaims.get(def.id) ?? 0;
    if (isOneTimeWorldInteractable(def.kind) && prev > 0) return;

    this.offlineClaims.set(def.id, prev + 1);
    const entity = this.interactables.get(def.id);
    const respawnAt = def.respawnSeconds > 0 ? nowMs + def.respawnSeconds * 1000 : undefined;
    const resultState =
      def.kind === "TREASURE_CHEST"
        ? "OPENED"
        : def.kind === "EXPLORATION_POINT"
          ? "DISCOVERED"
          : "DEPLETED";
    entity?.setState(resultState, respawnAt ?? 0);

    const items = def.reward.lootTable.map((e) => ({
      itemId: e.itemId,
      itemName: e.itemId,
      quantity: e.minQuantity,
    }));
    const result: ServerWorldInteractResultDTO = {
      eventId: `offline_${requestId}`,
      interactableId: def.id,
      requestId,
      kind: def.kind,
      state: resultState,
      firstDiscovery: prev === 0,
      expGained: def.reward.exp,
      goldGained: def.reward.gold,
      items,
      ...(def.loreTitle ? { loreTitle: def.loreTitle } : {}),
      ...(def.loreBody ? { loreBody: def.loreBody } : {}),
      ...(respawnAt ? { respawnAt } : {}),
      timestamp: nowMs,
    };

    const discoveredIds = [...this.discovery.discoveredIds];
    const openedChestIds = [...this.discovery.openedChestIds];
    const gatheredResourceCounts = { ...this.discovery.gatheredResourceCounts };
    if (def.kind === "EXPLORATION_POINT" && !discoveredIds.includes(def.id)) {
      discoveredIds.push(def.id);
    } else if (def.kind === "TREASURE_CHEST" && !openedChestIds.includes(def.id)) {
      openedChestIds.push(def.id);
    } else {
      gatheredResourceCounts[def.id] = prev + 1;
    }
    const discoveredCount =
      discoveredIds.length + openedChestIds.length + Object.keys(gatheredResourceCounts).length;
    this.discovery = {
      ...this.discovery,
      discoveredIds,
      openedChestIds,
      gatheredResourceCounts,
      discoveredCount,
      completionPercent:
        this.discovery.totalInteractables > 0
          ? Math.min(100, Math.round((discoveredCount / this.discovery.totalInteractables) * 100))
          : 0,
    };

    this.feedback.showResult(def, result, nowMs);
    this.hooks.onGrantOfflineRewards?.(result);
  }
}
