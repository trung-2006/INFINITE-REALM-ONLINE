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
  SKILL: ["skill", "cast", "cleave", "special"],
  HURT: ["hurt", "hit", "damage", "recoil"],
  DEAD: ["dead", "death", "die"],
  PATROL: ["walk", "patrol", "survey"],
  CHASE: ["run", "chase", "sprint"],
  RETURN: ["walk", "return"],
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
  private crossfade: ActiveCrossfade | null = null;
  private lastCrossfadeDurationSec = 0;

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

  /**
   * Advances active crossfade blend weights smoothly each frame.
   */
  public update(dt: number): void {
    const cf = this.crossfade;
    if (!cf) return;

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
  }

  public playState(
    state: CanonicalAnimationState,
    speedRatio = 1.0,
    fadeDurationSec = 0.14,
  ): boolean {
    const target = this.groupsByState.get(state) ?? this.allGroups[0] ?? null;
    if (!target) return false;

    const clampedSpeed = Math.max(0.2, Math.min(2.5, speedRatio));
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
    for (const ag of this.allGroups) {
      ag.setWeightForAllAnimatables(0);
      if (ag.isPlaying) {
        ag.stop();
      }
    }
    this.activeGroup = null;
    this.activeState = null;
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
