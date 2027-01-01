import { prisma, Prisma, QuestState } from "@infinite-realm/database";
import {
  PROGRESSION_RULES,
  SERVER_QUEST_CATALOG,
  STARTER_INVENTORY_ITEMS,
} from "../config/gameCatalog.js";

export type DbClient = typeof prisma | Prisma.TransactionClient;

const FULL_CHARACTER_INCLUDE = {
  stats: true,
  progression: true,
  inventory: {
    include: {
      items: {
        orderBy: { slotIndex: "asc" as const },
      },
    },
  },
  equipments: true,
  quests: {
    include: {
      objectives: true,
    },
  },
  dungeonProgresses: true,
  tutorialProgress: true,
} satisfies Prisma.CharacterInclude;

export type FullCharacterRecord = Prisma.CharacterGetPayload<{
  include: typeof FULL_CHARACTER_INCLUDE;
}>;

export class CharacterRepository {
  public async countActiveByUser(userId: string, db: DbClient = prisma): Promise<number> {
    return db.character.count({
      where: { userId, deletedAt: null },
    });
  }

  public async findByNameCaseInsensitive(name: string, db: DbClient = prisma) {
    return db.character.findFirst({
      where: {
        deletedAt: null,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true, name: true },
    });
  }

  public async listSummariesByUser(userId: string, db: DbClient = prisma) {
    return db.character.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      include: {
        progression: {
          select: { level: true },
        },
      },
    });
  }

  public async findOwnedFullById(
    characterId: string,
    userId: string,
    db: DbClient = prisma,
  ): Promise<FullCharacterRecord | null> {
    return db.character.findFirst({
      where: {
        id: characterId,
        userId,
        deletedAt: null,
      },
      include: FULL_CHARACTER_INCLUDE,
    });
  }

  public async findByIdBasic(characterId: string, db: DbClient = prisma) {
    return db.character.findFirst({
      where: { id: characterId, deletedAt: null },
      select: { id: true, userId: true, name: true, version: true, gold: true },
    });
  }

  public async findFullByIdInternal(
    characterId: string,
    db: DbClient = prisma,
  ): Promise<FullCharacterRecord | null> {
    return db.character.findFirst({
      where: { id: characterId, deletedAt: null },
      include: FULL_CHARACTER_INCLUDE,
    });
  }

  /**
   * Acquires a PostgreSQL row-level FOR UPDATE lock on the character row inside an active
   * Prisma transaction. Serializes concurrent mutations for the same character (e.g.
   * simultaneous reward claims, attribute allocation, potion consumption, equipment swaps)
   * without blocking other characters.
   */
  public async lockCharacterRow(
    characterId: string,
    tx: Prisma.TransactionClient,
  ): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM characters
      WHERE id = ${characterId}::uuid AND deleted_at IS NULL
      FOR UPDATE
    `;
    return rows.length > 0;
  }

  /**
   * Creates Character + CharacterStats + CharacterProgression + Inventory (30 slots + starter items)
   * + all 4 Floor 1 CharacterQuests & Objectives atomically inside one transaction.
   */
  public async createWithInitialState(
    userId: string,
    name: string,
    className = "Adventurer",
    db: DbClient = prisma,
  ): Promise<FullCharacterRecord> {
    return db.character.create({
      data: {
        userId,
        name,
        className,
        mapId: "floor_01_aethelgard",
        zoneId: "STARTING_CITY",
        posX: 0,
        posY: 0,
        posZ: -7,
        rotationY: 0,
        gold: 0,
        stats: {
          create: {
            str: PROGRESSION_RULES.initialStats.str,
            vit: PROGRESSION_RULES.initialStats.vit,
            agi: PROGRESSION_RULES.initialStats.agi,
            dex: PROGRESSION_RULES.initialStats.dex,
            currentHp: PROGRESSION_RULES.initialStats.vit * PROGRESSION_RULES.hpPerVit,
            currentMp: PROGRESSION_RULES.maxMp,
          },
        },
        progression: {
          create: {
            level: PROGRESSION_RULES.initialLevel,
            exp: PROGRESSION_RULES.initialExp,
            attributePoints: PROGRESSION_RULES.initialAttributePoints,
            totalKills: 0,
            unlockedSkillIds: ["skill_crescent_slash"],
          },
        },
        inventory: {
          create: {
            capacity: PROGRESSION_RULES.inventoryCapacity,
            items: {
              create: STARTER_INVENTORY_ITEMS.map((item) => ({
                slotIndex: item.slotIndex,
                itemId: item.itemId,
                quantity: item.quantity,
              })),
            },
          },
        },
        quests: {
          create: SERVER_QUEST_CATALOG.map((q) => ({
            questId: q.id,
            state: q.prerequisiteQuestIds.length === 0 ? QuestState.AVAILABLE : QuestState.LOCKED,
            objectives: {
              create: q.objectives.map((obj) => ({
                objectiveId: obj.id,
                currentCount: 0,
                requiredCount: obj.requiredCount,
                completed: false,
              })),
            },
          })),
        },
      },
      include: FULL_CHARACTER_INCLUDE,
    });
  }

  public async updateWithOptimisticLock(
    characterId: string,
    userId: string,
    expectedVersion: number | undefined,
    data: Prisma.CharacterUpdateManyMutationInput,
    db: DbClient = prisma,
  ): Promise<number> {
    const where: Prisma.CharacterWhereInput = {
      id: characterId,
      userId,
      deletedAt: null,
      ...(expectedVersion !== undefined ? { version: expectedVersion } : {}),
    };

    const res = await db.character.updateMany({
      where,
      data: {
        ...data,
        version: { increment: 1 },
      },
    });
    return res.count;
  }

  /**
   * Safe soft-delete preserving referential history while releasing the display name.
   */
  public async softDeleteOwned(
    characterId: string,
    userId: string,
    currentName: string,
    db: DbClient = prisma,
  ): Promise<number> {
    const suffix = `_del_${Date.now().toString(36)}`;
    const archivedName = `${currentName.slice(0, Math.max(1, 32 - suffix.length))}${suffix}`;
    const res = await db.character.updateMany({
      where: {
        id: characterId,
        userId,
        deletedAt: null,
      },
      data: {
        name: archivedName,
        deletedAt: new Date(),
        version: { increment: 1 },
      },
    });
    return res.count;
  }
}
