import { prisma } from "@infinite-realm/database";
import type { EquipmentSlotDTO, FullCharacterSnapshotDTO } from "@infinite-realm/shared";
import { ENV } from "../config/env.js";
import {
  applyExpGain,
  computeFinalCharacterStats,
  PROGRESSION_RULES,
  SERVER_ENEMY_EXP_BY_PRESET,
  SERVER_ITEM_CATALOG,
} from "../config/gameCatalog.js";
import { CharacterRepository } from "../repositories/CharacterRepository.js";
import { DungeonRepository } from "../repositories/DungeonRepository.js";
import { EquipmentRepository } from "../repositories/EquipmentRepository.js";
import { InventoryRepository } from "../repositories/InventoryRepository.js";
import { QuestRepository } from "../repositories/QuestRepository.js";
import { AppError } from "../utils/errors.js";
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
 * Authoritative Player Persistence & Mutation Service.
 * Every multi-table update executes inside prisma.$transaction(...) with strict ownership checks,
 * optimistic version control, and server-side rule enforcement (never trusting client Gold/EXP/Level/Stats).
 */
export class PlayerSaveService {
  private readonly characterRepo = new CharacterRepository();
  private readonly inventoryRepo = new InventoryRepository();
  private readonly equipmentRepo = new EquipmentRepository();
  private readonly questRepo = new QuestRepository();
  private readonly dungeonRepo = new DungeonRepository();
  private readonly loadService = new PlayerLoadService();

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
        const safeHp =
          input.currentHp !== undefined
            ? Math.max(0, Math.min(finalStats.maxHp, Math.round(input.currentHp)))
            : current.stats.currentHp;
        const safeMp =
          input.currentMp !== undefined
            ? Math.max(0, Math.min(finalStats.maxMp, Math.round(input.currentMp)))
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

      await tx.characterProgression.update({
        where: { characterId },
        data: { attributePoints: { decrement: 1 } },
      });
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

  /**
   * Authoritative kill reward: server looks up EXP from enemyPreset (ignores any client EXP numbers).
   */
  public async recordEnemyKill(
    characterId: string,
    userId: string,
    enemyPreset: string,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    const expReward = SERVER_ENEMY_EXP_BY_PRESET[enemyPreset];
    if (!expReward) {
      throw new AppError(400, "INVALID_ENEMY_PRESET", `Loại quái "${enemyPreset}" không hợp lệ.`);
    }

    return prisma.$transaction(async (tx) => {
      const prog = await tx.characterProgression.findUnique({ where: { characterId } });
      if (!prog) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Không tìm thấy tiến trình nhân vật.");
      }
      const next = applyExpGain(prog.level, prog.exp, prog.attributePoints, expReward);
      await tx.characterProgression.update({
        where: { characterId },
        data: {
          level: next.level,
          exp: next.exp,
          attributePoints: next.attributePoints,
          totalKills: { increment: 1 },
          unlockedSkillIds: next.unlockedSkillIds,
        },
      });
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
      });

      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async addInventoryItem(
    characterId: string,
    userId: string,
    itemId: string,
    quantity: number,
    metadata?: Record<string, unknown>,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.inventoryRepo.addItemStrict(characterId, itemId, quantity, metadata, tx);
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
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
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
      if (record.stats.currentHp <= 0) {
        throw new AppError(409, "PLAYER_DEAD", "Không thể dùng vật phẩm khi nhân vật đã DEAD.");
      }

      if (spec.useEffect.kind === "HEAL_HP") {
        if (record.stats.currentHp >= finalStats.maxHp) {
          throw new AppError(409, "HP_ALREADY_FULL", "HP đã đầy.");
        }
        await tx.characterStats.update({
          where: { characterId },
          data: {
            currentHp: Math.min(finalStats.maxHp, record.stats.currentHp + spec.useEffect.amount),
          },
        });
      } else {
        if (record.stats.currentMp >= finalStats.maxMp) {
          throw new AppError(409, "MP_ALREADY_FULL", "MP đã đầy.");
        }
        await tx.characterStats.update({
          where: { characterId },
          data: {
            currentMp: Math.min(finalStats.maxMp, record.stats.currentMp + spec.useEffect.amount),
          },
        });
      }

      await this.inventoryRepo.removeItemBySlot(characterId, slotIndex, 1, tx);
      await tx.character.update({
        where: { id: characterId },
        data: { version: { increment: 1 } },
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
      await this.questRepo.acceptQuest(characterId, questId, tx);
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async recordQuestProgress(
    characterId: string,
    userId: string,
    questId: string,
    objectiveId: string,
    delta = 1,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.questRepo.incrementObjective(characterId, questId, objectiveId, delta, tx);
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
      await this.questRepo.claimRewardAtomic(characterId, questId, tx);
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }

  public async startDungeon(characterId: string, userId: string, dungeonId: string) {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      return this.dungeonRepo.startRun(characterId, dungeonId, tx);
    });
  }

  public async recordDungeonWave(
    characterId: string,
    userId: string,
    instanceId: string,
    waveNumber: number,
  ): Promise<void> {
    await this.assertOwnership(characterId, userId);
    await prisma.$transaction(async (tx) => {
      await this.dungeonRepo.recordWaveClear(characterId, instanceId, waveNumber, tx);
    });
  }

  public async completeDungeon(
    characterId: string,
    userId: string,
    instanceId: string,
  ): Promise<{ readonly completionTimeSeconds: number; readonly character: FullCharacterSnapshotDTO }> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      const done = await this.dungeonRepo.completeRun(characterId, instanceId, tx);
      const character = await this.loadService.loadOwnedCharacter(characterId, userId, tx);
      return { completionTimeSeconds: done.completionTimeSeconds, character };
    });
  }

  public async claimDungeonReward(
    characterId: string,
    userId: string,
    instanceId: string,
  ): Promise<FullCharacterSnapshotDTO> {
    await this.assertOwnership(characterId, userId);
    return prisma.$transaction(async (tx) => {
      await this.dungeonRepo.claimRewardAtomic(characterId, instanceId, tx);
      return this.loadService.loadOwnedCharacter(characterId, userId, tx);
    });
  }
}
