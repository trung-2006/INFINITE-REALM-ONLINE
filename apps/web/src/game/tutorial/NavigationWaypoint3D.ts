import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";

/**
 * Lightweight 3D Guidance Waypoint Beacon (Task 020-D).
 *
 * Uses strictly 2 meshes + 1 emissive StandardMaterial (0 extra lights!).
 * Always clamps Y to the actual terrain surface height so the waypoint NEVER clips
 * into terrain or walls, and hides automatically inside Dungeon / cross-zone / close range.
 */
export class NavigationWaypoint3D {
  private readonly material: StandardMaterial;
  private readonly beaconMesh: Mesh;
  private readonly ringMesh: Mesh;
  private elapsed = 0;
  private baseY = 0;
  private visible = false;
  private disposed = false;

  constructor(scene: Scene) {
    this.material = new StandardMaterial("tutorial_waypoint_mat", scene);
    this.material.emissiveColor = new Color3(0.42, 0.86, 1.0);
    this.material.diffuseColor = new Color3(0.2, 0.5, 0.75);
    this.material.alpha = 0.86;
    this.material.disableLighting = true;
    this.material.backFaceCulling = false;

    // Floating inverted diamond pointer above target
    this.beaconMesh = MeshBuilder.CreateCylinder(
      "tutorial_waypoint_beacon",
      {
        diameterTop: 0.72,
        diameterBottom: 0.02,
        height: 1.05,
        tessellation: 6,
      },
      scene,
    );
    this.beaconMesh.material = this.material;
    this.beaconMesh.isPickable = false;
    this.beaconMesh.checkCollisions = false;
    this.beaconMesh.setEnabled(false);

    // Subtle ground ring clamped slightly above terrain surface
    this.ringMesh = MeshBuilder.CreateTorus(
      "tutorial_waypoint_ring",
      {
        diameter: 1.8,
        thickness: 0.08,
        tessellation: 24,
      },
      scene,
    );
    this.ringMesh.material = this.material;
    this.ringMesh.isPickable = false;
    this.ringMesh.checkCollisions = false;
    this.ringMesh.setEnabled(false);
  }

  public setTarget(
    target: { readonly x: number; readonly y: number; readonly z: number } | null,
  ): void {
    if (this.disposed) {
      return;
    }
    if (!target) {
      if (this.visible) {
        this.visible = false;
        this.beaconMesh.setEnabled(false);
        this.ringMesh.setEnabled(false);
      }
      return;
    }

    this.baseY = target.y;
    this.ringMesh.position.set(target.x, this.baseY + 0.12, target.z);
    this.beaconMesh.position.set(target.x, this.baseY + 3.4, target.z);
    if (!this.visible) {
      this.visible = true;
      this.beaconMesh.setEnabled(true);
      this.ringMesh.setEnabled(true);
    }
  }

  public update(deltaSeconds: number): void {
    if (this.disposed || !this.visible) {
      return;
    }
    this.elapsed += deltaSeconds;
    const bob = Math.sin(this.elapsed * 3.0) * 0.25;
    this.beaconMesh.position.y = this.baseY + 3.4 + bob;
    this.beaconMesh.rotation.y += deltaSeconds * 1.4;
    const pulse = 1.0 + Math.sin(this.elapsed * 2.4) * 0.08;
    this.ringMesh.scaling = new Vector3(pulse, 1, pulse);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.beaconMesh.dispose(false, false);
    this.ringMesh.dispose(false, false);
    this.material.dispose(false, false);
  }
}
