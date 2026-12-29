import { useEffect, useRef, useState } from "react";
import { Client, type Room } from "@colyseus/sdk";
import {
  DEFAULT_PORTS,
  REALTIME_ROOM_NAME,
  REALTIME_STATUS_ROUTE,
  type PlayerStateDTO,
  type RealtimeStatusResponse,
  type WorldRoomOptions,
} from "@infinite-realm/shared";

interface WorldStateView {
  players?: {
    forEach: (cb: (player: PlayerStateDTO, key: string) => void) => void;
  };
}

interface ClientSlotState {
  status: "disconnected" | "connecting" | "connected" | "error";
  roomId: string | null;
  sessionId: string | null;
  players: PlayerStateDTO[];
  error: string | null;
}

const initialSlot: ClientSlotState = {
  status: "disconnected",
  roomId: null,
  sessionId: null,
  players: [],
  error: null,
};

const REALTIME_WS_URL =
  import.meta.env.VITE_REALTIME_URL ?? `ws://localhost:${DEFAULT_PORTS.realtime}`;
const REALTIME_HTTP_URL = REALTIME_WS_URL.replace(/^ws(s?):\/\//, "http$1://");

function extractPlayers(state: WorldStateView | undefined): PlayerStateDTO[] {
  const list: PlayerStateDTO[] = [];
  if (!state?.players) {
    return list;
  }
  state.players.forEach((player, key) => {
    list.push({
      id: player.id || key,
      name: player.name,
      x: player.x,
      y: player.y,
      z: player.z,
      joinedAt: player.joinedAt,
    });
  });
  return list;
}

export function MultiplayerTestPanel() {
  const [clientA, setClientA] = useState<ClientSlotState>(initialSlot);
  const [clientB, setClientB] = useState<ClientSlotState>(initialSlot);
  const [serverHealth, setServerHealth] = useState<RealtimeStatusResponse | null>(null);
  const [logs, setLogs] = useState<string[]>([]);

  const roomARef = useRef<Room<any, WorldStateView> | null>(null);
  const roomBRef = useRef<Room<any, WorldStateView> | null>(null);

  const appendLog = (entry: string) => {
    const time = new Date().toISOString().slice(11, 23);
    setLogs((prev) => [`[${time}] ${entry}`, ...prev].slice(0, 30));
  };

  const refreshHealth = async () => {
    try {
      const response = await fetch(`${REALTIME_HTTP_URL}${REALTIME_STATUS_ROUTE}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as RealtimeStatusResponse;
      setServerHealth(data);
    } catch (error) {
      appendLog(
        `Health check failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  };

  const connectClient = async (slot: "A" | "B", playerName: string) => {
    const setSlot = slot === "A" ? setClientA : setClientB;
    const roomRef = slot === "A" ? roomARef : roomBRef;

    if (roomRef.current) {
      return;
    }

    setSlot({ ...initialSlot, status: "connecting" });
    appendLog(`Client ${slot}: connecting as "${playerName}" to room "${REALTIME_ROOM_NAME}"...`);

    try {
      const sdkClient = new Client(REALTIME_WS_URL);
      const options: WorldRoomOptions = { name: playerName };
      const room = await sdkClient.joinOrCreate<WorldStateView>(REALTIME_ROOM_NAME, options);
      roomRef.current = room;

      const syncState = (state: WorldStateView) => {
        const players = extractPlayers(state);
        setSlot({
          status: "connected",
          roomId: room.roomId,
          sessionId: room.sessionId,
          players,
          error: null,
        });
      };

      syncState(room.state);
      room.onStateChange((state) => {
        syncState(state);
      });

      room.onLeave((code) => {
        roomRef.current = null;
        setSlot(initialSlot);
        appendLog(`Client ${slot}: disconnected (code=${code})`);
        void refreshHealth();
      });

      appendLog(
        `Client ${slot}: connected (roomId=${room.roomId}, sessionId=${room.sessionId})`,
      );
      void refreshHealth();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setSlot({
        ...initialSlot,
        status: "error",
        error: message,
      });
      appendLog(`Client ${slot}: connection error — ${message}`);
    }
  };

  const disconnectClient = async (slot: "A" | "B") => {
    const roomRef = slot === "A" ? roomARef : roomBRef;
    const room = roomRef.current;
    if (!room) {
      return;
    }
    appendLog(`Client ${slot}: leaving room ${room.roomId}...`);
    await room.leave();
  };

  useEffect(() => {
    void refreshHealth();
    return () => {
      void roomARef.current?.leave();
      void roomBRef.current?.leave();
    };
  }, []);

  return (
    <section className="panel mp-panel">
      <div className="panel-header">
        <h2>Internal Multiplayer Verification — Room "{REALTIME_ROOM_NAME}"</h2>
        <button type="button" className="btn btn-secondary" onClick={() => void refreshHealth()}>
          Refresh Server Status
        </button>
      </div>

      <p className="note" style={{ marginTop: 0, marginBottom: 14 }}>
        Trang kiểm thử nội bộ cho Task 003-A (chỉ kiểm tra kết nối / đồng bộ danh sách người chơi /
        ngắt kết nối, không phải gameplay).
      </p>

      <div className="mp-health-bar">
        <span>Endpoint: <code>{REALTIME_WS_URL}</code></span>
        <span>
          Server Health:{" "}
          <code>
            {serverHealth
              ? `${serverHealth.status} · rooms=${serverHealth.rooms} · clients=${serverHealth.clients}`
              : "unavailable"}
          </code>
        </span>
      </div>

      <div className="mp-grid">
        {(
          [
            { slot: "A" as const, name: "TesterAlpha", state: clientA },
            { slot: "B" as const, name: "TesterBeta", state: clientB },
          ] as const
        ).map(({ slot, name, state }) => (
          <div key={slot} className="mp-card" data-testid={`client-${slot}`}>
            <div className="mp-card-head">
              <strong>Client {slot} ({name})</strong>
              <span className={`badge badge-${state.status === "connected" ? "ready" : state.status === "error" ? "error" : "idle"}`}>
                {state.status.toUpperCase()}
              </span>
            </div>
            <div className="mp-meta">
              <div>roomId: <code>{state.roomId ?? "—"}</code></div>
              <div>sessionId: <code>{state.sessionId ?? "—"}</code></div>
              <div>players in room: <strong>{state.players.length}</strong></div>
            </div>
            {state.error ? <p className="error-text">{state.error}</p> : null}
            <ul className="mp-player-list">
              {state.players.length === 0 ? (
                <li className="muted">Chưa có người chơi đồng bộ</li>
              ) : (
                state.players.map((p) => (
                  <li key={p.id}>
                    <code>{p.name}</code> ({p.id})
                  </li>
                ))
              )}
            </ul>
            <div className="mp-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={state.status === "connected" || state.status === "connecting"}
                onClick={() => void connectClient(slot, name)}
              >
                Connect Client {slot}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={state.status !== "connected"}
                onClick={() => void disconnectClient(slot)}
              >
                Disconnect Client {slot}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mp-logs">
        <strong>Event Log</strong>
        <pre>{logs.length > 0 ? logs.join("\n") : "Chưa có sự kiện"}</pre>
      </div>
    </section>
  );
}
