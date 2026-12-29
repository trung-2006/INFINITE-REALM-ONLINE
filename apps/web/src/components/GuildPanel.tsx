import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GUILD_CONSTANTS,
  type GuildDetailDTO,
  type GuildInvitationDTO,
  type GuildPublicSummaryDTO,
  type GuildRankDTO,
} from "@infinite-realm/shared";
import { guildApi } from "../services/guildApi";
import { useGameStore } from "../stores/useGameStore";

type GuildTabId =
  | "OVERVIEW"
  | "MEMBERS"
  | "INVITATIONS"
  | "RANKS"
  | "ANNOUNCEMENT"
  | "CHAT"
  | "LOGS"
  | "CREATE"
  | "SEARCH";

const RANK_LABELS: Readonly<Record<GuildRankDTO, string>> = {
  GUILD_LEADER: "Bang Chủ",
  VICE_LEADER: "Phó Bang",
  OFFICER: "Sĩ Quan",
  MEMBER: "Thành Viên",
};

const RANK_ORDER: Readonly<Record<GuildRankDTO, number>> = {
  GUILD_LEADER: 4,
  VICE_LEADER: 3,
  OFFICER: 2,
  MEMBER: 1,
};

const EMBLEM_META: Readonly<Record<string, { icon: string; label: string; color: string }>> = {
  aether_crest: { icon: "❖", label: "Aether Crest", color: "#60a5fa" },
  crimson_blade: { icon: "⚔", label: "Crimson Blade", color: "#f87171" },
  emerald_leaf: { icon: "✦", label: "Emerald Leaf", color: "#34d399" },
  astral_star: { icon: "★", label: "Astral Star", color: "#c084fc" },
  obsidian_shield: { icon: "⛨", label: "Obsidian Shield", color: "#94a3b8" },
  golden_crown: { icon: "♛", label: "Golden Crown", color: "#fbbf24" },
};

function formatShortTime(ts: string | number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function getEmblemMeta(emblem: string) {
  return EMBLEM_META[emblem] ?? EMBLEM_META.aether_crest!;
}

/**
 * Dark Anime MMORPG Guild Panel (KeyG).
 * Supports all 9 required screens:
 * 1. Overview | 2. Member List | 3. Invitations | 4. Rank Management
 * 5. Announcement | 6. Guild Chat | 7. Activity Log | 8. Create Guild | 9. Search Guild
 */
export function GuildPanel() {
  const isOpen = useGameStore((s) => s.guildPanelOpen);
  const activeDialogue = useGameStore((s) => s.activeDialogue);
  const setGuildPanelOpen = useGameStore((s) => s.setGuildPanelOpen);
  const authToken = useGameStore((s) => s.authToken);
  const loadedCharacter = useGameStore((s) => s.loadedCharacter);
  const guildChatMessages = useGameStore((s) => s.guildChatMessages);
  const clearGuildChat = useGameStore((s) => s.clearGuildChat);
  const guildPresenceByCharId = useGameStore((s) => s.guildPresenceByCharId);
  const guildEventSeq = useGameStore((s) => s.guildEventSeq);
  const requestGuildCommand = useGameStore((s) => s.requestGuildCommand);
  const onlinePlayers = useGameStore((s) => s.onlinePlayers);

  const [guild, setGuild] = useState<GuildDetailDTO | null>(null);
  const [incomingInvites, setIncomingInvites] = useState<GuildInvitationDTO[]>([]);
  const [searchResults, setSearchResults] = useState<GuildPublicSummaryDTO[]>([]);
  const [activeTab, setActiveTab] = useState<GuildTabId>("OVERVIEW");
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // Create Guild form state
  const [createName, setCreateName] = useState("");
  const [createDesc, setCreateDesc] = useState("");
  const [createEmblem, setCreateEmblem] = useState<string>(GUILD_CONSTANTS.EMBLEMS[0]);

  // Invite form state
  const [inviteTargetName, setInviteTargetName] = useState("");

  // Announcement form state
  const [annText, setAnnText] = useState("");
  const [descText, setDescText] = useState("");

  // Search form state
  const [searchQuery, setSearchQuery] = useState("");

  // Guild Chat input state
  const [chatInput, setChatInput] = useState("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Confirm Disband guard
  const [confirmDisband, setConfirmDisband] = useState(false);

  const characterId = loadedCharacter?.id ?? null;

  const showFeedback = useCallback((text: string, isError = false) => {
    setStatusMsg({ text, isError });
  }, []);

  const refreshGuildData = useCallback(async () => {
    if (!authToken || !characterId) return;
    setLoading(true);
    try {
      const [myGuildRes, invitesRes] = await Promise.all([
        guildApi.getMyGuild(authToken, characterId),
        guildApi.getIncomingInvitations(authToken, characterId),
      ]);
      setGuild(myGuildRes.guild);
      setIncomingInvites(invitesRes.invitations);
      if (myGuildRes.guild) {
        setAnnText(myGuildRes.guild.announcement);
        setDescText(myGuildRes.guild.description);
      }
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể tải dữ liệu Guild.", true);
    } finally {
      setLoading(false);
    }
  }, [authToken, characterId, showFeedback]);

  const runSearchGuilds = useCallback(
    async (queryText: string) => {
      try {
        const res = await guildApi.searchGuilds(queryText, 25);
        setSearchResults(res.guilds);
      } catch (err) {
        showFeedback(err instanceof Error ? err.message : "Không thể tìm kiếm Guild.", true);
      }
    },
    [showFeedback],
  );

  // Refresh when panel opens or when a server Guild event fires
  useEffect(() => {
    if (!isOpen) return;
    void refreshGuildData();
    void runSearchGuilds("");
    requestGuildCommand({ kind: "SYNC" });
  }, [isOpen, guildEventSeq, refreshGuildData, runSearchGuilds, requestGuildCommand]);

  // Default to CREATE or INVITATIONS tab if player has no guild and is currently on a guild-only tab
  useEffect(() => {
    if (!isOpen) return;
    if (!guild && !["CREATE", "SEARCH", "INVITATIONS"].includes(activeTab)) {
      setActiveTab(incomingInvites.length > 0 ? "INVITATIONS" : "CREATE");
    } else if (guild && activeTab === "CREATE") {
      setActiveTab("OVERVIEW");
    }
  }, [isOpen, guild, incomingInvites.length, activeTab]);

  // Scroll Guild Chat to latest message
  useEffect(() => {
    if (activeTab === "CHAT") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [guildChatMessages.length, activeTab]);

  const mergedMembers = useMemo(() => {
    if (!guild) return [];
    return [...guild.members]
      .map((m) => {
        const live = guildPresenceByCharId[m.characterId];
        return {
          ...m,
          isOnline: live ? live.isOnline : m.characterId === characterId,
          mapId: live?.mapId ?? m.mapId,
          zoneId: live?.zoneId ?? m.zoneId,
          instanceId: live?.instanceId ?? m.instanceId,
          level: live?.level ?? m.level,
        };
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        const rankDiff = RANK_ORDER[b.rank] - RANK_ORDER[a.rank];
        if (rankDiff !== 0) return rankDiff;
        return a.characterName.localeCompare(b.characterName);
      });
  }, [guild, guildPresenceByCharId, characterId]);

  const onlineCount = useMemo(
    () => mergedMembers.filter((m) => m.isOnline).length,
    [mergedMembers],
  );

  if (!isOpen || activeDialogue) {
    return null;
  }

  const myRank = guild?.myRank ?? null;
  const canInvite =
    myRank === "GUILD_LEADER" || myRank === "VICE_LEADER" || myRank === "OFFICER";
  const canEditAnnouncement = myRank === "GUILD_LEADER" || myRank === "VICE_LEADER";
  const canManageRanks = myRank === "GUILD_LEADER" || myRank === "VICE_LEADER";

  async function handleCreateGuild(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await guildApi.createGuild(authToken, {
        characterId,
        name: createName.trim(),
        description: createDesc.trim(),
        emblem: createEmblem,
      });
      setGuild(res.guild);
      setAnnText(res.guild.announcement);
      setDescText(res.guild.description);
      setCreateName("");
      setCreateDesc("");
      setActiveTab("OVERVIEW");
      requestGuildCommand({ kind: "SYNC", reason: "GUILD_UPDATED" });
      showFeedback(`Đã thành lập Guild "${res.guild.name}" thành công!`);
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể tạo Guild.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleInvite(targetNameOverride?: string) {
    if (!authToken || !characterId || busyAction) return;
    const targetName = (targetNameOverride ?? inviteTargetName).trim();
    if (!targetName) return;
    setBusyAction(true);
    try {
      const res = await guildApi.inviteMember(authToken, {
        characterId,
        targetName,
      });
      setInviteTargetName("");
      showFeedback(`Đã gửi lời mời Guild tới ${res.invitation.targetName}.`);
      await refreshGuildData();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể gửi lời mời.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleAcceptInvite(invitationId: string) {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await guildApi.acceptInvitation(authToken, invitationId, characterId);
      setGuild(res.guild);
      setAnnText(res.guild.announcement);
      setDescText(res.guild.description);
      setActiveTab("OVERVIEW");
      requestGuildCommand({ kind: "SYNC", reason: "MEMBER_JOINED" });
      showFeedback(`Đã gia nhập Guild "${res.guild.name}"!`);
      await refreshGuildData();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể chấp nhận lời mời.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDeclineInvite(invitationId: string) {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      await guildApi.declineInvitation(authToken, invitationId, characterId);
      showFeedback("Đã từ chối lời mời Guild.");
      await refreshGuildData();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể từ chối lời mời.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCancelInvite(invitationId: string) {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      await guildApi.cancelInvitation(authToken, invitationId, characterId);
      showFeedback("Đã hủy lời mời Guild.");
      await refreshGuildData();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể hủy lời mời.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleUpdateRank(
    targetCharacterId: string,
    rank: Exclude<GuildRankDTO, "GUILD_LEADER">,
  ) {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await guildApi.updateMemberRank(authToken, targetCharacterId, {
        characterId,
        rank,
      });
      setGuild(res.guild);
      requestGuildCommand({ kind: "SYNC", reason: "RANK_CHANGED" });
      showFeedback("Đã cập nhật cấp bậc thành viên.");
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể cập nhật cấp bậc.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleTransferLeader(targetCharacterId: string) {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await guildApi.transferLeadership(authToken, {
        characterId,
        targetCharacterId,
      });
      setGuild(res.guild);
      requestGuildCommand({ kind: "SYNC", reason: "RANK_CHANGED" });
      showFeedback("Đã chuyển quyền Bang Chủ thành công!");
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể chuyển quyền Bang Chủ.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleKick(targetCharacterId: string) {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await guildApi.kickMember(authToken, targetCharacterId, characterId);
      setGuild(res.guild);
      requestGuildCommand({ kind: "SYNC", reason: "MEMBER_KICKED" });
      showFeedback("Đã trục xuất thành viên khỏi Guild.");
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể trục xuất thành viên.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleLeaveGuild() {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      await guildApi.leaveGuild(authToken, characterId);
      setGuild(null);
      clearGuildChat();
      requestGuildCommand({ kind: "SYNC", reason: "MEMBER_LEFT" });
      showFeedback("Bạn đã rời khỏi Guild.");
      setActiveTab("SEARCH");
      await refreshGuildData();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể rời Guild.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDisbandGuild() {
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      await guildApi.disbandGuild(authToken, characterId);
      setGuild(null);
      setConfirmDisband(false);
      clearGuildChat();
      requestGuildCommand({ kind: "SYNC", reason: "GUILD_DISBANDED" });
      showFeedback("Guild đã được giải tán.");
      setActiveTab("CREATE");
      await refreshGuildData();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể giải tán Guild.", true);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !characterId || busyAction) return;
    setBusyAction(true);
    try {
      const res = await guildApi.updateAnnouncement(authToken, {
        characterId,
        announcement: annText.trim(),
      });
      setGuild(res.guild);
      requestGuildCommand({ kind: "SYNC", reason: "ANNOUNCEMENT_UPDATED" });
      showFeedback("Đã lưu thông báo Guild thành công!");
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Không thể cập nhật thông báo.", true);
    } finally {
      setBusyAction(false);
    }
  }

  function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !guild) return;
    requestGuildCommand({ kind: "CHAT", content: trimmed });
    setChatInput("");
  }

  const tabs: readonly { id: GuildTabId; label: string; visible: boolean; badge?: number }[] = [
    { id: "OVERVIEW", label: "Tổng Quan", visible: Boolean(guild) },
    { id: "MEMBERS", label: "Thành Viên", visible: Boolean(guild), badge: guild?.memberCount },
    { id: "CHAT", label: "Guild Chat", visible: Boolean(guild), badge: guildChatMessages.length || undefined },
    {
      id: "INVITATIONS",
      label: "Lời Mời",
      visible: true,
      badge:
        (guild ? guild.pendingInvitations.length : 0) + incomingInvites.length || undefined,
    },
    { id: "RANKS", label: "Cấp Bậc", visible: Boolean(guild) },
    { id: "ANNOUNCEMENT", label: "Thông Báo", visible: Boolean(guild) },
    { id: "LOGS", label: "Nhật Ký", visible: Boolean(guild) },
    { id: "CREATE", label: "Lập Guild", visible: !guild },
    { id: "SEARCH", label: "Tìm Guild", visible: true },
  ];

  const emblemMeta = guild ? getEmblemMeta(guild.emblem) : null;
  const expPct = guild
    ? Math.max(0, Math.min(100, (guild.experience / Math.max(1, guild.expRequired)) * 100))
    : 0;

  return (
    <section
      className="guild-panel"
      data-testid="guild-panel"
      role="dialog"
      aria-label="Guild Community Panel"
    >
      <header className="inventory-header guild-header">
        <div className="inventory-title-group">
          <span className="status-eyebrow">AETHELGARD ORDER · PERSISTENT GUILD</span>
          <h2 className="status-title" data-testid="guild-panel-title">
            {guild ? (
              <>
                <span style={{ color: emblemMeta?.color, marginRight: 6 }}>
                  {emblemMeta?.icon}
                </span>
                {guild.name} · <span className="guild-lv-tag">LV.{guild.level}</span>
              </>
            ) : (
              "Hệ Thống Bang Hội (Guild)"
            )}
          </h2>
        </div>

        <div className="guild-header-actions">
          <button
            type="button"
            className="hud-btn"
            data-testid="guild-refresh-btn"
            onClick={() => void refreshGuildData()}
            disabled={loading}
          >
            {loading ? "Đang tải..." : "Làm mới"}
          </button>
          <button
            type="button"
            className="dialogue-close-btn"
            data-testid="guild-close-btn"
            onClick={() => setGuildPanelOpen(false)}
            aria-label="Đóng bảng Guild"
          >
            <span>Đóng</span>
            <kbd className="dialogue-esc-kbd">G</kbd>
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="guild-tabs" role="tablist" aria-label="Guild Screens">
        {tabs
          .filter((t) => t.visible)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              data-testid={`guild-tab-${t.id.toLowerCase()}`}
              className={`guild-tab-btn ${activeTab === t.id ? "guild-tab-active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              <span>{t.label}</span>
              {t.badge ? <span className="guild-tab-badge">{t.badge}</span> : null}
            </button>
          ))}
      </nav>

      {/* Feedback Banner */}
      {statusMsg ? (
        <div
          className={`guild-feedback ${statusMsg.isError ? "guild-feedback-err" : "guild-feedback-ok"}`}
          data-testid="guild-feedback"
          role="status"
        >
          <span>{statusMsg.text}</span>
          <button
            type="button"
            className="guild-feedback-dismiss"
            onClick={() => setStatusMsg(null)}
            aria-label="Ẩn thông báo"
          >
            ×
          </button>
        </div>
      ) : null}

      {!authToken || !characterId ? (
        <div className="guild-empty-box">
          Cần đăng nhập tài khoản và chọn nhân vật để sử dụng hệ thống Guild lưu trữ PostgreSQL.
        </div>
      ) : (
        <div className="guild-body">
          {/* 1. GUILD OVERVIEW */}
          {activeTab === "OVERVIEW" && guild ? (
            <div className="guild-section" data-testid="guild-screen-overview">
              <div className="guild-overview-hero">
                <div
                  className="guild-emblem-crest"
                  style={{ borderColor: emblemMeta?.color, color: emblemMeta?.color }}
                >
                  <span>{emblemMeta?.icon}</span>
                </div>
                <div className="guild-overview-meta">
                  <div className="guild-overview-row">
                    <h3 data-testid="guild-overview-name">{guild.name}</h3>
                    <span className="guild-rank-pill guild-rank-leader">
                      {RANK_LABELS[guild.myRank]}
                    </span>
                  </div>
                  <p className="guild-overview-desc">
                    {guild.description || "Chưa có mô tả Bang Hội."}
                  </p>
                  <div className="guild-stat-chips">
                    <span>
                      Bang Chủ: <strong>{guild.leaderName}</strong>
                    </span>
                    <span data-testid="guild-overview-members">
                      Thành viên: <strong>{guild.memberCount}/{guild.maxMembers}</strong> ({onlineCount} Online)
                    </span>
                    <span data-testid="guild-overview-level">
                      Cấp Guild: <strong>LV {guild.level}</strong>
                    </span>
                  </div>
                  <div className="guild-exp-bar-wrap">
                    <div className="guild-exp-header">
                      <span>GUILD EXP</span>
                      <code data-testid="guild-overview-exp">
                        {guild.experience} / {guild.expRequired}
                      </code>
                    </div>
                    <div className="hud-hp-track">
                      <div className="hud-hp-fill status-exp-fill" style={{ width: `${expPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="guild-announcement-card">
                <div className="guild-card-title">📢 Thông Báo Bang Hội</div>
                <p data-testid="guild-overview-announcement">
                  {guild.announcement || "Chưa có thông báo mới."}
                </p>
              </div>

              <div className="guild-danger-row">
                {guild.myRank !== "GUILD_LEADER" ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    data-testid="guild-leave-btn"
                    disabled={busyAction}
                    onClick={() => void handleLeaveGuild()}
                  >
                    Rời khỏi Guild
                  </button>
                ) : !confirmDisband ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    data-testid="guild-disband-ask-btn"
                    disabled={busyAction}
                    onClick={() => setConfirmDisband(true)}
                  >
                    Giải Tán Guild
                  </button>
                ) : (
                  <div className="guild-confirm-box">
                    <span>Xác nhận giải tán vĩnh viễn "{guild.name}"?</span>
                    <button
                      type="button"
                      className="btn btn-danger"
                      data-testid="guild-disband-confirm-btn"
                      disabled={busyAction}
                      onClick={() => void handleDisbandGuild()}
                    >
                      Xác Nhận Giải Tán
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setConfirmDisband(false)}
                    >
                      Hủy
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* 2. MEMBER LIST */}
          {activeTab === "MEMBERS" && guild ? (
            <div className="guild-section" data-testid="guild-screen-members">
              <div className="guild-section-head">
                <strong>
                  Danh Sách Thành Viên ({onlineCount} Online / {guild.memberCount} Tổng)
                </strong>
                <span className="guild-sub-hint">Trạng thái Online/Zone đồng bộ trực tiếp từ Server</span>
              </div>
              <div className="guild-table-wrap">
                <table className="guild-table">
                  <thead>
                    <tr>
                      <th>Trạng thái</th>
                      <th>Nhân vật</th>
                      <th>Cấp bậc</th>
                      <th>Level</th>
                      <th>Khu vực (Zone)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mergedMembers.map((m) => (
                      <tr key={m.characterId} data-testid={`guild-member-row-${m.characterId}`}>
                        <td>
                          <span
                            className={`guild-presence-dot ${m.isOnline ? "dot-online" : "dot-offline"}`}
                            title={m.isOnline ? "Online" : "Offline"}
                          />
                          <span className="guild-presence-label">
                            {m.isOnline ? "ONLINE" : "OFFLINE"}
                          </span>
                        </td>
                        <td>
                          <strong>{m.characterName}</strong>
                          {m.characterId === characterId ? (
                            <span className="guild-me-tag"> (Bạn)</span>
                          ) : null}
                        </td>
                        <td>
                          <span className={`guild-rank-pill guild-rank-${m.rank.toLowerCase()}`}>
                            {RANK_LABELS[m.rank]}
                          </span>
                        </td>
                        <td>LV.{m.level}</td>
                        <td>
                          <code>{m.zoneId}</code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* 3. INVITATIONS */}
          {activeTab === "INVITATIONS" ? (
            <div className="guild-section" data-testid="guild-screen-invitations">
              {guild && canInvite ? (
                <div className="guild-subcard">
                  <div className="guild-card-title">✉ Mời Thành Viên Mới</div>
                  <div className="guild-inline-form">
                    <input
                      type="text"
                      className="guild-input"
                      data-testid="guild-invite-input"
                      placeholder="Nhập tên nhân vật muốn mời..."
                      value={inviteTargetName}
                      onChange={(e) => setInviteTargetName(e.target.value)}
                      maxLength={32}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      data-testid="guild-invite-send-btn"
                      disabled={busyAction || !inviteTargetName.trim()}
                      onClick={() => void handleInvite()}
                    >
                      Gửi Lời Mời
                    </button>
                  </div>
                  {onlinePlayers.length > 0 ? (
                    <div className="guild-quick-online">
                      <span>Người chơi đang online:</span>
                      {onlinePlayers.slice(0, 6).map((p) => (
                        <button
                          key={p.characterId}
                          type="button"
                          className="guild-chip-btn"
                          onClick={() => void handleInvite(p.name)}
                        >
                          + {p.name} (LV.{p.level})
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="guild-card-title" style={{ marginTop: 12 }}>
                    Lời Mời Đang Chờ Phản Hồi ({guild.pendingInvitations.length})
                  </div>
                  {guild.pendingInvitations.length === 0 ? (
                    <p className="guild-muted">Không có lời mời nào đang chờ.</p>
                  ) : (
                    <ul className="guild-list">
                      {guild.pendingInvitations.map((inv) => (
                        <li key={inv.invitationId} className="guild-list-row">
                          <div>
                            <strong>{inv.targetName}</strong>
                            <span className="guild-muted">
                              {" "}
                              · Mời bởi {inv.inviterName} · Hết hạn {formatShortTime(inv.expiresAt)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            data-testid={`guild-cancel-invite-${inv.invitationId}`}
                            disabled={busyAction}
                            onClick={() => void handleCancelInvite(inv.invitationId)}
                          >
                            Hủy Lời Mời
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              <div className="guild-subcard">
                <div className="guild-card-title">
                  📨 Lời Mời Gia Nhập Guild Gửi Đến Bạn ({incomingInvites.length})
                </div>
                {incomingInvites.length === 0 ? (
                  <p className="guild-muted">Hiện chưa có lời mời Guild nào.</p>
                ) : (
                  <ul className="guild-list">
                    {incomingInvites.map((inv) => (
                      <li
                        key={inv.invitationId}
                        className="guild-list-row"
                        data-testid={`guild-incoming-invite-${inv.invitationId}`}
                      >
                        <div>
                          <strong>
                            {getEmblemMeta(inv.guildEmblem).icon} {inv.guildName} (LV.{inv.guildLevel})
                          </strong>
                          <div className="guild-muted">
                            Mời bởi {inv.inviterName} · Hết hạn {formatShortTime(inv.expiresAt)}
                          </div>
                        </div>
                        <div className="guild-row-actions">
                          <button
                            type="button"
                            className="btn btn-primary"
                            data-testid={`guild-accept-invite-${inv.invitationId}`}
                            disabled={busyAction || Boolean(guild)}
                            onClick={() => void handleAcceptInvite(inv.invitationId)}
                          >
                            Chấp Nhận
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            data-testid={`guild-decline-invite-${inv.invitationId}`}
                            disabled={busyAction}
                            onClick={() => void handleDeclineInvite(inv.invitationId)}
                          >
                            Từ Chối
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}

          {/* 4. RANK MANAGEMENT */}
          {activeTab === "RANKS" && guild ? (
            <div className="guild-section" data-testid="guild-screen-ranks">
              <div className="guild-section-head">
                <strong>Quản Lý Cấp Bậc & Thành Viên</strong>
                <span className="guild-sub-hint">
                  Quyền hạn hiện tại: {RANK_LABELS[guild.myRank]} (Mọi thay đổi được xác minh trên Server)
                </span>
              </div>
              <ul className="guild-list">
                {mergedMembers.map((m) => {
                  const isSelf = m.characterId === characterId;
                  const canKickTarget =
                    !isSelf &&
                    m.rank !== "GUILD_LEADER" &&
                    ((myRank === "GUILD_LEADER") ||
                      (myRank === "VICE_LEADER" && (m.rank === "OFFICER" || m.rank === "MEMBER")) ||
                      (myRank === "OFFICER" && m.rank === "MEMBER"));
                  const canChangeRank =
                    !isSelf &&
                    m.rank !== "GUILD_LEADER" &&
                    canManageRanks &&
                    (myRank === "GUILD_LEADER" || (myRank === "VICE_LEADER" && m.rank !== "VICE_LEADER"));

                  return (
                    <li key={m.characterId} className="guild-list-row">
                      <div>
                        <strong>{m.characterName}</strong>{" "}
                        <span className={`guild-rank-pill guild-rank-${m.rank.toLowerCase()}`}>
                          {RANK_LABELS[m.rank]}
                        </span>
                      </div>
                      <div className="guild-row-actions">
                        {canChangeRank ? (
                          <select
                            className="guild-select"
                            aria-label={`Đổi cấp bậc của ${m.characterName}`}
                            value={m.rank}
                            disabled={busyAction}
                            onChange={(e) =>
                              void handleUpdateRank(
                                m.characterId,
                                e.target.value as Exclude<GuildRankDTO, "GUILD_LEADER">,
                              )
                            }
                          >
                            {myRank === "GUILD_LEADER" ? (
                              <option value="VICE_LEADER">Phó Bang (VICE_LEADER)</option>
                            ) : null}
                            <option value="OFFICER">Sĩ Quan (OFFICER)</option>
                            <option value="MEMBER">Thành Viên (MEMBER)</option>
                          </select>
                        ) : null}
                        {myRank === "GUILD_LEADER" && !isSelf ? (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busyAction}
                            onClick={() => void handleTransferLeader(m.characterId)}
                          >
                            Chuyển Bang Chủ
                          </button>
                        ) : null}
                        {canKickTarget ? (
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={busyAction}
                            onClick={() => void handleKick(m.characterId)}
                          >
                            Trục Xuất
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {/* 5. ANNOUNCEMENT */}
          {activeTab === "ANNOUNCEMENT" && guild ? (
            <div className="guild-section" data-testid="guild-screen-announcement">
              <form className="guild-form" onSubmit={(e) => void handleSaveAnnouncement(e)}>
                <label className="guild-field">
                  <span>Thông Báo Bang Hội (tối đa {GUILD_CONSTANTS.ANNOUNCEMENT_MAX_LENGTH} ký tự)</span>
                  <textarea
                    className="guild-textarea"
                    data-testid="guild-announcement-input"
                    rows={4}
                    maxLength={GUILD_CONSTANTS.ANNOUNCEMENT_MAX_LENGTH}
                    value={annText}
                    disabled={!canEditAnnouncement || busyAction}
                    onChange={(e) => setAnnText(e.target.value)}
                    placeholder="Nhập thông báo cho toàn bộ thành viên Guild..."
                  />
                </label>
                <label className="guild-field">
                  <span>Mô Tả Công Khai (hiển thị trong Tìm Kiếm Guild)</span>
                  <textarea
                    className="guild-textarea"
                    data-testid="guild-description-edit-input"
                    rows={3}
                    maxLength={GUILD_CONSTANTS.DESCRIPTION_MAX_LENGTH}
                    value={descText}
                    disabled={!canEditAnnouncement || busyAction}
                    onChange={(e) => setDescText(e.target.value)}
                  />
                </label>
                {canEditAnnouncement ? (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    data-testid="guild-save-announcement-btn"
                    disabled={busyAction}
                  >
                    Lưu Thông Báo
                  </button>
                ) : (
                  <p className="guild-muted">Chỉ Bang Chủ hoặc Phó Bang mới được chỉnh sửa thông báo.</p>
                )}
              </form>
            </div>
          ) : null}

          {/* 6. REALTIME CROSS-ROOM GUILD CHAT */}
          {activeTab === "CHAT" && guild ? (
            <div className="guild-section guild-chat-section" data-testid="guild-screen-chat">
              <div className="guild-chat-feed" data-testid="guild-chat-feed">
                {guildChatMessages.length === 0 ? (
                  <div className="guild-muted">
                    Chưa có tin nhắn nào trong phiên này. Kênh Guild Chat hoạt động xuyên mọi Zone Room!
                  </div>
                ) : (
                  guildChatMessages.map((msg) => (
                    <div key={msg.messageId} className="guild-chat-line">
                      <span className="guild-chat-time">[{formatShortTime(msg.timestamp)}]</span>
                      <span className={`guild-rank-mini guild-rank-${msg.senderRank.toLowerCase()}`}>
                        {RANK_LABELS[msg.senderRank]}
                      </span>
                      <strong className="guild-chat-sender">{msg.senderName}:</strong>
                      <span className="guild-chat-text">{msg.content}</span>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>
              <form className="guild-inline-form" onSubmit={handleSendChat}>
                <input
                  type="text"
                  className="guild-input"
                  data-testid="guild-chat-input"
                  placeholder="Nhắn tin cho thành viên Guild (xuyên Room)..."
                  value={chatInput}
                  maxLength={GUILD_CONSTANTS.CHAT_MAX_LENGTH}
                  onChange={(e) => setChatInput(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  data-testid="guild-chat-send-btn"
                  disabled={!chatInput.trim()}
                >
                  Gửi
                </button>
              </form>
            </div>
          ) : null}

          {/* 7. ACTIVITY LOG */}
          {activeTab === "LOGS" && guild ? (
            <div className="guild-section" data-testid="guild-screen-logs">
              <div className="guild-section-head">
                <strong>Nhật Ký Hoạt Động Bang Hội (PostgreSQL Audit Log)</strong>
              </div>
              {guild.activityLogs.length === 0 ? (
                <p className="guild-muted">Chưa có lịch sử hoạt động.</p>
              ) : (
                <ul className="guild-log-list">
                  {guild.activityLogs.map((log) => (
                    <li key={log.id} className="guild-log-item">
                      <span className="guild-log-type">{log.actionType}</span>
                      <span className="guild-log-summary">{log.summary}</span>
                      <span className="guild-log-time">{formatShortTime(log.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {/* 8. CREATE GUILD */}
          {activeTab === "CREATE" && !guild ? (
            <div className="guild-section" data-testid="guild-screen-create">
              <form className="guild-form" onSubmit={(e) => void handleCreateGuild(e)}>
                <label className="guild-field">
                  <span>Tên Guild ({GUILD_CONSTANTS.NAME_MIN_LENGTH}–{GUILD_CONSTANTS.NAME_MAX_LENGTH} ký tự, duy nhất)</span>
                  <input
                    type="text"
                    className="guild-input"
                    data-testid="guild-create-name-input"
                    placeholder="Ví dụ: Knights of Aethelgard"
                    minLength={GUILD_CONSTANTS.NAME_MIN_LENGTH}
                    maxLength={GUILD_CONSTANTS.NAME_MAX_LENGTH}
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    required
                  />
                </label>
                <div className="guild-field">
                  <span>Biểu Tượng Bang Hội (Emblem)</span>
                  <div className="guild-emblem-grid">
                    {GUILD_CONSTANTS.EMBLEMS.map((em) => {
                      const meta = getEmblemMeta(em);
                      return (
                        <button
                          key={em}
                          type="button"
                          className={`guild-emblem-option ${createEmblem === em ? "guild-emblem-selected" : ""}`}
                          onClick={() => setCreateEmblem(em)}
                        >
                          <span style={{ color: meta.color, fontSize: "1.1rem" }}>{meta.icon}</span>
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="guild-field">
                  <span>Mô Tả Bang Hội</span>
                  <textarea
                    className="guild-textarea"
                    data-testid="guild-create-desc-input"
                    rows={3}
                    maxLength={GUILD_CONSTANTS.DESCRIPTION_MAX_LENGTH}
                    placeholder="Sứ mệnh chinh phục 100 tầng Aethelgard..."
                    value={createDesc}
                    onChange={(e) => setCreateDesc(e.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className="btn btn-primary"
                  data-testid="guild-create-submit-btn"
                  disabled={busyAction || createName.trim().length < GUILD_CONSTANTS.NAME_MIN_LENGTH}
                >
                  {busyAction ? "Đang khởi tạo..." : "Thành Lập Guild"}
                </button>
              </form>
            </div>
          ) : null}

          {/* 9. SEARCH GUILD (Public Directory Only — zero private info) */}
          {activeTab === "SEARCH" ? (
            <div className="guild-section" data-testid="guild-screen-search">
              <div className="guild-inline-form">
                <input
                  type="text"
                  className="guild-input"
                  data-testid="guild-search-input"
                  placeholder="Tìm kiếm tên Guild công khai..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  data-testid="guild-search-btn"
                  onClick={() => void runSearchGuilds(searchQuery)}
                >
                  Tìm Kiếm
                </button>
              </div>
              {searchResults.length === 0 ? (
                <p className="guild-muted">Không tìm thấy Guild nào phù hợp.</p>
              ) : (
                <div className="guild-search-grid">
                  {searchResults.map((g) => {
                    const meta = getEmblemMeta(g.emblem);
                    return (
                      <div key={g.guildId} className="guild-search-card" data-testid={`guild-search-item-${g.guildId}`}>
                        <div className="guild-search-head">
                          <span style={{ color: meta.color, fontSize: "1.15rem" }}>{meta.icon}</span>
                          <strong>{g.name}</strong>
                          <span className="guild-lv-tag">LV.{g.level}</span>
                        </div>
                        <p className="guild-muted">{g.description || "Không có mô tả."}</p>
                        <div className="guild-search-meta">
                          <span>Bang Chủ: {g.leaderName}</span>
                          <span>
                            Thành viên: {g.memberCount}/{g.maxMembers}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
