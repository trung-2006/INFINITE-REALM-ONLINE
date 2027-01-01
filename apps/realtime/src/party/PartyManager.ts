import crypto from "node:crypto";
import {
  PARTY_CONSTANTS,
  type PartyChatMessageDTO,
  type PartyInvitationDTO,
  type PartySnapshotDTO,
} from "@infinite-realm/shared";
import { PartyMemberState, PartyState, serializePartyState } from "../schema/PartyState.js";
import type { SimPlayer } from "../simulation/SimEntities.js";

export interface PartyManagerOptions {
  readonly maxMembers?: number;
  readonly invitationTtlMs?: number;
  readonly inviteTargetCooldownMs?: number;
  readonly offlineGraceMs?: number;
  readonly leaderOfflineTransferMs?: number;
  readonly chatMaxLength?: number;
}

export interface InternalParty {
  readonly partyId: string;
  readonly state: PartyState;
  readonly memberOfflineSince: Map<string, number>;
  readonly createdAt: number;
}

export interface InternalInvitation {
  readonly dto: PartyInvitationDTO;
}

export type PartyResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: string; readonly message: string };

export interface PartyTickEvents {
  readonly expiredInvitations: readonly PartyInvitationDTO[];
  readonly updatedParties: readonly InternalParty[];
  readonly disbandedParties: readonly {
    readonly partyId: string;
    readonly formerMemberIds: readonly string[];
    readonly reason: string;
  }[];
  readonly leaderTransfers: readonly {
    readonly party: InternalParty;
    readonly oldLeaderId: string;
    readonly newLeaderId: string;
    readonly newLeaderName: string;
  }[];
}

export function sanitizePartyChatContent(raw: string): string {
  // Strip control chars (except normal space) and escape HTML entities to prevent XSS
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
  return cleaned
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Server-Authoritative Party & Social Manager (Task 016):
 * - Single source of truth for Parties (max 5 members, 1 party/player, 1 leader/party).
 * - Atomic synchronous operations eliminate race conditions (simultaneous accept/full/duplicate).
 * - Tracks members by persisted `characterId` so reconnects seamlessly restore Party membership.
 * - Keeps Party state strictly private (never broadcast globally on WorldState).
 */
export class PartyManager {
  private readonly maxMembers: number;
  private readonly invitationTtlMs: number;
  private readonly inviteTargetCooldownMs: number;
  private readonly offlineGraceMs: number;
  private readonly leaderOfflineTransferMs: number;
  private readonly chatMaxLength: number;

  private readonly parties = new Map<string, InternalParty>();
  private readonly characterToPartyId = new Map<string, string>();
  private readonly invitations = new Map<string, InternalInvitation>();
  /** `${partyId}:${targetCharacterId}` -> invitationId (prevents duplicate invitations) */
  private readonly pendingPairIndex = new Map<string, string>();
  /** `${inviterCharacterId}:${targetCharacterId}` -> nextAllowedTimestampMs */
  private readonly invitePairCooldowns = new Map<string, number>();

  constructor(options: PartyManagerOptions = {}) {
    this.maxMembers = options.maxMembers ?? PARTY_CONSTANTS.MAX_MEMBERS;
    this.invitationTtlMs = options.invitationTtlMs ?? PARTY_CONSTANTS.INVITATION_TTL_MS;
    this.inviteTargetCooldownMs =
      options.inviteTargetCooldownMs ?? PARTY_CONSTANTS.INVITE_TARGET_COOLDOWN_MS;
    this.offlineGraceMs = options.offlineGraceMs ?? PARTY_CONSTANTS.OFFLINE_GRACE_MS;
    this.leaderOfflineTransferMs =
      options.leaderOfflineTransferMs ?? PARTY_CONSTANTS.LEADER_OFFLINE_TRANSFER_MS;
    this.chatMaxLength = options.chatMaxLength ?? PARTY_CONSTANTS.CHAT_MAX_LENGTH;
  }

  public getPartyCount(): number {
    return this.parties.size;
  }

  public getPendingInvitationCount(): number {
    return this.invitations.size;
  }

  public getPartyById(partyId: string): InternalParty | undefined {
    return this.parties.get(partyId);
  }

  public getPartyForCharacter(characterId: string): InternalParty | undefined {
    const pid = this.characterToPartyId.get(characterId);
    return pid ? this.parties.get(pid) : undefined;
  }

  public getSnapshotForCharacter(characterId: string): PartySnapshotDTO | null {
    const party = this.getPartyForCharacter(characterId);
    return party ? serializePartyState(party.state) : null;
  }

  public getMemberCharacterIds(partyId: string): string[] {
    const party = this.parties.get(partyId);
    if (!party) return [];
    const ids: string[] = [];
    party.state.members.forEach((m) => ids.push(m.memberId));
    return ids;
  }

  private ensureAuthenticatedPlayer(player: SimPlayer | undefined): PartyResult<SimPlayer> {
    if (!player || !player.authenticated || !player.characterId) {
      return {
        ok: false,
        code: "PARTY_AUTH_REQUIRED",
        message: "Chỉ nhân vật đã đăng nhập hợp lệ mới có thể sử dụng hệ thống Party.",
      };
    }
    return { ok: true, data: player };
  }

  private buildMemberSchema(player: SimPlayer, isLeader: boolean, nowMs: number): PartyMemberState {
    const m = new PartyMemberState();
    m.memberId = player.characterId;
    m.memberName = player.name;
    m.level = player.level;
    m.mapId = player.mapId;
    m.zoneId = player.zoneId;
    m.instanceId = player.instanceKey ?? "floor_01_shared";
    m.dungeonInstanceId = player.dungeonInstanceId;
    m.hp = Math.round(player.hp);
    m.maxHp = Math.max(1, Math.round(player.finalStats.maxHp));
    m.mp = Math.round(player.mp);
    m.maxMp = Math.max(1, Math.round(player.finalStats.maxMp));
    m.isOnline = !player.disconnected;
    m.isDead = player.isDead;
    m.isLeader = isLeader;
    m.joinedAt = nowMs;
    return m;
  }

  public createParty(actor: SimPlayer | undefined, nowMs = Date.now()): PartyResult<InternalParty> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const player = auth.data;

    if (this.characterToPartyId.has(player.characterId)) {
      return {
        ok: false,
        code: "ALREADY_IN_PARTY",
        message: "Bạn đã thuộc một Party khác. Hãy rời Party trước khi tạo mới.",
      };
    }

    const partyId = `pty_${crypto.randomBytes(8).toString("hex")}`;
    const state = new PartyState();
    state.partyId = partyId;
    state.leaderId = player.characterId;
    state.activeDungeonInstanceId = "";
    state.activeDungeonId = "";
    state.dungeonJoinLocked = false;
    state.updatedAt = nowMs;
    state.members.set(player.characterId, this.buildMemberSchema(player, true, nowMs));

    const party: InternalParty = {
      partyId,
      state,
      memberOfflineSince: new Map(),
      createdAt: nowMs,
    };
    this.parties.set(partyId, party);
    this.characterToPartyId.set(player.characterId, partyId);
    return { ok: true, data: party };
  }

  public invitePlayer(
    inviter: SimPlayer | undefined,
    target: SimPlayer | undefined,
    nowMs = Date.now(),
  ): PartyResult<{ readonly party: InternalParty; readonly invitation: PartyInvitationDTO }> {
    const authInviter = this.ensureAuthenticatedPlayer(inviter);
    if (!authInviter.ok) return authInviter;
    const leader = authInviter.data;

    const party = this.getPartyForCharacter(leader.characterId);
    if (!party) {
      return {
        ok: false,
        code: "NOT_IN_PARTY",
        message: "Bạn cần tạo Party trước khi mời người chơi khác.",
      };
    }

    if (party.state.leaderId !== leader.characterId) {
      return {
        ok: false,
        code: "NOT_PARTY_LEADER",
        message: "Chỉ Trưởng nhóm (Leader) mới có quyền mời thành viên.",
      };
    }

    if (party.state.members.size >= this.maxMembers) {
      return {
        ok: false,
        code: "PARTY_FULL",
        message: `Party đã đạt tối đa ${this.maxMembers} thành viên.`,
      };
    }

    const authTarget = this.ensureAuthenticatedPlayer(target);
    if (!authTarget.ok) {
      return {
        ok: false,
        code: "TARGET_NOT_FOUND",
        message: "Không tìm thấy người chơi trực tuyến hợp lệ để mời.",
      };
    }
    const invitee = authTarget.data;

    if (invitee.disconnected) {
      return {
        ok: false,
        code: "TARGET_OFFLINE",
        message: "Người chơi hiện không trực tuyến.",
      };
    }

    if (invitee.characterId === leader.characterId) {
      return {
        ok: false,
        code: "CANNOT_INVITE_SELF",
        message: "Không thể tự mời chính mình vào Party.",
      };
    }

    if (this.characterToPartyId.has(invitee.characterId)) {
      return {
        ok: false,
        code: "TARGET_ALREADY_IN_PARTY",
        message: `${invitee.name} đã thuộc một Party khác.`,
      };
    }

    // Prune stale invitation for this pair if expired
    const pairKey = `${party.partyId}:${invitee.characterId}`;
    const existingInviteId = this.pendingPairIndex.get(pairKey);
    if (existingInviteId) {
      const existing = this.invitations.get(existingInviteId);
      if (existing && existing.dto.expiresAt > nowMs) {
        return {
          ok: false,
          code: "INVITATION_ALREADY_PENDING",
          message: `Đã gửi lời mời tới ${invitee.name}. Vui lòng chờ phản hồi.`,
        };
      }
      this.removeInvitationById(existingInviteId);
    }

    // Anti-spam per-target cooldown
    const cdKey = `${leader.characterId}:${invitee.characterId}`;
    const cdUntil = this.invitePairCooldowns.get(cdKey) ?? 0;
    if (nowMs < cdUntil) {
      const waitSec = Math.ceil((cdUntil - nowMs) / 1000);
      return {
        ok: false,
        code: "INVITE_COOLDOWN",
        message: `Vui lòng đợi ${waitSec}s trước khi mời lại ${invitee.name}.`,
      };
    }

    const invitationId = `inv_${crypto.randomBytes(8).toString("hex")}`;
    const dto: PartyInvitationDTO = {
      invitationId,
      partyId: party.partyId,
      inviterCharacterId: leader.characterId,
      inviterName: leader.name,
      targetCharacterId: invitee.characterId,
      targetName: invitee.name,
      createdAt: nowMs,
      expiresAt: nowMs + this.invitationTtlMs,
    };

    this.invitations.set(invitationId, { dto });
    this.pendingPairIndex.set(pairKey, invitationId);
    this.invitePairCooldowns.set(cdKey, nowMs + this.inviteTargetCooldownMs);

    return { ok: true, data: { party, invitation: dto } };
  }

  public acceptInvitation(
    actor: SimPlayer | undefined,
    invitationId: string,
    nowMs = Date.now(),
  ): PartyResult<{ readonly party: InternalParty; readonly invitation: PartyInvitationDTO }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const player = auth.data;

    const record = this.invitations.get(invitationId);
    if (!record) {
      return {
        ok: false,
        code: "INVITATION_NOT_FOUND",
        message: "Lời mời Party không tồn tại hoặc đã được xử lý.",
      };
    }

    if (record.dto.targetCharacterId !== player.characterId) {
      return {
        ok: false,
        code: "INVITATION_FORBIDDEN",
        message: "Lời mời này không dành cho nhân vật của bạn.",
      };
    }

    // Consume invitation atomically FIRST -> strictly idempotent (cannot be accepted twice!)
    this.removeInvitationById(invitationId);

    if (nowMs >= record.dto.expiresAt) {
      return {
        ok: false,
        code: "INVITATION_EXPIRED",
        message: "Lời mời Party đã hết hạn.",
      };
    }

    if (this.characterToPartyId.has(player.characterId)) {
      return {
        ok: false,
        code: "ALREADY_IN_PARTY",
        message: "Bạn đã thuộc một Party khác.",
      };
    }

    const party = this.parties.get(record.dto.partyId);
    if (!party) {
      return {
        ok: false,
        code: "PARTY_NOT_FOUND",
        message: "Party đã giải tán.",
      };
    }

    if (party.state.members.size >= this.maxMembers) {
      return {
        ok: false,
        code: "PARTY_FULL",
        message: `Party đã đủ ${this.maxMembers} thành viên.`,
      };
    }

    if (party.state.members.has(player.characterId)) {
      return {
        ok: false,
        code: "ALREADY_MEMBER",
        message: "Bạn đã là thành viên của Party này.",
      };
    }

    party.state.members.set(player.characterId, this.buildMemberSchema(player, false, nowMs));
    party.state.updatedAt = nowMs;
    this.characterToPartyId.set(player.characterId, party.partyId);

    // Cancel any other pending invitations targeting this player since they now belong to a Party
    this.cancelInvitationsForTarget(player.characterId);

    return { ok: true, data: { party, invitation: record.dto } };
  }

  public declineInvitation(
    actor: SimPlayer | undefined,
    invitationId: string,
  ): PartyResult<{ readonly invitation: PartyInvitationDTO }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const player = auth.data;

    const record = this.invitations.get(invitationId);
    if (!record) {
      return {
        ok: false,
        code: "INVITATION_NOT_FOUND",
        message: "Lời mời không tồn tại hoặc đã hết hạn.",
      };
    }

    if (record.dto.targetCharacterId !== player.characterId) {
      return {
        ok: false,
        code: "INVITATION_FORBIDDEN",
        message: "Lời mời này không dành cho nhân vật của bạn.",
      };
    }

    this.removeInvitationById(invitationId);
    return { ok: true, data: { invitation: record.dto } };
  }

  public leaveParty(
    actor: SimPlayer | undefined,
    nowMs = Date.now(),
  ): PartyResult<{
    readonly partyId: string;
    readonly disbanded: boolean;
    readonly party: InternalParty | null;
    readonly formerMemberIds: readonly string[];
    readonly newLeaderId: string | null;
    readonly newLeaderName: string | null;
  }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const player = auth.data;

    const party = this.getPartyForCharacter(player.characterId);
    if (!party) {
      return { ok: false, code: "NOT_IN_PARTY", message: "Bạn hiện không thuộc Party nào." };
    }

    const wasLeader = party.state.leaderId === player.characterId;
    party.state.members.delete(player.characterId);
    party.memberOfflineSince.delete(player.characterId);
    this.characterToPartyId.delete(player.characterId);

    if (party.state.members.size === 0) {
      this.cleanupParty(party.partyId);
      return {
        ok: true,
        data: {
          partyId: party.partyId,
          disbanded: true,
          party: null,
          formerMemberIds: [player.characterId],
          newLeaderId: null,
          newLeaderName: null,
        },
      };
    }

    let newLeaderId: string | null = null;
    let newLeaderName: string | null = null;
    if (wasLeader) {
      const promoted = this.promoteNextLeader(party);
      if (promoted) {
        newLeaderId = promoted.memberId;
        newLeaderName = promoted.memberName;
      }
    }

    party.state.updatedAt = nowMs;
    return {
      ok: true,
      data: {
        partyId: party.partyId,
        disbanded: false,
        party,
        formerMemberIds: [player.characterId],
        newLeaderId,
        newLeaderName,
      },
    };
  }

  public kickMember(
    actor: SimPlayer | undefined,
    targetCharacterId: string,
    nowMs = Date.now(),
  ): PartyResult<{
    readonly party: InternalParty;
    readonly kickedCharacterId: string;
    readonly kickedName: string;
  }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const leader = auth.data;

    const party = this.getPartyForCharacter(leader.characterId);
    if (!party) {
      return { ok: false, code: "NOT_IN_PARTY", message: "Bạn không thuộc Party nào." };
    }

    if (party.state.leaderId !== leader.characterId) {
      return {
        ok: false,
        code: "NOT_PARTY_LEADER",
        message: "Chỉ Trưởng nhóm (Leader) mới có quyền kick thành viên.",
      };
    }

    if (targetCharacterId === leader.characterId) {
      return {
        ok: false,
        code: "CANNOT_KICK_SELF",
        message: "Trưởng nhóm không thể tự kick chính mình.",
      };
    }

    const member = party.state.members.get(targetCharacterId);
    if (!member) {
      return {
        ok: false,
        code: "MEMBER_NOT_FOUND",
        message: "Thành viên không thuộc Party của bạn.",
      };
    }

    const kickedName = member.memberName;
    party.state.members.delete(targetCharacterId);
    party.memberOfflineSince.delete(targetCharacterId);
    this.characterToPartyId.delete(targetCharacterId);
    party.state.updatedAt = nowMs;

    return {
      ok: true,
      data: { party, kickedCharacterId: targetCharacterId, kickedName },
    };
  }

  public transferLeadership(
    actor: SimPlayer | undefined,
    targetCharacterId: string,
    nowMs = Date.now(),
  ): PartyResult<{
    readonly party: InternalParty;
    readonly oldLeaderId: string;
    readonly newLeaderId: string;
    readonly newLeaderName: string;
  }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const leader = auth.data;

    const party = this.getPartyForCharacter(leader.characterId);
    if (!party) {
      return { ok: false, code: "NOT_IN_PARTY", message: "Bạn không thuộc Party nào." };
    }

    if (party.state.leaderId !== leader.characterId) {
      return {
        ok: false,
        code: "NOT_PARTY_LEADER",
        message: "Chỉ Trưởng nhóm (Leader) mới có quyền chuyển giao quyền lãnh đạo.",
      };
    }

    if (targetCharacterId === leader.characterId) {
      return {
        ok: false,
        code: "ALREADY_LEADER",
        message: "Bạn đã là Trưởng nhóm.",
      };
    }

    const targetMember = party.state.members.get(targetCharacterId);
    if (!targetMember) {
      return {
        ok: false,
        code: "MEMBER_NOT_FOUND",
        message: "Người chơi không thuộc Party của bạn.",
      };
    }

    if (!targetMember.isOnline) {
      return {
        ok: false,
        code: "TARGET_OFFLINE",
        message: "Chỉ có thể chuyển quyền Trưởng nhóm cho thành viên đang trực tuyến.",
      };
    }

    const oldLeaderMember = party.state.members.get(leader.characterId);
    if (oldLeaderMember) oldLeaderMember.isLeader = false;
    targetMember.isLeader = true;
    party.state.leaderId = targetCharacterId;
    party.state.updatedAt = nowMs;

    return {
      ok: true,
      data: {
        party,
        oldLeaderId: leader.characterId,
        newLeaderId: targetCharacterId,
        newLeaderName: targetMember.memberName,
      },
    };
  }

  public disbandParty(
    actor: SimPlayer | undefined,
  ): PartyResult<{ readonly partyId: string; readonly formerMemberIds: readonly string[] }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const leader = auth.data;

    const party = this.getPartyForCharacter(leader.characterId);
    if (!party) {
      return { ok: false, code: "NOT_IN_PARTY", message: "Bạn không thuộc Party nào." };
    }

    if (party.state.leaderId !== leader.characterId) {
      return {
        ok: false,
        code: "NOT_PARTY_LEADER",
        message: "Chỉ Trưởng nhóm (Leader) mới có quyền giải tán Party.",
      };
    }

    const formerMemberIds = this.getMemberCharacterIds(party.partyId);
    this.cleanupParty(party.partyId);

    return { ok: true, data: { partyId: party.partyId, formerMemberIds } };
  }

  public createChatMessage(
    actor: SimPlayer | undefined,
    rawContent: string,
    nowMs = Date.now(),
  ): PartyResult<{ readonly party: InternalParty; readonly message: PartyChatMessageDTO }> {
    const auth = this.ensureAuthenticatedPlayer(actor);
    if (!auth.ok) return auth;
    const sender = auth.data;

    const party = this.getPartyForCharacter(sender.characterId);
    if (!party) {
      return {
        ok: false,
        code: "NOT_IN_PARTY",
        message: "Bạn không thuộc Party nào nên không thể gửi Party Chat.",
      };
    }

    const trimmed = rawContent.replace(/[\u0000-\u001F\u007F]/g, "").trim();
    if (trimmed.length === 0) {
      return {
        ok: false,
        code: "EMPTY_CHAT_MESSAGE",
        message: "Tin nhắn không được để trống.",
      };
    }
    if (trimmed.length > this.chatMaxLength) {
      return {
        ok: false,
        code: "CHAT_MESSAGE_TOO_LONG",
        message: `Tin nhắn tối đa ${this.chatMaxLength} ký tự.`,
      };
    }

    const message: PartyChatMessageDTO = {
      messageId: `pmsg_${crypto.randomBytes(6).toString("hex")}`,
      partyId: party.partyId,
      senderCharacterId: sender.characterId,
      senderName: sender.name,
      content: sanitizePartyChatContent(trimmed),
      timestamp: nowMs,
    };

    return { ok: true, data: { party, message } };
  }

  /**
   * Task 020-C-HF2: Minimal Party state rehydration strictly for a persisted ACTIVE Party Dungeon
   * after Realtime Server restart. Restores exact partyId, leaderId, and authorized members ONLY
   * (never expired invitations, never outsiders, never previously kicked/exited members).
   * Idempotent: if the Party is already hydrated, updates dungeon state without duplicating members.
   */
  public rehydratePartyForActiveDungeon(
    input: {
      readonly partyId: string;
      readonly leaderCharacterId: string;
      readonly dungeonId: string;
      readonly simulationInstanceId: string;
      readonly joinLocked: boolean;
      readonly members: readonly {
        readonly characterId: string;
        readonly name: string;
        readonly level: number;
        readonly mapId: string;
        readonly zoneId: string;
        readonly instanceKey: string;
        readonly hp: number;
        readonly maxHp: number;
        readonly mp: number;
        readonly maxMp: number;
        readonly isLeader: boolean;
      }[];
    },
    nowMs = Date.now(),
  ): InternalParty {
    const existing = this.parties.get(input.partyId);
    if (existing) {
      existing.state.activeDungeonInstanceId = input.simulationInstanceId;
      existing.state.activeDungeonId = input.dungeonId;
      existing.state.dungeonJoinLocked = input.joinLocked;
      existing.state.updatedAt = nowMs;
      return existing;
    }

    const state = new PartyState();
    state.partyId = input.partyId;
    state.leaderId = input.leaderCharacterId;
    state.activeDungeonInstanceId = input.simulationInstanceId;
    state.activeDungeonId = input.dungeonId;
    state.dungeonJoinLocked = input.joinLocked;
    state.updatedAt = nowMs;

    const memberOfflineSince = new Map<string, number>();
    for (const m of input.members) {
      // If character had any stale mapping, clean it before rebinding to recovered party
      const prevPid = this.characterToPartyId.get(m.characterId);
      if (prevPid && prevPid !== input.partyId) {
        const prevParty = this.parties.get(prevPid);
        prevParty?.state.members.delete(m.characterId);
      }

      const ms = new PartyMemberState();
      ms.memberId = m.characterId;
      ms.memberName = m.name;
      ms.level = m.level;
      ms.mapId = m.mapId;
      ms.zoneId = m.zoneId;
      ms.instanceId = m.instanceKey;
      ms.dungeonInstanceId = input.simulationInstanceId;
      ms.hp = Math.round(m.hp);
      ms.maxHp = Math.max(1, Math.round(m.maxHp));
      ms.mp = Math.round(m.mp);
      ms.maxMp = Math.max(1, Math.round(m.maxMp));
      ms.isOnline = false;
      ms.isDead = m.hp <= 0;
      ms.isLeader = m.isLeader || m.characterId === input.leaderCharacterId;
      ms.joinedAt = nowMs;
      state.members.set(m.characterId, ms);
      memberOfflineSince.set(m.characterId, nowMs);
      this.characterToPartyId.set(m.characterId, input.partyId);
    }

    const party: InternalParty = {
      partyId: input.partyId,
      state,
      memberOfflineSince,
      createdAt: nowMs,
    };
    this.parties.set(input.partyId, party);
    return party;
  }

  public setPartyDungeonState(
    partyId: string,
    dungeonInstanceId: string,
    dungeonId: string,
    joinLocked: boolean,
    nowMs = Date.now(),
  ): InternalParty | null {
    const party = this.parties.get(partyId);
    if (!party) return null;
    if (
      party.state.activeDungeonInstanceId === dungeonInstanceId &&
      party.state.activeDungeonId === dungeonId &&
      party.state.dungeonJoinLocked === joinLocked
    ) {
      return null;
    }
    party.state.activeDungeonInstanceId = dungeonInstanceId;
    party.state.activeDungeonId = dungeonId;
    party.state.dungeonJoinLocked = joinLocked;
    party.state.updatedAt = nowMs;
    return party;
  }

  public onPlayerConnected(player: SimPlayer, nowMs = Date.now()): InternalParty | null {
    if (!player.authenticated || !player.characterId) return null;
    const party = this.getPartyForCharacter(player.characterId);
    if (!party) return null;

    const member = party.state.members.get(player.characterId);
    if (!member) return null;

    member.isOnline = true;
    member.memberName = player.name;
    member.level = player.level;
    member.mapId = player.mapId;
    member.zoneId = player.zoneId;
    member.instanceId = player.instanceKey ?? "floor_01_shared";
    member.dungeonInstanceId = player.dungeonInstanceId;
    member.hp = Math.round(player.hp);
    member.maxHp = Math.max(1, Math.round(player.finalStats.maxHp));
    member.mp = Math.round(player.mp);
    member.maxMp = Math.max(1, Math.round(player.finalStats.maxMp));
    member.isDead = player.isDead;
    party.memberOfflineSince.delete(player.characterId);
    party.state.updatedAt = nowMs;
    return party;
  }

  public onPlayerDisconnected(
    characterId: string,
    nowMs = Date.now(),
  ): {
    readonly party: InternalParty | null;
    readonly transferredLeader: {
      readonly oldLeaderId: string;
      readonly newLeaderId: string;
      readonly newLeaderName: string;
    } | null;
  } {
    if (!characterId) return { party: null, transferredLeader: null };
    const party = this.getPartyForCharacter(characterId);
    if (!party) return { party: null, transferredLeader: null };

    const member = party.state.members.get(characterId);
    if (!member) return { party: null, transferredLeader: null };

    member.isOnline = false;
    party.memberOfflineSince.set(characterId, nowMs);
    party.state.updatedAt = nowMs;

    return { party, transferredLeader: null };
  }

  /**
   * Synchronizes HP/MP/Level/Map/Dungeon/Dead from authoritative SimPlayers into each PartyState.
   * Returns ONLY the parties whose member state actually changed (minimizes network overhead).
   */
  public syncFromSimulation(
    playersByCharacterId: Map<string, SimPlayer>,
    nowMs = Date.now(),
  ): InternalParty[] {
    const dirtyParties: InternalParty[] = [];

    for (const party of this.parties.values()) {
      let dirty = false;
      party.state.members.forEach((m) => {
        const sim = playersByCharacterId.get(m.memberId);
        if (!sim || sim.disconnected) {
          if (m.isOnline) {
            m.isOnline = false;
            if (!party.memberOfflineSince.has(m.memberId)) {
              party.memberOfflineSince.set(m.memberId, nowMs);
            }
            dirty = true;
          }
          return;
        }

        const nextHp = Math.round(sim.hp);
        const nextMaxHp = Math.max(1, Math.round(sim.finalStats.maxHp));
        const nextMp = Math.round(sim.mp);
        const nextMaxMp = Math.max(1, Math.round(sim.finalStats.maxMp));
        const nextInstanceId = sim.instanceKey ?? "floor_01_shared";
        if (
          !m.isOnline ||
          m.hp !== nextHp ||
          m.maxHp !== nextMaxHp ||
          m.mp !== nextMp ||
          m.maxMp !== nextMaxMp ||
          m.level !== sim.level ||
          m.mapId !== sim.mapId ||
          m.zoneId !== sim.zoneId ||
          m.instanceId !== nextInstanceId ||
          m.dungeonInstanceId !== sim.dungeonInstanceId ||
          m.isDead !== sim.isDead
        ) {
          m.isOnline = true;
          m.hp = nextHp;
          m.maxHp = nextMaxHp;
          m.mp = nextMp;
          m.maxMp = nextMaxMp;
          m.level = sim.level;
          m.mapId = sim.mapId;
          m.zoneId = sim.zoneId;
          m.instanceId = nextInstanceId;
          m.dungeonInstanceId = sim.dungeonInstanceId;
          m.isDead = sim.isDead;
          party.memberOfflineSince.delete(m.memberId);
          dirty = true;
        }
      });

      if (dirty) {
        party.state.updatedAt = nowMs;
        dirtyParties.push(party);
      }
    }

    return dirtyParties;
  }

  /**
   * Periodic maintenance: expires old invitations, auto-transfers offline leaders,
   * removes members offline past grace window, and disbands empty parties (zero memory leaks).
   */
  public tick(nowMs = Date.now()): PartyTickEvents {
    const expiredInvitations: PartyInvitationDTO[] = [];
    const updatedParties: InternalParty[] = [];
    const disbandedParties: {
      readonly partyId: string;
      readonly formerMemberIds: readonly string[];
      readonly reason: string;
    }[] = [];
    const leaderTransfers: {
      readonly party: InternalParty;
      readonly oldLeaderId: string;
      readonly newLeaderId: string;
      readonly newLeaderName: string;
    }[] = [];

    // 1. Expire stale invitations
    for (const [invId, rec] of this.invitations.entries()) {
      if (nowMs >= rec.dto.expiresAt) {
        expiredInvitations.push(rec.dto);
        this.removeInvitationById(invId);
      }
    }

    // 2. Prune old invite cooldown entries to prevent unbounded map growth
    for (const [cdKey, until] of this.invitePairCooldowns.entries()) {
      if (nowMs >= until) {
        this.invitePairCooldowns.delete(cdKey);
      }
    }

    // 3. Handle offline leader transfer & offline member grace expiry
    for (const party of [...this.parties.values()]) {
      let changed = false;
      // Preserve rehydrated parties awaiting post-restart Dungeon reconnect for up to 5 minutes
      const effectiveOfflineGraceMs = party.state.activeDungeonInstanceId
        ? Math.max(this.offlineGraceMs, 5 * 60_000)
        : this.offlineGraceMs;

      // Remove members offline longer than effectiveOfflineGraceMs
      for (const [charId, offlineAt] of [...party.memberOfflineSince.entries()]) {
        if (nowMs - offlineAt >= effectiveOfflineGraceMs) {
          party.state.members.delete(charId);
          party.memberOfflineSince.delete(charId);
          this.characterToPartyId.delete(charId);
          changed = true;
        }
      }

      if (party.state.members.size === 0) {
        this.cleanupParty(party.partyId);
        disbandedParties.push({
          partyId: party.partyId,
          formerMemberIds: [],
          reason: "Tất cả thành viên đã ngắt kết nối quá thời hạn.",
        });
        continue;
      }

      // Check if leader is missing or offline past leaderOfflineTransferMs
      const leaderOfflineAt = party.memberOfflineSince.get(party.state.leaderId);
      const leaderMissing = !party.state.members.has(party.state.leaderId);
      if (
        leaderMissing ||
        (leaderOfflineAt !== undefined && nowMs - leaderOfflineAt >= this.leaderOfflineTransferMs)
      ) {
        const oldLeaderId = party.state.leaderId;
        const promoted = this.promoteNextLeader(party, true);
        if (promoted && promoted.memberId !== oldLeaderId) {
          leaderTransfers.push({
            party,
            oldLeaderId,
            newLeaderId: promoted.memberId,
            newLeaderName: promoted.memberName,
          });
          changed = true;
        }
      }

      if (changed) {
        party.state.updatedAt = nowMs;
        updatedParties.push(party);
      }
    }

    return {
      expiredInvitations,
      updatedParties,
      disbandedParties,
      leaderTransfers,
    };
  }

  public dispose(): void {
    this.parties.clear();
    this.characterToPartyId.clear();
    this.invitations.clear();
    this.pendingPairIndex.clear();
    this.invitePairCooldowns.clear();
  }

  private promoteNextLeader(
    party: InternalParty,
    preferOnlineOnly = false,
  ): PartyMemberState | null {
    const candidates: PartyMemberState[] = [];
    party.state.members.forEach((m) => {
      if (m.memberId !== party.state.leaderId) {
        candidates.push(m);
      }
    });
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });

    const chosen = candidates[0]!;
    if (preferOnlineOnly && !chosen.isOnline) {
      return null;
    }

    const oldLeader = party.state.members.get(party.state.leaderId);
    if (oldLeader) oldLeader.isLeader = false;
    chosen.isLeader = true;
    party.state.leaderId = chosen.memberId;
    return chosen;
  }

  private removeInvitationById(invitationId: string): void {
    const rec = this.invitations.get(invitationId);
    if (!rec) return;
    this.invitations.delete(invitationId);
    const pairKey = `${rec.dto.partyId}:${rec.dto.targetCharacterId}`;
    if (this.pendingPairIndex.get(pairKey) === invitationId) {
      this.pendingPairIndex.delete(pairKey);
    }
  }

  private cancelInvitationsForTarget(targetCharacterId: string): void {
    for (const [invId, rec] of [...this.invitations.entries()]) {
      if (rec.dto.targetCharacterId === targetCharacterId) {
        this.removeInvitationById(invId);
      }
    }
  }

  private cleanupParty(partyId: string): void {
    const party = this.parties.get(partyId);
    if (party) {
      party.state.members.forEach((m) => {
        if (this.characterToPartyId.get(m.memberId) === partyId) {
          this.characterToPartyId.delete(m.memberId);
        }
      });
      this.parties.delete(partyId);
    }
    for (const [invId, rec] of [...this.invitations.entries()]) {
      if (rec.dto.partyId === partyId) {
        this.removeInvitationById(invId);
      }
    }
  }
}
