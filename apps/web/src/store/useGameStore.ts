import { create } from "zustand";

export type EngineStatus = "idle" | "ready" | "error";

interface SceneInfo {
  meshCount: number;
}

interface GameStore {
  engineStatus: EngineStatus;
  engineError: string | null;
  sceneInfo: SceneInfo;
  setEngineStatus: (status: EngineStatus, error?: string) => void;
  setSceneInfo: (info: SceneInfo) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  engineStatus: "idle",
  engineError: null,
  sceneInfo: { meshCount: 0 },
  setEngineStatus: (status, error) =>
    set({
      engineStatus: status,
      engineError: error ?? null,
    }),
  setSceneInfo: (info) => set({ sceneInfo: info }),
}));
