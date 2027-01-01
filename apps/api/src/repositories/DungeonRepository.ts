import crypto from "node:crypto";
import { DungeonRunState, Prisma, prisma } from "@infinite-realm/database";
import {
  evaluateDungeonUnlockStatus,
  type QuestStateDTO,
} from "@infinite-realm/shared";
import { applyExpGain, SERVER_DUNGEON_CATALOG } from "../config/gameCatalog.js";
import { AppError } from "../utils/errors.js";
import type { DbClient } from "./CharacterRepository.js";
import { InventoryRepository } from "./InventoryRepository.js";
import { QuestRepository } from "./QuestRepository.js";

export interface ServerDungeonRuntimeState {
  readonly instanceId: string;
  readonly characterId: string;
  readonly dungeonId: string;
  currentWaveNumber: number;
  remainingByPreset: Record<string, number>;
  wavesVerifiedCount: number;
  bossRemaining: number;
  bossDefeated: boolean;
}

export interface PersistedDungeonRunSnapshot {
  readonly instanceId: string;
  readonly characterId: string;
  readonly dungeonId: string;
  readonly state: DungeonRunState;
  readonly wavesCleared: number;
  readonly bossDefeated: boolean;
}

/**
 * Server-owned authoritative Dungeon wave & boss combat state tracker (Task 014-A / 020-C-HF).
 * Prevents clients from forging wave-clear or completion proofs without verified kills.
 * Reconciles deterministically against PostgreSQL `dungeon_completions` via `syncFromDb()` /
 * `hydrateFromPersistedRun()` so server restarts recover wave/boss/instanceId state and stale
 * in-memory entries can NEVER diverge from PostgreSQL.
 */
class ServerDungeonStateRegistry {
  private readonly instances = new Map<string, ServerDungeonRuntimeState>();

  public initialize(instanceId: string, characterId: string, dungeonId: string): void {
    const spec = SERVER_DUNGEON_CATALOG[dungeonId];
    if (!spec || spec.waves.length === 0) {
      return;
    }
    // Remove any older instance for this character
    for (const [id, st] of this.instances.entries()) {
      if (st.characterId === characterId) {
        this.instances.delete(id);
      }
    }
    const firstWave = spec.waves[0];
    if (!firstWave) {
      return;
    }
    this.instances.set(instanceId, {
      instanceId,
      characterId,
      dungeonId,
      currentWaveNumber: firstWave.waveNumber,
      remainingByPreset: { ...firstWave.enemies },
      wavesVerifiedCount: 0,
      bossRemaining: 1,
      bossDefeated: false,
    });
  }

  /**
   * Reconstructs or reconciles an in-memory runtime state directly from a persisted
   * PostgreSQL `dungeon_completions` row (Task 020-C-HF restart recovery & drift prevention).
   */
  public hydrateFromPersistedRun(
    run: PersistedDungeonRunSnapshot,
  ): ServerDungeonRuntimeState | null {
    if (run.state !== DungeonRunState.ACTIVE) {
      this.instances.delete(run.instanceId);
      return null;
    }
    const spec = SERVER_DUNGEON_CATALOG[run.dungeonId];
    if (!spec || spec.waves.length === 0) {
      this.instances.delete(run.instanceId);
      return null;
    }

    const clampedWaves = Math.max(0, Math.min(spec.totalWaves, run.wavesCleared));
    const persistedBossDefeated = clampedWaves >= spec.totalWaves && Boolean(run.bossDefeated);

    // If an in-memory entry already matches the persisted milestone, preserve intra-wave progress
    const existing = this.instances.get(run.instanceId);
    if (
      existing &&
      existing.characterId === run.characterId &&
      existing.dungeonId === run.dungeonId &&
      existing.wavesVerifiedCount === clampedWaves &&
      existing.bossDefeated === persistedBossDefeated
    ) {
      return existing;
    }

    // Evict any stale instances for this character before rebuilding from PostgreSQL truth
    for (const [id, st] of this.instances.entries()) {
      if (st.characterId === run.characterId) {
        this.instances.delete(id);
      }
    }

    const nextWave =
      clampedWaves < spec.totalWaves
        ? spec.waves.find((w) => w.waveNumber === clampedWaves + 1)
        : undefined;

    const hydrated: ServerDungeonRuntimeState = {
      instanceId: run.instanceId,
      characterId: run.characterId,
      dungeonId: run.dungeonId,
      currentWaveNumber: nextWave ? nextWave.waveNumber : spec.totalWaves,
      remainingByPreset: nextWave ? { ...nextWave.enemies } : {},
      wavesVerifiedCount: clampedWaves,
      bossRemaining: persistedBossDefeated ? 0 : 1,
      bossDefeated: persistedBossDefeated,
    };

    this.instances.set(run.instanceId, hydrated);
    return hydrated;
  }

  /**
   * Authoritatively syncs `instanceId` against PostgreSQL.
   * - If the run is missing, belongs to another character, or is no longer ACTIVE in DB,
   *   evicts any stale in-memory entry and returns `null`.
   * - If RAM was wiped by a server restart or drifted behind DB, reconstructs deterministically.
   */
  public async syncFromDb(
    instanceId: string,
    characterId: string,
    db: DbClient = prisma,
  ): Promise<ServerDungeonRuntimeState | null> {
    const run = await db.dungeonCompletion.findUnique({
      where: { instanceId },
      select: {
        instanceId: true,
        characterId: true,
        dungeonId: true,
        state: true,
        wavesCleared: true,
        bossDefeated: true,
      },
    });
    if (!run || run.characterId !== characterId || run.state !== DungeonRunState.ACTIVE) {
      this.instances.delete(instanceId);
      return null;
    }
    return this.hydrateFromPersistedRun(run);
  }

  public get(instanceId: string): ServerDungeonRuntimeState | undefined {
    return this.instances.get(instanceId);
  }

  public clearAllForTest(): void {
    this.instances.clear();
  }

  public recordVerifiedKill(
    instanceId: string,
    characterId: string,
    enemyPreset: string,
  ): { readonly waveCleared?: number; readonly bossDefeated?: boolean } {
    const state = this.instances.get(instanceId);
    if (!state || state.characterId !== characterId) {
      throw new AppError(403, "INVALID_DUNGEON_INSTANCE", "Phiên Dungeon không hoạt động trên server.");
    }
    const spec = SERVER_DUNGEON_CATALOG[state.dungeonId];
    if (!spec) {
      throw new AppError(404, "DUNGEON_NOT_FOUND", "Không tìm thấy cấu hình Dungeon.");
    }

    // If all waves cleared, only the Boss remains
    if (state.wavesVerifiedCount >= spec.totalWaves) {
      if (enemyPreset !== spec.bossPreset) {
        throw new AppError(409, "UNEXPECTED_DUNGEON_ENEMY", "Tất cả đợt quái đã xong, chỉ còn Boss.");
      }
      if (state.bossRemaining <= 0) {
        throw new AppError(409, "BOSS_ALREADY_DEFEATED", "Boss của phiên Dungeon này đã bị hạ gục.");
      }
      state.bossRemaining -= 1;
      state.bossDefeated = true;
      return { bossDefeated: true };
    }

    const remaining = state.remainingByPreset[enemyPreset] ?? 0;
    if (remaining <= 0) {
      throw new AppError(
        409,
        "UNEXPECTED_WAVE_ENEMY",
        `Đợt ${state.currentWaveNumber} không còn quái loại "${enemyPreset}".`,
      );
    }
    state.remainingByPreset[enemyPreset] = remaining - 1;

    const totalLeft = Object.values(state.remainingByPreset).reduce((sum, n) => sum + n, 0);
    if (totalLeft === 0) {
      const clearedWave = state.currentWaveNumber;
      state.wavesVerifiedCount = clearedWave;
      const nextWave = spec.waves.find((w) => w.waveNumber === clearedWave + 1);
      if (nextWave) {
        state.currentWaveNumber = nextWave.waveNumber;
        state.remainingByPreset = { ...nextWave.enemies };
      } else {
        state.remainingByPreset = {};
      }
      return { waveCleared: clearedWave };
    }

    return {};
  }

  public isWaveVerifiedCleared(instanceId: string, characterId: string, waveNumber: number): boolean {
    const state = this.instances.get(instanceId);
    return Boolean(state && state.characterId === characterId && state.wavesVerifiedCount >= waveNumber);
  }

  public isBossVerifiedDefeated(instanceId: string, characterId: string): boolean {
    const state = this.instances.get(instanceId);
    const spec = state ? SERVER_DUNGEON_CATALOG[state.dungeonId] : undefined;
    return Boolean(
      state &&
        spec &&
        state.characterId === characterId &&
        state.wavesVerifiedCount >= spec.totalWaves &&
        state.bossDefeated,
    );
  }

  public remove(instanceId: string): void {
    this.instances.delete(instanceId);
  }
}

export const serverDungeonStateRegistry = new ServerDungeonStateRegistry();

export class DungeonRepository {
  private readonly inventoryRepo = new InventoryRepository();
  private readonly questRepo = new QuestRepository();

  public async listProgress(characterId: string, db: DbClient = prisma) {
    return db.dungeonProgress.findMany({
      where: { characterId },
    });
  }

  /**
   * Server-issued dungeon run start (Task 014-A / Task 020-C / Task 020-C-HF):
   * - Executes atomically inside a PostgreSQL transaction with row-level `FOR UPDATE` lock on `characters`.
   * - Strictly verifies Dungeon Unlock prerequisites directly from PostgreSQL (Q1 complete + Q6 active/complete/claimed).
   * - Enforces at most ONE ACTIVE run per character via both locked check AND PostgreSQL partial unique index
   *   (`dungeon_completions_character_id_active_unique`, mapping P2002 -> 409 DUNGEON_ALREADY_ACTIVE).
   * - Creates/upserts DungeonProgress and creates an authoritative ACTIVE DungeonCompletion.
   */
  public async startRun(
    characterId: string,
    dungeonId: string,
    db?: DbClient,
  ): Promise<{ readonly instanceId: string; readonly dungeonId: string }> {
    const spec = SERVER_DUNGEON_CATALOG[dungeonId];
    if (!spec) {
      throw new AppError(404, "DUNGEON_NOT_FOUND", `Dungeon "${dungeonId}" không tồn tại.`);
    }

    const executeInTx = async (
      tx: DbClient,
    ): Promise<{ readonly instanceId: string; readonly dungeonId: string }> => {
      // 0. Always acquire PostgreSQL row-level lock on character row (safe/re-entrant if caller already locked)
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM characters
        WHERE id = ${characterId}::uuid AND deleted_at IS NULL
        FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      // 1. Server-authoritative Dungeon Unlock gate strictly from PostgreSQL (never trusts client)
      await this.questRepo.ensureCatalogQuestsForCharacter(characterId, tx);
      const questRows = await tx.characterQuest.findMany({
        where: { characterId },
        select: { questId: true, state: true },
      });
      const unlock = evaluateDungeonUnlockStatus(
        dungeonId,
        questRows.map((q) => ({ questId: q.questId, state: q.state as QuestStateDTO })),
      );
      if (!unlock.unlocked) {
        throw new AppError(403, "DUNGEON_LOCKED", unlock.message);
      }

      // 2. Reject entering the dungeon twice in the same active run (under row lock + DB partial unique index)
      const existingActive = await tx.dungeonCompletion.findFirst({
        where: { characterId, state: DungeonRunState.ACTIVE },
      });
      if (existingActive) {
        throw new AppError(
          409,
          "DUNGEON_ALREADY_ACTIVE",
          "Bạn đang ở trong một phiên Dungeon chưa kết thúc. Không thể vào Dungeon hai lần cùng một lượt.",
        );
      }

      const progress = await tx.dungeonProgress.upsert({
        where: { characterId_dungeonId: { characterId, dungeonId } },
        update: {},
        create: { characterId, dungeonId, completionCount: 0 },
      });

      const instanceId = `dng_srv_${crypto.randomBytes(12).toString("hex")}`;
      try {
        await tx.dungeonCompletion.create({
          data: {
            dungeonProgressId: progress.id,
            characterId,
            instanceId,
            dungeonId,
            state: DungeonRunState.ACTIVE,
            wavesCleared: 0,
            bossDefeated: false,
          },
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          throw new AppError(
            409,
            "DUNGEON_ALREADY_ACTIVE",
            "Bạn đang ở trong một phiên Dungeon chưa kết thúc. Không thể vào Dungeon hai lần cùng một lượt.",
          );
        }
        throw err;
      }

      serverDungeonStateRegistry.initialize(instanceId, characterId, dungeonId);

      return { instanceId, dungeonId };
    };

    if (db) {
      return executeInTx(db);
    }
    return prisma.$transaction((tx) => executeInTx(tx));
  }

  /**
   * Persists server-verified Boss defeat inside PostgreSQL while the run is still ACTIVE,
   * ensuring restart recovery between Boss kill and `completeRun()` preserves exact Boss state.
   */
  public async recordBossDefeat(
    characterId: string,
    instanceId: string,
    db: DbClient = prisma,
  ): Promise<void> {
    const run = await db.dungeonCompletion.findUnique({ where: { instanceId } });
    if (!run || run.characterId !== characterId || run.state !== DungeonRunState.ACTIVE) {
      throw new AppError(403, "INVALID_DUNGEON_RUN", "Phiên Dungeon không hợp lệ hoặc không thuộc nhân vật này.");
    }
    const spec = SERVER_DUNGEON_CATALOG[run.dungeonId];
    if (!spec || run.wavesCleared < spec.totalWaves) {
      throw new AppError(
        409,
        "WAVES_INCOMPLETE",
        `Không thể xác nhận hạ gục Boss khi mới xong ${run.wavesCleared}/${spec?.totalWaves ?? 3} đợt quái.`,
      );
    }
    if (run.bossDefeated) {
      return;
    }
    await db.dungeonCompletion.update({
      where: { id: run.id },
      data: { bossDefeated: true },
    });
  }

  /**
   * Records server-verified wave progression for an active server-issued instanceId.
   * Rejects forged or out-of-order jumps (must advance step by step: 1 -> 2 -> 3).
   */
  public async recordWaveClear(
    characterId: string,
    instanceId: string,
    waveNumber: number,
    db: DbClient = prisma,
  ): Promise<void> {
    const run = await db.dungeonCompletion.findUnique({ where: { instanceId } });
    if (!run || run.characterId !== characterId || run.state !== DungeonRunState.ACTIVE) {
      throw new AppError(403, "INVALID_DUNGEON_RUN", "Phiên Dungeon không hợp lệ hoặc không thuộc nhân vật này.");
    }
    const spec = SERVER_DUNGEON_CATALOG[run.dungeonId];
    if (!spec || waveNumber !== run.wavesCleared + 1 || waveNumber > spec.totalWaves) {
      throw new AppError(
        409,
        "INVALID_WAVE_SEQUENCE",
        `Thứ tự đợt quái không hợp lệ (cần đợt ${run.wavesCleared + 1}, nhận được ${waveNumber}).`,
      );
    }

    await db.dungeonCompletion.update({
      where: { id: run.id },
      data: { wavesCleared: waveNumber },
    });
  }

  /**
   * Completes a Dungeon run ONLY if:
   * - instanceId was issued by server and belongs to characterId
   * - state is currently ACTIVE
   * - all required waves (3/3) have already been cleared in sequence!
   * Prevents client from arbitrarily declaring Boss dead or Dungeon completed without progressing waves.
   */
  public async completeRun(
    characterId: string,
    instanceId: string,
    db: DbClient = prisma,
  ): Promise<{ readonly completionTimeSeconds: number }> {
    const run = await db.dungeonCompletion.findUnique({ where: { instanceId } });
    if (!run || run.characterId !== characterId) {
      throw new AppError(403, "INVALID_DUNGEON_RUN", "Không tìm thấy phiên Dungeon hợp lệ.");
    }
    if (run.state !== DungeonRunState.ACTIVE) {
      throw new AppError(409, "DUNGEON_NOT_ACTIVE", `Phiên Dungeon đã ở trạng thái ${run.state}.`);
    }

    const spec = SERVER_DUNGEON_CATALOG[run.dungeonId];
    if (!spec || run.wavesCleared < spec.totalWaves) {
      throw new AppError(
        409,
        "WAVES_INCOMPLETE",
        `Không thể hoàn thành Dungeon khi mới xong ${run.wavesCleared}/${spec?.totalWaves ?? 3} đợt quái.`,
      );
    }

    const now = new Date();
    const elapsedSeconds = Math.max(1, Math.round((now.getTime() - run.startedAt.getTime()) / 1000));

    await db.dungeonCompletion.update({
      where: { id: run.id },
      data: {
        state: DungeonRunState.COMPLETED,
        bossDefeated: true,
        completionTimeSeconds: elapsedSeconds,
        completedAt: now,
      },
    });

    const prog = await db.dungeonProgress.findUnique({ where: { id: run.dungeonProgressId } });
    const nextBest =
      prog?.bestTimeSeconds != null
        ? Math.min(prog.bestTimeSeconds, elapsedSeconds)
        : elapsedSeconds;

    await db.dungeonProgress.update({
      where: { id: run.dungeonProgressId },
      data: {
        completionCount: { increment: 1 },
        bestTimeSeconds: nextBest,
        lastCompletedAt: now,
      },
    });

    return { completionTimeSeconds: elapsedSeconds };
  }

  /**
   * Atomically claims Dungeon completion rewards using conditional updateMany guard.
   * Impossible to claim twice; rolls back completely if Inventory is full.
   */
  public async claimRewardAtomic(
    characterId: string,
    instanceId: string,
    db: DbClient = prisma,
  ): Promise<void> {
    const run = await db.dungeonCompletion.findUnique({ where: { instanceId } });
    if (!run || run.characterId !== characterId) {
      throw new AppError(403, "INVALID_DUNGEON_RUN", "Phiên Dungeon không hợp lệ.");
    }
    const spec = SERVER_DUNGEON_CATALOG[run.dungeonId];
    if (!spec) {
      throw new AppError(404, "DUNGEON_NOT_FOUND", "Không tìm thấy cấu hình Dungeon.");
    }

    const guard = await db.dungeonCompletion.updateMany({
      where: {
        id: run.id,
        characterId,
        state: DungeonRunState.COMPLETED,
        rewardClaimed: false,
      },
      data: {
        rewardClaimed: true,
        rewardClaimedAt: new Date(),
      },
    });

    if (guard.count === 0) {
      throw new AppError(
        409,
        "DUNGEON_REWARD_ALREADY_CLAIMED",
        "Phần thưởng Dungeon chưa đủ điều kiện hoặc đã được nhận trước đó.",
      );
    }

    // 1. Add all server-defined dungeon items (rolls back entire transaction if bag full!)
    for (const item of spec.rewards.items) {
      await this.inventoryRepo.addItemStrict(characterId, item.itemId, item.quantity, undefined, db);
    }

    // 2. Grant server-defined Gold
    await db.character.update({
      where: { id: characterId },
      data: {
        gold: { increment: spec.rewards.gold },
        version: { increment: 1 },
      },
    });

    // 3. Grant server-defined EXP
    const prog = await db.characterProgression.findUnique({ where: { characterId } });
    if (prog) {
      const next = applyExpGain(prog.level, prog.exp, prog.attributePoints, spec.rewards.exp);
      await db.characterProgression.update({
        where: { characterId },
        data: {
          level: next.level,
          exp: next.exp,
          attributePoints: next.attributePoints,
          unlockedSkillIds: next.unlockedSkillIds,
        },
      });
    }
  }
}
