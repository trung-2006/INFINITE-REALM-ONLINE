import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type {
  DungeonDefinition,
  DungeonGateConfig,
  DungeonWaveHUDState,
} from "./types/Dungeon.types";

interface DynamicGateHandle {
  readonly config: DungeonGateConfig;
  readonly barrierMesh: Mesh;
  readonly material: StandardMaterial;
  readonly colliderId: string;
  unlocked: boolean;
}

export interface DungeonSpawnCallbacks {
  readonly onWaveStarted?: (waveNumber: number, title: string, count: number) => void;
  readonly onWaveCleared?: (waveNumber: number, title: string) => void;
  readonly onGateUnlocked?: (gateId: string, gateName: string) => void;
  readonly onAllWavesCleared?: () => void;
}

/**
 * Manages wave-based enemy spawning, living-enemy tracking per wave,
 * and dynamic arcane gate barriers + GroundPhysics box colliders inside a DungeonInstance.
 */
export class DungeonSpawnManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private readonly enemyManager: EnemyManager;
  private readonly callbacks: DungeonSpawnCallbacks;

  private definition: DungeonDefinition | null = null;
  private activeWaveIndex = -1;
  private clearedWaveNumbers = new Set<number>();
  private currentWaveEnemyIds = new Set<string>();
  private currentWaveTotal = 0;
  private allWavesCleared = false;
  private readonly gates = new Map<string, DynamicGateHandle>();

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    enemyManager: EnemyManager,
    callbacks: DungeonSpawnCallbacks = {},
  ) {
    this.scene = scene;
    this.physics = physics;
    this.enemyManager = enemyManager;
    this.callbacks = callbacks;
  }

  public initializeForDungeon(definition: DungeonDefinition): void {
    this.disposeRuntime();
    this.definition = definition;
    this.activeWaveIndex = -1;
    this.clearedWaveNumbers.clear();
    this.currentWaveEnemyIds.clear();
    this.currentWaveTotal = 0;
    this.allWavesCleared = false;

    // Build all locked arcane gates + solid GroundPhysics colliders
    for (const gateCfg of definition.gates) {
      const mat = new StandardMaterial(`dngGateMat_${gateCfg.id}`, this.scene);
      mat.diffuseColor = new Color3(
        gateCfg.accentRgb[0],
        gateCfg.accentRgb[1],
        gateCfg.accentRgb[2],
      );
      mat.emissiveColor = new Color3(
        gateCfg.accentRgb[0] * 0.72,
        gateCfg.accentRgb[1] * 0.72,
        gateCfg.accentRgb[2] * 0.72,
      );
      mat.alpha = 0.42;
      mat.backFaceCulling = false;

      const barrierMesh = MeshBuilder.CreateBox(
        `dngGateBarrier_${gateCfg.id}`,
        { width: gateCfg.halfWidth * 2, height: gateCfg.height, depth: 0.45 },
        this.scene,
      );
      barrierMesh.position = new Vector3(0, gateCfg.height * 0.5, gateCfg.z);
      barrierMesh.material = mat;
      barrierMesh.isPickable = false;

      const colliderId = `col_${gateCfg.id}`;
      this.physics.addBoxCollider({
        id: colliderId,
        minX: -gateCfg.halfWidth,
        maxX: gateCfg.halfWidth,
        minZ: gateCfg.z - 0.55,
        maxZ: gateCfg.z + 0.55,
        maxY: gateCfg.height,
      });

      this.gates.set(gateCfg.id, {
        config: gateCfg,
        barrierMesh,
        material: mat,
        colliderId,
        unlocked: false,
      });
    }

    // Spawn Wave 1 immediately in Area 2 (Ruined Corridor) so enemies are visible ahead
    this.spawnWaveByIndex(0);
  }

  public update(elapsedSeconds: number, playerZ: number): void {
    if (!this.definition) {
      return;
    }

    // Pulse locked barrier visuals gently
    for (const gate of this.gates.values()) {
      if (!gate.unlocked) {
        gate.material.alpha = 0.36 + Math.sin(elapsedSeconds * 3.2) * 0.08;
      }
    }

    // Check if next wave is ready to trigger when player advances into Area 3 (Sanctuary)
    if (!this.allWavesCleared && this.currentWaveEnemyIds.size === 0) {
      const nextIndex = this.activeWaveIndex + 1;
      const nextWave = this.definition.waves[nextIndex];
      if (nextWave && playerZ >= nextWave.triggerMinZ) {
        this.spawnWaveByIndex(nextIndex);
      }
    }
  }

  public onEnemyKilled(enemy: EnemyEntity): boolean {
    if (!this.definition || !this.currentWaveEnemyIds.has(enemy.getId())) {
      return false;
    }

    this.currentWaveEnemyIds.delete(enemy.getId());
    if (this.currentWaveEnemyIds.size > 0) {
      return true;
    }

    // Current wave cleared!
    const clearedWave = this.definition.waves[this.activeWaveIndex];
    if (!clearedWave) {
      return true;
    }
    this.clearedWaveNumbers.add(clearedWave.waveNumber);
    this.callbacks.onWaveCleared?.(clearedWave.waveNumber, clearedWave.title);

    if (clearedWave.unlocksGateId) {
      this.unlockGate(clearedWave.unlocksGateId);
    }

    // If next wave is in the same area (e.g. Wave 2 right after Wave 1 in Corridor), spawn it immediately!
    const nextWave = this.definition.waves[this.activeWaveIndex + 1];
    if (nextWave) {
      if (nextWave.areaZoneId === clearedWave.areaZoneId) {
        this.spawnWaveByIndex(this.activeWaveIndex + 1);
      }
    } else {
      this.allWavesCleared = true;
      this.callbacks.onAllWavesCleared?.();
    }
    return true;
  }

  /**
   * Forces spawning the next pending wave if player is already past triggerMinZ or for direct testing.
   */
  public tryTriggerPendingWave(playerZ: number): boolean {
    if (!this.definition || this.allWavesCleared || this.currentWaveEnemyIds.size > 0) {
      return false;
    }
    const nextIndex = this.activeWaveIndex + 1;
    const nextWave = this.definition.waves[nextIndex];
    if (!nextWave || playerZ < nextWave.triggerMinZ) {
      return false;
    }
    return this.spawnWaveByIndex(nextIndex);
  }

  public isGateUnlocked(gateId: string): boolean {
    const gate = this.gates.get(gateId);
    return gate ? gate.unlocked : true;
  }

  public isWaveCleared(waveNumber: number): boolean {
    return this.clearedWaveNumbers.has(waveNumber);
  }

  public areAllWavesCleared(): boolean {
    return this.allWavesCleared;
  }

  public getCurrentWaveEnemyIds(): readonly string[] {
    return Array.from(this.currentWaveEnemyIds);
  }

  public getWaveHUDState(): DungeonWaveHUDState {
    const totalWaves = this.definition?.waves.length ?? 0;
    const activeWave =
      this.definition && this.activeWaveIndex >= 0
        ? this.definition.waves[this.activeWaveIndex]
        : null;
    const unlockedGateIds: string[] = [];
    for (const [id, gate] of this.gates.entries()) {
      if (gate.unlocked) {
        unlockedGateIds.push(id);
      }
    }

    return {
      currentWave: activeWave ? activeWave.waveNumber : 0,
      totalWaves,
      waveTitle: this.allWavesCleared
        ? "Tất cả các đợt quái đã bị tiêu diệt"
        : (activeWave?.title ?? "Đang tiến vào Hành Lang Cổ"),
      enemiesRemaining: this.currentWaveEnemyIds.size,
      enemiesTotal: this.currentWaveTotal,
      allWavesCleared: this.allWavesCleared,
      unlockedGateIds,
    };
  }

  public disposeRuntime(): void {
    for (const gate of this.gates.values()) {
      if (!gate.unlocked) {
        this.physics.removeBoxCollider(gate.colliderId);
        gate.barrierMesh.dispose();
        gate.material.dispose();
      }
    }
    this.gates.clear();
    this.definition = null;
    this.activeWaveIndex = -1;
    this.clearedWaveNumbers.clear();
    this.currentWaveEnemyIds.clear();
    this.currentWaveTotal = 0;
    this.allWavesCleared = false;
  }

  private spawnWaveByIndex(index: number): boolean {
    if (!this.definition) {
      return false;
    }
    const wave = this.definition.waves[index];
    if (!wave || this.clearedWaveNumbers.has(wave.waveNumber)) {
      return false;
    }
    this.activeWaveIndex = index;
    const spawned = this.enemyManager.spawnAdditionalEnemies(wave.enemies);
    this.currentWaveEnemyIds.clear();
    for (const entity of spawned) {
      this.currentWaveEnemyIds.add(entity.getId());
    }
    this.currentWaveTotal = spawned.length;
    this.callbacks.onWaveStarted?.(wave.waveNumber, wave.title, spawned.length);
    return spawned.length > 0;
  }

  private unlockGate(gateId: string): void {
    const gate = this.gates.get(gateId);
    if (!gate || gate.unlocked) {
      return;
    }
    gate.unlocked = true;
    this.physics.removeBoxCollider(gate.colliderId);
    gate.barrierMesh.dispose();
    gate.material.dispose();
    this.callbacks.onGateUnlocked?.(gate.config.id, gate.config.name);
  }
}
