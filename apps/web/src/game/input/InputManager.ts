import type { ActiveKeysSnapshot } from "../../stores/useGameStore";
import type { SkillSlotNumber } from "../skills/types/Skill.types";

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
  private attackQueued = false;
  private statusToggleQueued = false;
  private inventoryToggleQueued = false;
  private equipmentToggleQueued = false;
  private questToggleQueued = false;
  private guildToggleQueued = false;
  private queuedSkillSlot: SkillSlotNumber | null = null;
  private isAttached = false;
  private attachedCanvas: HTMLCanvasElement | null = null;
  private pointerDownPos: { x: number; y: number; time: number } | null = null;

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
    } else if (code === "KeyF") {
      if (!event.repeat && !this.pressedCodes.has("KeyF")) {
        this.attackQueued = true;
      }
    } else if (code === "KeyJ") {
      if (!event.repeat && !this.pressedCodes.has("KeyJ")) {
        this.questToggleQueued = true;
      }
    } else if (code === "KeyC") {
      if (!event.repeat && !this.pressedCodes.has("KeyC")) {
        this.statusToggleQueued = true;
      }
    } else if (code === "KeyB") {
      if (!event.repeat && !this.pressedCodes.has("KeyB")) {
        this.inventoryToggleQueued = true;
      }
    } else if (code === "KeyV") {
      if (!event.repeat && !this.pressedCodes.has("KeyV")) {
        this.equipmentToggleQueued = true;
      }
    } else if (code === "KeyG") {
      if (!event.repeat && !this.pressedCodes.has("KeyG")) {
        this.guildToggleQueued = true;
      }
    } else if (code === "Digit1" || code === "Digit2" || code === "Digit3" || code === "Digit4") {
      if (!event.repeat && !this.pressedCodes.has(code)) {
        const slot = Number(code.charAt(5)) as SkillSlotNumber;
        this.queuedSkillSlot = slot;
      }
    }

    this.pressedCodes.add(code);
  };

  private readonly onCanvasPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    this.pointerDownPos = {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    };
  };

  private readonly onCanvasPointerUp = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.pointerDownPos) {
      return;
    }
    const dx = event.clientX - this.pointerDownPos.x;
    const dy = event.clientY - this.pointerDownPos.y;
    const elapsed = performance.now() - this.pointerDownPos.time;
    this.pointerDownPos = null;

    // Distinguish quick left-click (attack) from camera orbit drag (movement >= 6px)
    if (Math.hypot(dx, dy) < 6 && elapsed < 380) {
      this.attackQueued = true;
    }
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

  public attach(canvas?: HTMLCanvasElement): void {
    if (this.isAttached) {
      return;
    }

    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    window.addEventListener("focusin", this.onFocusIn);

    if (canvas) {
      this.attachedCanvas = canvas;
      canvas.addEventListener("pointerdown", this.onCanvasPointerDown);
      canvas.addEventListener("pointerup", this.onCanvasPointerUp);
    }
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

    if (this.attachedCanvas) {
      this.attachedCanvas.removeEventListener("pointerdown", this.onCanvasPointerDown);
      this.attachedCanvas.removeEventListener("pointerup", this.onCanvasPointerUp);
      this.attachedCanvas = null;
    }
    this.resetAll();
    this.isAttached = false;
  }

  public resetAll(): void {
    this.pressedCodes.clear();
    this.jumpQueued = false;
    this.interactQueued = false;
    this.cancelQueued = false;
    this.attackQueued = false;
    this.statusToggleQueued = false;
    this.inventoryToggleQueued = false;
    this.equipmentToggleQueued = false;
    this.questToggleQueued = false;
    this.guildToggleQueued = false;
    this.queuedSkillSlot = null;
    this.pointerDownPos = null;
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

  public consumeAttackPress(): boolean {
    if (!this.attackQueued) {
      return false;
    }
    this.attackQueued = false;
    return true;
  }

  public consumeStatusTogglePress(): boolean {
    if (!this.statusToggleQueued) {
      return false;
    }
    this.statusToggleQueued = false;
    return true;
  }

  public consumeInventoryTogglePress(): boolean {
    if (!this.inventoryToggleQueued) {
      return false;
    }
    this.inventoryToggleQueued = false;
    return true;
  }

  public consumeEquipmentTogglePress(): boolean {
    if (!this.equipmentToggleQueued) {
      return false;
    }
    this.equipmentToggleQueued = false;
    return true;
  }

  public consumeQuestTogglePress(): boolean {
    if (!this.questToggleQueued) {
      return false;
    }
    this.questToggleQueued = false;
    return true;
  }

  public consumeGuildTogglePress(): boolean {
    if (!this.guildToggleQueued) {
      return false;
    }
    this.guildToggleQueued = false;
    return true;
  }

  public consumeSkillSlotPress(): SkillSlotNumber | null {
    if (this.queuedSkillSlot === null) {
      return null;
    }
    const slot = this.queuedSkillSlot;
    this.queuedSkillSlot = null;
    return slot;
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
