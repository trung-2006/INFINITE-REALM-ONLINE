import type { ActiveKeysSnapshot } from "../../stores/useGameStore";

export interface MovementInputState {
  readonly forward: number; // +1 forward (W), -1 backward (S)
  readonly right: number; // +1 right (D), -1 left (A)
  readonly isRunning: boolean;
  readonly keys: ActiveKeysSnapshot;
}

export class InputManager {
  private readonly pressedCodes = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private cancelQueued = false;
  private isAttached = false;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.shouldIgnoreTarget(event.target)) {
      return;
    }

    const code = event.code;
    if (code === "Space") {
      event.preventDefault();
      if (!event.repeat && !this.pressedCodes.has("Space")) {
        this.jumpQueued = true;
      }
    } else if (code === "KeyE") {
      if (!event.repeat && !this.pressedCodes.has("KeyE")) {
        this.interactQueued = true;
      }
    } else if (code === "Escape") {
      if (!event.repeat && !this.pressedCodes.has("Escape")) {
        this.cancelQueued = true;
      }
    }

    this.pressedCodes.add(code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.pressedCodes.delete(event.code);
  };

  private readonly onWindowBlur = (): void => {
    this.resetAll();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.resetAll();
    }
  };

  private readonly onFocusIn = (event: FocusEvent): void => {
    if (this.shouldIgnoreTarget(event.target)) {
      this.resetAll();
    }
  };

  public attach(): void {
    if (this.isAttached) {
      return;
    }

    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    window.addEventListener("focusin", this.onFocusIn);
    this.isAttached = true;
  }

  public dispose(): void {
    if (!this.isAttached) {
      return;
    }

    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    window.removeEventListener("focusin", this.onFocusIn);
    this.resetAll();
    this.isAttached = false;
  }

  public resetAll(): void {
    this.pressedCodes.clear();
    this.jumpQueued = false;
    this.interactQueued = false;
    this.cancelQueued = false;
  }

  public consumeJumpPress(): boolean {
    if (!this.jumpQueued) {
      return false;
    }
    this.jumpQueued = false;
    return true;
  }

  public consumeInteractPress(): boolean {
    if (!this.interactQueued) {
      return false;
    }
    this.interactQueued = false;
    return true;
  }

  public consumeCancelPress(): boolean {
    if (!this.cancelQueued) {
      return false;
    }
    this.cancelQueued = false;
    return true;
  }

  public getMovementState(): MovementInputState {
    const forwardPressed = this.pressedCodes.has("KeyW");
    const backwardPressed = this.pressedCodes.has("KeyS");
    const leftPressed = this.pressedCodes.has("KeyA");
    const rightPressed = this.pressedCodes.has("KeyD");
    const runPressed =
      this.pressedCodes.has("ShiftLeft") || this.pressedCodes.has("ShiftRight");
    const jumpPressed = this.pressedCodes.has("Space");
    const interactPressed = this.pressedCodes.has("KeyE");

    const forward = (forwardPressed ? 1 : 0) - (backwardPressed ? 1 : 0);
    const right = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);

    return {
      forward,
      right,
      isRunning: runPressed,
      keys: {
        forward: forwardPressed,
        backward: backwardPressed,
        left: leftPressed,
        right: rightPressed,
        run: runPressed,
        jump: jumpPressed,
        interact: interactPressed,
      },
    };
  }

  private shouldIgnoreTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
  }
}
