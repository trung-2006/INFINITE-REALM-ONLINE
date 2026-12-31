import { Matrix, MeshBuilder, Scene, Vector3 } from "@babylonjs/core";
import { generateBuildingFacadeParts } from "./CityFacadeGenerator";
import { generateBuildingRoofParts, type CityMeshPart } from "./CityRoofGenerator";
import type { CityBuildingSpec, CityLODLevel, CityMaterialKey } from "./CityTypes";

function resolveWallMaterial(spec: CityBuildingSpec): CityMaterialKey {
  if (spec.wallMat) return spec.wallMat;
  switch (spec.archetype) {
    case "BLACKSMITH_WORKSHOP":
      return "forge_brick";
    case "CASTLE_KEEP":
    case "RELIGIOUS_CHAPEL":
    case "WATCH_TOWER":
      return "limestone_ivory";
    case "WAREHOUSE":
      return "stone_dark";
    default:
      return "plaster_timber";
  }
}

/**
 * Generates all world-space baked mesh parts for a single building at the requested LOD.
 * Parts are grouped and merged by CityBuildingFactory to keep draw calls minimal.
 */
export function generateCityBuildingParts(
  scene: Scene,
  spec: CityBuildingSpec,
  lod: CityLODLevel,
): CityMeshPart[] {
  const parts: CityMeshPart[] = [];
  const { id, width: w, depth: d, floors, floorHeight } = spec;
  const plinthH = 0.7;
  const totalWallH = floors * floorHeight;
  const wallMat = resolveWallMaterial(spec);

  // 1. Stone foundation plinth
  const plinth = MeshBuilder.CreateBox(
    `${id}_plinth`,
    { width: w + 0.42, height: plinthH, depth: d + 0.42 },
    scene,
  );
  plinth.position = new Vector3(0, plinthH * 0.5, 0);
  parts.push({ mesh: plinth, matKey: "stone_dark" });

  // 2. Main building wall volume (with subtle upper-floor overhang/jetty for townhouses at LOD0)
  if (lod === 0 && floors >= 2 && (spec.archetype === "MULTI_FLOOR_TOWNHOUSE" || spec.archetype === "INN")) {
    const lowerWall = MeshBuilder.CreateBox(
      `${id}_wallLower`,
      { width: w, height: floorHeight, depth: d },
      scene,
    );
    lowerWall.position = new Vector3(0, plinthH + floorHeight * 0.5, 0);
    parts.push({ mesh: lowerWall, matKey: "limestone_ivory" });

    const upperH = (floors - 1) * floorHeight;
    const upperWall = MeshBuilder.CreateBox(
      `${id}_wallUpper`,
      { width: w + 0.36, height: upperH, depth: d + 0.36 },
      scene,
    );
    upperWall.position = new Vector3(0, plinthH + floorHeight + upperH * 0.5, 0);
    parts.push({ mesh: upperWall, matKey: wallMat });
  } else {
    const walls = MeshBuilder.CreateBox(
      `${id}_walls`,
      { width: w, height: totalWallH, depth: d },
      scene,
    );
    walls.position = new Vector3(0, plinthH + totalWallH * 0.5, 0);
    parts.push({ mesh: walls, matKey: wallMat });
  }

  // 3. Facade architectural details
  parts.push(...generateBuildingFacadeParts(scene, spec, plinthH, totalWallH, lod));

  // 4. Roof + chimney + dormers
  parts.push(...generateBuildingRoofParts(scene, spec, plinthH + totalWallH, lod));

  // 5. Optional corner turret annex (Guild Hall, Arcane Library, Keeps)
  if (spec.hasTowerAnnex && lod <= 1) {
    const turretH = totalWallH + 2.8;
    const turret = MeshBuilder.CreateCylinder(
      `${id}_turret`,
      { diameter: 2.9, height: turretH, tessellation: lod === 0 ? 10 : 6 },
      scene,
    );
    turret.position = new Vector3(-w * 0.44, plinthH + turretH * 0.5, -d * 0.3);
    parts.push({ mesh: turret, matKey: "limestone_ivory" });

    const cap = MeshBuilder.CreateCylinder(
      `${id}_turretCap`,
      { diameterTop: 0.14, diameterBottom: 3.5, height: 3.0, tessellation: lod === 0 ? 10 : 6 },
      scene,
    );
    cap.position = new Vector3(-w * 0.44, plinthH + turretH + 1.45, -d * 0.3);
    parts.push({ mesh: cap, matKey: spec.roofMat });
  }

  // Bake world transform (rotationY + translation) into every part for clean static batching
  const worldMatrix = Matrix.RotationY(spec.rotY).multiply(Matrix.Translation(spec.x, 0, spec.z));
  for (const part of parts) {
    part.mesh.bakeCurrentTransformIntoVertices();
    part.mesh.bakeTransformIntoVertices(worldMatrix);
    part.mesh.isPickable = false;
  }

  return parts;
}
