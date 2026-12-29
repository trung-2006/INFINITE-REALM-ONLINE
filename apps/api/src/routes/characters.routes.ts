import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/authMiddleware.js";
import { PlayerLoadService } from "../services/PlayerLoadService.js";
import { PlayerSaveService } from "../services/PlayerSaveService.js";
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

const allocateAttrSchema = z.object({
  attribute: z.enum(["str", "vit", "agi", "dex"]),
});

const enemyKillSchema = z.object({
  enemyPreset: z.string().min(1).max(64),
});

const addItemSchema = z.object({
  itemId: z.string().min(1).max(64),
  quantity: z.number().int().positive().max(99),
  metadata: z.record(z.unknown()).optional(),
});

const removeItemSchema = z.object({
  slotIndex: z.number().int().min(0).max(29),
  quantity: z.number().int().positive().max(99),
});

const useItemSchema = z.object({
  slotIndex: z.number().int().min(0).max(29),
});

const equipItemSchema = z.object({
  itemId: z.string().min(1).max(64),
  slot: z.enum(["WEAPON", "HELMET", "CHEST", "GLOVES", "BOOTS", "ACCESSORY"]).optional(),
});

const unequipSchema = z.object({
  slot: z.enum(["WEAPON", "HELMET", "CHEST", "GLOVES", "BOOTS", "ACCESSORY"]),
});

const questProgressSchema = z.object({
  objectiveId: z.string().min(1).max(64),
  delta: z.number().int().min(1).max(3).default(1),
});

const startDungeonSchema = z.object({
  dungeonId: z.string().min(1).max(64),
});

const dungeonWaveSchema = z.object({
  instanceId: z.string().min(1).max(96),
  waveNumber: z.number().int().min(1).max(10),
});

const dungeonInstanceSchema = z.object({
  instanceId: z.string().min(1).max(96),
});

function parseCharId(raw: string | string[] | undefined): string {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const parsed = uuidParamSchema.safeParse(val);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_CHARACTER_ID", "ID nhân vật không hợp lệ.");
  }
  return parsed.data;
}

export function createCharactersRouter(
  loadService = new PlayerLoadService(),
  saveService = new PlayerSaveService(),
): Router {
  const router = Router();
  router.use(requireAuth);

  // POST /api/characters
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

  // GET /api/characters
  router.get(
    "/",
    asyncHandler(async (req, res) => {
      const characters = await loadService.listCharactersForUser(req.auth!.userId);
      res.status(200).json({ characters });
    }),
  );

  // GET /api/characters/:id
  router.get(
    "/:id",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const character = await loadService.loadOwnedCharacter(characterId, req.auth!.userId);
      res.status(200).json({ character });
    }),
  );

  // PATCH /api/characters/:id (safe fields only; strict schema rejects gold/exp/level tampering!)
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

  // DELETE /api/characters/:id (safe soft-delete owned character)
  router.delete(
    "/:id",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      await saveService.deleteCharacter(characterId, req.auth!.userId);
      res.status(200).json({ status: "ok", message: "Đã xóa nhân vật an toàn." });
    }),
  );

  // POST /api/characters/:id/attributes/allocate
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

  // POST /api/characters/:id/progression/enemy-kill
  router.post(
    "/:id/progression/enemy-kill",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = enemyKillSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Loại quái không hợp lệ.");
      }
      const character = await saveService.recordEnemyKill(
        characterId,
        req.auth!.userId,
        parsed.data.enemyPreset,
      );
      res.status(200).json({ character });
    }),
  );

  // POST /api/characters/:id/inventory/add
  router.post(
    "/:id/inventory/add",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = addItemSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Vật phẩm không hợp lệ.");
      }
      const character = await saveService.addInventoryItem(
        characterId,
        req.auth!.userId,
        parsed.data.itemId,
        parsed.data.quantity,
        parsed.data.metadata,
      );
      res.status(200).json({ character });
    }),
  );

  // POST /api/characters/:id/inventory/remove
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

  // POST /api/characters/:id/inventory/use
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
      );
      res.status(200).json({ character });
    }),
  );

  // POST /api/characters/:id/equipment/equip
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

  // POST /api/characters/:id/equipment/unequip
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

  // POST /api/characters/:id/quests/:questId/accept
  router.post(
    "/:id/quests/:questId/accept",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const questId = String(req.params.questId ?? "");
      const character = await saveService.acceptQuest(characterId, req.auth!.userId, questId);
      res.status(200).json({ character });
    }),
  );

  // POST /api/characters/:id/quests/:questId/progress
  router.post(
    "/:id/quests/:questId/progress",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const questId = String(req.params.questId ?? "");
      const parsed = questProgressSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Tiến độ nhiệm vụ không hợp lệ.");
      }
      const character = await saveService.recordQuestProgress(
        characterId,
        req.auth!.userId,
        questId,
        parsed.data.objectiveId,
        parsed.data.delta,
      );
      res.status(200).json({ character });
    }),
  );

  // POST /api/characters/:id/quests/:questId/claim
  router.post(
    "/:id/quests/:questId/claim",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const questId = String(req.params.questId ?? "");
      const character = await saveService.claimQuestReward(characterId, req.auth!.userId, questId);
      res.status(200).json({ character });
    }),
  );

  // POST /api/characters/:id/dungeon/start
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

  // POST /api/characters/:id/dungeon/wave-clear
  router.post(
    "/:id/dungeon/wave-clear",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = dungeonWaveSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Thông tin đợt quái không hợp lệ.");
      }
      await saveService.recordDungeonWave(
        characterId,
        req.auth!.userId,
        parsed.data.instanceId,
        parsed.data.waveNumber,
      );
      res.status(200).json({ status: "ok" });
    }),
  );

  // POST /api/characters/:id/dungeon/complete
  router.post(
    "/:id/dungeon/complete",
    asyncHandler(async (req, res) => {
      const characterId = parseCharId(req.params.id);
      const parsed = dungeonInstanceSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, "VALIDATION_ERROR", "Mã phiên Dungeon không hợp lệ.");
      }
      const result = await saveService.completeDungeon(
        characterId,
        req.auth!.userId,
        parsed.data.instanceId,
      );
      res.status(200).json(result);
    }),
  );

  // POST /api/characters/:id/dungeon/claim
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
