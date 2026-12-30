import {
  AbstractMesh,
  AnimationGroup,
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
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
  /** Optional decorative aura tier for Elite monsters or Boss entities. */
  readonly auraKind?: "none" | "elite" | "boss";
  /** Optional subtle per-mesh tint overlay (e.g. dark-violet dungeon wolf variant). */
  readonly variantTint?: { readonly r: number; readonly g: number; readonly b: number; readonly alpha: number };
}

interface SavedMeshOverlayState {
  readonly renderOverlay: boolean;
  readonly overlayColor: Color3;
  readonly overlayAlpha: number;
}

/**
 * Common GLB/GLTF Entity Visual Controller shared by NPC, Enemy, and Boss adapters (Task 019-A / 019-C).
 * - Strictly isolates per-instance visual reactions (hit flash, boss phase glow, dungeon variant tint)
 *   using per-mesh `renderOverlay` so SHARED `ModelCache` PBR materials are NEVER mutated.
 * - Supports stepped & paused LOD animation control (`setLodAnimationConfig`) and clean zero-leak disposal.
 */
export class GltfEntityVisualBase {
  public readonly assetId: string;
  public readonly visualRoot: TransformNode;
  public readonly handle: InstantiatedAssetHandle;
  public readonly skeletonMap: ResolvedSkeletonMap;
  public readonly animationManager: AnimationAssetManager;
  public readonly animationGroups: Map<string, AnimationGroup>;
  protected readonly scene: Scene;
  protected readonly savedOverlayStates = new Map<AbstractMesh, SavedMeshOverlayState>();
  protected disposed = false;
  protected gameplayVisible = true;
  protected lodVisible = true;

  protected constructor(
    scene: Scene,
    parent: TransformNode | null,
    assetId: string,
    handle: InstantiatedAssetHandle,
    skeletonMap: ResolvedSkeletonMap,
    animationManager: AnimationAssetManager,
  ) {
    this.scene = scene;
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

    for (const mesh of this.handle.meshes) {
      this.savedOverlayStates.set(mesh, {
        renderOverlay: mesh.renderOverlay,
        overlayColor: mesh.overlayColor.clone(),
        overlayAlpha: mesh.overlayAlpha,
      });
    }
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.handle.meshes;
  }

  public getActiveClipName(): string | null {
    return this.animationManager.getActiveClipName();
  }

  public getActiveAnimState(): CanonicalAnimationState | null {
    return this.animationManager.getActiveState();
  }

  public getSkeletonCount(): number {
    return this.handle.skeletons.length;
  }

  public isModelVisible(): boolean {
    return this.gameplayVisible && this.lodVisible;
  }

  public setVisible(visible: boolean): void {
    if (this.gameplayVisible === visible) return;
    this.gameplayVisible = visible;
    this.applyVisibility();
  }

  public setLodVisible(visible: boolean): void {
    if (this.lodVisible === visible) return;
    this.lodVisible = visible;
    this.applyVisibility();
  }

  public setLodAnimationConfig(paused: boolean, stepIntervalSec: number): void {
    if (this.disposed) return;
    this.animationManager.setLodPaused(paused);
    this.animationManager.setStepInterval(stepIntervalSec);
  }

  protected applyVisibility(): void {
    const show = this.gameplayVisible && this.lodVisible;
    for (const mesh of this.handle.meshes) {
      if (!mesh.isDisposed()) {
        mesh.isVisible = show;
      }
    }
  }

  protected applyMeshOverlay(color: Color3 | null, alpha: number): void {
    for (const mesh of this.handle.meshes) {
      if (mesh.isDisposed()) continue;
      if (color && alpha > 0) {
        mesh.renderOverlay = true;
        mesh.overlayColor = color;
        mesh.overlayAlpha = alpha;
      } else {
        const saved = this.savedOverlayStates.get(mesh);
        if (saved) {
          mesh.renderOverlay = saved.renderOverlay;
          mesh.overlayColor = saved.overlayColor.clone();
          mesh.overlayAlpha = saved.overlayAlpha;
        } else {
          mesh.renderOverlay = false;
          mesh.overlayAlpha = 0;
        }
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.applyMeshOverlay(null, 0);
    this.savedOverlayStates.clear();
    this.animationManager.stopAll();
    this.handle.dispose();
    if (!this.visualRoot.isDisposed()) {
      this.visualRoot.dispose(false, false);
    }
  }
}

/**
 * GLTF/GLB NPC Model implementing `INPCModel` (Task 019-C).
 * Drives real skeletal clips (`IDLE`, `TALK`, `GESTURE`, `INTERACT`, `WALK`) based on `NPCInteractionState`
 * and ticks `AnimationAssetManager.update(dt)` for smooth crossfades & stepped LOD.
 */
export class GltfNpcModel extends GltfEntityVisualBase implements INPCModel {
  public readonly modelType = "gltf" as const;
  private lastNpcState: NPCInteractionState | null = null;
  private greetTimer = 0;

  public static async create(
    loader: AssetLoader,
    options: GltfEntityModelOptions,
    parent: TransformNode | null = null,
  ): Promise<GltfNpcModel> {
    const entry = loader.registry.getRequired(options.assetId);
    const handle = await loader.loadAndInstantiate(options.assetId, null, {
      scaleOverride: options.scaleOverride,
      cloneMaterials: options.cloneMaterials ?? false,
    });
    const skeletonMap = resolveSkeletonMap(
      handle.skeletons,
      handle.meshes,
      entry.skeletonProfile,
      handle.rootNode,
    );
    const animMgr = new AnimationAssetManager(handle.animationGroups, entry.animations);
    const model = new GltfNpcModel(loader.scene, parent, options.assetId, handle, skeletonMap, animMgr);
    model.animationManager.playState("IDLE", 0.95, 0);
    return model;
  }

  public updateIdle(dt: number, _elapsedSeconds: number, state: NPCInteractionState): void {
    if (this.disposed) return;

    if (state !== this.lastNpcState) {
      const prev = this.lastNpcState;
      this.lastNpcState = state;
      if (state === "TALKING") {
        this.greetTimer = 0;
        const talkClip: CanonicalAnimationState = this.animationManager.hasDedicatedClip("TALK")
          ? "TALK"
          : "IDLE";
        this.animationManager.playState(talkClip, 1.0, 0.18);
      } else if (state === "PLAYER_IN_RANGE" && prev === "IDLE") {
        if (this.animationManager.hasDedicatedClip("GESTURE")) {
          this.greetTimer = 1.6;
          this.animationManager.playState("GESTURE", 1.0, 0.16);
        } else {
          this.animationManager.playState("IDLE", 1.0, 0.16);
        }
      } else {
        this.greetTimer = 0;
        this.animationManager.playState("IDLE", 0.95, 0.2);
      }
    } else if (this.greetTimer > 0) {
      this.greetTimer -= dt;
      if (this.greetTimer <= 0 && state === "PLAYER_IN_RANGE") {
        this.animationManager.playState("IDLE", 0.98, 0.22);
      }
    }

    this.animationManager.update(dt);
  }
}

/**
 * GLTF/GLB Enemy & Boss Model implementing `IEnemyModel` (Task 019-C).
 * - Uses per-mesh `renderOverlay` for hit flash & boss phase glow (NEVER mutates shared PBR materials).
 * - Supports Boss/Elite aura ring VFX with deterministic cleanup.
 * - Supports `HEAVY_ATTACK`, `SKILL`, `PHASE_2`, `PHASE_3` actions alongside standard `EnemyAIState`.
 */
export class GltfEnemyModel extends GltfEntityVisualBase implements IEnemyModel {
  public readonly modelType = "gltf" as const;
  private lastAiState: EnemyAIState | null = null;
  private isFlashing = false;
  private currentPhase: 1 | 2 | 3 = 1;
  private readonly auraKind: "none" | "elite" | "boss";
  private readonly variantTint: { readonly r: number; readonly g: number; readonly b: number; readonly alpha: number } | null;
  private actionOverrideTimer = 0;

  private auraRingMesh: Mesh | null = null;
  private auraRingMat: StandardMaterial | null = null;
  private auraCoreMesh: Mesh | null = null;

  protected constructor(
    scene: Scene,
    parent: TransformNode | null,
    assetId: string,
    handle: InstantiatedAssetHandle,
    skeletonMap: ResolvedSkeletonMap,
    animationManager: AnimationAssetManager,
    options: GltfEntityModelOptions,
  ) {
    super(scene, parent, assetId, handle, skeletonMap, animationManager);
    this.auraKind = options.auraKind ?? "none";
    this.variantTint = options.variantTint ?? null;

    if (this.auraKind !== "none") {
      this.createAuraVfx(this.auraKind);
    }
    this.refreshCompositeOverlay();
  }

  public static async create(
    loader: AssetLoader,
    options: GltfEntityModelOptions,
    parent: TransformNode | null = null,
  ): Promise<GltfEnemyModel> {
    const entry = loader.registry.getRequired(options.assetId);
    const handle = await loader.loadAndInstantiate(options.assetId, null, {
      scaleOverride: options.scaleOverride,
      cloneMaterials: options.cloneMaterials ?? false,
    });
    const skeletonMap = resolveSkeletonMap(
      handle.skeletons,
      handle.meshes,
      entry.skeletonProfile,
      handle.rootNode,
    );
    const animMgr = new AnimationAssetManager(handle.animationGroups, entry.animations);
    const model = new GltfEnemyModel(
      loader.scene,
      parent,
      options.assetId,
      handle,
      skeletonMap,
      animMgr,
      options,
    );
    model.animationManager.playState("IDLE", 0.95, 0);
    return model;
  }

  private createAuraVfx(kind: "elite" | "boss"): void {
    const mat = new StandardMaterial(`entityAuraMat_${this.assetId}_${Date.now()}`, this.scene);
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    if (kind === "elite") {
      mat.emissiveColor = new Color3(0.75, 0.2, 0.95);
      mat.diffuseColor = new Color3(0.65, 0.15, 0.85);
      mat.alpha = 0.55;
    } else {
      mat.emissiveColor = new Color3(0.18, 0.78, 0.98);
      mat.diffuseColor = new Color3(0.12, 0.65, 0.9);
      mat.alpha = 0.62;
    }

    const diameter = kind === "boss" ? 3.2 : 1.75;
    const thickness = kind === "boss" ? 0.12 : 0.07;
    const ring = MeshBuilder.CreateTorus(
      `entityAuraRing_${this.assetId}`,
      { diameter, thickness, tessellation: 24 },
      this.scene,
    );
    ring.parent = this.visualRoot;
    ring.position.y = 0.08;
    ring.material = mat;
    ring.isPickable = false;

    this.auraRingMat = mat;
    this.auraRingMesh = ring;

    if (kind === "boss") {
      const core = MeshBuilder.CreatePolyhedron(
        `bossEnergyCore_${this.assetId}`,
        { type: 1, size: 0.24 },
        this.scene,
      );
      core.parent = this.visualRoot;
      core.position.set(0, 4.15, 0);
      core.material = mat;
      core.isPickable = false;
      this.auraCoreMesh = core;
    }
  }

  protected override applyVisibility(): void {
    super.applyVisibility();
    const show = this.gameplayVisible && this.lodVisible;
    if (this.auraRingMesh && !this.auraRingMesh.isDisposed()) {
      this.auraRingMesh.isVisible = show;
    }
    if (this.auraCoreMesh && !this.auraCoreMesh.isDisposed()) {
      this.auraCoreMesh.isVisible = show;
    }
  }

  public triggerActionAnimation(action: "HEAVY_ATTACK" | "SKILL" | "PHASE_2" | "PHASE_3"): void {
    if (this.disposed || this.lastAiState === "DEAD") return;
    const target: CanonicalAnimationState = this.animationManager.hasDedicatedClip(action)
      ? action
      : "ATTACK";
    this.actionOverrideTimer = action === "PHASE_2" || action === "PHASE_3" ? 1.15 : 0.85;
    this.animationManager.playState(target, 1.05, 0.1);
  }

  public updateAnimation(
    state: EnemyAIState,
    dt: number,
    elapsedSeconds: number,
    _moveSpeed: number,
    _stateTimer: number,
  ): void {
    if (this.disposed) return;

    if (this.auraRingMesh && !this.auraRingMesh.isDisposed()) {
      this.auraRingMesh.rotation.y = elapsedSeconds * (this.auraKind === "boss" ? 0.9 * this.currentPhase : 1.1);
    }
    if (this.auraCoreMesh && !this.auraCoreMesh.isDisposed()) {
      this.auraCoreMesh.rotation.y = -elapsedSeconds * (1.6 + this.currentPhase * 0.6);
      this.auraCoreMesh.position.y = 4.15 + Math.sin(elapsedSeconds * 3.4) * 0.1;
    }

    if (state === "DEAD") {
      this.actionOverrideTimer = 0;
    } else if (this.actionOverrideTimer > 0) {
      this.actionOverrideTimer -= dt;
      if (this.actionOverrideTimer <= 0) {
        // Force refresh back to authoritative AI state once one-shot action completes
        this.lastAiState = null;
      }
    }

    if (this.actionOverrideTimer <= 0 && state !== this.lastAiState) {
      this.lastAiState = state;
      const mappedState: CanonicalAnimationState =
        state === "PATROL" || state === "RETURN"
          ? "WALK"
          : state === "CHASE"
            ? "RUN"
            : state;
      const speed = state === "CHASE" ? 1.2 : state === "IDLE" ? 0.92 : 1.0;
      const fade = state === "DEAD" || state === "HURT" ? 0.08 : 0.14;
      this.animationManager.playState(mappedState, speed, fade);
    }

    this.animationManager.update(dt);
  }

  public setHitFlash(active: boolean): void {
    if (this.disposed || this.isFlashing === active) return;
    this.isFlashing = active;
    this.refreshCompositeOverlay();
  }

  public setPhaseTint(phase: 1 | 2 | 3): void {
    if (this.disposed) return;
    const changed = this.currentPhase !== phase;
    this.currentPhase = phase;

    if (this.auraRingMat) {
      if (phase === 1) {
        this.auraRingMat.emissiveColor = new Color3(0.18, 0.78, 0.98);
      } else if (phase === 2) {
        this.auraRingMat.emissiveColor = new Color3(0.98, 0.56, 0.12);
      } else {
        this.auraRingMat.emissiveColor = new Color3(0.95, 0.14, 0.36);
      }
    }
    this.refreshCompositeOverlay();

    if (changed && phase === 2) {
      this.triggerActionAnimation("PHASE_2");
    } else if (changed && phase === 3) {
      this.triggerActionAnimation("PHASE_3");
    }
  }

  private refreshCompositeOverlay(): void {
    if (this.isFlashing) {
      this.applyMeshOverlay(new Color3(0.95, 0.18, 0.18), 0.42);
      return;
    }
    if (this.auraKind === "boss") {
      if (this.currentPhase === 2) {
        this.applyMeshOverlay(new Color3(0.95, 0.48, 0.08), 0.16);
        return;
      }
      if (this.currentPhase === 3) {
        this.applyMeshOverlay(new Color3(0.92, 0.12, 0.32), 0.24);
        return;
      }
    }
    if (this.variantTint) {
      this.applyMeshOverlay(
        new Color3(this.variantTint.r, this.variantTint.g, this.variantTint.b),
        this.variantTint.alpha,
      );
      return;
    }
    this.applyMeshOverlay(null, 0);
  }

  public getAuraKind(): "none" | "elite" | "boss" {
    return this.auraKind;
  }

  public getCurrentPhase(): 1 | 2 | 3 {
    return this.currentPhase;
  }

  public isAuraVisible(): boolean {
    return Boolean(this.auraRingMesh && !this.auraRingMesh.isDisposed() && this.auraRingMesh.isVisible);
  }

  public override dispose(): void {
    if (this.disposed) return;
    if (this.auraCoreMesh && !this.auraCoreMesh.isDisposed()) {
      this.auraCoreMesh.dispose();
    }
    this.auraCoreMesh = null;
    if (this.auraRingMesh && !this.auraRingMesh.isDisposed()) {
      this.auraRingMesh.dispose();
    }
    this.auraRingMesh = null;
    if (this.auraRingMat) {
      this.auraRingMat.dispose();
    }
    this.auraRingMat = null;
    super.dispose();
  }
}
