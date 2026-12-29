import { Room, type Client } from "colyseus";
import {
  CLIENT_MESSAGE_TYPES,
  SERVER_EVENT_TYPES,
  type ServerRejectEventDTO,
  type WorldRoomOptions,
} from "@infinite-realm/shared";
import { REALTIME_ENV } from "../config/env.js";
import type { GameplayEvent } from "../events/GameplayEvent.js";
import { GameplayEventBus } from "../events/GameplayEventBus.js";
import {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
} from "../persistence/AuthoritativeGameplaySink.js";
import { AuthVerifier } from "../persistence/AuthVerifier.js";
import { PersistenceQueue } from "../persistence/PersistenceQueue.js";
import { PartyManager, type InternalParty } from "../party/PartyManager.js";
import { serializePartyState } from "../schema/PartyState.js";
import {
  DungeonInstanceState,
  EnemyState,
  LootDropState,
  PlayerState,
  WorldState,
} from "../schema/WorldState.js";
import { GameSimulation } from "../simulation/GameSimulation.js";
import { SimulationClock } from "../simulation/SimulationClock.js";
import { InputValidator } from "../validation/InputValidator.js";
import { MessageRateLimiter } from "../validation/RateLimiter.js";

export interface WorldRoomRuntimeMetrics {
  readonly roomId: string;
  readonly players: number;
  readonly enemies: number;
  readonly lootDrops: number;
  readonly dungeons: number;
  readonly parties: number;
  readonly pendingInvitations: number;
  readonly messagesReceived: number;
  readonly messagesRejected: number;
  readonly clock: ReturnType<SimulationClock["getMetrics"]>;
  readonly persistence: ReturnType<PersistenceQueue["getMetrics"]>;
}

const activeRooms = new Set<WorldRoom>();

export function getActiveWorldRoomMetrics(): WorldRoomRuntimeMetrics[] {
  return [...activeRooms].map((r) => r.getMetrics());
}

/**
 * Upgraded Authoritative WorldRoom (Task 015):
 * Thin networking adapter over GameSimulation, SimulationClock (20 Hz),
 * InputValidator, MessageRateLimiter, AuthVerifier, and async PersistenceQueue.
 * Preserves backward compatibility for legacy guest smoke tests while enforcing
 * strict JWT + Character ownership for all authenticated gameplay & DB writes.
 */
export class WorldRoom extends Room<{ state: WorldState }> {
  override maxClients = 50;

  private eventBus!: GameplayEventBus;
  private simulation!: GameSimulation;
  private simClock!: SimulationClock;
  private validator!: InputValidator;
  private rateLimiter!: MessageRateLimiter;
  private authVerifier!: AuthVerifier;
  private sink!: AuthoritativeGameplaySink;
  private persistenceQueue!: PersistenceQueue;
  private partyManager!: PartyManager;
  private unsubscribeEvents: (() => void) | null = null;
  private partyTickAccumulatorMs = 0;

  private readonly characterToSession = new Map<string, string>();
  private messagesReceived = 0;
  private messagesRejected = 0;

  override onCreate(options: WorldRoomOptions): void {
    const state = new WorldState();
    state.serverTick = 0;
    state.serverTime = Date.now();
    state.mapId = "floor_01_aethelgard";
    this.setState(state);

    this.autoDispose = true;
    this.patchRate = Math.round(1000 / REALTIME_ENV.TICK_HZ);

    this.eventBus = new GameplayEventBus();
    this.simulation = new GameSimulation(this.eventBus);
    this.simClock = new SimulationClock(REALTIME_ENV.TICK_HZ);
    this.validator = new InputValidator();
    this.rateLimiter = new MessageRateLimiter();
    this.authVerifier = new AuthVerifier();
    this.sink = new AuthoritativeGameplaySink();
    this.persistenceQueue = new PersistenceQueue();
    this.partyManager = new PartyManager();

    this.unsubscribeEvents = this.eventBus.subscribe((ev) => this.handleGameplayEvent(ev));
    this.registerMessageHandlers();
    this.syncWorldStateToSchema();

    // Fixed-timestep simulation loop (20–30 Hz), never blocked by DB I/O
    this.setSimulationInterval((deltaMs) => {
      const stepped = this.simClock.advance(deltaMs, (dt) => {
        this.simulation.step(dt);
      });
      if (stepped > 0) {
        this.syncWorldStateToSchema();
        this.syncPartyStatesFromSimulation();
      }
      this.partyTickAccumulatorMs += deltaMs;
      if (this.partyTickAccumulatorMs >= 500) {
        this.partyTickAccumulatorMs = 0;
        this.processPartyMaintenanceTick();
      }
    }, Math.round(1000 / REALTIME_ENV.TICK_HZ));

    activeRooms.add(this);
    console.log(
      `[realtime] Authoritative WorldRoom ${this.roomId} created (${REALTIME_ENV.TICK_HZ} Hz, options=${JSON.stringify(options)})`,
    );
  }

  override async onJoin(client: Client, options?: WorldRoomOptions): Promise<void> {
    const hasAuthAttempt = Boolean(options?.token || options?.characterId);

    if (hasAuthAttempt) {
      // Strict JWT + active PlayerSession + Character ownership verification
      const verified = await this.authVerifier.verifyCharacterJoin(
        options?.token ?? "",
        options?.characterId ?? "",
      );

      // Replace any stale session controlling the same characterId
      const existingSessionId = this.characterToSession.get(verified.character.id);
      if (existingSessionId && existingSessionId !== client.sessionId) {
        const oldClient = this.clients.find((c) => c.sessionId === existingSessionId);
        this.simulation.removePlayer(existingSessionId);
        this.rateLimiter.clearSession(existingSessionId);
        this.state.players.delete(existingSessionId);
        oldClient?.leave(4001, "SESSION_REPLACED");
      }

      const simPlayer = this.simulation.addAuthenticatedPlayer(client.sessionId, verified.character);
      this.characterToSession.set(verified.character.id, client.sessionId);

      // Recover active dungeon run from PostgreSQL if character disconnected inside an active run
      if (verified.activeDungeonRun) {
        // Only auto-recover solo runs (party instances are ephemeral across disconnect/rejoin)
        if (!verified.activeDungeonRun.instanceId.includes(":")) {
          this.simulation.handleDungeonEnter(client.sessionId, verified.activeDungeonRun.dungeonId, {
            instanceId: verified.activeDungeonRun.instanceId,
            wavesCleared: verified.activeDungeonRun.wavesCleared,
          });
        }
      }

      this.syncWorldStateToSchema();

      // Task 016: Automatically rebind reconnecting player into their active Party (if any)
      const reconnectedParty = this.partyManager.onPlayerConnected(simPlayer);
      if (reconnectedParty) {
        this.sendPartyStateToMembers(reconnectedParty);
        this.sendPartyNotificationToMembers(reconnectedParty, {
          kind: "INFO",
          message: `${simPlayer.name} đã kết nối lại vào Party.`,
          timestamp: Date.now(),
        });
      } else {
        client.send(SERVER_EVENT_TYPES.PARTY_STATE, null);
      }

      console.log(
        `[realtime] Authenticated player joined: ${simPlayer.name} (char=${simPlayer.characterId.slice(0, 8)}, session=${client.sessionId})`,
      );
      return;
    }

    // Legacy guest observer mode (Task 003 compatibility — ZERO DB persistence authority)
    const guest = this.simulation.addGuestPlayer(
      client.sessionId,
      options?.name ?? `Adventurer-${client.sessionId.slice(0, 6)}`,
    );
    this.syncWorldStateToSchema();
    console.log(`[realtime] Guest player joined: ${guest.name} (${client.sessionId})`);
  }

  override async onLeave(client: Client, code?: number): Promise<void> {
    const consented = code === 4000 || code === 1000;
    const player = this.simulation.players.get(client.sessionId);
    if (!player) {
      this.state.players.delete(client.sessionId);
      return;
    }
    // If this session was already replaced by a newer login of the same character, clean up immediately
    const wasReplaced =
      Boolean(player.characterId) &&
      this.characterToSession.get(player.characterId) !== client.sessionId;

    // Save checkpoint immediately on disconnect (even mid-combat!)
    player.pendingInput = null;
    player.vx = 0;
    player.vz = 0;
    if (player.authenticated && !player.dungeonInstanceId) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId);
      this.persistenceQueue.enqueue(player.characterId, {
        eventId: ctx.eventId,
        label: "DISCONNECT_CHECKPOINT",
        execute: () =>
          this.sink.persistCheckpoint(ctx, {
            characterId: player.characterId,
            mapId: player.mapId,
            zoneId: player.zoneId,
            x: player.x,
            y: player.y,
            z: player.z,
            rotY: player.rotY,
            currentHp: player.hp,
            currentMp: player.mp,
          }),
      });
    }

    if (!consented && !wasReplaced && player.authenticated) {
      player.disconnected = true;
      const partyDisc = this.partyManager.onPlayerDisconnected(player.characterId);
      if (partyDisc.party) {
        this.sendPartyStateToMembers(partyDisc.party);
        this.sendPartyNotificationToMembers(partyDisc.party, {
          kind: "WARN",
          message: `${player.name} bị mất kết nối (đang chờ kết nối lại...).`,
          timestamp: Date.now(),
        });
      }
      console.log(
        `[realtime] Player ${player.name} disconnected unexpectedly; holding ${REALTIME_ENV.RECONNECTION_GRACE_SECONDS}s reconnection window`,
      );
      try {
        await this.allowReconnection(client, REALTIME_ENV.RECONNECTION_GRACE_SECONDS);
        player.disconnected = false;
        const rejoinedParty = this.partyManager.onPlayerConnected(player);
        if (rejoinedParty) {
          this.sendPartyStateToMembers(rejoinedParty);
        }
        console.log(`[realtime] Player ${player.name} reconnected (${client.sessionId})`);
        return;
      } catch {
        // Reconnection window expired -> clean up player completely
      }
    }

    if (player.characterId && this.characterToSession.get(player.characterId) === client.sessionId) {
      this.characterToSession.delete(player.characterId);
    }
    const leftDungeonId = player.dungeonInstanceId;
    this.simulation.removePlayer(client.sessionId);
    this.rateLimiter.clearSession(client.sessionId);

    // If player left a Party Dungeon and it closed, clear party's activeDungeonInstanceId
    if (leftDungeonId && !this.simulation.dungeonSim.getInstance(leftDungeonId)) {
      const pty = this.partyManager.getPartyForCharacter(player.characterId);
      if (pty && pty.state.activeDungeonInstanceId === leftDungeonId) {
        this.partyManager.setPartyDungeonState(pty.partyId, "", "", false);
      }
    }

    // Mark member offline in Party (keeps seat during offline grace window for seamless reconnect!)
    if (!wasReplaced && player.authenticated && player.characterId) {
      const disc = this.partyManager.onPlayerDisconnected(player.characterId);
      if (disc.party) {
        this.sendPartyStateToMembers(disc.party);
      }
    }

    this.syncWorldStateToSchema();
    console.log(`[realtime] Player left: ${player.name} (${client.sessionId})`);
  }

  override async onDispose(): Promise<void> {
    activeRooms.delete(this);
    this.unsubscribeEvents?.();
    this.unsubscribeEvents = null;
    this.eventBus.clear();
    this.partyManager.dispose();
    await this.persistenceQueue.flushAll();
    console.log(`[realtime] WorldRoom ${this.roomId} disposed cleanly`);
  }

  public getMetrics(): WorldRoomRuntimeMetrics {
    return {
      roomId: this.roomId,
      players: this.simulation.players.size,
      enemies: this.simulation.enemies.size,
      lootDrops: this.simulation.lootDrops.size,
      dungeons: [...this.simulation.dungeonSim.getInstances()].length,
      parties: this.partyManager.getPartyCount(),
      pendingInvitations: this.partyManager.getPendingInvitationCount(),
      messagesReceived: this.messagesReceived,
      messagesRejected: this.messagesRejected,
      clock: this.simClock.getMetrics(),
      persistence: this.persistenceQueue.getMetrics(),
    };
  }

  private registerMessageHandlers(): void {
    // 1. Player movement input (input-only, monotonic seq, rejects forged x/y/z/position)
    this.onMessage(CLIENT_MESSAGE_TYPES.PLAYER_INPUT, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PLAYER_INPUT)) {
        this.rejectClient(client, "RATE_LIMITED", "Gửi input di chuyển quá nhanh.");
        return;
      }
      const parsed = this.validator.validateMoveInput(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const applied = this.simulation.applyMoveInput(client.sessionId, parsed.data);
      if (!applied.ok) {
        this.rejectClient(client, applied.code, applied.message, parsed.data.seq);
      }
    });

    // 2. Player normal attack intent (rejects forged damage/crit/enemyHp/enemyDeath)
    this.onMessage(CLIENT_MESSAGE_TYPES.PLAYER_ATTACK, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PLAYER_ATTACK)) {
        this.rejectClient(client, "RATE_LIMITED", "Spam tấn công bị chặn bởi máy chủ.");
        return;
      }
      const parsed = this.validator.validateAttackIntent(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const res = this.simulation.handleAttackIntent(client.sessionId, parsed.data);
      if (!res.ok) {
        this.rejectClient(
          client,
          res.code ?? "ATTACK_REJECTED",
          res.message ?? "Đòn đánh không hợp lệ.",
          parsed.data.seq,
        );
      }
    });

    // 3. Player active skill intent (slots 1..4)
    this.onMessage(CLIENT_MESSAGE_TYPES.PLAYER_SKILL, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PLAYER_SKILL)) {
        this.rejectClient(client, "RATE_LIMITED", "Spam kỹ năng bị chặn bởi máy chủ.");
        return;
      }
      const parsed = this.validator.validateSkillIntent(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const res = this.simulation.handleSkillIntent(client.sessionId, parsed.data);
      if (!res.ok) {
        this.rejectClient(
          client,
          res.code ?? "SKILL_REJECTED",
          res.message ?? "Không thể dùng kỹ năng.",
          parsed.data.seq,
        );
      }
    });

    // 4. Loot pickup intent (range + owner lock + atomic claim)
    this.onMessage(CLIENT_MESSAGE_TYPES.LOOT_PICKUP, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.LOOT_PICKUP)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu nhặt đồ quá nhanh.");
        return;
      }
      const parsed = this.validator.validateLootPickup(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const res = this.simulation.handleLootPickup(client.sessionId, parsed.data);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
      }
    });

    // 5. Verified NPC interaction (range + LOS check -> persists TALK_TO_NPC quest progress)
    this.onMessage(CLIENT_MESSAGE_TYPES.NPC_INTERACT, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.NPC_INTERACT)) {
        this.rejectClient(client, "RATE_LIMITED", "Tương tác NPC quá nhanh.");
        return;
      }
      const parsed = this.validator.validateNpcInteract(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const res = this.simulation.handleNpcInteract(client.sessionId, parsed.data);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
      }
    });

    // 6. Server-authoritative Dungeon enter & exit
    this.onMessage(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.DUNGEON_ENTER)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu vào Dungeon quá nhanh.");
        return;
      }
      const parsed = this.validator.validateDungeonEnter(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const res = this.simulation.handleDungeonEnter(client.sessionId, parsed.data.dungeonId);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
      } else {
        this.syncWorldStateToSchema();
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, (client) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.DUNGEON_EXIT)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu thoát Dungeon quá nhanh.");
        return;
      }
      const exitRes = this.simulation.handleDungeonExit(client.sessionId);
      if (exitRes.instanceClosed && exitRes.partyId) {
        const updated = this.partyManager.setPartyDungeonState(exitRes.partyId, "", "", false);
        if (updated) this.sendPartyStateToMembers(updated);
      }
      this.syncWorldStateToSchema();
      this.syncPartyStatesFromSimulation();
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PLAYER_RESPAWN, (client) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PLAYER_RESPAWN)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu hồi sinh quá nhanh.");
        return;
      }
      this.simulation.handlePlayerRespawn(client.sessionId);
      this.syncWorldStateToSchema();
      this.syncPartyStatesFromSimulation();
    });

    // ==========================================
    // Task 016 — Authoritative Party & Social Handlers
    // ==========================================
    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_CREATE, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_CREATE)) {
        this.rejectClient(client, "RATE_LIMITED", "Tạo Party quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyEmpty(raw, CLIENT_MESSAGE_TYPES.PARTY_CREATE);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.createParty(actor);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      this.sendPartyStateToMembers(res.data);
      this.sendPartyNotificationToMembers(res.data, {
        kind: "SUCCESS",
        message: "Đã tạo Party mới thành công.",
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_INVITE, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_INVITE)) {
        this.rejectClient(client, "RATE_LIMITED", "Gửi lời mời Party quá nhanh (chống spam).");
        return;
      }
      const parsed = this.validator.validatePartyInvite(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const inviter = this.simulation.players.get(client.sessionId);
      let target = parsed.data.targetCharacterId
        ? this.findSimPlayerByCharacterId(parsed.data.targetCharacterId)
        : undefined;
      if (!target && parsed.data.targetName) {
        const lower = parsed.data.targetName.trim().toLowerCase();
        for (const p of this.simulation.players.values()) {
          if (p.authenticated && p.name.toLowerCase() === lower) {
            target = p;
            break;
          }
        }
      }

      const res = this.partyManager.invitePlayer(inviter, target);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }

      this.sendToCharacter(
        res.data.invitation.targetCharacterId,
        SERVER_EVENT_TYPES.PARTY_INVITATION_RECEIVED,
        res.data.invitation,
      );
      client.send(SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
        kind: "INFO",
        message: `Đã gửi lời mời Party tới ${res.data.invitation.targetName}.`,
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_ACCEPT, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_ACCEPT)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác lời mời quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyInvitationAction(
        raw,
        CLIENT_MESSAGE_TYPES.PARTY_ACCEPT,
      );
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.acceptInvitation(actor, parsed.data.invitationId);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      client.send(SERVER_EVENT_TYPES.PARTY_INVITATION_RESOLVED, {
        invitationId: res.data.invitation.invitationId,
        status: "ACCEPTED",
      });
      this.sendPartyStateToMembers(res.data.party);
      this.sendPartyNotificationToMembers(res.data.party, {
        kind: "SUCCESS",
        message: `${actor?.name ?? "Thành viên"} đã gia nhập Party!`,
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_DECLINE, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_DECLINE)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác lời mời quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyInvitationAction(
        raw,
        CLIENT_MESSAGE_TYPES.PARTY_DECLINE,
      );
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.declineInvitation(actor, parsed.data.invitationId);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      client.send(SERVER_EVENT_TYPES.PARTY_INVITATION_RESOLVED, {
        invitationId: res.data.invitation.invitationId,
        status: "DECLINED",
      });
      this.sendToCharacter(
        res.data.invitation.inviterCharacterId,
        SERVER_EVENT_TYPES.PARTY_NOTIFICATION,
        {
          kind: "INFO",
          message: `${res.data.invitation.targetName} đã từ chối lời mời Party.`,
          timestamp: Date.now(),
        },
      );
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_LEAVE, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_LEAVE)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác rời Party quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyEmpty(raw, CLIENT_MESSAGE_TYPES.PARTY_LEAVE);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.leaveParty(actor);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      client.send(SERVER_EVENT_TYPES.PARTY_STATE, null);
      client.send(SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
        kind: "INFO",
        message: res.data.disbanded ? "Party đã giải tán." : "Bạn đã rời khỏi Party.",
        timestamp: Date.now(),
      });
      if (res.data.party) {
        this.sendPartyStateToMembers(res.data.party);
        this.sendPartyNotificationToMembers(res.data.party, {
          kind: "INFO",
          message: res.data.newLeaderName
            ? `${actor?.name ?? "Leader"} đã rời Party. ${res.data.newLeaderName} trở thành Trưởng nhóm mới.`
            : `${actor?.name ?? "Thành viên"} đã rời khỏi Party.`,
          timestamp: Date.now(),
        });
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_KICK, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_KICK)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác kick quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyTargetMember(
        raw,
        CLIENT_MESSAGE_TYPES.PARTY_KICK,
      );
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.kickMember(actor, parsed.data.targetCharacterId);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      this.sendToCharacter(res.data.kickedCharacterId, SERVER_EVENT_TYPES.PARTY_STATE, null);
      this.sendToCharacter(res.data.kickedCharacterId, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
        kind: "WARN",
        message: "Bạn đã bị Trưởng nhóm mời rời khỏi Party.",
        timestamp: Date.now(),
      });
      this.sendPartyStateToMembers(res.data.party);
      this.sendPartyNotificationToMembers(res.data.party, {
        kind: "INFO",
        message: `${res.data.kickedName} đã bị loại khỏi Party.`,
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER)) {
        this.rejectClient(client, "RATE_LIMITED", "Chuyển quyền Trưởng nhóm quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyTargetMember(
        raw,
        CLIENT_MESSAGE_TYPES.PARTY_TRANSFER_LEADER,
      );
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.transferLeadership(actor, parsed.data.targetCharacterId);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      this.sendPartyStateToMembers(res.data.party);
      this.sendPartyNotificationToMembers(res.data.party, {
        kind: "SUCCESS",
        message: `${res.data.newLeaderName} đã trở thành Trưởng nhóm mới.`,
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_DISBAND, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_DISBAND)) {
        this.rejectClient(client, "RATE_LIMITED", "Giải tán Party quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyEmpty(raw, CLIENT_MESSAGE_TYPES.PARTY_DISBAND);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.disbandParty(actor);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      for (const charId of res.data.formerMemberIds) {
        this.sendToCharacter(charId, SERVER_EVENT_TYPES.PARTY_STATE, null);
        this.sendToCharacter(charId, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
          kind: "WARN",
          message: "Party đã được Trưởng nhóm giải tán.",
          timestamp: Date.now(),
        });
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_CHAT_SEND)) {
        this.rejectClient(client, "RATE_LIMITED", "Bạn gửi tin nhắn Party Chat quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyChatSend(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const res = this.partyManager.createChatMessage(actor, parsed.data.content);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      // Strictly send Party Chat ONLY to members of this Party (zero leakage to outsiders!)
      this.sendPartyMessageToMembers(
        res.data.party,
        SERVER_EVENT_TYPES.PARTY_CHAT_MESSAGE,
        res.data.message,
      );
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START)) {
        this.rejectClient(client, "RATE_LIMITED", "Khởi tạo Party Dungeon quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyDungeonStart(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated) {
        this.rejectClient(client, "PARTY_AUTH_REQUIRED", "Cần đăng nhập hợp lệ.");
        return;
      }
      const party = this.partyManager.getPartyForCharacter(actor.characterId);
      if (!party) {
        this.rejectClient(client, "NOT_IN_PARTY", "Bạn cần thuộc một Party để mở Party Dungeon.");
        return;
      }
      if (party.state.leaderId !== actor.characterId) {
        this.rejectClient(client, "NOT_PARTY_LEADER", "Chỉ Trưởng nhóm mới được mở Party Dungeon.");
        return;
      }
      const memberIds = this.partyManager.getMemberCharacterIds(party.partyId);
      const res = this.simulation.handlePartyDungeonStart(
        client.sessionId,
        parsed.data.dungeonId,
        party.partyId,
        memberIds,
      );
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      this.partyManager.setPartyDungeonState(
        party.partyId,
        res.instance.instanceId,
        res.instance.dungeonId,
        res.instance.joinLocked,
      );
      this.syncWorldStateToSchema();
      this.syncPartyStatesFromSimulation();
      this.sendPartyStateToMembers(party);
      this.sendPartyNotificationToMembers(party, {
        kind: "SUCCESS",
        message: `${actor.name} đã mở Party Dungeon! Các thành viên hãy nhấn tham gia trước khi giao tranh.`,
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN)) {
        this.rejectClient(client, "RATE_LIMITED", "Vào Party Dungeon quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyDungeonJoin(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const party = actor?.characterId
        ? this.partyManager.getPartyForCharacter(actor.characterId)
        : undefined;
      const res = this.simulation.handlePartyDungeonJoin(
        client.sessionId,
        parsed.data.instanceId,
        party?.partyId ?? null,
      );
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      this.syncWorldStateToSchema();
      this.syncPartyStatesFromSimulation();
      if (party) {
        this.sendPartyStateToMembers(party);
        this.sendPartyNotificationToMembers(party, {
          kind: "INFO",
          message: `${actor?.name ?? "Thành viên"} đã vào Party Dungeon!`,
          timestamp: Date.now(),
        });
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PING, (client, payload: { clientTime?: number }) => {
      client.send(SERVER_EVENT_TYPES.PONG, {
        clientTime: typeof payload?.clientTime === "number" ? payload.clientTime : Date.now(),
        serverTime: Date.now(),
      });
    });

    // Explicitly reject any unknown/forged exploit message types (e.g. "enemy_death", "grant_exp", "dungeon_clear", "quest_complete", "set_position")
    this.onMessage("*", (client, type) => {
      this.messagesReceived += 1;
      this.rejectClient(
        client,
        "FORBIDDEN_MESSAGE_TYPE",
        `Message "${String(type)}" không tồn tại hoặc bị cấm đối với client.`,
      );
    });
  }

  private rejectClient(client: Client, code: string, message: string, seq?: number): void {
    this.messagesRejected += 1;
    const payload: ServerRejectEventDTO = {
      code,
      message,
      seq,
      timestamp: Date.now(),
    };
    client.send(SERVER_EVENT_TYPES.SERVER_REJECT, payload);
  }

  private handleGameplayEvent(ev: GameplayEvent): void {
    switch (ev.type) {
      case "COMBAT_HIT":
        this.broadcastToInstance(ev.dungeonInstanceId, SERVER_EVENT_TYPES.COMBAT_HIT, ev.payload);
        break;

      case "SKILL_CAST":
        this.broadcastToInstance(ev.dungeonInstanceId, SERVER_EVENT_TYPES.SKILL_CAST, ev.payload);
        break;

      case "BOSS_TELEGRAPH":
        this.broadcastToInstance(ev.dungeonInstanceId, SERVER_EVENT_TYPES.BOSS_TELEGRAPH, ev.payload);
        break;

      case "ENEMY_KILLED": {
        this.broadcastToInstance(ev.dungeonInstanceId, SERVER_EVENT_TYPES.ENEMY_DIED, {
          eventId: ev.eventId,
          enemyId: ev.enemyId,
          enemyPreset: ev.enemyPreset,
          enemyName: ev.enemyName,
          killerSessionId: ev.killerSessionId,
          expReward: ev.expReward,
          x: ev.x,
          z: ev.z,
          isBoss: ev.isBoss,
          timestamp: ev.timestamp,
        });
        if (ev.killerAuthenticated && ev.killerCharacterId) {
          const ctx = createRealtimeTrustedContext(
            ev.dungeonInstanceId ? "COLYSEUS_DUNGEON_ROOM" : "COLYSEUS_WORLD_ROOM",
            this.roomId,
            ev.eventId,
          );
          this.persistenceQueue.enqueue(ev.killerCharacterId, {
            eventId: ev.eventId,
            label: `ENEMY_KILLED(${ev.enemyPreset})`,
            execute: () =>
              this.sink.persistEnemyKill(ctx, {
                characterId: ev.killerCharacterId,
                enemyPreset: ev.enemyPreset,
                expReward: ev.expReward,
              }),
          });
        }
        break;
      }

      case "LOOT_SPAWNED":
        this.broadcastToInstance(ev.dungeonInstanceId, SERVER_EVENT_TYPES.LOOT_SPAWNED, ev);
        break;

      case "LOOT_CLAIMED": {
        this.broadcastToInstance(ev.dungeonInstanceId, SERVER_EVENT_TYPES.LOOT_CLAIMED, ev);
        if (ev.claimerAuthenticated && ev.claimerCharacterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.claimerCharacterId, {
            eventId: ev.eventId,
            label: `LOOT_CLAIMED(${ev.itemId}x${ev.quantity})`,
            execute: () =>
              this.sink.persistLootClaim(ctx, {
                characterId: ev.claimerCharacterId,
                itemId: ev.itemId,
                quantity: ev.quantity,
                dropId: ev.dropId,
              }),
          });
        }
        break;
      }

      case "NPC_INTERACT": {
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `NPC_INTERACT(${ev.npcId})`,
            execute: () =>
              this.sink.persistNpcInteract(ctx, {
                characterId: ev.characterId,
                npcId: ev.npcId,
              }),
          });
        }
        break;
      }

      case "DUNGEON_STARTED": {
        if (ev.instanceId.includes(":")) {
          this.sendToCharacter(ev.characterId, SERVER_EVENT_TYPES.DUNGEON_UPDATE, ev);
        } else {
          this.broadcastToInstance(ev.instanceId, SERVER_EVENT_TYPES.DUNGEON_UPDATE, ev);
        }
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `DUNGEON_STARTED(${ev.instanceId})`,
            execute: () =>
              this.sink.persistDungeonStart(ctx, {
                characterId: ev.characterId,
                instanceId: ev.instanceId,
                dungeonId: ev.dungeonId,
              }),
          });
        }
        break;
      }

      case "DUNGEON_WAVE_CLEARED": {
        if (ev.instanceId.includes(":")) {
          this.sendToCharacter(ev.characterId, SERVER_EVENT_TYPES.DUNGEON_UPDATE, ev);
        } else {
          this.broadcastToInstance(ev.instanceId, SERVER_EVENT_TYPES.DUNGEON_UPDATE, ev);
        }
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `DUNGEON_WAVE_CLEARED(${ev.instanceId}:w${ev.waveNumber})`,
            execute: () =>
              this.sink.persistDungeonWaveCleared(ctx, {
                characterId: ev.characterId,
                instanceId: ev.instanceId,
                waveNumber: ev.waveNumber,
              }),
          });
        }
        break;
      }

      case "DUNGEON_COMPLETED": {
        if (ev.instanceId.includes(":")) {
          this.sendToCharacter(ev.characterId, SERVER_EVENT_TYPES.DUNGEON_UPDATE, ev);
        } else {
          this.broadcastToInstance(ev.instanceId, SERVER_EVENT_TYPES.DUNGEON_UPDATE, ev);
        }
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `DUNGEON_COMPLETED(${ev.instanceId})`,
            execute: () =>
              this.sink.persistDungeonCompleted(ctx, {
                characterId: ev.characterId,
                instanceId: ev.instanceId,
                dungeonId: ev.dungeonId,
                completionTimeSeconds: ev.completionTimeSeconds,
              }),
          });
        }
        break;
      }

      case "DUNGEON_EXITED": {
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `DUNGEON_EXITED(${ev.instanceId})`,
            execute: () =>
              this.sink.persistDungeonExited(ctx, {
                characterId: ev.characterId,
                instanceId: ev.instanceId,
              }),
          });
        }
        break;
      }

      case "PLAYER_CHECKPOINT": {
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: "PLAYER_CHECKPOINT",
            execute: () =>
              this.sink.persistCheckpoint(ctx, {
                characterId: ev.characterId,
                mapId: ev.mapId,
                zoneId: ev.zoneId,
                x: ev.x,
                y: ev.y,
                z: ev.z,
                rotY: ev.rotY,
                currentHp: ev.currentHp,
                currentMp: ev.currentMp,
              }),
          });
        }
        break;
      }

      case "PLAYER_DIED":
        this.broadcast(SERVER_EVENT_TYPES.PROGRESSION_SYNC, ev);
        break;
    }
  }

  private broadcastToInstance(dungeonInstanceId: string, type: string, payload: unknown): void {
    for (const client of this.clients) {
      const p = this.simulation.players.get(client.sessionId);
      if (p && p.dungeonInstanceId === dungeonInstanceId) {
        client.send(type, payload);
      }
    }
  }

  private findSimPlayerByCharacterId(characterId: string) {
    const sid = this.characterToSession.get(characterId);
    return sid ? this.simulation.players.get(sid) : undefined;
  }

  private sendToCharacter(characterId: string, type: string, payload: unknown): void {
    const sid = this.characterToSession.get(characterId);
    if (!sid) return;
    const client = this.clients.find((c) => c.sessionId === sid);
    client?.send(type, payload);
  }

  private sendPartyMessageToMembers(party: InternalParty, type: string, payload: unknown): void {
    party.state.members.forEach((m) => {
      this.sendToCharacter(m.memberId, type, payload);
    });
  }

  private sendPartyStateToMembers(party: InternalParty): void {
    const snapshot = serializePartyState(party.state);
    this.sendPartyMessageToMembers(party, SERVER_EVENT_TYPES.PARTY_STATE, snapshot);
  }

  private sendPartyNotificationToMembers(
    party: InternalParty,
    notification: { readonly kind: "INFO" | "SUCCESS" | "WARN"; readonly message: string; readonly timestamp: number },
  ): void {
    this.sendPartyMessageToMembers(party, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, notification);
  }

  private syncPartyStatesFromSimulation(): void {
    if (this.partyManager.getPartyCount() === 0) return;

    const byCharId = new Map<string, ReturnType<typeof this.simulation.players.get> & object>();
    for (const p of this.simulation.players.values()) {
      if (p.authenticated && p.characterId) {
        byCharId.set(p.characterId, p);
      }
    }

    // Also sync Party Dungeon joinLocked / closed state
    for (const inst of this.simulation.dungeonSim.getInstances()) {
      if (inst.partyId) {
        const updated = this.partyManager.setPartyDungeonState(
          inst.partyId,
          inst.instanceId,
          inst.dungeonId,
          inst.joinLocked,
        );
        if (updated) this.sendPartyStateToMembers(updated);
      }
    }

    const dirtyParties = this.partyManager.syncFromSimulation(byCharId);
    for (const party of dirtyParties) {
      this.sendPartyStateToMembers(party);
    }
  }

  private processPartyMaintenanceTick(): void {
    const tickEvents = this.partyManager.tick(Date.now());
    for (const expired of tickEvents.expiredInvitations) {
      this.sendToCharacter(expired.targetCharacterId, SERVER_EVENT_TYPES.PARTY_INVITATION_RESOLVED, {
        invitationId: expired.invitationId,
        status: "EXPIRED",
        reason: "Lời mời Party đã hết hạn.",
      });
      this.sendToCharacter(expired.inviterCharacterId, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
        kind: "INFO",
        message: `Lời mời gửi tới ${expired.targetName} đã hết hạn.`,
        timestamp: Date.now(),
      });
    }
    for (const tr of tickEvents.leaderTransfers) {
      this.sendPartyNotificationToMembers(tr.party, {
        kind: "INFO",
        message: `Trưởng nhóm ngắt kết nối quá hạn. ${tr.newLeaderName} đã trở thành Trưởng nhóm mới.`,
        timestamp: Date.now(),
      });
    }
    for (const party of tickEvents.updatedParties) {
      this.sendPartyStateToMembers(party);
    }
    for (const dis of tickEvents.disbandedParties) {
      for (const charId of dis.formerMemberIds) {
        this.sendToCharacter(charId, SERVER_EVENT_TYPES.PARTY_STATE, null);
      }
    }
  }

  private syncWorldStateToSchema(): void {
    this.state.serverTick = this.simClock.getTickCount();
    this.state.serverTime = Date.now();

    // 1. Sync players (delta-friendly: only mutate fields that changed)
    for (const [sid, p] of this.simulation.players.entries()) {
      let sp = this.state.players.get(sid);
      if (!sp) {
        sp = new PlayerState();
        sp.id = sid;
        sp.characterId = p.characterId;
        sp.name = p.name;
        sp.joinedAt = p.joinedAt;
        this.state.players.set(sid, sp);
      }
      const rx = round3(p.x);
      const ry = round3(p.y);
      const rz = round3(p.z);
      const rvx = round2(p.vx);
      const rvy = round2(p.vy);
      const rvz = round2(p.vz);
      const rrot = round3(p.rotY);
      const rmp = Math.floor(p.mp);
      const rbuff = round2(p.battleFocusRemaining);

      if (sp.mapId !== p.mapId) sp.mapId = p.mapId;
      if (sp.zoneId !== p.zoneId) sp.zoneId = p.zoneId;
      if (sp.dungeonInstanceId !== p.dungeonInstanceId) sp.dungeonInstanceId = p.dungeonInstanceId;
      if (sp.x !== rx) sp.x = rx;
      if (sp.y !== ry) sp.y = ry;
      if (sp.z !== rz) sp.z = rz;
      if (sp.vx !== rvx) sp.vx = rvx;
      if (sp.vy !== rvy) sp.vy = rvy;
      if (sp.vz !== rvz) sp.vz = rvz;
      if (sp.rotY !== rrot) sp.rotY = rrot;
      if (sp.grounded !== p.grounded) sp.grounded = p.grounded;
      if (sp.animState !== p.animState) sp.animState = p.animState;
      if (sp.hp !== Math.round(p.hp)) sp.hp = Math.round(p.hp);
      if (sp.maxHp !== p.finalStats.maxHp) sp.maxHp = p.finalStats.maxHp;
      if (sp.mp !== rmp) sp.mp = rmp;
      if (sp.maxMp !== p.finalStats.maxMp) sp.maxMp = p.finalStats.maxMp;
      if (sp.level !== p.level) sp.level = p.level;
      if (sp.exp !== p.exp) sp.exp = p.exp;
      if (sp.attributePoints !== p.attributePoints) sp.attributePoints = p.attributePoints;
      if (sp.gold !== p.gold) sp.gold = p.gold;
      if (sp.isDead !== p.isDead) sp.isDead = p.isDead;
      if (sp.battleFocusRemaining !== rbuff) sp.battleFocusRemaining = rbuff;
      if (sp.lastProcessedSeq !== p.lastProcessedSeq) sp.lastProcessedSeq = p.lastProcessedSeq;
    }
    for (const sid of this.state.players.keys()) {
      if (!this.simulation.players.has(sid)) {
        this.state.players.delete(sid);
      }
    }

    // 2. Sync enemies
    for (const [eid, e] of this.simulation.enemies.entries()) {
      let se = this.state.enemies.get(eid);
      if (!se) {
        se = new EnemyState();
        se.id = eid;
        se.preset = e.spec.preset;
        se.name = e.spec.name;
        se.mapId = e.dungeonInstanceId ? "dungeon_aethelgard_ruins" : "floor_01_aethelgard";
        se.dungeonInstanceId = e.dungeonInstanceId;
        se.waveNumber = e.waveNumber;
        se.maxHp = e.maxHp;
        se.isBoss = Boolean(e.spec.isBoss);
        this.state.enemies.set(eid, se);
      }
      const rx = round3(e.x);
      const ry = round3(e.y);
      const rz = round3(e.z);
      const rrot = round3(e.rotY);
      if (se.x !== rx) se.x = rx;
      if (se.y !== ry) se.y = ry;
      if (se.z !== rz) se.z = rz;
      if (se.rotY !== rrot) se.rotY = rrot;
      if (se.hp !== Math.round(e.hp)) se.hp = Math.round(e.hp);
      if (se.aiState !== e.aiState) se.aiState = e.aiState;
      if (se.bossPhase !== e.bossPhase) se.bossPhase = e.bossPhase;
      if (se.activeSkillId !== e.activeSkillId) se.activeSkillId = e.activeSkillId;
    }
    for (const eid of this.state.enemies.keys()) {
      if (!this.simulation.enemies.has(eid)) {
        this.state.enemies.delete(eid);
      }
    }

    // 3. Sync ground loot drops
    for (const [did, d] of this.simulation.lootDrops.entries()) {
      if (!this.state.lootDrops.has(did)) {
        const sd = new LootDropState();
        sd.dropId = d.dropId;
        sd.itemId = d.itemId;
        sd.itemName = d.itemName;
        sd.quantity = d.quantity;
        sd.x = round3(d.x);
        sd.y = round3(d.y);
        sd.z = round3(d.z);
        sd.ownerCharacterId = d.ownerCharacterId;
        sd.dungeonInstanceId = d.dungeonInstanceId;
        sd.expiresAt = d.expiresAt;
        this.state.lootDrops.set(did, sd);
      }
    }
    for (const did of this.state.lootDrops.keys()) {
      if (!this.simulation.lootDrops.has(did)) {
        this.state.lootDrops.delete(did);
      }
    }

    // 4. Sync Dungeon instances
    const activeIds = new Set<string>();
    for (const inst of this.simulation.dungeonSim.getInstances()) {
      activeIds.add(inst.instanceId);
      let si = this.state.dungeons.get(inst.instanceId);
      if (!si) {
        si = new DungeonInstanceState();
        si.instanceId = inst.instanceId;
        si.dungeonId = inst.dungeonId;
        si.ownerCharacterId = inst.ownerCharacterId;
        si.totalWaves = inst.totalWaves;
        this.state.dungeons.set(inst.instanceId, si);
      }
      const boss = this.simulation.enemies.get(`${inst.instanceId}_boss_ancient_ruin_guardian`);
      if (si.state !== inst.state) si.state = inst.state;
      if (si.currentWave !== inst.currentWave) si.currentWave = inst.currentWave;
      if (si.wavesCleared !== inst.wavesCleared) si.wavesCleared = inst.wavesCleared;
      if (si.gateSanctuaryOpen !== inst.gateSanctuaryOpen) si.gateSanctuaryOpen = inst.gateSanctuaryOpen;
      if (si.gateBossOpen !== inst.gateBossOpen) si.gateBossOpen = inst.gateBossOpen;
      if (si.bossHp !== (boss ? Math.round(boss.hp) : 0)) si.bossHp = boss ? Math.round(boss.hp) : 0;
      if (si.bossMaxHp !== (boss ? boss.maxHp : 600)) si.bossMaxHp = boss ? boss.maxHp : 600;
      if (si.bossPhase !== (boss ? boss.bossPhase : 1)) si.bossPhase = boss ? boss.bossPhase : 1;
      if (si.bossDefeated !== inst.bossDefeated) si.bossDefeated = inst.bossDefeated;
      if (si.rewardClaimed !== inst.rewardClaimed) si.rewardClaimed = inst.rewardClaimed;
    }
    for (const id of this.state.dungeons.keys()) {
      if (!activeIds.has(id)) {
        this.state.dungeons.delete(id);
      }
    }
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
