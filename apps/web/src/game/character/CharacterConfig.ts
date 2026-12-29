export type CharacterModelType = "procedural" | "gltf";

export interface CharacterConfig {
  readonly modelType: CharacterModelType;
  readonly gltfUrl?: string;
  readonly spawnPosition: { readonly x: number; readonly y: number; readonly z: number };
  readonly walkSpeed: number;
  readonly runSpeed: number;
  readonly acceleration: number;
  readonly deceleration: number;
  readonly airControl: number;
  readonly rotationSpeed: number;
  readonly jumpVelocity: number;
  readonly gravity: number;
  readonly maxFallSpeed: number;
  readonly groundedEpsilon: number;
  readonly colliderRadius: number;
  readonly worldBoundsRadius: number;
  readonly cameraTargetOffsetY: number;
}

export interface ThirdPersonCameraConfig {
  readonly initialAlpha: number;
  readonly initialBeta: number;
  readonly initialRadius: number;
  readonly lowerBetaLimit: number;
  readonly upperBetaLimit: number;
  readonly lowerRadiusLimit: number;
  readonly upperRadiusLimit: number;
  readonly baseAngularSensibility: number;
  readonly wheelPrecision: number;
  readonly followLerpSpeed: number;
  readonly minGroundClearance: number;
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  modelType: "procedural",
  spawnPosition: { x: 0, y: 0, z: 0 },
  walkSpeed: 4.8,
  runSpeed: 8.6,
  acceleration: 18.0,
  deceleration: 20.0,
  airControl: 0.65,
  rotationSpeed: 12.0,
  jumpVelocity: 8.5,
  gravity: -22.0,
  maxFallSpeed: -30.0,
  groundedEpsilon: 0.03,
  colliderRadius: 0.35,
  worldBoundsRadius: 38.0,
  cameraTargetOffsetY: 1.5,
};

export const DEFAULT_CAMERA_CONFIG: ThirdPersonCameraConfig = {
  initialAlpha: -Math.PI / 2,
  initialBeta: 1.15,
  initialRadius: 7.2,
  lowerBetaLimit: 0.28,
  upperBetaLimit: Math.PI / 2 - 0.04,
  lowerRadiusLimit: 3.2,
  upperRadiusLimit: 14.0,
  baseAngularSensibility: 550,
  wheelPrecision: 24,
  followLerpSpeed: 14.0,
  minGroundClearance: 0.45,
};
