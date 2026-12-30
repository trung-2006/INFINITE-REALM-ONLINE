import {
  AbstractMesh,
  AnimationGroup,
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { DEFAULT_CHARACTER_CONFIG, type CharacterConfig } from "./CharacterConfig";

/**
 * Articulated rig joints used by the procedural animator.
 * Kept optional on ICharacterModel so a GLB/GLTF model using AnimationGroups
 * can swap in seamlessly without changing CharacterController.
 */
export interface ProceduralCharacterRig {
  readonly pelvisPivot: TransformNode;
  readonly torsoPivot: TransformNode;
  readonly headPivot: TransformNode;
  readonly capePivot: TransformNode;
  readonly leftArmPivot: TransformNode;
  readonly leftForearmPivot: TransformNode;
  readonly rightArmPivot: TransformNode;
  readonly rightForearmPivot: TransformNode;
  readonly leftLegPivot: TransformNode;
  readonly leftShinPivot: TransformNode;
  readonly rightLegPivot: TransformNode;
  readonly rightShinPivot: TransformNode;
  readonly basePelvisY: number;
}

export interface EquipmentAttachmentPoints {
  readonly weaponSocket: TransformNode;
  readonly helmetSocket: TransformNode;
  readonly chestSocket: TransformNode;
  readonly leftGloveSocket: TransformNode;
  readonly rightGloveSocket: TransformNode;
  readonly leftBootSocket: TransformNode;
  readonly rightBootSocket: TransformNode;
  readonly accessorySocket: TransformNode;
}

/**
 * Abstraction layer between the Character Controller and the underlying 3D visual model.
 * Future GLB/GLTF models only need to implement this interface (and expose attachment sockets).
 */
export interface ICharacterModel {
  readonly modelType: "procedural" | "gltf";
  readonly visualRoot: TransformNode;
  readonly rig?: ProceduralCharacterRig;
  readonly attachmentPoints?: EquipmentAttachmentPoints;
  readonly animationGroups?: Map<string, AnimationGroup>;
  getShadowCasterMeshes(): AbstractMesh[];
  dispose(): void;
}

/**
 * Stylized Anime Fantasy Adventurer prototype built with lightweight procedural meshes.
 * Note: This is a gameplay prototype model (not a final production anime mesh/rig).
 */
export class ProceduralAnimeCharacterModel implements ICharacterModel {
  public readonly modelType = "procedural" as const;
  public readonly visualRoot: TransformNode;
  public readonly rig: ProceduralCharacterRig;
  public readonly attachmentPoints: EquipmentAttachmentPoints;
  private readonly meshes: Mesh[] = [];
  private readonly materials: StandardMaterial[] = [];

  constructor(scene: Scene, parent: TransformNode) {
    this.visualRoot = new TransformNode("playerVisualRoot", scene);
    this.visualRoot.parent = parent;

    const skinMat = this.createMat(scene, "charSkinMat", new Color3(0.98, 0.85, 0.77));
    const hairMat = this.createMat(
      scene,
      "charHairMat",
      new Color3(0.76, 0.86, 0.98),
      new Color3(0.1, 0.16, 0.28),
    );
    const eyeMat = this.createMat(
      scene,
      "charEyeMat",
      new Color3(0.12, 0.36, 0.82),
      new Color3(0.06, 0.22, 0.55),
    );
    const tunicMat = this.createMat(scene, "charTunicMat", new Color3(0.16, 0.24, 0.48));
    const trimMat = this.createMat(
      scene,
      "charTrimMat",
      new Color3(0.92, 0.76, 0.34),
      new Color3(0.18, 0.13, 0.03),
    );
    const armorMat = this.createMat(scene, "charArmorMat", new Color3(0.84, 0.88, 0.95));
    const capeMat = this.createMat(
      scene,
      "charCapeMat",
      new Color3(0.56, 0.16, 0.32),
      new Color3(0.12, 0.03, 0.08),
    );
    const pantsMat = this.createMat(scene, "charPantsMat", new Color3(0.14, 0.16, 0.24));
    const bootMat = this.createMat(scene, "charBootMat", new Color3(0.24, 0.18, 0.16));

    const basePelvisY = 0.88;

    const pelvisPivot = new TransformNode("pelvisPivot", scene);
    pelvisPivot.parent = this.visualRoot;
    pelvisPivot.position.y = basePelvisY;

    // Pelvis / Belt
    const waist = this.trackMesh(
      MeshBuilder.CreateCylinder(
        "charWaist",
        { height: 0.16, diameterTop: 0.34, diameterBottom: 0.36, tessellation: 14 },
        scene,
      ),
    );
    waist.parent = pelvisPivot;
    waist.position.y = 0.04;
    waist.material = trimMat;

    // Torso
    const torsoPivot = new TransformNode("torsoPivot", scene);
    torsoPivot.parent = pelvisPivot;
    torsoPivot.position.y = 0.1;

    const chest = this.trackMesh(
      MeshBuilder.CreateCylinder(
        "charChest",
        { height: 0.44, diameterTop: 0.42, diameterBottom: 0.32, tessellation: 14 },
        scene,
      ),
    );
    chest.parent = torsoPivot;
    chest.position.y = 0.22;
    chest.scaling = new Vector3(1.05, 1, 0.72);
    chest.material = tunicMat;

    const chestEmblem = this.trackMesh(
      MeshBuilder.CreateBox("charEmblem", { width: 0.12, height: 0.14, depth: 0.04 }, scene),
    );
    chestEmblem.parent = torsoPivot;
    chestEmblem.position = new Vector3(0, 0.28, 0.15);
    chestEmblem.rotation.z = Math.PI / 4;
    chestEmblem.material = trimMat;

    // Shoulder pauldrons
    for (const side of [-1, 1] as const) {
      const pauldron = this.trackMesh(
        MeshBuilder.CreateSphere(
          side < 0 ? "charPauldronL" : "charPauldronR",
          { diameterX: 0.2, diameterY: 0.13, diameterZ: 0.2, segments: 10 },
          scene,
        ),
      );
      pauldron.parent = torsoPivot;
      pauldron.position = new Vector3(side * 0.24, 0.41, 0);
      pauldron.material = armorMat;
    }

    // Flowing Anime Adventurer Cape (attached to upper back, facing -Z)
    const capePivot = new TransformNode("capePivot", scene);
    capePivot.parent = torsoPivot;
    capePivot.position = new Vector3(0, 0.41, -0.14);

    const cape = this.trackMesh(
      MeshBuilder.CreateBox("charCape", { width: 0.44, height: 0.78, depth: 0.035 }, scene),
    );
    cape.parent = capePivot;
    cape.position = new Vector3(0, -0.39, -0.02);
    cape.material = capeMat;

    // Neck & Head
    const headPivot = new TransformNode("headPivot", scene);
    headPivot.parent = torsoPivot;
    headPivot.position = new Vector3(0, 0.47, 0);

    const neck = this.trackMesh(
      MeshBuilder.CreateCylinder("charNeck", { height: 0.1, diameter: 0.13, tessellation: 10 }, scene),
    );
    neck.parent = headPivot;
    neck.position.y = 0.04;
    neck.material = skinMat;

    const head = this.trackMesh(
      MeshBuilder.CreateSphere(
        "charHead",
        { diameterX: 0.34, diameterY: 0.36, diameterZ: 0.34, segments: 14 },
        scene,
      ),
    );
    head.parent = headPivot;
    head.position.y = 0.22;
    head.material = skinMat;

    // Anime eyes on +Z (front face) so facing direction is unmistakable
    for (const side of [-1, 1] as const) {
      const eye = this.trackMesh(
        MeshBuilder.CreateSphere(
          side < 0 ? "charEyeL" : "charEyeR",
          { diameterX: 0.065, diameterY: 0.08, diameterZ: 0.03, segments: 8 },
          scene,
        ),
      );
      eye.parent = headPivot;
      eye.position = new Vector3(side * 0.072, 0.21, 0.158);
      eye.material = eyeMat;
    }

    // Stylized anime hair crown + bangs + back ponytail
    const hairCrown = this.trackMesh(
      MeshBuilder.CreateSphere(
        "charHairCrown",
        { diameterX: 0.38, diameterY: 0.34, diameterZ: 0.38, segments: 12 },
        scene,
      ),
    );
    hairCrown.parent = headPivot;
    hairCrown.position = new Vector3(0, 0.27, -0.02);
    hairCrown.material = hairMat;

    const hairBangs = this.trackMesh(
      MeshBuilder.CreateBox("charHairBangs", { width: 0.28, height: 0.09, depth: 0.09 }, scene),
    );
    hairBangs.parent = headPivot;
    hairBangs.position = new Vector3(0, 0.3, 0.1);
    hairBangs.rotation.x = 0.18;
    hairBangs.material = hairMat;

    const ponytail = this.trackMesh(
      MeshBuilder.CreateCylinder(
        "charPonytail",
        { height: 0.34, diameterTop: 0.11, diameterBottom: 0.025, tessellation: 10 },
        scene,
      ),
    );
    ponytail.parent = headPivot;
    ponytail.position = new Vector3(0, 0.12, -0.2);
    ponytail.rotation.x = 0.42;
    ponytail.material = hairMat;

    // Arms (Left & Right)
    const { armPivot: leftArmPivot, forearmPivot: leftForearmPivot } = this.createArm(
      scene,
      torsoPivot,
      -1,
      tunicMat,
      skinMat,
      armorMat,
    );
    const { armPivot: rightArmPivot, forearmPivot: rightForearmPivot } = this.createArm(
      scene,
      torsoPivot,
      1,
      tunicMat,
      skinMat,
      armorMat,
    );

    // Legs (Left & Right)
    const { legPivot: leftLegPivot, shinPivot: leftShinPivot } = this.createLeg(
      scene,
      pelvisPivot,
      -1,
      pantsMat,
      bootMat,
      trimMat,
    );
    const { legPivot: rightLegPivot, shinPivot: rightShinPivot } = this.createLeg(
      scene,
      pelvisPivot,
      1,
      pantsMat,
      bootMat,
      trimMat,
    );

    this.rig = {
      pelvisPivot,
      torsoPivot,
      headPivot,
      capePivot,
      leftArmPivot,
      leftForearmPivot,
      rightArmPivot,
      rightForearmPivot,
      leftLegPivot,
      leftShinPivot,
      rightLegPivot,
      rightShinPivot,
      basePelvisY,
    };

    // Dedicated Equipment attachment sockets (prepared for procedural gear & future GLB/GLTF swaps)
    const weaponSocket = new TransformNode("equipSocket_WEAPON", scene);
    weaponSocket.parent = rightForearmPivot;
    weaponSocket.position = new Vector3(0, -0.26, 0.04);

    const helmetSocket = new TransformNode("equipSocket_HELMET", scene);
    helmetSocket.parent = headPivot;
    helmetSocket.position = new Vector3(0, 0.28, 0);

    const chestSocket = new TransformNode("equipSocket_CHEST", scene);
    chestSocket.parent = torsoPivot;
    chestSocket.position = new Vector3(0, 0.24, 0);

    const leftGloveSocket = new TransformNode("equipSocket_GLOVES_L", scene);
    leftGloveSocket.parent = leftForearmPivot;
    leftGloveSocket.position = new Vector3(0, -0.15, 0);

    const rightGloveSocket = new TransformNode("equipSocket_GLOVES_R", scene);
    rightGloveSocket.parent = rightForearmPivot;
    rightGloveSocket.position = new Vector3(0, -0.15, 0);

    const leftBootSocket = new TransformNode("equipSocket_BOOTS_L", scene);
    leftBootSocket.parent = leftShinPivot;
    leftBootSocket.position = new Vector3(0, -0.22, 0);

    const rightBootSocket = new TransformNode("equipSocket_BOOTS_R", scene);
    rightBootSocket.parent = rightShinPivot;
    rightBootSocket.position = new Vector3(0, -0.22, 0);

    const accessorySocket = new TransformNode("equipSocket_ACCESSORY", scene);
    accessorySocket.parent = torsoPivot;
    accessorySocket.position = new Vector3(0, 0.41, 0.145);

    this.attachmentPoints = {
      weaponSocket,
      helmetSocket,
      chestSocket,
      leftGloveSocket,
      rightGloveSocket,
      leftBootSocket,
      rightBootSocket,
      accessorySocket,
    };
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.meshes;
  }

  public dispose(): void {
    for (const mesh of this.meshes) {
      mesh.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.visualRoot.dispose();
  }

  private createArm(
    scene: Scene,
    torsoPivot: TransformNode,
    side: -1 | 1,
    sleeveMat: StandardMaterial,
    skinMat: StandardMaterial,
    gauntletMat: StandardMaterial,
  ): { armPivot: TransformNode; forearmPivot: TransformNode } {
    const suffix = side < 0 ? "L" : "R";

    const armPivot = new TransformNode(`armPivot${suffix}`, scene);
    armPivot.parent = torsoPivot;
    armPivot.position = new Vector3(side * 0.26, 0.39, 0);

    const upperArm = this.trackMesh(
      MeshBuilder.CreateCylinder(
        `charUpperArm${suffix}`,
        { height: 0.27, diameterTop: 0.11, diameterBottom: 0.095, tessellation: 10 },
        scene,
      ),
    );
    upperArm.parent = armPivot;
    upperArm.position.y = -0.135;
    upperArm.material = sleeveMat;

    const forearmPivot = new TransformNode(`forearmPivot${suffix}`, scene);
    forearmPivot.parent = armPivot;
    forearmPivot.position.y = -0.27;

    const forearm = this.trackMesh(
      MeshBuilder.CreateCylinder(
        `charForearm${suffix}`,
        { height: 0.25, diameterTop: 0.09, diameterBottom: 0.08, tessellation: 10 },
        scene,
      ),
    );
    forearm.parent = forearmPivot;
    forearm.position.y = -0.125;
    forearm.material = gauntletMat;

    const hand = this.trackMesh(
      MeshBuilder.CreateSphere(`charHand${suffix}`, { diameter: 0.095, segments: 8 }, scene),
    );
    hand.parent = forearmPivot;
    hand.position.y = -0.26;
    hand.material = skinMat;

    return { armPivot, forearmPivot };
  }

  private createLeg(
    scene: Scene,
    pelvisPivot: TransformNode,
    side: -1 | 1,
    pantsMat: StandardMaterial,
    bootMat: StandardMaterial,
    trimMat: StandardMaterial,
  ): { legPivot: TransformNode; shinPivot: TransformNode } {
    const suffix = side < 0 ? "L" : "R";

    const legPivot = new TransformNode(`legPivot${suffix}`, scene);
    legPivot.parent = pelvisPivot;
    legPivot.position = new Vector3(side * 0.115, -0.02, 0);

    const thigh = this.trackMesh(
      MeshBuilder.CreateCylinder(
        `charThigh${suffix}`,
        { height: 0.42, diameterTop: 0.155, diameterBottom: 0.125, tessellation: 10 },
        scene,
      ),
    );
    thigh.parent = legPivot;
    thigh.position.y = -0.21;
    thigh.material = pantsMat;

    const shinPivot = new TransformNode(`shinPivot${suffix}`, scene);
    shinPivot.parent = legPivot;
    shinPivot.position.y = -0.42;

    const shin = this.trackMesh(
      MeshBuilder.CreateCylinder(
        `charShin${suffix}`,
        { height: 0.36, diameterTop: 0.12, diameterBottom: 0.1, tessellation: 10 },
        scene,
      ),
    );
    shin.parent = shinPivot;
    shin.position.y = -0.18;
    shin.material = bootMat;

    const bootCuff = this.trackMesh(
      MeshBuilder.CreateCylinder(
        `charBootCuff${suffix}`,
        { height: 0.05, diameter: 0.132, tessellation: 10 },
        scene,
      ),
    );
    bootCuff.parent = shinPivot;
    bootCuff.position.y = -0.05;
    bootCuff.material = trimMat;

    const foot = this.trackMesh(
      MeshBuilder.CreateBox(`charFoot${suffix}`, { width: 0.12, height: 0.09, depth: 0.22 }, scene),
    );
    foot.parent = shinPivot;
    foot.position = new Vector3(0, -0.395, 0.045);
    foot.material = bootMat;

    return { legPivot, shinPivot };
  }

  private trackMesh(mesh: Mesh): Mesh {
    mesh.isPickable = false;
    this.meshes.push(mesh);
    return mesh;
  }

  private createMat(
    scene: Scene,
    name: string,
    diffuse: Color3,
    emissive?: Color3,
  ): StandardMaterial {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = diffuse;
    mat.specularColor = new Color3(0.18, 0.18, 0.22);
    if (emissive) {
      mat.emissiveColor = emissive;
    }
    this.materials.push(mat);
    return mat;
  }
}

/**
 * PlayerCharacter owns the world TransformNode and the swappable visual model.
 * Separated cleanly from CharacterController and CharacterAnimator.
 */
export class PlayerCharacter {
  public readonly rootNode: TransformNode;
  public readonly config: CharacterConfig;
  private model: ICharacterModel;
  private shadowGenerator?: ShadowGenerator;

  constructor(
    scene: Scene,
    config: CharacterConfig = DEFAULT_CHARACTER_CONFIG,
    shadowGenerator?: ShadowGenerator,
  ) {
    this.config = config;
    this.shadowGenerator = shadowGenerator;

    this.rootNode = new TransformNode("playerCharacterRoot", scene);
    this.rootNode.position = new Vector3(
      config.spawnPosition.x,
      config.spawnPosition.y,
      config.spawnPosition.z,
    );

    // Default procedural prototype model; ready to swap with GLB/GLTF via attachModel()
    this.model = new ProceduralAnimeCharacterModel(scene, this.rootNode);
    this.registerShadowCasters();
  }

  public getModel(): ICharacterModel {
    return this.model;
  }

  public getPosition(): Vector3 {
    return this.rootNode.position;
  }

  public setPosition(x: number, y: number, z: number): void {
    this.rootNode.position.set(x, y, z);
  }

  public getRotationY(): number {
    return this.model.visualRoot.rotation.y;
  }

  public setRotationY(yaw: number): void {
    this.model.visualRoot.rotation.y = yaw;
  }

  /**
   * Swap visual model at runtime (e.g. when loading a GLB/GLTF character asset in future tasks).
   */
  public attachModel(nextModel: ICharacterModel): void {
    const currentYaw = this.getRotationY();
    this.unregisterShadowCasters();
    this.model.dispose();
    this.model = nextModel;
    this.model.visualRoot.parent = this.rootNode;
    this.model.visualRoot.rotation.y = currentYaw;
    this.registerShadowCasters();
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.unregisterShadowCasters();
    this.shadowGenerator = shadowGenerator;
    this.registerShadowCasters();
  }

  public dispose(): void {
    this.unregisterShadowCasters();
    this.model.dispose();
    this.rootNode.dispose();
  }

  private unregisterShadowCasters(): void {
    if (!this.shadowGenerator) {
      return;
    }
    for (const mesh of this.model.getShadowCasterMeshes()) {
      this.shadowGenerator.removeShadowCaster(mesh);
    }
  }

  private registerShadowCasters(): void {
    if (!this.shadowGenerator) {
      return;
    }
    for (const mesh of this.model.getShadowCasterMeshes()) {
      this.shadowGenerator.addShadowCaster(mesh);
    }
  }
}
