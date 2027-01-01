import { prisma, QuestState } from "@infinite-realm/database";
import {
  doesQuestEventMatchObjective,
  planSharedMultiItemInventoryPlacement,
  resolveCanonicalNpcId,
  type SharedQuestObjectiveType,
} from "@infinite-realm/shared";
import {
  applyExpGain,
  SERVER_ITEM_CATALOG,
  SERVER_QUEST_BY_ID,
  SERVER_QUEST_CATALOG,
} from "../config/gameCatalog.js";
import { AppError } from "../utils/errors.js";
import type { DbClient } from "./CharacterRepository.js";
import { InventoryRepository } from "./InventoryRepository.js";

export type VerifiedQuestGameplayEvent =
  | { readonly type: "KILL_ENEMY"; readonly enemyPreset: string; readonly count: number }
  | { readonly type: "DEFEAT_BOSS"; readonly bossPreset: string; readonly count: number }
  | { readonly type: "COLLECT_ITEM"; readonly itemId: string; readonly count: number }
  | { readonly type: "TALK_TO_NPC"; readonly npcId: string }
  | {
      readonly type: "GATHER_RESOURCE";
      readonly interactableId: string;
      readonly kind?: string;
      readonly count: number;
    }
  | {
      readonly type: "DISCOVER_LOCATION";
      readonly interactableId: string;
      readonly kind?: string;
      readonly count: number;
    }
  | { readonly type: "CLEAR_DUNGEON"; readonly dungeonId: string; readonly count: number }
  | { readonly type: "COMPLETE_QUEST"; readonly questId: string };

export class QuestRepository {
  private readonly inventoryRepo = new InventoryRepository();

  public async listByCharacter(characterId: string, db: DbClient = prisma) {
    return db.characterQuest.findMany({
      where: { characterId },
      include: { objectives: true },
    });
  }

  /**
   * Ensures every quest in the shared catalog exists in PostgreSQL for the character
   * (non-destructive lazy backfill for characters created before new quests were added).
   */
  public async ensureCatalogQuestsForCharacter(
    characterId: string,
    db: DbClient = prisma,
  ): Promise<void> {
    const existing = await db.characterQuest.findMany({
      where: { characterId },
      select: { questId: true, state: true },
    });
    const byId = new Map(existing.map((q) => [q.questId, q.state]));
    const missing = SERVER_QUEST_CATALOG.filter((spec) => !byId.has(spec.id));
    if (missing.length === 0) return;

    for (const spec of missing) {
      const prereqsMet =
        spec.prerequisiteQuestIds.length === 0 ||
        spec.prerequisiteQuestIds.every((pid) => {
          const st = byId.get(pid);
          return st === QuestState.COMPLETED || st === QuestState.CLAIMED;
        });
      const initialState = prereqsMet ? QuestState.AVAILABLE : QuestState.LOCKED;
      await db.characterQuest.create({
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

  public async acceptQuest(
    characterId: string,
    questId: string,
    db: DbClient = prisma,
  ): Promise<void> {
    const spec = SERVER_QUEST_BY_ID[questId];
    if (!spec) {
      throw new AppError(404, "QUEST_NOT_FOUND", `Nhiệm vụ "${questId}" không tồn tại.`);
    }

    await this.ensureCatalogQuestsForCharacter(characterId, db);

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
   * across all 8 shared objective types. NEVER accepts arbitrary client questId/objectiveId/delta.
   */
  public async applyVerifiedGameplayEvent(
    characterId: string,
    event: VerifiedQuestGameplayEvent,
    db: DbClient = prisma,
  ): Promise<string[]> {
    const activeQuests = await db.characterQuest.findMany({
      where: { characterId, state: QuestState.ACTIVE },
      include: { objectives: true },
    });
    if (activeQuests.length === 0) {
      return [];
    }

    let eventType: SharedQuestObjectiveType;
    let targetId: string;
    let secondaryTargetId: string | undefined;
    let incrementBy: number;

    switch (event.type) {
      case "KILL_ENEMY":
        eventType = "KILL_ENEMY";
        targetId = event.enemyPreset;
        incrementBy = Math.max(0, Math.floor(event.count));
        break;
      case "DEFEAT_BOSS":
        eventType = "DEFEAT_BOSS";
        targetId = event.bossPreset;
        incrementBy = Math.max(0, Math.floor(event.count));
        break;
      case "COLLECT_ITEM":
        eventType = "COLLECT_ITEM";
        targetId = event.itemId;
        incrementBy = Math.max(0, Math.floor(event.count));
        break;
      case "TALK_TO_NPC":
        eventType = "TALK_TO_NPC";
        targetId = resolveCanonicalNpcId(event.npcId) ?? event.npcId;
        incrementBy = 1;
        break;
      case "GATHER_RESOURCE":
        eventType = "GATHER_RESOURCE";
        targetId = event.interactableId;
        secondaryTargetId = event.kind;
        incrementBy = Math.max(0, Math.floor(event.count));
        break;
      case "DISCOVER_LOCATION":
        eventType = "DISCOVER_LOCATION";
        targetId = event.interactableId;
        secondaryTargetId = event.kind;
        incrementBy = Math.max(0, Math.floor(event.count));
        break;
      case "CLEAR_DUNGEON":
        eventType = "CLEAR_DUNGEON";
        targetId = event.dungeonId;
        incrementBy = Math.max(0, Math.floor(event.count));
        break;
      case "COMPLETE_QUEST":
        eventType = "COMPLETE_QUEST";
        targetId = event.questId;
        incrementBy = 1;
        break;
    }

    if (incrementBy <= 0) {
      return [];
    }

    const completedQuestIds: string[] = [];

    for (const row of activeQuests) {
      const spec = SERVER_QUEST_BY_ID[row.questId];
      if (!spec) continue;

      let touched = false;
      const updatedCompletion = new Map<string, boolean>(
        row.objectives.map((o) => [o.id, o.completed]),
      );

      for (const objSpec of spec.objectives) {
        if (
          !doesQuestEventMatchObjective(objSpec, {
            type: eventType,
            targetId,
            secondaryTargetId,
          })
        ) {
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
   * - Pre-validates full multi-item inventory capacity before mutating anything (zero partial writes).
   * - Strictly preserves Task 012-A reward isolation: NEVER emits COLLECT_ITEM for quest reward items.
   * - Advances COMPLETE_QUEST objectives and unlocks dependent quests inside the same TX.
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

    // 0. Pre-validate full multi-item inventory capacity before flipping CLAIMED
    if (spec.rewards.items.length > 0) {
      const inv = await db.inventory.findUnique({
        where: { characterId },
        include: { items: { orderBy: { slotIndex: "asc" } } },
      });
      if (!inv) {
        throw new AppError(404, "INVENTORY_NOT_FOUND", "Không tìm thấy túi đồ nhân vật.");
      }
      const plan = planSharedMultiItemInventoryPlacement(
        inv.capacity,
        inv.items.map((r) => ({
          id: r.id,
          slotIndex: r.slotIndex,
          itemId: r.itemId,
          quantity: r.quantity,
        })),
        spec.rewards.items,
        SERVER_ITEM_CATALOG,
      );
      if (!plan.ok) {
        throw new AppError(409, "INVENTORY_FULL", "Túi đồ đã đầy — hãy dọn trống ô trước khi nhận thưởng nhiệm vụ.");
      }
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

    // 1. Add server-defined reward items (NEVER emits COLLECT_ITEM — Task 012-A isolation!)
    for (const item of spec.rewards.items) {
      await this.inventoryRepo.addItemStrict(
        characterId,
        item.itemId,
        item.quantity,
        { source: "QUEST_REWARD", questId },
        db,
      );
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

    // 4. Advance any active COMPLETE_QUEST objectives & unlock dependent quests in same TX
    await this.applyVerifiedGameplayEvent(
      characterId,
      { type: "COMPLETE_QUEST", questId },
      db,
    );
    await this.unlockDependentQuests(characterId, db);
  }

  private async unlockDependentQuests(characterId: string, db: DbClient): Promise<void> {
    await this.ensureCatalogQuestsForCharacter(characterId, db);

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
        // Mark COMPLETE_QUEST prerequisite objectives done automatically
        for (const objSpec of spec.objectives) {
          if (objSpec.type !== "COMPLETE_QUEST") continue;
          const objRow = targetRow.objectives.find((o) => o.objectiveId === objSpec.id);
          if (objRow && !objRow.completed) {
            await db.characterQuestObjective.update({
              where: { id: objRow.id },
              data: { currentCount: objRow.requiredCount, completed: true },
            });
          }
        }
      }
    }
  }
}
