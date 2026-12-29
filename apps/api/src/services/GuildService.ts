import { prisma, type Prisma } from "@infinite-realm/database";
import {
  GUILD_CONSTANTS,
  type GuildActivityLogDTO,
  type GuildDetailDTO,
  type GuildInvitationDTO,
  type GuildMemberPresenceDTO,
  type GuildPublicSummaryDTO,
  type GuildRankDTO,
} from "@infinite-realm/shared";
import {
  assertTrustedServerContext,
  type TrustedServerContext,
} from "../authority/TrustedServerContext.js";
import { CharacterRepository } from "../repositories/CharacterRepository.js";
import { AppError } from "../utils/errors.js";

const RANK_WEIGHT: Readonly<Record<GuildRankDTO, number>> = {
  GUILD_LEADER: 4,
  VICE_LEADER: 3,
  OFFICER: 2,
  MEMBER: 1,
};

const VALID_EMBLEMS = new Set<string>(GUILD_CONSTANTS.EMBLEMS);

export function normalizeGuildName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function sanitizeGuildText(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getGuildExpRequired(level: number): number {
  return GUILD_CONSTANTS.EXP_BASE_PER_LEVEL * Math.max(1, level);
}

/**
 * Server-Authoritative Persistent Guild Service (Task 018):
 * - 100% PostgreSQL + Prisma transactional persistence (survives API & Realtime restarts).
 * - Enforces single-guild-per-character, unique normalized name, max 50 members,
 *   strict 4-tier rank hierarchy (GUILD_LEADER > VICE_LEADER > OFFICER > MEMBER),
 *   row-level FOR UPDATE locks for concurrent invite/accept/capacity race safety,
 *   and TrustedServerContext-only Guild EXP & Level Up.
 */
export class GuildService {
  private readonly characterRepo = new CharacterRepository();
  /** In-memory per-(actor, target) anti-spam invite cooldown */
  private readonly inviteCooldowns = new Map<string, number>();

  private async lockGuildRow(guildId: string, tx: Prisma.TransactionClient): Promise<void> {
    await tx.$queryRaw`SELECT id FROM guilds WHERE id = ${guildId}::uuid FOR UPDATE`;
  }

  private async assertOwnedCharacter(characterId: string, userId: string) {
    const basic = await this.characterRepo.findByIdBasic(characterId);
    if (!basic) {
      throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
    }
    if (basic.userId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Không có quyền thao tác lên nhân vật của tài khoản khác.");
    }
    return basic;
  }

  private async loadGuildDetailTx(
    guildId: string,
    myRank: GuildRankDTO,
    tx: Prisma.TransactionClient,
  ): Promise<GuildDetailDTO> {
    const guild = await tx.guild.findUnique({
      where: { id: guildId },
      include: {
        leader: { select: { id: true, name: true } },
        members: {
          include: {
            character: {
              select: {
                id: true,
                name: true,
                mapId: true,
                zoneId: true,
                progression: { select: { level: true } },
              },
            },
          },
        },
        invitations: {
          where: { status: "PENDING", expiresAt: { gt: new Date() } },
          orderBy: { createdAt: "desc" },
          take: 25,
          include: {
            inviter: { select: { id: true, name: true } },
            target: { select: { id: true, name: true } },
          },
        },
        activityLogs: {
          orderBy: { createdAt: "desc" },
          take: 35,
        },
      },
    });
    if (!guild) {
      throw new AppError(404, "GUILD_NOT_FOUND", "Guild không tồn tại.");
    }

    const members: GuildMemberPresenceDTO[] = guild.members
      .map((m) => ({
        characterId: m.character.id,
        characterName: m.character.name,
        level: m.character.progression?.level ?? 1,
        rank: m.rank as GuildRankDTO,
        // Authoritative online state is overlaid live from RealtimeNodeCoordinator on client/WS;
        // DB snapshot defaults to false so client never trusts stale DB online flags.
        isOnline: false,
        mapId: m.character.mapId,
        zoneId: m.character.zoneId,
        instanceId: "",
        joinedAt: m.joinedAt.toISOString(),
      }))
      .sort((a, b) => {
        const diff = RANK_WEIGHT[b.rank] - RANK_WEIGHT[a.rank];
        if (diff !== 0) return diff;
        return a.joinedAt.localeCompare(b.joinedAt);
      });

    const canSeeInvitations = RANK_WEIGHT[myRank] >= RANK_WEIGHT.OFFICER;
    const pendingInvitations: GuildInvitationDTO[] = canSeeInvitations
      ? guild.invitations.map((inv) => ({
          invitationId: inv.id,
          guildId: guild.id,
          guildName: guild.name,
          guildLevel: guild.level,
          guildEmblem: guild.emblem,
          inviterCharacterId: inv.inviter.id,
          inviterName: inv.inviter.name,
          targetCharacterId: inv.target.id,
          targetName: inv.target.name,
          status: inv.status,
          createdAt: inv.createdAt.toISOString(),
          expiresAt: inv.expiresAt.toISOString(),
        }))
      : [];

    const activityLogs: GuildActivityLogDTO[] = guild.activityLogs.map((l) => ({
      id: l.id,
      guildId: l.guildId,
      actorCharacterId: l.actorCharacterId,
      actorName: l.actorName,
      actionType: l.actionType,
      summary: l.summary,
      createdAt: l.createdAt.toISOString(),
    }));

    return {
      guildId: guild.id,
      name: guild.name,
      normalizedName: guild.normalizedName,
      description: guild.description,
      announcement: guild.announcement,
      emblem: guild.emblem,
      leaderId: guild.leaderId,
      leaderName: guild.leader.name,
      level: guild.level,
      experience: guild.experience,
      expRequired: getGuildExpRequired(guild.level),
      memberCount: guild.memberCount,
      maxMembers: guild.maxMembers,
      myRank,
      members,
      pendingInvitations,
      activityLogs,
      createdAt: guild.createdAt.toISOString(),
      updatedAt: guild.updatedAt.toISOString(),
    };
  }

  public async createGuild(
    userId: string,
    characterId: string,
    input: { readonly name: string; readonly description?: string; readonly emblem?: string },
  ): Promise<GuildDetailDTO> {
    const owned = await this.assertOwnedCharacter(characterId, userId);
    const displayName = input.name.trim().replace(/\s+/g, " ");
    const normalized = normalizeGuildName(displayName);
    const emblem = input.emblem && VALID_EMBLEMS.has(input.emblem) ? input.emblem : "aether_crest";
    const description = sanitizeGuildText(input.description ?? "").slice(
      0,
      GUILD_CONSTANTS.DESCRIPTION_MAX_LENGTH,
    );

    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);

      const existingMembership = await tx.guildMember.findUnique({ where: { characterId } });
      if (existingMembership) {
        throw new AppError(
          409,
          "ALREADY_IN_GUILD",
          "Nhân vật đã thuộc một Guild khác. Hãy rời Guild trước khi tạo mới.",
        );
      }

      const dupName = await tx.guild.findUnique({ where: { normalizedName: normalized } });
      if (dupName) {
        throw new AppError(409, "GUILD_NAME_TAKEN", `Tên Guild "${displayName}" đã tồn tại.`);
      }

      const guild = await tx.guild.create({
        data: {
          name: displayName,
          normalizedName: normalized,
          description,
          announcement: `Chào mừng đến với ${displayName}!`,
          emblem,
          leaderId: characterId,
          level: 1,
          experience: 0,
          maxMembers: GUILD_CONSTANTS.MAX_MEMBERS,
          memberCount: 1,
        },
      });

      await tx.guildMember.create({
        data: {
          guildId: guild.id,
          characterId,
          rank: "GUILD_LEADER",
        },
      });

      await tx.guildActivityLog.create({
        data: {
          guildId: guild.id,
          actorCharacterId: characterId,
          actorName: owned.name,
          actionType: "GUILD_CREATED",
          summary: `${owned.name} đã thành lập Guild ${displayName}.`,
        },
      });

      return this.loadGuildDetailTx(guild.id, "GUILD_LEADER", tx);
    });
  }

  /**
   * Public Guild Search: returns ONLY public fields (NEVER announcement, logs, invites, or chat!).
   */
  public async searchGuilds(input: {
    readonly q?: string;
    readonly minLevel?: number;
    readonly maxLevel?: number;
    readonly limit?: number;
  }): Promise<GuildPublicSummaryDTO[]> {
    const q = input.q ? normalizeGuildName(input.q) : "";
    const limit = Math.max(1, Math.min(30, input.limit ?? 20));
    const rows = await prisma.guild.findMany({
      where: {
        ...(q ? { normalizedName: { contains: q } } : {}),
        ...(input.minLevel !== undefined ? { level: { gte: input.minLevel } } : {}),
        ...(input.maxLevel !== undefined ? { level: { lte: input.maxLevel } } : {}),
      },
      orderBy: [{ level: "desc" }, { memberCount: "desc" }, { createdAt: "asc" }],
      take: limit,
      select: {
        id: true,
        name: true,
        description: true,
        emblem: true,
        leaderId: true,
        level: true,
        memberCount: true,
        maxMembers: true,
        createdAt: true,
        leader: { select: { name: true } },
      },
    });

    return rows.map((g) => ({
      guildId: g.id,
      name: g.name,
      description: g.description,
      emblem: g.emblem,
      leaderId: g.leaderId,
      leaderName: g.leader.name,
      level: g.level,
      memberCount: g.memberCount,
      maxMembers: g.maxMembers,
      createdAt: g.createdAt.toISOString(),
    }));
  }

  public async getMyGuild(userId: string, characterId: string): Promise<GuildDetailDTO | null> {
    await this.assertOwnedCharacter(characterId, userId);
    const membership = await prisma.guildMember.findUnique({ where: { characterId } });
    if (!membership) return null;
    return this.loadGuildDetailTx(membership.guildId, membership.rank as GuildRankDTO, prisma);
  }

  public async getIncomingInvitations(
    userId: string,
    characterId: string,
  ): Promise<GuildInvitationDTO[]> {
    await this.assertOwnedCharacter(characterId, userId);
    const now = new Date();
    // Mark expired pending invitations cleanly
    await prisma.guildInvitation.updateMany({
      where: { targetCharacterId: characterId, status: "PENDING", expiresAt: { lte: now } },
      data: { status: "EXPIRED", resolvedAt: now },
    });

    const rows = await prisma.guildInvitation.findMany({
      where: { targetCharacterId: characterId, status: "PENDING", expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
      include: {
        guild: { select: { id: true, name: true, level: true, emblem: true } },
        inviter: { select: { id: true, name: true } },
        target: { select: { id: true, name: true } },
      },
    });

    return rows.map((inv) => ({
      invitationId: inv.id,
      guildId: inv.guild.id,
      guildName: inv.guild.name,
      guildLevel: inv.guild.level,
      guildEmblem: inv.guild.emblem,
      inviterCharacterId: inv.inviter.id,
      inviterName: inv.inviter.name,
      targetCharacterId: inv.target.id,
      targetName: inv.target.name,
      status: inv.status,
      createdAt: inv.createdAt.toISOString(),
      expiresAt: inv.expiresAt.toISOString(),
    }));
  }

  public async inviteMember(
    userId: string,
    actorCharacterId: string,
    input: {
      readonly targetCharacterId?: string;
      readonly targetName?: string;
      readonly ttlMs?: number;
    },
  ): Promise<GuildInvitationDTO> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);

    // Resolve target character
    const target = input.targetCharacterId
      ? await this.characterRepo.findByIdBasic(input.targetCharacterId)
      : input.targetName
        ? await this.characterRepo.findByNameCaseInsensitive(input.targetName.trim())
        : null;
    if (!target) {
      throw new AppError(404, "TARGET_CHARACTER_NOT_FOUND", "Không tìm thấy nhân vật cần mời.");
    }
    if (target.id === actorCharacterId) {
      throw new AppError(400, "CANNOT_INVITE_SELF", "Không thể tự mời chính mình vào Guild.");
    }

    // Anti-spam per-(actor, target) cooldown
    const nowMs = Date.now();
    const cdKey = `${actorCharacterId}:${target.id}`;
    const cdUntil = this.inviteCooldowns.get(cdKey) ?? 0;
    if (nowMs < cdUntil) {
      throw new AppError(429, "INVITE_COOLDOWN", "Vui lòng đợi vài giây trước khi mời lại người chơi này.");
    }

    const ttlMs = Math.max(100, Math.min(24 * 60 * 60 * 1000, input.ttlMs ?? GUILD_CONSTANTS.INVITATION_TTL_MS));
    const expiresAt = new Date(nowMs + ttlMs);

    const created = await prisma.$transaction(async (tx) => {
      const actorMember = await tx.guildMember.findUnique({ where: { characterId: actorCharacterId } });
      if (!actorMember) {
        throw new AppError(403, "NOT_IN_GUILD", "Bạn hiện không thuộc Guild nào.");
      }
      if (RANK_WEIGHT[actorMember.rank as GuildRankDTO] < RANK_WEIGHT.OFFICER) {
        throw new AppError(
          403,
          "INSUFFICIENT_GUILD_RANK",
          "Chỉ Officer, Vice Leader hoặc Leader mới có quyền mời thành viên.",
        );
      }

      await this.lockGuildRow(actorMember.guildId, tx);
      const guild = await tx.guild.findUnique({ where: { id: actorMember.guildId } });
      if (!guild) {
        throw new AppError(404, "GUILD_NOT_FOUND", "Guild không tồn tại.");
      }
      if (guild.memberCount >= guild.maxMembers) {
        throw new AppError(
          409,
          "GUILD_FULL",
          `Guild đã đạt giới hạn tối đa ${guild.maxMembers} thành viên.`,
        );
      }

      const targetMember = await tx.guildMember.findUnique({ where: { characterId: target.id } });
      if (targetMember) {
        throw new AppError(409, "TARGET_ALREADY_IN_GUILD", `${target.name} đã thuộc một Guild khác.`);
      }

      // Expire stale invites for this pair first
      const now = new Date(nowMs);
      await tx.guildInvitation.updateMany({
        where: {
          guildId: guild.id,
          targetCharacterId: target.id,
          status: "PENDING",
          expiresAt: { lte: now },
        },
        data: { status: "EXPIRED", resolvedAt: now },
      });

      const dupInvite = await tx.guildInvitation.findFirst({
        where: {
          guildId: guild.id,
          targetCharacterId: target.id,
          status: "PENDING",
          expiresAt: { gt: now },
        },
      });
      if (dupInvite) {
        throw new AppError(
          409,
          "INVITATION_ALREADY_PENDING",
          `Đã có lời mời Guild đang chờ phản hồi cho ${target.name}.`,
        );
      }

      const inv = await tx.guildInvitation.create({
        data: {
          guildId: guild.id,
          inviterCharacterId: actorCharacterId,
          targetCharacterId: target.id,
          status: "PENDING",
          expiresAt,
        },
      });

      await tx.guildActivityLog.create({
        data: {
          guildId: guild.id,
          actorCharacterId,
          actorName: actor.name,
          actionType: "MEMBER_INVITED",
          summary: `${actor.name} đã mời ${target.name} gia nhập Guild.`,
        },
      });

      return { inv, guild };
    });

    this.inviteCooldowns.set(cdKey, nowMs + GUILD_CONSTANTS.INVITE_COOLDOWN_MS);
    return {
      invitationId: created.inv.id,
      guildId: created.guild.id,
      guildName: created.guild.name,
      guildLevel: created.guild.level,
      guildEmblem: created.guild.emblem,
      inviterCharacterId: actorCharacterId,
      inviterName: actor.name,
      targetCharacterId: target.id,
      targetName: target.name,
      status: created.inv.status,
      createdAt: created.inv.createdAt.toISOString(),
      expiresAt: created.inv.expiresAt.toISOString(),
    };
  }

  /**
   * Race-safe transactional acceptInvitation:
   * Locks Character row -> locks Guild row -> atomic PENDING->ACCEPTED updateMany -> checks capacity & single-guild invariant.
   */
  public async acceptInvitation(
    userId: string,
    actorCharacterId: string,
    invitationId: string,
  ): Promise<GuildDetailDTO> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);

    return prisma.$transaction(async (tx) => {
      // Lock character row first to prevent concurrent acceptance of 2 different guild invites!
      await this.characterRepo.lockCharacterRow(actorCharacterId, tx);

      const inv = await tx.guildInvitation.findUnique({ where: { id: invitationId } });
      if (!inv) {
        throw new AppError(404, "INVITATION_NOT_FOUND", "Lời mời Guild không tồn tại.");
      }
      if (inv.targetCharacterId !== actorCharacterId) {
        throw new AppError(403, "INVITATION_FORBIDDEN", "Lời mời này không dành cho nhân vật của bạn.");
      }
      if (inv.status !== "PENDING") {
        throw new AppError(409, "INVITATION_ALREADY_RESOLVED", "Lời mời Guild đã được xử lý trước đó.");
      }

      const now = new Date();
      if (now >= inv.expiresAt) {
        await tx.guildInvitation.update({
          where: { id: inv.id },
          data: { status: "EXPIRED", resolvedAt: now },
        });
        throw new AppError(410, "INVITATION_EXPIRED", "Lời mời Guild đã hết hạn.");
      }

      // Lock Guild row to enforce strict maxMembers (50) even under concurrent accepts!
      await this.lockGuildRow(inv.guildId, tx);
      const guild = await tx.guild.findUnique({ where: { id: inv.guildId } });
      if (!guild) {
        throw new AppError(404, "GUILD_NOT_FOUND", "Guild đã giải tán.");
      }

      const alreadyMember = await tx.guildMember.findUnique({
        where: { characterId: actorCharacterId },
      });
      if (alreadyMember) {
        throw new AppError(409, "ALREADY_IN_GUILD", "Nhân vật đã thuộc một Guild khác.");
      }

      if (guild.memberCount >= guild.maxMembers) {
        throw new AppError(
          409,
          "GUILD_FULL",
          `Guild đã đạt tối đa ${guild.maxMembers} thành viên.`,
        );
      }

      // Atomic idempotent status flip
      const flipped = await tx.guildInvitation.updateMany({
        where: { id: inv.id, status: "PENDING" },
        data: { status: "ACCEPTED", resolvedAt: now },
      });
      if (flipped.count === 0) {
        throw new AppError(409, "INVITATION_ALREADY_RESOLVED", "Lời mời Guild đã được xử lý.");
      }

      await tx.guildMember.create({
        data: {
          guildId: guild.id,
          characterId: actorCharacterId,
          rank: "MEMBER",
        },
      });

      await tx.guild.update({
        where: { id: guild.id },
        data: { memberCount: { increment: 1 } },
      });

      // Cancel any other pending invitations targeting this character
      await tx.guildInvitation.updateMany({
        where: {
          targetCharacterId: actorCharacterId,
          status: "PENDING",
          id: { not: inv.id },
        },
        data: { status: "CANCELLED", resolvedAt: now },
      });

      await tx.guildActivityLog.create({
        data: {
          guildId: guild.id,
          actorCharacterId,
          actorName: actor.name,
          actionType: "MEMBER_JOINED",
          summary: `${actor.name} đã gia nhập Guild.`,
        },
      });

      return this.loadGuildDetailTx(guild.id, "MEMBER", tx);
    });
  }

  public async declineInvitation(
    userId: string,
    actorCharacterId: string,
    invitationId: string,
  ): Promise<{ readonly invitationId: string; readonly status: "DECLINED" }> {
    await this.assertOwnedCharacter(actorCharacterId, userId);
    const inv = await prisma.guildInvitation.findUnique({ where: { id: invitationId } });
    if (!inv) {
      throw new AppError(404, "INVITATION_NOT_FOUND", "Lời mời Guild không tồn tại.");
    }
    if (inv.targetCharacterId !== actorCharacterId) {
      throw new AppError(403, "INVITATION_FORBIDDEN", "Lời mời này không dành cho nhân vật của bạn.");
    }
    if (inv.status !== "PENDING") {
      throw new AppError(409, "INVITATION_ALREADY_RESOLVED", "Lời mời đã được xử lý.");
    }
    await prisma.guildInvitation.update({
      where: { id: invitationId },
      data: { status: "DECLINED", resolvedAt: new Date() },
    });
    return { invitationId, status: "DECLINED" };
  }

  public async cancelInvitation(
    userId: string,
    actorCharacterId: string,
    invitationId: string,
  ): Promise<{ readonly invitationId: string; readonly status: "CANCELLED" }> {
    await this.assertOwnedCharacter(actorCharacterId, userId);
    const actorMember = await prisma.guildMember.findUnique({
      where: { characterId: actorCharacterId },
    });
    if (!actorMember || RANK_WEIGHT[actorMember.rank as GuildRankDTO] < RANK_WEIGHT.OFFICER) {
      throw new AppError(403, "INSUFFICIENT_GUILD_RANK", "Không có quyền hủy lời mời Guild.");
    }
    const inv = await prisma.guildInvitation.findUnique({ where: { id: invitationId } });
    if (!inv || inv.guildId !== actorMember.guildId) {
      throw new AppError(404, "INVITATION_NOT_FOUND", "Lời mời không thuộc Guild của bạn.");
    }
    if (inv.status !== "PENDING") {
      throw new AppError(409, "INVITATION_ALREADY_RESOLVED", "Lời mời đã được xử lý.");
    }
    await prisma.guildInvitation.update({
      where: { id: invitationId },
      data: { status: "CANCELLED", resolvedAt: new Date() },
    });
    return { invitationId, status: "CANCELLED" };
  }

  public async updateMemberRank(
    userId: string,
    actorCharacterId: string,
    targetCharacterId: string,
    nextRank: "VICE_LEADER" | "OFFICER" | "MEMBER",
  ): Promise<GuildDetailDTO> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);
    if (actorCharacterId === targetCharacterId) {
      throw new AppError(400, "CANNOT_MODIFY_SELF_RANK", "Không thể tự thay đổi cấp bậc của chính mình.");
    }

    return prisma.$transaction(async (tx) => {
      const actorMember = await tx.guildMember.findUnique({
        where: { characterId: actorCharacterId },
      });
      if (!actorMember) {
        throw new AppError(403, "NOT_IN_GUILD", "Bạn không thuộc Guild nào.");
      }
      await this.lockGuildRow(actorMember.guildId, tx);

      const targetMember = await tx.guildMember.findUnique({
        where: { characterId: targetCharacterId },
        include: { character: { select: { name: true } } },
      });
      if (!targetMember || targetMember.guildId !== actorMember.guildId) {
        throw new AppError(404, "GUILD_MEMBER_NOT_FOUND", "Thành viên không thuộc Guild của bạn.");
      }

      const actorRank = actorMember.rank as GuildRankDTO;
      const targetRank = targetMember.rank as GuildRankDTO;
      if (targetRank === "GUILD_LEADER") {
        throw new AppError(403, "CANNOT_MODIFY_LEADER", "Không thể hạ quyền Guild Leader.");
      }
      if (actorRank === "OFFICER" || actorRank === "MEMBER") {
        throw new AppError(403, "INSUFFICIENT_GUILD_RANK", "Bạn không có quyền thay đổi cấp bậc thành viên.");
      }
      if (actorRank === "VICE_LEADER") {
        if (targetRank === "VICE_LEADER" || nextRank === "VICE_LEADER") {
          throw new AppError(
            403,
            "INSUFFICIENT_GUILD_RANK",
            "Vice Leader chỉ có thể điều chỉnh cấp bậc Officer và Member.",
          );
        }
      }

      await tx.guildMember.update({
        where: { characterId: targetCharacterId },
        data: { rank: nextRank },
      });

      await tx.guildActivityLog.create({
        data: {
          guildId: actorMember.guildId,
          actorCharacterId,
          actorName: actor.name,
          actionType: "RANK_CHANGED",
          summary: `${actor.name} đã đổi cấp bậc của ${targetMember.character.name} từ ${targetRank} thành ${nextRank}.`,
        },
      });

      return this.loadGuildDetailTx(actorMember.guildId, actorRank, tx);
    });
  }

  public async transferLeadership(
    userId: string,
    actorCharacterId: string,
    targetCharacterId: string,
  ): Promise<GuildDetailDTO> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);
    if (actorCharacterId === targetCharacterId) {
      throw new AppError(400, "ALREADY_LEADER", "Bạn đã là Guild Leader.");
    }

    return prisma.$transaction(async (tx) => {
      const actorMember = await tx.guildMember.findUnique({
        where: { characterId: actorCharacterId },
      });
      if (!actorMember || actorMember.rank !== "GUILD_LEADER") {
        throw new AppError(403, "LEADER_ONLY", "Chỉ Guild Leader mới được chuyển quyền lãnh đạo.");
      }
      await this.lockGuildRow(actorMember.guildId, tx);

      const targetMember = await tx.guildMember.findUnique({
        where: { characterId: targetCharacterId },
        include: { character: { select: { name: true } } },
      });
      if (!targetMember || targetMember.guildId !== actorMember.guildId) {
        throw new AppError(404, "GUILD_MEMBER_NOT_FOUND", "Thành viên không thuộc Guild của bạn.");
      }

      await tx.guildMember.update({
        where: { characterId: actorCharacterId },
        data: { rank: "VICE_LEADER" },
      });
      await tx.guildMember.update({
        where: { characterId: targetCharacterId },
        data: { rank: "GUILD_LEADER" },
      });
      await tx.guild.update({
        where: { id: actorMember.guildId },
        data: { leaderId: targetCharacterId },
      });
      await tx.guildActivityLog.create({
        data: {
          guildId: actorMember.guildId,
          actorCharacterId,
          actorName: actor.name,
          actionType: "LEADERSHIP_TRANSFERRED",
          summary: `${actor.name} đã chuyển quyền Guild Leader cho ${targetMember.character.name}.`,
        },
      });

      return this.loadGuildDetailTx(actorMember.guildId, "VICE_LEADER", tx);
    });
  }

  public async kickMember(
    userId: string,
    actorCharacterId: string,
    targetCharacterId: string,
  ): Promise<GuildDetailDTO> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);
    if (actorCharacterId === targetCharacterId) {
      throw new AppError(400, "CANNOT_KICK_SELF", "Không thể tự kick chính mình khỏi Guild.");
    }

    return prisma.$transaction(async (tx) => {
      const actorMember = await tx.guildMember.findUnique({
        where: { characterId: actorCharacterId },
      });
      if (!actorMember) {
        throw new AppError(403, "NOT_IN_GUILD", "Bạn không thuộc Guild nào.");
      }
      await this.lockGuildRow(actorMember.guildId, tx);

      const targetMember = await tx.guildMember.findUnique({
        where: { characterId: targetCharacterId },
        include: { character: { select: { name: true } } },
      });
      if (!targetMember || targetMember.guildId !== actorMember.guildId) {
        throw new AppError(404, "GUILD_MEMBER_NOT_FOUND", "Thành viên không thuộc Guild của bạn.");
      }

      const actorRank = actorMember.rank as GuildRankDTO;
      const targetRank = targetMember.rank as GuildRankDTO;
      if (targetRank === "GUILD_LEADER") {
        throw new AppError(403, "CANNOT_KICK_LEADER", "Không ai có quyền kick Guild Leader.");
      }
      if (RANK_WEIGHT[actorRank] < RANK_WEIGHT.OFFICER) {
        throw new AppError(403, "INSUFFICIENT_GUILD_RANK", "Member không có quyền kick thành viên.");
      }
      if (RANK_WEIGHT[actorRank] <= RANK_WEIGHT[targetRank]) {
        throw new AppError(
          403,
          "INSUFFICIENT_GUILD_RANK",
          `${actorRank} không thể kick thành viên cấp ${targetRank}.`,
        );
      }

      await tx.guildMember.delete({ where: { characterId: targetCharacterId } });
      await tx.guild.update({
        where: { id: actorMember.guildId },
        data: { memberCount: { decrement: 1 } },
      });
      await tx.guildActivityLog.create({
        data: {
          guildId: actorMember.guildId,
          actorCharacterId,
          actorName: actor.name,
          actionType: "MEMBER_KICKED",
          summary: `${actor.name} đã mời ${targetMember.character.name} rời khỏi Guild.`,
        },
      });

      return this.loadGuildDetailTx(actorMember.guildId, actorRank, tx);
    });
  }

  public async leaveGuild(
    userId: string,
    actorCharacterId: string,
  ): Promise<{ readonly left: true; readonly disbanded: boolean; readonly guildId: string }> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);

    return prisma.$transaction(async (tx) => {
      const member = await tx.guildMember.findUnique({ where: { characterId: actorCharacterId } });
      if (!member) {
        throw new AppError(404, "NOT_IN_GUILD", "Bạn không thuộc Guild nào.");
      }
      await this.lockGuildRow(member.guildId, tx);
      const guild = await tx.guild.findUnique({ where: { id: member.guildId } });
      if (!guild) {
        throw new AppError(404, "GUILD_NOT_FOUND", "Guild không tồn tại.");
      }

      if (member.rank === "GUILD_LEADER") {
        if (guild.memberCount > 1) {
          throw new AppError(
            409,
            "LEADER_MUST_TRANSFER_OR_DISBAND",
            "Guild Leader phải chuyển quyền lãnh đạo cho thành viên khác hoặc giải tán Guild trước khi rời.",
          );
        }
        await tx.guild.delete({ where: { id: guild.id } });
        return { left: true, disbanded: true, guildId: guild.id };
      }

      await tx.guildMember.delete({ where: { characterId: actorCharacterId } });
      await tx.guild.update({
        where: { id: guild.id },
        data: { memberCount: { decrement: 1 } },
      });
      await tx.guildActivityLog.create({
        data: {
          guildId: guild.id,
          actorCharacterId,
          actorName: actor.name,
          actionType: "MEMBER_LEFT",
          summary: `${actor.name} đã rời khỏi Guild.`,
        },
      });
      return { left: true, disbanded: false, guildId: guild.id };
    });
  }

  public async disbandGuild(
    userId: string,
    actorCharacterId: string,
  ): Promise<{ readonly disbanded: true; readonly guildId: string }> {
    await this.assertOwnedCharacter(actorCharacterId, userId);
    return prisma.$transaction(async (tx) => {
      const member = await tx.guildMember.findUnique({ where: { characterId: actorCharacterId } });
      if (!member || member.rank !== "GUILD_LEADER") {
        throw new AppError(403, "LEADER_ONLY", "Chỉ Guild Leader mới có quyền giải tán Guild.");
      }
      await this.lockGuildRow(member.guildId, tx);
      await tx.guild.delete({ where: { id: member.guildId } });
      return { disbanded: true, guildId: member.guildId };
    });
  }

  public async updateAnnouncement(
    userId: string,
    actorCharacterId: string,
    rawAnnouncement: string,
  ): Promise<GuildDetailDTO> {
    const actor = await this.assertOwnedCharacter(actorCharacterId, userId);
    const sanitized = sanitizeGuildText(rawAnnouncement);
    if (sanitized.length > GUILD_CONSTANTS.ANNOUNCEMENT_MAX_LENGTH) {
      throw new AppError(
        400,
        "ANNOUNCEMENT_TOO_LONG",
        `Thông báo Guild tối đa ${GUILD_CONSTANTS.ANNOUNCEMENT_MAX_LENGTH} ký tự.`,
      );
    }

    return prisma.$transaction(async (tx) => {
      const member = await tx.guildMember.findUnique({ where: { characterId: actorCharacterId } });
      if (!member) {
        throw new AppError(403, "NOT_IN_GUILD", "Bạn không thuộc Guild nào.");
      }
      const rank = member.rank as GuildRankDTO;
      if (rank !== "GUILD_LEADER" && rank !== "VICE_LEADER") {
        throw new AppError(
          403,
          "INSUFFICIENT_GUILD_RANK",
          "Chỉ Guild Leader hoặc Vice Leader mới có quyền sửa thông báo Guild.",
        );
      }

      await this.lockGuildRow(member.guildId, tx);
      await tx.guild.update({
        where: { id: member.guildId },
        data: { announcement: sanitized },
      });
      await tx.guildActivityLog.create({
        data: {
          guildId: member.guildId,
          actorCharacterId,
          actorName: actor.name,
          actionType: "ANNOUNCEMENT_UPDATED",
          summary: `${actor.name} đã cập nhật thông báo Guild.`,
        },
      });

      return this.loadGuildDetailTx(member.guildId, rank, tx);
    });
  }

  public async getActivityLogs(
    userId: string,
    actorCharacterId: string,
  ): Promise<GuildActivityLogDTO[]> {
    await this.assertOwnedCharacter(actorCharacterId, userId);
    const member = await prisma.guildMember.findUnique({ where: { characterId: actorCharacterId } });
    if (!member) {
      throw new AppError(403, "NOT_IN_GUILD", "Chỉ thành viên Guild mới xem được nhật ký hoạt động.");
    }
    const rows = await prisma.guildActivityLog.findMany({
      where: { guildId: member.guildId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return rows.map((l) => ({
      id: l.id,
      guildId: l.guildId,
      actorCharacterId: l.actorCharacterId,
      actorName: l.actorName,
      actionType: l.actionType,
      summary: l.summary,
      createdAt: l.createdAt.toISOString(),
    }));
  }

  /**
   * SERVER_EVENT ONLY — Grants authoritative Guild EXP & handles multi-level ups inside a transaction.
   * NEVER callable directly from client HTTP; strictly requires unforgeable TrustedServerContext!
   */
  public async grantGuildExpFromServer(
    ctx: TrustedServerContext,
    input: {
      readonly characterId: string;
      readonly expAmount: number;
      readonly sourceSummary: string;
    },
    externalTx?: Prisma.TransactionClient,
  ): Promise<{
    readonly guildId: string;
    readonly level: number;
    readonly previousLevel: number;
    readonly experience: number;
    readonly expRequired: number;
    readonly leveledUp: boolean;
  } | null> {
    assertTrustedServerContext(ctx);
    const amount = Math.floor(input.expAmount);
    if (amount <= 0) return null;

    const runInTx = async (tx: Prisma.TransactionClient) => {
      const member = await tx.guildMember.findUnique({
        where: { characterId: input.characterId },
        include: { character: { select: { name: true } } },
      });
      if (!member) return null;

      await this.lockGuildRow(member.guildId, tx);
      const guild = await tx.guild.findUnique({ where: { id: member.guildId } });
      if (!guild) return null;

      const previousLevel = guild.level;
      let level = guild.level;
      let experience = guild.experience + amount;

      while (level < GUILD_CONSTANTS.MAX_LEVEL && experience >= getGuildExpRequired(level)) {
        experience -= getGuildExpRequired(level);
        level += 1;
      }
      if (level >= GUILD_CONSTANTS.MAX_LEVEL) {
        experience = Math.min(experience, getGuildExpRequired(GUILD_CONSTANTS.MAX_LEVEL));
      }

      const leveledUp = level > previousLevel;

      await tx.guild.update({
        where: { id: guild.id },
        data: { level, experience },
      });

      await tx.guildActivityLog.create({
        data: {
          guildId: guild.id,
          actorCharacterId: input.characterId,
          actorName: member.character.name,
          actionType: leveledUp ? "GUILD_LEVEL_UP" : "GUILD_EXP_GAINED",
          summary: leveledUp
            ? `Guild đạt Cấp ${level}! (+${amount} EXP từ ${input.sourceSummary})`
            : `${member.character.name} đóng góp +${amount} Guild EXP (${input.sourceSummary}).`,
        },
      });

      return {
        guildId: guild.id,
        level,
        previousLevel,
        experience,
        expRequired: getGuildExpRequired(level),
        leveledUp,
      };
    };

    return externalTx ? runInTx(externalTx) : prisma.$transaction(runInTx);
  }
}
