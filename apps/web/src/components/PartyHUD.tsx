import { useEffect, useState } from "react";
import type { PartyMemberDTO } from "@infinite-realm/shared";
import { useGameStore } from "../stores/useGameStore";

function formatLocationLabel(
  mapId: string,
  zoneId: string,
  instanceId: string,
  dungeonInstanceId: string,
): string {
  if (dungeonInstanceId || mapId === "dungeon_aethelgard_ruins") {
    return "Ancient Ruins (Dungeon)";
  }
  const zoneNames: Record<string, string> = {
    STARTING_CITY: "Sanctuary Plaza",
    SANCTUARY_PLAZA: "Sanctuary Plaza",
    OUTSKIRTS: "Emerald Outskirts",
    EMERALD_OUTSKIRTS: "Emerald Outskirts",
    MYSTIC_FOREST: "Lumina Mystic Forest",
    LUMINA_MYSTIC_FOREST: "Lumina Mystic Forest",
    DUNGEON_GATE: "Dungeon Gate",
    AETHELGARD_DUNGEON_GATE: "Dungeon Gate",
  };
  const label = zoneNames[zoneId] ?? "Aethelgard Floor 1";
  const shardMatch = /_(\d{2})$/.exec(instanceId);
  return shardMatch ? `${label} #${shardMatch[1]}` : label;
}

export function PartyHUD() {
  const partyState = useGameStore((state) => state.partyState);
  const pendingInvitations = useGameStore((state) => state.pendingPartyInvitations);
  const pendingTravelInvites = useGameStore((state) => state.pendingPartyTravelInvites);
  const onlinePlayers = useGameStore((state) => state.onlinePlayers);
  const loadedCharacter = useGameStore((state) => state.loadedCharacter);
  const networkStatus = useGameStore((state) => state.networkStatus);
  const requestPartyCommand = useGameStore((state) => state.requestPartyCommand);

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteNameInput, setInviteNameInput] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick 1s only while invitations or travel requests are visible for live expiry countdown
  useEffect(() => {
    if (pendingInvitations.length === 0 && pendingTravelInvites.length === 0) return undefined;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [pendingInvitations.length, pendingTravelInvites.length]);

  // Clear selected member if they left the party
  useEffect(() => {
    if (selectedMemberId && !partyState?.members.some((m) => m.memberId === selectedMemberId)) {
      setSelectedMemberId(null);
    }
  }, [partyState, selectedMemberId]);

  if (networkStatus.mode !== "ONLINE" || !loadedCharacter) {
    return null;
  }

  const myCharId = loadedCharacter.id;
  const isLeader = partyState?.leaderId === myCharId;
  const partyMemberIds = new Set(partyState?.members.map((m) => m.memberId) ?? []);
  const invitablePlayers = onlinePlayers.filter((p) => !partyMemberIds.has(p.characterId));
  const myMember = partyState?.members.find((m) => m.memberId === myCharId) ?? null;
  const canJoinPartyDungeon = Boolean(
    partyState &&
      partyState.activeDungeonInstanceId &&
      !partyState.dungeonJoinLocked &&
      myMember &&
      !myMember.dungeonInstanceId &&
      !myMember.isDead,
  );

  const handleInviteByName = () => {
    const trimmed = inviteNameInput.trim();
    if (!trimmed) return;
    requestPartyCommand({ kind: "INVITE", targetName: trimmed });
    setInviteNameInput("");
    setInviteOpen(false);
  };

  return (
    <div
      data-testid="party-hud-root"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        pointerEvents: "auto",
        maxWidth: 300,
      }}
    >
      {/* Incoming Party Invitations */}
      {pendingInvitations.map((inv) => {
        const remainingSec = Math.max(0, Math.ceil((inv.expiresAt - nowMs) / 1000));
        return (
          <div
            key={inv.invitationId}
            data-testid={`party-invite-card-${inv.invitationId}`}
            style={{
              background: "linear-gradient(135deg, rgba(16, 26, 52, 0.96), rgba(30, 20, 56, 0.94))",
              border: "1px solid rgba(251, 191, 36, 0.72)",
              borderRadius: 12,
              padding: "10px 12px",
              boxShadow: "0 10px 26px rgba(0, 0, 0, 0.55)",
              color: "#f8fafc",
              fontSize: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <strong style={{ color: "#fde68a", letterSpacing: 0.4 }}>Lời mời Party</strong>
              <span
                data-testid="party-invite-countdown"
                style={{
                  fontSize: 11,
                  padding: "1px 6px",
                  borderRadius: 999,
                  background: "rgba(251, 191, 36, 0.16)",
                  color: "#fcd34d",
                }}
              >
                {remainingSec}s
              </span>
            </div>
            <div style={{ marginBottom: 8, color: "#cbd5e1" }}>
              <strong style={{ color: "#7dd3fc" }}>{inv.inviterName}</strong> mời bạn gia nhập tổ đội.
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                data-testid="btn-party-accept"
                onClick={() => requestPartyCommand({ kind: "ACCEPT", invitationId: inv.invitationId })}
                style={{
                  flex: 1,
                  padding: "5px 8px",
                  borderRadius: 8,
                  border: "1px solid rgba(52, 211, 153, 0.7)",
                  background: "rgba(16, 185, 129, 0.25)",
                  color: "#a7f3d0",
                  fontWeight: 700,
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Chấp nhận
              </button>
              <button
                type="button"
                data-testid="btn-party-decline"
                onClick={() => requestPartyCommand({ kind: "DECLINE", invitationId: inv.invitationId })}
                style={{
                  flex: 1,
                  padding: "5px 8px",
                  borderRadius: 8,
                  border: "1px solid rgba(248, 113, 113, 0.6)",
                  background: "rgba(239, 68, 68, 0.18)",
                  color: "#fecaca",
                  fontWeight: 600,
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Từ chối
              </button>
            </div>
          </div>
        );
      })}

      {/* Incoming Party Travel Requests (Leader invites Party to travel to destination zone) */}
      {pendingTravelInvites.map((tr) => {
        const remainingSec = Math.max(0, Math.ceil((tr.expiresAt - nowMs) / 1000));
        return (
          <div
            key={tr.travelRequestId}
            data-testid={`party-travel-card-${tr.travelRequestId}`}
            style={{
              background: "linear-gradient(135deg, rgba(14, 30, 58, 0.96), rgba(18, 42, 66, 0.94))",
              border: "1px solid rgba(56, 189, 248, 0.78)",
              borderRadius: 12,
              padding: "10px 12px",
              boxShadow: "0 10px 26px rgba(0, 0, 0, 0.55)",
              color: "#f8fafc",
              fontSize: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <strong style={{ color: "#7dd3fc", letterSpacing: 0.4 }}>Triệu tập Di chuyển Party</strong>
              <span style={{ fontSize: 11, color: "#bae6fd" }}>{remainingSec}s</span>
            </div>
            <div style={{ marginBottom: 8, color: "#cbd5e1" }}>
              <strong style={{ color: "#fde68a" }}>{tr.leaderName}</strong> mời bạn chuyển sang{" "}
              <strong style={{ color: "#6ee7b7" }}>{tr.destinationZoneName}</strong>.
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                data-testid="btn-party-travel-accept"
                onClick={() =>
                  requestPartyCommand({
                    kind: "TRAVEL_RESPOND",
                    travelRequestId: tr.travelRequestId,
                    accept: true,
                  })
                }
                style={{
                  flex: 1,
                  padding: "5px 8px",
                  borderRadius: 8,
                  border: "1px solid rgba(52, 211, 153, 0.7)",
                  background: "rgba(16, 185, 129, 0.25)",
                  color: "#a7f3d0",
                  fontWeight: 700,
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Di chuyển cùng
              </button>
              <button
                type="button"
                data-testid="btn-party-travel-decline"
                onClick={() =>
                  requestPartyCommand({
                    kind: "TRAVEL_RESPOND",
                    travelRequestId: tr.travelRequestId,
                    accept: false,
                  })
                }
                style={{
                  flex: 1,
                  padding: "5px 8px",
                  borderRadius: 8,
                  border: "1px solid rgba(248, 113, 113, 0.6)",
                  background: "rgba(239, 68, 68, 0.18)",
                  color: "#fecaca",
                  fontWeight: 600,
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Từ chối
              </button>
            </div>
          </div>
        );
      })}

      {/* Not in Party: compact Create Party button */}
      {!partyState ? (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            data-testid="btn-create-party"
            onClick={() => requestPartyCommand({ kind: "CREATE" })}
            style={{
              padding: "6px 12px",
              borderRadius: 10,
              background: "rgba(13, 21, 44, 0.88)",
              border: "1px solid rgba(125, 211, 252, 0.45)",
              color: "#e0f2fe",
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 0.3,
              cursor: "pointer",
              boxShadow: "0 6px 18px rgba(0, 0, 0, 0.35)",
            }}
          >
            + Tạo Party (Tối đa 5)
          </button>
        </div>
      ) : (
        /* Active Party Panel */
        <section
          data-testid="party-panel"
          aria-label="Party HUD"
          style={{
            background: "rgba(11, 18, 36, 0.88)",
            border: "1px solid rgba(125, 211, 252, 0.38)",
            borderRadius: 12,
            padding: "8px 10px",
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.48)",
            backdropFilter: "blur(8px)",
            color: "#e2e8f0",
          }}
        >
          {/* Header Row */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 6,
              paddingBottom: 5,
              borderBottom: "1px solid rgba(148, 163, 184, 0.18)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#7dd3fc", letterSpacing: 0.6 }}>
                PARTY
              </span>
              <span
                data-testid="party-member-count"
                style={{
                  fontSize: 10,
                  padding: "1px 6px",
                  borderRadius: 999,
                  background: "rgba(56, 189, 248, 0.16)",
                  color: "#bae6fd",
                  fontWeight: 700,
                }}
              >
                {partyState.members.length}/{partyState.maxMembers}
              </span>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              {isLeader && partyState.members.length < partyState.maxMembers ? (
                <button
                  type="button"
                  data-testid="btn-toggle-party-invite"
                  onClick={() => setInviteOpen((v) => !v)}
                  style={{
                    padding: "2px 7px",
                    borderRadius: 6,
                    border: "1px solid rgba(56, 189, 248, 0.55)",
                    background: inviteOpen ? "rgba(56, 189, 248, 0.3)" : "rgba(56, 189, 248, 0.14)",
                    color: "#e0f2fe",
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  + Mời
                </button>
              ) : null}
              {isLeader ? (
                <button
                  type="button"
                  data-testid="btn-party-disband"
                  onClick={() => requestPartyCommand({ kind: "DISBAND" })}
                  style={{
                    padding: "2px 7px",
                    borderRadius: 6,
                    border: "1px solid rgba(248, 113, 113, 0.55)",
                    background: "rgba(239, 68, 68, 0.16)",
                    color: "#fecaca",
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Giải tán
                </button>
              ) : null}
              <button
                type="button"
                data-testid="btn-party-leave"
                onClick={() => requestPartyCommand({ kind: "LEAVE" })}
                style={{
                  padding: "2px 7px",
                  borderRadius: 6,
                  border: "1px solid rgba(148, 163, 184, 0.45)",
                  background: "rgba(30, 41, 59, 0.65)",
                  color: "#cbd5e1",
                  fontSize: 10,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Rời
              </button>
            </div>
          </div>

          {/* Leader Invite Drawer */}
          {isLeader && inviteOpen ? (
            <div
              data-testid="party-invite-drawer"
              style={{
                marginBottom: 8,
                padding: 8,
                borderRadius: 8,
                background: "rgba(15, 23, 42, 0.92)",
                border: "1px solid rgba(125, 211, 252, 0.32)",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ display: "flex", gap: 4 }}>
                <input
                  type="text"
                  data-testid="party-invite-name-input"
                  value={inviteNameInput}
                  onChange={(e) => setInviteNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleInviteByName();
                  }}
                  placeholder="Tên nhân vật..."
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: "4px 7px",
                    borderRadius: 6,
                    border: "1px solid rgba(148, 163, 184, 0.35)",
                    background: "rgba(2, 6, 23, 0.85)",
                    color: "#f8fafc",
                    fontSize: 11,
                  }}
                />
                <button
                  type="button"
                  data-testid="btn-party-invite-submit"
                  onClick={handleInviteByName}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 6,
                    border: "1px solid rgba(52, 211, 153, 0.6)",
                    background: "rgba(16, 185, 129, 0.25)",
                    color: "#a7f3d0",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Gửi
                </button>
              </div>
              {invitablePlayers.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  <span style={{ fontSize: 10, color: "#94a3b8" }}>Người chơi đang online:</span>
                  {invitablePlayers.slice(0, 5).map((p) => (
                    <button
                      key={p.characterId}
                      type="button"
                      data-testid={`btn-invite-online-${p.name}`}
                      onClick={() => {
                        requestPartyCommand({ kind: "INVITE", targetCharacterId: p.characterId });
                        setInviteOpen(false);
                      }}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "3px 6px",
                        borderRadius: 6,
                        border: "1px solid rgba(125, 211, 252, 0.25)",
                        background: "rgba(30, 41, 59, 0.7)",
                        color: "#e2e8f0",
                        fontSize: 11,
                        cursor: "pointer",
                      }}
                    >
                      <span>{p.name}</span>
                      <span style={{ fontSize: 10, color: "#7dd3fc" }}>Lv.{p.level} · Mời</span>
                    </button>
                  ))}
                </div>
              ) : (
                <span style={{ fontSize: 10, color: "#64748b" }}>Không có người chơi nào khác online.</span>
              )}
            </div>
          ) : null}

          {/* Party Dungeon & Party Travel Action Bar */}
          {isLeader && !partyState.activeDungeonInstanceId && myMember && !myMember.dungeonInstanceId ? (
            <div style={{ display: "flex", gap: 4, marginBottom: 7 }}>
              <button
                type="button"
                data-testid="btn-party-dungeon-start"
                onClick={() =>
                  requestPartyCommand({
                    kind: "DUNGEON_START",
                    dungeonId: "dungeon_aethelgard_ancient_ruins",
                  })
                }
                style={{
                  flex: 1,
                  padding: "5px 6px",
                  borderRadius: 8,
                  border: "1px solid rgba(192, 132, 252, 0.65)",
                  background: "linear-gradient(90deg, rgba(126, 34, 206, 0.35), rgba(37, 99, 235, 0.3))",
                  color: "#e9d5ff",
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ⚔ Party Dungeon
              </button>
              <button
                type="button"
                data-testid="btn-party-travel-request"
                onClick={() => requestPartyCommand({ kind: "TRAVEL_REQUEST" })}
                style={{
                  flex: 1,
                  padding: "5px 6px",
                  borderRadius: 8,
                  border: "1px solid rgba(56, 189, 248, 0.6)",
                  background: "rgba(14, 165, 233, 0.22)",
                  color: "#bae6fd",
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ✦ Gọi nhóm tới đây
              </button>
            </div>
          ) : null}

          {canJoinPartyDungeon ? (
            <button
              type="button"
              data-testid="btn-party-dungeon-join"
              onClick={() =>
                requestPartyCommand({
                  kind: "DUNGEON_JOIN",
                  instanceId: partyState.activeDungeonInstanceId,
                })
              }
              style={{
                width: "100%",
                marginBottom: 7,
                padding: "5px 8px",
                borderRadius: 8,
                border: "1px solid rgba(52, 211, 153, 0.75)",
                background: "rgba(16, 185, 129, 0.25)",
                color: "#a7f3d0",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ➜ Tham gia Party Dungeon ngay
            </button>
          ) : null}

          {/* Member Cards (max 5) */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {partyState.members.map((member) => (
              <PartyMemberCard
                key={member.memberId}
                member={member}
                isSelf={member.memberId === myCharId}
                viewerIsLeader={isLeader}
                selected={selectedMemberId === member.memberId}
                onSelect={() =>
                  setSelectedMemberId((cur) => (cur === member.memberId ? null : member.memberId))
                }
                onKick={() => {
                  requestPartyCommand({ kind: "KICK", targetCharacterId: member.memberId });
                  setSelectedMemberId(null);
                }}
                onTransferLeader={() => {
                  requestPartyCommand({ kind: "TRANSFER_LEADER", targetCharacterId: member.memberId });
                  setSelectedMemberId(null);
                }}
                onLeave={() => {
                  requestPartyCommand({ kind: "LEAVE" });
                  setSelectedMemberId(null);
                }}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

interface PartyMemberCardProps {
  readonly member: PartyMemberDTO;
  readonly isSelf: boolean;
  readonly viewerIsLeader: boolean;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly onKick: () => void;
  readonly onTransferLeader: () => void;
  readonly onLeave: () => void;
}

function PartyMemberCard({
  member,
  isSelf,
  viewerIsLeader,
  selected,
  onSelect,
  onKick,
  onTransferLeader,
  onLeave,
}: PartyMemberCardProps) {
  const hpPct = Math.max(0, Math.min(100, (member.hp / Math.max(1, member.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (member.mp / Math.max(1, member.maxMp)) * 100));
  const initial = (member.memberName.charAt(0) || "?").toUpperCase();

  return (
    <div
      data-testid={`party-member-${member.memberName}`}
      style={{
        borderRadius: 9,
        padding: "6px 7px",
        background: selected ? "rgba(30, 41, 59, 0.95)" : "rgba(15, 23, 42, 0.72)",
        border: member.isLeader
          ? "1px solid rgba(251, 191, 36, 0.52)"
          : "1px solid rgba(148, 163, 184, 0.2)",
        opacity: member.isOnline ? 1 : 0.62,
        cursor: "pointer",
      }}
      onClick={onSelect}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        {/* Avatar placeholder */}
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: 12,
            color: "#f8fafc",
            background: member.isDead
              ? "linear-gradient(135deg, #475569, #7f1d1d)"
              : member.isLeader
                ? "linear-gradient(135deg, #f59e0b, #7c3aed)"
                : "linear-gradient(135deg, #0284c7, #4f46e5)",
            border: member.isLeader ? "1.5px solid #fde68a" : "1px solid rgba(125, 211, 252, 0.55)",
            position: "relative",
            flexShrink: 0,
          }}
        >
          {initial}
          <span
            title={member.isOnline ? "Online" : "Offline"}
            style={{
              position: "absolute",
              right: -1,
              bottom: -1,
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: member.isOnline ? "#34d399" : "#64748b",
              border: "1.5px solid #0b1224",
            }}
          />
        </div>

        {/* Name + Bars */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: member.isDead ? "#fca5a5" : "#f1f5f9",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {member.isLeader ? "👑 " : ""}
              {member.memberName}
              {isSelf ? " (Bạn)" : ""}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
              {member.isDead ? (
                <span
                  data-testid={`party-member-dead-${member.memberName}`}
                  style={{
                    fontSize: 9,
                    padding: "0 4px",
                    borderRadius: 4,
                    background: "rgba(239, 68, 68, 0.3)",
                    color: "#fecaca",
                    fontWeight: 800,
                  }}
                >
                  DEAD
                </span>
              ) : null}
              {!member.isOnline ? (
                <span style={{ fontSize: 9, color: "#94a3b8", fontWeight: 700 }}>OFF</span>
              ) : null}
              <span style={{ fontSize: 10, color: "#93c5fd", fontWeight: 700 }}>Lv.{member.level}</span>
            </div>
          </div>

          {/* HP Bar */}
          <div
            style={{
              marginTop: 4,
              height: 6,
              borderRadius: 999,
              background: "rgba(15, 23, 42, 0.9)",
              overflow: "hidden",
            }}
          >
            <div
              data-testid={`party-member-hp-bar-${member.memberName}`}
              style={{
                width: `${hpPct}%`,
                height: "100%",
                background: member.isDead
                  ? "#64748b"
                  : hpPct > 40
                    ? "linear-gradient(90deg, #10b981, #34d399)"
                    : "linear-gradient(90deg, #ef4444, #f97316)",
                transition: "width 120ms linear",
              }}
            />
          </div>

          {/* MP Bar */}
          <div
            style={{
              marginTop: 3,
              height: 4,
              borderRadius: 999,
              background: "rgba(15, 23, 42, 0.9)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${mpPct}%`,
                height: "100%",
                background: "linear-gradient(90deg, #2563eb, #38bdf8)",
                transition: "width 120ms linear",
              }}
            />
          </div>

          <div
            style={{
              marginTop: 2,
              display: "flex",
              justifyContent: "space-between",
              fontSize: 9.5,
              color: "#94a3b8",
            }}
          >
            <span data-testid={`party-member-hp-text-${member.memberName}`}>
              HP {member.hp}/{member.maxHp}
            </span>
            <span data-testid={`party-member-zone-${member.memberName}`} style={{ color: "#7dd3fc" }}>
              {formatLocationLabel(member.mapId, member.zoneId, member.instanceId, member.dungeonInstanceId)}
            </span>
          </div>
        </div>
      </div>

      {/* Member Info & Action Menu on click */}
      {selected ? (
        <div
          data-testid={`party-member-menu-${member.memberName}`}
          onClick={(e) => e.stopPropagation()}
          style={{
            marginTop: 6,
            paddingTop: 6,
            borderTop: "1px solid rgba(148, 163, 184, 0.2)",
            display: "flex",
            flexDirection: "column",
            gap: 5,
            fontSize: 10.5,
          }}
        >
          <div style={{ color: "#94a3b8" }}>
            Khu vực:{" "}
            <strong style={{ color: "#cbd5e1" }}>
              {formatLocationLabel(member.mapId, member.zoneId, member.instanceId, member.dungeonInstanceId)}
            </strong>
          </div>
          <div style={{ color: "#64748b", fontSize: 9.5 }}>
            Instance: <code>{member.instanceId || "floor_01_shared"}</code>
          </div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {viewerIsLeader && !isSelf && member.isOnline ? (
              <button
                type="button"
                data-testid={`btn-party-transfer-${member.memberName}`}
                onClick={onTransferLeader}
                style={{
                  flex: 1,
                  padding: "3px 6px",
                  borderRadius: 6,
                  border: "1px solid rgba(251, 191, 36, 0.6)",
                  background: "rgba(245, 158, 11, 0.18)",
                  color: "#fde68a",
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Chuyển Leader
              </button>
            ) : null}
            {viewerIsLeader && !isSelf ? (
              <button
                type="button"
                data-testid={`btn-party-kick-${member.memberName}`}
                onClick={onKick}
                style={{
                  padding: "3px 8px",
                  borderRadius: 6,
                  border: "1px solid rgba(248, 113, 113, 0.65)",
                  background: "rgba(239, 68, 68, 0.2)",
                  color: "#fecaca",
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Kick
              </button>
            ) : null}
            {isSelf ? (
              <button
                type="button"
                onClick={onLeave}
                style={{
                  padding: "3px 8px",
                  borderRadius: 6,
                  border: "1px solid rgba(148, 163, 184, 0.5)",
                  background: "rgba(30, 41, 59, 0.75)",
                  color: "#e2e8f0",
                  fontSize: 10,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Rời Party
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
