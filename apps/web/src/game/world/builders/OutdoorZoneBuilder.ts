import {
  InstancedMesh,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { GroundPhysics } from "../../physics/GroundPhysics";
import type { WorldMaterialPalette } from "./SharedMaterials";
import type { BuiltSectionHandles } from "./TerrainBuilder";

export function buildOutdoorAndMysticForest(
  scene: Scene,
  physics: GroundPhysics,
  palette: WorldMaterialPalette,
  shadowGenerator: ShadowGenerator,
): BuiltSectionHandles {
  const meshes: Mesh[] = [];
  const instances: InstancedMesh[] = [];
  const animatedCrystals: { mesh: Mesh | InstancedMesh; baseY: number; phase: number }[] = [];
  let windmillBladesPivot: TransformNode | null = null;

  const track = (mesh: Mesh, castShadow = false, receiveShadows = false): Mesh => {
    mesh.isPickable = false;
    mesh.receiveShadows = receiveShadows;
    if (castShadow) {
      shadowGenerator.addShadowCaster(mesh);
    }
    meshes.push(mesh);
    return mesh;
  };

  // ==========================================================
  // 1. OUTSKIRTS — Tranquil Pond, Crystal Stream & Wooden Pier
  // ==========================================================
  const pondX = -22;
  const pondZ = 52;
  const pondWater = track(
    MeshBuilder.CreateDisc("outskirtsPondWater", { radius: 9.2, tessellation: 28 }, scene),
  );
  pondWater.rotation.x = Math.PI / 2;
  pondWater.position = new Vector3(pondX, 0.04, pondZ);
  pondWater.material = palette.waterMat;

  // Open curved stone bank rim leaving a clean entrance gap for the East wooden pier
  const rimRadius = 9.3;
  const gapHalfAngle = 0.22; // Opens z ∈ [~49.97, ~54.03] cleanly around pier (z ∈ [50.7, 53.3])
  const rimSegments = 30;
  const rimPath: Vector3[] = [];
  for (let i = 0; i <= rimSegments; i++) {
    const t = i / rimSegments;
    const angle = gapHalfAngle + t * (Math.PI * 2 - gapHalfAngle * 2);
    rimPath.push(
      new Vector3(pondX + Math.cos(angle) * rimRadius, 0.16, pondZ + Math.sin(angle) * rimRadius),
    );
  }
  const pondRim = track(
    MeshBuilder.CreateTube(
      "outskirtsPondRim",
      { path: rimPath, radius: 0.36, tessellation: 10, cap: Mesh.CAP_ALL },
      scene,
    ),
  );
  pondRim.material = palette.stoneLightMat;

  // Flanking stone bollards framing the pier opening cleanly
  for (const sign of [-1, 1] as const) {
    const bx = pondX + Math.cos(gapHalfAngle) * rimRadius;
    const bz = pondZ + sign * Math.sin(gapHalfAngle) * rimRadius;
    const bollard = track(
      MeshBuilder.CreateCylinder(
        `pondPierBollard_${sign > 0 ? "N" : "S"}`,
        { diameter: 0.72, height: 0.62, tessellation: 10 },
        scene,
      ),
    );
    bollard.position = new Vector3(bx, 0.31, bz);
    bollard.material = palette.stoneLightMat;
  }

  // Flowing stream connecting Forest Headwaters (-20, 82) down into Pond (-22, 52)
  const stream = track(
    MeshBuilder.CreateGround("outskirtsStream", { width: 3.4, height: 24, subdivisions: 1 }, scene),
  );
  stream.position = new Vector3(-21, 0.035, 69);
  stream.rotation.y = 0.08;
  stream.material = palette.waterMat;

  // Scenic walkable wooden pier jutting over the East bank of the pond
  const pier = track(
    MeshBuilder.CreateBox("pondWoodenPier", { width: 5.4, height: 0.3, depth: 2.6 }, scene),
    false,
    true,
  );
  pier.position = new Vector3(-13.8, 0.22, pondZ);
  pier.material = palette.timberMat;

  // Timber support pilings anchoring the pier cleanly into the pond bed
  for (const px of [-16.1, -13.6, -11.5]) {
    for (const pz of [pondZ - 1.05, pondZ + 1.05]) {
      const piling = track(
        MeshBuilder.CreateCylinder(
          `pondPierPiling_${px}_${pz}`,
          { diameter: 0.24, height: 0.42, tessellation: 8 },
          scene,
        ),
      );
      piling.position = new Vector3(px, 0.16, pz);
      piling.material = palette.barkMat;
    }
  }

  physics.addPlatform({
    id: "pond_pier",
    minX: -16.5,
    maxX: -11.1,
    minZ: pondZ - 1.3,
    maxZ: pondZ + 1.3,
    topY: 0.37,
    maxStepUp: 0.38,
  });

  // Soft water boundary collider over deep pond center so player doesn't wade into deep water
  physics.addCylinderCollider({ id: "outskirts_pond", x: pondX - 1.2, z: pondZ, radius: 6.4, maxY: 2 });

  // ==========================================================
  // 2. OUTSKIRTS — East Meadow Fantasy Windmill Landmark (24, 0, 50)
  // ==========================================================
  const wmX = 24;
  const wmZ = 50;
  const wmBody = track(
    MeshBuilder.CreateCylinder(
      "meadowWindmillBody",
      { diameterTop: 3.6, diameterBottom: 5.8, height: 10.0, tessellation: 10 },
      scene,
    ),
    true,
    true,
  );
  wmBody.position = new Vector3(wmX, 5.0, wmZ);
  wmBody.material = palette.plasterMat;

  const wmRoof = track(
    MeshBuilder.CreateCylinder(
      "meadowWindmillRoof",
      { diameterTop: 0.15, diameterBottom: 4.5, height: 3.4, tessellation: 10 },
      scene,
    ),
  );
  wmRoof.position = new Vector3(wmX, 11.6, wmZ);
  wmRoof.material = palette.roofCrimsonMat;

  windmillBladesPivot = new TransformNode("windmillBladesPivot", scene);
  windmillBladesPivot.position = new Vector3(wmX - 2.3, 8.2, wmZ);
  windmillBladesPivot.rotation.y = Math.PI / 2;

  for (let b = 0; b < 4; b++) {
    const blade = track(
      MeshBuilder.CreateBox(`windmillBlade_${b}`, { width: 0.75, height: 4.4, depth: 0.14 }, scene),
    );
    blade.parent = windmillBladesPivot;
    const angle = (b * Math.PI) / 2;
    blade.position = new Vector3(Math.sin(angle) * 2.2, Math.cos(angle) * 2.2, 0);
    blade.rotation.z = -angle;
    blade.material = palette.timberMat;
  }

  physics.addCylinderCollider({ id: "meadow_windmill", x: wmX, z: wmZ, radius: 3.0, maxY: 12 });

  // Trail Wooden Signposts along Outskirts road
  const signpostLocations: readonly [number, number][] = [
    [-4.2, 41],
    [5.0, 62],
    [-4.2, 74],
  ];
  signpostLocations.forEach(([sx, sz], idx) => {
    const post = track(
      MeshBuilder.CreateCylinder(
        `trailSignPost_${idx}`,
        { diameter: 0.22, height: 2.4, tessellation: 6 },
        scene,
      ),
    );
    post.position = new Vector3(sx, 1.2, sz);
    post.material = palette.timberMat;

    const board = track(
      MeshBuilder.CreateBox(`trailSignBoard_${idx}`, { width: 1.5, height: 0.5, depth: 0.12 }, scene),
    );
    board.position = new Vector3(sx + 0.2, 2.05, sz);
    board.rotation.y = idx % 2 === 0 ? 0.25 : -0.25;
    board.material = palette.plasterMat;

    physics.addCylinderCollider({ id: `signpost_${idx}`, x: sx, z: sz, radius: 0.28, maxY: 2.5 });
  });

  // ==========================================================
  // 3. INSTANCED FOREST TREES (Emerald Pine & Mystic Spirit Trees)
  // ==========================================================
  const trunkTemplate = track(
    MeshBuilder.CreateCylinder(
      "forestTrunkTemplate",
      { diameterTop: 0.36, diameterBottom: 0.65, height: 3.6, tessellation: 7 },
      scene,
    ),
  );
  trunkTemplate.material = palette.barkMat;
  trunkTemplate.isVisible = false;

  const pineLowerTemplate = track(
    MeshBuilder.CreateCylinder(
      "forestPineLowerTemplate",
      { diameterTop: 0.5, diameterBottom: 4.2, height: 4.2, tessellation: 7 },
      scene,
    ),
  );
  pineLowerTemplate.material = palette.foliageEmeraldMat;
  pineLowerTemplate.isVisible = false;

  const pineUpperTemplate = track(
    MeshBuilder.CreateCylinder(
      "forestPineUpperTemplate",
      { diameterTop: 0.15, diameterBottom: 2.8, height: 3.4, tessellation: 7 },
      scene,
    ),
  );
  pineUpperTemplate.material = palette.foliageEmeraldMat;
  pineUpperTemplate.isVisible = false;

  const spiritCrownTemplate = track(
    MeshBuilder.CreateSphere("spiritCrownTemplate", { diameter: 4.2, segments: 8 }, scene),
  );
  spiritCrownTemplate.material = palette.foliageSpiritMat;
  spiritCrownTemplate.isVisible = false;

  // Carefully placed across Outskirts & Mystic Forest (keeping central road x ∈ [-6, 6] clear)
  const treeSpecs: readonly { x: number; z: number; scale: number; spirit: boolean }[] = [
    // Outskirts scattered trees
    { x: -14, z: 40, scale: 0.95, spirit: false },
    { x: -34, z: 44, scale: 1.15, spirit: false },
    { x: -36, z: 58, scale: 1.05, spirit: false },
    { x: 14, z: 42, scale: 1.0, spirit: false },
    { x: 13, z: 58, scale: 1.1, spirit: false },
    { x: 35, z: 42, scale: 1.2, spirit: false },
    { x: 34, z: 62, scale: 1.05, spirit: false },
    // Mystic Forest West Woods
    { x: -10, z: 74, scale: 1.15, spirit: false },
    { x: -18, z: 78, scale: 1.25, spirit: true },
    { x: -11, z: 85, scale: 1.05, spirit: true },
    { x: -26, z: 86, scale: 1.3, spirit: false },
    { x: -14, z: 95, scale: 1.2, spirit: false },
    { x: -25, z: 97, scale: 1.25, spirit: true },
    { x: -9, z: 102, scale: 1.1, spirit: true },
    { x: -34, z: 78, scale: 1.3, spirit: false },
    { x: -38, z: 92, scale: 1.2, spirit: false },
    { x: -32, z: 103, scale: 1.15, spirit: true },
    // Mystic Forest East Woods (framing Shrine Clearing at x=20, z=88)
    { x: 10, z: 74, scale: 1.1, spirit: false },
    { x: 18, z: 75, scale: 1.2, spirit: true },
    { x: 28, z: 78, scale: 1.3, spirit: false },
    { x: 10, z: 82, scale: 1.0, spirit: false },
    { x: 30, z: 88, scale: 1.25, spirit: true },
    { x: 11, z: 96, scale: 1.15, spirit: true },
    { x: 22, z: 98, scale: 1.2, spirit: false },
    { x: 32, z: 101, scale: 1.25, spirit: false },
    { x: 9, z: 103, scale: 1.1, spirit: true },
    { x: 40, z: 82, scale: 1.35, spirit: false },
    { x: 40, z: 96, scale: 1.2, spirit: true },
  ];

  treeSpecs.forEach((t, idx) => {
    const trunk = trunkTemplate.createInstance(`forestTrunk_${idx}`);
    trunk.position = new Vector3(t.x, 1.8 * t.scale, t.z);
    trunk.scaling = new Vector3(t.scale, t.scale, t.scale);
    trunk.isPickable = false;
    instances.push(trunk);

    if (t.spirit) {
      const crown = spiritCrownTemplate.createInstance(`spiritCrown_${idx}`);
      crown.position = new Vector3(t.x, 4.6 * t.scale, t.z);
      crown.scaling = new Vector3(t.scale, t.scale * 0.9, t.scale);
      crown.isPickable = false;
      instances.push(crown);
    } else {
      const lower = pineLowerTemplate.createInstance(`pineLower_${idx}`);
      lower.position = new Vector3(t.x, 4.1 * t.scale, t.z);
      lower.scaling = new Vector3(t.scale, t.scale, t.scale);
      lower.isPickable = false;
      instances.push(lower);

      const upper = pineUpperTemplate.createInstance(`pineUpper_${idx}`);
      upper.position = new Vector3(t.x, 6.4 * t.scale, t.z);
      upper.scaling = new Vector3(t.scale, t.scale, t.scale);
      upper.isPickable = false;
      instances.push(upper);
    }

    physics.addCylinderCollider({
      id: `forest_tree_${idx}`,
      x: t.x,
      z: t.z,
      radius: 0.45 * t.scale,
      maxY: 6.5 * t.scale,
    });
  });

  // ==========================================================
  // 4. INSTANCED BOULDERS & BUSHES
  // ==========================================================
  const rockTemplate = track(
    MeshBuilder.CreatePolyhedron("forestRockTemplate", { type: 2, size: 1.25 }, scene),
  );
  rockTemplate.material = palette.stoneDarkMat;
  rockTemplate.isVisible = false;

  const bushTemplate = track(
    MeshBuilder.CreateSphere(
      "forestBushTemplate",
      { diameterX: 1.9, diameterY: 1.15, diameterZ: 1.7, segments: 7 },
      scene,
    ),
  );
  bushTemplate.material = palette.foliageEmeraldMat;
  bushTemplate.isVisible = false;

  const rockCoords: readonly [number, number, number][] = [
    [-11, 46, 0.9],
    [-29, 55, 1.3],
    [15, 49, 1.1],
    [19, 64, 1.2],
    [-16, 71, 1.15],
    [-8.5, 81, 0.95],
    [8.5, 79, 0.9],
    [-19, 91, 1.35],
    [14, 92, 1.05],
    [25, 83, 1.25],
    [-12, 100, 1.1],
    [15, 102, 1.15],
  ];

  rockCoords.forEach(([rx, rz, scale], idx) => {
    const rock = rockTemplate.createInstance(`boulder_${idx}`);
    rock.position = new Vector3(rx, 0.62 * scale, rz);
    rock.scaling = new Vector3(scale, scale * 0.72, scale);
    rock.rotation.y = idx * 1.1;
    rock.isPickable = false;
    instances.push(rock);

    physics.addCylinderCollider({
      id: `boulder_${idx}`,
      x: rx,
      z: rz,
      radius: 1.05 * scale,
      maxY: 1.4 * scale,
    });
  });

  const bushCoords: readonly [number, number][] = [
    [-7.5, 44],
    [7.8, 46],
    [-9.5, 57],
    [8.5, 56],
    [-14, 64],
    [10, 66],
    [-7.5, 77],
    [8.0, 77],
    [-8.0, 91],
    [8.0, 93],
    [-15, 84],
    [16, 84],
    [24, 92],
    [-16, 98],
  ];

  bushCoords.forEach(([bx, bz], idx) => {
    const bush = bushTemplate.createInstance(`bush_${idx}`);
    bush.position = new Vector3(bx, 0.45, bz);
    bush.rotation.y = idx * 0.8;
    bush.isPickable = false;
    instances.push(bush);
  });

  // ==========================================================
  // 5. MYSTIC FOREST — Glowing Magic Crystals & Shrine Clearing
  // ==========================================================
  const cyanCrystalTemplate = track(
    MeshBuilder.CreatePolyhedron("forestCrystalCyanTemplate", { type: 1, size: 0.78 }, scene),
  );
  cyanCrystalTemplate.material = palette.magicCyanMat;
  cyanCrystalTemplate.isVisible = false;

  const violetCrystalTemplate = track(
    MeshBuilder.CreatePolyhedron("forestCrystalVioletTemplate", { type: 1, size: 0.92 }, scene),
  );
  violetCrystalTemplate.material = palette.magicVioletMat;
  violetCrystalTemplate.isVisible = false;

  const crystalSpecs: readonly { x: number; z: number; violet: boolean; y: number }[] = [
    { x: -6.8, z: 75, violet: false, y: 1.25 },
    { x: 6.8, z: 79, violet: true, y: 1.45 },
    { x: -7.2, z: 89, violet: true, y: 1.4 },
    { x: 7.4, z: 96, violet: false, y: 1.3 },
    { x: -16, z: 85, violet: false, y: 1.5 },
    { x: 20, z: 88, violet: true, y: 2.35 }, // Shrine centerpiece crystal
  ];

  crystalSpecs.forEach((c, idx) => {
    const template = c.violet ? violetCrystalTemplate : cyanCrystalTemplate;
    const inst = template.createInstance(`mysticCrystal_${idx}`);
    inst.position = new Vector3(c.x, c.y, c.z);
    inst.isPickable = false;
    instances.push(inst);
    animatedCrystals.push({ mesh: inst, baseY: c.y, phase: idx * 1.15 });

    if (idx < crystalSpecs.length - 1) {
      physics.addCylinderCollider({ id: `crystal_${idx}`, x: c.x, z: c.z, radius: 0.75, maxY: 2.5 });
    }
  });

  // Forest Shrine Clearing at (20, 0, 88)
  const shrineBase = track(
    MeshBuilder.CreateCylinder(
      "mysticShrineDais",
      { diameter: 7.2, height: 0.45, tessellation: 16 },
      scene,
    ),
    false,
    true,
  );
  shrineBase.position = new Vector3(20, 0.225, 88);
  shrineBase.material = palette.ancientStoneMat;
  physics.addPlatform({
    id: "mystic_shrine_dais",
    minX: 16.4,
    maxX: 23.6,
    minZ: 84.4,
    maxZ: 91.6,
    topY: 0.45,
    maxStepUp: 0.46,
    cylinderRadius: 3.6,
  });

  const shrineAltar = track(
    MeshBuilder.CreateCylinder(
      "mysticShrineAltar",
      { diameterTop: 1.2, diameterBottom: 1.6, height: 1.1, tessellation: 8 },
      scene,
    ),
  );
  shrineAltar.position = new Vector3(20, 0.95, 88);
  shrineAltar.material = palette.stoneLightMat;
  physics.addCylinderCollider({ id: "mystic_shrine_altar", x: 20, z: 88, radius: 0.85, maxY: 3.0 });

  return {
    meshes,
    updateAmbient: (elapsedSeconds: number) => {
      if (windmillBladesPivot) {
        windmillBladesPivot.rotation.z = elapsedSeconds * 0.75;
      }
      for (const c of animatedCrystals) {
        c.mesh.position.y = c.baseY + Math.sin(elapsedSeconds * 2.1 + c.phase) * 0.2;
        c.mesh.rotation.y = elapsedSeconds * 0.9 + c.phase;
      }
    },
    dispose: () => {
      windmillBladesPivot?.dispose();
      for (const inst of instances) {
        inst.dispose();
      }
      for (const mesh of meshes) {
        mesh.dispose();
      }
    },
  };
}
