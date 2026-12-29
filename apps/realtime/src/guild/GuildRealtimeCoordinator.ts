import crypto from "node:crypto";
import { prisma } from "@infinite-realm/database";
import {
  GUILD_CONSTANTS,
  SERVER_EVENT_TYPES,
  type GuildChatMessageDTO,
  type GuildPresenceSyncDTO,
  type GuildRankDTO,
  type GuildRealtimeEventDTO,
} from "@infinite-realm/shared";
import type { SimPlayer } from "../simulation/SimEntities.js";
import { sharedNodeCoordinator } from "../world/RealtimeNodeCoordinator.js";

export interface CachedGuildMembership {
  readonly guildId: string;
  readonly rank: GuildRankDTO;
}

export type GuildChatResult =
  | { readonly ok: true; readonly message: GuildChatMessageDTO; readonly recipientCount: number }
  | { readonly ok: false; readonly code: string; readonly message: string };

function sanitizeGuildChatContent(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .trim();
}

/**
 * Node-wide Guild Realtime Coordinator (Task 018):
 * - Cross-room Guild Chat delivery (strictly isolated per guildId, zero leakage to outsiders).
 * - Cross-room authoritative Online/Offline + Map/Zone/Instance presence sync.
 * - Zero DB reads/writes per simulation tick (event-driven DB refresh on join/sync/chat only).
 * - Completely independent from PartyManager.
 */
export class GuildRealtimeCoordinator {
  private readonly charMembership = new Map<string, CachedGuildMembership>();
  private readonly guildMemberSets = new Map<string, Set<string>>();
  private readonly lastPresenceSignature = new Map<string, string>();
  private chatMessagesDelivered = 0;

  public getMetrics(): {
    readonly trackedGuilds: number;
    readonly trackedMembers: number;
    readonly chatMessagesDelivered: number;
  } {
    return {
      trackedGuilds: this.guildMemberSets.size,
      trackedMembers: this.charMembership.size,
      chatMessagesDelivered: this.chatMessagesDelivered,
    };
  }

  /**
   * Called on WorldRoom.onJoin for authenticated players.
   * Loads character's persistent Guild membership from PostgreSQL and broadcasts live presence to guildmates.
   */
  public async onPlayerJoined(player: SimPlayer): Promise<void> {
    if (!player.authenticated || !player.characterId) return;
    await this.refreshCharacterGuildFromDb(player.characterId, true);
  }

  /**
   * Called on WorldRoom.onLeave when a player genuinely disconnects (not during a room transfer).
   */
  public onPlayerLeft(characterId: string): void {
    const cached = this.charMembership.get(characterId);
    if (!cached) return;
    this.broadcastPresenceForGuild(cached.guildId, true);
  }

  /**
   * Refreshes one character's Guild membership + that Guild's full member roster from PostgreSQL.
   * Invoked on join, on explicit `guild_sync_request` (after REST API Guild mutations), or when needed.
   */
  public async refreshCharacterGuildFromDb(
    characterId: string,
    broadcastPresence = true,
    notifyReason?: string,
  ): Promise<string | null> {
    const prevGuildId = this.charMembership.get(characterId)?.guildId ?? null;

    const row = await prisma.guildMember.findUnique({
      where: { characterId },
      select: { guildId: true, rank: true },
    });

    if (!row) {
      this.detachCharacterFromCache(characterId);
      if (prevGuildId) {
        await this.refreshGuildRosterFromDb(prevGuildId);
        if (broadcastPresence) {
          this.broadcastPresenceForGuild(prevGuildId, true);
        }
        if (notifyReason) {
          this.broadcastGuildEvent(prevGuildId, this.mapReasonToEventType(notifyReason), notifyReason);
        }
      }
      return null;
    }

    const newGuildId = row.guildId;
    if (prevGuildId && prevGuildId !== newGuildId) {
      this.detachCharacterFromCache(characterId);
      await this.refreshGuildRosterFromDb(prevGuildId);
      if (broadcastPresence) {
        this.broadcastPresenceForGuild(prevGuildId, true);
      }
    }

    await this.refreshGuildRosterFromDb(newGuildId);

    if (broadcastPresence) {
      this.broadcastPresenceForGuild(newGuildId, true);
    }
    if (notifyReason) {
      this.broadcastGuildEvent(newGuildId, this.mapReasonToEventType(notifyReason), notifyReason);
    }

    return newGuildId;
  }

  /**
   * Loads the authoritative member list for a Guild from PostgreSQL into memory.
   * Ensures kicked/left members are evicted from cache and newly joined members receive events.
   */
  public async refreshGuildRosterFromDb(guildId: string): Promise<Set<string>> {
    const rows = await prisma.guildMember.findMany({
      where: { guildId },
      select: { characterId: true, rank: true },
    });

    const previousSet = this.guildMemberSets.get(guildId);
    const nextSet = new Set<string>();

    for (const r of rows) {
      nextSet.add(r.characterId);
      this.charMembership.set(r.characterId, {
        guildId,
        rank: r.rank as GuildRankDTO,
      });
    }

    if (previousSet) {
      for (const oldCharId of previousSet) {
        if (!nextSet.has(oldCharId)) {
          const cur = this.charMembership.get(oldCharId);
          if (cur && cur.guildId === guildId) {
            this.charMembership.delete(oldCharId);
          }
        }
      }
    }

    if (nextSet.size === 0) {
      this.guildMemberSets.delete(guildId);
      this.lastPresenceSignature.delete(guildId);
    } else {
      this.guildMemberSets.set(guildId, nextSet);
    }

    return nextSet;
  }

  /**
   * Authoritative cross-room Guild Chat handler.
   * - Never trusts guildId / senderId / senderRank from client.
   * - Verifies active PostgreSQL membership (so freshly kicked/disbanded players cannot chat).
   * - Sanitizes HTML/XSS and delivers ONLY to online members of the same Guild across ALL rooms.
   */
  public async sendGuildChat(actor: SimPlayer | undefined, rawContent: string): Promise<GuildChatResult> {
    if (!actor || !actor.authenticated || !actor.characterId) {
      return {
        ok: false,
        code: "GUILD_AUTH_REQUIRED",
        message: "Cần đăng nhập nhân vật hợp lệ để sử dụng Guild Chat.",
      };
    }

    const sanitized = sanitizeGuildChatContent(rawContent);
    if (sanitized.length === 0 || sanitized.length > GUILD_CONSTANTS.CHAT_MAX_LENGTH) {
      return {
        ok: false,
        code: "INVALID_GUILD_CHAT",
        message: `Tin nhắn Guild phải từ 1 đến ${GUILD_CONSTANTS.CHAT_MAX_LENGTH} ký tự.`,
      };
    }

    // Authoritative membership check against PostgreSQL indexed characterId @unique
    const membership = await prisma.guildMember.findUnique({
      where: { characterId: actor.characterId },
      select: { guildId: true, rank: true },
    });

    if (!membership) {
      this.detachCharacterFromCache(actor.characterId);
      return {
        ok: false,
        code: "NOT_IN_GUILD",
        message: "Bạn hiện không thuộc Guild nào.",
      };
    }

    // Refresh roster set so kicked/left players NEVER receive this message and new joins DO receive it
    const memberIds = await this.refreshGuildRosterFromDb(membership.guildId);

    const dto: GuildChatMessageDTO = {
      messageId: `gmsg_${crypto.randomUUID().slice(0, 12)}`,
      guildId: membership.guildId,
      senderCharacterId: actor.characterId,
      senderName: actor.name,
      senderRank: membership.rank as GuildRankDTO,
      content: sanitized,
      timestamp: Date.now(),
    };

    let recipientCount = 0;
    for (const memberCharId of memberIds) {
      if (sharedNodeCoordinator.sendToCharacter(memberCharId, SERVER_EVENT_TYPES.GUILD_CHAT_MESSAGE, dto)) {
        recipientCount += 1;
      }
    }

    this.chatMessagesDelivered += 1;
    return { ok: true, message: dto, recipientCount };
  }

  /**
   * Periodic zero-DB presence sync across all cached Guilds.
   * Only emits `GUILD_PRESENCE_SYNC` when at least one member's online/zone/instance/level changed.
   */
  public syncPresenceTick(): void {
    if (this.guildMemberSets.size === 0) return;
    const onlinePlayers = sharedNodeCoordinator.collectAllAuthenticatedPlayers();

    for (const guildId of this.guildMemberSets.keys()) {
      this.broadcastPresenceForGuild(guildId, false, onlinePlayers);
    }
  }

  public broadcastPresenceForGuild(
    guildId: string,
    force = false,
    precomputedOnline?: Map<string, SimPlayer>,
  ): void {
    const memberIds = this.guildMemberSets.get(guildId);
    if (!memberIds || memberIds.size === 0) return;

    const onlinePlayers = precomputedOnline ?? sharedNodeCoordinator.collectAllAuthenticatedPlayers();
    const members: {
      readonly characterId: string;
      readonly isOnline: boolean;
      readonly mapId: string;
      readonly zoneId: string;
      readonly instanceId: string;
      readonly level: number;
    }[] = [];

    const onlineRecipientIds: string[] = [];
    const sigParts: string[] = [];

    for (const charId of memberIds) {
      const sim = onlinePlayers.get(charId);
      const pres = sharedNodeCoordinator.getCharacterPresence(charId);
      const isOnline = Boolean(sim && !sim.disconnected && pres);
      const mapId = sim?.mapId ?? pres?.mapId ?? "floor_01_aethelgard";
      const zoneId = sim?.zoneId ?? pres?.zoneId ?? "STARTING_CITY";
      const instanceId = pres?.instanceKey ?? "";
      const level = sim?.level ?? 1;

      if (isOnline) {
        onlineRecipientIds.push(charId);
      }

      members.push({
        characterId: charId,
        isOnline,
        mapId,
        zoneId,
        instanceId,
        level,
      });

      sigParts.push(`${charId}:${isOnline ? 1 : 0}:${zoneId}:${instanceId}:${level}`);
    }

    if (onlineRecipientIds.length === 0) {
      this.lastPresenceSignature.delete(guildId);
      return;
    }

    sigParts.sort();
    const nextSig = sigParts.join("|");
    if (!force && this.lastPresenceSignature.get(guildId) === nextSig) {
      return;
    }
    this.lastPresenceSignature.set(guildId, nextSig);

    const payload: GuildPresenceSyncDTO = {
      guildId,
      members,
      updatedAt: Date.now(),
    };

    for (const targetCharId of onlineRecipientIds) {
      sharedNodeCoordinator.sendToCharacter(targetCharId, SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, payload);
    }
  }

  public broadcastGuildEvent(
    guildId: string,
    eventType: GuildRealtimeEventDTO["eventType"],
    summary: string,
    extra?: { readonly level?: number; readonly experience?: number },
  ): void {
    const memberIds = this.guildMemberSets.get(guildId);
    if (!memberIds || memberIds.size === 0) return;

    const payload: GuildRealtimeEventDTO = {
      guildId,
      eventType,
      summary,
      level: extra?.level,
      experience: extra?.experience,
      timestamp: Date.now(),
    };

    for (const charId of memberIds) {
      sharedNodeCoordinator.sendToCharacter(charId, SERVER_EVENT_TYPES.GUILD_EVENT, payload);
    }
  }

  private detachCharacterFromCache(characterId: string): void {
    const prev = this.charMembership.get(characterId);
    if (!prev) return;
    this.charMembership.delete(characterId);
    const set = this.guildMemberSets.get(prev.guildId);
    if (set) {
      set.delete(characterId);
      if (set.size === 0) {
        this.guildMemberSets.delete(prev.guildId);
        this.lastPresenceSignature.delete(prev.guildId);
      }
    }
  }

  private mapReasonToEventType(reason: string): GuildRealtimeEventDTO["eventType"] {
    switch (reason) {
      case "GUILD_LEVEL_UP":
      case "MEMBER_JOINED":
      case "MEMBER_LEFT":
      case "MEMBER_KICKED":
      case "RANK_CHANGED":
      case "ANNOUNCEMENT_UPDATED":
      case "GUILD_DISBANDED":
        return reason;
      default:
        return "GUILD_UPDATED";
    }
  }
}

export const sharedGuildCoordinator = new GuildRealtimeCoordinator();
