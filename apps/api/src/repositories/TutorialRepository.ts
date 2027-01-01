import crypto from "node:crypto";
import { prisma } from "@infinite-realm/database";
import {
  DEFAULT_FLOOR_01_TUTORIAL_STEP_ID,
  isValidFloor1TutorialStepId,
  type CharacterTutorialProgressDTO,
  type Floor1TutorialStepId,
} from "@infinite-realm/shared";
import type { DbClient } from "./CharacterRepository.js";

export interface TutorialProgressPersistenceInput {
  readonly currentStepId: Floor1TutorialStepId;
  readonly completedStepIds: readonly Floor1TutorialStepId[];
  readonly dismissedHintIds: readonly string[];
  readonly skipped: boolean;
  readonly paused: boolean;
  readonly completed: boolean;
  readonly completedAt: Date | null;
  readonly skippedAt: Date | null;
}

export class TutorialRepository {
  public async findByCharacterId(
    characterId: string,
    db: DbClient = prisma,
  ): Promise<CharacterTutorialProgressDTO | null> {
    const row = await db.characterTutorialProgress.findUnique({
      where: { characterId },
    });
    if (!row) {
      return null;
    }
    return this.mapRowToDTO(row);
  }

  public async findOrCreateDefault(
    characterId: string,
    db: DbClient = prisma,
  ): Promise<CharacterTutorialProgressDTO> {
    const existing = await db.characterTutorialProgress.findUnique({
      where: { characterId },
    });
    if (existing) {
      return this.mapRowToDTO(existing);
    }

    const created = await db.characterTutorialProgress.upsert({
      where: { characterId },
      create: {
        id: crypto.randomUUID(),
        characterId,
        floorId: "floor_01",
        currentStepId: DEFAULT_FLOOR_01_TUTORIAL_STEP_ID,
        completedStepIds: [],
        dismissedHintIds: [],
        skipped: false,
        paused: false,
        completed: false,
        completedAt: null,
        skippedAt: null,
      },
      update: {},
    });
    return this.mapRowToDTO(created);
  }

  public async upsertProgress(
    characterId: string,
    input: TutorialProgressPersistenceInput,
    db: DbClient = prisma,
  ): Promise<CharacterTutorialProgressDTO> {
    const row = await db.characterTutorialProgress.upsert({
      where: { characterId },
      create: {
        id: crypto.randomUUID(),
        characterId,
        floorId: "floor_01",
        currentStepId: input.currentStepId,
        completedStepIds: [...input.completedStepIds],
        dismissedHintIds: [...input.dismissedHintIds],
        skipped: input.skipped,
        paused: input.paused,
        completed: input.completed,
        completedAt: input.completedAt,
        skippedAt: input.skippedAt,
      },
      update: {
        currentStepId: input.currentStepId,
        completedStepIds: [...input.completedStepIds],
        dismissedHintIds: [...input.dismissedHintIds],
        skipped: input.skipped,
        paused: input.paused,
        completed: input.completed,
        completedAt: input.completedAt,
        skippedAt: input.skippedAt,
      },
    });
    return this.mapRowToDTO(row);
  }

  public mapRowToDTO(row: {
    characterId: string;
    floorId: string;
    currentStepId: string;
    completedStepIds: string[];
    dismissedHintIds: string[];
    skipped: boolean;
    paused: boolean;
    completed: boolean;
    completedAt: Date | null;
    skippedAt: Date | null;
    updatedAt: Date;
  }): CharacterTutorialProgressDTO {
    const safeCurrentStep: Floor1TutorialStepId = isValidFloor1TutorialStepId(row.currentStepId)
      ? row.currentStepId
      : DEFAULT_FLOOR_01_TUTORIAL_STEP_ID;
    const safeCompleted = row.completedStepIds.filter(isValidFloor1TutorialStepId);
    return {
      characterId: row.characterId,
      floorId: row.floorId,
      currentStepId: safeCurrentStep,
      completedStepIds: safeCompleted,
      dismissedHintIds: row.dismissedHintIds,
      skipped: row.skipped,
      paused: row.paused,
      completed: row.completed,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      skippedAt: row.skippedAt ? row.skippedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
