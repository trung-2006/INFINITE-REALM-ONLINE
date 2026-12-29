import { Scene, Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { LOOT_DESPAWN_SECONDS, LOOT_PICKUP_RADIUS } from "./config/ItemConfig";
import type { InventoryManager } from "./InventoryManager";
import { createLootMaterialPalette, LootDropEntity, type LootMaterialPalette } from "./LootDropEntity";
import { LootManager, type RandomNumberGenerator } from "./LootManager";
import type { ILootAuthority, LootPickupResult, NearbyLootInfo } from "./types/Item.types";

export interface LootDropManagerOptions {
  readonly lootManager?: LootManager;
  readonly pickupRadius?: number;
  readonly despawnSeconds?: number;
  readonly authority?: ILootAuthority;
}

/**
 * Manages ground loot drop spawning (on enemy death), bobbing/despawn lifecycle,
 * nearest-loot proximity detection, and validated E-key pickup into InventoryManager.
 */
export class LootDropManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private readonly inventoryManager: InventoryManager;
  private readonly lootManager: LootManager;
  private readonly palette: LootMaterialPalette;
  private readonly pickupRadius: number;
  private readonly despawnSeconds: number;
  private readonly authority: ILootAuthority;
  private readonly drops = new Map<string, LootDropEntity>();

  private dropSeq = 0;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    inventoryManager: InventoryManager,
    options: LootDropManagerOptions = {},
  ) {
    this.scene = scene;
    this.physics = physics;
    this.inventoryManager = inventoryManager;
    this.lootManager = options.lootManager ?? new LootManager({ itemDatabase: inventoryManager.itemDb });
    this.pickupRadius = options.pickupRadius ?? LOOT_PICKUP_RADIUS;
    this.despawnSeconds = options.despawnSeconds ?? LOOT_DESPAWN_SECONDS;
    this.authority = options.authority ?? { mode: "client-prototype" };
    this.palette = createLootMaterialPalette(scene);
  }

  public getActiveDrops(): readonly LootDropEntity[] {
    return Array.from(this.drops.values()).filter((d) => !d.isDisposed());
  }

  public getActiveDropCount(): number {
    return this.drops.size;
  }

  public getPickupRadius(): number {
    return this.pickupRadius;
  }

  /**
   * Generates loot for a slain enemy AT MOST ONCE per death cycle using enemy.claimLootOnce().
   * When the enemy respawns, claimLootOnce() resets automatically so the next death can drop loot again.
   */
  public spawnLootForEnemy(
    enemy: EnemyEntity,
    rngOverride?: RandomNumberGenerator,
  ): readonly LootDropEntity[] {
    if (this.disposed || !enemy.claimLootOnce()) {
      return [];
    }

    const rolled = this.lootManager.rollLootForEnemy(enemy.config.visual.preset, rngOverride);
    if (rolled.length === 0) {
      return [];
    }

    const basePos = enemy.getPosition();
    const spawned: LootDropEntity[] = [];

    rolled.forEach((entry, idx) => {
      const angle = (idx / Math.max(1, rolled.length)) * Math.PI * 2 + 0.55;
      const offsetRadius = rolled.length === 1 ? 0.45 : 0.75;
      const targetX = basePos.x + Math.cos(angle) * offsetRadius;
      const targetZ = basePos.z + Math.sin(angle) * offsetRadius;
      const drop = this.spawnLootDrop(entry.itemId, entry.quantity, targetX, targetZ);
      if (drop) {
        spawned.push(drop);
      }
    });

    return spawned;
  }

  /**
   * Spawns a single ground loot drop at (x, groundY, z) clamped to playable bounds.
   */
  public spawnLootDrop(
    itemId: string,
    quantity: number,
    worldX: number,
    worldZ: number,
    despawnOverrideSeconds?: number,
  ): LootDropEntity | null {
    if (this.disposed || quantity <= 0) {
      return null;
    }
    const item = this.inventoryManager.itemDb.getItem(itemId);
    if (!item) {
      return null;
    }

    const pos = new Vector3(worldX, 0, worldZ);
    this.physics.clampToWorldBounds(pos, 120);
    this.physics.resolveHorizontalCollisions(pos, 0.35);
    pos.y = this.physics.getSurfaceHeightForCamera(pos.x, pos.z);
    const dropId = `loot_${++this.dropSeq}_${item.id}`;

    const entity = new LootDropEntity(
      this.scene,
      dropId,
      item,
      quantity,
      pos,
      this.palette,
      despawnOverrideSeconds ?? this.despawnSeconds,
    );
    this.drops.set(dropId, entity);
    this.inventoryManager.setActiveDropCount(this.drops.size);
    this.authority.onLootSpawned?.(dropId, item.id, quantity);
    return entity;
  }

  /**
   * Finds the nearest valid ground loot drop within pickupRadius and line-of-sight.
   */
  public findNearestLoot(playerX: number, playerZ: number): NearbyLootInfo | null {
    const match = this.findNearestDropEntity(playerX, playerZ);
    if (!match) {
      return null;
    }
    return match.entity.toNearbyInfo(match.distance);
  }

  /**
   * Attempts to pick up the nearest valid ground loot drop within pickupRadius.
   * Guarantees:
   * - Rejects loot outside pickupRadius or blocked by walls
   * - Never deletes or loses loot when Inventory is full
   * - Disposes ground mesh cleanly when fully picked up
   */
  public tryPickupNearest(playerX: number, playerZ: number): LootPickupResult {
    if (this.disposed) {
      return {
        pickedUp: false,
        dropId: null,
        itemId: null,
        quantityPicked: 0,
        quantityRemainingOnGround: 0,
        reason: "NO_LOOT",
        message: "Không có vật phẩm nào gần đây.",
      };
    }

    const match = this.findNearestDropEntity(playerX, playerZ);
    if (!match) {
      return {
        pickedUp: false,
        dropId: null,
        itemId: null,
        quantityPicked: 0,
        quantityRemainingOnGround: 0,
        reason: this.drops.size > 0 ? "OUT_OF_RANGE" : "NO_LOOT",
        message:
          this.drops.size > 0
            ? "Vật phẩm ở quá xa để nhặt."
            : "Không có vật phẩm nào gần đây.",
      };
    }

    return this.tryPickupDropById(match.entity.dropId, playerX, playerZ);
  }

  public tryPickupDropById(
    dropId: string,
    playerX: number,
    playerZ: number,
  ): LootPickupResult {
    const entity = this.drops.get(dropId);
    if (!entity || entity.isDisposed()) {
      return {
        pickedUp: false,
        dropId: null,
        itemId: null,
        quantityPicked: 0,
        quantityRemainingOnGround: 0,
        reason: "NO_LOOT",
        message: "Vật phẩm không còn tồn tại.",
      };
    }

    const dist = entity.getDistanceXZ(playerX, playerZ);
    if (dist > this.pickupRadius) {
      return {
        pickedUp: false,
        dropId: entity.dropId,
        itemId: entity.item.id,
        quantityPicked: 0,
        quantityRemainingOnGround: entity.getQuantity(),
        reason: "OUT_OF_RANGE",
        message: `Cần lại gần hơn (${this.pickupRadius.toFixed(1)}m) để nhặt ${entity.item.name}.`,
      };
    }

    const dPos = entity.getPosition();
    if (!this.physics.hasLineOfSightXZ(playerX, playerZ, dPos.x, dPos.z)) {
      return {
        pickedUp: false,
        dropId: entity.dropId,
        itemId: entity.item.id,
        quantityPicked: 0,
        quantityRemainingOnGround: entity.getQuantity(),
        reason: "NO_LOS",
        message: "Không thể nhặt vật phẩm xuyên tường.",
      };
    }

    const qty = entity.getQuantity();
    const addRes = this.inventoryManager.addItem(entity.item.id, qty, true);

    if (addRes.added <= 0) {
      const fullMsg = `Túi đồ đã đầy — không thể nhặt ${entity.item.name}!`;
      this.inventoryManager.setFeedback(fullMsg, true);
      return {
        pickedUp: false,
        dropId: entity.dropId,
        itemId: entity.item.id,
        quantityPicked: 0,
        quantityRemainingOnGround: qty,
        reason: "INVENTORY_FULL",
        message: fullMsg,
      };
    }

    if (addRes.remaining > 0) {
      // Partial pickup: keep remaining items safely on the ground so nothing is lost
      entity.setQuantity(addRes.remaining);
      const partialMsg = `Đã nhặt ${entity.item.name} ×${addRes.added} (túi đầy, còn ×${addRes.remaining} trên mặt đất).`;
      this.inventoryManager.setFeedback(partialMsg, true);
      this.authority.onLootPickedUp?.(entity.dropId, entity.item.id, addRes.added);
      return {
        pickedUp: true,
        dropId: entity.dropId,
        itemId: entity.item.id,
        quantityPicked: addRes.added,
        quantityRemainingOnGround: addRes.remaining,
        reason: "PARTIAL_PICKUP",
        message: partialMsg,
      };
    }

    // Full pickup: remove and dispose ground entity cleanly
    this.removeDrop(entity.dropId);
    const okMsg = `Đã nhặt ${entity.item.name} ×${addRes.added}.`;
    this.inventoryManager.setFeedback(okMsg, false);
    this.authority.onLootPickedUp?.(entity.dropId, entity.item.id, addRes.added);

    return {
      pickedUp: true,
      dropId: entity.dropId,
      itemId: entity.item.id,
      quantityPicked: addRes.added,
      quantityRemainingOnGround: 0,
      reason: "OK",
      message: okMsg,
    };
  }

  public update(dt: number, elapsedSeconds: number): void {
    if (this.disposed || dt <= 0) {
      return;
    }
    const expiredIds: string[] = [];
    for (const [id, drop] of this.drops.entries()) {
      if (drop.update(dt, elapsedSeconds)) {
        expiredIds.push(id);
      }
    }
    for (const id of expiredIds) {
      this.removeDrop(id);
    }
  }

  public clearAllDrops(): void {
    for (const drop of this.drops.values()) {
      drop.dispose();
    }
    this.drops.clear();
    this.inventoryManager.setActiveDropCount(0);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearAllDrops();
    this.palette.dispose();
  }

  private findNearestDropEntity(
    playerX: number,
    playerZ: number,
  ): { readonly entity: LootDropEntity; readonly distance: number } | null {
    let best: LootDropEntity | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const drop of this.drops.values()) {
      if (drop.isDisposed()) {
        continue;
      }
      const dist = drop.getDistanceXZ(playerX, playerZ);
      if (dist > this.pickupRadius || dist >= bestDist) {
        continue;
      }
      const pos = drop.getPosition();
      if (!this.physics.hasLineOfSightXZ(playerX, playerZ, pos.x, pos.z)) {
        continue;
      }
      best = drop;
      bestDist = dist;
    }

    return best ? { entity: best, distance: bestDist } : null;
  }

  private removeDrop(dropId: string): void {
    const entity = this.drops.get(dropId);
    if (!entity) {
      return;
    }
    this.drops.delete(dropId);
    entity.dispose();
    this.inventoryManager.setActiveDropCount(this.drops.size);
  }
}
