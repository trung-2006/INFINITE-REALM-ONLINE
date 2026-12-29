import { Client as ColyseusClient, type Room } from "@colyseus/sdk";
import {
  CLIENT_MESSAGE_TYPES,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
  type ClientAttackIntentPayload,
  type ClientDungeonEnterPayload,
  type ClientLootPickupPayload,
  type ClientMoveInputPayload,
  type ClientNpcInteractPayload,
  type ClientPartyChatSendPayload,
  type ClientPartyDungeonJoinPayload,
  type ClientPartyDungeonStartPayload,
  type ClientPartyInvitationActionPayload,
  type ClientPartyInvitePayload,
  type ClientPartyTargetMemberPayload,
  type ClientSkillIntentPayload,
  type PartyChatMessageDTO,
  type PartyInvitationDTO,
  type PartyInvitationResolvedDTO,
  type PartyNotificationDTO,
  type PartySnapshotDTO,
  type ServerBossTelegraphEventDTO,
  type ServerCombatHitEventDTO,
  type ServerRejectEventDTO,
  type ServerSkillCastEventDTO,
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
  private intentionalLeave = false;
  private inputSeq = 0;
  private actionSeq = 0;
  private rttMs = 0;
  private reconnectAttempt = 0;
  private readonly maxReconnectAttempts = 3;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastToken: string | null = null;
  private lastCharacterId: string | null = null;
  private latestSnapshot: AuthoritativeWorldSnapshot | null = null;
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
      onlinePlayers: this.latestSnapshot?.players.size ?? 0,
      latencyMs: this.rttMs,
      reconnectAttempt: this.reconnectAttempt,
      maxReconnectAttempts: this.maxReconnectAttempts,
      statusMessage: this.statusMessage,
    };
  }

  public async connect(token: string, characterId: string): Promise<boolean> {
    if (this.disposed) return false;
    this.lastToken = token;
    this.lastCharacterId = characterId;
    this.intentionalLeave = false;
    this.clearReconnectTimer();

    if (this.mode !== "RECONNECTING") {
      this.mode = "CONNECTING";
      this.statusMessage = "Đang kết nối máy chủ Authoritative (20 Hz)...";
      this.emitStatus();
    }

    try {
      this.cleanupRoomHandle();
      this.adapter.reset();
      this.client = new ColyseusClient(REALTIME_URL);
      const room = await this.client.joinOrCreate(REALTIME_ROOM_NAME, {
        token,
        characterId,
      });

      if (this.disposed) {
        await room.leave(true).catch(() => {});
        return false;
      }

      this.room = room;
      this.mode = "ONLINE";
      this.reconnectAttempt = 0;
      this.statusMessage = "Server Authoritative · 20 Hz";
      this.bindRoomListeners(room);
      this.startPingLoop();
      this.emitStatus();
      return true;
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Không thể kết nối ws://localhost:2567";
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

  public dispose(): void {
    this.disposed = true;
    this.intentionalLeave = true;
    this.clearReconnectTimer();
    this.cleanupRoomHandle();
    this.adapter.reset();
    this.latestSnapshot = null;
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
      this.callbacks.onPartyStateChange?.(payload ?? null);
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

    room.onLeave((code) => {
      if (this.disposed || this.room !== room) return;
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
        void this.connect(this.lastToken, this.lastCharacterId);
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
