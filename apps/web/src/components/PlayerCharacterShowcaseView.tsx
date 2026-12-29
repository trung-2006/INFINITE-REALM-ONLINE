import { useEffect, useRef, useState } from "react";
import {
  PLAYER_SHOWCASE_ANIMATIONS,
  PlayerCharacterShowcaseScene,
  type PlayerShowcaseSnapshot,
  type ShowcaseCameraPreset,
} from "../game/assets/showcase/PlayerCharacterShowcaseScene";
import type { EquipmentSlotType } from "../game/equipment/types/Equipment.types";

interface PlayerCharacterShowcaseViewProps {
  readonly onBackToGame: () => void;
}

const SLOTS: readonly EquipmentSlotType[] = [
  "WEAPON",
  "HELMET",
  "CHEST",
  "GLOVES",
  "BOOTS",
  "ACCESSORY",
];

const CAMERA_PRESETS: readonly { readonly id: ShowcaseCameraPreset; readonly label: string }[] = [
  { id: "FRONT", label: "Front" },
  { id: "BACK", label: "Back" },
  { id: "SIDE_LEFT", label: "Left" },
  { id: "SIDE_RIGHT", label: "Right" },
  { id: "CLOSEUP", label: "Face" },
];

export function PlayerCharacterShowcaseView({ onBackToGame }: PlayerCharacterShowcaseViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<PlayerCharacterShowcaseScene | null>(null);
  const [snap, setSnap] = useState<PlayerShowcaseSnapshot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const showcase = new PlayerCharacterShowcaseScene(canvas, (next) => setSnap(next));
    sceneRef.current = showcase;
    setSnap(showcase.getSnapshot());
    return () => {
      showcase.dispose();
      sceneRef.current = null;
    };
  }, []);

  const runPreflight = async () => {
    if (!sceneRef.current || busy) return;
    setBusy(true);
    try {
      await sceneRef.current.runPreflightBugfixTests();
    } finally {
      setBusy(false);
    }
  };

  const runBenchmark = async () => {
    if (!sceneRef.current || busy) return;
    setBusy(true);
    try {
      await sceneRef.current.runLoadUnloadBenchmark(20);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="game-viewport" style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden" }}>
      <canvas
        ref={canvasRef}
        className="game-canvas"
        style={{ width: "100%", height: "100%", display: "block" }}
      />

      {/* Top-Left Compact Status Badge */}
      <section
        className="hud-card hud-top-left"
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          zIndex: 10,
          width: 295,
          pointerEvents: "auto",
          background: "rgba(9, 15, 30, 0.84)",
        }}
      >
        <div className="hud-title-row">
          <div>
            <p className="hud-eyebrow">TASK 019-B · MAIN ANIME PLAYER</p>
            <h2 style={{ fontSize: "1.02rem", margin: 0 }}>Aethelgard Swordsman</h2>
          </div>
          <span
            className="badge"
            style={{
              background: snap?.status === "ready" ? "rgba(34,197,94,0.22)" : "rgba(250,204,21,0.2)",
              color: snap?.status === "ready" ? "#86efac" : "#fde047",
            }}
          >
            {snap?.status === "ready" ? `${snap.fps} FPS` : "LOADING"}
          </span>
        </div>

        <div style={{ fontSize: "0.75rem", color: "#cbd5e1", marginTop: 8, lineHeight: 1.48 }}>
          <div>
            Model: <strong>anime_swordsman_player.glb</strong> (CC0-1.0)
          </div>
          <div>
            Load: <strong>{snap?.loadTimeMs ?? 0} ms</strong> · Tris: <strong>24,858</strong> ·{" "}
            <strong>1K PBR</strong>
          </div>
          <div>
            Profile: <strong>{snap?.skeletonProfile ?? "NONE"}</strong> ({snap?.mappedBones ?? 0}{" "}
            bones · {snap?.boneAttachedSockets ?? 0}/8 sockets)
          </div>
          <div>
            Clips: <strong>{snap?.availableClips.length ?? 0}/11</strong> · Active:{" "}
            <strong>{snap?.activeAnimation ?? "IDLE"}</strong>
          </div>
          <div>
            Scene: <strong>{snap?.diagnostics.sceneMeshCount ?? 0}</strong> meshes ·{" "}
            <strong>{snap?.diagnostics.sceneMaterialCount ?? 0}</strong> mats ·{" "}
            <strong>{snap?.diagnostics.sceneTextureCount ?? 0}</strong> tex ·{" "}
            <strong>{snap?.diagnostics.sceneSkeletonCount ?? 0}</strong> skel
          </div>
        </div>

        {snap?.preflightResults && (
          <div
            style={{
              marginTop: 8,
              padding: "6px 8px",
              borderRadius: 6,
              background: snap.preflightResults.allPassed
                ? "rgba(22,163,74,0.18)"
                : "rgba(220,38,38,0.22)",
              fontSize: "0.72rem",
              color: "#e2e8f0",
            }}
          >
            <strong>
              Pre-Flight 3 Fixes: {snap.preflightResults.allPassed ? "3/3 PASS" : "FAIL"}
            </strong>
          </div>
        )}

        {snap?.loadUnloadBenchmark && (
          <div
            style={{
              marginTop: 6,
              padding: "6px 8px",
              borderRadius: 6,
              background: snap.loadUnloadBenchmark.zeroLeakVerified
                ? "rgba(22,163,74,0.18)"
                : "rgba(220,38,38,0.22)",
              fontSize: "0.72rem",
              color: "#e2e8f0",
            }}
          >
            <strong>
              20x Load/Unload: {snap.loadUnloadBenchmark.zeroLeakVerified ? "0 LEAK PASS" : "LEAK"}
            </strong>{" "}
            ({snap.loadUnloadBenchmark.avgCycleMs} ms/cycle)
          </div>
        )}
      </section>

      {/* Top-Right Interactive Controls (Unobstructed Center Frame) */}
      <section
        className="hud-card hud-top-right"
        style={{
          position: "absolute",
          top: 16,
          right: 16,
          zIndex: 10,
          width: 325,
          pointerEvents: "auto",
          background: "rgba(9, 15, 30, 0.86)",
        }}
      >
        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, marginBottom: 4 }}>
          CAMERA &amp; PBR LIGHTING
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {CAMERA_PRESETS.map((c) => (
            <button
              key={c.id}
              type="button"
              className="btn"
              style={{
                padding: "4px 8px",
                fontSize: "0.72rem",
                background:
                  snap?.cameraPreset === c.id && !snap?.turntableActive
                    ? "rgba(56,189,248,0.34)"
                    : undefined,
              }}
              onClick={() => sceneRef.current?.setCameraPreset(c.id)}
            >
              {c.label}
            </button>
          ))}
          <button
            type="button"
            className="btn"
            style={{
              padding: "4px 8px",
              fontSize: "0.72rem",
              background: snap?.turntableActive ? "rgba(56,189,248,0.34)" : undefined,
            }}
            onClick={() => sceneRef.current?.setTurntable(!(snap?.turntableActive ?? false))}
          >
            360°
          </button>
        </div>

        <div style={{ display: "flex", gap: 5, marginTop: 6 }}>
          <button
            type="button"
            className="btn"
            style={{
              flex: 1,
              padding: "4px 8px",
              fontSize: "0.72rem",
              background:
                snap?.lightingPreset === "DAYLIGHT" ? "rgba(250,204,21,0.28)" : undefined,
            }}
            onClick={() => sceneRef.current?.setLightingPreset("DAYLIGHT")}
          >
            Daylight PBR
          </button>
          <button
            type="button"
            className="btn"
            style={{
              flex: 1,
              padding: "4px 8px",
              fontSize: "0.72rem",
              background:
                snap?.lightingPreset === "DUNGEON" ? "rgba(168,85,247,0.34)" : undefined,
            }}
            onClick={() => sceneRef.current?.setLightingPreset("DUNGEON")}
          >
            Dungeon PBR
          </button>
        </div>

        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, margin: "8px 0 4px" }}>
          11 SKELETAL ANIMATIONS (CROSSFADE)
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {PLAYER_SHOWCASE_ANIMATIONS.map((anim) => (
            <button
              key={anim}
              type="button"
              className="btn"
              style={{
                padding: "3px 7px",
                fontSize: "0.7rem",
                background: snap?.activeAnimation === anim ? "rgba(56,189,248,0.36)" : undefined,
              }}
              onClick={() => sceneRef.current?.playAnimation(anim)}
            >
              {anim}
            </button>
          ))}
        </div>

        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, margin: "8px 0 4px" }}>
          6 EQUIPMENT SLOTS
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {SLOTS.map((slot) => {
            const on = snap?.equippedSlots.includes(slot) ?? false;
            return (
              <button
                key={slot}
                type="button"
                className="btn"
                style={{
                  padding: "3px 7px",
                  fontSize: "0.7rem",
                  background: on ? "rgba(34,197,94,0.28)" : undefined,
                }}
                onClick={() => sceneRef.current?.toggleSlotEquipped(slot)}
              >
                {slot}
              </button>
            );
          })}
          <button
            type="button"
            className="btn"
            style={{ padding: "3px 7px", fontSize: "0.7rem" }}
            onClick={() => sceneRef.current?.equipAllSlots()}
          >
            Equip All
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: "3px 7px", fontSize: "0.7rem" }}
            onClick={() => sceneRef.current?.unequipAllSlots()}
          >
            Unequip All
          </button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 8 }}>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 8px", fontSize: "0.72rem" }}
            onClick={() =>
              sceneRef.current?.setDamageReaction(!(snap?.damageReactionActive ?? false))
            }
          >
            Hit Flash: {snap?.damageReactionActive ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            style={{ padding: "4px 8px", fontSize: "0.72rem" }}
            onClick={() => void runPreflight()}
          >
            Pre-Flight Fixes
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            style={{ padding: "4px 8px", fontSize: "0.72rem" }}
            onClick={() => void runBenchmark()}
          >
            20x Load/Unload
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 8px", fontSize: "0.72rem" }}
            onClick={onBackToGame}
          >
            Game World
          </button>
        </div>
      </section>
    </main>
  );
}
