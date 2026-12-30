import {
  AbstractMesh,
  Color3,
  Mesh,
  MeshBuilder,
  PBRMetallicRoughnessMaterial,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { GltfCharacterModel } from "../assets/adapters/GltfCharacterModel";
import type { AssetLoader } from "../assets/AssetLoader";
import { DEFAULT_WEAPON_ASSET_ID } from "../assets/config/AssetManifest";
import type { PlayerCharacter } from "../character/PlayerCharacter";
import type { EquipmentDefinition, EquipmentSlotType } from "./types/Equipment.types";

interface AttachedVisualHandle {
  readonly nodes: TransformNode[];
  readonly meshes: AbstractMesh[];
  readonly materialKeys: string[];
  readonly gltfWeaponSlot?: boolean;
}

interface SharedPbrPoolEntry {
  readonly mat: PBRMetallicRoughnessMaterial;
  refCount: number;
}

/**
 * Reference-counted per-Scene shared PBR material pool for Equipment visuals (Task 019-B-P).
 * Multiple players wearing the same gear share 1 GPU material (0 duplicate shaders), and
 * the material is deterministically disposed as soon as the last wearer unequips/disconnects (0 leaks).
 */
const SCENE_EQUIP_MATERIAL_POOLS = new WeakMap<Scene, Map<string, SharedPbrPoolEntry>>();

function getSceneEquipmentMaterialPool(scene: Scene): Map<string, SharedPbrPoolEntry> {
  let pool = SCENE_EQUIP_MATERIAL_POOLS.get(scene);
  if (!pool) {
    pool = new Map<string, SharedPbrPoolEntry>();
    SCENE_EQUIP_MATERIAL_POOLS.set(scene, pool);
  }
  return pool;
}

/**
 * Attaches 3D gear onto PlayerCharacter bone/attachment sockets across all 6 equipment slots
 * (WEAPON, HELMET, CHEST, GLOVES, BOOTS, ACCESSORY) and disposes cleanly with zero leaks.
 * - Uses real GLB broadsword (`weapon_aether_broadsword`) on `GltfCharacterModel.weaponSocket`
 *   with atomic race-safe swap when `AssetLoader` is available.
 * - Uses calibrated PBR armor/accessory attachments for HELMET, CHEST, GLOVES, BOOTS, ACCESSORY.
 * - Supports `reattachAllVisuals()` when PlayerCharacter upgrades asynchronously from procedural -> GLB.
 */
export class EquipmentVisualManager {
  private readonly scene: Scene;
  private readonly character: PlayerCharacter;
  private readonly assetLoader?: AssetLoader;
  private shadowGenerator?: ShadowGenerator;
  private readonly attached = new Map<EquipmentSlotType, AttachedVisualHandle>();
  private readonly desiredEquipment = new Map<EquipmentSlotType, EquipmentDefinition>();
  private readonly heldMaterialKeys = new Map<string, number>();
  private weaponAttachSeq = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    character: PlayerCharacter,
    shadowGenerator?: ShadowGenerator,
    assetLoader?: AssetLoader,
  ) {
    this.scene = scene;
    this.character = character;
    this.shadowGenerator = shadowGenerator;
    this.assetLoader = assetLoader;
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
    if (!shadowGenerator) {
      return;
    }
    for (const handle of this.attached.values()) {
      for (const mesh of handle.meshes) {
        if (!mesh.isDisposed()) {
          shadowGenerator.addShadowCaster(mesh);
        }
      }
    }
  }

  public getAttachedMeshCount(): number {
    let count = 0;
    for (const handle of this.attached.values()) {
      count += handle.meshes.filter((m) => !m.isDisposed()).length;
    }
    return count;
  }

  public getShadowCasterMeshes(weaponOnly = false): AbstractMesh[] {
    const out: AbstractMesh[] = [];
    for (const [slot, handle] of this.attached.entries()) {
      if (weaponOnly && slot !== "WEAPON") continue;
      for (const m of handle.meshes) {
        if (!m.isDisposed()) {
          out.push(m);
        }
      }
    }
    return out;
  }

  public getAttachedSlots(): EquipmentSlotType[] {
    const slots: EquipmentSlotType[] = [];
    for (const [slot, handle] of this.attached.entries()) {
      if (handle.gltfWeaponSlot || handle.meshes.length > 0) {
        slots.push(slot);
      }
    }
    return slots;
  }

  public hasVisualForSlot(slot: EquipmentSlotType): boolean {
    const handle = this.attached.get(slot);
    return !!handle && (handle.gltfWeaponSlot === true || handle.meshes.length > 0);
  }

  /**
   * Re-attaches all currently equipped 6-slot items onto the character's active model sockets.
   * Called right after `PlayerCharacter.attachModel(gltfModel)` completes async GLB swap.
   */
  public reattachAllVisuals(): void {
    if (this.disposed) return;
    const entries = Array.from(this.desiredEquipment.entries());
    for (const slot of Array.from(this.attached.keys())) {
      this.clearSlotVisual(slot, false);
    }
    for (const [slot, def] of entries) {
      this.updateSlotVisual(slot, def);
    }
  }

  public updateSlotVisual(slot: EquipmentSlotType, equipment: EquipmentDefinition | null): void {
    if (this.disposed) {
      return;
    }

    if (!equipment) {
      this.desiredEquipment.delete(slot);
      this.clearSlotVisual(slot, true);
      return;
    }

    this.desiredEquipment.set(slot, equipment);
    this.clearSlotVisual(slot, false);

    const model = this.character.getModel();
    const sockets = model.attachmentPoints;
    if (!sockets) {
      return;
    }

    // Slot 1 — WEAPON: attach real PBR Broadsword GLB directly onto J_Bip_R_Hand socket when on GltfCharacterModel!
    if (slot === "WEAPON" && model instanceof GltfCharacterModel && this.assetLoader) {
      const seq = ++this.weaponAttachSeq;
      this.attached.set("WEAPON", { nodes: [], meshes: [], materialKeys: [], gltfWeaponSlot: true });
      void model
        .attachEquipmentAsset(this.assetLoader, "weaponSocket", DEFAULT_WEAPON_ASSET_ID, {
          atomicSwap: true,
          scaleOverride: 0.92,
        })
        .then((handle) => {
          if (this.disposed || seq !== this.weaponAttachSeq) {
            return;
          }
          if (handle) {
            for (const m of handle.meshes) {
              this.shadowGenerator?.addShadowCaster(m);
            }
            this.attached.set("WEAPON", {
              nodes: [],
              meshes: handle.meshes,
              materialKeys: [],
              gltfWeaponSlot: true,
            });
          } else {
            this.attached.delete("WEAPON");
          }
        })
        .catch(() => {
          if (!this.disposed && seq === this.weaponAttachSeq) {
            this.attached.delete("WEAPON");
          }
        });
      return;
    }

    const isAnimeGltf = model instanceof GltfCharacterModel;
    const primaryRgb = equipment.visual?.primaryColor ?? [0.78, 0.84, 0.95];
    const accentRgb = equipment.visual?.accentColor ?? [0.3, 0.78, 0.98];
    const primaryKey = `equipPbr_p_${equipment.id}`;
    const accentKey = `equipPbr_a_${equipment.id}`;
    const primaryMat = this.acquireSharedPbrMaterial(
      primaryKey,
      primaryRgb,
      [primaryRgb[0] * 0.08, primaryRgb[1] * 0.08, primaryRgb[2] * 0.12],
      0.55,
      0.34,
    );
    const accentMat = this.acquireSharedPbrMaterial(
      accentKey,
      accentRgb,
      [accentRgb[0] * 0.22, accentRgb[1] * 0.22, accentRgb[2] * 0.28],
      0.72,
      0.26,
    );
    const materialKeys = [primaryKey, accentKey];

    const nodes: TransformNode[] = [];
    const meshes: AbstractMesh[] = [];

    const registerMesh = (mesh: Mesh, parent: TransformNode, mat: PBRMetallicRoughnessMaterial): Mesh => {
      mesh.parent = parent;
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = false;
      meshes.push(mesh);
      this.shadowGenerator?.addShadowCaster(mesh);
      return mesh;
    };

    if (slot === "WEAPON") {
      const root = new TransformNode(`equipVis_WEAPON_${equipment.id}`, this.scene);
      root.parent = sockets.weaponSocket;
      root.rotation = new Vector3(Math.PI * 0.42, 0, 0);
      nodes.push(root);

      const handle = registerMesh(
        MeshBuilder.CreateCylinder(
          `equipSwordGrip_${equipment.id}`,
          { height: 0.22, diameter: 0.04, tessellation: 8 },
          this.scene,
        ),
        root,
        accentMat,
      );
      handle.position.y = -0.02;

      const guard = registerMesh(
        MeshBuilder.CreateBox(
          `equipSwordGuard_${equipment.id}`,
          { width: 0.24, height: 0.042, depth: 0.06 },
          this.scene,
        ),
        root,
        accentMat,
      );
      guard.position.y = 0.11;

      const blade = registerMesh(
        MeshBuilder.CreateBox(
          `equipSwordBlade_${equipment.id}`,
          { width: 0.08, height: 0.84, depth: 0.026 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      blade.position.y = 0.55;

      const tip = registerMesh(
        MeshBuilder.CreateCylinder(
          `equipSwordTip_${equipment.id}`,
          { height: 0.16, diameterTop: 0.005, diameterBottom: 0.078, tessellation: 4 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      tip.position.y = 1.04;
      tip.rotation.y = Math.PI / 4;
    } else if (slot === "HELMET") {
      const root = new TransformNode(`equipVis_HELMET_${equipment.id}`, this.scene);
      root.parent = sockets.helmetSocket;
      nodes.push(root);

      // Stylized Anime Knight Circlet / Diadem so the character's Anime face & hair remain clearly visible!
      const s = isAnimeGltf ? 0.72 : 1.0;
      const rim = registerMesh(
        MeshBuilder.CreateTorus(
          `equipHelmCirclet_${equipment.id}`,
          { diameter: 0.36 * s, thickness: 0.028 * s, tessellation: 20 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      rim.position.y = isAnimeGltf ? 0.02 : -0.02;

      const crownGem = registerMesh(
        MeshBuilder.CreatePolyhedron(
          `equipHelmGem_${equipment.id}`,
          { type: 1, size: 0.036 * s },
          this.scene,
        ),
        root,
        accentMat,
      );
      crownGem.position = new Vector3(0, isAnimeGltf ? 0.045 : 0.06, 0.18 * s);

      for (const side of [-1, 1] as const) {
        const wing = registerMesh(
          MeshBuilder.CreateBox(
            `equipHelmWing_${side < 0 ? "L" : "R"}_${equipment.id}`,
            { width: 0.022 * s, height: 0.09 * s, depth: 0.15 * s },
            this.scene,
          ),
          root,
          accentMat,
        );
        wing.position = new Vector3(side * 0.18 * s, isAnimeGltf ? 0.045 : 0.06, -0.02);
        wing.rotation.x = 0.25;
      }
    } else if (slot === "CHEST") {
      const root = new TransformNode(`equipVis_CHEST_${equipment.id}`, this.scene);
      root.parent = sockets.chestSocket;
      nodes.push(root);

      const s = isAnimeGltf ? 0.78 : 1.0;
      // Layered Fantasy Swordsman Shoulder Pauldrons + Chest Guard Plate
      const chestGuard = registerMesh(
        MeshBuilder.CreateBox(
          `equipChestGuard_${equipment.id}`,
          { width: 0.28 * s, height: 0.24 * s, depth: 0.22 * s },
          this.scene,
        ),
        root,
        primaryMat,
      );
      chestGuard.position = new Vector3(0, 0.02 * s, 0.015 * s);

      const chestCrest = registerMesh(
        MeshBuilder.CreatePolyhedron(
          `equipChestCrest_${equipment.id}`,
          { type: 1, size: 0.055 * s },
          this.scene,
        ),
        root,
        accentMat,
      );
      chestCrest.position = new Vector3(0, 0.04 * s, 0.13 * s);

      for (const side of [-1, 1] as const) {
        const pauldron = registerMesh(
          MeshBuilder.CreateSphere(
            `equipChestPauldron_${side < 0 ? "L" : "R"}_${equipment.id}`,
            { diameterX: 0.18 * s, diameterY: 0.11 * s, diameterZ: 0.17 * s, segments: 10 },
            this.scene,
          ),
          root,
          primaryMat,
        );
        pauldron.position = new Vector3(side * 0.22 * s, 0.12 * s, 0);
        pauldron.rotation.z = -side * 0.22;
      }
    } else if (slot === "GLOVES") {
      const s = isAnimeGltf ? 0.82 : 1.0;
      for (const [suffix, socket] of [
        ["L", sockets.leftGloveSocket],
        ["R", sockets.rightGloveSocket],
      ] as const) {
        const root = new TransformNode(`equipVis_GLOVES_${suffix}_${equipment.id}`, this.scene);
        root.parent = socket;
        nodes.push(root);

        registerMesh(
          MeshBuilder.CreateCylinder(
            `equipGlove_${suffix}_${equipment.id}`,
            { height: 0.15 * s, diameterTop: 0.108 * s, diameterBottom: 0.095 * s, tessellation: 12 },
            this.scene,
          ),
          root,
          primaryMat,
        );

        const cuff = registerMesh(
          MeshBuilder.CreateTorus(
            `equipGloveCuff_${suffix}_${equipment.id}`,
            { diameter: 0.106 * s, thickness: 0.02 * s, tessellation: 12 },
            this.scene,
          ),
          root,
          accentMat,
        );
        cuff.position.y = 0.065 * s;
      }
    } else if (slot === "BOOTS") {
      const s = isAnimeGltf ? 0.84 : 1.0;
      for (const [suffix, socket] of [
        ["L", sockets.leftBootSocket],
        ["R", sockets.rightBootSocket],
      ] as const) {
        const root = new TransformNode(`equipVis_BOOTS_${suffix}_${equipment.id}`, this.scene);
        root.parent = socket;
        nodes.push(root);

        registerMesh(
          MeshBuilder.CreateCylinder(
            `equipBootGreave_${suffix}_${equipment.id}`,
            { height: 0.22 * s, diameterTop: 0.132 * s, diameterBottom: 0.114 * s, tessellation: 12 },
            this.scene,
          ),
          root,
          primaryMat,
        );

        const trim = registerMesh(
          MeshBuilder.CreateTorus(
            `equipBootTrim_${suffix}_${equipment.id}`,
            { diameter: 0.134 * s, thickness: 0.022 * s, tessellation: 12 },
            this.scene,
          ),
          root,
          accentMat,
        );
        trim.position.y = 0.095 * s;
      }
    } else if (slot === "ACCESSORY") {
      const root = new TransformNode(`equipVis_ACCESSORY_${equipment.id}`, this.scene);
      root.parent = sockets.accessorySocket;
      nodes.push(root);

      const s = isAnimeGltf ? 0.78 : 1.0;
      const collar = registerMesh(
        MeshBuilder.CreateTorus(
          `equipNecklaceRing_${equipment.id}`,
          { diameter: 0.2 * s, thickness: 0.018 * s, tessellation: 16 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      collar.position = new Vector3(0, 0.02 * s, -0.09 * s);

      const charm = registerMesh(
        MeshBuilder.CreatePolyhedron(
          `equipNecklaceCharm_${equipment.id}`,
          { type: 1, size: 0.048 * s },
          this.scene,
        ),
        root,
        accentMat,
      );
      charm.position = new Vector3(0, -0.025 * s, 0.02 * s);
    }

    this.attached.set(slot, { nodes, meshes, materialKeys });
  }

  public clearSlotVisual(slot: EquipmentSlotType, forgetDesired = true): void {
    if (forgetDesired) {
      this.desiredEquipment.delete(slot);
    }
    const handle = this.attached.get(slot);
    if (!handle) {
      if (slot === "WEAPON") {
        this.weaponAttachSeq += 1;
        const model = this.character.getModel();
        if (model instanceof GltfCharacterModel) {
          model.detachEquipmentAsset("weaponSocket");
        }
      }
      return;
    }

    if (handle.gltfWeaponSlot) {
      this.weaponAttachSeq += 1;
      for (const mesh of handle.meshes) {
        if (!mesh.isDisposed()) {
          this.shadowGenerator?.removeShadowCaster(mesh);
        }
      }
      const model = this.character.getModel();
      if (model instanceof GltfCharacterModel) {
        model.detachEquipmentAsset("weaponSocket");
      }
      this.attached.delete(slot);
      return;
    }

    for (const mesh of handle.meshes) {
      if (!mesh.isDisposed()) {
        this.shadowGenerator?.removeShadowCaster(mesh);
        mesh.material = null;
        mesh.dispose(false, false);
      }
    }
    for (const node of handle.nodes) {
      if (!node.isDisposed()) {
        node.dispose(false, false);
      }
    }
    for (const key of handle.materialKeys) {
      this.releaseSharedPbrMaterial(key);
    }
    this.attached.delete(slot);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.desiredEquipment.clear();
    for (const slot of Array.from(this.attached.keys())) {
      this.clearSlotVisual(slot, true);
    }
    // Defensive release of any remaining material refs held by this instance
    for (const [key, count] of Array.from(this.heldMaterialKeys.entries())) {
      for (let i = 0; i < count; i++) {
        this.releaseSharedPbrMaterial(key);
      }
    }
    this.heldMaterialKeys.clear();
  }

  private acquireSharedPbrMaterial(
    key: string,
    baseColor: readonly [number, number, number],
    emissive: readonly [number, number, number],
    metallic: number,
    roughness: number,
  ): PBRMetallicRoughnessMaterial {
    const pool = getSceneEquipmentMaterialPool(this.scene);
    let entry = pool.get(key);
    if (!entry) {
      const mat = new PBRMetallicRoughnessMaterial(key, this.scene);
      mat.baseColor = new Color3(baseColor[0], baseColor[1], baseColor[2]);
      mat.emissiveColor = new Color3(emissive[0], emissive[1], emissive[2]);
      mat.metallic = metallic;
      mat.roughness = roughness;
      entry = { mat, refCount: 0 };
      pool.set(key, entry);
    }
    entry.refCount += 1;
    this.heldMaterialKeys.set(key, (this.heldMaterialKeys.get(key) ?? 0) + 1);
    return entry.mat;
  }

  private releaseSharedPbrMaterial(key: string): void {
    const held = this.heldMaterialKeys.get(key) ?? 0;
    if (held <= 0) return;
    if (held === 1) {
      this.heldMaterialKeys.delete(key);
    } else {
      this.heldMaterialKeys.set(key, held - 1);
    }

    const pool = getSceneEquipmentMaterialPool(this.scene);
    const entry = pool.get(key);
    if (!entry) return;
    entry.refCount = Math.max(0, entry.refCount - 1);
    if (entry.refCount === 0) {
      pool.delete(key);
      entry.mat.dispose(false, false);
    }
  }
}
