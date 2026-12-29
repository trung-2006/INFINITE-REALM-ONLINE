import type { CharacterAnimationState } from "../../stores/useGameStore";
import { GltfCharacterModel } from "../assets/adapters/GltfCharacterModel";
import type { CanonicalAnimationState } from "../assets/types/Asset.types";
import type { ICharacterModel, ProceduralCharacterRig } from "./PlayerCharacter";

export type CombatAnimOverlay = "ATTACK" | "ATTACK_2" | "SKILL" | "HURT" | "DEAD";

export interface AnimatorContext {
  readonly horizontalSpeed: number;
  readonly verticalVelocity: number;
  readonly isGrounded: boolean;
  readonly isRunning: boolean;
  readonly walkSpeed: number;
  readonly combatOverlay?: CombatAnimOverlay | null;
  readonly combatProgress?: number;
}

function damp(current: number, target: number, speed: number, dt: number): number {
  const factor = 1 - Math.exp(-speed * dt);
  return current + (target - current) * factor;
}

export class CharacterAnimator {
  private currentState: CharacterAnimationState = "IDLE";
  private cycleTime = 0;
  private activeGroupName: string | null = null;
  private wasGrounded = true;
  private landTimer = 0;

  public getState(): CharacterAnimationState {
    return this.currentState;
  }

  public getActiveClipState(): string {
    return this.activeGroupName ?? this.currentState;
  }

  public update(model: ICharacterModel, ctx: AnimatorContext, dt: number): CharacterAnimationState {
    // Detect touchdown transition (FALL/JUMP -> grounded) for crisp LAND animation
    if (!this.wasGrounded && ctx.isGrounded) {
      this.landTimer = 0.28;
    } else if (!ctx.isGrounded) {
      this.landTimer = 0;
    } else if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }
    this.wasGrounded = ctx.isGrounded;

    const nextState = this.resolveState(ctx);
    const stateChanged = nextState !== this.currentState;
    this.currentState = nextState;

    // Production GLB/GLTF AnimationGroup pipeline (smooth weight crossfade + real speed scaling)
    if (model instanceof GltfCharacterModel) {
      const effectiveState: CanonicalAnimationState =
        ctx.combatOverlay ??
        (this.landTimer > 0 && nextState === "IDLE" && model.animationManager.hasDedicatedClip("LAND")
          ? "LAND"
          : nextState);

      let speedRatio = 1.0;
      if (effectiveState === "WALK") {
        speedRatio = Math.max(0.65, Math.min(1.65, ctx.horizontalSpeed / Math.max(0.5, ctx.walkSpeed)));
      } else if (effectiveState === "RUN") {
        speedRatio = Math.max(
          0.85,
          Math.min(1.75, ctx.horizontalSpeed / Math.max(0.5, ctx.walkSpeed * 1.65)),
        );
      }

      const fadeDuration =
        effectiveState === "ATTACK" ||
        effectiveState === "ATTACK_2" ||
        effectiveState === "SKILL" ||
        effectiveState === "HURT" ||
        effectiveState === "JUMP"
          ? 0.08
          : 0.15;

      model.setDamageReaction(ctx.combatOverlay === "HURT");

      if (effectiveState === "DEAD") {
        if (this.activeGroupName !== "DEAD") {
          model.setDeadState(true);
          this.activeGroupName = "DEAD";
        }
      } else {
        if (this.activeGroupName === "DEAD") {
          model.setDeadState(false);
        }
        model.playAnimationState(effectiveState, speedRatio, fadeDuration);
        this.activeGroupName = effectiveState;
      }

      model.updateAnimation(dt);
      return this.currentState;
    }

    if (model.animationGroups && model.animationGroups.size > 0) {
      const effectiveState = ctx.combatOverlay ?? nextState;
      this.updateAnimationGroups(
        model,
        effectiveState,
        stateChanged || effectiveState !== this.activeGroupName,
      );
      return this.currentState;
    }

    if (model.rig) {
      this.updateProceduralRig(model.rig, nextState, ctx, dt);
    }

    return this.currentState;
  }

  private resolveState(ctx: AnimatorContext): CharacterAnimationState {
    if (!ctx.isGrounded) {
      return ctx.verticalVelocity > 0.25 ? "JUMP" : "FALL";
    }

    if (ctx.horizontalSpeed < 0.15) {
      return "IDLE";
    }

    if (ctx.isRunning && ctx.horizontalSpeed >= ctx.walkSpeed * 1.08) {
      return "RUN";
    }

    return "WALK";
  }

  private updateAnimationGroups(
    model: ICharacterModel,
    state: CharacterAnimationState | CombatAnimOverlay,
    stateChanged: boolean,
  ): void {
    const groups = model.animationGroups;
    if (!groups || (!stateChanged && this.activeGroupName === state)) {
      return;
    }

    const targetGroup = groups.get(state) ?? groups.get(state.toLowerCase());
    if (!targetGroup) {
      return;
    }

    for (const group of groups.values()) {
      if (group !== targetGroup && group.isPlaying) {
        group.stop();
      }
    }

    const shouldLoop = state === "IDLE" || state === "WALK" || state === "RUN";
    targetGroup.start(shouldLoop);
    this.activeGroupName = state;
  }

  private updateProceduralRig(
    rig: ProceduralCharacterRig,
    state: CharacterAnimationState,
    ctx: AnimatorContext,
    dt: number,
  ): void {
    const blend = 14;

    let pelvisY = rig.basePelvisY;
    let torsoPitch = 0;
    let torsoTwist = 0;
    let headPitch = 0;
    let capePitch = 0.08;

    let leftLegX = 0;
    let rightLegX = 0;
    let leftShinX = 0;
    let rightShinX = 0;

    let leftArmX = 0;
    let rightArmX = 0;
    let leftArmZ = 0.07;
    let rightArmZ = -0.07;
    let leftForearmX = -0.12;
    let rightForearmX = -0.12;

    if (state === "IDLE") {
      this.cycleTime += dt * 2.2;
      const breath = Math.sin(this.cycleTime);
      pelvisY = rig.basePelvisY + breath * 0.018;
      torsoPitch = 0.02 + breath * 0.015;
      headPitch = -breath * 0.02;
      leftArmZ = 0.08 + breath * 0.02;
      rightArmZ = -0.08 - breath * 0.02;
      capePitch = 0.08 + Math.sin(this.cycleTime * 1.3) * 0.04;
    } else if (state === "WALK") {
      const freq = Math.max(5.5, ctx.horizontalSpeed * 1.85);
      this.cycleTime += dt * freq;
      const swing = Math.sin(this.cycleTime);
      const bounce = Math.abs(Math.cos(this.cycleTime));

      pelvisY = rig.basePelvisY + bounce * 0.045;
      torsoPitch = 0.08;
      torsoTwist = swing * 0.08;

      leftLegX = swing * 0.56;
      rightLegX = -swing * 0.56;
      leftShinX = Math.max(0, -swing) * 0.42;
      rightShinX = Math.max(0, swing) * 0.42;

      leftArmX = -swing * 0.46;
      rightArmX = swing * 0.46;
      leftForearmX = -0.25 - Math.max(0, swing) * 0.25;
      rightForearmX = -0.25 - Math.max(0, -swing) * 0.25;

      capePitch = 0.24 + Math.abs(swing) * 0.1;
    } else if (state === "RUN") {
      const freq = Math.max(9.5, ctx.horizontalSpeed * 1.65);
      this.cycleTime += dt * freq;
      const swing = Math.sin(this.cycleTime);
      const bounce = Math.abs(Math.cos(this.cycleTime));

      pelvisY = rig.basePelvisY + bounce * 0.085 - 0.03;
      torsoPitch = 0.22;
      torsoTwist = swing * 0.14;
      headPitch = -0.14;

      leftLegX = swing * 0.94;
      rightLegX = -swing * 0.94;
      leftShinX = Math.max(0, -swing) * 0.82 + 0.12;
      rightShinX = Math.max(0, swing) * 0.82 + 0.12;

      leftArmX = -swing * 0.88;
      rightArmX = swing * 0.88;
      leftArmZ = 0.14;
      rightArmZ = -0.14;
      leftForearmX = -0.82;
      rightForearmX = -0.82;

      capePitch = 0.6 + Math.sin(this.cycleTime * 2) * 0.1;
    } else if (state === "JUMP") {
      this.cycleTime += dt * 4;
      pelvisY = rig.basePelvisY + 0.04;
      torsoPitch = -0.06;
      headPitch = -0.08;

      leftLegX = -0.58;
      leftShinX = 0.78;
      rightLegX = 0.34;
      rightShinX = 0.25;

      leftArmX = -0.9;
      rightArmX = -0.9;
      leftArmZ = 0.34;
      rightArmZ = -0.34;
      leftForearmX = -0.35;
      rightForearmX = -0.35;

      capePitch = 0.28;
    } else {
      this.cycleTime += dt * 7;
      pelvisY = rig.basePelvisY;
      torsoPitch = 0.1;
      headPitch = 0.08;

      leftLegX = -0.22;
      rightLegX = 0.28;
      leftShinX = 0.45;
      rightShinX = 0.35;

      leftArmX = -0.45;
      rightArmX = -0.45;
      leftArmZ = 0.62;
      rightArmZ = -0.62;
      leftForearmX = -0.28;
      rightForearmX = -0.28;

      capePitch = 0.95 + Math.sin(this.cycleTime) * 0.12;
    }

    const overlay = ctx.combatOverlay ?? null;
    const progress = Math.max(0, Math.min(1, ctx.combatProgress ?? 0));
    let pelvisRoll = 0;

    if (overlay === "DEAD") {
      pelvisY = 0.24;
      pelvisRoll = Math.PI / 2;
      torsoPitch = 0.15;
      headPitch = 0.25;
      leftArmX = -0.3;
      rightArmX = 0.35;
      leftArmZ = 0.65;
      rightArmZ = -0.65;
      leftLegX = 0.18;
      rightLegX = -0.15;
      capePitch = 0.15;
    } else if (overlay === "ATTACK" || overlay === "ATTACK_2" || overlay === "SKILL") {
      const swing = Math.sin(progress * Math.PI);
      const sweep = (progress - 0.5) * 2 * (overlay === "ATTACK_2" ? -1 : 1);
      torsoTwist += -0.62 * sweep;
      torsoPitch += 0.16 * swing;
      rightArmX = -1.45 * swing + 0.35 * sweep;
      rightArmZ = -0.32 - 0.52 * swing;
      rightForearmX = -0.45 * (1 - swing * 0.5);
      leftArmX += 0.3 * swing;
      capePitch += 0.22 * swing;
    } else if (overlay === "HURT") {
      const recoil = Math.sin(progress * Math.PI);
      torsoPitch -= 0.28 * recoil;
      headPitch -= 0.22 * recoil;
      leftArmZ += 0.25 * recoil;
      rightArmZ -= 0.25 * recoil;
    }

    rig.pelvisPivot.position.y = damp(rig.pelvisPivot.position.y, pelvisY, blend, dt);
    rig.pelvisPivot.rotation.z = damp(rig.pelvisPivot.rotation.z, pelvisRoll, 10, dt);
    rig.torsoPivot.rotation.x = damp(rig.torsoPivot.rotation.x, torsoPitch, blend, dt);
    rig.torsoPivot.rotation.y = damp(rig.torsoPivot.rotation.y, torsoTwist, blend, dt);
    rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, headPitch, blend, dt);
    rig.capePivot.rotation.x = damp(rig.capePivot.rotation.x, capePitch, blend, dt);

    rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, leftLegX, blend, dt);
    rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, rightLegX, blend, dt);
    rig.leftShinPivot.rotation.x = damp(rig.leftShinPivot.rotation.x, leftShinX, blend, dt);
    rig.rightShinPivot.rotation.x = damp(rig.rightShinPivot.rotation.x, rightShinX, blend, dt);

    rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, leftArmX, blend, dt);
    rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, rightArmX, blend, dt);
    rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, leftArmZ, blend, dt);
    rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, rightArmZ, blend, dt);
    rig.leftForearmPivot.rotation.x = damp(rig.leftForearmPivot.rotation.x, leftForearmX, blend, dt);
    rig.rightForearmPivot.rotation.x = damp(
      rig.rightForearmPivot.rotation.x,
      rightForearmX,
      blend,
      dt,
    );
  }
}
