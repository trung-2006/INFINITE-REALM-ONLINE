import { AbstractMesh, AnimationGroup, Color3, PBRMaterial, Scene, TransformNode } from "@babylonjs/core";
import type { EquipmentAttachmentPoints, ICharacterModel } from "../../character/PlayerCharacter";
import { AnimationAssetManager } from "../AnimationAssetManager";
import type { AssetLoader } from "../AssetLoader";
import {
  buildEquipmentAttachmentSockets,
  resolveSkeletonMap,
  type ResolvedSkeletonMap,
} from "../config/SkeletonMapping";
import type { CanonicalAnimationState, InstantiatedAssetHandle } from "../types/Asset.types";

/**
 * Production Player Model Integration Adapter (Section V).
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
  private readonly socketNodes: TransformNode[];
  private readonly attachedSlotHandles = new Map<string, InstantiatedAssetHandle>();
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
    this.handle = handle;
    this.skeletonMap = skeletonMap;
    this.animationManager = animationManager;
    this.animationGroups = animationManager.getStateMap();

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
    const skeletonMap = resolveSkeletonMap(handle.skeletons, handle.meshes, entry.skeletonProfile);
    const animMgr = new AnimationAssetManager(handle.animationGroups, entry.animations);
    return new GltfCharacterModel(loader.scene, parent, assetId, handle, skeletonMap, animMgr);
  }

  public playAnimationState(state: CanonicalAnimationState, speedRatio = 1.0): boolean {
    if (this.disposed) return false;
    return this.animationManager.playState(state, speedRatio);
  }

  public async attachEquipmentAsset(
    loader: AssetLoader,
    slot: keyof EquipmentAttachmentPoints,
    equipmentAssetId: string,
  ): Promise<InstantiatedAssetHandle> {
    this.detachEquipmentAsset(slot);
    const socket = this.attachmentPoints[slot];
    const eqHandle = await loader.loadAndInstantiate(equipmentAssetId, socket);
    this.attachedSlotHandles.set(slot, eqHandle);
    return eqHandle;
  }

  public detachEquipmentAsset(slot: keyof EquipmentAttachmentPoints): void {
    const existing = this.attachedSlotHandles.get(slot);
    if (existing) {
      existing.dispose();
      this.attachedSlotHandles.delete(slot);
    }
  }

  public setDamageReaction(active: boolean): void {
    for (const mesh of this.handle.meshes) {
      if (mesh.material instanceof PBRMaterial) {
        mesh.material.emissiveColor = active ? new Color3(0.65, 0.12, 0.12) : Color3.Black();
      }
    }
  }

  public setDeadState(dead: boolean): void {
    if (dead) {
      this.animationManager.playState("DEAD");
      this.visualRoot.rotation.z = Math.PI * 0.45;
      this.visualRoot.position.y = 0.22;
    } else {
      this.visualRoot.rotation.z = 0;
      this.visualRoot.position.y = 0;
      this.animationManager.playState("IDLE");
    }
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.handle.meshes;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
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
}
