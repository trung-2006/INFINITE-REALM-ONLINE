import type { Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import type { AssetLoader } from "../assets/AssetLoader";
import { GltfEnemyModel } from "../assets/adapters/GltfEntityModel";
import { ENEMY_PRESET_ASSET_IDS } from "../assets/config/AssetManifest";
import {
  CharacterShadowBudgetManager,
  type ShadowBudgetCandidate,
} from "../network/CharacterShadowBudgetManager";
import {
  DEFAULT_REMOTE_LOD_CONFIG,
  evaluateRemoteLODTier,
  getPolicyForRemoteLODTier,
  isRemoteCharacterInFrustum,
  type RemoteCharacterLODTier,
} from "../network/RemoteCharacterLOD";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { getEnemiesForMap } from "./config/EnemyConfig";
import { EnemyEntity } from "./EnemyEntity";
import { EnemySpawner } from "./EnemySpawner";
import { createEnemyMaterialPalette, type EnemyMaterialPalette } from "./models/EnemyModelFactory";
import type { EnemyConfig, IEnemyNetworkSyncAdapter } from "./types/Enemy.types";

export interface EnemyAssetDiagnosticsEntry {
  readonly id: string;
  readonly name: string;
  readonly preset: string;
  readonly isBoss: boolean;
  readonly modelType: "procedural" | "gltf";
  readonly assetId: string | null;
  readonly lodTier: RemoteCharacterLODTier;
}

/**
 * Manages lifecycle, deduplicated spawning, async GLB model upgrades, LOD/shadow budget,
 * AI/respawn ticking, and cleanup of all offline/local enemies in a map.
 */
export class EnemyManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private shadowGenerator?: ShadowGenerator;
  private readonly assetLoader?: AssetLoader;
  private readonly palette: EnemyMaterialPalette;
  private readonly shadowBudget: CharacterShadowBudgetManager;
  private readonly spawner = new EnemySpawner();
  private readonly entities = new Map<string, EnemyEntity>();
  private readonly lodTiers = new Map<string, RemoteCharacterLODTier>();
  private readonly syncAdapter: IEnemyNetworkSyncAdapter;
  private loadGeneration = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    shadowGenerator?: ShadowGenerator,
    syncAdapter: IEnemyNetworkSyncAdapter = { mode: "client-prototype" },
    assetLoader?: AssetLoader,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.shadowGenerator = shadowGenerator;
    this.syncAdapter = syncAdapter;
    this.assetLoader = assetLoader;
    this.palette = createEnemyMaterialPalette(scene);
    this.shadowBudget = new CharacterShadowBudgetManager(shadowGenerator, {
      maxRemoteShadowCasters: 4,
      maxShadowDistanceMeters: 20,
      hysteresisMeters: 1.5,
      rebalanceIntervalSec: 0.25,
    });
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
    this.shadowBudget.setShadowGenerator(shadowGenerator);
    for (const entity of this.entities.values()) {
      entity.setShadowGenerator(shadowGenerator);
    }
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
    const generation = ++this.loadGeneration;

    for (const config of configs) {
      if (this.entities.has(config.id)) {
        console.warn(`[enemy] Duplicate enemy id "${config.id}" ignored.`);
        continue;
      }
      const entity = new EnemyEntity(
        this.scene,
        config,
        this.palette,
        this.shadowGenerator,
        Boolean(config.isBoss),
      );
      this.entities.set(config.id, entity);
      this.lodTiers.set(config.id, "NEAR");
      this.upgradeEnemyToGltfAsync(entity, generation);
    }

    this.shadowBudget.markDirty();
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
    const generation = this.loadGeneration;
    const spawned: EnemyEntity[] = [];
    for (const config of configs) {
      if (this.entities.has(config.id)) {
        console.warn(`[enemy] Duplicate enemy id "${config.id}" ignored.`);
        continue;
      }
      const entity = new EnemyEntity(
        this.scene,
        config,
        this.palette,
        this.shadowGenerator,
        Boolean(config.isBoss),
      );
      this.entities.set(config.id, entity);
      this.lodTiers.set(config.id, "NEAR");
      this.upgradeEnemyToGltfAsync(entity, generation);
      spawned.push(entity);
    }
    this.shadowBudget.markDirty();
    return spawned;
  }

  private upgradeEnemyToGltfAsync(entity: EnemyEntity, generation: number): void {
    if (!this.assetLoader) return;
    const preset = entity.config.visual.preset;
    const assetId = ENEMY_PRESET_ASSET_IDS[preset];
    if (!assetId || !this.assetLoader.registry.has(assetId)) return;

    const auraKind =
      entity.config.isBoss || preset === "ancient_ruin_guardian_boss"
        ? "boss"
        : preset === "ancient_guardian_elite"
          ? "elite"
          : "none";
    const variantTint =
      preset === "dungeon_wolf"
        ? { r: 0.28, g: 0.14, b: 0.42, alpha: 0.2 }
        : undefined;

    void GltfEnemyModel.create(this.assetLoader, {
      assetId,
      auraKind,
      variantTint,
    })
      .then((gltfModel) => {
        if (this.disposed || generation !== this.loadGeneration || entity.isDisposed()) {
          gltfModel.dispose();
          return;
        }
        if (gltfModel.handle.isFallback) {
          gltfModel.dispose();
          return;
        }
        entity.attachModel(gltfModel, assetId);
        const curTier = this.lodTiers.get(entity.config.id) ?? "NEAR";
        entity.applyLodPolicy(getPolicyForRemoteLODTier(curTier, DEFAULT_REMOTE_LOD_CONFIG));
        if (!entity.config.isBoss) {
          this.shadowBudget.refreshPlayerMeshes(entity.config.id, entity.getShadowCasterMeshes());
          this.shadowBudget.markDirty();
        }
      })
      .catch((err) => {
        console.warn(`[enemy] GLB upgrade failed for "${entity.config.id}", keeping procedural fallback:`, err);
      });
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

  public getAssetDiagnostics(): readonly EnemyAssetDiagnosticsEntry[] {
    const out: EnemyAssetDiagnosticsEntry[] = [];
    for (const entity of this.entities.values()) {
      if (entity.isDisposed()) continue;
      out.push({
        id: entity.config.id,
        name: entity.config.name,
        preset: entity.config.visual.preset,
        isBoss: Boolean(entity.config.isBoss),
        modelType: entity.getModelType(),
        assetId: entity.getLoadedAssetId(),
        lodTier: entity.getLodTier(),
      });
    }
    return out;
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

    const shadowCandidates: ShadowBudgetCandidate[] = [];
    const camera = this.scene.activeCamera;

    for (const enemy of this.entities.values()) {
      if (enemy.isDisposed()) continue;

      if (!enemy.config.isBoss) {
        const dist = enemy.getDistanceXZ(playerPos.x, playerPos.z);
        const inFrustum = isRemoteCharacterInFrustum(
          camera,
          enemy.getPosition(),
          DEFAULT_REMOTE_LOD_CONFIG.frustumRadiusMeters,
        );
        const prevTier = this.lodTiers.get(enemy.config.id) ?? null;
        const nextTier = evaluateRemoteLODTier(prevTier, dist, inFrustum, DEFAULT_REMOTE_LOD_CONFIG);
        if (nextTier !== prevTier) {
          this.lodTiers.set(enemy.config.id, nextTier);
          enemy.applyLodPolicy(getPolicyForRemoteLODTier(nextTier, DEFAULT_REMOTE_LOD_CONFIG));
          this.shadowBudget.markDirty();
        }
        const policy = getPolicyForRemoteLODTier(nextTier, DEFAULT_REMOTE_LOD_CONFIG);
        shadowCandidates.push({
          id: enemy.config.id,
          distanceMeters: dist,
          eligible: policy.shadowEligible && policy.visible && !enemy.isDead(),
          getMeshes: () => enemy.getShadowCasterMeshes(),
        });
      }

      enemy.update(dt, elapsedSeconds, playerPos, isPlayerAlive, this.physics, onEnemyAttackStrike);
    }

    this.shadowBudget.update(dt, shadowCandidates);

    this.spawner.update(dt, (respawned) => {
      this.syncAdapter.onEnemyRespawned?.(respawned.getId());
      onEnemyRespawned?.(respawned);
    });
  }

  public clearEnemies(): void {
    this.loadGeneration += 1;
    this.shadowBudget.revokeAll();
    this.lodTiers.clear();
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
