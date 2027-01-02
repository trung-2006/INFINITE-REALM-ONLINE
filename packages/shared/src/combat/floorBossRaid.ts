/**
 * TASK 020-E-HF1 — Floor Boss Raid 10-Player Baseline & Hidden Scaling
 *
 * Strictly scoped to Floor Boss Raid encounters (NEVER applied to Q6 Dungeon Boss).
 * - 10 eligible, active, non-AFK, non-spectator, non-NPC human players = 1.0x baseline.
 * - Below 10 players: Server secretly scales Boss HP/ATK/DEF UP and participant effective
 *   combat stats DOWN without modifying PostgreSQL base stats or exposing any debuff UI.
 */

export const FLOOR_BOSS_RAID_BASELINE_PLAYERS = 10 as const;
export const FLOOR_BOSS_AFK_TIMEOUT_MS = 45_000 as const;
export const FLOOR_BOSS_DEFAULT_MIN_PARTICIPATION_MS = 5_000 as const;
export const FLOOR_BOSS_DEFAULT_MIN_CONTRIBUTION = 25 as const;

export interface FloorBossParryWindowConfig {
  /** Parry is only valid when telegraph remainingSeconds <= openBeforeImpactSeconds and > closeBeforeImpactSeconds. */
  readonly openBeforeImpactSeconds: number;
  readonly closeBeforeImpactSeconds: number;
}

export const FLOOR_01_BOSS_PARRY_WINDOW: FloorBossParryWindowConfig = {
  openBeforeImpactSeconds: 0.85,
  closeBeforeImpactSeconds: 0.0,
};

export interface FloorBossEnrageConfig {
  readonly hpThresholdRatio: number;
  readonly atkMult: number;
  readonly defMult: number;
  readonly attackSpeedMult: number;
  readonly moveSpeedMult: number;
}

export const FLOOR_01_BOSS_ENRAGE_CONFIG: FloorBossEnrageConfig = {
  hpThresholdRatio: 0.5,
  atkMult: 1.35,
  defMult: 1.25,
  attackSpeedMult: 1.35,
  moveSpeedMult: 1.45,
};

export interface FloorBossSpecConfig {
  readonly bossId: string;
  readonly floorId: string;
  readonly name: string;
  readonly level: number;
  readonly baseMaxHp: number;
  readonly baseAtk: number;
  readonly baseDef: number;
  readonly baseMoveSpeed: number;
  readonly enrageSeconds: number;
  readonly staggerThreshold: number;
  readonly weakPointDamageMult: number;
  readonly maxBossHpMultAt1Player: number;
  readonly maxBossAtkMultAt1Player: number;
  readonly maxBossDefMultAt1Player: number;
  readonly minPlayerEffectiveStatMultAt1Player: number;
  readonly parryWindow: FloorBossParryWindowConfig;
  readonly enrage: FloorBossEnrageConfig;
}

export const FLOOR_01_TOWER_BOSS_CONFIG: FloorBossSpecConfig = {
  bossId: "floor_01_tower_boss",
  floorId: "floor_01",
  name: "Kaelen, The Iron Vanguard",
  level: 10,
  baseMaxHp: 6000,
  baseAtk: 42,
  baseDef: 18,
  baseMoveSpeed: 3.2,
  enrageSeconds: 240,
  staggerThreshold: 3,
  weakPointDamageMult: 1.5,
  maxBossHpMultAt1Player: 2.4,
  maxBossAtkMultAt1Player: 1.85,
  maxBossDefMultAt1Player: 1.65,
  minPlayerEffectiveStatMultAt1Player: 0.48,
  parryWindow: FLOOR_01_BOSS_PARRY_WINDOW,
  enrage: FLOOR_01_BOSS_ENRAGE_CONFIG,
};

export interface RaidParticipantCandidate {
  readonly characterId: string;
  readonly authenticated: boolean;
  readonly isNpc?: boolean;
  readonly isSpectator?: boolean;
  readonly isDead?: boolean;
  readonly lastActiveAt: number;
}

export interface FloorBossRaidScalingResult {
  readonly activeParticipantCount: number;
  readonly eligibleCharacterIds: readonly string[];
  readonly bossHpMult: number;
  readonly bossAtkMult: number;
  readonly bossDefMult: number;
  readonly playerEffectiveStatMult: number;
  readonly scaledBossMaxHp: number;
  readonly scaledBossAtk: number;
  readonly scaledBossDef: number;
}

/**
 * Counts strictly eligible, active, non-AFK human participants (deduplicated by characterId).
 */
export function filterEligibleRaidParticipants(
  candidates: readonly RaidParticipantCandidate[],
  nowMs: number,
  afkTimeoutMs: number = FLOOR_BOSS_AFK_TIMEOUT_MS,
): string[] {
  const unique = new Set<string>();
  for (const c of candidates) {
    if (!c.characterId || !c.authenticated) continue;
    if (c.isNpc || c.isSpectator || c.isDead) continue;
    if (nowMs - c.lastActiveAt > afkTimeoutMs) continue;
    unique.add(c.characterId);
  }
  return [...unique];
}

/**
 * Computes hidden Floor Boss Raid scaling for 1..10 active players.
 * Note: Returns NO UI debuff label/icon — strictly internal server authority.
 */
export function computeFloorBossRaidScaling(
  activeParticipantCount: number,
  bossConfig: FloorBossSpecConfig = FLOOR_01_TOWER_BOSS_CONFIG,
): FloorBossRaidScalingResult {
  const clamped = Math.max(1, Math.min(FLOOR_BOSS_RAID_BASELINE_PLAYERS, Math.floor(activeParticipantCount)));
  const shortfall = (FLOOR_BOSS_RAID_BASELINE_PLAYERS - clamped) / (FLOOR_BOSS_RAID_BASELINE_PLAYERS - 1);

  const bossHpMult = Number((1 + shortfall * (bossConfig.maxBossHpMultAt1Player - 1)).toFixed(4));
  const bossAtkMult = Number((1 + shortfall * (bossConfig.maxBossAtkMultAt1Player - 1)).toFixed(4));
  const bossDefMult = Number((1 + shortfall * (bossConfig.maxBossDefMultAt1Player - 1)).toFixed(4));
  const playerEffectiveStatMult = Number(
    (1 - shortfall * (1 - bossConfig.minPlayerEffectiveStatMultAt1Player)).toFixed(4),
  );

  return {
    activeParticipantCount: clamped,
    eligibleCharacterIds: [],
    bossHpMult,
    bossAtkMult,
    bossDefMult,
    playerEffectiveStatMult,
    scaledBossMaxHp: Math.round(bossConfig.baseMaxHp * bossHpMult),
    scaledBossAtk: Math.round(bossConfig.baseAtk * bossAtkMult),
    scaledBossDef: Math.round(bossConfig.baseDef * bossDefMult),
  };
}
