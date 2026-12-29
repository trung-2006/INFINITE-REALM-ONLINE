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
import { DEFAULT_WORLD_CONFIG, type WorldConfig } from "../world/config/WorldConfig";
import type { ZoneId } from "../world/config/ZoneConfig";
import { WorldManager } from "../world/WorldManager";

export interface GameEngineCallbacks {
  readonly onReady?: (meshCount: number, colliderCount: number) => void;
  readonly onError?: (message: string) => void;
  readonly onTelemetry?: (telemetry: GameplayTelemetry) => void;
}

export interface GameEngineOptions {
  readonly worldConfig?: WorldConfig;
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
  private readonly worldManager: WorldManager;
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
    const worldConfig = options.worldConfig ?? DEFAULT_WORLD_CONFIG;
    const baseCharConfig = options.characterConfig ?? DEFAULT_CHARACTER_CONFIG;
    const camConfig = options.cameraConfig ?? DEFAULT_CAMERA_CONFIG;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });

    this.scene = new Scene(this.engine);
    this.physics = new GroundPhysics(0);
    this.worldManager = new WorldManager(this.scene, this.physics, worldConfig);

    const defaultSpawn = this.worldManager.getDefaultSpawn();
    const charConfig: CharacterConfig = {
      ...baseCharConfig,
      spawnPosition: defaultSpawn.position,
    };

    this.character = new PlayerCharacter(
      this.scene,
      charConfig,
      this.worldManager.getShadowGenerator(),
    );
    this.character.setRotationY(defaultSpawn.rotationY);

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

    // Single render loop driving controller, camera follow, world updates, and rendering
    this.engine.runRenderLoop(() => {
      if (this.isDisposed) {
        return;
      }

      const rawDt = this.engine.getDeltaTime() / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsedSeconds += dt;

      const snapshot = this.controller.update(dt);
      const charPos = this.character.getPosition();
      const worldSnapshot = this.worldManager.update(charPos.x, charPos.z, this.elapsedSeconds);
      this.camera.update(charPos, dt);
      this.scene.render();

      this.telemetryAccumulator += dt;
      if (this.telemetryAccumulator >= 0.05) {
        this.telemetryAccumulator = 0;
        const activeZone = worldSnapshot.zone ?? worldSnapshot.map.zones[0];
        const telemetry: GameplayTelemetry = {
          fps: Math.round(this.engine.getFps()),
          mapId: worldSnapshot.map.id,
          mapName: worldSnapshot.map.name,
          zone: {
            id: activeZone?.id ?? "STARTING_CITY",
            name: activeZone?.name ?? "Sanctuary Plaza",
            subtitle: activeZone?.subtitle ?? "Thành Khởi Đầu",
            accentColor: activeZone?.accentColor ?? "#7ad3ff",
          },
          nearbyInteraction: worldSnapshot.nearbyInteraction
            ? {
                id: worldSnapshot.nearbyInteraction.id,
                label: worldSnapshot.nearbyInteraction.label,
                description: worldSnapshot.nearbyInteraction.description,
              }
            : null,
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

    const stats = this.physics.getStats();
    const totalColliders = stats.boxColliderCount + stats.cylinderColliderCount;
    this.callbacks.onReady?.(this.scene.meshes.length, totalColliders);
  }

  public spawnAtZone(zoneId: ZoneId): void {
    if (this.isDisposed) {
      return;
    }
    const spawn = this.worldManager.getSpawnForZone(zoneId);
    if (!spawn) {
      return;
    }
    this.controller.teleportTo(
      spawn.position.x,
      spawn.position.y,
      spawn.position.z,
      spawn.rotationY,
    );
    this.camera.snapToTarget(this.character.getPosition());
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
    this.worldManager.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
