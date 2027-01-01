import crypto from "node:crypto";
import {
  getWorldInteractableById,
  getWorldInteractablesForMap,
  isOneTimeWorldInteractable,
  type ServerWorldInteractResultDTO,
  type ServerWorldInteractStartedDTO,
  type WorldDiscoveryEntryDTO,
  type WorldDiscoveryProgressDTO,
  type WorldInteractableDefinition,
  type WorldInteractableRuntimeSnapshotDTO,
  type WorldInteractionRewardItemDTO,
} from "@infinite-realm/shared";
import { SIM_ITEM_STACK_RULES } from "../config/WorldSimulationConfig.js";

const SERVER_RANGE_TOLERANCE_M = 1.25;
const GATHER_DURATION_TOLERANCE_MS = 120;
const GATHER_TIMEOUT_MS = 12_000;
const MAX_PROCESSED_REQUEST_IDS = 2000;

interface SharedNodeRuntime {
  state: "AVAILABLE" | "GATHERING" | "DEPLETED";
  respawnAt: number;
  gathererSessionId: string | null;
  gatherRequestId: string | null;
  gatherStartedAt: number;
}

interface ActiveGatherAttempt {
  readonly interactableId: string;
  readonly requestId: string;
  readonly startedAt: number;
}

export interface SessionGatherStatus {
  readonly x: number;
  readonly z: number;
  readonly alive: boolean;
  readonly inDungeon: boolean;
}

export interface PreparedWorldInteraction {
  readonly sessionId: string;
  readonly characterId: string;
  readonly requestId: string;
  readonly definition: WorldInteractableDefinition;
  readonly result: ServerWorldInteractResultDTO;
  readonly completedAt: number;
  readonly isSharedNode: boolean;
  readonly previousNodeState: "AVAILABLE" | "GATHERING" | null;
}

export type WorldInteractStartOutcome =
  | {
      readonly ok: true;
      readonly started: ServerWorldInteractStartedDTO;
      readonly nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null;
      readonly changedNodes: readonly WorldInteractableRuntimeSnapshotDTO[];
    }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly changedNodes?: readonly WorldInteractableRuntimeSnapshotDTO[];
    };

export type WorldInteractPrepareOutcome =
  | {
      readonly ok: true;
      readonly prepared: PreparedWorldInteraction;
    }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly changedNodes?: readonly WorldInteractableRuntimeSnapshotDTO[];
    };

export type WorldInteractCompleteOutcome =
  | {
      readonly ok: true;
      readonly result: ServerWorldInteractResultDTO;
      readonly nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null;
      readonly changedNodes: readonly WorldInteractableRuntimeSnapshotDTO[];
      readonly definition: WorldInteractableDefinition;
    }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly changedNodes?: readonly WorldInteractableRuntimeSnapshotDTO[];
    };

/**
 * Hardened, server-authoritative World Interaction & Exploration simulation (Task 019-I / 019-I-HF).
 *
 * Guarantees:
 * - Strictly 1 active gather per session; switching targets releases old node -> AVAILABLE
 * - Automatic release on player death, disconnect, map/dungeon exit, out-of-range, cancel, or timeout
 * - Per-character PostgreSQL discovery hydration readiness gate (DISCOVERY_NOT_READY until hydrated)
 * - Two-phase prepare -> persist -> commit/rollback so DB failures/INVENTORY_FULL never desync state
 * - Replay protection (requestId), cooldown enforcement, and zero reward duplication
 */
export class WorldInteractionSimulation {
  private readonly mapId: string;
  private readonly floorId: string;
  private readonly definitions: readonly WorldInteractableDefinition[];
  private readonly sharedNodes = new Map<string, SharedNodeRuntime>();
  private readonly characterDiscoveries = new Map<string, Map<string, WorldDiscoveryEntryDTO>>();
  private readonly discoveryReady = new Set<string>();
  private readonly characterCooldowns = new Map<string, number>();
  private readonly activeGathersBySession = new Map<string, ActiveGatherAttempt>();
  private readonly inFlightCharacters = new Set<string>();
  private readonly inFlightRequestIds = new Set<string>();
  private readonly processedRequestIds = new Set<string>();
  private readonly rng: () => number;

  constructor(mapId = "floor_01_aethelgard", floorId = "floor_01", rng: () => number = Math.random) {
    this.mapId = mapId;
    this.floorId = floorId;
    this.rng = rng;
    this.definitions = getWorldInteractablesForMap(mapId);

    for (const def of this.definitions) {
      if (!isOneTimeWorldInteractable(def.kind)) {
        this.sharedNodes.set(def.id, {
          state: "AVAILABLE",
          respawnAt: 0,
          gathererSessionId: null,
          gatherRequestId: null,
          gatherStartedAt: 0,
        });
      }
    }
  }

  public markCharacterHydrationPending(characterId: string): void {
    this.discoveryReady.delete(characterId);
  }

  public markCharacterHydrationFailed(characterId: string): void {
    this.discoveryReady.delete(characterId);
  }

  public isCharacterHydrationReady(characterId: string): boolean {
    return this.discoveryReady.has(characterId);
  }

  public hydrateCharacterDiscoveries(
    characterId: string,
    entries: readonly WorldDiscoveryEntryDTO[],
  ): void {
    const map = new Map<string, WorldDiscoveryEntryDTO>();
    for (const entry of entries) {
      map.set(entry.interactableId, entry);
    }
    this.characterDiscoveries.set(characterId, map);
    this.discoveryReady.add(characterId);
  }

  /**
   * Cancels any active gather owned by `sessionId` and restores its shared node to AVAILABLE.
   */
  public cancelGather(sessionId: string): WorldInteractableRuntimeSnapshotDTO | null {
    return this.releaseActiveGather(sessionId);
  }

  /**
   * Releases any active gather held by `sessionId` (used on disconnect, room eviction, dungeon enter, death).
   */
  public removeSession(sessionId: string): WorldInteractableRuntimeSnapshotDTO | null {
    return this.releaseActiveGather(sessionId);
  }

  public getActiveGatherForSession(sessionId: string): ActiveGatherAttempt | null {
    return this.activeGathersBySession.get(sessionId) ?? null;
  }

  public getAllNodeSnapshots(): WorldInteractableRuntimeSnapshotDTO[] {
    const out: WorldInteractableRuntimeSnapshotDTO[] = [];
    for (const [id, node] of this.sharedNodes.entries()) {
      out.push(this.toNodeSnapshot(id, node));
    }
    return out;
  }

  public getNodeSnapshot(interactableId: string): WorldInteractableRuntimeSnapshotDTO | null {
    const node = this.sharedNodes.get(interactableId);
    return node ? this.toNodeSnapshot(interactableId, node) : null;
  }

  public getDiscoveryProgress(characterId: string): WorldDiscoveryProgressDTO {
    const entries = [...(this.characterDiscoveries.get(characterId)?.values() ?? [])].filter(
      (e) => e.floorId === this.floorId,
    );
    const discoveredIds: string[] = [];
    const openedChestIds: string[] = [];
    const gatheredResourceCounts: Record<string, number> = {};

    for (const entry of entries) {
      if (entry.kind === "EXPLORATION_POINT") {
        discoveredIds.push(entry.interactableId);
      } else if (entry.kind === "TREASURE_CHEST") {
        openedChestIds.push(entry.interactableId);
      } else {
        gatheredResourceCounts[entry.interactableId] = entry.count;
      }
    }

    const totalInteractables = this.definitions.length;
    const discoveredCount = entries.length;
    const completionPercent =
      totalInteractables > 0
        ? Math.min(100, Math.round((discoveredCount / totalInteractables) * 100))
        : 0;

    return {
      floorId: this.floorId,
      discoveredIds,
      openedChestIds,
      gatheredResourceCounts,
      entries,
      totalInteractables,
      discoveredCount,
      completionPercent,
    };
  }

  public startInteraction(input: {
    readonly sessionId: string;
    readonly characterId: string;
    readonly playerX: number;
    readonly playerZ: number;
    readonly playerAlive: boolean;
    readonly interactableId: string;
    readonly requestId: string;
    readonly requiresHydration?: boolean;
    readonly nowMs?: number;
  }): WorldInteractStartOutcome {
    const now = input.nowMs ?? Date.now();

    if (input.requiresHydration && !this.discoveryReady.has(input.characterId)) {
      return {
        ok: false,
        code: "DISCOVERY_NOT_READY",
        message: "Đang tải dữ liệu khám phá từ máy chủ, vui lòng thử lại sau giây lát.",
      };
    }

    if (!input.playerAlive) {
      const released = this.releaseActiveGather(input.sessionId);
      return {
        ok: false,
        code: "PLAYER_DEAD",
        message: "Không thể tương tác khi nhân vật đã gục ngã.",
        ...(released ? { changedNodes: [released] } : {}),
      };
    }

    if (this.inFlightCharacters.has(input.characterId)) {
      return {
        ok: false,
        code: "INTERACT_IN_PROGRESS",
        message: "Đang xử lý phần thưởng tương tác trước đó.",
      };
    }

    const def = getWorldInteractableById(input.interactableId);
    if (!def || def.mapId !== this.mapId) {
      return {
        ok: false,
        code: "INTERACTABLE_NOT_FOUND",
        message: "Đối tượng tương tác không tồn tại trên bản đồ này.",
      };
    }

    if (
      this.processedRequestIds.has(input.requestId) ||
      this.inFlightRequestIds.has(input.requestId)
    ) {
      return { ok: false, code: "DUPLICATE_REQUEST", message: "Yêu cầu tương tác đã được xử lý." };
    }

    const dist = Math.hypot(input.playerX - def.x, input.playerZ - def.z);
    if (dist > def.interactionRadius + SERVER_RANGE_TOLERANCE_M) {
      return {
        ok: false,
        code: "INTERACT_OUT_OF_RANGE",
        message: `Quá xa để tương tác (${dist.toFixed(1)}m > ${(def.interactionRadius + SERVER_RANGE_TOLERANCE_M).toFixed(1)}m).`,
      };
    }

    const cooldownUntil = this.characterCooldowns.get(input.characterId) ?? 0;
    if (now < cooldownUntil) {
      return { ok: false, code: "INTERACT_COOLDOWN", message: "Vui lòng chờ hồi chiêu tương tác." };
    }

    const charDisc = this.characterDiscoveries.get(input.characterId);
    if (isOneTimeWorldInteractable(def.kind) && charDisc?.has(def.id)) {
      return {
        ok: false,
        code: def.kind === "TREASURE_CHEST" ? "CHEST_ALREADY_OPENED" : "ALREADY_DISCOVERED",
        message:
          def.kind === "TREASURE_CHEST"
            ? "Bạn đã mở rương kho báu này trước đó."
            : "Bạn đã khám phá địa điểm này trước đó.",
      };
    }

    // Validate target shared node BEFORE releasing the previous node (atomic switch)
    const targetNode = this.sharedNodes.get(def.id);
    if (targetNode) {
      if (targetNode.state === "DEPLETED" && now < targetNode.respawnAt) {
        return {
          ok: false,
          code: "INTERACTABLE_DEPLETED",
          message: "Tài nguyên này đã cạn kiệt, hãy chờ hồi sinh.",
        };
      }
      if (targetNode.state === "DEPLETED" && now >= targetNode.respawnAt) {
        targetNode.state = "AVAILABLE";
        targetNode.respawnAt = 0;
      }
      if (
        targetNode.state === "GATHERING" &&
        targetNode.gathererSessionId &&
        targetNode.gathererSessionId !== input.sessionId
      ) {
        return {
          ok: false,
          code: "INTERACTABLE_BUSY",
          message: "Người chơi khác đang thu thập tài nguyên này.",
        };
      }
    }

    // Strictly 1 active gather per session: release any previous node owned by this session
    const changedNodes: WorldInteractableRuntimeSnapshotDTO[] = [];
    const prevActive = this.activeGathersBySession.get(input.sessionId);
    if (prevActive && prevActive.interactableId !== def.id) {
      const releasedPrev = this.releaseActiveGather(input.sessionId);
      if (releasedPrev) {
        changedNodes.push(releasedPrev);
      }
    }

    let nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null = null;
    if (targetNode) {
      targetNode.state = "GATHERING";
      targetNode.gathererSessionId = input.sessionId;
      targetNode.gatherRequestId = input.requestId;
      targetNode.gatherStartedAt = now;
      nodeSnapshot = this.toNodeSnapshot(def.id, targetNode);
      changedNodes.push(nodeSnapshot);
    }

    this.activeGathersBySession.set(input.sessionId, {
      interactableId: def.id,
      requestId: input.requestId,
      startedAt: now,
    });

    return {
      ok: true,
      started: {
        interactableId: def.id,
        requestId: input.requestId,
        gatherDurationMs: def.gatherDurationMs,
        startedAt: now,
      },
      nodeSnapshot,
      changedNodes,
    };
  }

  /**
   * Phase 1 of atomic completion: validates everything, locks character/request in-flight,
   * and rolls server rewards WITHOUT permanently claiming chest/depleting node until DB commit.
   */
  public prepareCompleteInteraction(input: {
    readonly sessionId: string;
    readonly characterId: string;
    readonly playerX: number;
    readonly playerZ: number;
    readonly playerAlive: boolean;
    readonly interactableId: string;
    readonly requestId: string;
    readonly requiresHydration?: boolean;
    readonly nowMs?: number;
  }): WorldInteractPrepareOutcome {
    const now = input.nowMs ?? Date.now();

    if (input.requiresHydration && !this.discoveryReady.has(input.characterId)) {
      return {
        ok: false,
        code: "DISCOVERY_NOT_READY",
        message: "Đang tải dữ liệu khám phá từ máy chủ, vui lòng thử lại sau giây lát.",
      };
    }

    if (!input.playerAlive) {
      const released = this.releaseActiveGather(input.sessionId);
      return {
        ok: false,
        code: "PLAYER_DEAD",
        message: "Không thể hoàn tất tương tác khi đã gục ngã.",
        ...(released ? { changedNodes: [released] } : {}),
      };
    }

    if (
      this.processedRequestIds.has(input.requestId) ||
      this.inFlightRequestIds.has(input.requestId)
    ) {
      return {
        ok: false,
        code: "DUPLICATE_REQUEST",
        message: "Yêu cầu tương tác đã được xử lý (chống replay).",
      };
    }

    if (this.inFlightCharacters.has(input.characterId)) {
      return {
        ok: false,
        code: "INTERACT_IN_PROGRESS",
        message: "Đang xác nhận giao dịch tương tác trước đó.",
      };
    }

    const def = getWorldInteractableById(input.interactableId);
    if (!def || def.mapId !== this.mapId) {
      return {
        ok: false,
        code: "INTERACTABLE_NOT_FOUND",
        message: "Đối tượng tương tác không tồn tại.",
      };
    }

    const dist = Math.hypot(input.playerX - def.x, input.playerZ - def.z);
    if (dist > def.interactionRadius + SERVER_RANGE_TOLERANCE_M) {
      const released = this.releaseActiveGather(input.sessionId);
      return {
        ok: false,
        code: "INTERACT_OUT_OF_RANGE",
        message: "Bạn đã di chuyển ra ngoài phạm vi tương tác.",
        ...(released ? { changedNodes: [released] } : {}),
      };
    }

    const cooldownUntil = this.characterCooldowns.get(input.characterId) ?? 0;
    if (def.gatherDurationMs === 0 && now < cooldownUntil) {
      return { ok: false, code: "INTERACT_COOLDOWN", message: "Vui lòng chờ hồi chiêu tương tác." };
    }

    const active = this.activeGathersBySession.get(input.sessionId);
    if (def.gatherDurationMs > 0) {
      if (!active || active.interactableId !== def.id || active.requestId !== input.requestId) {
        return {
          ok: false,
          code: "INTERACT_NOT_STARTED",
          message: "Phiên thu thập chưa được khởi tạo hợp lệ hoặc đã bị thay thế.",
        };
      }
      if (now - active.startedAt < def.gatherDurationMs - GATHER_DURATION_TOLERANCE_MS) {
        return {
          ok: false,
          code: "GATHER_TOO_EARLY",
          message: "Chưa đủ thời gian thu thập tài nguyên.",
        };
      }
    }

    const charDisc = this.characterDiscoveries.get(input.characterId);
    const alreadyClaimed = Boolean(charDisc?.has(def.id));
    if (isOneTimeWorldInteractable(def.kind) && alreadyClaimed) {
      const released = this.releaseActiveGather(input.sessionId);
      return {
        ok: false,
        code: def.kind === "TREASURE_CHEST" ? "CHEST_ALREADY_OPENED" : "ALREADY_DISCOVERED",
        message: "Phần thưởng của đối tượng này chỉ được nhận một lần duy nhất.",
        ...(released ? { changedNodes: [released] } : {}),
      };
    }

    const node = this.sharedNodes.get(def.id);
    let previousNodeState: "AVAILABLE" | "GATHERING" | null = null;
    if (node) {
      if (node.state === "DEPLETED" && now < node.respawnAt) {
        const released = this.releaseActiveGather(input.sessionId);
        return {
          ok: false,
          code: "INTERACTABLE_DEPLETED",
          message: "Tài nguyên đã bị người chơi khác thu thập.",
          ...(released ? { changedNodes: [released] } : {}),
        };
      }
      if (
        node.state === "GATHERING" &&
        node.gathererSessionId &&
        node.gathererSessionId !== input.sessionId
      ) {
        return {
          ok: false,
          code: "INTERACTABLE_BUSY",
          message: "Tài nguyên đang bị người chơi khác khai thác.",
        };
      }
      previousNodeState = node.state === "DEPLETED" ? "AVAILABLE" : node.state;
      // Hold exclusive lock on the shared node while PostgreSQL transaction executes
      node.state = "GATHERING";
      node.gathererSessionId = input.sessionId;
      node.gatherRequestId = input.requestId;
    }

    // Roll rewards strictly on server
    const items: WorldInteractionRewardItemDTO[] = [];
    for (const entry of def.reward.lootTable) {
      if (this.rng() <= entry.dropChance) {
        const span = Math.max(0, entry.maxQuantity - entry.minQuantity);
        const qty = entry.minQuantity + (span > 0 ? Math.floor(this.rng() * (span + 1)) : 0);
        const spec = SIM_ITEM_STACK_RULES[entry.itemId];
        if (qty > 0 && spec) {
          items.push({ itemId: entry.itemId, itemName: spec.name, quantity: qty });
        }
      }
    }

    this.inFlightCharacters.add(input.characterId);
    this.inFlightRequestIds.add(input.requestId);

    const respawnAt = node ? now + def.respawnSeconds * 1000 : undefined;
    const resultState =
      def.kind === "TREASURE_CHEST"
        ? "OPENED"
        : def.kind === "EXPLORATION_POINT"
          ? "DISCOVERED"
          : "DEPLETED";

    const result: ServerWorldInteractResultDTO = {
      eventId: `wint_${crypto.randomBytes(8).toString("hex")}`,
      interactableId: def.id,
      requestId: input.requestId,
      kind: def.kind,
      state: resultState,
      firstDiscovery: !alreadyClaimed,
      expGained: def.reward.exp,
      goldGained: def.reward.gold,
      items,
      ...(def.loreTitle ? { loreTitle: def.loreTitle } : {}),
      ...(def.loreBody ? { loreBody: def.loreBody } : {}),
      ...(respawnAt ? { respawnAt } : {}),
      timestamp: now,
    };

    return {
      ok: true,
      prepared: {
        sessionId: input.sessionId,
        characterId: input.characterId,
        requestId: input.requestId,
        definition: def,
        result,
        completedAt: now,
        isSharedNode: Boolean(node),
        previousNodeState,
      },
    };
  }

  /**
   * Phase 2A: Commits a prepared interaction after PostgreSQL persistence succeeds.
   */
  public commitPreparedInteraction(prepared: PreparedWorldInteraction): {
    readonly nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null;
    readonly changedNodes: readonly WorldInteractableRuntimeSnapshotDTO[];
  } {
    this.inFlightCharacters.delete(prepared.characterId);
    this.inFlightRequestIds.delete(prepared.requestId);
    this.recordRequestId(prepared.requestId);
    this.characterCooldowns.set(
      prepared.characterId,
      prepared.completedAt + prepared.definition.cooldownMs,
    );

    const active = this.activeGathersBySession.get(prepared.sessionId);
    if (active && active.requestId === prepared.requestId) {
      this.activeGathersBySession.delete(prepared.sessionId);
    }

    let charDisc = this.characterDiscoveries.get(prepared.characterId);
    if (!charDisc) {
      charDisc = new Map();
      this.characterDiscoveries.set(prepared.characterId, charDisc);
    }
    const prevEntry = charDisc.get(prepared.definition.id);
    charDisc.set(prepared.definition.id, {
      interactableId: prepared.definition.id,
      floorId: prepared.definition.floorId,
      mapId: prepared.definition.mapId,
      zoneId: prepared.definition.zoneId,
      kind: prepared.definition.kind,
      count: (prevEntry?.count ?? 0) + 1,
      firstClaimedAt: prevEntry?.firstClaimedAt ?? new Date(prepared.completedAt).toISOString(),
    });

    const changedNodes: WorldInteractableRuntimeSnapshotDTO[] = [];
    let nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null = null;
    const node = this.sharedNodes.get(prepared.definition.id);
    if (node) {
      node.state = "DEPLETED";
      node.respawnAt = prepared.result.respawnAt ?? prepared.completedAt + prepared.definition.respawnSeconds * 1000;
      node.gathererSessionId = null;
      node.gatherRequestId = null;
      node.gatherStartedAt = 0;
      nodeSnapshot = this.toNodeSnapshot(prepared.definition.id, node);
      changedNodes.push(nodeSnapshot);
    }

    return { nodeSnapshot, changedNodes };
  }

  /**
   * Phase 2B: Rolls back a prepared interaction if PostgreSQL persistence fails
   * (e.g., INVENTORY_FULL or transient DB failure) so ZERO rewards or chests are lost!
   */
  public rollbackPreparedInteraction(prepared: PreparedWorldInteraction): {
    readonly changedNodes: readonly WorldInteractableRuntimeSnapshotDTO[];
  } {
    this.inFlightCharacters.delete(prepared.characterId);
    this.inFlightRequestIds.delete(prepared.requestId);

    const active = this.activeGathersBySession.get(prepared.sessionId);
    if (active && active.requestId === prepared.requestId) {
      this.activeGathersBySession.delete(prepared.sessionId);
    }

    const changedNodes: WorldInteractableRuntimeSnapshotDTO[] = [];
    const node = this.sharedNodes.get(prepared.definition.id);
    if (node && node.gathererSessionId === prepared.sessionId) {
      node.state = "AVAILABLE";
      node.respawnAt = 0;
      node.gathererSessionId = null;
      node.gatherRequestId = null;
      node.gatherStartedAt = 0;
      changedNodes.push(this.toNodeSnapshot(prepared.definition.id, node));
    }

    return { changedNodes };
  }

  /**
   * Single-step helper for guest / offline / unit-test callers (prepare + commit).
   */
  public completeInteraction(input: {
    readonly sessionId: string;
    readonly characterId: string;
    readonly playerX: number;
    readonly playerZ: number;
    readonly playerAlive: boolean;
    readonly interactableId: string;
    readonly requestId: string;
    readonly requiresHydration?: boolean;
    readonly nowMs?: number;
  }): WorldInteractCompleteOutcome {
    const prep = this.prepareCompleteInteraction(input);
    if (!prep.ok) {
      return prep;
    }
    const committed = this.commitPreparedInteraction(prep.prepared);
    return {
      ok: true,
      result: prep.prepared.result,
      nodeSnapshot: committed.nodeSnapshot,
      changedNodes: committed.changedNodes,
      definition: prep.prepared.definition,
    };
  }

  /**
   * Periodic simulation tick:
   * - Respawns depleted resource nodes
   * - Releases gathers if player died, disconnected, entered dungeon, walked out of range, or timed out
   */
  public tick(
    nowMs = Date.now(),
    getSessionStatus?: (sessionId: string) => SessionGatherStatus | null,
  ): WorldInteractableRuntimeSnapshotDTO[] {
    const changed: WorldInteractableRuntimeSnapshotDTO[] = [];

    for (const [id, node] of this.sharedNodes.entries()) {
      if (node.state === "DEPLETED" && nowMs >= node.respawnAt) {
        node.state = "AVAILABLE";
        node.respawnAt = 0;
        changed.push(this.toNodeSnapshot(id, node));
        continue;
      }

      if (node.state === "GATHERING") {
        // Never cancel while a PostgreSQL commit transaction is actively in flight for this request
        if (node.gatherRequestId && this.inFlightRequestIds.has(node.gatherRequestId)) {
          continue;
        }

        let shouldRelease = nowMs - node.gatherStartedAt > GATHER_TIMEOUT_MS;
        if (!shouldRelease && getSessionStatus && node.gathererSessionId) {
          const status = getSessionStatus(node.gathererSessionId);
          const def = getWorldInteractableById(id);
          if (!status || !status.alive || status.inDungeon || !def) {
            shouldRelease = true;
          } else {
            const dist = Math.hypot(status.x - def.x, status.z - def.z);
            if (dist > def.interactionRadius + SERVER_RANGE_TOLERANCE_M) {
              shouldRelease = true;
            }
          }
        }

        if (shouldRelease) {
          if (node.gathererSessionId) {
            const active = this.activeGathersBySession.get(node.gathererSessionId);
            if (active && active.interactableId === id) {
              this.activeGathersBySession.delete(node.gathererSessionId);
            }
          }
          node.state = "AVAILABLE";
          node.gathererSessionId = null;
          node.gatherRequestId = null;
          node.gatherStartedAt = 0;
          changed.push(this.toNodeSnapshot(id, node));
        }
      }
    }

    return changed;
  }

  private releaseActiveGather(sessionId: string): WorldInteractableRuntimeSnapshotDTO | null {
    const active = this.activeGathersBySession.get(sessionId);
    this.activeGathersBySession.delete(sessionId);
    if (!active) return null;

    const node = this.sharedNodes.get(active.interactableId);
    if (node && node.state === "GATHERING" && node.gathererSessionId === sessionId) {
      node.state = "AVAILABLE";
      node.gathererSessionId = null;
      node.gatherRequestId = null;
      node.gatherStartedAt = 0;
      return this.toNodeSnapshot(active.interactableId, node);
    }
    return null;
  }

  private recordRequestId(requestId: string): void {
    this.processedRequestIds.add(requestId);
    if (this.processedRequestIds.size > MAX_PROCESSED_REQUEST_IDS) {
      const oldest = this.processedRequestIds.values().next().value;
      if (oldest) this.processedRequestIds.delete(oldest);
    }
  }

  private toNodeSnapshot(
    interactableId: string,
    node: SharedNodeRuntime,
  ): WorldInteractableRuntimeSnapshotDTO {
    return {
      interactableId,
      state: node.state,
      respawnAt: node.respawnAt,
      gathererSessionId: node.gathererSessionId,
    };
  }
}
