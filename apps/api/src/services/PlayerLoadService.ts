import { DungeonRunState, prisma } from "@infinite-realm/database";
import {
  createDefaultTutorialProgressDTO,
  deriveAuthoritativeGameplayState,
  evaluateDungeonUnlockStatus,
  type AuthoritativeGameplayStateSnapshotDTO,
  type CharacterSummaryDTO,
  type DungeonUnlockStatusDTO,
  type EquipmentSlotDTO,
  type FullCharacterSnapshotDTO,
  type QuestStateDTO,
} from "@infinite-realm/shared";
import {
  calculateExpRequired,
  computeFinalCharacterStats,
  getUnlockedSkillsForLevel,
  PROGRESSION_RULES,
} from "../config/gameCatalog.js";
import {
  CharacterRepository,
  type DbClient,
  type FullCharacterRecord,
} from "../repositories/CharacterRepository.js";
import { QuestRepository } from "../repositories/QuestRepository.js";
import { TutorialRepository } from "../repositories/TutorialRepository.js";
import { AppError } from "../utils/errors.js";

/**
 * Authoritative Character Loader.
 * Loads Character + Stats + Progression + Inventory + Equipment + Quests + DungeonProgress + TutorialProgress
 * and ALWAYS recomputes FinalStats = BaseStats + EquipmentBonus on load.
 */
export class PlayerLoadService {
  private readonly characterRepo = new CharacterRepository();
  private readonly questRepo = new QuestRepository();
  private readonly tutorialRepo = new TutorialRepository();

  public async listCharactersForUser(userId: string): Promise<CharacterSummaryDTO[]> {
    const rows = await this.characterRepo.listSummariesByUser(userId);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      className: row.className,
      level: row.progression?.level ?? 1,
      zoneId: row.zoneId,
      mapId: row.mapId,
      gold: row.gold,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  public async loadOwnedCharacter(
    characterId: string,
    userId: string,
    db: DbClient = prisma,
  ): Promise<FullCharacterSnapshotDTO> {
    const basic = await this.characterRepo.findByIdBasic(characterId, db);
    if (!basic) {
      throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
    }
    if (basic.userId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Bạn không có quyền truy cập nhân vật của tài khoản khác.");
    }

    await this.questRepo.ensureCatalogQuestsForCharacter(characterId, db);
    const record = await this.characterRepo.findOwnedFullById(characterId, userId, db);
    if (!record) {
      throw new AppError(404, "CHARACTER_NOT_FOUND", "Không thể tải dữ liệu nhân vật.");
    }

    const activeRun = await db.dungeonCompletion.findFirst({
      where: { characterId, state: DungeonRunState.ACTIVE },
      orderBy: { startedAt: "desc" },
      select: { instanceId: true, dungeonId: true },
    });

    return this.mapRecordToDTO(record, activeRun?.instanceId ?? null);
  }

  /**
   * Read-only authoritative Gameplay State & Dungeon Unlock Status derived strictly from PostgreSQL.
   */
  public async loadAuthoritativeGameplayState(
    characterId: string,
    userId: string,
    dungeonId = "dungeon_aethelgard_ancient_ruins",
    db: DbClient = prisma,
  ): Promise<{
    readonly gameplayState: AuthoritativeGameplayStateSnapshotDTO;
    readonly dungeonUnlockStatus: DungeonUnlockStatusDTO;
  }> {
    const snap = await this.loadOwnedCharacter(characterId, userId, db);
    const dungeonUnlockStatus = evaluateDungeonUnlockStatus(dungeonId, snap.quests);
    const gameplayState = deriveAuthoritativeGameplayState({
      characterId: snap.id,
      floorId: "floor_01",
      dungeonId,
      characterLoaded: true,
      worldEntered: true,
      quests: snap.quests,
      dungeonProgress: snap.dungeonProgress,
      activeDungeonInstanceId: snap.gameplayState?.activeDungeonInstanceId ?? null,
    });
    return { gameplayState, dungeonUnlockStatus };
  }

  public mapRecordToDTO(
    record: FullCharacterRecord,
    activeDungeonInstanceId: string | null = null,
  ): FullCharacterSnapshotDTO {
    const stats = record.stats ?? {
      str: PROGRESSION_RULES.initialStats.str,
      vit: PROGRESSION_RULES.initialStats.vit,
      agi: PROGRESSION_RULES.initialStats.agi,
      dex: PROGRESSION_RULES.initialStats.dex,
      currentHp: 100,
      currentMp: PROGRESSION_RULES.maxMp,
      diedAt: null,
    };
    const prog = record.progression ?? {
      level: 1,
      exp: 0,
      attributePoints: 0,
      totalKills: 0,
      unlockedSkillIds: ["skill_crescent_slash"],
    };

    const equippedItemIds = record.equipments.map((e) => e.itemId);
    const finalStats = computeFinalCharacterStats(stats, equippedItemIds);
    const clampedHp = Math.max(0, Math.min(finalStats.maxHp, stats.currentHp));
    const clampedMp = Math.max(0, Math.min(finalStats.maxMp, stats.currentMp));

    return {
      id: record.id,
      userId: record.userId,
      name: record.name,
      className: record.className,
      mapId: record.mapId,
      zoneId: record.zoneId,
      position: {
        x: record.posX,
        y: record.posY,
        z: record.posZ,
        rotationY: record.rotationY,
      },
      gold: Math.max(0, record.gold),
      version: record.version,
      baseStats: {
        str: stats.str,
        vit: stats.vit,
        agi: stats.agi,
        dex: stats.dex,
        currentHp: clampedHp,
        currentMp: clampedMp,
        diedAt: stats.diedAt ? stats.diedAt.toISOString() : null,
      },
      finalStats,
      progression: {
        level: prog.level,
        exp: prog.exp,
        expRequired: calculateExpRequired(prog.level),
        attributePoints: prog.attributePoints,
        totalKills: prog.totalKills,
        unlockedSkillIds: getUnlockedSkillsForLevel(prog.level),
      },
      inventory: {
        capacity: record.inventory?.capacity ?? PROGRESSION_RULES.inventoryCapacity,
        items: (record.inventory?.items ?? []).map((item) => ({
          slotIndex: item.slotIndex,
          itemId: item.itemId,
          quantity: item.quantity,
          metadata:
            item.metadata && typeof item.metadata === "object"
              ? (item.metadata as Record<string, unknown>)
              : null,
        })),
      },
      equipment: record.equipments.map((eq) => ({
        slot: eq.slot as EquipmentSlotDTO,
        itemId: eq.itemId,
        equippedAt: eq.equippedAt.toISOString(),
      })),
      quests: record.quests.map((q) => ({
        questId: q.questId,
        state: q.state as QuestStateDTO,
        acceptedAt: q.acceptedAt ? q.acceptedAt.toISOString() : null,
        completedAt: q.completedAt ? q.completedAt.toISOString() : null,
        claimedAt: q.claimedAt ? q.claimedAt.toISOString() : null,
        objectives: q.objectives.map((o) => ({
          objectiveId: o.objectiveId,
          currentCount: o.currentCount,
          requiredCount: o.requiredCount,
          completed: o.completed,
        })),
      })),
      dungeonProgress: record.dungeonProgresses.map((dp) => ({
        dungeonId: dp.dungeonId,
        completionCount: dp.completionCount,
        bestTimeSeconds: dp.bestTimeSeconds,
        lastCompletedAt: dp.lastCompletedAt ? dp.lastCompletedAt.toISOString() : null,
      })),
      dungeonUnlockStatus: evaluateDungeonUnlockStatus(
        "dungeon_aethelgard_ancient_ruins",
        record.quests.map((q) => ({ questId: q.questId, state: q.state as QuestStateDTO })),
      ),
      gameplayState: deriveAuthoritativeGameplayState({
        characterId: record.id,
        floorId: "floor_01",
        dungeonId: "dungeon_aethelgard_ancient_ruins",
        characterLoaded: true,
        worldEntered: false,
        quests: record.quests.map((q) => ({
          questId: q.questId,
          state: q.state as QuestStateDTO,
          acceptedAt: q.acceptedAt ? q.acceptedAt.toISOString() : null,
          completedAt: q.completedAt ? q.completedAt.toISOString() : null,
          claimedAt: q.claimedAt ? q.claimedAt.toISOString() : null,
          objectives: q.objectives.map((o) => ({
            objectiveId: o.objectiveId,
            currentCount: o.currentCount,
            requiredCount: o.requiredCount,
            completed: o.completed,
          })),
        })),
        dungeonProgress: record.dungeonProgresses.map((dp) => ({
          dungeonId: dp.dungeonId,
          completionCount: dp.completionCount,
        })),
        activeDungeonInstanceId,
      }),
      tutorialProgress: record.tutorialProgress
        ? this.tutorialRepo.mapRowToDTO(record.tutorialProgress)
        : createDefaultTutorialProgressDTO(record.id, record.updatedAt.toISOString()),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
