import { AbstractMesh, AnimationGroup, Color3, Scene, TransformNode } from "@babylonjs/core";
import type { EquipmentAttachmentPoints, ICharacterModel } from "../../character/PlayerCharacter";
import { AnimationAssetManager } from "../AnimationAssetManager";
import type { AssetLoader } from "../AssetLoader";
import {
  buildEquipmentAttachmentSockets,
  resolveSkeletonMap,
  type ResolvedSkeletonMap,
} from "../config/SkeletonMapping";
import type { CanonicalAnimationState, InstantiatedAssetHandle } from "../types/Asset.types";

interface SavedMeshOverlayState {
  readonly renderOverlay: boolean;
  readonly overlayColor: Color3;
  readonly overlayAlpha: number;
}

export interface AttachEquipmentOptions {
  /**
   * When true (default), an atomic swap will refuse to replace an already-attached real asset
   * if the newly requested asset falls back to a magenta proxy box or fails to load.
   */
  readonly atomicSwap?: boolean;
  readonly scaleOverride?: number;
}

/**
 * Production Player Model Integration Adapter (Task 019-A / 019-B).
 * Implements `ICharacterModel` so `PlayerCharacter.attachModel()` can swap in any GLB/GLTF
 * humanoid without modifying `CharacterController`, `InputManager`, `GroundPhysics`,
 * `ThirdPersonCamera`, `CombatManager`, `SkillManager`, `EquipmentManager`, or `WorldStateRenderer`.
 */
export class GltfCharacterModel implements ICharacterModel {
  public readonly modelType = "gltf" as const;
  public readonly visualRoot: TransformNode;
  public readonly attachmentPoints: EquipmentAttachmentPoints;
  public readonly animationGroups: Map<string, AnimationGroup>;
  public readonly animationManager: AnimationAssetManager;
  public readonly skeletonMap: ResolvedSkeletonMap;
  public readonly assetId: string;
  public readonly boneAttachedSocketCount: number;

  private readonly handle: InstantiatedAssetHandle;
  private readonly scene: Scene;
  private readonly socketNodes: TransformNode[];
  private readonly shadowCasterMeshes: AbstractMesh[];
  private readonly attachedSlotHandles = new Map<string, InstantiatedAssetHandle>();
  private readonly slotRequestSeq = new Map<string, number>();
  private readonly savedOverlayStates = new Map<AbstractMesh, SavedMeshOverlayState>();
  private damageReactionActive = false;
  private skeletonPreparedOnce = false;
  private disposed = false;

  private constructor(
    scene: Scene,
    parent: TransformNode | null,
    assetId: string,
    handle: InstantiatedAssetHandle,
    skeletonMap: ResolvedSkeletonMap,
    animationManager: AnimationAssetManager,
  ) {
    this.assetId = assetId;
    this.scene = scene;
    this.handle = handle;
    this.skeletonMap = skeletonMap;
    this.animationManager = animationManager;
    this.animationGroups = animationManager.getStateMap();

    // Filter out tiny facial overlay decals (eyes/brows/mouth/lashes) from shadow casting
    // so shadow quality stays 100% crisp at ~6 silhouette draw calls instead of 14+.
    const silhouette = handle.meshes.filter((m) => {
      const n = `${m.name} ${m.material?.name ?? ""}`;
      return !/eye(iris|highlight|white|extra)|face(brow|mouth|eyelash|eyeline)/i.test(n);
    });
    this.shadowCasterMeshes = silhouette.length > 0 ? silhouette : handle.meshes;

    this.visualRoot = new TransformNode(`gltfPlayerVisualRoot_${assetId}`, scene);
    if (parent) {
      this.visualRoot.parent = parent;
    }
    this.handle.rootNode.parent = this.visualRoot;

    const builtSockets = buildEquipmentAttachmentSockets(
      scene,
      this.visualRoot,
      skeletonMap,
      `gltfCharSocket_${assetId}`,
    );
    this.attachmentPoints = builtSockets.attachmentPoints;
    this.socketNodes = builtSockets.nodes;
    this.boneAttachedSocketCount = builtSockets.boneAttachedCount;
  }

  public static async create(
    loader: AssetLoader,
    assetId: string,
    parent: TransformNode | null = null,
  ): Promise<GltfCharacterModel> {
    const entry = loader.registry.getRequired(assetId);
    const handle = await loader.loadAndInstantiate(assetId, null);
    const skeletonMap = resolveSkeletonMap(
      handle.skeletons,
      handle.meshes,
      entry.skeletonProfile,
      handle.rootNode,
    );
    const animMgr = new AnimationAssetManager(handle.animationGroups, entry.animations);
    return new GltfCharacterModel(loader.scene, parent, assetId, handle, skeletonMap, animMgr);
  }

  public playAnimationState(
    state: CanonicalAnimationState,
    speedRatio = 1.0,
    fadeDurationSec = 0.14,
  ): boolean {
    if (this.disposed) return false;
    return this.animationManager.playState(state, speedRatio, fadeDurationSec);
  }

  /**
   * Configures remote LOD animation throttling/pausing. Never called for Local Player.
   */
  public setLodAnimationConfig(paused: boolean, stepIntervalSec: number): void {
    if (this.disposed) return;
    this.animationManager.setLodPaused(paused);
    this.animationManager.setStepInterval(stepIntervalSec);
  }

  public updateAnimation(dt: number): boolean {
    if (this.disposed) return false;
    const didStep = this.animationManager.update(dt);

    // For throttled MID/FAR remote players on non-step frames, skip redundant GPU bone matrix
    // recomputation once the skeleton has prepared its initial GPU texture at least once.
    if (!didStep && this.animationManager.getStepIntervalSec() > 0 && this.skeletonPreparedOnce) {
      const nextRenderId = this.scene.getRenderId() + 1;
      for (const sk of this.handle.skeletons) {
        const internal = sk as unknown as {
          _currentRenderId?: number;
          _transformMatrices?: Float32Array | null;
        };
        if (internal._transformMatrices) {
          internal._currentRenderId = nextRenderId;
        }
      }
    } else if (didStep) {
      this.skeletonPreparedOnce = true;
    }

    return didStep;
  }

  /**
   * Race-safe, atomic equipment attachment onto a character bone socket (Task 019-B Pre-Flight Fix #3).
   * - Loads & validates the incoming asset BEFORE detaching the existing equipment.
   * - Uses a monotonic per-slot request token so overlapping calls never leak handles or leave
   *   old + new meshes attached simultaneously.
   * - Automatically disposes the loaded handle if the character is disposed, detached, or superseded
   *   while loading.
   */
  public async attachEquipmentAsset(
    loader: AssetLoader,
    slot: keyof EquipmentAttachmentPoints,
    equipmentAssetId: string,
    options: AttachEquipmentOptions = {},
  ): Promise<InstantiatedAssetHandle | null> {
    if (this.disposed) {
      return null;
    }

    const reqSeq = (this.slotRequestSeq.get(slot) ?? 0) + 1;
    this.slotRequestSeq.set(slot, reqSeq);
    const atomicSwap = options.atomicSwap ?? true;

    let nextHandle: InstantiatedAssetHandle;
    try {
      // Load into detached root first so currently attached equipment remains intact until validated
      nextHandle = await loader.loadAndInstantiate(equipmentAssetId, null, {
        scaleOverride: options.scaleOverride,
      });
    } catch {
      return null;
    }

    // Superseded by a newer attach/detach/dispose while awaiting async load -> dispose immediately (0 leak)
    if (this.disposed || this.slotRequestSeq.get(slot) !== reqSeq) {
      nextHandle.dispose();
      return null;
    }

    // Atomic swap guard: do not replace a valid attached item with an error fallback proxy
    if (atomicSwap && nextHandle.isFallback) {
      nextHandle.dispose();
      return null;
    }

    const socket = this.attachmentPoints[slot];
    if (!socket || socket.isDisposed()) {
      nextHandle.dispose();
      return null;
    }

    // Atomically swap: dispose old handle only after new handle is validated and ready
    const previous = this.attachedSlotHandles.get(slot);
    if (previous) {
      previous.dispose();
      this.attachedSlotHandles.delete(slot);
    }

    nextHandle.rootNode.parent = socket;
    this.attachedSlotHandles.set(slot, nextHandle);
    return nextHandle;
  }

  public detachEquipmentAsset(slot: keyof EquipmentAttachmentPoints): void {
    // Invalidate any in-flight async attach for this slot so it disposes on resolve
    const reqSeq = (this.slotRequestSeq.get(slot) ?? 0) + 1;
    this.slotRequestSeq.set(slot, reqSeq);

    const existing = this.attachedSlotHandles.get(slot);
    if (existing) {
      existing.dispose();
      this.attachedSlotHandles.delete(slot);
    }
  }

  public getAttachedEquipmentHandle(
    slot: keyof EquipmentAttachmentPoints,
  ): InstantiatedAssetHandle | null {
    return this.attachedSlotHandles.get(slot) ?? null;
  }

  /**
   * Per-instance damage flash using Babylon.js per-mesh `renderOverlay` (Task 019-B Pre-Flight Fix #2).
   * NEVER mutates shared Materials — safe when multiple entities share GPU materials via ModelCache,
   * and restores each mesh's exact prior overlay state on deactivate or dispose.
   */
  public setDamageReaction(active: boolean): void {
    if (this.disposed || this.damageReactionActive === active) {
      return;
    }
    this.damageReactionActive = active;

    if (active) {
      for (const mesh of this.handle.meshes) {
        if (mesh.isDisposed()) continue;
        if (!this.savedOverlayStates.has(mesh)) {
          this.savedOverlayStates.set(mesh, {
            renderOverlay: mesh.renderOverlay,
            overlayColor: mesh.overlayColor.clone(),
            overlayAlpha: mesh.overlayAlpha,
          });
        }
        mesh.overlayColor = new Color3(0.92, 0.16, 0.18);
        mesh.overlayAlpha = 0.42;
        mesh.renderOverlay = true;
      }
    } else {
      this.restoreMeshOverlayStates();
    }
  }

  public isDamageReactionActive(): boolean {
    return this.damageReactionActive;
  }

  public setDeadState(dead: boolean): void {
    if (this.disposed) return;
    const hasDedicatedDead = this.animationManager.hasDedicatedClip("DEAD");
    if (dead) {
      this.animationManager.playState("DEAD", 1.0, 0.12);
      if (!hasDedicatedDead) {
        this.visualRoot.rotation.z = Math.PI * 0.45;
        this.visualRoot.position.y = 0.22;
      }
    } else {
      this.visualRoot.rotation.z = 0;
      this.visualRoot.position.y = 0;
      this.animationManager.playState("IDLE", 1.0, 0.16);
    }
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.shadowCasterMeshes;
  }

  public isFallbackModel(): boolean {
    return this.handle.isFallback;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    // Invalidate all in-flight async equipment attachments
    for (const slot of this.slotRequestSeq.keys()) {
      this.slotRequestSeq.set(slot, (this.slotRequestSeq.get(slot) ?? 0) + 1);
    }
    this.restoreMeshOverlayStates();
    this.damageReactionActive = false;
    this.animationManager.stopAll();
    for (const eq of this.attachedSlotHandles.values()) {
      eq.dispose();
    }
    this.attachedSlotHandles.clear();
    for (const node of this.socketNodes) {
      if (!node.isDisposed()) {
        node.dispose(false, false);
      }
    }
    this.handle.dispose();
    if (!this.visualRoot.isDisposed()) {
      this.visualRoot.dispose(false, false);
    }
  }

  private restoreMeshOverlayStates(): void {
    for (const [mesh, saved] of this.savedOverlayStates.entries()) {
      if (!mesh.isDisposed()) {
        mesh.renderOverlay = saved.renderOverlay;
        mesh.overlayColor = saved.overlayColor.clone();
        mesh.overlayAlpha = saved.overlayAlpha;
      }
    }
    this.savedOverlayStates.clear();
  }
}
