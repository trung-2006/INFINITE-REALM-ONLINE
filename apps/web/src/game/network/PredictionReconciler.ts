import type { ClientMoveInputPayload } from "@infinite-realm/shared";

export interface ReconciliationResult {
  readonly action: "NONE" | "LERP" | "SNAP";
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly errorDistance: number;
}

/**
 * Client-side prediction buffer and authoritative server reconciliation.
 * Buffers unacknowledged inputs by monotonic sequence number and computes smooth
 * position corrections when local prediction diverges from authoritative server state.
 */
export class PredictionReconciler {
  private readonly pendingInputs: ClientMoveInputPayload[] = [];
  private readonly maxBufferSize = 60;
  private lastAckSeq = 0;

  public recordSentInput(input: ClientMoveInputPayload): void {
    this.pendingInputs.push(input);
    if (this.pendingInputs.length > this.maxBufferSize) {
      this.pendingInputs.shift();
    }
  }

  public reconcile(
    localX: number,
    localY: number,
    localZ: number,
    serverX: number,
    serverY: number,
    serverZ: number,
    serverLastProcessedSeq: number,
  ): ReconciliationResult {
    if (serverLastProcessedSeq > this.lastAckSeq) {
      this.lastAckSeq = serverLastProcessedSeq;
      while (
        this.pendingInputs.length > 0 &&
        this.pendingInputs[0]!.seq <= this.lastAckSeq
      ) {
        this.pendingInputs.shift();
      }
    }

    const dx = serverX - localX;
    const dy = serverY - localY;
    const dz = serverZ - localZ;
    const errorDistance = Math.hypot(dx, dy, dz);

    // Large divergence (e.g. dungeon teleport, wall block, respawn) -> immediate authoritative snap
    if (errorDistance > 2.5) {
      this.pendingInputs.length = 0;
      return {
        action: "SNAP",
        targetX: serverX,
        targetY: serverY,
        targetZ: serverZ,
        errorDistance,
      };
    }

    // Moderate drift -> smooth exponential interpolation toward server truth
    if (errorDistance > 0.22) {
      return {
        action: "LERP",
        targetX: serverX,
        targetY: serverY,
        targetZ: serverZ,
        errorDistance,
      };
    }

    return {
      action: "NONE",
      targetX: localX,
      targetY: localY,
      targetZ: localZ,
      errorDistance,
    };
  }

  public getPendingCount(): number {
    return this.pendingInputs.length;
  }

  public reset(): void {
    this.pendingInputs.length = 0;
    this.lastAckSeq = 0;
  }
}
