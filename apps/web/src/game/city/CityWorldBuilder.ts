import type { InstancedMesh, Mesh, Scene, ShadowGenerator } from "@babylonjs/core";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { CityColliderManager } from "./CityColliderManager";
import { CityDisposalManager } from "./CityDisposalManager";
import { CityDistrictManager } from "./CityDistrictManager";
import { CityInteriorRegistry } from "./CityInteriorRegistry";
import { CityLandmarkBuilder, type AnimatedCityNode } from "./CityLandmarkBuilder";
import { CityLODManager } from "./CityLODManager";
import { CityMaterialManager } from "./CityMaterialManager";
import { CityStreetBuilder } from "./CityStreetBuilder";
import type { CityDefinition, CityDistrictDef, CityStats } from "./CityTypes";

/**
 * Modular, 100-Floor reusable city orchestrator.
 * Composes materials, districts, batched buildings, high-silhouette landmarks,
 * street hierarchy, LOD transitions, interior doorway slots, colliders, and
 * idempotent resource disposal.
 */
export class CityWorldBuilder {
  private readonly scene: Scene;
  private readonly definition: CityDefinition;
  private readonly materials: CityMaterialManager;
  private readonly lodManager: CityLODManager;
  private readonly districtManager: CityDistrictManager;
  private readonly streetBuilder: CityStreetBuilder;
  private readonly landmarkBuilder: CityLandmarkBuilder;
  private readonly colliderManager: CityColliderManager;
  private readonly interiorRegistry: CityInteriorRegistry;
  private readonly disposalManager: CityDisposalManager;

  private readonly meshes: Mesh[] = [];
  private readonly instances: InstancedMesh[] = [];
  private readonly animatedNodes: AnimatedCityNode[] = [];
  private built = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    definition: CityDefinition,
    shadowGenerator?: ShadowGenerator,
  ) {
    this.scene = scene;
    this.definition = definition;
    this.materials = new CityMaterialManager(scene, definition.id);
    this.lodManager = new CityLODManager(
      definition.lodDistances.lod0,
      definition.lodDistances.lod1,
    );
    this.districtManager = new CityDistrictManager(
      scene,
      this.materials,
      this.lodManager,
      definition.districts,
      shadowGenerator,
    );
    this.streetBuilder = new CityStreetBuilder(scene, this.materials, shadowGenerator);
    this.landmarkBuilder = new CityLandmarkBuilder(scene, this.materials, shadowGenerator);
    this.colliderManager = new CityColliderManager(physics, definition.colliders);
    this.interiorRegistry = new CityInteriorRegistry(definition.interiors);
    this.disposalManager = new CityDisposalManager();
  }

  public build(): readonly Mesh[] {
    if (this.built) return this.meshes;
    this.built = true;

    // 1. Register playable colliders (100% ServerPhysicsWorld parity)
    this.colliderManager.register();
    this.disposalManager.register(() => this.colliderManager.dispose());

    // 2. Build streets, plazas, outer foundation terraces & instanced street props
    const streetResult = this.streetBuilder.build(this.definition.streets);
    this.meshes.push(...streetResult.meshes);
    this.instances.push(...streetResult.instances);
    this.disposalManager.register(() => {
      for (const inst of streetResult.instances) inst.dispose();
      for (const m of streetResult.meshes) m.dispose();
    });

    // 3. Build high-silhouette landmarks & defensive walls
    const landmarkResult = this.landmarkBuilder.build(this.definition.landmarks);
    this.meshes.push(...landmarkResult.meshes);
    this.animatedNodes.push(...landmarkResult.animatedNodes);
    this.disposalManager.register(() => {
      for (const m of landmarkResult.meshes) m.dispose();
    });

    // 4. Build statically batched buildings across all districts with LOD0/LOD1/LOD2
    const districtMeshes = this.districtManager.buildAll(this.definition.buildings);
    this.meshes.push(...districtMeshes);
    this.disposalManager.register(() => this.districtManager.dispose());

    // 5. Register LOD & material cleanup
    this.disposalManager.register(() => this.lodManager.clear());
    this.disposalManager.register(() => this.materials.dispose());

    // Initialize LOD state at spawn origin
    this.lodManager.update(0, -7);

    return this.meshes;
  }

  public update(elapsedSeconds: number, cameraX?: number, cameraZ?: number): void {
    if (this.disposalManager.isDisposed()) return;

    const cam = this.scene.activeCamera;
    const cx = cameraX ?? cam?.position.x ?? 0;
    const cz = cameraZ ?? cam?.position.z ?? -7;
    this.lodManager.update(cx, cz);

    for (const item of this.animatedNodes) {
      if (item.mode === "bob") {
        item.mesh.position.y = item.baseY + Math.sin(elapsedSeconds * item.speed) * 0.22;
        item.mesh.rotation.y = elapsedSeconds * 0.85;
      } else {
        item.mesh.rotation.y = elapsedSeconds * item.speed;
      }
    }
  }

  public getDefinition(): CityDefinition {
    return this.definition;
  }

  public getDistricts(): readonly CityDistrictDef[] {
    return this.districtManager.getDistrictDefs();
  }

  public getInteriorRegistry(): CityInteriorRegistry {
    return this.interiorRegistry;
  }

  public getStats(): CityStats {
    return {
      cityId: this.definition.id,
      name: this.definition.name,
      footprintWidth: this.definition.footprintWidth,
      footprintDepth: this.definition.footprintDepth,
      districtCount: this.definition.districts.length,
      landmarkCount: this.definition.landmarks.length,
      buildingCount: this.definition.buildings.length,
      streetCount: this.definition.streets.length,
      interiorSlotCount: this.interiorRegistry.getCount(),
      meshCount: this.meshes.length,
      instanceCount: this.instances.length,
      materialCount: this.materials.getMaterialCount(),
      textureCount: this.materials.getTextureCount(),
      playableColliderCount: this.colliderManager.getPlayableColliderCount(),
      plannedOuterColliderCount: this.colliderManager.getPlannedOuterColliderCount(),
      activeLodCounts: this.lodManager.getActiveLodCounts(),
      districts: this.districtManager.getDistrictStats(),
    };
  }

  public dispose(): void {
    this.disposalManager.disposeAll();
    this.meshes.length = 0;
    this.instances.length = 0;
    this.animatedNodes.length = 0;
  }
}
