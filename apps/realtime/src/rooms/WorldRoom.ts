import crypto from "node:crypto";
import { matchMaker, Room, ServerError, type Client } from "colyseus";
import { prisma } from "@infinite-realm/database";
import {
  CLIENT_MESSAGE_TYPES,
  deriveAuthoritativeGameplayState,
  evaluateDungeonUnlockStatus,
  FLOOR_01_LABYRINTH_MAP_ID,
  FLOOR_01_LABYRINTH_OVERWORLD_PORTAL,
  formatPartyDungeonRoomRedirectError,
  getZoneDefinition,
  isOneTimeWorldInteractable,
  normalizeZoneKey,
  PLAYER_RECOVERY_CONFIG,
  REALTIME_ROOM_NAME,
  SERVER_EVENT_TYPES,
  TRANSITION_CONSTANTS,
  type CanonicalFloor1ZoneKey,
  type GameplayStateSyncReasonDTO,
  type PlayerLifeStateSyncReasonDTO,
  type PlayerResourceSyncReasonDTO,
  type QuestProgressSyncReasonDTO,
  type ServerCharacterProgressionSyncDTO,
  type ServerDungeonEntryResultDTO,
  type ServerFloorProgressionSyncDTO,
  type ServerGameplayStateSyncDTO,
  type ServerLabyrinthStateSyncDTO,
  type ServerMapTransferCompleteDTO,
  type ServerMapTransferFailedDTO,
  type ServerPlayerLifeStateSyncDTO,
  type ServerPlayerResourceSyncDTO,
  type ServerQuestProgressSyncDTO,
  type ServerRaidBossDefeatedDTO,
  type ServerRaidStateSyncDTO,
  type ServerRejectEventDTO,
  type WorldRoomOptions,
} from "@infinite-realm/shared";
import { REALTIME_ENV } from "../config/env.js";
import type { GameplayEvent } from "../events/GameplayEvent.js";
import { GameplayEventBus } from "../events/GameplayEventBus.js";
import {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
  PermanentPersistenceError,
  type QuestTxUpdateResult,
  type ReserveDungeonRunOutcome,
} from "../persistence/AuthoritativeGameplaySink.js";
import { AuthVerifier } from "../persistence/AuthVerifier.js";
import { PersistenceQueue } from "../persistence/PersistenceQueue.js";
import { type InternalParty, type PartyManager } from "../party/PartyManager.js";
import {
  DungeonInstanceState,
  EnemyState,
  LootDropState,
  PlayerState,
  WorldState,
} from "../schema/WorldState.js";
import { DungeonSimulation } from "../simulation/DungeonSimulation.js";
import { GameSimulation } from "../simulation/GameSimulation.js";
import { SimulationClock } from "../simulation/SimulationClock.js";
import { WorldInteractionSimulation } from "../simulation/WorldInteractionSimulation.js";
import { applySimExpGain } from "../config/WorldSimulationConfig.js";
import { InputValidator } from "../validation/InputValidator.js";
import { MessageRateLimiter } from "../validation/RateLimiter.js";
import { sharedMapInstanceManager } from "../world/MapInstanceManager.js";
import { sharedMapTransitionManager } from "../world/MapTransitionManager.js";
import { sharedNodeCoordinator } from "../world/RealtimeNodeCoordinator.js";
import { sharedGuildCoordinator } from "../guild/GuildRealtimeCoordinator.js";
import { sharedPartyDungeonRecoveryService } from "../dungeon/PartyDungeonRecoveryService.js";

export interface WorldRoomRuntimeMetrics {
  readonly roomId: string;
  readonly instanceKey: string;
  readonly zoneKey: string;
  readonly capacity: number;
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
  private worldInteractionSim!: WorldInteractionSimulation;
  private simClock!: SimulationClock;
  private validator!: InputValidator;
  private rateLimiter!: MessageRateLimiter;
  private authVerifier!: AuthVerifier;
  private sink!: AuthoritativeGameplaySink;
  private persistenceQueue!: PersistenceQueue;
  private partyManager!: PartyManager;
  private instanceKey: string = TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY;
  private zoneKey: CanonicalFloor1ZoneKey = "SANCTUARY_PLAZA";
  private isSharedOverworld = true;
  private unsubscribeEvents: (() => void) | null = null;
  private partyTickAccumulatorMs = 0;
  private leaseRenewAccumulatorMs = 0;
  private raidSyncAccumulatorMs = 0;
  private raidPersistAccumulatorMs = 0;
  private lastPersistedEnraged = false;
  private lastPersistedPhase = 1;

  private readonly characterToSession = new Map<string, string>();
  private readonly evictedTransferSessions = new Set<string>();
  private readonly discoveryHydrationInFlight = new Set<string>();
  private readonly dungeonEntryInFlight = new Set<string>();
  private readonly finalizedFloorRaidIds = new Set<string>();
  private readonly finalizingFloorRaidIds = new Set<string>();
  private floorProgressionReady = false;
  private floorProgressionLoadFailed = false;
  private floorProgressionInitPromise!: Promise<void>;
  private readonly pendingBossFinalizeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private messagesReceived = 0;
  private messagesRejected = 0;

  override onCreate(options: WorldRoomOptions): void {
    const requestedInstanceKey = options?.instanceKey?.trim();
    this.instanceKey = requestedInstanceKey || TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY;
    this.isSharedOverworld = this.instanceKey === TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY;
    this.zoneKey = normalizeZoneKey(options?.zoneKey ?? "") ?? this.inferZoneKeyFromInstanceKey(this.instanceKey);

    const instanceRec = sharedMapInstanceManager.registerRoomInstance({
      instanceKey: this.instanceKey,
      roomId: this.roomId,
      zoneKey: this.zoneKey,
      capacityOverride: options?.capacityOverride,
    });
    this.maxClients = instanceRec.capacity;

    const zoneDef = getZoneDefinition(this.zoneKey);
    const state = new WorldState();
    state.serverTick = 0;
    state.serverTime = Date.now();
    state.mapId = zoneDef?.mapId ?? "floor_01_aethelgard";
    state.instanceKey = this.instanceKey;
    state.zoneKey = this.isSharedOverworld ? "FLOOR_01_SHARED" : this.zoneKey;
    this.setState(state);

    void this.setMetadata({
      floorId: instanceRec.floorId,
      mapId: instanceRec.mapId,
      zoneKey: this.zoneKey,
      legacyZoneId: instanceRec.legacyZoneId,
      instanceKey: this.instanceKey,
      capacity: instanceRec.capacity,
      instancePolicy: instanceRec.instancePolicy,
    });

    this.autoDispose = true;
    this.patchRate = Math.round(1000 / REALTIME_ENV.TICK_HZ);

    this.eventBus = new GameplayEventBus();
    this.simulation = new GameSimulation(this.eventBus, {
      instanceKey: this.instanceKey,
      zoneKey: this.isSharedOverworld ? null : this.zoneKey,
    });
    this.worldInteractionSim = new WorldInteractionSimulation(state.mapId, instanceRec.floorId);
    this.simClock = new SimulationClock(REALTIME_ENV.TICK_HZ);
    this.validator = new InputValidator();
    this.rateLimiter = new MessageRateLimiter();
    this.authVerifier = new AuthVerifier();
    this.sink = new AuthoritativeGameplaySink();
    this.persistenceQueue = new PersistenceQueue();

    // Task 020-E-HF4 + HF6: Fail-closed startup hydration of Floor 1 progression & Raid State from PostgreSQL
    this.floorProgressionInitPromise = Promise.all([
      this.sink.loadFloorProgression("floor_01"),
      this.sink.loadFloorBossRaidState(this.simulation.defaultFloorRaidId),
    ])
      .then(([fp, raidRow]) => {
        if (fp.cleared) {
          this.simulation.floorBossRaid.markRaidClearedFromPersistence(
            this.simulation.defaultFloorRaidId,
          );
          this.finalizedFloorRaidIds.add(this.simulation.defaultFloorRaidId);
        } else if (raidRow) {
          this.simulation.floorBossRaid.restoreRaidStateFromPersistence(
            this.simulation.defaultFloorRaidId,
            {
              status: raidRow.status as "LOBBY" | "ACTIVE" | "DEFEATED" | "FAILED",
              bossHp: raidRow.bossHp,
              bossMaxHp: raidRow.bossMaxHp,
              bossPhase: (raidRow.bossPhase === 2 ? 2 : raidRow.bossPhase === 3 ? 3 : 1) as 1 | 2 | 3,
              enrageTriggered: raidRow.enrageTriggered,
              rosterLocked: raidRow.rosterLocked,
              lockedParticipantIds: raidRow.lockedParticipantIds,
              bossX: raidRow.bossX,
              bossZ: raidRow.bossZ,
              aiState: raidRow.aiState as "IDLE" | "CHASE" | "COMBAT" | "ENRAGE_TRANSITION",
            },
          );
          this.lastPersistedEnraged = raidRow.enrageTriggered;
          this.lastPersistedPhase = raidRow.bossPhase;
        }
        this.floorProgressionReady = true;
      })
      .catch((err) => {
        this.floorProgressionLoadFailed = true;
        console.error("[realtime] Fail-closed: failed to hydrate floor_01 progression on startup:", err);
      });
    // Shared node-level PartyManager preserves Party across all Zone Rooms without Redis!
    this.partyManager = sharedNodeCoordinator.partyManager;

    // Task 020-C-HF2: Idempotently attach any PostgreSQL-validated recovered ACTIVE Party Dungeon sessions
    sharedPartyDungeonRecoveryService.attachRecoveredSessionsToRoom(
      this.instanceKey,
      this.simulation.dungeonSim,
      this.simulation.enemies,
    );

    sharedNodeCoordinator.registerRoom({
      roomId: this.roomId,
      instanceKey: this.instanceKey,
      sendToSession: (sessionId, type, payload) => {
        const c = this.clients.find((cl) => cl.sessionId === sessionId);
        c?.send(type, payload);
      },
      evictCharacterSession: (characterId, expectedSessionId, reason) => {
        const curSid = this.characterToSession.get(characterId);
        if (curSid !== expectedSessionId) return;
        this.characterToSession.delete(characterId);
        if (reason === "TRANSFERRED_TO_NEW_ROOM") {
          this.evictedTransferSessions.add(expectedSessionId);
        }
        const oldClient = this.clients.find((cl) => cl.sessionId === expectedSessionId);
        const releasedNode = this.worldInteractionSim.removeSession(expectedSessionId);
        if (releasedNode) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: [releasedNode] });
        }
        this.simulation.removePlayer(expectedSessionId, {
          preserveDungeonRun: reason === "SESSION_REPLACED",
        });
        this.rateLimiter.clearSession(expectedSessionId);
        this.state.players.delete(expectedSessionId);
        sharedMapInstanceManager.removeActiveCharacter(this.instanceKey, characterId);
        oldClient?.leave(reason === "TRANSFERRED_TO_NEW_ROOM" ? 4004 : 4001, reason);
      },
      getSimPlayerByCharacterId: (characterId) => {
        const sid = this.characterToSession.get(characterId);
        return sid ? this.simulation.players.get(sid) : undefined;
      },
      getAllAuthenticatedPlayers: () => this.simulation.players.values(),
    });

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
      this.leaseRenewAccumulatorMs += deltaMs;
      this.raidSyncAccumulatorMs += deltaMs;
      this.raidPersistAccumulatorMs += deltaMs;
      if (this.raidSyncAccumulatorMs >= 200) {
        this.raidSyncAccumulatorMs = 0;
        this.broadcastLabyrinthRaidState();
      }
      if (this.raidPersistAccumulatorMs >= 2000) {
        this.raidPersistAccumulatorMs = 0;
        this.persistActiveRaidStateIfNeeded(false);
      }
      if (this.leaseRenewAccumulatorMs >= PLAYER_RECOVERY_CONFIG.ONLINE_LEASE_RENEW_MS) {
        this.leaseRenewAccumulatorMs = 0;
        const activeCharIds: string[] = [];
        for (const p of this.simulation.players.values()) {
          if (p.authenticated && p.characterId && !p.disconnected) {
            activeCharIds.push(p.characterId);
          }
        }
        if (activeCharIds.length > 0) {
          void this.sink.renewOnlineLeases(activeCharIds, this.roomId).catch(() => {});
        }
      }
      if (this.partyTickAccumulatorMs >= 500) {
        this.partyTickAccumulatorMs = 0;
        this.processPartyMaintenanceTick();
        const changedNodes = this.worldInteractionSim.tick(Date.now(), (sessionId) => {
          const p = this.simulation.players.get(sessionId);
          if (!p) return null;
          return {
            x: p.x,
            z: p.z,
            alive: !p.isDead,
            inDungeon: Boolean(p.dungeonInstanceId),
          };
        });
        if (changedNodes.length > 0) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: changedNodes });
        }
      }
    }, Math.round(1000 / REALTIME_ENV.TICK_HZ));

    activeRooms.add(this);
    console.log(
      `[realtime] Authoritative WorldRoom ${this.roomId} created (instance=${this.instanceKey}, zone=${this.zoneKey}, cap=${this.maxClients}, ${REALTIME_ENV.TICK_HZ} Hz)`,
    );
  }

  override async onJoin(client: Client, options?: WorldRoomOptions): Promise<void> {
    await this.floorProgressionInitPromise;
    if (this.floorProgressionLoadFailed || !this.floorProgressionReady) {
      throw new ServerError(503, "FLOOR_PROGRESSION_UNAVAILABLE");
    }
    if (
      this.zoneKey === "AETHELGARD_ANCIENT_RUINS" ||
      this.instanceKey.toLowerCase().includes("ancient_ruins")
    ) {
      throw new Error(
        "DUNGEON_DIRECT_ROOM_FORBIDDEN: Không thể tham gia trực tiếp phòng Dungeon. Vui lòng đi qua luồng DUNGEON_ENTER.",
      );
    }

    const hasAuthAttempt = Boolean(options?.token || options?.characterId);

    if (hasAuthAttempt) {
      // Strict JWT + active PlayerSession + Character ownership verification
      const verified = await this.authVerifier.verifyCharacterJoin(
        options?.token ?? "",
        options?.characterId ?? "",
      );

      // Task 020-C-HF3: Server-Authoritative Party Dungeon WorldRoom Affinity Check!
      // Executed BEFORE transfer/capacity checks, BEFORE bindCharacterSession (never evicts a valid
      // socket on the right shard!), BEFORE addAuthenticatedPlayer, and BEFORE any DB mutations.
      let preCheckedPartyDungeonRecovery: "MATCHED" | "INVALID_OR_FAILED" | null = null;
      if (
        !options?.transferId &&
        verified.activeDungeonRun &&
        (Boolean(verified.activeDungeonRun.partySessionId) ||
          verified.activeDungeonRun.instanceId.includes(":"))
      ) {
        const affinity = await sharedPartyDungeonRecoveryService.inspectParticipantRoomAffinity({
          characterId: verified.character.id,
          activeRunId: verified.activeDungeonRun.id,
          activeRunInstanceId: verified.activeDungeonRun.instanceId,
          partySessionId: verified.activeDungeonRun.partySessionId,
          roomInstanceKey: this.instanceKey,
        });
        if (affinity.status === "WRONG_WORLD_ROOM") {
          throw new ServerError(
            409,
            formatPartyDungeonRoomRedirectError(
              affinity.targetRoomInstanceKey,
              affinity.simulationInstanceId,
            ),
          );
        }
        preCheckedPartyDungeonRecovery = affinity.status;
      }

      // Step 6 of Safe Room Transfer: if joining via transferId, validate & consume atomically!
      let transferOverride:
        | {
            readonly mapId: string;
            readonly legacyZoneId: string;
            readonly x: number;
            readonly y: number;
            readonly z: number;
            readonly rotY: number;
            readonly hp: number;
            readonly mp: number;
            readonly level: number;
            readonly exp: number;
            readonly attributePoints: number;
            readonly gold: number;
            readonly isDead: boolean;
            readonly battleFocusRemaining: number;
          }
        | undefined;
      let consumedTransfer: ReturnType<typeof sharedMapTransitionManager.getTicket> | undefined;

      if (options?.transferId) {
        const consumed = sharedMapTransitionManager.consumeTransferTicket(
          options.transferId,
          verified.character.id,
          this.instanceKey,
        );
        if (!consumed.ok) {
          throw new Error(`${consumed.code}: ${consumed.message}`);
        }
        consumedTransfer = consumed.data;
        const ps = consumedTransfer.preparedState;
        const sp = consumedTransfer.destinationSpawnPoint;
        transferOverride = {
          mapId: consumedTransfer.destinationMapId,
          legacyZoneId: consumedTransfer.destinationLegacyZoneId,
          x: sp.position.x,
          y: sp.position.y,
          z: sp.position.z,
          rotY: sp.rotationY,
          hp: ps.hp,
          mp: ps.mp,
          level: ps.level,
          exp: ps.exp,
          attributePoints: ps.attributePoints,
          gold: ps.gold,
          isDead: ps.isDead,
          battleFocusRemaining: ps.battleFocusRemaining,
        };
      } else if (preCheckedPartyDungeonRecovery !== "MATCHED") {
        // Direct join: verify instance capacity if sharded (always permit verified Party Dungeon recovery on target shard)
        const inst = sharedMapInstanceManager.getInstance(this.instanceKey);
        if (
          inst &&
          !inst.activeCharacterIds.has(verified.character.id) &&
          inst.activeCharacterIds.size + inst.reservations.size >= inst.capacity
        ) {
          throw new Error(`INSTANCE_CAPACITY_FULL: Instance ${this.instanceKey} đã đầy (${inst.capacity}).`);
        }
      }

      // Enforce global single-session invariant across ALL rooms (evicts old room/session cleanly!)
      sharedNodeCoordinator.bindCharacterSession({
        characterId: verified.character.id,
        roomId: this.roomId,
        instanceKey: this.instanceKey,
        sessionId: client.sessionId,
        mapId: transferOverride?.mapId ?? this.state.mapId,
        zoneId: transferOverride?.legacyZoneId ?? verified.character.zoneId,
        updatedAt: Date.now(),
      });

      const simPlayer = this.simulation.addAuthenticatedPlayer(
        client.sessionId,
        verified.character,
        transferOverride,
      );
      this.characterToSession.set(verified.character.id, client.sessionId);
      sharedMapInstanceManager.commitCharacterEntry(
        this.instanceKey,
        verified.character.id,
        options?.transferId,
      );

      // Persist authoritative post-transfer checkpoint immediately into PostgreSQL via PersistenceQueue
      if (consumedTransfer) {
        const ctx = createRealtimeTrustedContext(
          "COLYSEUS_WORLD_ROOM",
          this.roomId,
          `trf_ckpt_${consumedTransfer.transferId}`,
        );
        this.persistenceQueue.enqueue(simPlayer.characterId, {
          eventId: ctx.eventId,
          label: `TRANSFER_CHECKPOINT(${this.instanceKey})`,
          execute: () =>
            this.sink.persistCheckpoint(ctx, {
              characterId: simPlayer.characterId,
              mapId: simPlayer.mapId,
              zoneId: simPlayer.zoneId,
              x: simPlayer.x,
              y: simPlayer.y,
              z: simPlayer.z,
              rotY: simPlayer.rotY,
              currentHp: Math.round(simPlayer.hp),
              currentMp: Math.floor(simPlayer.mp),
            }),
        });
      } else if (verified.activeDungeonRun) {
        const isPartyDungeonRun =
          Boolean(verified.activeDungeonRun.partySessionId) ||
          verified.activeDungeonRun.instanceId.includes(":");

        if (isPartyDungeonRun) {
          if (preCheckedPartyDungeonRecovery === "INVALID_OR_FAILED") {
            // Already atomically failed in pre-bind check; spawn safely in Overworld
          } else {
            // Task 020-C-HF2 / HF3: Authoritative Persistent Party Dungeon Recovery with room-affinity defense-in-depth!
            const resolved = await sharedPartyDungeonRecoveryService.resolveParticipantReconnect({
              characterId: verified.character.id,
              activeRunId: verified.activeDungeonRun.id,
              activeRunInstanceId: verified.activeDungeonRun.instanceId,
              partySessionId: verified.activeDungeonRun.partySessionId,
              roomInstanceKey: this.instanceKey,
              dungeonSim: this.simulation.dungeonSim,
              enemies: this.simulation.enemies,
              partyManager: this.partyManager,
            });
            // Guard against client disconnecting while PostgreSQL recovery awaited
            const liveSimPlayer = this.simulation.players.get(client.sessionId);
            if (resolved.ok && liveSimPlayer && liveSimPlayer.characterId === verified.character.id) {
              const attached = this.simulation.handleRecoveredPartyParticipantAttach(
                client.sessionId,
                resolved.instance.instanceId,
                resolved.dbInstanceId,
              );
              if (attached.ok) {
                this.partyManager.setPartyDungeonState(
                  resolved.session.partyId,
                  attached.instance.instanceId,
                  attached.instance.dungeonId,
                  attached.instance.joinLocked,
                );
                if (attached.instance.bossDefeated && attached.instance.state === "ACTIVE") {
                  this.scheduleRecoveredBossFinalization(
                    attached.instance.instanceId,
                    resolved.session.joinedParticipants.length,
                  );
                }
              }
            }
          }
        } else {
          // Task 020-C: Verify Dungeon Unlock strictly from PostgreSQL BEFORE recovering Solo active dungeon run!
          const unlockCheck = evaluateDungeonUnlockStatus(
            verified.activeDungeonRun.dungeonId,
            verified.character.quests,
          );
          if (unlockCheck.unlocked) {
            const entered = this.simulation.handleDungeonEnter(
              client.sessionId,
              verified.activeDungeonRun.dungeonId,
              {
                instanceId: verified.activeDungeonRun.instanceId,
                wavesCleared: verified.activeDungeonRun.wavesCleared,
                bossDefeated: verified.activeDungeonRun.bossDefeated,
              },
            );
            if (
              entered.ok &&
              entered.instance.bossDefeated &&
              entered.instance.state === "ACTIVE"
            ) {
              this.scheduleRecoveredBossFinalization(entered.instance.instanceId, 1);
            }
          } else {
            // Unauthorized / tampered active dungeon run -> fail safely in PG and spawn in Overworld
            void this.sink
              .failUnauthorizedActiveDungeonRun(
                verified.character.id,
                verified.activeDungeonRun.instanceId,
              )
              .catch(() => {});
          }
        }
      }

      this.syncWorldStateToSchema();

      // Step 8: Confirm transfer completion to client
      if (consumedTransfer) {
        const completeDto: ServerMapTransferCompleteDTO = {
          transferId: consumedTransfer.transferId,
          instanceKey: this.instanceKey,
          mapId: simPlayer.mapId,
          zoneKey: consumedTransfer.destinationZoneKey,
          legacyZoneId: simPlayer.zoneId,
          spawnPointId: consumedTransfer.destinationSpawnPoint.id,
          position: { x: simPlayer.x, y: simPlayer.y, z: simPlayer.z },
          rotationY: simPlayer.rotY,
          timestamp: Date.now(),
        };
        client.send(SERVER_EVENT_TYPES.MAP_TRANSFER_COMPLETE, completeDto);
      }

      // Task 016 & 017: Automatically rebind player into their active Party across ANY room/zone!
      const reconnectedParty = this.partyManager.onPlayerConnected(simPlayer);
      if (reconnectedParty) {
        this.sendPartyStateToMembers(reconnectedParty);
        if (!consumedTransfer) {
          this.sendPartyNotificationToMembers(reconnectedParty, {
            kind: "INFO",
            message: `${simPlayer.name} đã kết nối lại vào Party.`,
            timestamp: Date.now(),
          });
        }
      } else {
        client.send(SERVER_EVENT_TYPES.PARTY_STATE, null);
      }

      // Task 018: Load persistent Guild membership from PostgreSQL & sync cross-room online presence
      void sharedGuildCoordinator.onPlayerJoined(simPlayer).catch((err) => {
        console.warn("[realtime] Guild presence load failed:", err instanceof Error ? err.message : String(err));
      });

      // Task 020-D-PRE-HF1: Acquire authoritative PostgreSQL online lease before acknowledging join
      await this.sink.acquireOnlineLease(simPlayer.characterId, this.roomId);

      // Task 019-I / 019-I-HF: Mark discovery pending and hydrate strictly from PostgreSQL with bounded retry
      this.worldInteractionSim.markCharacterHydrationPending(simPlayer.characterId);
      void this.hydratePlayerDiscoveriesWithRetry(client, simPlayer.characterId, 3);

      // Task 020-B: Hydrate authoritative Quest state strictly from PostgreSQL on join/reconnect (point-to-point only)
      void this.syncCharacterQuestStateFromDb(simPlayer.characterId, "RECONNECT_HYDRATE");

      // Task 020-D-PRE: Send initial private life-state, resource & progression sync (point-to-point only)
      const joinNow = Date.now();
      const respawnZoneName =
        getZoneDefinition(PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY)?.name ?? "Sanctuary Plaza";
      const countdownRem =
        simPlayer.isDead && simPlayer.respawnAt !== null
          ? Math.max(0, Number(((simPlayer.respawnAt - joinNow) / 1000).toFixed(1)))
          : 0;
      const wasReconnectRespawned =
        !simPlayer.isDead &&
        (verified.character.baseStats.currentHp <= 0 || Boolean(verified.character.baseStats.diedAt));
      const initialLifeReason: PlayerLifeStateSyncReasonDTO = simPlayer.isDead
        ? "RECONNECT_DEAD"
        : wasReconnectRespawned
          ? "RECONNECT_RESPAWNED"
          : "INITIAL_JOIN";
      client.send(SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC, {
        characterId: simPlayer.characterId,
        lifeState: simPlayer.isDead ? "DEAD" : "ALIVE",
        isDead: simPlayer.isDead,
        diedAt: simPlayer.diedAt,
        respawnAt: simPlayer.respawnAt,
        countdownSecondsRemaining: countdownRem,
        respawnZoneKey: PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY,
        respawnZoneName,
        position: { x: simPlayer.x, y: simPlayer.y, z: simPlayer.z, rotationY: simPlayer.rotY },
        hp: Math.round(simPlayer.hp),
        maxHp: simPlayer.finalStats.maxHp,
        mp: Math.floor(simPlayer.mp),
        maxMp: simPlayer.finalStats.maxMp,
        reason: initialLifeReason,
        timestamp: joinNow,
      } satisfies ServerPlayerLifeStateSyncDTO);

      client.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
        characterId: simPlayer.characterId,
        hp: Math.round(simPlayer.hp),
        maxHp: simPlayer.finalStats.maxHp,
        mp: Math.floor(simPlayer.mp),
        maxMp: simPlayer.finalStats.maxMp,
        isDead: simPlayer.isDead,
        isRegeneratingHp: simPlayer.isRegeneratingHp,
        inCombat: false,
        oocSecondsRemaining: 0,
        regenRatePerSecond: Number(
          (simPlayer.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
        ),
        reason: "INITIAL_JOIN",
        timestamp: joinNow,
      } satisfies ServerPlayerResourceSyncDTO);

      client.send(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, {
        characterId: simPlayer.characterId,
        baseStats: {
          ...simPlayer.baseStats,
          currentHp: Math.round(simPlayer.hp),
          currentMp: Math.floor(simPlayer.mp),
          diedAt: simPlayer.diedAt ? new Date(simPlayer.diedAt).toISOString() : null,
        },
        finalStats: simPlayer.finalStats,
        progression: {
          level: simPlayer.level,
          exp: simPlayer.exp,
          expRequired: verified.character.progression.expRequired,
          attributePoints: simPlayer.attributePoints,
          totalKills: verified.character.progression.totalKills,
          unlockedSkillIds: verified.character.progression.unlockedSkillIds,
        },
        inventory: verified.character.inventory,
        equipment: verified.character.equipment,
        gold: simPlayer.gold,
        reason: "INITIAL_JOIN",
        timestamp: joinNow,
      } satisfies ServerCharacterProgressionSyncDTO);

      void this.sink
        .loadFloorProgression("floor_01")
        .then((fp) => {
          if (client.state !== 1) return;
          client.send(SERVER_EVENT_TYPES.FLOOR_PROGRESSION_SYNC, fp);
        })
        .catch(() => {});

      console.log(
        `[realtime] Authenticated player joined: ${simPlayer.name} (char=${simPlayer.characterId.slice(0, 8)}, instance=${this.instanceKey}, transfer=${Boolean(consumedTransfer)})`,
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
    const consented = code === 4000 || code === 1000 || code === 4004;
    const wasEvictedForTransfer = this.evictedTransferSessions.delete(client.sessionId);
    const player = this.simulation.players.get(client.sessionId);
    if (!player) {
      this.state.players.delete(client.sessionId);
      return;
    }
    // If this session was already replaced by a newer login or transferred to another room, clean up silently
    const globalPres = player.characterId
      ? sharedNodeCoordinator.getCharacterPresence(player.characterId)
      : undefined;
    const wasReplaced =
      wasEvictedForTransfer ||
      (Boolean(player.characterId) &&
        (this.characterToSession.get(player.characterId) !== client.sessionId ||
          (globalPres !== undefined && globalPres.sessionId !== client.sessionId)));

    // If disconnecting unexpectedly while an in-flight transfer is RESERVED/READY -> rollback cleanly!
    if (!wasReplaced && player.authenticated && player.characterId) {
      const activeTransfer = sharedMapTransitionManager.getActiveTransferForCharacter(player.characterId);
      if (activeTransfer && activeTransfer.sourceRoomId === this.roomId) {
        sharedMapTransitionManager.rollbackTransfer(
          activeTransfer.transferId,
          "CLIENT_DISCONNECTED_DURING_TRANSFER",
        );
      }
    }

    // Save checkpoint immediately on disconnect (skip if already transferred to destination room!)
    const releasedNode = this.worldInteractionSim.removeSession(client.sessionId);
    if (releasedNode) {
      this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: [releasedNode] });
    }
    player.pendingInput = null;
    player.vx = 0;
    player.vz = 0;
    let checkpointPromise: Promise<void> | null = null;
    if (!wasReplaced && player.authenticated && !player.dungeonInstanceId) {
      const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId);
      checkpointPromise = this.persistenceQueue.enqueueAndWait(player.characterId, {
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
    if (player.characterId) {
      sharedNodeCoordinator.unbindCharacterSession(player.characterId, client.sessionId);
      sharedMapInstanceManager.removeActiveCharacter(this.instanceKey, player.characterId);
      if (!wasReplaced && player.authenticated) {
        let checkpointOk = true;
        if (checkpointPromise) {
          try {
            await checkpointPromise;
          } catch (err) {
            checkpointOk = false;
            console.warn(
              `[realtime] Disconnect checkpoint failed for char=${player.characterId.slice(0, 8)}; retaining online lease:`,
              err instanceof Error ? err.message : String(err),
            );
          }
        }
        await this.persistenceQueue.drainPartition(player.characterId);
        const latestLocalSid = this.characterToSession.get(player.characterId);
        const latestGlobal = sharedNodeCoordinator.getCharacterPresence(player.characterId);
        const sessionReplacedDuringAwait =
          (latestLocalSid !== undefined && latestLocalSid !== client.sessionId) ||
          (latestGlobal !== undefined && latestGlobal.sessionId !== client.sessionId);
        if (checkpointOk && !sessionReplacedDuringAwait) {
          await this.sink.releaseOnlineLease(player.characterId, this.roomId).catch(() => {});
        }
      }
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

    // Mark member offline in Party ONLY if they genuinely left (not transferred to another room!)
    if (!wasReplaced && player.authenticated && player.characterId) {
      const disc = this.partyManager.onPlayerDisconnected(player.characterId);
      if (disc.party) {
        this.sendPartyStateToMembers(disc.party);
      }
      // Task 018: Update Guild online presence immediately on disconnect (zero DB writes!)
      sharedGuildCoordinator.onPlayerLeft(player.characterId);
    }

    this.syncWorldStateToSchema();
    console.log(`[realtime] Player left: ${player.name} (${client.sessionId}, instance=${this.instanceKey})`);
  }

  override async onDispose(): Promise<void> {
    for (const timer of this.pendingBossFinalizeTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingBossFinalizeTimers.clear();
    activeRooms.delete(this);
    sharedNodeCoordinator.unregisterRoom(this.roomId);
    sharedMapInstanceManager.unregisterRoomInstance(this.instanceKey, this.roomId);
    this.unsubscribeEvents?.();
    this.unsubscribeEvents = null;
    this.eventBus.clear();
    await this.persistenceQueue.flushAll();
    console.log(`[realtime] WorldRoom ${this.roomId} (${this.instanceKey}) disposed cleanly`);
  }

  public getMetrics(): WorldRoomRuntimeMetrics {
    return {
      roomId: this.roomId,
      instanceKey: this.instanceKey,
      zoneKey: this.zoneKey,
      capacity: this.maxClients,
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

  private inferZoneKeyFromInstanceKey(instanceKey: string): CanonicalFloor1ZoneKey {
    const lower = instanceKey.toLowerCase();
    if (lower.includes("emerald_outskirts") || lower.includes("outskirts")) return "EMERALD_OUTSKIRTS";
    if (lower.includes("mystic_forest") || lower.includes("lumina")) return "LUMINA_MYSTIC_FOREST";
    if (lower.includes("dungeon_gate")) return "AETHELGARD_DUNGEON_GATE";
    if (lower.includes("ancient_ruins")) return "AETHELGARD_ANCIENT_RUINS";
    return "SANCTUARY_PLAZA";
  }

  private async ensureColyseusDestinationRoom(
    instanceKey: string,
    zoneKey: CanonicalFloor1ZoneKey,
    capacity: number,
  ): Promise<string> {
    const existingBridge = sharedNodeCoordinator.getRoomByInstanceKey(instanceKey);
    if (existingBridge) {
      return existingBridge.roomId;
    }
    const listing = await matchMaker.createRoom(REALTIME_ROOM_NAME, {
      instanceKey,
      zoneKey,
      capacityOverride: capacity,
    });
    return listing.roomId;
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
      const attacker = this.simulation.players.get(client.sessionId);
      const prevInst = attacker?.dungeonInstanceId
        ? this.simulation.dungeonSim.getInstance(attacker.dungeonInstanceId)
        : undefined;
      const wasJoinLocked = prevInst?.joinLocked ?? true;
      const res = this.simulation.handleAttackIntent(client.sessionId, parsed.data);
      if (!res.ok) {
        this.rejectClient(
          client,
          res.code ?? "ATTACK_REJECTED",
          res.message ?? "Đòn đánh không hợp lệ.",
          parsed.data.seq,
        );
      } else if (prevInst && prevInst.partyId && !wasJoinLocked && prevInst.joinLocked) {
        this.enqueuePartyDungeonJoinLock(prevInst.instanceId, attacker?.characterId || prevInst.instanceId);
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
      const caster = this.simulation.players.get(client.sessionId);
      const prevInst = caster?.dungeonInstanceId
        ? this.simulation.dungeonSim.getInstance(caster.dungeonInstanceId)
        : undefined;
      const wasJoinLocked = prevInst?.joinLocked ?? true;
      const res = this.simulation.handleSkillIntent(client.sessionId, parsed.data);
      if (!res.ok) {
        this.rejectClient(
          client,
          res.code ?? "SKILL_REJECTED",
          res.message ?? "Không thể dùng kỹ năng.",
          parsed.data.seq,
        );
      } else if (prevInst && prevInst.partyId && !wasJoinLocked && prevInst.joinLocked) {
        this.enqueuePartyDungeonJoinLock(prevInst.instanceId, caster?.characterId || prevInst.instanceId);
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

    // 5b. Task 019-I / 019-I-HF: Hardened Server-Authoritative World Interaction & Exploration
    this.onMessage(CLIENT_MESSAGE_TYPES.WORLD_INTERACT_START, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.WORLD_INTERACT_START)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác tương tác thế giới quá nhanh.");
        return;
      }
      const parsed = this.validator.validateWorldInteractStart(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player) {
        this.rejectClient(client, "PLAYER_NOT_FOUND", "Không tìm thấy người chơi.");
        return;
      }
      if (player.dungeonInstanceId) {
        this.rejectClient(client, "INTERACTABLE_NOT_FOUND", "Không thể tương tác tài nguyên thế giới trong Dungeon.");
        return;
      }
      const outcome = this.worldInteractionSim.startInteraction({
        sessionId: client.sessionId,
        characterId: player.characterId || client.sessionId,
        playerX: player.x,
        playerZ: player.z,
        playerAlive: !player.isDead,
        interactableId: parsed.data.interactableId,
        requestId: parsed.data.requestId,
        requiresHydration: player.authenticated,
      });
      if (!outcome.ok) {
        if (outcome.changedNodes && outcome.changedNodes.length > 0) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: outcome.changedNodes });
        }
        this.rejectClient(client, outcome.code, outcome.message);
        return;
      }
      client.send(SERVER_EVENT_TYPES.WORLD_INTERACT_STARTED, outcome.started);
      if (outcome.changedNodes.length > 0) {
        this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: outcome.changedNodes });
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.WORLD_INTERACT_COMPLETE, async (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.WORLD_INTERACT_COMPLETE)) {
        this.rejectClient(client, "RATE_LIMITED", "Hoàn tất tương tác quá nhanh.");
        return;
      }
      const parsed = this.validator.validateWorldInteractComplete(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player) {
        this.rejectClient(client, "PLAYER_NOT_FOUND", "Không tìm thấy người chơi.");
        return;
      }
      if (player.dungeonInstanceId) {
        this.rejectClient(client, "INTERACTABLE_NOT_FOUND", "Không thể hoàn tất tương tác thế giới trong Dungeon.");
        return;
      }
      const charKey = player.characterId || client.sessionId;
      const prep = this.worldInteractionSim.prepareCompleteInteraction({
        sessionId: client.sessionId,
        characterId: charKey,
        playerX: player.x,
        playerZ: player.z,
        playerAlive: !player.isDead,
        interactableId: parsed.data.interactableId,
        requestId: parsed.data.requestId,
        requiresHydration: player.authenticated,
      });
      if (!prep.ok) {
        if (prep.changedNodes && prep.changedNodes.length > 0) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: prep.changedNodes });
        }
        this.rejectClient(client, prep.code, prep.message);
        return;
      }

      const prepared = prep.prepared;
      let worldQuestUpdate: QuestTxUpdateResult | null = null;

      // Authenticated path: commit strictly AFTER PostgreSQL transaction succeeds!
      if (player.authenticated && player.characterId) {
        const ctx = createRealtimeTrustedContext(
          "COLYSEUS_WORLD_ROOM",
          this.roomId,
          prepared.result.eventId,
        );
        try {
          await this.persistenceQueue.enqueueAndWait(player.characterId, {
            eventId: ctx.eventId,
            label: `WORLD_INTERACT:${prepared.definition.id}`,
            execute: async () => {
              worldQuestUpdate = await this.sink.persistWorldInteractionReward(ctx, {
                characterId: player.characterId,
                floorId: prepared.definition.floorId,
                mapId: prepared.definition.mapId,
                zoneId: prepared.definition.zoneId,
                interactableId: prepared.definition.id,
                kind: prepared.definition.kind,
                oneTime: isOneTimeWorldInteractable(prepared.definition.kind),
                expGained: prepared.result.expGained,
                goldGained: prepared.result.goldGained,
                items: prepared.result.items.map((it) => ({
                  itemId: it.itemId,
                  quantity: it.quantity,
                })),
              });
            },
          });
        } catch (err) {
          const rolledBack = this.worldInteractionSim.rollbackPreparedInteraction(prepared);
          if (rolledBack.changedNodes.length > 0) {
            this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, {
              nodes: rolledBack.changedNodes,
            });
          }
          const code =
            err instanceof PermanentPersistenceError ? err.code : "PERSISTENCE_FAILED";
          const message =
            err instanceof PermanentPersistenceError
              ? err.message
              : "Không thể lưu phần thưởng tương tác lên cơ sở dữ liệu.";
          if (code === "ALREADY_CLAIMED") {
            void this.hydratePlayerDiscoveriesWithRetry(client, player.characterId, 2);
          }
          this.rejectClient(client, code, message);
          return;
        }
      }

      const committed = this.worldInteractionSim.commitPreparedInteraction(prepared);
      if (prepared.result.expGained > 0) {
        const nextProg = applySimExpGain(
          player.level,
          player.exp,
          player.attributePoints,
          prepared.result.expGained,
        );
        player.level = nextProg.level;
        player.exp = nextProg.exp;
        player.attributePoints = nextProg.attributePoints;
      }
      if (prepared.result.goldGained > 0) {
        player.gold += prepared.result.goldGained;
      }

      const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
      liveClient?.send(SERVER_EVENT_TYPES.WORLD_INTERACT_RESULT, prepared.result);
      liveClient?.send(
        SERVER_EVENT_TYPES.WORLD_DISCOVERY_SYNC,
        this.worldInteractionSim.getDiscoveryProgress(charKey),
      );
      if (player.authenticated && player.characterId && worldQuestUpdate) {
        this.emitQuestProgressSync(
          player.characterId,
          worldQuestUpdate,
          "WORLD_INTERACT",
          prepared.result.eventId,
        );
      }
      if (committed.changedNodes.length > 0) {
        this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, {
          nodes: committed.changedNodes,
        });
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.WORLD_DISCOVERY_SYNC_REQUEST, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.WORLD_DISCOVERY_SYNC_REQUEST)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu đồng bộ khám phá quá nhanh.");
        return;
      }
      const parsed = this.validator.validateWorldDiscoverySyncRequest(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      const charKey = player?.characterId || client.sessionId;
      if (player?.authenticated && player.characterId && !this.worldInteractionSim.isCharacterHydrationReady(player.characterId)) {
        // NEVER bypass hydration via sync request — trigger safe bounded retry instead
        void this.hydratePlayerDiscoveriesWithRetry(client, player.characterId, 2);
        this.rejectClient(
          client,
          "DISCOVERY_NOT_READY",
          "Dữ liệu khám phá đang được đồng bộ từ cơ sở dữ liệu.",
        );
        return;
      }
      client.send(
        SERVER_EVENT_TYPES.WORLD_DISCOVERY_SYNC,
        this.worldInteractionSim.getDiscoveryProgress(charKey),
      );
      client.send(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, {
        nodes: this.worldInteractionSim.getAllNodeSnapshots(),
      });
    });

    // 6. Server-authoritative Dungeon enter & exit (Task 020-C / 020-C-HF: atomic PostgreSQL FOR UPDATE + unique ACTIVE index)
    this.onMessage(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, async (client, raw) => {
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
      const dungeonId = parsed.data.dungeonId;
      const sendEntryFailure = (
        code: string,
        message: string,
        unlockStatus?: ServerDungeonEntryResultDTO["unlockStatus"],
      ) => {
        const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
        if (!liveClient) return;
        const resultDto: ServerDungeonEntryResultDTO = {
          ok: false,
          dungeonId,
          code,
          message,
          ...(unlockStatus ? { unlockStatus } : {}),
          timestamp: Date.now(),
        };
        if (unlockStatus) {
          liveClient.send(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, unlockStatus);
        }
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, resultDto);
        this.rejectClient(liveClient, code, message);
      };

      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated || !player.characterId) {
        sendEntryFailure("DUNGEON_AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ để vào Dungeon.");
        return;
      }
      if (player.isDead || player.disconnected) {
        sendEntryFailure("PLAYER_DEAD", "Không thể vào Dungeon khi nhân vật đã tử trận hoặc mất kết nối.");
        return;
      }
      if (player.dungeonInstanceId) {
        sendEntryFailure(
          "ALREADY_IN_DUNGEON",
          "Bạn đang ở trong một phiên Dungeon. Không thể vào Dungeon hai lần cùng một lượt.",
        );
        return;
      }
      if (this.dungeonEntryInFlight.has(player.characterId)) {
        sendEntryFailure("DUNGEON_ENTRY_IN_PROGRESS", "Yêu cầu vào Dungeon đang được xử lý.");
        return;
      }

      const characterId = player.characterId;
      const reservedInstanceId = `dng_srv_${crypto.randomBytes(12).toString("hex")}`;
      this.dungeonEntryInFlight.add(characterId);
      let dbReserved = false;
      try {
        // Atomic PostgreSQL transaction (FOR UPDATE + partial unique ACTIVE index), queued in per-character FIFO order
        let reservedOutcome!: ReserveDungeonRunOutcome;
        const reserveCtx = createRealtimeTrustedContext(
          "COLYSEUS_DUNGEON_ROOM",
          this.roomId,
          `dres_${reservedInstanceId}`,
        );
        await this.persistenceQueue.enqueueAndWait(characterId, {
          eventId: reserveCtx.eventId,
          label: `RESERVE_DUNGEON_RUN(${reservedInstanceId})`,
          execute: async () => {
            reservedOutcome = await this.sink.reserveAndStartAuthoritativeDungeonRun(reserveCtx, {
              characterId,
              dungeonId,
              instanceId: reservedInstanceId,
            });
          },
        });

        if (!reservedOutcome.ok) {
          sendEntryFailure(
            reservedOutcome.code,
            reservedOutcome.message,
            reservedOutcome.unlockStatus,
          );
          return;
        }
        dbReserved = true;

        // Post-await re-verification: abort & rollback DB row if player disconnected, died, or entered another run
        const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
        const livePlayer = this.simulation.players.get(client.sessionId);
        if (
          !liveClient ||
          !livePlayer ||
          !livePlayer.authenticated ||
          livePlayer.characterId !== characterId ||
          livePlayer.isDead ||
          livePlayer.disconnected
        ) {
          await this.rollbackReservedDungeonRunQueued(characterId, reservedInstanceId);
          dbReserved = false;
          sendEntryFailure("CANNOT_ENTER_DUNGEON", "Không thể vào Dungeon lúc này.");
          return;
        }
        if (livePlayer.dungeonInstanceId) {
          await this.rollbackReservedDungeonRunQueued(characterId, reservedInstanceId);
          dbReserved = false;
          sendEntryFailure("ALREADY_IN_DUNGEON", "Bạn đang ở trong một phiên Dungeon khác.");
          return;
        }

        const releasedNode = this.worldInteractionSim.removeSession(client.sessionId);
        if (releasedNode) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: [releasedNode] });
        }
        const res = this.simulation.handleDungeonEnter(client.sessionId, dungeonId, {
          instanceId: reservedInstanceId,
          wavesCleared: 0,
        });
        if (!res.ok) {
          await this.rollbackReservedDungeonRunQueued(characterId, reservedInstanceId);
          dbReserved = false;
          sendEntryFailure(res.code, res.message, reservedOutcome.unlockStatus);
          return;
        }
        dbReserved = false; // Ownership transferred to live DungeonSimulation instance

        this.syncWorldStateToSchema();
        const gameplayState = deriveAuthoritativeGameplayState({
          characterId: livePlayer.characterId,
          floorId: "floor_01",
          dungeonId,
          characterLoaded: true,
          worldEntered: true,
          quests: reservedOutcome.quests,
          dungeonProgress: reservedOutcome.dungeonProgress,
          activeDungeonInstanceId: res.instance.instanceId,
          bossDefeatedInActiveRun: false,
        });
        const entrySuccess: ServerDungeonEntryResultDTO = {
          ok: true,
          dungeonId,
          instanceId: res.instance.instanceId,
          code: "OK",
          message: "Đã xác thực điều kiện mở khóa và vào Dungeon thành công.",
          unlockStatus: reservedOutcome.unlockStatus,
          gameplayState,
          timestamp: Date.now(),
        };
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, reservedOutcome.unlockStatus);
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, entrySuccess);
        liveClient.send(SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC, {
          gameplayState,
          reason: "DUNGEON_ENTERED",
          timestamp: Date.now(),
        } satisfies ServerGameplayStateSyncDTO);
      } catch (err) {
        if (dbReserved) {
          await this.rollbackReservedDungeonRunQueued(characterId, reservedInstanceId).catch(() => {});
        }
        console.warn(
          `[realtime] Dungeon unlock/reservation failed (char=${characterId.slice(0, 8)}):`,
          err instanceof Error ? err.message : String(err),
        );
        sendEntryFailure("DUNGEON_VERIFY_ERROR", "Không thể xác minh điều kiện vào Dungeon lúc này.");
      } finally {
        this.dungeonEntryInFlight.delete(characterId);
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, (client) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.DUNGEON_EXIT)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu thoát Dungeon quá nhanh.");
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      const exitRes = this.simulation.handleDungeonExit(client.sessionId);
      if (exitRes.instanceClosed && exitRes.partyId) {
        const updated = this.partyManager.setPartyDungeonState(exitRes.partyId, "", "", false);
        if (updated) this.sendPartyStateToMembers(updated);
      }
      this.syncWorldStateToSchema();
      this.syncPartyStatesFromSimulation();
      if (exitRes.exited && actor?.authenticated && actor.characterId) {
        void this.emitGameplayStateFromDb(actor.characterId, "DUNGEON_EXITED");
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PLAYER_RESPAWN, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PLAYER_RESPAWN)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu hồi sinh quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePlayerRespawn(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const res = this.simulation.handlePlayerRespawn(client.sessionId);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      this.syncWorldStateToSchema();
      this.syncPartyStatesFromSimulation();
    });

    // ==========================================
    // Task 020-D-PRE — Authoritative Consumables & Attribute Allocation Handlers
    // ==========================================
    this.onMessage(CLIENT_MESSAGE_TYPES.USE_CONSUMABLE, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.USE_CONSUMABLE)) {
        this.rejectClient(client, "RATE_LIMITED", "Sử dụng bình hồi phục quá nhanh.");
        return;
      }
      const parsed = this.validator.validateUseConsumable(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        this.rejectClient(
          client,
          "AUTH_REQUIRED",
          "Cần đăng nhập nhân vật hợp lệ để sử dụng vật phẩm.",
        );
        return;
      }
      if (actor.isDead || actor.hp <= 0) {
        this.rejectClient(
          client,
          "PLAYER_DEAD",
          "Không thể sử dụng bình hồi phục khi nhân vật đã tử trận.",
        );
        return;
      }

      const charId = actor.characterId;
      const slotIndex = parsed.data.slotIndex;
      const requestId = parsed.data.requestId;
      const preTxRevision = actor.resourceRevision;
      const ctx = createRealtimeTrustedContext(
        "COLYSEUS_WORLD_ROOM",
        this.roomId,
        `use_${charId.slice(0, 8)}_${requestId}`,
      );

      let outcome: Awaited<ReturnType<AuthoritativeGameplaySink["useConsumableInTx"]>> | null = null;
      void this.persistenceQueue
        .enqueueAndWait(charId, {
          eventId: ctx.eventId,
          label: `USE_CONSUMABLE(slot=${slotIndex},req=${requestId})`,
          execute: async () => {
            const live = this.simulation.players.get(client.sessionId);
            if (!live || live.characterId !== charId) return;
            if (live.isDead || live.hp <= 0) {
              outcome = {
                ok: false,
                code: "PLAYER_DEAD",
                message: "Không thể sử dụng bình hồi phục khi nhân vật đã tử trận.",
              };
              return;
            }
            outcome = await this.sink.useConsumableInTx(ctx, {
              characterId: charId,
              slotIndex,
              requestId,
              liveHp: live.hp,
              liveMp: live.mp,
            });
          },
        })
        .then(() => {
          const res = outcome;
          if (!res) return;
          if (!res.ok) {
            this.rejectClient(client, res.code, res.message);
            return;
          }
          const live = this.simulation.players.get(client.sessionId);
          if (!live || live.characterId !== charId) return;

          const now = Date.now();
          let finalHp = Math.round(live.hp);
          let finalMp = Math.floor(live.mp);

          if (!res.replayed) {
            // If player died while PostgreSQL transaction was awaiting, NEVER revive or overwrite HP=0!
            if (live.isDead || live.hp <= 0) {
              finalHp = 0;
            } else if (live.resourceRevision === preTxRevision) {
              live.hp = res.hp;
              live.mp = res.mp;
              live.resourceRevision += 1;
              finalHp = res.hp;
              finalMp = res.mp;
            } else {
              // Concurrent combat damage, skill MP cost, or OOC regen occurred during TX await:
              // preserve all simulation mutations by applying only the clamped delta!
              live.hp = Math.min(live.finalStats.maxHp, live.hp + res.healedHp);
              live.mp = Math.min(live.finalStats.maxMp, live.mp + res.restoredMp);
              live.resourceRevision += 1;
              finalHp = Math.round(live.hp);
              finalMp = Math.floor(live.mp);
            }

            live.baseStats = {
              ...res.baseStats,
              currentHp: finalHp,
              currentMp: finalMp,
            };
            live.finalStats = res.finalStats;
            live.hpRegenCarry = 0;
            if (live.hp >= live.finalStats.maxHp) {
              live.isRegeneratingHp = false;
            }
            live.lastSyncedHp = finalHp;
            live.lastSyncedMp = finalMp;
            live.lastSyncedRegen = live.isRegeneratingHp;
            live.lastResourceSyncAt = now;

            // Keep PostgreSQL 100% consistent if concurrent combat/skill/regen altered HP/MP during TX await!
            if (finalHp !== res.hp || finalMp !== res.mp) {
              const syncCtx = createRealtimeTrustedContext(
                "COLYSEUS_WORLD_ROOM",
                this.roomId,
                `ckpt_race_${charId.slice(0, 8)}_${requestId}`,
              );
              this.persistenceQueue.enqueue(charId, {
                eventId: syncCtx.eventId,
                label: `POST_RACE_VITALS_SYNC(${requestId})`,
                execute: () =>
                  this.sink.persistCheckpoint(syncCtx, {
                    characterId: charId,
                    mapId: live.mapId,
                    zoneId: live.zoneId,
                    x: live.x,
                    y: live.y,
                    z: live.z,
                    rotY: live.rotY,
                    currentHp: finalHp,
                    currentMp: finalMp,
                  }),
              });
            }
          }

          this.syncWorldStateToSchema();
          this.syncPartyStatesFromSimulation();

          const oocDelayMs = PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS * 1000;
          const elapsedMs = live.lastCombatAt > 0 ? Math.max(0, now - live.lastCombatAt) : oocDelayMs;
          const inCombat = live.lastCombatAt > 0 && elapsedMs < oocDelayMs;

          client.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: charId,
            hp: finalHp,
            maxHp: live.finalStats.maxHp,
            mp: finalMp,
            maxMp: live.finalStats.maxMp,
            isDead: live.isDead,
            isRegeneratingHp: live.isRegeneratingHp,
            inCombat,
            oocSecondsRemaining: inCombat ? Number(((oocDelayMs - elapsedMs) / 1000).toFixed(1)) : 0,
            regenRatePerSecond: Number(
              (live.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
            ),
            lastUsedItem: {
              slotIndex: res.slotIndex,
              itemId: res.itemId,
              itemName: res.itemName,
              healedHp: res.healedHp,
              restoredMp: res.restoredMp,
              requestId: res.requestId,
              replayed: res.replayed,
            },
            reason: "CONSUMABLE_USED",
            timestamp: now,
          } satisfies ServerPlayerResourceSyncDTO);

          client.send(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, {
            characterId: charId,
            baseStats: {
              ...res.baseStats,
              currentHp: finalHp,
              currentMp: finalMp,
            },
            finalStats: res.finalStats,
            progression: res.progression,
            inventory: res.inventory,
            gold: res.gold,
            reason: "CONSUMABLE_USED",
            timestamp: now,
          } satisfies ServerCharacterProgressionSyncDTO);
        })
        .catch(() => {
          this.rejectClient(client, "CONSUMABLE_ERROR", "Không thể sử dụng vật phẩm lúc này.");
        });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.ALLOCATE_ATTRIBUTE, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.ALLOCATE_ATTRIBUTE)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác cộng điểm thuộc tính quá nhanh.");
        return;
      }
      const parsed = this.validator.validateAllocateAttribute(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        this.rejectClient(
          client,
          "AUTH_REQUIRED",
          "Cần đăng nhập nhân vật hợp lệ để cộng điểm thuộc tính.",
        );
        return;
      }

      const charId = actor.characterId;
      const attribute = parsed.data.attribute;
      const ctx = createRealtimeTrustedContext(
        "COLYSEUS_WORLD_ROOM",
        this.roomId,
        `attr_${charId.slice(0, 8)}_${attribute}_${crypto.randomBytes(4).toString("hex")}`,
      );

      let outcome: Awaited<ReturnType<AuthoritativeGameplaySink["allocateAttributeInTx"]>> | null = null;
      void this.persistenceQueue
        .enqueueAndWait(charId, {
          eventId: ctx.eventId,
          label: `ALLOCATE_ATTRIBUTE(${attribute})`,
          execute: async () => {
            const live = this.simulation.players.get(client.sessionId);
            if (!live || live.characterId !== charId) return;
            outcome = await this.sink.allocateAttributeInTx(ctx, {
              characterId: charId,
              attribute,
              liveHp: live.hp,
              liveMp: live.mp,
            });
          },
        })
        .then(() => {
          const res = outcome;
          if (!res) return;
          if (!res.ok) {
            this.rejectClient(client, res.code, res.message);
            return;
          }
          const live = this.simulation.players.get(client.sessionId);
          if (!live || live.characterId !== charId) return;

          const now = Date.now();
          // Synchronize BOTH PostgreSQL (committed above) AND live SimPlayer in RAM immediately!
          live.baseStats = res.baseStats;
          live.finalStats = res.finalStats;
          live.attributePoints = res.progression.attributePoints;
          live.level = res.progression.level;
          live.exp = res.progression.exp;
          live.hp = Math.min(live.hp, res.finalStats.maxHp);
          live.mp = Math.min(live.mp, res.finalStats.maxMp);
          live.lastSyncedHp = Math.round(live.hp);
          live.lastSyncedMp = Math.floor(live.mp);
          live.lastResourceSyncAt = now;
          this.syncWorldStateToSchema();
          this.syncPartyStatesFromSimulation();

          client.send(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, {
            characterId: charId,
            baseStats: res.baseStats,
            finalStats: res.finalStats,
            progression: res.progression,
            gold: res.gold,
            allocatedAttribute: res.allocatedAttribute,
            reason: "ATTRIBUTE_ALLOCATED",
            timestamp: now,
          } satisfies ServerCharacterProgressionSyncDTO);

          const oocDelayMs = PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS * 1000;
          const elapsedMs = live.lastCombatAt > 0 ? Math.max(0, now - live.lastCombatAt) : oocDelayMs;
          const inCombat = live.lastCombatAt > 0 && elapsedMs < oocDelayMs;

          client.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: charId,
            hp: Math.round(live.hp),
            maxHp: live.finalStats.maxHp,
            mp: Math.floor(live.mp),
            maxMp: live.finalStats.maxMp,
            isDead: live.isDead,
            isRegeneratingHp: live.isRegeneratingHp,
            inCombat,
            oocSecondsRemaining: inCombat ? Number(((oocDelayMs - elapsedMs) / 1000).toFixed(1)) : 0,
            regenRatePerSecond: Number(
              (live.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
            ),
            reason: "ATTRIBUTE_ALLOCATED",
            timestamp: now,
          } satisfies ServerPlayerResourceSyncDTO);
        })
        .catch(() => {
          this.rejectClient(client, "ATTRIBUTE_ALLOC_ERROR", "Không thể cộng điểm thuộc tính lúc này.");
        });
    });

    // ==========================================
    // Task 020-D-PRE-HF3 — Authoritative ONLINE Equipment Mutations
    // ==========================================
    this.onMessage(CLIENT_MESSAGE_TYPES.EQUIP_ITEM, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.EQUIP_ITEM)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác trang bị quá nhanh.");
        return;
      }
      const parsed = this.validator.validateEquipItem(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật để trang bị vật phẩm.");
        return;
      }
      if (actor.isDead) {
        this.rejectClient(client, "PLAYER_DEAD", "Không thể thay đổi trang bị khi đang tử trận.");
        return;
      }

      const charId = actor.characterId;
      const ctx = createRealtimeTrustedContext(
        "COLYSEUS_WORLD_ROOM",
        this.roomId,
        `equip_${charId.slice(0, 8)}_${Date.now()}`,
      );
      let outcome: Awaited<ReturnType<AuthoritativeGameplaySink["equipItemInTx"]>> | null = null;
      void this.persistenceQueue
        .enqueueAndWait(charId, {
          eventId: ctx.eventId,
          label: `EQUIP_ITEM(${parsed.data.itemId})`,
          execute: async () => {
            outcome = await this.sink.equipItemInTx(ctx, {
              characterId: charId,
              itemId: parsed.data.itemId,
              slot: parsed.data.slot,
            });
          },
        })
        .then(() => {
          const res = outcome;
          if (!res) return;
          if (!res.ok) {
            this.rejectClient(client, res.code, res.message);
            return;
          }
          const live = this.simulation.players.get(client.sessionId);
          if (!live || live.characterId !== charId) return;

          const now = Date.now();
          live.baseStats = res.baseStats;
          live.finalStats = res.finalStats;
          live.equippedItemIds = [...res.equippedItemIds];
          live.equippedSlots = res.equippedSlots;
          live.hp = Math.min(live.hp, res.finalStats.maxHp);
          live.mp = Math.min(live.mp, res.finalStats.maxMp);
          live.lastSyncedHp = Math.round(live.hp);
          live.lastSyncedMp = Math.floor(live.mp);
          live.lastResourceSyncAt = now;
          this.syncWorldStateToSchema();
          this.syncPartyStatesFromSimulation();

          client.send(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, {
            characterId: charId,
            baseStats: {
              ...res.baseStats,
              currentHp: Math.round(live.hp),
              currentMp: Math.floor(live.mp),
            },
            finalStats: res.finalStats,
            progression: res.progression,
            inventory: res.inventory,
            equipment: res.equipment,
            gold: res.gold,
            reason: "EQUIPMENT_CHANGED",
            timestamp: now,
          } satisfies ServerCharacterProgressionSyncDTO);

          const oocDelayMs = PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS * 1000;
          const elapsedMs = live.lastCombatAt > 0 ? Math.max(0, now - live.lastCombatAt) : oocDelayMs;
          const inCombat = live.lastCombatAt > 0 && elapsedMs < oocDelayMs;

          client.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: charId,
            hp: Math.round(live.hp),
            maxHp: live.finalStats.maxHp,
            mp: Math.floor(live.mp),
            maxMp: live.finalStats.maxMp,
            isDead: live.isDead,
            isRegeneratingHp: live.isRegeneratingHp,
            inCombat,
            oocSecondsRemaining: inCombat ? Number(((oocDelayMs - elapsedMs) / 1000).toFixed(1)) : 0,
            regenRatePerSecond: Number(
              (live.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
            ),
            reason: "EQUIPMENT_CHANGED",
            timestamp: now,
          } satisfies ServerPlayerResourceSyncDTO);
        })
        .catch(() => {
          this.rejectClient(client, "EQUIP_ITEM_ERROR", "Không thể trang bị vật phẩm lúc này.");
        });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.UNEQUIP_SLOT, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.UNEQUIP_SLOT)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác tháo trang bị quá nhanh.");
        return;
      }
      const parsed = this.validator.validateUnequipSlot(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật để tháo trang bị.");
        return;
      }
      if (actor.isDead) {
        this.rejectClient(client, "PLAYER_DEAD", "Không thể tháo trang bị khi đang tử trận.");
        return;
      }

      const charId = actor.characterId;
      const ctx = createRealtimeTrustedContext(
        "COLYSEUS_WORLD_ROOM",
        this.roomId,
        `unequip_${charId.slice(0, 8)}_${Date.now()}`,
      );
      let outcome: Awaited<ReturnType<AuthoritativeGameplaySink["unequipSlotInTx"]>> | null = null;
      void this.persistenceQueue
        .enqueueAndWait(charId, {
          eventId: ctx.eventId,
          label: `UNEQUIP_SLOT(${parsed.data.slot})`,
          execute: async () => {
            outcome = await this.sink.unequipSlotInTx(ctx, {
              characterId: charId,
              slot: parsed.data.slot,
            });
          },
        })
        .then(() => {
          const res = outcome;
          if (!res) return;
          if (!res.ok) {
            this.rejectClient(client, res.code, res.message);
            return;
          }
          const live = this.simulation.players.get(client.sessionId);
          if (!live || live.characterId !== charId) return;

          const now = Date.now();
          live.baseStats = res.baseStats;
          live.finalStats = res.finalStats;
          live.equippedItemIds = [...res.equippedItemIds];
          live.equippedSlots = res.equippedSlots;
          live.hp = Math.min(live.hp, res.finalStats.maxHp);
          live.mp = Math.min(live.mp, res.finalStats.maxMp);
          live.lastSyncedHp = Math.round(live.hp);
          live.lastSyncedMp = Math.floor(live.mp);
          live.lastResourceSyncAt = now;
          this.syncWorldStateToSchema();
          this.syncPartyStatesFromSimulation();

          client.send(SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, {
            characterId: charId,
            baseStats: {
              ...res.baseStats,
              currentHp: Math.round(live.hp),
              currentMp: Math.floor(live.mp),
            },
            finalStats: res.finalStats,
            progression: res.progression,
            inventory: res.inventory,
            equipment: res.equipment,
            gold: res.gold,
            reason: "EQUIPMENT_CHANGED",
            timestamp: now,
          } satisfies ServerCharacterProgressionSyncDTO);

          const oocDelayMs = PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS * 1000;
          const elapsedMs = live.lastCombatAt > 0 ? Math.max(0, now - live.lastCombatAt) : oocDelayMs;
          const inCombat = live.lastCombatAt > 0 && elapsedMs < oocDelayMs;

          client.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: charId,
            hp: Math.round(live.hp),
            maxHp: live.finalStats.maxHp,
            mp: Math.floor(live.mp),
            maxMp: live.finalStats.maxMp,
            isDead: live.isDead,
            isRegeneratingHp: live.isRegeneratingHp,
            inCombat,
            oocSecondsRemaining: inCombat ? Number(((oocDelayMs - elapsedMs) / 1000).toFixed(1)) : 0,
            regenRatePerSecond: Number(
              (live.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
            ),
            reason: "EQUIPMENT_CHANGED",
            timestamp: now,
          } satisfies ServerPlayerResourceSyncDTO);
        })
        .catch(() => {
          this.rejectClient(client, "UNEQUIP_SLOT_ERROR", "Không thể tháo trang bị lúc này.");
        });
    });

    // ==========================================
    // Task 020-E-HF2 — Authoritative Tower Labyrinth & Floor Boss Raid Handlers
    // ==========================================
    this.onMessage(CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER, (client) => {
      this.messagesReceived += 1;
      if (!this.floorProgressionReady || this.floorProgressionLoadFailed) {
        this.rejectClient(client, "FLOOR_PROGRESSION_NOT_READY", "Dữ liệu tiến trình Tầng chưa sẵn sàng.");
        return;
      }
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.LABYRINTH_ENTER)) {
        this.rejectClient(client, "RATE_LIMITED", "Vào Tower Labyrinth quá nhanh.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      if (player.isDead) {
        this.rejectClient(client, "PLAYER_DEAD", "Không thể vào Tower Labyrinth khi đang gục ngã.");
        return;
      }
      if (player.dungeonInstanceId) {
        this.rejectClient(client, "IN_DUNGEON", "Không thể vào Tower Labyrinth khi đang ở trong Dungeon.");
        return;
      }
      if (player.mapId !== FLOOR_01_LABYRINTH_MAP_ID) {
        const distToPortal = Math.hypot(
          player.x - FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x,
          player.z - FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z,
        );
        if (distToPortal > FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.radius + 4.0) {
          this.rejectClient(
            client,
            "LABYRINTH_PORTAL_OUT_OF_RANGE",
            "Bạn cần đứng gần cổng Tower Labyrinth để tiến vào.",
          );
          return;
        }
      }
      const entered = this.simulation.enterLabyrinth(client.sessionId);
      if (!entered.ok) {
        this.rejectClient(client, entered.code, entered.message);
        return;
      }
      this.syncWorldStateToSchema();
      client.send(SERVER_EVENT_TYPES.LABYRINTH_STATE_SYNC, {
        inLabyrinth: true,
        mapId: entered.player.mapId,
        zoneId: entered.player.zoneId,
        position: { x: entered.player.x, y: entered.player.y, z: entered.player.z },
        raidId: this.simulation.defaultFloorRaidId,
        timestamp: Date.now(),
      } satisfies ServerLabyrinthStateSyncDTO);
      const raidSnap = this.simulation.floorBossRaid.getSnapshot(this.simulation.defaultFloorRaidId);
      if (raidSnap) {
        client.send(SERVER_EVENT_TYPES.RAID_STATE_SYNC, raidSnap);
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.LABYRINTH_EXIT, (client) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.LABYRINTH_EXIT)) {
        this.rejectClient(client, "RATE_LIMITED", "Rời Tower Labyrinth quá nhanh.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      const exited = this.simulation.exitLabyrinth(client.sessionId);
      if (!exited.ok) {
        this.rejectClient(client, exited.code, exited.message);
        return;
      }
      this.syncWorldStateToSchema();
      client.send(SERVER_EVENT_TYPES.LABYRINTH_STATE_SYNC, {
        inLabyrinth: false,
        mapId: exited.player.mapId,
        zoneId: exited.player.zoneId,
        position: { x: exited.player.x, y: exited.player.y, z: exited.player.z },
        raidId: null,
        timestamp: Date.now(),
      } satisfies ServerLabyrinthStateSyncDTO);
      this.broadcastLabyrinthRaidState();
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.RAID_JOIN, (client) => {
      this.messagesReceived += 1;
      if (!this.floorProgressionReady || this.floorProgressionLoadFailed) {
        this.rejectClient(client, "FLOOR_PROGRESSION_NOT_READY", "Dữ liệu tiến trình Tầng chưa sẵn sàng.");
        return;
      }
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.RAID_JOIN)) {
        this.rejectClient(client, "RATE_LIMITED", "Thao tác Raid quá nhanh.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      if (player.mapId !== FLOOR_01_LABYRINTH_MAP_ID) {
        this.rejectClient(client, "NOT_IN_LABYRINTH", "Bạn phải ở trong Floor 1 Tower Labyrinth mới có thể tham gia Raid.");
        return;
      }
      player.isSpectator = false;
      const raid = this.simulation.floorBossRaid.createRaid(this.simulation.defaultFloorRaidId);
      if (raid.state === "DEFEATED" || raid.state === "FAILED") {
        this.rejectClient(client, "RAID_NOT_ACTIVE", "Floor Boss Raid hiện không hoạt động.");
        return;
      }
      const wasLockedOut = raid.rosterLocked && !raid.lockedParticipantIds.has(player.characterId);
      this.simulation.floorBossRaid.joinParticipant(raid.raidId, player);
      this.broadcastLabyrinthRaidState();
      if (wasLockedOut) {
        this.rejectClient(
          client,
          "RAID_ROSTER_LOCKED",
          "Raid đã bắt đầu và khóa danh sách — bạn chỉ có thể theo dõi (Spectate).",
        );
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.RAID_START, (client) => {
      this.messagesReceived += 1;
      if (!this.floorProgressionReady || this.floorProgressionLoadFailed) {
        this.rejectClient(client, "FLOOR_PROGRESSION_NOT_READY", "Dữ liệu tiến trình Tầng chưa sẵn sàng.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      const raid = this.simulation.floorBossRaid.createRaid(this.simulation.defaultFloorRaidId);
      if (!raid.participants.has(player.characterId) || player.isSpectator) {
        this.rejectClient(client, "NOT_RAID_PARTICIPANT", "Bạn phải tham gia Raid trước khi bắt đầu.");
        return;
      }
      this.simulation.floorBossRaid.startRaid(raid.raidId);
      this.persistActiveRaidStateIfNeeded(true);
      this.broadcastLabyrinthRaidState();
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.RAID_LEAVE, (client) => {
      this.messagesReceived += 1;
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) return;
      player.isSpectator = false;
      this.simulation.floorBossRaid.leaveParticipant(this.simulation.defaultFloorRaidId, player.characterId);
      this.broadcastLabyrinthRaidState();
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.RAID_SPECTATE, (client) => {
      this.messagesReceived += 1;
      if (!this.floorProgressionReady || this.floorProgressionLoadFailed) {
        this.rejectClient(client, "FLOOR_PROGRESSION_NOT_READY", "Dữ liệu tiến trình Tầng chưa sẵn sàng.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) return;
      if (player.mapId !== FLOOR_01_LABYRINTH_MAP_ID) {
        this.rejectClient(client, "NOT_IN_LABYRINTH", "Cần ở trong Tower Labyrinth để theo dõi Raid.");
        return;
      }
      player.isSpectator = true;
      const raid = this.simulation.floorBossRaid.createRaid(this.simulation.defaultFloorRaidId);
      this.simulation.floorBossRaid.joinParticipant(raid.raidId, player);
      this.broadcastLabyrinthRaidState();
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.RAID_PARRY, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.floorProgressionReady || this.floorProgressionLoadFailed) {
        this.rejectClient(client, "FLOOR_PROGRESSION_NOT_READY", "Dữ liệu tiến trình Tầng chưa sẵn sàng.");
        return;
      }
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.RAID_PARRY)) {
        this.rejectClient(client, "RATE_LIMITED", "Parry quá nhanh.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      const telegraphId =
        raw && typeof raw === "object" && typeof (raw as { telegraphId?: unknown }).telegraphId === "string"
          ? (raw as { telegraphId: string }).telegraphId
          : undefined;
      const result = this.simulation.floorBossRaid.triggerParryOrCounter(
        this.simulation.defaultFloorRaidId,
        player,
        telegraphId,
      );
      if (result.reason) {
        this.rejectClient(client, result.reason, `Parry bị từ chối: ${result.reason}`);
        return;
      }
      this.broadcastLabyrinthRaidState();
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.floorProgressionReady || this.floorProgressionLoadFailed) {
        this.rejectClient(client, "FLOOR_PROGRESSION_NOT_READY", "Dữ liệu tiến trình Tầng chưa sẵn sàng.");
        return;
      }
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS)) {
        this.rejectClient(client, "RATE_LIMITED", "Tấn công quá nhanh.");
        return;
      }
      const player = this.simulation.players.get(client.sessionId);
      if (!player || !player.authenticated) {
        this.rejectClient(client, "AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      if (raw && typeof raw === "object" && "skillMult" in raw) {
        this.rejectClient(client, "FORGED_RAID_PAYLOAD", "Client không được tự gửi hệ số sát thương.");
        return;
      }
      const skillId =
        raw && typeof raw === "object" && typeof (raw as { skillId?: unknown }).skillId === "string"
          ? (raw as { skillId: string }).skillId
          : undefined;
      const attackRes = this.simulation.floorBossRaid.attackBossAuthoritative(
        this.simulation.defaultFloorRaidId,
        player,
        skillId,
      );
      if (!attackRes.ok) {
        this.rejectClient(client, attackRes.code, attackRes.message);
        return;
      }
      this.persistActiveRaidStateIfNeeded(false);
      this.broadcastLabyrinthRaidState();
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
      const target = parsed.data.targetCharacterId
        ? sharedNodeCoordinator.findSimPlayerAcrossRooms(parsed.data.targetCharacterId)
        : parsed.data.targetName
          ? sharedNodeCoordinator.findSimPlayerByNameAcrossRooms(parsed.data.targetName)
          : undefined;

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
      const prevParty = actor?.characterId ? this.partyManager.getPartyForCharacter(actor.characterId) : undefined;
      const res = this.partyManager.leaveParty(actor);
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      if (prevParty && prevParty.state.activeDungeonInstanceId && actor?.characterId) {
        const revCtx = createRealtimeTrustedContext(
          "COLYSEUS_DUNGEON_ROOM",
          this.roomId,
          `prevoke_leave_${prevParty.partyId}_${actor.characterId}`,
        );
        this.persistenceQueue.enqueue(actor.characterId, {
          eventId: revCtx.eventId,
          label: `PARTY_DUNGEON_REVOKE_LEAVE(${prevParty.partyId})`,
          execute: () =>
            this.sink.markPartyDungeonMemberRevoked(revCtx, {
              partyId: prevParty.partyId,
              characterId: actor.characterId,
            }),
        });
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
      if (res.data.party.state.activeDungeonInstanceId) {
        const revCtx = createRealtimeTrustedContext(
          "COLYSEUS_DUNGEON_ROOM",
          this.roomId,
          `prevoke_kick_${res.data.party.partyId}_${res.data.kickedCharacterId}`,
        );
        this.persistenceQueue.enqueue(res.data.kickedCharacterId, {
          eventId: revCtx.eventId,
          label: `PARTY_DUNGEON_REVOKE_KICK(${res.data.party.partyId})`,
          execute: () =>
            this.sink.markPartyDungeonMemberRevoked(revCtx, {
              partyId: res.data.party.partyId,
              characterId: res.data.kickedCharacterId,
            }),
        });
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

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_START, async (client, raw) => {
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
      const dungeonId = parsed.data.dungeonId;
      const sendPartyStartFailure = (
        code: string,
        message: string,
        unlockStatus?: ServerDungeonEntryResultDTO["unlockStatus"],
      ) => {
        const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
        if (!liveClient) return;
        if (unlockStatus) {
          liveClient.send(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, unlockStatus);
        }
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, {
          ok: false,
          dungeonId,
          code,
          message,
          ...(unlockStatus ? { unlockStatus } : {}),
          timestamp: Date.now(),
        } satisfies ServerDungeonEntryResultDTO);
        this.rejectClient(liveClient, code, message);
      };

      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        sendPartyStartFailure("PARTY_AUTH_REQUIRED", "Cần đăng nhập hợp lệ.");
        return;
      }
      if (actor.isDead || actor.disconnected) {
        sendPartyStartFailure(
          "CANNOT_ENTER_DUNGEON",
          "Trưởng nhóm không thể khởi tạo Party Dungeon khi đã tử trận hoặc mất kết nối.",
        );
        return;
      }
      if (actor.dungeonInstanceId) {
        sendPartyStartFailure("ALREADY_IN_DUNGEON", "Trưởng nhóm đang ở trong một Dungeon khác.");
        return;
      }
      const party = this.partyManager.getPartyForCharacter(actor.characterId);
      if (!party) {
        sendPartyStartFailure("NOT_IN_PARTY", "Bạn cần thuộc một Party để mở Party Dungeon.");
        return;
      }
      if (party.state.leaderId !== actor.characterId) {
        sendPartyStartFailure("NOT_PARTY_LEADER", "Chỉ Trưởng nhóm mới được mở Party Dungeon.");
        return;
      }
      if (party.state.activeDungeonInstanceId) {
        sendPartyStartFailure(
          "PARTY_DUNGEON_ALREADY_ACTIVE",
          "Party hiện đã có một Dungeon đang hoạt động.",
        );
        return;
      }
      if (this.dungeonEntryInFlight.has(actor.characterId)) {
        sendPartyStartFailure(
          "DUNGEON_ENTRY_IN_PROGRESS",
          "Yêu cầu mở Party Dungeon đang được xử lý.",
        );
        return;
      }

      const characterId = actor.characterId;
      const expectedPartyId = party.partyId;
      const initialMemberIds = this.partyManager.getMemberCharacterIds(expectedPartyId);
      const partyInstanceId = `dng_pty_${crypto.randomBytes(10).toString("hex")}`;
      const leaderDbInstanceId = DungeonSimulation.buildParticipantDbInstanceId(
        partyInstanceId,
        characterId,
        true,
      );

      this.dungeonEntryInFlight.add(characterId);
      let dbReserved = false;
      try {
        // Atomic PostgreSQL transaction: verify leader unlock + create persistent PartyDungeonSession + leader ACTIVE run
        let reservedOutcome!: ReserveDungeonRunOutcome;
        const reserveCtx = createRealtimeTrustedContext(
          "COLYSEUS_DUNGEON_ROOM",
          this.roomId,
          `dres_${leaderDbInstanceId}`,
        );
        await this.persistenceQueue.enqueueAndWait(characterId, {
          eventId: reserveCtx.eventId,
          label: `RESERVE_PARTY_DUNGEON_START(${leaderDbInstanceId})`,
          execute: async () => {
            reservedOutcome = await this.sink.reserveAndStartPartyDungeonSession(reserveCtx, {
              partyId: expectedPartyId,
              dungeonId,
              leaderCharacterId: characterId,
              simulationInstanceId: partyInstanceId,
              leaderDbInstanceId,
              roomInstanceKey: this.instanceKey,
              memberCharacterIds: initialMemberIds,
            });
          },
        });

        if (!reservedOutcome.ok) {
          sendPartyStartFailure(
            reservedOutcome.code,
            reservedOutcome.message,
            reservedOutcome.unlockStatus,
          );
          return;
        }
        dbReserved = true;

        // Post-await Party & session re-verification:
        // Never create a Dungeon Instance if leader disconnected, died, left/disbanded Party,
        // transferred leadership, or another Party Dungeon started during PostgreSQL verification!
        const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
        const liveActor = this.simulation.players.get(client.sessionId);
        if (
          !liveClient ||
          !liveActor ||
          !liveActor.authenticated ||
          liveActor.characterId !== characterId ||
          liveActor.isDead ||
          liveActor.disconnected
        ) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure(
            "CANNOT_ENTER_DUNGEON",
            "Trạng thái nhân vật thay đổi trong lúc xác minh mở Party Dungeon.",
          );
          return;
        }
        if (liveActor.dungeonInstanceId) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure("ALREADY_IN_DUNGEON", "Trưởng nhóm đang ở trong một Dungeon khác.");
          return;
        }

        const liveParty = this.partyManager.getPartyForCharacter(characterId);
        if (!liveParty) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure(
            "PARTY_INVALID_DURING_VERIFY",
            "Party không còn tồn tại trong lúc xác minh điều kiện Dungeon.",
          );
          return;
        }
        if (liveParty.partyId !== expectedPartyId || !liveParty.state.members.has(characterId)) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure(
            "PARTY_CHANGED_DURING_VERIFY",
            "Trạng thái thành viên Party đã thay đổi trong lúc xác minh Dungeon.",
          );
          return;
        }
        if (liveParty.state.leaderId !== characterId) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure(
            "NOT_PARTY_LEADER",
            "Quyền Trưởng nhóm đã thay đổi trong lúc xác minh mở Party Dungeon.",
          );
          return;
        }
        if (liveParty.state.activeDungeonInstanceId) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure(
            "PARTY_DUNGEON_ALREADY_ACTIVE",
            "Party đã mở một Dungeon khác trong lúc xác minh.",
          );
          return;
        }

        const releasedNode = this.worldInteractionSim.removeSession(client.sessionId);
        if (releasedNode) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: [releasedNode] });
        }
        const memberIds = this.partyManager.getMemberCharacterIds(liveParty.partyId);
        const res = this.simulation.handlePartyDungeonStart(
          client.sessionId,
          dungeonId,
          liveParty.partyId,
          memberIds,
          partyInstanceId,
        );
        if (!res.ok) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          );
          dbReserved = false;
          sendPartyStartFailure(res.code, res.message, reservedOutcome.unlockStatus);
          return;
        }
        dbReserved = false; // Ownership transferred to live DungeonSimulation instance

        this.partyManager.setPartyDungeonState(
          liveParty.partyId,
          res.instance.instanceId,
          res.instance.dungeonId,
          res.instance.joinLocked,
        );
        this.syncWorldStateToSchema();
        this.syncPartyStatesFromSimulation();
        this.sendPartyStateToMembers(liveParty);
        this.sendPartyNotificationToMembers(liveParty, {
          kind: "SUCCESS",
          message: `${liveActor.name} đã mở Party Dungeon! Các thành viên hãy nhấn tham gia trước khi giao tranh.`,
          timestamp: Date.now(),
        });

        const gameplayState = deriveAuthoritativeGameplayState({
          characterId,
          floorId: "floor_01",
          dungeonId,
          characterLoaded: true,
          worldEntered: true,
          quests: reservedOutcome.quests,
          dungeonProgress: reservedOutcome.dungeonProgress,
          activeDungeonInstanceId: res.instance.instanceId,
          bossDefeatedInActiveRun: false,
        });
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, reservedOutcome.unlockStatus);
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, {
          ok: true,
          dungeonId,
          instanceId: res.instance.instanceId,
          code: "OK",
          message: "Đã xác thực điều kiện mở khóa và khởi tạo Party Dungeon thành công.",
          unlockStatus: reservedOutcome.unlockStatus,
          gameplayState,
          timestamp: Date.now(),
        } satisfies ServerDungeonEntryResultDTO);
        liveClient.send(SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC, {
          gameplayState,
          reason: "DUNGEON_ENTERED",
          timestamp: Date.now(),
        } satisfies ServerGameplayStateSyncDTO);
      } catch (err) {
        if (dbReserved) {
          await this.rollbackReservedPartyDungeonSessionQueued(
            characterId,
            partyInstanceId,
            leaderDbInstanceId,
          ).catch(() => {});
        }
        console.warn(
          `[realtime] Party dungeon start verification failed (char=${characterId.slice(0, 8)}):`,
          err instanceof Error ? err.message : String(err),
        );
        sendPartyStartFailure(
          "DUNGEON_VERIFY_ERROR",
          "Không thể xác minh điều kiện khởi tạo Party Dungeon lúc này.",
        );
      } finally {
        this.dungeonEntryInFlight.delete(characterId);
      }
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_DUNGEON_JOIN, async (client, raw) => {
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
      const targetInstanceId = parsed.data.instanceId;
      const sendPartyJoinFailure = (
        dungeonId: string,
        code: string,
        message: string,
        unlockStatus?: ServerDungeonEntryResultDTO["unlockStatus"],
      ) => {
        const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
        if (!liveClient) return;
        if (unlockStatus) {
          liveClient.send(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, unlockStatus);
        }
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, {
          ok: false,
          dungeonId,
          code,
          message,
          ...(unlockStatus ? { unlockStatus } : {}),
          timestamp: Date.now(),
        } satisfies ServerDungeonEntryResultDTO);
        this.rejectClient(liveClient, code, message);
      };

      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        sendPartyJoinFailure("dungeon_aethelgard_ancient_ruins", "PARTY_AUTH_REQUIRED", "Cần đăng nhập hợp lệ.");
        return;
      }
      if (actor.isDead || actor.disconnected) {
        sendPartyJoinFailure(
          "dungeon_aethelgard_ancient_ruins",
          "PLAYER_DEAD",
          "Không thể tham gia Dungeon khi nhân vật đã tử trận hoặc mất kết nối.",
        );
        return;
      }
      if (actor.dungeonInstanceId) {
        sendPartyJoinFailure(
          "dungeon_aethelgard_ancient_ruins",
          "ALREADY_IN_DUNGEON",
          "Bạn đang ở trong một phiên Dungeon khác.",
        );
        return;
      }
      const inst = this.simulation.dungeonSim.getInstance(targetInstanceId);
      if (!inst || inst.state !== "ACTIVE") {
        sendPartyJoinFailure(
          "dungeon_aethelgard_ancient_ruins",
          "DUNGEON_INSTANCE_NOT_FOUND",
          "Party Dungeon không tồn tại hoặc đã kết thúc.",
        );
        return;
      }
      const dungeonId = inst.dungeonId;
      const party = this.partyManager.getPartyForCharacter(actor.characterId);
      if (!party || !inst.partyId || inst.partyId !== party.partyId || !party.state.members.has(actor.characterId)) {
        sendPartyJoinFailure(
          dungeonId,
          "DUNGEON_NOT_IN_PARTY",
          "Người ngoài Party không được phép tham gia Dungeon instance này.",
        );
        return;
      }
      if (!inst.allowedCharacterIds.has(actor.characterId)) {
        sendPartyJoinFailure(
          dungeonId,
          "DUNGEON_NOT_ALLOWED_MEMBER",
          "Bạn không nằm trong danh sách thành viên được phép vào Party Dungeon này.",
        );
        return;
      }
      if (inst.joinLocked) {
        sendPartyJoinFailure(
          dungeonId,
          "DUNGEON_LATE_JOIN_FORBIDDEN",
          "Dungeon đã bắt đầu giao tranh và không hỗ trợ vào muộn (late join).",
        );
        return;
      }
      if (this.dungeonEntryInFlight.has(actor.characterId)) {
        sendPartyJoinFailure(
          dungeonId,
          "DUNGEON_ENTRY_IN_PROGRESS",
          "Yêu cầu tham gia Dungeon đang được xử lý.",
        );
        return;
      }

      const characterId = actor.characterId;
      const expectedPartyId = party.partyId;
      const memberDbInstanceId = DungeonSimulation.buildParticipantDbInstanceId(
        inst.instanceId,
        characterId,
        true,
      );

      this.dungeonEntryInFlight.add(characterId);
      let dbReserved = false;
      try {
        // Atomic PostgreSQL transaction: verify THIS member's unlock + ALLOWED session membership + link ACTIVE run
        let reservedOutcome!: ReserveDungeonRunOutcome;
        const reserveCtx = createRealtimeTrustedContext(
          "COLYSEUS_DUNGEON_ROOM",
          this.roomId,
          `dres_${memberDbInstanceId}`,
        );
        await this.persistenceQueue.enqueueAndWait(characterId, {
          eventId: reserveCtx.eventId,
          label: `RESERVE_PARTY_DUNGEON_JOIN(${memberDbInstanceId})`,
          execute: async () => {
            reservedOutcome = await this.sink.reserveAndJoinPartyDungeonSession(reserveCtx, {
              simulationInstanceId: targetInstanceId,
              characterId,
              dungeonId,
              memberDbInstanceId,
            });
          },
        });

        if (!reservedOutcome.ok) {
          sendPartyJoinFailure(
            dungeonId,
            reservedOutcome.code,
            reservedOutcome.message,
            reservedOutcome.unlockStatus,
          );
          return;
        }
        dbReserved = true;

        // Post-await Party, member, & instance re-verification (handles kick, leave, disband, disconnect, late-join lock!)
        const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
        const liveActor = this.simulation.players.get(client.sessionId);
        if (
          !liveClient ||
          !liveActor ||
          !liveActor.authenticated ||
          liveActor.characterId !== characterId ||
          liveActor.isDead ||
          liveActor.disconnected
        ) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            false,
          );
          dbReserved = false;
          sendPartyJoinFailure(
            dungeonId,
            "CANNOT_ENTER_DUNGEON",
            "Trạng thái nhân vật thay đổi trong lúc xác minh tham gia Party Dungeon.",
          );
          return;
        }
        if (liveActor.dungeonInstanceId) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            false,
          );
          dbReserved = false;
          sendPartyJoinFailure(dungeonId, "ALREADY_IN_DUNGEON", "Bạn đang ở trong một phiên Dungeon khác.");
          return;
        }

        const liveInst = this.simulation.dungeonSim.getInstance(targetInstanceId);
        if (!liveInst || liveInst.state !== "ACTIVE") {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            false,
          );
          dbReserved = false;
          sendPartyJoinFailure(
            dungeonId,
            "DUNGEON_INSTANCE_NOT_FOUND",
            "Party Dungeon đã kết thúc trong lúc xác minh.",
          );
          return;
        }
        if (liveInst.joinLocked) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            false,
          );
          dbReserved = false;
          sendPartyJoinFailure(
            dungeonId,
            "DUNGEON_LATE_JOIN_FORBIDDEN",
            "Dungeon đã khóa vào muộn trong lúc xác minh.",
          );
          return;
        }

        const liveParty = this.partyManager.getPartyForCharacter(characterId);
        if (
          !liveParty ||
          liveParty.partyId !== expectedPartyId ||
          liveInst.partyId !== liveParty.partyId ||
          !liveParty.state.members.has(characterId)
        ) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            true,
          );
          dbReserved = false;
          sendPartyJoinFailure(
            dungeonId,
            "DUNGEON_NOT_IN_PARTY",
            "Bạn không còn là thành viên hợp lệ của Party này trong lúc xác minh.",
          );
          return;
        }
        if (!liveInst.allowedCharacterIds.has(characterId)) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            true,
          );
          dbReserved = false;
          sendPartyJoinFailure(
            dungeonId,
            "DUNGEON_NOT_ALLOWED_MEMBER",
            "Bạn không nằm trong danh sách thành viên được phép vào Party Dungeon này.",
          );
          return;
        }

        const releasedNode = this.worldInteractionSim.removeSession(client.sessionId);
        if (releasedNode) {
          this.broadcast(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, { nodes: [releasedNode] });
        }
        const res = this.simulation.handlePartyDungeonJoin(
          client.sessionId,
          targetInstanceId,
          liveParty.partyId,
        );
        if (!res.ok) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            false,
          );
          dbReserved = false;
          sendPartyJoinFailure(dungeonId, res.code, res.message, reservedOutcome.unlockStatus);
          return;
        }
        dbReserved = false; // Ownership transferred to live DungeonSimulation instance

        this.syncWorldStateToSchema();
        this.syncPartyStatesFromSimulation();
        this.sendPartyStateToMembers(liveParty);
        this.sendPartyNotificationToMembers(liveParty, {
          kind: "INFO",
          message: `${liveActor.name} đã vào Party Dungeon!`,
          timestamp: Date.now(),
        });

        const gameplayState = deriveAuthoritativeGameplayState({
          characterId,
          floorId: "floor_01",
          dungeonId,
          characterLoaded: true,
          worldEntered: true,
          quests: reservedOutcome.quests,
          dungeonProgress: reservedOutcome.dungeonProgress,
          activeDungeonInstanceId: res.instance.instanceId,
          bossDefeatedInActiveRun: false,
        });
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, reservedOutcome.unlockStatus);
        liveClient.send(SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT, {
          ok: true,
          dungeonId,
          instanceId: res.instance.instanceId,
          code: "OK",
          message: "Đã xác thực điều kiện mở khóa và tham gia Party Dungeon thành công.",
          unlockStatus: reservedOutcome.unlockStatus,
          gameplayState,
          timestamp: Date.now(),
        } satisfies ServerDungeonEntryResultDTO);
        liveClient.send(SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC, {
          gameplayState,
          reason: "DUNGEON_ENTERED",
          timestamp: Date.now(),
        } satisfies ServerGameplayStateSyncDTO);
      } catch (err) {
        if (dbReserved) {
          await this.rollbackReservedPartyDungeonJoinQueued(
            targetInstanceId,
            characterId,
            memberDbInstanceId,
            false,
          ).catch(() => {});
        }
        console.warn(
          `[realtime] Party dungeon join verification failed (char=${characterId.slice(0, 8)}):`,
          err instanceof Error ? err.message : String(err),
        );
        sendPartyJoinFailure(
          dungeonId,
          "DUNGEON_VERIFY_ERROR",
          "Không thể xác minh điều kiện tham gia Party Dungeon lúc này.",
        );
      } finally {
        this.dungeonEntryInFlight.delete(characterId);
      }
    });

    // ==========================================
    // Task 017 — Safe Map Transition & Party Travel Handlers
    // ==========================================
    this.onMessage(CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.MAP_TRANSITION_REQUEST)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu chuyển vùng quá nhanh.");
        return;
      }
      const parsed = this.validator.validateMapTransitionRequest(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      void sharedMapTransitionManager
        .initiatePortalTransition({
          player: actor,
          portalId: parsed.data.portalId,
          clientRequestId: parsed.data.clientRequestId,
          sourceRoomId: this.roomId,
          sourceInstanceKey: this.instanceKey,
          ensureDestinationRoom: (instKey, zKey, cap) =>
            this.ensureColyseusDestinationRoom(instKey, zKey, cap),
        })
        .then((res) => {
          if (!res.ok) {
            this.rejectClient(client, res.code, res.message);
            return;
          }
          // Step 3 persistence flush: persist pre-transfer checkpoint before moving session
          if (actor && actor.authenticated) {
            const ctx = createRealtimeTrustedContext(
              "COLYSEUS_WORLD_ROOM",
              this.roomId,
              `pretrf_${res.data.ticket.transferId}`,
            );
            this.persistenceQueue.enqueue(actor.characterId, {
              eventId: ctx.eventId,
              label: `PRE_TRANSFER_CHECKPOINT(${res.data.ticket.destinationInstanceKey})`,
              execute: () =>
                this.sink.persistCheckpoint(ctx, {
                  characterId: actor.characterId,
                  mapId: actor.mapId,
                  zoneId: actor.zoneId,
                  x: actor.x,
                  y: actor.y,
                  z: actor.z,
                  rotY: actor.rotY,
                  currentHp: Math.round(actor.hp),
                  currentMp: Math.floor(actor.mp),
                }),
            });
          }
          client.send(SERVER_EVENT_TYPES.MAP_TRANSFER_READY, res.data.readyDto);
        })
        .catch(() => {
          this.rejectClient(client, "TRANSFER_INTERNAL_ERROR", "Lỗi khởi tạo chuyển vùng.");
        });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.MAP_TRANSFER_ACK, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.MAP_TRANSFER_ACK)) {
        this.rejectClient(client, "RATE_LIMITED", "Gửi xác nhận chuyển vùng quá nhanh.");
        return;
      }
      const parsed = this.validator.validateMapTransferAck(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      // Client acknowledges transfer completion (idempotent no-op if already committed)
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_REQUEST, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_REQUEST)) {
        this.rejectClient(client, "RATE_LIMITED", "Gửi yêu cầu di chuyển Party quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyTravelRequest(raw);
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
        this.rejectClient(client, "NOT_IN_PARTY", "Bạn không thuộc Party nào.");
        return;
      }
      if (party.state.leaderId !== actor.characterId) {
        this.rejectClient(client, "NOT_PARTY_LEADER", "Chỉ Trưởng nhóm mới được gửi yêu cầu di chuyển Party.");
        return;
      }
      const destZoneKey =
        parsed.data.targetZoneKey ??
        (this.isSharedOverworld ? normalizeZoneKey(actor.zoneId) ?? "SANCTUARY_PLAZA" : this.zoneKey);
      const res = sharedMapTransitionManager.createPartyTravelRequest({
        partyId: party.partyId,
        leaderCharacterId: actor.characterId,
        leaderName: actor.name,
        destinationZoneKey: destZoneKey,
        destinationInstanceKey: this.instanceKey,
      });
      if (!res.ok) {
        this.rejectClient(client, res.code, res.message);
        return;
      }
      // Send Party Travel Invite ONLY to other members of this Party (never auto-yank!)
      party.state.members.forEach((m) => {
        if (m.memberId !== actor.characterId) {
          this.sendToCharacter(m.memberId, SERVER_EVENT_TYPES.PARTY_TRAVEL_INVITE, res.data);
        }
      });
      client.send(SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
        kind: "INFO",
        message: `Đã gửi lời mời di chuyển tới ${res.data.destinationZoneName} cho các thành viên Party.`,
        timestamp: Date.now(),
      });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_RESPOND, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.PARTY_TRAVEL_RESPOND)) {
        this.rejectClient(client, "RATE_LIMITED", "Phản hồi di chuyển Party quá nhanh.");
        return;
      }
      const parsed = this.validator.validatePartyTravelRespond(raw);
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
        this.rejectClient(client, "NOT_IN_PARTY", "Bạn không thuộc Party nào.");
        return;
      }
      const recRes = sharedMapTransitionManager.consumePartyTravelResponse({
        travelRequestId: parsed.data.travelRequestId,
        characterId: actor.characterId,
        partyId: party.partyId,
      });
      if (!recRes.ok) {
        this.rejectClient(client, recRes.code, recRes.message);
        return;
      }
      if (!parsed.data.accept) {
        client.send(SERVER_EVENT_TYPES.PARTY_TRAVEL_RESOLVED, {
          travelRequestId: parsed.data.travelRequestId,
          status: "DECLINED",
        });
        this.sendToCharacter(recRes.data.dto.leaderCharacterId, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
          kind: "INFO",
          message: `${actor.name} đã từ chối yêu cầu di chuyển cùng Party.`,
          timestamp: Date.now(),
        });
        return;
      }

      const destZoneKey = normalizeZoneKey(recRes.data.dto.destinationZoneKey) ?? "SANCTUARY_PLAZA";
      void sharedMapTransitionManager
        .initiateDirectZoneTransition({
          player: actor,
          destinationZoneKey: destZoneKey,
          sourceRoomId: this.roomId,
          sourceInstanceKey: this.instanceKey,
          preferredInstanceKey: recRes.data.dto.destinationInstanceKey,
          ensureDestinationRoom: (instKey, zKey, cap) =>
            this.ensureColyseusDestinationRoom(instKey, zKey, cap),
        })
        .then((trfRes) => {
          if (!trfRes.ok) {
            this.rejectClient(client, trfRes.code, trfRes.message);
            return;
          }
          client.send(SERVER_EVENT_TYPES.PARTY_TRAVEL_RESOLVED, {
            travelRequestId: parsed.data.travelRequestId,
            status: "ACCEPTED",
          });
          client.send(SERVER_EVENT_TYPES.MAP_TRANSFER_READY, trfRes.data.readyDto);
        })
        .catch(() => {
          this.rejectClient(client, "TRANSFER_INTERNAL_ERROR", "Không thể khởi tạo chuyển vùng theo Party.");
        });
    });

    // ==========================================
    // Task 018 — Persistent Guild Realtime Handlers (Cross-Room Chat & Presence)
    // ==========================================
    this.onMessage(CLIENT_MESSAGE_TYPES.GUILD_CHAT_SEND, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.GUILD_CHAT_SEND)) {
        this.rejectClient(client, "RATE_LIMITED", "Gửi Guild Chat quá nhanh (chống spam).");
        return;
      }
      const parsed = this.validator.validateGuildChatSend(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      void sharedGuildCoordinator
        .sendGuildChat(actor, parsed.data.content)
        .then((res) => {
          if (!res.ok) {
            this.rejectClient(client, res.code, res.message);
          }
        })
        .catch(() => {
          this.rejectClient(client, "GUILD_CHAT_ERROR", "Không thể gửi tin nhắn Guild lúc này.");
        });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.GUILD_SYNC_REQUEST, (client, raw) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.GUILD_SYNC_REQUEST)) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu đồng bộ Guild quá nhanh.");
        return;
      }
      const parsed = this.validator.validateGuildSyncRequest(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        this.rejectClient(client, "GUILD_AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      void sharedGuildCoordinator
        .refreshCharacterGuildFromDb(actor.characterId, true, parsed.data.reason)
        .catch(() => {
          this.rejectClient(client, "GUILD_SYNC_ERROR", "Không thể đồng bộ dữ liệu Guild.");
        });
    });

    this.onMessage(CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST, (client) => {
      this.messagesReceived += 1;
      if (!this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST)) {
        this.rejectClient(
          client,
          "RATE_LIMITED",
          "Yêu cầu đồng bộ trang bị quá nhanh. Vui lòng thử lại sau giây lát.",
        );
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        this.rejectClient(client, "EQUIPMENT_AUTH_REQUIRED", "Cần đăng nhập nhân vật hợp lệ.");
        return;
      }
      // Strictly server-authoritative: ignore any client payload and re-read equipped gear from PostgreSQL
      void prisma.equipment
        .findMany({ where: { characterId: actor.characterId } })
        .then((rows) => {
          const live = this.simulation.players.get(client.sessionId);
          if (!live || live.characterId !== actor.characterId) return;
          live.equippedItemIds = rows.map((r) => r.itemId);
          live.equippedSlots = rows
            .map((r) => `${r.slot}:${r.itemId}`)
            .sort()
            .join(",");
          this.syncWorldStateToSchema();
        })
        .catch((err) => {
          const code =
            err && typeof err === "object" && "code" in err
              ? String((err as { code?: unknown }).code)
              : "DB_READ_ERROR";
          console.warn(
            `[realtime] Equipment sync DB read failed (room=${this.roomId}, char=${actor.characterId.slice(0, 8)}, code=${code})`,
          );
          this.rejectClient(
            client,
            "EQUIPMENT_SYNC_ERROR",
            "Không thể đồng bộ trang bị từ máy chủ lúc này.",
          );
        });
    });

    // Task 020-B — Authoritative Character/Quest State Sync (reads strictly from PostgreSQL)
    this.onMessage(CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST, (client, raw) => {
      this.messagesReceived += 1;
      if (
        !this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST)
      ) {
        this.rejectClient(client, "RATE_LIMITED", "Yêu cầu đồng bộ trạng thái nhân vật quá nhanh.");
        return;
      }
      const parsed = this.validator.validateCharacterStateSyncRequest(raw);
      if (!parsed.ok) {
        this.rejectClient(client, parsed.code, parsed.message);
        return;
      }
      const actor = this.simulation.players.get(client.sessionId);
      if (!actor || !actor.authenticated || !actor.characterId) {
        this.rejectClient(
          client,
          "CHARACTER_SYNC_AUTH_REQUIRED",
          "Cần đăng nhập nhân vật hợp lệ để đồng bộ trạng thái.",
        );
        return;
      }
      void this.syncCharacterQuestStateFromDb(actor.characterId, "CHARACTER_STATE_SYNC");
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
            execute: async () => {
              const questUpdate = await this.sink.persistEnemyKill(ctx, {
                characterId: ev.killerCharacterId,
                enemyPreset: ev.enemyPreset,
                expReward: ev.expReward,
                isBoss: ev.isBoss,
              });
              if (questUpdate) {
                this.emitQuestProgressSync(
                  ev.killerCharacterId,
                  questUpdate,
                  ev.isBoss ? "BOSS_DEFEATED" : "ENEMY_KILLED",
                  ev.eventId,
                );
              }
            },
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
            execute: async () => {
              const questUpdate = await this.sink.persistLootClaim(ctx, {
                characterId: ev.claimerCharacterId,
                itemId: ev.itemId,
                quantity: ev.quantity,
                dropId: ev.dropId,
              });
              if (questUpdate) {
                this.emitQuestProgressSync(
                  ev.claimerCharacterId,
                  questUpdate,
                  "LOOT_CLAIMED",
                  ev.eventId,
                );
              }
            },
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
            execute: async () => {
              const questUpdate = await this.sink.persistNpcInteract(ctx, {
                characterId: ev.characterId,
                npcId: ev.npcId,
              });
              if (questUpdate) {
                this.emitQuestProgressSync(
                  ev.characterId,
                  questUpdate,
                  "NPC_INTERACT",
                  ev.eventId,
                );
              }
            },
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

      case "DUNGEON_BOSS_DEFEATED": {
        for (const p of ev.participants) {
          const bossEvtId = `dboss_${p.dbInstanceId}`;
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, bossEvtId);
          this.persistenceQueue.enqueue(p.characterId, {
            eventId: bossEvtId,
            label: `DUNGEON_BOSS_DEFEATED(${p.dbInstanceId})`,
            execute: () =>
              this.sink.persistDungeonBossDefeated(ctx, {
                simulationInstanceId: ev.simulationInstanceId,
                dungeonId: ev.dungeonId,
                isPartyRun: ev.isPartyRun,
                participants: [p],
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
          const testCompletionDelayMs = Math.max(
            0,
            Number(process.env.IRO_TEST_DELAY_COMPLETION_MS ?? 0) || 0,
          );
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `DUNGEON_COMPLETED(${ev.instanceId})`,
            execute: async () => {
              if (testCompletionDelayMs > 0) {
                await new Promise((r) => setTimeout(r, testCompletionDelayMs));
              }
              const questUpdate = await this.sink.persistDungeonCompleted(ctx, {
                characterId: ev.characterId,
                instanceId: ev.instanceId,
                simulationInstanceId: ev.simulationInstanceId,
                dungeonId: ev.dungeonId,
                completionTimeSeconds: ev.completionTimeSeconds,
              });
              if (ev.simulationInstanceId) {
                sharedPartyDungeonRecoveryService.notifySessionClosed(ev.simulationInstanceId);
              }
              if (questUpdate) {
                this.emitQuestProgressSync(
                  ev.characterId,
                  questUpdate,
                  "DUNGEON_COMPLETED",
                  ev.eventId,
                );
              }
              await this.emitGameplayStateFromDb(ev.characterId, "BOSS_DEFEATED", true);
            },
          });
        }
        break;
      }

      case "DUNGEON_EXITED": {
        if (ev.instanceClosed && ev.simulationInstanceId) {
          sharedPartyDungeonRecoveryService.notifySessionClosed(ev.simulationInstanceId);
        }
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `DUNGEON_EXITED(${ev.instanceId})`,
            execute: () =>
              this.sink.persistDungeonExited(ctx, {
                characterId: ev.characterId,
                instanceId: ev.instanceId,
                simulationInstanceId: ev.simulationInstanceId,
                instanceClosed: ev.instanceClosed,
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

      case "PLAYER_DIED": {
        if (ev.dungeonFailed && ev.instanceClosed && ev.simulationInstanceId) {
          sharedPartyDungeonRecoveryService.notifySessionClosed(ev.simulationInstanceId);
          if (ev.partyId) {
            const updatedParty = this.partyManager.setPartyDungeonState(ev.partyId, "", "", false);
            if (updatedParty) this.sendPartyStateToMembers(updatedParty);
          }
        }
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext(
            ev.dungeonFailed ? "COLYSEUS_DUNGEON_ROOM" : "COLYSEUS_WORLD_ROOM",
            this.roomId,
            ev.eventId,
          );
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `PLAYER_DIED(${ev.characterId.slice(0, 8)})`,
            execute: async () => {
              await this.sink.persistPlayerDeath(ctx, {
                characterId: ev.characterId,
                diedAtMs: ev.diedAt,
                dungeonFailed: ev.dungeonFailed,
                dbInstanceId: ev.dbInstanceId,
                simulationInstanceId: ev.simulationInstanceId,
                instanceClosed: ev.instanceClosed,
              });
              if (ev.dungeonFailed) {
                await this.emitGameplayStateFromDb(ev.characterId, "DUNGEON_EXITED");
              }
            },
          });
        }
        const deadPlayer = this.simulation.players.get(ev.sessionId);
        const targetClient = this.clients.find((c) => c.sessionId === ev.sessionId);
        const respawnZoneName =
          getZoneDefinition(PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY)?.name ?? "Sanctuary Plaza";
        if (targetClient && deadPlayer) {
          targetClient.send(SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC, {
            characterId: ev.characterId,
            lifeState: "DEAD",
            isDead: true,
            diedAt: ev.diedAt,
            respawnAt: ev.respawnAt,
            countdownSecondsRemaining: PLAYER_RECOVERY_CONFIG.RESPAWN_COUNTDOWN_SECONDS,
            respawnZoneKey: PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY,
            respawnZoneName,
            position: {
              x: deadPlayer.x,
              y: deadPlayer.y,
              z: deadPlayer.z,
              rotationY: deadPlayer.rotY,
            },
            hp: 0,
            maxHp: deadPlayer.finalStats.maxHp,
            mp: Math.floor(deadPlayer.mp),
            maxMp: deadPlayer.finalStats.maxMp,
            killerName: ev.killerName,
            dungeonFailed: ev.dungeonFailed,
            reason: "PLAYER_DIED",
            timestamp: ev.timestamp,
          } satisfies ServerPlayerLifeStateSyncDTO);

          targetClient.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: ev.characterId,
            hp: 0,
            maxHp: deadPlayer.finalStats.maxHp,
            mp: Math.floor(deadPlayer.mp),
            maxMp: deadPlayer.finalStats.maxMp,
            isDead: true,
            isRegeneratingHp: false,
            inCombat: true,
            oocSecondsRemaining: PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS,
            regenRatePerSecond: 0,
            reason: "COMBAT_DAMAGE",
            timestamp: ev.timestamp,
          } satisfies ServerPlayerResourceSyncDTO);
        }
        break;
      }

      case "PLAYER_RESPAWNED": {
        if (ev.authenticated && ev.characterId) {
          const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId, ev.eventId);
          this.persistenceQueue.enqueue(ev.characterId, {
            eventId: ev.eventId,
            label: `PLAYER_RESPAWNED(${ev.characterId.slice(0, 8)})`,
            execute: () =>
              this.sink.persistPlayerRespawn(ctx, {
                characterId: ev.characterId,
                mapId: ev.mapId,
                zoneId: ev.zoneId,
                x: ev.x,
                y: ev.y,
                z: ev.z,
                rotY: ev.rotY,
                hp: ev.hp,
                mp: ev.mp,
              }),
          });
        }
        const respawnClient = this.clients.find((c) => c.sessionId === ev.sessionId);
        const respawnZoneName =
          getZoneDefinition(PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY)?.name ?? "Sanctuary Plaza";
        if (respawnClient) {
          respawnClient.send(SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC, {
            characterId: ev.characterId,
            lifeState: "ALIVE",
            isDead: false,
            diedAt: null,
            respawnAt: null,
            countdownSecondsRemaining: 0,
            respawnZoneKey: ev.respawnZoneKey,
            respawnZoneName,
            position: { x: ev.x, y: ev.y, z: ev.z, rotationY: ev.rotY },
            hp: ev.hp,
            maxHp: ev.maxHp,
            mp: ev.mp,
            maxMp: ev.maxMp,
            dungeonFailed: false,
            reason: ev.reason,
            timestamp: ev.timestamp,
          } satisfies ServerPlayerLifeStateSyncDTO);

          respawnClient.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: ev.characterId,
            hp: ev.hp,
            maxHp: ev.maxHp,
            mp: ev.mp,
            maxMp: ev.maxMp,
            isDead: false,
            isRegeneratingHp: false,
            inCombat: false,
            oocSecondsRemaining: 0,
            regenRatePerSecond: Number(
              (ev.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
            ),
            reason: "RESPAWN",
            timestamp: ev.timestamp,
          } satisfies ServerPlayerResourceSyncDTO);
        }
        break;
      }

      case "PLAYER_RESOURCE_CHANGED": {
        const resClient = this.clients.find((c) => c.sessionId === ev.sessionId);
        if (resClient) {
          resClient.send(SERVER_EVENT_TYPES.PLAYER_RESOURCE_SYNC, {
            characterId: ev.characterId,
            hp: ev.hp,
            maxHp: ev.maxHp,
            mp: ev.mp,
            maxMp: ev.maxMp,
            isDead: ev.isDead,
            isRegeneratingHp: ev.isRegeneratingHp,
            inCombat: ev.inCombat,
            oocSecondsRemaining: ev.oocSecondsRemaining,
            regenRatePerSecond: ev.regenRatePerSecond,
            reason: ev.reason as PlayerResourceSyncReasonDTO,
            timestamp: ev.timestamp,
          } satisfies ServerPlayerResourceSyncDTO);
        }
        break;
      }
    }
  }

  private async rollbackReservedDungeonRunQueued(
    characterId: string,
    dbInstanceId: string,
  ): Promise<void> {
    const rbCtx = createRealtimeTrustedContext(
      "COLYSEUS_DUNGEON_ROOM",
      this.roomId,
      `drb_${dbInstanceId}_${crypto.randomBytes(4).toString("hex")}`,
    );
    await this.persistenceQueue.enqueueAndWait(characterId, {
      eventId: rbCtx.eventId,
      label: `ROLLBACK_DUNGEON_RESERVATION(${dbInstanceId})`,
      execute: () =>
        this.sink.rollbackReservedDungeonRun(rbCtx, {
          characterId,
          instanceId: dbInstanceId,
        }),
    });
  }

  private async rollbackReservedPartyDungeonSessionQueued(
    leaderCharacterId: string,
    simulationInstanceId: string,
    leaderDbInstanceId: string,
  ): Promise<void> {
    const rbCtx = createRealtimeTrustedContext(
      "COLYSEUS_DUNGEON_ROOM",
      this.roomId,
      `dprb_${simulationInstanceId}_${crypto.randomBytes(4).toString("hex")}`,
    );
    await this.persistenceQueue.enqueueAndWait(leaderCharacterId, {
      eventId: rbCtx.eventId,
      label: `ROLLBACK_PARTY_DUNGEON_START(${simulationInstanceId})`,
      execute: () =>
        this.sink.rollbackReservedPartyDungeonSession(rbCtx, {
          leaderCharacterId,
          simulationInstanceId,
          leaderDbInstanceId,
        }),
    });
  }

  private async rollbackReservedPartyDungeonJoinQueued(
    simulationInstanceId: string,
    characterId: string,
    memberDbInstanceId: string,
    revokeAccess: boolean,
  ): Promise<void> {
    const rbCtx = createRealtimeTrustedContext(
      "COLYSEUS_DUNGEON_ROOM",
      this.roomId,
      `dpjrb_${memberDbInstanceId}_${crypto.randomBytes(4).toString("hex")}`,
    );
    await this.persistenceQueue.enqueueAndWait(characterId, {
      eventId: rbCtx.eventId,
      label: `ROLLBACK_PARTY_DUNGEON_JOIN(${memberDbInstanceId})`,
      execute: () =>
        this.sink.rollbackReservedPartyDungeonJoin(rbCtx, {
          simulationInstanceId,
          characterId,
          memberDbInstanceId,
          revokeAccess,
        }),
    });
  }

  private enqueuePartyDungeonJoinLock(simulationInstanceId: string, partitionKey: string): void {
    const evtId = `djlock_${simulationInstanceId}`;
    const ctx = createRealtimeTrustedContext("COLYSEUS_DUNGEON_ROOM", this.roomId, evtId);
    this.persistenceQueue.enqueue(partitionKey, {
      eventId: evtId,
      label: `PARTY_DUNGEON_JOIN_LOCKED(${simulationInstanceId})`,
      execute: () => this.sink.persistPartyDungeonJoinLocked(ctx, { simulationInstanceId }),
    });
  }

  private scheduleRecoveredBossFinalization(
    simulationInstanceId: string,
    expectedJoinedCount: number,
  ): void {
    const inst = this.simulation.dungeonSim.getInstance(simulationInstanceId);
    if (!inst || inst.state !== "ACTIVE" || !inst.bossDefeated) return;

    const existingTimer = this.pendingBossFinalizeTimers.get(simulationInstanceId);
    const allJoinedPresent = inst.participantSessionIds.size >= Math.max(1, expectedJoinedCount);
    const delayMs = allJoinedPresent ? 200 : 1200;

    if (existingTimer) {
      if (!allJoinedPresent) return;
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      this.pendingBossFinalizeTimers.delete(simulationInstanceId);
      const finalized = this.simulation.dungeonSim.finalizeBossDefeatedInstance(simulationInstanceId);
      if (finalized) {
        this.syncWorldStateToSchema();
      }
    }, delayMs);
    this.pendingBossFinalizeTimers.set(simulationInstanceId, timer);
  }

  private broadcastToInstance(dungeonInstanceId: string, type: string, payload: unknown): void {
    for (const client of this.clients) {
      const p = this.simulation.players.get(client.sessionId);
      if (p && p.dungeonInstanceId === dungeonInstanceId) {
        client.send(type, payload);
      }
    }
  }

  private sendToCharacter(characterId: string, type: string, payload: unknown): void {
    sharedNodeCoordinator.sendToCharacter(characterId, type, payload);
  }

  /**
   * Task 020-B: Strictly point-to-point authoritative Quest Progress Sync.
   * NEVER broadcasts private quest progress to other players in the room.
   * Only invoked AFTER PostgreSQL transaction commits successfully.
   */
  private emitQuestProgressSync(
    characterId: string,
    update: QuestTxUpdateResult,
    reason: QuestProgressSyncReasonDTO,
    sourceEventId?: string,
  ): void {
    const dto: ServerQuestProgressSyncDTO = {
      characterId,
      quests: update.quests,
      updatedQuestIds: update.updatedQuestIds,
      completedQuestIds: update.completedQuestIds,
      ...(sourceEventId ? { sourceEventId } : {}),
      reason,
      timestamp: Date.now(),
    };
    this.sendToCharacter(characterId, SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC, dto);

    // Task 020-C: Push updated authoritative unlock status & gameplay state point-to-point when quest changes!
    const unlockStatus = evaluateDungeonUnlockStatus("dungeon_aethelgard_ancient_ruins", update.quests);
    this.sendToCharacter(characterId, SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, unlockStatus);
    if (update.completedQuestIds.length > 0 || reason === "BOSS_DEFEATED" || reason === "DUNGEON_COMPLETED") {
      const gsReason: GameplayStateSyncReasonDTO =
        reason === "BOSS_DEFEATED"
          ? "BOSS_DEFEATED"
          : reason === "DUNGEON_COMPLETED"
            ? "DUNGEON_COMPLETED"
            : "QUEST_PROGRESS";
      void this.emitGameplayStateFromDb(
        characterId,
        gsReason,
        reason === "BOSS_DEFEATED" || reason === "DUNGEON_COMPLETED",
      );
    }
  }

  private async emitGameplayStateFromDb(
    characterId: string,
    reason: GameplayStateSyncReasonDTO,
    bossDefeatedOverride = false,
  ): Promise<void> {
    try {
      const sid = this.characterToSession.get(characterId);
      const live = sid ? this.simulation.players.get(sid) : undefined;
      const activeInst = live?.dungeonInstanceId
        ? this.simulation.dungeonSim.getInstance(live.dungeonInstanceId)
        : undefined;
      const snap = await this.sink.loadCharacterQuestAndProgression(characterId, {
        worldEntered: true,
        activeDungeonInstanceId: live?.dungeonInstanceId || null,
        bossDefeatedInActiveRun: bossDefeatedOverride || Boolean(activeInst?.bossDefeated),
      });
      if (!snap) return;
      this.sendToCharacter(characterId, SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, snap.dungeonUnlockStatus);
      this.sendToCharacter(characterId, SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC, {
        gameplayState: snap.gameplayState,
        reason,
        timestamp: Date.now(),
      } satisfies ServerGameplayStateSyncDTO);
    } catch (err) {
      console.warn(
        `[realtime] Gameplay state sync failed (room=${this.roomId}, char=${characterId.slice(0, 8)}):`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  private async syncCharacterQuestStateFromDb(
    characterId: string,
    reason: "CHARACTER_STATE_SYNC" | "RECONNECT_HYDRATE",
  ): Promise<void> {
    try {
      const sid = this.characterToSession.get(characterId);
      const live = sid ? this.simulation.players.get(sid) : undefined;
      const activeInst = live?.dungeonInstanceId
        ? this.simulation.dungeonSim.getInstance(live.dungeonInstanceId)
        : undefined;
      const [snap, liveStats] = await Promise.all([
        this.sink.loadCharacterQuestAndProgression(characterId, {
          worldEntered: true,
          activeDungeonInstanceId: live?.dungeonInstanceId || null,
          bossDefeatedInActiveRun: Boolean(activeInst?.bossDefeated),
        }),
        this.sink.loadCharacterLiveStatsAndInventory(characterId),
      ]);
      if (!snap) return;
      if (live && live.characterId === characterId) {
        live.level = snap.level;
        live.exp = snap.exp;
        live.attributePoints = snap.attributePoints;
        live.gold = snap.gold;
        if (liveStats) {
          live.baseStats = liveStats.baseStats;
          live.finalStats = liveStats.finalStats;
          live.equippedItemIds = [...liveStats.equippedItemIds];
          live.hp = Math.min(live.hp, liveStats.finalStats.maxHp);
          live.mp = Math.min(live.mp, liveStats.finalStats.maxMp);
        }
        this.syncWorldStateToSchema();
      }
      if (liveStats) {
        const now = Date.now();
        this.sendToCharacter(characterId, SERVER_EVENT_TYPES.CHARACTER_PROGRESSION_SYNC, {
          characterId,
          baseStats: {
            ...liveStats.baseStats,
            currentHp: live ? Math.round(live.hp) : liveStats.baseStats.currentHp,
            currentMp: live ? Math.floor(live.mp) : liveStats.baseStats.currentMp,
          },
          finalStats: liveStats.finalStats,
          progression: liveStats.progression,
          inventory: liveStats.inventory,
          gold: liveStats.gold,
          reason: "CHARACTER_STATE_SYNC",
          timestamp: now,
        } satisfies ServerCharacterProgressionSyncDTO);
      }
      const dto: ServerQuestProgressSyncDTO = {
        characterId,
        quests: snap.quests,
        updatedQuestIds: [],
        completedQuestIds: [],
        reason,
        timestamp: Date.now(),
      };
      this.sendToCharacter(characterId, SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC, dto);
      this.sendToCharacter(characterId, SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS, snap.dungeonUnlockStatus);
      this.sendToCharacter(characterId, SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC, {
        gameplayState: snap.gameplayState,
        reason: reason === "RECONNECT_HYDRATE" ? "RECONNECT_HYDRATE" : "CHARACTER_STATE_SYNC",
        timestamp: Date.now(),
      } satisfies ServerGameplayStateSyncDTO);
    } catch (err) {
      console.warn(
        `[realtime] Character quest sync DB read failed (room=${this.roomId}, char=${characterId.slice(0, 8)}):`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  private sendPartyMessageToMembers(party: InternalParty, type: string, payload: unknown): void {
    sharedNodeCoordinator.sendPartyMessageToMembers(party, type, payload);
  }

  private sendPartyStateToMembers(party: InternalParty): void {
    sharedNodeCoordinator.sendPartyStateToMembers(party);
  }

  private sendPartyNotificationToMembers(
    party: InternalParty,
    notification: { readonly kind: "INFO" | "SUCCESS" | "WARN"; readonly message: string; readonly timestamp: number },
  ): void {
    sharedNodeCoordinator.sendPartyNotificationToMembers(party, notification);
  }

  private syncPartyStatesFromSimulation(): void {
    if (this.partyManager.getPartyCount() === 0) return;

    // Collect authenticated players across ALL active Zone Rooms so cross-zone teammates stay ONLINE!
    const byCharId = sharedNodeCoordinator.collectAllAuthenticatedPlayers();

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
    const nowMs = Date.now();
    const tickEvents = this.partyManager.tick(nowMs);
    for (const expired of tickEvents.expiredInvitations) {
      this.sendToCharacter(expired.targetCharacterId, SERVER_EVENT_TYPES.PARTY_INVITATION_RESOLVED, {
        invitationId: expired.invitationId,
        status: "EXPIRED",
        reason: "Lời mời Party đã hết hạn.",
      });
      this.sendToCharacter(expired.inviterCharacterId, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, {
        kind: "INFO",
        message: `Lời mời gửi tới ${expired.targetName} đã hết hạn.`,
        timestamp: nowMs,
      });
    }
    for (const tr of tickEvents.leaderTransfers) {
      this.sendPartyNotificationToMembers(tr.party, {
        kind: "INFO",
        message: `Trưởng nhóm ngắt kết nối quá hạn. ${tr.newLeaderName} đã trở thành Trưởng nhóm mới.`,
        timestamp: nowMs,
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

    // Also expire timed-out transfers (rollback safely) & expired party travel requests
    const transitionTick = sharedMapTransitionManager.tick(nowMs);
    for (const expTicket of transitionTick.expiredTickets) {
      const failedDto: ServerMapTransferFailedDTO = {
        transferId: expTicket.transferId,
        code: "TRANSFER_TIMEOUT",
        message: "Quá thời gian chuyển vùng. Đã hoàn tác an toàn về khu vực hiện tại.",
        rolledBack: true,
        timestamp: nowMs,
      };
      this.sendToCharacter(expTicket.characterId, SERVER_EVENT_TYPES.MAP_TRANSFER_FAILED, failedDto);
    }
    for (const expTravel of transitionTick.expiredTravelRequests) {
      const pty = this.partyManager.getPartyById(expTravel.partyId);
      if (pty) {
        this.sendPartyMessageToMembers(pty, SERVER_EVENT_TYPES.PARTY_TRAVEL_RESOLVED, {
          travelRequestId: expTravel.travelRequestId,
          status: "EXPIRED",
          reason: "Yêu cầu di chuyển Party đã hết hạn.",
        });
      }
    }

    // Task 018: Zero-DB cross-room Guild presence broadcast (only emits when zone/online/level changes)
    sharedGuildCoordinator.syncPresenceTick();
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
      if (sp.equippedSlots !== p.equippedSlots) sp.equippedSlots = p.equippedSlots;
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

  /**
   * Task 019-I-HF: Hydrates per-character world discoveries from PostgreSQL with bounded retry.
   * Character remains blocked (DISCOVERY_NOT_READY) until hydration succeeds; failed hydration
   * never falsely marks the character ready.
   */
  private async hydratePlayerDiscoveriesWithRetry(
    client: Client,
    characterId: string,
    maxAttempts = 3,
  ): Promise<void> {
    if (this.discoveryHydrationInFlight.has(characterId)) {
      return;
    }
    this.discoveryHydrationInFlight.add(characterId);
    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const rows = await prisma.playerWorldDiscovery.findMany({
            where: { characterId },
            orderBy: { firstClaimedAt: "asc" },
          });
          this.worldInteractionSim.hydrateCharacterDiscoveries(
            characterId,
            rows.map((r) => ({
              interactableId: r.interactableId,
              floorId: r.floorId,
              mapId: r.mapId,
              zoneId: r.zoneId,
              kind: r.kind,
              count: r.count,
              firstClaimedAt: r.firstClaimedAt.toISOString(),
            })),
          );
          const liveClient = this.clients.find((c) => c.sessionId === client.sessionId);
          if (liveClient) {
            liveClient.send(
              SERVER_EVENT_TYPES.WORLD_DISCOVERY_SYNC,
              this.worldInteractionSim.getDiscoveryProgress(characterId),
            );
            liveClient.send(SERVER_EVENT_TYPES.WORLD_INTERACTABLE_STATE, {
              nodes: this.worldInteractionSim.getAllNodeSnapshots(),
            });
          }
          return;
        } catch (err) {
          console.warn(
            `[realtime] World discovery hydration attempt ${attempt}/${maxAttempts} failed for ${characterId.slice(0, 8)}:`,
            err instanceof Error ? err.message : String(err),
          );
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 150 * Math.pow(2, attempt - 1)));
          }
        }
      }
      this.worldInteractionSim.markCharacterHydrationFailed(characterId);
    } finally {
      this.discoveryHydrationInFlight.delete(characterId);
    }
  }

  private broadcastLabyrinthRaidState(): void {
    const raidId = this.simulation.defaultFloorRaidId;
    const snap = this.simulation.floorBossRaid.getSnapshot(raidId);
    if (!snap) return;

    for (const c of this.clients) {
      const p = this.simulation.players.get(c.sessionId);
      if (p && p.mapId === FLOOR_01_LABYRINTH_MAP_ID) {
        c.send(SERVER_EVENT_TYPES.RAID_STATE_SYNC, snap);
      }
    }

    if (
      snap.state === "DEFEATED" &&
      !this.finalizedFloorRaidIds.has(raidId) &&
      !this.finalizingFloorRaidIds.has(raidId)
    ) {
      this.persistActiveRaidStateIfNeeded(true);
      this.finalizingFloorRaidIds.add(raidId);
      void this.finalizeFloorBossRaidClear(raidId, snap);
    }
  }

  private persistActiveRaidStateIfNeeded(force: boolean): void {
    const raid = this.simulation.floorBossRaid.getRaid(this.simulation.defaultFloorRaidId);
    if (!raid) return;
    const stateChanged =
      raid.enraged !== this.lastPersistedEnraged || raid.bossPhase !== this.lastPersistedPhase;
    if (!force && !stateChanged && raid.state !== "ACTIVE") return;
    this.lastPersistedEnraged = raid.enraged;
    this.lastPersistedPhase = raid.bossPhase;
    void this.sink
      .saveFloorBossRaidState({
        raidId: raid.raidId,
        floorId: raid.bossConfig.floorId,
        bossId: raid.bossId,
        status: raid.state,
        bossHp: raid.bossHp,
        bossMaxHp: raid.bossMaxHp,
        bossPhase: raid.bossPhase,
        enrageTriggered: raid.enraged,
        rosterLocked: raid.rosterLocked,
        lockedParticipantIds: [...raid.lockedParticipantIds],
        bossX: raid.bossX,
        bossZ: raid.bossZ,
        aiState: raid.bossAiState,
      })
      .catch(() => {});
  }

  private async finalizeFloorBossRaidClear(
    raidId: string,
    _snap: ServerRaidStateSyncDTO,
  ): Promise<void> {
    const raid = this.simulation.floorBossRaid.getRaid(raidId);
    if (!raid) {
      this.finalizingFloorRaidIds.delete(raidId);
      return;
    }
    const eligibleCharIds = this.simulation.floorBossRaid.getEligibleRewardCharacterIds(raidId);
    const clearedByCharId = eligibleCharIds[0] ?? raid.lastValidHitCharacterId ?? null;
    const queueKey = clearedByCharId ?? raidId;

    const expGained = 1200;
    const goldGained = 500;
    const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", this.roomId);

    try {
      let result!: Awaited<ReturnType<AuthoritativeGameplaySink["persistFloorBossRaidClearInTx"]>>;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await this.persistenceQueue.enqueueAndWait(queueKey, {
            eventId: ctx.eventId,
            label: `FLOOR_BOSS_RAID_CLEAR(${raidId})`,
            execute: async () => {
              result = await this.sink.persistFloorBossRaidClearInTx(ctx, {
                raidInstanceId: raidId,
                floorId: "floor_01",
                bossId: raid.bossId,
                expGained,
                goldGained,
                clearedByCharacterId: clearedByCharId,
                participantCharacterIds: eligibleCharIds,
              });
            },
          });
          break;
        } catch (err) {
          if (attempt === 3) throw err;
          await new Promise((r) => setTimeout(r, 200 * Math.pow(2, attempt - 1)));
        }
      }

      // Only mark finalized AFTER PostgreSQL transaction commits successfully
      this.finalizedFloorRaidIds.add(raidId);

      const now = Date.now();
      const defeatedPayload: ServerRaidBossDefeatedDTO = {
        raidId,
        floorId: "floor_01",
        bossId: raid.bossId,
        bossName: raid.bossConfig.name,
        expGained: result.wonGlobalClear ? expGained : 0,
        goldGained: result.wonGlobalClear ? goldGained : 0,
        floor2Unlocked: result.floorProgression.floor2Unlocked,
        timestamp: now,
      };

      // Sync Floor Progression & end any other active Floor 1 Raids across ALL WorldRooms
      for (const room of activeRooms) {
        const roomRaidId = room.simulation.defaultFloorRaidId;
        room.simulation.floorBossRaid.markRaidClearedFromPersistence(roomRaidId);
        room.finalizedFloorRaidIds.add(roomRaidId);
        room.broadcast(SERVER_EVENT_TYPES.FLOOR_PROGRESSION_SYNC, result.floorProgression);
        room.broadcastLabyrinthRaidState();
        if (result.wonGlobalClear) {
          room.broadcast(SERVER_EVENT_TYPES.RAID_BOSS_DEFEATED, defeatedPayload);
        }
      }
    } catch (err) {
      console.error("[realtime] Failed to persist Floor Boss Raid clear after retries:", err);
    } finally {
      this.finalizingFloorRaidIds.delete(raidId);
    }
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
