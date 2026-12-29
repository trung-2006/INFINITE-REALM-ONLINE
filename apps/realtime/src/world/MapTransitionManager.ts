import crypto from "node:crypto";
import {
  getDefaultSpawnForZone,
  getSpawnPointById,
  getTransitionPortalById,
  getZoneDefinition,
  normalizeZoneKey,
  TRANSITION_CONSTANTS,
  type CanonicalFloor1ZoneKey,
  type PersistedBaseStatsDTO,
  type ServerMapTransferReadyDTO,
  type ServerPartyTravelInviteDTO,
  type WorldSpawnPointDef,
} from "@infinite-realm/shared";
import type { SimPlayer } from "../simulation/SimEntities.js";
import { MapInstanceManager, sharedMapInstanceManager } from "./MapInstanceManager.js";

export type TransferTicketStatus =
  | "RESERVED"
  | "READY"
  | "COMMITTED"
  | "ROLLED_BACK"
  | "EXPIRED";

export interface PreparedTransferState {
  readonly hp: number;
  readonly mp: number;
  readonly level: number;
  readonly exp: number;
  readonly attributePoints: number;
  readonly gold: number;
  readonly isDead: boolean;
  readonly baseStats: PersistedBaseStatsDTO;
  readonly equippedItemIds: readonly string[];
  readonly battleFocusRemaining: number;
}

export interface TransferTicket {
  readonly transferId: string;
  readonly characterId: string;
  readonly userId: string;
  readonly sourceInstanceKey: string;
  readonly sourceRoomId: string;
  readonly sourceZoneId: string;
  readonly sourcePosition: { readonly x: number; readonly y: number; readonly z: number; readonly rotY: number };
  readonly destinationInstanceKey: string;
  destinationRoomId: string;
  readonly destinationMapId: string;
  readonly destinationZoneKey: CanonicalFloor1ZoneKey;
  readonly destinationLegacyZoneId: string;
  readonly destinationSpawnPoint: WorldSpawnPointDef;
  readonly preparedState: PreparedTransferState;
  status: TransferTicketStatus;
  readonly createdAt: number;
  readonly expiresAt: number;
  rollbackReason?: string;
}

export interface PartyTravelRequestRecord {
  readonly dto: ServerPartyTravelInviteDTO;
  readonly destinationSpawnPoint: WorldSpawnPointDef;
  readonly respondedCharacterIds: Set<string>;
}

export type TransitionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: string; readonly message: string };

export interface MapTransitionManagerOptions {
  readonly instanceManager?: MapInstanceManager;
  readonly transferTimeoutMs?: number;
  readonly transitionCooldownMs?: number;
  readonly partyTravelTtlMs?: number;
}

/**
 * Server-Authoritative Map Transition & Safe Room Transfer Manager (Task 017):
 * Implements the 8-step safe transfer protocol:
 *  1. Validate request (auth, portal, distance, alive, level, cooldown, anti-spam, idempotency)
 *  2. Reserve destination instance slot (with automatic overflow sharding)
 *  3. Prepare authoritative character transfer snapshot
 *  4. Confirm destination Colyseus room ready
 *  5. Issue timed `transferId` ticket to client
 *  6. Destination room atomically consumes `transferId` & syncs WorldState
 *  7. Source state cleaned up via Global Coordinator (0 duplicate players!)
 *  8. Automatic timeout & rollback preserving player checkpoint/EXP/Inventory/Equipment/Party
 */
export class MapTransitionManager {
  private readonly instanceManager: MapInstanceManager;
  private readonly transferTimeoutMs: number;
  private readonly transitionCooldownMs: number;
  private readonly partyTravelTtlMs: number;

  private readonly tickets = new Map<string, TransferTicket>();
  private readonly activeTransferByCharacter = new Map<string, string>();
  private readonly clientRequestIdIndex = new Map<string, string>();
  private readonly lastTransitionCompletedAt = new Map<string, number>();
  private readonly partyTravelRequests = new Map<string, PartyTravelRequestRecord>();

  constructor(options: MapTransitionManagerOptions = {}) {
    this.instanceManager = options.instanceManager ?? sharedMapInstanceManager;
    this.transferTimeoutMs = options.transferTimeoutMs ?? TRANSITION_CONSTANTS.TRANSFER_TIMEOUT_MS;
    this.transitionCooldownMs =
      options.transitionCooldownMs ?? TRANSITION_CONSTANTS.TRANSITION_COOLDOWN_MS;
    this.partyTravelTtlMs = options.partyTravelTtlMs ?? TRANSITION_CONSTANTS.PARTY_TRAVEL_TTL_MS;
  }

  public getTicket(transferId: string): TransferTicket | undefined {
    return this.tickets.get(transferId);
  }

  public getActiveTransferForCharacter(characterId: string): TransferTicket | undefined {
    const tid = this.activeTransferByCharacter.get(characterId);
    return tid ? this.tickets.get(tid) : undefined;
  }

  public getPendingTransferCount(): number {
    let count = 0;
    for (const t of this.tickets.values()) {
      if (t.status === "RESERVED" || t.status === "READY") count += 1;
    }
    return count;
  }

  public async initiatePortalTransition(input: {
    readonly player: SimPlayer | undefined;
    readonly portalId: string;
    readonly clientRequestId?: string;
    readonly sourceRoomId: string;
    readonly sourceInstanceKey: string;
    readonly skipDistanceCheck?: boolean;
    readonly preferredInstanceKey?: string;
    readonly ensureDestinationRoom: (
      instanceKey: string,
      zoneKey: CanonicalFloor1ZoneKey,
      capacity: number,
    ) => Promise<string>;
    readonly nowMs?: number;
  }): Promise<TransitionResult<{ readonly ticket: TransferTicket; readonly readyDto: ServerMapTransferReadyDTO }>> {
    const nowMs = input.nowMs ?? Date.now();
    const player = input.player;
    if (!player || !player.authenticated || !player.characterId) {
      return {
        ok: false,
        code: "TRANSFER_AUTH_REQUIRED",
        message: "Chỉ nhân vật đã đăng nhập hợp lệ mới có thể chuyển vùng.",
      };
    }

    // Idempotency by clientRequestId (if same client retries identical transfer request)
    if (input.clientRequestId) {
      const idempKey = `${player.characterId}:${input.clientRequestId}`;
      const existingTid = this.clientRequestIdIndex.get(idempKey);
      if (existingTid) {
        const existingTicket = this.tickets.get(existingTid);
        if (existingTicket && existingTicket.status === "READY" && nowMs < existingTicket.expiresAt) {
          return {
            ok: true,
            data: { ticket: existingTicket, readyDto: this.toReadyDto(existingTicket) },
          };
        }
      }
    }

    // Prevent concurrent overlapping transfers for same character
    const inFlightTid = this.activeTransferByCharacter.get(player.characterId);
    if (inFlightTid) {
      const inFlight = this.tickets.get(inFlightTid);
      if (inFlight && (inFlight.status === "RESERVED" || inFlight.status === "READY")) {
        if (nowMs < inFlight.expiresAt) {
          return {
            ok: false,
            code: "TRANSFER_ALREADY_IN_PROGRESS",
            message: "Đang có tiến trình chuyển vùng chưa hoàn tất.",
          };
        }
        this.rollbackTransfer(inFlightTid, "TRANSFER_TIMEOUT", nowMs);
      }
    }

    // Anti-spam cooldown between consecutive transitions
    const lastDone = this.lastTransitionCompletedAt.get(player.characterId) ?? 0;
    if (nowMs - lastDone < this.transitionCooldownMs) {
      return {
        ok: false,
        code: "TRANSITION_COOLDOWN",
        message: "Bạn đang chuyển vùng quá nhanh. Vui lòng đợi giây lát.",
      };
    }

    // Cannot use normal overworld portal while locked inside an active Dungeon
    if (player.dungeonInstanceId) {
      return {
        ok: false,
        code: "CANNOT_TRANSITION_FROM_DUNGEON",
        message: "Hãy thoát Dungeon trước khi chuyển vùng Overworld.",
      };
    }

    const portal = getTransitionPortalById(input.portalId);
    if (!portal) {
      return {
        ok: false,
        code: "PORTAL_NOT_FOUND",
        message: `Cổng chuyển vùng "${input.portalId}" không tồn tại.`,
      };
    }

    if (portal.isDungeonPortal) {
      return {
        ok: false,
        code: "USE_DUNGEON_ENTER_FLOW",
        message: "Vui lòng dùng hệ thống vào Dungeon tại Cổng Hầm Ngục.",
      };
    }

    const destZone = getZoneDefinition(portal.destinationZoneKey);
    const destSpawn =
      getSpawnPointById(portal.destinationSpawnPointId) ??
      getDefaultSpawnForZone(portal.destinationZoneKey);
    if (!destZone || !destSpawn) {
      return {
        ok: false,
        code: "DESTINATION_ZONE_INVALID",
        message: "Cấu hình vùng đích không hợp lệ.",
      };
    }

    if ((portal.requireAlive || destZone.requireAliveToEnter) && player.isDead) {
      return {
        ok: false,
        code: "PLAYER_DEAD_CANNOT_TRANSITION",
        message: "Nhân vật đã tử trận không thể đi qua cổng chuyển vùng này.",
      };
    }

    if (player.level < Math.max(portal.minLevel, destZone.minLevel)) {
      return {
        ok: false,
        code: "LEVEL_REQUIREMENT_NOT_MET",
        message: `Cần đạt cấp ${Math.max(portal.minLevel, destZone.minLevel)} để vào ${destZone.name}.`,
      };
    }

    if (!input.skipDistanceCheck) {
      const dist = Math.hypot(player.x - portal.position.x, player.z - portal.position.z);
      if (dist > portal.interactRadius) {
        return {
          ok: false,
          code: "PORTAL_OUT_OF_RANGE",
          message: `Bạn đứng quá xa ${portal.label} (${dist.toFixed(1)}m > ${portal.interactRadius}m).`,
        };
      }
    }

    return this.executeReserveAndPrepare({
      player,
      destZoneKey: destZone.id,
      destSpawn,
      sourceRoomId: input.sourceRoomId,
      sourceInstanceKey: input.sourceInstanceKey,
      clientRequestId: input.clientRequestId,
      preferredInstanceKey: input.preferredInstanceKey,
      ensureDestinationRoom: input.ensureDestinationRoom,
      nowMs,
    });
  }

  public async initiateDirectZoneTransition(input: {
    readonly player: SimPlayer | undefined;
    readonly destinationZoneKey: CanonicalFloor1ZoneKey;
    readonly sourceRoomId: string;
    readonly sourceInstanceKey: string;
    readonly preferredInstanceKey?: string;
    readonly ensureDestinationRoom: (
      instanceKey: string,
      zoneKey: CanonicalFloor1ZoneKey,
      capacity: number,
    ) => Promise<string>;
    readonly nowMs?: number;
  }): Promise<TransitionResult<{ readonly ticket: TransferTicket; readonly readyDto: ServerMapTransferReadyDTO }>> {
    const nowMs = input.nowMs ?? Date.now();
    const player = input.player;
    if (!player || !player.authenticated || !player.characterId) {
      return {
        ok: false,
        code: "TRANSFER_AUTH_REQUIRED",
        message: "Chỉ nhân vật đã đăng nhập hợp lệ mới có thể chuyển vùng.",
      };
    }
    if (player.dungeonInstanceId) {
      return {
        ok: false,
        code: "CANNOT_TRANSITION_FROM_DUNGEON",
        message: "Hãy thoát Dungeon trước khi di chuyển theo Party.",
      };
    }
    const destZone = getZoneDefinition(input.destinationZoneKey);
    const destSpawn = getDefaultSpawnForZone(input.destinationZoneKey);
    if (!destZone || !destSpawn || destZone.instancePolicy === "PRIVATE_DUNGEON") {
      return {
        ok: false,
        code: "DESTINATION_ZONE_INVALID",
        message: "Vùng đích không hợp lệ cho chuyển vùng Overworld.",
      };
    }
    if (destZone.requireAliveToEnter && player.isDead) {
      return {
        ok: false,
        code: "PLAYER_DEAD_CANNOT_TRANSITION",
        message: "Nhân vật đã tử trận không thể di chuyển sang vùng chiến đấu.",
      };
    }

    return this.executeReserveAndPrepare({
      player,
      destZoneKey: destZone.id,
      destSpawn,
      sourceRoomId: input.sourceRoomId,
      sourceInstanceKey: input.sourceInstanceKey,
      preferredInstanceKey: input.preferredInstanceKey,
      ensureDestinationRoom: input.ensureDestinationRoom,
      nowMs,
    });
  }

  private async executeReserveAndPrepare(input: {
    readonly player: SimPlayer;
    readonly destZoneKey: CanonicalFloor1ZoneKey;
    readonly destSpawn: WorldSpawnPointDef;
    readonly sourceRoomId: string;
    readonly sourceInstanceKey: string;
    readonly clientRequestId?: string;
    readonly preferredInstanceKey?: string;
    readonly ensureDestinationRoom: (
      instanceKey: string,
      zoneKey: CanonicalFloor1ZoneKey,
      capacity: number,
    ) => Promise<string>;
    readonly nowMs: number;
  }): Promise<TransitionResult<{ readonly ticket: TransferTicket; readonly readyDto: ServerMapTransferReadyDTO }>> {
    const destZone = getZoneDefinition(input.destZoneKey)!;
    const transferId = `trf_${crypto.randomBytes(10).toString("hex")}`;
    const expiresAt = input.nowMs + this.transferTimeoutMs;

    // Step 2: Select/Allocate destination instance & reserve slot
    const allocation = this.instanceManager.selectOrAllocateInstance(input.destZoneKey, {
      preferredInstanceKey: input.preferredInstanceKey,
    });
    const reserveRes = this.instanceManager.reserveSlot({
      instanceKey: allocation.instanceKey,
      zoneKey: allocation.zoneKey,
      characterId: input.player.characterId,
      transferId,
      expiresAt,
      nowMs: input.nowMs,
    });
    if (!reserveRes.ok) {
      return reserveRes;
    }

    // Step 3: Prepare character state snapshot (preserves HP/MP/EXP/Level/Equipment/Gold!)
    const ticket: TransferTicket = {
      transferId,
      characterId: input.player.characterId,
      userId: input.player.userId,
      sourceInstanceKey: input.sourceInstanceKey,
      sourceRoomId: input.sourceRoomId,
      sourceZoneId: input.player.zoneId,
      sourcePosition: {
        x: input.player.x,
        y: input.player.y,
        z: input.player.z,
        rotY: input.player.rotY,
      },
      destinationInstanceKey: allocation.instanceKey,
      destinationRoomId: "",
      destinationMapId: destZone.mapId,
      destinationZoneKey: destZone.id,
      destinationLegacyZoneId: destZone.legacyZoneId,
      destinationSpawnPoint: input.destSpawn,
      preparedState: {
        hp: Math.round(input.player.hp),
        mp: Math.round(input.player.mp),
        level: input.player.level,
        exp: input.player.exp,
        attributePoints: input.player.attributePoints,
        gold: input.player.gold,
        isDead: input.player.isDead,
        baseStats: { ...input.player.baseStats },
        equippedItemIds: [...input.player.equippedItemIds],
        battleFocusRemaining: input.player.battleFocusRemaining,
      },
      status: "RESERVED",
      createdAt: input.nowMs,
      expiresAt,
    };

    this.tickets.set(transferId, ticket);
    this.activeTransferByCharacter.set(input.player.characterId, transferId);

    // Step 4: Confirm destination Colyseus Room is created and ready!
    try {
      const destRoomId = await input.ensureDestinationRoom(
        allocation.instanceKey,
        destZone.id,
        allocation.capacity,
      );
      if (!destRoomId) {
        throw new Error("Destination room returned empty roomId");
      }
      ticket.destinationRoomId = destRoomId;
      ticket.status = "READY";
      if (input.clientRequestId) {
        this.clientRequestIdIndex.set(`${input.player.characterId}:${input.clientRequestId}`, transferId);
      }
      return {
        ok: true,
        data: { ticket, readyDto: this.toReadyDto(ticket) },
      };
    } catch (err) {
      // Automatic Rollback on destination failure!
      const msg = err instanceof Error ? err.message : "Destination room unavailable";
      this.rollbackTransfer(transferId, `DESTINATION_UNAVAILABLE: ${msg}`, input.nowMs);
      return {
        ok: false,
        code: "TRANSFER_ROLLED_BACK",
        message: "Không thể khởi tạo khu vực đích. Đã hoàn tác chuyển vùng an toàn.",
      };
    }
  }

  /**
   * Step 6: Destination room atomically validates & consumes `transferId` (strictly idempotent!).
   */
  public consumeTransferTicket(
    transferId: string,
    characterId: string,
    destinationInstanceKey: string,
    nowMs = Date.now(),
  ): TransitionResult<TransferTicket> {
    const ticket = this.tickets.get(transferId);
    if (!ticket) {
      return {
        ok: false,
        code: "TRANSFER_NOT_FOUND",
        message: "Mã chuyển vùng không tồn tại hoặc đã hết hạn.",
      };
    }
    if (ticket.characterId !== characterId) {
      return {
        ok: false,
        code: "TRANSFER_OWNERSHIP_MISMATCH",
        message: "Mã chuyển vùng không thuộc nhân vật này.",
      };
    }
    if (ticket.status === "COMMITTED") {
      return {
        ok: false,
        code: "TRANSFER_ALREADY_CONSUMED",
        message: "Mã chuyển vùng đã được sử dụng.",
      };
    }
    if (ticket.status === "ROLLED_BACK" || ticket.status === "EXPIRED" || nowMs >= ticket.expiresAt) {
      if (ticket.status === "READY" || ticket.status === "RESERVED") {
        this.rollbackTransfer(transferId, "TRANSFER_TIMEOUT", nowMs);
      }
      return {
        ok: false,
        code: "TRANSFER_EXPIRED",
        message: "Mã chuyển vùng đã hết hạn và được hoàn tác.",
      };
    }
    if (ticket.destinationInstanceKey !== destinationInstanceKey) {
      return {
        ok: false,
        code: "TRANSFER_WRONG_DESTINATION",
        message: "Phòng đích không khớp với vé chuyển vùng.",
      };
    }

    ticket.status = "COMMITTED";
    if (this.activeTransferByCharacter.get(characterId) === transferId) {
      this.activeTransferByCharacter.delete(characterId);
    }
    this.lastTransitionCompletedAt.set(characterId, nowMs);
    this.instanceManager.commitCharacterEntry(destinationInstanceKey, characterId, transferId);
    return { ok: true, data: ticket };
  }

  public rollbackTransfer(
    transferId: string,
    reason: string,
    nowMs = Date.now(),
  ): TransferTicket | null {
    const ticket = this.tickets.get(transferId);
    if (!ticket) return null;
    if (ticket.status === "COMMITTED" || ticket.status === "ROLLED_BACK") {
      return ticket;
    }

    ticket.status = reason === "TRANSFER_TIMEOUT" ? "EXPIRED" : "ROLLED_BACK";
    ticket.rollbackReason = reason;
    this.instanceManager.releaseReservation(ticket.destinationInstanceKey, transferId);
    if (this.activeTransferByCharacter.get(ticket.characterId) === transferId) {
      this.activeTransferByCharacter.delete(ticket.characterId);
    }
    this.lastTransitionCompletedAt.set(ticket.characterId, nowMs - this.transitionCooldownMs);
    return ticket;
  }

  // ==========================================
  // Party Travel Requests (Leader invites Party to travel together; members accept/decline)
  // ==========================================
  public createPartyTravelRequest(input: {
    readonly partyId: string;
    readonly leaderCharacterId: string;
    readonly leaderName: string;
    readonly destinationZoneKey: string;
    readonly destinationInstanceKey: string;
    readonly nowMs?: number;
  }): TransitionResult<ServerPartyTravelInviteDTO> {
    const nowMs = input.nowMs ?? Date.now();
    const zoneKey = normalizeZoneKey(input.destinationZoneKey);
    const zone = zoneKey ? getZoneDefinition(zoneKey) : null;
    const spawn = zoneKey ? getDefaultSpawnForZone(zoneKey) : null;
    if (!zone || !spawn || zone.instancePolicy === "PRIVATE_DUNGEON") {
      return {
        ok: false,
        code: "INVALID_TRAVEL_DESTINATION",
        message: "Khu vực đích không hợp lệ cho Party Travel.",
      };
    }

    const travelRequestId = `ptrv_${crypto.randomBytes(8).toString("hex")}`;
    const dto: ServerPartyTravelInviteDTO = {
      travelRequestId,
      partyId: input.partyId,
      leaderCharacterId: input.leaderCharacterId,
      leaderName: input.leaderName,
      destinationZoneKey: zone.id,
      destinationZoneName: zone.name,
      destinationInstanceKey: input.destinationInstanceKey,
      createdAt: nowMs,
      expiresAt: nowMs + this.partyTravelTtlMs,
    };

    this.partyTravelRequests.set(travelRequestId, {
      dto,
      destinationSpawnPoint: spawn,
      respondedCharacterIds: new Set([input.leaderCharacterId]),
    });
    return { ok: true, data: dto };
  }

  public consumePartyTravelResponse(input: {
    readonly travelRequestId: string;
    readonly characterId: string;
    readonly partyId: string;
    readonly nowMs?: number;
  }): TransitionResult<PartyTravelRequestRecord> {
    const nowMs = input.nowMs ?? Date.now();
    const rec = this.partyTravelRequests.get(input.travelRequestId);
    if (!rec) {
      return {
        ok: false,
        code: "TRAVEL_REQUEST_NOT_FOUND",
        message: "Yêu cầu di chuyển Party không tồn tại hoặc đã hết hạn.",
      };
    }
    if (nowMs >= rec.dto.expiresAt) {
      this.partyTravelRequests.delete(input.travelRequestId);
      return {
        ok: false,
        code: "TRAVEL_REQUEST_EXPIRED",
        message: "Yêu cầu di chuyển Party đã hết hạn.",
      };
    }
    if (rec.dto.partyId !== input.partyId) {
      return {
        ok: false,
        code: "TRAVEL_REQUEST_FORBIDDEN",
        message: "Yêu cầu di chuyển này không thuộc Party của bạn.",
      };
    }
    if (rec.respondedCharacterIds.has(input.characterId)) {
      return {
        ok: false,
        code: "TRAVEL_ALREADY_RESPONDED",
        message: "Bạn đã phản hồi yêu cầu di chuyển này.",
      };
    }
    rec.respondedCharacterIds.add(input.characterId);
    return { ok: true, data: rec };
  }

  public tick(nowMs = Date.now()): {
    readonly expiredTickets: readonly TransferTicket[];
    readonly expiredTravelRequests: readonly ServerPartyTravelInviteDTO[];
  } {
    const expiredTickets: TransferTicket[] = [];
    for (const [tid, ticket] of this.tickets.entries()) {
      if ((ticket.status === "RESERVED" || ticket.status === "READY") && nowMs >= ticket.expiresAt) {
        const rolled = this.rollbackTransfer(tid, "TRANSFER_TIMEOUT", nowMs);
        if (rolled) expiredTickets.push(rolled);
      } else if (nowMs - ticket.createdAt > 120_000) {
        // Prune old completed/rolled-back tickets after 2 minutes (0 memory leak!)
        this.tickets.delete(tid);
      }
    }

    const expiredTravelRequests: ServerPartyTravelInviteDTO[] = [];
    for (const [id, rec] of this.partyTravelRequests.entries()) {
      if (nowMs >= rec.dto.expiresAt) {
        expiredTravelRequests.push(rec.dto);
        this.partyTravelRequests.delete(id);
      }
    }

    this.instanceManager.pruneExpiredReservations(nowMs);
    return { expiredTickets, expiredTravelRequests };
  }

  public dispose(): void {
    this.tickets.clear();
    this.activeTransferByCharacter.clear();
    this.clientRequestIdIndex.clear();
    this.lastTransitionCompletedAt.clear();
    this.partyTravelRequests.clear();
  }

  private toReadyDto(ticket: TransferTicket): ServerMapTransferReadyDTO {
    return {
      transferId: ticket.transferId,
      sourceInstanceKey: ticket.sourceInstanceKey,
      destinationRoomId: ticket.destinationRoomId,
      destinationInstanceKey: ticket.destinationInstanceKey,
      destinationMapId: ticket.destinationMapId,
      destinationZoneKey: ticket.destinationZoneKey,
      destinationLegacyZoneId: ticket.destinationLegacyZoneId,
      destinationSpawnPointId: ticket.destinationSpawnPoint.id,
      position: ticket.destinationSpawnPoint.position,
      rotationY: ticket.destinationSpawnPoint.rotationY,
      expiresAt: ticket.expiresAt,
    };
  }
}

export const sharedMapTransitionManager = new MapTransitionManager();
