import type { ZoneBounds } from "../../world/config/ZoneConfig";
import type { EnemyConfig } from "../types/Enemy.types";

/**
 * Valid OUTSKIRTS roaming rectangle keeping Forest Wolves safely north of the city walls (z >= 35.5)
 * and south of the Mystic Forest treeline (z <= 68.5).
 */
const OUTSKIRTS_ENEMY_BOUNDS: ZoneBounds = {
  minX: -48,
  maxX: 48,
  minZ: 35.5,
  maxZ: 68.5,
};

/**
 * Data-driven Enemy registry for Floor 1 — Aethelgard.
 * Contains 3 unique Forest Wolf individuals in OUTSKIRTS with exact Task 007 parameters.
 */
export const FLOOR_01_ENEMIES: readonly EnemyConfig[] = [
  {
    id: "enemy_forest_wolf_001",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    name: "Forest Wolf",
    type: "BEAST",
    spawnPosition: { x: 7.5, y: 0, z: 50.5 },
    rotationY: -2.4,
    maxHp: 100,
    damage: 10,
    expReward: 25,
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
    visual: {
      preset: "forest_wolf",
      scale: 1.0,
      healthBarHeight: 1.65,
    },
  },
  {
    id: "enemy_forest_wolf_002",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    name: "Forest Wolf",
    type: "BEAST",
    spawnPosition: { x: -6.8, y: 0, z: 60.0 },
    rotationY: 2.5,
    maxHp: 100,
    damage: 10,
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
    visual: {
      preset: "forest_wolf",
      scale: 0.96,
      healthBarHeight: 1.62,
    },
  },
  {
    id: "enemy_forest_wolf_003",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    name: "Forest Wolf",
    type: "BEAST",
    spawnPosition: { x: 18.0, y: 0, z: 57.0 },
    rotationY: -1.8,
    maxHp: 100,
    damage: 10,
    expReward: 25,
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
    visual: {
      preset: "forest_wolf",
      scale: 1.05,
      healthBarHeight: 1.7,
    },
  },
];

export const ENEMY_CONFIG_BY_MAP: Readonly<Record<string, readonly EnemyConfig[]>> = {
  floor_01_aethelgard: FLOOR_01_ENEMIES,
};

export function getEnemiesForMap(mapId: string): readonly EnemyConfig[] {
  return ENEMY_CONFIG_BY_MAP[mapId] ?? [];
}
