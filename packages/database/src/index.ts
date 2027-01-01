import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __iroPrisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__iroPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__iroPrisma = prisma;
}

export async function checkDatabaseConnection(): Promise<boolean> {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

export {
  Prisma,
  PrismaClient,
  AccountStatus,
  EquipmentSlot,
  QuestState,
  DungeonRunState,
  PartyDungeonParticipantStatus,
} from "@prisma/client";
export type {
  User,
  Account,
  PlayerSession,
  Character,
  CharacterStats,
  CharacterProgression,
  Inventory,
  InventoryItem,
  Equipment,
  CharacterQuest,
  CharacterQuestObjective,
  DungeonProgress,
  DungeonCompletion,
  PartyDungeonSession,
  PartyDungeonParticipant,
} from "@prisma/client";
