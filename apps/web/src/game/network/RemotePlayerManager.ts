import {
  AbstractMesh,
  Camera,
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
  type Scene,
} from "@babylonjs/core";
import type { MovementAnimState } from "@infinite-realm/shared";
import { GltfCharacterModel } from "../assets/adapters/GltfCharacterModel";
import type { AssetLoader } from "../assets/AssetLoader";
import { MAIN_PLAYER_CHARACTER_ASSET_ID } from "../assets/config/AssetManifest";
import { CharacterAnimator, type CombatAnimOverlay } from "../character/CharacterAnimator";
import { DEFAULT_CHARACTER_CONFIG } from "../character/CharacterConfig";
import { PlayerCharacter } from "../character/PlayerCharacter";
import { EQUIPMENT_CONFIGS } from "../equipment/config/EquipmentConfig";
import { EquipmentVisualManager } from "../equipment/EquipmentVisualManager";
import type { EquipmentDefinition, EquipmentSlotType } from "../equipment/types/Equipment.types";
import {
  CharacterShadowBudgetManager,
  type ShadowBudgetCandidate,
  type ShadowBudgetConfig,
  type ShadowBudgetDiagnostics,
} from "./CharacterShadowBudgetManager";
import {
  DEFAULT_REMOTE_LOD_CONFIG,
  evaluateRemoteLODTier,
  getPolicyForRemoteLODTier,
  isRemoteCharacterInFrustum,
  type RemoteCharacterLODConfig,
  type RemoteCharacterLODTier,
} from "./RemoteCharacterLOD";

const ALL_SLOTS: readonly EquipmentSlotType[] = [
  "WEAPON",
  "HELMET",
  "CHEST",
  "GLOVES",
  "BOOTS",
  "ACCESSORY",
];

const EQUIP_BY_ID = new Map<string, EquipmentDefinition>(
  EQUIPMENT_CONFIGS.map((def) => [def.id, def]),
);

export interface RemotePlayerSnapshot {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly mapId: string;
  readonly dungeonInstanceId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly animState: MovementAnimState;
  readonly hp: number;
  readonly maxHp: number;
  readonly isDead: boolean;
  readonly equippedSlots: string;
}

export interface RemotePlayerDiagnostic {
  readonly id: string;
  readonly name: string;
  readonly modelType: "procedural" | "gltf";
  readonly animState: string;
  readonly activeClip: string;
  readonly isDead: boolean;
  readonly equippedSlots: string;
  readonly attachedVisualSlots: readonly EquipmentSlotType[];
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationY: number;
  readonly lodTier: RemoteCharacterLODTier;
  readonly distanceMeters: number;
  readonly castsShadow: boolean;
  readonly nameplateVisible: boolean;
}

export interface RemotePlayerPerformanceDiagnostics {
  readonly totalRemotePlayers: number;
  readonly lodCounts: Readonly<Record<RemoteCharacterLODTier, number>>;
  readonly lodConfig: RemoteCharacterLODConfig;
  readonly shadowBudget: ShadowBudgetDiagnostics;
  readonly lastFrameAnimationSteps: number;
}

interface RemotePlayerEntry {
  readonly id: string;
  readonly character: PlayerCharacter;
  readonly animator: CharacterAnimator;
  readonly equipmentVisuals: EquipmentVisualManager;
  readonly nameplate: Mesh;
  readonly nameplateMat: StandardMaterial;
  readonly nameplateTex: DynamicTexture;
  targetPos: Vector3;
  targetRotY: number;
  animState: MovementAnimState;
  isDead: boolean;
  actionOverlay: CombatAnimOverlay | null;
  actionTimer: number;
  actionDuration: number;
  lastName: string;
  lastLevel: number;
  lastEquippedSlots: string;
  lodTier: RemoteCharacterLODTier;
  distanceMeters: number;
  nameplateVisible: boolean;
  disposed: boolean;
}

/**
 * Renders and smoothly interpolates other players connected to the authoritative Colyseus WorldRoom.
 * Task 019-B-P optimizations (strictly client-side rendering — never alters server authority or local player):
 *  - Shared cached & container-optimized Anime 3D GLB model (14 merged meshes, 1 skeleton, 0 duplicate downloads/textures)
 *  - Configurable 4-tier Remote Character LOD (NEAR 0-15m / MID 15-35m / FAR 35-70m / CULLED >70m or frustum)
 *  - Distance-throttled skeletal animation & paused CULLED AnimationGroups (zero state resets or leaks)
 *  - Prioritized Shadow Budget Manager capping remote shadow casters while preserving Local Player shadow quality
 *  - Full 6/6 server-authoritative equipment sync with reference-counted shared PBR materials
 */
export class RemotePlayerManager {
  private readonly scene: Scene;
  private readonly assetLoader?: AssetLoader;
  private readonly entries = new Map<string, RemotePlayerEntry>();
  private readonly shadowBudget: CharacterShadowBudgetManager;
  private lodConfig: RemoteCharacterLODConfig;
  private readonly interpSpeed = 14.0;
  private lastFrameAnimationSteps = 0;

  constructor(
    scene: Scene,
    assetLoader?: AssetLoader,
    shadowGenerator?: ShadowGenerator,
    lodConfig: Partial<RemoteCharacterLODConfig> = {},
    shadowBudgetConfig: Partial<ShadowBudgetConfig> = {},
  ) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.lodConfig = { ...DEFAULT_REMOTE_LOD_CONFIG, ...lodConfig };
    this.shadowBudget = new CharacterShadowBudgetManager(shadowGenerator, shadowBudgetConfig);
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    // Remote players receive shadows strictly through the Shadow Budget Manager
    this.shadowBudget.setShadowGenerator(shadowGenerator);
  }

  public setLodConfig(partial: Partial<RemoteCharacterLODConfig>): void {
    this.lodConfig = { ...this.lodConfig, ...partial };
    this.shadowBudget.markDirty();
  }

  public getLodConfig(): RemoteCharacterLODConfig {
    return this.lodConfig;
  }

  public syncPlayers(
    snapshots: readonly RemotePlayerSnapshot[],
    localSessionId: string | null,
    localDungeonInstanceId: string,
  ): void {
    const activeIds = new Set<string>();

    for (const snap of snapshots) {
      if (snap.id === localSessionId) continue;
      if (snap.dungeonInstanceId !== localDungeonInstanceId) continue;
      activeIds.add(snap.id);

      let entry = this.entries.get(snap.id);
      if (!entry) {
        entry = this.createEntry(snap);
        this.entries.set(snap.id, entry);
        this.shadowBudget.markDirty();
      } else {
        entry.targetPos.set(snap.x, snap.y, snap.z);
        entry.targetRotY = snap.rotY;
        entry.animState = snap.animState;
        entry.isDead = snap.isDead;
        if (entry.lastName !== snap.name || entry.lastLevel !== snap.level) {
          entry.lastName = snap.name;
          entry.lastLevel = snap.level;
          this.drawNameplate(entry.nameplateTex, snap.name, snap.level);
        }
        if (entry.lastEquippedSlots !== snap.equippedSlots) {
          entry.lastEquippedSlots = snap.equippedSlots;
          this.applyEquippedSlots(entry, snap.equippedSlots);
          this.shadowBudget.markDirty();
        }
      }
    }

    for (const [id, entry] of this.entries.entries()) {
      if (!activeIds.has(id)) {
        this.shadowBudget.removePlayer(id);
        this.disposeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  public triggerRemoteAction(sessionId: string, overlay: "ATTACK" | "SKILL" | "HURT"): void {
    const entry = this.entries.get(sessionId);
    if (!entry || entry.disposed || entry.isDead) return;
    entry.actionOverlay = overlay;
    entry.actionDuration = overlay === "SKILL" ? 0.62 : overlay === "ATTACK" ? 0.44 : 0.34;
    entry.actionTimer = entry.actionDuration;
  }

  public update(dt: number, localPlayerPos?: Vector3, activeCamera?: Camera | null): void {
    const blend = Math.min(1, this.interpSpeed * dt);
    const cam = activeCamera ?? this.scene.activeCamera;
    const shadowCandidates: ShadowBudgetCandidate[] = [];
    let animStepsThisFrame = 0;

    for (const entry of this.entries.values()) {
      if (entry.actionTimer > 0) {
        entry.actionTimer = Math.max(0, entry.actionTimer - dt);
        if (entry.actionTimer <= 0) {
          entry.actionOverlay = null;
        }
      }

      // Compute distance against local player using authoritative target position
      const dist = localPlayerPos
        ? Math.hypot(
            entry.targetPos.x - localPlayerPos.x,
            entry.targetPos.y - localPlayerPos.y,
            entry.targetPos.z - localPlayerPos.z,
          )
        : 0;
      entry.distanceMeters = dist;

      const inFrustum = isRemoteCharacterInFrustum(
        cam,
        entry.targetPos,
        this.lodConfig.frustumRadiusMeters,
      );
      const nextTier = evaluateRemoteLODTier(entry.lodTier, dist, inFrustum, this.lodConfig);
      const prevTier = entry.lodTier;
      if (nextTier !== prevTier) {
        this.applyLODTierTransition(entry, prevTier, nextTier);
      }

      const policy = getPolicyForRemoteLODTier(entry.lodTier, this.lodConfig);

      // CULLED: keep cached model & state intact, skip transform/animation/shadow work
      if (!policy.visible) {
        entry.character.setPosition(entry.targetPos.x, entry.targetPos.y, entry.targetPos.z);
        entry.character.setRotationY(entry.targetRotY);
        const model = entry.character.getModel();
        if (model instanceof GltfCharacterModel) {
          // Keep pending state latched cleanly while paused so returning from CULLED is instant
          const combatOverlay: CombatAnimOverlay | null = entry.isDead ? "DEAD" : entry.actionOverlay;
          const latchedState = combatOverlay ?? entry.animState;
          model.playAnimationState(latchedState, 1.0, 0);
        }
        continue;
      }

      const cur = entry.character.getPosition();
      const nx = cur.x + (entry.targetPos.x - cur.x) * blend;
      const ny = cur.y + (entry.targetPos.y - cur.y) * blend;
      const nz = cur.z + (entry.targetPos.z - cur.z) * blend;
      entry.character.setPosition(nx, ny, nz);

      const curRot = entry.character.getRotationY();
      let deltaRot = entry.targetRotY - curRot;
      while (deltaRot > Math.PI) deltaRot -= Math.PI * 2;
      while (deltaRot < -Math.PI) deltaRot += Math.PI * 2;
      entry.character.setRotationY(curRot + deltaRot * blend);

      const isGrounded = entry.animState !== "JUMP" && entry.animState !== "FALL";
      const isRunning = entry.animState === "RUN";
      const speed = isRunning ? 8.0 : entry.animState === "WALK" ? 4.5 : 0;
      const rawOverlay: CombatAnimOverlay | null = entry.isDead
        ? "DEAD"
        : entry.actionOverlay;
      const combatOverlay: CombatAnimOverlay | null =
        !policy.allowDamageOverlay && rawOverlay === "HURT" ? null : rawOverlay;
      const combatProgress =
        combatOverlay && combatOverlay !== "DEAD" && entry.actionDuration > 0
          ? 1 - entry.actionTimer / entry.actionDuration
          : 1;

      const model = entry.character.getModel();
      entry.animator.update(
        model,
        {
          horizontalSpeed: entry.isDead ? 0 : speed,
          verticalVelocity: entry.animState === "JUMP" ? 4 : entry.animState === "FALL" ? -4 : 0,
          isGrounded,
          isRunning: !entry.isDead && isRunning,
          walkSpeed: DEFAULT_CHARACTER_CONFIG.walkSpeed,
          combatOverlay,
          combatProgress,
        },
        dt,
      );

      if (model instanceof GltfCharacterModel) {
        if (!model.animationManager.isLodPaused()) {
          if (model.animationManager.getStepIntervalSec() <= 0) {
            animStepsThisFrame += 1;
          }
        }
      } else {
        animStepsThisFrame += 1;
      }

      if (policy.shadowEligible) {
        shadowCandidates.push({
          id: entry.id,
          distanceMeters: dist,
          eligible: true,
          getMeshes: () => this.collectRemoteShadowMeshes(entry),
        });
      }
    }

    this.lastFrameAnimationSteps = animStepsThisFrame;
    this.shadowBudget.update(dt, shadowCandidates);
  }

  public getRemoteCount(): number {
    return this.entries.size;
  }

  public getDiagnostics(): RemotePlayerDiagnostic[] {
    const shadowDiag = this.shadowBudget.getDiagnostics();
    const shadowSet = new Set(shadowDiag.activeRemoteShadowPlayerIds);
    const out: RemotePlayerDiagnostic[] = [];
    for (const [id, e] of this.entries.entries()) {
      const pos = e.character.getPosition();
      out.push({
        id,
        name: e.lastName,
        modelType: e.character.getModel().modelType,
        animState: e.animState,
        activeClip: e.animator.getActiveClipState(),
        isDead: e.isDead,
        equippedSlots: e.lastEquippedSlots,
        attachedVisualSlots: e.equipmentVisuals.getAttachedSlots(),
        position: { x: Number(pos.x.toFixed(3)), y: Number(pos.y.toFixed(3)), z: Number(pos.z.toFixed(3)) },
        rotationY: Number(e.character.getRotationY().toFixed(3)),
        lodTier: e.lodTier,
        distanceMeters: Number(e.distanceMeters.toFixed(2)),
        castsShadow: shadowSet.has(id),
        nameplateVisible: e.nameplateVisible,
      });
    }
    return out;
  }

  public getPerformanceDiagnostics(): RemotePlayerPerformanceDiagnostics {
    const lodCounts: Record<RemoteCharacterLODTier, number> = {
      NEAR: 0,
      MID: 0,
      FAR: 0,
      CULLED: 0,
    };
    for (const e of this.entries.values()) {
      lodCounts[e.lodTier] += 1;
    }
    return {
      totalRemotePlayers: this.entries.size,
      lodCounts,
      lodConfig: this.lodConfig,
      shadowBudget: this.shadowBudget.getDiagnostics(),
      lastFrameAnimationSteps: this.lastFrameAnimationSteps,
    };
  }

  /**
   * Removes all active remote player instances and revokes their shadow slots
   * WITHOUT detaching the active ShadowGenerator (safe across reconnect cycles).
   */
  public clearPlayers(): void {
    this.shadowBudget.revokeAll();
    for (const entry of this.entries.values()) {
      this.disposeEntry(entry);
    }
    this.entries.clear();
  }

  public dispose(): void {
    this.clearPlayers();
    this.shadowBudget.dispose();
  }

  private applyLODTierTransition(
    entry: RemotePlayerEntry,
    prevTier: RemoteCharacterLODTier,
    nextTier: RemoteCharacterLODTier,
  ): void {
    entry.lodTier = nextTier;
    const policy = getPolicyForRemoteLODTier(nextTier, this.lodConfig);

    // Restore transform cleanly when emerging from CULLED so character never rubber-bands across screen
    if (prevTier === "CULLED" && policy.visible) {
      entry.character.setPosition(entry.targetPos.x, entry.targetPos.y, entry.targetPos.z);
      entry.character.setRotationY(entry.targetRotY);
    }

    entry.character.rootNode.setEnabled(policy.visible);
    entry.nameplateVisible = policy.showNameplate;
    entry.nameplate.setEnabled(policy.visible && policy.showNameplate);

    const model = entry.character.getModel();
    if (model instanceof GltfCharacterModel) {
      model.setLodAnimationConfig(policy.animPaused, policy.animStepIntervalSec);
      if (!policy.allowDamageOverlay && model.isDamageReactionActive()) {
        model.setDamageReaction(false);
      }
    }

    if (!policy.shadowEligible) {
      this.shadowBudget.removePlayer(entry.id);
    } else if (prevTier !== "NEAR") {
      this.shadowBudget.markDirty();
    }
  }

  private collectRemoteShadowMeshes(entry: RemotePlayerEntry): AbstractMesh[] {
    const meshes: AbstractMesh[] = [];
    for (const m of entry.character.getModel().getShadowCasterMeshes()) {
      if (!m.isDisposed()) meshes.push(m);
    }
    // Include remote weapon silhouette for crisp combat readability without casting shadows for tiny trinkets
    for (const m of entry.equipmentVisuals.getShadowCasterMeshes(true)) {
      if (!m.isDisposed()) meshes.push(m);
    }
    return meshes;
  }

  private createEntry(snap: RemotePlayerSnapshot): RemotePlayerEntry {
    // Pass undefined shadowGenerator: remote shadows are strictly managed by CharacterShadowBudgetManager
    const character = new PlayerCharacter(
      this.scene,
      {
        ...DEFAULT_CHARACTER_CONFIG,
        spawnPosition: { x: snap.x, y: snap.y, z: snap.z },
      },
      undefined,
    );
    character.setRotationY(snap.rotY);
    const animator = new CharacterAnimator();
    const equipmentVisuals = new EquipmentVisualManager(
      this.scene,
      character,
      undefined,
      this.assetLoader,
    );

    const tex = new DynamicTexture(`remoteTagTex_${snap.id}`, { width: 320, height: 64 }, this.scene, true);
    tex.hasAlpha = true;
    this.drawNameplate(tex, snap.name, snap.level);

    const mat = new StandardMaterial(`remoteTagMat_${snap.id}`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.backFaceCulling = false;

    const plane = MeshBuilder.CreatePlane(
      `remoteTag_${snap.id}`,
      { width: 2.1, height: 0.42 },
      this.scene,
    );
    plane.parent = character.rootNode;
    plane.position = new Vector3(0, 2.28, 0);
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    plane.material = mat;
    plane.isPickable = false;

    const entry: RemotePlayerEntry = {
      id: snap.id,
      character,
      animator,
      equipmentVisuals,
      nameplate: plane,
      nameplateMat: mat,
      nameplateTex: tex,
      targetPos: new Vector3(snap.x, snap.y, snap.z),
      targetRotY: snap.rotY,
      animState: snap.animState,
      isDead: snap.isDead,
      actionOverlay: null,
      actionTimer: 0,
      actionDuration: 0,
      lastName: snap.name,
      lastLevel: snap.level,
      lastEquippedSlots: snap.equippedSlots,
      lodTier: "NEAR",
      distanceMeters: 0,
      nameplateVisible: true,
      disposed: false,
    };

    this.applyEquippedSlots(entry, snap.equippedSlots);

    // Asynchronously upgrade remote player to the shared cached Anime 3D GLB model (0 duplicate loads)
    if (this.assetLoader) {
      void GltfCharacterModel.create(this.assetLoader, MAIN_PLAYER_CHARACTER_ASSET_ID)
        .then((gltfModel) => {
          if (entry.disposed) {
            gltfModel.dispose();
            return;
          }
          if (gltfModel.isFallbackModel()) {
            gltfModel.dispose();
            return;
          }
          entry.character.attachModel(gltfModel);
          entry.equipmentVisuals.reattachAllVisuals();
          // Apply current LOD tier policy onto the newly swapped GLB model immediately
          const policy = getPolicyForRemoteLODTier(entry.lodTier, this.lodConfig);
          gltfModel.setLodAnimationConfig(policy.animPaused, policy.animStepIntervalSec);
          entry.character.rootNode.setEnabled(policy.visible);
          this.shadowBudget.refreshPlayerMeshes(entry.id, this.collectRemoteShadowMeshes(entry));
          this.shadowBudget.markDirty();
        })
        .catch(() => {
          // Keep procedural fallback safely if asset load fails
        });
    }

    return entry;
  }

  private applyEquippedSlots(entry: RemotePlayerEntry, encoded: string): void {
    const parsed = new Map<EquipmentSlotType, EquipmentDefinition>();
    if (encoded) {
      for (const pair of encoded.split(",")) {
        const [rawSlot, rawItemId] = pair.split(":");
        if (!rawSlot || !rawItemId) continue;
        const slot = rawSlot.trim() as EquipmentSlotType;
        const def = EQUIP_BY_ID.get(rawItemId.trim());
        if (def && def.slot === slot) {
          parsed.set(slot, def);
        }
      }
    }
    for (const slot of ALL_SLOTS) {
      entry.equipmentVisuals.updateSlotVisual(slot, parsed.get(slot) ?? null);
    }
  }

  private drawNameplate(tex: DynamicTexture, name: string, level: number): void {
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 320, 64);
    ctx.fillStyle = "rgba(8, 16, 32, 0.72)";
    ctx.beginPath();
    ctx.roundRect(12, 8, 296, 48, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e0f2fe";
    ctx.fillText(`Lv.${level} ${name}`, 160, 33);
    tex.update();
  }

  private disposeEntry(entry: RemotePlayerEntry): void {
    entry.disposed = true;
    entry.equipmentVisuals.dispose();
    entry.nameplate.dispose();
    entry.nameplateMat.dispose();
    entry.nameplateTex.dispose();
    entry.character.dispose();
  }
}
