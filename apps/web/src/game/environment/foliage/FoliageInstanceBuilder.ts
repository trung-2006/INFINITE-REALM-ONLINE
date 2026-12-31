import {
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  Vector3,
} from "@babylonjs/core";
import type { FoliageMaterialManager } from "./FoliageMaterialManager";
import type {
  FoliageChunkData,
  FoliageMaterialKey,
  FoliagePlacement,
  FoliageSpeciesId,
} from "./FoliageTypes";

export interface BuiltFoliageChunk {
  readonly chunkId: string;
  readonly centerX: number;
  readonly centerZ: number;
  readonly treeLod0Meshes: readonly { readonly mesh: Mesh; readonly baseMat: FoliageMaterialKey }[];
  readonly treeLod1Meshes: readonly { readonly mesh: Mesh; readonly baseMat: FoliageMaterialKey }[];
  readonly clutterMeshes: readonly { readonly mesh: Mesh; readonly baseMat: FoliageMaterialKey }[];
  readonly instanceCount: number;
}

const TREE_SPECIES = new Set<FoliageSpeciesId>([
  "CITY_BLOSSOM_TREE",
  "CITY_CYPRESS_TREE",
  "OUTSKIRTS_OAK_TREE",
  "OUTSKIRTS_BIRCH_TREE",
  "LUMINA_ELDER_TREE",
  "LUMINA_SPIRIT_PINE",
  "RUINS_DEAD_TREE",
]);

interface PartSpec {
  readonly matKey: FoliageMaterialKey;
  readonly mesh: Mesh;
}

function bakeLocal(mesh: Mesh, pos: Vector3, rot?: Vector3, scale?: Vector3): Mesh {
  mesh.position.copyFrom(pos);
  if (rot) mesh.rotation.copyFrom(rot);
  if (scale) mesh.scaling.copyFrom(scale);
  mesh.computeWorldMatrix(true);
  mesh.bakeTransformIntoVertices(mesh.getWorldMatrix());
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  mesh.scaling.set(1, 1, 1);
  return mesh;
}

function mergeByMat(scene: Scene, namePrefix: string, parts: readonly PartSpec[]): Map<FoliageMaterialKey, Mesh> {
  const buckets = new Map<FoliageMaterialKey, Mesh[]>();
  for (const p of parts) {
    let arr = buckets.get(p.matKey);
    if (!arr) {
      arr = [];
      buckets.set(p.matKey, arr);
    }
    arr.push(p.mesh);
  }
  const out = new Map<FoliageMaterialKey, Mesh>();
  for (const [matKey, list] of buckets.entries()) {
    const merged =
      list.length === 1 ? list[0]! : Mesh.MergeMeshes(list, true, true, undefined, false, false);
    if (!merged) continue;
    merged.name = `${namePrefix}_${matKey}`;
    merged.isPickable = false;
    merged.receiveShadows = false;
    out.set(matKey, merged);
  }
  void scene;
  return out;
}

function buildSpeciesParts(scene: Scene, species: FoliageSpeciesId, lod: 0 | 1): PartSpec[] {
  const parts: PartSpec[] = [];
  const add = (matKey: FoliageMaterialKey, mesh: Mesh, pos: Vector3, rot?: Vector3, scale?: Vector3) => {
    parts.push({ matKey, mesh: bakeLocal(mesh, pos, rot, scale) });
  };

  switch (species) {
    case "CITY_BLOSSOM_TREE": {
      add("bark_oak", MeshBuilder.CreateCylinder("t", { diameterTop: 0.34, diameterBottom: 0.56, height: 3.1, tessellation: lod === 0 ? 8 : 6 }, scene), new Vector3(0, 1.55, 0));
      if (lod === 0) {
        add("bark_oak", MeshBuilder.CreateCylinder("b1", { diameterTop: 0.14, diameterBottom: 0.24, height: 1.6, tessellation: 6 }, scene), new Vector3(0.55, 2.9, 0.25), new Vector3(0.25, 0, -0.58));
        add("bark_oak", MeshBuilder.CreateCylinder("b2", { diameterTop: 0.14, diameterBottom: 0.24, height: 1.5, tessellation: 6 }, scene), new Vector3(-0.5, 2.85, -0.2), new Vector3(-0.22, 0, 0.55));
        add("canopy_blossom", MeshBuilder.CreateIcoSphere("c1", { radius: 1.65, subdivisions: 2 }, scene), new Vector3(0, 4.15, 0), undefined, new Vector3(1.18, 0.85, 1.15));
        add("canopy_blossom", MeshBuilder.CreateIcoSphere("c2", { radius: 1.15, subdivisions: 2 }, scene), new Vector3(1.1, 3.6, 0.55), undefined, new Vector3(1.1, 0.82, 1.0));
        add("canopy_blossom", MeshBuilder.CreateIcoSphere("c3", { radius: 1.1, subdivisions: 2 }, scene), new Vector3(-1.05, 3.55, -0.45), undefined, new Vector3(1.05, 0.85, 1.1));
      } else {
        add("canopy_blossom", MeshBuilder.CreateIcoSphere("c0", { radius: 2.1, subdivisions: 1 }, scene), new Vector3(0, 3.9, 0), undefined, new Vector3(1.15, 0.85, 1.15));
      }
      break;
    }
    case "CITY_CYPRESS_TREE": {
      add("bark_oak", MeshBuilder.CreateCylinder("t", { diameterTop: 0.25, diameterBottom: 0.4, height: 1.4, tessellation: 6 }, scene), new Vector3(0, 0.7, 0));
      add("canopy_cypress", MeshBuilder.CreateCylinder("c1", { diameterTop: 0.12, diameterBottom: 1.55, height: 4.4, tessellation: lod === 0 ? 8 : 5 }, scene), new Vector3(0, 3.4, 0));
      if (lod === 0) {
        add("canopy_cypress", MeshBuilder.CreateIcoSphere("c2", { radius: 0.85, subdivisions: 1 }, scene), new Vector3(0, 1.9, 0), undefined, new Vector3(1.1, 1.2, 1.1));
      }
      break;
    }
    case "OUTSKIRTS_OAK_TREE": {
      add("bark_oak", MeshBuilder.CreateCylinder("t", { diameterTop: 0.48, diameterBottom: 0.82, height: 3.6, tessellation: lod === 0 ? 8 : 6 }, scene), new Vector3(0, 1.8, 0));
      if (lod === 0) {
        add("bark_oak", MeshBuilder.CreateCylinder("b1", { diameterTop: 0.18, diameterBottom: 0.34, height: 2.0, tessellation: 6 }, scene), new Vector3(0.75, 3.4, 0.3), new Vector3(0.2, 0, -0.65));
        add("bark_oak", MeshBuilder.CreateCylinder("b2", { diameterTop: 0.18, diameterBottom: 0.32, height: 1.9, tessellation: 6 }, scene), new Vector3(-0.7, 3.3, -0.35), new Vector3(-0.25, 0, 0.62));
        add("canopy_oak", MeshBuilder.CreateIcoSphere("c1", { radius: 2.15, subdivisions: 2 }, scene), new Vector3(0, 4.9, 0), undefined, new Vector3(1.2, 0.86, 1.15));
        add("canopy_oak", MeshBuilder.CreateIcoSphere("c2", { radius: 1.5, subdivisions: 2 }, scene), new Vector3(1.45, 4.2, 0.7), undefined, new Vector3(1.1, 0.82, 1.0));
        add("canopy_oak", MeshBuilder.CreateIcoSphere("c3", { radius: 1.4, subdivisions: 2 }, scene), new Vector3(-1.35, 4.1, -0.65), undefined, new Vector3(1.05, 0.85, 1.1));
      } else {
        add("canopy_oak", MeshBuilder.CreateIcoSphere("c0", { radius: 2.65, subdivisions: 1 }, scene), new Vector3(0, 4.6, 0), undefined, new Vector3(1.2, 0.85, 1.15));
      }
      break;
    }
    case "OUTSKIRTS_BIRCH_TREE": {
      add("bark_birch", MeshBuilder.CreateCylinder("t", { diameterTop: 0.24, diameterBottom: 0.44, height: 4.5, tessellation: 6 }, scene), new Vector3(0, 2.25, 0));
      add("canopy_oak", MeshBuilder.CreateIcoSphere("c1", { radius: 1.45, subdivisions: lod === 0 ? 2 : 1 }, scene), new Vector3(0, 5.2, 0), undefined, new Vector3(1.0, 1.25, 1.0));
      if (lod === 0) {
        add("canopy_oak", MeshBuilder.CreateIcoSphere("c2", { radius: 1.05, subdivisions: 1 }, scene), new Vector3(0.75, 4.3, 0.45));
      }
      break;
    }
    case "LUMINA_ELDER_TREE": {
      add("bark_ancient", MeshBuilder.CreateCylinder("t", { diameterTop: 0.62, diameterBottom: 1.15, height: 5.2, tessellation: lod === 0 ? 8 : 6 }, scene), new Vector3(0, 2.6, 0));
      if (lod === 0) {
        add("bark_ancient", MeshBuilder.CreateCylinder("r1", { diameterTop: 0.2, diameterBottom: 0.45, height: 2.1, tessellation: 6 }, scene), new Vector3(0.85, 0.55, 0.4), new Vector3(0.35, 0, -1.05));
        add("bark_ancient", MeshBuilder.CreateCylinder("r2", { diameterTop: 0.2, diameterBottom: 0.45, height: 2.1, tessellation: 6 }, scene), new Vector3(-0.85, 0.55, -0.35), new Vector3(-0.35, 0, 1.05));
        add("canopy_lumina_teal", MeshBuilder.CreateIcoSphere("c1", { radius: 2.5, subdivisions: 2 }, scene), new Vector3(0, 6.4, 0), undefined, new Vector3(1.3, 0.78, 1.25));
        add("canopy_lumina_violet", MeshBuilder.CreateIcoSphere("c2", { radius: 1.65, subdivisions: 2 }, scene), new Vector3(1.6, 5.7, 0.9), undefined, new Vector3(1.15, 0.75, 1.1));
        add("canopy_lumina_teal", MeshBuilder.CreateIcoSphere("c3", { radius: 1.55, subdivisions: 2 }, scene), new Vector3(-1.55, 5.8, -0.8), undefined, new Vector3(1.1, 0.78, 1.15));
      } else {
        add("canopy_lumina_teal", MeshBuilder.CreateIcoSphere("c0", { radius: 3.0, subdivisions: 1 }, scene), new Vector3(0, 6.1, 0), undefined, new Vector3(1.25, 0.8, 1.2));
      }
      break;
    }
    case "LUMINA_SPIRIT_PINE": {
      add("bark_ancient", MeshBuilder.CreateCylinder("t", { diameterTop: 0.28, diameterBottom: 0.62, height: 4.8, tessellation: 6 }, scene), new Vector3(0, 2.4, 0));
      add("canopy_lumina_teal", MeshBuilder.CreateCylinder("l1", { diameterTop: 0.2, diameterBottom: 3.4, height: 3.4, tessellation: lod === 0 ? 7 : 5 }, scene), new Vector3(0, 4.1, 0));
      add("canopy_lumina_teal", MeshBuilder.CreateCylinder("l2", { diameterTop: 0.15, diameterBottom: 2.6, height: 3.0, tessellation: lod === 0 ? 7 : 5 }, scene), new Vector3(0, 5.9, 0));
      if (lod === 0) {
        add("canopy_lumina_violet", MeshBuilder.CreateCylinder("l3", { diameterTop: 0.08, diameterBottom: 1.6, height: 2.4, tessellation: 6 }, scene), new Vector3(0, 7.6, 0));
      }
      break;
    }
    case "RUINS_DEAD_TREE": {
      add("bark_dead", MeshBuilder.CreateCylinder("t", { diameterTop: 0.28, diameterBottom: 0.72, height: 4.4, tessellation: 6 }, scene), new Vector3(0, 2.2, 0), new Vector3(0.08, 0, 0.06));
      add("bark_dead", MeshBuilder.CreateCylinder("b1", { diameterTop: 0.08, diameterBottom: 0.26, height: 2.6, tessellation: 5 }, scene), new Vector3(0.95, 4.0, 0.2), new Vector3(0.22, 0, -0.78));
      add("bark_dead", MeshBuilder.CreateCylinder("b2", { diameterTop: 0.08, diameterBottom: 0.24, height: 2.4, tessellation: 5 }, scene), new Vector3(-0.9, 3.7, -0.35), new Vector3(-0.3, 0, 0.72));
      if (lod === 0) {
        add("bark_dead", MeshBuilder.CreateCylinder("b3", { diameterTop: 0.06, diameterBottom: 0.16, height: 1.8, tessellation: 5 }, scene), new Vector3(0.15, 4.5, -0.8), new Vector3(-0.75, 0, -0.2));
      }
      break;
    }
    case "GRASS_CLUSTER": {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        add("grass_blade", MeshBuilder.CreateBox(`g${i}`, { width: 0.78, height: 0.56, depth: 0.04 }, scene), new Vector3(0, 0.26, 0), new Vector3(0, a, 0.12));
      }
      break;
    }
    case "WILDFLOWER_PATCH":
    case "CITY_FLOWER_BED": {
      add("grass_blade", MeshBuilder.CreateBox("base", { width: 0.9, height: 0.24, depth: 0.9 }, scene), new Vector3(0, 0.12, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add("wildflower", MeshBuilder.CreateIcoSphere(`f${i}`, { radius: 0.18, subdivisions: 1 }, scene), new Vector3(Math.cos(a) * 0.28, 0.34, Math.sin(a) * 0.28));
      }
      break;
    }
    case "SHRUB_BUSH": {
      add("shrub_leaf", MeshBuilder.CreateIcoSphere("s1", { radius: 0.72, subdivisions: 1 }, scene), new Vector3(0, 0.45, 0), undefined, new Vector3(1.25, 0.78, 1.15));
      add("shrub_leaf", MeshBuilder.CreateIcoSphere("s2", { radius: 0.52, subdivisions: 1 }, scene), new Vector3(0.5, 0.36, 0.25));
      break;
    }
    case "FOREST_FERN": {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add("fern_frond", MeshBuilder.CreateBox(`fn${i}`, { width: 0.26, height: 0.04, depth: 1.05 }, scene), new Vector3(Math.sin(a) * 0.45, 0.22, Math.cos(a) * 0.45), new Vector3(-0.32, a, 0));
      }
      break;
    }
    case "LUMINA_MUSHROOM": {
      add("bark_birch", MeshBuilder.CreateCylinder("st1", { diameter: 0.14, height: 0.45, tessellation: 6 }, scene), new Vector3(0, 0.22, 0));
      add("mushroom_glow", MeshBuilder.CreateSphere("cp1", { diameter: 0.56, segments: 6, slice: 0.55 }, scene), new Vector3(0, 0.42, 0));
      add("bark_birch", MeshBuilder.CreateCylinder("st2", { diameter: 0.1, height: 0.3, tessellation: 6 }, scene), new Vector3(0.28, 0.15, 0.15));
      add("mushroom_glow", MeshBuilder.CreateSphere("cp2", { diameter: 0.36, segments: 6, slice: 0.55 }, scene), new Vector3(0.28, 0.28, 0.15));
      break;
    }
    case "MOSSY_BOULDER": {
      add("mossy_rock", MeshBuilder.CreateIcoSphere("r1", { radius: 1.05, subdivisions: 1 }, scene), new Vector3(0, 0.62, 0), undefined, new Vector3(1.25, 0.78, 1.05));
      add("moss_mat", MeshBuilder.CreateIcoSphere("m1", { radius: 0.85, subdivisions: 1 }, scene), new Vector3(0.05, 1.02, 0), undefined, new Vector3(1.05, 0.26, 0.92));
      break;
    }
    case "EXPOSED_ROOT": {
      add("bark_ancient", MeshBuilder.CreateCylinder("rt1", { diameterTop: 0.16, diameterBottom: 0.38, height: 2.2, tessellation: 6 }, scene), new Vector3(0, 0.24, 0), new Vector3(1.38, 0, 0.15));
      add("bark_ancient", MeshBuilder.CreateCylinder("rt2", { diameterTop: 0.12, diameterBottom: 0.28, height: 1.6, tessellation: 6 }, scene), new Vector3(0.45, 0.18, 0.55), new Vector3(1.42, 0.6, 0));
      break;
    }
    case "MOSS_CARPET": {
      add("moss_mat", MeshBuilder.CreateDisc("ms", { radius: 1.15, tessellation: 8 }, scene), new Vector3(0, 0.04, 0), new Vector3(Math.PI / 2, 0, 0));
      break;
    }
    case "RUIN_VINE": {
      add("mossy_rock", MeshBuilder.CreateBox("rvStone", { width: 1.4, height: 0.9, depth: 0.95 }, scene), new Vector3(0, 0.45, 0));
      add("vine_leaf", MeshBuilder.CreateBox("rv1", { width: 0.28, height: 0.95, depth: 1.05 }, scene), new Vector3(-0.22, 0.52, 0), new Vector3(0, 0, 0.12));
      add("vine_leaf", MeshBuilder.CreateBox("rv2", { width: 0.24, height: 0.85, depth: 1.05 }, scene), new Vector3(0.32, 0.48, 0), new Vector3(0, 0, -0.15));
      break;
    }
    case "FALLEN_LOG": {
      add("bark_oak", MeshBuilder.CreateCylinder("lg", { diameterTop: 0.52, diameterBottom: 0.64, height: 3.4, tessellation: 7 }, scene), new Vector3(0, 0.28, 0), new Vector3(Math.PI / 2, 0, 0));
      add("moss_mat", MeshBuilder.CreateBox("lgm", { width: 0.45, height: 0.12, depth: 1.6 }, scene), new Vector3(0, 0.56, 0.2));
      break;
    }
  }
  return parts;
}

/**
 * Builds per-chunk Thin Instance master meshes (LOD0 + LOD1 for trees, single LOD0 for ground clutter).
 * Renders thousands of varied trees, grass, flowers, ferns, mushrooms, rocks, roots, moss, vines, and logs
 * with minimal draw calls and zero per-instance Babylon Mesh overhead.
 */
export class FoliageInstanceBuilder {
  private readonly scene: Scene;
  private readonly materials: FoliageMaterialManager;
  private readonly allMeshes: Mesh[] = [];

  constructor(scene: Scene, materials: FoliageMaterialManager) {
    this.scene = scene;
    this.materials = materials;
  }

  public buildChunks(chunks: readonly FoliageChunkData[]): readonly BuiltFoliageChunk[] {
    const built: BuiltFoliageChunk[] = [];
    // Build each species' sculpted LOD0/LOD1 master geometry ONCE per load and share it across chunks via clone().
    const templateCache = new Map<string, Map<FoliageMaterialKey, Mesh>>();
    const getTemplates = (species: FoliageSpeciesId, lod: 0 | 1): Map<FoliageMaterialKey, Mesh> => {
      const key = `${species}_l${lod}`;
      const cached = templateCache.get(key);
      if (cached) return cached;
      const builtMap = mergeByMat(
        this.scene,
        `fol_tpl_${key}`,
        buildSpeciesParts(this.scene, species, lod),
      );
      for (const [matKey, m] of builtMap.entries()) {
        m.material = this.materials.get(matKey);
        m.setEnabled(false);
      }
      templateCache.set(key, builtMap);
      return builtMap;
    };

    for (const chunk of chunks) {
      const bySpecies = new Map<FoliageSpeciesId, FoliagePlacement[]>();
      for (const p of chunk.placements) {
        let arr = bySpecies.get(p.species);
        if (!arr) {
          arr = [];
          bySpecies.set(p.species, arr);
        }
        arr.push(p);
      }

      const treeLod0Meshes: { readonly mesh: Mesh; readonly baseMat: FoliageMaterialKey }[] = [];
      const treeLod1Meshes: { readonly mesh: Mesh; readonly baseMat: FoliageMaterialKey }[] = [];
      const clutterMeshes: { readonly mesh: Mesh; readonly baseMat: FoliageMaterialKey }[] = [];

      for (const [species, list] of bySpecies.entries()) {
        if (list.length === 0) continue;
        const { matrices, colors } = this.packThinInstanceBuffers(list);

        if (TREE_SPECIES.has(species)) {
          const lod0Map = getTemplates(species, 0);
          for (const [matKey, tpl] of lod0Map.entries()) {
            const mesh = tpl.clone(`fol_${chunk.chunkId}_${species}_l0_${matKey}`, null, true, false);
            mesh.setEnabled(true);
            mesh.isPickable = false;
            mesh.receiveShadows = false;
            this.attachBuffers(mesh, matKey, matrices, colors);
            treeLod0Meshes.push({ mesh, baseMat: matKey });
          }
          const lod1Map = getTemplates(species, 1);
          for (const [matKey, tpl] of lod1Map.entries()) {
            const mesh = tpl.clone(`fol_${chunk.chunkId}_${species}_l1_${matKey}`, null, true, false);
            mesh.setEnabled(true);
            mesh.isPickable = false;
            mesh.receiveShadows = false;
            this.attachBuffers(mesh, matKey, matrices, colors);
            treeLod1Meshes.push({ mesh, baseMat: matKey });
          }
        } else {
          const clutterMap = getTemplates(species, 0);
          for (const [matKey, tpl] of clutterMap.entries()) {
            const mesh = tpl.clone(`fol_${chunk.chunkId}_${species}_cl_${matKey}`, null, true, false);
            mesh.setEnabled(true);
            mesh.isPickable = false;
            mesh.receiveShadows = false;
            this.attachBuffers(mesh, matKey, matrices, colors);
            clutterMeshes.push({ mesh, baseMat: matKey });
          }
        }
      }

      built.push({
        chunkId: chunk.chunkId,
        centerX: chunk.centerX,
        centerZ: chunk.centerZ,
        treeLod0Meshes,
        treeLod1Meshes,
        clutterMeshes,
        instanceCount: chunk.placements.length,
      });
    }

    // Dispose temporary hidden template meshes (shared GPU Geometry stays alive on chunk clones until clones dispose)
    for (const map of templateCache.values()) {
      for (const tpl of map.values()) {
        tpl.dispose(false, false);
      }
    }
    templateCache.clear();

    return built;
  }

  public getMasterMeshCount(): number {
    return this.allMeshes.length;
  }

  public dispose(): void {
    for (const m of this.allMeshes) {
      m.thinInstanceSetBuffer("matrix", null);
      m.thinInstanceSetBuffer("color", null);
      m.dispose(false, false);
    }
    this.allMeshes.length = 0;
  }

  private packThinInstanceBuffers(list: readonly FoliagePlacement[]): {
    matrices: Float32Array;
    colors: Float32Array;
  } {
    const matrices = new Float32Array(list.length * 16);
    const colors = new Float32Array(list.length * 4);
    const scale = new Vector3();
    const pos = new Vector3();
    const quat = new Quaternion();
    const mat = new Matrix();

    for (let i = 0; i < list.length; i++) {
      const p = list[i]!;
      scale.set(p.scaleX, p.scaleY, p.scaleZ);
      pos.set(p.x, p.y, p.z);
      Quaternion.FromEulerAnglesToRef(p.tiltX, p.rotY, p.tiltZ, quat);
      Matrix.ComposeToRef(scale, quat, pos, mat);
      mat.copyToArray(matrices, i * 16);

      colors[i * 4] = p.colorR;
      colors[i * 4 + 1] = p.colorG;
      colors[i * 4 + 2] = p.colorB;
      colors[i * 4 + 3] = 1.0;
    }

    return { matrices, colors };
  }

  private attachBuffers(
    mesh: Mesh,
    matKey: FoliageMaterialKey,
    matrices: Float32Array,
    colors: Float32Array,
  ): void {
    mesh.material = this.materials.get(matKey);
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.thinInstanceSetBuffer("color", colors, 4, true);
    mesh.thinInstanceRefreshBoundingInfo(true);
    mesh.doNotSyncBoundingInfo = true;
    mesh.freezeWorldMatrix();
    this.allMeshes.push(mesh);
  }
}
