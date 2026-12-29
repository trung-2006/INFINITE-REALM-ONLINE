import type { EnemyEntity } from "./EnemyEntity";

export interface RespawnEntry {
  readonly enemy: EnemyEntity;
  remainingSeconds: number;
}

/**
 * Manages respawn countdown timers for defeated enemies.
 */
export class EnemySpawner {
  private readonly pendingRespawns = new Map<string, RespawnEntry>();

  public scheduleRespawn(enemy: EnemyEntity): void {
    if (enemy.isDisposed()) {
      return;
    }
    this.pendingRespawns.set(enemy.getId(), {
      enemy,
      remainingSeconds: enemy.config.respawnSeconds,
    });
  }

  public getRemainingRespawnTime(enemyId: string): number | null {
    return this.pendingRespawns.get(enemyId)?.remainingSeconds ?? null;
  }

  public update(dt: number, onRespawned: (enemy: EnemyEntity) => void): void {
    for (const [id, entry] of this.pendingRespawns.entries()) {
      if (entry.enemy.isDisposed()) {
        this.pendingRespawns.delete(id);
        continue;
      }
      entry.remainingSeconds -= dt;
      if (entry.remainingSeconds <= 0) {
        this.pendingRespawns.delete(id);
        entry.enemy.respawn();
        onRespawned(entry.enemy);
      }
    }
  }

  public clear(): void {
    this.pendingRespawns.clear();
  }
}
