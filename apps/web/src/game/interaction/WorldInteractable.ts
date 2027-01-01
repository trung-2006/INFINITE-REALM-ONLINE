import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import {
  isOneTimeWorldInteractable,
  type WorldInteractableDefinition,
  type WorldInteractableState,
} from "@infinite-realm/shared";
import type { WorldInteractableCandidate } from "./WorldInteractionTypes";

export interface WorldInteractableMaterialPool {
  readonly wood: StandardMaterial;
  readonly leaf: StandardMaterial;
  readonly oreRock: StandardMaterial;
  readonly oreCrystal: StandardMaterial;
  readonly herbGlow: StandardMaterial;
  readonly relicStone: StandardMaterial;
  readonly relicCrystal: StandardMaterial;
  readonly tabletStone: StandardMaterial;
  readonly tabletRune: StandardMaterial;
  readonly chestWood: StandardMaterial;
  readonly chestGold: StandardMaterial;
  readonly chestRare: StandardMaterial;
  readonly chestHidden: StandardMaterial;
  readonly depleted: StandardMaterial;
  readonly ringAvailable: StandardMaterial;
  readonly ringHighlight: StandardMaterial;
  readonly ringDone: StandardMaterial;
}

export function createWorldInteractableMaterialPool(
  scene: Scene,
  tag: string,
): WorldInteractableMaterialPool {
  const mat = (
    name: string,
    diffuse: [number, number, number],
    emissive: [number, number, number] = [0, 0, 0],
    alpha = 1,
  ): StandardMaterial => {
    const m = new StandardMaterial(`wintMat_${tag}_${name}`, scene);
    m.diffuseColor = new Color3(diffuse[0], diffuse[1], diffuse[2]);
    m.emissiveColor = new Color3(emissive[0], emissive[1], emissive[2]);
    m.specularColor = new Color3(0.25, 0.25, 0.28);
    if (alpha < 1) m.alpha = alpha;
    m.freeze();
    return m;
  };

  return {
    wood: mat("wood", [0.42, 0.27, 0.16]),
    leaf: mat("leaf", [0.22, 0.62, 0.34], [0.05, 0.18, 0.08]),
    oreRock: mat("oreRock", [0.36, 0.4, 0.46]),
    oreCrystal: mat("oreCrystal", [0.74, 0.86, 0.98], [0.24, 0.42, 0.58]),
    herbGlow: mat("herbGlow", [0.28, 0.92, 0.72], [0.16, 0.52, 0.42]),
    relicStone: mat("relicStone", [0.44, 0.42, 0.48]),
    relicCrystal: mat("relicCrystal", [0.48, 0.78, 1.0], [0.22, 0.48, 0.75]),
    tabletStone: mat("tabletStone", [0.56, 0.55, 0.52]),
    tabletRune: mat("tabletRune", [0.45, 0.85, 1.0], [0.28, 0.62, 0.85]),
    chestWood: mat("chestWood", [0.48, 0.29, 0.14]),
    chestGold: mat("chestGold", [0.92, 0.76, 0.26], [0.24, 0.18, 0.04]),
    chestRare: mat("chestRare", [0.32, 0.68, 0.96], [0.14, 0.34, 0.58]),
    chestHidden: mat("chestHidden", [0.74, 0.44, 0.96], [0.28, 0.16, 0.48]),
    depleted: mat("depleted", [0.32, 0.32, 0.34], [0, 0, 0], 0.55),
    ringAvailable: mat("ringAvail", [0.36, 0.88, 0.72], [0.18, 0.55, 0.44], 0.55),
    ringHighlight: mat("ringHi", [1.0, 0.86, 0.35], [0.62, 0.48, 0.12], 0.82),
    ringDone: mat("ringDone", [0.42, 0.48, 0.56], [0.06, 0.08, 0.1], 0.25),
  };
}

export function disposeWorldInteractableMaterialPool(pool: WorldInteractableMaterialPool): void {
  for (const m of Object.values(pool)) {
    (m as StandardMaterial).dispose(false, false);
  }
}

/**
 * 3D World Interactable visual entity (zero extra lights, shared materials,
 * zero per-interaction mesh allocation, idempotent disposal).
 */
export class WorldInteractable implements WorldInteractableCandidate {
  public readonly definition: WorldInteractableDefinition;
  private readonly root: TransformNode;
  private readonly pool: WorldInteractableMaterialPool;
  private readonly meshes: Mesh[] = [];
  private readonly visualMeshes: Mesh[] = [];
  private readonly originalMaterials = new Map<Mesh, StandardMaterial>();
  private ringMesh: Mesh | null = null;
  private lidMesh: Mesh | null = null;
  private floatMesh: Mesh | null = null;
  private floatBaseY = 0;

  private state: WorldInteractableState;
  private respawnAtMs = 0;
  private highlighted = false;
  private pulseUntilMs = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    definition: WorldInteractableDefinition,
    groundY: number,
    pool: WorldInteractableMaterialPool,
  ) {
    this.definition = definition;
    this.pool = pool;
    this.state = definition.kind === "TREASURE_CHEST" ? "UNLOCKED" : "AVAILABLE";

    this.root = new TransformNode(`wint_root_${definition.id}`, scene);
    this.root.position = new Vector3(definition.x, groundY, definition.z);

    this.buildVisuals(scene);
    this.applyVisualState();
  }

  public getState(): WorldInteractableState {
    return this.state;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getDistanceXZ(x: number, z: number): number {
    return Math.hypot(x - this.definition.x, z - this.definition.z);
  }

  public getRespawnRemainingSeconds(nowMs = Date.now()): number {
    if (this.state !== "DEPLETED" || this.respawnAtMs <= nowMs) return 0;
    return Math.ceil((this.respawnAtMs - nowMs) / 1000);
  }

  public setState(state: WorldInteractableState, respawnAtMs = 0): void {
    if (this.disposed) return;
    this.state = state;
    this.respawnAtMs = respawnAtMs;
    this.applyVisualState();
  }

  public setHighlighted(highlighted: boolean): void {
    if (this.disposed || this.highlighted === highlighted) return;
    this.highlighted = highlighted;
    this.updateRingMaterial();
  }

  public triggerFeedbackPulse(nowMs = Date.now()): void {
    this.pulseUntilMs = nowMs + 420;
  }

  public update(elapsedSeconds: number, nowMs: number): void {
    if (this.disposed) return;

    if (this.floatMesh && this.state !== "DEPLETED") {
      this.floatMesh.position.y =
        this.floatBaseY + Math.sin(elapsedSeconds * 2.4 + this.definition.x) * 0.1;
      this.floatMesh.rotation.y = elapsedSeconds * 0.9;
    }

    if (this.pulseUntilMs > nowMs) {
      const rem = (this.pulseUntilMs - nowMs) / 420;
      const scale = 1 + Math.sin(rem * Math.PI) * 0.16;
      this.root.scaling.set(scale, scale, scale);
    } else if (this.root.scaling.x !== 1) {
      this.root.scaling.set(1, 1, 1);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const m of this.meshes) {
      m.dispose(false, false);
    }
    this.meshes.length = 0;
    this.visualMeshes.length = 0;
    this.originalMaterials.clear();
    this.ringMesh = null;
    this.lidMesh = null;
    this.floatMesh = null;
    this.root.dispose();
  }

  private addMesh(mesh: Mesh, material: StandardMaterial, isVisual = true): Mesh {
    mesh.parent = this.root;
    mesh.material = material;
    mesh.isPickable = false;
    this.meshes.push(mesh);
    if (isVisual) {
      this.visualMeshes.push(mesh);
      this.originalMaterials.set(mesh, material);
    }
    return mesh;
  }

  private buildVisuals(scene: Scene): void {
    const id = this.definition.id;

    // Ground beacon ring
    const ring = MeshBuilder.CreateTorus(
      `wint_ring_${id}`,
      { diameter: 1.8, thickness: 0.07, tessellation: 18 },
      scene,
    );
    ring.position.y = 0.06;
    this.ringMesh = this.addMesh(ring, this.pool.ringAvailable, false);

    switch (this.definition.kind) {
      case "RESOURCE_TREE": {
        const trunk = MeshBuilder.CreateCylinder(
          `wint_trunk_${id}`,
          { diameterTop: 0.36, diameterBottom: 0.52, height: 1.7, tessellation: 8 },
          scene,
        );
        trunk.position.y = 0.85;
        this.addMesh(trunk, this.pool.wood);

        const crown = MeshBuilder.CreateIcoSphere(
          `wint_crown_${id}`,
          { radius: 0.85, subdivisions: 1 },
          scene,
        );
        crown.position.y = 2.05;
        this.addMesh(crown, this.pool.leaf);
        break;
      }
      case "RESOURCE_ORE": {
        const base = MeshBuilder.CreatePolyhedron(
          `wint_orebase_${id}`,
          { type: 1, size: 0.62 },
          scene,
        );
        base.position.y = 0.45;
        base.scaling.set(1.2, 0.85, 1.1);
        this.addMesh(base, this.pool.oreRock);

        const vein = MeshBuilder.CreateCylinder(
          `wint_orevein_${id}`,
          { diameterTop: 0.06, diameterBottom: 0.32, height: 0.95, tessellation: 6 },
          scene,
        );
        vein.position.set(0.18, 0.92, 0.1);
        vein.rotation.z = -0.25;
        this.addMesh(vein, this.pool.oreCrystal);
        break;
      }
      case "RESOURCE_HERB": {
        for (let i = 0; i < 3; i++) {
          const angle = (i * Math.PI * 2) / 3;
          const stalk = MeshBuilder.CreateCylinder(
            `wint_herb_${id}_${i}`,
            { diameterTop: 0.18, diameterBottom: 0.06, height: 0.62, tessellation: 6 },
            scene,
          );
          stalk.position.set(Math.cos(angle) * 0.28, 0.34, Math.sin(angle) * 0.28);
          stalk.rotation.z = Math.cos(angle) * 0.24;
          this.addMesh(stalk, this.pool.herbGlow);
        }
        break;
      }
      case "RESOURCE_RELIC": {
        const plinth = MeshBuilder.CreateBox(
          `wint_plinth_${id}`,
          { width: 0.95, height: 0.72, depth: 0.95 },
          scene,
        );
        plinth.position.y = 0.36;
        this.addMesh(plinth, this.pool.relicStone);

        const shard = MeshBuilder.CreatePolyhedron(
          `wint_shard_${id}`,
          { type: 1, size: 0.34 },
          scene,
        );
        shard.position.y = 1.25;
        this.floatBaseY = 1.25;
        this.floatMesh = this.addMesh(shard, this.pool.relicCrystal);
        break;
      }
      case "EXPLORATION_POINT": {
        const stele = MeshBuilder.CreateBox(
          `wint_stele_${id}`,
          { width: 1.05, height: 2.15, depth: 0.36 },
          scene,
        );
        stele.position.y = 1.08;
        this.addMesh(stele, this.pool.tabletStone);

        const rune = MeshBuilder.CreatePolyhedron(
          `wint_rune_${id}`,
          { type: 1, size: 0.28 },
          scene,
        );
        rune.position.y = 2.55;
        this.floatBaseY = 2.55;
        this.floatMesh = this.addMesh(rune, this.pool.tabletRune);
        break;
      }
      case "TREASURE_CHEST": {
        const tierMat =
          this.definition.treasureTier === "HIDDEN"
            ? this.pool.chestHidden
            : this.definition.treasureTier === "RARE"
              ? this.pool.chestRare
              : this.pool.chestGold;

        const body = MeshBuilder.CreateBox(
          `wint_chestbody_${id}`,
          { width: 1.15, height: 0.62, depth: 0.78 },
          scene,
        );
        body.position.y = 0.31;
        this.addMesh(body, this.pool.chestWood);

        const trim = MeshBuilder.CreateBox(
          `wint_chesttrim_${id}`,
          { width: 1.2, height: 0.14, depth: 0.82 },
          scene,
        );
        trim.position.y = 0.52;
        this.addMesh(trim, tierMat);

        const lid = MeshBuilder.CreateBox(
          `wint_chestlid_${id}`,
          { width: 1.18, height: 0.26, depth: 0.8 },
          scene,
        );
        lid.position.set(0, 0.75, 0);
        this.lidMesh = this.addMesh(lid, tierMat);
        break;
      }
    }
  }

  private applyVisualState(): void {
    const depleted = this.state === "DEPLETED";
    const done =
      this.state === "OPENED" ||
      this.state === "DISCOVERED" ||
      (isOneTimeWorldInteractable(this.definition.kind) && this.state === "DEPLETED");

    for (const m of this.visualMeshes) {
      const orig = this.originalMaterials.get(m);
      if (depleted) {
        m.material = this.pool.depleted;
      } else if (orig) {
        m.material = orig;
      }
    }

    if (this.lidMesh) {
      if (this.state === "OPENED") {
        this.lidMesh.rotation.x = -1.15;
        this.lidMesh.position.set(0, 0.92, -0.32);
      } else {
        this.lidMesh.rotation.x = 0;
        this.lidMesh.position.set(0, 0.75, 0);
      }
    }

    if (this.floatMesh) {
      this.floatMesh.setEnabled(!depleted && !done);
    }

    this.updateRingMaterial();
  }

  private updateRingMaterial(): void {
    if (!this.ringMesh) return;
    const done =
      this.state === "DEPLETED" || this.state === "OPENED" || this.state === "DISCOVERED";
    if (done) {
      this.ringMesh.material = this.pool.ringDone;
    } else if (this.highlighted) {
      this.ringMesh.material = this.pool.ringHighlight;
    } else {
      this.ringMesh.material = this.pool.ringAvailable;
    }
  }
}
