import { useEffect, useRef } from "react";
import { GameEngine } from "../game/engine/GameEngine";
import { useGameStore } from "../stores/useGameStore";

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const setEngineStatus = useGameStore((state) => state.setEngineStatus);
  const setSceneInfo = useGameStore((state) => state.setSceneInfo);
  const setTelemetry = useGameStore((state) => state.setTelemetry);
  const setCombat = useGameStore((state) => state.setCombat);
  const setProgression = useGameStore((state) => state.setProgression);
  const setSkills = useGameStore((state) => state.setSkills);
  const toggleStatusPanel = useGameStore((state) => state.toggleStatusPanel);
  const setNearbyNpc = useGameStore((state) => state.setNearbyNpc);
  const setActiveDialogue = useGameStore((state) => state.setActiveDialogue);
  const mouseSensitivity = useGameStore((state) => state.mouseSensitivity);
  const pendingZoneSpawn = useGameStore((state) => state.pendingZoneSpawn);
  const clearPendingZoneSpawn = useGameStore((state) => state.clearPendingZoneSpawn);
  const pendingDialogueChoice = useGameStore((state) => state.pendingDialogueChoice);
  const clearPendingDialogueChoice = useGameStore((state) => state.clearPendingDialogueChoice);
  const pendingDialogueCloseSeq = useGameStore((state) => state.pendingDialogueCloseSeq);
  const pendingAttributeAllocation = useGameStore((state) => state.pendingAttributeAllocation);
  const clearPendingAttributeAllocation = useGameStore(
    (state) => state.clearPendingAttributeAllocation,
  );
  const pendingSkillCast = useGameStore((state) => state.pendingSkillCast);
  const clearPendingSkillCast = useGameStore((state) => state.clearPendingSkillCast);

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
          onReady: (meshCount, colliderCount, npcCount, enemyCount) => {
            setSceneInfo({ meshCount, colliderCount, npcCount, enemyCount });
            setEngineStatus("ready");
          },
          onError: (message) => {
            setEngineStatus("error", message);
          },
          onTelemetry: (telemetry) => {
            setTelemetry(telemetry);
          },
          onCombatChange: (combat) => {
            setCombat(combat);
          },
          onProgressionChange: (progression) => {
            setProgression(progression);
          },
          onSkillsChange: (skills) => {
            setSkills(skills);
          },
          onToggleStatusPanel: () => {
            toggleStatusPanel();
          },
          onNearbyNpcChange: (nearbyNpc) => {
            setNearbyNpc(nearbyNpc);
          },
          onDialogueChange: (dialogue) => {
            setActiveDialogue(dialogue);
            if (!dialogue && document.activeElement instanceof HTMLButtonElement) {
              document.activeElement.blur();
            }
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
      setNearbyNpc(null);
      setActiveDialogue(null);
      instance?.dispose();
      if (engineRef.current === instance) {
        engineRef.current = null;
      }
    };
  }, [
    setEngineStatus,
    setSceneInfo,
    setTelemetry,
    setCombat,
    setProgression,
    setSkills,
    toggleStatusPanel,
    setNearbyNpc,
    setActiveDialogue,
  ]);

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

  useEffect(() => {
    if (!pendingDialogueChoice) {
      return;
    }
    engineRef.current?.selectDialogueChoice(pendingDialogueChoice.choiceId);
    clearPendingDialogueChoice();
  }, [pendingDialogueChoice, clearPendingDialogueChoice]);

  useEffect(() => {
    if (pendingDialogueCloseSeq === 0) {
      return;
    }
    engineRef.current?.closeDialogue();
  }, [pendingDialogueCloseSeq]);

  useEffect(() => {
    if (!pendingAttributeAllocation) {
      return;
    }
    engineRef.current?.allocateAttribute(pendingAttributeAllocation.attribute);
    clearPendingAttributeAllocation();
  }, [pendingAttributeAllocation, clearPendingAttributeAllocation]);

  useEffect(() => {
    if (!pendingSkillCast) {
      return;
    }
    engineRef.current?.castSkillBySlot(pendingSkillCast.slot);
    clearPendingSkillCast();
  }, [pendingSkillCast, clearPendingSkillCast]);

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      aria-label="INFINITE REALM ONLINE 3D World"
      tabIndex={0}
    />
  );
}
