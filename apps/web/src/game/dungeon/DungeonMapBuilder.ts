import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { BuiltSectionHandles } from "../world/builders/TerrainBuilder";

/**
 * Builds the 4-Area procedural Dark Fantasy dungeon map: AETHELGARD ANCIENT RUINS.
 * - Area 1: Entrance Hall (Z: -34..-14, X: -14..14)
 * - Area 2: Ruined Corridor (Z: -14..24, X: -10..10)
 * - Area 3: Ancient Sanctuary (Z: 24..62, X: -18..18)
 * - Area 4: Boss Chamber (Z: 62..106, X: -24..24)
 *
 * Uses strictly shared materials and registers real GroundPhysics colliders for all
 * perimeter walls, doorway choke walls, broken pillars, and sanctuary obelisks.
 */
export function buildAethelgardDungeonMap(
  scene: Scene,
  physics: GroundPhysics,
  shadowGenerator?: ShadowGenerator,
): BuiltSectionHandles {
  const root = new TransformNode("dungeon_aethelgard_root", scene);
  const meshes: Mesh[] = [];
  const materials: StandardMaterial[] = [];
  const animatedRings: Mesh[] = [];
  const floatingCrystals: { mesh: Mesh; baseY: number; phase: number }[] = [];

  const makeMat = (
    name: string,
    diffuse: Color3,
    emissive?: Color3,
    alpha = 1,
  ): StandardMaterial => {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = diffuse;
    mat.specularColor = new Color3(0.14, 0.14, 0.18);
    if (emissive) {
      mat.emissiveColor = emissive;
    }
    if (alpha < 1) {
      mat.alpha = alpha;
    }
    materials.push(mat);
    return mat;
  };

  const floorDarkMat = makeMat("dngFloorDarkMat", new Color3(0.14, 0.15, 0.2));
  const floorTileMat = makeMat("dngFloorTileMat", new Color3(0.2, 0.22, 0.29));
  const wallStoneMat = makeMat("dngWallStoneMat", new Color3(0.18, 0.19, 0.25));
  const pillarMat = makeMat("dngPillarMat", new Color3(0.26, 0.28, 0.35));
  const bronzeMat = makeMat(
    "dngBronzeMat",
    new Color3(0.68, 0.54, 0.26),
    new Color3(0.1, 0.07, 0.01),
  );
  const runeCyanMat = makeMat(
    "dngRuneCyanMat",
    new Color3(0.28, 0.84, 1.0),
    new Color3(0.16, 0.62, 0.92),
  );
  const runeVioletMat = makeMat(
    "dngRuneVioletMat",
    new Color3(0.7, 0.42, 1.0),
    new Color3(0.45, 0.2, 0.82),
  );
  const runeCrimsonMat = makeMat(
    "dngRuneCrimsonMat",
    new Color3(1.0, 0.3, 0.42),
    new Color3(0.85, 0.14, 0.26),
  );
  const torchAmberMat = makeMat(
    "dngTorchAmberMat",
    new Color3(1.0, 0.68, 0.24),
    new Color3(0.95, 0.46, 0.1),
  );

  const track = (mesh: Mesh, mat: StandardMaterial, castShadow = false): Mesh => {
    mesh.parent = root;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    if (castShadow && shadowGenerator) {
      shadowGenerator.addShadowCaster(mesh);
    }
    meshes.push(mesh);
    return mesh;
  };

  const addWallBox = (
    id: string,
    cx: number,
    cz: number,
    width: number,
    height: number,
    depth: number,
    mat: StandardMaterial = wallStoneMat,
    registerCollider = true,
  ): Mesh => {
    const wall = track(MeshBuilder.CreateBox(id, { width, height, depth }, scene), mat, false);
    wall.position = new Vector3(cx, height * 0.5, cz);
    if (registerCollider) {
      physics.addBoxCollider({
        id: `col_${id}`,
        minX: cx - width * 0.5,
        maxX: cx + width * 0.5,
        minZ: cz - depth * 0.5,
        maxZ: cz + depth * 0.5,
        maxY: height,
      });
    }
    return wall;
  };

  const addPillar = (
    id: string,
    x: number,
    z: number,
    radius: number,
    height: number,
    glowMat: StandardMaterial,
    registerCollider = true,
  ): void => {
    const base = track(
      MeshBuilder.CreateBox(`${id}_base`, { width: radius * 2.3, height: 0.45, depth: radius * 2.3 }, scene),
      wallStoneMat,
      false,
    );
    base.position = new Vector3(x, 0.225, z);

    const col = track(
      MeshBuilder.CreateCylinder(
        `${id}_shaft`,
        { height, diameter: radius * 1.85, tessellation: 10 },
        scene,
      ),
      pillarMat,
      true,
    );
    col.position = new Vector3(x, height * 0.5, z);

    const ring = track(
      MeshBuilder.CreateTorus(
        `${id}_runeRing`,
        { diameter: radius * 2.02, thickness: 0.1, tessellation: 14 },
        scene,
      ),
      glowMat,
      false,
    );
    ring.position = new Vector3(x, Math.min(height - 0.5, 2.4), z);

    if (registerCollider) {
      physics.addCylinderCollider({
        id: `col_${id}`,
        x,
        z,
        radius: radius * 1.15,
        maxY: height,
      });
    }
  };

  const addBrazier = (id: string, x: number, z: number): void => {
    const stand = track(
      MeshBuilder.CreateCylinder(
        `${id}_stand`,
        { height: 1.35, diameterTop: 0.62, diameterBottom: 0.42, tessellation: 8 },
        scene,
      ),
      bronzeMat,
      false,
    );
    stand.position = new Vector3(x, 0.675, z);

    const flame = track(
      MeshBuilder.CreatePolyhedron(`${id}_flame`, { type: 1, size: 0.34 }, scene),
      torchAmberMat,
      false,
    );
    flame.position = new Vector3(x, 1.62, z);
    floatingCrystals.push({ mesh: flame, baseY: 1.62, phase: x * 0.4 + z * 0.2 });
  };

  // =========================================================================
  // 1. CONTINUOUS DUNGEON STONE FLOOR + CENTRAL RUNE CARPET
  // =========================================================================
  const baseFloor = track(
    MeshBuilder.CreateGround("dngBaseFloor", { width: 64, height: 152, subdivisions: 2 }, scene),
    floorDarkMat,
    false,
  );
  baseFloor.position = new Vector3(0, 0, 36);

  const centralPath = track(
    MeshBuilder.CreateBox("dngCentralPath", { width: 5.4, height: 0.05, depth: 128 }, scene),
    floorTileMat,
    false,
  );
  centralPath.position = new Vector3(0, 0.025, 34);

  // Side floor inlays in Area 1, 3, 4
  const entranceFloor = track(
    MeshBuilder.CreateBox("dngArea1Floor", { width: 26, height: 0.04, depth: 18 }, scene),
    floorTileMat,
    false,
  );
  entranceFloor.position = new Vector3(0, 0.02, -24);

  const sanctuaryFloor = track(
    MeshBuilder.CreateBox("dngArea3Floor", { width: 34, height: 0.04, depth: 34 }, scene),
    floorTileMat,
    false,
  );
  sanctuaryFloor.position = new Vector3(0, 0.02, 43);

  const bossFloor = track(
    MeshBuilder.CreateCylinder(
      "dngBossArenaFloor",
      { height: 0.06, diameter: 42, tessellation: 28 },
      scene,
    ),
    floorTileMat,
    false,
  );
  bossFloor.position = new Vector3(0, 0.03, 84);

  // =========================================================================
  // 2. AREA 1 — ENTRANCE HALL (Z: -34..-14, X: -14..14)
  // =========================================================================
  addWallBox("dng_south_wall", 0, -34.2, 30, 7.5, 2.0);
  addWallBox("dng_a1_west_wall", -14.5, -24, 1.8, 7.5, 21);
  addWallBox("dng_a1_east_wall", 14.5, -24, 1.8, 7.5, 21);
  // Choke transition shoulders from Area 1 (width 28) -> Area 2 (width 20)
  addWallBox("dng_a1_a2_shoulder_L", -12.3, -14, 4.6, 7.5, 2.0);
  addWallBox("dng_a1_a2_shoulder_R", 12.3, -14, 4.6, 7.5, 2.0);

  // Entry ancient archway behind spawn
  addPillar("dng_entry_arch_L", -4.6, -32.2, 0.85, 6.2, runeCyanMat, false);
  addPillar("dng_entry_arch_R", 4.6, -32.2, 0.85, 6.2, runeCyanMat, false);
  const entryLintel = track(
    MeshBuilder.CreateBox("dng_entry_lintel", { width: 10.6, height: 1.1, depth: 1.6 }, scene),
    pillarMat,
    false,
  );
  entryLintel.position = new Vector3(0, 6.4, -32.2);

  // 4 Rune Columns + Braziers in Entrance Hall
  addPillar("dng_a1_col_FL", -8.5, -20, 0.72, 5.8, runeCyanMat);
  addPillar("dng_a1_col_FR", 8.5, -20, 0.72, 5.8, runeCyanMat);
  addPillar("dng_a1_col_BL", -8.5, -28.5, 0.72, 5.8, runeCyanMat);
  addPillar("dng_a1_col_BR", 8.5, -28.5, 0.72, 5.8, runeCyanMat);
  addBrazier("dng_a1_brazier_L", -4.4, -17.5);
  addBrazier("dng_a1_brazier_R", 4.4, -17.5);

  // =========================================================================
  // 3. AREA 2 — RUINED CORRIDOR (Z: -14..24, X: -10..10)
  // =========================================================================
  addWallBox("dng_a2_west_wall", -10.8, 5, 1.8, 7.2, 39);
  addWallBox("dng_a2_east_wall", 10.8, 5, 1.8, 7.2, 39);

  // Broken corridor columns & stone rubble obstacles (all with real colliders, clear center lane)
  addPillar("dng_a2_col_1L", -6.8, -6, 0.65, 5.2, runeVioletMat);
  addPillar("dng_a2_col_1R", 6.8, -6, 0.65, 3.4, runeVioletMat);
  addPillar("dng_a2_col_2L", -6.8, 7, 0.65, 3.1, runeVioletMat);
  addPillar("dng_a2_col_2R", 6.8, 7, 0.65, 5.4, runeVioletMat);
  addPillar("dng_a2_col_3L", -6.8, 18, 0.65, 5.2, runeVioletMat);
  addPillar("dng_a2_col_3R", 6.8, 18, 0.65, 5.2, runeVioletMat);

  // Rubble tactical cover blocks (offset from spawn coordinates)
  addWallBox("dng_a2_rubble_L", -5.2, 1.5, 2.2, 1.4, 1.8, pillarMat, true);
  addWallBox("dng_a2_rubble_R", 5.2, 11.2, 2.2, 1.5, 1.8, pillarMat, true);

  // Sanctuary Gate stone frame at z = 23.5 (dynamic arcane barrier fills gap when locked)
  addPillar("dng_gate_sanc_L", -9.2, 23.5, 0.9, 6.4, runeVioletMat, false);
  addPillar("dng_gate_sanc_R", 9.2, 23.5, 0.9, 6.4, runeVioletMat, false);
  const sancGateArch = track(
    MeshBuilder.CreateBox("dng_gate_sanc_arch", { width: 19.6, height: 1.0, depth: 1.5 }, scene),
    pillarMat,
    false,
  );
  sancGateArch.position = new Vector3(0, 6.6, 23.5);

  // =========================================================================
  // 4. AREA 3 — ANCIENT SANCTUARY (Z: 24..62, X: -18..18)
  // =========================================================================
  addWallBox("dng_a3_south_wing_L", -14.5, 24, 8.6, 7.5, 2.0);
  addWallBox("dng_a3_south_wing_R", 14.5, 24, 8.6, 7.5, 2.0);
  addWallBox("dng_a3_west_wall", -18.6, 43, 1.8, 8.0, 39);
  addWallBox("dng_a3_east_wall", 18.6, 43, 1.8, 8.0, 39);
  addWallBox("dng_a3_north_wing_L", -14.5, 61.5, 8.6, 8.0, 2.0);
  addWallBox("dng_a3_north_wing_R", 14.5, 61.5, 8.6, 8.0, 2.0);

  // 4 Sanctuary Obelisks with hovering Arcane Crystals
  const obeliskCoords: readonly [number, number][] = [
    [-11.5, 33],
    [11.5, 33],
    [-11.5, 53],
    [11.5, 53],
  ];
  obeliskCoords.forEach(([ox, oz], idx) => {
    addPillar(`dng_a3_obelisk_${idx}`, ox, oz, 0.85, 6.5, runeCyanMat);
    const crystal = track(
      MeshBuilder.CreatePolyhedron(`dng_a3_crystal_${idx}`, { type: 1, size: 0.65 }, scene),
      runeVioletMat,
      false,
    );
    crystal.position = new Vector3(ox, 7.6, oz);
    floatingCrystals.push({ mesh: crystal, baseY: 7.6, phase: idx * 1.4 });
  });

  // Central Sanctuary Sigil Ring (flat decorative ground inlay, non-blocking)
  const sanctuarySigil = track(
    MeshBuilder.CreateTorus(
      "dng_a3_sigil",
      { diameter: 11.5, thickness: 0.14, tessellation: 28 },
      scene,
    ),
    runeVioletMat,
    false,
  );
  sanctuarySigil.position = new Vector3(0, 0.08, 43);
  animatedRings.push(sanctuarySigil);

  addBrazier("dng_a3_brazier_1", -5.5, 29);
  addBrazier("dng_a3_brazier_2", 5.5, 29);
  addBrazier("dng_a3_brazier_3", -5.5, 57);
  addBrazier("dng_a3_brazier_4", 5.5, 57);

  // Boss Gate monumental frame at z = 61.5
  addPillar("dng_gate_boss_L", -9.5, 61.5, 1.05, 7.2, runeCrimsonMat, false);
  addPillar("dng_gate_boss_R", 9.5, 61.5, 1.05, 7.2, runeCrimsonMat, false);
  const bossGateArch = track(
    MeshBuilder.CreateBox("dng_gate_boss_arch", { width: 20.6, height: 1.25, depth: 1.8 }, scene),
    bronzeMat,
    false,
  );
  bossGateArch.position = new Vector3(0, 7.4, 61.5);

  // =========================================================================
  // 5. AREA 4 — BOSS CHAMBER (Z: 62..106, X: -24..24)
  // =========================================================================
  addWallBox("dng_a4_south_wing_L", -17.5, 62.0, 14.5, 8.8, 2.0);
  addWallBox("dng_a4_south_wing_R", 17.5, 62.0, 14.5, 8.8, 2.0);
  addWallBox("dng_a4_west_wall", -24.2, 84, 2.0, 9.0, 46);
  addWallBox("dng_a4_east_wall", 24.2, 84, 2.0, 9.0, 46);
  addWallBox("dng_a4_north_wall", 0, 106.2, 50, 9.2, 2.2);

  // 8 Ancient Boss Arena Monoliths ringing the chamber (leaving wide 36m central dodge arena!)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const mx = Math.cos(angle) * 19.2;
    const mz = 84 + Math.sin(angle) * 17.5;
    addPillar(`dng_a4_monolith_${i}`, mx, mz, 0.9, 7.8, i % 2 === 0 ? runeCrimsonMat : runeCyanMat);
  }

  // Boss Arena Dual Concentric Rune Rings on the floor
  const bossOuterRing = track(
    MeshBuilder.CreateTorus(
      "dng_a4_outerSigil",
      { diameter: 24, thickness: 0.16, tessellation: 36 },
      scene,
    ),
    runeCrimsonMat,
    false,
  );
  bossOuterRing.position = new Vector3(0, 0.09, 84);
  animatedRings.push(bossOuterRing);

  const bossInnerRing = track(
    MeshBuilder.CreateTorus(
      "dng_a4_innerSigil",
      { diameter: 11.5, thickness: 0.12, tessellation: 28 },
      scene,
    ),
    runeCyanMat,
    false,
  );
  bossInnerRing.position = new Vector3(0, 0.1, 84);
  animatedRings.push(bossInnerRing);

  return {
    meshes,
    updateAmbient: (elapsedSeconds: number) => {
      animatedRings.forEach((ring, idx) => {
        ring.rotation.y = elapsedSeconds * (idx % 2 === 0 ? 0.18 : -0.26);
      });
      for (const item of floatingCrystals) {
        item.mesh.position.y = item.baseY + Math.sin(elapsedSeconds * 2.4 + item.phase) * 0.22;
        item.mesh.rotation.y = elapsedSeconds * 0.9 + item.phase;
      }
    },
    dispose: () => {
      for (const mesh of meshes) {
        mesh.dispose();
      }
      meshes.length = 0;
      for (const mat of materials) {
        mat.dispose();
      }
      materials.length = 0;
      root.dispose();
    },
  };
}
