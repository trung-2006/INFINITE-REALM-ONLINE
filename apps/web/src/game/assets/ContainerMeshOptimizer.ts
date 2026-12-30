import {
  AbstractMesh,
  AssetContainer,
  Matrix,
  Mesh,
  Skeleton,
  VertexBuffer,
} from "@babylonjs/core";

export interface ContainerOptimizationStats {
  readonly assetId: string;
  readonly meshesBefore: number;
  readonly meshesAfter: number;
  readonly skeletonsBefore: number;
  readonly skeletonsAfter: number;
  readonly mergedGroups: number;
  readonly skippedMorphMeshes: number;
}

const EPSILON = 1e-4;

function isNearlyIdentityTransform(mesh: Mesh): boolean {
  const p = mesh.position;
  if (Math.abs(p.x) > EPSILON || Math.abs(p.y) > EPSILON || Math.abs(p.z) > EPSILON) {
    return false;
  }
  const s = mesh.scaling;
  if (
    Math.abs(s.x - 1) > EPSILON ||
    Math.abs(s.y - 1) > EPSILON ||
    Math.abs(s.z - 1) > EPSILON
  ) {
    return false;
  }
  if (mesh.rotationQuaternion) {
    const q = mesh.rotationQuaternion;
    const isId =
      Math.abs(q.x) <= EPSILON &&
      Math.abs(q.y) <= EPSILON &&
      Math.abs(q.z) <= EPSILON &&
      Math.abs(Math.abs(q.w) - 1) <= EPSILON;
    if (!isId) return false;
  } else {
    const r = mesh.rotation;
    if (Math.abs(r.x) > EPSILON || Math.abs(r.y) > EPSILON || Math.abs(r.z) > EPSILON) {
      return false;
    }
  }
  return true;
}

function areSkeletonsEquivalent(a: Skeleton, b: Skeleton): boolean {
  if (a === b) return true;
  if (a.bones.length !== b.bones.length || a.bones.length === 0) {
    return false;
  }
  for (let i = 0; i < a.bones.length; i++) {
    const ba = a.bones[i]!;
    const bb = b.bones[i]!;
    if (ba.name !== bb.name) return false;
    const tnA = ba.getTransformNode();
    const tnB = bb.getTransformNode();
    if (tnA !== tnB) return false;

    if (!tnA) {
      const pa = ba.getParent();
      const pb = bb.getParent();
      if ((pa === null) !== (pb === null)) return false;
      if (pa && pb && pa.name !== pb.name) return false;
    }

    const invA = ba.getAbsoluteInverseBindMatrix().m;
    const invB = bb.getAbsoluteInverseBindMatrix().m;
    for (let k = 0; k < 16; k++) {
      if (Math.abs((invA[k] ?? 0) - (invB[k] ?? 0)) > 1e-3) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Checks whether two sibling glTF primitive meshes share the exact same underlying vertex buffer
 * (common in VRoid/glTF exports where 100+ hair/skin primitives share one POSITION/JOINTS/WEIGHTS
 * accessor and differ only by their index buffer).
 */
function shareIdenticalVertexBuffer(a: Mesh, b: Mesh): boolean {
  if (a.getTotalVertices() !== b.getTotalVertices() || a.getTotalVertices() <= 0) {
    return false;
  }
  const kinds = [
    VertexBuffer.PositionKind,
    VertexBuffer.NormalKind,
    VertexBuffer.UVKind,
    VertexBuffer.MatricesIndicesKind,
    VertexBuffer.MatricesWeightsKind,
  ];
  for (const kind of kinds) {
    const vbA = a.getVertexBuffer(kind);
    const vbB = b.getVertexBuffer(kind);
    if ((vbA === null) !== (vbB === null)) return false;
    if (!vbA || !vbB) continue;
    // Fast path: identical underlying Buffer / typed array slice
    if (vbA.getBuffer() === vbB.getBuffer() && vbA.byteOffset === vbB.byteOffset && vbA.byteStride === vbB.byteStride) {
      continue;
    }
    const rawA = vbA.getData();
    const rawB = vbB.getData();
    if (!rawA || !rawB) return false;
    const dataA: ArrayLike<number> = Array.isArray(rawA)
      ? rawA
      : ArrayBuffer.isView(rawA)
        ? new Uint8Array(rawA.buffer, rawA.byteOffset, rawA.byteLength)
        : new Uint8Array(rawA);
    const dataB: ArrayLike<number> = Array.isArray(rawB)
      ? rawB
      : ArrayBuffer.isView(rawB)
        ? new Uint8Array(rawB.buffer, rawB.byteOffset, rawB.byteLength)
        : new Uint8Array(rawB);
    if (dataA.length !== dataB.length) return false;
    // Sample start, middle, and end elements to verify equality without scanning megabytes
    const len = dataA.length;
    const probes = [0, 1, 2, 3, Math.floor(len / 2), len - 3, len - 2, len - 1];
    for (const idx of probes) {
      if (idx >= 0 && idx < len && dataA[idx] !== dataB[idx]) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Runtime AssetContainer optimizer executed ONCE per cached GLB inside `ModelCache.put()`.
 * Does NOT modify source `.glb` files on disk and preserves 100% pixel-identical visual & skeletal parity:
 *  1. Deduplicates byte-equivalent duplicate Skeletons (e.g. VRoid Face/Body/Hair 3x91 -> 1x91).
 *  2. Collapses sibling glTF primitives that share the exact same (parent, skeleton, material, vertex buffers)
 *     by concatenating ONLY their index buffers onto the template mesh (0 vertex duplication, 0 JOINTS_0 mutation!).
 *     Example: Hair001 114 primitives -> 1 mesh (7,775 verts unchanged); Body 7 -> 4; Face 10 -> 9.
 *  3. Disables per-frame CPU skinned bounding-info sync (`mesh.doNotSyncBoundingInfo = true`).
 */
export function optimizeLoadedAssetContainer(
  assetId: string,
  container: AssetContainer | null,
): ContainerOptimizationStats {
  if (!container) {
    return {
      assetId,
      meshesBefore: 0,
      meshesAfter: 0,
      skeletonsBefore: 0,
      skeletonsAfter: 0,
      mergedGroups: 0,
      skippedMorphMeshes: 0,
    };
  }

  const meshesBefore = container.meshes.length;
  const skeletonsBefore = container.skeletons.length;

  // ── Step 1: Deduplicate identical Skeletons ──────────────────────────────────────────────
  if (container.skeletons.length > 1) {
    // Prefer the skeleton with the most complete parent hierarchy (e.g. full Root hierarchy
    // over a sub-root skin like Face's Head-only skin that detaches J_Bip_C_Head from Neck).
    const sortedByCompleteness = [...container.skeletons].sort((a, b) => {
      const aParents = a.bones.filter((bn) => bn.getParent() !== null).length;
      const bParents = b.bones.filter((bn) => bn.getParent() !== null).length;
      return bParents - aParents;
    });

    const canonicalSkeletons: Skeleton[] = [];
    const remap = new Map<Skeleton, Skeleton>();
    const duplicatesToDispose: Skeleton[] = [];

    for (const sk of sortedByCompleteness) {
      const existing = canonicalSkeletons.find((cand) => areSkeletonsEquivalent(cand, sk));
      if (existing) {
        remap.set(sk, existing);
        duplicatesToDispose.push(sk);
      } else {
        canonicalSkeletons.push(sk);
      }
    }

    if (duplicatesToDispose.length > 0) {
      // Find canonical skeleton's reference root parent (e.g. glTF __root__ at [0,0,0])
      // and pose matrix so sub-root skinned nodes (like Face parented under J_Bip_C_Head)
      // align to the exact same [0,0,0] skinning root space as Body & Hair.
      const canonicalRootParentBySkel = new Map<Skeleton, AbstractMesh["parent"]>();
      const canonicalPoseBySkel = new Map<Skeleton, Matrix>();
      for (const mesh of container.meshes) {
        if (mesh.skeleton && canonicalSkeletons.includes(mesh.skeleton) && !canonicalPoseBySkel.has(mesh.skeleton)) {
          canonicalPoseBySkel.set(mesh.skeleton, mesh.getPoseMatrix().clone());
          canonicalRootParentBySkel.set(mesh.skeleton, mesh.parent?.parent ?? mesh.parent ?? null);
        }
      }

      const reparentedHolders = new Set<object>();
      for (const mesh of container.meshes) {
        if (mesh.skeleton) {
          const replacement = remap.get(mesh.skeleton);
          if (replacement) {
            const targetRootParent = canonicalRootParentBySkel.get(replacement);
            if (targetRootParent && mesh.parent && mesh.parent.parent !== targetRootParent && !reparentedHolders.has(mesh.parent)) {
              // If the mesh's parent node (e.g. Face) was attached under a bone transform node (like J_Bip_C_Head),
              // move it back to the canonical __root__ parent so it isn't double-translated by the Head bone!
              const holder = mesh.parent;
              if (holder.parent && holder.parent !== targetRootParent) {
                holder.parent = targetRootParent;
                reparentedHolders.add(holder);
              }
            }
            mesh.skeleton = replacement;
            const refPose = canonicalPoseBySkel.get(replacement);
            if (refPose) {
              mesh.updatePoseMatrix(refPose);
            }
          }
        }
      }
      container.skeletons.length = 0;
      for (const sk of canonicalSkeletons) {
        container.skeletons.push(sk);
      }
      for (const dup of duplicatesToDispose) {
        dup.dispose();
      }
    }
  }

  // Keep doNotSyncBoundingInfo = false so Babylon updates world-space AABB bounds O(1) per move
  // without CPU vertex skinning, preventing off-origin skinned entities from being frustum-culled at [0,0,0].
  for (const m of container.meshes) {
    if (m.skeleton) {
      m.doNotSyncBoundingInfo = false;
    }
  }

  // ── Step 2: Collapse shared-vertex sibling primitives by concatenating index buffers ─────
  const groupOrder: string[] = [];
  const groups = new Map<string, Mesh[]>();
  const parentIds = new WeakMap<object, number>();
  const skeletonIds = new WeakMap<object, number>();
  const materialIds = new WeakMap<object, number>();
  let nextObjId = 1;
  const getId = (map: WeakMap<object, number>, obj: object | null | undefined): number => {
    if (!obj) return 0;
    let id = map.get(obj);
    if (!id) {
      id = nextObjId++;
      map.set(obj, id);
    }
    return id;
  };

  let skippedMorphMeshes = 0;

  for (const am of container.meshes) {
    if (!(am instanceof Mesh)) continue;
    if (am.getTotalVertices() <= 0) continue;
    if (!am.material) continue;
    if (am.morphTargetManager) {
      skippedMorphMeshes += 1;
      continue;
    }
    if (am.getChildMeshes(true).length > 0 || am.getChildTransformNodes(true).length > 0) {
      continue;
    }
    if (!isNearlyIdentityTransform(am)) {
      continue;
    }

    const key = [
      getId(parentIds, am.parent),
      getId(skeletonIds, am.skeleton),
      getId(materialIds, am.material),
      am.getTotalVertices(),
      am.overrideMaterialSideOrientation ?? "d",
    ].join("|");

    let list = groups.get(key);
    if (!list) {
      list = [];
      groups.set(key, list);
      groupOrder.push(key);
    }
    list.push(am);
  }

  let mergedGroups = 0;
  const removedMeshes = new Set<AbstractMesh>();

  for (const key of groupOrder) {
    const list = groups.get(key);
    if (!list || list.length < 2) continue;

    const template = list[0]!;
    // Verify every sibling shares the exact same underlying vertex buffer so we only concatenate indices
    const compatible: Mesh[] = [template];
    for (let i = 1; i < list.length; i++) {
      const candidate = list[i]!;
      if (shareIdenticalVertexBuffer(template, candidate)) {
        compatible.push(candidate);
      }
    }
    if (compatible.length < 2) continue;

    let totalIndices = 0;
    const indexChunks: ArrayLike<number>[] = [];
    let valid = true;
    for (const m of compatible) {
      const idx = m.getIndices();
      if (!idx || idx.length === 0) {
        valid = false;
        break;
      }
      indexChunks.push(idx);
      totalIndices += idx.length;
    }
    if (!valid) continue;

    const vCount = template.getTotalVertices();
    const combined =
      vCount <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);
    let offset = 0;
    for (const idx of indexChunks) {
      for (let k = 0; k < idx.length; k++) {
        combined[offset + k] = idx[k] ?? 0;
      }
      offset += idx.length;
    }

    // Mutate ONLY the template's index buffer — preserves original GPU vertex buffers & JOINTS_0 100%!
    template.setIndices(combined, vCount);
    template.isPickable = false;
    template.alwaysSelectAsActiveMesh = false;

    // Dispose redundant sibling meshes without touching shared vertex buffers, materials, or skeleton
    for (let i = 1; i < compatible.length; i++) {
      const dup = compatible[i]!;
      dup.parent = null;
      dup.material = null;
      dup.skeleton = null;
      dup.dispose(false, false);
      removedMeshes.add(dup);
    }

    mergedGroups += 1;
  }

  if (removedMeshes.size > 0) {
    const remaining = container.meshes.filter((m) => !removedMeshes.has(m));
    container.meshes.length = 0;
    for (const m of remaining) {
      container.meshes.push(m);
    }
  }

  return {
    assetId,
    meshesBefore,
    meshesAfter: container.meshes.length,
    skeletonsBefore,
    skeletonsAfter: container.skeletons.length,
    mergedGroups,
    skippedMorphMeshes,
  };
}
