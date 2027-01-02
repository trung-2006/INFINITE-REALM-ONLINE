import crypto from "node:crypto";
import {
  DungeonRunState,
  EquipmentSlot,
  PartyDungeonParticipantStatus,
  prisma,
  Prisma,
  QuestState,
} from "@infinite-realm/database";
import {
  deriveAuthoritativeGameplayState,
  doesQuestEventMatchObjective,
  evaluateDungeonUnlockStatus,
  isResourceWorldInteractable,
  planSharedMultiItemInventoryPlacement,
  PLAYER_RECOVERY_CONFIG,
  resolveCanonicalNpcId,
  SHARED_ITEM_BY_ID,
  type AllocatableAttributeKeyDTO,
  type AuthoritativeGameplayStateSnapshotDTO,
  type ComputedFinalStatsDTO,
  type DungeonUnlockStatusDTO,
  type EquipmentSlotDTO,
  type PersistedBaseStatsDTO,
  type PersistedDungeonProgressDTO,
  type PersistedEquipmentEntryDTO,
  type PersistedInventoryDTO,
  type PersistedProgressionDTO,
  type PersistedQuestDTO,
  type QuestStateDTO,
  type ServerFloorProgressionSyncDTO,
  type SharedInventoryPlacementPlan,
  type SharedInventorySlotSnapshot,
  type SharedQuestObjectiveType,
} from "@infinite-realm/shared";
import {
  applySimExpGain,
  computeSimFinalStats,
  PROGRESSION_RULES,
  SIM_ITEM_STACK_RULES,
  SIM_QUEST_SPECS,
} from "../config/WorldSimulationConfig.js";

const REALTIME_TRUSTED_BRAND: unique symbol = Symbol("REALTIME_TRUSTED_SERVER_CONTEXT");

export interface RealtimeTrustedContext {
  readonly [REALTIME_TRUSTED_BRAND]: true;
  readonly source: "COLYSEUS_WORLD_ROOM" | "COLYSEUS_DUNGEON_ROOM";
  readonly roomId: string;
  readonly eventId: string;
  readonly issuedAt: Date;
}

export function createRealtimeTrustedContext(
  source: "COLYSEUS_WORLD_ROOM" | "COLYSEUS_DUNGEON_ROOM",
  roomId: string,
  eventId?: string,
): RealtimeTrustedContext {
  return Object.freeze({
    [REALTIME_TRUSTED_BRAND]: true as const,
    source,
    roomId,
    eventId: eventId ?? `rt_evt_${crypto.randomBytes(8).toString("hex")}`,
    issuedAt: new Date(),
  });
}

function assertRealtimeTrustedContext(ctx: unknown): asserts ctx is RealtimeTrustedContext {
  if (
    typeof ctx !== "object" ||
    ctx === null ||
    !(REALTIME_TRUSTED_BRAND in ctx) ||
    (ctx as Record<symbol, unknown>)[REALTIME_TRUSTED_BRAND] !== true
  ) {
    throw new Error("UNTRUSTED_REALTIME_CONTEXT");
  }
}

export class PermanentPersistenceError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "PermanentPersistenceError";
    this.code = code;
  }
}

export type InventorySlotItemSnapshot = SharedInventorySlotSnapshot;
export type InventoryPlacementPlan = SharedInventoryPlacementPlan;

/**
 * Re-exported shared multi-item inventory capacity planner (Task 019-I-HF / 020-B).
 * Simulates stacking into existing partial stacks AND allocating empty slots across ALL
 * incoming reward items atomically BEFORE any DB write. Never silently discards overflow.
 */
export function planMultiItemInventoryPlacement(
  capacity: number,
  existingItems: readonly InventorySlotItemSnapshot[],
  incomingItems: readonly { readonly itemId: string; readonly quantity: number }[],
  stackRules: Readonly<
    Record<string, { readonly name: string; readonly stackable: boolean; readonly maxStack: number }>
  > = SIM_ITEM_STACK_RULES,
): InventoryPlacementPlan {
  return planSharedMultiItemInventoryPlacement(capacity, existingItems, incomingItems, stackRules);
}

export interface QuestTxUpdateResult {
  readonly updatedQuestIds: readonly string[];
  readonly completedQuestIds: readonly string[];
  readonly quests: readonly PersistedQuestDTO[];
}

export interface CharacterQuestAndProgressionSnapshot {
  readonly characterId: string;
  readonly level: number;
  readonly exp: number;
  readonly attributePoints: number;
  readonly gold: number;
  readonly quests: readonly PersistedQuestDTO[];
  readonly dungeonProgress: readonly PersistedDungeonProgressDTO[];
  readonly dungeonUnlockStatus: DungeonUnlockStatusDTO;
  readonly gameplayState: AuthoritativeGameplayStateSnapshotDTO;
}

export interface DungeonUnlockDbVerificationResult {
  readonly unlockStatus: DungeonUnlockStatusDTO;
  readonly quests: readonly PersistedQuestDTO[];
  readonly dungeonProgress: readonly PersistedDungeonProgressDTO[];
  readonly activeDbRun: {
    readonly instanceId: string;
    readonly dungeonId: string;
    readonly wavesCleared: number;
  } | null;
}

export type ReserveDungeonRunOutcome =
  | {
      readonly ok: true;
      readonly instanceId: string;
      readonly dungeonId: string;
      readonly sessionId?: string;
      readonly unlockStatus: DungeonUnlockStatusDTO;
      readonly quests: readonly PersistedQuestDTO[];
      readonly dungeonProgress: readonly PersistedDungeonProgressDTO[];
    }
  | {
      readonly ok: false;
      readonly code:
        | "CHARACTER_NOT_FOUND"
        | "DUNGEON_NOT_FOUND"
        | "DUNGEON_LOCKED"
        | "DUNGEON_ALREADY_ACTIVE"
        | "PARTY_DUNGEON_ALREADY_ACTIVE"
        | "DUNGEON_INSTANCE_NOT_FOUND"
        | "DUNGEON_LATE_JOIN_FORBIDDEN"
        | "DUNGEON_NOT_ALLOWED_MEMBER";
      readonly message: string;
      readonly unlockStatus?: DungeonUnlockStatusDTO;
      readonly existingActiveInstanceId?: string;
    };

interface QuestEventInTx {
  readonly type: SharedQuestObjectiveType;
  readonly targetId: string;
  readonly secondaryTargetId?: string;
  readonly count: number;
}

function mapQuestRowsToDTO(
  rows: readonly {
    readonly questId: string;
    readonly state: QuestState;
    readonly acceptedAt: Date | null;
    readonly completedAt: Date | null;
    readonly claimedAt: Date | null;
    readonly objectives: readonly {
      readonly objectiveId: string;
      readonly currentCount: number;
      readonly requiredCount: number;
      readonly completed: boolean;
    }[];
  }[],
): PersistedQuestDTO[] {
  return rows.map((q) => ({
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
  }));
}

/**
 * Authoritative Realtime -> PostgreSQL 17 Gameplay Sink (Task 015 / 019-I-HF / 020-B).
 *
 * Bridges Colyseus server simulation events directly into PostgreSQL 17 using:
 * - Unforgeable TrustedServerContext (private Symbol brand — zero static secrets)
 * - ACID prisma.$transaction(...)
 * - PostgreSQL row-level FOR UPDATE locking on character rows
 * - Atomic Quest-to-Gameplay integration inside the SAME transaction across all 8 objective types
 * - Event-level idempotency (safe across PersistenceQueue retries; zero double rewards)
 */
export class AuthoritativeGameplaySink {
  private readonly processedEventIds = new Set<string>();

  private markProcessed(eventId: string): boolean {
    if (this.processedEventIds.has(eventId)) {
      return false;
    }
    this.processedEventIds.add(eventId);
    if (this.processedEventIds.size > 10_000) {
      const oldest = this.processedEventIds.values().next().value;
      if (oldest) this.processedEventIds.delete(oldest);
    }
    return true;
  }

  private async lockCharacter(characterId: string, tx: Prisma.TransactionClient): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM characters
      WHERE id = ${characterId}::uuid AND deleted_at IS NULL
      FOR UPDATE
    `;
    return rows.length > 0;
  }

  private async ensureCatalogQuestsInTx(
    characterId: string,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const existing = await tx.characterQuest.findMany({
      where: { characterId },
      select: { questId: true, state: true },
    });
    const byId = new Map(existing.map((q) => [q.questId, q.state]));
    const missing = SIM_QUEST_SPECS.filter((spec) => !byId.has(spec.id));
    if (missing.length === 0) return;

    for (const spec of missing) {
      const prereqsMet =
        spec.prerequisiteQuestIds.length === 0 ||
        spec.prerequisiteQuestIds.every((pid) => {
          const st = byId.get(pid);
          return st === QuestState.COMPLETED || st === QuestState.CLAIMED;
        });
      const initialState = prereqsMet ? QuestState.AVAILABLE : QuestState.LOCKED;
      await tx.characterQuest.create({
        data: {
          characterId,
          questId: spec.id,
          state: initialState,
          objectives: {
            create: spec.objectives.map((obj) => {
              const prereqObjDone =
                obj.type === "COMPLETE_QUEST" &&
                (byId.get(obj.targetId) === QuestState.COMPLETED ||
                  byId.get(obj.targetId) === QuestState.CLAIMED);
              return {
                objectiveId: obj.id,
                currentCount: prereqObjDone ? obj.requiredCount : 0,
                requiredCount: obj.requiredCount,
                completed: prereqObjDone,
              };
            }),
          },
        },
      });
      byId.set(spec.id, initialState);
    }
  }

  /**
   * Authoritative PostgreSQL read for CHARACTER_STATE_SYNC_REQUEST, reconnect hydration,
   * and Task 020-C Gameplay State Machine / Dungeon Unlock Status synchronization.
   * Never trusts any client-supplied quest, unlock, or progression values.
   */
  public async loadCharacterQuestAndProgression(
    characterId: string,
    runtimeState?: {
      readonly worldEntered?: boolean;
      readonly activeDungeonInstanceId?: string | null;
      readonly bossDefeatedInActiveRun?: boolean;
      readonly dungeonId?: string;
    },
  ): Promise<CharacterQuestAndProgressionSnapshot | null> {
    return prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(characterId, tx);
      if (!locked) return null;
      await this.ensureCatalogQuestsInTx(characterId, tx);

      const char = await tx.character.findFirst({
        where: { id: characterId, deletedAt: null },
        include: {
          progression: true,
          quests: { include: { objectives: true } },
          dungeonProgresses: true,
        },
      });
      if (!char) return null;

      const quests = mapQuestRowsToDTO(char.quests);
      const dungeonProgress: PersistedDungeonProgressDTO[] = char.dungeonProgresses.map((dp) => ({
        dungeonId: dp.dungeonId,
        completionCount: dp.completionCount,
        bestTimeSeconds: dp.bestTimeSeconds,
        lastCompletedAt: dp.lastCompletedAt ? dp.lastCompletedAt.toISOString() : null,
      }));
      const dungeonId = runtimeState?.dungeonId ?? "dungeon_aethelgard_ancient_ruins";
      const dungeonUnlockStatus = evaluateDungeonUnlockStatus(dungeonId, quests);
      const gameplayState = deriveAuthoritativeGameplayState({
        characterId: char.id,
        floorId: "floor_01",
        dungeonId,
        characterLoaded: true,
        worldEntered: runtimeState?.worldEntered ?? true,
        quests,
        dungeonProgress,
        activeDungeonInstanceId: runtimeState?.activeDungeonInstanceId ?? null,
        bossDefeatedInActiveRun: runtimeState?.bossDefeatedInActiveRun ?? false,
      });

      return {
        characterId: char.id,
        level: char.progression?.level ?? 1,
        exp: char.progression?.exp ?? 0,
        attributePoints: char.progression?.attributePoints ?? 0,
        gold: char.gold,
        quests,
        dungeonProgress,
        dungeonUnlockStatus,
        gameplayState,
      };
    });
  }

  /**
   * Authoritative PostgreSQL Dungeon Unlock gate (Task 020-C).
   * Strictly executed outside the 20 Hz simulation tick loop on DUNGEON_ENTER / PARTY_DUNGEON_START / JOIN.
   */
  public async verifyDungeonUnlockFromDb(
    characterId: string,
    dungeonId: string,
  ): Promise<DungeonUnlockDbVerificationResult | null> {
    return prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(characterId, tx);
      if (!locked) return null;
      await this.ensureCatalogQuestsInTx(characterId, tx);

      const [questRows, progRows, activeRun] = await Promise.all([
        tx.characterQuest.findMany({
          where: { characterId },
          include: { objectives: true },
        }),
        tx.dungeonProgress.findMany({
          where: { characterId },
        }),
        tx.dungeonCompletion.findFirst({
          where: { characterId, state: DungeonRunState.ACTIVE },
          orderBy: { startedAt: "desc" },
          select: { instanceId: true, dungeonId: true, wavesCleared: true },
        }),
      ]);

      const quests = mapQuestRowsToDTO(questRows);
      const dungeonProgress: PersistedDungeonProgressDTO[] = progRows.map((dp) => ({
        dungeonId: dp.dungeonId,
        completionCount: dp.completionCount,
        bestTimeSeconds: dp.bestTimeSeconds,
        lastCompletedAt: dp.lastCompletedAt ? dp.lastCompletedAt.toISOString() : null,
      }));
      const unlockStatus = evaluateDungeonUnlockStatus(dungeonId, quests);

      return {
        unlockStatus,
        quests,
        dungeonProgress,
        activeDbRun: activeRun,
      };
    });
  }

  /**
   * Task 020-C-HF: Atomic PostgreSQL Dungeon unlock check + ACTIVE run reservation.
   * Executes inside a single `prisma.$transaction` with `FOR UPDATE` row lock on `characters`
   * AND is backed by PostgreSQL partial unique index `dungeon_completions_character_id_active_unique`
   * (`WHERE state = 'ACTIVE'`), guaranteeing at most ONE ACTIVE run per character across
   * concurrent API + multi-room Realtime requests.
   */
  public async reserveAndStartAuthoritativeDungeonRun(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly dungeonId: string;
      readonly instanceId: string;
    },
  ): Promise<ReserveDungeonRunOutcome> {
    assertRealtimeTrustedContext(ctx);
    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) {
          return {
            ok: false as const,
            code: "CHARACTER_NOT_FOUND" as const,
            message: "Không tìm thấy dữ liệu nhân vật trên máy chủ.",
          };
        }
        await this.ensureCatalogQuestsInTx(input.characterId, tx);

        const [questRows, progRows, existingActive] = await Promise.all([
          tx.characterQuest.findMany({
            where: { characterId: input.characterId },
            include: { objectives: true },
          }),
          tx.dungeonProgress.findMany({
            where: { characterId: input.characterId },
          }),
          tx.dungeonCompletion.findFirst({
            where: { characterId: input.characterId, state: DungeonRunState.ACTIVE },
            orderBy: { startedAt: "desc" },
            select: { instanceId: true, dungeonId: true, wavesCleared: true },
          }),
        ]);

        const quests = mapQuestRowsToDTO(questRows);
        const dungeonProgress: PersistedDungeonProgressDTO[] = progRows.map((dp) => ({
          dungeonId: dp.dungeonId,
          completionCount: dp.completionCount,
          bestTimeSeconds: dp.bestTimeSeconds,
          lastCompletedAt: dp.lastCompletedAt ? dp.lastCompletedAt.toISOString() : null,
        }));
        const unlockStatus = evaluateDungeonUnlockStatus(input.dungeonId, quests);

        if (unlockStatus.reasonCode === "DUNGEON_NOT_FOUND") {
          return {
            ok: false as const,
            code: "DUNGEON_NOT_FOUND" as const,
            message: unlockStatus.message,
            unlockStatus,
          };
        }
        if (!unlockStatus.unlocked) {
          return {
            ok: false as const,
            code: "DUNGEON_LOCKED" as const,
            message: unlockStatus.message,
            unlockStatus,
          };
        }
        if (existingActive) {
          return {
            ok: false as const,
            code: "DUNGEON_ALREADY_ACTIVE" as const,
            message:
              "Bạn đang ở trong một phiên Dungeon chưa kết thúc. Không thể vào Dungeon hai lần cùng một lượt.",
            unlockStatus,
            existingActiveInstanceId: existingActive.instanceId,
          };
        }

        const progress = await tx.dungeonProgress.upsert({
          where: {
            characterId_dungeonId: {
              characterId: input.characterId,
              dungeonId: input.dungeonId,
            },
          },
          update: {},
          create: {
            characterId: input.characterId,
            dungeonId: input.dungeonId,
            completionCount: 0,
          },
        });

        await tx.dungeonCompletion.create({
          data: {
            dungeonProgressId: progress.id,
            characterId: input.characterId,
            instanceId: input.instanceId,
            dungeonId: input.dungeonId,
            state: DungeonRunState.ACTIVE,
            wavesCleared: 0,
            bossDefeated: false,
          },
        });

        return {
          ok: true as const,
          instanceId: input.instanceId,
          dungeonId: input.dungeonId,
          unlockStatus,
          quests,
          dungeonProgress,
        };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return {
          ok: false as const,
          code: "DUNGEON_ALREADY_ACTIVE" as const,
          message:
            "Bạn đang ở trong một phiên Dungeon chưa kết thúc. Không thể vào Dungeon hai lần cùng một lượt.",
        };
      }
      throw err;
    }
  }

  /**
   * Task 020-C-HF: Cleanly removes an unstarted 0-wave reserved DungeonCompletion row if
   * post-await session/Party validation aborts before entering the simulation instance.
   * Guarantees zero orphan ACTIVE rows in PostgreSQL.
   */
  /**
   * Task 020-C-HF2: Atomically creates a persistent PartyDungeonSession + PartyDungeonParticipants
   * + Leader's ACTIVE DungeonCompletion inside a SINGLE PostgreSQL transaction with FOR UPDATE
   * locking and DB-level unique constraints (zero duplicate sessions or active runs).
   */
  public async reserveAndStartPartyDungeonSession(
    ctx: RealtimeTrustedContext,
    input: {
      readonly partyId: string;
      readonly dungeonId: string;
      readonly leaderCharacterId: string;
      readonly simulationInstanceId: string;
      readonly leaderDbInstanceId: string;
      readonly roomInstanceKey: string;
      readonly memberCharacterIds: readonly string[];
    },
  ): Promise<ReserveDungeonRunOutcome> {
    assertRealtimeTrustedContext(ctx);
    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.leaderCharacterId, tx);
        if (!locked) {
          return {
            ok: false as const,
            code: "CHARACTER_NOT_FOUND" as const,
            message: "Không tìm thấy dữ liệu Trưởng nhóm trên máy chủ.",
          };
        }
        await this.ensureCatalogQuestsInTx(input.leaderCharacterId, tx);

        const [questRows, progRows, existingActiveRun, existingActiveSession] = await Promise.all([
          tx.characterQuest.findMany({
            where: { characterId: input.leaderCharacterId },
            include: { objectives: true },
          }),
          tx.dungeonProgress.findMany({
            where: { characterId: input.leaderCharacterId },
          }),
          tx.dungeonCompletion.findFirst({
            where: { characterId: input.leaderCharacterId, state: DungeonRunState.ACTIVE },
            orderBy: { startedAt: "desc" },
            select: { instanceId: true },
          }),
          tx.partyDungeonSession.findFirst({
            where: { partyId: input.partyId, state: DungeonRunState.ACTIVE },
            select: { id: true, simulationInstanceId: true },
          }),
        ]);

        const quests = mapQuestRowsToDTO(questRows);
        const dungeonProgress: PersistedDungeonProgressDTO[] = progRows.map((dp) => ({
          dungeonId: dp.dungeonId,
          completionCount: dp.completionCount,
          bestTimeSeconds: dp.bestTimeSeconds,
          lastCompletedAt: dp.lastCompletedAt ? dp.lastCompletedAt.toISOString() : null,
        }));
        const unlockStatus = evaluateDungeonUnlockStatus(input.dungeonId, quests);

        if (unlockStatus.reasonCode === "DUNGEON_NOT_FOUND") {
          return {
            ok: false as const,
            code: "DUNGEON_NOT_FOUND" as const,
            message: unlockStatus.message,
            unlockStatus,
          };
        }
        if (!unlockStatus.unlocked) {
          return {
            ok: false as const,
            code: "DUNGEON_LOCKED" as const,
            message: unlockStatus.message,
            unlockStatus,
          };
        }
        if (existingActiveRun) {
          return {
            ok: false as const,
            code: "DUNGEON_ALREADY_ACTIVE" as const,
            message:
              "Bạn đang ở trong một phiên Dungeon chưa kết thúc. Không thể mở Party Dungeon mới.",
            unlockStatus,
            existingActiveInstanceId: existingActiveRun.instanceId,
          };
        }
        if (existingActiveSession) {
          return {
            ok: false as const,
            code: "PARTY_DUNGEON_ALREADY_ACTIVE" as const,
            message: "Party hiện đã có một phiên Dungeon ACTIVE trong cơ sở dữ liệu.",
            unlockStatus,
            existingActiveInstanceId: existingActiveSession.simulationInstanceId,
          };
        }

        const progress = await tx.dungeonProgress.upsert({
          where: {
            characterId_dungeonId: {
              characterId: input.leaderCharacterId,
              dungeonId: input.dungeonId,
            },
          },
          update: {},
          create: {
            characterId: input.leaderCharacterId,
            dungeonId: input.dungeonId,
            completionCount: 0,
          },
        });

        const leaderRun = await tx.dungeonCompletion.create({
          data: {
            dungeonProgressId: progress.id,
            characterId: input.leaderCharacterId,
            instanceId: input.leaderDbInstanceId,
            dungeonId: input.dungeonId,
            state: DungeonRunState.ACTIVE,
            wavesCleared: 0,
            bossDefeated: false,
          },
        });

        const uniqueMembers = Array.from(
          new Set([input.leaderCharacterId, ...input.memberCharacterIds.filter(Boolean)]),
        );
        const now = new Date();
        const session = await tx.partyDungeonSession.create({
          data: {
            partyId: input.partyId,
            dungeonId: input.dungeonId,
            leaderCharacterId: input.leaderCharacterId,
            simulationInstanceId: input.simulationInstanceId,
            roomInstanceKey: input.roomInstanceKey,
            state: DungeonRunState.ACTIVE,
            wavesCleared: 0,
            bossDefeated: false,
            joinLocked: false,
            startedAt: now,
            participants: {
              create: uniqueMembers.map((charId) => {
                const isLeader = charId === input.leaderCharacterId;
                return {
                  characterId: charId,
                  dungeonCompletionId: isLeader ? leaderRun.id : null,
                  dbInstanceId: isLeader ? input.leaderDbInstanceId : null,
                  status: isLeader
                    ? PartyDungeonParticipantStatus.JOINED
                    : PartyDungeonParticipantStatus.ALLOWED,
                  isLeader,
                  joinedAt: isLeader ? now : null,
                };
              }),
            },
          },
        });

        return {
          ok: true as const,
          instanceId: input.leaderDbInstanceId,
          dungeonId: input.dungeonId,
          sessionId: session.id,
          unlockStatus,
          quests,
          dungeonProgress,
        };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return {
          ok: false as const,
          code: "DUNGEON_ALREADY_ACTIVE" as const,
          message:
            "Không thể khởi tạo Party Dungeon trùng lặp khi đã có phiên ACTIVE trong PostgreSQL.",
        };
      }
      throw err;
    }
  }

  /**
   * Task 020-C-HF2: Atomically rolls back an unstarted 0-wave PartyDungeonSession + leader
   * DungeonCompletion if post-await Party/Leader verification aborts before simulation creation.
   */
  public async rollbackReservedPartyDungeonSession(
    ctx: RealtimeTrustedContext,
    input: {
      readonly leaderCharacterId: string;
      readonly simulationInstanceId: string;
      readonly leaderDbInstanceId: string;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    const delayMs = Math.max(0, Number(process.env.IRO_TEST_DELAY_CHECKPOINT_MS ?? 0) || 0);
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.leaderCharacterId, tx);
      if (!locked) return;
      await tx.partyDungeonSession.deleteMany({
        where: {
          simulationInstanceId: input.simulationInstanceId,
          leaderCharacterId: input.leaderCharacterId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: 0,
          bossDefeated: false,
        },
      });
      await tx.dungeonCompletion.deleteMany({
        where: {
          characterId: input.leaderCharacterId,
          instanceId: input.leaderDbInstanceId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: 0,
          bossDefeated: false,
        },
      });
    });
  }

  /**
   * Task 020-C-HF2: Atomically validates member's unlock + ALLOWED session membership + creates
   * member's linked ACTIVE DungeonCompletion and transitions participant ALLOWED -> JOINED.
   */
  public async reserveAndJoinPartyDungeonSession(
    ctx: RealtimeTrustedContext,
    input: {
      readonly simulationInstanceId: string;
      readonly characterId: string;
      readonly dungeonId: string;
      readonly memberDbInstanceId: string;
    },
  ): Promise<ReserveDungeonRunOutcome> {
    assertRealtimeTrustedContext(ctx);
    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) {
          return {
            ok: false as const,
            code: "CHARACTER_NOT_FOUND" as const,
            message: "Không tìm thấy dữ liệu nhân vật trên máy chủ.",
          };
        }
        await this.ensureCatalogQuestsInTx(input.characterId, tx);

        const session = await tx.partyDungeonSession.findUnique({
          where: { simulationInstanceId: input.simulationInstanceId },
          include: {
            participants: {
              where: { characterId: input.characterId },
            },
          },
        });
        if (!session || session.state !== DungeonRunState.ACTIVE) {
          return {
            ok: false as const,
            code: "DUNGEON_INSTANCE_NOT_FOUND" as const,
            message: "Phiên Party Dungeon không tồn tại hoặc đã kết thúc.",
          };
        }
        if (session.joinLocked) {
          return {
            ok: false as const,
            code: "DUNGEON_LATE_JOIN_FORBIDDEN" as const,
            message: "Party Dungeon đã khóa vào muộn.",
          };
        }
        const participant = session.participants[0];
        if (!participant || participant.status !== PartyDungeonParticipantStatus.ALLOWED) {
          return {
            ok: false as const,
            code: "DUNGEON_NOT_ALLOWED_MEMBER" as const,
            message: "Bạn không còn nằm trong danh sách thành viên được phép vào Party Dungeon này.",
          };
        }

        const [questRows, progRows, existingActive] = await Promise.all([
          tx.characterQuest.findMany({
            where: { characterId: input.characterId },
            include: { objectives: true },
          }),
          tx.dungeonProgress.findMany({
            where: { characterId: input.characterId },
          }),
          tx.dungeonCompletion.findFirst({
            where: { characterId: input.characterId, state: DungeonRunState.ACTIVE },
            orderBy: { startedAt: "desc" },
            select: { instanceId: true },
          }),
        ]);

        const quests = mapQuestRowsToDTO(questRows);
        const dungeonProgress: PersistedDungeonProgressDTO[] = progRows.map((dp) => ({
          dungeonId: dp.dungeonId,
          completionCount: dp.completionCount,
          bestTimeSeconds: dp.bestTimeSeconds,
          lastCompletedAt: dp.lastCompletedAt ? dp.lastCompletedAt.toISOString() : null,
        }));
        const unlockStatus = evaluateDungeonUnlockStatus(session.dungeonId, quests);

        if (!unlockStatus.unlocked) {
          return {
            ok: false as const,
            code: "DUNGEON_LOCKED" as const,
            message: unlockStatus.message,
            unlockStatus,
          };
        }
        if (existingActive) {
          return {
            ok: false as const,
            code: "DUNGEON_ALREADY_ACTIVE" as const,
            message: "Bạn đang có một phiên Dungeon ACTIVE khác chưa kết thúc.",
            unlockStatus,
            existingActiveInstanceId: existingActive.instanceId,
          };
        }

        const progress = await tx.dungeonProgress.upsert({
          where: {
            characterId_dungeonId: {
              characterId: input.characterId,
              dungeonId: session.dungeonId,
            },
          },
          update: {},
          create: {
            characterId: input.characterId,
            dungeonId: session.dungeonId,
            completionCount: 0,
          },
        });

        const memberRun = await tx.dungeonCompletion.create({
          data: {
            dungeonProgressId: progress.id,
            characterId: input.characterId,
            instanceId: input.memberDbInstanceId,
            dungeonId: session.dungeonId,
            state: DungeonRunState.ACTIVE,
            wavesCleared: session.wavesCleared,
            bossDefeated: session.bossDefeated,
          },
        });

        await tx.partyDungeonParticipant.update({
          where: { id: participant.id },
          data: {
            status: PartyDungeonParticipantStatus.JOINED,
            dungeonCompletionId: memberRun.id,
            dbInstanceId: input.memberDbInstanceId,
            joinedAt: new Date(),
          },
        });

        return {
          ok: true as const,
          instanceId: input.memberDbInstanceId,
          dungeonId: session.dungeonId,
          sessionId: session.id,
          unlockStatus,
          quests,
          dungeonProgress,
        };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return {
          ok: false as const,
          code: "DUNGEON_ALREADY_ACTIVE" as const,
          message: "Bạn đang có một phiên Dungeon ACTIVE khác chưa kết thúc.",
        };
      }
      throw err;
    }
  }

  /**
   * Task 020-C-HF2: Rolls back a member's reserved Party Dungeon join cleanly if post-await
   * Party/Kick/LateJoin validation fails before entering the simulation instance.
   */
  public async rollbackReservedPartyDungeonJoin(
    ctx: RealtimeTrustedContext,
    input: {
      readonly simulationInstanceId: string;
      readonly characterId: string;
      readonly memberDbInstanceId: string;
      readonly revokeAccess: boolean;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    const delayMs = Math.max(0, Number(process.env.IRO_TEST_DELAY_CHECKPOINT_MS ?? 0) || 0);
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      const session = await tx.partyDungeonSession.findUnique({
        where: { simulationInstanceId: input.simulationInstanceId },
        select: { id: true },
      });
      if (session) {
        await tx.partyDungeonParticipant.updateMany({
          where: {
            sessionId: session.id,
            characterId: input.characterId,
            dbInstanceId: input.memberDbInstanceId,
          },
          data: {
            status: input.revokeAccess
              ? PartyDungeonParticipantStatus.EXITED
              : PartyDungeonParticipantStatus.ALLOWED,
            dungeonCompletionId: null,
            dbInstanceId: null,
            joinedAt: null,
            exitedAt: input.revokeAccess ? new Date() : null,
          },
        });
      }
      await tx.dungeonCompletion.deleteMany({
        where: {
          characterId: input.characterId,
          instanceId: input.memberDbInstanceId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: 0,
          bossDefeated: false,
        },
      });
    });
  }

  /**
   * Task 020-C-HF2: Revokes a kicked/departed member's PartyDungeonParticipant access in PostgreSQL
   * so they cannot join or recover into the Party Dungeon after a server restart.
   */
  public async markPartyDungeonMemberRevoked(
    ctx: RealtimeTrustedContext,
    input: { readonly partyId: string; readonly characterId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    const delayMs = Math.max(0, Number(process.env.IRO_TEST_DELAY_CHECKPOINT_MS ?? 0) || 0);
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    await prisma.$transaction(async (tx) => {
      const session = await tx.partyDungeonSession.findFirst({
        where: { partyId: input.partyId, state: DungeonRunState.ACTIVE },
        select: { id: true },
      });
      if (!session) return;
      await tx.partyDungeonParticipant.updateMany({
        where: {
          sessionId: session.id,
          characterId: input.characterId,
          status: PartyDungeonParticipantStatus.ALLOWED,
        },
        data: {
          status: PartyDungeonParticipantStatus.EXITED,
          exitedAt: new Date(),
        },
      });
    });
  }

  /**
   * Task 020-C-HF2: Persists joinLocked=true when combat starts in a Party Dungeon so late-join
   * stays locked across server restarts.
   */
  public async persistPartyDungeonJoinLocked(
    ctx: RealtimeTrustedContext,
    input: { readonly simulationInstanceId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;
    await prisma.partyDungeonSession.updateMany({
      where: {
        simulationInstanceId: input.simulationInstanceId,
        state: DungeonRunState.ACTIVE,
        joinLocked: false,
      },
      data: { joinLocked: true },
    });
    this.markProcessed(ctx.eventId);
  }

  /**
   * Task 020-C-HF2: Atomically persists bossDefeated=true & wavesCleared=3 onto PostgreSQL
   * (party_dungeon_sessions + every JOINED participant's ACTIVE dungeon_completions) BEFORE
   * DUNGEON_COMPLETED runs, guaranteeing Boss defeat survives a crash mid-completion!
   */
  public async persistDungeonBossDefeated(
    ctx: RealtimeTrustedContext,
    input: {
      readonly simulationInstanceId: string;
      readonly dungeonId: string;
      readonly isPartyRun: boolean;
      readonly participants: readonly {
        readonly characterId: string;
        readonly dbInstanceId: string;
      }[];
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      if (input.isPartyRun) {
        await tx.partyDungeonSession.updateMany({
          where: {
            simulationInstanceId: input.simulationInstanceId,
            state: DungeonRunState.ACTIVE,
          },
          data: {
            wavesCleared: 3,
            bossDefeated: true,
            joinLocked: true,
          },
        });
      }
      for (const p of input.participants) {
        await tx.dungeonCompletion.updateMany({
          where: {
            instanceId: p.dbInstanceId,
            characterId: p.characterId,
            state: DungeonRunState.ACTIVE,
          },
          data: {
            wavesCleared: 3,
            bossDefeated: true,
          },
        });
      }
    });

    this.markProcessed(ctx.eventId);
  }

  public async rollbackReservedDungeonRun(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly instanceId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    const delayMs = Math.max(0, Number(process.env.IRO_TEST_DELAY_CHECKPOINT_MS ?? 0) || 0);
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await tx.dungeonCompletion.deleteMany({
        where: {
          characterId: input.characterId,
          instanceId: input.instanceId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: 0,
          bossDefeated: false,
        },
      });
    });
  }

  public async failUnauthorizedActiveDungeonRun(
    characterId: string,
    instanceId: string,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(characterId, tx);
      if (!locked) return;
      await tx.dungeonCompletion.updateMany({
        where: {
          characterId,
          instanceId,
          state: DungeonRunState.ACTIVE,
        },
        data: {
          state: DungeonRunState.FAILED,
          completedAt: new Date(),
        },
      });
    });
  }

  public async persistEnemyKill(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly enemyPreset: string;
      readonly expReward: number;
      readonly isBoss?: boolean;
    },
  ): Promise<QuestTxUpdateResult | null> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return null;

    const questUpdate = await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const prog = await tx.characterProgression.findUnique({
        where: { characterId: input.characterId },
      });
      if (!prog) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Thiếu bảng progression.");
      }

      const next = applySimExpGain(prog.level, prog.exp, prog.attributePoints, input.expReward);
      await tx.characterProgression.update({
        where: { characterId: input.characterId },
        data: {
          level: next.level,
          exp: next.exp,
          attributePoints: next.attributePoints,
          totalKills: { increment: 1 },
          unlockedSkillIds: next.unlockedSkillIds,
        },
      });

      const questEvents: QuestEventInTx[] = [
        { type: "KILL_ENEMY", targetId: input.enemyPreset, count: 1 },
      ];
      if (input.isBoss || input.enemyPreset === "ancient_ruin_guardian_boss") {
        questEvents.push({ type: "DEFEAT_BOSS", targetId: input.enemyPreset, count: 1 });
      }
      const update = await this.applyQuestEventsInTx(input.characterId, questEvents, tx);

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });

      return update;
    });

    this.markProcessed(ctx.eventId);
    return questUpdate;
  }

  public async persistLootClaim(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly itemId: string;
      readonly quantity: number;
      readonly dropId: string;
    },
  ): Promise<QuestTxUpdateResult | null> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return null;

    const spec = SIM_ITEM_STACK_RULES[input.itemId];
    if (!spec || !Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new PermanentPersistenceError("INVALID_LOOT_ITEM", `Item không hợp lệ: ${input.itemId}`);
    }

    const questUpdate = await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const inventory = await tx.inventory.findUnique({
        where: { characterId: input.characterId },
        include: { items: { orderBy: { slotIndex: "asc" } } },
      });
      if (!inventory) {
        throw new PermanentPersistenceError("INVENTORY_NOT_FOUND", "Không tìm thấy túi đồ.");
      }

      const plan = planMultiItemInventoryPlacement(
        inventory.capacity,
        inventory.items.map((r) => ({
          id: r.id,
          slotIndex: r.slotIndex,
          itemId: r.itemId,
          quantity: r.quantity,
        })),
        [{ itemId: input.itemId, quantity: input.quantity }],
      );
      if (!plan.ok) {
        throw new PermanentPersistenceError("INVENTORY_FULL", "Túi đồ đã đầy khi lưu loot.");
      }

      for (const upd of plan.updates) {
        await tx.inventoryItem.update({
          where: { id: upd.rowId },
          data: { quantity: upd.nextQuantity },
        });
      }
      for (const crt of plan.creates) {
        await tx.inventoryItem.create({
          data: {
            inventoryId: inventory.id,
            slotIndex: crt.slotIndex,
            itemId: crt.itemId,
            quantity: crt.quantity,
            metadata: { source: "COLYSEUS_SERVER_LOOT", dropId: input.dropId },
          },
        });
      }

      const update = await this.applyQuestEventsInTx(
        input.characterId,
        [{ type: "COLLECT_ITEM", targetId: input.itemId, count: input.quantity }],
        tx,
      );

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });

      return update;
    });

    this.markProcessed(ctx.eventId);
    return questUpdate;
  }

  public async persistNpcInteract(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly npcId: string },
  ): Promise<QuestTxUpdateResult | null> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return null;

    const canonicalNpcId = resolveCanonicalNpcId(input.npcId) ?? input.npcId;

    const questUpdate = await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return null;
      return this.applyQuestEventsInTx(
        input.characterId,
        [{ type: "TALK_TO_NPC", targetId: canonicalNpcId, count: 1 }],
        tx,
      );
    });

    this.markProcessed(ctx.eventId);
    return questUpdate;
  }

  public async persistDungeonStart(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly instanceId: string; readonly dungeonId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    try {
      await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) return;

        // Idempotent no-op when already reserved by reserveAndStartAuthoritativeDungeonRun()
        const existing = await tx.dungeonCompletion.findUnique({
          where: { instanceId: input.instanceId },
        });
        if (existing) return;

        // Never silently overwrite another ACTIVE dungeon run!
        const existingActive = await tx.dungeonCompletion.findFirst({
          where: { characterId: input.characterId, state: DungeonRunState.ACTIVE },
        });
        if (existingActive) {
          throw new PermanentPersistenceError(
            "DUNGEON_ALREADY_ACTIVE",
            `Nhân vật đã có phiên Dungeon ACTIVE (${existingActive.instanceId}).`,
          );
        }

        const progress = await tx.dungeonProgress.upsert({
          where: {
            characterId_dungeonId: {
              characterId: input.characterId,
              dungeonId: input.dungeonId,
            },
          },
          update: {},
          create: {
            characterId: input.characterId,
            dungeonId: input.dungeonId,
            completionCount: 0,
          },
        });

        await tx.dungeonCompletion.create({
          data: {
            dungeonProgressId: progress.id,
            characterId: input.characterId,
            instanceId: input.instanceId,
            dungeonId: input.dungeonId,
            state: DungeonRunState.ACTIVE,
            wavesCleared: 0,
            bossDefeated: false,
          },
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new PermanentPersistenceError(
          "DUNGEON_ALREADY_ACTIVE",
          "PostgreSQL unique constraint chặn tạo hai phiên Dungeon ACTIVE cùng lúc.",
        );
      }
      throw err;
    }

    this.markProcessed(ctx.eventId);
  }

  public async persistDungeonWaveCleared(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly instanceId: string; readonly waveNumber: number },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await tx.dungeonCompletion.updateMany({
        where: {
          instanceId: input.instanceId,
          characterId: input.characterId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: { lt: input.waveNumber },
        },
        data: { wavesCleared: input.waveNumber },
      });

      // Keep persistent PartyDungeonSession in sync with wave milestones
      const colonIdx = input.instanceId.indexOf(":");
      if (colonIdx > 0) {
        const simInstId = input.instanceId.slice(0, colonIdx);
        await tx.partyDungeonSession.updateMany({
          where: {
            simulationInstanceId: simInstId,
            state: DungeonRunState.ACTIVE,
            wavesCleared: { lt: input.waveNumber },
          },
          data: {
            wavesCleared: input.waveNumber,
            joinLocked: true,
          },
        });
      }
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistDungeonCompleted(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly instanceId: string;
      readonly simulationInstanceId?: string;
      readonly dungeonId: string;
      readonly completionTimeSeconds: number;
    },
  ): Promise<QuestTxUpdateResult | null> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return null;

    const questUpdate = await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return null;

      const run = await tx.dungeonCompletion.findUnique({
        where: { instanceId: input.instanceId },
      });
      if (!run || run.characterId !== input.characterId) return null;

      const now = new Date();
      const guard = await tx.dungeonCompletion.updateMany({
        where: {
          id: run.id,
          characterId: input.characterId,
          state: DungeonRunState.ACTIVE,
        },
        data: {
          state: DungeonRunState.COMPLETED,
          wavesCleared: Math.max(run.wavesCleared, 3),
          bossDefeated: true,
          completionTimeSeconds: input.completionTimeSeconds,
          completedAt: now,
        },
      });
      if (guard.count === 0) return null;

      const prog = await tx.dungeonProgress.findUnique({ where: { id: run.dungeonProgressId } });
      const nextBest =
        prog?.bestTimeSeconds != null
          ? Math.min(prog.bestTimeSeconds, input.completionTimeSeconds)
          : input.completionTimeSeconds;

      await tx.dungeonProgress.update({
        where: { id: run.dungeonProgressId },
        data: {
          completionCount: { increment: 1 },
          bestTimeSeconds: nextBest,
          lastCompletedAt: now,
        },
      });

      // Update linked PartyDungeonParticipant & PartyDungeonSession consistently (serialized via FOR UPDATE!)
      const colonIdx = input.instanceId.indexOf(":");
      const simInstId = input.simulationInstanceId ?? (colonIdx > 0 ? input.instanceId.slice(0, colonIdx) : null);
      if (simInstId && colonIdx > 0) {
        const lockedSessions = await tx.$queryRaw<Array<{ id: string; state: DungeonRunState }>>`
          SELECT id, state FROM party_dungeon_sessions
          WHERE simulation_instance_id = ${simInstId}
          FOR UPDATE
        `;
        const session = lockedSessions[0];
        if (session) {
          await tx.partyDungeonParticipant.updateMany({
            where: {
              sessionId: session.id,
              characterId: input.characterId,
              dbInstanceId: input.instanceId,
            },
            data: { status: PartyDungeonParticipantStatus.COMPLETED },
          });
          // Mark any remaining unjoined ALLOWED slots as EXITED and close session COMPLETED
          // once no JOINED participants still have an ACTIVE completion row!
          const remainingJoined = await tx.partyDungeonParticipant.count({
            where: {
              sessionId: session.id,
              status: PartyDungeonParticipantStatus.JOINED,
            },
          });
          if (remainingJoined === 0 && session.state === DungeonRunState.ACTIVE) {
            await tx.partyDungeonParticipant.updateMany({
              where: {
                sessionId: session.id,
                status: PartyDungeonParticipantStatus.ALLOWED,
              },
              data: {
                status: PartyDungeonParticipantStatus.EXITED,
                exitedAt: now,
              },
            });
            await tx.partyDungeonSession.updateMany({
              where: { id: session.id, state: DungeonRunState.ACTIVE },
              data: {
                state: DungeonRunState.COMPLETED,
                wavesCleared: 3,
                bossDefeated: true,
                joinLocked: true,
                completedAt: now,
              },
            });
          }
        }
      }

      // Advance CLEAR_DUNGEON and DEFEAT_BOSS inside the SAME atomic transaction (only on first
      // ACTIVE -> COMPLETED transition; DEFEAT_BOSS is skipped automatically if already completed!)
      return this.applyQuestEventsInTx(
        input.characterId,
        [
          { type: "CLEAR_DUNGEON", targetId: input.dungeonId, count: 1 },
          { type: "DEFEAT_BOSS", targetId: "ancient_ruin_guardian_boss", count: 1 },
        ],
        tx,
      );
    });

    this.markProcessed(ctx.eventId);
    return questUpdate;
  }

  public async persistDungeonExited(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly instanceId: string;
      readonly simulationInstanceId?: string;
      readonly instanceClosed?: boolean;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      const now = new Date();
      await tx.dungeonCompletion.updateMany({
        where: {
          instanceId: input.instanceId,
          characterId: input.characterId,
          state: DungeonRunState.ACTIVE,
        },
        data: {
          state: DungeonRunState.FAILED,
          completedAt: now,
        },
      });

      const colonIdx = input.instanceId.indexOf(":");
      const simInstId = input.simulationInstanceId ?? (colonIdx > 0 ? input.instanceId.slice(0, colonIdx) : null);
      if (simInstId && colonIdx > 0) {
        const lockedSessions = await tx.$queryRaw<Array<{ id: string; state: DungeonRunState }>>`
          SELECT id, state FROM party_dungeon_sessions
          WHERE simulation_instance_id = ${simInstId}
          FOR UPDATE
        `;
        const session = lockedSessions[0];
        if (session) {
          await tx.partyDungeonParticipant.updateMany({
            where: {
              sessionId: session.id,
              characterId: input.characterId,
              dbInstanceId: input.instanceId,
              status: PartyDungeonParticipantStatus.JOINED,
            },
            data: {
              status: PartyDungeonParticipantStatus.EXITED,
              exitedAt: now,
            },
          });

          const remainingJoined = await tx.partyDungeonParticipant.count({
            where: {
              sessionId: session.id,
              status: PartyDungeonParticipantStatus.JOINED,
            },
          });
          if ((input.instanceClosed || remainingJoined === 0) && session.state === DungeonRunState.ACTIVE) {
            await tx.partyDungeonParticipant.updateMany({
              where: {
                sessionId: session.id,
                status: { in: [PartyDungeonParticipantStatus.ALLOWED, PartyDungeonParticipantStatus.JOINED] },
              },
              data: {
                status: PartyDungeonParticipantStatus.FAILED,
                exitedAt: now,
              },
            });
            await tx.partyDungeonSession.updateMany({
              where: { id: session.id, state: DungeonRunState.ACTIVE },
              data: {
                state: DungeonRunState.FAILED,
                completedAt: now,
                failureReason: "ALL_PARTICIPANTS_EXITED",
              },
            });
          }
        }
      }
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistCheckpoint(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly mapId: string;
      readonly zoneId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly rotY: number;
      readonly currentHp: number;
      readonly currentMp: number;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    const delayMs = Math.max(0, Number(process.env.IRO_TEST_DELAY_CHECKPOINT_MS ?? 0) || 0);
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await tx.character.update({
        where: { id: input.characterId },
        data: {
          mapId: input.mapId,
          zoneId: input.zoneId,
          posX: input.x,
          posY: input.y,
          posZ: input.z,
          rotationY: input.rotY,
          version: { increment: 1 },
        },
      });
      await tx.characterStats.update({
        where: { characterId: input.characterId },
        data: {
          currentHp: Math.max(0, Math.round(input.currentHp)),
          currentMp: Math.max(0, Math.round(input.currentMp)),
        },
      });
    });
  }

  /**
   * Reused Quest-to-Gameplay integration hook inside any authoritative PostgreSQL transaction.
   * Supports all 8 objective types via `doesQuestEventMatchObjective()` from `@infinite-realm/shared`.
   * Returns a QuestTxUpdateResult ONLY if at least one objective or quest state changed.
   */
  private async applyQuestEventInTx(
    characterId: string,
    event: QuestEventInTx,
    tx: Prisma.TransactionClient,
  ): Promise<QuestTxUpdateResult | null> {
    return this.applyQuestEventsInTx(characterId, [event], tx);
  }

  private async applyQuestEventsInTx(
    characterId: string,
    events: readonly QuestEventInTx[],
    tx: Prisma.TransactionClient,
  ): Promise<QuestTxUpdateResult | null> {
    if (events.length === 0) return null;

    await this.ensureCatalogQuestsInTx(characterId, tx);

    const activeQuests = await tx.characterQuest.findMany({
      where: { characterId, state: QuestState.ACTIVE },
      include: { objectives: true },
    });
    if (activeQuests.length === 0) return null;

    const updatedQuestIds = new Set<string>();
    const completedQuestIds = new Set<string>();

    for (const row of activeQuests) {
      const spec = SIM_QUEST_SPECS.find((q) => q.id === row.questId);
      if (!spec) continue;

      let touched = false;
      const countMap = new Map(row.objectives.map((o) => [o.id, o.currentCount]));
      const doneMap = new Map(row.objectives.map((o) => [o.id, o.completed]));

      for (const event of events) {
        if (event.count <= 0) continue;
        for (const objSpec of spec.objectives) {
          if (
            !doesQuestEventMatchObjective(objSpec, {
              type: event.type,
              targetId: event.targetId,
              secondaryTargetId: event.secondaryTargetId,
            })
          ) {
            continue;
          }
          const objRow = row.objectives.find((o) => o.objectiveId === objSpec.id);
          if (!objRow || doneMap.get(objRow.id) === true) continue;

          const curCount = countMap.get(objRow.id) ?? objRow.currentCount;
          const nextCount = Math.min(objRow.requiredCount, curCount + event.count);
          const nextDone = nextCount >= objRow.requiredCount;
          if (nextCount !== curCount || nextDone !== doneMap.get(objRow.id)) {
            await tx.characterQuestObjective.update({
              where: { id: objRow.id },
              data: { currentCount: nextCount, completed: nextDone },
            });
            countMap.set(objRow.id, nextCount);
            doneMap.set(objRow.id, nextDone);
            touched = true;
          }
        }
      }

      if (touched) {
        updatedQuestIds.add(row.questId);
        if (row.objectives.every((o) => doneMap.get(o.id) === true)) {
          await tx.characterQuest.update({
            where: { id: row.id },
            data: { state: QuestState.COMPLETED, completedAt: new Date() },
          });
          completedQuestIds.add(row.questId);
        }
      }
    }

    if (completedQuestIds.size > 0) {
      const all = await tx.characterQuest.findMany({
        where: { characterId },
        include: { objectives: true },
      });
      const byId = new Map(all.map((q) => [q.questId, q]));
      for (const spec of SIM_QUEST_SPECS) {
        if (spec.prerequisiteQuestIds.length === 0) continue;
        const target = byId.get(spec.id);
        if (!target || target.state !== QuestState.LOCKED) continue;
        const ok = spec.prerequisiteQuestIds.every((pid) => {
          const p = byId.get(pid);
          return p && (p.state === QuestState.COMPLETED || p.state === QuestState.CLAIMED);
        });
        if (ok) {
          await tx.characterQuest.update({
            where: { id: target.id },
            data: { state: QuestState.AVAILABLE },
          });
          updatedQuestIds.add(target.questId);
          for (const objSpec of spec.objectives) {
            if (objSpec.type !== "COMPLETE_QUEST") continue;
            const objRow = target.objectives.find((o) => o.objectiveId === objSpec.id);
            if (objRow && !objRow.completed) {
              await tx.characterQuestObjective.update({
                where: { id: objRow.id },
                data: { currentCount: objRow.requiredCount, completed: true },
              });
            }
          }
        }
      }
    }

    if (updatedQuestIds.size === 0) return null;

    const refreshed = await tx.characterQuest.findMany({
      where: { characterId },
      include: { objectives: true },
    });
    return {
      updatedQuestIds: [...updatedQuestIds],
      completedQuestIds: [...completedQuestIds],
      quests: mapQuestRowsToDTO(refreshed),
    };
  }

  /**
   * Task 019-I / 019-I-HF / 020-B: Strictly atomic PostgreSQL persistence for World Interaction,
   * Gathering, Exploration Discovery & Treasure Chest rewards + Quest-to-Gameplay integration.
   *
   * Enforces:
   * - Character FOR UPDATE row lock
   * - Strict multi-item inventory pre-validation (throws PermanentPersistenceError("INVENTORY_FULL")
   *   BEFORE mutating Discovery, EXP, Gold, Inventory, OR Quest progress — zero silent discard,
   *   zero partial writes, zero quest progress on rollback!)
   * - One-time unique claim guard (DB check + Prisma P2002 fallback)
   * - Atomic GATHER_RESOURCE / DISCOVER_LOCATION / COLLECT_ITEM quest advancement inside same TX
   * - Event-level idempotency across PersistenceQueue retries
   */
  public async persistWorldInteractionReward(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly floorId: string;
      readonly mapId: string;
      readonly zoneId: string;
      readonly interactableId: string;
      readonly kind: string;
      readonly oneTime: boolean;
      readonly expGained: number;
      readonly goldGained: number;
      readonly items: readonly { readonly itemId: string; readonly quantity: number }[];
    },
  ): Promise<QuestTxUpdateResult | null> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return null;

    for (const drop of input.items) {
      const spec = SIM_ITEM_STACK_RULES[drop.itemId];
      if (!spec || !Number.isInteger(drop.quantity) || drop.quantity <= 0) {
        throw new PermanentPersistenceError(
          "INVALID_REWARD_ITEM",
          `Vật phẩm thưởng không hợp lệ: ${drop.itemId}`,
        );
      }
    }

    let questUpdate: QuestTxUpdateResult | null = null;
    try {
      questUpdate = await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) {
          throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
        }

        const existing = await tx.playerWorldDiscovery.findUnique({
          where: {
            characterId_interactableId: {
              characterId: input.characterId,
              interactableId: input.interactableId,
            },
          },
        });

        if (input.oneTime && existing) {
          throw new PermanentPersistenceError(
            "ALREADY_CLAIMED",
            `Đối tượng ${input.interactableId} đã được nhận thưởng trước đó.`,
          );
        }

        // Pre-validate full multi-item inventory capacity BEFORE any writes!
        let placementPlan: InventoryPlacementPlan | null = null;
        let inventoryId: string | null = null;
        if (input.items.length > 0) {
          const inventory = await tx.inventory.findUnique({
            where: { characterId: input.characterId },
            include: { items: { orderBy: { slotIndex: "asc" } } },
          });
          if (!inventory) {
            throw new PermanentPersistenceError(
              "INVENTORY_NOT_FOUND",
              "Không tìm thấy túi đồ nhân vật.",
            );
          }
          inventoryId = inventory.id;
          placementPlan = planMultiItemInventoryPlacement(
            inventory.capacity,
            inventory.items.map((r) => ({
              id: r.id,
              slotIndex: r.slotIndex,
              itemId: r.itemId,
              quantity: r.quantity,
            })),
            input.items,
          );
          if (!placementPlan.ok) {
            const overflowSpec = placementPlan.overflowItemId
              ? SIM_ITEM_STACK_RULES[placementPlan.overflowItemId]
              : undefined;
            throw new PermanentPersistenceError(
              "INVENTORY_FULL",
              `Túi đồ đã đầy (${inventory.capacity} ô) — hãy dọn trống ô trước khi nhận ${overflowSpec?.name ?? placementPlan.overflowItemId ?? "vật phẩm"}.`,
            );
          }
        }

        // 1. Write / increment discovery record
        if (existing) {
          await tx.playerWorldDiscovery.update({
            where: { id: existing.id },
            data: { count: { increment: 1 } },
          });
        } else {
          await tx.playerWorldDiscovery.create({
            data: {
              characterId: input.characterId,
              floorId: input.floorId,
              mapId: input.mapId,
              zoneId: input.zoneId,
              interactableId: input.interactableId,
              kind: input.kind,
              count: 1,
            },
          });
        }

        // 2. Write EXP progression
        if (input.expGained > 0) {
          const prog = await tx.characterProgression.findUnique({
            where: { characterId: input.characterId },
          });
          if (!prog) {
            throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Thiếu bảng progression.");
          }
          const next = applySimExpGain(prog.level, prog.exp, prog.attributePoints, input.expGained);
          await tx.characterProgression.update({
            where: { characterId: input.characterId },
            data: {
              level: next.level,
              exp: next.exp,
              attributePoints: next.attributePoints,
              unlockedSkillIds: next.unlockedSkillIds,
            },
          });
        }

        // 3. Apply pre-validated inventory mutations (guaranteed zero overflow)
        if (placementPlan && inventoryId) {
          for (const upd of placementPlan.updates) {
            await tx.inventoryItem.update({
              where: { id: upd.rowId },
              data: { quantity: upd.nextQuantity },
            });
          }
          for (const crt of placementPlan.creates) {
            await tx.inventoryItem.create({
              data: {
                inventoryId,
                slotIndex: crt.slotIndex,
                itemId: crt.itemId,
                quantity: crt.quantity,
                metadata: { source: "WORLD_INTERACTION", interactableId: input.interactableId },
              },
            });
          }
        }

        // 4. Write Gold & bump version
        await tx.character.update({
          where: { id: input.characterId },
          data: {
            ...(input.goldGained > 0 ? { gold: { increment: input.goldGained } } : {}),
            version: { increment: 1 },
          },
        });

        // 5. Task 020-B: Advance Quest objectives atomically inside the SAME transaction!
        const questEvents: QuestEventInTx[] = [];
        if (
          isResourceWorldInteractable(
            input.kind as
              | "RESOURCE_TREE"
              | "RESOURCE_ORE"
              | "RESOURCE_HERB"
              | "RESOURCE_RELIC"
              | "EXPLORATION_POINT"
              | "TREASURE_CHEST",
          )
        ) {
          questEvents.push({
            type: "GATHER_RESOURCE",
            targetId: input.interactableId,
            secondaryTargetId: input.kind,
            count: 1,
          });
        } else if (input.kind === "EXPLORATION_POINT") {
          questEvents.push({
            type: "DISCOVER_LOCATION",
            targetId: input.interactableId,
            secondaryTargetId: input.kind,
            count: 1,
          });
        }
        for (const drop of input.items) {
          questEvents.push({
            type: "COLLECT_ITEM",
            targetId: drop.itemId,
            count: drop.quantity,
          });
        }

        return this.applyQuestEventsInTx(input.characterId, questEvents, tx);
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new PermanentPersistenceError(
          "ALREADY_CLAIMED",
          `Đối tượng ${input.interactableId} đã được nhận thưởng trước đó.`,
        );
      }
      throw err;
    }

    this.markProcessed(ctx.eventId);
    return questUpdate;
  }

  // ============================================================================
  // Task 020-D-PRE — Authoritative Death/Respawn, Consumables & Attribute Allocation
  // ============================================================================

  public async persistPlayerDeath(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly diedAtMs: number;
      readonly dungeonFailed: boolean;
      readonly dbInstanceId?: string;
      readonly simulationInstanceId?: string;
      readonly instanceClosed?: boolean;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;

      const diedAtDate = new Date(input.diedAtMs);
      await tx.characterStats.update({
        where: { characterId: input.characterId },
        data: {
          currentHp: 0,
          diedAt: diedAtDate,
        },
      });

      if (input.dungeonFailed && input.dbInstanceId) {
        await tx.dungeonCompletion.updateMany({
          where: {
            instanceId: input.dbInstanceId,
            characterId: input.characterId,
            state: DungeonRunState.ACTIVE,
          },
          data: {
            state: DungeonRunState.FAILED,
            completedAt: diedAtDate,
          },
        });

        const colonIdx = input.dbInstanceId.indexOf(":");
        const simInstId =
          input.simulationInstanceId ??
          (colonIdx > 0 ? input.dbInstanceId.slice(0, colonIdx) : null);
        if (simInstId && colonIdx > 0) {
          const lockedSessions = await tx.$queryRaw<Array<{ id: string; state: DungeonRunState }>>`
            SELECT id, state FROM party_dungeon_sessions
            WHERE simulation_instance_id = ${simInstId}
            FOR UPDATE
          `;
          const session = lockedSessions[0];
          if (session) {
            await tx.partyDungeonParticipant.updateMany({
              where: {
                sessionId: session.id,
                characterId: input.characterId,
                dbInstanceId: input.dbInstanceId,
                status: PartyDungeonParticipantStatus.JOINED,
              },
              data: {
                status: PartyDungeonParticipantStatus.FAILED,
                exitedAt: diedAtDate,
              },
            });

            const remainingJoined = await tx.partyDungeonParticipant.count({
              where: {
                sessionId: session.id,
                status: PartyDungeonParticipantStatus.JOINED,
              },
            });
            if (
              (input.instanceClosed || remainingJoined === 0) &&
              session.state === DungeonRunState.ACTIVE
            ) {
              await tx.partyDungeonParticipant.updateMany({
                where: {
                  sessionId: session.id,
                  status: {
                    in: [
                      PartyDungeonParticipantStatus.ALLOWED,
                      PartyDungeonParticipantStatus.JOINED,
                    ],
                  },
                },
                data: {
                  status: PartyDungeonParticipantStatus.FAILED,
                  exitedAt: diedAtDate,
                },
              });
              await tx.partyDungeonSession.updateMany({
                where: { id: session.id, state: DungeonRunState.ACTIVE },
                data: {
                  state: DungeonRunState.FAILED,
                  completedAt: diedAtDate,
                  failureReason: "ALL_PARTICIPANTS_DEFEATED",
                },
              });
            }
          }
        }
      }

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistPlayerRespawn(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly mapId: string;
      readonly zoneId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly rotY: number;
      readonly hp: number;
      readonly mp: number;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;

      await tx.character.update({
        where: { id: input.characterId },
        data: {
          mapId: input.mapId,
          zoneId: input.zoneId,
          posX: input.x,
          posY: input.y,
          posZ: input.z,
          rotationY: input.rotY,
          version: { increment: 1 },
        },
      });
      await tx.characterStats.update({
        where: { characterId: input.characterId },
        data: {
          currentHp: Math.max(1, Math.round(input.hp)),
          currentMp: Math.max(0, Math.round(input.mp)),
          diedAt: null,
        },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  // ============================================================================
  // Task 020-D-PRE-HF1 — Authoritative Online Lease (blocks REST split-brain)
  // ============================================================================

  public async acquireOnlineLease(characterId: string, roomId: string): Promise<void> {
    const expiresAt = new Date(Date.now() + PLAYER_RECOVERY_CONFIG.ONLINE_LEASE_TTL_MS);
    await prisma.character.updateMany({
      where: { id: characterId, deletedAt: null },
      data: {
        onlineRoomId: roomId,
        onlineLeaseExpiresAt: expiresAt,
      },
    });
  }

  public async renewOnlineLeases(characterIds: readonly string[], roomId: string): Promise<void> {
    if (characterIds.length === 0) return;
    const expiresAt = new Date(Date.now() + PLAYER_RECOVERY_CONFIG.ONLINE_LEASE_TTL_MS);
    await prisma.character.updateMany({
      where: {
        id: { in: [...characterIds] },
        onlineRoomId: roomId,
        deletedAt: null,
      },
      data: { onlineLeaseExpiresAt: expiresAt },
    });
  }

  public async releaseOnlineLease(characterId: string, roomId: string): Promise<void> {
    await prisma.character.updateMany({
      where: {
        id: characterId,
        onlineRoomId: roomId,
        deletedAt: null,
      },
      data: {
        onlineRoomId: null,
        onlineLeaseExpiresAt: null,
      },
    });
  }

  /**
   * Task 020-D-PRE / HF1: Server-authoritative atomic & idempotent consumable usage.
   * Uses PostgreSQL FOR UPDATE row locking + durable `consumable_use_requests` table
   * so replayed `requestId`s (even across Realtime Server restarts) never double-consume
   * or double-heal, and failed transactions never consume potions or burn the requestId.
   */
  public async useConsumableInTx(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly slotIndex: number;
      readonly requestId: string;
      readonly liveHp: number;
      readonly liveMp: number;
      readonly testDelayMs?: number;
    },
  ): Promise<
    | {
        readonly ok: true;
        readonly replayed: boolean;
        readonly requestId: string;
        readonly slotIndex: number;
        readonly itemId: string;
        readonly itemName: string;
        readonly hp: number;
        readonly maxHp: number;
        readonly mp: number;
        readonly maxMp: number;
        readonly healedHp: number;
        readonly restoredMp: number;
        readonly baseStats: PersistedBaseStatsDTO;
        readonly finalStats: ComputedFinalStatsDTO;
        readonly progression: PersistedProgressionDTO;
        readonly inventory: PersistedInventoryDTO;
        readonly gold: number;
      }
    | { readonly ok: false; readonly code: string; readonly message: string }
  > {
    assertRealtimeTrustedContext(ctx);
    const delayMs = Math.max(
      0,
      input.testDelayMs ?? (Number(process.env.IRO_TEST_DELAY_CONSUMABLE_MS ?? 0) || 0),
    );
    try {
      const txResult = await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) {
          return { ok: false as const, code: "CHARACTER_NOT_FOUND", message: "Không tìm thấy nhân vật." };
        }

        const record = await tx.character.findFirst({
          where: { id: input.characterId, deletedAt: null },
          include: {
            stats: true,
            progression: true,
            equipments: true,
            inventory: { include: { items: { orderBy: { slotIndex: "asc" } } } },
          },
        });
        if (!record || !record.stats || !record.progression || !record.inventory) {
          return { ok: false as const, code: "CHARACTER_NOT_FOUND", message: "Thiếu dữ liệu nhân vật." };
        }

        const equippedItemIds = record.equipments.map((e) => e.itemId);
        const finalStats = computeSimFinalStats(record.stats, equippedItemIds);

        // Durable idempotency check BEFORE any inventory/HP/MP mutation!
        const existingReq = await tx.consumableUseRequest.findUnique({
          where: {
            characterId_requestId: {
              characterId: input.characterId,
              requestId: input.requestId,
            },
          },
        });
        if (existingReq) {
          return {
            ok: true as const,
            replayed: true,
            requestId: existingReq.requestId,
            slotIndex: existingReq.slotIndex,
            itemId: existingReq.itemId,
            itemName: existingReq.itemName,
            hp: Math.min(finalStats.maxHp, record.stats.currentHp),
            maxHp: finalStats.maxHp,
            mp: Math.min(finalStats.maxMp, record.stats.currentMp),
            maxMp: finalStats.maxMp,
            healedHp: existingReq.healedHp,
            restoredMp: existingReq.restoredMp,
            baseStats: {
              str: record.stats.str,
              vit: record.stats.vit,
              agi: record.stats.agi,
              dex: record.stats.dex,
              currentHp: Math.min(finalStats.maxHp, record.stats.currentHp),
              currentMp: Math.min(finalStats.maxMp, record.stats.currentMp),
              diedAt: record.stats.diedAt ? record.stats.diedAt.toISOString() : null,
            },
            finalStats,
            progression: {
              level: record.progression.level,
              exp: record.progression.exp,
              expRequired: PROGRESSION_RULES.expBasePerLevel * record.progression.level,
              attributePoints: record.progression.attributePoints,
              totalKills: record.progression.totalKills,
              unlockedSkillIds: Array.isArray(record.progression.unlockedSkillIds)
                ? (record.progression.unlockedSkillIds as string[])
                : ["skill_crescent_slash"],
            },
            inventory: {
              capacity: record.inventory.capacity,
              items: record.inventory.items.map((i) => ({
                slotIndex: i.slotIndex,
                itemId: i.itemId,
                quantity: i.quantity,
                metadata: (i.metadata as Record<string, unknown> | null) ?? null,
              })),
            },
            gold: record.gold,
          };
        }

        if (input.liveHp <= 0 || record.stats.diedAt !== null) {
          return {
            ok: false as const,
            code: "PLAYER_DEAD",
            message: "Không thể sử dụng bình hồi phục khi nhân vật đã tử trận.",
          };
        }

        const row = record.inventory.items.find((i) => i.slotIndex === input.slotIndex);
        if (!row || row.quantity <= 0) {
          return { ok: false as const, code: "SLOT_EMPTY", message: "Ô túi đồ đang trống." };
        }

        const spec = SHARED_ITEM_BY_ID[row.itemId];
        if (!spec || spec.type !== "CONSUMABLE" || !spec.useEffect) {
          return {
            ok: false as const,
            code: "NOT_CONSUMABLE",
            message: "Vật phẩm này không thể sử dụng trực tiếp.",
          };
        }

        const curHp = Math.min(finalStats.maxHp, Math.max(0, Math.round(input.liveHp)));
        const curMp = Math.min(finalStats.maxMp, Math.max(0, Math.round(input.liveMp)));

        let nextHp = curHp;
        let nextMp = curMp;
        let healedHp = 0;
        let restoredMp = 0;

        if (spec.useEffect.kind === "HEAL_HP") {
          if (curHp >= finalStats.maxHp) {
            return { ok: false as const, code: "HP_ALREADY_FULL", message: "HP đã đầy." };
          }
          nextHp = Math.min(finalStats.maxHp, curHp + spec.useEffect.amount);
          healedHp = nextHp - curHp;
        } else {
          if (curMp >= finalStats.maxMp) {
            return { ok: false as const, code: "MP_ALREADY_FULL", message: "MP đã đầy." };
          }
          nextMp = Math.min(finalStats.maxMp, curMp + spec.useEffect.amount);
          restoredMp = nextMp - curMp;
        }

        if (row.quantity === 1) {
          await tx.inventoryItem.delete({ where: { id: row.id } });
        } else {
          await tx.inventoryItem.update({
            where: { id: row.id },
            data: { quantity: { decrement: 1 } },
          });
        }

        await tx.characterStats.update({
          where: { characterId: input.characterId },
          data: {
            currentHp: nextHp,
            currentMp: nextMp,
          },
        });
        await tx.character.update({
          where: { id: input.characterId },
          data: { version: { increment: 1 } },
        });

        const now = new Date();
        // Prune expired (>24h) idempotency records for this character to keep table bounded
        await tx.consumableUseRequest.deleteMany({
          where: {
            characterId: input.characterId,
            expiresAt: { lt: now },
          },
        });

        await tx.consumableUseRequest.create({
          data: {
            characterId: input.characterId,
            requestId: input.requestId,
            slotIndex: input.slotIndex,
            itemId: row.itemId,
            itemName: spec.name,
            healedHp,
            restoredMp,
            resultHp: nextHp,
            resultMp: nextMp,
            expiresAt: new Date(now.getTime() + PLAYER_RECOVERY_CONFIG.CONSUMABLE_IDEMPOTENCY_TTL_MS),
          },
        });

        const updatedItems = await tx.inventoryItem.findMany({
          where: { inventoryId: record.inventory.id },
          orderBy: { slotIndex: "asc" },
        });

        return {
          ok: true as const,
          replayed: false,
          requestId: input.requestId,
          slotIndex: input.slotIndex,
          itemId: row.itemId,
          itemName: spec.name,
          hp: nextHp,
          maxHp: finalStats.maxHp,
          mp: nextMp,
          maxMp: finalStats.maxMp,
          healedHp,
          restoredMp,
          baseStats: {
            str: record.stats.str,
            vit: record.stats.vit,
            agi: record.stats.agi,
            dex: record.stats.dex,
            currentHp: nextHp,
            currentMp: nextMp,
            diedAt: null,
          },
          finalStats,
          progression: {
            level: record.progression.level,
            exp: record.progression.exp,
            expRequired: PROGRESSION_RULES.expBasePerLevel * record.progression.level,
            attributePoints: record.progression.attributePoints,
            totalKills: record.progression.totalKills,
            unlockedSkillIds: Array.isArray(record.progression.unlockedSkillIds)
              ? (record.progression.unlockedSkillIds as string[])
              : ["skill_crescent_slash"],
          },
          inventory: {
            capacity: record.inventory.capacity,
            items: updatedItems.map((i) => ({
              slotIndex: i.slotIndex,
              itemId: i.itemId,
              quantity: i.quantity,
              metadata: (i.metadata as Record<string, unknown> | null) ?? null,
            })),
          },
          gold: record.gold,
        };
      });

      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
      return txResult;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        // Concurrent identical requestId raced -> read committed record safely
        const existing = await prisma.consumableUseRequest.findUnique({
          where: {
            characterId_requestId: {
              characterId: input.characterId,
              requestId: input.requestId,
            },
          },
        });
        if (existing) {
          const live = await this.loadCharacterLiveStatsAndInventory(input.characterId);
          if (live) {
            return {
              ok: true as const,
              replayed: true,
              requestId: existing.requestId,
              slotIndex: existing.slotIndex,
              itemId: existing.itemId,
              itemName: existing.itemName,
              hp: live.baseStats.currentHp,
              maxHp: live.finalStats.maxHp,
              mp: live.baseStats.currentMp,
              maxMp: live.finalStats.maxMp,
              healedHp: existing.healedHp,
              restoredMp: existing.restoredMp,
              baseStats: live.baseStats,
              finalStats: live.finalStats,
              progression: live.progression,
              inventory: live.inventory,
              gold: live.gold,
            };
          }
        }
      }
      throw err;
    }
  }

  /**
   * Task 020-D-PRE: Server-authoritative atomic Attribute Allocation (+1 point per call).
   * Enforces FOR UPDATE row lock, atomic `attribute_points > 0` decrement, max attribute cap (99),
   * Task 008 derived stat formulas, and `healOnLevelUp = false`.
   */
  public async allocateAttributeInTx(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly attribute: AllocatableAttributeKeyDTO;
      readonly liveHp: number;
      readonly liveMp: number;
    },
  ): Promise<
    | {
        readonly ok: true;
        readonly allocatedAttribute: AllocatableAttributeKeyDTO;
        readonly baseStats: PersistedBaseStatsDTO;
        readonly finalStats: ComputedFinalStatsDTO;
        readonly progression: PersistedProgressionDTO;
        readonly gold: number;
      }
    | { readonly ok: false; readonly code: string; readonly message: string }
  > {
    assertRealtimeTrustedContext(ctx);
    return prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) {
        return { ok: false as const, code: "CHARACTER_NOT_FOUND", message: "Không tìm thấy nhân vật." };
      }

      const [character, stats, prog, equipments] = await Promise.all([
        tx.character.findUnique({ where: { id: input.characterId }, select: { gold: true } }),
        tx.characterStats.findUnique({ where: { characterId: input.characterId } }),
        tx.characterProgression.findUnique({ where: { characterId: input.characterId } }),
        tx.equipment.findMany({ where: { characterId: input.characterId }, select: { itemId: true } }),
      ]);

      if (!character || !stats || !prog) {
        return { ok: false as const, code: "CHARACTER_NOT_FOUND", message: "Thiếu dữ liệu nhân vật." };
      }
      if (prog.attributePoints <= 0) {
        return {
          ok: false as const,
          code: "NO_ATTRIBUTE_POINTS",
          message: "Không còn điểm thuộc tính khả dụng.",
        };
      }
      if (stats[input.attribute] >= PROGRESSION_RULES.maxAttributeValue) {
        return {
          ok: false as const,
          code: "ATTRIBUTE_MAXED",
          message: `Chỉ số ${input.attribute.toUpperCase()} đã đạt tối đa (${PROGRESSION_RULES.maxAttributeValue}).`,
        };
      }

      const guard = await tx.characterProgression.updateMany({
        where: { characterId: input.characterId, attributePoints: { gt: 0 } },
        data: { attributePoints: { decrement: 1 } },
      });
      if (guard.count === 0) {
        return {
          ok: false as const,
          code: "NO_ATTRIBUTE_POINTS",
          message: "Không còn điểm thuộc tính khả dụng.",
        };
      }

      const updatedStats = await tx.characterStats.update({
        where: { characterId: input.characterId },
        data: { [input.attribute]: { increment: 1 } },
      });
      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });

      const finalStats = computeSimFinalStats(
        updatedStats,
        equipments.map((e) => e.itemId),
      );
      const nextPoints = Math.max(0, prog.attributePoints - 1);

      return {
        ok: true as const,
        allocatedAttribute: input.attribute,
        baseStats: {
          str: updatedStats.str,
          vit: updatedStats.vit,
          agi: updatedStats.agi,
          dex: updatedStats.dex,
          currentHp: Math.min(finalStats.maxHp, Math.max(0, Math.round(input.liveHp))),
          currentMp: Math.min(finalStats.maxMp, Math.max(0, Math.round(input.liveMp))),
          diedAt: updatedStats.diedAt ? updatedStats.diedAt.toISOString() : null,
        },
        finalStats,
        progression: {
          level: prog.level,
          exp: prog.exp,
          expRequired: PROGRESSION_RULES.expBasePerLevel * prog.level,
          attributePoints: nextPoints,
          totalKills: prog.totalKills,
          unlockedSkillIds: Array.isArray(prog.unlockedSkillIds)
            ? (prog.unlockedSkillIds as string[])
            : ["skill_crescent_slash"],
        },
        gold: character.gold,
      };
    });
  }

  /**
   * Task 020-D-PRE: Loads full live stats, progression & inventory from PostgreSQL
   * so CHARACTER_STATE_SYNC_REQUEST keeps Colyseus SimPlayer & Web client strictly in sync.
   */
  public async loadCharacterLiveStatsAndInventory(characterId: string): Promise<{
    readonly baseStats: PersistedBaseStatsDTO;
    readonly finalStats: ComputedFinalStatsDTO;
    readonly progression: PersistedProgressionDTO;
    readonly inventory: PersistedInventoryDTO;
    readonly equipment: readonly PersistedEquipmentEntryDTO[];
    readonly equippedItemIds: readonly string[];
    readonly gold: number;
  } | null> {
    const record = await prisma.character.findFirst({
      where: { id: characterId, deletedAt: null },
      include: {
        stats: true,
        progression: true,
        equipments: true,
        inventory: { include: { items: { orderBy: { slotIndex: "asc" } } } },
      },
    });
    if (!record || !record.stats || !record.progression || !record.inventory) return null;

    const equippedItemIds = record.equipments.map((e) => e.itemId);
    const finalStats = computeSimFinalStats(record.stats, equippedItemIds);
    return {
      baseStats: {
        str: record.stats.str,
        vit: record.stats.vit,
        agi: record.stats.agi,
        dex: record.stats.dex,
        currentHp: Math.min(finalStats.maxHp, record.stats.currentHp),
        currentMp: Math.min(finalStats.maxMp, record.stats.currentMp),
        diedAt: record.stats.diedAt ? record.stats.diedAt.toISOString() : null,
      },
      finalStats,
      progression: {
        level: record.progression.level,
        exp: record.progression.exp,
        expRequired: PROGRESSION_RULES.expBasePerLevel * record.progression.level,
        attributePoints: record.progression.attributePoints,
        totalKills: record.progression.totalKills,
        unlockedSkillIds: Array.isArray(record.progression.unlockedSkillIds)
          ? (record.progression.unlockedSkillIds as string[])
          : ["skill_crescent_slash"],
      },
      inventory: {
        capacity: record.inventory.capacity,
        items: record.inventory.items.map((i) => ({
          slotIndex: i.slotIndex,
          itemId: i.itemId,
          quantity: i.quantity,
          metadata: (i.metadata as Record<string, unknown> | null) ?? null,
        })),
      },
      equipment: record.equipments.map((e) => ({
        slot: e.slot as EquipmentSlotDTO,
        itemId: e.itemId,
        equippedAt: e.equippedAt.toISOString(),
      })),
      equippedItemIds,
      gold: record.gold,
    };
  }

  /**
   * Task 020-D-PRE-HF3: Authoritative ONLINE equipment equip inside PostgreSQL $transaction.
   * Locks character row, validates item/slot/level, swaps existing gear atomically, and recomputes finalStats.
   */
  public async equipItemInTx(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly itemId: string;
      readonly slot?: EquipmentSlotDTO;
    },
  ): Promise<
    | {
        readonly ok: true;
        readonly itemId: string;
        readonly slot: EquipmentSlotDTO;
        readonly message: string;
        readonly baseStats: PersistedBaseStatsDTO;
        readonly finalStats: ComputedFinalStatsDTO;
        readonly progression: PersistedProgressionDTO;
        readonly inventory: PersistedInventoryDTO;
        readonly equipment: readonly PersistedEquipmentEntryDTO[];
        readonly equippedItemIds: readonly string[];
        readonly equippedSlots: string;
        readonly gold: number;
      }
    | { readonly ok: false; readonly code: string; readonly message: string }
  > {
    assertRealtimeTrustedContext(ctx);
    const spec = SHARED_ITEM_BY_ID[input.itemId];
    if (!spec) {
      return { ok: false, code: "ITEM_NOT_FOUND", message: `Không tìm thấy vật phẩm "${input.itemId}".` };
    }
    if (spec.type !== "EQUIPMENT" || !spec.equipment) {
      return { ok: false, code: "ITEM_NOT_EQUIPPABLE", message: `${spec.name} không phải trang bị.` };
    }
    const equipmentSpec = spec.equipment;
    const targetSlot = (input.slot ?? equipmentSpec.slot) as EquipmentSlotDTO;
    const validSlots = new Set<string>(Object.values(EquipmentSlot));
    if (!validSlots.has(targetSlot)) {
      return { ok: false, code: "INVALID_SLOT", message: `Slot trang bị "${targetSlot}" không hợp lệ.` };
    }
    if (targetSlot !== equipmentSpec.slot) {
      return {
        ok: false,
        code: "SLOT_MISMATCH",
        message: `${spec.name} chỉ có thể trang bị vào ô ${equipmentSpec.slot}.`,
      };
    }

    class EquipTxError extends Error {
      constructor(
        public readonly code: string,
        message: string,
      ) {
        super(message);
      }
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) {
          throw new EquipTxError("CHARACTER_NOT_FOUND", "Không tìm thấy nhân vật.");
        }

        const record = await tx.character.findFirst({
          where: { id: input.characterId, deletedAt: null },
          include: {
            stats: true,
            progression: true,
            equipments: true,
            inventory: { include: { items: { orderBy: { slotIndex: "asc" } } } },
          },
        });
        if (!record || !record.stats || !record.progression || !record.inventory) {
          throw new EquipTxError("CHARACTER_NOT_FOUND", "Thiếu dữ liệu nhân vật.");
        }
        if (record.progression.level < equipmentSpec.requiredLevel) {
          throw new EquipTxError(
            "LEVEL_TOO_LOW",
            `Cần Level ${equipmentSpec.requiredLevel} để trang bị ${spec.name}.`,
          );
        }

        const sourceRow = record.inventory.items.find(
          (i) => i.itemId === input.itemId && i.quantity >= 1,
        );
        if (!sourceRow) {
          throw new EquipTxError(
            "ITEM_NOT_IN_INVENTORY",
            `Không có ${spec.name} trong túi đồ.`,
          );
        }

        // Remove 1 unit of the item being equipped from inventory
        if (sourceRow.quantity > 1) {
          await tx.inventoryItem.update({
            where: { id: sourceRow.id },
            data: { quantity: sourceRow.quantity - 1 },
          });
        } else {
          await tx.inventoryItem.delete({
            where: { id: sourceRow.id },
          });
        }

        // Swap any previously equipped item in targetSlot back into inventory
        const existingEquip = record.equipments.find((e) => e.slot === targetSlot);
        if (existingEquip) {
          const postRemoveSnapshots: SharedInventorySlotSnapshot[] = record.inventory.items
            .filter((i) => i.id !== sourceRow.id || i.quantity > 1)
            .map((i) => ({
              id: i.id,
              slotIndex: i.slotIndex,
              itemId: i.itemId,
              quantity: i.id === sourceRow.id ? i.quantity - 1 : i.quantity,
            }));
          const plan = planMultiItemInventoryPlacement(
            record.inventory.capacity,
            postRemoveSnapshots,
            [{ itemId: existingEquip.itemId, quantity: 1 }],
          );
          if (!plan.ok) {
            throw new EquipTxError(
              "INVENTORY_FULL",
              "Túi đồ đã đầy — không thể đổi trang bị.",
            );
          }
          for (const upd of plan.updates) {
            await tx.inventoryItem.update({
              where: { id: upd.rowId },
              data: { quantity: upd.nextQuantity },
            });
          }
          for (const crt of plan.creates) {
            await tx.inventoryItem.create({
              data: {
                inventoryId: record.inventory.id,
                slotIndex: crt.slotIndex,
                itemId: crt.itemId,
                quantity: crt.quantity,
              },
            });
          }
          await tx.equipment.update({
            where: { id: existingEquip.id },
            data: { itemId: input.itemId, equippedAt: new Date() },
          });
        } else {
          await tx.equipment.create({
            data: {
              characterId: input.characterId,
              slot: targetSlot as EquipmentSlot,
              itemId: input.itemId,
            },
          });
        }

        const [freshEquipments, freshInventoryItems] = await Promise.all([
          tx.equipment.findMany({ where: { characterId: input.characterId } }),
          tx.inventoryItem.findMany({
            where: { inventoryId: record.inventory.id },
            orderBy: { slotIndex: "asc" },
          }),
        ]);
        const equippedItemIds = freshEquipments.map((e) => e.itemId);
        const equippedSlots = freshEquipments
          .map((e) => `${e.slot}:${e.itemId}`)
          .sort()
          .join(",");
        const finalStats = computeSimFinalStats(record.stats, equippedItemIds);
        const clampedHp = Math.min(finalStats.maxHp, record.stats.currentHp);
        const clampedMp = Math.min(finalStats.maxMp, record.stats.currentMp);
        if (clampedHp !== record.stats.currentHp || clampedMp !== record.stats.currentMp) {
          await tx.characterStats.update({
            where: { characterId: input.characterId },
            data: { currentHp: clampedHp, currentMp: clampedMp },
          });
        }

        return {
          ok: true as const,
          itemId: input.itemId,
          slot: targetSlot,
          message: `Đã trang bị ${spec.name} vào ô ${targetSlot}.`,
          baseStats: {
            str: record.stats.str,
            vit: record.stats.vit,
            agi: record.stats.agi,
            dex: record.stats.dex,
            currentHp: clampedHp,
            currentMp: clampedMp,
            diedAt: record.stats.diedAt ? record.stats.diedAt.toISOString() : null,
          },
          finalStats,
          progression: {
            level: record.progression.level,
            exp: record.progression.exp,
            expRequired: PROGRESSION_RULES.expBasePerLevel * record.progression.level,
            attributePoints: record.progression.attributePoints,
            totalKills: record.progression.totalKills,
            unlockedSkillIds: Array.isArray(record.progression.unlockedSkillIds)
              ? (record.progression.unlockedSkillIds as string[])
              : ["skill_crescent_slash"],
          },
          inventory: {
            capacity: record.inventory.capacity,
            items: freshInventoryItems.map((i) => ({
              slotIndex: i.slotIndex,
              itemId: i.itemId,
              quantity: i.quantity,
              metadata: (i.metadata as Record<string, unknown> | null) ?? null,
            })),
          },
          equipment: freshEquipments.map((e) => ({
            slot: e.slot as EquipmentSlotDTO,
            itemId: e.itemId,
            equippedAt: e.equippedAt.toISOString(),
          })),
          equippedItemIds,
          equippedSlots,
          gold: record.gold,
        };
      });
    } catch (err) {
      if (err instanceof EquipTxError) {
        return { ok: false, code: err.code, message: err.message };
      }
      throw err;
    }
  }

  /**
   * Task 020-D-PRE-HF3: Authoritative ONLINE equipment unequip inside PostgreSQL $transaction.
   */
  public async unequipSlotInTx(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly slot: EquipmentSlotDTO;
    },
  ): Promise<
    | {
        readonly ok: true;
        readonly itemId: string;
        readonly slot: EquipmentSlotDTO;
        readonly message: string;
        readonly baseStats: PersistedBaseStatsDTO;
        readonly finalStats: ComputedFinalStatsDTO;
        readonly progression: PersistedProgressionDTO;
        readonly inventory: PersistedInventoryDTO;
        readonly equipment: readonly PersistedEquipmentEntryDTO[];
        readonly equippedItemIds: readonly string[];
        readonly equippedSlots: string;
        readonly gold: number;
      }
    | { readonly ok: false; readonly code: string; readonly message: string }
  > {
    assertRealtimeTrustedContext(ctx);
    const validSlots = new Set<string>(Object.values(EquipmentSlot));
    if (!validSlots.has(input.slot)) {
      return { ok: false, code: "INVALID_SLOT", message: `Slot trang bị "${input.slot}" không hợp lệ.` };
    }

    class UnequipTxError extends Error {
      constructor(
        public readonly code: string,
        message: string,
      ) {
        super(message);
      }
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await this.lockCharacter(input.characterId, tx);
        if (!locked) {
          throw new UnequipTxError("CHARACTER_NOT_FOUND", "Không tìm thấy nhân vật.");
        }

        const record = await tx.character.findFirst({
          where: { id: input.characterId, deletedAt: null },
          include: {
            stats: true,
            progression: true,
            equipments: true,
            inventory: { include: { items: { orderBy: { slotIndex: "asc" } } } },
          },
        });
        if (!record || !record.stats || !record.progression || !record.inventory) {
          throw new UnequipTxError("CHARACTER_NOT_FOUND", "Thiếu dữ liệu nhân vật.");
        }

        const existingEquip = record.equipments.find((e) => e.slot === input.slot);
        if (!existingEquip) {
          throw new UnequipTxError("SLOT_EMPTY", `Ô trang bị ${input.slot} hiện đang trống.`);
        }

        const plan = planMultiItemInventoryPlacement(
          record.inventory.capacity,
          record.inventory.items.map((i) => ({
            id: i.id,
            slotIndex: i.slotIndex,
            itemId: i.itemId,
            quantity: i.quantity,
          })),
          [{ itemId: existingEquip.itemId, quantity: 1 }],
        );
        if (!plan.ok) {
          throw new UnequipTxError(
            "INVENTORY_FULL",
            "Túi đồ đã đầy — không thể tháo trang bị.",
          );
        }

        await tx.equipment.delete({ where: { id: existingEquip.id } });
        for (const upd of plan.updates) {
          await tx.inventoryItem.update({
            where: { id: upd.rowId },
            data: { quantity: upd.nextQuantity },
          });
        }
        for (const crt of plan.creates) {
          await tx.inventoryItem.create({
            data: {
              inventoryId: record.inventory.id,
              slotIndex: crt.slotIndex,
              itemId: crt.itemId,
              quantity: crt.quantity,
            },
          });
        }

        const [freshEquipments, freshInventoryItems] = await Promise.all([
          tx.equipment.findMany({ where: { characterId: input.characterId } }),
          tx.inventoryItem.findMany({
            where: { inventoryId: record.inventory.id },
            orderBy: { slotIndex: "asc" },
          }),
        ]);
        const equippedItemIds = freshEquipments.map((e) => e.itemId);
        const equippedSlots = freshEquipments
          .map((e) => `${e.slot}:${e.itemId}`)
          .sort()
          .join(",");
        const finalStats = computeSimFinalStats(record.stats, equippedItemIds);
        const clampedHp = Math.min(finalStats.maxHp, record.stats.currentHp);
        const clampedMp = Math.min(finalStats.maxMp, record.stats.currentMp);
        if (clampedHp !== record.stats.currentHp || clampedMp !== record.stats.currentMp) {
          await tx.characterStats.update({
            where: { characterId: input.characterId },
            data: { currentHp: clampedHp, currentMp: clampedMp },
          });
        }
        const spec = SHARED_ITEM_BY_ID[existingEquip.itemId];

        return {
          ok: true as const,
          itemId: existingEquip.itemId,
          slot: input.slot,
          message: `Đã tháo ${spec?.name ?? existingEquip.itemId} khỏi ô ${input.slot}.`,
          baseStats: {
            str: record.stats.str,
            vit: record.stats.vit,
            agi: record.stats.agi,
            dex: record.stats.dex,
            currentHp: clampedHp,
            currentMp: clampedMp,
            diedAt: record.stats.diedAt ? record.stats.diedAt.toISOString() : null,
          },
          finalStats,
          progression: {
            level: record.progression.level,
            exp: record.progression.exp,
            expRequired: PROGRESSION_RULES.expBasePerLevel * record.progression.level,
            attributePoints: record.progression.attributePoints,
            totalKills: record.progression.totalKills,
            unlockedSkillIds: Array.isArray(record.progression.unlockedSkillIds)
              ? (record.progression.unlockedSkillIds as string[])
              : ["skill_crescent_slash"],
          },
          inventory: {
            capacity: record.inventory.capacity,
            items: freshInventoryItems.map((i) => ({
              slotIndex: i.slotIndex,
              itemId: i.itemId,
              quantity: i.quantity,
              metadata: (i.metadata as Record<string, unknown> | null) ?? null,
            })),
          },
          equipment: freshEquipments.map((e) => ({
            slot: e.slot as EquipmentSlotDTO,
            itemId: e.itemId,
            equippedAt: e.equippedAt.toISOString(),
          })),
          equippedItemIds,
          equippedSlots,
          gold: record.gold,
        };
      });
    } catch (err) {
      if (err instanceof UnequipTxError) {
        return { ok: false, code: err.code, message: err.message };
      }
      throw err;
    }
  }

  /**
   * Task 020-E-HF4: Global, PostgreSQL row-locked, idempotent persistence for Floor Boss Raid Clear & Floor 2 Unlock.
   * Only ONE Raid across all WorldRooms can win the global clear for a floor.
   */
  public async persistFloorBossRaidClearInTx(
    ctx: RealtimeTrustedContext,
    input: {
      readonly raidInstanceId: string;
      readonly floorId: string;
      readonly bossId: string;
      readonly expGained: number;
      readonly goldGained: number;
      readonly clearedByCharacterId: string | null;
      readonly participantCharacterIds: readonly string[];
    },
  ): Promise<{
    readonly wonGlobalClear: boolean;
    readonly floorProgression: ServerFloorProgressionSyncDTO;
    readonly newlyRewardedCharacterIds: readonly string[];
  }> {
    assertRealtimeTrustedContext(ctx);
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      // Ensure row exists, then lock it with FOR UPDATE so concurrent WorldRooms serialize cleanly
      await tx.$executeRaw`
        INSERT INTO floor_progressions (id, floor_id, cleared, floor_2_unlocked, created_at, updated_at)
        VALUES (gen_random_uuid(), ${input.floorId}, false, false, NOW(), NOW())
        ON CONFLICT (floor_id) DO NOTHING
      `;
      const lockedRows = await tx.$queryRaw<
        Array<{
          floor_id: string;
          cleared: boolean;
          floor_2_unlocked: boolean;
          cleared_at: Date | null;
          cleared_by_character_id: string | null;
          raid_instance_id: string | null;
        }>
      >`
        SELECT floor_id, cleared, floor_2_unlocked, cleared_at, cleared_by_character_id::text, raid_instance_id
        FROM floor_progressions
        WHERE floor_id = ${input.floorId}
        FOR UPDATE
      `;
      const lockedFloor = lockedRows[0];
      if (lockedFloor?.cleared) {
        return {
          wonGlobalClear: false,
          floorProgression: {
            floorId: lockedFloor.floor_id,
            cleared: true,
            floor2Unlocked: lockedFloor.floor_2_unlocked,
            clearedAt: lockedFloor.cleared_at ? lockedFloor.cleared_at.toISOString() : null,
            clearedByCharacterId: lockedFloor.cleared_by_character_id,
            raidInstanceId: lockedFloor.raid_instance_id,
          },
          newlyRewardedCharacterIds: [],
        };
      }

      const floorRow = await tx.floorProgression.update({
        where: { floorId: input.floorId },
        data: {
          cleared: true,
          clearedAt: now,
          clearedByCharacterId: input.clearedByCharacterId,
          raidInstanceId: input.raidInstanceId,
          floor2Unlocked: true,
        },
      });

      const newlyRewarded: string[] = [];
      for (const charId of new Set(input.participantCharacterIds)) {
        const existing = await tx.floorBossRaidCompletion.findUnique({
          where: {
            raidInstanceId_characterId: {
              raidInstanceId: input.raidInstanceId,
              characterId: charId,
            },
          },
        });
        if (existing) continue;

        await tx.floorBossRaidCompletion.create({
          data: {
            raidInstanceId: input.raidInstanceId,
            characterId: charId,
            floorId: input.floorId,
            bossId: input.bossId,
            expGained: input.expGained,
            goldGained: input.goldGained,
            rewardClaimed: true,
            clearedAt: now,
          },
        });

        const prog = await tx.characterProgression.findUnique({ where: { characterId: charId } });
        if (prog) {
          const next = applySimExpGain(prog.level, prog.exp, prog.attributePoints, input.expGained);
          await tx.characterProgression.update({
            where: { characterId: charId },
            data: {
              level: next.level,
              exp: next.exp,
              attributePoints: next.attributePoints,
              unlockedSkillIds: next.unlockedSkillIds,
            },
          });
        }
        await tx.character.update({
          where: { id: charId },
          data: {
            ...(input.goldGained > 0 ? { gold: { increment: input.goldGained } } : {}),
            version: { increment: 1 },
          },
        });
        newlyRewarded.push(charId);
      }

      return {
        wonGlobalClear: true,
        floorProgression: {
          floorId: floorRow.floorId,
          cleared: floorRow.cleared,
          floor2Unlocked: floorRow.floor2Unlocked,
          clearedAt: floorRow.clearedAt ? floorRow.clearedAt.toISOString() : null,
          clearedByCharacterId: floorRow.clearedByCharacterId,
          raidInstanceId: floorRow.raidInstanceId,
        },
        newlyRewardedCharacterIds: newlyRewarded,
      };
    });
  }

  public async loadFloorProgression(floorId: string = "floor_01"): Promise<ServerFloorProgressionSyncDTO> {
    const row = await prisma.floorProgression.findUnique({ where: { floorId } });
    return {
      floorId,
      cleared: Boolean(row?.cleared),
      floor2Unlocked: Boolean(row?.floor2Unlocked),
      clearedAt: row?.clearedAt ? row.clearedAt.toISOString() : null,
      clearedByCharacterId: row?.clearedByCharacterId ?? null,
      raidInstanceId: row?.raidInstanceId ?? null,
    };
  }

  public async saveFloorBossRaidState(input: {
    readonly raidId: string;
    readonly floorId: string;
    readonly bossId: string;
    readonly status: "LOBBY" | "ACTIVE" | "DEFEATED" | "FAILED";
    readonly bossHp: number;
    readonly bossMaxHp: number;
    readonly bossPhase: number;
    readonly enrageTriggered: boolean;
    readonly rosterLocked: boolean;
    readonly lockedParticipantIds: readonly string[];
    readonly bossX: number;
    readonly bossZ: number;
    readonly aiState: string;
  }): Promise<void> {
    await prisma.floorBossRaidState.upsert({
      where: { raidId: input.raidId },
      update: {
        status: input.status,
        bossHp: input.bossHp,
        bossMaxHp: input.bossMaxHp,
        bossPhase: input.bossPhase,
        enrageTriggered: input.enrageTriggered,
        rosterLocked: input.rosterLocked,
        lockedParticipantIds: [...input.lockedParticipantIds],
        bossX: input.bossX,
        bossZ: input.bossZ,
        aiState: input.aiState,
      },
      create: {
        raidId: input.raidId,
        floorId: input.floorId,
        bossId: input.bossId,
        status: input.status,
        bossHp: input.bossHp,
        bossMaxHp: input.bossMaxHp,
        bossPhase: input.bossPhase,
        enrageTriggered: input.enrageTriggered,
        rosterLocked: input.rosterLocked,
        lockedParticipantIds: [...input.lockedParticipantIds],
        bossX: input.bossX,
        bossZ: input.bossZ,
        aiState: input.aiState,
      },
    });
  }

  public async loadFloorBossRaidState(raidId: string) {
    return prisma.floorBossRaidState.findUnique({ where: { raidId } });
  }
}
