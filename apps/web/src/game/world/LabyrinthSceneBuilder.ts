import {
  Color3,
  MeshBuilder,
  PointLight,
  StandardMaterial,
  TransformNode,
  Vector3,
  type Mesh,
  type Scene,
} from "@babylonjs/core";
import {
  FLOOR_01_LABYRINTH_BOUNDS,
  FLOOR_01_LABYRINTH_BOX_COLLIDERS,
  FLOOR_01_LABYRINTH_BOSS_SPAWN,
  FLOOR_01_LABYRINTH_OVERWORLD_PORTAL,
  type ServerRaidStateSyncDTO,
} from "@infinite-realm/shared";
import type { GroundPhysics } from "../physics/GroundPhysics";

export const LABYRINTH_COLLIDER_SCOPE = "labyrinth_floor_01";

/**
 * Task 020-E-HF2 — Playable 3D Floor 1 Tower Labyrinth & Boss Chamber Builder.
 *
 * Renders:
 * - Overworld Tower Labyrinth Portal Gate at (18, 0, 112)
 * - 3D Labyrinth Interior (Entry Hall, West Wing, East Wing, Inner Sanctum, Boss Chamber)
 * - 1:1 shared BoxColliders from `FLOOR_01_LABYRINTH_BOX_COLLIDERS`
 * - Kaelen, The Iron Vanguard (Floor 1 Tower Boss) visual + AoE Telegraph rings
 */
export class LabyrinthSceneBuilder {
  private readonly scene: Scene;
  private readonly groundPhysics: GroundPhysics;
  private readonly root: TransformNode;
  private readonly portalRoot: TransformNode;
  private readonly interiorRoot: TransformNode;
  private readonly telegraphRoot: TransformNode;
  private readonly materials: StandardMaterial[] = [];
  private readonly meshes: Mesh[] = [];
  private readonly lights: PointLight[] = [];
  private bossMesh: Mesh | null = null;
  private bossCrownMesh: Mesh | null = null;
  private enrageAuraMesh: Mesh | null = null;
  private bossMat: StandardMaterial | null = null;
  private telegraphMat: StandardMaterial | null = null;
  private telegraphParryMat: StandardMaterial | null = null;
  private telegraphMeshes: Mesh[] = [];
  private interiorActive = false;

  constructor(scene: Scene, groundPhysics: GroundPhysics) {
    this.scene = scene;
    this.groundPhysics = groundPhysics;
    this.root = new TransformNode("labyrinth_root", scene);
    this.portalRoot = new TransformNode("labyrinth_overworld_portal", scene);
    this.portalRoot.parent = this.root;
    this.interiorRoot = new TransformNode("labyrinth_interior_root", scene);
    this.interiorRoot.parent = this.root;
    this.telegraphRoot = new TransformNode("labyrinth_telegraph_root", scene);
    this.telegraphRoot.parent = this.interiorRoot;

    this.buildOverworldPortal();
    this.buildLabyrinthInterior();
    this.setInteriorActive(false);
  }

  private createMat(name: string, diffuse: Color3, emissive?: Color3): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = diffuse;
    if (emissive) mat.emissiveColor = emissive;
    mat.specularColor = new Color3(0.08, 0.08, 0.1);
    this.materials.push(mat);
    return mat;
  }

  private buildOverworldPortal(): void {
    const px = FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x;
    const pz = FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z;
    const portalMat = this.createMat(
      "labyrinth_portal_mat",
      new Color3(0.25, 0.12, 0.45),
      new Color3(0.35, 0.15, 0.65),
    );
    const frameMat = this.createMat("labyrinth_portal_frame_mat", new Color3(0.24, 0.25, 0.3));

    const ring = MeshBuilder.CreateTorus(
      "labyrinth_overworld_portal_ring",
      { diameter: 4.4, thickness: 0.45, tessellation: 24 },
      this.scene,
    );
    ring.position.set(px, 2.3, pz);
    ring.material = frameMat;
    ring.parent = this.portalRoot;
    this.meshes.push(ring);

    const disc = MeshBuilder.CreateDisc(
      "labyrinth_overworld_portal_disc",
      { radius: 1.9, tessellation: 24 },
      this.scene,
    );
    disc.position.set(px, 2.3, pz);
    disc.material = portalMat;
    disc.parent = this.portalRoot;
    this.meshes.push(disc);
  }

  private buildLabyrinthInterior(): void {
    const floorMat = this.createMat("lab_floor_mat", new Color3(0.16, 0.17, 0.2));
    const wallMat = this.createMat("lab_wall_mat", new Color3(0.24, 0.23, 0.27));
    const trimMat = this.createMat(
      "lab_trim_mat",
      new Color3(0.32, 0.28, 0.22),
      new Color3(0.12, 0.08, 0.04),
    );
    const bossMat = this.createMat(
      "lab_boss_mat",
      new Color3(0.55, 0.14, 0.18),
      new Color3(0.22, 0.04, 0.06),
    );
    this.bossMat = bossMat;
    const crownMat = this.createMat(
      "lab_boss_crown_mat",
      new Color3(0.95, 0.72, 0.22),
      new Color3(0.45, 0.3, 0.05),
    );

    const width = FLOOR_01_LABYRINTH_BOUNDS.maxX - FLOOR_01_LABYRINTH_BOUNDS.minX;
    const depth = FLOOR_01_LABYRINTH_BOUNDS.maxZ - FLOOR_01_LABYRINTH_BOUNDS.minZ;
    const centerX = (FLOOR_01_LABYRINTH_BOUNDS.minX + FLOOR_01_LABYRINTH_BOUNDS.maxX) / 2;
    const centerZ = (FLOOR_01_LABYRINTH_BOUNDS.minZ + FLOOR_01_LABYRINTH_BOUNDS.maxZ) / 2;

    // Stone floor
    const floor = MeshBuilder.CreateBox(
      "lab_stone_floor",
      { width: width + 4, height: 0.6, depth: depth + 4 },
      this.scene,
    );
    floor.position.set(centerX, -0.3, centerZ);
    floor.material = floorMat;
    floor.parent = this.interiorRoot;
    this.meshes.push(floor);

    // Overhead dark ceiling ribs (open enough for third-person camera, atmospheric indoors)
    for (let z = FLOOR_01_LABYRINTH_BOUNDS.minZ + 12; z <= FLOOR_01_LABYRINTH_BOUNDS.maxZ - 8; z += 18) {
      const beam = MeshBuilder.CreateBox(
        `lab_ceiling_beam_${z}`,
        { width: width, height: 0.9, depth: 1.4 },
        this.scene,
      );
      beam.position.set(centerX, 11.2, z);
      beam.material = trimMat;
      beam.parent = this.interiorRoot;
      this.meshes.push(beam);
    }

    // 1:1 Walls matching FLOOR_01_LABYRINTH_BOX_COLLIDERS
    for (const box of FLOOR_01_LABYRINTH_BOX_COLLIDERS) {
      const w = box.maxX - box.minX;
      const d = box.maxZ - box.minZ;
      const h = box.maxY;
      const wall = MeshBuilder.CreateBox(
        `lab_wall_${box.id}`,
        { width: w, height: h, depth: d },
        this.scene,
      );
      wall.position.set((box.minX + box.maxX) / 2, h / 2, (box.minZ + box.maxZ) / 2);
      wall.material = box.id.includes("boss") ? trimMat : wallMat;
      wall.parent = this.interiorRoot;
      this.meshes.push(wall);
    }

    // Atmospheric torch lights (kept to 2 lights to preserve 2-light shader budget)
    const torchCoords: Array<[number, number]> = [
      [0, 170],
      [0, 224],
    ];
    for (let i = 0; i < torchCoords.length; i++) {
      const [tx, tz] = torchCoords[i]!;
      const light = new PointLight(`lab_torch_${i}`, new Vector3(tx, 6.5, tz), this.scene);
      light.diffuse = i === 1 ? new Color3(1.0, 0.45, 0.35) : new Color3(0.95, 0.72, 0.42);
      light.intensity = 1.2;
      light.range = 65;
      light.parent = this.interiorRoot;
      this.lights.push(light);
    }

    // Kaelen, The Iron Vanguard (3D Boss stand-in)
    const bossBody = MeshBuilder.CreateCylinder(
      "lab_floor_boss_kaelen",
      { height: 3.6, diameterTop: 1.5, diameterBottom: 2.1, tessellation: 16 },
      this.scene,
    );
    bossBody.position.set(FLOOR_01_LABYRINTH_BOSS_SPAWN.x, 1.8, FLOOR_01_LABYRINTH_BOSS_SPAWN.z);
    bossBody.material = bossMat;
    bossBody.parent = this.interiorRoot;
    this.bossMesh = bossBody;
    this.meshes.push(bossBody);

    const crown = MeshBuilder.CreateTorus(
      "lab_boss_crown",
      { diameter: 1.6, thickness: 0.22, tessellation: 16 },
      this.scene,
    );
    crown.position.set(FLOOR_01_LABYRINTH_BOSS_SPAWN.x, 3.85, FLOOR_01_LABYRINTH_BOSS_SPAWN.z);
    crown.material = crownMat;
    crown.parent = this.interiorRoot;
    this.bossCrownMesh = crown;
    this.meshes.push(crown);

    const auraMat = this.createMat(
      "lab_boss_enrage_aura_mat",
      new Color3(1.0, 0.15, 0.1),
      new Color3(0.95, 0.1, 0.08),
    );
    auraMat.alpha = 0.72;
    const aura = MeshBuilder.CreateTorus(
      "lab_boss_enrage_aura",
      { diameter: 3.4, thickness: 0.18, tessellation: 24 },
      this.scene,
    );
    aura.position.set(FLOOR_01_LABYRINTH_BOSS_SPAWN.x, 0.35, FLOOR_01_LABYRINTH_BOSS_SPAWN.z);
    aura.material = auraMat;
    aura.parent = this.interiorRoot;
    aura.setEnabled(false);
    this.enrageAuraMesh = aura;
    this.meshes.push(aura);

    this.telegraphMat = this.createMat(
      "lab_telegraph_mat",
      new Color3(0.95, 0.18, 0.22),
      new Color3(0.75, 0.1, 0.12),
    );
    this.telegraphMat.alpha = 0.42;

    this.telegraphParryMat = this.createMat(
      "lab_telegraph_parry_mat",
      new Color3(1.0, 0.72, 0.15),
      new Color3(0.85, 0.5, 0.08),
    );
    this.telegraphParryMat.alpha = 0.45;
  }

  public setInteriorActive(active: boolean): void {
    this.interiorActive = active;
    this.interiorRoot.setEnabled(active);
    this.portalRoot.setEnabled(!active);
    this.groundPhysics.clearScope(LABYRINTH_COLLIDER_SCOPE);
    if (active) {
      this.groundPhysics.runInScope(LABYRINTH_COLLIDER_SCOPE, () => {
        for (const box of FLOOR_01_LABYRINTH_BOX_COLLIDERS) {
          this.groundPhysics.addBoxCollider({
            id: box.id,
            minX: box.minX,
            maxX: box.maxX,
            minZ: box.minZ,
            maxZ: box.maxZ,
            maxY: box.maxY,
          });
        }
      });
    }
  }

  public isInteriorActive(): boolean {
    return this.interiorActive;
  }

  public updateRaidVisuals(raid: ServerRaidStateSyncDTO | null): void {
    if (!this.interiorActive) return;
    if (this.bossMesh && this.bossCrownMesh) {
      const alive = !raid || raid.state !== "DEFEATED";
      this.bossMesh.setEnabled(alive);
      this.bossCrownMesh.setEnabled(alive);
      if (raid?.bossPosition) {
        this.bossMesh.position.x = raid.bossPosition.x;
        this.bossMesh.position.z = raid.bossPosition.z;
        this.bossCrownMesh.position.x = raid.bossPosition.x;
        this.bossCrownMesh.position.z = raid.bossPosition.z;
        if (this.enrageAuraMesh) {
          this.enrageAuraMesh.position.x = raid.bossPosition.x;
          this.enrageAuraMesh.position.z = raid.bossPosition.z;
        }
      }
      if (this.enrageAuraMesh) {
        this.enrageAuraMesh.setEnabled(Boolean(alive && raid?.enraged));
      }
      if (this.bossMat) {
        this.bossMat.emissiveColor = raid?.enraged
          ? new Color3(0.75, 0.08, 0.08)
          : new Color3(0.22, 0.04, 0.06);
      }
    }

    const activeList = raid && raid.state === "ACTIVE" ? raid.activeTelegraphs : [];
    // Pool telegraph disc meshes instead of allocating/disposing every 200ms
    while (this.telegraphMeshes.length < activeList.length) {
      const ring = MeshBuilder.CreateDisc(
        `lab_telegraph_pool_${this.telegraphMeshes.length}`,
        { radius: 1.0, tessellation: 24 },
        this.scene,
      );
      ring.rotation.x = Math.PI / 2;
      ring.parent = this.telegraphRoot;
      ring.setEnabled(false);
      this.telegraphMeshes.push(ring);
    }

    for (let i = 0; i < this.telegraphMeshes.length; i++) {
      const ring = this.telegraphMeshes[i]!;
      const t = activeList[i];
      if (!t) {
        if (ring.isEnabled()) ring.setEnabled(false);
        continue;
      }
      ring.position.set(t.x, 0.12, t.z);
      ring.scaling.set(t.radius, t.radius, 1);
      ring.material = t.parryWindowOpen ? this.telegraphParryMat : this.telegraphMat;
      if (!ring.isEnabled()) ring.setEnabled(true);
    }
  }

  public dispose(): void {
    this.groundPhysics.clearScope(LABYRINTH_COLLIDER_SCOPE);
    for (const m of this.telegraphMeshes) m.dispose();
    this.telegraphMeshes = [];
    for (const l of this.lights) l.dispose();
    for (const m of this.meshes) m.dispose();
    for (const mat of this.materials) mat.dispose();
    this.root.dispose();
  }
}
