import {
  API_ROUTES,
  DEFAULT_PORTS,
  GAME_NAME,
  PROTOCOL_VERSION,
  REALTIME_ROOM_NAME,
} from "@infinite-realm/shared";
import { BabylonScene } from "./components/BabylonScene";
import { useGameStore } from "./store/useGameStore";

function App() {
  const engineStatus = useGameStore((state) => state.engineStatus);
  const engineError = useGameStore((state) => state.engineError);
  const meshCount = useGameStore((state) => state.sceneInfo.meshCount);

  const statusLabel =
    engineStatus === "ready"
      ? "Babylon.js Engine: READY"
      : engineStatus === "error"
        ? "Babylon.js Engine: ERROR"
        : "Babylon.js Engine: INITIALIZING...";

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="eyebrow">Technical Foundation · Task 003 · Protocol v{PROTOCOL_VERSION}</p>
        <h1>{GAME_NAME}</h1>
        <p className="subtitle">
          3D Anime Fantasy MMORPG chạy trên trình duyệt — khung kỹ thuật khởi tạo với React, Vite,
          Babylon.js, Zustand, Express và Colyseus.
        </p>
        <div className="status-row">
          <span className={`badge badge-${engineStatus}`}>{statusLabel}</span>
          <span className="badge badge-neutral">Scene Meshes: {meshCount}</span>
          <span className="badge badge-neutral">Zustand Store: ACTIVE</span>
        </div>
        {engineError ? <p className="error-text">Chi tiết lỗi: {engineError}</p> : null}
      </header>

      <main className="content-grid">
        <section className="panel scene-panel">
          <div className="panel-header">
            <h2>Babylon.js 3D Test Scene</h2>
            <span className="hint">Kéo chuột để xoay camera · Cuộn để thu phóng</span>
          </div>
          <BabylonScene />
        </section>

        <section className="panel info-panel">
          <h2>Hệ thống kỹ thuật</h2>
          <ul className="service-list">
            <li>
              <strong>Frontend Web</strong>
              <span>
                React + TypeScript + Vite · Port {DEFAULT_PORTS.web} · Babylon.js + Zustand
              </span>
            </li>
            <li>
              <strong>Backend API</strong>
              <span>
                Express + TypeScript · Port {DEFAULT_PORTS.api} ·{" "}
                <code>GET {API_ROUTES.health}</code> · <code>GET {API_ROUTES.info}</code>
              </span>
            </li>
            <li>
              <strong>Realtime Server</strong>
              <span>
                Colyseus + WebSocket · Port {DEFAULT_PORTS.realtime} · Room{" "}
                <code>{REALTIME_ROOM_NAME}</code>
              </span>
            </li>
            <li>
              <strong>Shared Package</strong>
              <span>@infinite-realm/shared · Types, DTOs &amp; hằng số dùng chung</span>
            </li>
          </ul>
          <p className="note">
            Đây là scene kiểm tra kỹ thuật đơn giản, không sử dụng asset trả phí. Gameplay, nhân vật
            và bản đồ chính thức chưa được triển khai.
          </p>
        </section>
      </main>
    </div>
  );
}

export default App;
