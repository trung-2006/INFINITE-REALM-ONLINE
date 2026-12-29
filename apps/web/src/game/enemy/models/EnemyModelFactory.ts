import {
  AbstractMesh,
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { EnemyAIState, EnemyConfig, IEnemyModel } from "../types/Enemy.types";

/**
 * Shared material palette for enemies to minimize material allocations across multiple instances.
 */
export interface EnemyMaterialPalette {
  readonly wolfFurDarkMat: StandardMaterial;
  readonly wolfFurSilverMat: StandardMaterial;
  readonly wolfBellyMat: StandardMaterial;
  readonly wolfNoseMat: StandardMaterial;
  readonly wolfEyeMat: StandardMaterial;
  readonly hitFlashMat: StandardMaterial;
  dispose(): void;
}

function makeMat(
  scene: Scene,
  name: string,
  diffuse: Color3,
  emissive?: Color3,
): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = diffuse;
  mat.specularColor = new Color3(0.15, 0.15, 0.18);
  if (emissive) {
    mat.emissiveColor = emissive;
  }
  return mat;
}

export function createEnemyMaterialPalette(scene: Scene): EnemyMaterialPalette {
  const materials: StandardMaterial[] = [];
  const reg = (m: StandardMaterial): StandardMaterial => {
    materials.push(m);
    return m;
  };

  const wolfFurDarkMat = reg(makeMat(scene, "enemyWolfFurDarkMat", new Color3(0.24, 0.27, 0.34)));
  const wolfFurSilverMat = reg(
    makeMat(scene, "enemyWolfFurSilverMat", new Color3(0.42, 0.47, 0.56)),
  );
  const wolfBellyMat = reg(makeMat(scene, "enemyWolfBellyMat", new Color3(0.76, 0.78, 0.82)));
  const wolfNoseMat = reg(makeMat(scene, "enemyWolfNoseMat", new Color3(0.1, 0.1, 0.12)));
  const wolfEyeMat = reg(
    makeMat(scene, "enemyWolfEyeMat", new Color3(1.0, 0.62, 0.14), new Color3(0.95, 0.38, 0.06)),
  );
  const hitFlashMat = reg(
    makeMat(scene, "enemyHitFlashMat", new Color3(1.0, 0.92, 0.92), new Color3(0.95, 0.22, 0.2)),
  );

  return {
    wolfFurDarkMat,
    wolfFurSilverMat,
    wolfBellyMat,
    wolfNoseMat,
    wolfEyeMat,
    hitFlashMat,
    dispose: () => {
      for (const m of materials) {
        m.dispose();
      }
    },
  };
}

interface WolfRig {
  readonly bodyPivot: TransformNode;
  readonly headPivot: TransformNode;
  readonly tailPivot: TransformNode;
  readonly legFL: TransformNode;
  readonly legFR: TransformNode;
  readonly legBL: TransformNode;
  readonly legBR: TransformNode;
  readonly baseBodyY: number;
}

function damp(current: number, target: number, speed: number, dt: number): number {
  const f = 1 - Math.exp(-speed * dt);
  return current + (target - current) * f;
}

/**
 * Stylized Anime Fantasy Forest Wolf built with lightweight articulated procedural meshes.
 * Prototype visual representation; swappable with GLB/GLTF via IEnemyModel.
 */
class ProceduralForestWolfModel implements IEnemyModel {
  public readonly modelType = "procedural" as const;
  public readonly visualRoot: TransformNode;
  private readonly meshes: Mesh[] = [];
  private readonly originalMaterials = new Map<Mesh, StandardMaterial>();
  private readonly palette: EnemyMaterialPalette;
  private readonly rig: WolfRig;
  private stridePhase = 0;
  private isFlashing = false;

  constructor(
    scene: Scene,
    config: EnemyConfig,
    parent: TransformNode,
    palette: EnemyMaterialPalette,
  ) {
    this.palette = palette;
    const prefix = `enemy_${config.id}`;
    this.visualRoot = new TransformNode(`${prefix}_visualRoot`, scene);
    this.visualRoot.parent = parent;
    this.visualRoot.rotation.y = config.rotationY;
    this.visualRoot.scaling.setAll(config.visual.scale);

    const baseBodyY = 0.68;
    const bodyPivot = new TransformNode(`${prefix}_bodyPivot`, scene);
    bodyPivot.parent = this.visualRoot;
    bodyPivot.position.y = baseBodyY;

    // Main torso & lighter underbelly
    const torso = this.track(
      MeshBuilder.CreateBox(`${prefix}_torso`, { width: 0.48, height: 0.4, depth: 1.05 }, scene),
      palette.wolfFurDarkMat,
    );
    torso.parent = bodyPivot;

    const belly = this.track(
      MeshBuilder.CreateBox(`${prefix}_belly`, { width: 0.36, height: 0.14, depth: 0.88 }, scene),
      palette.wolfBellyMat,
    );
    belly.parent = bodyPivot;
    belly.position.y = -0.17;

    // Thick ruff / shoulder mane (distinct anime wolf silhouette)
    const mane = this.track(
      MeshBuilder.CreateSphere(
        `${prefix}_mane`,
        { diameterX: 0.62, diameterY: 0.52, diameterZ: 0.52, segments: 10 },
        scene,
      ),
      palette.wolfFurSilverMat,
    );
    mane.parent = bodyPivot;
    mane.position = new Vector3(0, 0.06, 0.36);

    // Head + Snout + Ears + Glowing Eyes (+Z forward)
    const headPivot = new TransformNode(`${prefix}_headPivot`, scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.18, 0.54);

    const head = this.track(
      MeshBuilder.CreateBox(`${prefix}_head`, { width: 0.38, height: 0.32, depth: 0.38 }, scene),
      palette.wolfFurDarkMat,
    );
    head.parent = headPivot;
    head.position = new Vector3(0, 0.06, 0.12);

    const snout = this.track(
      MeshBuilder.CreateBox(`${prefix}_snout`, { width: 0.2, height: 0.16, depth: 0.28 }, scene),
      palette.wolfFurSilverMat,
    );
    snout.parent = headPivot;
    snout.position = new Vector3(0, 0.0, 0.36);

    const nose = this.track(
      MeshBuilder.CreateBox(`${prefix}_nose`, { width: 0.1, height: 0.08, depth: 0.08 }, scene),
      palette.wolfNoseMat,
    );
    nose.parent = headPivot;
    nose.position = new Vector3(0, 0.04, 0.49);

    for (const side of [-1, 1] as const) {
      const s = side < 0 ? "L" : "R";
      const ear = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_ear_${s}`,
          { height: 0.22, diameterTop: 0.02, diameterBottom: 0.14, tessellation: 4 },
          scene,
        ),
        palette.wolfFurDarkMat,
      );
      ear.parent = headPivot;
      ear.position = new Vector3(side * 0.13, 0.28, 0.06);
      ear.rotation.z = side * -0.18;

      const eye = this.track(
        MeshBuilder.CreateBox(`${prefix}_eye_${s}`, { width: 0.075, height: 0.045, depth: 0.04 }, scene),
        palette.wolfEyeMat,
      );
      eye.parent = headPivot;
      eye.position = new Vector3(side * 0.11, 0.11, 0.31);
    }

    // Bushy Tail (-Z)
    const tailPivot = new TransformNode(`${prefix}_tailPivot`, scene);
    tailPivot.parent = bodyPivot;
    tailPivot.position = new Vector3(0, 0.08, -0.52);

    const tail = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_tail`,
        { height: 0.62, diameterTop: 0.16, diameterBottom: 0.05, tessellation: 8 },
        scene,
      ),
      palette.wolfFurSilverMat,
    );
    tail.parent = tailPivot;
    tail.position = new Vector3(0, 0.02, -0.26);
    tail.rotation.x = -1.15;

    // 4 Articulated Legs
    const legFL = this.createLeg(scene, prefix, bodyPivot, "FL", -0.18, 0.36);
    const legFR = this.createLeg(scene, prefix, bodyPivot, "FR", 0.18, 0.36);
    const legBL = this.createLeg(scene, prefix, bodyPivot, "BL", -0.18, -0.36);
    const legBR = this.createLeg(scene, prefix, bodyPivot, "BR", 0.18, -0.36);

    this.rig = {
      bodyPivot,
      headPivot,
      tailPivot,
      legFL,
      legFR,
      legBL,
      legBR,
      baseBodyY,
    };
  }

  public updateAnimation(
    state: EnemyAIState,
    dt: number,
    elapsedSeconds: number,
    moveSpeed: number,
    stateTimer: number,
  ): void {
    let bodyY = this.rig.baseBodyY;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let bodyZ = 0;
    let headPitch = 0;
    let headYaw = 0;
    let tailYaw = Math.sin(elapsedSeconds * 3.0) * 0.22;
    let fl = 0;
    let fr = 0;
    let bl = 0;
    let br = 0;

    if (state === "DEAD") {
      bodyY = 0.24;
      bodyRoll = Math.PI / 2;
      bodyPitch = 0.12;
      headPitch = 0.3;
      tailYaw = 0;
      fl = 0.3;
      fr = -0.2;
      bl = -0.25;
      br = 0.35;
    } else if (state === "HURT") {
      const recoil = Math.sin(Math.min(1, stateTimer / 0.32) * Math.PI);
      bodyY = this.rig.baseBodyY + recoil * 0.08;
      bodyPitch = -recoil * 0.3;
      bodyZ = -recoil * 0.22;
      headPitch = -0.25;
    } else if (state === "ATTACK") {
      const lunge = Math.sin(Math.min(1, stateTimer / 0.45) * Math.PI);
      bodyY = this.rig.baseBodyY + lunge * 0.14;
      bodyPitch = lunge * 0.26;
      bodyZ = lunge * 0.38;
      headPitch = 0.22 * lunge;
      fl = -0.55 * lunge;
      fr = -0.55 * lunge;
      bl = 0.45 * lunge;
      br = 0.45 * lunge;
      tailYaw = Math.sin(elapsedSeconds * 10) * 0.3;
    } else if (state === "CHASE") {
      this.stridePhase += dt * Math.max(10, moveSpeed * 2.8);
      const s = Math.sin(this.stridePhase);
      bodyY = this.rig.baseBodyY + Math.abs(Math.cos(this.stridePhase)) * 0.08;
      bodyPitch = 0.08 + s * 0.06;
      headPitch = 0.14;
      fl = s * 0.85;
      fr = -s * 0.72;
      bl = -s * 0.85;
      br = s * 0.72;
      tailYaw = Math.sin(this.stridePhase * 0.8) * 0.28;
    } else if (state === "PATROL" || state === "RETURN") {
      this.stridePhase += dt * Math.max(6, moveSpeed * 2.6);
      const s = Math.sin(this.stridePhase);
      bodyY = this.rig.baseBodyY + Math.abs(Math.cos(this.stridePhase)) * 0.035;
      fl = s * 0.52;
      fr = -s * 0.52;
      bl = -s * 0.52;
      br = s * 0.52;
    } else {
      // IDLE
      bodyY = this.rig.baseBodyY + Math.sin(elapsedSeconds * 2.4) * 0.02;
      headYaw = Math.sin(elapsedSeconds * 1.1) * 0.22;
      headPitch = Math.sin(elapsedSeconds * 1.7) * 0.05;
    }

    const blend = state === "DEAD" ? 9 : 16;
    this.rig.bodyPivot.position.y = damp(this.rig.bodyPivot.position.y, bodyY, blend, dt);
    this.rig.bodyPivot.position.z = damp(this.rig.bodyPivot.position.z, bodyZ, blend, dt);
    this.rig.bodyPivot.rotation.x = damp(this.rig.bodyPivot.rotation.x, bodyPitch, blend, dt);
    this.rig.bodyPivot.rotation.z = damp(this.rig.bodyPivot.rotation.z, bodyRoll, blend, dt);
    this.rig.headPivot.rotation.x = damp(this.rig.headPivot.rotation.x, headPitch, blend, dt);
    this.rig.headPivot.rotation.y = damp(this.rig.headPivot.rotation.y, headYaw, blend, dt);
    this.rig.tailPivot.rotation.y = damp(this.rig.tailPivot.rotation.y, tailYaw, blend, dt);
    this.rig.legFL.rotation.x = damp(this.rig.legFL.rotation.x, fl, blend, dt);
    this.rig.legFR.rotation.x = damp(this.rig.legFR.rotation.x, fr, blend, dt);
    this.rig.legBL.rotation.x = damp(this.rig.legBL.rotation.x, bl, blend, dt);
    this.rig.legBR.rotation.x = damp(this.rig.legBR.rotation.x, br, blend, dt);
  }

  public setHitFlash(active: boolean): void {
    if (this.isFlashing === active) {
      return;
    }
    this.isFlashing = active;
    for (const mesh of this.meshes) {
      mesh.material = active
        ? this.palette.hitFlashMat
        : (this.originalMaterials.get(mesh) ?? this.palette.wolfFurDarkMat);
    }
  }

  public setVisible(visible: boolean): void {
    for (const mesh of this.meshes) {
      mesh.isVisible = visible;
    }
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.meshes;
  }

  public dispose(): void {
    for (const mesh of this.meshes) {
      mesh.dispose();
    }
    this.meshes.length = 0;
    this.originalMaterials.clear();
    this.visualRoot.dispose();
  }

  private createLeg(
    scene: Scene,
    prefix: string,
    bodyPivot: TransformNode,
    label: string,
    x: number,
    z: number,
  ): TransformNode {
    const pivot = new TransformNode(`${prefix}_legPivot_${label}`, scene);
    pivot.parent = bodyPivot;
    pivot.position = new Vector3(x, -0.14, z);

    const limb = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_leg_${label}`,
        { height: 0.52, diameterTop: 0.13, diameterBottom: 0.09, tessellation: 8 },
        scene,
      ),
      this.palette.wolfFurDarkMat,
    );
    limb.parent = pivot;
    limb.position.y = -0.26;

    const paw = this.track(
      MeshBuilder.CreateBox(`${prefix}_paw_${label}`, { width: 0.11, height: 0.08, depth: 0.16 }, scene),
      this.palette.wolfBellyMat,
    );
    paw.parent = pivot;
    paw.position = new Vector3(0, -0.5, 0.03);

    return pivot;
  }

  private track(mesh: Mesh, material: StandardMaterial): Mesh {
    mesh.isPickable = false;
    mesh.material = material;
    this.originalMaterials.set(mesh, material);
    this.meshes.push(mesh);
    return mesh;
  }
}

/**
 * Factory creating Enemy 3D models.
 * Future GLB/GLTF enemy assets can plug in here via `config.visual.gltfAssetPath`.
 */
export function createEnemyModel(
  scene: Scene,
  config: EnemyConfig,
  parent: TransformNode,
  palette: EnemyMaterialPalette,
): IEnemyModel {
  return new ProceduralForestWolfModel(scene, config, parent, palette);
}
