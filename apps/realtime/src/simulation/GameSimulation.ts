import crypto from "node:crypto";
import {
  FLOOR_01_LABYRINTH_MAP_ID,
  FLOOR_01_LABYRINTH_SPAWN,
  getDefaultSpawnForZone,
  getZoneDefinition,
  PLAYER_RECOVERY_CONFIG,
  resolveLabyrinthZoneAt,
  TRANSITION_CONSTANTS,
  type CanonicalFloor1ZoneKey,
  type ClientAttackIntentPayload,
  type ClientLootPickupPayload,
  type ClientMoveInputPayload,
  type ClientNpcInteractPayload,
  type ClientSkillIntentPayload,
  type FullCharacterSnapshotDTO,
} from "@infinite-realm/shared";
import {
  computeSimFinalStats,
  OVERWORLD_ENEMY_SPECS,
  PROGRESSION_RULES,
  resolveZoneAt,
  SIM_NPC_LOCATIONS,
} from "../config/WorldSimulationConfig.js";
import type { GameplayEventBus } from "../events/GameplayEventBus.js";
import { CombatValidator } from "../validation/CombatValidator.js";
import { MovementValidator } from "../validation/MovementValidator.js";
import { CombatSimulation, type AttackAttemptResult } from "./CombatSimulation.js";
import { DungeonSimulation } from "./DungeonSimulation.js";
import { EnemySimulation } from "./EnemySimulation.js";
import { FloorBossRaidSimulation } from "./FloorBossRaidSimulation.js";
import { MovementSimulation } from "./MovementSimulation.js";
import { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";
import type {
  SimDungeonInstance,
  SimEnemy,
  SimLootDrop,
  SimPlayer,
  SimProjectile,
} from "./SimEntities.js";
import { SkillSimulation, type SkillCastResult } from "./SkillSimulation.js";

/**
 * Master Authoritative Game Simulation (100% decoupled from Colyseus networking).
 * Runs at fixed 20 Hz ticks, owns all players, enemies, loot drops, projectiles,
 * and dungeon instances, and emits uniquely-ID'd GameplayEvents for networking & persistence.
 */
export class GameSimulation {
  public readonly eventBus: GameplayEventBus;
  public readonly overworldPhysics: ServerPhysicsWorld;
  public readonly labyrinthPhysics: ServerPhysicsWorld;
  public readonly players = new Map<string, SimPlayer>();
  public readonly enemies = new Map<string, SimEnemy>();
  public readonly lootDrops = new Map<string, SimLootDrop>();
  public readonly projectiles: SimProjectile[] = [];

  private readonly movementValidator = new MovementValidator();
  private readonly combatValidator = new CombatValidator();
  private readonly movementSim = new MovementSimulation();
  private readonly combatSim: CombatSimulation;
  private readonly skillSim: SkillSimulation;
  private readonly enemySim: EnemySimulation;
  public readonly dungeonSim: DungeonSimulation;
  public readonly floorBossRaid: FloorBossRaidSimulation;
  public readonly defaultFloorRaidId: string;
  public readonly instanceKey: string;
  public readonly zoneKey: CanonicalFloor1ZoneKey | null;

  constructor(
    eventBus: GameplayEventBus,
    options: { readonly instanceKey?: string; readonly zoneKey?: CanonicalFloor1ZoneKey | null } = {},
  ) {
    this.eventBus = eventBus;
    this.instanceKey = options.instanceKey ?? TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY;
    this.defaultFloorRaidId = `raid_floor_01_${this.instanceKey}`;
    this.zoneKey = options.zoneKey ?? null;
    this.overworldPhysics = ServerPhysicsWorld.createOverworldFloor1();
    this.labyrinthPhysics = ServerPhysicsWorld.createLabyrinthFloor1();
    this.combatSim = new CombatSimulation(this.combatValidator, eventBus);
    this.skillSim = new SkillSimulation(this.combatValidator, this.combatSim, eventBus);
    this.enemySim = new EnemySimulation(this.combatSim);
    this.dungeonSim = new DungeonSimulation(this.combatSim, eventBus);
    this.floorBossRaid = new FloorBossRaidSimulation(this.combatSim);
    this.floorBossRaid.createRaid(this.defaultFloorRaidId);
    this.combatSim.setOnPlayerDeath((player) =>
      this.dungeonSim.failParticipantOnDeath(player, this.enemies, this.lootDrops),
    );

    this.spawnOverworldEnemies();
  }

  private spawnOverworldEnemies(): void {
    // Configuration-driven spawning: sharded zone rooms ONLY spawn enemies belonging to that zone!
    const allowedIds =
      this.zoneKey && this.instanceKey !== TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY
        ? new Set(getZoneDefinition(this.zoneKey)?.enemySpawnIds ?? [])
        : null;

    for (const spec of OVERWORLD_ENEMY_SPECS) {
      if (allowedIds && !allowedIds.has(spec.id)) {
        continue;
      }
      this.enemies.set(spec.id, {
        id: spec.id,
        spec,
        dungeonInstanceId: "",
        waveNumber: 0,
        x: spec.x,
        y: 0,
        z: spec.z,
        rotY: spec.rotY,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        aiState: "IDLE",
        targetSessionId: null,
        attackCooldownRemaining: 0,
        hurtTimer: 0,
        respawnTimer: 0,
        patrolTimer: 1.5,
        patrolTargetX: spec.x,
        patrolTargetZ: spec.z,
        deathCycle: 0,
        bossPhase: 1,
        bossSkillCooldowns: {},
        activeSkillId: "",
      });
    }
  }

  public getPhysicsForInstance(dungeonInstanceId: string): ServerPhysicsWorld {
    if (!dungeonInstanceId) return this.overworldPhysics;
    return this.dungeonSim.getInstance(dungeonInstanceId)?.physics ?? this.overworldPhysics;
  }

  public addAuthenticatedPlayer(
    sessionId: string,
    character: FullCharacterSnapshotDTO,
    transferOverride?: {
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
    },
  ): SimPlayer {
    const equippedItemIds = character.equipment.map((e) => e.itemId);
    const equippedSlots = character.equipment
      .map((e) => `${e.slot}:${e.itemId}`)
      .sort()
      .join(",");
    const finalStats = computeSimFinalStats(character.baseStats, equippedItemIds);
    const zoneDefaultSpawn =
      this.zoneKey && this.instanceKey !== TRANSITION_CONSTANTS.DEFAULT_SHARED_INSTANCE_KEY
        ? getDefaultSpawnForZone(this.zoneKey)
        : null;

    const safeX =
      transferOverride?.x ??
      (zoneDefaultSpawn
        ? zoneDefaultSpawn.position.x
        : character.mapId === "dungeon_aethelgard_ruins"
          ? 0
          : character.position.x);
    const rawSafeY =
      transferOverride?.y ??
      (zoneDefaultSpawn
        ? zoneDefaultSpawn.position.y
        : character.mapId === "dungeon_aethelgard_ruins"
          ? 0
          : character.position.y);
    const safeZ =
      transferOverride?.z ??
      (zoneDefaultSpawn
        ? zoneDefaultSpawn.position.z
        : character.mapId === "dungeon_aethelgard_ruins"
          ? -7
          : character.position.z);
    const resolvedMapId = transferOverride?.mapId ?? "floor_01_aethelgard";
    const safeY =
      resolvedMapId === "floor_01_aethelgard" && !transferOverride && !zoneDefaultSpawn
        ? Math.max(rawSafeY, this.overworldPhysics.getGroundHeightAt(safeX, safeZ, rawSafeY))
        : rawSafeY;
    const safeRotY = transferOverride?.rotY ?? zoneDefaultSpawn?.rotationY ?? character.position.rotationY;
    const resolvedZoneId =
      transferOverride?.legacyZoneId ??
      zoneDefaultSpawn?.legacyZoneId ??
      resolveZoneAt("floor_01_aethelgard", safeX, safeZ);

    const now = Date.now();
    const persistedDead = transferOverride
      ? transferOverride.isDead
      : character.baseStats.currentHp <= 0 || Boolean(character.baseStats.diedAt);
    const countdownMs = PLAYER_RECOVERY_CONFIG.RESPAWN_COUNTDOWN_SECONDS * 1000;
    const initialDiedAt = persistedDead
      ? character.baseStats.diedAt
        ? new Date(character.baseStats.diedAt).getTime()
        : now
      : null;
    const initialRespawnAt = initialDiedAt !== null ? initialDiedAt + countdownMs : null;

    const initialHp = persistedDead
      ? 0
      : Math.min(finalStats.maxHp, Math.max(0, transferOverride?.hp ?? character.baseStats.currentHp));
    const initialMp = Math.min(
      finalStats.maxMp,
      Math.max(0, transferOverride?.mp ?? character.baseStats.currentMp),
    );

    const player: SimPlayer = {
      sessionId,
      userId: character.userId,
      characterId: character.id,
      authenticated: true,
      name: character.name,
      mapId: transferOverride?.mapId ?? "floor_01_aethelgard",
      zoneId: resolvedZoneId,
      instanceKey: this.instanceKey,
      dungeonInstanceId: "",
      x: safeX,
      y: safeY,
      z: safeZ,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: safeRotY,
      grounded: true,
      animState: "IDLE",
      baseStats: { ...character.baseStats },
      equippedItemIds,
      equippedSlots,
      finalStats,
      hp: initialHp,
      mp: initialMp,
      level: transferOverride?.level ?? character.progression.level,
      exp: transferOverride?.exp ?? character.progression.exp,
      attributePoints: transferOverride?.attributePoints ?? character.progression.attributePoints,
      gold: transferOverride?.gold ?? character.gold,
      isDead: persistedDead,
      diedAt: initialDiedAt,
      respawnAt: initialRespawnAt,
      dungeonFailedOnDeath: false,
      lastCombatAt: 0,
      hpRegenCarry: 0,
      isRegeneratingHp: false,
      regenPersistTimer: 0,
      lastSyncedHp: Math.round(initialHp),
      lastSyncedMp: Math.floor(initialMp),
      lastSyncedRegen: false,
      lastResourceSyncAt: now,
      resourceRevision: 0,
      attackCooldownRemaining: 0,
      skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
      unlockedSkillIds: [...character.progression.unlockedSkillIds],
      battleFocusRemaining: transferOverride?.battleFocusRemaining ?? 0,
      effectiveStatMultiplier: 1.0,
      lastProcessedSeq: 0,
      pendingInput: null,
      jumpQueued: false,
      checkpointTimer: 0,
      joinedAt: now,
      disconnected: false,
    };
    this.players.set(sessionId, player);

    // If the player died prior to disconnect and the 5s countdown has already elapsed,
    // immediately complete authoritative respawn to Sanctuary Plaza (0, 0, -7).
    if (player.isDead && player.respawnAt !== null && now >= player.respawnAt) {
      this.completePlayerRespawn(player, now, "RECONNECT_RESPAWNED");
    }

    return player;
  }

  /**
   * Backward-compatible guest presence for legacy Task 003 multiplayer smoke tests.
   * Guest players have ZERO database write/reward authority (`authenticated = false`).
   */
  public addGuestPlayer(sessionId: string, name: string): SimPlayer {
    const baseStats = { str: 10, vit: 10, agi: 10, dex: 10, currentHp: 100, currentMp: 100 };
    const finalStats = computeSimFinalStats(baseStats, []);
    const player: SimPlayer = {
      sessionId,
      userId: "",
      characterId: "",
      authenticated: false,
      name: name.trim() || `Adventurer-${sessionId.slice(0, 6)}`,
      mapId: "floor_01_aethelgard",
      zoneId: "STARTING_CITY",
      instanceKey: this.instanceKey,
      dungeonInstanceId: "",
      x: 0,
      y: 0,
      z: -7,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: 0,
      grounded: true,
      animState: "IDLE",
      baseStats,
      equippedItemIds: [],
      equippedSlots: "",
      finalStats,
      hp: finalStats.maxHp,
      mp: finalStats.maxMp,
      level: 1,
      exp: 0,
      attributePoints: 0,
      gold: 0,
      isDead: false,
      diedAt: null,
      respawnAt: null,
      dungeonFailedOnDeath: false,
      lastCombatAt: 0,
      hpRegenCarry: 0,
      isRegeneratingHp: false,
      regenPersistTimer: 0,
      lastSyncedHp: finalStats.maxHp,
      lastSyncedMp: finalStats.maxMp,
      lastSyncedRegen: false,
      lastResourceSyncAt: Date.now(),
      resourceRevision: 0,
      attackCooldownRemaining: 0,
      skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
      unlockedSkillIds: [],
      battleFocusRemaining: 0,
      effectiveStatMultiplier: 1.0,
      lastProcessedSeq: 0,
      pendingInput: null,
      jumpQueued: false,
      checkpointTimer: 0,
      joinedAt: Date.now(),
      disconnected: false,
    };
    this.players.set(sessionId, player);
    return player;
  }

  public removePlayer(
    sessionId: string,
    options?: { readonly preserveDungeonRun?: boolean },
  ): void {
    const player = this.players.get(sessionId);
    if (!player) return;

    if (player.authenticated && !player.dungeonInstanceId) {
      this.emitCheckpoint(player);
    }
    if (player.dungeonInstanceId) {
      if (options?.preserveDungeonRun) {
        this.dungeonSim.detachSessionForReconnect(player);
      } else {
        this.dungeonSim.exitInstance(player, this.enemies, this.lootDrops);
      }
    }

    // Clear enemy aggro referencing removed player
    for (const enemy of this.enemies.values()) {
      if (enemy.targetSessionId === sessionId) {
        enemy.targetSessionId = null;
      }
    }

    this.players.delete(sessionId);
  }

  public applyMoveInput(
    sessionId: string,
    payload: ClientMoveInputPayload,
  ): { readonly ok: true } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player) {
      return { ok: false, code: "PLAYER_NOT_FOUND", message: "Người chơi chưa tham gia phòng." };
    }
    if (player.isDead) {
      player.pendingInput = null;
      player.vx = 0;
      player.vz = 0;
      return {
        ok: false,
        code: "PLAYER_DEAD",
        message: "Không thể di chuyển khi nhân vật đã tử trận.",
      };
    }
    const res = this.movementValidator.validateAndNormalize(payload, player.lastProcessedSeq);
    if (!res.ok) return res;

    player.lastProcessedSeq = res.input.seq;
    player.pendingInput = res.input;
    if (res.input.jump && player.grounded) {
      player.jumpQueued = true;
    }
    return { ok: true };
  }

  public handleAttackIntent(
    sessionId: string,
    payload: ClientAttackIntentPayload,
    rng?: () => number,
  ): AttackAttemptResult {
    const player = this.players.get(sessionId);
    if (!player) {
      return { ok: false, code: "PLAYER_NOT_FOUND", message: "Người chơi không tồn tại." };
    }
    const result = this.combatSim.executeNormalAttack({
      player,
      facingYaw: payload.facingYaw,
      targetEnemyId: payload.targetEnemyId,
      enemies: this.enemies.values(),
      physics: this.getPhysicsForInstance(player.dungeonInstanceId),
      lootDrops: this.lootDrops,
      onEnemyDeath: (enemy) => this.dungeonSim.onEnemyKilled(enemy, this.enemies),
      rng,
    });
    if (result.ok && player.dungeonInstanceId) {
      this.dungeonSim.lockInstanceJoin(player.dungeonInstanceId);
    }
    return result;
  }

  public handleSkillIntent(
    sessionId: string,
    payload: ClientSkillIntentPayload,
    rng?: () => number,
  ): SkillCastResult {
    const player = this.players.get(sessionId);
    if (!player) {
      return { ok: false, code: "PLAYER_NOT_FOUND", message: "Người chơi không tồn tại." };
    }
    const result = this.skillSim.executeSkill({
      player,
      slot: payload.slot,
      facingYaw: payload.facingYaw,
      targetEnemyId: payload.targetEnemyId,
      enemies: this.enemies.values(),
      projectiles: this.projectiles,
      physics: this.getPhysicsForInstance(player.dungeonInstanceId),
      lootDrops: this.lootDrops,
      onEnemyDeath: (enemy) => this.dungeonSim.onEnemyKilled(enemy, this.enemies),
      rng,
    });
    if (result.ok && player.dungeonInstanceId && payload.slot !== 4) {
      this.dungeonSim.lockInstanceJoin(player.dungeonInstanceId);
    }
    return result;
  }

  public handleLootPickup(
    sessionId: string,
    payload: ClientLootPickupPayload,
  ): { readonly ok: true; readonly drop: SimLootDrop } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player || player.isDead) {
      return { ok: false, code: "PLAYER_CANNOT_PICKUP", message: "Không thể nhặt vật phẩm lúc này." };
    }
    const drop = this.lootDrops.get(payload.dropId);
    if (!drop || drop.claimed) {
      return { ok: false, code: "LOOT_UNAVAILABLE", message: "Vật phẩm đã được nhặt hoặc không tồn tại." };
    }
    if (drop.dungeonInstanceId !== player.dungeonInstanceId) {
      return { ok: false, code: "LOOT_WRONG_INSTANCE", message: "Vật phẩm không nằm trong khu vực hiện tại." };
    }

    const now = Date.now();
    if (now > drop.expiresAt) {
      this.lootDrops.delete(drop.dropId);
      return { ok: false, code: "LOOT_EXPIRED", message: "Vật phẩm đã biến mất." };
    }

    // Loot ownership lock: killer has exclusive rights for 15s (prevents ninja-loot race)
    if (
      drop.ownerCharacterId &&
      now < drop.ownerLockUntil &&
      player.characterId !== drop.ownerCharacterId
    ) {
      return {
        ok: false,
        code: "LOOT_OWNED_BY_OTHER",
        message: "Vật phẩm đang thuộc quyền ưu tiên của người hạ quái.",
      };
    }

    const dist = Math.hypot(player.x - drop.x, player.z - drop.z);
    if (dist > PROGRESSION_RULES.lootPickupRange) {
      return { ok: false, code: "LOOT_OUT_OF_RANGE", message: "Bạn đứng quá xa vật phẩm để nhặt." };
    }

    // Atomic single-thread simulation claim (guarantees zero race duplication across 2 clients!)
    drop.claimed = true;
    this.lootDrops.delete(drop.dropId);

    this.eventBus.emit({
      type: "LOOT_CLAIMED",
      eventId: `lclaim_${drop.dropId}`,
      dropId: drop.dropId,
      claimerSessionId: player.sessionId,
      claimerCharacterId: player.characterId,
      claimerAuthenticated: player.authenticated,
      itemId: drop.itemId,
      itemName: drop.itemName,
      quantity: drop.quantity,
      dungeonInstanceId: drop.dungeonInstanceId,
      timestamp: now,
    });

    return { ok: true, drop };
  }

  public handleNpcInteract(
    sessionId: string,
    payload: ClientNpcInteractPayload,
  ): { readonly ok: true } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player || player.isDead || player.dungeonInstanceId) {
      return { ok: false, code: "CANNOT_INTERACT_NPC", message: "Không thể nói chuyện với NPC lúc này." };
    }
    const npc = SIM_NPC_LOCATIONS[payload.npcId];
    if (!npc) {
      return { ok: false, code: "NPC_NOT_FOUND", message: "NPC không tồn tại." };
    }
    const dist = Math.hypot(player.x - npc.x, player.z - npc.z);
    if (dist > (npc.interactRange ?? PROGRESSION_RULES.npcInteractRange)) {
      return { ok: false, code: "NPC_OUT_OF_RANGE", message: "Bạn đứng quá xa NPC." };
    }
    if (!this.overworldPhysics.hasLineOfSightXZ(player.x, player.z, npc.x, npc.z)) {
      return { ok: false, code: "NPC_LOS_BLOCKED", message: "Không thể tương tác NPC xuyên tường." };
    }

    this.eventBus.emit({
      type: "NPC_INTERACT",
      eventId: `npc_${player.characterId || player.sessionId}_${npc.id}_${crypto.randomBytes(4).toString("hex")}`,
      sessionId: player.sessionId,
      characterId: player.characterId,
      authenticated: player.authenticated,
      npcId: npc.id,
      timestamp: Date.now(),
    });
    return { ok: true };
  }

  public handleDungeonEnter(
    sessionId: string,
    dungeonId: string,
    recovered?: {
      readonly instanceId: string;
      readonly wavesCleared: number;
      readonly bossDefeated?: boolean;
    },
  ): { readonly ok: true; readonly instance: SimDungeonInstance } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player || player.isDead) {
      return { ok: false, code: "CANNOT_ENTER_DUNGEON", message: "Không thể vào Dungeon lúc này." };
    }
    if (player.dungeonInstanceId) {
      return {
        ok: false,
        code: "ALREADY_IN_DUNGEON",
        message: "Bạn đang ở trong một phiên Dungeon. Không thể vào Dungeon hai lần cùng một lượt.",
      };
    }
    if (dungeonId !== "dungeon_aethelgard_ancient_ruins") {
      return { ok: false, code: "DUNGEON_NOT_FOUND", message: `Dungeon "${dungeonId}" không tồn tại.` };
    }
    const instance = this.dungeonSim.startInstance({
      player,
      dungeonId,
      enemies: this.enemies,
      recoveredInstanceId: recovered?.instanceId,
      recoveredWavesCleared: recovered?.wavesCleared,
      recoveredBossDefeated: recovered?.bossDefeated,
    });
    return { ok: true, instance };
  }

  public handlePartyDungeonStart(
    leaderSessionId: string,
    dungeonId: string,
    partyId: string,
    partyMemberCharacterIds: readonly string[],
    reservedInstanceId?: string,
  ): { readonly ok: true; readonly instance: SimDungeonInstance } | { readonly ok: false; readonly code: string; readonly message: string } {
    const leader = this.players.get(leaderSessionId);
    if (!leader || leader.isDead || !leader.authenticated) {
      return { ok: false, code: "CANNOT_ENTER_DUNGEON", message: "Trưởng nhóm không thể khởi tạo Party Dungeon lúc này." };
    }
    if (leader.dungeonInstanceId) {
      return {
        ok: false,
        code: "ALREADY_IN_DUNGEON",
        message: "Trưởng nhóm đang ở trong một Dungeon khác.",
      };
    }
    if (dungeonId !== "dungeon_aethelgard_ancient_ruins") {
      return { ok: false, code: "DUNGEON_NOT_FOUND", message: `Dungeon "${dungeonId}" không tồn tại.` };
    }
    const instance = this.dungeonSim.startInstance({
      player: leader,
      dungeonId,
      enemies: this.enemies,
      recoveredInstanceId: reservedInstanceId,
      partyId,
      allowedPartyCharacterIds: partyMemberCharacterIds,
    });
    return { ok: true, instance };
  }

  public handlePartyDungeonJoin(
    sessionId: string,
    instanceId: string,
    playerPartyId: string | null,
  ): { readonly ok: true; readonly instance: SimDungeonInstance } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player || !player.authenticated) {
      return { ok: false, code: "PARTY_AUTH_REQUIRED", message: "Cần nhân vật đã xác thực để vào Party Dungeon." };
    }
    return this.dungeonSim.joinPartyInstance({
      player,
      instanceId,
      playerPartyId,
    });
  }

  public handleRecoveredPartyParticipantAttach(
    sessionId: string,
    simulationInstanceId: string,
    dbInstanceId: string,
  ): { readonly ok: true; readonly instance: SimDungeonInstance } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player || !player.authenticated) {
      return {
        ok: false,
        code: "PARTY_AUTH_REQUIRED",
        message: "Cần nhân vật đã xác thực để khôi phục vào Party Dungeon.",
      };
    }
    return this.dungeonSim.reattachRecoveredPartyParticipant({
      player,
      instanceId: simulationInstanceId,
      dbInstanceId,
      players: this.players,
    });
  }

  public handleDungeonExit(sessionId: string): {
    readonly exited: boolean;
    readonly instanceClosed: boolean;
    readonly partyId: string | null;
  } {
    const player = this.players.get(sessionId);
    if (!player) return { exited: false, instanceClosed: false, partyId: null };
    return this.dungeonSim.exitInstance(player, this.enemies, this.lootDrops);
  }

  public handlePlayerRespawn(
    sessionId: string,
    now = Date.now(),
  ):
    | { readonly ok: true }
    | {
        readonly ok: false;
        readonly code: string;
        readonly message: string;
        readonly countdownSecondsRemaining?: number;
      } {
    const player = this.players.get(sessionId);
    if (!player) {
      return { ok: false, code: "PLAYER_NOT_FOUND", message: "Không tìm thấy phiên nhân vật." };
    }
    if (!player.isDead) {
      return {
        ok: false,
        code: "PLAYER_NOT_DEAD",
        message: "Nhân vật hiện đang còn sống, không cần hồi sinh.",
      };
    }
    if (player.respawnAt !== null && now < player.respawnAt) {
      const remaining = Math.max(0.1, Number(((player.respawnAt - now) / 1000).toFixed(1)));
      return {
        ok: false,
        code: "RESPAWN_COUNTDOWN_ACTIVE",
        message: `Chưa hết thời gian đếm ngược hồi sinh (${remaining}s còn lại).`,
        countdownSecondsRemaining: remaining,
      };
    }
    this.completePlayerRespawn(player, now, "PLAYER_RESPAWNED");
    return { ok: true };
  }

  public completePlayerRespawn(
    player: SimPlayer,
    now = Date.now(),
    reason: "PLAYER_RESPAWNED" | "RECONNECT_RESPAWNED" = "PLAYER_RESPAWNED",
  ): void {
    if (player.dungeonInstanceId) {
      this.dungeonSim.failParticipantOnDeath(player, this.enemies, this.lootDrops);
    }

    const canonicalSpawn = getDefaultSpawnForZone(PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY);
    const spawnPos = canonicalSpawn?.position ?? { x: 0, y: 0, z: -7 };
    const spawnRotY = canonicalSpawn?.rotationY ?? 0;
    const legacyZoneId = canonicalSpawn?.legacyZoneId ?? "STARTING_CITY";

    player.isDead = false;
    player.diedAt = null;
    player.respawnAt = null;
    player.dungeonFailedOnDeath = false;
    player.hp = player.finalStats.maxHp;
    player.mp = player.finalStats.maxMp;
    player.lastCombatAt = 0;
    player.hpRegenCarry = 0;
    player.isRegeneratingHp = false;
    player.regenPersistTimer = 0;
    player.x = spawnPos.x;
    player.y = spawnPos.y;
    player.z = spawnPos.z;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.rotY = spawnRotY;
    player.grounded = true;
    player.animState = "IDLE";
    player.mapId = "floor_01_aethelgard";
    player.zoneId = legacyZoneId;
    player.lastSyncedHp = Math.round(player.hp);
    player.lastSyncedMp = Math.floor(player.mp);
    player.lastSyncedRegen = false;
    player.lastResourceSyncAt = now;
    player.resourceRevision += 1;

    // Clear any lingering enemy aggro targeting this player
    for (const enemy of this.enemies.values()) {
      if (enemy.targetSessionId === player.sessionId) {
        enemy.targetSessionId = null;
      }
    }

    this.eventBus.emit({
      type: "PLAYER_RESPAWNED",
      eventId: `presp_${player.characterId || player.sessionId}_${now}`,
      sessionId: player.sessionId,
      characterId: player.characterId,
      authenticated: player.authenticated,
      mapId: player.mapId,
      zoneId: player.zoneId,
      respawnZoneKey: PLAYER_RECOVERY_CONFIG.RESPAWN_ZONE_KEY,
      x: player.x,
      y: player.y,
      z: player.z,
      rotY: player.rotY,
      hp: player.hp,
      maxHp: player.finalStats.maxHp,
      mp: player.mp,
      maxMp: player.finalStats.maxMp,
      reason,
      timestamp: now,
    });
  }

  /**
   * Executes one fixed-timestep authoritative simulation tick (default 50ms / 20 Hz).
   * Strictly synchronous — ZERO database I/O ever blocks this tick!
   */
  public step(dt: number, nowOverride?: number): void {
    const now = nowOverride ?? Date.now();
    const oocDelayMs = PLAYER_RECOVERY_CONFIG.HP_REGEN_OOC_DELAY_SECONDS * 1000;
    const regenPersistIntervalSec = PLAYER_RECOVERY_CONFIG.HP_REGEN_PERSIST_INTERVAL_MS / 1000;

    // 1. Step all players (movement, gravity, collisions, resources, auto-respawn, checkpoints)
    for (const player of this.players.values()) {
      if (player.isDead && !player.disconnected && player.respawnAt !== null && now >= player.respawnAt) {
        this.completePlayerRespawn(player, now, "PLAYER_RESPAWNED");
      }

      const prevHp = Math.round(player.hp);
      const prevMp = Math.floor(player.mp);
      const prevRegen = player.isRegeneratingHp;

      const physics =
        player.mapId === FLOOR_01_LABYRINTH_MAP_ID
          ? this.labyrinthPhysics
          : this.getPhysicsForInstance(player.dungeonInstanceId);
      this.movementSim.stepPlayer(player, physics, dt);
      if (player.mapId === FLOOR_01_LABYRINTH_MAP_ID) {
        player.zoneId = resolveLabyrinthZoneAt(player.x, player.z);
      }
      this.skillSim.tickPlayerResources(player, dt, now);

      const curHp = Math.round(player.hp);
      const curMp = Math.floor(player.mp);
      const curRegen = player.isRegeneratingHp;

      // Persist OOC HP regen cleanly on throttled milestone or upon reaching Max HP (zero SQL per frame!)
      if (player.authenticated && !player.disconnected && !player.isDead) {
        if (curHp > prevHp) {
          player.regenPersistTimer += dt;
          const reachedFull = curHp >= player.finalStats.maxHp;
          if (reachedFull || player.regenPersistTimer >= regenPersistIntervalSec) {
            player.regenPersistTimer = 0;
            if (!player.dungeonInstanceId) {
              this.emitCheckpoint(player);
            }
          }
        } else if (!curRegen) {
          player.regenPersistTimer = 0;
        }
      }

      // Emit private throttled resource sync when HP/MP/regen state changes
      const stateFlipped = curRegen !== player.lastSyncedRegen || (curHp === player.finalStats.maxHp && player.lastSyncedHp < player.finalStats.maxHp);
      const vitalsChanged = curHp !== player.lastSyncedHp || curMp !== player.lastSyncedMp;
      if (!player.disconnected && (stateFlipped || (vitalsChanged && now - player.lastResourceSyncAt >= 500))) {
        const elapsedCombatMs = player.lastCombatAt > 0 ? Math.max(0, now - player.lastCombatAt) : oocDelayMs;
        const inCombat = player.lastCombatAt > 0 && elapsedCombatMs < oocDelayMs;
        const oocSecondsRemaining = inCombat ? Number(((oocDelayMs - elapsedCombatMs) / 1000).toFixed(1)) : 0;
        player.lastSyncedHp = curHp;
        player.lastSyncedMp = curMp;
        player.lastSyncedRegen = curRegen;
        player.lastResourceSyncAt = now;
        this.eventBus.emit({
          type: "PLAYER_RESOURCE_CHANGED",
          eventId: `pres_${player.sessionId}_${now}`,
          sessionId: player.sessionId,
          characterId: player.characterId,
          hp: curHp,
          maxHp: player.finalStats.maxHp,
          mp: curMp,
          maxMp: player.finalStats.maxMp,
          isDead: player.isDead,
          isRegeneratingHp: curRegen,
          inCombat,
          oocSecondsRemaining,
          regenRatePerSecond: Number(
            (player.finalStats.maxHp * PLAYER_RECOVERY_CONFIG.HP_REGEN_PERCENT_PER_SECOND).toFixed(2),
          ),
          reason: curHp > prevHp || curRegen || prevRegen ? "OOC_HP_REGEN" : "MP_REGEN",
          timestamp: now,
        });
      }

      if (player.authenticated && !player.disconnected && !player.dungeonInstanceId) {
        player.checkpointTimer += dt;
        if (player.checkpointTimer >= 8.0) {
          player.checkpointTimer = 0;
          this.emitCheckpoint(player);
        }
      }
    }

    // 2. Step projectiles (Arcane Bolt movement + wall collision + enemy hit)
    this.skillSim.stepProjectiles({
      projectiles: this.projectiles,
      players: this.players,
      enemies: this.enemies,
      getPhysics: (instId) => this.getPhysicsForInstance(instId),
      lootDrops: this.lootDrops,
      onEnemyDeath: (enemy) => this.dungeonSim.onEnemyKilled(enemy, this.enemies),
      dt,
    });

    // 3. Step all non-boss enemies (7-state AI FSM + archetype coordination + melee + respawn)
    for (const enemy of this.enemies.values()) {
      if (enemy.spec.isBoss) continue;
      const physics = this.getPhysicsForInstance(enemy.dungeonInstanceId);
      this.enemySim.stepEnemy(enemy, this.players.values(), physics, dt, this.enemies.values());
    }

    // 4. Step Dungeon bosses & Floor 1 Tower Raid Boss
    this.dungeonSim.stepBossesAndTelegraphs(this.enemies, this.players, dt);
    this.floorBossRaid.step(this.defaultFloorRaidId, dt, now);

    // 5. Expire old unclaimed ground loot drops
    for (const [dropId, drop] of this.lootDrops.entries()) {
      if (now >= drop.expiresAt) {
        this.lootDrops.delete(dropId);
      }
    }
  }

  private emitCheckpoint(player: SimPlayer): void {
    this.eventBus.emit({
      type: "PLAYER_CHECKPOINT",
      eventId: `ckpt_${player.characterId}_${Date.now()}`,
      characterId: player.characterId,
      authenticated: player.authenticated,
      mapId: player.mapId,
      zoneId: player.zoneId,
      x: Number(player.x.toFixed(3)),
      y: Number(player.y.toFixed(3)),
      z: Number(player.z.toFixed(3)),
      rotY: Number(player.rotY.toFixed(4)),
      currentHp: Math.round(player.hp),
      currentMp: Math.floor(player.mp),
      timestamp: Date.now(),
    });
  }

  public enterLabyrinth(sessionId: string): { readonly ok: true; readonly player: SimPlayer } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player || !player.authenticated) {
      return { ok: false, code: "AUTH_REQUIRED", message: "Cần đăng nhập nhân vật để vào Tower Labyrinth." };
    }
    if (player.isDead) {
      return { ok: false, code: "PLAYER_DEAD", message: "Không thể vào Tower Labyrinth khi đang tử trận." };
    }
    if (player.dungeonInstanceId) {
      return { ok: false, code: "IN_DUNGEON", message: "Hãy thoát Dungeon hiện tại trước khi vào Tower Labyrinth." };
    }
    player.mapId = FLOOR_01_LABYRINTH_MAP_ID;
    player.zoneId = "LABYRINTH_ENTRY_HALL";
    player.x = FLOOR_01_LABYRINTH_SPAWN.x;
    player.y = FLOOR_01_LABYRINTH_SPAWN.y;
    player.z = FLOOR_01_LABYRINTH_SPAWN.z;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    return { ok: true, player };
  }

  public exitLabyrinth(sessionId: string): { readonly ok: true; readonly player: SimPlayer } | { readonly ok: false; readonly code: string; readonly message: string } {
    const player = this.players.get(sessionId);
    if (!player) {
      return { ok: false, code: "PLAYER_NOT_FOUND", message: "Không tìm thấy người chơi." };
    }
    this.floorBossRaid.leaveParticipant(this.defaultFloorRaidId, player.characterId);
    player.effectiveStatMultiplier = 1.0;
    player.isSpectator = false;
    player.mapId = "floor_01_aethelgard";
    player.zoneId = "DUNGEON_GATE";
    player.x = 18;
    player.y = 0;
    player.z = 108;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    return { ok: true, player };
  }
}
