import {
  getForestStreamX,
  getSilverbrookRiverX,
} from "@infinite-realm/shared";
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
    for (const body of this.definition.waterBodies) {
      if (body.kind === "lake") {
        const id = `terrain_collider_${body.id}`;
        this.physics.addCylinderCollider({
          id,
          x: body.centerX ?? 0,
          z: body.centerZ ?? 0,
          radius: body.colliderRadius,
          maxY: 2.5,
        });
        this.colliderIds.push(id);
      } else if (body.kind === "river") {
        const minZ = body.minZ ?? 16;
        const maxZ = body.maxZ ?? 128;
        for (let z = minZ + 8; z <= maxZ - 8; z += 12) {
          const id = `terrain_collider_${body.id}_${z}`;
          this.physics.addCylinderCollider({
            id,
            x: getSilverbrookRiverX(z),
            z,
            radius: body.colliderRadius,
            maxY: 1.8,
          });
          this.colliderIds.push(id);
        }
      } else {
        const minZ = body.minZ ?? 68;
        const maxZ = body.maxZ ?? 112;
        for (let z = minZ + 6; z <= maxZ - 6; z += 10) {
          const id = `terrain_collider_${body.id}_${z}`;
          this.physics.addCylinderCollider({
            id,
            x: getForestStreamX(z),
            z,
            radius: body.colliderRadius,
            maxY: 1.2,
          });
          this.colliderIds.push(id);
        }
      }
    }
  }

  public getColliderCount(): number {
    return this.colliderIds.length;
  }

  public dispose(): void {
    for (const id of this.colliderIds) {
      this.physics.removeCylinderCollider(id);
    }
    this.colliderIds.length = 0;
    this.registered = false;
  }
}
