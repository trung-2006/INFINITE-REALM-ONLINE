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
  }): SimDungeonInstance {
    // If player already owns an active instance, return it instead of creating duplicates
    if (input.player.dungeonInstanceId) {
      const existing = this.instances.get(input.player.dungeonInstanceId);
      if (existing && existing.state === "ACTIVE") {
        return existing;
      }
    }

    const instanceId =
      input.recoveredInstanceId ?? `dng_srv_${crypto.randomBytes(12).toString("hex")}`;
    const wavesCleared = Math.max(0, Math.min(3, input.recoveredWavesCleared ?? 0));
    const gateSanctuaryOpen = wavesCleared >= 2;
    const gateBossOpen = wavesCleared >= 3;

    const instance: SimDungeonInstance = {
      instanceId,
      dungeonId: input.dungeonId,
      ownerCharacterId: input.player.characterId,
      ownerSessionId: input.player.sessionId,
      ownerAuthenticated: input.player.authenticated,
      participantSessionIds: new Set([input.player.sessionId]),
      physics: ServerPhysicsWorld.createDungeonInstance(gateSanctuaryOpen, gateBossOpen),
      state: "ACTIVE",
      currentWave: Math.min(3, wavesCleared + 1),
      wavesCleared,
      totalWaves: DUNGEON_WAVE_SPECS.length,
      gateSanctuaryOpen,
      gateBossOpen,
      bossSpawned: false,
      bossDefeated: false,
      rewardClaimed: false,
      startedAt: Date.now(),
    };

    this.instances.set(instanceId, instance);

    // Move player to Dungeon Entrance Hall spawn
    input.player.mapId = "dungeon_aethelgard_ruins";
    input.player.zoneId = "DUNGEON_ENTRANCE";
    input.player.dungeonInstanceId = instanceId;
    input.player.x = 0;
    input.player.y = 0;
    input.player.z = -28;
    input.player.vx = 0;
    input.player.vy = 0;
    input.player.vz = 0;
    input.player.rotY = 0;

    if (wavesCleared < instance.totalWaves) {
      this.spawnWaveEnemies(instance, wavesCleared + 1, input.enemies);
    } else {
      this.spawnBoss(instance, input.enemies);
    }

    this.eventBus.emit({
      type: "DUNGEON_STARTED",
      eventId: `dstart_${instanceId}`,
      sessionId: input.player.sessionId,
      characterId: input.player.characterId,
      authenticated: input.player.authenticated,
      instanceId,
      dungeonId: input.dungeonId,
      timestamp: Date.now(),
    });

    return instance;
  }

  public exitInstance(
    player: SimPlayer,
    enemies: Map<string, SimEnemy>,
    lootDrops: Map<string, { readonly dungeonInstanceId: string }>,
  ): boolean {
    const instId = player.dungeonInstanceId;
    if (!instId) return false;

    const instance = this.instances.get(instId);
    if (instance) {
      instance.participantSessionIds.delete(player.sessionId);
      if (instance.participantSessionIds.size === 0) {
        if (instance.state === "ACTIVE") {
          instance.state = "FAILED";
          this.eventBus.emit({
            type: "DUNGEON_EXITED",
            eventId: `dexit_${instance.instanceId}`,
            characterId: instance.ownerCharacterId,
            authenticated: instance.ownerAuthenticated,
            instanceId: instance.instanceId,
            timestamp: Date.now(),
          });
        }
        this.cleanupInstance(instId, enemies, lootDrops);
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
    return true;
  }

  public onEnemyKilled(
    enemy: SimEnemy,
    enemies: Map<string, SimEnemy>,
  ): void {
    if (!enemy.dungeonInstanceId) return;
    const instance = this.instances.get(enemy.dungeonInstanceId);
    if (!instance || instance.state !== "ACTIVE") return;

    if (enemy.spec.isBoss) {
      instance.bossDefeated = true;
      instance.state = "COMPLETED";
      const elapsedSeconds = Math.max(1, Math.round((Date.now() - instance.startedAt) / 1000));
      this.eventBus.emit({
        type: "DUNGEON_COMPLETED",
        eventId: `dcomp_${instance.instanceId}`,
        characterId: instance.ownerCharacterId,
        authenticated: instance.ownerAuthenticated,
        instanceId: instance.instanceId,
        dungeonId: instance.dungeonId,
        completionTimeSeconds: elapsedSeconds,
        timestamp: Date.now(),
      });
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

      this.eventBus.emit({
        type: "DUNGEON_WAVE_CLEARED",
        eventId: `dwave_${instance.instanceId}_w${clearedWave}`,
        characterId: instance.ownerCharacterId,
        authenticated: instance.ownerAuthenticated,
        instanceId: instance.instanceId,
        waveNumber: clearedWave,
        unlockedGateId,
        timestamp: Date.now(),
      });

      if (clearedWave < instance.totalWaves) {
        instance.currentWave = clearedWave + 1;
        this.spawnWaveEnemies(instance, instance.currentWave, enemies);
      } else if (!instance.bossSpawned) {
        this.spawnBoss(instance, enemies);
      }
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
      enemy.bossPhase = phaseSpec.phase;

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
