import {
  AbstractMesh,
  InstancedMesh,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  Vector3,
} from "@babylonjs/core";
import type { GroundPhysics } from "../../physics/GroundPhysics";
import type { WorldMaterialPalette } from "./SharedMaterials";
import type { BuiltSectionHandles } from "./TerrainBuilder";

interface FantasyBuildingSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly wallHeight: number;
  readonly rotY: number;
  readonly roofMat: StandardMaterial;
  readonly hasAwning?: boolean;
  readonly hasTowerAnnex?: boolean;
}

export function buildStartingCity(
  scene: Scene,
  physics: GroundPhysics,
  palette: WorldMaterialPalette,
  shadowGenerator: ShadowGenerator,
): BuiltSectionHandles {
  const meshes: Mesh[] = [];
  const instances: InstancedMesh[] = [];
  const animatedNodes: { mesh: AbstractMesh; mode: "spin" | "bob"; baseY: number; speed: number }[] =
    [];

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
  // 1. Central Sanctuary Plaza & Paved Stone Boulevards
  // ==========================================================
  const plaza = track(
    MeshBuilder.CreateDisc("cityCentralPlaza", { radius: 14.5, tessellation: 40 }, scene),
    false,
    true,
  );
  plaza.rotation.x = Math.PI / 2;
  plaza.position = new Vector3(0, 0.02, 2);
  plaza.material = palette.cobbleMat;

  const plazaRuneRing = track(
    MeshBuilder.CreateTorus(
      "cityPlazaRuneRing",
      { diameter: 28.4, thickness: 0.16, tessellation: 48 },
      scene,
    ),
  );
  plazaRuneRing.position = new Vector3(0, 0.05, 2);
  plazaRuneRing.material = palette.goldTrimMat;

  // Main North-South Boulevard (z = -24 to z = 34)
  const mainAve = track(
    MeshBuilder.CreateGround("cityMainBoulevard", { width: 8.6, height: 58, subdivisions: 1 }, scene),
    false,
    true,
  );
  mainAve.position = new Vector3(0, 0.016, 5);
  mainAve.material = palette.cobbleMat;

  // East-West Cross Boulevard (x = -24 to x = 24 at z = 2)
  const crossAve = track(
    MeshBuilder.CreateGround("cityCrossBoulevard", { width: 48, height: 6.8, subdivisions: 1 }, scene),
    false,
    true,
  );
  crossAve.position = new Vector3(0, 0.015, 2);
  crossAve.material = palette.cobbleMat;

  // ==========================================================
  // 2. Central Sculpted Arcane Fountain (0, 0, 2)
  // ==========================================================
  const fountainBase = track(
    MeshBuilder.CreateCylinder(
      "fountainBasin",
      { diameter: 5.4, height: 0.72, tessellation: 16 },
      scene,
    ),
    true,
    true,
  );
  fountainBase.position = new Vector3(0, 0.36, 2);
  fountainBase.material = palette.stoneLightMat;

  const fountainWater = track(
    MeshBuilder.CreateCylinder(
      "fountainWater",
      { diameter: 4.7, height: 0.12, tessellation: 16 },
      scene,
    ),
  );
  fountainWater.position = new Vector3(0, 0.68, 2);
  fountainWater.material = palette.waterMat;

  const fountainSpire = track(
    MeshBuilder.CreateCylinder(
      "fountainSpire",
      { diameterTop: 0.55, diameterBottom: 1.35, height: 2.3, tessellation: 10 },
      scene,
    ),
    true,
  );
  fountainSpire.position = new Vector3(0, 1.5, 2);
  fountainSpire.material = palette.stoneLightMat;

  const fountainCrystal = track(
    MeshBuilder.CreatePolyhedron("fountainCrystal", { type: 1, size: 0.72 }, scene),
  );
  fountainCrystal.position = new Vector3(0, 3.65, 2);
  fountainCrystal.material = palette.magicCyanMat;
  animatedNodes.push({ mesh: fountainCrystal, mode: "bob", baseY: 3.65, speed: 1.8 });

  const fountainHalo = track(
    MeshBuilder.CreateTorus(
      "fountainHalo",
      { diameter: 2.1, thickness: 0.07, tessellation: 32 },
      scene,
    ),
  );
  fountainHalo.position = new Vector3(0, 3.65, 2);
  fountainHalo.rotation.x = Math.PI / 5;
  fountainHalo.material = palette.goldTrimMat;
  animatedNodes.push({ mesh: fountainHalo, mode: "spin", baseY: 3.65, speed: 0.9 });

  physics.addCylinderCollider({ id: "city_fountain", x: 0, z: 2, radius: 2.75, maxY: 4.5 });

  // ==========================================================
  // 3. Landmark: Grand Fantasy Clock Tower (-19, 0, 15)
  // ==========================================================
  const ctX = -19;
  const ctZ = 15;
  const ctBase = track(
    MeshBuilder.CreateBox("clockTowerBase", { width: 5.8, height: 3.2, depth: 5.8 }, scene),
    true,
    true,
  );
  ctBase.position = new Vector3(ctX, 1.6, ctZ);
  ctBase.material = palette.stoneDarkMat;

  const ctShaft = track(
    MeshBuilder.CreateBox("clockTowerShaft", { width: 4.4, height: 9.2, depth: 4.4 }, scene),
    true,
  );
  ctShaft.position = new Vector3(ctX, 7.6, ctZ);
  ctShaft.material = palette.stoneLightMat;

  const ctBelfry = track(
    MeshBuilder.CreateBox("clockTowerBelfry", { width: 4.9, height: 3.4, depth: 4.9 }, scene),
  );
  ctBelfry.position = new Vector3(ctX, 13.6, ctZ);
  ctBelfry.material = palette.plasterMat;

  const ctCornice = track(
    MeshBuilder.CreateBox("clockTowerCornice", { width: 5.5, height: 0.45, depth: 5.5 }, scene),
  );
  ctCornice.position = new Vector3(ctX, 12.0, ctZ);
  ctCornice.material = palette.goldTrimMat;

  // 4 Clock Dials facing all cardinal directions
  const dialOffsets = [
    { dx: 0, dz: 2.5, ry: 0 },
    { dx: 0, dz: -2.5, ry: Math.PI },
    { dx: 2.5, dz: 0, ry: Math.PI / 2 },
    { dx: -2.5, dz: 0, ry: -Math.PI / 2 },
  ] as const;
  dialOffsets.forEach((d, idx) => {
    const dial = track(
      MeshBuilder.CreateCylinder(
        `clockDial_${idx}`,
        { diameter: 2.25, height: 0.14, tessellation: 20 },
        scene,
      ),
    );
    dial.position = new Vector3(ctX + d.dx, 13.7, ctZ + d.dz);
    dial.rotation.x = Math.PI / 2;
    dial.rotation.y = d.ry;
    dial.material = palette.clockFaceMat;
  });

  const ctRoof = track(
    MeshBuilder.CreateCylinder(
      "clockTowerSpire",
      { diameterTop: 0.12, diameterBottom: 6.2, height: 6.8, tessellation: 4 },
      scene,
    ),
  );
  ctRoof.position = new Vector3(ctX, 18.6, ctZ);
  ctRoof.rotation.y = Math.PI / 4;
  ctRoof.material = palette.roofBlueMat;

  const ctHalo = track(
    MeshBuilder.CreateTorus(
      "clockTowerHalo",
      { diameter: 4.4, thickness: 0.12, tessellation: 32 },
      scene,
    ),
  );
  ctHalo.position = new Vector3(ctX, 20.5, ctZ);
  ctHalo.rotation.x = Math.PI / 7;
  ctHalo.material = palette.magicCyanMat;
  animatedNodes.push({ mesh: ctHalo, mode: "spin", baseY: 20.5, speed: 0.65 });

  physics.addBoxCollider({
    id: "clock_tower",
    minX: ctX - 3.0,
    maxX: ctX + 3.0,
    minZ: ctZ - 3.0,
    maxZ: ctZ + 3.0,
    maxY: 22,
  });

  // ==========================================================
  // 4. Six Detailed Fantasy Buildings (Multi-part Architecture)
  // ==========================================================
  const buildingSpecs: readonly FantasyBuildingSpec[] = [
    {
      id: "guild_hall",
      x: 20,
      z: 15,
      width: 9.2,
      depth: 7.4,
      wallHeight: 5.2,
      rotY: -Math.PI / 2,
      roofMat: palette.roofBlueMat,
      hasAwning: true,
      hasTowerAnnex: true,
    },
    {
      id: "adventurer_inn",
      x: -20,
      z: -11,
      width: 8.6,
      depth: 6.8,
      wallHeight: 4.8,
      rotY: Math.PI / 2,
      roofMat: palette.roofCrimsonMat,
      hasAwning: true,
    },
    {
      id: "apothecary_forge",
      x: 20,
      z: -11,
      width: 8.0,
      depth: 6.4,
      wallHeight: 4.5,
      rotY: -Math.PI / 2,
      roofMat: palette.roofEmeraldMat,
      hasAwning: true,
    },
    {
      id: "arcane_library",
      x: -24,
      z: 2,
      width: 7.4,
      depth: 7.0,
      wallHeight: 5.4,
      rotY: Math.PI / 2,
      roofMat: palette.roofBlueMat,
      hasTowerAnnex: true,
    },
    {
      id: "merchant_pavilion",
      x: 24,
      z: 2,
      width: 7.4,
      depth: 6.6,
      wallHeight: 4.4,
      rotY: -Math.PI / 2,
      roofMat: palette.roofCrimsonMat,
      hasAwning: true,
    },
    {
      id: "south_watchhouse",
      x: -11,
      z: -23,
      width: 7.6,
      depth: 5.8,
      wallHeight: 4.6,
      rotY: 0,
      roofMat: palette.roofEmeraldMat,
    },
  ];

  for (const spec of buildingSpecs) {
    buildFantasyHouse(scene, spec, palette, physics, track);
  }

  // ==========================================================
  // 5. City Walls & Monumental North City Gate (z = 32)
  // ==========================================================
  const gateZ = 32;
  // Twin Gate Towers flanking the 9.2m wide open road archway
  for (const side of [-1, 1] as const) {
    const tx = side * 6.8;
    const tower = track(
      MeshBuilder.CreateCylinder(
        `northGateTower_${side > 0 ? "E" : "W"}`,
        { diameter: 4.6, height: 10.2, tessellation: 10 },
        scene,
      ),
      true,
      true,
    );
    tower.position = new Vector3(tx, 5.1, gateZ);
    tower.material = palette.stoneLightMat;

    const cap = track(
      MeshBuilder.CreateCylinder(
        `northGateCap_${side > 0 ? "E" : "W"}`,
        { diameterTop: 0.2, diameterBottom: 5.6, height: 4.0, tessellation: 10 },
        scene,
      ),
    );
    cap.position = new Vector3(tx, 12.1, gateZ);
    cap.material = palette.roofBlueMat;

    const banner = track(
      MeshBuilder.CreateBox(
        `northGateBanner_${side > 0 ? "E" : "W"}`,
        { width: 0.9, height: 3.0, depth: 0.15 },
        scene,
      ),
    );
    banner.position = new Vector3(tx, 6.2, gateZ - 2.35);
    banner.material = palette.roofCrimsonMat;

    physics.addCylinderCollider({
      id: `north_gate_tower_${side > 0 ? "E" : "W"}`,
      x: tx,
      z: gateZ,
      radius: 2.35,
      maxY: 12,
    });
  }

  // Overhead Gate Archway Bridge (high enough for camera & player to pass freely beneath)
  const gateBridge = track(
    MeshBuilder.CreateBox("northGateBridge", { width: 13.6, height: 2.4, depth: 3.4 }, scene),
    true,
  );
  gateBridge.position = new Vector3(0, 7.6, gateZ);
  gateBridge.material = palette.stoneDarkMat;

  const gateCrest = track(
    MeshBuilder.CreatePolyhedron("northGateCrest", { type: 1, size: 0.7 }, scene),
  );
  gateCrest.position = new Vector3(0, 9.6, gateZ);
  gateCrest.material = palette.goldTrimMat;
  animatedNodes.push({ mesh: gateCrest, mode: "spin", baseY: 9.6, speed: 0.7 });

  // Perimeter Curtain Walls (North wings, East, West, South)
  const wallSegments = [
    { id: "wall_north_w", x: -21.5, z: gateZ, w: 25, d: 2.2, h: 6.2 },
    { id: "wall_north_e", x: 21.5, z: gateZ, w: 25, d: 2.2, h: 6.2 },
    { id: "wall_west", x: -34, z: 1, w: 2.2, d: 62, h: 6.2 },
    { id: "wall_east", x: 34, z: 1, w: 2.2, d: 62, h: 6.2 },
    { id: "wall_south", x: 0, z: -30, w: 68, d: 2.2, h: 5.4 },
  ] as const;

  for (const seg of wallSegments) {
    const wall = track(
      MeshBuilder.CreateBox(seg.id, { width: seg.w, height: seg.h, depth: seg.d }, scene),
      false,
      true,
    );
    wall.position = new Vector3(seg.x, seg.h / 2, seg.z);
    wall.material = palette.stoneDarkMat;

    const coping = track(
      MeshBuilder.CreateBox(
        `${seg.id}_coping`,
        { width: seg.w + 0.35, height: 0.45, depth: seg.d + 0.35 },
        scene,
      ),
    );
    coping.position = new Vector3(seg.x, seg.h + 0.2, seg.z);
    coping.material = palette.stoneLightMat;

    physics.addBoxCollider({
      id: seg.id,
      minX: seg.x - seg.w / 2,
      maxX: seg.x + seg.w / 2,
      minZ: seg.z - seg.d / 2,
      maxZ: seg.z + seg.d / 2,
      maxY: seg.h + 0.5,
    });
  }

  // ==========================================================
  // 6. Walkable Observation Terrace (South-East Overlook)
  // ==========================================================
  const terraceSteps = [
    { id: "overlook_step1", x: 11.5, z: -16.2, w: 4.8, d: 1.6, h: 0.45 },
    { id: "overlook_step2", x: 11.5, z: -18.0, w: 4.8, d: 2.0, h: 0.9 },
    { id: "overlook_deck", x: 11.5, z: -21.5, w: 6.8, d: 5.0, h: 1.35 },
  ] as const;

  for (const s of terraceSteps) {
    const mesh = track(
      MeshBuilder.CreateBox(s.id, { width: s.w, height: s.h, depth: s.d }, scene),
      true,
      true,
    );
    mesh.position = new Vector3(s.x, s.h / 2, s.z);
    mesh.material = palette.stoneLightMat;

    physics.addPlatform({
      id: s.id,
      minX: s.x - s.w / 2,
      maxX: s.x + s.w / 2,
      minZ: s.z - s.d / 2,
      maxZ: s.z + s.d / 2,
      topY: s.h,
      maxStepUp: 0.46,
    });
  }

  // ==========================================================
  // 7. Instanced Magic Street Lamps (Zero extra dynamic lights!)
  // ==========================================================
  const lampPostTemplate = track(
    MeshBuilder.CreateCylinder(
      "cityLampPostTemplate",
      { diameterTop: 0.14, diameterBottom: 0.24, height: 3.6, tessellation: 8 },
      scene,
    ),
  );
  lampPostTemplate.material = palette.stoneDarkMat;
  lampPostTemplate.isVisible = false;

  const lampGlobeTemplate = track(
    MeshBuilder.CreateSphere("cityLampGlobeTemplate", { diameter: 0.56, segments: 8 }, scene),
  );
  lampGlobeTemplate.material = palette.lampGlowMat;
  lampGlobeTemplate.isVisible = false;

  const lampPositions: readonly [number, number][] = [
    [-5.2, -16],
    [5.2, -16],
    [-5.2, -8],
    [5.2, -8],
    [-11.5, -5],
    [11.5, -5],
    [-11.5, 9],
    [11.5, 9],
    [-5.2, 16],
    [5.2, 16],
    [-5.2, 25],
    [5.2, 25],
    [-16, 2],
    [16, 2],
  ];

  lampPositions.forEach(([lx, lz], idx) => {
    const post = lampPostTemplate.createInstance(`lampPost_${idx}`);
    post.position = new Vector3(lx, 1.8, lz);
    post.isPickable = false;
    instances.push(post);

    const globe = lampGlobeTemplate.createInstance(`lampGlobe_${idx}`);
    globe.position = new Vector3(lx, 3.85, lz);
    globe.isPickable = false;
    instances.push(globe);

    physics.addCylinderCollider({ id: `lamp_${idx}`, x: lx, z: lz, radius: 0.25, maxY: 4.0 });
  });

  // ==========================================================
  // 8. Instanced Planter Flowerbeds & Ornamental City Trees
  // ==========================================================
  const planterBoxTemplate = track(
    MeshBuilder.CreateBox("planterBoxTemplate", { width: 2.6, height: 0.55, depth: 1.4 }, scene),
  );
  planterBoxTemplate.material = palette.stoneLightMat;
  planterBoxTemplate.isVisible = false;

  const blossomTemplate = track(
    MeshBuilder.CreateSphere(
      "planterBlossomTemplate",
      { diameterX: 2.3, diameterY: 0.65, diameterZ: 1.15, segments: 8 },
      scene,
    ),
  );
  blossomTemplate.material = palette.flowerPinkMat;
  blossomTemplate.isVisible = false;

  const flowerLocations: readonly [number, number, number][] = [
    [-9.2, -9.2, Math.PI / 4],
    [9.2, -9.2, -Math.PI / 4],
    [-9.2, 13.2, -Math.PI / 4],
    [9.2, 13.2, Math.PI / 4],
    [-12.5, -2.5, Math.PI / 2],
    [12.5, -2.5, Math.PI / 2],
    [-12.5, 6.5, Math.PI / 2],
    [12.5, 6.5, Math.PI / 2],
  ];

  flowerLocations.forEach(([fx, fz, rotY], idx) => {
    const box = planterBoxTemplate.createInstance(`planter_${idx}`);
    box.position = new Vector3(fx, 0.275, fz);
    box.rotation.y = rotY;
    box.isPickable = false;
    instances.push(box);

    const bush = blossomTemplate.createInstance(`blossom_${idx}`);
    bush.position = new Vector3(fx, 0.68, fz);
    bush.rotation.y = rotY;
    bush.isPickable = false;
    instances.push(bush);

    physics.addCylinderCollider({ id: `planter_${idx}`, x: fx, z: fz, radius: 1.15, maxY: 1.1 });
  });

  // Ornamental City Trees (Instanced)
  const cityTrunkTemplate = track(
    MeshBuilder.CreateCylinder(
      "cityTreeTrunkTemplate",
      { diameterTop: 0.32, diameterBottom: 0.5, height: 2.8, tessellation: 8 },
      scene,
    ),
  );
  cityTrunkTemplate.material = palette.barkMat;
  cityTrunkTemplate.isVisible = false;

  const cityCrownTemplate = track(
    MeshBuilder.CreateSphere("cityTreeCrownTemplate", { diameter: 3.4, segments: 9 }, scene),
  );
  cityCrownTemplate.material = palette.foliageEmeraldMat;
  cityCrownTemplate.isVisible = false;

  const cityTreeLocations: readonly [number, number][] = [
    [-12, 23],
    [12, 23],
    [-27, 23],
    [27, 23],
    [-27, -21],
    [27, -21],
    [-16, -18],
    [16, -24],
  ];

  cityTreeLocations.forEach(([tx, tz], idx) => {
    const trunk = cityTrunkTemplate.createInstance(`cityTreeTrunk_${idx}`);
    trunk.position = new Vector3(tx, 1.4, tz);
    trunk.isPickable = false;
    instances.push(trunk);

    const crown = cityCrownTemplate.createInstance(`cityTreeCrown_${idx}`);
    crown.position = new Vector3(tx, 3.6, tz);
    crown.isPickable = false;
    instances.push(crown);

    physics.addCylinderCollider({ id: `city_tree_${idx}`, x: tx, z: tz, radius: 0.45, maxY: 5.0 });
  });

  return {
    meshes,
    updateAmbient: (elapsedSeconds: number) => {
      for (const item of animatedNodes) {
        if (item.mode === "bob") {
          item.mesh.position.y = item.baseY + Math.sin(elapsedSeconds * item.speed) * 0.22;
          item.mesh.rotation.y = elapsedSeconds * 0.85;
        } else {
          item.mesh.rotation.y = elapsedSeconds * item.speed;
        }
      }
    },
    dispose: () => {
      for (const inst of instances) {
        inst.dispose();
      }
      for (const mesh of meshes) {
        mesh.dispose();
      }
    },
  };
}

/**
 * Constructs a multi-part Anime Fantasy timber-framed house/hall
 * with stone plinth, timber corner beams, pitched roof, glowing windows, awning, and optional turret.
 */
function buildFantasyHouse(
  scene: Scene,
  spec: FantasyBuildingSpec,
  palette: WorldMaterialPalette,
  physics: GroundPhysics,
  track: (mesh: Mesh, castShadow?: boolean, receiveShadows?: boolean) => Mesh,
): void {
  const { id, x, z, width: w, depth: d, wallHeight: h, rotY, roofMat } = spec;

  const pivot = track(
    MeshBuilder.CreateBox(`${id}_plinth`, { width: w + 0.4, height: 0.7, depth: d + 0.4 }, scene),
    true,
    true,
  );
  pivot.position = new Vector3(x, 0.35, z);
  pivot.rotation.y = rotY;
  pivot.material = palette.stoneDarkMat;

  // Main plaster wall body
  const walls = track(
    MeshBuilder.CreateBox(`${id}_walls`, { width: w, height: h, depth: d }, scene),
    true,
    true,
  );
  walls.parent = pivot;
  walls.position.y = 0.35 + h / 2;
  walls.material = palette.plasterMat;

  // Exposed dark timber framing (vertical corners + horizontal mid-beam)
  const midBeam = track(
    MeshBuilder.CreateBox(
      `${id}_midBeam`,
      { width: w + 0.16, height: 0.26, depth: d + 0.16 },
      scene,
    ),
  );
  midBeam.parent = pivot;
  midBeam.position.y = 0.35 + h * 0.52;
  midBeam.material = palette.timberMat;

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      const col = track(
        MeshBuilder.CreateBox(
          `${id}_post_${sx}_${sz}`,
          { width: 0.3, height: h + 0.1, depth: 0.3 },
          scene,
        ),
      );
      col.parent = pivot;
      col.position = new Vector3(sx * (w / 2), 0.35 + h / 2, sz * (d / 2));
      col.material = palette.timberMat;
    }
  }

  // Steep Pitched Fantasy Roof (triangular prism via 3-sided cylinder)
  const roofHeight = Math.max(2.6, d * 0.46);
  const roof = track(
    MeshBuilder.CreateCylinder(
      `${id}_roof`,
      { diameter: d * 1.24, height: w + 1.1, tessellation: 3 },
      scene,
    ),
  );
  roof.parent = pivot;
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = Math.PI / 6;
  roof.scaling = new Vector3(1, 1, roofHeight / (d * 0.62));
  roof.position.y = 0.35 + h + roofHeight * 0.32;
  roof.material = roofMat;

  // Chimney
  const chimney = track(
    MeshBuilder.CreateBox(`${id}_chimney`, { width: 0.75, height: 2.2, depth: 0.75 }, scene),
  );
  chimney.parent = pivot;
  chimney.position = new Vector3(w * 0.28, 0.35 + h + roofHeight * 0.55, -d * 0.18);
  chimney.material = palette.stoneLightMat;

  // Front Doorway & Glowing Warm Windows (facing local +Z)
  const door = track(
    MeshBuilder.CreateBox(`${id}_door`, { width: 1.5, height: 2.3, depth: 0.22 }, scene),
  );
  door.parent = pivot;
  door.position = new Vector3(0, 0.35 + 1.15, d / 2 + 0.04);
  door.material = palette.timberMat;

  for (const wx of [-w * 0.3, w * 0.3]) {
    const win = track(
      MeshBuilder.CreateBox(`${id}_win_${wx}`, { width: 1.15, height: 1.25, depth: 0.18 }, scene),
    );
    win.parent = pivot;
    win.position = new Vector3(wx, 0.35 + h * 0.68, d / 2 + 0.05);
    win.material = palette.windowGlowMat;
  }

  if (spec.hasAwning) {
    const awning = track(
      MeshBuilder.CreateBox(`${id}_awning`, { width: 3.4, height: 0.18, depth: 1.5 }, scene),
    );
    awning.parent = pivot;
    awning.position = new Vector3(0, 0.35 + 2.65, d / 2 + 0.7);
    awning.rotation.x = 0.24;
    awning.material = roofMat;
  }

  if (spec.hasTowerAnnex) {
    const turret = track(
      MeshBuilder.CreateCylinder(
        `${id}_turret`,
        { diameter: 2.8, height: h + 2.8, tessellation: 10 },
        scene,
      ),
    );
    turret.parent = pivot;
    turret.position = new Vector3(-w * 0.45, 0.35 + (h + 2.8) / 2, -d * 0.3);
    turret.material = palette.stoneLightMat;

    const turretCap = track(
      MeshBuilder.CreateCylinder(
        `${id}_turretCap`,
        { diameterTop: 0.1, diameterBottom: 3.4, height: 2.8, tessellation: 10 },
        scene,
      ),
    );
    turretCap.parent = pivot;
    turretCap.position = new Vector3(-w * 0.45, 0.35 + h + 4.1, -d * 0.3);
    turretCap.material = roofMat;
  }

  // Register accurate axis-aligned collider matching rotated footprint
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const halfX = (w * cos + d * sin) / 2 + 0.25;
  const halfZ = (w * sin + d * cos) / 2 + 0.25;

  physics.addBoxCollider({
    id: `building_${id}`,
    minX: x - halfX,
    maxX: x + halfX,
    minZ: z - halfZ,
    maxZ: z + halfZ,
    maxY: h + 4,
  });
}
