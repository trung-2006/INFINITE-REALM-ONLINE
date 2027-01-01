import { DungeonRunState, prisma } from "@infinite-realm/database";
import type { FullCharacterSnapshotDTO } from "@infinite-realm/shared";
import {
  applyExpGain,
  rollServerLootForEnemy,
  SERVER_DUNGEON_CATALOG,
  SERVER_ENEMY_EXP_BY_PRESET,
  SERVER_NPC_CATALOG,
} from "../config/gameCatalog.js";
import { CharacterRepository } from "../repositories/CharacterRepository.js";
import {
  DungeonRepository,
  serverDungeonStateRegistry,
} from "../repositories/DungeonRepository.js";
import { InventoryRepository } from "../repositories/InventoryRepository.js";
import { QuestRepository } from "../repositories/QuestRepository.js";
import { PlayerLoadService } from "../services/PlayerLoadService.js";
import { AppError } from "../utils/errors.js";
import type {
  IAuthoritativeGameplaySink,
  VerifiedDungeonCompletionInput,
  VerifiedDungeonWaveClearInput,
  VerifiedEnemyKillInput,
  VerifiedEnemyKillResult,
  VerifiedLootGrantInput,
  VerifiedNpcInteractionInput,
} from "./IAuthoritativeGameplaySink.js";
import { assertTrustedServerContext, type TrustedServerContext } from "./TrustedServerContext.js";

/**
 * Server-Only Authoritative Gameplay Event Service (Task 014-A).
 *
 * Implements IAuthoritativeGameplaySink for trusted server callers (future Colyseus rooms
 * and verified internal server runtimes). Every method:
 *  1. Enforces assertTrustedServerContext(ctx) (unforgeable Symbol brand).
 *  2. Executes inside an ACID prisma.$transaction(...) with PostgreSQL FOR UPDATE row lock.
 *  3. Looks up EXP, loot tables, quest objectives, and dungeon wave definitions strictly
 *     from server-owned gameCatalog.ts (NEVER trusting client itemId/quantity/EXP/delta).
 */
export class ServerGameplayAuthorityService implements IAuthoritativeGameplaySink {
  private readonly characterRepo = new CharacterRepository();
  private readonly inventoryRepo = new InventoryRepository();
  private readonly questRepo = new QuestRepository();
  private readonly dungeonRepo = new DungeonRepository();
  private readonly loadService = new PlayerLoadService();

  /** Tracks processed killEventIds per process to prevent duplicate reward replay. */
  private readonly processedKillEventIds = new Set<string>();

  public async recordVerifiedEnemyKill(
    ctx: TrustedServerContext,
    input: VerifiedEnemyKillInput,
  ): Promise<VerifiedEnemyKillResult> {
    assertTrustedServerContext(ctx);

    const expReward = SERVER_ENEMY_EXP_BY_PRESET[input.enemyPreset];
    if (!expReward) {
      throw new AppError(400, "INVALID_ENEMY_PRESET", `Loại quái "${input.enemyPreset}" không hợp lệ.`);
    }

    const dedupeKey = `${input.characterId}:${input.enemyInstanceId}:${ctx.eventId}`;
    if (this.processedKillEventIds.has(dedupeKey)) {
      throw new AppError(409, "DUPLICATE_KILL_EVENT", "Sự kiện tiêu diệt quái này đã được xử lý.");
    }

    return prisma.$transaction(async (tx) => {
      const locked = await this.characterRepo.lockCharacterRow(input.characterId, tx);
      if (!locked) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const prog = await tx.characterProgression.findUnique({
        where: { characterId: input.characterId },
      });
      if (!prog) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Không tìm thấy tiến trình nhân vật.");
      }

      // 1. Grant server-defined EXP & recalculate level/attribute points/skill unlocks
      const next = applyExpGain(prog.level, prog.exp, prog.attributePoints, expReward);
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

      // 2. Advance active KILL_ENEMY (and DEFEAT_BOSS when boss) quest objectives strictly from server event
      await this.questRepo.applyVerifiedGameplayEvent(
        input.characterId,
        { type: "KILL_ENEMY", enemyPreset: input.enemyPreset, count: 1 },
        tx,
      );
      if (input.enemyPreset === "ancient_ruin_guardian_boss") {
        await this.questRepo.applyVerifiedGameplayEvent(
          input.characterId,
          { type: "DEFEAT_BOSS", bossPreset: input.enemyPreset, count: 1 },
          tx,
        );
      }

      // 3. Roll server-defined loot table & add into inventory inside the SAME transaction
      //    If inventory is full for a particular drop, record it as dropped rather than rolling back EXP.
      const rolledDrops = rollServerLootForEnemy(input.enemyPreset, input.rng);
      const lootGranted: { itemId: string; quantity: number }[] = [];
      const lootDroppedDueToFullBag: { itemId: string; quantity: number }[] = [];

      for (const drop of rolledDrops) {
        try {
          await this.inventoryRepo.addItemStrict(
            input.characterId,
            drop.itemId,
            drop.quantity,
            { source: "SERVER_LOOT", enemyPreset: input.enemyPreset, eventId: ctx.eventId },
            tx,
          );
          lootGranted.push(drop);
          // Verified loot advances active COLLECT_ITEM quest objectives (Quest/Dungeon rewards NEVER do!)
          await this.questRepo.applyVerifiedGameplayEvent(
            input.characterId,
            { type: "COLLECT_ITEM", itemId: drop.itemId, count: drop.quantity },
            tx,
          );
        } catch (err) {
          if (err instanceof AppError && err.code === "INVENTORY_FULL") {
            lootDroppedDueToFullBag.push(drop);
          } else {
            throw err;
          }
        }
      }

      // 4. If inside a server-managed Dungeon instance, reconcile registry against PostgreSQL first
      //    (recovers across API restarts & evicts stale entries), then advance wave / boss state.
      let dungeonWaveCleared: number | undefined;
      let dungeonBossDefeated: boolean | undefined;

      if (input.dungeonInstanceId) {
        const synced = await serverDungeonStateRegistry.syncFromDb(
          input.dungeonInstanceId,
          input.characterId,
          tx,
        );
        if (!synced) {
          throw new AppError(
            403,
            "INVALID_DUNGEON_INSTANCE",
            "Phiên Dungeon không hoạt động trên server hoặc database.",
          );
        }
        const outcome = serverDungeonStateRegistry.recordVerifiedKill(
          input.dungeonInstanceId,
          input.characterId,
          input.enemyPreset,
        );
        if (outcome.waveCleared !== undefined) {
          await this.dungeonRepo.recordWaveClear(
            input.characterId,
            input.dungeonInstanceId,
            outcome.waveCleared,
            tx,
          );
          dungeonWaveCleared = outcome.waveCleared;
        }
        if (outcome.bossDefeated) {
          await this.dungeonRepo.recordBossDefeat(
            input.characterId,
            input.dungeonInstanceId,
            tx,
          );
          dungeonBossDefeated = true;
        }
      }

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });

      this.processedKillEventIds.add(dedupeKey);
      const record = await this.characterRepo.findFullByIdInternal(input.characterId, tx);
      if (!record) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      return {
        expGranted: expReward,
        lootGranted,
        lootDroppedDueToFullBag,
        dungeonWaveCleared,
        dungeonBossDefeated,
        character: this.loadService.mapRecordToDTO(record),
      };
    });
  }

  public async grantVerifiedLoot(
    ctx: TrustedServerContext,
    input: VerifiedLootGrantInput,
  ): Promise<{
    readonly granted: readonly { readonly itemId: string; readonly quantity: number }[];
    readonly character: FullCharacterSnapshotDTO;
  }> {
    assertTrustedServerContext(ctx);

    if (!SERVER_ENEMY_EXP_BY_PRESET[input.sourceEnemyPreset]) {
      throw new AppError(400, "INVALID_LOOT_SOURCE", "Nguồn loot không tồn tại trong server catalog.");
    }
    const dedupeKey = `loot:${input.characterId}:${input.killEventId}`;
    if (this.processedKillEventIds.has(dedupeKey)) {
      throw new AppError(409, "DUPLICATE_LOOT_GRANT", "Loot của sự kiện này đã được cấp trước đó.");
    }

    const rolled = rollServerLootForEnemy(input.sourceEnemyPreset, input.rng);

    return prisma.$transaction(async (tx) => {
      const locked = await this.characterRepo.lockCharacterRow(input.characterId, tx);
      if (!locked) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      for (const drop of rolled) {
        await this.inventoryRepo.addItemStrict(
          input.characterId,
          drop.itemId,
          drop.quantity,
          { source: "SERVER_LOOT", enemyPreset: input.sourceEnemyPreset, killEventId: input.killEventId },
          tx,
        );
        await this.questRepo.applyVerifiedGameplayEvent(
          input.characterId,
          { type: "COLLECT_ITEM", itemId: drop.itemId, count: drop.quantity },
          tx,
        );
      }

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });

      this.processedKillEventIds.add(dedupeKey);
      const record = await this.characterRepo.findFullByIdInternal(input.characterId, tx);
      if (!record) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      return {
        granted: rolled,
        character: this.loadService.mapRecordToDTO(record),
      };
    });
  }

  public async recordVerifiedNpcInteraction(
    ctx: TrustedServerContext,
    input: VerifiedNpcInteractionInput,
  ): Promise<FullCharacterSnapshotDTO> {
    assertTrustedServerContext(ctx);

    const npc = SERVER_NPC_CATALOG[input.npcId];
    if (!npc) {
      throw new AppError(404, "NPC_NOT_FOUND", `NPC "${input.npcId}" không tồn tại.`);
    }

    return prisma.$transaction(async (tx) => {
      const locked = await this.characterRepo.lockCharacterRow(input.characterId, tx);
      if (!locked) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      await this.questRepo.applyVerifiedGameplayEvent(
        input.characterId,
        { type: "TALK_TO_NPC", npcId: npc.id },
        tx,
      );

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });

      const record = await this.characterRepo.findFullByIdInternal(input.characterId, tx);
      if (!record) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }
      return this.loadService.mapRecordToDTO(record);
    });
  }

  public async recordVerifiedDungeonWaveClear(
    ctx: TrustedServerContext,
    input: VerifiedDungeonWaveClearInput,
  ): Promise<{ readonly instanceId: string; readonly wavesCleared: number }> {
    assertTrustedServerContext(ctx);

    return prisma.$transaction(async (tx) => {
      const locked = await this.characterRepo.lockCharacterRow(input.characterId, tx);
      if (!locked) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const run = await tx.dungeonCompletion.findUnique({ where: { instanceId: input.instanceId } });
      if (!run || run.characterId !== input.characterId || run.state !== DungeonRunState.ACTIVE) {
        serverDungeonStateRegistry.remove(input.instanceId);
        throw new AppError(403, "INVALID_DUNGEON_RUN", "Phiên Dungeon không hợp lệ.");
      }

      const synced = serverDungeonStateRegistry.hydrateFromPersistedRun(run);
      if (!synced || synced.wavesVerifiedCount < input.waveNumber) {
        throw new AppError(
          409,
          "WAVE_NOT_VERIFIED_CLEARED",
          `Server xác minh đợt ${input.waveNumber} chưa tiêu diệt hết quái.`,
        );
      }

      if (run.wavesCleared >= input.waveNumber) {
        return { instanceId: input.instanceId, wavesCleared: run.wavesCleared };
      }

      await this.dungeonRepo.recordWaveClear(
        input.characterId,
        input.instanceId,
        input.waveNumber,
        tx,
      );

      return { instanceId: input.instanceId, wavesCleared: input.waveNumber };
    });
  }

  public async completeVerifiedDungeonRun(
    ctx: TrustedServerContext,
    input: VerifiedDungeonCompletionInput,
  ): Promise<{
    readonly instanceId: string;
    readonly completionTimeSeconds: number;
    readonly character: FullCharacterSnapshotDTO;
  }> {
    assertTrustedServerContext(ctx);

    return prisma.$transaction(async (tx) => {
      const locked = await this.characterRepo.lockCharacterRow(input.characterId, tx);
      if (!locked) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const run = await tx.dungeonCompletion.findUnique({ where: { instanceId: input.instanceId } });
      if (!run || run.characterId !== input.characterId) {
        serverDungeonStateRegistry.remove(input.instanceId);
        throw new AppError(403, "INVALID_DUNGEON_RUN", "Không tìm thấy phiên Dungeon hợp lệ.");
      }
      if (run.state !== DungeonRunState.ACTIVE) {
        serverDungeonStateRegistry.remove(input.instanceId);
        throw new AppError(409, "DUNGEON_NOT_ACTIVE", `Phiên Dungeon đã ở trạng thái ${run.state}.`);
      }

      // Reconcile in-memory registry directly with PostgreSQL truth (recovers after API restart!)
      const synced = serverDungeonStateRegistry.hydrateFromPersistedRun(run);
      const spec = SERVER_DUNGEON_CATALOG[run.dungeonId];
      if (!spec || !synced || !synced.bossDefeated || !run.bossDefeated) {
        throw new AppError(
          409,
          "BOSS_NOT_VERIFIED_DEFEATED",
          "Server chưa xác nhận tiêu diệt đủ 3 đợt quái và hạ gục Boss của phiên Dungeon này.",
        );
      }
      if (run.wavesCleared < spec.totalWaves) {
        throw new AppError(409, "WAVES_INCOMPLETE", "Chưa hoàn tất toàn bộ đợt quái trên database.");
      }

      const done = await this.dungeonRepo.completeRun(input.characterId, input.instanceId, tx);
      await this.questRepo.applyVerifiedGameplayEvent(
        input.characterId,
        { type: "CLEAR_DUNGEON", dungeonId: run.dungeonId, count: 1 },
        tx,
      );
      serverDungeonStateRegistry.remove(input.instanceId);

      const record = await this.characterRepo.findFullByIdInternal(input.characterId, tx);
      if (!record) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      return {
        instanceId: input.instanceId,
        completionTimeSeconds: done.completionTimeSeconds,
        character: this.loadService.mapRecordToDTO(record),
      };
    });
  }
}
