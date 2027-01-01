import {
  DEFAULT_FLOOR_01_TUTORIAL_STEP_ID,
  FLOOR_01_TUTORIAL_STEP_IDS,
  FLOOR_01_TUTORIAL_STEPS,
  getTutorialStepById,
  isValidFloor1TutorialStepId,
  type Floor1TutorialStepId,
  type TutorialStepSpec,
} from "@infinite-realm/shared";

/**
 * Data-driven Tutorial Step Registry backed directly by `@infinite-realm/shared`.
 * Extensible to future floors without changing UI components.
 */
export class TutorialStepRegistry {
  private readonly steps: readonly TutorialStepSpec[];

  constructor(steps: readonly TutorialStepSpec[] = FLOOR_01_TUTORIAL_STEPS) {
    this.steps = steps;
  }

  public getAll(): readonly TutorialStepSpec[] {
    return this.steps;
  }

  public getAllIds(): readonly Floor1TutorialStepId[] {
    return FLOOR_01_TUTORIAL_STEP_IDS;
  }

  public getById(stepId: string): TutorialStepSpec | null {
    return getTutorialStepById(stepId);
  }

  public getDefaultStep(): TutorialStepSpec {
    return this.getById(DEFAULT_FLOOR_01_TUTORIAL_STEP_ID) ?? this.steps[0]!;
  }

  public isValidStepId(stepId: string): stepId is Floor1TutorialStepId {
    return isValidFloor1TutorialStepId(stepId);
  }

  public arePrerequisitesMet(
    stepId: Floor1TutorialStepId,
    completedSet: ReadonlySet<Floor1TutorialStepId>,
  ): boolean {
    const spec = this.getById(stepId);
    if (!spec) {
      return false;
    }
    return spec.prerequisiteStepIds.every((req) => completedSet.has(req));
  }
}
