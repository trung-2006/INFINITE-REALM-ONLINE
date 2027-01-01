import { DungeonRunState, prisma } from "@infinite-realm/database";
import {
  DEFAULT_FLOOR_01_TUTORIAL_STEP_ID,
  evaluateDungeonUnlockStatus,
  FLOOR_01_TUTORIAL_STEP_IDS,
  isValidFloor1TutorialStepId,
  type CharacterTutorialProgressDTO,
  type Floor1TutorialStepId,
  type QuestStateDTO,
  type UpdateTutorialProgressPayloadDTO,
} from "@infinite-realm/shared";
import { CharacterRepository } from "../repositories/CharacterRepository.js";
import { TutorialRepository } from "../repositories/TutorialRepository.js";
import { AppError } from "../utils/errors.js";

const MAX_DISMISSED_HINTS = 64;
const HINT_ID_REGEX = /^[a-z0-9_:-]{2,64}$/i;

/**
 * Authoritative Tutorial Persistence Service (Task 020-D).
 *
 * Strictly enforces:
 * 1. Character ownership (JWT userId === character.userId).
 * 2. Step ID validity against FLOOR_01_TUTORIAL_STEPS (rejects forged/unknown step IDs).
 * 3. Anti-fake server-condition gate: server-backed tutorial steps (Q1, Dungeon Unlock,
 *    Dungeon Clear / Boss Defeat, Tutorial Completion) can ONLY be persisted as completed
 *    when PostgreSQL authoritative Quest & Dungeon records actually satisfy them.
 * 4. Strict isolation: updating or skipping Tutorial NEVER modifies Gold, EXP, Level,
 *    Inventory, Equipment, Quests, or Dungeon Unlock eligibility.
 */
export class TutorialService {
  private readonly characterRepo = new CharacterRepository();
  private readonly tutorialRepo = new TutorialRepository();

  public async getTutorialProgress(
    characterId: string,
    userId: string,
  ): Promise<CharacterTutorialProgressDTO> {
    await this.assertOwnedCharacter(characterId, userId);
    return this.tutorialRepo.findOrCreateDefault(characterId);
  }

  public async updateTutorialProgress(
    characterId: string,
    userId: string,
    payload: UpdateTutorialProgressPayloadDTO,
  ): Promise<CharacterTutorialProgressDTO> {
    await this.assertOwnedCharacter(characterId, userId);

    // 1. Validate step IDs against canonical Floor 1 registry
    if (payload.currentStepId !== undefined && !isValidFloor1TutorialStepId(payload.currentStepId)) {
      throw new AppError(
        400,
        "INVALID_TUTORIAL_STEP",
        `Bước hướng dẫn "${String(payload.currentStepId)}" không tồn tại trong Floor 1 Tutorial Registry.`,
      );
    }

    const requestedCompleteIds: Floor1TutorialStepId[] = [];
    if (payload.completeStepIds !== undefined) {
      for (const rawId of payload.completeStepIds) {
        if (!isValidFloor1TutorialStepId(rawId)) {
          throw new AppError(
            400,
            "INVALID_TUTORIAL_STEP",
            `Bước hướng dẫn "${String(rawId)}" không hợp lệ.`,
          );
        }
        if (!requestedCompleteIds.includes(rawId)) {
          requestedCompleteIds.push(rawId);
        }
      }
    }

    const sanitizedNewHints: string[] = [];
    if (payload.dismissHintIds !== undefined) {
      for (const hint of payload.dismissHintIds) {
        if (typeof hint !== "string" || !HINT_ID_REGEX.test(hint)) {
          throw new AppError(400, "INVALID_HINT_ID", `Mã gợi ý "${String(hint)}" không hợp lệ.`);
        }
        if (!sanitizedNewHints.includes(hint)) {
          sanitizedNewHints.push(hint);
        }
      }
    }

    return prisma.$transaction(async (tx) => {
      const locked = await this.characterRepo.lockCharacterRow(characterId, tx);
      if (!locked) {
        throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const existing = await this.tutorialRepo.findOrCreateDefault(characterId, tx);

      // Load authoritative PostgreSQL gameplay records to verify server-backed tutorial steps
      const [quests, dungeonProgresses, activeRun, discoveryCount, charRow] = await Promise.all([
        tx.characterQuest.findMany({
          where: { characterId },
          include: { objectives: true },
        }),
        tx.dungeonProgress.findMany({
          where: { characterId, dungeonId: "dungeon_aethelgard_ancient_ruins" },
        }),
        tx.dungeonCompletion.findFirst({
          where: { characterId, state: DungeonRunState.ACTIVE },
          select: { id: true, instanceId: true },
        }),
        tx.playerWorldDiscovery.count({
          where: { characterId, floorId: "floor_01" },
        }),
        tx.character.findUnique({
          where: { id: characterId },
          select: { zoneId: true },
        }),
      ]);

      const questById = new Map<string, QuestStateDTO>(
        quests.map((q) => [q.questId, q.state as QuestStateDTO]),
      );
      const q1State = questById.get("quest_welcome_aethelgard") ?? "AVAILABLE";
      const q4State = questById.get("quest_new_beginning") ?? "LOCKED";
      const q6State = questById.get("quest_ancient_ruins_trial") ?? "LOCKED";
      const anyQuestCompletedOrClaimed = quests.some(
        (q) => q.state === "COMPLETED" || q.state === "CLAIMED",
      );
      const dungeonUnlock = evaluateDungeonUnlockStatus(
        "dungeon_aethelgard_ancient_ruins",
        quests.map((q) => ({ questId: q.questId, state: q.state as QuestStateDTO })),
      );
      const bossDefeatedCount = dungeonProgresses[0]?.completionCount ?? 0;
      const q6CompletedOrClaimed = q6State === "COMPLETED" || q6State === "CLAIMED";
      const hasEnteredOrClearedDungeon =
        Boolean(activeRun) || bossDefeatedCount > 0 || q6CompletedOrClaimed;
      const hasDefeatedBossOrClearedQ6 = bossDefeatedCount > 0 || q6CompletedOrClaimed;

      const isStepConditionSatisfied = (stepId: Floor1TutorialStepId): boolean => {
        switch (stepId) {
          case "tut_f1_welcome_controls":
          case "tut_f1_inventory_equipment":
            // Pure client UX guidance steps — zero gameplay reward or privilege
            return true;
          case "tut_f1_meet_aeliana":
            return q1State === "ACTIVE" || q1State === "COMPLETED" || q1State === "CLAIMED";
          case "tut_f1_combat_basics":
            return q1State === "ACTIVE" || q1State === "COMPLETED" || q1State === "CLAIMED";
          case "tut_f1_quest_progression":
            return (
              q1State === "COMPLETED" ||
              q1State === "CLAIMED" ||
              q4State === "ACTIVE" ||
              q4State === "COMPLETED" ||
              q4State === "CLAIMED" ||
              anyQuestCompletedOrClaimed
            );
          case "tut_f1_explore_aethelgard":
            return (
              discoveryCount > 0 ||
              (charRow?.zoneId ?? "STARTING_CITY") !== "STARTING_CITY" ||
              q1State === "COMPLETED" ||
              q1State === "CLAIMED"
            );
          case "tut_f1_ancient_ruins_unlock":
            return dungeonUnlock.unlocked && hasEnteredOrClearedDungeon;
          case "tut_f1_dungeon_guide":
            return hasDefeatedBossOrClearedQ6;
          case "tut_f1_complete":
            return hasDefeatedBossOrClearedQ6;
          default:
            return false;
        }
      };

      // Reject forged completion claims on server-backed steps
      for (const stepId of requestedCompleteIds) {
        if (!existing.completedStepIds.includes(stepId) && !isStepConditionSatisfied(stepId)) {
          throw new AppError(
            403,
            "TUTORIAL_CONDITION_NOT_MET",
            `Chưa đủ điều kiện máy chủ để hoàn thành bước hướng dẫn "${stepId}".`,
          );
        }
      }

      if (payload.completed === true && !existing.completed && !hasDefeatedBossOrClearedQ6) {
        throw new AppError(
          403,
          "TUTORIAL_CONDITION_NOT_MET",
          "Chỉ có thể đánh dấu hoàn tất Hướng dẫn Tầng 1 sau khi máy chủ xác nhận đánh bại Boss hoặc hoàn thành Q6.",
        );
      }

      if (
        payload.currentStepId === "tut_f1_complete" &&
        !existing.completed &&
        !hasDefeatedBossOrClearedQ6
      ) {
        throw new AppError(
          403,
          "TUTORIAL_CONDITION_NOT_MET",
          "Chưa thể chuyển sang bước hoàn tất khi chưa hoàn thành thử thách Ancient Ruins.",
        );
      }

      // Merge completedStepIds monotonically (never lose previously completed steps)
      const completedSet = new Set<Floor1TutorialStepId>(existing.completedStepIds);
      for (const stepId of requestedCompleteIds) {
        completedSet.add(stepId);
      }
      if (payload.completed === true) {
        completedSet.add("tut_f1_complete");
      }

      // Preserve canonical ordering
      const mergedCompleted = FLOOR_01_TUTORIAL_STEP_IDS.filter((id) => completedSet.has(id));

      const mergedHints = Array.from(
        new Set([...existing.dismissedHintIds, ...sanitizedNewHints]),
      ).slice(0, MAX_DISMISSED_HINTS);

      const nextSkipped = payload.skipped ?? existing.skipped;
      const nextPaused = payload.paused ?? existing.paused;
      const nextCompleted = existing.completed || payload.completed === true || completedSet.has("tut_f1_complete");

      // Compute safe currentStepId
      let nextCurrentStep: Floor1TutorialStepId = payload.currentStepId ?? existing.currentStepId;
      if (nextCompleted) {
        nextCurrentStep = "tut_f1_complete";
      } else if (!isValidFloor1TutorialStepId(nextCurrentStep)) {
        nextCurrentStep = DEFAULT_FLOOR_01_TUTORIAL_STEP_ID;
      }

      const now = new Date();
      return this.tutorialRepo.upsertProgress(
        characterId,
        {
          currentStepId: nextCurrentStep,
          completedStepIds: mergedCompleted,
          dismissedHintIds: mergedHints,
          skipped: nextSkipped,
          paused: nextPaused,
          completed: nextCompleted,
          completedAt: nextCompleted ? (existing.completedAt ? new Date(existing.completedAt) : now) : null,
          skippedAt: nextSkipped ? (existing.skippedAt ? new Date(existing.skippedAt) : now) : null,
        },
        tx,
      );
    });
  }

  private async assertOwnedCharacter(characterId: string, userId: string): Promise<void> {
    const basic = await this.characterRepo.findByIdBasic(characterId);
    if (!basic) {
      throw new AppError(404, "CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
    }
    if (basic.userId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Bạn không có quyền truy cập nhân vật của tài khoản khác.");
    }
  }
}
