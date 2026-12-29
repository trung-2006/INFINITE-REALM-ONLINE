import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { PlayerCharacter } from "../character/PlayerCharacter";
import type { EquipmentDefinition, EquipmentSlotType } from "./types/Equipment.types";

interface AttachedVisualHandle {
  readonly nodes: TransformNode[];
  readonly meshes: Mesh[];
}

/**
 * Attaches procedural prototype 3D gear meshes onto PlayerCharacter attachment sockets
 * and disposes every mesh/node cleanly on swap or unequip (zero mesh or material leaks).
 * Note: Procedural placeholder gear meshes prepared for future GLB/GLTF swaps via EquipmentVisualRef.
 */
export class EquipmentVisualManager {
  private readonly scene: Scene;
  private readonly character: PlayerCharacter;
  private shadowGenerator?: ShadowGenerator;
  private readonly attached = new Map<EquipmentSlotType, AttachedVisualHandle>();
  private readonly materialCache = new Map<string, StandardMaterial>();
  private disposed = false;

  constructor(scene: Scene, character: PlayerCharacter, shadowGenerator?: ShadowGenerator) {
    this.scene = scene;
    this.character = character;
    this.shadowGenerator = shadowGenerator;
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
    if (!shadowGenerator) {
      return;
    }
    for (const handle of this.attached.values()) {
      for (const mesh of handle.meshes) {
        shadowGenerator.addShadowCaster(mesh);
      }
    }
  }

  public getAttachedMeshCount(): number {
    let count = 0;
    for (const handle of this.attached.values()) {
      count += handle.meshes.length;
    }
    return count;
  }

  public hasVisualForSlot(slot: EquipmentSlotType): boolean {
    const handle = this.attached.get(slot);
    return !!handle && handle.meshes.length > 0;
  }

  public updateSlotVisual(slot: EquipmentSlotType, equipment: EquipmentDefinition | null): void {
    if (this.disposed) {
      return;
    }

    // Always dispose previous visual for this slot first so zero meshes ever leak
    this.clearSlotVisual(slot);

    if (!equipment) {
      return;
    }

    const sockets = this.character.getModel().attachmentPoints;
    if (!sockets) {
      return;
    }

    const primaryRgb = equipment.visual?.primaryColor ?? [0.8, 0.85, 0.95];
    const accentRgb = equipment.visual?.accentColor ?? [0.95, 0.78, 0.3];
    const primaryMat = this.getCachedMaterial(
      `equipMat_p_${equipment.id}`,
      primaryRgb,
      [primaryRgb[0] * 0.14, primaryRgb[1] * 0.14, primaryRgb[2] * 0.14],
    );
    const accentMat = this.getCachedMaterial(
      `equipMat_a_${equipment.id}`,
      accentRgb,
      [accentRgb[0] * 0.25, accentRgb[1] * 0.25, accentRgb[2] * 0.25],
    );

    const nodes: TransformNode[] = [];
    const meshes: Mesh[] = [];

    const registerMesh = (mesh: Mesh, parent: TransformNode, mat: StandardMaterial): Mesh => {
      mesh.parent = parent;
      mesh.material = mat;
      mesh.isPickable = false;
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
          { height: 0.22, diameter: 0.042, tessellation: 8 },
          this.scene,
        ),
        root,
        accentMat,
      );
      handle.position.y = -0.02;

      const guard = registerMesh(
        MeshBuilder.CreateBox(
          `equipSwordGuard_${equipment.id}`,
          { width: 0.24, height: 0.045, depth: 0.065 },
          this.scene,
        ),
        root,
        accentMat,
      );
      guard.position.y = 0.11;

      const blade = registerMesh(
        MeshBuilder.CreateBox(
          `equipSwordBlade_${equipment.id}`,
          { width: 0.085, height: 0.84, depth: 0.028 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      blade.position.y = 0.55;

      const tip = registerMesh(
        MeshBuilder.CreateCylinder(
          `equipSwordTip_${equipment.id}`,
          { height: 0.16, diameterTop: 0.005, diameterBottom: 0.082, tessellation: 4 },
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

      const dome = registerMesh(
        MeshBuilder.CreateSphere(
          `equipHelmDome_${equipment.id}`,
          { diameterX: 0.41, diameterY: 0.24, diameterZ: 0.41, segments: 12 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      dome.position.y = 0.03;

      const rim = registerMesh(
        MeshBuilder.CreateTorus(
          `equipHelmRim_${equipment.id}`,
          { diameter: 0.39, thickness: 0.04, tessellation: 16 },
          this.scene,
        ),
        root,
        accentMat,
      );
      rim.position.y = -0.02;

      const crest = registerMesh(
        MeshBuilder.CreateBox(
          `equipHelmCrest_${equipment.id}`,
          { width: 0.05, height: 0.14, depth: 0.34 },
          this.scene,
        ),
        root,
        accentMat,
      );
      crest.position = new Vector3(0, 0.14, -0.02);
    } else if (slot === "CHEST") {
      const root = new TransformNode(`equipVis_CHEST_${equipment.id}`, this.scene);
      root.parent = sockets.chestSocket;
      nodes.push(root);

      const cuirass = registerMesh(
        MeshBuilder.CreateCylinder(
          `equipChestPlate_${equipment.id}`,
          { height: 0.36, diameterTop: 0.47, diameterBottom: 0.38, tessellation: 14 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      cuirass.scaling = new Vector3(1.06, 1, 0.78);

      const beltTrim = registerMesh(
        MeshBuilder.CreateTorus(
          `equipChestTrim_${equipment.id}`,
          { diameter: 0.41, thickness: 0.036, tessellation: 16 },
          this.scene,
        ),
        root,
        accentMat,
      );
      beltTrim.position.y = 0.14;
      beltTrim.scaling = new Vector3(1.06, 1, 0.8);
    } else if (slot === "GLOVES") {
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
            { height: 0.2, diameterTop: 0.118, diameterBottom: 0.106, tessellation: 10 },
            this.scene,
          ),
          root,
          primaryMat,
        );

        const cuff = registerMesh(
          MeshBuilder.CreateTorus(
            `equipGloveCuff_${suffix}_${equipment.id}`,
            { diameter: 0.116, thickness: 0.022, tessellation: 12 },
            this.scene,
          ),
          root,
          accentMat,
        );
        cuff.position.y = 0.09;
      }
    } else if (slot === "BOOTS") {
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
            { height: 0.26, diameterTop: 0.142, diameterBottom: 0.128, tessellation: 10 },
            this.scene,
          ),
          root,
          primaryMat,
        );

        const trim = registerMesh(
          MeshBuilder.CreateTorus(
            `equipBootTrim_${suffix}_${equipment.id}`,
            { diameter: 0.145, thickness: 0.026, tessellation: 12 },
            this.scene,
          ),
          root,
          accentMat,
        );
        trim.position.y = 0.12;
      }
    } else if (slot === "ACCESSORY") {
      const root = new TransformNode(`equipVis_ACCESSORY_${equipment.id}`, this.scene);
      root.parent = sockets.accessorySocket;
      nodes.push(root);

      const collar = registerMesh(
        MeshBuilder.CreateTorus(
          `equipNecklaceRing_${equipment.id}`,
          { diameter: 0.22, thickness: 0.02, tessellation: 14 },
          this.scene,
        ),
        root,
        primaryMat,
      );
      collar.position = new Vector3(0, 0.03, -0.14);

      const charm = registerMesh(
        MeshBuilder.CreatePolyhedron(
          `equipNecklaceCharm_${equipment.id}`,
          { type: 1, size: 0.055 },
          this.scene,
        ),
        root,
        accentMat,
      );
      charm.position = new Vector3(0, -0.02, 0.02);
    }

    this.attached.set(slot, { nodes, meshes });
  }

  public clearSlotVisual(slot: EquipmentSlotType): void {
    const handle = this.attached.get(slot);
    if (!handle) {
      return;
    }
    for (const mesh of handle.meshes) {
      this.shadowGenerator?.removeShadowCaster(mesh);
      mesh.dispose();
    }
    for (const node of handle.nodes) {
      node.dispose();
    }
    this.attached.delete(slot);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const slot of Array.from(this.attached.keys())) {
      this.clearSlotVisual(slot);
    }
    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    this.materialCache.clear();
  }

  private getCachedMaterial(
    key: string,
    diffuse: readonly [number, number, number],
    emissive: readonly [number, number, number],
  ): StandardMaterial {
    const existing = this.materialCache.get(key);
    if (existing) {
      return existing;
    }
    const mat = new StandardMaterial(key, this.scene);
    mat.diffuseColor = new Color3(diffuse[0], diffuse[1], diffuse[2]);
    mat.emissiveColor = new Color3(emissive[0], emissive[1], emissive[2]);
    mat.specularColor = new Color3(0.45, 0.45, 0.5);
    this.materialCache.set(key, mat);
    return mat;
  }
}
