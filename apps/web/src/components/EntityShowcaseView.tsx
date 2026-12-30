import { useEffect, useRef, useState } from "react";
import {
  ENTITY_SHOWCASE_OPTIONS,
  EntityShowcaseScene,
  type EntityShowcaseCameraPreset,
  type EntityShowcaseSnapshot,
} from "../game/assets/showcase/EntityShowcaseScene";

interface EntityShowcaseViewProps {
  readonly onBackToGame: () => void;
}

const CAMERA_PRESETS: readonly { readonly id: EntityShowcaseCameraPreset; readonly label: string }[] = [
  { id: "FRONT", label: "Front" },
  { id: "BACK", label: "Back" },
  { id: "LEFT", label: "Left" },
  { id: "RIGHT", label: "Right" },
];

export function EntityShowcaseView({ onBackToGame }: EntityShowcaseViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<EntityShowcaseScene | null>(null);
  const [snap, setSnap] = useState<EntityShowcaseSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const showcase = new EntityShowcaseScene(canvas, (next) => setSnap(next));
    sceneRef.current = showcase;
    setSnap(showcase.getSnapshot());
    return () => {
      showcase.dispose();
      sceneRef.current = null;
    };
  }, []);

  return (
    <main
      className="game-viewport"
      style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden" }}
    >
      <canvas
        ref={canvasRef}
        className="game-canvas"
        style={{ width: "100%", height: "100%", display: "block" }}
      />

      {/* Top-Left Entity Metadata & Diagnostics Card */}
      <section
        className="hud-card hud-top-left"
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          zIndex: 10,
          width: 318,
          pointerEvents: "auto",
          background: "rgba(9, 15, 30, 0.86)",
        }}
      >
        <div className="hud-title-row">
          <div>
            <p className="hud-eyebrow">TASK 019-C · ENTITY SHOWCASE</p>
            <h2 style={{ fontSize: "1.0rem", margin: 0 }}>
              {snap?.activeLabel ?? "Loading Entity..."}
            </h2>
          </div>
          <span
            className="badge"
            style={{
              background:
                snap?.status === "ready" ? "rgba(34,197,94,0.22)" : "rgba(250,204,21,0.2)",
              color: snap?.status === "ready" ? "#86efac" : "#fde047",
            }}
          >
            {snap?.status === "ready" ? `${snap.fps} FPS` : "LOADING"}
          </span>
        </div>

        <div style={{ fontSize: "0.74rem", color: "#cbd5e1", marginTop: 8, lineHeight: 1.5 }}>
          <div>
            Asset ID: <strong>{snap?.activeAssetId}</strong> ({snap?.activeRole})
          </div>
          <div>
            License: <strong>{snap?.license}</strong> · Load:{" "}
            <strong>{snap?.loadTimeMs ?? 0} ms</strong>
          </div>
          <div>
            Triangles: <strong>{(snap?.polygonCount ?? 0).toLocaleString()}</strong> · Bones:{" "}
            <strong>{snap?.boneCount ?? 0}</strong> · Mats: <strong>{snap?.materialCount ?? 0}</strong>
          </div>
          <div>
            Textures: <strong>{snap?.textureSummary}</strong>
          </div>
          <div>
            Clips ({snap?.availableClips.length ?? 0}):{" "}
            <strong>{snap?.availableClips.join(", ") || "—"}</strong>
          </div>
          <div>
            Scene: <strong>{snap?.drawCalls ?? 0}</strong> DC ·{" "}
            <strong>{snap?.sceneMeshCount ?? 0}</strong> meshes ·{" "}
            <strong>{snap?.sceneSkeletonCount ?? 0}</strong> skel ·{" "}
            <strong>{snap?.sceneAnimationGroupCount ?? 0}</strong> anims
          </div>
        </div>

        <div style={{ marginTop: 8, fontSize: "0.68rem", color: "#94a3b8", lineHeight: 1.38 }}>
          {snap?.source}
        </div>

        <div style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn"
            style={{ width: "100%", padding: "6px 10px", fontSize: "0.76rem" }}
            onClick={onBackToGame}
          >
            ← Quay lại Aethelgard
          </button>
        </div>
      </section>

      {/* Top-Right Interactive Controls: 7 Entities, Animations, Debug, Lighting */}
      <section
        className="hud-card hud-top-right"
        style={{
          position: "absolute",
          top: 16,
          right: 16,
          zIndex: 10,
          width: 332,
          pointerEvents: "auto",
          background: "rgba(9, 15, 30, 0.88)",
        }}
      >
        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, marginBottom: 4 }}>
          7 PRODUCTION ENTITIES (3 NPC · 3 MONSTER · 1 BOSS)
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {ENTITY_SHOWCASE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="btn"
              style={{
                textAlign: "left",
                padding: "5px 8px",
                fontSize: "0.73rem",
                background:
                  snap?.activeAssetId === opt.id ? "rgba(56,189,248,0.34)" : undefined,
              }}
              onClick={() => void sceneRef.current?.selectEntity(opt.id)}
            >
              <span style={{ opacity: 0.72, marginRight: 6 }}>[{opt.role}]</span>
              {opt.label}
            </button>
          ))}
        </div>

        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, margin: "8px 0 4px" }}>
          REAL SKELETAL ANIMATION CLIPS
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {(snap?.availableClips ?? []).map((clip) => (
            <button
              key={clip}
              type="button"
              className="btn"
              style={{
                padding: "3px 7px",
                fontSize: "0.7rem",
                background: snap?.activeClip === clip ? "rgba(34,197,94,0.32)" : undefined,
              }}
              onClick={() => sceneRef.current?.playClip(clip)}
            >
              {clip}
            </button>
          ))}
        </div>

        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, margin: "8px 0 4px" }}>
          CAMERA &amp; LIGHTING
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {CAMERA_PRESETS.map((c) => (
            <button
              key={c.id}
              type="button"
              className="btn"
              style={{
                padding: "3px 8px",
                fontSize: "0.71rem",
                background:
                  snap?.cameraPreset === c.id && !snap?.turntable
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
              padding: "3px 8px",
              fontSize: "0.71rem",
              background: snap?.turntable ? "rgba(56,189,248,0.34)" : undefined,
            }}
            onClick={() => sceneRef.current?.setTurntable(!(snap?.turntable ?? false))}
          >
            360°
          </button>
          <button
            type="button"
            className="btn"
            style={{
              padding: "3px 8px",
              fontSize: "0.71rem",
              background: snap?.lighting === "DAYLIGHT" ? "rgba(250,204,21,0.28)" : undefined,
            }}
            onClick={() =>
              sceneRef.current?.setLighting(snap?.lighting === "DAYLIGHT" ? "DUNGEON" : "DAYLIGHT")
            }
          >
            {snap?.lighting === "DAYLIGHT" ? "Daylight" : "Dungeon"}
          </button>
        </div>

        <div style={{ fontSize: "0.72rem", color: "#93c5fd", fontWeight: 700, margin: "8px 0 4px" }}>
          DEBUG &amp; COMBAT VISUALS
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          <button
            type="button"
            className="btn"
            style={{
              padding: "3px 7px",
              fontSize: "0.7rem",
              background: snap?.wireframe ? "rgba(250,204,21,0.32)" : undefined,
            }}
            onClick={() => sceneRef.current?.setWireframe(!(snap?.wireframe ?? false))}
          >
            Wireframe: {snap?.wireframe ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="btn"
            style={{
              padding: "3px 7px",
              fontSize: "0.7rem",
              background: snap?.showSkeleton ? "rgba(56,189,248,0.34)" : undefined,
            }}
            onClick={() => sceneRef.current?.setShowSkeleton(!(snap?.showSkeleton ?? false))}
          >
            Skeleton: {snap?.showSkeleton ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="btn"
            style={{
              padding: "3px 7px",
              fontSize: "0.7rem",
              background: snap?.showBoundingBox ? "rgba(168,85,247,0.34)" : undefined,
            }}
            onClick={() => sceneRef.current?.setShowBoundingBox(!(snap?.showBoundingBox ?? false))}
          >
            BBox: {snap?.showBoundingBox ? "ON" : "OFF"}
          </button>
          {snap?.activeRole !== "NPC" && (
            <button
              type="button"
              className="btn"
              style={{
                padding: "3px 7px",
                fontSize: "0.7rem",
                background: snap?.hitFlash ? "rgba(239,68,68,0.38)" : undefined,
              }}
              onClick={() => sceneRef.current?.setHitFlash(!(snap?.hitFlash ?? false))}
            >
              Hit Flash: {snap?.hitFlash ? "ON" : "OFF"}
            </button>
          )}
        </div>

        {snap?.activeRole === "BOSS" && (
          <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
            {([1, 2, 3] as const).map((ph) => (
              <button
                key={ph}
                type="button"
                className="btn"
                style={{
                  flex: 1,
                  padding: "4px 6px",
                  fontSize: "0.71rem",
                  background: snap.bossPhase === ph ? "rgba(249,115,22,0.38)" : undefined,
                }}
                onClick={() => sceneRef.current?.setBossPhase(ph)}
              >
                Phase {ph}
              </button>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
