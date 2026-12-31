import type { SharedCylinderCollider } from "@infinite-realm/shared";
import type { GroundPhysics } from "../../physics/GroundPhysics";

/**
 * Registers shared hero tree trunk & mossy boulder colliders inside MapManager's
 * "map" scope with 100% parity against ServerPhysicsWorld.
 * Grass, flowers, ferns, mushrooms, moss, vines, and small shrubs never register colliders.
 */
export class FoliageColliderManager {
  private readonly physics: GroundPhysics;
  private readonly colliders: readonly SharedCylinderCollider[];
  private readonly registeredIds: string[] = [];
  private registered = false;

  constructor(physics: GroundPhysics, colliders: readonly SharedCylinderCollider[]) {
    this.physics = physics;
    this.colliders = colliders;
  }

  public register(): void {
    if (this.registered) return;
    this.registered = true;
    for (const c of this.colliders) {
      this.physics.addCylinderCollider(c);
      this.registeredIds.push(c.id);
    }
  }

  public getColliderCount(): number {
    return this.registeredIds.length;
  }

  public dispose(): void {
    if (!this.registered) return;
    for (const id of this.registeredIds) {
      this.physics.removeCylinderCollider(id);
    }
    this.registeredIds.length = 0;
    this.registered = false;
  }
}
