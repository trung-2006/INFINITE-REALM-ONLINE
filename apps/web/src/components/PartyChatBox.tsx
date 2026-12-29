import { useEffect, useRef, useState } from "react";
import { PARTY_CONSTANTS } from "@infinite-realm/shared";
import { useGameStore } from "../stores/useGameStore";

function formatChatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function PartyChatBox() {
  const partyState = useGameStore((state) => state.partyState);
  const messages = useGameStore((state) => state.partyChatMessages);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const requestPartyCommand = useGameStore((state) => state.requestPartyCommand);

  const [draft, setDraft] = useState("");
  const [minimized, setMinimized] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, minimized]);

  // Party Chat ONLY appears when in a Party (no Global Chat!)
  if (!partyState || activeDialogue) {
    return null;
  }

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    requestPartyCommand({ kind: "CHAT", content: trimmed.slice(0, PARTY_CONSTANTS.CHAT_MAX_LENGTH) });
    setDraft("");
  };

  return (
    <aside
      data-testid="party-chat-box"
      aria-label="Party Chat"
      style={{
        position: "fixed",
        left: 18,
        bottom: 62,
        width: 320,
        zIndex: 24,
        pointerEvents: "auto",
        borderRadius: 12,
        background: "rgba(9, 15, 32, 0.88)",
        border: "1px solid rgba(56, 189, 248, 0.36)",
        boxShadow: "0 10px 28px rgba(0, 0, 0, 0.48)",
        backdropFilter: "blur(8px)",
        overflow: "hidden",
        color: "#e2e8f0",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "5px 10px",
          background: "rgba(14, 24, 50, 0.85)",
          borderBottom: "1px solid rgba(148, 163, 184, 0.16)",
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 800, color: "#38bdf8", letterSpacing: 0.5 }}>
          💬 PARTY CHAT ({partyState.members.length})
        </span>
        <button
          type="button"
          onClick={() => setMinimized((v) => !v)}
          style={{
            background: "transparent",
            border: "none",
            color: "#94a3b8",
            fontSize: 11,
            cursor: "pointer",
            padding: "0 4px",
          }}
        >
          {minimized ? "Mở" : "Thu gọn"}
        </button>
      </div>

      {!minimized ? (
        <>
          <div
            ref={listRef}
            data-testid="party-chat-messages"
            style={{
              height: 122,
              overflowY: "auto",
              padding: "6px 9px",
              display: "flex",
              flexDirection: "column",
              gap: 4,
              fontSize: 11.5,
            }}
          >
            {messages.length === 0 ? (
              <div style={{ color: "#64748b", fontStyle: "italic", fontSize: 11 }}>
                Kênh trò chuyện riêng của Party. Chỉ thành viên cùng nhóm mới đọc được.
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.messageId} style={{ lineHeight: 1.35, wordBreak: "break-word" }}>
                  <span style={{ color: "#64748b", fontSize: 10, marginRight: 5 }}>
                    [{formatChatTime(msg.timestamp)}]
                  </span>
                  <strong style={{ color: "#7dd3fc", marginRight: 5 }}>{msg.senderName}:</strong>
                  <span style={{ color: "#f1f5f9" }}>{msg.content}</span>
                </div>
              ))
            )}
          </div>

          <div
            style={{
              display: "flex",
              gap: 5,
              padding: "6px 8px",
              borderTop: "1px solid rgba(148, 163, 184, 0.14)",
              background: "rgba(6, 10, 24, 0.72)",
            }}
          >
            <input
              type="text"
              data-testid="party-chat-input"
              maxLength={PARTY_CONSTANTS.CHAT_MAX_LENGTH}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Nhắn tin Party (tối đa 200 ký tự)..."
              style={{
                flex: 1,
                minWidth: 0,
                padding: "5px 8px",
                borderRadius: 7,
                border: "1px solid rgba(148, 163, 184, 0.3)",
                background: "rgba(15, 23, 42, 0.92)",
                color: "#f8fafc",
                fontSize: 11.5,
              }}
            />
            <button
              type="button"
              data-testid="btn-party-chat-send"
              onClick={handleSend}
              style={{
                padding: "5px 10px",
                borderRadius: 7,
                border: "1px solid rgba(56, 189, 248, 0.6)",
                background: "rgba(14, 165, 233, 0.25)",
                color: "#bae6fd",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Gửi
            </button>
          </div>
        </>
      ) : null}
    </aside>
  );
}
