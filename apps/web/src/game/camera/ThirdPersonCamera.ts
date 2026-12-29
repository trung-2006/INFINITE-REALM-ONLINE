import { ArcRotateCamera, Scene, Vector3 } from "@babylonjs/core";
import type { CameraSnapshot } from "../../stores/useGameStore";
import {
  DEFAULT_CAMERA_CONFIG,
  type ThirdPersonCameraConfig,
} from "../character/CharacterConfig";
import type { GroundPhysics } from "../physics/GroundPhysics";

export class ThirdPersonCamera {
  public readonly camera: ArcRotateCamera;
  private readonly config: ThirdPersonCameraConfig;
  private readonly groundPhysics: GroundPhysics;
  private readonly currentTarget: Vector3;
  private readonly targetOffsetY: number;
  private readonly canvas: HTMLCanvasElement;
  private isDisposed = false;

  constructor(
    scene: Scene,
    canvas: HTMLCanvasElement,
    groundPhysics: GroundPhysics,
    initialFocus: Vector3,
    targetOffsetY: number,
    config: ThirdPersonCameraConfig = DEFAULT_CAMERA_CONFIG,
  ) {
    this.config = config;
    this.groundPhysics = groundPhysics;
    this.targetOffsetY = targetOffsetY;
    this.canvas = canvas;
    this.currentTarget = new Vector3(
      initialFocus.x,
      initialFocus.y + targetOffsetY,
      initialFocus.z,
    );

    this.camera = new ArcRotateCamera(
      "thirdPersonCamera",
      config.initialAlpha,
      config.initialBeta,
      config.initialRadius,
      this.currentTarget.clone(),
      scene,
    );

    // Prevent keyboard arrows from interfering with WASD character control
    this.camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");

    // Disable panning so mouse right-drag cannot detach camera from player
    this.camera.panningSensibility = 0;

    // Vertical angle and distance limits
    this.camera.lowerBetaLimit = config.lowerBetaLimit;
    this.camera.upperBetaLimit = config.upperBetaLimit + 0.16;
    this.camera.lowerRadiusLimit = config.lowerRadiusLimit;
    this.camera.upperRadiusLimit = config.upperRadiusLimit;
    this.camera.wheelPrecision = config.wheelPrecision;
    this.camera.minZ = 0.15;
    this.camera.inertia = 0.72;

    this.setMouseSensitivity(1.0);
    this.camera.attachControl(canvas, true);
  }

  public setMouseSensitivity(multiplier: number): void {
    const safeMultiplier = Math.min(2.5, Math.max(0.4, multiplier));
    const sensibility = this.config.baseAngularSensibility / safeMultiplier;
    this.camera.angularSensibilityX = sensibility;
    this.camera.angularSensibilityY = sensibility;
  }

  public update(characterPosition: Vector3, dt: number): void {
    if (this.isDisposed) {
      return;
    }

    const desiredTarget = new Vector3(
      characterPosition.x,
      characterPosition.y + this.targetOffsetY,
      characterPosition.z,
    );
    const lerpFactor = 1 - Math.exp(-this.config.followLerpSpeed * dt);
    Vector3.LerpToRef(this.currentTarget, desiredTarget, lerpFactor, this.currentTarget);
    this.camera.target.copyFrom(this.currentTarget);

    this.enforceGroundClearance();
  }

  public snapToTarget(characterPosition: Vector3): void {
    if (this.isDisposed) {
      return;
    }
    this.currentTarget.set(
      characterPosition.x,
      characterPosition.y + this.targetOffsetY,
      characterPosition.z,
    );
    this.camera.target.copyFrom(this.currentTarget);
    this.enforceGroundClearance();
  }

  public getHorizontalForward(): Vector3 {
    const forward = this.currentTarget.subtract(this.camera.position);
    forward.y = 0;
    if (forward.lengthSquared() < 1e-6) {
      return new Vector3(0, 0, 1);
    }
    return forward.normalize();
  }

  public getHorizontalRight(): Vector3 {
    const forward = this.getHorizontalForward();
    return Vector3.Cross(Vector3.Up(), forward).normalize();
  }

  public getSnapshot(): CameraSnapshot {
    return {
      alpha: this.camera.alpha,
      beta: this.camera.beta,
      radius: this.camera.radius,
    };
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.camera.detachControl();
    this.camera.dispose();
    this.isDisposed = true;
    void this.canvas;
  }

  private enforceGroundClearance(): void {
    const radius = Math.max(0.1, this.camera.radius);
    const horiz = radius * Math.sin(this.camera.beta);
    const camX = this.currentTarget.x + horiz * Math.cos(this.camera.alpha);
    const camZ = this.currentTarget.z + horiz * Math.sin(this.camera.alpha);
    const camY = this.currentTarget.y + radius * Math.cos(this.camera.beta);

    const surfaceY = this.groundPhysics.getSurfaceHeightForCamera(camX, camZ);
    const minAllowedY = surfaceY + this.config.minGroundClearance;

    if (camY < minAllowedY) {
      const minCosBeta = Math.min(1, Math.max(-1, (minAllowedY - this.currentTarget.y) / radius));
      const maxAllowedBeta = Math.acos(minCosBeta);
      if (this.camera.beta > maxAllowedBeta) {
        this.camera.beta = Math.max(this.config.lowerBetaLimit, maxAllowedBeta);
      }
    }
  }
}
