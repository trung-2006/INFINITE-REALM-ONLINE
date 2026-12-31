import { Mesh, MeshBuilder, Scene, Vector3 } from "@babylonjs/core";
import type { CityBuildingSpec, CityLODLevel, CityMaterialKey } from "./CityTypes";

export interface CityMeshPart {
  readonly mesh: Mesh;
  readonly matKey: CityMaterialKey;
}

/**
 * Generates varied Anime Fantasy roof geometry (gable, hipped, spire, dome, battlement, shed),
 * plus optional dormers and stone chimneys for LOD0.
 */
export function generateBuildingRoofParts(
  scene: Scene,
  spec: CityBuildingSpec,
  baseY: number,
  lod: CityLODLevel,
): CityMeshPart[] {
  const parts: CityMeshPart[] = [];
  const { id, width: w, depth: d, roofStyle, roofMat } = spec;
  const roofH = Math.max(2.2, Math.min(w, d) * 0.48);

  if (roofStyle === "GABLE") {
    const prism = MeshBuilder.CreateCylinder(
      `${id}_roof_gable`,
      { diameter: d * 1.24, height: w + 1.0, tessellation: 3 },
      scene,
    );
    prism.rotation.z = Math.PI / 2;
    prism.rotation.x = Math.PI / 6;
    prism.scaling = new Vector3(1, 1, roofH / Math.max(0.5, d * 0.62));
    prism.position = new Vector3(0, baseY + roofH * 0.34, 0);
    parts.push({ mesh: prism, matKey: roofMat });

    if (lod === 0) {
      const ridge = MeshBuilder.CreateBox(
        `${id}_roof_ridge`,
        { width: w + 1.15, height: 0.24, depth: 0.28 },
        scene,
      );
      ridge.position = new Vector3(0, baseY + roofH * 0.84, 0);
      parts.push({ mesh: ridge, matKey: "gold_trim" });
    }
  } else if (roofStyle === "HIPPED") {
    const hip = MeshBuilder.CreateCylinder(
      `${id}_roof_hip`,
      { diameterTop: 0.4, diameterBottom: Math.max(w, d) * 1.46, height: roofH * 1.05, tessellation: 4 },
      scene,
    );
    hip.rotation.y = Math.PI / 4;
    hip.scaling = new Vector3(w / Math.max(w, d), 1, d / Math.max(w, d));
    hip.position = new Vector3(0, baseY + roofH * 0.52, 0);
    parts.push({ mesh: hip, matKey: roofMat });
  } else if (roofStyle === "SPIRE") {
    const spireH = roofH * 1.9;
    const spire = MeshBuilder.CreateCylinder(
      `${id}_roof_spire`,
      { diameterTop: 0.14, diameterBottom: Math.max(w, d) * 1.32, height: spireH, tessellation: 6 },
      scene,
    );
    spire.position = new Vector3(0, baseY + spireH * 0.5, 0);
    parts.push({ mesh: spire, matKey: roofMat });
    if (lod === 0) {
      const finial = MeshBuilder.CreateSphere(`${id}_finial`, { diameter: 0.55, segments: 6 }, scene);
      finial.position = new Vector3(0, baseY + spireH + 0.25, 0);
      parts.push({ mesh: finial, matKey: "gold_trim" });
    }
  } else if (roofStyle === "DOME") {
    const domeR = Math.min(w, d) * 0.52;
    const drum = MeshBuilder.CreateCylinder(
      `${id}_drum`,
      { diameter: domeR * 1.92, height: 1.4, tessellation: 12 },
      scene,
    );
    drum.position = new Vector3(0, baseY + 0.7, 0);
    parts.push({ mesh: drum, matKey: "limestone_ivory" });

    const dome = MeshBuilder.CreateSphere(
      `${id}_dome`,
      { diameter: domeR * 2.0, segments: lod === 0 ? 12 : 8, slice: 0.55 },
      scene,
    );
    dome.position = new Vector3(0, baseY + 1.35, 0);
    parts.push({ mesh: dome, matKey: roofMat });

    if (lod === 0) {
      const spireTip = MeshBuilder.CreateCylinder(
        `${id}_dome_spire`,
        { diameterTop: 0.08, diameterBottom: 0.32, height: 2.2, tessellation: 6 },
        scene,
      );
      spireTip.position = new Vector3(0, baseY + 1.35 + domeR + 0.9, 0);
      parts.push({ mesh: spireTip, matKey: "gold_trim" });
    }
  } else if (roofStyle === "BATTLEMENT") {
    const parapet = MeshBuilder.CreateBox(
      `${id}_parapet`,
      { width: w + 0.5, height: 0.9, depth: d + 0.5 },
      scene,
    );
    parapet.position = new Vector3(0, baseY + 0.45, 0);
    parts.push({ mesh: parapet, matKey: "stone_dark" });

    if (lod === 0) {
      const merlonCountX = Math.max(3, Math.floor(w / 1.8));
      for (let i = 0; i < merlonCountX; i++) {
        const mx = -w * 0.46 + (i / Math.max(1, merlonCountX - 1)) * w * 0.92;
        for (const sz of [-1, 1] as const) {
          const m = MeshBuilder.CreateBox(`${id}_merlon_${i}_${sz}`, { width: 0.7, height: 0.65, depth: 0.5 }, scene);
          m.position = new Vector3(mx, baseY + 1.2, sz * (d * 0.5));
          parts.push({ mesh: m, matKey: "limestone_ivory" });
        }
      }
    }
  } else {
    // SHED (sloped industrial / workshop roof)
    const shed = MeshBuilder.CreateBox(
      `${id}_roof_shed`,
      { width: w + 0.8, height: 0.45, depth: d + 0.9 },
      scene,
    );
    shed.rotation.x = 0.22;
    shed.position = new Vector3(0, baseY + 0.65, 0);
    parts.push({ mesh: shed, matKey: roofMat });
  }

  // Optional LOD0 dormers on gable/hipped roofs
  if (lod === 0 && spec.hasDormers && (roofStyle === "GABLE" || roofStyle === "HIPPED")) {
    const dormer = MeshBuilder.CreateBox(`${id}_dormer`, { width: 1.4, height: 1.3, depth: 1.4 }, scene);
    dormer.position = new Vector3(0, baseY + roofH * 0.42, d * 0.34);
    parts.push({ mesh: dormer, matKey: "plaster_timber" });
    const dWin = MeshBuilder.CreateBox(`${id}_dormer_win`, { width: 0.75, height: 0.8, depth: 0.14 }, scene);
    dWin.position = new Vector3(0, baseY + roofH * 0.42, d * 0.34 + 0.72);
    parts.push({ mesh: dWin, matKey: "window_warm" });
  }

  // Optional LOD0 stone chimney
  if (lod === 0 && spec.hasChimney) {
    const chH = spec.archetype === "BLACKSMITH_WORKSHOP" ? 3.8 : 2.3;
    const chimney = MeshBuilder.CreateBox(
      `${id}_chimney`,
      { width: 0.82, height: chH, depth: 0.82 },
      scene,
    );
    chimney.position = new Vector3(w * 0.28, baseY + chH * 0.55, -d * 0.18);
    parts.push({
      mesh: chimney,
      matKey: spec.archetype === "BLACKSMITH_WORKSHOP" ? "forge_brick" : "stone_dark",
    });
  }

  return parts;
}
