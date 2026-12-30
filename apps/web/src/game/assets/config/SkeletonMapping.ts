import { AbstractMesh, Bone, Scene, Skeleton, TransformNode, Vector3 } from "@babylonjs/core";
import type { EquipmentAttachmentPoints } from "../../character/PlayerCharacter";
import type { CanonicalBoneRole, SkeletonProfileId } from "../types/Asset.types";

/**
 * Centralized bone name mapping tables (Task 019-A / 019-B).
 * NEVER hardcode bone names across Character/NPC/Enemy/Equipment classes —
 * add or adjust aliases strictly in this single configuration module.
 */
const CANONICAL_BONE_ALIASES: Readonly<Record<CanonicalBoneRole, readonly string[]>> = {
  ROOT: ["root", "_rootjoint", "b_root_00", "armature", "skeleton_root"],
  HIPS: ["j_bip_c_hips", "hips", "mixamorig:hips", "pelvis", "b_hip_01", "skeleton_torso_joint_1"],
  SPINE: ["j_bip_c_spine", "spine", "spine1", "mixamorig:spine", "b_spine01_02", "skeleton_torso_joint_2"],
  CHEST: ["j_bip_c_chest", "j_bip_c_upperchest", "chest", "spine2", "upperchest", "mixamorig:spine2", "b_spine02_03", "torso_joint_3"],
  NECK: ["j_bip_c_neck", "neck", "mixamorig:neck", "b_neck_04", "skeleton_neck_joint_1"],
  HEAD: ["j_bip_c_head", "head", "mixamorig:head", "b_head_05", "skeleton_neck_joint_2"],
  LEFT_UPPER_ARM: ["j_bip_l_upperarm", "leftarm", "leftupperarm", "mixamorig:leftarm", "skeleton_arm_joint_l__4_"],
  LEFT_FOREARM: ["j_bip_l_lowerarm", "leftforearm", "leftlowerarm", "mixamorig:leftforearm", "skeleton_arm_joint_l__3_"],
  LEFT_HAND: ["j_bip_l_hand", "lefthand", "hand_l", "mixamorig:lefthand", "skeleton_arm_joint_l__2_"],
  RIGHT_UPPER_ARM: ["j_bip_r_upperarm", "rightarm", "rightupperarm", "mixamorig:rightarm", "skeleton_arm_joint_r"],
  RIGHT_FOREARM: ["j_bip_r_lowerarm", "rightforearm", "rightlowerarm", "mixamorig:rightforearm", "skeleton_arm_joint_r__2_"],
  RIGHT_HAND: ["j_bip_r_hand", "righthand", "hand_r", "mixamorig:righthand", "skeleton_arm_joint_r__3_"],
  LEFT_THIGH: ["j_bip_l_upperleg", "leftupleg", "leftthigh", "mixamorig:leftupleg", "leg_joint_l_1"],
  LEFT_SHIN: ["j_bip_l_lowerleg", "leftleg", "leftshin", "mixamorig:leftleg", "leg_joint_l_2"],
  LEFT_FOOT: ["j_bip_l_foot", "leftfoot", "foot_l", "mixamorig:leftfoot", "leg_joint_l_3"],
  RIGHT_THIGH: ["j_bip_r_upperleg", "rightupleg", "rightthigh", "mixamorig:rightupleg", "leg_joint_r_1"],
  RIGHT_SHIN: ["j_bip_r_lowerleg", "rightleg", "rightshin", "mixamorig:rightleg", "leg_joint_r_2"],
  RIGHT_FOOT: ["j_bip_r_foot", "rightfoot", "foot_r", "mixamorig:rightfoot", "leg_joint_r_3"],
};

const PROFILE_EXACT_OVERRIDES: Readonly<
  Partial<Record<SkeletonProfileId, Partial<Record<CanonicalBoneRole, string>>>>
> = {
  HUMANOID_ANIME_PLAYER: {
    ROOT: "Root",
    HIPS: "J_Bip_C_Hips",
    SPINE: "J_Bip_C_Spine",
    CHEST: "J_Bip_C_Chest",
    NECK: "J_Bip_C_Neck",
    HEAD: "J_Bip_C_Head",
    LEFT_UPPER_ARM: "J_Bip_L_UpperArm",
    LEFT_FOREARM: "J_Bip_L_LowerArm",
    LEFT_HAND: "J_Bip_L_Hand",
    RIGHT_UPPER_ARM: "J_Bip_R_UpperArm",
    RIGHT_FOREARM: "J_Bip_R_LowerArm",
    RIGHT_HAND: "J_Bip_R_Hand",
    LEFT_THIGH: "J_Bip_L_UpperLeg",
    LEFT_SHIN: "J_Bip_L_LowerLeg",
    LEFT_FOOT: "J_Bip_L_Foot",
    RIGHT_THIGH: "J_Bip_R_UpperLeg",
    RIGHT_SHIN: "J_Bip_R_LowerLeg",
    RIGHT_FOOT: "J_Bip_R_Foot",
  },
  HUMANOID_CESIUM: {
    HIPS: "Skeleton_torso_joint_1",
    SPINE: "Skeleton_torso_joint_2",
    CHEST: "torso_joint_3",
    NECK: "Skeleton_neck_joint_1",
    HEAD: "Skeleton_neck_joint_2",
    LEFT_UPPER_ARM: "Skeleton_arm_joint_L__4_",
    LEFT_FOREARM: "Skeleton_arm_joint_L__3_",
    LEFT_HAND: "Skeleton_arm_joint_L__2_",
    RIGHT_UPPER_ARM: "Skeleton_arm_joint_R",
    RIGHT_FOREARM: "Skeleton_arm_joint_R__2_",
    RIGHT_HAND: "Skeleton_arm_joint_R__3_",
    LEFT_THIGH: "leg_joint_L_1",
    LEFT_SHIN: "leg_joint_L_2",
    LEFT_FOOT: "leg_joint_L_3",
    RIGHT_THIGH: "leg_joint_R_1",
    RIGHT_SHIN: "leg_joint_R_2",
    RIGHT_FOOT: "leg_joint_R_3",
  },
  HUMANOID_KAYKIT: {
    ROOT: "root",
    HIPS: "hips",
    SPINE: "spine",
    CHEST: "chest",
    HEAD: "head",
    LEFT_UPPER_ARM: "upperarm.l",
    LEFT_FOREARM: "lowerarm.l",
    LEFT_HAND: "hand.l",
    RIGHT_UPPER_ARM: "upperarm.r",
    RIGHT_FOREARM: "lowerarm.r",
    RIGHT_HAND: "hand.r",
    LEFT_THIGH: "upperleg.l",
    LEFT_SHIN: "lowerleg.l",
    LEFT_FOOT: "foot.l",
    RIGHT_THIGH: "upperleg.r",
    RIGHT_SHIN: "lowerleg.r",
    RIGHT_FOOT: "foot.r",
  },
  QUADRUPED_WOLF: {
    ROOT: "Body",
    HIPS: "Back",
    SPINE: "Torso",
    CHEST: "Torso3",
    NECK: "Neck1",
    HEAD: "Head",
  },
  QUADRUPED_FOX: {
    ROOT: "b_Root_00",
    HIPS: "b_Hip_01",
    SPINE: "b_Spine01_02",
    CHEST: "b_Spine02_03",
    NECK: "b_Neck_04",
    HEAD: "b_Head_05",
  },
};

export interface ResolvedSkeletonMap {
  readonly profile: SkeletonProfileId;
  readonly skeleton: Skeleton | null;
  readonly skinnedMesh: AbstractMesh | null;
  readonly bonesByRole: ReadonlyMap<CanonicalBoneRole, Bone>;
  readonly rootTransformNode: TransformNode | null;
  readonly mappedCount: number;
}

export function resolveSkeletonMap(
  skeletons: readonly Skeleton[],
  meshes: readonly AbstractMesh[],
  profile: SkeletonProfileId = "HUMANOID_STANDARD",
  rootNode?: TransformNode | null,
): ResolvedSkeletonMap {
  const skeleton = skeletons[0] ?? null;
  const skinnedMesh = meshes.find((m) => m.skeleton === skeleton) ?? meshes[0] ?? null;
  const bonesByRole = new Map<CanonicalBoneRole, Bone>();

  let rootTransformNode: TransformNode | null = null;
  if (rootNode) {
    const exactRootName = PROFILE_EXACT_OVERRIDES[profile]?.ROOT?.toLowerCase() ?? "root";
    const childTransforms = rootNode.getChildTransformNodes(false);
    rootTransformNode =
      childTransforms.find((tn) => {
        const l = tn.name.toLowerCase();
        return l === exactRootName || l.endsWith(`_${exactRootName}`);
      }) ?? null;
  }

  if (!skeleton) {
    return { profile, skeleton: null, skinnedMesh, bonesByRole, rootTransformNode, mappedCount: 0 };
  }

  const byExactName = new Map<string, Bone>();
  const byLowerName = new Map<string, Bone>();
  for (const bone of skeleton.bones) {
    byExactName.set(bone.name, bone);
    byLowerName.set(bone.name.toLowerCase(), bone);
  }

  const overrides = PROFILE_EXACT_OVERRIDES[profile];
  const allRoles = Object.keys(CANONICAL_BONE_ALIASES) as CanonicalBoneRole[];

  for (const role of allRoles) {
    const exactOverride = overrides?.[role];
    if (exactOverride) {
      const exactLower = exactOverride.toLowerCase();
      const exactBone =
        byExactName.get(exactOverride) ??
        byLowerName.get(exactLower) ??
        skeleton.bones.find((b) => b.name.toLowerCase().endsWith(`_${exactLower}`));
      if (exactBone) {
        bonesByRole.set(role, exactBone);
        continue;
      }
    }

    const aliases = CANONICAL_BONE_ALIASES[role];
    for (const alias of aliases) {
      const direct = byLowerName.get(alias);
      if (direct) {
        bonesByRole.set(role, direct);
        break;
      }
      const fuzzy = skeleton.bones.find((b) => {
        const l = b.name.toLowerCase();
        return l === alias || l.endsWith(`_${alias}`) || l.includes(alias);
      });
      if (fuzzy) {
        bonesByRole.set(role, fuzzy);
        break;
      }
    }
  }

  return {
    profile,
    skeleton,
    skinnedMesh,
    bonesByRole,
    rootTransformNode,
    mappedCount: bonesByRole.size,
  };
}

export interface BuiltEquipmentSockets {
  readonly attachmentPoints: EquipmentAttachmentPoints;
  readonly nodes: TransformNode[];
  readonly boneAttachedCount: number;
}

/**
 * Builds all 8 canonical EquipmentAttachmentPoints sockets bound to the resolved skeleton bones
 * with profile-specific calibration for `HUMANOID_ANIME_PLAYER` and clean fallback offsets.
 */
export function buildEquipmentAttachmentSockets(
  scene: Scene,
  visualRoot: TransformNode,
  skeletonMap: ResolvedSkeletonMap,
  prefix = "gltfEquipSocket",
): BuiltEquipmentSockets {
  const nodes: TransformNode[] = [];
  let boneAttachedCount = 0;

  const makeSocket = (
    name: string,
    role: CanonicalBoneRole,
    fallbackOffset: Vector3,
    boneLocalOffset: Vector3 = Vector3.Zero(),
    boneLocalRot: Vector3 = Vector3.Zero(),
  ): TransformNode => {
    const node = new TransformNode(`${prefix}_${name}`, scene);
    const bone = skeletonMap.bonesByRole.get(role);
    const boneTransform = bone?.getTransformNode();

    if (boneTransform) {
      node.parent = boneTransform;
      node.position.copyFrom(boneLocalOffset);
      node.rotation.copyFrom(boneLocalRot);
      boneAttachedCount += 1;
    } else if (bone && skeletonMap.skinnedMesh) {
      node.attachToBone(bone, skeletonMap.skinnedMesh);
      node.position.copyFrom(boneLocalOffset);
      node.rotation.copyFrom(boneLocalRot);
      boneAttachedCount += 1;
    } else {
      node.parent = visualRoot;
      node.position.copyFrom(fallbackOffset);
    }
    nodes.push(node);
    return node;
  };

  if (skeletonMap.profile === "HUMANOID_ANIME_PLAYER") {
    // Calibrated for VRoid J_Bip_* humanoid skeleton (Y-up, facing -Z in model space -> +Z after rotationYOffset = PI).
    // Right hand extends along +X in model bind space; grip oriented cleanly forward-down along blade arc.
    const weaponSocket = makeSocket(
      "WEAPON",
      "RIGHT_HAND",
      new Vector3(0.32, 0.92, 0.14),
      new Vector3(0.065, -0.015, -0.02),
      new Vector3(-Math.PI * 0.48, 0, -Math.PI * 0.08),
    );
    const helmetSocket = makeSocket(
      "HELMET",
      "HEAD",
      new Vector3(0, 1.66, 0),
      new Vector3(0, 0.145, 0.005),
      new Vector3(0, Math.PI, 0),
    );
    const chestSocket = makeSocket(
      "CHEST",
      "CHEST",
      new Vector3(0, 1.24, 0),
      new Vector3(0, 0.09, 0.005),
      new Vector3(0, Math.PI, 0),
    );
    const leftGloveSocket = makeSocket(
      "GLOVES_L",
      "LEFT_FOREARM",
      new Vector3(-0.32, 0.92, 0),
      new Vector3(-0.17, 0, 0),
      new Vector3(0, 0, Math.PI * 0.5),
    );
    const rightGloveSocket = makeSocket(
      "GLOVES_R",
      "RIGHT_FOREARM",
      new Vector3(0.32, 0.92, 0),
      new Vector3(0.17, 0, 0),
      new Vector3(0, 0, -Math.PI * 0.5),
    );
    const leftBootSocket = makeSocket(
      "BOOTS_L",
      "LEFT_SHIN",
      new Vector3(-0.12, 0.18, 0),
      new Vector3(0, -0.28, 0.01),
      new Vector3(0, Math.PI, 0),
    );
    const rightBootSocket = makeSocket(
      "BOOTS_R",
      "RIGHT_SHIN",
      new Vector3(0.12, 0.18, 0),
      new Vector3(0, -0.28, 0.01),
      new Vector3(0, Math.PI, 0),
    );
    const accessorySocket = makeSocket(
      "ACCESSORY",
      "NECK",
      new Vector3(0, 1.44, 0.11),
      new Vector3(0, -0.02, -0.085),
      new Vector3(0, Math.PI, 0),
    );

    return {
      attachmentPoints: {
        weaponSocket,
        helmetSocket,
        chestSocket,
        leftGloveSocket,
        rightGloveSocket,
        leftBootSocket,
        rightBootSocket,
        accessorySocket,
      },
      nodes,
      boneAttachedCount,
    };
  }

  const weaponSocket = makeSocket(
    "WEAPON",
    "RIGHT_HAND",
    new Vector3(0.32, 0.92, 0.14),
    new Vector3(0, 0.04, 0.03),
    new Vector3(0.25, 0, -Math.PI * 0.45),
  );
  const helmetSocket = makeSocket("HELMET", "HEAD", new Vector3(0, 1.68, 0), new Vector3(0, 0.14, 0));
  const chestSocket = makeSocket("CHEST", "CHEST", new Vector3(0, 1.24, 0), new Vector3(0, 0, 0));
  const leftGloveSocket = makeSocket("GLOVES_L", "LEFT_HAND", new Vector3(-0.32, 0.92, 0));
  const rightGloveSocket = makeSocket("GLOVES_R", "RIGHT_HAND", new Vector3(0.32, 0.92, 0));
  const leftBootSocket = makeSocket("BOOTS_L", "LEFT_FOOT", new Vector3(-0.12, 0.15, 0));
  const rightBootSocket = makeSocket("BOOTS_R", "RIGHT_FOOT", new Vector3(0.12, 0.15, 0));
  const accessorySocket = makeSocket(
    "ACCESSORY",
    "NECK",
    new Vector3(0, 1.42, 0.14),
    new Vector3(0, 0.02, 0.1),
  );

  return {
    attachmentPoints: {
      weaponSocket,
      helmetSocket,
      chestSocket,
      leftGloveSocket,
      rightGloveSocket,
      leftBootSocket,
      rightBootSocket,
      accessorySocket,
    },
    nodes,
    boneAttachedCount,
  };
}
