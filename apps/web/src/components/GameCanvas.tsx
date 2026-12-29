import { useEffect, useRef } from "react";
import { GameEngine } from "../game/engine/GameEngine";
import { useGameStore } from "../stores/useGameStore";

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const setEngineStatus = useGameStore((state) => state.setEngineStatus);
  const setSceneInfo = useGameStore((state) => state.setSceneInfo);
  const setTelemetry = useGameStore((state) => state.setTelemetry);
  const mouseSensitivity = useGameStore((state) => state.mouseSensitivity);
  const pendingZoneSpawn = useGameStore((state) => state.pendingZoneSpawn);
  const clearPendingZoneSpawn = useGameStore((state) => state.clearPendingZoneSpawn);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    let instance: GameEngine | null = null;
    try {
      const initialSensitivity = useGameStore.getState().mouseSensitivity;
      instance = new GameEngine(canvas, {
        initialMouseSensitivity: initialSensitivity,
        callbacks: {
          onReady: (meshCount, colliderCount) => {
            setSceneInfo({ meshCount, colliderCount });
            setEngineStatus("ready");
          },
          onError: (message) => {
            setEngineStatus("error", message);
          },
          onTelemetry: (telemetry) => {
            setTelemetry(telemetry);
          },
        },
      });
      engineRef.current = instance;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Babylon.js error";
      console.error("[web] Failed to initialize GameEngine:", error);
      setEngineStatus("error", message);
      instance?.dispose();
      engineRef.current = null;
      return undefined;
    }

    return () => {
      instance?.dispose();
      if (engineRef.current === instance) {
        engineRef.current = null;
      }
    };
  }, [setEngineStatus, setSceneInfo, setTelemetry]);

  useEffect(() => {
    engineRef.current?.setMouseSensitivity(mouseSensitivity);
  }, [mouseSensitivity]);

  useEffect(() => {
    if (!pendingZoneSpawn) {
      return;
    }
    engineRef.current?.spawnAtZone(pendingZoneSpawn);
    clearPendingZoneSpawn();
  }, [pendingZoneSpawn, clearPendingZoneSpawn]);

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      aria-label="INFINITE REALM ONLINE 3D World"
      tabIndex={0}
    />
  );
}
