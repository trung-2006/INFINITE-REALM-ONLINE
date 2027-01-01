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

export type WorldInteractStartOutcome =
  | {
      readonly ok: true;
      readonly started: ServerWorldInteractStartedDTO;
      readonly nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null;
    }
  | { readonly ok: false; readonly code: string; readonly message: string };

export type WorldInteractCompleteOutcome =
  | {
      readonly ok: true;
      readonly result: ServerWorldInteractResultDTO;
      readonly nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null;
      readonly definition: WorldInteractableDefinition;
    }
  | { readonly ok: false; readonly code: string; readonly message: string };

/**
 * Pure, server-authoritative World Interaction & Exploration simulation (Task 019-I).
 *
 * Enforces:
 * - Distance validation against authoritative player position
 * - Shared resource depletion, exclusive gather lock, and deterministic respawn
 * - Per-character one-time Exploration Point & Treasure Chest claim prevention
 * - Per-character cooldown & replay requestId deduplication
 * - Strictly server-rolled rewards from WorldInteractableDefinition
 */
export class WorldInteractionSimulation {
  private readonly mapId: string;
  private readonly floorId: string;
  private readonly definitions: readonly WorldInteractableDefinition[];
  private readonly sharedNodes = new Map<string, SharedNodeRuntime>();
  private readonly characterDiscoveries = new Map<string, Map<string, WorldDiscoveryEntryDTO>>();
  private readonly characterCooldowns = new Map<string, number>();
  private readonly activeGathersBySession = new Map<string, ActiveGatherAttempt>();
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

  public hydrateCharacterDiscoveries(
    characterId: string,
    entries: readonly WorldDiscoveryEntryDTO[],
  ): void {
    const map = new Map<string, WorldDiscoveryEntryDTO>();
    for (const entry of entries) {
      map.set(entry.interactableId, entry);
    }
    this.characterDiscoveries.set(characterId, map);
  }

  public removeSession(sessionId: string): WorldInteractableRuntimeSnapshotDTO | null {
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

  public getAllNodeSnapshots(): WorldInteractableRuntimeSnapshotDTO[] {
    const out: WorldInteractableRuntimeSnapshotDTO[] = [];
    for (const [id, node] of this.sharedNodes.entries()) {
      out.push(this.toNodeSnapshot(id, node));
    }
    return out;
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
    readonly nowMs?: number;
  }): WorldInteractStartOutcome {
    const now = input.nowMs ?? Date.now();
    if (!input.playerAlive) {
      return { ok: false, code: "PLAYER_DEAD", message: "Không thể tương tác khi nhân vật đã gục ngã." };
    }

    const def = getWorldInteractableById(input.interactableId);
    if (!def || def.mapId !== this.mapId) {
      return { ok: false, code: "INTERACTABLE_NOT_FOUND", message: "Đối tượng tương tác không tồn tại trên bản đồ này." };
    }

    if (this.processedRequestIds.has(input.requestId)) {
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

    let nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null = null;
    const node = this.sharedNodes.get(def.id);
    if (node) {
      if (node.state === "DEPLETED" && now < node.respawnAt) {
        return { ok: false, code: "INTERACTABLE_DEPLETED", message: "Tài nguyên này đã cạn kiệt, hãy chờ hồi sinh." };
      }
      if (node.state === "DEPLETED" && now >= node.respawnAt) {
        node.state = "AVAILABLE";
        node.respawnAt = 0;
      }
      if (node.state === "GATHERING" && node.gathererSessionId && node.gathererSessionId !== input.sessionId) {
        return { ok: false, code: "INTERACTABLE_BUSY", message: "Người chơi khác đang thu thập tài nguyên này." };
      }
      node.state = "GATHERING";
      node.gathererSessionId = input.sessionId;
      node.gatherRequestId = input.requestId;
      node.gatherStartedAt = now;
      nodeSnapshot = this.toNodeSnapshot(def.id, node);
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
    };
  }

  public completeInteraction(input: {
    readonly sessionId: string;
    readonly characterId: string;
    readonly playerX: number;
    readonly playerZ: number;
    readonly playerAlive: boolean;
    readonly interactableId: string;
    readonly requestId: string;
    readonly nowMs?: number;
  }): WorldInteractCompleteOutcome {
    const now = input.nowMs ?? Date.now();
    if (!input.playerAlive) {
      return { ok: false, code: "PLAYER_DEAD", message: "Không thể hoàn tất tương tác khi đã gục ngã." };
    }

    if (this.processedRequestIds.has(input.requestId)) {
      return { ok: false, code: "DUPLICATE_REQUEST", message: "Yêu cầu tương tác đã được xử lý (chống replay)." };
    }

    const def = getWorldInteractableById(input.interactableId);
    if (!def || def.mapId !== this.mapId) {
      return { ok: false, code: "INTERACTABLE_NOT_FOUND", message: "Đối tượng tương tác không tồn tại." };
    }

    const dist = Math.hypot(input.playerX - def.x, input.playerZ - def.z);
    if (dist > def.interactionRadius + SERVER_RANGE_TOLERANCE_M) {
      this.removeSession(input.sessionId);
      return { ok: false, code: "INTERACT_OUT_OF_RANGE", message: "Bạn đã di chuyển ra ngoài phạm vi tương tác." };
    }

    const active = this.activeGathersBySession.get(input.sessionId);
    if (def.gatherDurationMs > 0) {
      if (!active || active.interactableId !== def.id || active.requestId !== input.requestId) {
        return { ok: false, code: "INTERACT_NOT_STARTED", message: "Phiên thu thập chưa được khởi tạo hợp lệ." };
      }
      if (now - active.startedAt < def.gatherDurationMs - GATHER_DURATION_TOLERANCE_MS) {
        return { ok: false, code: "GATHER_TOO_EARLY", message: "Chưa đủ thời gian thu thập tài nguyên." };
      }
    }

    let charDisc = this.characterDiscoveries.get(input.characterId);
    if (!charDisc) {
      charDisc = new Map();
      this.characterDiscoveries.set(input.characterId, charDisc);
    }

    const alreadyClaimed = charDisc.has(def.id);
    if (isOneTimeWorldInteractable(def.kind) && alreadyClaimed) {
      this.activeGathersBySession.delete(input.sessionId);
      return {
        ok: false,
        code: def.kind === "TREASURE_CHEST" ? "CHEST_ALREADY_OPENED" : "ALREADY_DISCOVERED",
        message: "Phần thưởng của đối tượng này chỉ được nhận một lần duy nhất.",
      };
    }

    let nodeSnapshot: WorldInteractableRuntimeSnapshotDTO | null = null;
    let respawnAt: number | undefined;
    const node = this.sharedNodes.get(def.id);
    if (node) {
      if (node.state === "DEPLETED" && now < node.respawnAt) {
        this.activeGathersBySession.delete(input.sessionId);
        return { ok: false, code: "INTERACTABLE_DEPLETED", message: "Tài nguyên đã bị người chơi khác thu thập." };
      }
      if (node.state === "GATHERING" && node.gathererSessionId && node.gathererSessionId !== input.sessionId) {
        return { ok: false, code: "INTERACTABLE_BUSY", message: "Tài nguyên đang bị người chơi khác khai thác." };
      }
      node.state = "DEPLETED";
      node.respawnAt = now + def.respawnSeconds * 1000;
      node.gathererSessionId = null;
      node.gatherRequestId = null;
      node.gatherStartedAt = 0;
      respawnAt = node.respawnAt;
      nodeSnapshot = this.toNodeSnapshot(def.id, node);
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

    // Record claim & cooldown & replay nonce
    this.activeGathersBySession.delete(input.sessionId);
    this.characterCooldowns.set(input.characterId, now + def.cooldownMs);
    this.recordRequestId(input.requestId);

    const prevEntry = charDisc.get(def.id);
    charDisc.set(def.id, {
      interactableId: def.id,
      floorId: def.floorId,
      mapId: def.mapId,
      zoneId: def.zoneId,
      kind: def.kind,
      count: (prevEntry?.count ?? 0) + 1,
      firstClaimedAt: prevEntry?.firstClaimedAt ?? new Date(now).toISOString(),
    });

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

    return { ok: true, result, nodeSnapshot, definition: def };
  }

  public tick(nowMs = Date.now()): WorldInteractableRuntimeSnapshotDTO[] {
    const changed: WorldInteractableRuntimeSnapshotDTO[] = [];
    for (const [id, node] of this.sharedNodes.entries()) {
      if (node.state === "DEPLETED" && nowMs >= node.respawnAt) {
        node.state = "AVAILABLE";
        node.respawnAt = 0;
        changed.push(this.toNodeSnapshot(id, node));
      } else if (node.state === "GATHERING" && nowMs - node.gatherStartedAt > 12_000) {
        // Release stale gather lock if client disconnected/timed out
        if (node.gathererSessionId) {
          this.activeGathersBySession.delete(node.gathererSessionId);
        }
        node.state = "AVAILABLE";
        node.gathererSessionId = null;
        node.gatherRequestId = null;
        node.gatherStartedAt = 0;
        changed.push(this.toNodeSnapshot(id, node));
      }
    }
    return changed;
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
