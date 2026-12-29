import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { LOOT_DESPAWN_SECONDS } from "./config/ItemConfig";
import type { ItemDefinition, ItemRarity, NearbyLootInfo } from "./types/Item.types";

export interface LootMaterialPalette {
  readonly getRarityMaterial: (rarity: ItemRarity) => StandardMaterial;
  readonly ringMaterial: StandardMaterial;
  readonly dispose: () => void;
}

const RARITY_RGB: Readonly<Record<ItemRarity, [number, number, number]>> = {
  COMMON: [0.65, 0.85, 1.0],
  UNCOMMON: [0.28, 0.92, 0.55],
  RARE: [0.22, 0.72, 1.0],
  EPIC: [0.78, 0.45, 1.0],
  LEGENDARY: [1.0, 0.8, 0.25],
};

export function createLootMaterialPalette(scene: Scene): LootMaterialPalette {
  const mats = new Map<ItemRarity, StandardMaterial>();

  const getRarityMaterial = (rarity: ItemRarity): StandardMaterial => {
    const existing = mats.get(rarity);
    if (existing) {
      return existing;
    }
    const [r, g, b] = RARITY_RGB[rarity];
    const mat = new StandardMaterial(`lootMat_${rarity}`, scene);
    mat.diffuseColor = new Color3(r * 0.75, g * 0.75, b * 0.75);
    mat.emissiveColor = new Color3(r * 0.85, g * 0.85, b * 0.85);
    mat.specularColor = new Color3(0.9, 0.95, 1.0);
    mats.set(rarity, mat);
    return mat;
  };

  const ringMaterial = new StandardMaterial("lootRingMat", scene);
  ringMaterial.diffuseColor = new Color3(0.95, 0.86, 0.45);
  ringMaterial.emissiveColor = new Color3(0.9, 0.78, 0.32);
  ringMaterial.alpha = 0.65;

  return {
    getRarityMaterial,
    ringMaterial,
    dispose: () => {
      for (const m of mats.values()) {
        m.dispose();
      }
      mats.clear();
      ringMaterial.dispose();
    },
  };
}

/**
 * 3D ground loot drop entity with gentle bobbing/rotation, rarity glow, and auto-despawn timer.
 */
export class LootDropEntity {
  public readonly dropId: string;
  public readonly item: ItemDefinition;
  public readonly rootNode: TransformNode;
  public readonly despawnSeconds: number;

  private quantity: number;
  private ageSeconds = 0;
  private readonly bobPhase: number;
  private readonly crystalMesh: Mesh;
  private readonly ringMesh: Mesh;
  private readonly beamMesh: Mesh;
  private disposed = false;

  constructor(
    scene: Scene,
    dropId: string,
    item: ItemDefinition,
    quantity: number,
    position: Vector3,
    palette: LootMaterialPalette,
    despawnSeconds: number = LOOT_DESPAWN_SECONDS,
  ) {
    this.dropId = dropId;
    this.item = item;
    this.quantity = Math.max(1, Math.floor(quantity));
    this.despawnSeconds = Math.max(1, despawnSeconds);
    this.bobPhase = Math.random() * Math.PI * 2;

    this.rootNode = new TransformNode(`lootRoot_${dropId}`, scene);
    this.rootNode.position = position.clone();

    const rarityMat = palette.getRarityMaterial(item.rarity);

    // Floating faceted crystal/pouch core
    this.crystalMesh = MeshBuilder.CreatePolyhedron(
      `lootCore_${dropId}`,
      { type: 1, size: 0.22 },
      scene,
    );
    this.crystalMesh.parent = this.rootNode;
    this.crystalMesh.position.y = 0.42;
    this.crystalMesh.material = rarityMat;
    this.crystalMesh.isPickable = false;

    // Ground glow ring
    this.ringMesh = MeshBuilder.CreateTorus(
      `lootRing_${dropId}`,
      { diameter: 0.72, thickness: 0.045, tessellation: 20 },
      scene,
    );
    this.ringMesh.parent = this.rootNode;
    this.ringMesh.position.y = 0.05;
    this.ringMesh.material = palette.ringMaterial;
    this.ringMesh.isPickable = false;

    // Subtle vertical light pillar so ground loot is clearly visible in tall grass
    this.beamMesh = MeshBuilder.CreateCylinder(
      `lootBeam_${dropId}`,
      { height: 1.15, diameterTop: 0.04, diameterBottom: 0.16, tessellation: 10 },
      scene,
    );
    this.beamMesh.parent = this.rootNode;
    this.beamMesh.position.y = 0.6;
    this.beamMesh.material = rarityMat;
    this.beamMesh.visibility = 0.28;
    this.beamMesh.isPickable = false;
  }

  public getQuantity(): number {
    return this.quantity;
  }

  public setQuantity(nextQuantity: number): void {
    this.quantity = Math.max(0, Math.floor(nextQuantity));
  }

  public getPosition(): Vector3 {
    return this.rootNode.position;
  }

  public getAgeSeconds(): number {
    return this.ageSeconds;
  }

  public getRemainingDespawnSeconds(): number {
    return Math.max(0, this.despawnSeconds - this.ageSeconds);
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getDistanceXZ(x: number, z: number): number {
    return Math.hypot(this.rootNode.position.x - x, this.rootNode.position.z - z);
  }

  /**
   * Advances animation and despawn timer. Returns true when this drop has expired.
   */
  public update(dt: number, elapsedSeconds: number): boolean {
    if (this.disposed) {
      return true;
    }
    this.ageSeconds += dt;
    if (this.ageSeconds >= this.despawnSeconds) {
      return true;
    }

    const bob = Math.sin(elapsedSeconds * 3.1 + this.bobPhase) * 0.09;
    this.crystalMesh.position.y = 0.44 + bob;
    this.crystalMesh.rotation.y += dt * 1.9;
    this.ringMesh.rotation.y -= dt * 1.1;
    const ringPulse = 0.94 + Math.sin(elapsedSeconds * 4.2 + this.bobPhase) * 0.08;
    this.ringMesh.scaling.set(ringPulse, 1, ringPulse);

    return false;
  }

  public toNearbyInfo(distance: number): NearbyLootInfo {
    const qtySuffix = this.quantity > 1 ? ` ×${this.quantity}` : "";
    return {
      dropId: this.dropId,
      itemId: this.item.id,
      itemName: this.item.name,
      icon: this.item.icon,
      rarity: this.item.rarity,
      quantity: this.quantity,
      distance,
      promptText: `[E] Nhặt vật phẩm (${this.item.name}${qtySuffix})`,
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.crystalMesh.dispose();
    this.ringMesh.dispose();
    this.beamMesh.dispose();
    this.rootNode.dispose();
  }
}
