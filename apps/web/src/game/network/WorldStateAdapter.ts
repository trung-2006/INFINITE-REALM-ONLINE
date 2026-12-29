import type { EnemyAIStateDTO, MovementAnimState } from "@infinite-realm/shared";

export type NetworkAuthorityMode =
  | "CONNECTING"
  | "ONLINE"
  | "RECONNECTING"
  | "DISCONNECTED"
  | "OFFLINE";

export interface AuthoritativePlayerSnapshot {
  readonly id: string;
  readonly characterId: string;
  readonly name: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly dungeonInstanceId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly rotY: number;
  readonly grounded: boolean;
  readonly animState: MovementAnimState;
  readonly hp: number;
  readonly maxHp: number;
  readonly mp: number;
  readonly maxMp: number;
  readonly level: number;
  readonly exp: number;
  readonly attributePoints: number;
  readonly gold: number;
  readonly isDead: boolean;
  readonly battleFocusRemaining: number;
  readonly equippedSlots: string;
  readonly lastProcessedSeq: number;
}

export interface AuthoritativeEnemySnapshot {
  readonly id: string;
  readonly preset: string;
  readonly name: string;
  readonly mapId: string;
  readonly dungeonInstanceId: string;
  readonly waveNumber: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly aiState: EnemyAIStateDTO;
  readonly isBoss: boolean;
  readonly bossPhase: 1 | 2 | 3;
  readonly activeSkillId: string;
}

export interface AuthoritativeLootSnapshot {
  readonly dropId: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly quantity: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ownerCharacterId: string;
  readonly dungeonInstanceId: string;
  readonly expiresAt: number;
}

export interface AuthoritativeDungeonSnapshot {
  readonly instanceId: string;
  readonly dungeonId: string;
  readonly ownerCharacterId: string;
  readonly state: string;
  readonly currentWave: number;
  readonly wavesCleared: number;
  readonly totalWaves: number;
  readonly gateSanctuaryOpen: boolean;
  readonly gateBossOpen: boolean;
  readonly bossHp: number;
  readonly bossMaxHp: number;
  readonly bossPhase: 1 | 2 | 3;
  readonly bossDefeated: boolean;
  readonly rewardClaimed: boolean;
}

export interface AuthoritativeWorldSnapshot {
  readonly serverTick: number;
  readonly serverTime: number;
  readonly mapId: string;
  readonly players: ReadonlyMap<string, AuthoritativePlayerSnapshot>;
  readonly enemies: ReadonlyMap<string, AuthoritativeEnemySnapshot>;
  readonly lootDrops: ReadonlyMap<string, AuthoritativeLootSnapshot>;
  readonly dungeons: ReadonlyMap<string, AuthoritativeDungeonSnapshot>;
}

export interface EntityCollectionDiff<T> {
  readonly added: readonly T[];
  readonly updated: readonly T[];
  readonly removedIds: readonly string[];
}

export interface WorldStateDiff {
  readonly players: EntityCollectionDiff<AuthoritativePlayerSnapshot>;
  readonly enemies: EntityCollectionDiff<AuthoritativeEnemySnapshot>;
  readonly lootDrops: EntityCollectionDiff<AuthoritativeLootSnapshot>;
  readonly dungeons: EntityCollectionDiff<AuthoritativeDungeonSnapshot>;
}

interface MapLike<T> {
  forEach?: (cb: (val: T, key: string) => void) => void;
}

interface RawWorldStateLike {
  serverTick?: number;
  serverTime?: number;
  mapId?: string;
  players?: MapLike<Record<string, unknown>>;
  enemies?: MapLike<Record<string, unknown>>;
  lootDrops?: MapLike<Record<string, unknown>>;
  dungeons?: MapLike<Record<string, unknown>>;
}

function clampPhase(v: unknown): 1 | 2 | 3 {
  const n = Number(v);
  if (n === 3) return 3;
  if (n === 2) return 2;
  return 1;
}

function computeDiff<T>(
  prevIds: Set<string>,
  nextMap: ReadonlyMap<string, T>,
): EntityCollectionDiff<T> {
  const added: T[] = [];
  const updated: T[] = [];
  const removedIds: string[] = [];

  for (const [id, item] of nextMap.entries()) {
    if (!prevIds.has(id)) {
      added.push(item);
    } else {
      updated.push(item);
    }
  }
  for (const oldId of prevIds) {
    if (!nextMap.has(oldId)) {
      removedIds.push(oldId);
    }
  }
  return { added, updated, removedIds };
}

/**
 * Pure, Babylon-free adapter that transforms raw Colyseus WorldState (MapSchemas)
 * into strongly-typed, stable-ID snapshots and computes deterministic add/update/remove diffs.
 * Guarantees zero duplicate entity tracking across reconnects or repeated snapshots.
 */
export class WorldStateAdapter {
  private prevPlayerIds = new Set<string>();
  private prevEnemyIds = new Set<string>();
  private prevLootIds = new Set<string>();
  private prevDungeonIds = new Set<string>();

  public extractSnapshot(rawState: unknown): AuthoritativeWorldSnapshot {
    const s = (rawState ?? {}) as RawWorldStateLike;
    const players = new Map<string, AuthoritativePlayerSnapshot>();
    const enemies = new Map<string, AuthoritativeEnemySnapshot>();
    const lootDrops = new Map<string, AuthoritativeLootSnapshot>();
    const dungeons = new Map<string, AuthoritativeDungeonSnapshot>();

    if (s.players && typeof s.players.forEach === "function") {
      s.players.forEach((raw, key) => {
        if (!raw) return;
        const id = String(raw.id ?? key);
        if (!id || players.has(id)) return;
        players.set(id, {
          id,
          characterId: String(raw.characterId ?? ""),
          name: String(raw.name ?? "Adventurer"),
          mapId: String(raw.mapId ?? "floor_01_aethelgard"),
          zoneId: String(raw.zoneId ?? "STARTING_CITY"),
          dungeonInstanceId: String(raw.dungeonInstanceId ?? ""),
          x: Number(raw.x ?? 0),
          y: Number(raw.y ?? 0),
          z: Number(raw.z ?? 0),
          vx: Number(raw.vx ?? 0),
          vy: Number(raw.vy ?? 0),
          vz: Number(raw.vz ?? 0),
          rotY: Number(raw.rotY ?? 0),
          grounded: Boolean(raw.grounded ?? true),
          animState: (String(raw.animState ?? "IDLE") as MovementAnimState),
          hp: Number(raw.hp ?? 100),
          maxHp: Math.max(1, Number(raw.maxHp ?? 100)),
          mp: Number(raw.mp ?? 100),
          maxMp: Math.max(1, Number(raw.maxMp ?? 100)),
          level: Math.max(1, Number(raw.level ?? 1)),
          exp: Math.max(0, Number(raw.exp ?? 0)),
          attributePoints: Math.max(0, Number(raw.attributePoints ?? 0)),
          gold: Math.max(0, Number(raw.gold ?? 0)),
          isDead: Boolean(raw.isDead ?? false),
          battleFocusRemaining: Math.max(0, Number(raw.battleFocusRemaining ?? 0)),
          equippedSlots: String(raw.equippedSlots ?? ""),
          lastProcessedSeq: Number(raw.lastProcessedSeq ?? 0),
        });
      });
    }

    if (s.enemies && typeof s.enemies.forEach === "function") {
      s.enemies.forEach((raw, key) => {
        if (!raw) return;
        const id = String(raw.id ?? key);
        if (!id || enemies.has(id)) return;
        enemies.set(id, {
          id,
          preset: String(raw.preset ?? "forest_wolf"),
          name: String(raw.name ?? "Enemy"),
          mapId: String(raw.mapId ?? "floor_01_aethelgard"),
          dungeonInstanceId: String(raw.dungeonInstanceId ?? ""),
          waveNumber: Number(raw.waveNumber ?? 0),
          x: Number(raw.x ?? 0),
          y: Number(raw.y ?? 0),
          z: Number(raw.z ?? 0),
          rotY: Number(raw.rotY ?? 0),
          hp: Math.max(0, Number(raw.hp ?? 0)),
          maxHp: Math.max(1, Number(raw.maxHp ?? 100)),
          aiState: (String(raw.aiState ?? "IDLE") as EnemyAIStateDTO),
          isBoss: Boolean(raw.isBoss ?? false),
          bossPhase: clampPhase(raw.bossPhase),
          activeSkillId: String(raw.activeSkillId ?? ""),
        });
      });
    }

    if (s.lootDrops && typeof s.lootDrops.forEach === "function") {
      s.lootDrops.forEach((raw, key) => {
        if (!raw) return;
        const dropId = String(raw.dropId ?? key);
        if (!dropId || lootDrops.has(dropId)) return;
        lootDrops.set(dropId, {
          dropId,
          itemId: String(raw.itemId ?? ""),
          itemName: String(raw.itemName ?? "Loot"),
          quantity: Math.max(1, Number(raw.quantity ?? 1)),
          x: Number(raw.x ?? 0),
          y: Number(raw.y ?? 0),
          z: Number(raw.z ?? 0),
          ownerCharacterId: String(raw.ownerCharacterId ?? ""),
          dungeonInstanceId: String(raw.dungeonInstanceId ?? ""),
          expiresAt: Number(raw.expiresAt ?? 0),
        });
      });
    }

    if (s.dungeons && typeof s.dungeons.forEach === "function") {
      s.dungeons.forEach((raw, key) => {
        if (!raw) return;
        const instanceId = String(raw.instanceId ?? key);
        if (!instanceId || dungeons.has(instanceId)) return;
        dungeons.set(instanceId, {
          instanceId,
          dungeonId: String(raw.dungeonId ?? "dungeon_aethelgard_ancient_ruins"),
          ownerCharacterId: String(raw.ownerCharacterId ?? ""),
          state: String(raw.state ?? "ACTIVE"),
          currentWave: Number(raw.currentWave ?? 1),
          wavesCleared: Number(raw.wavesCleared ?? 0),
          totalWaves: Number(raw.totalWaves ?? 3),
          gateSanctuaryOpen: Boolean(raw.gateSanctuaryOpen ?? false),
          gateBossOpen: Boolean(raw.gateBossOpen ?? false),
          bossHp: Math.max(0, Number(raw.bossHp ?? 0)),
          bossMaxHp: Math.max(1, Number(raw.bossMaxHp ?? 600)),
          bossPhase: clampPhase(raw.bossPhase),
          bossDefeated: Boolean(raw.bossDefeated ?? false),
          rewardClaimed: Boolean(raw.rewardClaimed ?? false),
        });
      });
    }

    return {
      serverTick: Number(s.serverTick ?? 0),
      serverTime: Number(s.serverTime ?? Date.now()),
      mapId: String(s.mapId ?? "floor_01_aethelgard"),
      players,
      enemies,
      lootDrops,
      dungeons,
    };
  }

  public diffSnapshot(snapshot: AuthoritativeWorldSnapshot): WorldStateDiff {
    const diff: WorldStateDiff = {
      players: computeDiff(this.prevPlayerIds, snapshot.players),
      enemies: computeDiff(this.prevEnemyIds, snapshot.enemies),
      lootDrops: computeDiff(this.prevLootIds, snapshot.lootDrops),
      dungeons: computeDiff(this.prevDungeonIds, snapshot.dungeons),
    };

    this.prevPlayerIds = new Set(snapshot.players.keys());
    this.prevEnemyIds = new Set(snapshot.enemies.keys());
    this.prevLootIds = new Set(snapshot.lootDrops.keys());
    this.prevDungeonIds = new Set(snapshot.dungeons.keys());
    return diff;
  }

  public reset(): void {
    this.prevPlayerIds.clear();
    this.prevEnemyIds.clear();
    this.prevLootIds.clear();
    this.prevDungeonIds.clear();
  }
}
