import crypto from "node:crypto";
import {
  BOSS_PHASES,
  BOSS_SKILLS,
  DUNGEON_BOSS_SPEC,
  DUNGEON_WAVE_SPECS,
  type BossPhaseSpec,
} from "../config/WorldSimulationConfig.js";
import type { GameplayEventBus } from "../events/GameplayEventBus.js";
import type { CombatSimulation } from "./CombatSimulation.js";
import { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";
import type {
  SimBossTelegraph,
  SimDungeonInstance,
  SimEnemy,
  SimPlayer,
} from "./SimEntities.js";

/**
 * Authoritative Server Dungeon & 3-Phase Boss Simulation (Task 015):
 * - Manages server-owned dungeon instances, participants, 3 sequential waves, 2 sealed gates.
 * - Controls ANCIENT RUIN GUARDIAN (600 HP, Phases 1/2/3 at 100%/70%/30%, Ruin Shockwave,
 *   Ancient Energy Eruption telegraphs and AoE impact resolution).
 * - Wave clear and Dungeon completion can ONLY happen when server enemy HP reaches <= 0!
 */
export class DungeonSimulation {
  private readonly combat: CombatSimulation;
  private readonly eventBus: GameplayEventBus;
  private readonly instances = new Map<string, SimDungeonInstance>();
  private readonly activeTelegraphs: SimBossTelegraph[] = [];

  constructor(combat: CombatSimulation, eventBus: GameplayEventBus) {
    this.combat = combat;
    this.eventBus = eventBus;
  }

  public getInstances(): Iterable<SimDungeonInstance> {
    return this.instances.values();
  }

  public getInstance(instanceId: string): SimDungeonInstance | undefined {
    return this.instances.get(instanceId);
  }

  public startInstance(input: {
    readonly player: SimPlayer;
    readonly dungeonId: string;
    readonly enemies: Map<string, SimEnemy>;
    readonly recoveredInstanceId?: string;
    readonly recoveredWavesCleared?: number;
    readonly recoveredBossDefeated?: boolean;
    readonly partyId?: string | null;
    readonly allowedPartyCharacterIds?: readonly string[];
  }): SimDungeonInstance {
    // If player already owns an active instance, return it instead of creating duplicates
    if (input.player.dungeonInstanceId) {
      const existing = this.instances.get(input.player.dungeonInstanceId);
      if (existing && existing.state === "ACTIVE") {
        return existing;
      }
    }

    const isPartyRun = Boolean(input.partyId);
    const instanceId =
      input.recoveredInstanceId ??
      (isPartyRun
        ? `dng_pty_${crypto.randomBytes(10).toString("hex")}`
        : `dng_srv_${crypto.randomBytes(12).toString("hex")}`);
    const wavesCleared = Math.max(0, Math.min(3, input.recoveredWavesCleared ?? 0));
    const recoveredBossDefeated = Boolean(input.recoveredBossDefeated && wavesCleared >= 3);
    const gateSanctuaryOpen = wavesCleared >= 2;
    const gateBossOpen = wavesCleared >= 3;

    const allowedCharacterIds = new Set<string>(
      input.allowedPartyCharacterIds && input.allowedPartyCharacterIds.length > 0
        ? input.allowedPartyCharacterIds
        : [input.player.characterId],
    );
    const participantCharacterIds = new Set<string>();
    const participantCompletionIds = new Map<string, string>();
    const ownerDbInstanceId = DungeonSimulation.buildParticipantDbInstanceId(
      instanceId,
      input.player.characterId,
      isPartyRun,
    );
    if (input.player.characterId) {
      participantCharacterIds.add(input.player.characterId);
      if (input.player.authenticated) {
        participantCompletionIds.set(input.player.characterId, ownerDbInstanceId);
      }
    }

    const instance: SimDungeonInstance = {
      instanceId,
      dungeonId: input.dungeonId,
      partyId: input.partyId ?? null,
      ownerCharacterId: input.player.characterId,
      ownerSessionId: input.player.sessionId,
      ownerAuthenticated: input.player.authenticated,
      allowedCharacterIds,
      participantSessionIds: new Set([input.player.sessionId]),
      participantCharacterIds,
      participantCompletionIds,
      physics: ServerPhysicsWorld.createDungeonInstance(gateSanctuaryOpen, gateBossOpen),
      state: "ACTIVE",
      joinLocked: !isPartyRun || wavesCleared > 0,
      currentWave: Math.min(3, wavesCleared + 1),
      wavesCleared,
      totalWaves: DUNGEON_WAVE_SPECS.length,
      gateSanctuaryOpen,
      gateBossOpen,
      bossSpawned: recoveredBossDefeated,
      bossDefeated: recoveredBossDefeated,
      rewardClaimed: false,
      startedAt: Date.now(),
    };

    this.instances.set(instanceId, instance);

    // Move player to Dungeon Entrance Hall spawn
    this.placePlayerAtDungeonEntrance(input.player, instanceId, 0);

    if (wavesCleared < instance.totalWaves) {
      this.spawnWaveEnemies(instance, wavesCleared + 1, input.enemies);
    } else if (!recoveredBossDefeated) {
      this.spawnBoss(instance, input.enemies);
    }

    this.eventBus.emit({
      type: "DUNGEON_STARTED",
      eventId: `dstart_${ownerDbInstanceId}`,
      sessionId: input.player.sessionId,
      characterId: input.player.characterId,
      authenticated: input.player.authenticated,
      instanceId: ownerDbInstanceId,
      dungeonId: input.dungeonId,
      timestamp: Date.now(),
    });

    return instance;
  }

  public joinPartyInstance(input: {
    readonly player: SimPlayer;
    readonly instanceId: string;
    readonly playerPartyId: string | null;
  }): { readonly ok: true; readonly instance: SimDungeonInstance } | { readonly ok: false; readonly code: string; readonly message: string } {
    const instance = this.instances.get(input.instanceId);
    if (!instance || instance.state !== "ACTIVE") {
      return {
        ok: false,
        code: "DUNGEON_INSTANCE_NOT_FOUND",
        message: "Party Dungeon không tồn tại hoặc đã kết thúc.",
      };
    }

    if (!instance.partyId || !input.playerPartyId || instance.partyId !== input.playerPartyId) {
      return {
        ok: false,
        code: "DUNGEON_NOT_IN_PARTY",
        message: "Người ngoài Party không được phép tham gia Dungeon instance này.",
      };
    }

    if (!instance.allowedCharacterIds.has(input.player.characterId)) {
      return {
        ok: false,
        code: "DUNGEON_NOT_ALLOWED_MEMBER",
        message: "Bạn không nằm trong danh sách thành viên được phép vào Party Dungeon này.",
      };
    }

    if (input.player.dungeonInstanceId === instance.instanceId) {
      return { ok: true, instance };
    }

    if (input.player.dungeonInstanceId) {
      return {
        ok: false,
        code: "ALREADY_IN_DUNGEON",
        message: "Bạn đang ở trong một Dungeon khác.",
      };
    }

    if (input.player.isDead) {
      return {
        ok: false,
        code: "PLAYER_DEAD",
        message: "Không thể tham gia Dungeon khi nhân vật đã tử trận.",
      };
    }

    if (instance.joinLocked) {
      return {
        ok: false,
        code: "DUNGEON_LATE_JOIN_FORBIDDEN",
        message: "Dungeon đã bắt đầu giao tranh và không hỗ trợ vào muộn (late join).",
      };
    }

    const slotOffset = instance.participantSessionIds.size;
    instance.participantSessionIds.add(input.player.sessionId);
    instance.participantCharacterIds.add(input.player.characterId);
    const dbInstanceId = DungeonSimulation.buildParticipantDbInstanceId(
      instance.instanceId,
      input.player.characterId,
      true,
    );
    if (input.player.authenticated) {
      instance.participantCompletionIds.set(input.player.characterId, dbInstanceId);
    }

    this.placePlayerAtDungeonEntrance(input.player, instance.instanceId, slotOffset);

    this.eventBus.emit({
      type: "DUNGEON_STARTED",
      eventId: `dstart_${dbInstanceId}`,
      sessionId: input.player.sessionId,
      characterId: input.player.characterId,
      authenticated: input.player.authenticated,
      instanceId: dbInstanceId,
      dungeonId: instance.dungeonId,
      timestamp: Date.now(),
    });

    return { ok: true, instance };
  }

  /**
   * Task 020-C-HF2: Idempotently restores a persisted ACTIVE Party Dungeon instance from PostgreSQL
   * without creating duplicate instances, duplicate participants, or duplicate DB start events.
   */
  public restoreRecoveredPartyInstance(input: {
    readonly simulationInstanceId: string;
    readonly dungeonId: string;
    readonly partyId: string;
    readonly leaderCharacterId: string;
    readonly allowedCharacterIds: readonly string[];
    readonly joinedParticipants: readonly {
      readonly characterId: string;
      readonly dbInstanceId: string;
    }[];
    readonly wavesCleared: number;
    readonly bossDefeated: boolean;
    readonly joinLocked: boolean;
    readonly startedAtMs: number;
    readonly enemies: Map<string, SimEnemy>;
  }): SimDungeonInstance {
    const existing = this.instances.get(input.simulationInstanceId);
    if (existing) {
      return existing;
    }

    const wavesCleared = Math.max(0, Math.min(DUNGEON_WAVE_SPECS.length, input.wavesCleared));
    const bossDefeated = Boolean(input.bossDefeated && wavesCleared >= DUNGEON_WAVE_SPECS.length);
    const gateSanctuaryOpen = wavesCleared >= 2;
    const gateBossOpen = wavesCleared >= 3;

    const allowedSet = new Set<string>(input.allowedCharacterIds);
    const participantCharacterIds = new Set<string>();
    const participantCompletionIds = new Map<string, string>();
    for (const p of input.joinedParticipants) {
      allowedSet.add(p.characterId);
      participantCharacterIds.add(p.characterId);
      participantCompletionIds.set(p.characterId, p.dbInstanceId);
    }

    const instance: SimDungeonInstance = {
      instanceId: input.simulationInstanceId,
      dungeonId: input.dungeonId,
      partyId: input.partyId,
      ownerCharacterId: input.leaderCharacterId,
      ownerSessionId: "",
      ownerAuthenticated: true,
      allowedCharacterIds: allowedSet,
      participantSessionIds: new Set<string>(),
      participantCharacterIds,
      participantCompletionIds,
      physics: ServerPhysicsWorld.createDungeonInstance(gateSanctuaryOpen, gateBossOpen),
      state: "ACTIVE",
      joinLocked: input.joinLocked || wavesCleared > 0 || bossDefeated,
      currentWave: Math.min(DUNGEON_WAVE_SPECS.length, wavesCleared + 1),
      wavesCleared,
      totalWaves: DUNGEON_WAVE_SPECS.length,
      gateSanctuaryOpen,
      gateBossOpen,
      bossSpawned: bossDefeated,
      bossDefeated,
      rewardClaimed: false,
      startedAt: input.startedAtMs,
    };

    this.instances.set(instance.instanceId, instance);

    if (wavesCleared < instance.totalWaves) {
      this.spawnWaveEnemies(instance, wavesCleared + 1, input.enemies);
    } else if (!bossDefeated) {
      this.spawnBoss(instance, input.enemies);
    }
    // If bossDefeated === true: DO NOT respawn Boss! Keep bossDefeated=true for safe completion recovery.

    return instance;
  }

  /**
   * Task 020-C-HF2: Idempotently reattaches a reconnecting authorized participant to a recovered
   * Party Dungeon instance without duplicating participants or emitting a new DUNGEON_STARTED event.
   */
  public reattachRecoveredPartyParticipant(input: {
    readonly player: SimPlayer;
    readonly instanceId: string;
    readonly dbInstanceId: string;
    readonly players: Map<string, SimPlayer>;
  }): { readonly ok: true; readonly instance: SimDungeonInstance } | { readonly ok: false; readonly code: string; readonly message: string } {
    const instance = this.instances.get(input.instanceId);
    if (!instance || instance.state !== "ACTIVE") {
      return {
        ok: false,
        code: "DUNGEON_INSTANCE_NOT_FOUND",
        message: "Phiên Party Dungeon không còn hoạt động để khôi phục.",
      };
    }

    if (!instance.participantCompletionIds.has(input.player.characterId)) {
      return {
        ok: false,
        code: "DUNGEON_NOT_ALLOWED_MEMBER",
        message: "Nhân vật không nằm trong danh sách thành viên đang tham gia phiên Party Dungeon này.",
      };
    }

    // Remove any stale sessionId for this same characterId (guards concurrent / repeated reconnect)
    for (const sid of [...instance.participantSessionIds]) {
      const existingPlayer = input.players.get(sid);
      if (!existingPlayer || existingPlayer.characterId === input.player.characterId) {
        if (sid !== input.player.sessionId) {
          instance.participantSessionIds.delete(sid);
        }
      }
    }

    const alreadyAttached =
      input.player.dungeonInstanceId === instance.instanceId &&
      instance.participantSessionIds.has(input.player.sessionId);

    const slotOffset = instance.participantSessionIds.size;
    instance.participantSessionIds.add(input.player.sessionId);
    instance.participantCharacterIds.add(input.player.characterId);
    instance.participantCompletionIds.set(input.player.characterId, input.dbInstanceId);

    if (!alreadyAttached) {
      this.placePlayerAtDungeonEntrance(input.player, instance.instanceId, slotOffset);
    }

    return { ok: true, instance };
  }

  /**
   * Task 020-C-HF2: Finalizes a recovered Dungeon instance whose Boss was already defeated
   * prior to a server crash, emitting DUNGEON_COMPLETED for every eligible JOINED participant.
   */
  public finalizeBossDefeatedInstance(instanceId: string): boolean {
    const instance = this.instances.get(instanceId);
    if (!instance || instance.state !== "ACTIVE" || !instance.bossDefeated) {
      return false;
    }
    this.emitDungeonCompletedForInstance(instance);
    return true;
  }

  public lockInstanceJoin(instanceId: string): SimDungeonInstance | null {
    const instance = this.instances.get(instanceId);
    if (!instance || instance.joinLocked) return null;
    instance.joinLocked = true;
    return instance;
  }

  public getParticipantDbInstanceId(instanceId: string, characterId: string): string | null {
    const instance = this.instances.get(instanceId);
    if (!instance) return null;
    return instance.participantCompletionIds.get(characterId) ?? null;
  }

  public static buildParticipantDbInstanceId(
    instanceId: string,
    characterId: string,
    isPartyRun: boolean,
  ): string {
    if (!isPartyRun || !characterId) return instanceId;
    return `${instanceId}:${characterId.slice(0, 8)}`;
  }

  private placePlayerAtDungeonEntrance(
    player: SimPlayer,
    instanceId: string,
    slotOffset: number,
  ): void {
    const spreadX = slotOffset === 0 ? 0 : (slotOffset % 2 === 1 ? 1 : -1) * Math.ceil(slotOffset / 2) * 1.4;
    player.mapId = "dungeon_aethelgard_ruins";
    player.zoneId = "DUNGEON_ENTRANCE";
    player.dungeonInstanceId = instanceId;
    player.x = spreadX;
    player.y = 0;
    player.z = -28;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.rotY = 0;
  }

  /**
   * Detaches a replaced WebSocket session from an active Dungeon instance WITHOUT terminating
   * the player's authoritative DB run or closing the instance (used during SESSION_REPLACED reconnects).
   */
  public detachSessionForReconnect(player: SimPlayer): void {
    const instId = player.dungeonInstanceId;
    if (!instId) return;
    const instance = this.instances.get(instId);
    if (instance) {
      instance.participantSessionIds.delete(player.sessionId);
    }
    player.dungeonInstanceId = "";
  }

  public exitInstance(
    player: SimPlayer,
    enemies: Map<string, SimEnemy>,
    lootDrops: Map<string, { readonly dungeonInstanceId: string }>,
  ): { readonly exited: boolean; readonly instanceClosed: boolean; readonly partyId: string | null } {
    const instId = player.dungeonInstanceId;
    if (!instId) return { exited: false, instanceClosed: false, partyId: null };

    let instanceClosed = false;
    let partyId: string | null = null;
    const instance = this.instances.get(instId);
    if (instance) {
      partyId = instance.partyId;
      instance.participantSessionIds.delete(player.sessionId);

      // If exiting before Boss is defeated, remove from reward eligibility and mark their DB run FAILED
      const willClose = instance.participantSessionIds.size === 0;
      if (instance.state === "ACTIVE") {
        instance.participantCharacterIds.delete(player.characterId);
        const dbInstId = instance.participantCompletionIds.get(player.characterId);
        instance.participantCompletionIds.delete(player.characterId);
        if (dbInstId && player.authenticated) {
          this.eventBus.emit({
            type: "DUNGEON_EXITED",
            eventId: `dexit_${dbInstId}`,
            characterId: player.characterId,
            authenticated: true,
            instanceId: dbInstId,
            simulationInstanceId: instId,
            instanceClosed: willClose,
            timestamp: Date.now(),
          });
        }
      }

      if (willClose) {
        if (instance.state === "ACTIVE") {
          instance.state = "FAILED";
        }
        this.cleanupInstance(instId, enemies, lootDrops);
        instanceClosed = true;
      }
    }

    player.dungeonInstanceId = "";
    player.mapId = "floor_01_aethelgard";
    player.zoneId = "DUNGEON_GATE";
    player.x = 0;
    player.y = 0;
    player.z = 113.5;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.rotY = Math.PI;
    return { exited: true, instanceClosed, partyId };
  }

  /**
   * Task 020-D-PRE: Authoritative Dungeon failure handling on player death.
   * - Solo Dungeon: marks instance FAILED, detaches player, and cleans up instance immediately.
   * - Party Dungeon: detaches dead participant & strips their completion reward eligibility;
   *   living teammates may continue; if 0 active participants remain, marks session FAILED & cleans up.
   * Note: does NOT emit DUNGEON_EXITED — returns metadata for the atomic PLAYER_DIED persistence tx!
   */
  public failParticipantOnDeath(
    player: SimPlayer,
    enemies: Map<string, SimEnemy>,
    lootDrops: Map<string, { readonly dungeonInstanceId: string }>,
  ): {
    readonly dungeonFailed: boolean;
    readonly dbInstanceId?: string;
    readonly simulationInstanceId?: string;
    readonly instanceClosed?: boolean;
    readonly partyId?: string | null;
  } {
    const instId = player.dungeonInstanceId;
    if (!instId) return { dungeonFailed: false };

    const instance = this.instances.get(instId);
    let dbInstanceId: string | undefined;
    let instanceClosed = false;
    let partyId: string | null = null;

    if (instance) {
      partyId = instance.partyId;
      instance.participantSessionIds.delete(player.sessionId);
      instance.participantCharacterIds.delete(player.characterId);
      dbInstanceId = instance.participantCompletionIds.get(player.characterId);
      instance.participantCompletionIds.delete(player.characterId);

      // Clear dungeon enemy aggro referencing the dead player
      for (const e of enemies.values()) {
        if (e.dungeonInstanceId === instId && e.targetSessionId === player.sessionId) {
          e.targetSessionId = null;
        }
      }

      const willClose = instance.participantSessionIds.size === 0;
      if (willClose) {
        if (instance.state === "ACTIVE") {
          instance.state = "FAILED";
        }
        this.cleanupInstance(instId, enemies, lootDrops);
        instanceClosed = true;
      }
    }

    // Detach dead player from Dungeon immediately so they cannot respawn inside Boss Chamber
    player.dungeonInstanceId = "";
    return {
      dungeonFailed: true,
      dbInstanceId,
      simulationInstanceId: instId,
      instanceClosed,
      partyId,
    };
  }

  public onEnemyKilled(
    enemy: SimEnemy,
    enemies: Map<string, SimEnemy>,
  ): void {
    if (!enemy.dungeonInstanceId) return;
    const instance = this.instances.get(enemy.dungeonInstanceId);
    if (!instance || instance.state !== "ACTIVE") return;

    instance.joinLocked = true;

    if (enemy.spec.isBoss) {
      instance.bossDefeated = true;
      const now = Date.now();
      const participants: { readonly characterId: string; readonly dbInstanceId: string }[] =
        instance.participantCompletionIds.size > 0
          ? [...instance.participantCompletionIds.entries()].map(([characterId, dbInstanceId]) => ({
              characterId,
              dbInstanceId,
            }))
          : instance.ownerAuthenticated && instance.ownerCharacterId
            ? [{ characterId: instance.ownerCharacterId, dbInstanceId: instance.instanceId }]
            : [];

      // Persist Boss Defeat FIRST (while state=ACTIVE) so a crash before completion still preserves bossDefeated=true!
      if (participants.length > 0) {
        this.eventBus.emit({
          type: "DUNGEON_BOSS_DEFEATED",
          eventId: `dboss_${instance.instanceId}`,
          simulationInstanceId: instance.instanceId,
          dungeonId: instance.dungeonId,
          isPartyRun: Boolean(instance.partyId),
          participants,
          timestamp: now,
        });
      }

      this.emitDungeonCompletedForInstance(instance);
      return;
    }

    // Check if ALL enemies of instance.currentWave are now DEAD on the server
    let aliveInCurrentWave = 0;
    for (const e of enemies.values()) {
      if (
        e.dungeonInstanceId === instance.instanceId &&
        e.waveNumber === instance.currentWave &&
        e.aiState !== "DEAD" &&
        e.hp > 0
      ) {
        aliveInCurrentWave += 1;
      }
    }

    if (aliveInCurrentWave === 0 && instance.wavesCleared < instance.currentWave) {
      const clearedWave = instance.currentWave;
      instance.wavesCleared = clearedWave;
      const waveDef = DUNGEON_WAVE_SPECS.find((w) => w.waveNumber === clearedWave);
      const unlockedGateId = waveDef?.unlocksGateId;

      if (unlockedGateId === "dungeon_gate_sanctuary") {
        instance.gateSanctuaryOpen = true;
        instance.physics.removeBoxCollider("dungeon_gate_sanctuary");
      } else if (unlockedGateId === "dungeon_gate_boss") {
        instance.gateBossOpen = true;
        instance.physics.removeBoxCollider("dungeon_gate_boss");
      }

      const now = Date.now();
      if (instance.participantCompletionIds.size > 0) {
        for (const [charId, dbInstId] of instance.participantCompletionIds.entries()) {
          this.eventBus.emit({
            type: "DUNGEON_WAVE_CLEARED",
            eventId: `dwave_${dbInstId}_w${clearedWave}`,
            characterId: charId,
            authenticated: true,
            instanceId: dbInstId,
            waveNumber: clearedWave,
            unlockedGateId,
            timestamp: now,
          });
        }
      } else {
        this.eventBus.emit({
          type: "DUNGEON_WAVE_CLEARED",
          eventId: `dwave_${instance.instanceId}_w${clearedWave}`,
          characterId: instance.ownerCharacterId,
          authenticated: instance.ownerAuthenticated,
          instanceId: instance.instanceId,
          waveNumber: clearedWave,
          unlockedGateId,
          timestamp: now,
        });
      }

      if (clearedWave < instance.totalWaves) {
        instance.currentWave = clearedWave + 1;
        this.spawnWaveEnemies(instance, instance.currentWave, enemies);
      } else if (!instance.bossSpawned) {
        this.spawnBoss(instance, enemies);
      }
    }
  }

  private emitDungeonCompletedForInstance(instance: SimDungeonInstance): void {
    instance.state = "COMPLETED";
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - instance.startedAt) / 1000));
    const now = Date.now();

    if (instance.participantCompletionIds.size > 0) {
      for (const [charId, dbInstId] of instance.participantCompletionIds.entries()) {
        this.eventBus.emit({
          type: "DUNGEON_COMPLETED",
          eventId: `dcomp_${dbInstId}`,
          characterId: charId,
          authenticated: true,
          instanceId: dbInstId,
          simulationInstanceId: instance.instanceId,
          dungeonId: instance.dungeonId,
          completionTimeSeconds: elapsedSeconds,
          timestamp: now,
        });
      }
    } else {
      this.eventBus.emit({
        type: "DUNGEON_COMPLETED",
        eventId: `dcomp_${instance.instanceId}`,
        characterId: instance.ownerCharacterId,
        authenticated: instance.ownerAuthenticated,
        instanceId: instance.instanceId,
        simulationInstanceId: instance.instanceId,
        dungeonId: instance.dungeonId,
        completionTimeSeconds: elapsedSeconds,
        timestamp: now,
      });
    }
  }

  public stepBossesAndTelegraphs(
    enemies: Map<string, SimEnemy>,
    players: Map<string, SimPlayer>,
    dt: number,
  ): void {
    // 1. Resolve active Boss skill telegraphs
    for (let i = this.activeTelegraphs.length - 1; i >= 0; i--) {
      const tele = this.activeTelegraphs[i]!;
      tele.remainingSeconds -= dt;
      if (tele.remainingSeconds > 0) continue;

      const boss = enemies.get(tele.bossId);
      if (boss && boss.aiState !== "DEAD" && boss.hp > 0) {
        for (const p of players.values()) {
          if (p.isDead || p.disconnected || p.dungeonInstanceId !== tele.dungeonInstanceId) continue;
          const hit = tele.zones.some((z) => Math.hypot(p.x - z.x, p.z - z.z) <= tele.radius);
          if (hit) {
            this.combat.applyEnemyDamageToPlayer({
              attackerId: boss.id,
              attackerName: boss.spec.name,
              attackerType: "BOSS",
              baseDamage: tele.damage,
              skillId: tele.skillId,
              player: p,
            });
          }
        }
        boss.activeSkillId = "";
      }
      this.activeTelegraphs.splice(i, 1);
    }

    // 2. Step each active Boss AI (3-phase transitions + melee + phase skills)
    for (const enemy of enemies.values()) {
      if (!enemy.spec.isBoss || enemy.aiState === "DEAD" || enemy.hp <= 0) continue;
      const instance = this.instances.get(enemy.dungeonInstanceId);
      if (!instance || instance.state !== "ACTIVE") continue;

      const hpRatio = enemy.hp / enemy.maxHp;
      const phaseSpec = this.resolveBossPhase(hpRatio);
      if (enemy.bossPhase !== phaseSpec.phase) {
        enemy.bossPhase = phaseSpec.phase;
        if (instance.bossPhaseHistory && !instance.bossPhaseHistory.includes(phaseSpec.phase)) {
          instance.bossPhaseHistory.push(phaseSpec.phase);
        }
      }

      if (enemy.attackCooldownRemaining > 0) {
        enemy.attackCooldownRemaining = Math.max(0, enemy.attackCooldownRemaining - dt);
      }
      for (const k of Object.keys(enemy.bossSkillCooldowns)) {
        enemy.bossSkillCooldowns[k] = Math.max(0, (enemy.bossSkillCooldowns[k] ?? 0) - dt);
      }

      // Find nearest alive participant inside boss chamber
      let target: SimPlayer | null = null;
      let bestDist = Infinity;
      for (const sid of instance.participantSessionIds) {
        const p = players.get(sid);
        if (!p || p.isDead || p.disconnected) continue;
        const d = Math.hypot(p.x - enemy.x, p.z - enemy.z);
        if (d <= enemy.spec.detectionRange && d < bestDist) {
          bestDist = d;
          target = p;
        }
      }

      if (!target) {
        enemy.aiState = "IDLE";
        continue;
      }

      enemy.targetSessionId = target.sessionId;
      enemy.rotY = Math.atan2(target.x - enemy.x, target.z - enemy.z);

      // Try casting unlocked phase skill if off cooldown
      let castedSkill = false;
      for (const skillId of phaseSpec.unlockedSkills) {
        const skill = BOSS_SKILLS[skillId];
        if ((enemy.bossSkillCooldowns[skillId] ?? 0) > 0) continue;
        if (bestDist > skill.maxCastRange) continue;

        enemy.bossSkillCooldowns[skillId] = skill.cooldownSeconds;
        enemy.activeSkillId = skillId;

        const zones =
          skill.zoneCount === 1
            ? [{ x: enemy.x, z: enemy.z }]
            : [
                { x: target.x, z: target.z },
                { x: target.x - 3.6, z: target.z + 2.2 },
                { x: target.x + 3.6, z: target.z - 2.2 },
              ];

        const teleId = `tele_${crypto.randomBytes(6).toString("hex")}`;
        this.activeTelegraphs.push({
          id: teleId,
          dungeonInstanceId: instance.instanceId,
          bossId: enemy.id,
          skillId: skill.id,
          skillName: skill.name,
          damage: skill.damage,
          radius: skill.radius,
          zones,
          remainingSeconds: skill.telegraphSeconds,
        });

        this.eventBus.emit({
          type: "BOSS_TELEGRAPH",
          eventId: teleId,
          dungeonInstanceId: instance.instanceId,
          payload: {
            eventId: teleId,
            dungeonInstanceId: instance.instanceId,
            bossId: enemy.id,
            skillId: skill.id,
            skillName: skill.name,
            radius: skill.radius,
            telegraphSeconds: skill.telegraphSeconds,
            zones,
            timestamp: Date.now(),
          },
        });
        castedSkill = true;
        break;
      }

      if (castedSkill) continue;

      if (bestDist <= enemy.spec.attackRange + 0.35) {
        enemy.aiState = "ATTACK";
        if (enemy.attackCooldownRemaining <= 0) {
          enemy.attackCooldownRemaining = phaseSpec.meleeCooldown;
          this.combat.applyEnemyDamageToPlayer({
            attackerId: enemy.id,
            attackerName: enemy.spec.name,
            attackerType: "BOSS",
            baseDamage: phaseSpec.meleeDamage,
            player: target,
          });
        }
      } else {
        enemy.aiState = "CHASE";
        const dx = target.x - enemy.x;
        const dz = target.z - enemy.z;
        const step = Math.min(bestDist, phaseSpec.moveSpeed * dt);
        const nextPos = {
          x: enemy.x + (dx / bestDist) * step,
          y: 0,
          z: enemy.z + (dz / bestDist) * step,
        };
        const tb = enemy.spec.territoryBounds;
        enemy.x = Math.max(tb.minX, Math.min(tb.maxX, nextPos.x));
        enemy.z = Math.max(tb.minZ, Math.min(tb.maxZ, nextPos.z));
      }
    }
  }

  public cleanupInstance(
    instanceId: string,
    enemies: Map<string, SimEnemy>,
    lootDrops: Map<string, { readonly dungeonInstanceId: string }>,
  ): void {
    this.instances.delete(instanceId);
    for (const [eid, e] of enemies.entries()) {
      if (e.dungeonInstanceId === instanceId) enemies.delete(eid);
    }
    for (const [did, d] of lootDrops.entries()) {
      if (d.dungeonInstanceId === instanceId) lootDrops.delete(did);
    }
    for (let i = this.activeTelegraphs.length - 1; i >= 0; i--) {
      if (this.activeTelegraphs[i]?.dungeonInstanceId === instanceId) {
        this.activeTelegraphs.splice(i, 1);
      }
    }
  }

  private resolveBossPhase(hpRatio: number): BossPhaseSpec {
    if (hpRatio <= 0.3) return BOSS_PHASES[2]!;
    if (hpRatio <= 0.7) return BOSS_PHASES[1]!;
    return BOSS_PHASES[0]!;
  }

  private spawnWaveEnemies(
    instance: SimDungeonInstance,
    waveNumber: number,
    enemies: Map<string, SimEnemy>,
  ): void {
    const waveDef = DUNGEON_WAVE_SPECS.find((w) => w.waveNumber === waveNumber);
    if (!waveDef) return;

    for (const spec of waveDef.enemies) {
      const id = `${instance.instanceId}_${spec.id}`;
      enemies.set(id, {
        id,
        spec,
        dungeonInstanceId: instance.instanceId,
        waveNumber,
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
        patrolTimer: 2.0,
        patrolTargetX: spec.x,
        patrolTargetZ: spec.z,
        deathCycle: 0,
        bossPhase: 1,
        bossSkillCooldowns: {},
        activeSkillId: "",
      });
    }
  }

  private spawnBoss(instance: SimDungeonInstance, enemies: Map<string, SimEnemy>): void {
    instance.bossSpawned = true;
    const id = `${instance.instanceId}_${DUNGEON_BOSS_SPEC.id}`;
    enemies.set(id, {
      id,
      spec: DUNGEON_BOSS_SPEC,
      dungeonInstanceId: instance.instanceId,
      waveNumber: 4,
      x: DUNGEON_BOSS_SPEC.x,
      y: 0,
      z: DUNGEON_BOSS_SPEC.z,
      rotY: DUNGEON_BOSS_SPEC.rotY,
      hp: DUNGEON_BOSS_SPEC.maxHp,
      maxHp: DUNGEON_BOSS_SPEC.maxHp,
      aiState: "IDLE",
      targetSessionId: null,
      attackCooldownRemaining: 0,
      hurtTimer: 0,
      respawnTimer: 0,
      patrolTimer: 0,
      patrolTargetX: DUNGEON_BOSS_SPEC.x,
      patrolTargetZ: DUNGEON_BOSS_SPEC.z,
      deathCycle: 0,
      bossPhase: 1,
      bossSkillCooldowns: {
        skill_ruin_shockwave: 3.0,
        skill_ancient_energy_eruption: 4.0,
      },
      activeSkillId: "",
    });
  }
}
