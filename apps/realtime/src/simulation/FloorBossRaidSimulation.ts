import {
  computeFloorBossRaidScaling,
  filterEligibleRaidParticipants,
  FLOOR_01_LABYRINTH_BOSS_SPAWN,
  FLOOR_01_TOWER_BOSS_CONFIG,
  FLOOR_BOSS_AFK_TIMEOUT_MS,
  resolveLabyrinthZoneAt,
  type FloorBossRaidScalingResult,
  type FloorBossSpecConfig,
  type ServerRaidStateSyncDTO,
} from "@infinite-realm/shared";
import type { CombatSimulation } from "./CombatSimulation.js";
import type { SimPlayer } from "./SimEntities.js";

export interface FloorBossRaidTelegraph {
  readonly id: string;
  readonly skillId: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  remainingSeconds: number;
  readonly damageMultiplier: number;
  readonly parryable: boolean;
}

export interface FloorBossRaidInstance {
  readonly raidId: string;
  readonly bossConfig: FloorBossSpecConfig;
  readonly bossId: string;
  bossHp: number;
  bossMaxHp: number;
  bossAtk: number;
  bossDef: number;
  bossPhase: 1 | 2 | 3;
  readonly phaseHistory: number[];
  enraged: boolean;
  elapsedSeconds: number;
  staggerCount: number;
  vulnerableRemainingSeconds: number;
  attackCooldownRemaining: number;
  telegraphCooldownRemaining: number;
  readonly activeTelegraphs: FloorBossRaidTelegraph[];
  readonly participants: Map<string, SimPlayer>;
  readonly spectators: Set<string>;
  scaling: FloorBossRaidScalingResult;
  state: "ACTIVE" | "DEFEATED" | "FAILED";
}

/**
 * Task 020-E-HF1 — Floor 1 Tower Labyrinth & 10-Player Baseline Floor Boss Raid Simulation.
 *
 * Strictly separate from Q6 Ancient Ruin Guardian Dungeon Boss (`DungeonSimulation`).
 * - 10 active, non-AFK, non-spectator, non-NPC human players = 1.0x baseline.
 * - Below 10 players: Server secretly increases Boss HP/ATK/DEF and decreases participant
 *   `effectiveStatMultiplier` without touching PostgreSQL base stats or exposing debuff UI.
 */
export class FloorBossRaidSimulation {
  private readonly combat: CombatSimulation;
  private readonly raids = new Map<string, FloorBossRaidInstance>();

  constructor(combat: CombatSimulation) {
    this.combat = combat;
  }

  public createRaid(
    raidId: string,
    bossConfig: FloorBossSpecConfig = FLOOR_01_TOWER_BOSS_CONFIG,
    nowMs: number = Date.now(),
  ): FloorBossRaidInstance {
    const existing = this.raids.get(raidId);
    if (existing) return existing;

    const initialScaling = computeFloorBossRaidScaling(1, bossConfig);
    const raid: FloorBossRaidInstance = {
      raidId,
      bossConfig,
      bossId: bossConfig.bossId,
      bossHp: initialScaling.scaledBossMaxHp,
      bossMaxHp: initialScaling.scaledBossMaxHp,
      bossAtk: initialScaling.scaledBossAtk,
      bossDef: initialScaling.scaledBossDef,
      bossPhase: 1,
      phaseHistory: [1],
      enraged: false,
      elapsedSeconds: 0,
      staggerCount: 0,
      vulnerableRemainingSeconds: 0,
      attackCooldownRemaining: 0,
      telegraphCooldownRemaining: 3.0,
      activeTelegraphs: [],
      participants: new Map(),
      spectators: new Set(),
      scaling: initialScaling,
      state: "ACTIVE",
    };
    this.raids.set(raidId, raid);
    this.recalculateScaling(raidId, nowMs);
    return raid;
  }

  public getRaid(raidId: string): FloorBossRaidInstance | undefined {
    return this.raids.get(raidId);
  }

  public joinParticipant(raidId: string, player: SimPlayer, nowMs: number = Date.now()): FloorBossRaidScalingResult | null {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE") return null;
    if (!player.authenticated || !player.characterId) return null;

    if (player.isSpectator) {
      raid.spectators.add(player.characterId);
      player.effectiveStatMultiplier = 1.0;
      return this.recalculateScaling(raidId, nowMs);
    }

    player.lastRaidActiveAt = nowMs;
    const prev = raid.participants.get(player.characterId);
    if (prev && prev !== player) {
      prev.effectiveStatMultiplier = 1.0;
    }
    // Deduplicated by characterId (reconnect or duplicate socket cannot inflate participant count)
    raid.participants.set(player.characterId, player);
    return this.recalculateScaling(raidId, nowMs);
  }

  public leaveParticipant(raidId: string, characterId: string, nowMs: number = Date.now()): FloorBossRaidScalingResult | null {
    const raid = this.raids.get(raidId);
    if (!raid) return null;
    const player = raid.participants.get(characterId);
    if (player) {
      player.effectiveStatMultiplier = 1.0;
      raid.participants.delete(characterId);
    }
    raid.spectators.delete(characterId);
    return this.recalculateScaling(raidId, nowMs);
  }

  public markParticipantActivity(raidId: string, characterId: string, nowMs: number = Date.now()): void {
    const raid = this.raids.get(raidId);
    if (!raid) return;
    const player = raid.participants.get(characterId);
    if (player) {
      player.lastRaidActiveAt = nowMs;
    }
  }

  public recalculateScaling(raidId: string, nowMs: number = Date.now()): FloorBossRaidScalingResult | null {
    const raid = this.raids.get(raidId);
    if (!raid) return null;

    const candidates = [...raid.participants.values()].map((p) => ({
      characterId: p.characterId,
      authenticated: p.authenticated,
      isNpc: false,
      isSpectator: Boolean(p.isSpectator) || raid.spectators.has(p.characterId),
      isDead: p.isDead || p.disconnected,
      lastActiveAt: p.lastRaidActiveAt ?? nowMs,
    }));

    const eligibleIds = filterEligibleRaidParticipants(candidates, nowMs, FLOOR_BOSS_AFK_TIMEOUT_MS);
    const activeCount = Math.max(1, eligibleIds.length);
    const nextScaling = computeFloorBossRaidScaling(activeCount, raid.bossConfig);

    const hpRatio = raid.bossMaxHp > 0 ? Math.max(0, Math.min(1, raid.bossHp / raid.bossMaxHp)) : 1;
    raid.bossMaxHp = nextScaling.scaledBossMaxHp;
    raid.bossHp = Math.max(raid.state === "DEFEATED" ? 0 : 1, Math.round(nextScaling.scaledBossMaxHp * hpRatio));
    raid.bossAtk = raid.enraged ? Math.round(nextScaling.scaledBossAtk * 1.5) : nextScaling.scaledBossAtk;
    raid.bossDef = nextScaling.scaledBossDef;
    raid.scaling = {
      ...nextScaling,
      eligibleCharacterIds: eligibleIds,
    };

    const eligibleSet = new Set(eligibleIds);
    for (const [charId, player] of raid.participants.entries()) {
      player.effectiveStatMultiplier =
        raid.state === "ACTIVE" && eligibleSet.has(charId)
          ? nextScaling.playerEffectiveStatMult
          : 1.0;
    }
    return raid.scaling;
  }

  public applyDamageToBoss(raidId: string, attacker: SimPlayer, rawSkillMult: number = 1.0, nowMs: number = Date.now()): number {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE" || attacker.isDead || !attacker.authenticated) return 0;
    if (attacker.isSpectator || !raid.participants.has(attacker.characterId)) return 0;
    if (attacker.zoneId !== "LABYRINTH_BOSS_CHAMBER") return 0;

    attacker.lastRaidActiveAt = nowMs;
    const scaling = this.recalculateScaling(raidId, nowMs) ?? raid.scaling;
    const weakMult = raid.vulnerableRemainingSeconds > 0 ? raid.bossConfig.weakPointDamageMult : 1.0;
    const effectiveAtk = attacker.finalStats.attackDamage * scaling.playerEffectiveStatMult * rawSkillMult * weakMult;
    const mitigated = Math.max(1, Math.round(effectiveAtk - raid.bossDef * 0.5));

    raid.bossHp = Math.max(0, raid.bossHp - mitigated);
    const hpRatio = raid.bossHp / raid.bossMaxHp;
    const nextPhase: 1 | 2 | 3 = hpRatio <= 0.3 ? 3 : hpRatio <= 0.65 ? 2 : 1;
    if (nextPhase !== raid.bossPhase) {
      raid.bossPhase = nextPhase;
      if (!raid.phaseHistory.includes(nextPhase)) {
        raid.phaseHistory.push(nextPhase);
      }
    }

    if (raid.bossHp <= 0) {
      raid.state = "DEFEATED";
      for (const p of raid.participants.values()) {
        p.effectiveStatMultiplier = 1.0;
      }
    }
    return mitigated;
  }

  public triggerParryOrCounter(raidId: string, player: SimPlayer): { readonly staggered: boolean; readonly staggerCount: number; readonly reason?: string } {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE" || player.isDead || !player.authenticated) {
      return { staggered: false, staggerCount: 0, reason: "RAID_NOT_ACTIVE" };
    }
    if (player.isSpectator || !raid.participants.has(player.characterId)) {
      return { staggered: false, staggerCount: 0, reason: "NOT_RAID_PARTICIPANT" };
    }
    if (player.zoneId !== "LABYRINTH_BOSS_CHAMBER") {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "OUT_OF_BOSS_CHAMBER" };
    }
    const distToBoss = Math.hypot(
      player.x - FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
      player.z - FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
    );
    if (distToBoss > 12.0) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "PARRY_OUT_OF_RANGE" };
    }
    const parryableTelegraph = raid.activeTelegraphs.find((t) => t.parryable && t.remainingSeconds > 0);
    if (!parryableTelegraph) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "NO_PARRYABLE_TELEGRAPH" };
    }
    raid.staggerCount += 1;
    if (raid.staggerCount >= raid.bossConfig.staggerThreshold) {
      raid.staggerCount = 0;
      raid.vulnerableRemainingSeconds = 6.0;
      raid.activeTelegraphs.length = 0;
      return { staggered: true, staggerCount: 0 };
    }
    return { staggered: false, staggerCount: raid.staggerCount };
  }

  public getSnapshot(raidId: string, nowMs: number = Date.now()): ServerRaidStateSyncDTO | null {
    const raid = this.raids.get(raidId);
    if (!raid) return null;
    const participants = [...raid.participants.values()].map((p) => ({
      characterId: p.characterId,
      name: p.name,
      level: p.level,
      role: (p.isSpectator || raid.spectators.has(p.characterId) ? "SPECTATOR" : "PARTICIPANT") as
        | "PARTICIPANT"
        | "SPECTATOR",
      isDead: p.isDead,
    }));
    return {
      raidId: raid.raidId,
      bossId: raid.bossId,
      bossName: raid.bossConfig.name,
      state: raid.state,
      bossHp: raid.bossHp,
      bossMaxHp: raid.bossMaxHp,
      bossPhase: raid.bossPhase,
      enraged: raid.enraged,
      staggerCount: raid.staggerCount,
      staggerThreshold: raid.bossConfig.staggerThreshold,
      weakPointActive: raid.vulnerableRemainingSeconds > 0,
      activeTelegraphs: raid.activeTelegraphs.map((t) => ({
        id: t.id,
        skillId: t.skillId,
        x: t.x,
        z: t.z,
        radius: t.radius,
        remainingSeconds: Number(Math.max(0, t.remainingSeconds).toFixed(2)),
        parryable: t.parryable,
      })),
      participants,
      timestamp: nowMs,
    };
  }

  public step(raidId: string, dt: number, nowMs: number = Date.now()): void {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE") return;

    raid.elapsedSeconds += dt;
    if (!raid.enraged && raid.elapsedSeconds >= raid.bossConfig.enrageSeconds) {
      raid.enraged = true;
      raid.bossAtk = Math.round(raid.scaling.scaledBossAtk * 1.5);
    }

    if (raid.vulnerableRemainingSeconds > 0) {
      raid.vulnerableRemainingSeconds = Math.max(0, raid.vulnerableRemainingSeconds - dt);
      return;
    }
    if (raid.attackCooldownRemaining > 0) {
      raid.attackCooldownRemaining = Math.max(0, raid.attackCooldownRemaining - dt);
    }
    if (raid.telegraphCooldownRemaining > 0) {
      raid.telegraphCooldownRemaining = Math.max(0, raid.telegraphCooldownRemaining - dt);
    }

    // Resolve active telegraphs (dodgeable AoE)
    for (let i = raid.activeTelegraphs.length - 1; i >= 0; i--) {
      const t = raid.activeTelegraphs[i]!;
      t.remainingSeconds -= dt;
      if (t.remainingSeconds <= 0) {
        raid.activeTelegraphs.splice(i, 1);
        for (const p of raid.participants.values()) {
          if (p.isDead || p.disconnected || p.isSpectator) continue;
          const dist = Math.hypot(p.x - t.x, p.z - t.z);
          if (dist <= t.radius) {
            this.combat.applyEnemyDamageToPlayer({
              attackerId: raid.bossId,
              attackerName: raid.bossConfig.name,
              attackerType: "BOSS",
              attackerLevel: raid.bossConfig.level,
              baseDamage: Math.round(raid.bossAtk * t.damageMultiplier),
              skillId: t.skillId,
              player: p,
            });
          }
        }
      }
    }

    // Spawn phase telegraph
    if (raid.telegraphCooldownRemaining <= 0) {
      raid.telegraphCooldownRemaining = raid.bossPhase === 3 ? 4.0 : 5.5;
      raid.activeTelegraphs.push({
        id: `raid_tel_${Math.round(nowMs)}`,
        skillId: raid.bossPhase === 3 ? "iron_cataclysm" : "vanguard_halberd_sweep",
        x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
        z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
        radius: raid.bossPhase === 3 ? 7.5 : 5.5,
        remainingSeconds: 1.6,
        damageMultiplier: raid.bossPhase === 3 ? 1.8 : 1.4,
        parryable: true,
      });
    }

    // Check Labyrinth zone for participants
    for (const p of raid.participants.values()) {
      if (!p.isDead && !p.disconnected) {
        p.zoneId = resolveLabyrinthZoneAt(p.x, p.z);
      }
    }
  }
}
