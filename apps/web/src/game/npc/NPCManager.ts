import type { Scene, ShadowGenerator } from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { getNPCsForMap } from "./config/NPCConfig";
import { createNPCMaterialPalette, type NPCMaterialPalette } from "./models/NPCModelFactory";
import { NPCEntity } from "./NPCEntity";
import type { NPCConfig } from "./types/NPC.types";

/**
 * Manages lifecycle, spawning, collider registration, idle updates, and disposal of all NPCs in a map.
 * Prevents duplicate NPC meshes on map reloads or re-initialization.
 */
export class NPCManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private shadowGenerator?: ShadowGenerator;
  private readonly palette: NPCMaterialPalette;
  private readonly entities = new Map<string, NPCEntity>();
  private readonly registeredColliderIds: string[] = [];
  private disposed = false;

  constructor(scene: Scene, physics: GroundPhysics, shadowGenerator?: ShadowGenerator) {
    this.scene = scene;
    this.physics = physics;
    this.shadowGenerator = shadowGenerator;
    this.palette = createNPCMaterialPalette(scene);
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
  }

  public loadNPCsForMap(mapId: string): readonly NPCEntity[] {
    if (this.disposed) {
      return [];
    }
    const configs = getNPCsForMap(mapId);
    return this.loadNPCs(configs);
  }

  public loadNPCs(configs: readonly NPCConfig[]): readonly NPCEntity[] {
    if (this.disposed) {
      return [];
    }

    // Clear existing NPCs first so re-initialization never creates duplicate meshes or colliders
    this.clearNPCs();

    for (const config of configs) {
      if (this.entities.has(config.id)) {
        console.warn(`[npc] Duplicate NPC id "${config.id}" ignored.`);
        continue;
      }

      const entity = new NPCEntity(this.scene, config, this.palette, this.shadowGenerator);
      this.entities.set(config.id, entity);

      const colliderId = `npc_${config.id}`;
      this.physics.addCylinderCollider({
        id: colliderId,
        x: config.position.x,
        z: config.position.z,
        radius: config.colliderRadius,
        maxY: 2.0,
      });
      this.registeredColliderIds.push(colliderId);
    }

    return this.getActiveNPCs();
  }

  public getActiveNPCs(): readonly NPCEntity[] {
    if (this.disposed) {
      return [];
    }
    const active: NPCEntity[] = [];
    for (const entity of this.entities.values()) {
      if (!entity.isDisposed()) {
        active.push(entity);
      }
    }
    return active;
  }

  public getNPCById(id: string): NPCEntity | null {
    if (this.disposed) {
      return null;
    }
    const entity = this.entities.get(id);
    if (!entity || entity.isDisposed()) {
      return null;
    }
    return entity;
  }

  public getNPCCount(): number {
    return this.getActiveNPCs().length;
  }

  public update(dt: number, elapsedSeconds: number): void {
    if (this.disposed) {
      return;
    }
    for (const entity of this.entities.values()) {
      entity.update(dt, elapsedSeconds);
    }
  }

  public clearNPCs(): void {
    for (const colliderId of this.registeredColliderIds) {
      this.physics.removeCylinderCollider(colliderId);
    }
    this.registeredColliderIds.length = 0;

    for (const entity of this.entities.values()) {
      entity.dispose();
    }
    this.entities.clear();
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearNPCs();
    this.palette.dispose();
  }
}
