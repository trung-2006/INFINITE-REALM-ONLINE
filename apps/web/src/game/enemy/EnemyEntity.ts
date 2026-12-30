import { AbstractMesh, Scene, ShadowGenerator, TransformNode, Vector3 } from "@babylonjs/core";
import type { RemoteCharacterLODTier, RemoteLODPolicy } from "../network/RemoteCharacterLOD";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { EnemyAIController } from "./EnemyAIController";
import { EnemyHealth, EnemyHealthBar } from "./EnemyHealth";
import { createEnemyModel, type EnemyMaterialPalette } from "./models/EnemyModelFactory";
import type { EnemyAIState, EnemyConfig, EnemyTargetSnapshot, IEnemyModel } from "./types/Enemy.types";

/**
 * Runtime entity representing a single Enemy in the 3D world.
 * Combines swappable 3D model, EnemyHealth + 3D HealthBar, and 7-state EnemyAIController.
 */
export class EnemyEntity {
  public readonly config: EnemyConfig;
  public readonly rootNode: TransformNode;
  public readonly health: EnemyHealth;
  public readonly ai: EnemyAIController;
  private model: IEnemyModel;
  private readonly healthBar: EnemyHealthBar;
  private shadowGenerator?: ShadowGenerator;
  private readonly selfManageShadows: boolean;
  private hitFlashTimer = 0;
  private deathFadeTimer = 0;
  private rewardGranted = false;
  private lootClaimed = false;
  private deathCycleCount = 0;
  private externalAIState: EnemyAIState = "IDLE";
  private currentPhase: 1 | 2 | 3 = 1;
  private loadedAssetId: string | null = null;
  private lodTier: RemoteCharacterLODTier = "NEAR";
  private disposed = false;

  constructor(
    scene: Scene,
    config: EnemyConfig,
    palette: EnemyMaterialPalette,
    shadowGenerator?: ShadowGenerator,
    selfManageShadows = true,
  ) {
    this.config = config;
    this.shadowGenerator = shadowGenerator;
    this.selfManageShadows = selfManageShadows;

    this.rootNode = new TransformNode(`enemyRoot_${config.id}`, scene);
    this.rootNode.position = new Vector3(
      config.spawnPosition.x,
      config.spawnPosition.y,
      config.spawnPosition.z,
    );

    this.health = new EnemyHealth(config.maxHp);
    this.ai = new EnemyAIController(config);
    this.model = createEnemyModel(scene, config, this.rootNode, palette);
    this.healthBar = new EnemyHealthBar(
      scene,
      config.id,
      config.name,
      config.visual.healthBarHeight,
      this.rootNode,
    );
    if (this.selfManageShadows) {
      this.registerShadowCasters();
    }
  }

  public getModelType(): "procedural" | "gltf" {
    return this.model.modelType;
  }

  public getLoadedAssetId(): string | null {
    return this.loadedAssetId;
  }

  public getLodTier(): RemoteCharacterLODTier {
    return this.lodTier;
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    if (this.disposed) return [];
    return this.model.getShadowCasterMeshes();
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    if (this.disposed || this.shadowGenerator === shadowGenerator) return;
    this.unregisterShadowCasters();
    this.shadowGenerator = shadowGenerator;
    if (this.selfManageShadows) {
      this.registerShadowCasters();
    }
  }

  /**
   * Swaps the 3D visual model at runtime (procedural fallback -> production GLB).
   * Always removes stale shadow casters before disposing the previous model.
   */
  public attachModel(nextModel: IEnemyModel, assetId?: string): void {
    if (this.disposed) {
      nextModel.dispose();
      return;
    }
    const currentYaw = this.model.visualRoot.rotation.y;
    const hideCorpse = this.isDead() && this.deathFadeTimer >= (this.config.isBoss ? 2.2 : 1.4);
    this.unregisterShadowCasters();
    this.model.dispose();
    this.model = nextModel;
    this.loadedAssetId = assetId ?? null;
    this.model.visualRoot.parent = this.rootNode;
    this.model.visualRoot.rotation.y = currentYaw;
    if (this.config.isBoss) {
      this.model.setPhaseTint?.(this.currentPhase);
    }
    if (this.hitFlashTimer > 0) {
      this.model.setHitFlash(true);
    }
    if (hideCorpse) {
      this.model.setVisible(false);
    }
    if (this.selfManageShadows) {
      this.registerShadowCasters();
    }
  }

  public applyLodPolicy(policy: RemoteLODPolicy): void {
    if (this.disposed) return;
    // Boss encounters ALWAYS stay full-quality for telegraph readability
    if (this.config.isBoss) {
      this.lodTier = "NEAR";
      this.model.setLodVisible?.(true);
      this.model.setLodAnimationConfig?.(false, 0);
      return;
    }
    this.lodTier = policy.tier;
    this.model.setLodVisible?.(policy.visible);
    this.model.setLodAnimationConfig?.(policy.animPaused, policy.animStepIntervalSec);
  }

  public triggerActionAnimation(action: "HEAVY_ATTACK" | "SKILL" | "PHASE_2" | "PHASE_3"): void {
    if (!this.disposed) {
      this.model.triggerActionAnimation?.(action);
    }
  }

  public getId(): string {
    return this.config.id;
  }

  public getPosition(): Vector3 {
    return this.rootNode.position;
  }

  public getRotationY(): number {
    return this.model.visualRoot.rotation.y;
  }

  public setRotationY(yaw: number): void {
    this.model.visualRoot.rotation.y = yaw;
  }

  public isDead(): boolean {
    return this.health.isDead();
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getAIState(): EnemyAIState {
    return this.config.useExternalAI ? this.externalAIState : this.ai.getState();
  }

  public setExternalAIState(state: EnemyAIState): void {
    this.externalAIState = state;
  }

  public setExternalAnimation(
    state: EnemyAIState,
    dt: number,
    elapsedSeconds: number,
    moveSpeed: number,
    stateTimer: number,
  ): void {
    if (this.disposed) {
      return;
    }
    this.externalAIState = state;
    this.model.updateAnimation(state, dt, elapsedSeconds, moveSpeed, stateTimer);
  }

  public setPhaseTint(phase: 1 | 2 | 3): void {
    this.currentPhase = phase;
    if (!this.disposed) {
      this.model.setPhaseTint?.(phase);
    }
  }

  public getDistanceXZ(x: number, z: number): number {
    return Math.hypot(this.rootNode.position.x - x, this.rootNode.position.z - z);
  }

  /**
   * Applies validated combat damage to this enemy.
   * Returns actual damage dealt and whether this hit killed the enemy.
   */
  public receiveDamage(amount: number): { readonly applied: number; readonly killed: boolean } {
    if (this.disposed || this.health.isDead()) {
      return { applied: 0, killed: false };
    }

    const applied = this.health.takeDamage(amount);
    if (applied <= 0) {
      return { applied: 0, killed: false };
    }

    const killed = this.health.isDead();
    this.hitFlashTimer = 0.16;
    this.model.setHitFlash(true);
    this.ai.notifyDamaged(killed);

    if (killed) {
      this.deathCycleCount += 1;
      this.deathFadeTimer = 0;
    }

    return { applied, killed };
  }

  public getDeathCycleCount(): number {
    return this.deathCycleCount;
  }

  /**
   * Claims the EXP reward for this death exactly once.
   * Prevents double-granting EXP for the same death; reset cleanly on respawn().
   */
  public claimKillReward(): number {
    if (this.disposed || !this.health.isDead() || this.rewardGranted) {
      return 0;
    }
    this.rewardGranted = true;
    return Math.max(0, this.config.expReward);
  }

  /**
   * Guards loot generation so loot is rolled at most once per death cycle.
   * Reset cleanly on respawn() without coupling loot table config into EnemyEntity.
   */
  public claimLootOnce(): boolean {
    if (this.disposed || !this.health.isDead() || this.lootClaimed) {
      return false;
    }
    this.lootClaimed = true;
    return true;
  }

  /**
   * Restores enemy to spawn position with full HP and active IDLE AI.
   */
  public respawn(): void {
    if (this.disposed) {
      return;
    }
    this.health.reset();
    this.rewardGranted = false;
    this.lootClaimed = false;
    this.rootNode.position.set(
      this.config.spawnPosition.x,
      this.config.spawnPosition.y,
      this.config.spawnPosition.z,
    );
    this.setRotationY(this.config.rotationY);
    this.ai.resetToSpawn();
    this.hitFlashTimer = 0;
    this.deathFadeTimer = 0;
    this.model.setHitFlash(false);
    this.model.setVisible(true);
  }

  public update(
    dt: number,
    elapsedSeconds: number,
    playerPos: Vector3,
    isPlayerAlive: boolean,
    physics: GroundPhysics,
    onAttackStrike: (enemy: EnemyEntity) => void,
  ): void {
    if (this.disposed) {
      return;
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) {
        this.model.setHitFlash(false);
      }
    }

    if (this.config.useExternalAI) {
      // External controller (e.g. BossAI) drives movement, state, attacks & animation
      if (this.isDead()) {
        this.externalAIState = "DEAD";
        this.model.updateAnimation("DEAD", dt, elapsedSeconds, 0, this.deathFadeTimer);
        this.deathFadeTimer += dt;
        if (this.deathFadeTimer >= 2.2) {
          this.model.setVisible(false);
        }
      }
      // Hide floating 3D bar for Boss (Boss uses dedicated top-center BossHPBar)
      this.healthBar.update(this.health.getCurrentHp(), this.health.maxHp, false);
      return;
    }

    const aiResult = this.ai.update(
      dt,
      this.rootNode.position,
      this.getRotationY(),
      (yaw) => this.setRotationY(yaw),
      playerPos,
      isPlayerAlive,
      physics,
      () => {
        // Restore HP on clean leash return to home spawn
        this.health.reset();
      },
    );

    if (aiResult.didAttackStrike && !this.isDead()) {
      onAttackStrike(this);
    }

    this.model.updateAnimation(
      aiResult.state,
      dt,
      elapsedSeconds,
      aiResult.moveSpeed,
      aiResult.stateTimer,
    );

    // After death animation (~1.4s), hide corpse cleanly until EnemySpawner triggers respawn
    if (aiResult.state === "DEAD") {
      this.deathFadeTimer += dt;
      if (this.deathFadeTimer >= 1.4) {
        this.model.setVisible(false);
      }
    }

    // Update 3D billboard health bar: hide if DEAD, far (> 20m), or behind a solid wall
    const dist = this.getDistanceXZ(playerPos.x, playerPos.z);
    const hasLOS =
      dist <= 20 &&
      physics.hasLineOfSightXZ(
        playerPos.x,
        playerPos.z,
        this.rootNode.position.x,
        this.rootNode.position.z,
      );
    const showBar = !this.isDead() && dist <= 20 && hasLOS;
    this.healthBar.update(this.health.getCurrentHp(), this.health.maxHp, showBar);
  }

  public toTargetSnapshot(playerPos: Vector3): EnemyTargetSnapshot {
    return {
      id: this.config.id,
      name: this.config.name,
      type: this.config.type,
      currentHp: this.health.getCurrentHp(),
      maxHp: this.health.maxHp,
      aiState: this.getAIState(),
      distance: this.getDistanceXZ(playerPos.x, playerPos.z),
      position: {
        x: this.rootNode.position.x,
        y: this.rootNode.position.y,
        z: this.rootNode.position.z,
      },
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.unregisterShadowCasters();
    this.healthBar.dispose();
    this.model.dispose();
    this.rootNode.dispose();
  }

  private registerShadowCasters(): void {
    if (!this.shadowGenerator) {
      return;
    }
    for (const mesh of this.model.getShadowCasterMeshes()) {
      this.shadowGenerator.addShadowCaster(mesh);
    }
  }

  private unregisterShadowCasters(): void {
    if (!this.shadowGenerator) {
      return;
    }
    for (const mesh of this.model.getShadowCasterMeshes()) {
      this.shadowGenerator.removeShadowCaster(mesh);
    }
  }
}
