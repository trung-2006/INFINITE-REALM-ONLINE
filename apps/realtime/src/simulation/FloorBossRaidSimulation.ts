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
  enrageTransitionRemaining: number;
  bossX: number;
  bossZ: number;
  bossMoveSpeed: number;
  bossAiState: "IDLE" | "CHASE" | "COMBAT" | "ENRAGE_TRANSITION";
  rosterLocked: boolean;
  readonly lockedParticipantIds: Set<string>;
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
  state: "LOBBY" | "ACTIVE" | "DEFEATED" | "FAILED";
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
      enrageTransitionRemaining: 0,
      bossX: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
      bossZ: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
      bossMoveSpeed: bossConfig.baseMoveSpeed,
      bossAiState: "IDLE",
      rosterLocked: false,
      lockedParticipantIds: new Set(),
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
      state: "LOBBY",
    };
    this.raids.set(raidId, raid);
    this.recalculateScaling(raidId, nowMs);
    return raid;
  }

  public getRaid(raidId: string): FloorBossRaidInstance | undefined {
    return this.raids.get(raidId);
  }

  public startRaid(raidId: string, nowMs: number = Date.now()): boolean {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state === "DEFEATED" || raid.state === "FAILED") return false;
    if (raid.state === "ACTIVE" && raid.rosterLocked) return true;

    // Compute final scaling ONCE before locking roster (ignores NPC/Bot/Spectator/AFK)
    this.recalculateScaling(raidId, nowMs);
    raid.lockedParticipantIds.clear();
    for (const charId of raid.scaling.eligibleCharacterIds) {
      raid.lockedParticipantIds.add(charId);
    }
    for (const [charId, p] of raid.participants.entries()) {
      if (!p.isSpectator && !raid.spectators.has(charId) && p.authenticated) {
        raid.lockedParticipantIds.add(charId);
      }
    }
    raid.rosterLocked = true;
    raid.state = "ACTIVE";
    raid.bossAiState = "CHASE";
    return true;
  }

  public joinParticipant(raidId: string, player: SimPlayer, nowMs: number = Date.now()): FloorBossRaidScalingResult | null {
    const raid = this.raids.get(raidId);
    if (!raid || raid.state === "DEFEATED" || raid.state === "FAILED") return null;
    if (!player.authenticated || !player.characterId) return null;

    if (player.isSpectator) {
      raid.spectators.add(player.characterId);
      player.effectiveStatMultiplier = 1.0;
      return raid.rosterLocked ? raid.scaling : this.recalculateScaling(raidId, nowMs);
    }

    // If Raid is already ACTIVE / roster locked:
    // - Original locked participants may reconnect into their slot WITHOUT changing scaling.
    // - Latecomers are forced into Spectator mode and CANNOT alter Boss HP or scaling!
    if (raid.rosterLocked || raid.state === "ACTIVE") {
      if (raid.lockedParticipantIds.has(player.characterId)) {
        player.lastRaidActiveAt = nowMs;
        raid.participants.set(player.characterId, player);
        player.effectiveStatMultiplier = raid.scaling.playerEffectiveStatMult;
        return raid.scaling;
      }
      player.isSpectator = true;
      raid.spectators.add(player.characterId);
      player.effectiveStatMultiplier = 1.0;
      return raid.scaling;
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
    // Leaving/disconnecting mid-fight NEVER reduces Boss HP or scaling once roster is locked!
    if (raid.rosterLocked || raid.state !== "LOBBY") {
      return raid.scaling;
    }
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
    // Never recalculate Boss HP/ATK/DEF after roster is locked
    if (raid.rosterLocked) {
      return raid.scaling;
    }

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
        (raid.state === "ACTIVE" || raid.state === "LOBBY") && eligibleSet.has(charId)
          ? nextScaling.playerEffectiveStatMult
          : 1.0;
    }
    return raid.scaling;
  }

  public restoreRaidStateFromPersistence(
    raidId: string,
    persisted: {
      readonly status: "LOBBY" | "ACTIVE" | "DEFEATED" | "FAILED";
      readonly bossHp: number;
      readonly bossMaxHp: number;
      readonly bossPhase: 1 | 2 | 3;
      readonly enrageTriggered: boolean;
      readonly rosterLocked: boolean;
      readonly lockedParticipantIds: readonly string[];
      readonly bossX: number;
      readonly bossZ: number;
      readonly aiState: "IDLE" | "CHASE" | "COMBAT" | "ENRAGE_TRANSITION";
    },
  ): void {
    const raid = this.createRaid(raidId);
    raid.state = persisted.status;
    raid.bossMaxHp = persisted.bossMaxHp;
    raid.bossHp = persisted.bossHp;
    raid.bossPhase = persisted.bossPhase;
    raid.rosterLocked = persisted.rosterLocked;
    raid.lockedParticipantIds.clear();
    for (const id of persisted.lockedParticipantIds) {
      raid.lockedParticipantIds.add(id);
    }
    raid.bossX = persisted.bossX;
    raid.bossZ = persisted.bossZ;
    raid.bossAiState = persisted.aiState;
    if (persisted.rosterLocked) {
      const count = Math.max(1, persisted.lockedParticipantIds.length);
      raid.scaling = {
        ...computeFloorBossRaidScaling(count, raid.bossConfig),
        eligibleCharacterIds: [...persisted.lockedParticipantIds],
      };
    }
    if (persisted.enrageTriggered) {
      raid.enraged = true;
      raid.bossAtk = Math.round(raid.scaling.scaledBossAtk * raid.bossConfig.enrage.atkMult);
      raid.bossDef = Math.round(raid.scaling.scaledBossDef * raid.bossConfig.enrage.defMult);
      raid.bossMoveSpeed = Number((raid.bossConfig.baseMoveSpeed * raid.bossConfig.enrage.moveSpeedMult).toFixed(2));
    }
  }

  private triggerEnrageIfEligible(raid: FloorBossRaidInstance): void {
    if (raid.enraged || raid.bossHp <= 0 || raid.state === "DEFEATED") return;
    if (raid.bossHp <= raid.bossMaxHp * raid.bossConfig.enrage.hpThresholdRatio) {
      raid.enraged = true;
      raid.bossAiState = "ENRAGE_TRANSITION";
      raid.enrageTransitionRemaining = 1.2;
      raid.bossAtk = Math.round(raid.scaling.scaledBossAtk * raid.bossConfig.enrage.atkMult);
      raid.bossDef = Math.round(raid.scaling.scaledBossDef * raid.bossConfig.enrage.defMult);
      raid.bossMoveSpeed = Number(
        (raid.bossConfig.baseMoveSpeed * raid.bossConfig.enrage.moveSpeedMult).toFixed(2),
      );
      raid.telegraphCooldownRemaining = Math.min(raid.telegraphCooldownRemaining, 1.2);
    }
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
    if (!raid || raid.state === "DEFEATED" || raid.state === "FAILED") {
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
    if (raid.state === "LOBBY") {
      this.startRaid(raidId, nowMs);
    }

    const dx = raid.bossX - attacker.x;
    const dz = raid.bossZ - attacker.z;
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
    if (!raid || raid.state === "DEFEATED" || raid.state === "FAILED" || attacker.isDead || !attacker.authenticated) return 0;
    if (attacker.isSpectator || !raid.participants.has(attacker.characterId)) return 0;
    if (attacker.zoneId !== "LABYRINTH_BOSS_CHAMBER") return 0;

    if (raid.state === "LOBBY") {
      this.startRaid(raidId, nowMs);
    }

    attacker.lastRaidActiveAt = nowMs;
    const scaling = raid.scaling;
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
      raid.activeTelegraphs.length = 0;
      for (const p of raid.participants.values()) {
        p.effectiveStatMultiplier = 1.0;
      }
    } else {
      // Trigger Enrage strictly once at <= 50% HP (never resets on phase change)
      this.triggerEnrageIfEligible(raid);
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
    const dx = raid.bossX - player.x;
    const dz = raid.bossZ - player.z;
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
      rosterLocked: raid.rosterLocked,
      bossHp: raid.bossHp,
      bossMaxHp: raid.bossMaxHp,
      bossPhase: raid.bossPhase,
      enraged: raid.enraged,
      bossPosition: { x: Number(raid.bossX.toFixed(2)), z: Number(raid.bossZ.toFixed(2)) },
      bossAiState: raid.bossAiState,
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
      raid.bossAiState = "ENRAGE_TRANSITION";
      raid.enrageTransitionRemaining = 1.2;
      raid.bossAtk = Math.round(raid.scaling.scaledBossAtk * raid.bossConfig.enrage.atkMult);
      raid.bossDef = Math.round(raid.scaling.scaledBossDef * raid.bossConfig.enrage.defMult);
      raid.bossMoveSpeed = Number(
        (raid.bossConfig.baseMoveSpeed * raid.bossConfig.enrage.moveSpeedMult).toFixed(2),
      );
    }

    if (raid.enrageTransitionRemaining > 0) {
      raid.enrageTransitionRemaining = Math.max(0, raid.enrageTransitionRemaining - dt);
      if (raid.enrageTransitionRemaining === 0) {
        raid.bossAiState = "CHASE";
      }
    }

    if (raid.vulnerableRemainingSeconds > 0) {
      raid.vulnerableRemainingSeconds = Math.max(0, raid.vulnerableRemainingSeconds - dt);
      return;
    }

    // Dynamic Boss Movement & Target Selection inside Boss Chamber
    const chamberTargets = [...raid.participants.values()].filter(
      (p) => !p.isDead && !p.disconnected && !p.isSpectator && p.zoneId === "LABYRINTH_BOSS_CHAMBER",
    );
    let primaryTarget = chamberTargets[0];
    if (chamberTargets.length > 1) {
      // In Phase 2/Enraged, Boss dynamically switches to nearest / highest pressure target
      primaryTarget = chamberTargets.reduce((best, cur) => {
        const dBest = Math.hypot(best.x - raid.bossX, best.z - raid.bossZ);
        const dCur = Math.hypot(cur.x - raid.bossX, cur.z - raid.bossZ);
        return raid.enraged || raid.bossPhase >= 2 ? (dCur < dBest ? cur : best) : best;
      });
    }
    if (primaryTarget && raid.enrageTransitionRemaining <= 0) {
      const dx = primaryTarget.x - raid.bossX;
      const dz = primaryTarget.z - raid.bossZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.8) {
        raid.bossAiState = "CHASE";
        const stepDist = Math.min(dist - 2.5, raid.bossMoveSpeed * dt);
        raid.bossX = Math.max(-22, Math.min(22, raid.bossX + (dx / dist) * stepDist));
        raid.bossZ = Math.max(50, Math.min(92, raid.bossZ + (dz / dist) * stepDist));
      } else {
        raid.bossAiState = "COMBAT";
      }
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

    // Spawn distinct phase-specific + Enrage attack patterns & telegraphs
    if (raid.telegraphCooldownRemaining <= 0) {
      raid.phasePatternStep += 1;
      const targetPlayer = primaryTarget;
      const cdFactor = raid.enraged ? 1 / raid.bossConfig.enrage.attackSpeedMult : 1.0;

      if (raid.bossPhase === 1) {
        raid.telegraphCooldownRemaining = Number((4.2 * cdFactor).toFixed(2));
        raid.activeTelegraphs.push({
          id: `raid_tel_p1_${Math.round(nowMs)}_${raid.phasePatternStep}`,
          skillId: raid.enraged ? "enraged_berserk_rush" : "vanguard_halberd_sweep",
          x: raid.enraged && targetPlayer ? targetPlayer.x : raid.bossX,
          z: raid.enraged && targetPlayer ? targetPlayer.z : raid.bossZ,
          radius: 5.5,
          remainingSeconds: raid.enraged ? 1.25 : 1.6,
          damageMultiplier: 1.3,
          parryable: true,
        });
      } else if (raid.bossPhase === 2) {
        raid.telegraphCooldownRemaining = Number((3.2 * cdFactor).toFixed(2));
        if (raid.phasePatternStep % 2 === 1 && targetPlayer) {
          raid.activeTelegraphs.push({
            id: `raid_tel_p2a_${Math.round(nowMs)}_${raid.phasePatternStep}`,
            skillId: raid.enraged ? "enraged_berserk_rush" : "iron_shield_bash",
            x: targetPlayer.x,
            z: targetPlayer.z,
            radius: raid.enraged ? 5.5 : 4.8,
            remainingSeconds: raid.enraged ? 1.15 : 1.35,
            damageMultiplier: 1.55,
            parryable: true,
          });
        } else {
          raid.activeTelegraphs.push({
            id: `raid_tel_p2b_${Math.round(nowMs)}_${raid.phasePatternStep}`,
            skillId: "vanguard_twin_cleave",
            x: raid.bossX,
            z: raid.bossZ,
            radius: 6.5,
            remainingSeconds: 1.5,
            damageMultiplier: 1.45,
            parryable: true,
          });
        }
      } else {
        raid.telegraphCooldownRemaining = Number((2.4 * cdFactor).toFixed(2));
        raid.activeTelegraphs.push({
          id: `raid_tel_p3a_${Math.round(nowMs)}_${raid.phasePatternStep}`,
          skillId: "iron_cataclysm",
          x: raid.bossX,
          z: raid.bossZ,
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
