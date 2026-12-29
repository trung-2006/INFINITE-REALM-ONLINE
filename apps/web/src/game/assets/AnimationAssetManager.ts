import type { AnimationGroup } from "@babylonjs/core";
import type { CanonicalAnimationState } from "./types/Asset.types";

const LOOPING_STATES = new Set<CanonicalAnimationState>([
  "IDLE",
  "WALK",
  "RUN",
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
  ATTACK: ["attack", "slash", "strike", "bite"],
  HURT: ["hurt", "hit", "damage"],
  DEAD: ["dead", "death", "die"],
  PATROL: ["walk", "patrol", "survey"],
  CHASE: ["run", "chase", "sprint"],
  RETURN: ["walk", "return"],
};

/**
 * Maps canonical gameplay animation states to GLB AnimationGroups with smooth playback control.
 */
export class AnimationAssetManager {
  private readonly groupsByName = new Map<string, AnimationGroup>();
  private readonly groupsByState = new Map<CanonicalAnimationState, AnimationGroup>();
  private readonly allGroups: AnimationGroup[];
  private activeState: CanonicalAnimationState | null = null;
  private activeGroup: AnimationGroup | null = null;

  constructor(
    animationGroups: readonly AnimationGroup[],
    explicitMap: Readonly<Partial<Record<CanonicalAnimationState, string>>> = {},
  ) {
    this.allGroups = [...animationGroups];

    for (const ag of this.allGroups) {
      this.groupsByName.set(ag.name, ag);
      this.groupsByName.set(ag.name.toLowerCase(), ag);
      ag.stop();
    }

    const states = Object.keys(DEFAULT_CLIP_ALIASES) as CanonicalAnimationState[];
    for (const state of states) {
      const explicitName = explicitMap[state];
      const matched =
        (explicitName ? this.findGroupByHint(explicitName) : null) ??
        this.findGroupByAliases(DEFAULT_CLIP_ALIASES[state]) ??
        this.allGroups[0] ??
        null;
      if (matched) {
        this.groupsByState.set(state, matched);
      }
    }
  }

  public getAvailableClipNames(): readonly string[] {
    return this.allGroups.map((g) => g.name);
  }

  public getStateMap(): Map<string, AnimationGroup> {
    const result = new Map<string, AnimationGroup>();
    for (const [state, ag] of this.groupsByState.entries()) {
      result.set(state, ag);
    }
    return result;
  }

  public getActiveClipName(): string | null {
    return this.activeGroup?.name ?? null;
  }

  public playState(state: CanonicalAnimationState, speedRatio = 1.0): boolean {
    const target = this.groupsByState.get(state) ?? this.allGroups[0] ?? null;
    if (!target) return false;

    if (this.activeGroup === target && this.activeState === state && target.isPlaying) {
      target.speedRatio = speedRatio;
      return true;
    }

    for (const ag of this.allGroups) {
      if (ag !== target && ag.isPlaying) {
        ag.stop();
      }
    }

    const shouldLoop = LOOPING_STATES.has(state);
    target.speedRatio = speedRatio;
    target.start(shouldLoop, speedRatio);
    this.activeState = state;
    this.activeGroup = target;
    return true;
  }

  public playClipByName(clipName: string, loop = true, speedRatio = 1.0): boolean {
    const target = this.findGroupByHint(clipName);
    if (!target) return false;

    for (const ag of this.allGroups) {
      if (ag !== target && ag.isPlaying) {
        ag.stop();
      }
    }
    target.start(loop, speedRatio);
    this.activeGroup = target;
    this.activeState = null;
    return true;
  }

  public stopAll(): void {
    for (const ag of this.allGroups) {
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

    // Instantiated AnimationGroups often have an instance prefix like "asset_inst_1_Walk"
    for (const ag of this.allGroups) {
      const agLower = ag.name.toLowerCase();
      if (agLower === lower || agLower.endsWith(`_${lower}`) || agLower.includes(lower)) {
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
