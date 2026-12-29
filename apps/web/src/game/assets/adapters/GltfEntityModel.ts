import {
  AbstractMesh,
  AnimationGroup,
  Color3,
  PBRMaterial,
  PBRMetallicRoughnessMaterial,
  Scene,
  TransformNode,
} from "@babylonjs/core";
import type { EnemyAIState, IEnemyModel } from "../../enemy/types/Enemy.types";
import type { INPCModel, NPCInteractionState } from "../../npc/types/NPC.types";
import { AnimationAssetManager } from "../AnimationAssetManager";
import type { AssetLoader } from "../AssetLoader";
import { resolveSkeletonMap, type ResolvedSkeletonMap } from "../config/SkeletonMapping";
import type { CanonicalAnimationState, InstantiatedAssetHandle } from "../types/Asset.types";

export interface GltfEntityModelOptions {
  readonly assetId: string;
  readonly scaleOverride?: number;
  readonly cloneMaterials?: boolean;
}

/**
 * Common GLB/GLTF Entity Visual Controller shared by NPC, Enemy, and Boss adapters (Section VI).
 * Does NOT modify AI logic or Server Authority — strictly binds assetId, skeleton, animation,
 * scale, material reactions, and deterministic cleanup.
 */
export class GltfEntityVisualBase {
  public readonly assetId: string;
  public readonly visualRoot: TransformNode;
  public readonly handle: InstantiatedAssetHandle;
  public readonly skeletonMap: ResolvedSkeletonMap;
  public readonly animationManager: AnimationAssetManager;
  public readonly animationGroups: Map<string, AnimationGroup>;
  protected disposed = false;

  protected constructor(
    scene: Scene,
    parent: TransformNode | null,
    assetId: string,
    handle: InstantiatedAssetHandle,
    skeletonMap: ResolvedSkeletonMap,
    animationManager: AnimationAssetManager,
  ) {
    this.assetId = assetId;
    this.handle = handle;
    this.skeletonMap = skeletonMap;
    this.animationManager = animationManager;
    this.animationGroups = animationManager.getStateMap();

    this.visualRoot = new TransformNode(`gltfEntityRoot_${assetId}`, scene);
    if (parent) {
      this.visualRoot.parent = parent;
    }
    this.handle.rootNode.parent = this.visualRoot;
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.handle.meshes;
  }

  public setVisible(visible: boolean): void {
    for (const mesh of this.handle.meshes) {
      mesh.isVisible = visible;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.animationManager.stopAll();
    this.handle.dispose();
    if (!this.visualRoot.isDisposed()) {
      this.visualRoot.dispose(false, false);
    }
  }
}

/**
 * GLTF/GLB NPC Model implementing `INPCModel` (ready for Task 019-B NPC swaps).
 */
export class GltfNpcModel extends GltfEntityVisualBase implements INPCModel {
  public readonly modelType = "gltf" as const;
  private lastNpcState: NPCInteractionState | null = null;

  public static async create(
    loader: AssetLoader,
    options: GltfEntityModelOptions,
    parent: TransformNode | null = null,
  ): Promise<GltfNpcModel> {
    const entry = loader.registry.getRequired(options.assetId);
    const handle = await loader.loadAndInstantiate(options.assetId, null, {
      scaleOverride: options.scaleOverride,
      cloneMaterials: options.cloneMaterials,
    });
    const skeletonMap = resolveSkeletonMap(handle.skeletons, handle.meshes, entry.skeletonProfile);
    const animMgr = new AnimationAssetManager(handle.animationGroups, entry.animations);
    return new GltfNpcModel(loader.scene, parent, options.assetId, handle, skeletonMap, animMgr);
  }

  public updateIdle(_dt: number, _elapsedSeconds: number, state: NPCInteractionState): void {
    if (this.disposed) return;
    if (state !== this.lastNpcState) {
      this.lastNpcState = state;
      this.animationManager.playState("IDLE", state === "TALKING" ? 1.15 : 0.9);
    }
  }
}

/**
 * GLTF/GLB Enemy & Boss Model implementing `IEnemyModel` (ready for Task 019-B Enemy & Boss swaps).
 */
export class GltfEnemyModel extends GltfEntityVisualBase implements IEnemyModel {
  public readonly modelType = "gltf" as const;
  private lastAiState: EnemyAIState | null = null;
  private isFlashing = false;

  public static async create(
    loader: AssetLoader,
    options: GltfEntityModelOptions,
    parent: TransformNode | null = null,
  ): Promise<GltfEnemyModel> {
    const entry = loader.registry.getRequired(options.assetId);
    const handle = await loader.loadAndInstantiate(options.assetId, null, {
      scaleOverride: options.scaleOverride,
      cloneMaterials: options.cloneMaterials,
    });
    const skeletonMap = resolveSkeletonMap(handle.skeletons, handle.meshes, entry.skeletonProfile);
    const animMgr = new AnimationAssetManager(handle.animationGroups, entry.animations);
    return new GltfEnemyModel(loader.scene, parent, options.assetId, handle, skeletonMap, animMgr);
  }

  public updateAnimation(
    state: EnemyAIState,
    _dt: number,
    _elapsedSeconds: number,
    _moveSpeed: number,
    _stateTimer: number,
  ): void {
    if (this.disposed || state === this.lastAiState) return;
    this.lastAiState = state;
    const mappedState: CanonicalAnimationState = state;
    const speed = state === "CHASE" ? 1.25 : state === "IDLE" ? 0.9 : 1.0;
    this.animationManager.playState(mappedState, speed);
  }

  public setHitFlash(active: boolean): void {
    if (this.disposed || this.isFlashing === active) return;
    this.isFlashing = active;
    for (const mesh of this.handle.meshes) {
      const mat = mesh.material;
      if (mat instanceof PBRMaterial || mat instanceof PBRMetallicRoughnessMaterial) {
        mat.emissiveColor = active ? new Color3(0.75, 0.16, 0.16) : Color3.Black();
      }
    }
  }

  public setPhaseTint(phase: 1 | 2 | 3): void {
    if (this.disposed) return;
    const tint =
      phase === 1
        ? new Color3(0.05, 0.22, 0.35)
        : phase === 2
          ? new Color3(0.38, 0.18, 0.04)
          : new Color3(0.42, 0.05, 0.18);
    for (const mesh of this.handle.meshes) {
      const mat = mesh.material;
      if (mat instanceof PBRMaterial || mat instanceof PBRMetallicRoughnessMaterial) {
        mat.emissiveColor = tint;
      }
    }
  }
}
