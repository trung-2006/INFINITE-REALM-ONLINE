import { Vector3 } from "@babylonjs/core";
import { FLOOR_01_TERRAIN_MAX_SLOPE } from "@infinite-realm/shared";
import type { CharacterAnimationState } from "../../stores/useGameStore";
import type { ThirdPersonCamera } from "../camera/ThirdPersonCamera";
import type { InputManager, MovementInputState } from "../input/InputManager";
import type { GroundPhysics } from "../physics/GroundPhysics";
import { CharacterAnimator } from "./CharacterAnimator";
import type { CharacterConfig } from "./CharacterConfig";
import type { PlayerCharacter } from "./PlayerCharacter";

export interface CharacterControllerSnapshot {
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationYDeg: number;
  readonly horizontalSpeed: number;
  readonly verticalVelocity: number;
  readonly isGrounded: boolean;
  readonly isRunning: boolean;
  readonly animationState: CharacterAnimationState;
  readonly input: MovementInputState;
}

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class CharacterController {
  private readonly character: PlayerCharacter;
  private readonly input: InputManager;
  private readonly camera: ThirdPersonCamera;
  private readonly physics: GroundPhysics;
  private readonly animator: CharacterAnimator;
  private readonly config: CharacterConfig;

  private readonly horizontalVelocity = new Vector3(0, 0, 0);
  private verticalVelocity = 0;
  private isGrounded = true;
  private isRunning = false;
  private dialogueLocked = false;
  private deadLocked = false;
  private attackAnimTimer = 0;
  private readonly attackAnimDuration = 0.44;
  private attackComboStep: 1 | 2 = 1;
  private lastAttackAtMs = 0;
  private skillAnimTimer = 0;
  private readonly skillAnimDuration = 0.62;
  private hurtAnimTimer = 0;
  private readonly hurtAnimDuration = 0.34;

  constructor(
    character: PlayerCharacter,
    input: InputManager,
    camera: ThirdPersonCamera,
    physics: GroundPhysics,
    animator: CharacterAnimator = new CharacterAnimator(),
  ) {
    this.character = character;
    this.input = input;
    this.camera = camera;
    this.physics = physics;
    this.animator = animator;
    this.config = character.config;
  }

  public setControlLocked(locked: boolean): void {
    if (this.dialogueLocked === locked) {
      return;
    }
    this.dialogueLocked = locked;
    if (locked) {
      this.horizontalVelocity.set(0, 0, 0);
      this.isRunning = false;
      this.input.consumeJumpPress();
    }
  }

  public setDead(dead: boolean): void {
    if (this.deadLocked === dead) {
      return;
    }
    this.deadLocked = dead;
    if (dead) {
      this.horizontalVelocity.set(0, 0, 0);
      this.isRunning = false;
      this.attackAnimTimer = 0;
      this.skillAnimTimer = 0;
      this.hurtAnimTimer = 0;
      this.input.consumeJumpPress();
    }
  }

  public triggerAttackAnim(): void {
    if (!this.deadLocked) {
      const now = performance.now();
      this.attackComboStep = now - this.lastAttackAtMs <= 1400 && this.attackComboStep === 1 ? 2 : 1;
      this.lastAttackAtMs = now;
      this.attackAnimTimer = this.attackAnimDuration;
    }
  }

  public triggerSkillAnim(): void {
    if (!this.deadLocked) {
      this.skillAnimTimer = this.skillAnimDuration;
    }
  }

  public triggerHurtAnim(): void {
    if (!this.deadLocked) {
      this.hurtAnimTimer = this.hurtAnimDuration;
    }
  }

  public getActiveAnimationClip(): string {
    return this.animator.getActiveClipState();
  }

  public isControlLocked(): boolean {
    return this.dialogueLocked || this.deadLocked;
  }

  public teleportTo(x: number, y: number, z: number, rotationY?: number): void {
    this.character.setPosition(x, y, z);
    if (rotationY !== undefined) {
      this.character.setRotationY(rotationY);
    }
    this.horizontalVelocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.isRunning = false;
  }

  public update(dt: number): CharacterControllerSnapshot {
    if (this.attackAnimTimer > 0) {
      this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    }
    if (this.skillAnimTimer > 0) {
      this.skillAnimTimer = Math.max(0, this.skillAnimTimer - dt);
    }
    if (this.hurtAnimTimer > 0) {
      this.hurtAnimTimer = Math.max(0, this.hurtAnimTimer - dt);
    }

    const locked = this.isControlLocked();
    const rawInput = this.input.getMovementState();
    const rawJump = this.input.consumeJumpPress();
    const moveInput: MovementInputState = locked
      ? {
          forward: 0,
          right: 0,
          isRunning: false,
          keys: {
            forward: false,
            backward: false,
            left: false,
            right: false,
            run: false,
            jump: false,
            interact: rawInput.keys.interact,
          },
        }
      : rawInput;
    const wantsJump = locked ? false : rawJump;

    // 1. Compute camera-relative horizontal movement direction
    const camForward = this.camera.getHorizontalForward();
    const camRight = this.camera.getHorizontalRight();

    const moveDir = new Vector3(
      camForward.x * moveInput.forward + camRight.x * moveInput.right,
      0,
      camForward.z * moveInput.forward + camRight.z * moveInput.right,
    );

    const hasMoveInput = moveDir.lengthSquared() > 1e-6;
    if (hasMoveInput) {
      moveDir.normalize();
    }

    // 2. Horizontal speed & acceleration (walk vs run, with diagonal normalized)
    this.isRunning = hasMoveInput && moveInput.isRunning;
    const targetSpeed = hasMoveInput
      ? this.isRunning
        ? this.config.runSpeed
        : this.config.walkSpeed
      : 0;

    const desiredVx = moveDir.x * targetSpeed;
    const desiredVz = moveDir.z * targetSpeed;

    const baseRate = hasMoveInput ? this.config.acceleration : this.config.deceleration;
    const controlScale = this.isGrounded ? 1 : this.config.airControl;
    const blend = 1 - Math.exp(-baseRate * controlScale * dt);

    this.horizontalVelocity.x += (desiredVx - this.horizontalVelocity.x) * blend;
    this.horizontalVelocity.z += (desiredVz - this.horizontalVelocity.z) * blend;

    if (!hasMoveInput && this.horizontalVelocity.lengthSquared() < 0.0025) {
      this.horizontalVelocity.set(0, 0, 0);
    }

    // 3. Jump (strictly allowed only while grounded; cannot jump mid-air)
    if (wantsJump && this.isGrounded) {
      this.verticalVelocity = this.config.jumpVelocity;
      this.isGrounded = false;
    }

    // 4. Integrate horizontal position, resolve obstacle collisions & clamp inside world bounds
    const wasGrounded = this.isGrounded;
    const pos = this.character.getPosition();
    const previousX = pos.x;
    const previousZ = pos.z;
    pos.x += this.horizontalVelocity.x * dt;
    pos.z += this.horizontalVelocity.z * dt;
    const shouldCheckSlope =
      wasGrounded || this.physics.getTerrainHeightAt(pos.x, pos.z) > pos.y - 0.15;
    if (
      shouldCheckSlope &&
      this.physics.constrainToWalkableSlope(pos, previousX, previousZ, FLOOR_01_TERRAIN_MAX_SLOPE)
    ) {
      this.horizontalVelocity.x = 0;
      this.horizontalVelocity.z = 0;
    }
    this.physics.resolveHorizontalCollisions(pos, this.config.colliderRadius);
    this.physics.clampToWorldBounds(pos, this.config.worldBoundsRadius);
    this.physics.resolveHorizontalCollisions(pos, this.config.colliderRadius);

    // 5. Integrate vertical physics (gravity + ground check, prevents falling through ground)
    const horizStep = Math.hypot(pos.x - previousX, pos.z - previousZ);
    const maxStepDown = wasGrounded
      ? Math.min(0.42, Math.max(this.config.groundedEpsilon, FLOOR_01_TERRAIN_MAX_SLOPE * horizStep + 0.04))
      : 0;
    const verticalResult = this.physics.stepVertical(
      pos,
      this.verticalVelocity,
      this.config.gravity,
      this.config.maxFallSpeed,
      this.config.groundedEpsilon,
      this.config.colliderRadius,
      dt,
      wasGrounded,
      maxStepDown,
    );
    pos.y = verticalResult.y;
    this.verticalVelocity = verticalResult.verticalVelocity;
    this.isGrounded = verticalResult.isGrounded;

    // 6. Rotate character smoothly toward movement direction
    if (hasMoveInput) {
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      const currentYaw = this.character.getRotationY();
      const delta = normalizeAngleDelta(targetYaw - currentYaw);
      const rotLerp = 1 - Math.exp(-this.config.rotationSpeed * dt);
      this.character.setRotationY(currentYaw + delta * rotLerp);
    }

    // 7. Update animation state machine (preserving all 5 movement states + combat overlays)
    const horizontalSpeed = Math.hypot(this.horizontalVelocity.x, this.horizontalVelocity.z);
    const combatOverlay = this.deadLocked
      ? "DEAD"
      : this.skillAnimTimer > 0
        ? "SKILL"
        : this.attackAnimTimer > 0
          ? this.attackComboStep === 2
            ? "ATTACK_2"
            : "ATTACK"
          : this.hurtAnimTimer > 0
            ? "HURT"
            : null;
    const combatProgress =
      combatOverlay === "SKILL"
        ? 1 - this.skillAnimTimer / this.skillAnimDuration
        : combatOverlay === "ATTACK" || combatOverlay === "ATTACK_2"
          ? 1 - this.attackAnimTimer / this.attackAnimDuration
          : combatOverlay === "HURT"
            ? 1 - this.hurtAnimTimer / this.hurtAnimDuration
            : 1;

    const animationState = this.animator.update(
      this.character.getModel(),
      {
        horizontalSpeed,
        verticalVelocity: this.verticalVelocity,
        isGrounded: this.isGrounded,
        isRunning: this.isRunning,
        walkSpeed: this.config.walkSpeed,
        combatOverlay,
        combatProgress,
      },
      dt,
    );

    const rawDeg = (this.character.getRotationY() * 180) / Math.PI;
    const normalizedDeg = ((rawDeg % 360) + 360) % 360;

    return {
      position: { x: pos.x, y: pos.y, z: pos.z },
      rotationYDeg: normalizedDeg,
      horizontalSpeed,
      verticalVelocity: this.verticalVelocity,
      isGrounded: this.isGrounded,
      isRunning: this.isRunning,
      animationState,
      input: moveInput,
    };
  }
}
