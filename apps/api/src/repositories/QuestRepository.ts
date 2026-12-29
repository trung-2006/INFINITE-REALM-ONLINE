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

    const accepted = await db.characterQuest.updateMany({
      where: { id: row.id, state: QuestState.AVAILABLE },
      data: {
        state: QuestState.ACTIVE,
        acceptedAt: new Date(),
      },
    });
    if (accepted.count === 0) {
      throw new AppError(409, "QUEST_NOT_AVAILABLE", `Nhiệm vụ "${questId}" đã thay đổi trạng thái.`);
    }
  }

  /**
   * Authoritative server-only quest progression triggered strictly by verified gameplay events
   * (KILL_ENEMY, COLLECT_ITEM from verified loot, TALK_TO_NPC).
   * NEVER accepts arbitrary client questId/objectiveId/delta payloads.
   */
  public async applyVerifiedGameplayEvent(
    characterId: string,
    event:
      | { readonly type: "KILL_ENEMY"; readonly enemyPreset: string; readonly count: number }
      | { readonly type: "COLLECT_ITEM"; readonly itemId: string; readonly count: number }
      | { readonly type: "TALK_TO_NPC"; readonly npcId: string },
    db: DbClient = prisma,
  ): Promise<string[]> {
    const activeQuests = await db.characterQuest.findMany({
      where: { characterId, state: QuestState.ACTIVE },
      include: { objectives: true },
    });
    if (activeQuests.length === 0) {
      return [];
    }

    const incrementBy = event.type === "TALK_TO_NPC" ? 1 : Math.max(0, Math.floor(event.count));
    if (incrementBy <= 0) {
      return [];
    }

    const targetId =
      event.type === "KILL_ENEMY"
        ? event.enemyPreset
        : event.type === "COLLECT_ITEM"
          ? event.itemId
          : event.npcId;

    const completedQuestIds: string[] = [];

    for (const row of activeQuests) {
      const spec = SERVER_QUEST_BY_ID[row.questId];
      if (!spec) continue;

      let touched = false;
      const updatedCompletion = new Map<string, boolean>(
        row.objectives.map((o) => [o.id, o.completed]),
      );

      for (const objSpec of spec.objectives) {
        if (objSpec.type !== event.type || objSpec.targetId !== targetId) {
          continue;
        }
        const objRow = row.objectives.find((o) => o.objectiveId === objSpec.id);
        if (!objRow || objRow.completed) {
          continue;
        }
        const nextCount = Math.min(objRow.requiredCount, objRow.currentCount + incrementBy);
        const nextCompleted = nextCount >= objRow.requiredCount;
        await db.characterQuestObjective.update({
          where: { id: objRow.id },
          data: {
            currentCount: nextCount,
            completed: nextCompleted,
          },
        });
        updatedCompletion.set(objRow.id, nextCompleted);
        touched = true;
      }

      if (touched) {
        const allDone = row.objectives.every((o) => updatedCompletion.get(o.id) === true);
        if (allDone) {
          await db.characterQuest.update({
            where: { id: row.id },
            data: {
              state: QuestState.COMPLETED,
              completedAt: new Date(),
            },
          });
          completedQuestIds.push(row.questId);
        }
      }
    }

    if (completedQuestIds.length > 0) {
      await this.unlockDependentQuests(characterId, db);
    }

    return completedQuestIds;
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
