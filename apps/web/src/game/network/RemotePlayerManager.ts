import {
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
}

interface RemotePlayerEntry {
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
  disposed: boolean;
}

/**
 * Renders and smoothly interpolates other players connected to the authoritative Colyseus WorldRoom.
 * Shares the cached Anime 3D GLB AssetContainer via AssetLoader (zero duplicate downloads/textures),
 * syncs all 6 server-authoritative equipment slots, and plays movement + combat + death animations.
 */
export class RemotePlayerManager {
  private readonly scene: Scene;
  private readonly assetLoader?: AssetLoader;
  private shadowGenerator?: ShadowGenerator;
  private readonly entries = new Map<string, RemotePlayerEntry>();
  private readonly interpSpeed = 14.0;

  constructor(scene: Scene, assetLoader?: AssetLoader, shadowGenerator?: ShadowGenerator) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.shadowGenerator = shadowGenerator;
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
    for (const entry of this.entries.values()) {
      entry.character.setShadowGenerator(shadowGenerator);
      entry.equipmentVisuals.setShadowGenerator(shadowGenerator);
    }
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
        }
      }
    }

    for (const [id, entry] of this.entries.entries()) {
      if (!activeIds.has(id)) {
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

  public update(dt: number): void {
    const blend = Math.min(1, this.interpSpeed * dt);
    for (const entry of this.entries.values()) {
      if (entry.actionTimer > 0) {
        entry.actionTimer = Math.max(0, entry.actionTimer - dt);
        if (entry.actionTimer <= 0) {
          entry.actionOverlay = null;
        }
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
      const combatOverlay: CombatAnimOverlay | null = entry.isDead
        ? "DEAD"
        : entry.actionOverlay;
      const combatProgress =
        combatOverlay && combatOverlay !== "DEAD" && entry.actionDuration > 0
          ? 1 - entry.actionTimer / entry.actionDuration
          : 1;

      entry.animator.update(
        entry.character.getModel(),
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
    }
  }

  public getRemoteCount(): number {
    return this.entries.size;
  }

  public getDiagnostics(): RemotePlayerDiagnostic[] {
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
      });
    }
    return out;
  }

  public dispose(): void {
    for (const entry of this.entries.values()) {
      this.disposeEntry(entry);
    }
    this.entries.clear();
  }

  private createEntry(snap: RemotePlayerSnapshot): RemotePlayerEntry {
    const character = new PlayerCharacter(
      this.scene,
      {
        ...DEFAULT_CHARACTER_CONFIG,
        spawnPosition: { x: snap.x, y: snap.y, z: snap.z },
      },
      this.shadowGenerator,
    );
    character.setRotationY(snap.rotY);
    const animator = new CharacterAnimator();
    const equipmentVisuals = new EquipmentVisualManager(
      this.scene,
      character,
      this.shadowGenerator,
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
