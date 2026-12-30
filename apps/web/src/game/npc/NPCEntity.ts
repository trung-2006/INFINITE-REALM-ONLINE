import { AbstractMesh, Scene, ShadowGenerator, TransformNode, Vector3 } from "@babylonjs/core";
import type { RemoteCharacterLODTier, RemoteLODPolicy } from "../network/RemoteCharacterLOD";
import { createNPCModel, type NPCMaterialPalette } from "./models/NPCModelFactory";
import { NPCNameplate } from "./NPCNameplate";
import type { INPCModel, NPCConfig, NPCInteractionState } from "./types/NPC.types";

/**
 * Runtime entity representing a single NPC in the 3D scene.
 * Owns its TransformNode, swappable 3D visual model (INPCModel), and 3D billboard NPCNameplate.
 */
export class NPCEntity {
  public readonly config: NPCConfig;
  public readonly rootNode: TransformNode;
  private model: INPCModel;
  private readonly nameplate: NPCNameplate;
  private shadowGenerator?: ShadowGenerator;
  private readonly selfManageShadows: boolean;
  private interactionState: NPCInteractionState = "IDLE";
  private lodTier: RemoteCharacterLODTier = "NEAR";
  private loadedAssetId: string | null = null;
  private disposed = false;

  constructor(
    scene: Scene,
    config: NPCConfig,
    palette: NPCMaterialPalette,
    shadowGenerator?: ShadowGenerator,
    selfManageShadows = true,
  ) {
    this.config = config;
    this.shadowGenerator = shadowGenerator;
    this.selfManageShadows = selfManageShadows;

    this.rootNode = new TransformNode(`npcRoot_${config.id}`, scene);
    this.rootNode.position = new Vector3(
      config.position.x,
      config.position.y,
      config.position.z,
    );

    this.model = createNPCModel(scene, config, this.rootNode, palette);
    this.nameplate = new NPCNameplate(scene, config, this.rootNode);
    if (this.selfManageShadows) {
      this.registerShadowCasters();
    }
  }

  public getId(): string {
    return this.config.id;
  }

  public getPosition(): Vector3 {
    return this.rootNode.position;
  }

  public getNameplate(): NPCNameplate {
    return this.nameplate;
  }

  public getModelType(): "procedural" | "gltf" {
    return this.model.modelType;
  }

  public getLoadedAssetId(): string | null {
    return this.loadedAssetId;
  }

  public getLodTier(): RemoteCharacterLODTier {
    return this.lodTier;
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    if (this.disposed) return [];
    return this.model.getShadowCasterMeshes();
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    if (this.disposed || this.shadowGenerator === shadowGenerator) return;
    this.unregisterShadowCasters();
    this.shadowGenerator = shadowGenerator;
    if (this.selfManageShadows) {
      this.registerShadowCasters();
    }
  }

  public getModel(): INPCModel {
    return this.model;
  }

  public getDistanceXZ(x: number, z: number): number {
    const dx = this.rootNode.position.x - x;
    const dz = this.rootNode.position.z - z;
    return Math.hypot(dx, dz);
  }

  public isWithinInteractionRadius(x: number, z: number): boolean {
    if (this.disposed) {
      return false;
    }
    return this.getDistanceXZ(x, z) <= this.config.interactionRadius;
  }

  public getInteractionState(): NPCInteractionState {
    return this.interactionState;
  }

  public setInteractionState(nextState: NPCInteractionState): void {
    if (this.disposed) {
      return;
    }
    this.interactionState = nextState;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * Swap visual 3D model at runtime (e.g. upgrading procedural NPC to GLB/GLTF).
   * Always removes old shadow casters before disposing the previous model.
   */
  public attachModel(nextModel: INPCModel, assetId?: string): void {
    if (this.disposed) {
      nextModel.dispose();
      return;
    }
    const currentYaw = this.model.visualRoot.rotation.y;
    this.unregisterShadowCasters();
    this.model.dispose();
    this.model = nextModel;
    this.loadedAssetId = assetId ?? null;
    this.model.visualRoot.parent = this.rootNode;
    this.model.visualRoot.rotation.y = currentYaw;
    if (this.selfManageShadows) {
      this.registerShadowCasters();
    }
  }

  public applyLodPolicy(policy: RemoteLODPolicy): void {
    if (this.disposed) return;
    this.lodTier = policy.tier;
    this.model.setLodVisible?.(policy.visible);
    this.model.setLodAnimationConfig?.(policy.animPaused, policy.animStepIntervalSec);
    if (!this.nameplate.isDisposed()) {
      this.nameplate.getMesh().isVisible = policy.showNameplate;
    }
  }

  public update(dt: number, elapsedSeconds: number): void {
    if (this.disposed) {
      return;
    }
    this.model.updateIdle(dt, elapsedSeconds, this.interactionState);
    if (this.nameplate.getMesh().isVisible) {
      this.nameplate.update(elapsedSeconds, this.interactionState);
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.interactionState = "DISPOSED";
    this.unregisterShadowCasters();
    this.nameplate.dispose();
    this.model.dispose();
    this.rootNode.dispose();
  }

  private registerShadowCasters(): void {
    if (!this.shadowGenerator) {
      return;
    }
    for (const mesh of this.model.getShadowCasterMeshes()) {
      this.shadowGenerator.addShadowCaster(mesh);
    }
  }

  private unregisterShadowCasters(): void {
    if (!this.shadowGenerator) {
      return;
    }
    for (const mesh of this.model.getShadowCasterMeshes()) {
      this.shadowGenerator.removeShadowCaster(mesh);
    }
  }
}
