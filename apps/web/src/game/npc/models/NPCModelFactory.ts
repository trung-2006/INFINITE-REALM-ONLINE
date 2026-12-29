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
import type { INPCModel, NPCConfig, NPCInteractionState } from "../types/NPC.types";

/**
 * Shared material palette across NPCs to avoid duplicate StandardMaterial allocations.
 * Disposed cleanly when NPCManager disposes.
 */
export interface NPCMaterialPalette {
  readonly skinMat: StandardMaterial;
  readonly eyeDarkMat: StandardMaterial;
  readonly bootDarkMat: StandardMaterial;
  readonly leatherMat: StandardMaterial;
  readonly woodMat: StandardMaterial;
  readonly steelMat: StandardMaterial;
  readonly goldMat: StandardMaterial;
  readonly ivoryMat: StandardMaterial;

  // Aether Guide palette
  readonly guideHairMat: StandardMaterial;
  readonly guideRobeMat: StandardMaterial;
  readonly guideCrystalMat: StandardMaterial;

  // Blacksmith palette
  readonly smithHairMat: StandardMaterial;
  readonly smithTunicMat: StandardMaterial;
  readonly smithBandanaMat: StandardMaterial;
  readonly smithEmberMat: StandardMaterial;

  // Scholar palette
  readonly scholarHairMat: StandardMaterial;
  readonly scholarRobeMat: StandardMaterial;
  readonly scholarCloakMat: StandardMaterial;
  readonly scholarRuneMat: StandardMaterial;

  dispose(): void;
}

function makeMat(
  scene: Scene,
  name: string,
  diffuse: Color3,
  emissive?: Color3,
  specular: Color3 = new Color3(0.16, 0.16, 0.2),
): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = diffuse;
  mat.specularColor = specular;
  if (emissive) {
    mat.emissiveColor = emissive;
  }
  return mat;
}

export function createNPCMaterialPalette(scene: Scene): NPCMaterialPalette {
  const materials: StandardMaterial[] = [];
  const register = (mat: StandardMaterial): StandardMaterial => {
    materials.push(mat);
    return mat;
  };

  const skinMat = register(makeMat(scene, "npcSkinMat", new Color3(0.97, 0.84, 0.75)));
  const eyeDarkMat = register(
    makeMat(scene, "npcEyeDarkMat", new Color3(0.12, 0.2, 0.42), new Color3(0.04, 0.1, 0.24)),
  );
  const bootDarkMat = register(makeMat(scene, "npcBootDarkMat", new Color3(0.2, 0.15, 0.13)));
  const leatherMat = register(makeMat(scene, "npcLeatherMat", new Color3(0.32, 0.2, 0.14)));
  const woodMat = register(makeMat(scene, "npcWoodMat", new Color3(0.42, 0.27, 0.16)));
  const steelMat = register(
    makeMat(scene, "npcSteelMat", new Color3(0.68, 0.73, 0.8), new Color3(0.04, 0.05, 0.08)),
  );
  const goldMat = register(
    makeMat(scene, "npcGoldMat", new Color3(0.94, 0.78, 0.34), new Color3(0.2, 0.14, 0.03)),
  );
  const ivoryMat = register(makeMat(scene, "npcIvoryMat", new Color3(0.93, 0.94, 0.98)));

  // Aether Guide (celestial cyan + ivory + gold)
  const guideHairMat = register(
    makeMat(scene, "npcGuideHairMat", new Color3(0.62, 0.88, 0.98), new Color3(0.08, 0.2, 0.3)),
  );
  const guideRobeMat = register(makeMat(scene, "npcGuideRobeMat", new Color3(0.16, 0.46, 0.78)));
  const guideCrystalMat = register(
    makeMat(scene, "npcGuideCrystalMat", new Color3(0.45, 0.92, 1.0), new Color3(0.35, 0.78, 0.98)),
  );

  // Blacksmith (warm crimson-brown + heavy leather + ember accent)
  const smithHairMat = register(makeMat(scene, "npcSmithHairMat", new Color3(0.34, 0.16, 0.12)));
  const smithTunicMat = register(makeMat(scene, "npcSmithTunicMat", new Color3(0.58, 0.2, 0.16)));
  const smithBandanaMat = register(
    makeMat(scene, "npcSmithBandanaMat", new Color3(0.76, 0.24, 0.14), new Color3(0.14, 0.04, 0.02)),
  );
  const smithEmberMat = register(
    makeMat(scene, "npcSmithEmberMat", new Color3(1.0, 0.62, 0.2), new Color3(0.65, 0.32, 0.05)),
  );

  // Scholar (royal indigo + violet cloak + arcane lavender)
  const scholarHairMat = register(
    makeMat(scene, "npcScholarHairMat", new Color3(0.76, 0.72, 0.92), new Color3(0.1, 0.08, 0.2)),
  );
  const scholarRobeMat = register(makeMat(scene, "npcScholarRobeMat", new Color3(0.24, 0.18, 0.48)));
  const scholarCloakMat = register(
    makeMat(scene, "npcScholarCloakMat", new Color3(0.42, 0.22, 0.66), new Color3(0.08, 0.04, 0.16)),
  );
  const scholarRuneMat = register(
    makeMat(scene, "npcScholarRuneMat", new Color3(0.8, 0.56, 1.0), new Color3(0.46, 0.24, 0.85)),
  );

  return {
    skinMat,
    eyeDarkMat,
    bootDarkMat,
    leatherMat,
    woodMat,
    steelMat,
    goldMat,
    ivoryMat,
    guideHairMat,
    guideRobeMat,
    guideCrystalMat,
    smithHairMat,
    smithTunicMat,
    smithBandanaMat,
    smithEmberMat,
    scholarHairMat,
    scholarRobeMat,
    scholarCloakMat,
    scholarRuneMat,
    dispose: () => {
      for (const mat of materials) {
        mat.dispose();
      }
    },
  };
}

interface ProceduralNPCRig {
  readonly bodyPivot: TransformNode;
  readonly headPivot: TransformNode;
  readonly leftArmPivot: TransformNode;
  readonly rightArmPivot: TransformNode;
  readonly propPivot: TransformNode;
  readonly indicatorPivot: TransformNode;
  readonly baseBodyY: number;
  readonly basePropY: number;
  readonly baseIndicatorY: number;
}

class ProceduralAnimeNPCModel implements INPCModel {
  public readonly modelType = "procedural" as const;
  public readonly visualRoot: TransformNode;
  private readonly meshes: Mesh[] = [];
  private readonly rig: ProceduralNPCRig;
  private readonly phaseOffset: number;
  private readonly preset: NPCConfig["visual"]["preset"];

  constructor(
    scene: Scene,
    config: NPCConfig,
    parent: TransformNode,
    palette: NPCMaterialPalette,
  ) {
    this.preset = config.visual.preset;
    this.phaseOffset =
      config.visual.preset === "aeliana_guide" ? 0 : config.visual.preset === "blacksmith" ? 2.1 : 4.2;

    const prefix = `npc_${config.id}`;
    this.visualRoot = new TransformNode(`${prefix}_visualRoot`, scene);
    this.visualRoot.parent = parent;
    this.visualRoot.rotation.y = config.rotationY;

    const isBlacksmith = config.visual.preset === "blacksmith";
    const isScholar = config.visual.preset === "scholar";
    const scaleX = isBlacksmith ? 1.14 : isScholar ? 0.96 : 0.98;
    const baseBodyY = isBlacksmith ? 0.9 : 0.88;

    const primaryMat = isBlacksmith
      ? palette.smithTunicMat
      : isScholar
        ? palette.scholarRobeMat
        : palette.guideRobeMat;
    const accentMat = isBlacksmith
      ? palette.smithEmberMat
      : isScholar
        ? palette.scholarRuneMat
        : palette.guideCrystalMat;
    const hairMat = isBlacksmith
      ? palette.smithHairMat
      : isScholar
        ? palette.scholarHairMat
        : palette.guideHairMat;
    const lowerMat = isBlacksmith
      ? palette.leatherMat
      : isScholar
        ? palette.scholarRobeMat
        : palette.ivoryMat;

    const bodyPivot = new TransformNode(`${prefix}_bodyPivot`, scene);
    bodyPivot.parent = this.visualRoot;
    bodyPivot.position.y = baseBodyY;

    // Legs & Boots (rooted under visualRoot so feet stay planted while upper body breathes)
    for (const side of [-1, 1] as const) {
      const s = side < 0 ? "L" : "R";
      const legX = side * (isBlacksmith ? 0.135 : 0.115);

      const thigh = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_thigh_${s}`,
          { height: 0.44, diameterTop: 0.16 * scaleX, diameterBottom: 0.13 * scaleX, tessellation: 10 },
          scene,
        ),
      );
      thigh.parent = this.visualRoot;
      thigh.position = new Vector3(legX, 0.66, 0);
      thigh.material = lowerMat;

      const boot = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_boot_${s}`,
          { height: 0.42, diameterTop: 0.13 * scaleX, diameterBottom: 0.11 * scaleX, tessellation: 10 },
          scene,
        ),
      );
      boot.parent = this.visualRoot;
      boot.position = new Vector3(legX, 0.25, 0);
      boot.material = palette.bootDarkMat;

      const foot = this.track(
        MeshBuilder.CreateBox(
          `${prefix}_foot_${s}`,
          { width: 0.13 * scaleX, height: 0.09, depth: 0.22 },
          scene,
        ),
      );
      foot.parent = this.visualRoot;
      foot.position = new Vector3(legX, 0.045, 0.045);
      foot.material = palette.bootDarkMat;
    }

    // Robe skirt for Aeliana Guide & Scholar, or heavy blacksmith apron
    if (isScholar || config.visual.preset === "aeliana_guide") {
      const robeSkirt = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_robeSkirt`,
          {
            height: 0.66,
            diameterTop: 0.36,
            diameterBottom: isScholar ? 0.62 : 0.54,
            tessellation: 14,
          },
          scene,
        ),
      );
      robeSkirt.parent = bodyPivot;
      robeSkirt.position.y = -0.32;
      robeSkirt.material = isScholar ? palette.scholarRobeMat : palette.ivoryMat;

      const robeTrim = this.track(
        MeshBuilder.CreateTorus(
          `${prefix}_robeTrim`,
          { diameter: isScholar ? 0.6 : 0.52, thickness: 0.035, tessellation: 18 },
          scene,
        ),
      );
      robeTrim.parent = bodyPivot;
      robeTrim.position.y = -0.63;
      robeTrim.material = palette.goldMat;
    } else {
      const apron = this.track(
        MeshBuilder.CreateBox(
          `${prefix}_smithApron`,
          { width: 0.42, height: 0.64, depth: 0.08 },
          scene,
        ),
      );
      apron.parent = bodyPivot;
      apron.position = new Vector3(0, -0.1, 0.16);
      apron.material = palette.leatherMat;
    }

    // Waist belt
    const belt = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_belt`,
        { height: 0.13, diameterTop: 0.36 * scaleX, diameterBottom: 0.38 * scaleX, tessellation: 12 },
        scene,
      ),
    );
    belt.parent = bodyPivot;
    belt.position.y = 0.04;
    belt.material = isBlacksmith ? palette.steelMat : palette.goldMat;

    // Torso
    const chest = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_chest`,
        { height: 0.46, diameterTop: 0.44 * scaleX, diameterBottom: 0.34 * scaleX, tessellation: 12 },
        scene,
      ),
    );
    chest.parent = bodyPivot;
    chest.position.y = 0.31;
    chest.scaling = new Vector3(1.04, 1, 0.74);
    chest.material = primaryMat;

    // Role-specific shoulder/mantle details
    if (config.visual.preset === "aeliana_guide") {
      const mantle = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_guideMantle`,
          { height: 0.18, diameterTop: 0.34, diameterBottom: 0.56, tessellation: 12 },
          scene,
        ),
      );
      mantle.parent = bodyPivot;
      mantle.position.y = 0.47;
      mantle.material = palette.ivoryMat;

      const sash = this.track(
        MeshBuilder.CreateBox(`${prefix}_guideSash`, { width: 0.12, height: 0.42, depth: 0.05 }, scene),
      );
      sash.parent = bodyPivot;
      sash.position = new Vector3(0, 0.32, 0.17);
      sash.material = palette.goldMat;
    } else if (isBlacksmith) {
      const pauldron = this.track(
        MeshBuilder.CreateSphere(
          `${prefix}_smithPauldronL`,
          { diameterX: 0.28, diameterY: 0.18, diameterZ: 0.28, segments: 10 },
          scene,
        ),
      );
      pauldron.parent = bodyPivot;
      pauldron.position = new Vector3(-0.3, 0.5, 0);
      pauldron.material = palette.steelMat;
    } else {
      const cloak = this.track(
        MeshBuilder.CreateBox(`${prefix}_scholarCloak`, { width: 0.48, height: 0.86, depth: 0.04 }, scene),
      );
      cloak.parent = bodyPivot;
      cloak.position = new Vector3(0, 0.12, -0.17);
      cloak.material = palette.scholarCloakMat;
    }

    // Neck & Head
    const headPivot = new TransformNode(`${prefix}_headPivot`, scene);
    headPivot.parent = bodyPivot;
    headPivot.position = new Vector3(0, 0.56, 0);

    const neck = this.track(
      MeshBuilder.CreateCylinder(`${prefix}_neck`, { height: 0.1, diameter: 0.13, tessellation: 10 }, scene),
    );
    neck.parent = headPivot;
    neck.position.y = 0.04;
    neck.material = palette.skinMat;

    const head = this.track(
      MeshBuilder.CreateSphere(
        `${prefix}_head`,
        { diameterX: 0.34, diameterY: 0.36, diameterZ: 0.34, segments: 12 },
        scene,
      ),
    );
    head.parent = headPivot;
    head.position.y = 0.22;
    head.material = palette.skinMat;

    // Anime eyes on +Z
    for (const side of [-1, 1] as const) {
      const eye = this.track(
        MeshBuilder.CreateSphere(
          `${prefix}_eye_${side < 0 ? "L" : "R"}`,
          { diameterX: 0.062, diameterY: 0.075, diameterZ: 0.03, segments: 8 },
          scene,
        ),
      );
      eye.parent = headPivot;
      eye.position = new Vector3(side * 0.072, 0.21, 0.158);
      eye.material = palette.eyeDarkMat;
    }

    // Hair base + distinct hairstyle / headgear per role
    const hairCrown = this.track(
      MeshBuilder.CreateSphere(
        `${prefix}_hairCrown`,
        { diameterX: 0.38, diameterY: 0.34, diameterZ: 0.38, segments: 12 },
        scene,
      ),
    );
    hairCrown.parent = headPivot;
    hairCrown.position = new Vector3(0, 0.27, -0.02);
    hairCrown.material = hairMat;

    const bangs = this.track(
      MeshBuilder.CreateBox(`${prefix}_hairBangs`, { width: 0.28, height: 0.09, depth: 0.08 }, scene),
    );
    bangs.parent = headPivot;
    bangs.position = new Vector3(0, 0.3, 0.11);
    bangs.rotation.x = 0.18;
    bangs.material = hairMat;

    if (config.visual.preset === "aeliana_guide") {
      // Flowing long hair + celestial gold circlet
      const backHair = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_guideBackHair`,
          { height: 0.44, diameterTop: 0.26, diameterBottom: 0.14, tessellation: 10 },
          scene,
        ),
      );
      backHair.parent = headPivot;
      backHair.position = new Vector3(0, 0.05, -0.15);
      backHair.rotation.x = 0.14;
      backHair.material = hairMat;

      const circlet = this.track(
        MeshBuilder.CreateTorus(
          `${prefix}_guideCirclet`,
          { diameter: 0.39, thickness: 0.032, tessellation: 16 },
          scene,
        ),
      );
      circlet.parent = headPivot;
      circlet.position = new Vector3(0, 0.34, 0);
      circlet.material = palette.goldMat;
    } else if (isBlacksmith) {
      // Crimson smith headband + sturdy beard/jaw trim
      const bandana = this.track(
        MeshBuilder.CreateTorus(
          `${prefix}_smithBandana`,
          { diameter: 0.39, thickness: 0.05, tessellation: 14 },
          scene,
        ),
      );
      bandana.parent = headPivot;
      bandana.position = new Vector3(0, 0.31, 0);
      bandana.material = palette.smithBandanaMat;

      const beard = this.track(
        MeshBuilder.CreateBox(`${prefix}_smithBeard`, { width: 0.2, height: 0.11, depth: 0.12 }, scene),
      );
      beard.parent = headPivot;
      beard.position = new Vector3(0, 0.08, 0.11);
      beard.material = hairMat;
    } else {
      // Scholar pointed arcane hat with golden brim
      const hatBrim = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_scholarHatBrim`,
          { height: 0.04, diameter: 0.72, tessellation: 16 },
          scene,
        ),
      );
      hatBrim.parent = headPivot;
      hatBrim.position = new Vector3(0, 0.39, -0.02);
      hatBrim.rotation.x = -0.12;
      hatBrim.material = palette.scholarCloakMat;

      const hatCone = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_scholarHatCone`,
          { height: 0.42, diameterTop: 0.04, diameterBottom: 0.36, tessellation: 12 },
          scene,
        ),
      );
      hatCone.parent = headPivot;
      hatCone.position = new Vector3(0, 0.6, -0.06);
      hatCone.rotation.x = -0.22;
      hatCone.material = palette.scholarCloakMat;
    }

    // Arms (Left & Right)
    const leftArmPivot = this.createArm(
      scene,
      prefix,
      bodyPivot,
      -1,
      scaleX,
      primaryMat,
      palette.skinMat,
      isBlacksmith ? palette.leatherMat : palette.goldMat,
    );
    const rightArmPivot = this.createArm(
      scene,
      prefix,
      bodyPivot,
      1,
      scaleX,
      primaryMat,
      palette.skinMat,
      isBlacksmith ? palette.leatherMat : palette.goldMat,
    );

    // Role-specific Signature Prop
    const propPivot = new TransformNode(`${prefix}_propPivot`, scene);
    let basePropY = 0;

    if (config.visual.preset === "aeliana_guide") {
      // Celestial Guide Staff held in right hand
      rightArmPivot.rotation.x = -0.35;
      propPivot.parent = rightArmPivot;
      propPivot.position = new Vector3(0.05, -0.45, 0.14);
      basePropY = -0.45;

      const shaft = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_guideStaffShaft`,
          { height: 1.48, diameterTop: 0.05, diameterBottom: 0.04, tessellation: 8 },
          scene,
        ),
      );
      shaft.parent = propPivot;
      shaft.position.y = 0.16;
      shaft.material = palette.goldMat;

      const gem = this.track(
        MeshBuilder.CreatePolyhedron(`${prefix}_guideStaffGem`, { type: 1, size: 0.13 }, scene),
      );
      gem.parent = propPivot;
      gem.position.y = 0.98;
      gem.material = palette.guideCrystalMat;
    } else if (isBlacksmith) {
      // Forged Blacksmith War Hammer held in right hand
      rightArmPivot.rotation.x = -0.42;
      propPivot.parent = rightArmPivot;
      propPivot.position = new Vector3(0.04, -0.46, 0.15);
      basePropY = -0.46;

      const handle = this.track(
        MeshBuilder.CreateCylinder(
          `${prefix}_hammerHandle`,
          { height: 0.92, diameter: 0.06, tessellation: 8 },
          scene,
        ),
      );
      handle.parent = propPivot;
      handle.position.y = 0.16;
      handle.rotation.x = 0.35;
      handle.material = palette.woodMat;

      const headBlock = this.track(
        MeshBuilder.CreateBox(
          `${prefix}_hammerHead`,
          { width: 0.22, height: 0.2, depth: 0.38 },
          scene,
        ),
      );
      headBlock.parent = propPivot;
      headBlock.position = new Vector3(0, 0.56, 0.16);
      headBlock.rotation.x = 0.35;
      headBlock.material = palette.steelMat;
    } else {
      // Levitating Arcane Spell Tome floating beside Scholar's left hand
      leftArmPivot.rotation.x = -0.52;
      propPivot.parent = bodyPivot;
      propPivot.position = new Vector3(-0.46, 0.34, 0.34);
      basePropY = 0.34;

      const tomeCover = this.track(
        MeshBuilder.CreateBox(
          `${prefix}_scholarTome`,
          { width: 0.3, height: 0.06, depth: 0.24 },
          scene,
        ),
      );
      tomeCover.parent = propPivot;
      tomeCover.rotation.x = 0.25;
      tomeCover.rotation.z = -0.18;
      tomeCover.material = palette.scholarCloakMat;

      const tomePages = this.track(
        MeshBuilder.CreateBox(
          `${prefix}_scholarTomePages`,
          { width: 0.26, height: 0.04, depth: 0.2 },
          scene,
        ),
      );
      tomePages.parent = propPivot;
      tomePages.position.y = 0.04;
      tomePages.rotation.x = 0.25;
      tomePages.rotation.z = -0.18;
      tomePages.material = palette.ivoryMat;

      const tomeRune = this.track(
        MeshBuilder.CreateTorus(
          `${prefix}_scholarTomeRune`,
          { diameter: 0.34, thickness: 0.022, tessellation: 16 },
          scene,
        ),
      );
      tomeRune.parent = propPivot;
      tomeRune.position.y = 0.12;
      tomeRune.material = palette.scholarRuneMat;
    }

    // Subtle floating overhead NPC marker crystal positioned cleanly below the billboard Nameplate
    const baseIndicatorY = isScholar ? 2.42 : 2.18;
    const indicatorPivot = new TransformNode(`${prefix}_indicatorPivot`, scene);
    indicatorPivot.parent = this.visualRoot;
    indicatorPivot.position.y = baseIndicatorY;

    const markerDiamond = this.track(
      MeshBuilder.CreatePolyhedron(`${prefix}_markerDiamond`, { type: 1, size: 0.13 }, scene),
    );
    markerDiamond.parent = indicatorPivot;
    markerDiamond.material = accentMat;

    const markerRing = this.track(
      MeshBuilder.CreateTorus(
        `${prefix}_markerRing`,
        { diameter: 0.34, thickness: 0.025, tessellation: 16 },
        scene,
      ),
    );
    markerRing.parent = indicatorPivot;
    markerRing.rotation.x = Math.PI / 2;
    markerRing.material = palette.goldMat;

    this.rig = {
      bodyPivot,
      headPivot,
      leftArmPivot,
      rightArmPivot,
      propPivot,
      indicatorPivot,
      baseBodyY,
      basePropY,
      baseIndicatorY,
    };
  }

  public updateIdle(
    _dt: number,
    elapsedSeconds: number,
    state: NPCInteractionState,
  ): void {
    const t = elapsedSeconds + this.phaseOffset;

    // Breathing vertical motion
    this.rig.bodyPivot.position.y = this.rig.baseBodyY + Math.sin(t * 2.1) * 0.016;

    // Gentle head look-around (more attentive when player is in range or talking)
    const headSpeed = state === "TALKING" ? 1.8 : 0.85;
    const headAmp = state === "TALKING" ? 0.08 : 0.14;
    this.rig.headPivot.rotation.y = Math.sin(t * headSpeed) * headAmp;
    this.rig.headPivot.rotation.x = Math.sin(t * 1.4) * 0.04;

    // Subtle arm idle sway
    if (this.preset === "scholar") {
      this.rig.leftArmPivot.rotation.x = -0.52 + Math.sin(t * 1.9) * 0.05;
      this.rig.rightArmPivot.rotation.x = Math.sin(t * 1.5) * 0.06;
      this.rig.propPivot.position.y = this.rig.basePropY + Math.sin(t * 2.6) * 0.055;
      this.rig.propPivot.rotation.y = elapsedSeconds * 0.9;
    } else if (this.preset === "blacksmith") {
      this.rig.leftArmPivot.rotation.x = Math.sin(t * 1.4) * 0.06;
      this.rig.rightArmPivot.rotation.x = -0.42 + Math.sin(t * 1.8) * 0.07;
    } else {
      this.rig.leftArmPivot.rotation.x = Math.sin(t * 1.6) * 0.06;
      this.rig.rightArmPivot.rotation.x = -0.35 + Math.sin(t * 1.6) * 0.04;
    }

    // Floating overhead role marker animation (speeds up slightly when interactable)
    const markerSpinSpeed = state === "PLAYER_IN_RANGE" || state === "TALKING" ? 2.6 : 1.1;
    const markerScale = state === "PLAYER_IN_RANGE" ? 1.18 : state === "TALKING" ? 1.25 : 1.0;
    this.rig.indicatorPivot.position.y = this.rig.baseIndicatorY + Math.sin(t * 2.4) * 0.07;
    this.rig.indicatorPivot.rotation.y = elapsedSeconds * markerSpinSpeed;
    this.rig.indicatorPivot.scaling.setAll(markerScale);
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.meshes;
  }

  public dispose(): void {
    for (const mesh of this.meshes) {
      mesh.dispose();
    }
    this.meshes.length = 0;
    this.visualRoot.dispose();
  }

  private createArm(
    scene: Scene,
    prefix: string,
    bodyPivot: TransformNode,
    side: -1 | 1,
    scaleX: number,
    sleeveMat: StandardMaterial,
    skinMat: StandardMaterial,
    cuffMat: StandardMaterial,
  ): TransformNode {
    const s = side < 0 ? "L" : "R";
    const armPivot = new TransformNode(`${prefix}_armPivot_${s}`, scene);
    armPivot.parent = bodyPivot;
    armPivot.position = new Vector3(side * 0.27 * scaleX, 0.48, 0);

    const upperArm = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_upperArm_${s}`,
        { height: 0.28, diameterTop: 0.115 * scaleX, diameterBottom: 0.095 * scaleX, tessellation: 10 },
        scene,
      ),
    );
    upperArm.parent = armPivot;
    upperArm.position.y = -0.14;
    upperArm.material = sleeveMat;

    const forearm = this.track(
      MeshBuilder.CreateCylinder(
        `${prefix}_forearm_${s}`,
        { height: 0.24, diameterTop: 0.092 * scaleX, diameterBottom: 0.08 * scaleX, tessellation: 10 },
        scene,
      ),
    );
    forearm.parent = armPivot;
    forearm.position.y = -0.39;
    forearm.material = cuffMat;

    const hand = this.track(
      MeshBuilder.CreateSphere(`${prefix}_hand_${s}`, { diameter: 0.095, segments: 8 }, scene),
    );
    hand.parent = armPivot;
    hand.position.y = -0.53;
    hand.material = skinMat;

    return armPivot;
  }

  private track(mesh: Mesh): Mesh {
    mesh.isPickable = false;
    this.meshes.push(mesh);
    return mesh;
  }
}

/**
 * Factory creating NPC 3D models.
 * Future GLB/GLTF models can be returned here when `config.gltfAssetPath` is provided
 * without changing NPCManager or NPCEntity.
 */
export function createNPCModel(
  scene: Scene,
  config: NPCConfig,
  parent: TransformNode,
  palette: NPCMaterialPalette,
): INPCModel {
  return new ProceduralAnimeNPCModel(scene, config, parent, palette);
}
