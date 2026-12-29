import type { ClientMoveInputPayload } from "@infinite-realm/shared";

export interface NormalizedMoveInput {
  readonly seq: number;
  readonly moveX: number;
  readonly moveZ: number;
  readonly sprint: boolean;
  readonly jump: boolean;
  readonly facingYaw?: number;
}

export class MovementValidator {
  /**
   * Enforces strict sequence monotonicity to reject replayed or out-of-order packets
   * and normalizes horizontal direction vector so diagonal movement never exceeds unit length.
   */
  public validateAndNormalize(
    payload: ClientMoveInputPayload,
    lastAcceptedSeq: number,
  ):
    | { readonly ok: true; readonly input: NormalizedMoveInput }
    | { readonly ok: false; readonly code: string; readonly message: string } {
    if (payload.seq <= lastAcceptedSeq) {
      return {
        ok: false,
        code: "STALE_OR_REPLAYED_INPUT_SEQ",
        message: `Gói input seq=${payload.seq} cũ hơn hoặc trùng lastSeq=${lastAcceptedSeq}.`,
      };
    }

    let mx = payload.moveX;
    let mz = payload.moveZ;
    const lenSq = mx * mx + mz * mz;
    if (lenSq > 1.0) {
      const len = Math.sqrt(lenSq);
      mx /= len;
      mz /= len;
    } else if (lenSq < 1e-4) {
      mx = 0;
      mz = 0;
    }

    return {
      ok: true,
      input: {
        seq: payload.seq,
        moveX: mx,
        moveZ: mz,
        sprint: payload.sprint,
        jump: payload.jump,
        facingYaw: payload.facingYaw,
      },
    };
  }
}
