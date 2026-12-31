import { Mesh, MeshBuilder, Scene, Vector3 } from "@babylonjs/core";
import type { CityWorldBuilder } from "../../city/CityWorldBuilder";
import type { GroundPhysics } from "../../physics/GroundPhysics";
import { getTerrainDefinitionForMap } from "../../terrain/TerrainRegistry";
import { TerrainWorldBuilder } from "../../terrain/TerrainWorldBuilder";
import type { MapConfig } from "../config/MapConfig";
import type { WorldMaterialPalette } from "./SharedMaterials";

export interface BuiltSectionHandles {
  readonly meshes: Mesh[];
  readonly updateAmbient?: (elapsedSeconds: number) => void;
  readonly dispose: () => void;
  readonly terrain?: TerrainWorldBuilder;
  readonly city?: CityWorldBuilder;
}

export function buildTerrainAndBackdrop(
  scene: Scene,
  mapConfig: MapConfig,
  palette: WorldMaterialPalette,
  physics?: GroundPhysics,
): BuiltSectionHandles {
  const meshes: Mesh[] = [];
  const floatingIslands: { mesh: Mesh; baseY: number; phase: number }[] = [];

  const track = (mesh: Mesh): Mesh => {
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  };

  // 1. Floor 1 Terrain System (Task 019-E) or legacy flat fallback ground for other maps
  const terrainDefinition = getTerrainDefinitionForMap(mapConfig.id);
  let terrain: TerrainWorldBuilder | null = null;
  if (terrainDefinition && physics) {
    terrain = new TerrainWorldBuilder(scene, physics, terrainDefinition);
    terrain.build();
  } else {
    const ground = track(
      MeshBuilder.CreateGround(
        "floor01TerrainGround",
        {
          width: mapConfig.terrainSize.width,
          height: mapConfig.terrainSize.depth,
          subdivisions: 6,
        },
        scene,
      ),
    );
    ground.position = new Vector3(0, 0, mapConfig.terrainSize.centerZ);
    ground.material = palette.grassMat;
    ground.receiveShadows = true;
  }

  // 2. Winding Dirt Road connecting North City Gate (z=34) -> Outskirts -> Mystic Forest -> Dungeon Gate (z=108)
  const roadSegments = [
    { x: 0, z: 42, w: 6.2, l: 17, rotY: 0 },
    { x: 1.4, z: 57, w: 5.8, l: 16, rotY: 0.16 },
    { x: 2.2, z: 72, w: 5.6, l: 16, rotY: -0.08 },
    { x: 0.8, z: 87, w: 5.6, l: 16, rotY: -0.14 },
    { x: 0, z: 101, w: 6.2, l: 16, rotY: 0 },
    // Scenic side branch to Outskirts Pond
    { x: -9.5, z: 50, w: 3.4, l: 15, rotY: Math.PI / 2 + 0.12 },
    // Scenic side branch to Mystic Forest Shrine Clearing
    { x: 10.5, z: 88, w: 3.4, l: 16, rotY: Math.PI / 2 - 0.08 },
  ] as const;

  roadSegments.forEach((seg, idx) => {
    const road = track(
      MeshBuilder.CreateGround(
        `dirtRoad_${idx}`,
        { width: seg.w, height: seg.l, subdivisions: 1 },
        scene,
      ),
    );
    road.position = new Vector3(seg.x, 0.018, seg.z);
    road.rotation.y = seg.rotY;
    road.material = palette.dirtRoadMat;
    road.receiveShadows = true;
  });

  // 3. Distant Stylized Mountain Peaks around horizon (non-shadow, low-poly for 100-floor MMORPG depth)
  const mountainSpecs = [
    { x: -92, z: 30, r: 26, h: 36 },
    { x: -88, z: 95, r: 30, h: 46 },
    { x: -55, z: 148, r: 34, h: 52 },
    { x: 0, z: 156, r: 38, h: 60 },
    { x: 56, z: 148, r: 32, h: 48 },
    { x: 92, z: 92, r: 28, h: 42 },
    { x: 95, z: 25, r: 25, h: 34 },
    { x: -72, z: -56, r: 28, h: 32 },
    { x: 70, z: -56, r: 28, h: 34 },
  ] as const;

  mountainSpecs.forEach((m, idx) => {
    const peak = track(
      MeshBuilder.CreateCylinder(
        `distantPeak_${idx}`,
        { diameterTop: 2.2, diameterBottom: m.r * 2, height: m.h, tessellation: 6 },
        scene,
      ),
    );
    peak.position = new Vector3(m.x, m.h / 2 - 1, m.z);
    peak.rotation.y = idx * 0.7;
    peak.material = palette.distantMountainMat;
  });

  // 4. Floating Sky Islands (teasing the 100-Floor Infinite Realm above!)
  const islandSpecs = [
    { x: -46, y: 34, z: 120, scale: 1.2 },
    { x: 48, y: 38, z: 112, scale: 1.0 },
    { x: 0, y: 48, z: 145, scale: 1.45 },
  ] as const;

  islandSpecs.forEach((isl, idx) => {
    const rock = track(
      MeshBuilder.CreateCylinder(
        `skyIsland_${idx}`,
        {
          diameterTop: 11 * isl.scale,
          diameterBottom: 1.4 * isl.scale,
          height: 8.5 * isl.scale,
          tessellation: 7,
        },
        scene,
      ),
    );
    rock.position = new Vector3(isl.x, isl.y, isl.z);
    rock.material = palette.stoneDarkMat;

    const cap = track(
      MeshBuilder.CreateCylinder(
        `skyIslandCap_${idx}`,
        { diameter: 11.4 * isl.scale, height: 1.2 * isl.scale, tessellation: 7 },
        scene,
      ),
    );
    cap.parent = rock;
    cap.position.y = 4.6 * isl.scale;
    cap.material = palette.foliageEmeraldMat;

    floatingIslands.push({ mesh: rock, baseY: isl.y, phase: idx * 1.9 });
  });

  return {
    meshes,
    terrain: terrain ?? undefined,
    updateAmbient: (elapsedSeconds: number) => {
      for (const item of floatingIslands) {
        item.mesh.position.y = item.baseY + Math.sin(elapsedSeconds * 0.55 + item.phase) * 1.1;
        item.mesh.rotation.y = elapsedSeconds * 0.04 + item.phase;
      }
      if (terrain) {
        const cam = scene.activeCamera;
        const camX = cam?.globalPosition.x ?? cam?.position.x ?? 0;
        const camZ = cam?.globalPosition.z ?? cam?.position.z ?? 0;
        terrain.update(camX, camZ, elapsedSeconds);
      }
    },
    dispose: () => {
      if (terrain) {
        terrain.dispose();
      }
      for (const mesh of meshes) {
        mesh.dispose();
      }
    },
  };
}
