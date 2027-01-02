import { Client as ColyseusClient, type Room } from "@colyseus/sdk";
import {
  CLIENT_MESSAGE_TYPES,
  parsePartyDungeonRoomRedirectError,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
  type AllocatableAttributeKeyDTO,
  type CharacterStateSyncReasonDTO,
  type ClientAllocateAttributePayload,
  type ClientAttackIntentPayload,
  type ClientCharacterStateSyncRequestPayload,
  type ClientDungeonEnterPayload,
  type ClientEquipItemPayload,
  type ClientGuildChatSendPayload,
  type ClientGuildSyncRequestPayload,
  type ClientLootPickupPayload,
  type ClientMapTransferAckPayload,
  type ClientMapTransitionRequestPayload,
  type ClientMoveInputPayload,
  type ClientNpcInteractPayload,
  type ClientPartyChatSendPayload,
  type ClientPartyDungeonJoinPayload,
  type ClientPartyDungeonStartPayload,
  type ClientPartyInvitationActionPayload,
  type ClientPartyInvitePayload,
  type ClientPartyTargetMemberPayload,
  type ClientPartyTravelRequestPayload,
  type ClientPartyTravelRespondPayload,
  type ClientSkillIntentPayload,
  type ClientUnequipSlotPayload,
  type ClientUseConsumablePayload,
  type ClientWorldDiscoverySyncRequestPayload,
  type ClientWorldInteractCompletePayload,
  type ClientWorldInteractStartPayload,
  type DungeonUnlockStatusDTO,
  type EquipmentSlotDTO,
  type GuildChatMessageDTO,
  type GuildPresenceSyncDTO,
  type GuildRealtimeEventDTO,
  type PartyChatMessageDTO,
  type PartyInvitationDTO,
  type PartyInvitationResolvedDTO,
  type PartyNotificationDTO,
  type PartySnapshotDTO,
  type ServerBossTelegraphEventDTO,
  type ServerCharacterProgressionSyncDTO,
  type ServerCombatHitEventDTO,
  type ServerDungeonEntryResultDTO,
  type ServerFloorProgressionSyncDTO,
  type ServerGameplayStateSyncDTO,
  type ServerLabyrinthStateSyncDTO,
  type ServerMapTransferCompleteDTO,
  type ServerMapTransferFailedDTO,
  type ServerMapTransferReadyDTO,
  type ServerPartyTravelInviteDTO,
  type ServerPartyTravelResolvedDTO,
  type ServerPlayerLifeStateSyncDTO,
  type ServerPlayerResourceSyncDTO,
  type ServerQuestProgressSyncDTO,
  type ServerRaidBossDefeatedDTO,
  type ServerRaidStateSyncDTO,
  type ServerRejectEventDTO,
  type ServerSkillCastEventDTO,
  type ServerWorldInteractResultDTO,
  type ServerWorldInteractStartedDTO,
  type WorldDiscoveryProgressDTO,
  type WorldInteractableRuntimeSnapshotDTO,
} from "@infinite-realm/shared";
import {
  WorldStateAdapter,
  type AuthoritativePlayerSnapshot,
  type AuthoritativeWorldSnapshot,
  type NetworkAuthorityMode,
} from "./WorldStateAdapter";
export type { NetworkAuthorityMode };

const REALTIME_URL =
  (import.meta.env.VITE_REALTIME_URL as string | undefined) ?? "ws://localhost:2567";

export interface ServerEnemyDiedEventDTO {
  readonly eventId: string;
  readonly enemyId: string;
  readonly enemyPreset: string;
  readonly enemyName: string;
  readonly killerSessionId: string;
  readonly expReward: number;
  readonly x: number;
  readonly z: number;
  readonly isBoss: boolean;
  readonly timestamp: number;
}

export interface ServerLootClaimedEventDTO {
  readonly eventId: string;
  readonly dropId: string;
  readonly claimerSessionId: string;
  readonly claimerCharacterId: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly quantity: number;
  readonly dungeonInstanceId: string;
  readonly timestamp: number;
}

export interface ServerDungeonUpdateEventDTO {
  readonly type: "DUNGEON_STARTED" | "DUNGEON_WAVE_CLEARED" | "DUNGEON_COMPLETED";
  readonly eventId: string;
  readonly instanceId: string;
  readonly dungeonId?: string;
  readonly waveNumber?: number;
  readonly unlockedGateId?: string;
  readonly completionTimeSeconds?: number;
  readonly timestamp: number;
}

export interface NetworkStatusSnapshot {
  readonly mode: NetworkAuthorityMode;
  readonly sessionId: string | null;
  readonly instanceKey?: string;
  readonly zoneKey?: string;
  readonly onlinePlayers: number;
  readonly latencyMs: number;
  readonly reconnectAttempt: number;
  readonly maxReconnectAttempts: number;
  readonly statusMessage: string | null;
}

export interface RealtimeClientCallbacks {
  readonly onStatusChange?: (status: NetworkStatusSnapshot) => void;
  readonly onWorldStateChange?: (snapshot: AuthoritativeWorldSnapshot) => void;
  readonly onCombatHit?: (event: ServerCombatHitEventDTO) => void;
  readonly onEnemyDied?: (event: ServerEnemyDiedEventDTO) => void;
  readonly onSkillCast?: (event: ServerSkillCastEventDTO) => void;
  readonly onBossTelegraph?: (event: ServerBossTelegraphEventDTO) => void;
  readonly onLootClaimed?: (event: ServerLootClaimedEventDTO) => void;
  readonly onDungeonUpdate?: (event: ServerDungeonUpdateEventDTO) => void;
  readonly onServerReject?: (event: ServerRejectEventDTO) => void;
  readonly onPartyStateChange?: (party: PartySnapshotDTO | null) => void;
  readonly onPartyInvitationReceived?: (invitation: PartyInvitationDTO) => void;
  readonly onPartyInvitationResolved?: (resolved: PartyInvitationResolvedDTO) => void;
  readonly onPartyChatMessage?: (message: PartyChatMessageDTO) => void;
  readonly onPartyNotification?: (notification: PartyNotificationDTO) => void;
  readonly onMapTransferComplete?: (event: ServerMapTransferCompleteDTO) => void;
  readonly onMapTransferFailed?: (event: ServerMapTransferFailedDTO) => void;
  readonly onPartyTravelInvite?: (invite: ServerPartyTravelInviteDTO) => void;
  readonly onPartyTravelResolved?: (resolved: ServerPartyTravelResolvedDTO) => void;
  readonly onGuildPresenceSync?: (sync: GuildPresenceSyncDTO) => void;
  readonly onGuildChatMessage?: (message: GuildChatMessageDTO) => void;
  readonly onGuildEvent?: (event: GuildRealtimeEventDTO) => void;
  readonly onWorldInteractStarted?: (dto: ServerWorldInteractStartedDTO) => void;
  readonly onWorldInteractResult?: (dto: ServerWorldInteractResultDTO) => void;
  readonly onWorldDiscoverySync?: (progress: WorldDiscoveryProgressDTO) => void;
  readonly onWorldInteractableState?: (nodes: readonly WorldInteractableRuntimeSnapshotDTO[]) => void;
  readonly onQuestProgressSync?: (sync: ServerQuestProgressSyncDTO) => void;
  readonly onGameplayStateSync?: (sync: ServerGameplayStateSyncDTO) => void;
  readonly onDungeonUnlockStatus?: (status: DungeonUnlockStatusDTO) => void;
  readonly onDungeonEntryResult?: (result: ServerDungeonEntryResultDTO) => void;
  readonly onPlayerLifeStateSync?: (sync: ServerPlayerLifeStateSyncDTO) => void;
  readonly onPlayerResourceSync?: (sync: ServerPlayerResourceSyncDTO) => void;
  readonly onCharacterProgressionSync?: (sync: ServerCharacterProgressionSyncDTO) => void;
  readonly onLabyrinthStateSync?: (sync: ServerLabyrinthStateSyncDTO) => void;
  readonly onRaidStateSync?: (sync: ServerRaidStateSyncDTO) => void;
  readonly onRaidBossDefeated?: (ev: ServerRaidBossDefeatedDTO) => void;
  readonly onFloorProgressionSync?: (sync: ServerFloorProgressionSyncDTO) => void;
}

/**
 * Authoritative Colyseus Realtime Client Adapter (Task 015-A).
 *
 * Enforces strict ONLINE / RECONNECTING / DISCONNECTED / OFFLINE separation:
 * - Authenticated sessions NEVER silently downgrade to OFFLINE on disconnect.
 * - Automatically retries connection with exponential backoff and cleanly resets WorldStateAdapter.
 * - Sends strictly input/action intents (NEVER raw position, damage, death, or rewards).
 */
export class RealtimeClient {
  private readonly callbacks: RealtimeClientCallbacks;
  private readonly adapter = new WorldStateAdapter();
  private client: ColyseusClient | null = null;
  private room: Room | null = null;
  private mode: NetworkAuthorityMode = "OFFLINE";
  private disposed = false;
  private connectGen = 0;
  private intentionalLeave = false;
  private inputSeq = 0;
  private actionSeq = 0;
  private rttMs = 0;
  private reconnectAttempt = 0;
  private readonly maxReconnectAttempts = 3;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private equipSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastToken: string | null = null;
  private lastCharacterId: string | null = null;
  private activeInstanceKey = "floor_01_shared";
  private activeZoneKey = "FLOOR_01_SHARED";
  private isTransferring = false;
  private latestSnapshot: AuthoritativeWorldSnapshot | null = null;
  private latestPartyState: PartySnapshotDTO | null = null;
  private statusMessage: string | null = null;

  constructor(callbacks: RealtimeClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getMode(): NetworkAuthorityMode {
    return this.mode;
  }

  public isOnline(): boolean {
    return this.mode === "ONLINE" && this.room !== null;
  }

  public isConnected(): boolean {
    return this.isOnline();
  }

  public isReconnectingOrDisconnected(): boolean {
    return this.mode === "RECONNECTING" || this.mode === "DISCONNECTED";
  }

  public getSessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  public getLatencyMs(): number {
    return this.rttMs;
  }

  public getStatusSnapshot(): NetworkStatusSnapshot {
    return {
      mode: this.mode,
      sessionId: this.room?.sessionId ?? null,
      instanceKey: this.activeInstanceKey,
      zoneKey: this.activeZoneKey,
      onlinePlayers: this.latestSnapshot?.players.size ?? 0,
      latencyMs: this.rttMs,
      reconnectAttempt: this.reconnectAttempt,
      maxReconnectAttempts: this.maxReconnectAttempts,
      statusMessage: this.statusMessage,
    };
  }

  public getActiveInstanceKey(): string {
    return this.activeInstanceKey;
  }

  public async connect(
    token: string,
    characterId: string,
    options?: { readonly instanceKey?: string; readonly zoneKey?: string },
    redirectDepth = 0,
  ): Promise<boolean> {
    if (this.disposed) return false;
    const connectGen = ++this.connectGen;
    this.lastToken = token;
    this.lastCharacterId = characterId;
    this.intentionalLeave = false;
    this.clearReconnectTimer();

    if (this.mode !== "RECONNECTING") {
      this.mode = "CONNECTING";
      this.statusMessage = "Đang kết nối máy chủ Authoritative (20 Hz)...";
      this.emitStatus();
    }

    // Yield 1 macrotask so React 19 StrictMode dev double-mount cancels stale mount #1 before opening WebSocket
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.disposed || connectGen !== this.connectGen) {
      return false;
    }

    const requestedInstanceKey = options?.instanceKey ?? "floor_01_shared";
    try {
      this.cleanupRoomHandle();
      this.adapter.reset();
      this.client = new ColyseusClient(REALTIME_URL);
      const room = await this.client.joinOrCreate(REALTIME_ROOM_NAME, {
        token,
        characterId,
        instanceKey: requestedInstanceKey,
        ...(options?.zoneKey ? { zoneKey: options.zoneKey } : {}),
      });

      if (this.disposed || connectGen !== this.connectGen) {
        await room.leave(true).catch(() => {});
        return false;
      }

      this.room = room;
      this.activeInstanceKey = requestedInstanceKey;
      this.activeZoneKey = options?.zoneKey ?? "FLOOR_01_SHARED";
      this.mode = "ONLINE";
      this.reconnectAttempt = 0;
      this.statusMessage = "Server Authoritative · 20 Hz";
      this.bindRoomListeners(room);
      this.startPingLoop();
      this.emitStatus();
      return true;
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Không thể kết nối ws://localhost:2567";

      // Task 020-C-HF3: Server-Authoritative WorldRoom Affinity Redirect!
      // Automatically route the player to the exact PostgreSQL-backed shard owning their Party Dungeon.
      const redirect = parsePartyDungeonRoomRedirectError(reason);
      if (
        redirect &&
        redirectDepth < 1 &&
        redirect.targetInstanceKey !== requestedInstanceKey &&
        !this.disposed &&
        connectGen === this.connectGen
      ) {
        this.statusMessage = `Đang tự động điều hướng về phòng Party Dungeon (${redirect.targetInstanceKey})...`;
        this.emitStatus();
        return this.connect(
          token,
          characterId,
          { instanceKey: redirect.targetInstanceKey },
          redirectDepth + 1,
        );
      }

      if (this.reconnectAttempt < this.maxReconnectAttempts) {
        this.scheduleReconnect(reason);
      } else {
        this.mode = "DISCONNECTED";
        this.statusMessage = `Mất kết nối máy chủ: ${reason}. Không chạy mô phỏng offline để bảo vệ dữ liệu.`;
        this.emitStatus();
      }
      return false;
    }
  }

  /**
   * Executes Step 5–7 of Safe Room Transfer:
   * Connects to destination Colyseus Room with server-issued `transferId`,
   * resets WorldStateAdapter cleanly (0 stale entities), and retires source room.
   */
  public async executeRoomTransfer(ticket: ServerMapTransferReadyDTO): Promise<boolean> {
    if (this.disposed || !this.lastToken || !this.lastCharacterId || this.isTransferring) {
      return false;
    }
    this.isTransferring = true;
    const oldRoom = this.room;
    try {
      if (!this.client) {
        this.client = new ColyseusClient(REALTIME_URL);
      }
      const nextRoom = await this.client.joinById(ticket.destinationRoomId, {
        token: this.lastToken,
        characterId: this.lastCharacterId,
        transferId: ticket.transferId,
      });

      if (this.disposed) {
        await nextRoom.leave(true).catch(() => {});
        return false;
      }

      this.room = nextRoom;
      this.activeInstanceKey = ticket.destinationInstanceKey;
      this.activeZoneKey = ticket.destinationZoneKey;
      this.adapter.reset();
      this.latestSnapshot = null;
      this.inputSeq = 0;
      this.actionSeq = 0;
      this.bindRoomListeners(nextRoom);
      this.startPingLoop();
      this.mode = "ONLINE";
      this.statusMessage = `Zone ${ticket.destinationZoneKey} (${ticket.destinationInstanceKey})`;
      this.emitStatus();

      // Cleanly leave previous room if not already evicted by server
      if (oldRoom && oldRoom !== nextRoom) {
        void oldRoom.leave(true).catch(() => {});
      }

      const ack: ClientMapTransferAckPayload = { transferId: ticket.transferId };
      nextRoom.send(CLIENT_MESSAGE_TYPES.MAP_TRANSFER_ACK, ack);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Chuyển phòng thất bại.";
      this.callbacks.onMapTransferFailed?.({
        transferId: ticket.transferId,
        code: "CLIENT_TRANSFER_JOIN_FAILED",
        message: msg,
        rolledBack: true,
        timestamp: Date.now(),
      });
      return false;
    } finally {
      this.isTransferring = false;
    }
  }

  public async retryManualReconnect(): Promise<boolean> {
    if (this.disposed || !this.lastToken || !this.lastCharacterId) return false;
    this.reconnectAttempt = 0;
    this.mode = "RECONNECTING";
    this.statusMessage = "Đang thử kết nối lại máy chủ...";
    this.emitStatus();
    return this.connect(this.lastToken, this.lastCharacterId);
  }

  public getLatestWorldSnapshot(): AuthoritativeWorldSnapshot | null {
    if (!this.isOnline() || !this.room) return null;
    const snap = this.adapter.extractSnapshot(this.room.state);
    this.latestSnapshot = snap;
    return snap;
  }

  public getLatestPartyState(): PartySnapshotDTO | null {
    return this.latestPartyState;
  }

  public getLocalPlayerSnapshot(): AuthoritativePlayerSnapshot | null {
    const snap = this.getLatestWorldSnapshot();
    const sid = this.room?.sessionId;
    if (!snap || !sid) return null;
    return snap.players.get(sid) ?? null;
  }

  public sendMoveInput(
    input: Omit<ClientMoveInputPayload, "seq" | "timestamp">,
  ): ClientMoveInputPayload | null {
    if (!this.isOnline() || !this.room) return null;
    this.inputSeq += 1;
    const payload: ClientMoveInputPayload = {
      seq: this.inputSeq,
      timestamp: Date.now(),
      moveX: Number(input.moveX.toFixed(4)),
      moveZ: Number(input.moveZ.toFixed(4)),
      sprint: input.sprint,
      jump: input.jump,
      ...(input.facingYaw !== undefined ? { facingYaw: Number(input.facingYaw.toFixed(4)) } : {}),
    };
    this.room.send(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, payload);
    return payload;
  }

  public sendAttackIntent(facingYaw: number, targetEnemyId?: string): void {
    if (!this.isOnline() || !this.room) return;
    this.actionSeq += 1;
    const payload: ClientAttackIntentPayload = {
      seq: this.actionSeq,
      timestamp: Date.now(),
      facingYaw: Number(facingYaw.toFixed(4)),
      ...(targetEnemyId ? { targetEnemyId } : {}),
    };
    this.room.send(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, payload);
  }

  public sendSkillIntent(slot: 1 | 2 | 3 | 4, facingYaw: number, targetEnemyId?: string): void {
    if (!this.isOnline() || !this.room) return;
    this.actionSeq += 1;
    const payload: ClientSkillIntentPayload = {
      seq: this.actionSeq,
      timestamp: Date.now(),
      slot,
      facingYaw: Number(facingYaw.toFixed(4)),
      ...(targetEnemyId ? { targetEnemyId } : {}),
    };
    this.room.send(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, payload);
  }

  public sendLootPickup(dropId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientLootPickupPayload = { dropId };
    this.room.send(CLIENT_MESSAGE_TYPES.LOOT_PICKUP, payload);
  }

  public sendNpcInteract(npcId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientNpcInteractPayload = { npcId };
    this.room.send(CLIENT_MESSAGE_TYPES.NPC_INTERACT, payload);
  }

  public sendWorldInteractStart(interactableId: string, requestId: string): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientWorldInteractStartPayload = { interactableId, requestId };
    this.room.send(CLIENT_MESSAGE_TYPES.WORLD_INTERACT_START, payload);
    return true;
  }

  public sendWorldInteractComplete(interactableId: string, requestId: string): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientWorldInteractCompletePayload = { interactableId, requestId };
    this.room.send(CLIENT_MESSAGE_TYPES.WORLD_INTERACT_COMPLETE, payload);
    return true;
  }

  public requestWorldDiscoverySync(floorId = "floor_01"): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientWorldDiscoverySyncRequestPayload = { floorId };
    this.room.send(CLIENT_MESSAGE_TYPES.WORLD_DISCOVERY_SYNC_REQUEST, payload);
    return true;
  }

  public sendDungeonEnter(dungeonId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientDungeonEnterPayload = { dungeonId };
    this.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, payload);
  }

  public sendDungeonExit(): void {
    if (!this.isOnline() || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
  }

  public sendPlayerRespawn(): void {
    if (!this.isOnline() || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.PLAYER_RESPAWN, {});
  }

  public sendPartyCreate(): void {
    if (!this.isOnline() || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_CREATE, {});
  }

  public sendPartyInvite(payload: ClientPartyInvitePayload): void {
    if (!this.isOnline() || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_INVITE, payload);
  }

  public sendPartyAccept(invitationId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyInvitationActionPayload = { invitationId };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, payload);
  }

  public sendPartyDecline(invitationId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyInvitationActionPayload = { invitationId };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_DECLINE, payload);
  }

  public sendPartyLeave(): void {
    if (!this.isOnline() || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_LEAVE, {});
  }

  public sendPartyKick(targetCharacterId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyTargetMemberPayload = { targetCharacterId };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_KICK, payload);
  }

  public sendPartyTransferLeader(targetCharacterId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyTargetMemberPayload = { targetCharacterId };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER, payload);
  }

  public sendPartyDisband(): void {
    if (!this.isOnline() || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_DISBAND, {});
  }

  public sendPartyChat(content: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyChatSendPayload = { content };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, payload);
  }

  public sendPartyDungeonStart(dungeonId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyDungeonStartPayload = { dungeonId };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, payload);
  }

  public sendPartyDungeonJoin(instanceId: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyDungeonJoinPayload = { instanceId };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, payload);
  }

  public sendMapTransitionRequest(portalId: string, clientRequestId?: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientMapTransitionRequestPayload = {
      portalId,
      ...(clientRequestId ? { clientRequestId } : {}),
    };
    this.room.send(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, payload);
  }

  public sendPartyTravelRequest(targetZoneKey?: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyTravelRequestPayload = targetZoneKey ? { targetZoneKey } : {};
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_REQUEST, payload);
  }

  public sendPartyTravelRespond(travelRequestId: string, accept: boolean): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientPartyTravelRespondPayload = { travelRequestId, accept };
    this.room.send(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_RESPOND, payload);
  }

  public sendGuildChat(content: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientGuildChatSendPayload = { content };
    this.room.send(CLIENT_MESSAGE_TYPES.GUILD_CHAT_SEND, payload);
  }

  public sendGuildSyncRequest(reason?: string): void {
    if (!this.isOnline() || !this.room) return;
    const payload: ClientGuildSyncRequestPayload = reason ? { reason } : {};
    this.room.send(CLIENT_MESSAGE_TYPES.GUILD_SYNC_REQUEST, payload);
  }

  public sendEquipmentSyncRequest(): void {
    if (!this.isOnline() || !this.room) return;
    if (this.equipSyncTimer) {
      clearTimeout(this.equipSyncTimer);
    }
    // Coalesce rapid multi-slot equip bursts (e.g. Equip All) into one authoritative PostgreSQL sync
    this.equipSyncTimer = setTimeout(() => {
      this.equipSyncTimer = null;
      if (this.isOnline() && this.room) {
        this.room.send(CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST, {});
      }
    }, 50);
  }

  public requestCharacterStateSync(reason: CharacterStateSyncReasonDTO = "MANUAL_REFRESH"): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientCharacterStateSyncRequestPayload = { reason };
    this.room.send(CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST, payload);
    return true;
  }

  public sendUseConsumable(slotIndex: number, requestId?: string): boolean {
    if (!this.isOnline() || !this.room) return false;
    const generatedId =
      requestId ??
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `pot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
    const payload: ClientUseConsumablePayload = { slotIndex, requestId: generatedId };
    this.room.send(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, payload);
    return true;
  }

  public sendEquipItem(itemId: string, slot?: EquipmentSlotDTO): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientEquipItemPayload = slot ? { itemId, slot } : { itemId };
    this.room.send(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, payload);
    return true;
  }

  public sendUnequipSlot(slot: EquipmentSlotDTO): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientUnequipSlotPayload = { slot };
    this.room.send(CLIENT_MESSAGE_TYPES.UNEQUIP_SLOT, payload);
    return true;
  }

  public sendAllocateAttribute(attribute: AllocatableAttributeKeyDTO): boolean {
    if (!this.isOnline() || !this.room) return false;
    const payload: ClientAllocateAttributePayload = { attribute };
    this.room.send(CLIENT_MESSAGE_TYPES.ALLOCATE_ATTRIBUTE, payload);
    return true;
  }

  public sendLabyrinthEnter(): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER, {});
    return true;
  }

  public sendLabyrinthExit(): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.LABYRINTH_EXIT, {});
    return true;
  }

  public sendRaidJoin(): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.RAID_JOIN, {});
    return true;
  }

  public sendRaidStart(): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.RAID_START, {});
    return true;
  }

  public sendRaidLeave(): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.RAID_LEAVE, {});
    return true;
  }

  public sendRaidSpectate(): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.RAID_SPECTATE, {});
    return true;
  }

  public sendRaidParry(telegraphId?: string): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.RAID_PARRY, telegraphId ? { telegraphId } : {});
    return true;
  }

  public sendRaidAttackBoss(skillId?: string): boolean {
    if (!this.isOnline() || !this.room) return false;
    this.room.send(CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS, skillId ? { skillId } : {});
    return true;
  }

  public dispose(): void {
    this.disposed = true;
    this.connectGen += 1;
    this.intentionalLeave = true;
    this.clearReconnectTimer();
    if (this.equipSyncTimer) {
      clearTimeout(this.equipSyncTimer);
      this.equipSyncTimer = null;
    }
    this.cleanupRoomHandle();
    this.adapter.reset();
    this.latestSnapshot = null;
    this.latestPartyState = null;
    this.client = null;
    this.mode = "OFFLINE";
  }

  private bindRoomListeners(room: Room): void {
    room.onStateChange((state) => {
      if (this.disposed || this.room !== room) return;
      const snap = this.adapter.extractSnapshot(state);
      const prevCount = this.latestSnapshot?.players.size ?? -1;
      this.latestSnapshot = snap;
      this.callbacks.onWorldStateChange?.(snap);
      if (prevCount !== snap.players.size) {
        this.emitStatus();
      }
    });

    room.onMessage(SERVER_EVENT_TYPES.COMBAT_HIT, (payload: ServerCombatHitEventDTO) => {
      this.callbacks.onCombatHit?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.ENEMY_DIED, (payload: ServerEnemyDiedEventDTO) => {
      this.callbacks.onEnemyDied?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.SKILL_CAST, (payload: ServerSkillCastEventDTO) => {
      this.callbacks.onSkillCast?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.BOSS_TELEGRAPH, (payload: ServerBossTelegraphEventDTO) => {
      this.callbacks.onBossTelegraph?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.LOOT_SPAWNED, () => {
      // Visual spawn is driven deterministically from WorldState.lootDrops (zero duplicates!)
    });
    room.onMessage(SERVER_EVENT_TYPES.LOOT_CLAIMED, (payload: ServerLootClaimedEventDTO) => {
      this.callbacks.onLootClaimed?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.DUNGEON_UPDATE, (payload: ServerDungeonUpdateEventDTO) => {
      this.callbacks.onDungeonUpdate?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.PROGRESSION_SYNC, () => {});
    room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (payload: ServerRejectEventDTO) => {
      this.callbacks.onServerReject?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.PONG, (payload: { clientTime?: number }) => {
      if (typeof payload?.clientTime === "number") {
        this.rttMs = Math.max(0, Date.now() - payload.clientTime);
        this.emitStatus();
      }
    });

    // Task 016 — Targeted Party & Social Events
    room.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, (payload: PartySnapshotDTO | null) => {
      this.latestPartyState = payload ?? null;
      this.callbacks.onPartyStateChange?.(this.latestPartyState);
    });
    room.onMessage(SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED, (payload: PartyInvitationDTO) => {
      this.callbacks.onPartyInvitationReceived?.(payload);
    });
    room.onMessage(
      SERVER_EVENT_TYPES.PARTY_INVITATION_RESOLVED,
      (payload: PartyInvitationResolvedDTO) => {
        this.callbacks.onPartyInvitationResolved?.(payload);
      },
    );
    room.onMessage(SERVER_EVENT_TYPES.PARTY_CHAT_MESSAGE, (payload: PartyChatMessageDTO) => {
      this.callbacks.onPartyChatMessage?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.PARTY_NOTIFICATION, (payload: PartyNotificationDTO) => {
      this.callbacks.onPartyNotification?.(payload);
    });

    // Task 017 — Safe Room Transfer & Party Travel Events
    room.onMessage(SERVER_EVENT_TYPES.MAP_TRANSFER_READY, (ticket: ServerMapTransferReadyDTO) => {
      void this.executeRoomTransfer(ticket);
    });
    room.onMessage(
      SERVER_EVENT_TYPES.MAP_TRANSFER_COMPLETE,
      (payload: ServerMapTransferCompleteDTO) => {
        this.activeInstanceKey = payload.instanceKey;
        this.activeZoneKey = payload.zoneKey;
        this.emitStatus();
        this.callbacks.onMapTransferComplete?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.MAP_TRANSFER_FAILED,
      (payload: ServerMapTransferFailedDTO) => {
        this.callbacks.onMapTransferFailed?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.PARTY_TRAVEL_INVITE,
      (payload: ServerPartyTravelInviteDTO) => {
        this.callbacks.onPartyTravelInvite?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.PARTY_TRAVEL_RESOLVED,
      (payload: ServerPartyTravelResolvedDTO) => {
        this.callbacks.onPartyTravelResolved?.(payload);
      },
    );

    // Task 018 — Guild Realtime Presence & Cross-Room Chat Events
    room.onMessage(SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, (payload: GuildPresenceSyncDTO) => {
      this.callbacks.onGuildPresenceSync?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.GUILD_CHAT_MESSAGE, (payload: GuildChatMessageDTO) => {
      this.callbacks.onGuildChatMessage?.(payload);
    });
    room.onMessage(SERVER_EVENT_TYPES.GUILD_EVENT, (payload: GuildRealtimeEventDTO) => {
      this.callbacks.onGuildEvent?.(payload);
    });

    // Task 019-I — World Interaction & Exploration Events
    room.onMessage(
      SERVER_EVENT_TYPES.WORLD_INTERACT_STARTED,
      (payload: ServerWorldInteractStartedDTO) => {
        this.callbacks.onWorldInteractStarted?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.WORLD_INTERACT_RESULT,
      (payload: ServerWorldInteractResultDTO) => {
        this.callbacks.onWorldInteractResult?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.WORLD_DISCOVERY_SYNC,
      (payload: WorldDiscoveryProgressDTO) => {
        this.callbacks.onWorldDiscoverySync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE,
      (payload: { nodes?: WorldInteractableRuntimeSnapshotDTO[] }) => {
        if (Array.isArray(payload?.nodes)) {
          this.callbacks.onWorldInteractableState?.(payload.nodes);
        }
      },
    );

    // Task 020-B — Point-to-Point Authoritative Quest Progress Sync
    room.onMessage(
      SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC,
      (payload: ServerQuestProgressSyncDTO) => {
        this.callbacks.onQuestProgressSync?.(payload);
      },
    );

    // Task 020-C — Authoritative Gameplay State Machine & Dungeon Unlock Events
    room.onMessage(
      SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC,
      (payload: ServerGameplayStateSyncDTO) => {
        this.callbacks.onGameplayStateSync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS,
      (payload: DungeonUnlockStatusDTO) => {
        this.callbacks.onDungeonUnlockStatus?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT,
      (payload: ServerDungeonEntryResultDTO) => {
        this.callbacks.onDungeonEntryResult?.(payload);
      },
    );

    // Task 020-D-PRE — Private Authoritative Recovery, Resource & Progression Sync
    room.onMessage(
      SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC,
      (payload: ServerPlayerLifeStateSyncDTO) => {
        this.callbacks.onPlayerLifeStateSync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC,
      (payload: ServerPlayerResourceSyncDTO) => {
        this.callbacks.onPlayerResourceSync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC,
      (payload: ServerCharacterProgressionSyncDTO) => {
        this.callbacks.onCharacterProgressionSync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.LABYRINTH_STATE_SYNC,
      (payload: ServerLabyrinthStateSyncDTO) => {
        this.callbacks.onLabyrinthStateSync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.RAID_STATE_SYNC,
      (payload: ServerRaidStateSyncDTO) => {
        this.callbacks.onRaidStateSync?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.RAID_BOSS_DEFEATED,
      (payload: ServerRaidBossDefeatedDTO) => {
        this.callbacks.onRaidBossDefeated?.(payload);
      },
    );
    room.onMessage(
      SERVER_EVENT_TYPES.FLOOR_PROGRESSION_SYNC,
      (payload: ServerFloorProgressionSyncDTO) => {
        this.callbacks.onFloorProgressionSync?.(payload);
      },
    );

    room.onLeave((code) => {
      if (this.disposed || this.room !== room) return;
      if (this.isTransferring || code === 4004) {
        return;
      }
      this.room = null;
      this.stopPingLoop();
      this.latestSnapshot = null;

      if (this.intentionalLeave) {
        this.mode = "OFFLINE";
        this.emitStatus();
        return;
      }

      // Unexpected disconnect: NEVER silently downgrade to offline local simulation!
      if (code === 4001) {
        this.mode = "DISCONNECTED";
        this.statusMessage = "Nhân vật đã được đăng nhập từ phiên khác.";
        this.emitStatus();
        return;
      }

      this.scheduleReconnect(`Mất kết nối máy chủ (code ${code})`);
    });
  }

  private scheduleReconnect(reason: string): void {
    if (this.disposed || !this.lastToken || !this.lastCharacterId) return;
    if (this.reconnectAttempt >= this.maxReconnectAttempts) {
      this.mode = "DISCONNECTED";
      this.statusMessage = `${reason}. Không thể kết nối lại sau ${this.maxReconnectAttempts} lần thử.`;
      this.emitStatus();
      return;
    }

    this.reconnectAttempt += 1;
    this.mode = "RECONNECTING";
    const delayMs = 800 * this.reconnectAttempt;
    this.statusMessage = `Đang kết nối lại máy chủ (lần ${this.reconnectAttempt}/${this.maxReconnectAttempts})...`;
    this.emitStatus();

    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      if (!this.disposed && this.lastToken && this.lastCharacterId) {
        void this.connect(this.lastToken, this.lastCharacterId, {
          instanceKey: this.activeInstanceKey,
          zoneKey: this.activeZoneKey,
        });
      }
    }, delayMs);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = setInterval(() => {
      if (this.isOnline() && this.room) {
        this.room.send(CLIENT_MESSAGE_TYPES.PING, { clientTime: Date.now() });
      }
    }, 3000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private cleanupRoomHandle(): void {
    this.stopPingLoop();
    if (this.room) {
      const old = this.room;
      this.room = null;
      void old.leave(true).catch(() => {});
    }
  }

  private emitStatus(): void {
    this.callbacks.onStatusChange?.(this.getStatusSnapshot());
  }
}
