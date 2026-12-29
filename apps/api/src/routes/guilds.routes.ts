import { Router } from "express";
import { z } from "zod";
import { GUILD_CONSTANTS } from "@infinite-realm/shared";
import { requireAuth } from "../middleware/authMiddleware.js";
import { GuildService } from "../services/GuildService.js";
import { AppError, asyncHandler } from "../utils/errors.js";

const uuidSchema = z.string().uuid("ID không hợp lệ (UUID).");

// Strict schemas reject any client attempt to forge guildId, rank, experience, level, or leaderId!
const createGuildSchema = z
  .object({
    characterId: uuidSchema,
    name: z
      .string()
      .trim()
      .min(GUILD_CONSTANTS.NAME_MIN_LENGTH, `Tên Guild phải có ít nhất ${GUILD_CONSTANTS.NAME_MIN_LENGTH} ký tự.`)
      .max(GUILD_CONSTANTS.NAME_MAX_LENGTH, `Tên Guild tối đa ${GUILD_CONSTANTS.NAME_MAX_LENGTH} ký tự.`)
      .regex(
        /^[a-zA-Z0-9 _-]+$/,
        "Tên Guild chỉ được chứa chữ cái, chữ số, khoảng trắng, gạch ngang hoặc gạch dưới.",
      ),
    description: z.string().max(GUILD_CONSTANTS.DESCRIPTION_MAX_LENGTH).optional(),
    emblem: z.enum(GUILD_CONSTANTS.EMBLEMS).optional(),
  })
  .strict();

const inviteMemberSchema = z
  .object({
    characterId: uuidSchema,
    targetCharacterId: uuidSchema.optional(),
    targetName: z.string().trim().min(1).max(32).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.targetCharacterId || v.targetName), {
    message: "Cần chỉ định nhân vật được mời.",
  });

const actorOnlySchema = z
  .object({
    characterId: uuidSchema,
  })
  .strict();

const updateRankSchema = z
  .object({
    characterId: uuidSchema,
    rank: z.enum(["VICE_LEADER", "OFFICER", "MEMBER"]),
  })
  .strict();

const transferLeaderSchema = z
  .object({
    characterId: uuidSchema,
    targetCharacterId: uuidSchema,
  })
  .strict();

const updateAnnouncementSchema = z
  .object({
    characterId: uuidSchema,
    announcement: z.string().max(GUILD_CONSTANTS.ANNOUNCEMENT_MAX_LENGTH),
  })
  .strict();

export function createGuildsRouter(): Router {
  const router = Router();
  const guildService = new GuildService();

  // Public Guild Search (READ — returns strictly public summary fields; NEVER private data/chat!)
  router.get(
    "/search",
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === "string" ? req.query.q.slice(0, 40) : undefined;
      const minLevel =
        typeof req.query.minLevel === "string" && req.query.minLevel !== ""
          ? Number(req.query.minLevel)
          : undefined;
      const maxLevel =
        typeof req.query.maxLevel === "string" && req.query.maxLevel !== ""
          ? Number(req.query.maxLevel)
          : undefined;
      const limit =
        typeof req.query.limit === "string" && req.query.limit !== ""
          ? Number(req.query.limit)
          : undefined;

      if (minLevel !== undefined && (!Number.isFinite(minLevel) || minLevel < 1)) {
        throw new AppError(400, "VALIDATION_ERROR", "minLevel không hợp lệ.");
      }
      if (maxLevel !== undefined && (!Number.isFinite(maxLevel) || maxLevel < 1)) {
        throw new AppError(400, "VALIDATION_ERROR", "maxLevel không hợp lệ.");
      }

      const guilds = await guildService.searchGuilds({ q, minLevel, maxLevel, limit });
      res.json({ guilds });
    }),
  );

  // All mutating / private Guild routes require verified JWT + active PlayerSession
  router.use(requireAuth);

  // LOCKED SERVER_EVENT route: clients can NEVER directly grant Guild EXP via HTTP!
  router.post("/exp", (_req, _res, next) => {
    next(
      new AppError(
        403,
        "SERVER_AUTHORITY_REQUIRED",
        "Client không được phép tự gửi Guild EXP. Guild EXP chỉ được cấp bởi sự kiện máy chủ xác minh.",
      ),
    );
  });

  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const parsed = createGuildSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Dữ liệu tạo Guild không hợp lệ.");
      }
      const guild = await guildService.createGuild(req.auth!.userId, parsed.data.characterId, {
        name: parsed.data.name,
        description: parsed.data.description,
        emblem: parsed.data.emblem,
      });
      res.status(201).json({ guild });
    }),
  );

  router.get(
    "/my",
    asyncHandler(async (req, res) => {
      const parsed = uuidSchema.safeParse(req.query.characterId);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thiếu hoặc sai định dạng characterId.");
      }
      const guild = await guildService.getMyGuild(req.auth!.userId, parsed.data);
      res.json({ guild });
    }),
  );

  router.get(
    "/invitations/incoming",
    asyncHandler(async (req, res) => {
      const parsed = uuidSchema.safeParse(req.query.characterId);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thiếu hoặc sai định dạng characterId.");
      }
      const invitations = await guildService.getIncomingInvitations(req.auth!.userId, parsed.data);
      res.json({ invitations });
    }),
  );

  router.post(
    "/invitations",
    asyncHandler(async (req, res) => {
      const parsed = inviteMemberSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Yêu cầu mời Guild không hợp lệ.");
      }
      const invitation = await guildService.inviteMember(req.auth!.userId, parsed.data.characterId, {
        targetCharacterId: parsed.data.targetCharacterId,
        targetName: parsed.data.targetName,
      });
      res.status(201).json({ invitation });
    }),
  );

  router.post(
    "/invitations/:invitationId/accept",
    asyncHandler(async (req, res) => {
      const invId = uuidSchema.safeParse(req.params.invitationId);
      const body = actorOnlySchema.safeParse(req.body);
      if (!invId.success || !body.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu chấp nhận lời mời không hợp lệ.");
      }
      const guild = await guildService.acceptInvitation(
        req.auth!.userId,
        body.data.characterId,
        invId.data,
      );
      res.json({ guild });
    }),
  );

  router.post(
    "/invitations/:invitationId/decline",
    asyncHandler(async (req, res) => {
      const invId = uuidSchema.safeParse(req.params.invitationId);
      const body = actorOnlySchema.safeParse(req.body);
      if (!invId.success || !body.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu từ chối lời mời không hợp lệ.");
      }
      const result = await guildService.declineInvitation(
        req.auth!.userId,
        body.data.characterId,
        invId.data,
      );
      res.json(result);
    }),
  );

  router.delete(
    "/invitations/:invitationId",
    asyncHandler(async (req, res) => {
      const invId = uuidSchema.safeParse(req.params.invitationId);
      const charId = uuidSchema.safeParse(req.query.characterId ?? req.body?.characterId);
      if (!invId.success || !charId.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu hủy lời mời không hợp lệ.");
      }
      const result = await guildService.cancelInvitation(req.auth!.userId, charId.data, invId.data);
      res.json(result);
    }),
  );

  router.patch(
    "/members/:targetCharacterId/rank",
    asyncHandler(async (req, res) => {
      const targetId = uuidSchema.safeParse(req.params.targetCharacterId);
      const body = updateRankSchema.safeParse(req.body);
      if (!targetId.success || !body.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu cập nhật cấp bậc không hợp lệ.");
      }
      const guild = await guildService.updateMemberRank(
        req.auth!.userId,
        body.data.characterId,
        targetId.data,
        body.data.rank,
      );
      res.json({ guild });
    }),
  );

  router.post(
    "/transfer-leader",
    asyncHandler(async (req, res) => {
      const body = transferLeaderSchema.safeParse(req.body);
      if (!body.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu chuyển quyền Leader không hợp lệ.");
      }
      const guild = await guildService.transferLeadership(
        req.auth!.userId,
        body.data.characterId,
        body.data.targetCharacterId,
      );
      res.json({ guild });
    }),
  );

  router.delete(
    "/members/:targetCharacterId",
    asyncHandler(async (req, res) => {
      const targetId = uuidSchema.safeParse(req.params.targetCharacterId);
      const charId = uuidSchema.safeParse(req.query.characterId ?? req.body?.characterId);
      if (!targetId.success || !charId.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu kick thành viên không hợp lệ.");
      }
      const guild = await guildService.kickMember(req.auth!.userId, charId.data, targetId.data);
      res.json({ guild });
    }),
  );

  router.post(
    "/leave",
    asyncHandler(async (req, res) => {
      const body = actorOnlySchema.safeParse(req.body);
      if (!body.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thiếu characterId hợp lệ.");
      }
      const result = await guildService.leaveGuild(req.auth!.userId, body.data.characterId);
      res.json(result);
    }),
  );

  router.delete(
    "/",
    asyncHandler(async (req, res) => {
      const charId = uuidSchema.safeParse(req.query.characterId ?? req.body?.characterId);
      if (!charId.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thiếu characterId hợp lệ.");
      }
      const result = await guildService.disbandGuild(req.auth!.userId, charId.data);
      res.json(result);
    }),
  );

  router.patch(
    "/announcement",
    asyncHandler(async (req, res) => {
      const body = updateAnnouncementSchema.safeParse(req.body);
      if (!body.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Nội dung thông báo Guild không hợp lệ.");
      }
      const guild = await guildService.updateAnnouncement(
        req.auth!.userId,
        body.data.characterId,
        body.data.announcement,
      );
      res.json({ guild });
    }),
  );

  router.get(
    "/logs",
    asyncHandler(async (req, res) => {
      const parsed = uuidSchema.safeParse(req.query.characterId);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thiếu characterId hợp lệ.");
      }
      const logs = await guildService.getActivityLogs(req.auth!.userId, parsed.data);
      res.json({ logs });
    }),
  );

  return router;
}
