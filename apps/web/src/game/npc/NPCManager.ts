import type { Camera, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import type { AssetLoader } from "../assets/AssetLoader";
import { GltfNpcModel } from "../assets/adapters/GltfEntityModel";
import { NPC_PRESET_ASSET_IDS } from "../assets/config/AssetManifest";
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
import { getNPCsForMap } from "./config/NPCConfig";
import { createNPCMaterialPalette, type NPCMaterialPalette } from "./models/NPCModelFactory";
import { NPCEntity } from "./NPCEntity";
import type { NPCConfig, NPCInteractionState } from "./types/NPC.types";

export interface NPCAssetDiagnosticsEntry {
  readonly id: string;
  readonly name: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly modelType: "procedural" | "gltf";
  readonly assetId: string | null;
  readonly lodTier: RemoteCharacterLODTier;
  readonly interactionState: NPCInteractionState;
  readonly activeAnimState: string | null;
  readonly activeClip: string | null;
  readonly skeletonCount: number;
  readonly nameplateVisible: boolean;
}

/**
 * Manages lifecycle, spawning, collider registration, GLB model upgrade, LOD, shadow budget,
 * idle updates, and deterministic disposal of all NPCs in a map.
 */
export class NPCManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private shadowGenerator?: ShadowGenerator;
  private readonly assetLoader?: AssetLoader;
  private readonly palette: NPCMaterialPalette;
  private readonly shadowBudget: CharacterShadowBudgetManager;
  private readonly entities = new Map<string, NPCEntity>();
  private readonly lodTiers = new Map<string, RemoteCharacterLODTier>();
  private readonly registeredColliderIds: string[] = [];
  private loadGeneration = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    shadowGenerator?: ShadowGenerator,
    assetLoader?: AssetLoader,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.shadowGenerator = shadowGenerator;
    this.assetLoader = assetLoader;
    this.palette = createNPCMaterialPalette(scene);
    this.shadowBudget = new CharacterShadowBudgetManager(shadowGenerator, {
      maxRemoteShadowCasters: 2,
      maxShadowDistanceMeters: 18,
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

  public loadNPCsForMap(mapId: string): readonly NPCEntity[] {
    if (this.disposed) {
      return [];
    }
    const configs = getNPCsForMap(mapId);
    return this.loadNPCs(configs);
  }

  public loadNPCs(configs: readonly NPCConfig[]): readonly NPCEntity[] {
    if (this.disposed) {
      return [];
    }

    // Clear existing NPCs first so re-initialization never creates duplicate meshes or colliders
    this.clearNPCs();
    const generation = ++this.loadGeneration;

    for (const config of configs) {
      if (this.entities.has(config.id)) {
        console.warn(`[npc] Duplicate NPC id "${config.id}" ignored.`);
        continue;
      }

      // Managed shadow budget controls real-time shadows cleanly for NPCs
      const entity = new NPCEntity(
        this.scene,
        config,
        this.palette,
        this.shadowGenerator,
        false,
      );
      this.entities.set(config.id, entity);
      this.lodTiers.set(config.id, "NEAR");

      const colliderId = `npc_${config.id}`;
      this.physics.addCylinderCollider({
        id: colliderId,
        x: config.position.x,
        z: config.position.z,
        radius: config.colliderRadius,
        maxY: 2.0,
      });
      this.registeredColliderIds.push(colliderId);

      // Asynchronously upgrade procedural fallback -> production CC0 GLB NPC model
      this.upgradeEntityToGltfAsync(entity, generation);
    }

    this.shadowBudget.markDirty();
    return this.getActiveNPCs();
  }

  private upgradeEntityToGltfAsync(entity: NPCEntity, generation: number): void {
    if (!this.assetLoader) return;
    const assetId = NPC_PRESET_ASSET_IDS[entity.config.visual.preset];
    if (!assetId || !this.assetLoader.registry.has(assetId)) return;

    void GltfNpcModel.create(this.assetLoader, { assetId })
      .then((gltfModel) => {
        if (this.disposed || generation !== this.loadGeneration || entity.isDisposed()) {
          gltfModel.dispose();
          return;
        }
        if (gltfModel.handle.isFallback) {
          // Keep clean procedural NPC fallback if GLB failed to fetch
          gltfModel.dispose();
          return;
        }
        entity.attachModel(gltfModel, assetId);
        const curTier = this.lodTiers.get(entity.config.id) ?? "NEAR";
        entity.applyLodPolicy(getPolicyForRemoteLODTier(curTier, DEFAULT_REMOTE_LOD_CONFIG));
        this.shadowBudget.refreshPlayerMeshes(entity.config.id, entity.getShadowCasterMeshes());
        this.shadowBudget.markDirty();
      })
      .catch((err) => {
        console.warn(`[npc] GLB upgrade failed for "${entity.config.id}", keeping procedural fallback:`, err);
      });
  }

  public getActiveNPCs(): readonly NPCEntity[] {
    if (this.disposed) {
      return [];
    }
    const active: NPCEntity[] = [];
    for (const entity of this.entities.values()) {
      if (!entity.isDisposed()) {
        active.push(entity);
      }
    }
    return active;
  }

  public getNPCById(id: string): NPCEntity | null {
    if (this.disposed) {
      return null;
    }
    const entity = this.entities.get(id);
    if (!entity || entity.isDisposed()) {
      return null;
    }
    return entity;
  }

  public getNPCCount(): number {
    return this.getActiveNPCs().length;
  }

  public getAssetDiagnostics(): readonly NPCAssetDiagnosticsEntry[] {
    const out: NPCAssetDiagnosticsEntry[] = [];
    for (const entity of this.entities.values()) {
      if (entity.isDisposed()) continue;
      const model = entity.getModel();
      const gltf = model instanceof GltfNpcModel ? model : null;
      const pos = entity.getPosition();
      out.push({
        id: entity.config.id,
        name: entity.config.name,
        position: { x: pos.x, y: pos.y, z: pos.z },
        modelType: entity.getModelType(),
        assetId: entity.getLoadedAssetId(),
        lodTier: entity.getLodTier(),
        interactionState: entity.getInteractionState(),
        activeAnimState: gltf?.getActiveAnimState() ?? null,
        activeClip: gltf?.getActiveClipName() ?? null,
        skeletonCount: gltf?.getSkeletonCount() ?? 0,
        nameplateVisible: !entity.getNameplate().isDisposed() && entity.getNameplate().getMesh().isVisible,
      });
    }
    return out;
  }

  public update(
    dt: number,
    elapsedSeconds: number,
    playerPos?: Vector3,
    camera?: Camera | null,
  ): void {
    if (this.disposed) {
      return;
    }

    const shadowCandidates: ShadowBudgetCandidate[] = [];

    for (const entity of this.entities.values()) {
      if (entity.isDisposed()) continue;

      if (playerPos) {
        const dist = entity.getDistanceXZ(playerPos.x, playerPos.z);
        const inFrustum = isRemoteCharacterInFrustum(
          camera ?? this.scene.activeCamera,
          entity.getPosition(),
          DEFAULT_REMOTE_LOD_CONFIG.frustumRadiusMeters,
        );
        const prevTier = this.lodTiers.get(entity.config.id) ?? null;
        const nextTier = evaluateRemoteLODTier(prevTier, dist, inFrustum, DEFAULT_REMOTE_LOD_CONFIG);
        if (nextTier !== prevTier) {
          this.lodTiers.set(entity.config.id, nextTier);
          entity.applyLodPolicy(getPolicyForRemoteLODTier(nextTier, DEFAULT_REMOTE_LOD_CONFIG));
          this.shadowBudget.markDirty();
        }
        const policy = getPolicyForRemoteLODTier(nextTier, DEFAULT_REMOTE_LOD_CONFIG);
        shadowCandidates.push({
          id: entity.config.id,
          distanceMeters: dist,
          eligible: policy.shadowEligible && policy.visible,
          getMeshes: () => entity.getShadowCasterMeshes(),
        });
      }

      entity.update(dt, elapsedSeconds);
    }

    if (playerPos) {
      this.shadowBudget.update(dt, shadowCandidates);
    }
  }

  public clearNPCs(): void {
    this.loadGeneration += 1;
    this.shadowBudget.revokeAll();
    this.lodTiers.clear();

    for (const colliderId of this.registeredColliderIds) {
      this.physics.removeCylinderCollider(colliderId);
    }
    this.registeredColliderIds.length = 0;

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
    this.clearNPCs();
    this.palette.dispose();
  }
}
