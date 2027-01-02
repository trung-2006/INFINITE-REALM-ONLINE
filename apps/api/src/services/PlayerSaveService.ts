import { prisma } from "@infinite-realm/database";
import {
  GUILD_CONSTANTS,
  PLAYER_RECOVERY_CONFIG,
  type EquipmentSlotDTO,
  type FullCharacterSnapshotDTO,
} from "@infinite-realm/shared";
import { createTrustedServerContext } from "../authority/TrustedServerContext.js";
import { ENV } from "../config/env.js";
import {
  computeFinalCharacterStats,
  PROGRESSION_RULES,
  SERVER_ITEM_CATALOG,
} from "../config/gameCatalog.js";
import { CharacterRepository } from "../repositories/CharacterRepository.js";
import { DungeonRepository } from "../repositories/DungeonRepository.js";
import { EquipmentRepository } from "../repositories/EquipmentRepository.js";
import { InventoryRepository } from "../repositories/InventoryRepository.js";
import { QuestRepository } from "../repositories/QuestRepository.js";
import { AppError } from "../utils/errors.js";
import { GuildService } from "./GuildService.js";
import { PlayerLoadService } from "./PlayerLoadService.js";

const VALID_MAPS = new Set(["floor_01_aethelgard", "dungeon_aethelgard_ruins"]);
const VALID_ZONES = new Set([
  "STARTING_CITY",
  "OUTSKIRTS",
  "MYSTIC_FOREST",
  "DUNGEON_GATE",
  "DUNGEON_ENTRANCE",
  "DUNGEON_CORRIDOR",
  "DUNGEON_SANCTUARY",
  "DUNGEON_BOSS_CHAMBER",
]);

/**
 * Authoritative Player Action Persistence Service (PLAYER_ACTION tier ONLY — Task 014-A).
 *
 * Security Invariants:
 * - Every multi-table mutation runs inside prisma.$transaction(...) with a PostgreSQL
 *   row-level FOR UPDATE lock on the character row (eliminating concurrent race exploits).
 * - NEVER contains arbitrary addItem, client enemy-kill EXP, arbitrary quest delta,
 *   client dungeon wave-clear, or client dungeon completion methods. Those belong
 *   exclusively to ServerGameplayAuthorityService (SERVER_EVENT tier).
 */
export class PlayerSaveService {
  private readonly characterRepo = new CharacterRepository();
  private readonly inventoryRepo = new InventoryRepository();
  private readonly equipmentRepo = new EquipmentRepository();
  private readonly questRepo = new QuestRepository();
  private readonly dungeonRepo = new DungeonRepository();
  private readonly loadService = new PlayerLoadService();
  private readonly guildService = new GuildService();

  private async assertOwnership(characterId: string, userId: string) {
    const basic = await this.characterRepo.findByIdBasic(characterId);
    if (!basic) {
      throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
    }
    if (basic.userId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Không có quyền thao tác lên nhân vật của tài khoản khác.");
    }
    return basic;
  }

  public async createCharacter(
    userId: string,
    name: string,
    className = "Adventurer",
  ): Promise<FullCharacterSnapshotDTO> {
    const trimmedName = name.trim();
    const record = await prisma.$transaction(async (tx) => {
      const count = await this.characterRepo.countActiveByUser(userId, tx);
      if (count >= ENV.MAX_CHARACTERS_PER_USER) {
        throw new AppError(
          409,
          "CHARACTER_LIMIT_REACHED",
          `Mỗi tài khoản chỉ được tạo tối đa ${ENV.MAX_CHARACTERS_PER_USER} nhân vật.`,
        );
      }

      const duplicate = await this.characterRepo.findByNameCaseInsensitive(trimmedName, tx);
      if (duplicate) {
        throw new AppError(409, "CHARACTER_NAME_TAKEN", `Tên nhân vật "${trimmedName}" đã tồn tại.`);
      }

      return this.characterRepo.createWithInitialState(userId, trimmedName, className, tx);
    });

    return this.loadService.mapRecordToDTO(record);
  }

  public async updateCharacterSafeFields(
    characterId: string,
    userId: string,
    input: {
      readonly name?: string;
      readonly mapId?: string;
      readonly zoneId?: string;
      readonly posX?: number;
      readonly posY?: number;
      readonly posZ?: number;
      readonly rotationY?: number;
      readonly currentHp?: number;
      readonly currentMp?: number;
      readonly expectedVersion?: number;
    },
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);

    if (input.mapId !== undefined && !VALID_MAPS.has(input.mapId)) {
      throw new AppError(400, "INVALID_MAP", "Mã bản đồ không hợp lệ.");
    }
    if (input.zoneId !== undefined && !VALID_ZONES.has(input.zoneId)) {
      throw new AppError(400, "INVALID_ZONE", "Mã khu vực không hợp lệ.");
    }

    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.assertNotOnlineInRealtime(characterId, tx);
      const current = await this.characterRepo.findOwnedFullById(characterId, userId, tx);
      if (!current) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      if (input.name !== undefined && input.name.trim() !== current.name) {
        const dup = await this.characterRepo.findByNameCaseInsensitive(input.name.trim(), tx);
        if (dup && dup.id !== characterId) {
          throw new AppError(409, "CHARACTER_NAME_TAKEN", `Tên nhân vật "${input.name.trim()}" đã tồn tại.`);
        }
      }

      const updatedCount = await this.characterRepo.updateWithOptimisticLock(
        characterId,
        userId,
        input.expectedVersion,
        {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.mapId !== undefined ? { mapId: input.mapId } : {}),
          ...(input.zoneId !== undefined ? { zoneId: input.zoneId } : {}),
          ...(input.posX !== undefined ? { posX: input.posX } : {}),
          ...(input.posY !== undefined ? { posY: input.posY } : {}),
          ...(input.posZ !== undefined ? { posZ: input.posZ } : {}),
          ...(input.rotationY !== undefined ? { rotationY: input.rotationY } : {}),
        },
        tx,
      );

      if (updatedCount === 0) {
        throw new AppError(409, "CONCURRENT_MODIFICATION", "Dữ liệu nhân vật đã thay đổi, vui lòng tải lại.");
      }

      if (
        current.stats &&
        (input.currentHp !== undefined || input.currentMp !== undefined)
      ) {
        const finalStats = computeFinalCharacterStats(
          current.stats,
          current.equipments.map((e) => e.itemId),
        );
        // Anti-self-heal hardening: PATCH may persist HP/MP loss (<= persisted currentHp/currentMp),
        // NEVER increase HP or MP above persisted state (healing requires consumable or server event).
        const maxAllowedPatchHp = Math.min(finalStats.maxHp, current.stats.currentHp);
        const maxAllowedPatchMp = Math.min(finalStats.maxMp, current.stats.currentMp);
        const safeHp =
          input.currentHp !== undefined
            ? Math.max(0, Math.min(maxAllowedPatchHp, Math.round(input.currentHp)))
            : current.stats.currentHp;
        const safeMp =
          input.currentMp !== undefined
            ? Math.max(0, Math.min(maxAllowedPatchMp, Math.round(input.currentMp)))
            : current.stats.currentMp;

        await tx.characterStats.update({
          where: { characterId },
          data: { currentHp: safeHp, currentMp: safeMp },
        });
      }

      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async deleteCharacter(characterId: string, userId: string): Promise<void> {
    const basic = await this.assertOwnership(characterId, userId);
    const count = await this.characterRepo.softDeleteOwned(characterId, userId, basic.name);
    if (count === 0) {
      throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại hoặc đã bị xóa.");
    }
  }

  public async allocateAttribute(
    characterId: string,
    userId: string,
    attribute: "str" | "vit" | "agi" | "dex",
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);

    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.assertNotOnlineInRealtime(characterId, tx);
      const prog = await tx.characterProgression.findUnique({ where: { characterId } });
      const stats = await tx.characterStats.findUnique({ where: { characterId } });
      if (!prog || !stats) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Không tìm thấy chỉ số nhân vật.");
      }
      if (prog.attributePoints <= 0) {
        throw new AppError(409, "NO_ATTRIBUTE_POINTS", "Không còn điểm thuộc tính khả dụng.");
      }
      if (stats[attribute] >= PROGRESSION_RULES.maxAttributeValue) {
        throw new AppError(
          409,
          "ATTRIBUTE_MAXED",
          `Thuộc tính ${attribute.toUpperCase()} đã đạt tối đa (${PROGRESSION_RULES.maxAttributeValue}).`,
        );
      }

      const guard = await tx.characterProgression.updateMany({
        where: { characterId, attributePoints: { gt: 0 } },
        data: { attributePoints: { decrement: 1 } },
      });
      if (guard.count === 0) {
        throw new AppError(409, "NO_ATTRIBUTE_POINTS", "Không còn điểm thuộc tính khả dụng.");
      }

      await tx.characterStats.update({
        where: { characterId },
        data: { [attribute]: { increment: 1 } },
      });
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
      });

      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async removeInventoryItem(
    characterId: string,
    userId: string,
    slotIndex: number,
    quantity: number,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.assertNotOnlineInRealtime(characterId, tx);
      await this.inventoryRepo.removeItemBySlot(characterId, slotIndex, quantity, tx);
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
      });
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async useInventoryItem(
    characterId: string,
    userId: string,
    slotIndex: number,
    requestId: string,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(requestId)) {
      throw new AppError(400, "INVALID_REQUEST_ID", "requestId hợp lệ (8-64 ký tự) là bắt buộc.");
    }
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.assertNotOnlineInRealtime(characterId, tx);

      // Idempotency check BEFORE any inventory/stats mutation
      const existingReq = await tx.consumableUseRequest.findUnique({
        where: {
          characterId_requestId: {
            characterId,
            requestId,
          },
        },
      });
      if (existingReq) {
        return this.loadService.loadOwnedCharacter(characterId, userId, tx);
      }

      const record = await this.characterRepo.findOwnedFullById(characterId, userId, tx);
      if (!record || !record.stats || !record.inventory) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Không tìm thấy dữ liệu nhân vật.");
      }
      const row = record.inventory.items.find((i) => i.slotIndex === slotIndex);
      if (!row) {
        throw new AppError(404, "SLOT_EMPTY", "Ô túi đồ đang trống.");
      }
      const spec = SERVER_ITEM_CATALOG[row.itemId];
      if (!spec || spec.type !== "CONSUMABLE" || !spec.useEffect) {
        throw new AppError(400, "NOT_CONSUMABLE", "Vật phẩm này không thể sử dụng trực tiếp.");
      }

      const finalStats = computeFinalCharacterStats(
        record.stats,
        record.equipments.map((e) => e.itemId),
      );
      if (record.stats.currentHp <= 0 || record.stats.diedAt !== null) {
        throw new AppError(409, "PLAYER_DEAD", "Không thể dùng vật phẩm khi nhân vật đã DEAD.");
      }

      let nextHp = record.stats.currentHp;
      let nextMp = record.stats.currentMp;
      let healedHp = 0;
      let restoredMp = 0;

      if (spec.useEffect.kind === "HEAL_HP") {
        if (record.stats.currentHp >= finalStats.maxHp) {
          throw new AppError(409, "HP_ALREADY_FULL", "HP đã đầy.");
        }
        nextHp = Math.min(finalStats.maxHp, record.stats.currentHp + spec.useEffect.amount);
        healedHp = nextHp - record.stats.currentHp;
        await tx.characterStats.update({
          where: { characterId },
          data: { currentHp: nextHp },
        });
      } else {
        if (record.stats.currentMp >= finalStats.maxMp) {
          throw new AppError(409, "MP_ALREADY_FULL", "MP đã đầy.");
        }
        nextMp = Math.min(finalStats.maxMp, record.stats.currentMp + spec.useEffect.amount);
        restoredMp = nextMp - record.stats.currentMp;
        await tx.characterStats.update({
          where: { characterId },
          data: { currentMp: nextMp },
        });
      }

      await this.inventoryRepo.removeItemBySlot(characterId, slotIndex, 1, tx);
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
      });

      const now = new Date();
      await tx.consumableUseRequest.deleteMany({
        where: { characterId, expiresAt: { lt: now } },
      });
      await tx.consumableUseRequest.create({
        data: {
          characterId,
          requestId,
          slotIndex,
          itemId: row.itemId,
          itemName: spec.name,
          healedHp,
          restoredMp,
          resultHp: nextHp,
          resultMp: nextMp,
          expiresAt: new Date(now.getTime() + PLAYER_RECOVERY_CONFIG.CONSUMABLE_IDEMPOTENCY_TTL_MS),
        },
      });

      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async equipItem(
    characterId: string,
    userId: string,
    itemId: string,
    slot?: EquipmentSlotDTO,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.assertNotOnlineInRealtime(characterId, tx);
      const prog = await tx.characterProgression.findUnique({ where: { characterId } });
      if (!prog) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Không tìm thấy tiến trình nhân vật.");
      }
      await this.equipmentRepo.equipFromInventory(characterId, itemId, slot, prog.level, tx);
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
      });
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async unequipSlot(
    characterId: string,
    userId: string,
    slot: EquipmentSlotDTO,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.assertNotOnlineInRealtime(characterId, tx);
      await this.equipmentRepo.unequipSlot(characterId, slot, tx);
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
      });
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async acceptQuest(
    characterId: string,
    userId: string,
    questId: string,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.questRepo.acceptQuest(characterId, questId, tx);
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async claimQuestReward(
    characterId: string,
    userId: string,
    questId: string,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.questRepo.claimRewardAtomic(characterId, questId, tx);
      // Task 018: Server-authoritative Guild EXP contribution when claiming a completed Quest!
      const ctx = createTrustedServerContext("API_INTERNAL_AUTHORITY", `quest_claim_${questId}`);
      await this.guildService.grantGuildExpFromServer(
        ctx,
        {
          characterId,
          expAmount: GUILD_CONSTANTS.QUEST_COMPLETION_GUILD_EXP,
          sourceSummary: `hoàn thành nhiệm vụ ${questId}`,
        },
        tx,
      );
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async startDungeon(characterId: string, userId: string, dungeonId: string) {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      return this.dungeonRepo.startRun(characterId, dungeonId, tx);
    });
  }

  public async claimDungeonReward(
    characterId: string,
    userId: string,
    instanceId: string,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.characterRepo.lockCharacterRow(characterId, tx);
      await this.dungeonRepo.claimRewardAtomic(characterId, instanceId, tx);
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  private async assertNotOnlineInRealtime(
    characterId: string,
    tx: Parameters<CharacterRepository["lockCharacterRow"]>[1],
  ): Promise<void> {
    const row = await tx.character.findFirst({
      where: { id: characterId, deletedAt: null },
      select: { onlineRoomId: true, onlineLeaseExpiresAt: true },
    });
    if (
      row?.onlineRoomId &&
      row.onlineLeaseExpiresAt &&
      row.onlineLeaseExpiresAt.getTime() > Date.now()
    ) {
      throw new AppError(
        409,
        "CHARACTER_ONLINE_REALTIME_REQUIRED",
        "Nhân vật đang trực tuyến trong thế giới Realtime. Vui lòng thực hiện thao tác này qua WorldRoom.",
      );
    }
  }
}
