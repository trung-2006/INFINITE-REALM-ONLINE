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
  type ClientSkillIntentPayload,
  type MovementAnimState,
  type ServerBossTelegraphEventDTO,
  type ServerCombatHitEventDTO,
  type ServerRejectEventDTO,
  type ServerSkillCastEventDTO,
} from "@infinite-realm/shared";
import type { RemotePlayerSnapshot } from "./RemotePlayerManager";

const REALTIME_URL =
  (import.meta.env.VITE_REALTIME_URL as string | undefined) ?? "ws://localhost:2567";

export interface ServerLocalPlayerSnapshot {
  readonly id: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly dungeonInstanceId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly mp: number;
  readonly maxMp: number;
  readonly level: number;
  readonly exp: number;
  readonly attributePoints: number;
  readonly gold: number;
  readonly isDead: boolean;
  readonly lastProcessedSeq: number;
}

export interface ServerEnemySnapshot {
  readonly id: string;
  readonly preset: string;
  readonly name: string;
  readonly dungeonInstanceId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly aiState: string;
  readonly isBoss: boolean;
  readonly bossPhase: number;
}

export interface RealtimeClientCallbacks {
  readonly onConnectionChange?: (connected: boolean, sessionId: string | null, playerCount: number) => void;
  readonly onCombatHit?: (event: ServerCombatHitEventDTO) => void;
  readonly onSkillCast?: (event: ServerSkillCastEventDTO) => void;
  readonly onBossTelegraph?: (event: ServerBossTelegraphEventDTO) => void;
  readonly onServerReject?: (event: ServerRejectEventDTO) => void;
}

interface RawStatePlayer {
  id?: string;
  name?: string;
  mapId?: string;
  zoneId?: string;
  dungeonInstanceId?: string;
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
  animState?: string;
  hp?: number;
  maxHp?: number;
  mp?: number;
  maxMp?: number;
  level?: number;
  exp?: number;
  attributePoints?: number;
  gold?: number;
  isDead?: boolean;
  lastProcessedSeq?: number;
}

interface RawStateEnemy {
  id?: string;
  preset?: string;
  name?: string;
  dungeonInstanceId?: string;
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
  hp?: number;
  maxHp?: number;
  aiState?: string;
  isBoss?: boolean;
  bossPhase?: number;
}

interface RawWorldState {
  serverTick?: number;
  players?: Map<string, RawStatePlayer> | { forEach?: (cb: (val: RawStatePlayer, key: string) => void) => void };
  enemies?: Map<string, RawStateEnemy> | { forEach?: (cb: (val: RawStateEnemy, key: string) => void) => void };
}

/**
 * Authoritative Colyseus Realtime Client Adapter (Task 015).
 * Strictly sends ONLY validated player input/action intents (NEVER raw positions, damage, or rewards)
 * and exposes authoritative server snapshots for reconciliation, remote players, and enemies.
 */
export class RealtimeClient {
  private readonly callbacks: RealtimeClientCallbacks;
  private client: ColyseusClient | null = null;
  private room: Room | null = null;
  private connected = false;
  private disposed = false;
  private inputSeq = 0;
  private actionSeq = 0;
  private rttMs = 0;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(callbacks: RealtimeClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public async connect(token: string, characterId: string): Promise<boolean> {
    if (this.disposed) return false;
    try {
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
      this.connected = true;

      room.onMessage(SERVER_EVENT_TYPES.COMBAT_HIT, (payload: ServerCombatHitEventDTO) => {
        this.callbacks.onCombatHit?.(payload);
      });
      room.onMessage(SERVER_EVENT_TYPES.SKILL_CAST, (payload: ServerSkillCastEventDTO) => {
        this.callbacks.onSkillCast?.(payload);
      });
      room.onMessage(SERVER_EVENT_TYPES.BOSS_TELEGRAPH, (payload: ServerBossTelegraphEventDTO) => {
        this.callbacks.onBossTelegraph?.(payload);
      });
      room.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (payload: ServerRejectEventDTO) => {
        this.callbacks.onServerReject?.(payload);
      });
      room.onMessage(SERVER_EVENT_TYPES.PONG, (payload: { clientTime?: number }) => {
        if (typeof payload?.clientTime === "number") {
          this.rttMs = Math.max(0, Date.now() - payload.clientTime);
        }
      });

      room.onLeave(() => {
        this.connected = false;
        this.callbacks.onConnectionChange?.(false, null, 0);
      });

      this.pingTimer = setInterval(() => {
        if (this.connected && this.room) {
          this.room.send(CLIENT_MESSAGE_TYPES.PING, { clientTime: Date.now() });
        }
      }, 3000);

      room.onStateChange.once(() => {
        if (!this.disposed && this.connected) {
          const totalPlayers = Math.max(1, this.getRemotePlayers().length);
          this.callbacks.onConnectionChange?.(true, room.sessionId, totalPlayers);
        }
      });
      return true;
    } catch {
      this.connected = false;
      this.callbacks.onConnectionChange?.(false, null, 0);
      return false;
    }
  }

  public isConnected(): boolean {
    return this.connected && this.room !== null;
  }

  public getSessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  public getLatencyMs(): number {
    return this.rttMs;
  }

  public sendMoveInput(input: Omit<ClientMoveInputPayload, "seq" | "timestamp">): ClientMoveInputPayload | null {
    if (!this.connected || !this.room) return null;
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
    if (!this.connected || !this.room) return;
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
    if (!this.connected || !this.room) return;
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
    if (!this.connected || !this.room) return;
    const payload: ClientLootPickupPayload = { dropId };
    this.room.send(CLIENT_MESSAGE_TYPES.LOOT_PICKUP, payload);
  }

  public sendNpcInteract(npcId: string): void {
    if (!this.connected || !this.room) return;
    const payload: ClientNpcInteractPayload = { npcId };
    this.room.send(CLIENT_MESSAGE_TYPES.NPC_INTERACT, payload);
  }

  public sendDungeonEnter(dungeonId: string): void {
    if (!this.connected || !this.room) return;
    const payload: ClientDungeonEnterPayload = { dungeonId };
    this.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_ENTER, payload);
  }

  public sendDungeonExit(): void {
    if (!this.connected || !this.room) return;
    this.room.send(CLIENT_MESSAGE_TYPES.DUNGEON_EXIT, {});
  }

  public getLocalPlayerSnapshot(): ServerLocalPlayerSnapshot | null {
    if (!this.connected || !this.room) return null;
    const sid = this.room.sessionId;
    const state = this.room.state as RawWorldState | undefined;
    if (!state?.players) return null;

    let found: RawStatePlayer | undefined;
    if (typeof (state.players as Map<string, RawStatePlayer>).get === "function") {
      found = (state.players as Map<string, RawStatePlayer>).get(sid);
    } else if (typeof state.players.forEach === "function") {
      state.players.forEach((val, key) => {
        if (key === sid) found = val;
      });
    }
    if (!found) return null;

    return {
      id: found.id ?? sid,
      mapId: found.mapId ?? "floor_01_aethelgard",
      zoneId: found.zoneId ?? "STARTING_CITY",
      dungeonInstanceId: found.dungeonInstanceId ?? "",
      x: found.x ?? 0,
      y: found.y ?? 0,
      z: found.z ?? -7,
      rotY: found.rotY ?? 0,
      hp: found.hp ?? 100,
      maxHp: found.maxHp ?? 100,
      mp: found.mp ?? 100,
      maxMp: found.maxMp ?? 100,
      level: found.level ?? 1,
      exp: found.exp ?? 0,
      attributePoints: found.attributePoints ?? 0,
      gold: found.gold ?? 0,
      isDead: Boolean(found.isDead),
      lastProcessedSeq: found.lastProcessedSeq ?? 0,
    };
  }

  public getRemotePlayers(): RemotePlayerSnapshot[] {
    if (!this.connected || !this.room) return [];
    const state = this.room.state as RawWorldState | undefined;
    if (!state?.players || typeof state.players.forEach !== "function") return [];

    const out: RemotePlayerSnapshot[] = [];
    state.players.forEach((p, key) => {
      out.push({
        id: p.id ?? key,
        name: p.name ?? "Adventurer",
        level: p.level ?? 1,
        mapId: p.mapId ?? "floor_01_aethelgard",
        dungeonInstanceId: p.dungeonInstanceId ?? "",
        x: p.x ?? 0,
        y: p.y ?? 0,
        z: p.z ?? 0,
        rotY: p.rotY ?? 0,
        animState: (p.animState as MovementAnimState) ?? "IDLE",
        hp: p.hp ?? 100,
        maxHp: p.maxHp ?? 100,
        isDead: Boolean(p.isDead),
      });
    });
    return out;
  }

  public getServerEnemies(): ServerEnemySnapshot[] {
    if (!this.connected || !this.room) return [];
    const state = this.room.state as RawWorldState | undefined;
    if (!state?.enemies || typeof state.enemies.forEach !== "function") return [];

    const out: ServerEnemySnapshot[] = [];
    state.enemies.forEach((e, key) => {
      out.push({
        id: e.id ?? key,
        preset: e.preset ?? "forest_wolf",
        name: e.name ?? "Enemy",
        dungeonInstanceId: e.dungeonInstanceId ?? "",
        x: e.x ?? 0,
        y: e.y ?? 0,
        z: e.z ?? 0,
        rotY: e.rotY ?? 0,
        hp: e.hp ?? 100,
        maxHp: e.maxHp ?? 100,
        aiState: e.aiState ?? "IDLE",
        isBoss: Boolean(e.isBoss),
        bossPhase: e.bossPhase ?? 1,
      });
    });
    return out;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.room) {
      void this.room.leave(true).catch(() => {});
      this.room = null;
    }
    this.client = null;
    this.connected = false;
  }
}
