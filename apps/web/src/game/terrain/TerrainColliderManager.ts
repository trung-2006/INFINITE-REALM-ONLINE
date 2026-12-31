import { getFloor1WaterBoundaryColliders } from "@infinite-realm/shared";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { TerrainDefinition } from "./TerrainTypes";

/**
 * Registers lightweight water-boundary colliders so the player cannot walk through
 * deep lake/river beds. Shorelines remain open and walkable.
 */
export class TerrainColliderManager {
  private readonly physics: GroundPhysics;
  private readonly definition: TerrainDefinition;
  private readonly colliderIds: string[] = [];
  private registered = false;

  constructor(physics: GroundPhysics, definition: TerrainDefinition) {
    this.physics = physics;
    this.definition = definition;
  }

  public register(): void {
    if (this.registered) return;
    this.registered = true;
    const colliders = getFloor1WaterBoundaryColliders(this.definition.waterBodies);
    for (const col of colliders) {
      this.physics.addCylinderCollider(col);
      this.colliderIds.push(col.id);
    }
  }

  public getColliderCount(): number {
    return this.colliderIds.length;
  }

  public getColliderIds(): readonly string[] {
    return [...this.colliderIds];
  }

  public dispose(): void {
    for (const id of this.colliderIds) {
      this.physics.removeCylinderCollider(id);
    }
    this.colliderIds.length = 0;
    this.registered = false;
  }
}
