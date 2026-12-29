import { Mesh, MeshBuilder, Scene, ShadowGenerator, TransformNode, Vector3 } from "@babylonjs/core";
import type { GroundPhysics } from "../../physics/GroundPhysics";
import type { WorldMaterialPalette } from "./SharedMaterials";
import type { BuiltSectionHandles } from "./TerrainBuilder";

export function buildDungeonGate(
  scene: Scene,
  physics: GroundPhysics,
  palette: WorldMaterialPalette,
  shadowGenerator: ShadowGenerator,
): BuiltSectionHandles {
  const meshes: Mesh[] = [];
  const animatedRings: { mesh: Mesh; speed: number; axis: "z" | "y" }[] = [];
  const floatingShards: { mesh: Mesh; baseY: number; phase: number }[] = [];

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
  // 1. Ancient Waiting Courtyard (z = 108..123)
  // ==========================================================
  const courtyard = track(
    MeshBuilder.CreateDisc("dungeonCourtyard", { radius: 12.2, tessellation: 32 }, scene),
    false,
    true,
  );
  courtyard.rotation.x = Math.PI / 2;
  courtyard.position = new Vector3(0, 0.028, 115.5);
  courtyard.material = palette.ancientStoneMat;

  const courtyardRim = track(
    MeshBuilder.CreateTorus(
      "dungeonCourtyardRim",
      { diameter: 24.0, thickness: 0.24, tessellation: 40 },
      scene,
    ),
  );
  courtyardRim.position = new Vector3(0, 0.08, 115.5);
  courtyardRim.material = palette.magicVioletMat;

  // ==========================================================
  // 2. Future Dungeon Interaction Pad (0, 0, 118.5)
  // ==========================================================
  const interactionPad = track(
    MeshBuilder.CreateTorus(
      "dungeonInteractionPadOuter",
      { diameter: 4.4, thickness: 0.12, tessellation: 36 },
      scene,
    ),
  );
  interactionPad.position = new Vector3(0, 0.06, 118.5);
  interactionPad.material = palette.magicCyanMat;
  animatedRings.push({ mesh: interactionPad, speed: 0.45, axis: "y" });

  const interactionInner = track(
    MeshBuilder.CreateDisc("dungeonInteractionPadInner", { radius: 1.9, tessellation: 24 }, scene),
  );
  interactionInner.rotation.x = Math.PI / 2;
  interactionInner.position = new Vector3(0, 0.045, 118.5);
  interactionInner.material = palette.portalMat;

  // ==========================================================
  // 3. Monumental Ancient Stone Archway & Swirling Portal (0, 0, 124)
  // ==========================================================
  const gateZ = 124;

  // Left & Right Colossal Ancient Gate Pillars
  for (const side of [-1, 1] as const) {
    const px = side * 5.2;
    const base = track(
      MeshBuilder.CreateBox(
        `dungeonPillarBase_${side > 0 ? "E" : "W"}`,
        { width: 3.4, height: 1.6, depth: 3.4 },
        scene,
      ),
      true,
      true,
    );
    base.position = new Vector3(px, 0.8, gateZ);
    base.material = palette.stoneDarkMat;

    const column = track(
      MeshBuilder.CreateBox(
        `dungeonPillarCol_${side > 0 ? "E" : "W"}`,
        { width: 2.5, height: 10.2, depth: 2.5 },
        scene,
      ),
      true,
    );
    column.position = new Vector3(px, 6.5, gateZ);
    column.material = palette.ancientStoneMat;

    const runeBand = track(
      MeshBuilder.CreateBox(
        `dungeonPillarRune_${side > 0 ? "E" : "W"}`,
        { width: 2.75, height: 0.45, depth: 2.75 },
        scene,
      ),
    );
    runeBand.position = new Vector3(px, 8.2, gateZ);
    runeBand.material = palette.magicCyanMat;

    physics.addBoxCollider({
      id: `dungeon_pillar_${side > 0 ? "E" : "W"}`,
      minX: px - 1.8,
      maxX: px + 1.8,
      minZ: gateZ - 1.8,
      maxZ: gateZ + 1.8,
      maxY: 12,
    });
  }

  // Carved Stone Lintel & Crown
  const lintel = track(
    MeshBuilder.CreateBox("dungeonGateLintel", { width: 14.4, height: 2.2, depth: 3.2 }, scene),
    true,
  );
  lintel.position = new Vector3(0, 12.1, gateZ);
  lintel.material = palette.ancientStoneMat;

  const crown = track(
    MeshBuilder.CreateCylinder(
      "dungeonGateCrown",
      { diameterTop: 0.4, diameterBottom: 7.5, height: 3.2, tessellation: 4 },
      scene,
    ),
  );
  crown.position = new Vector3(0, 14.7, gateZ);
  crown.rotation.y = Math.PI / 4;
  crown.material = palette.stoneDarkMat;

  // Swirling Glowing Magic Portal Surface inside Archway
  const portalCore = track(
    MeshBuilder.CreateDisc("dungeonPortalCore", { radius: 4.15, tessellation: 32 }, scene),
  );
  portalCore.position = new Vector3(0, 5.4, gateZ);
  portalCore.material = palette.portalMat;

  const portalRingsPivot = new TransformNode("dungeonPortalRingsPivot", scene);
  portalRingsPivot.position = new Vector3(0, 5.4, gateZ - 0.2);
  portalRingsPivot.rotation.x = Math.PI / 2;

  const portalOuterRing = track(
    MeshBuilder.CreateTorus(
      "dungeonPortalOuterRing",
      { diameter: 8.4, thickness: 0.24, tessellation: 44 },
      scene,
    ),
  );
  portalOuterRing.parent = portalRingsPivot;
  portalOuterRing.material = palette.magicCyanMat;
  animatedRings.push({ mesh: portalOuterRing, speed: 0.85, axis: "y" });

  const portalInnerRing = track(
    MeshBuilder.CreateTorus(
      "dungeonPortalInnerRing",
      { diameter: 6.2, thickness: 0.16, tessellation: 36 },
      scene,
    ),
  );
  portalInnerRing.parent = portalRingsPivot;
  portalInnerRing.position.y = -0.1;
  portalInnerRing.material = palette.magicVioletMat;
  animatedRings.push({ mesh: portalInnerRing, speed: -1.25, axis: "y" });

  // Solid Portal Threshold Collider (prevents walking behind unimplemented dungeon portal)
  physics.addBoxCollider({
    id: "dungeon_portal_threshold",
    minX: -5.4,
    maxX: 5.4,
    minZ: gateZ - 0.9,
    maxZ: gateZ + 2.5,
    maxY: 12,
  });

  // ==========================================================
  // 4. Flanking Ancient Obelisks, Floating Rune Shards & Cliff Wall
  // ==========================================================
  const obeliskCoords: readonly [number, number][] = [
    [-9.2, 111],
    [9.2, 111],
    [-10.5, 118],
    [10.5, 118],
  ];

  obeliskCoords.forEach(([ox, oz], idx) => {
    const obelisk = track(
      MeshBuilder.CreateCylinder(
        `dungeonObelisk_${idx}`,
        { diameterTop: 0.45, diameterBottom: 1.5, height: 5.2, tessellation: 4 },
        scene,
      ),
    );
    obelisk.position = new Vector3(ox, 2.6, oz);
    obelisk.rotation.y = Math.PI / 4;
    obelisk.material = palette.ancientStoneMat;

    const shard = track(
      MeshBuilder.CreatePolyhedron(`dungeonShard_${idx}`, { type: 1, size: 0.52 }, scene),
    );
    const baseY = 6.1;
    shard.position = new Vector3(ox, baseY, oz);
    shard.material = idx % 2 === 0 ? palette.magicCyanMat : palette.magicVioletMat;
    floatingShards.push({ mesh: shard, baseY, phase: idx * 1.4 });

    physics.addCylinderCollider({ id: `dungeon_obelisk_${idx}`, x: ox, z: oz, radius: 0.95, maxY: 6 });
  });

  // Ancient Cliff Walls framing the North end behind the Dungeon Gate
  for (const side of [-1, 1] as const) {
    const cliff = track(
      MeshBuilder.CreateBox(
        `dungeonCliff_${side > 0 ? "E" : "W"}`,
        { width: 22, height: 14, depth: 8 },
        scene,
      ),
    );
    cliff.position = new Vector3(side * 16.5, 7, gateZ + 3.5);
    cliff.rotation.y = side * -0.18;
    cliff.material = palette.stoneDarkMat;

    physics.addBoxCollider({
      id: `dungeon_cliff_${side > 0 ? "E" : "W"}`,
      minX: side > 0 ? 5.5 : -27.5,
      maxX: side > 0 ? 27.5 : -5.5,
      minZ: gateZ - 0.5,
      maxZ: gateZ + 7.5,
      maxY: 14,
    });
  }

  return {
    meshes,
    updateAmbient: (elapsedSeconds: number) => {
      // Gentle portal energy pulse
      const pulse = 1 + Math.sin(elapsedSeconds * 2.4) * 0.035;
      portalCore.scaling.set(pulse, pulse, 1);

      for (const ring of animatedRings) {
        if (ring.axis === "z") {
          ring.mesh.rotation.z = elapsedSeconds * ring.speed;
        } else {
          ring.mesh.rotation.y = elapsedSeconds * ring.speed;
        }
      }

      for (const shard of floatingShards) {
        shard.mesh.position.y = shard.baseY + Math.sin(elapsedSeconds * 2.2 + shard.phase) * 0.28;
        shard.mesh.rotation.y = elapsedSeconds * 1.1 + shard.phase;
      }
    },
    dispose: () => {
      portalRingsPivot.dispose();
      for (const mesh of meshes) {
        mesh.dispose();
      }
    },
  };
}
