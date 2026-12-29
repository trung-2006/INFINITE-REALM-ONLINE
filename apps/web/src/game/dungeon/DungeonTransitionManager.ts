import type { ThirdPersonCamera } from "../camera/ThirdPersonCamera";
import type { CharacterController } from "../character/CharacterController";
import type { PlayerCharacter } from "../character/PlayerCharacter";
import type { CombatManager } from "../combat/CombatManager";
import type { PlayerHealth } from "../combat/PlayerHealth";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { EquipmentVisualManager } from "../equipment/EquipmentVisualManager";
import type { LootDropManager } from "../inventory/LootDropManager";
import type { NPCManager } from "../npc/NPCManager";
import type { SkillManager } from "../skills/SkillManager";
import type { WorldManager } from "../world/WorldManager";
import type { DungeonDefinition } from "./types/Dungeon.types";
import type { DungeonInstanceRecord } from "./types/DungeonInstance.types";

export interface DungeonTransitionDeps {
  readonly worldManager: WorldManager;
  readonly npcManager: NPCManager;
  readonly enemyManager: EnemyManager;
  readonly lootDropManager: LootDropManager;
  readonly combatManager: CombatManager;
  readonly skillManager: SkillManager;
  readonly playerHealth: PlayerHealth;
  readonly character: PlayerCharacter;
  readonly controller: CharacterController;
  readonly camera: ThirdPersonCamera;
  readonly equipmentVisualManager: EquipmentVisualManager;
}

/**
 * Coordinates clean, leak-free transitions between Overworld (floor_01_aethelgard)
 * and Dungeon (dungeon_aethelgard_ruins), re-wiring shadow generators and restoring
 * overworld NPCs, enemies, and player position cleanly on exit.
 */
export class DungeonTransitionManager {
  private readonly deps: DungeonTransitionDeps;

  constructor(deps: DungeonTransitionDeps) {
    this.deps = deps;
  }

  public enterDungeonMap(definition: DungeonDefinition): void {
    // 1. Clear overworld transient entities & projectiles before swapping map
    this.deps.skillManager.clearTransientEffects();
    this.deps.lootDropManager.clearAllDrops();
    this.deps.npcManager.clearNPCs();
    this.deps.enemyManager.clearEnemies();
    this.deps.combatManager.clearTargetEnemy();

    // 2. Load dungeon map via WorldManager (disposes overworld meshes/materials/colliders cleanly)
    const runtime = this.deps.worldManager.loadMap(definition.mapId);

    // 3. Re-attach new ShadowGenerator to persistent player, equipment, NPC, and enemy managers
    this.deps.character.setShadowGenerator(runtime.shadowGenerator);
    this.deps.equipmentVisualManager.setShadowGenerator(runtime.shadowGenerator);
    this.deps.npcManager.setShadowGenerator(runtime.shadowGenerator);
    this.deps.enemyManager.setShadowGenerator(runtime.shadowGenerator);

    // 4. Teleport player to Dungeon Entrance Hall spawn & snap camera
    const sp = definition.playerSpawn;
    this.deps.controller.teleportTo(sp.x, sp.y, sp.z, sp.rotationY);
    this.deps.camera.snapToTarget(this.deps.character.getPosition());
  }

  public exitToOverworld(instance: DungeonInstanceRecord): void {
    // 1. Clear all dungeon enemies, projectiles & ground loot
    this.deps.skillManager.clearTransientEffects();
    this.deps.lootDropManager.clearAllDrops();
    this.deps.enemyManager.clearEnemies();
    this.deps.combatManager.clearTargetEnemy();

    // 2. If player died inside dungeon (FAILED), revive cleanly when returning to Overworld
    if (this.deps.playerHealth.isDead()) {
      this.deps.playerHealth.reviveFull();
      this.deps.controller.setDead(false);
    }

    // 3. Reload Overworld map via WorldManager (disposes dungeon map meshes/materials/colliders)
    const runtime = this.deps.worldManager.loadMap(instance.returnMapId);

    // 4. Re-wire ShadowGenerator and restore overworld NPCs & Forest Wolves
    this.deps.character.setShadowGenerator(runtime.shadowGenerator);
    this.deps.equipmentVisualManager.setShadowGenerator(runtime.shadowGenerator);
    this.deps.npcManager.setShadowGenerator(runtime.shadowGenerator);
    this.deps.enemyManager.setShadowGenerator(runtime.shadowGenerator);
    this.deps.npcManager.loadNPCsForMap(instance.returnMapId);
    this.deps.enemyManager.loadEnemiesForMap(instance.returnMapId);

    // 5. Return player safely in front of Dungeon Gate & snap camera
    const ret = instance.returnPosition;
    this.deps.controller.teleportTo(ret.x, ret.y, ret.z, ret.rotationY);
    this.deps.camera.snapToTarget(this.deps.character.getPosition());
  }
}
