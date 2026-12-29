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
  readonly dungeonWolfFurMat: StandardMaterial;
  readonly dungeonWolfManeMat: StandardMaterial;
  readonly dungeonWolfEyeMat: StandardMaterial;
  readonly boneMat: StandardMaterial;
  readonly skeletonArmorMat: StandardMaterial;
  readonly skeletonWeaponMat: StandardMaterial;
  readonly skeletonEyeMat: StandardMaterial;
  readonly stoneDarkMat: StandardMaterial;
  readonly stoneTrimMat: StandardMaterial;
  readonly bronzeGoldMat: StandardMaterial;
  readonly runePhase1Mat: StandardMaterial;
  readonly runePhase2Mat: StandardMaterial;
  readonly runePhase3Mat: StandardMaterial;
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
  const dungeonWolfFurMat = reg(
    makeMat(scene, "enemyDungeonWolfFurMat", new Color3(0.14, 0.12, 0.22)),
  );
  const dungeonWolfManeMat = reg(
    makeMat(scene, "enemyDungeonWolfManeMat", new Color3(0.28, 0.22, 0.42)),
  );
  const dungeonWolfEyeMat = reg(
    makeMat(scene, "enemyDungeonWolfEyeMat", new Color3(0.85, 0.35, 1.0), new Color3(0.7, 0.18, 0.95)),
  );
  const boneMat = reg(makeMat(scene, "enemySkeletonBoneMat", new Color3(0.86, 0.84, 0.76)));
  const skeletonArmorMat = reg(
    makeMat(scene, "enemySkeletonArmorMat", new Color3(0.24, 0.26, 0.32)),
  );
  const skeletonWeaponMat = reg(
    makeMat(scene, "enemySkeletonWeaponMat", new Color3(0.54, 0.58, 0.66)),
  );
  const skeletonEyeMat = reg(
    makeMat(scene, "enemySkeletonEyeMat", new Color3(0.35, 0.95, 0.78), new Color3(0.16, 0.82, 0.62)),
  );
  const stoneDarkMat = reg(
    makeMat(scene, "enemyAncientStoneDarkMat", new Color3(0.22, 0.24, 0.3)),
  );
  const stoneTrimMat = reg(
    makeMat(scene, "enemyAncientStoneTrimMat", new Color3(0.36, 0.38, 0.46)),
  );
  const bronzeGoldMat = reg(
    makeMat(scene, "enemyAncientBronzeMat", new Color3(0.76, 0.6, 0.28), new Color3(0.14, 0.1, 0.02)),
  );
  const runePhase1Mat = reg(
    makeMat(scene, "enemyBossRuneP1Mat", new Color3(0.28, 0.85, 1.0), new Color3(0.14, 0.68, 0.95)),
  );
  const runePhase2Mat = reg(
    makeMat(scene, "enemyBossRuneP2Mat", new Color3(1.0, 0.62, 0.18), new Color3(0.95, 0.42, 0.08)),
  );
  const runePhase3Mat = reg(
    makeMat(scene, "enemyBossRuneP3Mat", new Color3(1.0, 0.2, 0.42), new Color3(0.95, 0.12, 0.32)),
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
    dungeonWolfFurMat,
    dungeonWolfManeMat,
    dungeonWolfEyeMat,
    boneMat,
    skeletonArmorMat,
    skeletonWeaponMat,
    skeletonEyeMat,
    stoneDarkMat,
    stoneTrimMat,
    bronzeGoldMat,
    runePhase1Mat,
    runePhase2Mat,
    runePhase3Mat,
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
  private readonly furMat: StandardMaterial;
  private readonly maneMat: StandardMaterial;
  private readonly eyeMat: StandardMaterial;
  private stridePhase = 0;
  private isFlashing = false;

  constructor(
    scene: Scene,
    config: EnemyConfig,
    parent: TransformNode,
    palette: EnemyMaterialPalette,
    isDungeonVariant = false,
  ) {
    this.palette = palette;
    this.furMat = isDungeonVariant ? palette.dungeonWolfFurMat : palette.wolfFurDarkMat;
    this.maneMat = isDungeonVariant ? palette.dungeonWolfManeMat : palette.wolfFurSilverMat;
    this.eyeMat = isDungeonVariant ? palette.dungeonWolfEyeMat : palette.wolfEyeMat;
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
      this.furMat,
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
      this.maneMat,
    );
    mane.parent = bodyPivot;
    mane.position = new Vector3(0, 0.06, 0.36);

    // Head + Snout + Ears + Glowing Eyes (+Z forward)
    const headPivot = new TransformNode(`${prefix}_headPivot`, scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.18, 0.54);

    const head = this.track(
      MeshBuilder.CreateBox(`${prefix}_head`, { width: 0.38, height: 0.32, depth: 0.38 }, scene),
      this.furMat,
    );
    head.parent = headPivot;
    head.position = new Vector3(0, 0.06, 0.12);

    const snout = this.track(
      MeshBuilder.CreateBox(`${prefix}_snout`, { width: 0.2, height: 0.16, depth: 0.28 }, scene),
      this.maneMat,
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
        this.furMat,
      );
      ear.parent = headPivot;
      ear.position = new Vector3(side * 0.13, 0.28, 0.06);
      ear.rotation.z = side * -0.18;

      const eye = this.track(
        MeshBuilder.CreateBox(`${prefix}_eye_${s}`, { width: 0.075, height: 0.045, depth: 0.04 }, scene),
        this.eyeMat,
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
      this.maneMat,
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
      this.furMat,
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

interface HumanoidEnemyRig {
  readonly pelvisPivot: TransformNode;
  readonly torsoPivot: TransformNode;
  readonly headPivot: TransformNode;
  readonly leftArmPivot: TransformNode;
  readonly rightArmPivot: TransformNode;
  readonly leftLegPivot: TransformNode;
  readonly rightLegPivot: TransformNode;
  readonly basePelvisY: number;
  readonly floatingOrb?: Mesh;
}

/**
 * Articulated procedural bipedal enemy model covering:
 * - Skeleton Guard (undead swordsman + round shield)
 * - Ancient Guardian Elite (heavy stone-armored sentinel with rune core)
 * - Ancient Ruin Guardian Boss (colossal 3-phase boss with phase-reactive rune core & greatblade)
 */
class ProceduralBipedalDungeonEnemyModel implements IEnemyModel {
  public readonly modelType = "procedural" as const;
  public readonly visualRoot: TransformNode;
  private readonly meshes: Mesh[] = [];
  private readonly originalMaterials = new Map<Mesh, StandardMaterial>();
  private readonly phaseAccentMeshes: Mesh[] = [];
  private readonly palette: EnemyMaterialPalette;
  private readonly rig: HumanoidEnemyRig;
  private readonly variant: "skeleton_guard" | "ancient_guardian_elite" | "ancient_ruin_guardian_boss";
  private stridePhase = 0;
  private isFlashing = false;
  private currentPhase: 1 | 2 | 3 = 1;

  constructor(
    scene: Scene,
    config: EnemyConfig,
    parent: TransformNode,
    palette: EnemyMaterialPalette,
    variant: "skeleton_guard" | "ancient_guardian_elite" | "ancient_ruin_guardian_boss",
  ) {
    this.palette = palette;
    this.variant = variant;
    const prefix = `enemy_${config.id}`;
    this.visualRoot = new TransformNode(`${prefix}_visualRoot`, scene);
    this.visualRoot.parent = parent;
    this.visualRoot.rotation.y = config.rotationY;
    this.visualRoot.scaling.setAll(config.visual.scale);

    const isSkeleton = variant === "skeleton_guard";
    const isBoss = variant === "ancient_ruin_guardian_boss";
    const basePelvisY = isSkeleton ? 0.92 : isBoss ? 1.18 : 1.04;

    const primaryMat = isSkeleton ? palette.boneMat : palette.stoneDarkMat;
    const armorMat = isSkeleton ? palette.skeletonArmorMat : palette.stoneTrimMat;
    const accentMat = isSkeleton ? palette.skeletonEyeMat : palette.runePhase1Mat;
    const trimMat = isSkeleton ? palette.skeletonWeaponMat : palette.bronzeGoldMat;

    const pelvisPivot = new TransformNode(`${prefix}_pelvis`, scene);
    pelvisPivot.parent = this.visualRoot;
    pelvisPivot.position.y = basePelvisY;

    const waist = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_waist`,
        {
          height: isSkeleton ? 0.16 : 0.28,
          diameterTop: isSkeleton ? 0.34 : isBoss ? 0.68 : 0.52,
          diameterBottom: isSkeleton ? 0.3 : isBoss ? 0.62 : 0.46,
          tessellation: 10,
        },
        scene,
      ),
      armorMat,
    );
    waist.parent = pelvisPivot;

    const torsoPivot = new TransformNode(`${prefix}_torso`, scene);
    torsoPivot.parent = pelvisPivot;
    torsoPivot.position.y = isSkeleton ? 0.14 : 0.22;

    // Chest / Ribcage / Armored Core
    const chest = this.track(
      MeshBuilder.CreateBox(
        `${prefix}_chest`,
        {
          width: isSkeleton ? 0.42 : isBoss ? 0.98 : 0.72,
          height: isSkeleton ? 0.48 : isBoss ? 0.88 : 0.68,
          depth: isSkeleton ? 0.26 : isBoss ? 0.62 : 0.46,
        },
        scene,
      ),
      primaryMat,
    );
    chest.parent = torsoPivot;
    chest.position.y = isSkeleton ? 0.26 : isBoss ? 0.44 : 0.34;

    // Glowing rune core on chest (phase-reactive for Boss)
    const core = this.track(
      MeshBuilder.CreatePolyhedron(
        `${prefix}_runeCore`,
        { type: 1, size: isSkeleton ? 0.08 : isBoss ? 0.22 : 0.14 },
        scene,
      ),
      accentMat,
    );
    core.parent = torsoPivot;
    core.position = new Vector3(0, isSkeleton ? 0.3 : isBoss ? 0.48 : 0.36, isSkeleton ? 0.15 : isBoss ? 0.34 : 0.26);
    if (!isSkeleton) {
      this.phaseAccentMeshes.push(core);
    }

    // Shoulder Pauldrons
    for (const side of [-1, 1] as const) {
      const s = side < 0 ? "L" : "R";
      const pauldron = this.track(
        MeshBuilder.CreateSphere(
          `${prefix}_pauldron_${s}`,
          {
            diameterX: isSkeleton ? 0.22 : isBoss ? 0.56 : 0.36,
            diameterY: isSkeleton ? 0.16 : isBoss ? 0.42 : 0.28,
            diameterZ: isSkeleton ? 0.22 : isBoss ? 0.52 : 0.34,
            segments: 10,
          },
          scene,
        ),
        isBoss ? trimMat : armorMat,
      );
      pauldron.parent = torsoPivot;
      pauldron.position = new Vector3(
        side * (isSkeleton ? 0.28 : isBoss ? 0.64 : 0.46),
        isSkeleton ? 0.46 : isBoss ? 0.8 : 0.62,
        0,
      );

      if (isBoss) {
        const spike = this.track(
          MeshBuilder.CreateCylinder(
            `${prefix}_shoulderSpike_${s}`,
            { height: 0.42, diameterTop: 0.03, diameterBottom: 0.16, tessellation: 5 },
            scene,
          ),
          accentMat,
        );
        spike.parent = pauldron;
        spike.position = new Vector3(side * 0.12, 0.28, 0);
        spike.rotation.z = side * -0.32;
        this.phaseAccentMeshes.push(spike);
      }
    }

    // Head + Crown/Helm + Glowing Eyes
    const headPivot = new TransformNode(`${prefix}_headPivot`, scene);
    headPivot.parent = torsoPivot;
    headPivot.position = new Vector3(0, isSkeleton ? 0.56 : isBoss ? 0.96 : 0.76, 0);

    const head = this.track(
      MeshBuilder.CreateSphere(
        `${prefix}_head`,
        {
          diameterX: isSkeleton ? 0.3 : isBoss ? 0.52 : 0.38,
          diameterY: isSkeleton ? 0.34 : isBoss ? 0.56 : 0.42,
          diameterZ: isSkeleton ? 0.3 : isBoss ? 0.5 : 0.38,
          segments: 10,
        },
        scene,
      ),
      isSkeleton ? palette.boneMat : armorMat,
    );
    head.parent = headPivot;
    head.position.y = isBoss ? 0.26 : 0.18;

    for (const side of [-1, 1] as const) {
      const eye = this.track(
        MeshBuilder.CreateBox(
          `${prefix}_eye_${side < 0 ? "L" : "R"}`,
          { width: isBoss ? 0.11 : 0.065, height: isBoss ? 0.055 : 0.04, depth: 0.04 },
          scene,
        ),
        accentMat,
      );
      eye.parent = headPivot;
      eye.position = new Vector3(
        side * (isBoss ? 0.12 : 0.075),
        isBoss ? 0.28 : 0.19,
        isBoss ? 0.24 : 0.16,
      );
      if (!isSkeleton) {
        this.phaseAccentMeshes.push(eye);
      }
    }

    let floatingOrb: Mesh | undefined;
    if (isBoss) {
      // Horned Ancient Crown + Floating Phase Halo
      for (const side of [-1, 1] as const) {
        const horn = this.track(
          MeshBuilder.CreateCylinder(
            `${prefix}_horn_${side < 0 ? "L" : "R"}`,
            { height: 0.46, diameterTop: 0.03, diameterBottom: 0.12, tessellation: 6 },
            scene,
          ),
          trimMat,
        );
        horn.parent = headPivot;
        horn.position = new Vector3(side * 0.26, 0.56, -0.02);
        horn.rotation.z = side * -0.4;
      }

      floatingOrb = this.track(
        MeshBuilder.CreateTorus(
          `${prefix}_bossHalo`,
          { diameter: 0.95, thickness: 0.07, tessellation: 20 },
          scene,
        ),
        accentMat,
      );
      floatingOrb.parent = torsoPivot;
      floatingOrb.position = new Vector3(0, 1.05, -0.38);
      floatingOrb.rotation.x = Math.PI / 2;
      this.phaseAccentMeshes.push(floatingOrb);
    }

    // Arms & Weapons
    const leftArmPivot = new TransformNode(`${prefix}_armL`, scene);
    leftArmPivot.parent = torsoPivot;
    leftArmPivot.position = new Vector3(
      -(isSkeleton ? 0.28 : isBoss ? 0.68 : 0.48),
      isSkeleton ? 0.42 : isBoss ? 0.72 : 0.56,
      0,
    );
    const armL = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_armMeshL`,
        {
          height: isSkeleton ? 0.56 : isBoss ? 0.95 : 0.72,
          diameterTop: isSkeleton ? 0.09 : isBoss ? 0.26 : 0.18,
          diameterBottom: isSkeleton ? 0.07 : isBoss ? 0.22 : 0.15,
          tessellation: 8,
        },
        scene,
      ),
      primaryMat,
    );
    armL.parent = leftArmPivot;
    armL.position.y = -(isSkeleton ? 0.28 : isBoss ? 0.48 : 0.36);

    if (isSkeleton) {
      // Round Iron Shield on Left Arm
      const shield = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_shield`,
          { height: 0.06, diameter: 0.52, tessellation: 12 },
          scene,
        ),
        armorMat,
      );
      shield.parent = leftArmPivot;
      shield.position = new Vector3(-0.08, -0.44, 0.16);
      shield.rotation.x = Math.PI / 2;
    }

    const rightArmPivot = new TransformNode(`${prefix}_armR`, scene);
    rightArmPivot.parent = torsoPivot;
    rightArmPivot.position = new Vector3(
      isSkeleton ? 0.28 : isBoss ? 0.68 : 0.48,
      isSkeleton ? 0.42 : isBoss ? 0.72 : 0.56,
      0,
    );
    const armR = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_armMeshR`,
        {
          height: isSkeleton ? 0.56 : isBoss ? 0.95 : 0.72,
          diameterTop: isSkeleton ? 0.09 : isBoss ? 0.26 : 0.18,
          diameterBottom: isSkeleton ? 0.07 : isBoss ? 0.22 : 0.15,
          tessellation: 8,
        },
        scene,
      ),
      primaryMat,
    );
    armR.parent = rightArmPivot;
    armR.position.y = -(isSkeleton ? 0.28 : isBoss ? 0.48 : 0.36);

    // Weapon in Right Hand (+Z forward)
    const bladeLength = isSkeleton ? 0.78 : isBoss ? 1.85 : 1.18;
    const blade = this.track(
      MeshBuilder.CreateBox(
        `${prefix}_weaponBlade`,
        {
          width: isSkeleton ? 0.07 : isBoss ? 0.22 : 0.12,
          height: bladeLength,
          depth: isSkeleton ? 0.03 : isBoss ? 0.08 : 0.05,
        },
        scene,
      ),
      isBoss ? accentMat : trimMat,
    );
    blade.parent = rightArmPivot;
    blade.position = new Vector3(
      0,
      -(isSkeleton ? 0.56 : isBoss ? 0.92 : 0.72),
      bladeLength * 0.48,
    );
    blade.rotation.x = Math.PI * 0.48;
    if (isBoss) {
      this.phaseAccentMeshes.push(blade);
    }

    // Legs
    const legH = isSkeleton ? 0.86 : isBoss ? 1.12 : 0.96;
    const legOffset = isSkeleton ? 0.13 : isBoss ? 0.26 : 0.19;
    const createLeg = (label: "L" | "R", side: -1 | 1): TransformNode => {
      const pivot = new TransformNode(`${prefix}_legPivot_${label}`, scene);
      pivot.parent = pelvisPivot;
      pivot.position = new Vector3(side * legOffset, -0.04, 0);
      const legMesh = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_leg_${label}`,
          {
            height: legH,
            diameterTop: isSkeleton ? 0.11 : isBoss ? 0.3 : 0.21,
            diameterBottom: isSkeleton ? 0.08 : isBoss ? 0.24 : 0.17,
            tessellation: 8,
          },
          scene,
        ),
        primaryMat,
      );
      legMesh.parent = pivot;
      legMesh.position.y = -legH * 0.5;
      return pivot;
    };

    const leftLegPivot = createLeg("L", -1);
    const rightLegPivot = createLeg("R", 1);

    this.rig = {
      pelvisPivot,
      torsoPivot,
      headPivot,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      basePelvisY,
      floatingOrb,
    };
  }

  public setPhaseTint(phase: 1 | 2 | 3): void {
    if (this.currentPhase === phase) {
      return;
    }
    this.currentPhase = phase;
    const targetMat =
      phase === 1
        ? this.palette.runePhase1Mat
        : phase === 2
          ? this.palette.runePhase2Mat
          : this.palette.runePhase3Mat;
    for (const mesh of this.phaseAccentMeshes) {
      this.originalMaterials.set(mesh, targetMat);
      if (!this.isFlashing) {
        mesh.material = targetMat;
      }
    }
  }

  public updateAnimation(
    state: EnemyAIState,
    dt: number,
    elapsedSeconds: number,
    moveSpeed: number,
    stateTimer: number,
  ): void {
    let pelvisY = this.rig.basePelvisY;
    let pelvisPitch = 0;
    let pelvisRoll = 0;
    let torsoPitch = 0;
    let leftArmX = -0.15;
    let rightArmX = -0.25;
    let leftLegX = 0;
    let rightLegX = 0;

    if (state === "DEAD") {
      pelvisY = 0.26;
      pelvisPitch = -Math.PI / 2.15;
      pelvisRoll = 0.25;
      leftArmX = -1.2;
      rightArmX = -1.0;
    } else if (state === "HURT") {
      const recoil = Math.sin(Math.min(1, stateTimer / 0.3) * Math.PI);
      torsoPitch = -recoil * 0.35;
      leftArmX = -0.6 * recoil;
      rightArmX = -0.4 * recoil;
    } else if (state === "ATTACK") {
      const swing = Math.sin(Math.min(1, stateTimer / 0.5) * Math.PI);
      torsoPitch = swing * 0.28;
      rightArmX = -1.75 + swing * 2.4;
      leftArmX = -0.35 - swing * 0.4;
    } else if (state === "CHASE") {
      this.stridePhase += dt * Math.max(6, moveSpeed * 2.4);
      const s = Math.sin(this.stridePhase);
      pelvisY = this.rig.basePelvisY + Math.abs(Math.cos(this.stridePhase)) * 0.06;
      torsoPitch = 0.12;
      leftLegX = s * 0.65;
      rightLegX = -s * 0.65;
      leftArmX = -s * 0.55;
      rightArmX = -0.45 + s * 0.45;
    } else if (state === "PATROL" || state === "RETURN") {
      this.stridePhase += dt * Math.max(4.5, moveSpeed * 2.1);
      const s = Math.sin(this.stridePhase);
      pelvisY = this.rig.basePelvisY + Math.abs(Math.cos(this.stridePhase)) * 0.03;
      leftLegX = s * 0.42;
      rightLegX = -s * 0.42;
      leftArmX = -s * 0.32;
      rightArmX = -0.25 + s * 0.32;
    } else {
      // IDLE / Telegraph windup
      const breathe = Math.sin(elapsedSeconds * (this.variant === "ancient_ruin_guardian_boss" ? 2.8 : 2.1));
      pelvisY = this.rig.basePelvisY + breathe * 0.025;
      rightArmX = -0.28 + breathe * 0.08;
      leftArmX = -0.18 - breathe * 0.06;
    }

    const blend = state === "DEAD" ? 8 : 14;
    this.rig.pelvisPivot.position.y = damp(this.rig.pelvisPivot.position.y, pelvisY, blend, dt);
    this.rig.pelvisPivot.rotation.x = damp(this.rig.pelvisPivot.rotation.x, pelvisPitch, blend, dt);
    this.rig.pelvisPivot.rotation.z = damp(this.rig.pelvisPivot.rotation.z, pelvisRoll, blend, dt);
    this.rig.torsoPivot.rotation.x = damp(this.rig.torsoPivot.rotation.x, torsoPitch, blend, dt);
    this.rig.leftArmPivot.rotation.x = damp(this.rig.leftArmPivot.rotation.x, leftArmX, blend, dt);
    this.rig.rightArmPivot.rotation.x = damp(this.rig.rightArmPivot.rotation.x, rightArmX, blend, dt);
    this.rig.leftLegPivot.rotation.x = damp(this.rig.leftLegPivot.rotation.x, leftLegX, blend, dt);
    this.rig.rightLegPivot.rotation.x = damp(this.rig.rightLegPivot.rotation.x, rightLegX, blend, dt);

    if (this.rig.floatingOrb && state !== "DEAD") {
      this.rig.floatingOrb.rotation.z = elapsedSeconds * (0.9 + this.currentPhase * 0.55);
      this.rig.floatingOrb.position.y = 1.05 + Math.sin(elapsedSeconds * 3.0) * 0.08;
    }
  }

  public setHitFlash(active: boolean): void {
    if (this.isFlashing === active) {
      return;
    }
    this.isFlashing = active;
    for (const mesh of this.meshes) {
      mesh.material = active
        ? this.palette.hitFlashMat
        : (this.originalMaterials.get(mesh) ?? this.palette.stoneDarkMat);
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
    this.phaseAccentMeshes.length = 0;
    this.originalMaterials.clear();
    this.visualRoot.dispose();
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
  switch (config.visual.preset) {
    case "dungeon_wolf":
      return new ProceduralForestWolfModel(scene, config, parent, palette, true);
    case "skeleton_guard":
      return new ProceduralBipedalDungeonEnemyModel(scene, config, parent, palette, "skeleton_guard");
    case "ancient_guardian_elite":
      return new ProceduralBipedalDungeonEnemyModel(
        scene,
        config,
        parent,
        palette,
        "ancient_guardian_elite",
      );
    case "ancient_ruin_guardian_boss":
      return new ProceduralBipedalDungeonEnemyModel(
        scene,
        config,
        parent,
        palette,
        "ancient_ruin_guardian_boss",
      );
    case "forest_wolf":
    default:
      return new ProceduralForestWolfModel(scene, config, parent, palette, false);
  }
}
