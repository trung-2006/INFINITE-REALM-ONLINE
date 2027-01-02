import {
  computeExpRequiredForLevel,
  FLOOR_01_CITY_BOX_COLLIDERS,
  FLOOR_01_CITY_CYLINDER_COLLIDERS,
  FLOOR_01_CITY_PLATFORMS,
  FLOOR_01_PLAYABLE_BOUNDS,
  FLOOR_01_SHARED_ENEMY_LOOT_TABLES,
  FLOOR_01_SHARED_QUESTS,
  SHARED_EQUIPMENT_ITEMS,
  SHARED_ITEM_BY_ID,
  SHARED_NPC_LOOKUP_WITH_ALIASES,
  type ComputedFinalStatsDTO,
  type EnemyAIArchetype,
  type EnemyTier,
  type EquipmentSlotDTO,
  type PersistedBaseStatsDTO,
  type SharedQuestObjectiveType,
} from "@infinite-realm/shared";

export interface SimWorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface SimBoxCollider {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxY: number;
}

export interface SimCylinderCollider {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly maxY: number;
}

export interface SimWalkablePlatform {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly topY: number;
  readonly maxStepUp?: number;
  readonly cylinderRadius?: number;
}

export const MOVEMENT_PHYSICS_CONFIG = {
  walkSpeed: 4.8,
  runSpeed: 8.6,
  acceleration: 18.0,
  deceleration: 20.0,
  airControl: 0.65,
  jumpVelocity: 8.5,
  gravity: -22.0,
  maxFallSpeed: -30.0,
  groundedEpsilon: 0.03,
  colliderRadius: 0.35,
  stepUpSpeed: 9.0,
  defaultStepUpTolerance: 0.28,
} as const;

export const PROGRESSION_RULES = {
  maxLevel: 100,
  maxAttributeValue: 99,
  attributePointsPerLevel: 5,
  expBasePerLevel: 100,
  baseAttackDamage: 15,
  damagePerStr: 1,
  hpPerVit: 10,
  maxMp: 100,
  mpRegenPerSecond: 5,
  baseAttackCooldown: 0.6,
  cooldownReductionPerAgi: 0.005,
  minAttackCooldown: 0.25,
  critChancePerDex: 0.005,
  maxCritChance: 0.5,
  critMultiplier: 2,
  normalAttackRange: 2.9,
  normalAttackMinFacingDot: 0.25,
  lootPickupRange: 4.0,
  npcInteractRange: 5.5,
} as const;

export const FLOOR_01_BOUNDS: SimWorldBounds = FLOOR_01_PLAYABLE_BOUNDS;

export const DUNGEON_BOUNDS: SimWorldBounds = {
  minX: -22.5,
  maxX: 22.5,
  minZ: -32.5,
  maxZ: 103.5,
};

/**
 * Shared Floor 1 structural colliders:
 * - All Sanctuary Capital colliders from @infinite-realm/shared (100% client/server parity across all 8 districts)
 * - Dungeon Gate pillars, threshold & cliffs (gateZ = 123.1)
 */
export const FLOOR_01_BOX_COLLIDERS: readonly SimBoxCollider[] = [
  ...FLOOR_01_CITY_BOX_COLLIDERS,
  // Dungeon Gate Pillars, Threshold & Cliffs (gateZ = 123.1)
  { id: "dungeon_pillar_W", minX: -7.5, maxX: -3.9, minZ: 121.3, maxZ: 124.9, maxY: 12 },
  { id: "dungeon_pillar_E", minX: 3.9, maxX: 7.5, minZ: 121.3, maxZ: 124.9, maxY: 12 },
  { id: "dungeon_portal_threshold", minX: -5.4, maxX: 5.4, minZ: 122.2, maxZ: 125.6, maxY: 12 },
  { id: "dungeon_cliff_W", minX: -27.5, maxX: -5.5, minZ: 122.6, maxZ: 130.6, maxY: 14 },
  { id: "dungeon_cliff_E", minX: 5.5, maxX: 27.5, minZ: 122.6, maxZ: 130.6, maxY: 14 },
];

export const FLOOR_01_CYLINDER_COLLIDERS: readonly SimCylinderCollider[] = [
  ...FLOOR_01_CITY_CYLINDER_COLLIDERS,
  { id: "outskirts_pond", x: -20.2, z: 51, radius: 6.4, maxY: 2 },
  { id: "meadow_windmill", x: 24, z: 48, radius: 3.0, maxY: 12 },
  { id: "mystic_shrine_altar", x: 20, z: 88, radius: 0.85, maxY: 3.0 },
  { id: "dungeon_obelisk_0", x: -9.2, z: 111, radius: 0.95, maxY: 6 },
  { id: "dungeon_obelisk_1", x: 9.2, z: 111, radius: 0.95, maxY: 6 },
  { id: "dungeon_obelisk_2", x: -10.5, z: 118, radius: 0.95, maxY: 6 },
  { id: "dungeon_obelisk_3", x: 10.5, z: 118, radius: 0.95, maxY: 6 },
];

export const FLOOR_01_PLATFORMS: readonly SimWalkablePlatform[] = [
  ...FLOOR_01_CITY_PLATFORMS,
  { id: "mystic_shrine_dais", minX: 16.5, maxX: 23.5, minZ: 84.5, maxZ: 91.5, topY: 0.45, maxStepUp: 0.46, cylinderRadius: 3.5 },
];

export const DUNGEON_STATIC_BOX_COLLIDERS: readonly SimBoxCollider[] = [
  // Corridor side walls (x <= -10 or x >= 10 for z in [-14, 24])
  { id: "dng_corridor_wall_W", minX: -24, maxX: -10, minZ: -14, maxZ: 24, maxY: 8 },
  { id: "dng_corridor_wall_E", minX: 10, maxX: 24, minZ: -14, maxZ: 24, maxY: 8 },
  // Sanctuary side walls (x <= -18 or x >= 18 for z in [24, 62])
  { id: "dng_sanctuary_wall_W", minX: -24, maxX: -18, minZ: 24, maxZ: 62, maxY: 9 },
  { id: "dng_sanctuary_wall_E", minX: 18, maxX: 24, minZ: 24, maxZ: 62, maxY: 9 },
];

export const DUNGEON_GATE_COLLIDERS: Readonly<Record<string, SimBoxCollider>> = {
  dungeon_gate_sanctuary: {
    id: "dungeon_gate_sanctuary",
    minX: -10,
    maxX: 10,
    minZ: 22.8,
    maxZ: 24.2,
    maxY: 6.0,
  },
  dungeon_gate_boss: {
    id: "dungeon_gate_boss",
    minX: -10,
    maxX: 10,
    minZ: 60.8,
    maxZ: 62.2,
    maxY: 6.5,
  },
};

export interface SimZoneDef {
  readonly id: string;
  readonly priority: number;
  readonly bounds: SimWorldBounds;
}

export const FLOOR_01_ZONE_DEFS: readonly SimZoneDef[] = [
  { id: "STARTING_CITY", priority: 10, bounds: { minX: -350, maxX: 350, minZ: -668, maxZ: 34 } },
  { id: "OUTSKIRTS", priority: 20, bounds: { minX: -70, maxX: 70, minZ: 34, maxZ: 70 } },
  { id: "MYSTIC_FOREST", priority: 30, bounds: { minX: -70, maxX: 70, minZ: 70, maxZ: 106 } },
  { id: "DUNGEON_GATE", priority: 40, bounds: { minX: -70, maxX: 70, minZ: 106, maxZ: 136 } },
];

export const DUNGEON_ZONE_DEFS: readonly SimZoneDef[] = [
  { id: "DUNGEON_ENTRANCE", priority: 10, bounds: { minX: -24, maxX: 24, minZ: -35, maxZ: -14 } },
  { id: "DUNGEON_CORRIDOR", priority: 20, bounds: { minX: -24, maxX: 24, minZ: -14, maxZ: 24 } },
  { id: "DUNGEON_SANCTUARY", priority: 30, bounds: { minX: -24, maxX: 24, minZ: 24, maxZ: 62 } },
  { id: "DUNGEON_BOSS_CHAMBER", priority: 40, bounds: { minX: -24, maxX: 24, minZ: 62, maxZ: 108 } },
];

export function resolveZoneAt(mapId: string, x: number, z: number): string {
  const defs = mapId === "dungeon_aethelgard_ruins" ? DUNGEON_ZONE_DEFS : FLOOR_01_ZONE_DEFS;
  const sorted = [...defs].sort((a, b) => a.priority - b.priority);
  for (const def of sorted) {
    if (
      x >= def.bounds.minX &&
      x <= def.bounds.maxX &&
      z >= def.bounds.minZ &&
      z <= def.bounds.maxZ
    ) {
      return def.id;
    }
  }
  return mapId === "dungeon_aethelgard_ruins" ? "DUNGEON_ENTRANCE" : "OUTSKIRTS";
}

export interface SimEnemyTelegraphSkillSpec {
  readonly id: string;
  readonly windupSeconds: number;
  readonly damageMultiplier: number;
  readonly aoeRadius: number;
  readonly cooldownSeconds: number;
  readonly vulnerableSeconds: number;
}

export interface SimEnemySpec {
  readonly id: string;
  readonly preset: string;
  readonly name: string;
  readonly level?: number;
  readonly tier?: EnemyTier;
  readonly archetype?: EnemyAIArchetype;
  readonly telegraphSkill?: SimEnemyTelegraphSkillSpec;
  readonly x: number;
  readonly z: number;
  readonly rotY: number;
  readonly maxHp: number;
  readonly damage: number;
  readonly defense: number;
  readonly expReward: number;
  readonly walkSpeed: number;
  readonly runSpeed: number;
  readonly detectionRange: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  readonly returnDistance: number;
  readonly patrolRadius: number;
  readonly respawnSeconds: number;
  readonly colliderRadius: number;
  readonly territoryBounds: SimWorldBounds;
  readonly isBoss?: boolean;
}

const OUTSKIRTS_ENEMY_BOUNDS: SimWorldBounds = { minX: -48, maxX: 48, minZ: 35.5, maxZ: 68.5 };
const MYSTIC_FOREST_ENEMY_BOUNDS: SimWorldBounds = { minX: -48, maxX: 48, minZ: 71.5, maxZ: 104.5 };
const CORRIDOR_BOUNDS: SimWorldBounds = { minX: -9.2, maxX: 9.2, minZ: -13.0, maxZ: 22.0 };
const SANCTUARY_BOUNDS: SimWorldBounds = { minX: -16.5, maxX: 16.5, minZ: 25.0, maxZ: 59.5 };
const BOSS_ARENA_BOUNDS: SimWorldBounds = { minX: -20.5, maxX: 20.5, minZ: 64.5, maxZ: 101.5 };

export const OVERWORLD_ENEMY_SPECS: readonly SimEnemySpec[] = [
  {
    id: "enemy_forest_wolf_001",
    preset: "forest_wolf",
    name: "Forest Wolf",
    level: 2,
    tier: "NORMAL",
    archetype: "PACK_HUNTER",
    telegraphSkill: {
      id: "wolf_lunge",
      windupSeconds: 0.65,
      damageMultiplier: 1.45,
      aoeRadius: 2.2,
      cooldownSeconds: 5.5,
      vulnerableSeconds: 1.25,
    },
    x: 7.5,
    z: 50.5,
    rotY: -2.4,
    maxHp: 100,
    damage: 10,
    defense: 0,
    expReward: 14,
    walkSpeed: 2.5,
    runSpeed: 4.5,
    detectionRange: 9.0,
    attackRange: 1.8,
    attackCooldown: 1.35,
    returnDistance: 16.0,
    patrolRadius: 3.2,
    respawnSeconds: 8.0,
    colliderRadius: 0.62,
    territoryBounds: OUTSKIRTS_ENEMY_BOUNDS,
  },
  {
    id: "enemy_forest_wolf_002",
    preset: "forest_wolf",
    name: "Forest Wolf",
    x: -6.8,
    z: 60.0,
    rotY: 2.5,
    maxHp: 100,
    damage: 10,
    defense: 0,
    expReward: 25,
    walkSpeed: 2.5,
    runSpeed: 4.5,
    detectionRange: 9.0,
    attackRange: 1.8,
    attackCooldown: 1.35,
    returnDistance: 16.0,
    patrolRadius: 3.0,
    respawnSeconds: 8.0,
    colliderRadius: 0.62,
    territoryBounds: OUTSKIRTS_ENEMY_BOUNDS,
  },
  {
    id: "enemy_forest_wolf_003",
    preset: "forest_wolf",
    name: "Forest Wolf",
    level: 2,
    tier: "NORMAL",
    archetype: "PACK_HUNTER",
    telegraphSkill: {
      id: "wolf_lunge",
      windupSeconds: 0.65,
      damageMultiplier: 1.45,
      aoeRadius: 2.2,
      cooldownSeconds: 5.5,
      vulnerableSeconds: 1.25,
    },
    x: 18.0,
    z: 57.0,
    rotY: -1.8,
    maxHp: 100,
    damage: 10,
    defense: 0,
    expReward: 14,
    walkSpeed: 2.5,
    runSpeed: 4.5,
    detectionRange: 9.0,
    attackRange: 1.8,
    attackCooldown: 1.35,
    returnDistance: 16.0,
    patrolRadius: 3.5,
    respawnSeconds: 8.0,
    colliderRadius: 0.62,
    territoryBounds: OUTSKIRTS_ENEMY_BOUNDS,
  },
  {
    id: "enemy_shadow_wolf_001",
    preset: "forest_wolf",
    name: "Dire Shadow Wolf",
    level: 4,
    tier: "NORMAL",
    archetype: "STALKER",
    telegraphSkill: {
      id: "shadow_pounce",
      windupSeconds: 0.6,
      damageMultiplier: 1.6,
      aoeRadius: 2.4,
      cooldownSeconds: 5.0,
      vulnerableSeconds: 1.3,
    },
    x: -14.0,
    z: 84.0,
    rotY: 1.2,
    maxHp: 165,
    damage: 16,
    defense: 3,
    expReward: 18,
    walkSpeed: 2.8,
    runSpeed: 5.0,
    detectionRange: 10.5,
    attackRange: 1.9,
    attackCooldown: 1.25,
    returnDistance: 18.0,
    patrolRadius: 4.0,
    respawnSeconds: 10.0,
    colliderRadius: 0.65,
    territoryBounds: MYSTIC_FOREST_ENEMY_BOUNDS,
  },
  {
    id: "enemy_corrupted_treant_001",
    preset: "ancient_guardian_elite",
    name: "Corrupted Forest Sentinel",
    level: 5,
    tier: "ELITE",
    archetype: "SENTINEL",
    telegraphSkill: {
      id: "sentinel_slam",
      windupSeconds: 0.85,
      damageMultiplier: 1.75,
      aoeRadius: 3.0,
      cooldownSeconds: 6.5,
      vulnerableSeconds: 1.6,
    },
    x: 14.0,
    z: 92.0,
    rotY: -1.5,
    maxHp: 280,
    damage: 22,
    defense: 6,
    expReward: 24,
    walkSpeed: 2.0,
    runSpeed: 3.4,
    detectionRange: 11.0,
    attackRange: 2.3,
    attackCooldown: 1.75,
    returnDistance: 18.0,
    patrolRadius: 2.5,
    respawnSeconds: 14.0,
    colliderRadius: 0.9,
    territoryBounds: MYSTIC_FOREST_ENEMY_BOUNDS,
  },
];

export const DUNGEON_WAVE_SPECS: readonly {
  readonly waveNumber: number;
  readonly enemies: readonly SimEnemySpec[];
  readonly unlocksGateId?: string;
}[] = [
  {
    waveNumber: 1,
    enemies: [
      { id: "w1_wolf_1", preset: "dungeon_wolf", name: "Dungeon Wolf", x: -3.2, z: -3.5, rotY: Math.PI, maxHp: 85, damage: 11, defense: 0, expReward: 30, walkSpeed: 2.6, runSpeed: 4.5, detectionRange: 11, attackRange: 1.85, attackCooldown: 1.5, returnDistance: 16, patrolRadius: 2.5, respawnSeconds: 0, colliderRadius: 0.72, territoryBounds: CORRIDOR_BOUNDS },
      { id: "w1_wolf_2", preset: "dungeon_wolf", name: "Dungeon Wolf", x: 3.2, z: -1.5, rotY: Math.PI, maxHp: 85, damage: 11, defense: 0, expReward: 30, walkSpeed: 2.6, runSpeed: 4.5, detectionRange: 11, attackRange: 1.85, attackCooldown: 1.5, returnDistance: 16, patrolRadius: 2.5, respawnSeconds: 0, colliderRadius: 0.72, territoryBounds: CORRIDOR_BOUNDS },
      { id: "w1_skel_1", preset: "skeleton_guard", name: "Skeleton Guard", x: 0, z: 4.5, rotY: Math.PI, maxHp: 110, damage: 13, defense: 2, expReward: 35, walkSpeed: 2.2, runSpeed: 3.9, detectionRange: 12, attackRange: 2.0, attackCooldown: 1.65, returnDistance: 18, patrolRadius: 2.2, respawnSeconds: 0, colliderRadius: 0.65, territoryBounds: CORRIDOR_BOUNDS },
    ],
  },
  {
    waveNumber: 2,
    unlocksGateId: "dungeon_gate_sanctuary",
    enemies: [
      { id: "w2_skel_1", preset: "skeleton_guard", name: "Skeleton Guard", x: -3.4, z: 13.5, rotY: Math.PI, maxHp: 110, damage: 13, defense: 2, expReward: 35, walkSpeed: 2.2, runSpeed: 3.9, detectionRange: 12, attackRange: 2.0, attackCooldown: 1.65, returnDistance: 18, patrolRadius: 2.2, respawnSeconds: 0, colliderRadius: 0.65, territoryBounds: CORRIDOR_BOUNDS },
      { id: "w2_skel_2", preset: "skeleton_guard", name: "Skeleton Guard", x: 3.4, z: 15.5, rotY: Math.PI, maxHp: 110, damage: 13, defense: 2, expReward: 35, walkSpeed: 2.2, runSpeed: 3.9, detectionRange: 12, attackRange: 2.0, attackCooldown: 1.65, returnDistance: 18, patrolRadius: 2.2, respawnSeconds: 0, colliderRadius: 0.65, territoryBounds: CORRIDOR_BOUNDS },
      { id: "w2_wolf_1", preset: "dungeon_wolf", name: "Dungeon Wolf", x: 0, z: 17.5, rotY: Math.PI, maxHp: 85, damage: 11, defense: 0, expReward: 30, walkSpeed: 2.6, runSpeed: 4.5, detectionRange: 11, attackRange: 1.85, attackCooldown: 1.5, returnDistance: 16, patrolRadius: 2.5, respawnSeconds: 0, colliderRadius: 0.72, territoryBounds: CORRIDOR_BOUNDS },
    ],
  },
  {
    waveNumber: 3,
    unlocksGateId: "dungeon_gate_boss",
    enemies: [
      { id: "w3_elite_1", preset: "ancient_guardian_elite", name: "Ancient Guardian Elite", x: 0, z: 44.5, rotY: Math.PI, maxHp: 190, damage: 16, defense: 4, expReward: 65, walkSpeed: 2.0, runSpeed: 3.4, detectionRange: 14, attackRange: 2.4, attackCooldown: 1.85, returnDistance: 20, patrolRadius: 2.0, respawnSeconds: 0, colliderRadius: 0.9, territoryBounds: SANCTUARY_BOUNDS },
      { id: "w3_skel_1", preset: "skeleton_guard", name: "Skeleton Guard", x: -6.5, z: 41.0, rotY: Math.PI, maxHp: 110, damage: 13, defense: 2, expReward: 35, walkSpeed: 2.2, runSpeed: 3.9, detectionRange: 12, attackRange: 2.0, attackCooldown: 1.65, returnDistance: 18, patrolRadius: 2.2, respawnSeconds: 0, colliderRadius: 0.65, territoryBounds: SANCTUARY_BOUNDS },
      { id: "w3_skel_2", preset: "skeleton_guard", name: "Skeleton Guard", x: 6.5, z: 41.0, rotY: Math.PI, maxHp: 110, damage: 13, defense: 2, expReward: 35, walkSpeed: 2.2, runSpeed: 3.9, detectionRange: 12, attackRange: 2.0, attackCooldown: 1.65, returnDistance: 18, patrolRadius: 2.2, respawnSeconds: 0, colliderRadius: 0.65, territoryBounds: SANCTUARY_BOUNDS },
    ],
  },
];

export const DUNGEON_BOSS_SPEC: SimEnemySpec = {
  id: "boss_ancient_ruin_guardian",
  preset: "ancient_ruin_guardian_boss",
  name: "ANCIENT RUIN GUARDIAN",
  level: 5,
  tier: "DUNGEON_BOSS",
  archetype: "GUARDIAN",
  x: 0,
  z: 86,
  rotY: Math.PI,
  maxHp: 600,
  damage: 14,
  defense: 6,
  expReward: 150,
  walkSpeed: 2.4,
  runSpeed: 3.8,
  detectionRange: 28,
  attackRange: 3.1,
  attackCooldown: 2.4,
  returnDistance: 40,
  patrolRadius: 0,
  respawnSeconds: 0,
  colliderRadius: 1.35,
  territoryBounds: BOSS_ARENA_BOUNDS,
  isBoss: true,
};

export interface BossPhaseSpec {
  readonly phase: 1 | 2 | 3;
  readonly hpRatioThreshold: number;
  readonly moveSpeed: number;
  readonly meleeDamage: number;
  readonly meleeCooldown: number;
  readonly unlockedSkills: readonly ("skill_ruin_shockwave" | "skill_ancient_energy_eruption")[];
}

export const BOSS_PHASES: readonly BossPhaseSpec[] = [
  { phase: 1, hpRatioThreshold: 1.0, moveSpeed: 2.4, meleeDamage: 14, meleeCooldown: 2.4, unlockedSkills: [] },
  { phase: 2, hpRatioThreshold: 0.7, moveSpeed: 3.2, meleeDamage: 18, meleeCooldown: 1.8, unlockedSkills: ["skill_ruin_shockwave"] },
  { phase: 3, hpRatioThreshold: 0.3, moveSpeed: 3.8, meleeDamage: 22, meleeCooldown: 1.4, unlockedSkills: ["skill_ruin_shockwave", "skill_ancient_energy_eruption"] },
];

export const BOSS_SKILLS = {
  skill_ruin_shockwave: {
    id: "skill_ruin_shockwave" as const,
    name: "Ruin Shockwave",
    damage: 26,
    radius: 5.5,
    telegraphSeconds: 1.4,
    cooldownSeconds: 6.5,
    zoneCount: 1,
    maxCastRange: 14,
  },
  skill_ancient_energy_eruption: {
    id: "skill_ancient_energy_eruption" as const,
    name: "Ancient Energy Eruption",
    damage: 32,
    radius: 3.4,
    telegraphSeconds: 1.3,
    cooldownSeconds: 5.5,
    zoneCount: 3,
    maxCastRange: 22,
  },
} as const;

export interface SimSkillSpec {
  readonly id: string;
  readonly slot: 1 | 2 | 3 | 4;
  readonly name: string;
  readonly unlockLevel: number;
  readonly mpCost: number;
  readonly cooldownSeconds: number;
  readonly mode: "FRONT_CONE" | "SINGLE_PROJECTILE" | "SELF_AOE" | "SELF_BUFF";
  readonly range: number;
  readonly minFacingDot?: number;
  readonly projectileSpeed?: number;
  readonly damageMultiplier: number;
  readonly buffDurationSeconds?: number;
  readonly buffDamageBonus?: number;
}

export const SIM_SKILLS: readonly SimSkillSpec[] = [
  {
    id: "skill_crescent_slash",
    slot: 1,
    name: "Crescent Slash",
    unlockLevel: 1,
    mpCost: 20,
    cooldownSeconds: 5,
    mode: "FRONT_CONE",
    range: 3.5,
    minFacingDot: 0.25,
    damageMultiplier: 1.8,
  },
  {
    id: "skill_arcane_bolt",
    slot: 2,
    name: "Arcane Bolt",
    unlockLevel: 2,
    mpCost: 15,
    cooldownSeconds: 4,
    mode: "SINGLE_PROJECTILE",
    range: 14.0,
    minFacingDot: 0.35,
    projectileSpeed: 18.0,
    damageMultiplier: 1.4,
  },
  {
    id: "skill_whirlwind",
    slot: 3,
    name: "Whirlwind",
    unlockLevel: 3,
    mpCost: 35,
    cooldownSeconds: 9,
    mode: "SELF_AOE",
    range: 4.0,
    damageMultiplier: 1.1,
  },
  {
    id: "skill_battle_focus",
    slot: 4,
    name: "Battle Focus",
    unlockLevel: 5,
    mpCost: 30,
    cooldownSeconds: 20,
    mode: "SELF_BUFF",
    range: 0,
    damageMultiplier: 0,
    buffDurationSeconds: 8,
    buffDamageBonus: 0.5,
  },
];

export const SIM_SKILL_BY_SLOT: Readonly<Record<1 | 2 | 3 | 4, SimSkillSpec>> = {
  1: SIM_SKILLS[0]!,
  2: SIM_SKILLS[1]!,
  3: SIM_SKILLS[2]!,
  4: SIM_SKILLS[3]!,
};

export interface SimEquipmentBonusSpec {
  readonly slot: EquipmentSlotDTO;
  readonly str: number;
  readonly vit: number;
  readonly agi: number;
  readonly dex: number;
  readonly attackBonus: number;
  readonly defenseBonus: number;
  readonly hpBonus: number;
  readonly critBonus: number;
}

/**
 * Derived strictly from `@infinite-realm/shared` Single Source of Truth (Task 020-B).
 */
export const SIM_EQUIPMENT_BONUSES: Readonly<Record<string, SimEquipmentBonusSpec>> =
  Object.fromEntries(
    SHARED_EQUIPMENT_ITEMS.map((item) => [
      item.id,
      {
        slot: item.equipment.slot,
        str: item.equipment.str,
        vit: item.equipment.vit,
        agi: item.equipment.agi,
        dex: item.equipment.dex,
        attackBonus: item.equipment.attackBonus,
        defenseBonus: item.equipment.defenseBonus,
        hpBonus: item.equipment.hpBonus,
        critBonus: item.equipment.critBonus,
      },
    ]),
  );

export const SIM_ITEM_STACK_RULES: Readonly<
  Record<string, { readonly name: string; readonly stackable: boolean; readonly maxStack: number }>
> = Object.fromEntries(
  Object.values(SHARED_ITEM_BY_ID).map((item) => [
    item.id,
    { name: item.name, stackable: item.stackable, maxStack: item.maxStack },
  ]),
);

export const SIM_LOOT_TABLE: Readonly<
  Record<
    string,
    readonly {
      readonly itemId: string;
      readonly chance: number;
      readonly minQty: number;
      readonly maxQty: number;
    }[]
  >
> = Object.fromEntries(
  Object.entries(FLOOR_01_SHARED_ENEMY_LOOT_TABLES).map(([preset, table]) => [
    preset,
    table.entries.map((entry) => ({
      itemId: entry.itemId,
      chance: entry.dropChance,
      minQty: entry.minQuantity,
      maxQty: entry.maxQuantity,
    })),
  ]),
);

/**
 * Authoritative NPC positions derived strictly from `@infinite-realm/shared` (Task 020-B).
 * Guarantees 0.000m coordinate drift between Client 3D models and Realtime interaction validation.
 * Supports canonical IDs (`npc_aethelgard_guide_001`, `npc_blacksmith`, `npc_scholar`) and legacy aliases.
 */
export const SIM_NPC_LOCATIONS: Readonly<
  Record<
    string,
    {
      readonly id: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly interactRange: number;
    }
  >
> = Object.fromEntries(
  Object.entries(SHARED_NPC_LOOKUP_WITH_ALIASES).map(([lookupKey, npc]) => [
    lookupKey,
    {
      id: npc.id,
      x: npc.position.x,
      y: npc.position.y,
      z: npc.position.z,
      interactRange: npc.serverInteractRange,
    },
  ]),
);

export const SIM_QUEST_SPECS: readonly {
  readonly id: string;
  readonly floorId: string;
  readonly prerequisiteQuestIds: readonly string[];
  readonly objectives: readonly {
    readonly id: string;
    readonly type: SharedQuestObjectiveType;
    readonly targetId: string;
    readonly requiredCount: number;
  }[];
}[] = FLOOR_01_SHARED_QUESTS.map((q) => ({
  id: q.id,
  floorId: q.floorId,
  prerequisiteQuestIds: [...q.prerequisiteQuestIds],
  objectives: q.objectives.map((o) => ({
    id: o.id,
    type: o.type,
    targetId: o.targetId,
    requiredCount: o.requiredCount,
  })),
}));

export function computeSimFinalStats(
  baseStats: Pick<PersistedBaseStatsDTO, "str" | "vit" | "agi" | "dex">,
  equippedItemIds: readonly string[],
): ComputedFinalStatsDTO {
  let bonusStr = 0;
  let bonusVit = 0;
  let bonusAgi = 0;
  let bonusDex = 0;
  let attackBonus = 0;
  let defenseBonus = 0;
  let hpBonus = 0;
  let critBonus = 0;

  for (const id of equippedItemIds) {
    const eq = SIM_EQUIPMENT_BONUSES[id];
    if (!eq) continue;
    bonusStr += eq.str;
    bonusVit += eq.vit;
    bonusAgi += eq.agi;
    bonusDex += eq.dex;
    attackBonus += eq.attackBonus;
    defenseBonus += eq.defenseBonus;
    hpBonus += eq.hpBonus;
    critBonus += eq.critBonus;
  }

  const totalStr = baseStats.str + bonusStr;
  const totalVit = baseStats.vit + bonusVit;
  const totalAgi = baseStats.agi + bonusAgi;
  const totalDex = baseStats.dex + bonusDex;
  const maxHp = Math.max(1, totalVit * PROGRESSION_RULES.hpPerVit + hpBonus);
  const attackDamage = PROGRESSION_RULES.baseAttackDamage + totalStr * PROGRESSION_RULES.damagePerStr + attackBonus;
  const attackCooldown = Number(
    Math.max(
      PROGRESSION_RULES.minAttackCooldown,
      PROGRESSION_RULES.baseAttackCooldown - totalAgi * PROGRESSION_RULES.cooldownReductionPerAgi,
    ).toFixed(4),
  );
  const critChance = Number(
    Math.min(
      PROGRESSION_RULES.maxCritChance,
      totalDex * PROGRESSION_RULES.critChancePerDex + critBonus,
    ).toFixed(4),
  );

  return {
    totalStr,
    totalVit,
    totalAgi,
    totalDex,
    maxHp,
    maxMp: PROGRESSION_RULES.maxMp,
    attackDamage,
    defense: Math.max(0, defenseBonus),
    attackCooldown,
    critChance,
    critMultiplier: PROGRESSION_RULES.critMultiplier,
  };
}

export function applySimExpGain(
  level: number,
  exp: number,
  attributePoints: number,
  expToAdd: number,
): {
  readonly level: number;
  readonly exp: number;
  readonly attributePoints: number;
  readonly levelsGained: number;
  readonly unlockedSkillIds: string[];
} {
  let curLv = Math.max(1, Math.min(PROGRESSION_RULES.maxLevel, level));
  let curExp = Math.max(0, exp + Math.max(0, Math.floor(expToAdd)));
  let pts = Math.max(0, attributePoints);
  let gained = 0;

  while (curLv < PROGRESSION_RULES.maxLevel) {
    const req = computeExpRequiredForLevel(curLv);
    if (curExp < req) break;
    curExp -= req;
    curLv += 1;
    gained += 1;
    pts += PROGRESSION_RULES.attributePointsPerLevel;
  }
  if (curLv >= PROGRESSION_RULES.maxLevel) curExp = 0;

  return {
    level: curLv,
    exp: curExp,
    attributePoints: pts,
    levelsGained: gained,
    unlockedSkillIds: SIM_SKILLS.filter((s) => curLv >= s.unlockLevel).map((s) => s.id),
  };
}

export function calculateAuthoritativeDamage(input: {
  readonly baseDamage: number;
  readonly multiplier?: number;
  readonly defense?: number;
  readonly critChance?: number;
  readonly critMultiplier?: number;
  readonly rng?: () => number;
}): { readonly finalDamage: number; readonly isCritical: boolean } {
  const raw = Math.max(0, input.baseDamage) * Math.max(0, input.multiplier ?? 1);
  if (raw <= 0) return { finalDamage: 0, isCritical: false };
  const def = Math.max(0, input.defense ?? 0);
  const maxMit = Math.min(Math.max(0, raw - 1), raw * 0.75);
  const mitigated = Math.min(maxMit, def * 0.5);
  const normal = Math.max(1, Math.round(raw - mitigated));
  const critChance = Math.min(0.5, Math.max(0, input.critChance ?? 0));
  const roll = (input.rng ?? Math.random)();
  const isCritical = critChance > 0 && roll < critChance;
  const finalDamage = isCritical ? Math.round(normal * Math.max(1, input.critMultiplier ?? 2)) : normal;
  return { finalDamage, isCritical };
}
