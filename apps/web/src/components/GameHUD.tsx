import { GAME_NAME, PROTOCOL_VERSION } from "@infinite-realm/shared";
import { useGameStore } from "../stores/useGameStore";

interface GameHUDProps {
  readonly onOpenMultiplayerTest: () => void;
}

export function GameHUD({ onOpenMultiplayerTest }: GameHUDProps) {
  const engineStatus = useGameStore((state) => state.engineStatus);
  const engineError = useGameStore((state) => state.engineError);
  const meshCount = useGameStore((state) => state.sceneInfo.meshCount);
  const debugEnabled = useGameStore((state) => state.debugEnabled);
  const toggleDebug = useGameStore((state) => state.toggleDebug);
  const mouseSensitivity = useGameStore((state) => state.mouseSensitivity);
  const setMouseSensitivity = useGameStore((state) => state.setMouseSensitivity);
  const telemetry = useGameStore((state) => state.telemetry);

  const keys = telemetry.activeKeys;

  return (
    <div className="hud-layer" aria-label="Game HUD">
      {/* Top-Left: Anime Fantasy Game Title Crest */}
      <header className="hud-crest">
        <div className="crest-accent" aria-hidden="true" />
        <div>
          <p className="crest-eyebrow">Sanctuary Plaza · v{PROTOCOL_VERSION}</p>
          <h1 className="crest-title">{GAME_NAME}</h1>
        </div>
      </header>

      {/* Top-Right: Live FPS, Debug Toggle & Optional Internal MP Test */}
      <div className="hud-top-right">
        <div className="hud-toolbar">
          <span className="hud-pill hud-fps" data-testid="hud-fps">
            {telemetry.fps} FPS
          </span>
          <span
            className={`hud-pill hud-state hud-state-${telemetry.animationState.toLowerCase()}`}
            data-testid="hud-anim-state"
          >
            {telemetry.animationState}
          </span>
          <button
            type="button"
            className={`hud-btn ${debugEnabled ? "hud-btn-active" : ""}`}
            data-testid="toggle-debug-btn"
            onClick={toggleDebug}
          >
            Debug: {debugEnabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="hud-btn"
            data-testid="open-mp-test-btn"
            onClick={onOpenMultiplayerTest}
          >
            MP Test
          </button>
        </div>

        {engineError ? (
          <div className="hud-error" role="alert">
            Engine Error: {engineError}
          </div>
        ) : null}

        {debugEnabled ? (
          <aside className="hud-debug" data-testid="debug-panel" aria-label="Debug Telemetry">
            <div className="debug-header">
              <span>Character &amp; Engine Telemetry</span>
              <span className={`debug-dot debug-dot-${engineStatus}`} data-testid="debug-engine-status">
                {engineStatus.toUpperCase()}
              </span>
            </div>

            <div className="debug-grid">
              <span>Position</span>
              <code data-testid="debug-position">
                {telemetry.position.x.toFixed(2)}, {telemetry.position.y.toFixed(2)},{" "}
                {telemetry.position.z.toFixed(2)}
              </code>

              <span>Facing Yaw</span>
              <code data-testid="debug-yaw">{telemetry.rotationYDeg.toFixed(1)}°</code>

              <span>Speed (XZ)</span>
              <code data-testid="debug-speed">{telemetry.horizontalSpeed.toFixed(2)} m/s</code>

              <span>Velocity (Y)</span>
              <code data-testid="debug-vy">{telemetry.verticalVelocity.toFixed(2)} m/s</code>

              <span>Grounded</span>
              <code data-testid="debug-grounded">{telemetry.isGrounded ? "YES" : "NO"}</code>

              <span>Sprint</span>
              <code data-testid="debug-sprint">{telemetry.isRunning ? "RUN" : "WALK"}</code>

              <span>Animation</span>
              <code data-testid="debug-animation">{telemetry.animationState}</code>

              <span>Camera</span>
              <code data-testid="debug-camera">
                α:{telemetry.camera.alpha.toFixed(2)} β:{telemetry.camera.beta.toFixed(2)} r:
                {telemetry.camera.radius.toFixed(1)}
              </code>

              <span>Meshes</span>
              <code data-testid="debug-meshes">{meshCount}</code>
            </div>

            <label className="debug-slider" htmlFor="mouse-sensitivity">
              <span>
                Mouse Sensitivity: <strong>{mouseSensitivity.toFixed(1)}x</strong>
              </span>
              <input
                id="mouse-sensitivity"
                data-testid="mouse-sensitivity-slider"
                type="range"
                min="0.4"
                max="2.5"
                step="0.1"
                value={mouseSensitivity}
                onChange={(event) => setMouseSensitivity(Number(event.target.value))}
              />
            </label>
          </aside>
        ) : null}
      </div>

      {/* Bottom-Left: Fantasy Keybind Guide with live input highlights */}
      <footer className="hud-controls" aria-label="Controls Guide">
        <div className="control-group">
          <div className="keycap-cluster">
            <kbd className={`keycap ${keys.forward ? "keycap-active" : ""}`}>W</kbd>
            <kbd className={`keycap ${keys.left ? "keycap-active" : ""}`}>A</kbd>
            <kbd className={`keycap ${keys.backward ? "keycap-active" : ""}`}>S</kbd>
            <kbd className={`keycap ${keys.right ? "keycap-active" : ""}`}>D</kbd>
          </div>
          <span>Di chuyển</span>
        </div>
        <div className="control-group">
          <kbd className={`keycap keycap-wide ${keys.run ? "keycap-active" : ""}`}>Shift</kbd>
          <span>Chạy nhanh</span>
        </div>
        <div className="control-group">
          <kbd className={`keycap keycap-wide ${keys.jump ? "keycap-active" : ""}`}>Space</kbd>
          <span>Nhảy</span>
        </div>
        <div className="control-group">
          <kbd className="keycap keycap-wide">Mouse</kbd>
          <span>Kéo xoay camera · Cuộn thu phóng</span>
        </div>
      </footer>
    </div>
  );
}
