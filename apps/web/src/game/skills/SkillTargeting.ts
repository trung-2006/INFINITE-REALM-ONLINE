import type { Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { GroundPhysics } from "../physics/GroundPhysics";

/**
 * Pure skill target selection helpers with strict range, facing cone, and wall LOS enforcement.
 */

export function findCrescentSlashTargets(
  playerPos: Vector3,
  playerYaw: number,
  range: number,
  minFacingDot: number,
  aliveEnemies: readonly EnemyEntity[],
  physics: GroundPhysics,
): EnemyEntity[] {
  const forwardX = Math.sin(playerYaw);
  const forwardZ = Math.cos(playerYaw);
  const hits: EnemyEntity[] = [];

  for (const enemy of aliveEnemies) {
    if (enemy.isDead() || enemy.isDisposed()) {
      continue;
    }
    const ePos = enemy.getPosition();
    const dx = ePos.x - playerPos.x;
    const dz = ePos.z - playerPos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > range + enemy.config.colliderRadius) {
      continue;
    }
    if (dist > 1e-4) {
      const dot = (dx / dist) * forwardX + (dz / dist) * forwardZ;
      if (dot < minFacingDot) {
        continue;
      }
    }
    if (!physics.hasLineOfSightXZ(playerPos.x, playerPos.z, ePos.x, ePos.z)) {
      continue;
    }
    hits.push(enemy);
  }

  return hits;
}

export function findArcaneBoltTarget(
  playerPos: Vector3,
  playerYaw: number,
  range: number,
  minFacingDot: number,
  aliveEnemies: readonly EnemyEntity[],
  physics: GroundPhysics,
): EnemyEntity | null {
  const forwardX = Math.sin(playerYaw);
  const forwardZ = Math.cos(playerYaw);

  let best: EnemyEntity | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const enemy of aliveEnemies) {
    if (enemy.isDead() || enemy.isDisposed()) {
      continue;
    }
    const ePos = enemy.getPosition();
    const dx = ePos.x - playerPos.x;
    const dz = ePos.z - playerPos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > range + enemy.config.colliderRadius) {
      continue;
    }
    let dot = 1;
    if (dist > 1e-4) {
      dot = (dx / dist) * forwardX + (dz / dist) * forwardZ;
      if (dot < minFacingDot) {
        continue;
      }
    }
    if (!physics.hasLineOfSightXZ(playerPos.x, playerPos.z, ePos.x, ePos.z)) {
      continue;
    }

    // Prefer closest target aligned with player facing
    const score = dist * (1.35 - dot * 0.35);
    if (score < bestScore) {
      bestScore = score;
      best = enemy;
    }
  }

  return best;
}

export function findWhirlwindTargets(
  playerPos: Vector3,
  radius: number,
  aliveEnemies: readonly EnemyEntity[],
  physics: GroundPhysics,
): EnemyEntity[] {
  const hits: EnemyEntity[] = [];

  for (const enemy of aliveEnemies) {
    if (enemy.isDead() || enemy.isDisposed()) {
      continue;
    }
    const ePos = enemy.getPosition();
    const dist = Math.hypot(ePos.x - playerPos.x, ePos.z - playerPos.z);

    if (dist > radius + enemy.config.colliderRadius) {
      continue;
    }
    if (!physics.hasLineOfSightXZ(playerPos.x, playerPos.z, ePos.x, ePos.z)) {
      continue;
    }
    hits.push(enemy);
  }

  return hits;
}
