import { useEffect, useRef, useState } from "react";
import {
  AssetShowcaseScene,
  type ShowcaseTelemetrySnapshot,
} from "../game/assets/showcase/AssetShowcaseScene";

interface AssetShowcaseViewProps {
  readonly onBackToGame: () => void;
}

/**
 * Interactive Visual Quality Gate UI for Task 019-A (#asset-showcase).
 * Inspects real binary GLB assets, skeleton mapping, weapon socket attachment,
 * PBR material calibration, and 20x Zone Load/Unload stress test without touching gameplay.
 */
export function AssetShowcaseView({ onBackToGame }: AssetShowcaseViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<AssetShowcaseScene | null>(null);
  const [snap, setSnap] = useState<ShowcaseTelemetrySnapshot | null>(null);
  const [progressText, setProgressText] = useState("Đang tải 5 tài nguyên GLB...");
  const [runningBench, setRunningBench] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const showcase = new AssetShowcaseScene(canvas, {
      onUpdate: (next) => setSnap(next),
      onProgress: (p) => {
        setProgressText(`${p.assetId}: ${Math.round(p.ratio * 100)}% (attempt ${p.attempt})`);
      },
    });
    sceneRef.current = showcase;

    return () => {
      showcase.dispose();
      if (sceneRef.current === showcase) {
        sceneRef.current = null;
      }
    };
  }, []);

  async function handleRunZoneBench() {
    if (!sceneRef.current || runningBench) return;
    setRunningBench(true);
    try {
      await sceneRef.current.runZoneStreamingStressTest(20);
    } finally {
      setRunningBench(false);
    }
  }

  return (
    <main className="game-viewport" data-testid="asset-showcase-view">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        aria-label="INFINITE REALM ONLINE 3D Asset Showcase"
      />

      <div className="hud-layer" style={{ pointerEvents: "none" }}>
        {/* Top-Left Title & Asset Legend */}
        <div className="hud-top-left" style={{ pointerEvents: "auto" }}>
          <header className="hud-crest">
            <div
              className="crest-accent"
              style={{ background: "linear-gradient(180deg, #ffd782, #60a5fa)" }}
            />
            <div className="crest-body">
              <div className="crest-top-row">
                <span className="crest-eyebrow">TASK 019-A · VISUAL QUALITY GATE</span>
                <span className="crest-zone-tag" data-testid="showcase-status">
                  {snap?.status.toUpperCase() ?? "LOADING"}
                </span>
              </div>
              <h1 className="crest-title">3D GLTF/GLB ASSET SHOWCASE</h1>
              <div className="crest-zone-row">
                <strong className="crest-zone-name">
                  Humanoid + Monster + Environment + Weapon + PBR Calibration
                </strong>
              </div>
              <div className="crest-coords">
                <span>
                  Load:{" "}
                  <code data-testid="showcase-load-ms">
                    {snap ? `${snap.totalLoadTimeMs}ms` : progressText}
                  </code>
                </span>
                <span>
                  FPS: <code data-testid="showcase-fps">{snap?.fps ?? 0}</code>
                </span>
                <span>
                  Dedupe: <code>{snap?.dedupeTestPassed ? "PASS" : "..."}</code>
                </span>
                <span>
                  Fallback: <code>{snap?.fallbackTestPassed ? "PASS" : "..."}</code>
                </span>
              </div>
            </div>
          </header>
        </div>

        {/* Top-Right Back Button & Interactive Controls (keeps all 4 pedestals unobstructed!) */}
        <div className="hud-top-right" style={{ pointerEvents: "auto" }}>
          <div className="hud-toolbar">
            <button
              type="button"
              className="hud-btn hud-btn-active"
              data-testid="showcase-back-btn"
              onClick={onBackToGame}
            >
              ← Quay lại Game
            </button>
          </div>

          <aside className="hud-debug" style={{ width: 320 }}>
            <div className="debug-header">
              <span>Kiểm Tra Skeleton, Animation &amp; Attachment</span>
            </div>
            <div className="debug-grid">
              <span>Humanoid Bones</span>
              <code data-testid="showcase-humanoid-bones">
                {snap?.humanoidMappedBones ?? 0} mapped · {snap?.humanoidBoneSockets ?? 0}/8 sockets
              </code>
              <span>Monster Bones</span>
              <code data-testid="showcase-monster-bones">
                {snap?.monsterMappedBones ?? 0} mapped ({snap?.monsterClips.length ?? 0} clips)
              </code>
              <span>Meshes / Mats / Tex</span>
              <code data-testid="showcase-counts">
                {snap?.diagnostics.sceneMeshCount ?? 0} / {snap?.diagnostics.sceneMaterialCount ?? 0} /{" "}
                {snap?.diagnostics.sceneTextureCount ?? 0}
              </code>
              <span>Cache Containers / Hits</span>
              <code data-testid="showcase-cache">
                {snap?.diagnostics.cachedContainers ?? 0} containers · {snap?.diagnostics.cacheHits ?? 0}{" "}
                hits
              </code>
              <span>Active Instances</span>
              <code>{snap?.diagnostics.activeInstances ?? 0}</code>
            </div>

            <div className="debug-zones">
              <span className="debug-zones-label">Fox Monster Animation Clips</span>
              <div className="debug-zone-buttons" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                {(["Survey", "Walk", "Run"] as const).map((clip) => (
                  <button
                    key={clip}
                    type="button"
                    data-testid={`showcase-clip-${clip.toLowerCase()}`}
                    className={`debug-zone-btn ${snap?.activeFoxClip === clip ? "debug-zone-btn-active" : ""}`}
                    onClick={() => sceneRef.current?.setMonsterClip(clip)}
                  >
                    {clip}
                  </button>
                ))}
              </div>
            </div>

            <div className="debug-zones">
              <span className="debug-zones-label">Socket Attachment &amp; Material Reactions</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="debug-zone-btn"
                  style={{ flex: 1 }}
                  data-testid="showcase-toggle-weapon"
                  onClick={() => void sceneRef.current?.toggleWeaponAttachment()}
                >
                  Sword: {snap?.weaponAttached ? "ATTACHED" : "DETACHED"}
                </button>
                <button
                  type="button"
                  className="debug-zone-btn"
                  style={{ flex: 1 }}
                  data-testid="showcase-toggle-flash"
                  onClick={() => sceneRef.current?.toggleHitFlash()}
                >
                  Hit Flash: {snap?.hitFlashActive ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            <div className="debug-zones">
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: "100%" }}
                data-testid="showcase-run-20x-bench"
                disabled={runningBench || snap?.status !== "ready"}
                onClick={() => void handleRunZoneBench()}
              >
                {runningBench
                  ? "Đang chạy 20 chu kỳ Zone Load/Unload..."
                  : "Chạy Benchmark 20x Zone Load/Unload"}
              </button>
              {snap?.zoneBenchmark ? (
                <div
                  style={{ fontSize: "0.72rem", color: "#bbf7d0", marginTop: 4 }}
                  data-testid="showcase-bench-result"
                >
                  20x Cycles: avg {snap.zoneBenchmark.avgCycleMs}ms · max{" "}
                  {snap.zoneBenchmark.maxCycleMs}ms · Zero Leak:{" "}
                  <strong>{snap.zoneBenchmark.zeroLeakVerified ? "PASS" : "FAIL"}</strong>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
