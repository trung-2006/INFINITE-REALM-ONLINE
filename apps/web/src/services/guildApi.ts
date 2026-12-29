import type {
  GuildActivityLogDTO,
  GuildDetailDTO,
  GuildInvitationDTO,
  GuildPublicSummaryDTO,
  GuildRankDTO,
} from "@infinite-realm/shared";
import { ApiRequestError } from "./playerApi";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:3001";

async function guildRequestJson<T>(
  path: string,
  options: {
    readonly method?: string;
    readonly token?: string | null;
    readonly body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(
      0,
      "NETWORK_ERROR",
      "Không thể kết nối máy chủ Guild API (http://localhost:3001).",
    );
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      typeof data.error === "string" ? data.error : "GUILD_API_ERROR",
      typeof data.message === "string" ? data.message : `Lỗi máy chủ Guild (${response.status}).`,
    );
  }

  return data as T;
}

export const guildApi = {
  searchGuilds(q = "", limit = 20): Promise<{ guilds: GuildPublicSummaryDTO[] }> {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    params.set("limit", String(limit));
    return guildRequestJson<{ guilds: GuildPublicSummaryDTO[] }>(
      `/api/guilds/search?${params.toString()}`,
    );
  },

  getMyGuild(token: string, characterId: string): Promise<{ guild: GuildDetailDTO | null }> {
    return guildRequestJson<{ guild: GuildDetailDTO | null }>(
      `/api/guilds/my?characterId=${encodeURIComponent(characterId)}`,
      { token },
    );
  },

  getIncomingInvitations(
    token: string,
    characterId: string,
  ): Promise<{ invitations: GuildInvitationDTO[] }> {
    return guildRequestJson<{ invitations: GuildInvitationDTO[] }>(
      `/api/guilds/invitations/incoming?characterId=${encodeURIComponent(characterId)}`,
      { token },
    );
  },

  createGuild(
    token: string,
    payload: { characterId: string; name: string; description?: string; emblem?: string },
  ): Promise<{ guild: GuildDetailDTO }> {
    return guildRequestJson<{ guild: GuildDetailDTO }>("/api/guilds", {
      method: "POST",
      token,
      body: payload,
    });
  },

  inviteMember(
    token: string,
    payload: { characterId: string; targetCharacterId?: string; targetName?: string },
  ): Promise<{ invitation: GuildInvitationDTO }> {
    return guildRequestJson<{ invitation: GuildInvitationDTO }>("/api/guilds/invitations", {
      method: "POST",
      token,
      body: payload,
    });
  },

  acceptInvitation(
    token: string,
    invitationId: string,
    characterId: string,
  ): Promise<{ guild: GuildDetailDTO }> {
    return guildRequestJson<{ guild: GuildDetailDTO }>(
      `/api/guilds/invitations/${encodeURIComponent(invitationId)}/accept`,
      { method: "POST", token, body: { characterId } },
    );
  },

  declineInvitation(
    token: string,
    invitationId: string,
    characterId: string,
  ): Promise<{ status: string }> {
    return guildRequestJson<{ status: string }>(
      `/api/guilds/invitations/${encodeURIComponent(invitationId)}/decline`,
      { method: "POST", token, body: { characterId } },
    );
  },

  cancelInvitation(
    token: string,
    invitationId: string,
    characterId: string,
  ): Promise<{ status: string }> {
    return guildRequestJson<{ status: string }>(
      `/api/guilds/invitations/${encodeURIComponent(invitationId)}?characterId=${encodeURIComponent(characterId)}`,
      { method: "DELETE", token },
    );
  },

  updateMemberRank(
    token: string,
    targetCharacterId: string,
    payload: { characterId: string; rank: Exclude<GuildRankDTO, "GUILD_LEADER"> },
  ): Promise<{ guild: GuildDetailDTO }> {
    return guildRequestJson<{ guild: GuildDetailDTO }>(
      `/api/guilds/members/${encodeURIComponent(targetCharacterId)}/rank`,
      { method: "PATCH", token, body: payload },
    );
  },

  transferLeadership(
    token: string,
    payload: { characterId: string; targetCharacterId: string },
  ): Promise<{ guild: GuildDetailDTO }> {
    return guildRequestJson<{ guild: GuildDetailDTO }>("/api/guilds/transfer-leader", {
      method: "POST",
      token,
      body: payload,
    });
  },

  kickMember(
    token: string,
    targetCharacterId: string,
    characterId: string,
  ): Promise<{ guild: GuildDetailDTO }> {
    return guildRequestJson<{ guild: GuildDetailDTO }>(
      `/api/guilds/members/${encodeURIComponent(targetCharacterId)}?characterId=${encodeURIComponent(characterId)}`,
      { method: "DELETE", token },
    );
  },

  leaveGuild(token: string, characterId: string): Promise<{ status: string }> {
    return guildRequestJson<{ status: string }>("/api/guilds/leave", {
      method: "POST",
      token,
      body: { characterId },
    });
  },

  disbandGuild(token: string, characterId: string): Promise<{ status: string }> {
    return guildRequestJson<{ status: string }>(
      `/api/guilds?characterId=${encodeURIComponent(characterId)}`,
      { method: "DELETE", token },
    );
  },

  updateAnnouncement(
    token: string,
    payload: { characterId: string; announcement: string },
  ): Promise<{ guild: GuildDetailDTO }> {
    return guildRequestJson<{ guild: GuildDetailDTO }>("/api/guilds/announcement", {
      method: "PATCH",
      token,
      body: payload,
    });
  },

  getActivityLogs(
    token: string,
    characterId: string,
    limit = 40,
  ): Promise<{ logs: GuildActivityLogDTO[] }> {
    return guildRequestJson<{ logs: GuildActivityLogDTO[] }>(
      `/api/guilds/logs?characterId=${encodeURIComponent(characterId)}&limit=${limit}`,
      { token },
    );
  },
};
