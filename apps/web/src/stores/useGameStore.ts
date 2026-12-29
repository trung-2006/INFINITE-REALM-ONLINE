import { create } from "zustand";

export type EngineStatus = "idle" | "ready" | "error";

export type CharacterAnimationState = "IDLE" | "WALK" | "RUN" | "JUMP" | "FALL";

export interface SceneInfo {
  meshCount: number;
}

export interface Vector3Snapshot {
  x: number;
  y: number;
  z: number;
}

export interface CameraSnapshot {
  alpha: number;
  beta: number;
  radius: number;
}

export interface ActiveKeysSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  jump: boolean;
}

export interface GameplayTelemetry {
  fps: number;
  position: Vector3Snapshot;
  rotationYDeg: number;
  horizontalSpeed: number;
  verticalVelocity: number;
  isGrounded: boolean;
  isRunning: boolean;
  animationState: CharacterAnimationState;
  camera: CameraSnapshot;
  activeKeys: ActiveKeysSnapshot;
}

const DEFAULT_TELEMETRY: GameplayTelemetry = {
  fps: 0,
  position: { x: 0, y: 0, z: 0 },
  rotationYDeg: 0,
  horizontalSpeed: 0,
  verticalVelocity: 0,
  isGrounded: true,
  isRunning: false,
  animationState: "IDLE",
  camera: { alpha: -Math.PI / 2, beta: 1.12, radius: 7.2 },
  activeKeys: {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false,
    jump: false,
  },
};

interface GameStore {
  engineStatus: EngineStatus;
  engineError: string | null;
  sceneInfo: SceneInfo;
  debugEnabled: boolean;
  mouseSensitivity: number;
  telemetry: GameplayTelemetry;
  setEngineStatus: (status: EngineStatus, error?: string) => void;
  setSceneInfo: (info: SceneInfo) => void;
  toggleDebug: () => void;
  setDebugEnabled: (enabled: boolean) => void;
  setMouseSensitivity: (sensitivity: number) => void;
  setTelemetry: (telemetry: GameplayTelemetry) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  engineStatus: "idle",
  engineError: null,
  sceneInfo: { meshCount: 0 },
  debugEnabled: true,
  mouseSensitivity: 1.0,
  telemetry: DEFAULT_TELEMETRY,
  setEngineStatus: (status, error) =>
    set({
      engineStatus: status,
      engineError: error ?? null,
    }),
  setSceneInfo: (info) => set({ sceneInfo: info }),
  toggleDebug: () => set((state) => ({ debugEnabled: !state.debugEnabled })),
  setDebugEnabled: (enabled) => set({ debugEnabled: enabled }),
  setMouseSensitivity: (sensitivity) =>
    set({ mouseSensitivity: Math.min(2.5, Math.max(0.4, sensitivity)) }),
  setTelemetry: (telemetry) => set({ telemetry }),
}));
