import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import type { CombatManager } from "../combat/CombatManager";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { EnemyManager } from "../enemy/EnemyManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { BossAI } from "./BossAI";
import { BossPhaseManager } from "./BossPhaseManager";
import { BossSkillManager } from "./BossSkillManager";
import type {
  ActiveTelegraphZone,
  BossConfig,
  BossHUDState,
  BossPhaseConfig,
  BossPhaseNotificationState,
} from "./types/Boss.types";

export interface BossManagerCallbacks {
  readonly onBossSpawned?: (boss: EnemyEntity) => void;
  readonly onBossPhaseChanged?: (phase: BossPhaseConfig) => void;
  readonly onBossDefeated?: (boss: EnemyEntity) => void;
}

interface TransientRingVfx {
  readonly mesh: Mesh;
  readonly mat: StandardMaterial;
  elapsed: number;
  readonly duration: number;
}

/**
 * Orchestrates the Ancient Ruin Guardian Boss lifecycle:
 * - Spawns Boss as a real EnemyEntity in EnemyManager (native CombatManager & SkillManager hits!)
 * - Drives BossAI + BossPhaseManager + BossSkillManager
 * - Routes melee & telegraphed AoE damage through CombatManager.applyBossAttackOnPlayer()
 * - Spawns Phase transition burst VFX & post-Boss Exit Portal
 * - Cleans up 100% of Boss telegraphs, VFX, and portal meshes on exit/dispose
 */
export class BossManager {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private readonly enemyManager: EnemyManager;
  private readonly combatManager: CombatManager;
  private readonly callbacks: BossManagerCallbacks;

  private bossConfig: BossConfig | null = null;
  private bossEntity: EnemyEntity | null = null;
  private phaseManager: BossPhaseManager | null = null;
  private skillManager: BossSkillManager | null = null;
  private ai: BossAI | null = null;

  private phaseBurstVfx: TransientRingVfx[] = [];
  private exitPortalMeshes: Mesh[] = [];
  private exitPortalMats: StandardMaterial[] = [];
  private exitPortalActive = false;
  private exitPortalPosition: Vector3 | null = null;
  private bossDefeatedHandled = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    enemyManager: EnemyManager,
    combatManager: CombatManager,
    callbacks: BossManagerCallbacks = {},
  ) {
    this.scene = scene;
    this.physics = physics;
    this.enemyManager = enemyManager;
    this.combatManager = combatManager;
    this.callbacks = callbacks;
  }

  public spawnBoss(config: BossConfig): EnemyEntity | null {
    this.disposeRuntime();
    this.bossConfig = config;
    this.bossDefeatedHandled = false;

    const spawned = this.enemyManager.spawnAdditionalEnemies([config.enemyConfig]);
    const entity = spawned[0] ?? this.enemyManager.getEnemyById(config.id);
    if (!entity) {
      return null;
    }

    this.bossEntity = entity;
    this.phaseManager = new BossPhaseManager(config);
    this.skillManager = new BossSkillManager(this.scene, config);
    this.ai = new BossAI(config, this.phaseManager, this.skillManager);

    this.callbacks.onBossSpawned?.(entity);
    return entity;
  }

  public getBossEntity(): EnemyEntity | null {
    return this.bossEntity;
  }

  public getSkillManager(): BossSkillManager | null {
    return this.skillManager;
  }

  public getPhaseManager(): BossPhaseManager | null {
    return this.phaseManager;
  }

  public getActiveTelegraphs(): readonly ActiveTelegraphZone[] {
    return this.skillManager?.getActiveTelegraphZones() ?? [];
  }

  public isBossSpawned(): boolean {
    return this.bossEntity !== null;
  }

  public isBossDefeated(): boolean {
    return this.bossDefeatedHandled;
  }

  public isExitPortalActive(): boolean {
    return this.exitPortalActive;
  }

  public isNearExitPortal(playerPos: Vector3, radius: number): boolean {
    if (!this.exitPortalActive || !this.exitPortalPosition) {
      return false;
    }
    const dx = playerPos.x - this.exitPortalPosition.x;
    const dz = playerPos.z - this.exitPortalPosition.z;
    return dx * dx + dz * dz <= radius * radius;
  }

  public onEnemyKilled(enemy: EnemyEntity, exitPortalPos: { x: number; y: number; z: number }): boolean {
    if (!this.bossEntity || enemy.getId() !== this.bossEntity.getId() || this.bossDefeatedHandled) {
      return false;
    }
    this.bossDefeatedHandled = true;
    this.skillManager?.clearTelegraphs();
    this.spawnPhaseRingVfx(enemy.getPosition(), [0.3, 0.92, 1.0]);
    this.spawnExitPortal(exitPortalPos);
    this.callbacks.onBossDefeated?.(enemy);
    return true;
  }

  public update(
    dt: number,
    elapsedSeconds: number,
    playerPos: Vector3,
    isPlayerAlive: boolean,
  ): boolean {
    let stateChanged = false;

    // Update transient phase burst VFX
    for (let i = this.phaseBurstVfx.length - 1; i >= 0; i--) {
      const fx = this.phaseBurstVfx[i];
      if (!fx) {
        continue;
      }
      fx.elapsed += dt;
      const t = Math.min(1, fx.elapsed / fx.duration);
      const scale = 1 + t * 6.5;
      fx.mesh.scaling.set(scale, 1, scale);
      fx.mat.alpha = Math.max(0, 0.85 * (1 - t));
      if (fx.elapsed >= fx.duration) {
        fx.mesh.dispose();
        fx.mat.dispose();
        this.phaseBurstVfx.splice(i, 1);
      }
    }

    // Animate Exit Portal once Boss is defeated
    const outerPortal = this.exitPortalMeshes[0];
    const innerPortal = this.exitPortalMeshes[1];
    if (this.exitPortalActive && outerPortal && innerPortal) {
      outerPortal.rotation.z = elapsedSeconds * 1.4;
      innerPortal.rotation.z = -elapsedSeconds * 2.1;
    }

    if (!this.bossEntity || !this.ai || !this.bossConfig) {
      return stateChanged;
    }

    const outcome = this.ai.update(
      dt,
      elapsedSeconds,
      this.bossEntity,
      playerPos,
      isPlayerAlive,
      this.physics,
    );

    if (outcome.enteredPhase) {
      stateChanged = true;
      const rgb: readonly [number, number, number] =
        outcome.enteredPhase.phase === 2 ? [1.0, 0.6, 0.14] : [1.0, 0.18, 0.42];
      this.spawnPhaseRingVfx(this.bossEntity.getPosition(), rgb);
      this.combatManager.pushSystemEvent(
        `⚡ ${this.bossConfig.name} chuyển sang ${outcome.enteredPhase.title}!`,
      );
      this.callbacks.onBossPhaseChanged?.(outcome.enteredPhase);
    }

    if (outcome.didMeleeStrike && outcome.meleeDamage > 0) {
      const dealt = this.combatManager.applyBossAttackOnPlayer(
        this.bossConfig.id,
        this.bossConfig.name,
        outcome.meleeDamage,
        playerPos,
      );
      if (dealt > 0) {
        stateChanged = true;
      }
    }

    if (outcome.skillExecution) {
      stateChanged = true;
      if (outcome.skillExecution.playerHit) {
        this.combatManager.applyBossAttackOnPlayer(
          this.bossConfig.id,
          this.bossConfig.name,
          outcome.skillExecution.damage,
          playerPos,
          outcome.skillExecution.skillName,
        );
      } else {
        this.combatManager.pushSystemEvent(
          `Bạn đã né thành công kỹ năng ${outcome.skillExecution.skillName}!`,
        );
      }
    }

    return stateChanged;
  }

  public getBossHUDState(): BossHUDState | null {
    if (!this.bossConfig || !this.bossEntity || !this.phaseManager || !this.ai) {
      return null;
    }
    const phaseCfg = this.phaseManager.getCurrentPhaseConfig();
    const currentHp = this.bossEntity.health.getCurrentHp();
    const maxHp = this.bossEntity.health.maxHp;
    return {
      id: this.bossConfig.id,
      name: this.bossConfig.name,
      title: this.bossConfig.title,
      level: this.bossConfig.level,
      currentHp,
      maxHp,
      hpRatio: currentHp / Math.max(1, maxHp),
      phase: phaseCfg.phase,
      phaseTitle: phaseCfg.title,
      phaseAccentColor: phaseCfg.accentColor,
      fsmState: this.ai.getState(),
      isDead: this.bossEntity.isDead(),
      activeSkillCast: this.skillManager?.getActiveCastHUD() ?? null,
    };
  }

  public getPhaseNotification(): BossPhaseNotificationState | null {
    return this.phaseManager?.getActiveNotification() ?? null;
  }

  public disposeRuntime(): void {
    this.skillManager?.dispose();
    this.skillManager = null;
    this.phaseManager = null;
    this.ai = null;
    this.bossEntity = null;
    this.bossConfig = null;
    this.bossDefeatedHandled = false;

    for (const fx of this.phaseBurstVfx) {
      fx.mesh.dispose();
      fx.mat.dispose();
    }
    this.phaseBurstVfx = [];

    for (const mesh of this.exitPortalMeshes) {
      mesh.dispose();
    }
    this.exitPortalMeshes = [];
    for (const mat of this.exitPortalMats) {
      mat.dispose();
    }
    this.exitPortalMats = [];
    this.exitPortalActive = false;
    this.exitPortalPosition = null;
  }

  private spawnPhaseRingVfx(origin: Vector3, rgb: readonly [number, number, number]): void {
    const mat = new StandardMaterial(`bossPhaseRingMat_${Date.now()}`, this.scene);
    mat.diffuseColor = new Color3(rgb[0], rgb[1], rgb[2]);
    mat.emissiveColor = new Color3(rgb[0], rgb[1], rgb[2]);
    mat.alpha = 0.85;

    const ring = MeshBuilder.CreateTorus(
      `bossPhaseRing_${Date.now()}`,
      { diameter: 2.4, thickness: 0.28, tessellation: 24 },
      this.scene,
    );
    ring.position = new Vector3(origin.x, 0.35, origin.z);
    ring.material = mat;
    ring.isPickable = false;

    this.phaseBurstVfx.push({
      mesh: ring,
      mat,
      elapsed: 0,
      duration: 0.7,
    });
  }

  private spawnExitPortal(pos: { x: number; y: number; z: number }): void {
    if (this.exitPortalActive) {
      return;
    }
    this.exitPortalActive = true;
    this.exitPortalPosition = new Vector3(pos.x, pos.y, pos.z);

    const outerMat = new StandardMaterial("dngExitPortalOuterMat", this.scene);
    outerMat.diffuseColor = new Color3(0.28, 0.9, 1.0);
    outerMat.emissiveColor = new Color3(0.16, 0.76, 0.98);
    outerMat.alpha = 0.9;

    const coreMat = new StandardMaterial("dngExitPortalCoreMat", this.scene);
    coreMat.diffuseColor = new Color3(0.68, 0.96, 1.0);
    coreMat.emissiveColor = new Color3(0.42, 0.85, 1.0);
    coreMat.alpha = 0.48;
    coreMat.backFaceCulling = false;

    this.exitPortalMats.push(outerMat, coreMat);

    const outerRing = MeshBuilder.CreateTorus(
      "dngExitPortalOuterRing",
      { diameter: 3.4, thickness: 0.24, tessellation: 28 },
      this.scene,
    );
    outerRing.position = new Vector3(pos.x, 2.2, pos.z);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.material = outerMat;
    outerRing.isPickable = false;

    const innerRing = MeshBuilder.CreateTorus(
      "dngExitPortalInnerRing",
      { diameter: 2.3, thickness: 0.14, tessellation: 24 },
      this.scene,
    );
    innerRing.position = new Vector3(pos.x, 2.2, pos.z);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.material = outerMat;
    innerRing.isPickable = false;

    const portalCore = MeshBuilder.CreateCylinder(
      "dngExitPortalCore",
      { height: 0.08, diameter: 2.8, tessellation: 24 },
      this.scene,
    );
    portalCore.position = new Vector3(pos.x, 2.2, pos.z);
    portalCore.rotation.x = Math.PI / 2;
    portalCore.material = coreMat;
    portalCore.isPickable = false;

    this.exitPortalMeshes.push(outerRing, innerRing, portalCore);
  }
}
