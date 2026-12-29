import { AbstractMesh, Bone, Scene, Skeleton, TransformNode, Vector3 } from "@babylonjs/core";
import type { EquipmentAttachmentPoints } from "../../character/PlayerCharacter";
import type { CanonicalBoneRole, SkeletonProfileId } from "../types/Asset.types";

/**
 * Centralized bone name mapping tables.
 * NEVER hardcode bone names across Character/NPC/Enemy/Equipment classes —
 * add or adjust aliases strictly in this single configuration module.
 */
const CANONICAL_BONE_ALIASES: Readonly<Record<CanonicalBoneRole, readonly string[]>> = {
  ROOT: ["root", "_rootjoint", "b_root_00", "armature", "skeleton_root"],
  HIPS: ["hips", "mixamorig:hips", "pelvis", "b_hip_01", "skeleton_torso_joint_1"],
  SPINE: ["spine", "spine1", "mixamorig:spine", "b_spine01_02", "skeleton_torso_joint_2"],
  CHEST: ["chest", "spine2", "upperchest", "mixamorig:spine2", "b_spine02_03", "torso_joint_3"],
  NECK: ["neck", "mixamorig:neck", "b_neck_04", "skeleton_neck_joint_1"],
  HEAD: ["head", "mixamorig:head", "b_head_05", "skeleton_neck_joint_2"],
  LEFT_UPPER_ARM: ["leftarm", "leftupperarm", "mixamorig:leftarm", "skeleton_arm_joint_l__4_"],
  LEFT_FOREARM: ["leftforearm", "leftlowerarm", "mixamorig:leftforearm", "skeleton_arm_joint_l__3_"],
  LEFT_HAND: ["lefthand", "hand_l", "mixamorig:lefthand", "skeleton_arm_joint_l__2_"],
  RIGHT_UPPER_ARM: ["rightarm", "rightupperarm", "mixamorig:rightarm", "skeleton_arm_joint_r"],
  RIGHT_FOREARM: ["rightforearm", "rightlowerarm", "mixamorig:rightforearm", "skeleton_arm_joint_r__2_"],
  RIGHT_HAND: ["righthand", "hand_r", "mixamorig:righthand", "skeleton_arm_joint_r__3_"],
  LEFT_THIGH: ["leftupleg", "leftthigh", "mixamorig:leftupleg", "leg_joint_l_1"],
  LEFT_SHIN: ["leftleg", "leftshin", "mixamorig:leftleg", "leg_joint_l_2"],
  LEFT_FOOT: ["leftfoot", "foot_l", "mixamorig:leftfoot", "leg_joint_l_3"],
  RIGHT_THIGH: ["rightupleg", "rightthigh", "mixamorig:rightupleg", "leg_joint_r_1"],
  RIGHT_SHIN: ["rightleg", "rightshin", "mixamorig:rightleg", "leg_joint_r_2"],
  RIGHT_FOOT: ["rightfoot", "foot_r", "mixamorig:rightfoot", "leg_joint_r_3"],
};

const PROFILE_EXACT_OVERRIDES: Readonly<
  Partial<Record<SkeletonProfileId, Partial<Record<CanonicalBoneRole, string>>>>
> = {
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
  readonly skeleton: Skeleton | null;
  readonly skinnedMesh: AbstractMesh | null;
  readonly bonesByRole: ReadonlyMap<CanonicalBoneRole, Bone>;
  readonly mappedCount: number;
}

export function resolveSkeletonMap(
  skeletons: readonly Skeleton[],
  meshes: readonly AbstractMesh[],
  profile: SkeletonProfileId = "HUMANOID_STANDARD",
): ResolvedSkeletonMap {
  const skeleton = skeletons[0] ?? null;
  const skinnedMesh = meshes.find((m) => m.skeleton === skeleton) ?? meshes[0] ?? null;
  const bonesByRole = new Map<CanonicalBoneRole, Bone>();

  if (!skeleton) {
    return { skeleton: null, skinnedMesh, bonesByRole, mappedCount: 0 };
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
      const exactBone = byExactName.get(exactOverride) ?? byLowerName.get(exactOverride.toLowerCase());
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
      // Substring fallback for prefixed rigs (e.g. "Character1_RightHand", "DEF-hand.R")
      const fuzzy = skeleton.bones.find((b) => b.name.toLowerCase().includes(alias));
      if (fuzzy) {
        bonesByRole.set(role, fuzzy);
        break;
      }
    }
  }

  return {
    skeleton,
    skinnedMesh,
    bonesByRole,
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
 * (with clean fallback offsets under `visualRoot` when a skeleton lacks a specific bone).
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
      // Modern glTF 2.0 in Babylon.js links every joint directly to a TransformNode!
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
