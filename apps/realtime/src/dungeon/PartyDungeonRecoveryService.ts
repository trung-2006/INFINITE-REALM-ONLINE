import {
  DungeonRunState,
  PartyDungeonParticipantStatus,
  prisma,
} from "@infinite-realm/database";
import {
  evaluateDungeonUnlockStatus,
  type QuestStateDTO,
} from "@infinite-realm/shared";
import { computeSimFinalStats } from "../config/WorldSimulationConfig.js";
import type { PartyManager } from "../party/PartyManager.js";
import type { DungeonSimulation } from "../simulation/DungeonSimulation.js";
import type { SimDungeonInstance, SimEnemy } from "../simulation/SimEntities.js";

export interface RecoveredPartyMemberSnapshot {
  readonly characterId: string;
  readonly name: string;
  readonly level: number;
  readonly mapId: string;
  readonly zoneId: string;
  readonly instanceKey: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly mp: number;
  readonly maxMp: number;
  readonly isLeader: boolean;
  readonly status: PartyDungeonParticipantStatus;
  readonly dbInstanceId: string | null;
  readonly dungeonCompletionId: string | null;
}

export interface RecoveredPartyDungeonSession {
  readonly sessionId: string;
  readonly partyId: string;
  readonly dungeonId: string;
  readonly leaderCharacterId: string;
  readonly simulationInstanceId: string;
  readonly roomInstanceKey: string;
  readonly wavesCleared: number;
  readonly bossDefeated: boolean;
  readonly joinLocked: boolean;
  readonly startedAtMs: number;
  readonly allowedCharacterIds: readonly string[];
  readonly joinedParticipants: readonly {
    readonly characterId: string;
    readonly dbInstanceId: string;
    readonly dungeonCompletionId: string;
  }[];
  readonly members: readonly RecoveredPartyMemberSnapshot[];
}

export interface StartupRecoverySummary {
  readonly scannedSessions: number;
  readonly recoveredSessions: number;
  readonly failedCorruptedSessions: number;
  readonly failedOrphanRuns: number;
  readonly recoveredSimulationIds: readonly string[];
}

export type PartyRoomAffinityCheckResult =
  | {
      readonly status: "MATCHED";
      readonly session: RecoveredPartyDungeonSession;
      readonly dbInstanceId: string;
    }
  | {
      readonly status: "WRONG_WORLD_ROOM";
      readonly reason: "PARTY_DUNGEON_ROOM_MISMATCH";
      readonly targetRoomInstanceKey: string;
      readonly simulationInstanceId: string;
      readonly partyId: string;
    }
  | {
      readonly status: "INVALID_OR_FAILED";
      readonly reason: string;
    };

export type PartyReconnectResolution =
  | {
      readonly ok: true;
      readonly session: RecoveredPartyDungeonSession;
      readonly instance: SimDungeonInstance;
      readonly dbInstanceId: string;
    }
  | {
      readonly ok: false;
      readonly code: "WRONG_WORLD_ROOM";
      readonly reason: "PARTY_DUNGEON_ROOM_MISMATCH";
      readonly targetRoomInstanceKey: string;
      readonly simulationInstanceId: string;
      readonly partyId: string;
    }
  | {
      readonly ok: false;
      readonly code: "INVALID_OR_FAILED";
      readonly reason: string;
    };

const VALID_DUNGEON_IDS = new Set<string>(["dungeon_aethelgard_ancient_ruins"]);

/**
 * Authoritative Persistent Party Dungeon Recovery Service (Task 020-C-HF2).
 *
 * - PostgreSQL `party_dungeon_sessions` + `party_dungeon_participants` + `dungeon_completions`
 *   are the single source of truth (zero Redis, zero reliance on in-memory PartyManager).
 * - On Realtime server startup: validates every ACTIVE Party Dungeon session, atomically fails
 *   any corrupted session or orphan ACTIVE party run (preventing permanent player lockout),
 *   rehydrates minimal Party context, and caches validated sessions for idempotent room binding.
 * - On WorldRoom.onJoin: re-verifies character membership & session validity directly against
 *   PostgreSQL (serialized per-session to prevent duplicate instances under concurrent reconnect).
 */
export class PartyDungeonRecoveryService {
  private readonly recoveredBySimId = new Map<string, RecoveredPartyDungeonSession>();
  private readonly recoveredByPartyId = new Map<string, RecoveredPartyDungeonSession>();
  private readonly inFlightSessionLocks = new Map<string, Promise<unknown>>();

  public getRecoveredSessionBySimId(
    simulationInstanceId: string,
  ): RecoveredPartyDungeonSession | undefined {
    return this.recoveredBySimId.get(simulationInstanceId);
  }

  public getRecoveredSessionCount(): number {
    return this.recoveredBySimId.size;
  }

  public clearCache(): void {
    this.recoveredBySimId.clear();
    this.recoveredByPartyId.clear();
  }

  /**
   * Executes once during Realtime Server startup (before accepting clients).
   * 1. Validates every ACTIVE PartyDungeonSession in PostgreSQL.
   * 2. Atomically fails corrupted sessions (and ALL their participants' ACTIVE runs) with zero rewards.
   * 3. Cleans up any orphan ACTIVE party DungeonCompletion rows (`dng_pty_*`) not tied to a valid session.
   * 4. Rehydrates minimal Party context into PartyManager for every valid recovered session.
   */
  public async recoverActiveSessionsOnStartup(
    partyManager: PartyManager,
  ): Promise<StartupRecoverySummary> {
    this.clearCache();

    const activeSessions = await prisma.partyDungeonSession.findMany({
      where: { state: DungeonRunState.ACTIVE },
      orderBy: { startedAt: "asc" },
      include: {
        participants: {
          include: {
            dungeonCompletion: true,
            character: {
              include: {
                stats: true,
                progression: true,
                equipments: true,
                quests: { select: { questId: true, state: true } },
              },
            },
          },
        },
      },
    });

    let recoveredSessions = 0;
    let failedCorruptedSessions = 0;
    const validCompletionIds = new Set<string>();
    const recoveredSimulationIds: string[] = [];

    for (const rawSession of activeSessions) {
      const validation = this.validateRawSession(rawSession);
      if (!validation.ok) {
        const released = await this.failCorruptedSessionAtomic(
          rawSession.id,
          rawSession.simulationInstanceId,
          validation.reason,
        );
        failedCorruptedSessions += 1;
        console.warn(
          `[realtime:party-recovery] ATOMIC_FAIL_RECOVERY sessionId=${rawSession.id} simInstanceId=${rawSession.simulationInstanceId} reason=${validation.reason} releasedRuns=${released}`,
        );
        continue;
      }

      const rec = validation.session;
      this.storeRecovered(rec);
      for (const jp of rec.joinedParticipants) {
        validCompletionIds.add(jp.dungeonCompletionId);
      }

      // Rehydrate minimal Party context strictly from PostgreSQL (no expired invitations, no outsiders)
      partyManager.rehydratePartyForActiveDungeon({
        partyId: rec.partyId,
        leaderCharacterId: rec.leaderCharacterId,
        dungeonId: rec.dungeonId,
        simulationInstanceId: rec.simulationInstanceId,
        joinLocked: rec.joinLocked,
        members: rec.members,
      });

      recoveredSessions += 1;
      recoveredSimulationIds.push(rec.simulationInstanceId);
      console.log(
        `[realtime:party-recovery] RECOVERED sessionId=${rec.sessionId} partyId=${rec.partyId} simInstanceId=${rec.simulationInstanceId} room=${rec.roomInstanceKey} waves=${rec.wavesCleared} bossDefeated=${rec.bossDefeated} joined=${rec.joinedParticipants.length}`,
      );
    }

    // Clean up any orphan ACTIVE party DungeonCompletion rows (`dng_pty_*` or containing `:`)
    // that are NOT attached to a valid recovered ACTIVE PartyDungeonSession.
    const orphanPartyRuns = await prisma.dungeonCompletion.findMany({
      where: {
        state: DungeonRunState.ACTIVE,
        instanceId: { contains: ":" },
      },
      select: { id: true, instanceId: true, characterId: true },
    });

    let failedOrphanRuns = 0;
    const orphanIdsToFail = orphanPartyRuns
      .filter((r) => !validCompletionIds.has(r.id))
      .map((r) => r.id);

    if (orphanIdsToFail.length > 0) {
      const now = new Date();
      const updated = await prisma.dungeonCompletion.updateMany({
        where: { id: { in: orphanIdsToFail }, state: DungeonRunState.ACTIVE },
        data: { state: DungeonRunState.FAILED, completedAt: now },
      });
      failedOrphanRuns = updated.count;
      console.warn(
        `[realtime:party-recovery] CLEANED_ORPHAN_PARTY_RUNS count=${failedOrphanRuns} ids=${orphanPartyRuns
          .filter((r) => !validCompletionIds.has(r.id))
          .map((r) => r.instanceId)
          .join(",")}`,
      );
    }

    return {
      scannedSessions: activeSessions.length,
      recoveredSessions,
      failedCorruptedSessions,
      failedOrphanRuns,
      recoveredSimulationIds,
    };
  }

  /**
   * Called in WorldRoom.onCreate: idempotently instantiates every validated recovered
   * PartyDungeonSession belonging to this room's `roomInstanceKey`.
   */
  public attachRecoveredSessionsToRoom(
    roomInstanceKey: string,
    dungeonSim: DungeonSimulation,
    enemies: Map<string, SimEnemy>,
  ): SimDungeonInstance[] {
    const attached: SimDungeonInstance[] = [];
    for (const rec of this.recoveredBySimId.values()) {
      if (rec.roomInstanceKey !== roomInstanceKey) continue;
      const inst = dungeonSim.restoreRecoveredPartyInstance({
        simulationInstanceId: rec.simulationInstanceId,
        dungeonId: rec.dungeonId,
        partyId: rec.partyId,
        leaderCharacterId: rec.leaderCharacterId,
        allowedCharacterIds: rec.allowedCharacterIds,
        joinedParticipants: rec.joinedParticipants.map((jp) => ({
          characterId: jp.characterId,
          dbInstanceId: jp.dbInstanceId,
        })),
        wavesCleared: rec.wavesCleared,
        bossDefeated: rec.bossDefeated,
        joinLocked: rec.joinLocked,
        startedAtMs: rec.startedAtMs,
        enemies,
      });
      attached.push(inst);
    }
    return attached;
  }

  /**
   * Task 020-C-HF3: Server-authoritative pre-bind WorldRoom affinity verification strictly from PostgreSQL.
   * Called in WorldRoom.onJoin() BEFORE binding the character session, evicting any existing socket,
   * or creating any simulation entity.
   * - Never trusts client-supplied instanceKey/partyId.
   * - Never mutates DB ACTIVE state when only the target room shard mismatches!
   * - Atomically fails genuinely corrupted/orphan sessions so players are never stuck.
   */
  public async inspectParticipantRoomAffinity(input: {
    readonly characterId: string;
    readonly activeRunId: string;
    readonly activeRunInstanceId: string;
    readonly partySessionId: string | null;
    readonly roomInstanceKey: string;
  }): Promise<PartyRoomAffinityCheckResult> {
    const colonIdx = input.activeRunInstanceId.indexOf(":");
    const derivedSimId =
      colonIdx > 0 ? input.activeRunInstanceId.slice(0, colonIdx) : input.activeRunInstanceId;
    const lockKey = input.partySessionId ?? derivedSimId;

    return this.runSerialized(lockKey, () =>
      this.validateParticipantAndRoomAffinityLocked(input, derivedSimId),
    );
  }

  /**
   * Called in WorldRoom.onJoin when an authenticated player has a Party Dungeon ACTIVE run.
   * Re-verifies membership, WorldRoom affinity (`rawSession.roomInstanceKey === input.roomInstanceKey`),
   * session integrity, and unlock prerequisites strictly against PostgreSQL.
   * - NEVER calls `restoreRecoveredPartyInstance()` if `roomInstanceKey` does not match!
   * - NEVER alters ACTIVE DB state on room mismatch!
   * - Serialized per simulationInstanceId so concurrent cross-shard/same-shard reconnects never race!
   */
  public async resolveParticipantReconnect(input: {
    readonly characterId: string;
    readonly activeRunId: string;
    readonly activeRunInstanceId: string;
    readonly partySessionId: string | null;
    readonly roomInstanceKey: string;
    readonly dungeonSim: DungeonSimulation;
    readonly enemies: Map<string, SimEnemy>;
    readonly partyManager: PartyManager;
  }): Promise<PartyReconnectResolution> {
    const colonIdx = input.activeRunInstanceId.indexOf(":");
    const derivedSimId =
      colonIdx > 0 ? input.activeRunInstanceId.slice(0, colonIdx) : input.activeRunInstanceId;
    const lockKey = input.partySessionId ?? derivedSimId;

    return this.runSerialized(lockKey, async () => {
      const check = await this.validateParticipantAndRoomAffinityLocked(input, derivedSimId);
      if (check.status === "WRONG_WORLD_ROOM") {
        // Hard room-affinity guard: DO NOT touch DungeonSimulation, PartyManager, or DB state!
        return {
          ok: false,
          code: "WRONG_WORLD_ROOM",
          reason: check.reason,
          targetRoomInstanceKey: check.targetRoomInstanceKey,
          simulationInstanceId: check.simulationInstanceId,
          partyId: check.partyId,
        };
      }
      if (check.status === "INVALID_OR_FAILED") {
        return {
          ok: false,
          code: "INVALID_OR_FAILED",
          reason: check.reason,
        };
      }

      const rec = check.session;
      this.storeRecovered(rec);

      // Idempotently rehydrate minimal Party context (never overwrites live online members!)
      input.partyManager.rehydratePartyForActiveDungeon({
        partyId: rec.partyId,
        leaderCharacterId: rec.leaderCharacterId,
        dungeonId: rec.dungeonId,
        simulationInstanceId: rec.simulationInstanceId,
        joinLocked: rec.joinLocked,
        members: rec.members,
      });

      // Idempotently restore or reuse the simulation instance strictly inside the matching WorldRoom!
      const instance = input.dungeonSim.restoreRecoveredPartyInstance({
        simulationInstanceId: rec.simulationInstanceId,
        dungeonId: rec.dungeonId,
        partyId: rec.partyId,
        leaderCharacterId: rec.leaderCharacterId,
        allowedCharacterIds: rec.allowedCharacterIds,
        joinedParticipants: rec.joinedParticipants.map((jp) => ({
          characterId: jp.characterId,
          dbInstanceId: jp.dbInstanceId,
        })),
        wavesCleared: rec.wavesCleared,
        bossDefeated: rec.bossDefeated,
        joinLocked: rec.joinLocked,
        startedAtMs: rec.startedAtMs,
        enemies: input.enemies,
      });

      return {
        ok: true,
        session: rec,
        instance,
        dbInstanceId: check.dbInstanceId,
      };
    });
  }

  private async validateParticipantAndRoomAffinityLocked(
    input: {
      readonly characterId: string;
      readonly activeRunId: string;
      readonly activeRunInstanceId: string;
      readonly partySessionId: string | null;
      readonly roomInstanceKey: string;
    },
    derivedSimId: string,
  ): Promise<PartyRoomAffinityCheckResult> {
    // Load authoritative PartyDungeonSession directly from PostgreSQL
    const rawSession = input.partySessionId
      ? await prisma.partyDungeonSession.findUnique({
          where: { id: input.partySessionId },
          include: {
            participants: {
              include: {
                dungeonCompletion: true,
                character: {
                  include: {
                    stats: true,
                    progression: true,
                    equipments: true,
                    quests: { select: { questId: true, state: true } },
                  },
                },
              },
            },
          },
        })
      : await prisma.partyDungeonSession.findUnique({
          where: { simulationInstanceId: derivedSimId },
          include: {
            participants: {
              include: {
                dungeonCompletion: true,
                character: {
                  include: {
                    stats: true,
                    progression: true,
                    equipments: true,
                    quests: { select: { questId: true, state: true } },
                  },
                },
              },
            },
          },
        });

    if (!rawSession) {
      await this.failSingleOrphanRun(
        input.characterId,
        input.activeRunId,
        input.activeRunInstanceId,
        "MISSING_PARTY_DUNGEON_SESSION",
      );
      return { status: "INVALID_OR_FAILED", reason: "MISSING_PARTY_DUNGEON_SESSION" };
    }

    if (rawSession.state !== DungeonRunState.ACTIVE) {
      this.evictRecovered(rawSession.simulationInstanceId, rawSession.partyId);
      await this.failSingleOrphanRun(
        input.characterId,
        input.activeRunId,
        input.activeRunInstanceId,
        `SESSION_NOT_ACTIVE_${rawSession.state}`,
      );
      return { status: "INVALID_OR_FAILED", reason: `SESSION_NOT_ACTIVE_${rawSession.state}` };
    }

    // Verify THIS character is genuinely a JOINED participant linked to THIS exact ACTIVE DungeonCompletion
    const me = rawSession.participants.find((p) => p.characterId === input.characterId);
    if (!me) {
      await this.failSingleOrphanRun(
        input.characterId,
        input.activeRunId,
        input.activeRunInstanceId,
        "CHARACTER_NOT_IN_SESSION",
      );
      return { status: "INVALID_OR_FAILED", reason: "CHARACTER_NOT_IN_SESSION" };
    }
    if (me.status !== PartyDungeonParticipantStatus.JOINED) {
      await this.failSingleOrphanRun(
        input.characterId,
        input.activeRunId,
        input.activeRunInstanceId,
        `PARTICIPANT_STATUS_${me.status}`,
      );
      return { status: "INVALID_OR_FAILED", reason: `PARTICIPANT_STATUS_${me.status}` };
    }
    if (
      me.dungeonCompletionId !== input.activeRunId ||
      me.dbInstanceId !== input.activeRunInstanceId
    ) {
      const released = await this.failCorruptedSessionAtomic(
        rawSession.id,
        rawSession.simulationInstanceId,
        "PARTICIPANT_RUN_MISMATCH",
      );
      console.warn(
        `[realtime:party-recovery] ATOMIC_FAIL_RECOVERY sessionId=${rawSession.id} simInstanceId=${rawSession.simulationInstanceId} reason=PARTICIPANT_RUN_MISMATCH releasedRuns=${released}`,
      );
      return { status: "INVALID_OR_FAILED", reason: "PARTICIPANT_RUN_MISMATCH" };
    }

    // Validate the entire session atomically (including Q1+Q6 unlocks and wave/boss invariants)
    const validation = this.validateRawSession(rawSession);
    if (!validation.ok) {
      const released = await this.failCorruptedSessionAtomic(
        rawSession.id,
        rawSession.simulationInstanceId,
        validation.reason,
      );
      console.warn(
        `[realtime:party-recovery] ATOMIC_FAIL_RECOVERY sessionId=${rawSession.id} simInstanceId=${rawSession.simulationInstanceId} reason=${validation.reason} releasedRuns=${released}`,
      );
      return { status: "INVALID_OR_FAILED", reason: validation.reason };
    }

    // Task 020-C-HF3: Enforce strict WorldRoom affinity against PostgreSQL `roomInstanceKey`!
    // NEVER mutate DB ACTIVE state and NEVER create a duplicate instance in the wrong shard!
    if (rawSession.roomInstanceKey !== input.roomInstanceKey) {
      console.log(
        `[realtime:party-recovery] ROOM_AFFINITY_MISMATCH char=${input.characterId.slice(0, 8)} requestedRoom=${input.roomInstanceKey} targetRoom=${rawSession.roomInstanceKey} simInstanceId=${rawSession.simulationInstanceId}`,
      );
      return {
        status: "WRONG_WORLD_ROOM",
        reason: "PARTY_DUNGEON_ROOM_MISMATCH",
        targetRoomInstanceKey: rawSession.roomInstanceKey,
        simulationInstanceId: rawSession.simulationInstanceId,
        partyId: rawSession.partyId,
      };
    }

    return {
      status: "MATCHED",
      session: validation.session,
      dbInstanceId: input.activeRunInstanceId,
    };
  }

  /**
   * Atomically transitions a corrupted / unrecoverable PartyDungeonSession AND all its participants
   * AND all their ACTIVE DungeonCompletion rows to FAILED in one PostgreSQL transaction.
   * Grants ZERO EXP, Gold, or Items, and ensures zero players are stuck with dangling ACTIVE runs.
   */
  public async failCorruptedSessionAtomic(
    sessionId: string,
    simulationInstanceId: string,
    reason: string,
  ): Promise<number> {
    const now = new Date();
    const releasedCount = await prisma.$transaction(async (tx) => {
      const session = await tx.partyDungeonSession.findUnique({
        where: { id: sessionId },
        include: { participants: true },
      });
      if (!session) return 0;

      const completionIds = session.participants
        .map((p) => p.dungeonCompletionId)
        .filter((id): id is string => Boolean(id));
      const dbInstanceIds = session.participants
        .map((p) => p.dbInstanceId)
        .filter((id): id is string => Boolean(id));

      await tx.partyDungeonSession.update({
        where: { id: session.id },
        data: {
          state: DungeonRunState.FAILED,
          completedAt: now,
          failureReason: reason.slice(0, 160),
        },
      });

      await tx.partyDungeonParticipant.updateMany({
        where: { sessionId: session.id },
        data: {
          status: PartyDungeonParticipantStatus.FAILED,
          exitedAt: now,
        },
      });

      const failedRuns = await tx.dungeonCompletion.updateMany({
        where: {
          state: DungeonRunState.ACTIVE,
          OR: [
            ...(completionIds.length > 0 ? [{ id: { in: completionIds } }] : []),
            ...(dbInstanceIds.length > 0 ? [{ instanceId: { in: dbInstanceIds } }] : []),
            { instanceId: { startsWith: `${simulationInstanceId}:` } },
          ],
        },
        data: {
          state: DungeonRunState.FAILED,
          completedAt: now,
        },
      });

      return failedRuns.count;
    });

    const cached = this.recoveredBySimId.get(simulationInstanceId);
    this.evictRecovered(simulationInstanceId, cached?.partyId);
    return releasedCount;
  }

  public notifySessionClosed(simulationInstanceId: string, partyId?: string | null): void {
    this.evictRecovered(simulationInstanceId, partyId ?? undefined);
  }

  private async failSingleOrphanRun(
    characterId: string,
    runId: string,
    instanceId: string,
    reason: string,
  ): Promise<void> {
    await prisma.dungeonCompletion.updateMany({
      where: {
        id: runId,
        characterId,
        state: DungeonRunState.ACTIVE,
      },
      data: {
        state: DungeonRunState.FAILED,
        completedAt: new Date(),
      },
    });
    console.warn(
      `[realtime:party-recovery] FAILED_ORPHAN_RUN char=${characterId.slice(0, 8)} instanceId=${instanceId} reason=${reason}`,
    );
  }

  private validateRawSession(raw: {
    readonly id: string;
    readonly partyId: string;
    readonly dungeonId: string;
    readonly leaderCharacterId: string;
    readonly simulationInstanceId: string;
    readonly roomInstanceKey: string;
    readonly state: DungeonRunState;
    readonly wavesCleared: number;
    readonly bossDefeated: boolean;
    readonly joinLocked: boolean;
    readonly startedAt: Date;
    readonly participants: readonly {
      readonly id: string;
      readonly characterId: string;
      readonly dungeonCompletionId: string | null;
      readonly dbInstanceId: string | null;
      readonly status: PartyDungeonParticipantStatus;
      readonly isLeader: boolean;
      readonly dungeonCompletion: {
        readonly id: string;
        readonly characterId: string;
        readonly instanceId: string;
        readonly dungeonId: string;
        readonly state: DungeonRunState;
        readonly wavesCleared: number;
        readonly bossDefeated: boolean;
      } | null;
      readonly character: {
        readonly id: string;
        readonly name: string;
        readonly mapId: string;
        readonly zoneId: string;
        readonly deletedAt: Date | null;
        readonly stats: {
          readonly str: number;
          readonly vit: number;
          readonly agi: number;
          readonly dex: number;
          readonly currentHp: number;
          readonly currentMp: number;
        } | null;
        readonly progression: { readonly level: number } | null;
        readonly equipments: readonly { readonly itemId: string }[];
        readonly quests: readonly { readonly questId: string; readonly state: string }[];
      } | null;
    }[];
  }): { readonly ok: true; readonly session: RecoveredPartyDungeonSession } | { readonly ok: false; readonly reason: string } {
    if (raw.state !== DungeonRunState.ACTIVE) {
      return { ok: false, reason: `SESSION_STATE_${raw.state}` };
    }
    if (!VALID_DUNGEON_IDS.has(raw.dungeonId)) {
      return { ok: false, reason: "INVALID_DUNGEON_ID" };
    }
    if (raw.wavesCleared < 0 || raw.wavesCleared > 3) {
      return { ok: false, reason: "INVALID_WAVES_CLEARED" };
    }

    const joinedRows = raw.participants.filter(
      (p) => p.status === PartyDungeonParticipantStatus.JOINED,
    );
    if (joinedRows.length === 0) {
      return { ok: false, reason: "NO_JOINED_PARTICIPANTS" };
    }

    const leaderRow = raw.participants.find((p) => p.characterId === raw.leaderCharacterId);
    if (!leaderRow || !leaderRow.character || leaderRow.character.deletedAt !== null) {
      return { ok: false, reason: "MISSING_OR_DELETED_LEADER" };
    }

    let reconciledWaves = raw.wavesCleared;
    let reconciledBossDefeated = raw.bossDefeated;
    const joinedParticipants: {
      readonly characterId: string;
      readonly dbInstanceId: string;
      readonly dungeonCompletionId: string;
    }[] = [];

    for (const p of joinedRows) {
      if (!p.character || p.character.deletedAt !== null) {
        return { ok: false, reason: `DELETED_PARTICIPANT_${p.characterId.slice(0, 8)}` };
      }
      if (!p.dungeonCompletionId || !p.dbInstanceId || !p.dungeonCompletion) {
        return { ok: false, reason: `MISSING_COMPLETION_LINK_${p.characterId.slice(0, 8)}` };
      }
      const run = p.dungeonCompletion;
      if (
        run.characterId !== p.characterId ||
        run.instanceId !== p.dbInstanceId ||
        run.dungeonId !== raw.dungeonId ||
        run.state !== DungeonRunState.ACTIVE
      ) {
        return { ok: false, reason: `MISMATCHED_OR_INACTIVE_RUN_${p.characterId.slice(0, 8)}` };
      }
      const unlock = evaluateDungeonUnlockStatus(
        raw.dungeonId,
        p.character.quests.map((q) => ({
          questId: q.questId,
          state: q.state as QuestStateDTO,
        })),
      );
      if (!unlock.unlocked) {
        return { ok: false, reason: `PARTICIPANT_LOCKED_${p.characterId.slice(0, 8)}` };
      }

      reconciledWaves = Math.max(reconciledWaves, run.wavesCleared);
      reconciledBossDefeated = reconciledBossDefeated || run.bossDefeated;
      joinedParticipants.push({
        characterId: p.characterId,
        dbInstanceId: p.dbInstanceId,
        dungeonCompletionId: p.dungeonCompletionId,
      });
    }

    if (reconciledBossDefeated && reconciledWaves < 3) {
      return { ok: false, reason: "CORRUPTED_BOSS_DEFEATED_BEFORE_WAVES" };
    }

    // Only restore JOINED members + ALLOWED members (only when not joinLocked). Never EXITED/FAILED!
    const eligiblePartyRows = raw.participants.filter(
      (p) =>
        p.character &&
        p.character.deletedAt === null &&
        (p.status === PartyDungeonParticipantStatus.JOINED ||
          (!raw.joinLocked && p.status === PartyDungeonParticipantStatus.ALLOWED)),
    );

    const members: RecoveredPartyMemberSnapshot[] = eligiblePartyRows.map((p) => {
      const ch = p.character!;
      const stats = ch.stats ?? { str: 10, vit: 10, agi: 10, dex: 10, currentHp: 100, currentMp: 100 };
      const finalStats = computeSimFinalStats(
        stats,
        ch.equipments.map((e) => e.itemId),
      );
      return {
        characterId: ch.id,
        name: ch.name,
        level: ch.progression?.level ?? 1,
        mapId: ch.mapId,
        zoneId: ch.zoneId,
        instanceKey: raw.roomInstanceKey,
        hp: Math.min(finalStats.maxHp, stats.currentHp),
        maxHp: finalStats.maxHp,
        mp: Math.min(finalStats.maxMp, stats.currentMp),
        maxMp: finalStats.maxMp,
        isLeader: p.isLeader || ch.id === raw.leaderCharacterId,
        status: p.status,
        dbInstanceId: p.dbInstanceId,
        dungeonCompletionId: p.dungeonCompletionId,
      };
    });

    const allowedCharacterIds = members.map((m) => m.characterId);

    return {
      ok: true,
      session: {
        sessionId: raw.id,
        partyId: raw.partyId,
        dungeonId: raw.dungeonId,
        leaderCharacterId: raw.leaderCharacterId,
        simulationInstanceId: raw.simulationInstanceId,
        roomInstanceKey: raw.roomInstanceKey,
        wavesCleared: reconciledWaves,
        bossDefeated: reconciledBossDefeated,
        joinLocked: raw.joinLocked || reconciledWaves > 0 || reconciledBossDefeated,
        startedAtMs: raw.startedAt.getTime(),
        allowedCharacterIds,
        joinedParticipants,
        members,
      },
    };
  }

  private storeRecovered(rec: RecoveredPartyDungeonSession): void {
    this.recoveredBySimId.set(rec.simulationInstanceId, rec);
    this.recoveredByPartyId.set(rec.partyId, rec);
  }

  private evictRecovered(simulationInstanceId: string, partyId?: string): void {
    this.recoveredBySimId.delete(simulationInstanceId);
    if (partyId) {
      this.recoveredByPartyId.delete(partyId);
    }
  }

  private async runSerialized<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.inFlightSessionLocks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.catch(() => {}).then(() => gate);
    this.inFlightSessionLocks.set(key, chained);

    await prev.catch(() => {});
    try {
      return await fn();
    } finally {
      release();
      if (this.inFlightSessionLocks.get(key) === chained) {
        this.inFlightSessionLocks.delete(key);
      }
    }
  }
}

export const sharedPartyDungeonRecoveryService = new PartyDungeonRecoveryService();
