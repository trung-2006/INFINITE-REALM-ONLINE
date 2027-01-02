import {
  computeFloorBossRaidScaling,
  filterEligibleRaidParticipants,
  FLOOR_01_LABYRINTH_BOSS_SPAWN,
  FLOOR_01_TOWER_BOSS_CONFIG,
  FLOOR_BOSS_AFK_TIMEOUT_MS,
  FLOOR_BOSS_DEFAULT_MIN_CONTRIBUTION,
  FLOOR_BOSS_DEFAULT_MIN_PARTICIPATION_MS,
  resolveLabyrinthZoneAt,
  type FloorBossRaidScalingResult,
  type FloorBossSpecConfig,
  type ServerRaidStateSyncDTO,
} from "@infinite-realm/shared";
import {
  SIM_SKILLS,
} from "../config/WorldSimulationConfig.js";
import type { CombatSimulation } from "./CombatSimulation.js";
import type { SimPlayer } from "./SimEntities.js";

export interface FloorBossRaidTelegraph {
  readonly id: string;
  readonly skillId: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  remainingSeconds: number;
  damageMultiplier: number;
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
  readonly parriedTelegraphs: Map<string, Set<string>>;
  readonly contributions: Map<string, number>;
  readonly joinedAt: Map<string, number>;
  minParticipationMs: number;
  minContributionScore: number;
  phasePatternStep: number;
  lastValidHitCharacterId: string | null;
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
      parriedTelegraphs: new Map(),
      contributions: new Map(),
      joinedAt: new Map(),
      minParticipationMs: FLOOR_BOSS_DEFAULT_MIN_PARTICIPATION_MS,
      minContributionScore: FLOOR_BOSS_DEFAULT_MIN_CONTRIBUTION,
      phasePatternStep: 0,
      lastValidHitCharacterId: null,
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
    if (!raid.joinedAt.has(player.characterId)) {
      raid.joinedAt.set(player.characterId, nowMs);
    }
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

  public markRaidClearedFromPersistence(raidId: string): void {
    const raid = this.raids.get(raidId);
    if (!raid) return;
    raid.state = "DEFEATED";
    raid.bossHp = 0;
    raid.activeTelegraphs.length = 0;
    for (const p of raid.participants.values()) {
      p.effectiveStatMultiplier = 1.0;
    }
  }

  public recordSupportContribution(raidId: string, player: SimPlayer, score: number = 30, nowMs: number = Date.now()): void {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE" || player.isDead || !player.authenticated) return;
    if (player.isSpectator || !raid.participants.has(player.characterId)) return;
    player.lastRaidActiveAt = nowMs;
    raid.contributions.set(
      player.characterId,
      (raid.contributions.get(player.characterId) ?? 0) + Math.max(0, score),
    );
  }

  public getEligibleRewardCharacterIds(raidId: string, nowMs: number = Date.now()): string[] {
    const raid = this.raids.get(raidId);
    if (!raid) return [];
    const eligible: string[] = [];
    for (const [charId, p] of raid.participants.entries()) {
      if (!p.authenticated || p.isSpectator || raid.spectators.has(charId)) continue;
      if (p.isDead || p.disconnected) continue;
      if (nowMs - (p.lastRaidActiveAt ?? nowMs) > FLOOR_BOSS_AFK_TIMEOUT_MS) continue;
      const joined = raid.joinedAt.get(charId) ?? nowMs;
      if (nowMs - joined < raid.minParticipationMs) continue;
      if ((raid.contributions.get(charId) ?? 0) < raid.minContributionScore) continue;
      eligible.push(charId);
    }
    return eligible;
  }

  public attackBossAuthoritative(
    raidId: string,
    attacker: SimPlayer,
    skillId?: string,
    nowMs: number = Date.now(),
  ): { readonly ok: true; readonly damage: number } | { readonly ok: false; readonly code: string; readonly message: string } {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE") {
      return { ok: false, code: "RAID_NOT_ACTIVE", message: "Floor Boss Raid không hoạt động." };
    }
    if (!attacker.authenticated || attacker.isDead) {
      return { ok: false, code: "PLAYER_CANNOT_ATTACK", message: "Nhân vật không thể tấn công lúc này." };
    }
    if (attacker.isSpectator || !raid.participants.has(attacker.characterId)) {
      return { ok: false, code: "NOT_RAID_PARTICIPANT", message: "Bạn chưa tham gia Floor Boss Raid." };
    }
    if (attacker.zoneId !== "LABYRINTH_BOSS_CHAMBER") {
      return { ok: false, code: "OUT_OF_BOSS_CHAMBER", message: "Cần đứng trong Boss Chamber để tấn công." };
    }

    const dx = FLOOR_01_LABYRINTH_BOSS_SPAWN.x - attacker.x;
    const dz = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - attacker.z;
    const dist = Math.hypot(dx, dz);

    let serverSkillMult = 1.0;
    let maxRange = 4.5;
    let validatedSkill: (typeof SIM_SKILLS)[number] | null = null;

    if (skillId && skillId !== "basic_attack") {
      const skill = SIM_SKILLS.find((s) => s.id === skillId);
      if (!skill || skill.damageMultiplier <= 0) {
        return { ok: false, code: "INVALID_SKILL", message: "Kỹ năng không hợp lệ." };
      }
      const hasUnlocked =
        Array.isArray(attacker.unlockedSkillIds) && attacker.unlockedSkillIds.includes(skill.id);
      if (!hasUnlocked || attacker.level < skill.unlockLevel) {
        return { ok: false, code: "SKILL_LOCKED", message: "Chưa mở khóa kỹ năng này." };
      }
      if ((attacker.skillCooldowns[skill.slot] ?? 0) > 0) {
        return { ok: false, code: "SKILL_ON_COOLDOWN", message: "Kỹ năng đang hồi chiêu." };
      }
      if (attacker.mp < skill.mpCost) {
        return { ok: false, code: "INSUFFICIENT_MP", message: "Không đủ MP." };
      }
      maxRange = Math.max(4.5, skill.range + 1.5);
      if (dist > maxRange) {
        return { ok: false, code: "OUT_OF_RANGE", message: "Boss ngoài tầm kỹ năng." };
      }
      validatedSkill = skill;
      serverSkillMult = skill.damageMultiplier;
    } else {
      if (dist > maxRange) {
        return { ok: false, code: "OUT_OF_RANGE", message: "Cần tiến lại gần Boss hơn để tấn công." };
      }
      if (attacker.attackCooldownRemaining > 0) {
        return { ok: false, code: "ATTACK_ON_COOLDOWN", message: "Đòn đánh đang hồi." };
      }
    }

    if (dist > 1.5) {
      const fx = Math.sin(attacker.rotY);
      const fz = Math.cos(attacker.rotY);
      const dot = (fx * dx + fz * dz) / dist;
      if (dot < 0.2) {
        return { ok: false, code: "WRONG_FACING", message: "Cần hướng mặt về phía Floor Boss." };
      }
    }

    // Mutate MP & Cooldown ONLY AFTER all validations pass!
    if (validatedSkill) {
      attacker.mp = Math.max(0, attacker.mp - validatedSkill.mpCost);
      attacker.skillCooldowns[validatedSkill.slot] = validatedSkill.cooldownSeconds;
    } else {
      attacker.attackCooldownRemaining = 0.6;
    }

    const damage = this.applyDamageToBoss(raidId, attacker, serverSkillMult, nowMs);
    return { ok: true, damage };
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
    const mitigated = Math.max(
      Math.max(1, Math.round(effectiveAtk * 0.25)),
      Math.round(effectiveAtk - raid.bossDef * 0.45),
    );

    raid.lastValidHitCharacterId = attacker.characterId;
    raid.contributions.set(
      attacker.characterId,
      (raid.contributions.get(attacker.characterId) ?? 0) + mitigated,
    );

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

  public triggerParryOrCounter(
    raidId: string,
    player: SimPlayer,
    telegraphId?: string,
  ): { readonly staggered: boolean; readonly staggerCount: number; readonly reason?: string } {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state !== "ACTIVE" || player.isDead || !player.authenticated) {
      return { staggered: false, staggerCount: 0, reason: "RAID_NOT_ACTIVE" };
    }
    if (!telegraphId || typeof telegraphId !== "string") {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "TELEGRAPH_ID_REQUIRED" };
    }
    if (player.isSpectator || !raid.participants.has(player.characterId)) {
      return { staggered: false, staggerCount: 0, reason: "NOT_RAID_PARTICIPANT" };
    }
    if (player.zoneId !== "LABYRINTH_BOSS_CHAMBER") {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "OUT_OF_BOSS_CHAMBER" };
    }
    const dx = FLOOR_01_LABYRINTH_BOSS_SPAWN.x - player.x;
    const dz = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - player.z;
    const distToBoss = Math.hypot(dx, dz);
    if (distToBoss > 12.0) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "PARRY_OUT_OF_RANGE" };
    }
    if (distToBoss > 1.5) {
      const fx = Math.sin(player.rotY);
      const fz = Math.cos(player.rotY);
      const dot = (fx * dx + fz * dz) / distToBoss;
      if (dot < 0.1) {
        return { staggered: false, staggerCount: raid.staggerCount, reason: "PARRY_WRONG_FACING" };
      }
    }
    const parryableTelegraph = raid.activeTelegraphs.find(
      (t) => t.id === telegraphId && t.parryable && t.remainingSeconds > 0,
    );
    if (!parryableTelegraph) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "NO_PARRYABLE_TELEGRAPH" };
    }
    const distToTelegraph = Math.hypot(player.x - parryableTelegraph.x, player.z - parryableTelegraph.z);
    if (distToTelegraph > parryableTelegraph.radius + 1.5) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "PARRY_OUT_OF_TELEGRAPH_ZONE" };
    }
    const pw = raid.bossConfig.parryWindow;
    if (parryableTelegraph.remainingSeconds > pw.openBeforeImpactSeconds) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "PARRY_TOO_EARLY" };
    }
    if (parryableTelegraph.remainingSeconds <= pw.closeBeforeImpactSeconds) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "PARRY_TOO_LATE" };
    }
    let parriedSet = raid.parriedTelegraphs.get(parryableTelegraph.id);
    if (!parriedSet) {
      parriedSet = new Set();
      raid.parriedTelegraphs.set(parryableTelegraph.id, parriedSet);
    }
    if (parriedSet.has(player.characterId)) {
      return { staggered: false, staggerCount: raid.staggerCount, reason: "ALREADY_PARRIED_TELEGRAPH" };
    }
    parriedSet.add(player.characterId);
    // Real combat impact: parrying halves the incoming telegraph damage
    parryableTelegraph.damageMultiplier = Math.max(0.4, parryableTelegraph.damageMultiplier * 0.5);
    player.lastRaidActiveAt = Date.now();
    raid.contributions.set(
      player.characterId,
      (raid.contributions.get(player.characterId) ?? 0) + 50,
    );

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
        parryWindowOpen:
          t.parryable &&
          t.remainingSeconds <= raid.bossConfig.parryWindow.openBeforeImpactSeconds &&
          t.remainingSeconds > raid.bossConfig.parryWindow.closeBeforeImpactSeconds,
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

    // Spawn distinct phase-specific attack patterns & telegraphs
    if (raid.telegraphCooldownRemaining <= 0) {
      raid.phasePatternStep += 1;
      const targetPlayer = [...raid.participants.values()].find(
        (p) => !p.isDead && !p.disconnected && !p.isSpectator && p.zoneId === "LABYRINTH_BOSS_CHAMBER",
      );

      if (raid.bossPhase === 1) {
        raid.telegraphCooldownRemaining = 4.2;
        raid.activeTelegraphs.push({
          id: `raid_tel_p1_${Math.round(nowMs)}_${raid.phasePatternStep}`,
          skillId: "vanguard_halberd_sweep",
          x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
          z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
          radius: 5.5,
          remainingSeconds: 1.6,
          damageMultiplier: 1.3,
          parryable: true,
        });
      } else if (raid.bossPhase === 2) {
        raid.telegraphCooldownRemaining = 3.2;
        if (raid.phasePatternStep % 2 === 1 && targetPlayer) {
          raid.activeTelegraphs.push({
            id: `raid_tel_p2a_${Math.round(nowMs)}_${raid.phasePatternStep}`,
            skillId: "iron_shield_bash",
            x: targetPlayer.x,
            z: targetPlayer.z,
            radius: 4.8,
            remainingSeconds: 1.35,
            damageMultiplier: 1.55,
            parryable: true,
          });
        } else {
          raid.activeTelegraphs.push({
            id: `raid_tel_p2b_${Math.round(nowMs)}_${raid.phasePatternStep}`,
            skillId: "vanguard_twin_cleave",
            x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
            z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
            radius: 6.5,
            remainingSeconds: 1.5,
            damageMultiplier: 1.45,
            parryable: true,
          });
        }
      } else {
        raid.telegraphCooldownRemaining = raid.enraged ? 1.8 : 2.4;
        raid.activeTelegraphs.push({
          id: `raid_tel_p3a_${Math.round(nowMs)}_${raid.phasePatternStep}`,
          skillId: "iron_cataclysm",
          x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
          z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
          radius: 8.5,
          remainingSeconds: 1.4,
          damageMultiplier: 1.85,
          parryable: true,
        });
        if (targetPlayer) {
          raid.activeTelegraphs.push({
            id: `raid_tel_p3b_${Math.round(nowMs)}_${raid.phasePatternStep}`,
            skillId: "crimson_aftershock",
            x: targetPlayer.x,
            z: targetPlayer.z,
            radius: 4.5,
            remainingSeconds: 1.8,
            damageMultiplier: 1.5,
            parryable: false,
          });
        }
      }
    }

    // Check Labyrinth zone for participants
    for (const p of raid.participants.values()) {
      if (!p.isDead && !p.disconnected) {
        p.zoneId = resolveLabyrinthZoneAt(p.x, p.z);
      }
    }
  }
}
