import type { EnemyConfig } from "../../enemy/types/Enemy.types";
import type { DungeonDefinition } from "../types/Dungeon.types";
import { ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG } from "./BossConfig";

const CORRIDOR_BOUNDS = {
  minX: -9.2,
  maxX: 9.2,
  minZ: -13.0,
  maxZ: 22.0,
} as const;

const SANCTUARY_BOUNDS = {
  minX: -16.5,
  maxX: 16.5,
  minZ: 25.0,
  maxZ: 59.5,
} as const;

function makeDungeonWolf(id: string, x: number, z: number, rotY = Math.PI): EnemyConfig {
  return {
    id,
    mapId: "dungeon_aethelgard_ruins",
    zoneId: "DUNGEON_CORRIDOR",
    name: "Dungeon Wolf",
    type: "BEAST",
    spawnPosition: { x, y: 0, z },
    rotationY: rotY,
    maxHp: 85,
    damage: 11,
    expReward: 30,
    walkSpeed: 2.6,
    runSpeed: 4.5,
    detectionRange: 11,
    attackRange: 1.85,
    attackCooldown: 1.5,
    returnDistance: 16,
    patrolRadius: 2.5,
    respawnSeconds: 0,
    colliderRadius: 0.72,
    territoryBounds: CORRIDOR_BOUNDS,
    visual: {
      preset: "dungeon_wolf",
      scale: 1.05,
      healthBarHeight: 1.7,
    },
    disableRespawn: true,
  };
}

function makeSkeletonGuard(
  id: string,
  zoneId: "DUNGEON_CORRIDOR" | "DUNGEON_SANCTUARY",
  x: number,
  z: number,
  rotY = Math.PI,
): EnemyConfig {
  return {
    id,
    mapId: "dungeon_aethelgard_ruins",
    zoneId,
    name: "Skeleton Guard",
    type: "UNDEAD",
    spawnPosition: { x, y: 0, z },
    rotationY: rotY,
    maxHp: 110,
    damage: 13,
    expReward: 35,
    walkSpeed: 2.2,
    runSpeed: 3.9,
    detectionRange: 12,
    attackRange: 2.0,
    attackCooldown: 1.65,
    returnDistance: 18,
    patrolRadius: 2.2,
    respawnSeconds: 0,
    colliderRadius: 0.65,
    territoryBounds: zoneId === "DUNGEON_CORRIDOR" ? CORRIDOR_BOUNDS : SANCTUARY_BOUNDS,
    visual: {
      preset: "skeleton_guard",
      scale: 1.0,
      healthBarHeight: 2.2,
    },
    disableRespawn: true,
  };
}

function makeAncientGuardianElite(id: string, x: number, z: number): EnemyConfig {
  return {
    id,
    mapId: "dungeon_aethelgard_ruins",
    zoneId: "DUNGEON_SANCTUARY",
    name: "Ancient Guardian Elite",
    type: "CONSTRUCT",
    spawnPosition: { x, y: 0, z },
    rotationY: Math.PI,
    maxHp: 190,
    damage: 16,
    expReward: 65,
    walkSpeed: 2.0,
    runSpeed: 3.4,
    detectionRange: 14,
    attackRange: 2.4,
    attackCooldown: 1.85,
    returnDistance: 20,
    patrolRadius: 2.0,
    respawnSeconds: 0,
    colliderRadius: 0.9,
    territoryBounds: SANCTUARY_BOUNDS,
    visual: {
      preset: "ancient_guardian_elite",
      scale: 1.15,
      healthBarHeight: 2.75,
    },
    disableRespawn: true,
  };
}

export const AETHELGARD_DUNGEON_CONFIG: DungeonDefinition = {
  id: "dungeon_aethelgard_ancient_ruins",
  floorNumber: 1,
  name: "AETHELGARD ANCIENT RUINS",
  subtitle: "Hầm Ngục Tầng 1 · Di Tích Cổ Đại",
  description:
    "Tiến sâu vào di tích cổ Aethelgard, vượt qua 3 đợt quái canh gác và đánh bại Ancient Ruin Guardian (Lv.5) để đoạt lấy Lõi Cổ Đại.",
  recommendedLevel: 2,
  mapId: "dungeon_aethelgard_ruins",
  overworldMapId: "floor_01_aethelgard",
  entryPortalMarkerId: "dungeon_floor_01_portal",
  playerSpawn: {
    x: 0,
    y: 0,
    z: -28,
    rotationY: 0,
  },
  overworldReturnPosition: {
    x: 0,
    y: 0,
    z: 113.5,
    rotationY: Math.PI,
  },
  exitPortalPosition: {
    x: 0,
    y: 0,
    z: 98,
  },
  exitPortalRadius: 3.8,
  timeLimitSeconds: 600,
  areas: [
    {
      areaIndex: 1,
      zoneId: "DUNGEON_ENTRANCE",
      name: "Entrance Hall",
      subtitle: "Khu 1 · Tiền Sảnh Cổ Tháp",
      minZ: -34,
      maxZ: -14,
      halfWidth: 14,
    },
    {
      areaIndex: 2,
      zoneId: "DUNGEON_CORRIDOR",
      name: "Ruined Corridor",
      subtitle: "Khu 2 · Hành Lang Đổ Nát",
      minZ: -14,
      maxZ: 24,
      halfWidth: 10,
    },
    {
      areaIndex: 3,
      zoneId: "DUNGEON_SANCTUARY",
      name: "Ancient Sanctuary",
      subtitle: "Khu 3 · Thánh Điện Cổ Đại",
      minZ: 24,
      maxZ: 62,
      halfWidth: 18,
    },
    {
      areaIndex: 4,
      zoneId: "DUNGEON_BOSS_CHAMBER",
      name: "Boss Chamber",
      subtitle: "Khu 4 · Đấu Trường Ancient Guardian",
      minZ: 62,
      maxZ: 106,
      halfWidth: 24,
    },
  ],
  gates: [
    {
      id: "dungeon_gate_sanctuary",
      name: "Phong Ấn Thánh Điện",
      z: 23.5,
      halfWidth: 9.8,
      height: 5.5,
      accentRgb: [0.55, 0.35, 1.0],
      unlockAfterWaveNumber: 2,
    },
    {
      id: "dungeon_gate_boss",
      name: "Phong Ấn Đấu Trường Boss",
      z: 61.5,
      halfWidth: 9.8,
      height: 6.2,
      accentRgb: [1.0, 0.32, 0.42],
      unlockAfterWaveNumber: 3,
    },
  ],
  waves: [
    {
      waveNumber: 1,
      areaZoneId: "DUNGEON_CORRIDOR",
      title: "Đợt 1 — Hành Lang Tiên Phong",
      triggerMinZ: -18,
      enemies: [
        makeDungeonWolf("dungeon_w1_wolf_01", -3.2, -3.5),
        makeDungeonWolf("dungeon_w1_wolf_02", 3.2, -1.5),
        makeSkeletonGuard("dungeon_w1_skel_01", "DUNGEON_CORRIDOR", 0, 4.5),
      ],
    },
    {
      waveNumber: 2,
      areaZoneId: "DUNGEON_CORRIDOR",
      title: "Đợt 2 — Vệ Binh Hành Lang",
      triggerMinZ: -18,
      enemies: [
        makeSkeletonGuard("dungeon_w2_skel_01", "DUNGEON_CORRIDOR", -3.4, 13.5),
        makeSkeletonGuard("dungeon_w2_skel_02", "DUNGEON_CORRIDOR", 3.4, 15.5),
        makeDungeonWolf("dungeon_w2_wolf_01", 0, 17.5),
      ],
      unlocksGateId: "dungeon_gate_sanctuary",
    },
    {
      waveNumber: 3,
      areaZoneId: "DUNGEON_SANCTUARY",
      title: "Đợt 3 — Thủ Hộ Thánh Điện",
      triggerMinZ: 24,
      enemies: [
        makeAncientGuardianElite("dungeon_w3_elite_01", 0, 44.5),
        makeSkeletonGuard("dungeon_w3_skel_01", "DUNGEON_SANCTUARY", -6.5, 41.0),
        makeSkeletonGuard("dungeon_w3_skel_02", "DUNGEON_SANCTUARY", 6.5, 41.0),
      ],
      unlocksGateId: "dungeon_gate_boss",
    },
  ],
  bossId: ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.id,
  rewards: {
    exp: 350,
    gold: 150,
    items: [
      { itemId: "item_ancient_guardian_core", quantity: 1 },
      { itemId: "item_ancient_fragment", quantity: 3 },
      { itemId: "item_guardian_armor_fragment", quantity: 1 },
    ],
  },
};

export const DUNGEON_DEFINITIONS: readonly DungeonDefinition[] = [AETHELGARD_DUNGEON_CONFIG];
