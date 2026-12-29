/**
 * Deterministic glTF 2.0 Builder for INFINITE REALM ONLINE — Main Anime Fantasy Swordsman Player GLB (Task 019-B).
 *
 * Source Base Mesh & Skeleton:
 *   Pixiv VRoid Studio Official Sample "HairSample_Male.vrm" (CC0-1.0 Public Domain, Commercial Allowed).
 *
 * Transformations performed cleanly & reproducibly:
 *   1. Extracts & optimizes 2K textures -> 1K (<= 1024px) via process-anime-player-textures.ps1.
 *   2. Styles outfit textures into Dark Navy / Silver / White / Aether Blue Fantasy Swordsman attire.
 *   3. Strips unused VRM bloat (2.6 MB thumbnail, Matcap_Rim, Shader_None* dummies, VRM extension).
 *   4. Upgrades materials from KHR_materials_unlit -> Stylized PBR (daylight + dungeon responsive).
 *   5. Bakes 11 real glTF 2.0 skeletal AnimationClips directly onto the J_Bip_* humanoid skeleton:
 *      IDLE, WALK, RUN, JUMP, FALL, LAND, ATTACK, ATTACK_2, SKILL, HURT, DEAD.
 *   6. Outputs apps/web/public/assets/characters/anime_swordsman_player.glb.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const SOURCE_VRM =
  "C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/scratch/vrm_inspect/HairSample_Male.vrm";
const WORK_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/scratch/vrm_inspect/processed";
const OUT_GLB =
  "C:/Projects/INFINITE-REALM-ONLINE/apps/web/public/assets/characters/anime_swordsman_player.glb";

// ── Quaternion Math Utilities (glTF right-handed, [x, y, z, w]) ─────────────────────────
function qId() {
  return [0, 0, 0, 1];
}
function qAxisAngle(ax, ay, az, rad) {
  const half = rad * 0.5;
  const s = Math.sin(half);
  const c = Math.cos(half);
  return [ax * s, ay * s, az * s, c];
}
function qX(rad) {
  return qAxisAngle(1, 0, 0, rad);
}
function qY(rad) {
  return qAxisAngle(0, 1, 0, rad);
}
function qZ(rad) {
  return qAxisAngle(0, 0, 1, rad);
}
function qMul(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  const x = aw * bx + ax * bw + ay * bz - az * by;
  const y = aw * by - ax * bz + ay * bw + az * bx;
  const z = aw * bz + ax * by - ay * bx + az * bw;
  const w = aw * bw - ax * bx - ay * by - az * bz;
  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}
function qEulerXYZ(rx = 0, ry = 0, rz = 0) {
  return qMul(qZ(rz), qMul(qY(ry), qX(rx)));
}
/**
 * Composes an arm pose from T-pose bind space:
 * First lowers the arm from horizontal T-pose via rollZ (+1.22 for Left, -1.22 for Right),
 * then applies intuitive swing around X (+ = forward toward -Z) and Y (+ = toward left).
 */
function qArmPose(side, swingForwardX, twistY = 0, spreadOutZ = 0) {
  // side: -1 = Left (-X in bind), +1 = Right (+X in bind)
  // Lowering left arm (-X -> -Y) is +Z; lowering right arm (+X -> -Y) is -Z
  const restRollZ = side < 0 ? 1.26 - spreadOutZ : -1.26 + spreadOutZ;
  const qLower = qZ(restRollZ);
  const qSwing = qMul(qY(twistY), qX(swingForwardX));
  return qMul(qSwing, qLower);
}
/**
 * Elbow bend in forearm bind space:
 * Right forearm (+X) bends forward (-Z) with +Y rotation;
 * Left forearm (-X) bends forward (-Z) with -Y rotation.
 */
function qForearmBend(side, bendForwardRad, pronateX = 0) {
  const ry = side < 0 ? -bendForwardRad : bendForwardRad;
  return qMul(qY(ry), qX(pronateX));
}

function pad4(buf) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem)]);
}

function main() {
  if (!fs.existsSync(SOURCE_VRM)) {
    throw new Error(`Missing source CC0 VRM: ${SOURCE_VRM}`);
  }

  const rawBuf = fs.readFileSync(SOURCE_VRM);
  const jsonLen = rawBuf.readUInt32LE(12);
  const srcJson = JSON.parse(rawBuf.toString("utf8", 20, 20 + jsonLen));
  const srcBinOff = 20 + jsonLen + 8;
  const srcBinLen = rawBuf.readUInt32LE(20 + jsonLen);
  const srcBin = rawBuf.subarray(srcBinOff, srcBinOff + srcBinLen);

  // 1. Extract images needed for external 1K/recoloring pass
  const rawImgDir = path.join(WORK_DIR, "raw");
  const styledImgDir = path.join(WORK_DIR, "styled");
  fs.mkdirSync(rawImgDir, { recursive: true });
  for (const idx of [15, 16, 17, 18, 19]) {
    const bv = srcJson.bufferViews[srcJson.images[idx].bufferView];
    const slice = srcBin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    fs.writeFileSync(path.join(rawImgDir, `img_${idx}.png`), slice);
  }

  execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      "C:/Projects/INFINITE-REALM-ONLINE/scripts/process-anime-player-textures.ps1",
      "-WorkDir",
      WORK_DIR,
    ],
    { stdio: "inherit" },
  );

  // 2. Strip unused VRM facial morph-target delta arrays (saves ~4 MB & eliminates per-instance GPU morphTarget textures!)
  const cleanedMeshes = srcJson.meshes.map((m) => {
    const copy = { ...m };
    delete copy.weights;
    if (Array.isArray(copy.primitives)) {
      copy.primitives = copy.primitives.map((p) => {
        const pc = { ...p };
        delete pc.targets;
        return pc;
      });
    }
    return copy;
  });

  // Collect ONLY accessor indices still referenced by cleanedMeshes + skins (excludes stripped morph target accessors!)
  const referencedAccessors = new Set();
  for (const m of cleanedMeshes) {
    for (const p of m.primitives || []) {
      if (p.indices !== undefined) referencedAccessors.add(p.indices);
      for (const accIdx of Object.values(p.attributes || {})) {
        referencedAccessors.add(accIdx);
      }
    }
  }
  for (const sk of srcJson.skins || []) {
    if (sk.inverseBindMatrices !== undefined) referencedAccessors.add(sk.inverseBindMatrices);
  }
  const referencedGeomBvs = new Set();
  for (const accIdx of referencedAccessors) {
    const acc = srcJson.accessors[accIdx];
    if (acc?.bufferView !== undefined) referencedGeomBvs.add(acc.bufferView);
    if (acc?.sparse?.indices?.bufferView !== undefined) referencedGeomBvs.add(acc.sparse.indices.bufferView);
    if (acc?.sparse?.values?.bufferView !== undefined) referencedGeomBvs.add(acc.sparse.values.bufferView);
  }

  // Collect ONLY referenced image indices (strip 2.6MB Thumbnail, Matcap_Rim, Shader_None*, etc.)
  const usedImageIndices = new Set([0, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  const oldImgToNewTex = new Map();

  // Copy ONLY referenced geometry/skin bufferViews (skip all image & stripped morph-target bufferViews!)
  const newBinChunks = [];
  let newBinOffset = 0;
  function appendBin(buf) {
    const padded = pad4(buf);
    const offset = newBinOffset;
    newBinChunks.push(padded);
    newBinOffset += padded.length;
    return { byteOffset: offset, byteLength: buf.length };
  }

  const newBufferViews = [];
  const oldBvToNewBv = new Map();
  srcJson.bufferViews.forEach((bv, oldIdx) => {
    if (!referencedGeomBvs.has(oldIdx)) return;
    const rawSlice = srcBin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const placed = appendBin(rawSlice);
    const nextIdx = newBufferViews.length;
    const nextBv = {
      buffer: 0,
      byteOffset: placed.byteOffset,
      byteLength: placed.byteLength,
    };
    if (bv.byteStride !== undefined) nextBv.byteStride = bv.byteStride;
    if (bv.target !== undefined) nextBv.target = bv.target;
    newBufferViews.push(nextBv);
    oldBvToNewBv.set(oldIdx, nextIdx);
  });

  // Compact & remap accessors to new indices
  const newAccessors = [];
  const oldAccToNewAcc = new Map();
  for (const oldIdx of Array.from(referencedAccessors).sort((a, b) => a - b)) {
    const acc = srcJson.accessors[oldIdx];
    const copy = { ...acc };
    if (copy.bufferView !== undefined) {
      copy.bufferView = oldBvToNewBv.get(copy.bufferView);
    }
    if (copy.sparse) {
      copy.sparse = {
        ...copy.sparse,
        indices: {
          ...copy.sparse.indices,
          bufferView: oldBvToNewBv.get(copy.sparse.indices.bufferView),
        },
        values: {
          ...copy.sparse.values,
          bufferView: oldBvToNewBv.get(copy.sparse.values.bufferView),
        },
      };
    }
    oldAccToNewAcc.set(oldIdx, newAccessors.length);
    newAccessors.push(copy);
  }
  for (const m of cleanedMeshes) {
    for (const p of m.primitives || []) {
      if (p.indices !== undefined) p.indices = oldAccToNewAcc.get(p.indices);
      for (const k of Object.keys(p.attributes || {})) {
        p.attributes[k] = oldAccToNewAcc.get(p.attributes[k]);
      }
    }
  }
  const cleanedSkins = (srcJson.skins || []).map((sk) => ({
    ...sk,
    ...(sk.inverseBindMatrices !== undefined
      ? { inverseBindMatrices: oldAccToNewAcc.get(sk.inverseBindMatrices) }
      : {}),
  }));

  // Pack optimized & styled images into clean bufferViews + textures
  const newImages = [];
  const newTextures = [];
  const newSamplers = [
    {
      magFilter: 9729,
      minFilter: 9987,
      wrapS: 10497,
      wrapT: 10497,
    },
  ];

  for (const oldImgIdx of Array.from(usedImageIndices).sort((a, b) => a - b)) {
    const srcImg = srcJson.images[oldImgIdx];
    const styledPath = path.join(styledImgDir, `img_${oldImgIdx}.png`);
    let imgBuf;
    if (fs.existsSync(styledPath)) {
      imgBuf = fs.readFileSync(styledPath);
    } else {
      const bv = srcJson.bufferViews[srcImg.bufferView];
      imgBuf = srcBin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    }
    const placed = appendBin(imgBuf);
    const bvIdx = newBufferViews.length;
    newBufferViews.push({
      buffer: 0,
      byteOffset: placed.byteOffset,
      byteLength: placed.byteLength,
    });
    const newImgIdx = newImages.length;
    newImages.push({
      name: srcImg.name || `tex_${oldImgIdx}`,
      mimeType: "image/png",
      bufferView: bvIdx,
    });
    const newTexIdx = newTextures.length;
    newTextures.push({
      sampler: 0,
      source: newImgIdx,
    });
    oldImgToNewTex.set(oldImgIdx, newTexIdx);
  }

  // 3. Upgrade Materials from KHR_materials_unlit -> Stylized Anime Fantasy PBR
  const newMaterials = srcJson.materials.map((m) => {
    const name = m.name || "mat";
    const oldBaseTex = m.pbrMetallicRoughness?.baseColorTexture?.index;
    const oldBaseImg = oldBaseTex !== undefined ? srcJson.textures[oldBaseTex]?.source : undefined;
    const newBaseTex = oldBaseImg !== undefined ? oldImgToNewTex.get(oldBaseImg) : undefined;

    const oldNormTex = m.normalTexture?.index;
    const oldNormImg = oldNormTex !== undefined ? srcJson.textures[oldNormTex]?.source : undefined;
    const newNormTex =
      oldNormImg !== undefined && usedImageIndices.has(oldNormImg)
        ? oldImgToNewTex.get(oldNormImg)
        : undefined;

    const isEye = name.includes("_EYE");
    const isFaceFeature = name.includes("_FACE");
    const isSkin = name.includes("_SKIN");
    const isHair = name.includes("_HAIR");
    const isShoes = name.includes("Shoes");
    const isCloth = name.includes("_CLOTH");

    let metallicFactor = 0.0;
    let roughnessFactor = 0.72;
    let emissiveFactor = [0.06, 0.06, 0.08];

    if (isEye) {
      metallicFactor = 0.0;
      roughnessFactor = 0.25;
      emissiveFactor = [0.22, 0.24, 0.28];
    } else if (isFaceFeature) {
      metallicFactor = 0.0;
      roughnessFactor = 0.65;
      emissiveFactor = [0.14, 0.13, 0.13];
    } else if (isSkin) {
      metallicFactor = 0.0;
      roughnessFactor = 0.74;
      emissiveFactor = [0.16, 0.14, 0.13];
    } else if (isHair) {
      metallicFactor = 0.08;
      roughnessFactor = 0.42;
      emissiveFactor = [0.05, 0.06, 0.1];
    } else if (isShoes) {
      metallicFactor = 0.28;
      roughnessFactor = 0.38;
      emissiveFactor = [0.02, 0.03, 0.05];
    } else if (isCloth) {
      metallicFactor = 0.14;
      roughnessFactor = 0.56;
      emissiveFactor = [0.04, 0.05, 0.08];
    }

    const outMat = {
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor,
        roughnessFactor,
        ...(newBaseTex !== undefined ? { baseColorTexture: { index: newBaseTex } } : {}),
      },
      emissiveFactor,
      doubleSided: Boolean(m.doubleSided || isHair || isCloth),
    };
    if (m.alphaMode && m.alphaMode !== "OPAQUE") {
      outMat.alphaMode = m.alphaMode;
      if (m.alphaMode === "MASK") {
        outMat.alphaCutoff = m.alphaCutoff ?? 0.5;
      }
    }
    if (newNormTex !== undefined) {
      outMat.normalTexture = { index: newNormTex, scale: isSkin ? 0.35 : 0.6 };
    }
    return outMat;
  });

  // 4. Resolve Humanoid Node Indices from VRM mapping
  const boneIndex = {};
  for (const hb of srcJson.extensions.VRM.humanoid.humanBones) {
    boneIndex[hb.bone] = hb.node;
  }
  const B = {
    hips: boneIndex.hips,
    spine: boneIndex.spine,
    chest: boneIndex.chest,
    upperChest: boneIndex.upperChest,
    neck: boneIndex.neck,
    head: boneIndex.head,
    lShoulder: boneIndex.leftShoulder,
    rShoulder: boneIndex.rightShoulder,
    lUpperArm: boneIndex.leftUpperArm,
    rUpperArm: boneIndex.rightUpperArm,
    lLowerArm: boneIndex.leftLowerArm,
    rLowerArm: boneIndex.rightLowerArm,
    lHand: boneIndex.leftHand,
    rHand: boneIndex.rightHand,
    lUpperLeg: boneIndex.leftUpperLeg,
    rUpperLeg: boneIndex.rightUpperLeg,
    lLowerLeg: boneIndex.leftLowerLeg,
    rLowerLeg: boneIndex.rightLowerLeg,
    lFoot: boneIndex.leftFoot,
    rFoot: boneIndex.rightFoot,
  };
  const hipsBindT = srcJson.nodes[B.hips].translation || [0, 1.0083, -0.0102];

  // Helper to append typed Float32 accessor
  function addFloatAccessor(values, type) {
    const f32 = new Float32Array(values);
    const placed = appendBin(Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength));
    const bvIdx = newBufferViews.length;
    newBufferViews.push({
      buffer: 0,
      byteOffset: placed.byteOffset,
      byteLength: placed.byteLength,
    });
    const compCount = type === "SCALAR" ? 1 : type === "VEC3" ? 3 : 4;
    const count = values.length / compCount;
    const acc = {
      bufferView: bvIdx,
      componentType: 5126,
      count,
      type,
    };
    if (type === "SCALAR") {
      let min = Infinity;
      let max = -Infinity;
      for (const v of values) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      acc.min = [min];
      acc.max = [max];
    }
    const accIdx = newAccessors.length;
    newAccessors.push(acc);
    return accIdx;
  }

  /**
   * Builds a real glTF 2.0 Animation object from frame timestamps & per-bone pose evaluators.
   * Zero horizontal root drift guaranteed (hips translation only varies vertically in Y!).
   */
  function buildClip(name, times, poseFn) {
    const timeAcc = addFloatAccessor(times, "SCALAR");
    const channels = [];
    const samplers = [];

    const frames = times.map((t, i) => poseFn(t, i / Math.max(1, times.length - 1)));

    // Hips vertical translation track (preserves exact bind X/Z -> zero root motion drift!)
    const hipsTranslations = [];
    for (const f of frames) {
      const dy = f.hipsDy ?? 0;
      hipsTranslations.push(hipsBindT[0], hipsBindT[1] + dy, hipsBindT[2]);
    }
    const hipsTAcc = addFloatAccessor(hipsTranslations, "VEC3");
    samplers.push({ input: timeAcc, interpolation: "LINEAR", output: hipsTAcc });
    channels.push({
      sampler: samplers.length - 1,
      target: { node: B.hips, path: "translation" },
    });

    const animatedBones = [
      "hips",
      "spine",
      "chest",
      "upperChest",
      "neck",
      "head",
      "lUpperArm",
      "rUpperArm",
      "lLowerArm",
      "rLowerArm",
      "lHand",
      "rHand",
      "lUpperLeg",
      "rUpperLeg",
      "lLowerLeg",
      "rLowerLeg",
      "lFoot",
      "rFoot",
    ];

    for (const key of animatedBones) {
      const nodeIdx = B[key];
      if (nodeIdx === undefined) continue;
      const quats = [];
      for (const f of frames) {
        const q = f[key] ?? qId();
        quats.push(q[0], q[1], q[2], q[3]);
      }
      const qAcc = addFloatAccessor(quats, "VEC4");
      samplers.push({ input: timeAcc, interpolation: "LINEAR", output: qAcc });
      channels.push({
        sampler: samplers.length - 1,
        target: { node: nodeIdx, path: "rotation" },
      });
    }

    return { name, channels, samplers };
  }

  function linspace(duration, steps) {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      out.push(Number(((duration * i) / steps).toFixed(4)));
    }
    return out;
  }

  // ── 5. ALL 11 REAL SKELETAL ANIMATION CLIPS ────────────────────────────────────────────
  const animations = [
    // 1. IDLE (2.4s loop — Heroic Anime Swordsman relaxed guard stance with breathing)
    buildClip("IDLE", linspace(2.4, 12), (_t, u) => {
      const b = Math.sin(u * Math.PI * 2);
      const b2 = Math.cos(u * Math.PI * 2);
      return {
        hipsDy: b * 0.012,
        hips: qY(0.06),
        spine: qEulerXYZ(-0.02 + b * 0.02, -0.04, 0),
        chest: qEulerXYZ(b * 0.025, -0.03, 0),
        upperChest: qX(b * 0.015),
        neck: qX(-b * 0.015),
        head: qEulerXYZ(-0.02 - b * 0.02, 0.02 * b2, 0),
        lUpperArm: qArmPose(-1, 0.06 + b * 0.03, 0.08, 0.14 + b * 0.02),
        rUpperArm: qArmPose(1, 0.14 - b * 0.03, -0.1, 0.16 + b * 0.02),
        lLowerArm: qForearmBend(-1, 0.24 + b * 0.04),
        rLowerArm: qForearmBend(1, 0.34 + b * 0.04),
        lUpperLeg: qEulerXYZ(0.03, 0.04, -0.04),
        rUpperLeg: qEulerXYZ(-0.04, -0.05, 0.04),
        lLowerLeg: qX(-0.05),
        rLowerLeg: qX(-0.06),
        lFoot: qX(0.02),
        rFoot: qX(0.06),
      };
    }),

    // 2. WALK (0.96s loop — Natural anime stride)
    buildClip("WALK", linspace(0.96, 12), (_t, u) => {
      const ph = u * Math.PI * 2;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const bounce = Math.abs(c) * 0.028 - 0.014;
      return {
        hipsDy: bounce,
        hips: qEulerXYZ(-0.04, s * 0.07, s * 0.025),
        spine: qEulerXYZ(-0.04, -s * 0.06, 0),
        chest: qEulerXYZ(-0.03, -s * 0.08, 0),
        head: qEulerXYZ(0.05, s * 0.04, 0),
        lUpperArm: qArmPose(-1, -s * 0.44, 0, 0.12),
        rUpperArm: qArmPose(1, s * 0.44, 0, 0.12),
        lLowerArm: qForearmBend(-1, 0.25 + Math.max(0, -s) * 0.26),
        rLowerArm: qForearmBend(1, 0.25 + Math.max(0, s) * 0.26),
        lUpperLeg: qX(s * 0.52),
        rUpperLeg: qX(-s * 0.52),
        lLowerLeg: qX(-Math.max(0, -s) * 0.58 - 0.06),
        rLowerLeg: qX(-Math.max(0, s) * 0.58 - 0.06),
        lFoot: qX(Math.max(0, s) * 0.18 - Math.max(0, -s) * 0.16),
        rFoot: qX(Math.max(0, -s) * 0.18 - Math.max(0, s) * 0.16),
      };
    }),

    // 3. RUN (0.62s loop — Athletic forward-leaning anime swordsman sprint)
    buildClip("RUN", linspace(0.62, 12), (_t, u) => {
      const ph = u * Math.PI * 2;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const bounce = Math.abs(c) * 0.06 - 0.045;
      return {
        hipsDy: bounce,
        hips: qEulerXYZ(-0.14, s * 0.12, s * 0.04),
        spine: qEulerXYZ(-0.1, -s * 0.1, 0),
        chest: qEulerXYZ(-0.08, -s * 0.14, 0),
        neck: qX(0.1),
        head: qEulerXYZ(0.16, s * 0.06, 0),
        lUpperArm: qArmPose(-1, -s * 0.85, 0.1, 0.18),
        rUpperArm: qArmPose(1, s * 0.85, -0.1, 0.18),
        lLowerArm: qForearmBend(-1, 1.05),
        rLowerArm: qForearmBend(1, 0.95),
        lUpperLeg: qX(s * 0.92 + 0.08),
        rUpperLeg: qX(-s * 0.92 + 0.08),
        lLowerLeg: qX(-Math.max(0, -s) * 1.12 - 0.16),
        rLowerLeg: qX(-Math.max(0, s) * 1.12 - 0.16),
        lFoot: qX(0.15 - Math.max(0, -s) * 0.35),
        rFoot: qX(0.15 - Math.max(0, s) * 0.35),
      };
    }),

    // 4. JUMP (0.55s one-shot — Crouch launch into upward anime leap)
    buildClip("JUMP", [0, 0.12, 0.28, 0.55], (_t, u) => {
      if (u <= 0.25) {
        // Launch crouch
        return {
          hipsDy: -0.14,
          hips: qX(-0.12),
          spine: qX(-0.1),
          lUpperArm: qArmPose(-1, -0.35, 0, 0.22),
          rUpperArm: qArmPose(1, -0.35, 0, 0.22),
          lLowerArm: qForearmBend(-1, 0.75),
          rLowerArm: qForearmBend(1, 0.75),
          lUpperLeg: qX(0.55),
          rUpperLeg: qX(0.55),
          lLowerLeg: qX(-0.95),
          rLowerLeg: qX(-0.95),
          lFoot: qX(0.32),
          rFoot: qX(0.32),
        };
      }
      // Rising anime leap
      const apex = Math.min(1, (u - 0.25) / 0.75);
      return {
        hipsDy: 0.06 * apex,
        hips: qX(0.06 * apex),
        spine: qX(-0.08),
        chest: qX(-0.06),
        head: qX(0.08),
        lUpperArm: qArmPose(-1, 0.85, 0.12, 0.52),
        rUpperArm: qArmPose(1, 0.75, -0.12, 0.55),
        lLowerArm: qForearmBend(-1, 0.48),
        rLowerArm: qForearmBend(1, 0.45),
        lUpperLeg: qX(0.82),
        lLowerLeg: qX(-1.15),
        rUpperLeg: qX(-0.32),
        rLowerLeg: qX(-0.42),
        lFoot: qX(-0.22),
        rFoot: qX(-0.28),
      };
    }),

    // 5. FALL (0.80s loop — Airborne descending balance pose)
    buildClip("FALL", linspace(0.8, 8), (_t, u) => {
      const sway = Math.sin(u * Math.PI * 2);
      return {
        hipsDy: 0.01 * sway,
        hips: qX(-0.08),
        spine: qX(-0.06),
        chest: qX(-0.05),
        head: qX(-0.12),
        lUpperArm: qArmPose(-1, 0.42 + sway * 0.08, 0.1, 0.72),
        rUpperArm: qArmPose(1, 0.42 - sway * 0.08, -0.1, 0.72),
        lLowerArm: qForearmBend(-1, 0.35),
        rLowerArm: qForearmBend(1, 0.35),
        lUpperLeg: qX(0.32 + sway * 0.06),
        lLowerLeg: qX(-0.62),
        rUpperLeg: qX(-0.18 - sway * 0.06),
        rLowerLeg: qX(-0.42),
        lFoot: qX(-0.25),
        rFoot: qX(-0.2),
      };
    }),

    // 6. LAND (0.36s one-shot — Knee-absorption landing recovering smoothly to guard)
    buildClip("LAND", [0, 0.11, 0.24, 0.36], (_t, u) => {
      const impact = Math.sin(Math.min(1, u * 1.35) * Math.PI);
      return {
        hipsDy: -0.16 * impact,
        hips: qX(-0.14 * impact),
        spine: qX(-0.12 * impact),
        chest: qX(-0.08 * impact),
        head: qX(0.14 * impact),
        lUpperArm: qArmPose(-1, 0.15 - 0.3 * impact, 0, 0.16 + 0.28 * impact),
        rUpperArm: qArmPose(1, 0.2 - 0.25 * impact, 0, 0.18 + 0.28 * impact),
        lLowerArm: qForearmBend(-1, 0.3 + 0.4 * impact),
        rLowerArm: qForearmBend(1, 0.35 + 0.35 * impact),
        lUpperLeg: qX(0.62 * impact),
        rUpperLeg: qX(0.54 * impact),
        lLowerLeg: qX(-1.05 * impact),
        rLowerLeg: qX(-0.95 * impact),
        lFoot: qX(0.36 * impact),
        rFoot: qX(0.32 * impact),
      };
    }),

    // 7. ATTACK (0.48s one-shot — Diagonal right-to-left sword slash, ZERO root drift)
    buildClip("ATTACK", [0, 0.12, 0.24, 0.36, 0.48], (_t, u) => {
      // Windup (0..0.25) -> Fast diagonal cleave (0.25..0.55) -> Follow-through & recover (0.55..1)
      let yaw = 0;
      let pitch = 0;
      let rSwing = 0.14;
      let rSpread = 0.16;
      let rTwist = -0.1;
      let rElbow = 0.34;
      let lSwing = 0.06;
      if (u <= 0.26) {
        const k = u / 0.26;
        yaw = -0.52 * k;
        pitch = 0.1 * k;
        rSwing = 0.14 + 1.55 * k;
        rSpread = 0.16 + 0.55 * k;
        rTwist = -0.55 * k;
        rElbow = 0.34 + 0.42 * k;
        lSwing = 0.28 * k;
      } else if (u <= 0.56) {
        const k = (u - 0.26) / 0.3;
        yaw = -0.52 + 1.24 * k;
        pitch = 0.1 - 0.34 * k;
        rSwing = 1.69 - 1.55 * k;
        rSpread = 0.71 - 0.55 * k;
        rTwist = -0.55 + 1.35 * k;
        rElbow = 0.76 - 0.52 * k;
        lSwing = 0.28 - 0.72 * k;
      } else {
        const k = (u - 0.56) / 0.44;
        yaw = 0.72 * (1 - k);
        pitch = -0.24 * (1 - k);
        rSwing = 0.14;
        rSpread = 0.16;
        rTwist = 0.8 * (1 - k) - 0.1 * k;
        rElbow = 0.24 + 0.1 * k;
        lSwing = -0.44 * (1 - k) + 0.06 * k;
      }
      return {
        hipsDy: -0.05 * Math.sin(u * Math.PI),
        hips: qEulerXYZ(pitch * 0.3, yaw * 0.45, 0),
        spine: qEulerXYZ(pitch * 0.4, yaw * 0.35, 0),
        chest: qEulerXYZ(pitch * 0.3, yaw * 0.45, 0),
        head: qY(-yaw * 0.55),
        rUpperArm: qArmPose(1, rSwing, rTwist, rSpread),
        rLowerArm: qForearmBend(1, rElbow),
        rHand: qEulerXYZ(0.25, 0, -0.18),
        lUpperArm: qArmPose(-1, lSwing, 0.2, 0.26),
        lLowerArm: qForearmBend(-1, 0.65),
        lUpperLeg: qX(0.32 * Math.sin(u * Math.PI)),
        rUpperLeg: qX(-0.24 * Math.sin(u * Math.PI)),
        lLowerLeg: qX(-0.42 * Math.sin(u * Math.PI)),
        rLowerLeg: qX(-0.18 * Math.sin(u * Math.PI)),
      };
    }),

    // 8. ATTACK_2 (0.52s one-shot — Reverse horizontal cross-slash left-to-right, ZERO root drift)
    buildClip("ATTACK_2", [0, 0.13, 0.27, 0.4, 0.52], (_t, u) => {
      let yaw = 0;
      let rSwing = 0.2;
      let rTwist = 0;
      let rSpread = 0.25;
      let rElbow = 0.35;
      if (u <= 0.28) {
        const k = u / 0.28;
        yaw = 0.62 * k;
        rSwing = 0.2 + 0.85 * k;
        rTwist = 0.85 * k;
        rSpread = 0.2 + 0.2 * k;
        rElbow = 0.35 + 0.55 * k;
      } else if (u <= 0.62) {
        const k = (u - 0.28) / 0.34;
        yaw = 0.62 - 1.38 * k;
        rSwing = 1.05 - 0.45 * k;
        rTwist = 0.85 - 1.65 * k;
        rSpread = 0.4 + 0.45 * k;
        rElbow = 0.9 - 0.65 * k;
      } else {
        const k = (u - 0.62) / 0.38;
        yaw = -0.76 * (1 - k);
        rSwing = 0.6 * (1 - k) + 0.14 * k;
        rTwist = -0.8 * (1 - k) - 0.1 * k;
        rSpread = 0.85 * (1 - k) + 0.16 * k;
        rElbow = 0.25 + 0.1 * k;
      }
      return {
        hipsDy: -0.06 * Math.sin(u * Math.PI),
        hips: qY(yaw * 0.4),
        spine: qEulerXYZ(-0.08 * Math.sin(u * Math.PI), yaw * 0.4, 0),
        chest: qEulerXYZ(-0.08 * Math.sin(u * Math.PI), yaw * 0.5, 0),
        head: qY(-yaw * 0.5),
        rUpperArm: qArmPose(1, rSwing, rTwist, rSpread),
        rLowerArm: qForearmBend(1, rElbow),
        lUpperArm: qArmPose(-1, -0.35 * Math.sin(u * Math.PI), 0, 0.32),
        lLowerArm: qForearmBend(-1, 0.55),
        lUpperLeg: qX(-0.22 * Math.sin(u * Math.PI)),
        rUpperLeg: qX(0.36 * Math.sin(u * Math.PI)),
        lLowerLeg: qX(-0.24 * Math.sin(u * Math.PI)),
        rLowerLeg: qX(-0.46 * Math.sin(u * Math.PI)),
      };
    }),

    // 9. SKILL (0.65s one-shot — Heroic Crescent Aether Cleave, ZERO root drift)
    buildClip("SKILL", [0, 0.16, 0.3, 0.45, 0.65], (_t, u) => {
      let pitch = 0;
      let yaw = 0;
      let rSwing = 0.14;
      let lSwing = 0.06;
      let rSpread = 0.18;
      let rTwist = 0;
      let hipsDy = 0;
      if (u <= 0.28) {
        const k = u / 0.28;
        hipsDy = 0.04 * k;
        pitch = 0.22 * k;
        yaw = -0.35 * k;
        rSwing = 0.14 + 2.35 * k;
        lSwing = 0.06 + 1.95 * k;
        rSpread = 0.18 + 0.42 * k;
      } else if (u <= 0.58) {
        const k = (u - 0.28) / 0.3;
        hipsDy = 0.04 - 0.14 * k;
        pitch = 0.22 - 0.58 * k;
        yaw = -0.35 + 1.05 * k;
        rSwing = 2.49 - 2.3 * k;
        lSwing = 2.01 - 2.25 * k;
        rSpread = 0.6 - 0.35 * k;
        rTwist = 0.72 * k;
      } else {
        const k = (u - 0.58) / 0.42;
        hipsDy = -0.1 * (1 - k);
        pitch = -0.36 * (1 - k);
        yaw = 0.7 * (1 - k);
        rSwing = 0.19 * (1 - k) + 0.14 * k;
        lSwing = -0.24 * (1 - k) + 0.06 * k;
        rSpread = 0.25 * (1 - k) + 0.16 * k;
        rTwist = 0.72 * (1 - k);
      }
      return {
        hipsDy,
        hips: qEulerXYZ(pitch * 0.25, yaw * 0.4, 0),
        spine: qEulerXYZ(pitch * 0.4, yaw * 0.35, 0),
        chest: qEulerXYZ(pitch * 0.4, yaw * 0.45, 0),
        head: qEulerXYZ(-pitch * 0.3, -yaw * 0.4, 0),
        rUpperArm: qArmPose(1, rSwing, rTwist, rSpread),
        rLowerArm: qForearmBend(1, 0.32),
        lUpperArm: qArmPose(-1, lSwing, -rTwist * 0.5, 0.34),
        lLowerArm: qForearmBend(-1, 0.48),
        lUpperLeg: qX(0.45 * Math.sin(u * Math.PI)),
        rUpperLeg: qX(-0.32 * Math.sin(u * Math.PI)),
        lLowerLeg: qX(-0.62 * Math.sin(u * Math.PI)),
        rLowerLeg: qX(-0.28 * Math.sin(u * Math.PI)),
      };
    }),

    // 10. HURT (0.36s one-shot — Crisp backward stagger recoil)
    buildClip("HURT", [0, 0.1, 0.22, 0.36], (_t, u) => {
      const r = Math.sin(u * Math.PI);
      return {
        hipsDy: -0.05 * r,
        hips: qX(0.12 * r),
        spine: qX(0.22 * r),
        chest: qX(0.2 * r),
        head: qX(0.26 * r),
        lUpperArm: qArmPose(-1, -0.25 * r, 0, 0.16 + 0.42 * r),
        rUpperArm: qArmPose(1, -0.2 * r, 0, 0.18 + 0.42 * r),
        lLowerArm: qForearmBend(-1, 0.4 + 0.3 * r),
        rLowerArm: qForearmBend(1, 0.4 + 0.3 * r),
        lUpperLeg: qX(0.18 * r),
        rUpperLeg: qX(-0.14 * r),
        lLowerLeg: qX(-0.35 * r),
        rLowerLeg: qX(-0.22 * r),
      };
    }),

    // 11. DEAD (0.85s one-shot — Dramatic knee-drop and collapse onto ground, holds final pose)
    buildClip("DEAD", [0, 0.25, 0.55, 0.85], (_t, u) => {
      if (u <= 0.35) {
        const k = u / 0.35;
        return {
          hipsDy: -0.32 * k,
          hips: qX(0.24 * k),
          spine: qX(0.2 * k),
          chest: qX(0.18 * k),
          head: qX(0.28 * k),
          lUpperArm: qArmPose(-1, 0.2 * k, 0, 0.35 * k),
          rUpperArm: qArmPose(1, 0.2 * k, 0, 0.35 * k),
          lLowerArm: qForearmBend(-1, 0.5 * k),
          rLowerArm: qForearmBend(1, 0.5 * k),
          lUpperLeg: qX(0.65 * k),
          rUpperLeg: qX(0.55 * k),
          lLowerLeg: qX(-1.35 * k),
          rLowerLeg: qX(-1.25 * k),
        };
      }
      const k = Math.min(1, (u - 0.35) / 0.65);
      const ease = k * k * (3 - 2 * k);
      return {
        hipsDy: -0.32 - 0.56 * ease,
        hips: qEulerXYZ(0.24 + 1.24 * ease, 0.1 * ease, 0.14 * ease),
        spine: qX(0.2 - 0.1 * ease),
        chest: qX(0.18 - 0.08 * ease),
        head: qEulerXYZ(0.28 - 0.14 * ease, 0.25 * ease, 0.18 * ease),
        lUpperArm: qArmPose(-1, 0.2 + 0.45 * ease, 0.1, 0.35 + 0.65 * ease),
        rUpperArm: qArmPose(1, 0.2 + 0.35 * ease, -0.1, 0.35 + 0.65 * ease),
        lLowerArm: qForearmBend(-1, 0.5 - 0.22 * ease),
        rLowerArm: qForearmBend(1, 0.5 - 0.25 * ease),
        lUpperLeg: qEulerXYZ(0.65 - 0.72 * ease, 0, -0.16 * ease),
        rUpperLeg: qEulerXYZ(0.55 - 0.62 * ease, 0, 0.16 * ease),
        lLowerLeg: qX(-1.35 + 1.15 * ease),
        rLowerLeg: qX(-1.25 + 1.05 * ease),
      };
    }),
  ];

  // 6. Assemble pure glTF 2.0 JSON (strip VRM extensions & VRM-only secondary spring node)
  const outBin = Buffer.concat(newBinChunks);
  const outJson = {
    asset: {
      version: "2.0",
      generator: "INFINITE-REALM-ONLINE Task 019-B Anime Character Pipeline (Base: Pixiv VRoid HairSample_Male CC0)",
      copyright: "Base mesh/skeleton CC0-1.0 (Pixiv VRoid Studio Sample); Outfit PBR styling & 11 skeletal animations authored for INFINITE REALM ONLINE (CC0-1.0)",
    },
    scene: 0,
    scenes: srcJson.scenes,
    nodes: srcJson.nodes,
    meshes: cleanedMeshes,
    skins: cleanedSkins,
    materials: newMaterials,
    textures: newTextures,
    images: newImages,
    samplers: newSamplers,
    accessors: newAccessors,
    bufferViews: newBufferViews,
    buffers: [{ byteLength: outBin.length }],
    animations,
  };

  let jsonBytes = Buffer.from(JSON.stringify(outJson), "utf8");
  const jsonRem = jsonBytes.length % 4;
  if (jsonRem !== 0) {
    jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(4 - jsonRem, 0x20)]);
  }

  const totalLen = 12 + 8 + jsonBytes.length + 8 + outBin.length;
  const header = Buffer.alloc(12);
  header.write("glTF", 0, 4, "ascii");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonChunkHdr = Buffer.alloc(8);
  jsonChunkHdr.writeUInt32LE(jsonBytes.length, 0);
  jsonChunkHdr.writeUInt32LE(0x4e4f534a, 4); // JSON

  const binChunkHdr = Buffer.alloc(8);
  binChunkHdr.writeUInt32LE(outBin.length, 0);
  binChunkHdr.writeUInt32LE(0x004e4942, 4); // BIN

  fs.mkdirSync(path.dirname(OUT_GLB), { recursive: true });
  fs.writeFileSync(OUT_GLB, Buffer.concat([header, jsonChunkHdr, jsonBytes, binChunkHdr, outBin]));

  let tris = 0;
  for (const m of outJson.meshes) {
    for (const p of m.primitives) {
      if (p.indices !== undefined) tris += outJson.accessors[p.indices].count / 3;
    }
  }
  console.log("Built:", OUT_GLB);
  console.log(`Size: ${(totalLen / 1024 / 1024).toFixed(2)} MB (${totalLen} bytes)`);
  console.log(`Triangles: ${Math.round(tris)} | Meshes: ${outJson.meshes.length} | Materials: ${outJson.materials.length} | Images: ${outJson.images.length}`);
  console.log(`Animations (${outJson.animations.length}): ${outJson.animations.map((a) => a.name).join(", ")}`);
}

main();
