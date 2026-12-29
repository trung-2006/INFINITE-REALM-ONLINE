import { create } from "zustand";
import type { ZoneId } from "../game/world/config/ZoneConfig";

export type EngineStatus = "idle" | "ready" | "error";

export type CharacterAnimationState = "IDLE" | "WALK" | "RUN" | "JUMP" | "FALL";

export interface SceneInfo {
  meshCount: number;
  colliderCount?: number;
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

export interface ZoneSnapshot {
  id: ZoneId;
  name: string;
  subtitle: string;
  accentColor: string;
}

export interface InteractionPromptSnapshot {
  id: string;
  label: string;
  description: string;
}

export interface GameplayTelemetry {
  fps: number;
  mapId: string;
  mapName: string;
  zone: ZoneSnapshot;
  nearbyInteraction: InteractionPromptSnapshot | null;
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
  mapId: "floor_01_aethelgard",
  mapName: "Aethelgard — Floor 1",
  zone: {
    id: "STARTING_CITY",
    name: "Sanctuary Plaza",
    subtitle: "Thành Khởi Đầu · Tầng 1",
    accentColor: "#7ad3ff",
  },
  nearbyInteraction: null,
  position: { x: 0, y: 0, z: -7 },
  rotationYDeg: 0,
  horizontalSpeed: 0,
  verticalVelocity: 0,
  isGrounded: true,
  isRunning: false,
  animationState: "IDLE",
  camera: { alpha: -Math.PI / 2, beta: 1.15, radius: 7.2 },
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
  pendingZoneSpawn: ZoneId | null;
  setEngineStatus: (status: EngineStatus, error?: string) => void;
  setSceneInfo: (info: SceneInfo) => void;
  toggleDebug: () => void;
  setDebugEnabled: (enabled: boolean) => void;
  setMouseSensitivity: (sensitivity: number) => void;
  setTelemetry: (telemetry: GameplayTelemetry) => void;
  requestSpawnAtZone: (zoneId: ZoneId) => void;
  clearPendingZoneSpawn: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  engineStatus: "idle",
  engineError: null,
  sceneInfo: { meshCount: 0, colliderCount: 0 },
  debugEnabled: true,
  mouseSensitivity: 1.0,
  telemetry: DEFAULT_TELEMETRY,
  pendingZoneSpawn: null,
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
  requestSpawnAtZone: (zoneId) => set({ pendingZoneSpawn: zoneId }),
  clearPendingZoneSpawn: () => set({ pendingZoneSpawn: null }),
}));
