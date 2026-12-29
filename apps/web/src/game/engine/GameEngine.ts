import { Engine, Scene } from "@babylonjs/core";
import type { GameplayTelemetry } from "../../stores/useGameStore";
import { ThirdPersonCamera } from "../camera/ThirdPersonCamera";
import { CharacterAnimator } from "../character/CharacterAnimator";
import {
  DEFAULT_CAMERA_CONFIG,
  DEFAULT_CHARACTER_CONFIG,
  type CharacterConfig,
  type ThirdPersonCameraConfig,
} from "../character/CharacterConfig";
import { CharacterController } from "../character/CharacterController";
import { PlayerCharacter } from "../character/PlayerCharacter";
import { InputManager } from "../input/InputManager";
import { GroundPhysics } from "../physics/GroundPhysics";
import { createWorldScene, type WorldSceneHandles } from "../scene/WorldScene";

export interface GameEngineCallbacks {
  readonly onReady?: (meshCount: number) => void;
  readonly onError?: (message: string) => void;
  readonly onTelemetry?: (telemetry: GameplayTelemetry) => void;
}

export interface GameEngineOptions {
  readonly characterConfig?: CharacterConfig;
  readonly cameraConfig?: ThirdPersonCameraConfig;
  readonly callbacks?: GameEngineCallbacks;
  readonly initialMouseSensitivity?: number;
}

export class GameEngine {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly input: InputManager;
  private readonly physics: GroundPhysics;
  private readonly world: WorldSceneHandles;
  private readonly character: PlayerCharacter;
  private readonly camera: ThirdPersonCamera;
  private readonly controller: CharacterController;
  private readonly callbacks: GameEngineCallbacks;

  private isDisposed = false;
  private elapsedSeconds = 0;
  private telemetryAccumulator = 0;
  private lastTelemetry: GameplayTelemetry | null = null;

  private readonly handleResize = (): void => {
    if (!this.isDisposed) {
      this.engine.resize();
    }
  };

  constructor(canvas: HTMLCanvasElement, options: GameEngineOptions = {}) {
    this.callbacks = options.callbacks ?? {};
    const charConfig = options.characterConfig ?? DEFAULT_CHARACTER_CONFIG;
    const camConfig = options.cameraConfig ?? DEFAULT_CAMERA_CONFIG;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });

    this.scene = new Scene(this.engine);
    this.physics = new GroundPhysics(0);
    this.world = createWorldScene(this.scene, this.physics);

    this.character = new PlayerCharacter(this.scene, charConfig, this.world.shadowGenerator);
    this.camera = new ThirdPersonCamera(
      this.scene,
      canvas,
      this.physics,
      this.character.getPosition(),
      charConfig.cameraTargetOffsetY,
      camConfig,
    );

    if (options.initialMouseSensitivity !== undefined) {
      this.camera.setMouseSensitivity(options.initialMouseSensitivity);
    }

    this.input = new InputManager();
    this.input.attach();

    this.controller = new CharacterController(
      this.character,
      this.input,
      this.camera,
      this.physics,
      new CharacterAnimator(),
    );

    window.addEventListener("resize", this.handleResize);

    // Single render loop driving simulation, camera follow, ambient motion, and rendering
    this.engine.runRenderLoop(() => {
      if (this.isDisposed) {
        return;
      }

      const rawDt = this.engine.getDeltaTime() / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsedSeconds += dt;

      const snapshot = this.controller.update(dt);
      this.camera.update(this.character.getPosition(), dt);
      this.world.updateAmbient(this.elapsedSeconds);
      this.scene.render();

      this.telemetryAccumulator += dt;
      if (this.telemetryAccumulator >= 0.05) {
        this.telemetryAccumulator = 0;
        const telemetry: GameplayTelemetry = {
          fps: Math.round(this.engine.getFps()),
          position: snapshot.position,
          rotationYDeg: snapshot.rotationYDeg,
          horizontalSpeed: snapshot.horizontalSpeed,
          verticalVelocity: snapshot.verticalVelocity,
          isGrounded: snapshot.isGrounded,
          isRunning: snapshot.isRunning,
          animationState: snapshot.animationState,
          camera: this.camera.getSnapshot(),
          activeKeys: snapshot.input.keys,
        };
        this.lastTelemetry = telemetry;
        this.callbacks.onTelemetry?.(telemetry);
      }
    });

    this.callbacks.onReady?.(this.scene.meshes.length);
  }

  public setMouseSensitivity(multiplier: number): void {
    if (!this.isDisposed) {
      this.camera.setMouseSensitivity(multiplier);
    }
  }

  public getLatestTelemetry(): GameplayTelemetry | null {
    return this.lastTelemetry;
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;

    window.removeEventListener("resize", this.handleResize);
    this.engine.stopRenderLoop();
    this.input.dispose();
    this.camera.dispose();
    this.character.dispose();
    this.world.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
