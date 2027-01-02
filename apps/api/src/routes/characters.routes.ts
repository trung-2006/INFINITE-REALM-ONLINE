import { Router } from "express";
import { z } from "zod";
import { LOCKED_SERVER_EVENT_HTTP_PATHS } from "../authority/EndpointClassification.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { PlayerLoadService } from "../services/PlayerLoadService.js";
import { PlayerSaveService } from "../services/PlayerSaveService.js";
import { TutorialService } from "../services/TutorialService.js";
import { AppError, asyncHandler } from "../utils/errors.js";

const uuidParamSchema = z.string().uuid("ID nhân vật không hợp lệ (UUID).");

const createCharacterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Tên nhân vật phải có ít nhất 3 ký tự.")
    .max(24, "Tên nhân vật tối đa 24 ký tự.")
    .regex(
      /^[a-zA-Z0-9 _-]+$/,
      "Tên nhân vật chỉ được chứa chữ cái, chữ số, khoảng trắng, gạch ngang hoặc gạch dưới.",
    ),
  className: z.enum(["Adventurer", "Swordsman", "Arcanist", "Guardian"]).optional(),
});

// STRICT schema: explicitly rejects any client attempt to inject gold/exp/level/stats!
const patchCharacterSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[a-zA-Z0-9 _-]+$/)
      .optional(),
    mapId: z.string().min(1).max(64).optional(),
    zoneId: z.string().min(1).max(64).optional(),
    posX: z.number().finite().min(-200).max(200).optional(),
    posY: z.number().finite().min(-20).max(100).optional(),
    posZ: z.number().finite().min(-200).max(250).optional(),
    rotationY: z.number().finite().min(-20).max(20).optional(),
    currentHp: z.number().int().min(0).max(100000).optional(),
    currentMp: z.number().int().min(0).max(10000).optional(),
    expectedVersion: z.number().int().positive().optional(),
  })
  .strict("Payload chứa trường bị cấm chỉnh sửa trực tiếp từ client.");

const allocateAttrSchema = z
  .object({
    attribute: z.enum(["str", "vit", "agi", "dex"]),
  })
  .strict("Payload cộng điểm thuộc tính chứa trường không hợp lệ.");

const removeItemSchema = z
  .object({
    slotIndex: z.number().int().min(0).max(29),
    quantity: z.number().int().positive().max(99),
  })
  .strict("Payload xóa vật phẩm chứa trường không hợp lệ.");

const useItemSchema = z
  .object({
    slotIndex: z.number().int().min(0).max(29),
    requestId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{8,64}$/, "requestId hợp lệ (8-64 ký tự) là bắt buộc."),
  })
  .strict("Payload sử dụng vật phẩm chứa trường không hợp lệ.");

const equipItemSchema = z.object({
  itemId: z.string().min(1).max(64),
  slot: z.enum(["WEAPON", "HELMET", "CHEST", "GLOVES", "BOOTS", "ACCESSORY"]).optional(),
});

const unequipSchema = z.object({
  slot: z.enum(["WEAPON", "HELMET", "CHEST", "GLOVES", "BOOTS", "ACCESSORY"]),
});

const startDungeonSchema = z
  .object({
    dungeonId: z.string().min(1).max(64),
  })
  .strict("Payload bắt đầu Dungeon chứa trường không hợp lệ.");

const dungeonInstanceSchema = z
  .object({
    instanceId: z.string().min(1).max(96),
  })
  .strict("Payload phiên Dungeon chứa trường không hợp lệ.");

const updateTutorialSchema = z
  .object({
    currentStepId: z.string().min(1).max(64).optional(),
    completeStepIds: z.array(z.string().min(1).max(64)).max(20).optional(),
    dismissHintIds: z.array(z.string().min(1).max(64)).max(64).optional(),
    skipped: z.boolean().optional(),
    paused: z.boolean().optional(),
    completed: z.boolean().optional(),
  })
  .strict("Payload hướng dẫn chứa trường bị cấm.");

function parseCharId(raw: string | string[] | undefined): string {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const parsed = uuidParamSchema.safeParse(val);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_CHARACTER_ID", "ID nhân vật không hợp lệ.");
  }
  return parsed.data;
}

/**
 * Character REST Router — strictly exposes ONLY `READ` and `PLAYER_ACTION` endpoints.
 * All `SERVER_EVENT` gameplay outcomes (inventory add/loot, enemy kill EXP, quest objective delta,
 * dungeon wave-clear, dungeon completion) are hard-locked with 403 SERVER_AUTHORITY_REQUIRED
 * and have ZERO code path reachable from client HTTP.
 */
export function createCharactersRouter(
  loadService = new PlayerLoadService(),
  saveService = new PlayerSaveService(),
  tutorialService = new TutorialService(),
): Router {
  const router = Router();
  router.use(requireAuth);

  // ============================================================
  // HARD-LOCKED SERVER_EVENT ROUTES (Task 014-A Security Hardening)
  // ============================================================
  for (const lockedPath of LOCKED_SERVER_EVENT_HTTP_PATHS) {
    router.all(
      lockedPath,
      asyncHandler(async (_req, _res) => {
        throw new AppError(
          403,
          "SERVER_AUTHORITY_REQUIRED",
          "Thao tác này thuộc quyền SERVER_EVENT và bị khóa đối với client HTTP. Chỉ máy chủ authoritative mới có quyền thực thi.",
        );
      }),
    );
  }

  // [PLAYER_ACTION] POST /api/characters
  router.post(
    "/",
    asyncHandler(async (req, res) => {
      const parsed = createCharacterSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.");
      }
      const character = await saveService.createCharacter(
        req.auth!.userId,
        parsed.data.name,
        parsed.data.className ?? "Adventurer",
      );
      res.status(201).json({ character });
    }),
  );

  // [READ] GET /api/characters
  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const characters = await loadService.listCharactersForUser(req.auth!.userId);
      res.status(200).json({ characters });
    }),
  );

  // [READ] GET /api/characters/:id
  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const character = await loadService.loadOwnedCharacter(characterId, req.auth!.userId);
      res.status(200).json({ character });
    }),
  );

  // [READ] GET /api/characters/:id/gameplay-state (Task 020-C Authoritative State & Dungeon Unlock)
  router.get(
    "/:id/gameplay-state",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const dungeonId =
        typeof req.query.dungeonId === "string" && req.query.dungeonId.trim()
          ? req.query.dungeonId.trim()
          : "dungeon_aethelgard_ancient_ruins";
      const state = await loadService.loadAuthoritativeGameplayState(
        characterId,
        req.auth!.userId,
        dungeonId,
      );
      res.status(200).json(state);
    }),
  );

  // [READ] GET /api/characters/:id/tutorial (Task 020-D Character-Scoped Tutorial Persistence)
  router.get(
    "/:id/tutorial",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const tutorialProgress = await tutorialService.getTutorialProgress(
        characterId,
        req.auth!.userId,
      );
      res.status(200).json({ tutorialProgress });
    }),
  );

  // [PLAYER_ACTION] PATCH /api/characters/:id/tutorial (Task 020-D Anti-Fake Validated Update)
  router.patch(
    "/:id/tutorial",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = updateTutorialSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật hướng dẫn không hợp lệ.",
        );
      }
      const tutorialProgress = await tutorialService.updateTutorialProgress(
        characterId,
        req.auth!.userId,
        parsed.data as Parameters<TutorialService["updateTutorialProgress"]>[2],
      );
      res.status(200).json({ tutorialProgress });
    }),
  );

  // [READ] GET /api/characters/:id/discoveries (Task 019-I World Exploration Progress)
  router.get(
    "/:id/discoveries",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      await loadService.loadOwnedCharacter(characterId, req.auth!.userId);
      const floorId = typeof req.query.floorId === "string" && req.query.floorId.trim() ? req.query.floorId.trim() : "floor_01";
      const { prisma } = await import("@infinite-realm/database");
      const rows = await prisma.playerWorldDiscovery.findMany({
        where: { characterId, floorId },
        orderBy: { firstClaimedAt: "asc" },
      });
      res.status(200).json({
        floorId,
        discoveries: rows.map((r) => ({
          interactableId: r.interactableId,
          floorId: r.floorId,
          mapId: r.mapId,
          zoneId: r.zoneId,
          kind: r.kind,
          count: r.count,
          firstClaimedAt: r.firstClaimedAt.toISOString(),
        })),
      });
    }),
  );

  // [PLAYER_ACTION] PATCH /api/characters/:id (strict safe fields only; rejects gold/exp/level/stats & HP self-heal)
  router.patch(
    "/:id",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = patchCharacterSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ.");
      }
      const character = await saveService.updateCharacterSafeFields(
        characterId,
        req.auth!.userId,
        parsed.data,
      );
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] DELETE /api/characters/:id (safe soft-delete owned character)
  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      await saveService.deleteCharacter(characterId, req.auth!.userId);
      res.status(200).json({ status: "ok", message: "Đã xóa nhân vật an toàn." });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/attributes/allocate
  router.post(
    "/:id/attributes/allocate",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = allocateAttrSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thuộc tính không hợp lệ.");
      }
      const character = await saveService.allocateAttribute(
        characterId,
        req.auth!.userId,
        parsed.data.attribute,
      );
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/inventory/remove
  router.post(
    "/:id/inventory/remove",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = removeItemSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thông tin xóa vật phẩm không hợp lệ.");
      }
      const character = await saveService.removeInventoryItem(
        characterId,
        req.auth!.userId,
        parsed.data.slotIndex,
        parsed.data.quantity,
      );
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/inventory/use
  router.post(
    "/:id/inventory/use",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = useItemSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Ô vật phẩm không hợp lệ.");
      }
      const character = await saveService.useInventoryItem(
        characterId,
        req.auth!.userId,
        parsed.data.slotIndex,
        parsed.data.requestId,
      );
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/equipment/equip
  router.post(
    "/:id/equipment/equip",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = equipItemSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thông tin trang bị không hợp lệ.");
      }
      const character = await saveService.equipItem(
        characterId,
        req.auth!.userId,
        parsed.data.itemId,
        parsed.data.slot,
      );
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/equipment/unequip
  router.post(
    "/:id/equipment/unequip",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = unequipSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Vị trí tháo trang bị không hợp lệ.");
      }
      const character = await saveService.unequipSlot(
        characterId,
        req.auth!.userId,
        parsed.data.slot,
      );
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/quests/:questId/accept
  router.post(
    "/:id/quests/:questId/accept",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const questId = String(req.params.questId ?? "");
      const character = await saveService.acceptQuest(characterId, req.auth!.userId, questId);
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/quests/:questId/claim
  router.post(
    "/:id/quests/:questId/claim",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const questId = String(req.params.questId ?? "");
      const character = await saveService.claimQuestReward(characterId, req.auth!.userId, questId);
      res.status(200).json({ character });
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/dungeon/start
  router.post(
    "/:id/dungeon/start",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = startDungeonSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Mã Dungeon không hợp lệ.");
      }
      const run = await saveService.startDungeon(characterId, req.auth!.userId, parsed.data.dungeonId);
      res.status(201).json(run);
    }),
  );

  // [PLAYER_ACTION] POST /api/characters/:id/dungeon/claim
  router.post(
    "/:id/dungeon/claim",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = dungeonInstanceSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Mã phiên Dungeon không hợp lệ.");
      }
      const character = await saveService.claimDungeonReward(
        characterId,
        req.auth!.userId,
        parsed.data.instanceId,
      );
      res.status(200).json({ character });
    }),
  );

  return router;
}
