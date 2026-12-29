import type { Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { getEnemiesForMap } from "./config/EnemyConfig";
import { EnemyEntity } from "./EnemyEntity";
import { EnemySpawner } from "./EnemySpawner";
import { createEnemyMaterialPalette, type EnemyMaterialPalette } from "./models/EnemyModelFactory";
import type { EnemyConfig, IEnemyNetworkSyncAdapter } from "./types/Enemy.types";

/**
 * Manages lifecycle, deduplicated spawning, AI/respawn ticking, and cleanup of all enemies in a map.
 */
export class EnemyManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private shadowGenerator?: ShadowGenerator;
  private readonly palette: EnemyMaterialPalette;
  private readonly spawner = new EnemySpawner();
  private readonly entities = new Map<string, EnemyEntity>();
  private readonly syncAdapter: IEnemyNetworkSyncAdapter;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    shadowGenerator?: ShadowGenerator,
    syncAdapter: IEnemyNetworkSyncAdapter = { mode: "client-prototype" },
  ) {
    this.scene = scene;
    this.physics = physics;
    this.shadowGenerator = shadowGenerator;
    this.syncAdapter = syncAdapter;
    this.palette = createEnemyMaterialPalette(scene);
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
  }

  public loadEnemiesForMap(mapId: string): readonly EnemyEntity[] {
    if (this.disposed) {
      return [];
    }
    return this.loadEnemies(getEnemiesForMap(mapId));
  }

  public loadEnemies(configs: readonly EnemyConfig[]): readonly EnemyEntity[] {
    if (this.disposed) {
      return [];
    }
    // Always clear previous enemies so reloading never duplicates meshes or IDs
    this.clearEnemies();

    for (const config of configs) {
      if (this.entities.has(config.id)) {
        console.warn(`[enemy] Duplicate enemy id "${config.id}" ignored.`);
        continue;
      }
      const entity = new EnemyEntity(this.scene, config, this.palette, this.shadowGenerator);
      this.entities.set(config.id, entity);
    }

    return this.getActiveEnemies();
  }

  /**
   * Spawns additional enemies (e.g., dungeon waves or boss) without clearing existing ones.
   * Ignores duplicate IDs cleanly.
   */
  public spawnAdditionalEnemies(configs: readonly EnemyConfig[]): readonly EnemyEntity[] {
    if (this.disposed) {
      return [];
    }
    const spawned: EnemyEntity[] = [];
    for (const config of configs) {
      if (this.entities.has(config.id)) {
        console.warn(`[enemy] Duplicate enemy id "${config.id}" ignored.`);
        continue;
      }
      const entity = new EnemyEntity(this.scene, config, this.palette, this.shadowGenerator);
      this.entities.set(config.id, entity);
      spawned.push(entity);
    }
    return spawned;
  }

  public getActiveEnemies(): readonly EnemyEntity[] {
    if (this.disposed) {
      return [];
    }
    const list: EnemyEntity[] = [];
    for (const entity of this.entities.values()) {
      if (!entity.isDisposed()) {
        list.push(entity);
      }
    }
    return list;
  }

  public getAliveEnemies(): readonly EnemyEntity[] {
    return this.getActiveEnemies().filter((e) => !e.isDead());
  }

  public getEnemyById(id: string): EnemyEntity | null {
    if (this.disposed) {
      return null;
    }
    const entity = this.entities.get(id);
    if (!entity || entity.isDisposed()) {
      return null;
    }
    return entity;
  }

  public getEnemyCount(): number {
    return this.getActiveEnemies().length;
  }

  public notifyEnemyKilled(enemy: EnemyEntity): void {
    if (this.disposed) {
      return;
    }
    if (!enemy.config.disableRespawn && enemy.config.respawnSeconds > 0) {
      this.spawner.scheduleRespawn(enemy);
    }
    this.syncAdapter.onEnemyDied?.(enemy.getId());
  }

  public getRemainingRespawnTime(enemyId: string): number | null {
    return this.spawner.getRemainingRespawnTime(enemyId);
  }

  public update(
    dt: number,
    elapsedSeconds: number,
    playerPos: Vector3,
    isPlayerAlive: boolean,
    onEnemyAttackStrike: (enemy: EnemyEntity) => void,
    onEnemyRespawned?: (enemy: EnemyEntity) => void,
  ): void {
    if (this.disposed) {
      return;
    }

    for (const enemy of this.entities.values()) {
      enemy.update(dt, elapsedSeconds, playerPos, isPlayerAlive, this.physics, onEnemyAttackStrike);
    }

    this.spawner.update(dt, (respawned) => {
      this.syncAdapter.onEnemyRespawned?.(respawned.getId());
      onEnemyRespawned?.(respawned);
    });
  }

  public clearEnemies(): void {
    this.spawner.clear();
    for (const entity of this.entities.values()) {
      entity.dispose();
    }
    this.entities.clear();
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearEnemies();
    this.palette.dispose();
  }
}
