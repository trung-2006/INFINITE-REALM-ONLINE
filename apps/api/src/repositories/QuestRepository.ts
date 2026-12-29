import { prisma, QuestState } from "@infinite-realm/database";
import {
  applyExpGain,
  SERVER_QUEST_BY_ID,
  SERVER_QUEST_CATALOG,
} from "../config/gameCatalog.js";
import { AppError } from "../utils/errors.js";
import type { DbClient } from "./CharacterRepository.js";
import { InventoryRepository } from "./InventoryRepository.js";

export class QuestRepository {
  private readonly inventoryRepo = new InventoryRepository();

  public async listByCharacter(characterId: string, db: DbClient = prisma) {
    return db.characterQuest.findMany({
      where: { characterId },
      include: { objectives: true },
    });
  }

  public async acceptQuest(
    characterId: string,
    questId: string,
    db: DbClient = prisma,
  ): Promise<void> {
    const spec = SERVER_QUEST_BY_ID[questId];
    if (!spec) {
      throw new AppError(404, "QUEST_NOT_FOUND", `Nhiệm vụ "${questId}" không tồn tại.`);
    }

    const row = await db.characterQuest.findUnique({
      where: { characterId_questId: { characterId, questId } },
      include: { objectives: true },
    });
    if (!row) {
      throw new AppError(404, "QUEST_RECORD_MISSING", "Không tìm thấy bản ghi nhiệm vụ.");
    }
    if (row.state !== QuestState.AVAILABLE) {
      throw new AppError(
        409,
        "QUEST_NOT_AVAILABLE",
        `Nhiệm vụ "${questId}" hiện ở trạng thái ${row.state}, không thể nhận.`,
      );
    }

    // Verify all prerequisites are COMPLETED or CLAIMED
    if (spec.prerequisiteQuestIds.length > 0) {
      const prereqs = await db.characterQuest.findMany({
        where: {
          characterId,
          questId: { in: [...spec.prerequisiteQuestIds] },
        },
      });
      const done = prereqs.filter(
        (p) => p.state === QuestState.COMPLETED || p.state === QuestState.CLAIMED,
      );
      if (done.length < spec.prerequisiteQuestIds.length) {
        throw new AppError(409, "PREREQUISITES_NOT_MET", "Chưa hoàn thành các nhiệm vụ tiền đề.");
      }
    }

    await db.characterQuest.update({
      where: { id: row.id },
      data: {
        state: QuestState.ACTIVE,
        acceptedAt: new Date(),
      },
    });
  }

  /**
   * Advances a single objective by a validated increment (+1..+3 max per call) on an ACTIVE quest.
   * Rejects arbitrary client count overrides or edits to LOCKED/AVAILABLE/CLAIMED quests.
   */
  public async incrementObjective(
    characterId: string,
    questId: string,
    objectiveId: string,
    delta: number,
    db: DbClient = prisma,
  ): Promise<void> {
    if (!Number.isInteger(delta) || delta < 1 || delta > 3) {
      throw new AppError(400, "INVALID_PROGRESS_DELTA", "Tiến độ mục tiêu không hợp lệ.");
    }

    const row = await db.characterQuest.findUnique({
      where: { characterId_questId: { characterId, questId } },
      include: { objectives: true },
    });
    if (!row) {
      throw new AppError(404, "QUEST_NOT_FOUND", `Không tìm thấy nhiệm vụ "${questId}".`);
    }
    if (row.state !== QuestState.ACTIVE) {
      throw new AppError(
        409,
        "QUEST_NOT_ACTIVE",
        `Chỉ có thể cập nhật tiến độ cho nhiệm vụ đang ACTIVE (hiện tại: ${row.state}).`,
      );
    }

    const obj = row.objectives.find((o) => o.objectiveId === objectiveId);
    if (!obj) {
      throw new AppError(404, "OBJECTIVE_NOT_FOUND", `Mục tiêu "${objectiveId}" không tồn tại.`);
    }

    const nextCount = Math.min(obj.requiredCount, obj.currentCount + delta);
    const nextCompleted = nextCount >= obj.requiredCount;

    await db.characterQuestObjective.update({
      where: { id: obj.id },
      data: {
        currentCount: nextCount,
        completed: nextCompleted,
      },
    });

    // Re-evaluate all objectives for completion
    const allDone = row.objectives.every((o) =>
      o.id === obj.id ? nextCompleted : o.completed,
    );
    if (allDone) {
      await db.characterQuest.update({
        where: { id: row.id },
        data: {
          state: QuestState.COMPLETED,
          completedAt: new Date(),
        },
      });
      await this.unlockDependentQuests(characterId, db);
    }
  }

  /**
   * Atomically claims a COMPLETED quest's server-defined rewards (EXP + Gold + Items).
   * Uses conditional updateMany(state = COMPLETED & claimedAt = null) to guarantee zero double-claims.
   */
  public async claimRewardAtomic(
    characterId: string,
    questId: string,
    db: DbClient = prisma,
  ): Promise<void> {
    const spec = SERVER_QUEST_BY_ID[questId];
    if (!spec) {
      throw new AppError(404, "QUEST_NOT_FOUND", `Nhiệm vụ "${questId}" không tồn tại.`);
    }

    const claimGuard = await db.characterQuest.updateMany({
      where: {
        characterId,
        questId,
        state: QuestState.COMPLETED,
        claimedAt: null,
      },
      data: {
        state: QuestState.CLAIMED,
        claimedAt: new Date(),
      },
    });

    if (claimGuard.count === 0) {
      throw new AppError(
        409,
        "QUEST_ALREADY_CLAIMED_OR_INCOMPLETE",
        "Nhiệm vụ chưa hoàn thành hoặc đã nhận thưởng trước đó.",
      );
    }

    // 1. Add server-defined reward items first (rolls back entire transaction if inventory full!)
    for (const item of spec.rewards.items) {
      await this.inventoryRepo.addItemStrict(characterId, item.itemId, item.quantity, undefined, db);
    }

    // 2. Grant server-defined Gold
    if (spec.rewards.gold > 0) {
      await db.character.update({
        where: { id: characterId },
        data: {
          gold: { increment: spec.rewards.gold },
          version: { increment: 1 },
        },
      });
    }

    // 3. Grant server-defined EXP & recalculate level/attributePoints/unlockedSkills
    if (spec.rewards.exp > 0) {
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

    await this.unlockDependentQuests(characterId, db);
  }

  private async unlockDependentQuests(characterId: string, db: DbClient): Promise<void> {
    const all = await db.characterQuest.findMany({
      where: { characterId },
      include: { objectives: true },
    });
    const byId = new Map(all.map((q) => [q.questId, q]));

    for (const spec of SERVER_QUEST_CATALOG) {
      if (spec.prerequisiteQuestIds.length === 0) continue;
      const targetRow = byId.get(spec.id);
      if (!targetRow || targetRow.state !== QuestState.LOCKED) continue;

      const allPrereqsDone = spec.prerequisiteQuestIds.every((pid) => {
        const p = byId.get(pid);
        return p && (p.state === QuestState.COMPLETED || p.state === QuestState.CLAIMED);
      });

      if (allPrereqsDone) {
        await db.characterQuest.update({
          where: { id: targetRow.id },
          data: { state: QuestState.AVAILABLE },
        });
        // Mark COMPLETE_QUEST prerequisite objectives done automatically (matching Task 012 behavior)
        for (const obj of targetRow.objectives) {
          if (obj.objectiveId.startsWith("obj_done_q")) {
            await db.characterQuestObjective.update({
              where: { id: obj.id },
              data: { currentCount: obj.requiredCount, completed: true },
            });
          }
        }
      }
    }
  }
}
