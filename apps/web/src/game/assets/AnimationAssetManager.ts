import type { AnimationGroup } from "@babylonjs/core";
import type { CanonicalAnimationState } from "./types/Asset.types";

const LOOPING_STATES = new Set<CanonicalAnimationState>([
  "IDLE",
  "WALK",
  "RUN",
  "FALL",
  "PATROL",
  "CHASE",
  "RETURN",
  "TALK",
]);

const DEFAULT_CLIP_ALIASES: Readonly<Record<CanonicalAnimationState, readonly string[]>> = {
  IDLE: ["idle", "survey", "stand", "breath", "anim_0"],
  WALK: ["walk", "patrol", "move", "anim_0"],
  RUN: ["run", "sprint", "chase", "gallop", "anim_0"],
  JUMP: ["jump", "leap"],
  FALL: ["fall", "air"],
  LAND: ["land", "touchdown"],
  ATTACK: ["attack_1", "attack", "slash", "strike", "bite"],
  ATTACK_2: ["attack_2", "attack2", "combo", "slash_2"],
  HEAVY_ATTACK: ["heavy_attack", "heavy", "chop", "smash", "attack"],
  SKILL: ["skill", "cast", "cleave", "spin", "special"],
  HURT: ["hurt", "hit", "damage", "recoil"],
  DEAD: ["dead", "death", "die"],
  PATROL: ["walk", "patrol", "survey"],
  CHASE: ["run", "chase", "sprint", "gallop"],
  RETURN: ["walk", "return"],
  TALK: ["talk", "speak", "spellcasting", "use_item"],
  GESTURE: ["gesture", "wave", "cheer"],
  INTERACT: ["interact", "bow"],
  PHASE_2: ["phase_2", "spellcast_raise", "roar"],
  PHASE_3: ["phase_3", "cheer", "enrage"],
};

interface ActiveCrossfade {
  readonly from: AnimationGroup;
  readonly to: AnimationGroup;
  elapsed: number;
  readonly duration: number;
}

/**
 * Maps canonical gameplay animation states to real GLB AnimationGroups with smooth weight crossfade,
 * zero duplicate AnimationGroups, and real movement-speed scaling (Task 019-A / 019-B).
 */
export class AnimationAssetManager {
  private readonly groupsByName = new Map<string, AnimationGroup>();
  private readonly groupsByState = new Map<CanonicalAnimationState, AnimationGroup>();
  private readonly dedicatedStates = new Set<CanonicalAnimationState>();
  private readonly allGroups: AnimationGroup[];
  private activeState: CanonicalAnimationState | null = null;
  private activeGroup: AnimationGroup | null = null;
  private activeSpeedRatio = 1.0;
  private crossfade: ActiveCrossfade | null = null;
  private lastCrossfadeDurationSec = 0;

  // Task 019-B-P: Remote Character LOD animation pause & throttled stepping (never enabled on Local Player)
  private lodPaused = false;
  private stepIntervalSec = 0;
  private stepAccumulatorSec = 0;
  private forceStepNext = false;
  private steppedFrame = 0;
  private pendingStateWhilePaused: {
    readonly state: CanonicalAnimationState;
    readonly speedRatio: number;
    readonly fadeDurationSec: number;
  } | null = null;

  constructor(
    animationGroups: readonly AnimationGroup[],
    explicitMap: Readonly<Partial<Record<CanonicalAnimationState, string>>> = {},
  ) {
    // Deduplicate AnimationGroups defensively by object identity
    const seen = new Set<AnimationGroup>();
    this.allGroups = [];
    for (const ag of animationGroups) {
      if (seen.has(ag)) continue;
      seen.add(ag);
      this.allGroups.push(ag);
      this.groupsByName.set(ag.name, ag);
      this.groupsByName.set(ag.name.toLowerCase(), ag);
      ag.stop();
      ag.setWeightForAllAnimatables(0);
    }

    const states = Object.keys(DEFAULT_CLIP_ALIASES) as CanonicalAnimationState[];
    for (const state of states) {
      const explicitName = explicitMap[state];
      const exactMatch =
        (explicitName ? this.findGroupByHint(explicitName) : null) ??
        this.findGroupByAliases(DEFAULT_CLIP_ALIASES[state]);
      if (exactMatch) {
        this.groupsByState.set(state, exactMatch);
        this.dedicatedStates.add(state);
      } else if (this.allGroups[0]) {
        this.groupsByState.set(state, this.allGroups[0]);
      }
    }
  }

  public getAvailableClipNames(): readonly string[] {
    return this.allGroups.map((g) => g.name);
  }

  public getMappedStateNames(): readonly CanonicalAnimationState[] {
    return Array.from(this.dedicatedStates);
  }

  public hasDedicatedClip(state: CanonicalAnimationState): boolean {
    return this.dedicatedStates.has(state);
  }

  public getStateMap(): Map<string, AnimationGroup> {
    const result = new Map<string, AnimationGroup>();
    for (const [state, ag] of this.groupsByState.entries()) {
      result.set(state, ag);
    }
    return result;
  }

  public getActiveState(): CanonicalAnimationState | null {
    return this.activeState;
  }

  public getActiveClipName(): string | null {
    return this.activeGroup?.name ?? null;
  }

  public isCrossfading(): boolean {
    return this.crossfade !== null;
  }

  public getLastCrossfadeDuration(): number {
    return this.lastCrossfadeDurationSec;
  }

  public isLodPaused(): boolean {
    return this.lodPaused;
  }

  public getStepIntervalSec(): number {
    return this.stepIntervalSec;
  }

  /**
   * Pauses or resumes AnimationGroup evaluation for CULLED remote characters without
   * resetting or losing state. While paused, incoming playState() requests are latched
   * and applied immediately upon resume.
   */
  public setLodPaused(paused: boolean): void {
    if (this.lodPaused === paused) return;
    this.lodPaused = paused;

    if (paused) {
      if (this.crossfade) {
        this.crossfade.from.setWeightForAllAnimatables(0);
        this.crossfade.from.stop();
        this.crossfade.to.setWeightForAllAnimatables(1);
        this.crossfade = null;
      }
      if (this.activeGroup && this.activeGroup.isPlaying) {
        this.activeGroup.pause();
      }
      return;
    }

    // Resuming from CULLED -> restore latest authoritative state immediately
    const pending = this.pendingStateWhilePaused;
    this.pendingStateWhilePaused = null;
    if (pending) {
      this.playState(pending.state, pending.speedRatio, 0);
      this.forceStepNext = true;
      return;
    }
    if (this.activeGroup) {
      if (this.stepIntervalSec > 0) {
        this.forceStepNext = true;
      } else {
        this.activeGroup.play(this.activeState ? LOOPING_STATES.has(this.activeState) : true);
      }
    }
  }

  /**
   * Configures stepped animation update interval for MID/FAR remote LOD tiers.
   * - `intervalSec <= 0` (Local Player & NEAR): native continuous Babylon AnimationGroup playback.
   * - `intervalSec > 0` (MID ~1/24s, FAR ~1/10s): pauses per-frame Animatable ticking and advances
   *   active clip frames cleanly at `intervalSec` cadence without losing real-time playback speed.
   */
  public setStepInterval(intervalSec: number): void {
    const next = Math.max(0, intervalSec);
    if (Math.abs(next - this.stepIntervalSec) < 1e-5) return;

    const wasStepped = this.stepIntervalSec > 0;
    this.stepIntervalSec = next;
    this.stepAccumulatorSec = 0;

    if (this.lodPaused) return;

    if (next > 0 && !wasStepped) {
      // Transition continuous -> stepped: snap any active crossfade and pause continuous animatables
      if (this.crossfade) {
        this.crossfade.from.setWeightForAllAnimatables(0);
        this.crossfade.from.stop();
        this.crossfade.to.setWeightForAllAnimatables(1);
        this.crossfade = null;
      }
      if (this.activeGroup) {
        this.steppedFrame = this.getCurrentGroupFrame(this.activeGroup);
        if (this.activeGroup.isPlaying) {
          this.activeGroup.pause();
        }
        this.forceStepNext = true;
      }
    } else if (next <= 0 && wasStepped) {
      // Transition stepped -> continuous (e.g. MID -> NEAR): resume smooth playback seamlessly
      if (this.activeGroup) {
        const shouldLoop = this.activeState ? LOOPING_STATES.has(this.activeState) : true;
        this.activeGroup.play(shouldLoop);
        this.activeGroup.speedRatio = this.activeSpeedRatio;
        this.activeGroup.goToFrame(this.steppedFrame);
        this.activeGroup.setWeightForAllAnimatables(1);
      }
    }
  }

  /**
   * Advances active crossfade blend weights (continuous mode) or discrete animation frames
   * (MID/FAR stepped LOD mode). Returns `true` when animation poses updated this frame.
   */
  public update(dt: number): boolean {
    if (this.lodPaused) {
      return false;
    }

    // Stepped LOD mode (MID / FAR remote players): skip per-frame evaluation between ticks
    if (this.stepIntervalSec > 0) {
      this.stepAccumulatorSec += Math.max(0, dt);
      if (!this.forceStepNext && this.stepAccumulatorSec < this.stepIntervalSec) {
        return false;
      }
      const stepDt = this.stepAccumulatorSec;
      this.stepAccumulatorSec = 0;
      this.forceStepNext = false;

      if (this.activeGroup) {
        const fps = this.getGroupFps(this.activeGroup);
        const from = this.activeGroup.from;
        const to = this.activeGroup.to;
        const span = Math.max(1e-4, to - from);
        const shouldLoop = this.activeState ? LOOPING_STATES.has(this.activeState) : true;

        let nextFrame = this.steppedFrame + stepDt * fps * this.activeSpeedRatio;
        if (shouldLoop) {
          nextFrame = from + ((((nextFrame - from) % span) + span) % span);
        } else {
          nextFrame = Math.min(to, Math.max(from, nextFrame));
        }
        this.steppedFrame = nextFrame;
        this.activeGroup.goToFrame(nextFrame);
        this.activeGroup.setWeightForAllAnimatables(1);
      }
      return true;
    }

    // Native continuous mode (Local Player & NEAR remote players)
    const cf = this.crossfade;
    if (!cf) return this.activeGroup !== null;

    cf.elapsed += Math.max(0, dt);
    const t = cf.duration > 0 ? Math.min(1, cf.elapsed / cf.duration) : 1;
    // Smoothstep easing prevents velocity pops during blend
    const smoothT = t * t * (3 - 2 * t);
    cf.to.setWeightForAllAnimatables(smoothT);
    cf.from.setWeightForAllAnimatables(1 - smoothT);

    if (t >= 1) {
      cf.from.setWeightForAllAnimatables(0);
      cf.from.stop();
      cf.to.setWeightForAllAnimatables(1);
      this.crossfade = null;
    }
    return true;
  }

  public playState(
    state: CanonicalAnimationState,
    speedRatio = 1.0,
    fadeDurationSec = 0.14,
  ): boolean {
    const target = this.groupsByState.get(state) ?? this.allGroups[0] ?? null;
    if (!target) return false;

    const clampedSpeed = Math.max(0.2, Math.min(2.5, speedRatio));
    this.activeSpeedRatio = clampedSpeed;

    // If CULLED/paused: record state cleanly without waking Babylon animatables
    if (this.lodPaused) {
      this.pendingStateWhilePaused = { state, speedRatio: clampedSpeed, fadeDurationSec };
      this.activeState = state;
      this.activeGroup = target;
      return true;
    }

    // Stepped LOD mode (MID/FAR): never reset when server repeats identical state!
    if (this.stepIntervalSec > 0) {
      if (this.activeGroup === target && this.activeState === state) {
        target.speedRatio = clampedSpeed;
        return true;
      }
      const shouldLoop = LOOPING_STATES.has(state);
      this.crossfade = null;
      for (const ag of this.allGroups) {
        if (ag !== target && ag.isPlaying) {
          ag.setWeightForAllAnimatables(0);
          ag.stop();
        }
      }
      target.stop();
      target.reset();
      target.start(shouldLoop, clampedSpeed, target.from, target.to, false);
      target.setWeightForAllAnimatables(1);
      target.pause();
      this.steppedFrame = target.from;
      this.forceStepNext = true;
      this.activeState = state;
      this.activeGroup = target;
      return true;
    }

    if (this.activeGroup === target && this.activeState === state && target.isPlaying) {
      target.speedRatio = clampedSpeed;
      return true;
    }

    const previous = this.activeGroup;
    const shouldLoop = LOOPING_STATES.has(state);
    const fadeSec = Math.max(0, fadeDurationSec);

    // Stop any third stray animations before initiating crossfade
    for (const ag of this.allGroups) {
      if (ag !== target && ag !== previous && ag.isPlaying) {
        ag.setWeightForAllAnimatables(0);
        ag.stop();
      }
    }

    if (previous && previous !== target && previous.isPlaying && fadeSec > 0.001) {
      target.stop();
      target.reset();
      target.start(shouldLoop, clampedSpeed, target.from, target.to, false);
      target.setWeightForAllAnimatables(0.01);
      previous.setWeightForAllAnimatables(0.99);
      this.crossfade = {
        from: previous,
        to: target,
        elapsed: 0,
        duration: fadeSec,
      };
      this.lastCrossfadeDurationSec = fadeSec;
    } else {
      this.crossfade = null;
      if (previous && previous !== target && previous.isPlaying) {
        previous.setWeightForAllAnimatables(0);
        previous.stop();
      }
      target.stop();
      target.reset();
      target.start(shouldLoop, clampedSpeed, target.from, target.to, false);
      target.setWeightForAllAnimatables(1);
    }

    this.activeState = state;
    this.activeGroup = target;
    return true;
  }

  public playClipByName(
    clipName: string,
    loop = true,
    speedRatio = 1.0,
    fadeDurationSec = 0.14,
  ): boolean {
    const target = this.findGroupByHint(clipName);
    if (!target) return false;

    const previous = this.activeGroup;
    for (const ag of this.allGroups) {
      if (ag !== target && ag !== previous && ag.isPlaying) {
        ag.setWeightForAllAnimatables(0);
        ag.stop();
      }
    }

    if (previous && previous !== target && previous.isPlaying && fadeDurationSec > 0.001) {
      target.stop();
      target.reset();
      target.start(loop, speedRatio, target.from, target.to, false);
      target.setWeightForAllAnimatables(0.01);
      previous.setWeightForAllAnimatables(0.99);
      this.crossfade = {
        from: previous,
        to: target,
        elapsed: 0,
        duration: fadeDurationSec,
      };
      this.lastCrossfadeDurationSec = fadeDurationSec;
    } else {
      this.crossfade = null;
      if (previous && previous !== target && previous.isPlaying) {
        previous.setWeightForAllAnimatables(0);
        previous.stop();
      }
      target.stop();
      target.reset();
      target.start(loop, speedRatio, target.from, target.to, false);
      target.setWeightForAllAnimatables(1);
    }

    this.activeGroup = target;
    this.activeState = null;
    return true;
  }

  public stopAll(): void {
    this.crossfade = null;
    this.pendingStateWhilePaused = null;
    this.lodPaused = false;
    this.stepIntervalSec = 0;
    this.stepAccumulatorSec = 0;
    this.forceStepNext = false;
    for (const ag of this.allGroups) {
      ag.setWeightForAllAnimatables(0);
      if (ag.isPlaying) {
        ag.stop();
      }
    }
    this.activeGroup = null;
    this.activeState = null;
  }

  private getGroupFps(group: AnimationGroup): number {
    const firstAnim = group.targetedAnimations[0]?.animation;
    return firstAnim && firstAnim.framePerSecond > 0 ? firstAnim.framePerSecond : 60;
  }

  private getCurrentGroupFrame(group: AnimationGroup): number {
    const animatable = group.animatables[0];
    if (animatable && Number.isFinite(animatable.masterFrame)) {
      return animatable.masterFrame;
    }
    return group.from;
  }

  private findGroupByHint(hint: string): AnimationGroup | null {
    const lower = hint.toLowerCase();
    const direct = this.groupsByName.get(hint) ?? this.groupsByName.get(lower);
    if (direct) return direct;

    // Exact suffix match first (prevents "attack" falsely matching "attack_2")
    for (const ag of this.allGroups) {
      const agLower = ag.name.toLowerCase();
      if (agLower === lower || agLower.endsWith(`_${lower}`)) {
        return ag;
      }
    }
    for (const ag of this.allGroups) {
      const agLower = ag.name.toLowerCase();
      if (agLower.includes(lower)) {
        return ag;
      }
    }
    return null;
  }

  private findGroupByAliases(aliases: readonly string[]): AnimationGroup | null {
    for (const alias of aliases) {
      const found = this.findGroupByHint(alias);
      if (found) return found;
    }
    return null;
  }
}
