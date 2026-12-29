import type { DungeonDefinition } from "./types/Dungeon.types";
import type { DungeonInstanceRecord, DungeonInstanceState } from "./types/DungeonInstance.types";

/**
 * Owns the single active client-prototype DungeonInstance lifecycle:
 * - Generates unique instance IDs per run
 * - Prevents duplicate concurrent dungeon instances when E/Enter is spammed
 * - Tracks explicit state machine: IDLE -> LOADING -> ACTIVE -> COMPLETED | FAILED -> EXITED
 * - Tracks dungeon countdown timer
 */
export class DungeonInstanceManager {
  private instanceSeq = 0;
  private activeInstance: DungeonInstanceRecord | null = null;
  private isTransitioning = false;

  public getActiveInstance(): DungeonInstanceRecord | null {
    return this.activeInstance;
  }

  public isInDungeon(): boolean {
    if (!this.activeInstance) {
      return false;
    }
    return (
      this.activeInstance.state === "LOADING" ||
      this.activeInstance.state === "ACTIVE" ||
      this.activeInstance.state === "COMPLETED" ||
      this.activeInstance.state === "FAILED"
    );
  }

  public isTransitionLocked(): boolean {
    return this.isTransitioning;
  }

  /**
   * Creates a new DungeonInstance in LOADING state.
   * Rejects duplicate entry if an instance is already active or transitioning.
   */
  public beginInstance(
    definition: DungeonDefinition,
    returnMapId: string,
    returnPosition: { x: number; y: number; z: number; rotationY: number },
  ): DungeonInstanceRecord | null {
    if (this.isTransitioning || this.isInDungeon()) {
      return null;
    }
    this.isTransitioning = true;
    const instanceId = `dng_inst_${++this.instanceSeq}_${definition.id}`;
    this.activeInstance = {
      instanceId,
      dungeonId: definition.id,
      state: "LOADING",
      startedAt: Date.now(),
      elapsedSeconds: 0,
      timeLimitSeconds: definition.timeLimitSeconds,
      returnMapId,
      returnPosition: { ...returnPosition },
      failReason: null,
    };
    return this.activeInstance;
  }

  public markActive(): DungeonInstanceRecord | null {
    if (!this.activeInstance || this.activeInstance.state !== "LOADING") {
      return null;
    }
    this.isTransitioning = false;
    this.activeInstance = {
      ...this.activeInstance,
      state: "ACTIVE",
    };
    return this.activeInstance;
  }

  public markCompleted(): DungeonInstanceRecord | null {
    if (!this.activeInstance || this.activeInstance.state !== "ACTIVE") {
      return null;
    }
    this.activeInstance = {
      ...this.activeInstance,
      state: "COMPLETED",
    };
    return this.activeInstance;
  }

  public markFailed(reason: string): DungeonInstanceRecord | null {
    if (!this.activeInstance || this.activeInstance.state !== "ACTIVE") {
      return null;
    }
    this.activeInstance = {
      ...this.activeInstance,
      state: "FAILED",
      failReason: reason,
    };
    return this.activeInstance;
  }

  public markExited(): DungeonInstanceRecord | null {
    if (!this.activeInstance) {
      this.isTransitioning = false;
      return null;
    }
    this.isTransitioning = false;
    const exited: DungeonInstanceRecord = {
      ...this.activeInstance,
      state: "EXITED",
    };
    this.activeInstance = exited;
    return exited;
  }

  public resetToIdle(): void {
    this.isTransitioning = false;
    this.activeInstance = null;
  }

  /**
   * Advances dungeon elapsed timer while ACTIVE. Returns true if the time limit expired.
   */
  public tickTimer(dt: number): boolean {
    if (!this.activeInstance || this.activeInstance.state !== "ACTIVE" || dt <= 0) {
      return false;
    }
    const nextElapsed = this.activeInstance.elapsedSeconds + dt;
    this.activeInstance = {
      ...this.activeInstance,
      elapsedSeconds: nextElapsed,
    };
    if (nextElapsed >= this.activeInstance.timeLimitSeconds) {
      this.markFailed("Hết thời gian chinh phục Dungeon.");
      return true;
    }
    return false;
  }

  public getState(): DungeonInstanceState {
    return this.activeInstance?.state ?? "IDLE";
  }

  public getRemainingSeconds(): number {
    if (!this.activeInstance) {
      return 0;
    }
    return Math.max(0, this.activeInstance.timeLimitSeconds - this.activeInstance.elapsedSeconds);
  }
}
