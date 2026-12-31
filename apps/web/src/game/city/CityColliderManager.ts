import type { GroundPhysics } from "../physics/GroundPhysics";
import type { CityColliderSpec } from "./CityTypes";

/**
 * Registers playable-zone city colliders inside MapManager's "map" scope with
 * 100% parity against ServerPhysicsWorld, while tracking outer-district planned
 * colliders for future 700m x 700m playable-bounds expansion.
 */
export class CityColliderManager {
  private readonly physics: GroundPhysics;
  private readonly spec: CityColliderSpec;
  private readonly boxIds: string[] = [];
  private readonly cylinderIds: string[] = [];
  private readonly platformIds: string[] = [];
  private registered = false;

  constructor(physics: GroundPhysics, spec: CityColliderSpec) {
    this.physics = physics;
    this.spec = spec;
  }

  public register(): void {
    if (this.registered) return;
    this.registered = true;

    for (const box of this.spec.playableBoxes) {
      this.physics.addBoxCollider(box);
      this.boxIds.push(box.id);
    }
    for (const cyl of this.spec.playableCylinders) {
      this.physics.addCylinderCollider(cyl);
      this.cylinderIds.push(cyl.id);
    }
    for (const platform of this.spec.playablePlatforms) {
      this.physics.addPlatform(platform);
      this.platformIds.push(platform.id);
    }
  }

  public getPlayableColliderCount(): number {
    return this.boxIds.length + this.cylinderIds.length + this.platformIds.length;
  }

  public getPlannedOuterColliderCount(): number {
    return this.spec.plannedOuterColliderCount;
  }

  public dispose(): void {
    if (!this.registered) return;
    for (const id of this.boxIds) {
      this.physics.removeBoxCollider(id);
    }
    for (const id of this.cylinderIds) {
      this.physics.removeCylinderCollider(id);
    }
    for (const id of this.platformIds) {
      this.physics.removePlatform(id);
    }
    this.boxIds.length = 0;
    this.cylinderIds.length = 0;
    this.platformIds.length = 0;
    this.registered = false;
  }
}
