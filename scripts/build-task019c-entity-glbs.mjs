/**
 * Deterministic glTF 2.0 Asset Builder for Task 019-C (INFINITE REALM ONLINE).
 * Builds 7 legally licensed (100% CC0-1.0) production GLB assets:
 *   1. apps/web/public/assets/npcs/npc_aeliana_guide.glb         (Pixiv VRoid HairSample_Female.vrm CC0 + 1K PBR + 5 NPC skeletal clips)
 *   2. apps/web/public/assets/npcs/npc_blacksmith.glb            (KayKit Adventurers Barbarian.glb CC0 + forge palette + 5 NPC clips)
 *   3. apps/web/public/assets/npcs/npc_scholar.glb               (KayKit Adventurers Mage.glb CC0 + spellbook & staff + 5 NPC clips)
 *   4. apps/web/public/assets/monsters/monster_forest_wolf.glb   (Quaternius Ultimate Animated Animals Wolf.glb CC0 + 6 beast clips)
 *   5. apps/web/public/assets/monsters/monster_skeleton_warrior.glb (KayKit Skeleton_Warrior + Blade + Large Shield CC0 + 6 clips)
 *   6. apps/web/public/assets/monsters/monster_elite_skeleton.glb   (KayKit Skeleton_Mage + Staff CC0 + abyssal elite palette + 6 clips)
 *   7. apps/web/public/assets/bosses/boss_ancient_ruin_guardian.glb (KayKit Knight + 2H Sword + Spike Shield CC0 + ancient stone/bronze + 10 clips)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const SRC_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/scratch/task019c_candidates";
const WORK_DIR =
  "C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/scratch/task019c_work";
const ASSETS_ROOT = "C:/Projects/INFINITE-REALM-ONLINE/apps/web/public/assets";
const TEX_SCRIPT = "C:/Projects/INFINITE-REALM-ONLINE/scripts/process-task019c-textures.ps1";

fs.mkdirSync(WORK_DIR, { recursive: true });
fs.mkdirSync(path.join(ASSETS_ROOT, "npcs"), { recursive: true });
fs.mkdirSync(path.join(ASSETS_ROOT, "monsters"), { recursive: true });
fs.mkdirSync(path.join(ASSETS_ROOT, "bosses"), { recursive: true });

// ── Binary GLB I/O Helpers ─────────────────────────────────────────────────────────────
function pad4(buf, fill = 0) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem, fill)]);
}

function readGlb(filePath) {
  const raw = fs.readFileSync(filePath);
  if (raw.toString("ascii", 0, 4) !== "glTF") {
    throw new Error(`Not a valid GLB file: ${filePath}`);
  }
  const jsonLen = raw.readUInt32LE(12);
  const json = JSON.parse(raw.toString("utf8", 20, 20 + jsonLen));
  const binHeaderOff = 20 + jsonLen;
  const binLen = raw.readUInt32LE(binHeaderOff);
  const bin = raw.subarray(binHeaderOff + 8, binHeaderOff + 8 + binLen);
  return { json, bin };
}

function writeGlb(outPath, jsonObj, binBuf) {
  const paddedBin = pad4(binBuf, 0);
  jsonObj.buffers = [{ byteLength: paddedBin.length }];
  const jsonBuf = pad4(Buffer.from(JSON.stringify(jsonObj), "utf8"), 0x20);
  const totalLen = 12 + 8 + jsonBuf.length + 8 + paddedBin.length;
  const out = Buffer.alloc(totalLen);
  out.write("glTF", 0, 4, "ascii");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16); // JSON
  jsonBuf.copy(out, 20);
  const binOff = 20 + jsonBuf.length;
  out.writeUInt32LE(paddedBin.length, binOff);
  out.writeUInt32LE(0x004e4942, binOff + 4); // BIN
  paddedBin.copy(out, binOff + 8);
  fs.writeFileSync(outPath, out);
  return out.length;
}

/**
 * Re-packs a glTF document's referenced accessors, bufferViews, and images into a single clean GLB.
 * Unreferenced animations, stripped props, and unused textures are automatically garbage-collected.
 */
function repackAndWriteGlb(outPath, json, srcBin, imageOverrides = new Map()) {
  const usedAccessors = new Set();
  const usedMeshes = new Set();

  // Traverse live scene graph to find live meshes & skins
  const liveNodes = new Set();
  const visitNode = (idx) => {
    if (idx == null || liveNodes.has(idx)) return;
    liveNodes.add(idx);
    const n = json.nodes[idx];
    if (!n) return;
    if (n.mesh != null) usedMeshes.add(n.mesh);
    if (Array.isArray(n.children)) {
      for (const c of n.children) visitNode(c);
    }
  };
  for (const sc of json.scenes || []) {
    for (const ni of sc.nodes || []) visitNode(ni);
  }
  // Ensure skin joints & skeletons remain visited
  for (const sk of json.skins || []) {
    if (sk.skeleton != null) visitNode(sk.skeleton);
    for (const j of sk.joints || []) visitNode(j);
    if (sk.inverseBindMatrices != null) usedAccessors.add(sk.inverseBindMatrices);
  }

  for (const mi of usedMeshes) {
    const m = json.meshes[mi];
    for (const p of m.primitives || []) {
      if (p.indices != null) usedAccessors.add(p.indices);
      for (const ai of Object.values(p.attributes || {})) usedAccessors.add(ai);
      if (Array.isArray(p.targets)) {
        for (const t of p.targets) {
          for (const ai of Object.values(t)) usedAccessors.add(ai);
        }
      }
    }
  }

  for (const anim of json.animations || []) {
    for (const s of anim.samplers || []) {
      if (s.input != null) usedAccessors.add(s.input);
      if (s.output != null) usedAccessors.add(s.output);
    }
  }

  // Build new binary buffer: copy ONLY referenced bufferViews
  const chunks = [];
  let cursor = 0;
  const appendBytes = (buf) => {
    const padded = pad4(buf, 0);
    const offset = cursor;
    chunks.push(padded);
    cursor += padded.length;
    return { byteOffset: offset, byteLength: buf.length };
  };

  const newBufferViews = [];
  const oldBvToNewBv = new Map();
  const copyBv = (oldBvIdx) => {
    if (oldBvToNewBv.has(oldBvIdx)) return oldBvToNewBv.get(oldBvIdx);
    const oldBv = json.bufferViews[oldBvIdx];
    const start = oldBv.byteOffset || 0;
    const slice = srcBin.subarray(start, start + oldBv.byteLength);
    const placed = appendBytes(slice);
    const nbv = {
      buffer: 0,
      byteOffset: placed.byteOffset,
      byteLength: placed.byteLength,
    };
    if (oldBv.byteStride != null) nbv.byteStride = oldBv.byteStride;
    if (oldBv.target != null) nbv.target = oldBv.target;
    const newIdx = newBufferViews.length;
    newBufferViews.push(nbv);
    oldBvToNewBv.set(oldBvIdx, newIdx);
    return newIdx;
  };

  const newAccessors = [];
  const oldAccToNewAcc = new Map();
  for (const oldAi of Array.from(usedAccessors).sort((a, b) => a - b)) {
    const acc = { ...json.accessors[oldAi] };
    if (acc.bufferView != null) {
      acc.bufferView = copyBv(acc.bufferView);
    }
    if (acc.sparse) {
      acc.sparse = JSON.parse(JSON.stringify(acc.sparse));
      acc.sparse.indices.bufferView = copyBv(acc.sparse.indices.bufferView);
      acc.sparse.values.bufferView = copyBv(acc.sparse.values.bufferView);
    }
    const newIdx = newAccessors.length;
    newAccessors.push(acc);
    oldAccToNewAcc.set(oldAi, newIdx);
  }

  // Remap meshes (keep mesh array indices or compact cleanly)
  const newMeshes = [];
  const oldMeshToNewMesh = new Map();
  for (const oldMi of Array.from(usedMeshes).sort((a, b) => a - b)) {
    const m = JSON.parse(JSON.stringify(json.meshes[oldMi]));
    for (const p of m.primitives || []) {
      if (p.indices != null) p.indices = oldAccToNewAcc.get(p.indices);
      for (const [k, ai] of Object.entries(p.attributes || {})) {
        p.attributes[k] = oldAccToNewAcc.get(ai);
      }
      if (Array.isArray(p.targets)) {
        for (const t of p.targets) {
          for (const [k, ai] of Object.entries(t)) t[k] = oldAccToNewAcc.get(ai);
        }
      }
    }
    const newIdx = newMeshes.length;
    newMeshes.push(m);
    oldMeshToNewMesh.set(oldMi, newIdx);
  }

  const newNodes = json.nodes.map((n, idx) => {
    if (!liveNodes.has(idx)) return { name: n.name || `unused_${idx}` };
    const copy = { ...n };
    if (copy.mesh != null) copy.mesh = oldMeshToNewMesh.get(copy.mesh);
    return copy;
  });

  const newSkins = (json.skins || []).map((sk) => {
    const copy = { ...sk };
    if (copy.inverseBindMatrices != null) {
      copy.inverseBindMatrices = oldAccToNewAcc.get(copy.inverseBindMatrices);
    }
    return copy;
  });

  const newAnimations = (json.animations || []).map((anim) => ({
    name: anim.name,
    channels: anim.channels.filter((ch) => ch.target.node == null || liveNodes.has(ch.target.node)),
    samplers: anim.samplers.map((s) => ({
      ...s,
      input: oldAccToNewAcc.get(s.input),
      output: oldAccToNewAcc.get(s.output),
    })),
  }));

  // Copy images (only those referenced by textures)
  const usedImages = new Set();
  for (const tex of json.textures || []) {
    if (tex.source != null) usedImages.add(tex.source);
  }
  const newImages = [];
  const oldImgToNewImg = new Map();
  for (const oldIi of Array.from(usedImages).sort((a, b) => a - b)) {
    const img = { ...json.images[oldIi] };
    let bytes;
    if (imageOverrides.has(oldIi)) {
      bytes = fs.readFileSync(imageOverrides.get(oldIi));
      img.mimeType = "image/png";
    } else if (img.bufferView != null) {
      const bv = json.bufferViews[img.bufferView];
      bytes = srcBin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    } else {
      throw new Error(`Unsupported external image ${oldIi} in ${outPath}`);
    }
    const placed = appendBytes(bytes);
    const bvIdx = newBufferViews.length;
    newBufferViews.push({
      buffer: 0,
      byteOffset: placed.byteOffset,
      byteLength: placed.byteLength,
    });
    delete img.uri;
    img.bufferView = bvIdx;
    const newIdx = newImages.length;
    newImages.push(img);
    oldImgToNewImg.set(oldIi, newIdx);
  }

  const newTextures = (json.textures || []).map((tex) => ({
    ...tex,
    source: tex.source != null ? oldImgToNewImg.get(tex.source) : undefined,
  }));

  const outJson = {
    asset: { version: "2.0", generator: "INFINITE-REALM-ONLINE Task-019C Asset Pipeline" },
    scene: json.scene ?? 0,
    scenes: json.scenes,
    nodes: newNodes,
    meshes: newMeshes,
    materials: json.materials,
    accessors: newAccessors,
    bufferViews: newBufferViews,
  };
  if (newSkins.length > 0) outJson.skins = newSkins;
  if (newAnimations.length > 0) outJson.animations = newAnimations;
  if (newTextures.length > 0) outJson.textures = newTextures;
  if (newImages.length > 0) outJson.images = newImages;
  if (json.samplers && json.samplers.length > 0) outJson.samplers = json.samplers;

  const binBuf = Buffer.concat(chunks);
  const byteSize = writeGlb(outPath, outJson, binBuf);

  // Compute exact stats
  let tris = 0;
  for (const m of newMeshes) {
    for (const p of m.primitives || []) {
      if (p.indices != null) tris += Math.floor((newAccessors[p.indices]?.count || 0) / 3);
      else if (p.attributes?.POSITION != null) tris += Math.floor((newAccessors[p.attributes.POSITION]?.count || 0) / 3);
    }
  }
  return {
    outPath,
    sizeKB: +(byteSize / 1024).toFixed(1),
    meshes: newMeshes.length,
    triangles: tris,
    materials: (json.materials || []).length,
    images: newImages.length,
    bones: newSkins[0]?.joints?.length ?? 0,
    animations: newAnimations.map((a) => a.name),
  };
}

/**
 * Merges a standalone KayKit .gltf + .bin weapon mesh into a target GLB document and parents it to `slotNodeName`.
 */
function attachGltfWeaponToSlot(targetDoc, weaponGltfPath, slotNodeName, materialIndex = 0) {
  const wJson = JSON.parse(fs.readFileSync(weaponGltfPath, "utf8"));
  const wBinPath = path.join(path.dirname(weaponGltfPath), wJson.buffers[0].uri);
  const wBin = fs.readFileSync(wBinPath);

  const slotIdx = targetDoc.json.nodes.findIndex((n) => n.name === slotNodeName);
  if (slotIdx < 0) {
    throw new Error(`Slot node "${slotNodeName}" not found in target GLB`);
  }

  // Append wBin onto targetDoc.bin (4-byte aligned)
  const baseBinOffset = pad4(targetDoc.bin, 0).length;
  targetDoc.bin = Buffer.concat([pad4(targetDoc.bin, 0), pad4(wBin, 0)]);

  const bvOffset = targetDoc.json.bufferViews.length;
  for (const bv of wJson.bufferViews) {
    targetDoc.json.bufferViews.push({
      ...bv,
      buffer: 0,
      byteOffset: baseBinOffset + (bv.byteOffset || 0),
    });
  }

  const accOffset = targetDoc.json.accessors.length;
  for (const acc of wJson.accessors) {
    targetDoc.json.accessors.push({
      ...acc,
      bufferView: acc.bufferView != null ? bvOffset + acc.bufferView : undefined,
    });
  }

  const meshOffset = targetDoc.json.meshes.length;
  for (const m of wJson.meshes) {
    targetDoc.json.meshes.push({
      name: m.name,
      primitives: m.primitives.map((p) => ({
        attributes: Object.fromEntries(
          Object.entries(p.attributes).map(([k, v]) => [k, accOffset + v]),
        ),
        indices: p.indices != null ? accOffset + p.indices : undefined,
        material: materialIndex,
        mode: p.mode,
      })),
    });
  }

  const wNode = wJson.nodes[0];
  const newNodeIdx = targetDoc.json.nodes.length;
  targetDoc.json.nodes.push({
    name: wNode.name || path.basename(weaponGltfPath, ".gltf"),
    mesh: meshOffset + (wNode.mesh ?? 0),
    translation: wNode.translation,
    rotation: wNode.rotation,
    scale: wNode.scale,
  });

  const slotNode = targetDoc.json.nodes[slotIdx];
  slotNode.children = [...(slotNode.children || []), newNodeIdx];
}

function removeChildNodesByName(json, namesToRemove) {
  const nameSet = new Set(namesToRemove);
  const removeIndices = new Set();
  json.nodes.forEach((n, idx) => {
    if (nameSet.has(n.name)) removeIndices.add(idx);
  });
  for (const n of json.nodes) {
    if (Array.isArray(n.children)) {
      n.children = n.children.filter((c) => !removeIndices.has(c));
    }
  }
}

function pruneAndRenameAnimations(json, clipMapping) {
  const byName = new Map();
  for (const a of json.animations || []) {
    byName.set(a.name, a);
  }
  const kept = [];
  for (const [canonicalName, sourceName] of Object.entries(clipMapping)) {
    const src = byName.get(sourceName);
    if (!src) {
      throw new Error(`Required animation clip "${sourceName}" not found! Available: ${(json.animations || []).map((x) => x.name).join(", ")}`);
    }
    kept.push({
      name: canonicalName,
      channels: src.channels,
      samplers: src.samplers,
    });
  }
  json.animations = kept;
}

function extractImageTo(doc, imgIdx, outPath) {
  const bv = doc.json.bufferViews[doc.json.images[imgIdx].bufferView];
  fs.writeFileSync(outPath, doc.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength));
}

// ── Quaternion Math for Aeliana (VRoid J_Bip_* Skeletal Animations) ────────────────────
function qId() { return [0, 0, 0, 1]; }
function qAxisAngle(ax, ay, az, rad) {
  const h = rad * 0.5, s = Math.sin(h), c = Math.cos(h);
  return [ax * s, ay * s, az * s, c];
}
function qX(r) { return qAxisAngle(1, 0, 0, r); }
function qY(r) { return qAxisAngle(0, 1, 0, r); }
function qZ(r) { return qAxisAngle(0, 0, 1, r); }
function qMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  const x = aw * bx + ax * bw + ay * bz - az * by;
  const y = aw * by - ax * bz + ay * bw + az * bx;
  const z = aw * bz + ax * by - ay * bx + az * bw;
  const w = aw * bw - ax * bx - ay * by - az * bz;
  const l = Math.hypot(x, y, z, w) || 1;
  return [x / l, y / l, z / l, w / l];
}
function qEulerXYZ(rx = 0, ry = 0, rz = 0) { return qMul(qZ(rz), qMul(qY(ry), qX(rx))); }
function qArmPose(side, swingForwardX, twistY = 0, spreadOutZ = 0) {
  const restRollZ = side < 0 ? 1.24 - spreadOutZ : -1.24 + spreadOutZ;
  return qMul(qMul(qY(twistY), qX(swingForwardX)), qZ(restRollZ));
}
function qForearmBend(side, bendForwardRad, pronateX = 0) {
  return qMul(qY(side < 0 ? -bendForwardRad : bendForwardRad), qX(pronateX));
}

function buildAelianaAnimations(doc) {
  const nodeIndexByName = new Map();
  doc.json.nodes.forEach((n, i) => nodeIndexByName.set(n.name, i));

  const appendTypedArray = (f32, type, minMax = false) => {
    const raw = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
    const paddedBase = pad4(doc.bin, 0);
    const offset = paddedBase.length;
    doc.bin = Buffer.concat([paddedBase, pad4(raw, 0)]);
    const bvIdx = doc.json.bufferViews.length;
    doc.json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: raw.length });
    const count = type === "SCALAR" ? f32.length : type === "VEC3" ? f32.length / 3 : f32.length / 4;
    const acc = { bufferView: bvIdx, componentType: 5126, count, type };
    if (minMax && type === "SCALAR") {
      acc.min = [Math.min(...f32)];
      acc.max = [Math.max(...f32)];
    }
    const accIdx = doc.json.accessors.length;
    doc.json.accessors.push(acc);
    return accIdx;
  };

  const hipsNode = doc.json.nodes[nodeIndexByName.get("J_Bip_C_Hips")];
  const baseHipsY = hipsNode?.translation?.[1] ?? 0.92;
  const baseHipsX = hipsNode?.translation?.[0] ?? 0;
  const baseHipsZ = hipsNode?.translation?.[2] ?? 0;

  const makeClip = (name, duration, steps, poseFn) => {
    const times = new Float32Array(steps);
    for (let i = 0; i < steps; i++) times[i] = (duration * i) / (steps - 1);
    const timeAcc = appendTypedArray(times, "SCALAR", true);

    const tracks = new Map(); // key `${bone}|${path}` -> values[]
    for (let i = 0; i < steps; i++) {
      const p = i / (steps - 1);
      const pose = poseFn(p);
      for (const [bone, val] of Object.entries(pose.rot || {})) {
        const key = `${bone}|rotation`;
        if (!tracks.has(key)) tracks.set(key, []);
        tracks.get(key).push(...val);
      }
      if (pose.hipsYOffset !== undefined) {
        const key = "J_Bip_C_Hips|translation";
        if (!tracks.has(key)) tracks.set(key, []);
        tracks.get(key).push(baseHipsX, baseHipsY + pose.hipsYOffset, baseHipsZ);
      }
    }

    const channels = [];
    const samplers = [];
    for (const [key, vals] of tracks.entries()) {
      const [bone, animPath] = key.split("|");
      const nodeIdx = nodeIndexByName.get(bone);
      if (nodeIdx == null) continue;
      const outAcc = appendTypedArray(new Float32Array(vals), animPath === "translation" ? "VEC3" : "VEC4", false);
      const sIdx = samplers.length;
      samplers.push({ input: timeAcc, interpolation: "LINEAR", output: outAcc });
      channels.push({ sampler: sIdx, target: { node: nodeIdx, path: animPath } });
    }
    return { name, channels, samplers };
  };

  doc.json.animations = [
    // 1. IDLE: Calm, friendly Aethelgard guide breathing & slight gentle sway
    makeClip("IDLE", 2.8, 17, (p) => {
      const s = Math.sin(p * Math.PI * 2);
      const c = Math.cos(p * Math.PI * 2);
      return {
        hipsYOffset: s * 0.008,
        rot: {
          J_Bip_C_Hips: qEulerXYZ(0, c * 0.025, 0),
          J_Bip_C_Spine: qEulerXYZ(0.02 + s * 0.018, 0, 0),
          J_Bip_C_Chest: qEulerXYZ(-0.02 - s * 0.015, 0, 0),
          J_Bip_C_Head: qEulerXYZ(0.02 + s * 0.02, c * 0.05, 0),
          J_Bip_L_UpperArm: qArmPose(-1, 0.14 + s * 0.03, 0.06, 0.06),
          J_Bip_L_LowerArm: qForearmBend(-1, 0.32 + s * 0.04),
          J_Bip_R_UpperArm: qArmPose(1, 0.14 - s * 0.03, -0.06, 0.06),
          J_Bip_R_LowerArm: qForearmBend(1, 0.32 - s * 0.04),
          J_Bip_L_UpperLeg: qEulerXYZ(-0.02, 0.04, 0.02),
          J_Bip_R_UpperLeg: qEulerXYZ(-0.02, -0.04, -0.02),
          J_Bip_L_LowerLeg: qEulerXYZ(0.04, 0, 0),
          J_Bip_R_LowerLeg: qEulerXYZ(0.04, 0, 0),
        },
      };
    }),
    // 2. WALK: Graceful fantasy walk cycle
    makeClip("WALK", 1.1, 17, (p) => {
      const a = p * Math.PI * 2;
      const s = Math.sin(a);
      const lift = Math.abs(Math.sin(a)) * 0.022;
      return {
        hipsYOffset: lift - 0.01,
        rot: {
          J_Bip_C_Hips: qEulerXYZ(0, s * 0.07, 0),
          J_Bip_C_Spine: qEulerXYZ(0.05, -s * 0.06, 0),
          J_Bip_C_Head: qEulerXYZ(-0.03, s * 0.03, 0),
          J_Bip_L_UpperArm: qArmPose(-1, -s * 0.36 + 0.08, 0, 0.08),
          J_Bip_L_LowerArm: qForearmBend(-1, 0.28 + Math.max(0, -s) * 0.2),
          J_Bip_R_UpperArm: qArmPose(1, s * 0.36 + 0.08, 0, 0.08),
          J_Bip_R_LowerArm: qForearmBend(1, 0.28 + Math.max(0, s) * 0.2),
          J_Bip_L_UpperLeg: qEulerXYZ(s * 0.42, 0, 0),
          J_Bip_L_LowerLeg: qEulerXYZ(Math.max(0, -s) * 0.55 + 0.05, 0, 0),
          J_Bip_R_UpperLeg: qEulerXYZ(-s * 0.42, 0, 0),
          J_Bip_R_LowerLeg: qEulerXYZ(Math.max(0, s) * 0.55 + 0.05, 0, 0),
        },
      };
    }),
    // 3. TALK: Expressive guiding explanation animation while conversing with player
    makeClip("TALK", 2.2, 17, (p) => {
      const a = p * Math.PI * 2;
      const s = Math.sin(a);
      const s2 = Math.sin(a * 2);
      return {
        hipsYOffset: s * 0.006,
        rot: {
          J_Bip_C_Spine: qEulerXYZ(0.04 + s * 0.03, s * 0.06, 0),
          J_Bip_C_Chest: qEulerXYZ(0.02, -s * 0.04, 0),
          J_Bip_C_Head: qEulerXYZ(0.04 + s2 * 0.07, s * 0.11, s * 0.04),
          J_Bip_L_UpperArm: qArmPose(-1, 0.42 + s * 0.18, 0.18, 0.14),
          J_Bip_L_LowerArm: qForearmBend(-1, 0.72 + s2 * 0.18),
          J_Bip_R_UpperArm: qArmPose(1, 0.52 - s * 0.22, -0.22, 0.16),
          J_Bip_R_LowerArm: qForearmBend(1, 0.85 - s * 0.22),
        },
      };
    }),
    // 4. GESTURE: Friendly welcoming wave / pointing toward Sanctuary Plaza
    makeClip("GESTURE", 1.8, 17, (p) => {
      const wave = Math.sin(p * Math.PI);
      const flutter = Math.sin(p * Math.PI * 6) * wave;
      return {
        hipsYOffset: wave * 0.012,
        rot: {
          J_Bip_C_Spine: qEulerXYZ(-0.04 * wave, -0.08 * wave, 0),
          J_Bip_C_Head: qEulerXYZ(-0.04 * wave, 0.06 * wave, 0.07 * wave),
          J_Bip_L_UpperArm: qArmPose(-1, 0.18, 0.08, 0.08),
          J_Bip_L_LowerArm: qForearmBend(-1, 0.35),
          J_Bip_R_UpperArm: qArmPose(1, 0.45 + 0.75 * wave, -0.25 * wave, 0.55 * wave + flutter * 0.16),
          J_Bip_R_LowerArm: qForearmBend(1, 0.95 * wave + 0.25, flutter * 0.22),
        },
      };
    }),
    // 5. INTERACT: Polite bow & welcome presentation
    makeClip("INTERACT", 1.5, 17, (p) => {
      const bow = Math.sin(p * Math.PI);
      return {
        hipsYOffset: -0.015 * bow,
        rot: {
          J_Bip_C_Spine: qEulerXYZ(0.24 * bow, 0, 0),
          J_Bip_C_Chest: qEulerXYZ(0.14 * bow, 0, 0),
          J_Bip_C_Head: qEulerXYZ(0.12 * bow, 0, 0),
          J_Bip_L_UpperArm: qArmPose(-1, 0.32 + 0.35 * bow, 0.28 * bow, 0.10),
          J_Bip_L_LowerArm: qForearmBend(-1, 0.55 + 0.35 * bow),
          J_Bip_R_UpperArm: qArmPose(1, 0.32 + 0.35 * bow, -0.28 * bow, 0.10),
          J_Bip_R_LowerArm: qForearmBend(1, 0.55 + 0.35 * bow),
        },
      };
    }),
  ];
}

// ── Main Build Pipeline ────────────────────────────────────────────────────────────────
const rawTexDir = path.join(WORK_DIR, "raw");
const outTexDir = path.join(WORK_DIR, "styled");
fs.mkdirSync(rawTexDir, { recursive: true });
fs.mkdirSync(outTexDir, { recursive: true });

// Load source docs
const aelianaDoc = readGlb(path.join(SRC_DIR, "HairSample_Female.vrm"));
const blacksmithDoc = readGlb(path.join(SRC_DIR, "Barbarian.glb"));
const scholarDoc = readGlb(path.join(SRC_DIR, "Mage.glb"));
const wolfDoc = readGlb(path.join(SRC_DIR, "Wolf_Quaternius.glb"));
const skelWarriorDoc = readGlb(path.join(SRC_DIR, "Skeleton_Warrior.glb"));
const eliteSkelDoc = readGlb(path.join(SRC_DIR, "Skeleton_Mage.glb"));
const bossDoc = readGlb(path.join(SRC_DIR, "Knight.glb"));

// Verify Aeliana CC0 metadata explicitly before proceeding
const vrmLic = aelianaDoc.json.extensions?.VRM?.meta?.licenseName;
if (vrmLic !== "CC0") {
  throw new Error(`Expected CC0 license on HairSample_Female.vrm, got: ${vrmLic}`);
}

// 1. Extract textures & run single fast PowerShell texture batch
const texTasks = [];
const queueTex = (op, inFile, outFile, extra = {}) => {
  texTasks.push({ op, inPath: inFile, outPath: outFile, ...extra });
  return outFile;
};

// Aeliana texture indices:
// 11: Face skin, 15: Body skin, 16: Body nml, 17: Tops/Dress, 18: Shoes, 19: Hair 01, 20: Hair nml, 23: Hair 02
const aelianaOverrides = new Map();
for (const idx of [0, 4, 5, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 23]) {
  const rawP = path.join(rawTexDir, `aeliana_${idx}.png`);
  const outP = path.join(outTexDir, `aeliana_${idx}.png`);
  extractImageTo(aelianaDoc, idx, rawP);
  if (idx === 17) queueTex("aeliana_dress", rawP, outP);
  else if (idx === 19 || idx === 23) queueTex("aeliana_hair", rawP, outP);
  else if (idx === 18) queueTex("aeliana_shoes", rawP, outP);
  else queueTex("resize", rawP, outP, { maxDim: 1024 });
  aelianaOverrides.set(idx, outP);
}

// Blacksmith, Elite Skeleton, Boss atlas styling
const bsRaw = path.join(rawTexDir, "blacksmith_atlas.png");
const bsOut = path.join(outTexDir, "blacksmith_atlas.png");
extractImageTo(blacksmithDoc, 0, bsRaw);
queueTex("tint_atlas", bsRaw, bsOut, { mode: "blacksmith" });

const eliteRaw = path.join(rawTexDir, "elite_skel_atlas.png");
const eliteOut = path.join(outTexDir, "elite_skel_atlas.png");
extractImageTo(eliteSkelDoc, 0, eliteRaw);
queueTex("tint_atlas", eliteRaw, eliteOut, { mode: "elite_skeleton" });

const bossRaw = path.join(rawTexDir, "boss_ruin_atlas.png");
const bossOut = path.join(outTexDir, "boss_ruin_atlas.png");
extractImageTo(bossDoc, 0, bossRaw);
queueTex("tint_atlas", bossRaw, bossOut, { mode: "boss_ruin" });

fs.writeFileSync(path.join(WORK_DIR, "texture_tasks.json"), JSON.stringify(texTasks, null, 2));
execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", TEX_SCRIPT, "-WorkDir", WORK_DIR], {
  stdio: "inherit",
});

// ── Build Asset 1: Aeliana (Guide NPC) ────────────────────────────────────────────────
// Strip VRM morph targets & bloat, upgrade KHR_materials_unlit -> Stylized PBR
for (const m of aelianaDoc.json.meshes) {
  delete m.weights;
  for (const p of m.primitives || []) {
    delete p.targets;
  }
}
for (const mat of aelianaDoc.json.materials || []) {
  delete mat.extensions;
  mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
  mat.pbrMetallicRoughness.metallicFactor = 0.04;
  mat.pbrMetallicRoughness.roughnessFactor = mat.name.includes("HAIR") ? 0.55 : mat.name.includes("CLOTH") ? 0.72 : 0.78;
}
delete aelianaDoc.json.extensions;
delete aelianaDoc.json.extensionsUsed;
// Strip unused VRM textures (Thumbnail, Matcap_Rim, Shader_None*) not referenced by PBR materials
{
  const usedTexIdx = new Set();
  for (const mat of aelianaDoc.json.materials || []) {
    const pbr = mat.pbrMetallicRoughness;
    if (pbr?.baseColorTexture?.index != null) usedTexIdx.add(pbr.baseColorTexture.index);
    if (pbr?.metallicRoughnessTexture?.index != null) usedTexIdx.add(pbr.metallicRoughnessTexture.index);
    if (mat.normalTexture?.index != null) usedTexIdx.add(mat.normalTexture.index);
    if (mat.emissiveTexture?.index != null) usedTexIdx.add(mat.emissiveTexture.index);
  }
  const newTextures = [];
  const oldToNewTex = new Map();
  for (const ti of Array.from(usedTexIdx).sort((a, b) => a - b)) {
    oldToNewTex.set(ti, newTextures.length);
    newTextures.push(aelianaDoc.json.textures[ti]);
  }
  for (const mat of aelianaDoc.json.materials || []) {
    const pbr = mat.pbrMetallicRoughness;
    if (pbr?.baseColorTexture?.index != null) pbr.baseColorTexture.index = oldToNewTex.get(pbr.baseColorTexture.index);
    if (pbr?.metallicRoughnessTexture?.index != null) pbr.metallicRoughnessTexture.index = oldToNewTex.get(pbr.metallicRoughnessTexture.index);
    if (mat.normalTexture?.index != null) mat.normalTexture.index = oldToNewTex.get(mat.normalTexture.index);
    if (mat.emissiveTexture?.index != null) mat.emissiveTexture.index = oldToNewTex.get(mat.emissiveTexture.index);
  }
  aelianaDoc.json.textures = newTextures;
}
buildAelianaAnimations(aelianaDoc);
const statAeliana = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "npcs/npc_aeliana_guide.glb"),
  aelianaDoc.json,
  aelianaDoc.bin,
  aelianaOverrides,
);

// ── Build Asset 2: Blacksmith (NPC) ───────────────────────────────────────────────────
removeChildNodesByName(blacksmithDoc.json, [
  "1H_Axe_Offhand",
  "Barbarian_Round_Shield",
  "2H_Axe",
  "Mug",
  "Barbarian_Hat",
]);
pruneAndRenameAnimations(blacksmithDoc.json, {
  IDLE: "Idle",
  WALK: "Walking_A",
  TALK: "Use_Item",
  GESTURE: "Cheer",
  INTERACT: "Interact",
});
const statBlacksmith = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "npcs/npc_blacksmith.glb"),
  blacksmithDoc.json,
  blacksmithDoc.bin,
  new Map([[0, bsOut]]),
);

// ── Build Asset 3: Scholar (NPC) ──────────────────────────────────────────────────────
removeChildNodesByName(scholarDoc.json, ["Spellbook", "1H_Wand"]);
pruneAndRenameAnimations(scholarDoc.json, {
  IDLE: "Idle",
  WALK: "Walking_A",
  TALK: "Spellcasting",
  GESTURE: "Cheer",
  INTERACT: "Interact",
});
const statScholar = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "npcs/npc_scholar.glb"),
  scholarDoc.json,
  scholarDoc.bin,
);

// ── Build Asset 4: Forest Wolf (Monster A) ────────────────────────────────────────────
// Fix FBX2glTF v0.9.7 skin.skeleton bug: IK leg joints (57,60,63,66) are siblings of Body (2)
// under AnimalArmature (1). Pointing skeleton -> 1 fixes 100x scale mismatch on leg bones!
if (wolfDoc.json.skins?.[0]) {
  wolfDoc.json.skins[0].skeleton = 1;
}
// Enhance wolf fur contrast slightly for daylight + dungeon readability
for (const mat of wolfDoc.json.materials || []) {
  mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
  mat.pbrMetallicRoughness.metallicFactor = 0.0;
  mat.pbrMetallicRoughness.roughnessFactor = 0.85;
  if (mat.name === "Eyes_Black") {
    mat.emissiveFactor = [0.65, 0.42, 0.08]; // Subtle amber wolf eyes
  }
}
pruneAndRenameAnimations(wolfDoc.json, {
  IDLE: "AnimalArmature|Idle",
  WALK: "AnimalArmature|Walk",
  RUN: "AnimalArmature|Gallop",
  ATTACK: "AnimalArmature|Attack",
  HURT: "AnimalArmature|Idle_HitReact_Left",
  DEATH: "AnimalArmature|Death",
});
const statWolf = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "monsters/monster_forest_wolf.glb"),
  wolfDoc.json,
  wolfDoc.bin,
);

// ── Build Asset 5: Skeleton Warrior (Monster B) ───────────────────────────────────────
attachGltfWeaponToSlot(
  skelWarriorDoc,
  path.join(SRC_DIR, "skel_weapons/Skeleton_Blade.gltf"),
  "handslot.r",
  0,
);
attachGltfWeaponToSlot(
  skelWarriorDoc,
  path.join(SRC_DIR, "skel_weapons/Skeleton_Shield_Large_A.gltf"),
  "handslot.l",
  0,
);
// Give glowing undead eyes a cool pale-cyan glow
for (const mat of skelWarriorDoc.json.materials || []) {
  if (mat.name === "Glow") {
    mat.emissiveFactor = [0.22, 0.85, 0.95];
  }
}
pruneAndRenameAnimations(skelWarriorDoc.json, {
  IDLE: "Idle_Combat",
  WALK: "Walking_D_Skeletons",
  RUN: "Running_A",
  ATTACK: "1H_Melee_Attack_Slice_Diagonal",
  HURT: "Hit_A",
  DEATH: "Death_A",
});
const statSkelWarrior = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "monsters/monster_skeleton_warrior.glb"),
  skelWarriorDoc.json,
  skelWarriorDoc.bin,
);

// ── Build Asset 6: Elite Skeleton (Monster C — Distinct Model!) ───────────────────────
attachGltfWeaponToSlot(
  eliteSkelDoc,
  path.join(SRC_DIR, "skel_weapons/Skeleton_Staff.gltf"),
  "handslot.r",
  0,
);
for (const mat of eliteSkelDoc.json.materials || []) {
  if (mat.name === "Glow") {
    mat.emissiveFactor = [0.95, 0.22, 0.55]; // Distinct crimson-violet elite eye glow
  }
}
pruneAndRenameAnimations(eliteSkelDoc.json, {
  IDLE: "Idle_Combat",
  WALK: "Walking_B",
  RUN: "Running_B",
  ATTACK: "Spellcast_Shoot",
  HURT: "Hit_B",
  DEATH: "Death_B",
});
const statEliteSkel = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "monsters/monster_elite_skeleton.glb"),
  eliteSkelDoc.json,
  eliteSkelDoc.bin,
  new Map([[0, eliteOut]]),
);

// ── Build Asset 7: Ancient Ruin Guardian (Boss) ───────────────────────────────────────
removeChildNodesByName(bossDoc.json, [
  "1H_Sword_Offhand",
  "Badge_Shield",
  "Rectangle_Shield",
  "Round_Shield",
  "1H_Sword",
]);
// Slightly metallic weathered ancient guardian bronze/stone finish
for (const mat of bossDoc.json.materials || []) {
  mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
  mat.pbrMetallicRoughness.metallicFactor = 0.32;
  mat.pbrMetallicRoughness.roughnessFactor = 0.52;
}
pruneAndRenameAnimations(bossDoc.json, {
  IDLE: "2H_Melee_Idle",
  WALK: "Walking_C",
  RUN: "Running_A",
  ATTACK: "2H_Melee_Attack_Slice",
  HEAVY_ATTACK: "2H_Melee_Attack_Chop",
  SKILL: "2H_Melee_Attack_Spin",
  HURT: "Hit_A",
  DEATH: "Death_B",
  PHASE_2: "Spellcast_Raise",
  PHASE_3: "Cheer",
});
const statBoss = repackAndWriteGlb(
  path.join(ASSETS_ROOT, "bosses/boss_ancient_ruin_guardian.glb"),
  bossDoc.json,
  bossDoc.bin,
  new Map([[0, bossOut]]),
);

const summary = [
  { id: "npc_aeliana_guide", ...statAeliana },
  { id: "npc_blacksmith", ...statBlacksmith },
  { id: "npc_scholar", ...statScholar },
  { id: "monster_forest_wolf", ...statWolf },
  { id: "monster_skeleton_warrior", ...statSkelWarrior },
  { id: "monster_elite_skeleton", ...statEliteSkel },
  { id: "boss_ancient_ruin_guardian", ...statBoss },
];
console.log("\n=== TASK 019-C BUILT 7 PRODUCTION GLBS ===");
console.table(
  summary.map((s) => ({
    id: s.id,
    sizeKB: s.sizeKB,
    meshes: s.meshes,
    tris: s.triangles,
    mats: s.materials,
    imgs: s.images,
    bones: s.bones,
    clips: s.animations.join(","),
  })),
);
fs.writeFileSync(path.join(WORK_DIR, "built_summary.json"), JSON.stringify(summary, null, 2));
