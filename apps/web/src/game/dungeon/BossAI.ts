import type { Vector3 } from "@babylonjs/core";
import type { EnemyAIState } from "../enemy/types/Enemy.types";
import type { EnemyEntity } from "../enemy/EnemyEntity";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { BossPhaseManager } from "./BossPhaseManager";
import type { BossSkillExecutionHit, BossSkillManager } from "./BossSkillManager";
import type { BossConfig, BossFSMState, BossPhaseConfig } from "./types/Boss.types";

export interface BossAITickOutcome {
  readonly fsmState: BossFSMState;
  readonly didMeleeStrike: boolean;
  readonly meleeDamage: number;
  readonly skillExecution: BossSkillExecutionHit | null;
  readonly enteredPhase: BossPhaseConfig | null;
}

/**
 * 8-State Finite State Machine for Ancient Ruin Guardian Boss:
 * INTRO -> IDLE -> CHASE -> MELEE_ATTACK / TELEGRAPHING -> SKILL_EXECUTE -> PHASE_TRANSITION -> DEAD.
 *
 * Guarantees:
 * - Stops immediately upon Boss death (clears active telegraphs)
 * - Stops attacking if player is DEAD
 * - Respects melee cooldown, skill cooldowns, arena boundaries, and GroundPhysics collisions
 */
export class BossAI {
  private readonly config: BossConfig;
  private readonly phaseManager: BossPhaseManager;
  private readonly skillManager: BossSkillManager;

  private state: BossFSMState = "INTRO";
  private stateTimer = 0;
  private meleeCooldown = 1.0;
  private meleeStrikeFired = false;

  constructor(
    config: BossConfig,
    phaseManager: BossPhaseManager,
    skillManager: BossSkillManager,
  ) {
    this.config = config;
    this.phaseManager = phaseManager;
    this.skillManager = skillManager;
  }

  public reset(): void {
    this.state = "INTRO";
    this.stateTimer = 0;
    this.meleeCooldown = 1.0;
    this.meleeStrikeFired = false;
  }

  public getState(): BossFSMState {
    return this.state;
  }

  public update(
    dt: number,
    elapsedSeconds: number,
    bossEntity: EnemyEntity,
    playerPos: Vector3,
    isPlayerAlive: boolean,
    physics: GroundPhysics,
  ): BossAITickOutcome {
    if (bossEntity.isDisposed() || bossEntity.isDead()) {
      if (this.state !== "DEAD") {
        this.state = "DEAD";
        this.stateTimer = 0;
        this.skillManager.clearTelegraphs();
      }
      this.skillManager.tickCooldownsAndVfx(dt);
      return {
        fsmState: "DEAD",
        didMeleeStrike: false,
        meleeDamage: 0,
        skillExecution: null,
        enteredPhase: null,
      };
    }

    this.stateTimer += dt;
    if (this.meleeCooldown > 0) {
      this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    }
    this.skillManager.tickCooldownsAndVfx(dt);

    // 1. Evaluate Phase Transition whenever alive (even mid-chase or idle)
    const hpRatio = bossEntity.health.getCurrentHp() / Math.max(1, bossEntity.health.maxHp);
    const enteredPhase = this.phaseManager.evaluateHealthRatio(hpRatio);
    if (enteredPhase) {
      bossEntity.setPhaseTint(enteredPhase.phase);
      this.skillManager.clearTelegraphs();
      this.state = "PHASE_TRANSITION";
      this.stateTimer = 0;
      bossEntity.setExternalAnimation("HURT", dt, elapsedSeconds, 0, this.stateTimer);
      return {
        fsmState: this.state,
        didMeleeStrike: false,
        meleeDamage: 0,
        skillExecution: null,
        enteredPhase,
      };
    }

    const phaseCfg = this.phaseManager.getCurrentPhaseConfig();
    const bossPos = bossEntity.getPosition();
    const dx = playerPos.x - bossPos.x;
    const dz = playerPos.z - bossPos.z;
    const dist = Math.hypot(dx, dz);

    // 2. If player died, disengage cleanly to IDLE and clear any pending telegraphs
    if (!isPlayerAlive) {
      this.skillManager.clearTelegraphs();
      this.state = "IDLE";
      this.stateTimer = 0;
      bossEntity.setExternalAnimation("IDLE", dt, elapsedSeconds, 0, 0);
      return {
        fsmState: this.state,
        didMeleeStrike: false,
        meleeDamage: 0,
        skillExecution: null,
        enteredPhase: null,
      };
    }

    // Helper: face player smoothly
    const facePlayer = (): void => {
      if (dist > 1e-4) {
        bossEntity.setRotationY(Math.atan2(dx, dz));
      }
    };

    let didMeleeStrike = false;
    let meleeDamage = 0;
    let skillExecution: BossSkillExecutionHit | null = null;
    let animState: EnemyAIState = "IDLE";
    let moveSpeed = 0;

    switch (this.state) {
      case "INTRO": {
        facePlayer();
        animState = "IDLE";
        if (this.stateTimer >= this.config.introDurationSeconds) {
          this.state = "IDLE";
          this.stateTimer = 0;
        }
        break;
      }

      case "PHASE_TRANSITION": {
        facePlayer();
        animState = "HURT";
        if (this.stateTimer >= this.config.phaseTransitionDurationSeconds) {
          this.state = "CHASE";
          this.stateTimer = 0;
        }
        break;
      }

      case "IDLE": {
        facePlayer();
        animState = "IDLE";
        if (dist <= this.config.aggroRange && playerPos.z >= this.config.arenaBounds.minZ - 3) {
          this.state = "CHASE";
          this.stateTimer = 0;
        }
        break;
      }

      case "CHASE": {
        facePlayer();

        // Check if a Phase 2/3 telegraphed skill is ready
        const readySkill = this.skillManager.selectReadySkill(phaseCfg, dist);
        if (readySkill) {
          this.skillManager.beginTelegraph(readySkill, bossPos, playerPos);
          this.state = "TELEGRAPHING";
          this.stateTimer = 0;
          animState = "IDLE";
          break;
        }

        // Check melee range
        if (dist <= this.config.meleeRange) {
          if (this.meleeCooldown <= 0) {
            this.state = "MELEE_ATTACK";
            this.stateTimer = 0;
            this.meleeStrikeFired = false;
            animState = "ATTACK";
            if (phaseCfg.phase >= 2) {
              bossEntity.triggerActionAnimation("HEAVY_ATTACK");
            }
          } else {
            animState = "IDLE";
          }
          break;
        }

        // Move toward player clamped inside Boss Arena bounds & GroundPhysics
        if (dist > 1e-4) {
          const step = Math.min(phaseCfg.moveSpeed * dt, Math.max(0, dist - this.config.meleeRange * 0.85));
          bossPos.x += (dx / dist) * step;
          bossPos.z += (dz / dist) * step;
          this.clampToArena(bossPos);
          physics.resolveHorizontalCollisions(bossPos, this.config.enemyConfig.colliderRadius);
          moveSpeed = phaseCfg.moveSpeed;
          animState = "CHASE";
        }
        break;
      }

      case "MELEE_ATTACK": {
        facePlayer();
        animState = "ATTACK";
        if (!this.meleeStrikeFired && this.stateTimer >= 0.24) {
          this.meleeStrikeFired = true;
          this.meleeCooldown = phaseCfg.meleeCooldownSeconds;
          if (dist <= this.config.meleeRange * 1.35) {
            didMeleeStrike = true;
            meleeDamage = phaseCfg.meleeDamage;
          }
        }
        if (this.stateTimer >= 0.58) {
          this.state = "CHASE";
          this.stateTimer = 0;
        }
        break;
      }

      case "TELEGRAPHING": {
        facePlayer();
        animState = "IDLE";
        const readyToDetonate = this.skillManager.updateTelegraph(dt);
        if (readyToDetonate) {
          skillExecution = this.skillManager.executeActiveTelegraph(playerPos);
          this.state = "SKILL_EXECUTE";
          this.stateTimer = 0;
          animState = "ATTACK";
          bossEntity.triggerActionAnimation("SKILL");
        }
        break;
      }

      case "SKILL_EXECUTE": {
        animState = "ATTACK";
        if (this.stateTimer >= 0.45) {
          this.state = "CHASE";
          this.stateTimer = 0;
        }
        break;
      }

      case "DEAD": {
        animState = "DEAD";
        break;
      }
    }

    bossEntity.setExternalAnimation(animState, dt, elapsedSeconds, moveSpeed, this.stateTimer);

    return {
      fsmState: this.state,
      didMeleeStrike,
      meleeDamage,
      skillExecution,
      enteredPhase: null,
    };
  }

  private clampToArena(pos: Vector3): void {
    const b = this.config.arenaBounds;
    if (pos.x < b.minX) pos.x = b.minX;
    if (pos.x > b.maxX) pos.x = b.maxX;
    if (pos.z < b.minZ) pos.z = b.minZ;
    if (pos.z > b.maxZ) pos.z = b.maxZ;
  }
}
