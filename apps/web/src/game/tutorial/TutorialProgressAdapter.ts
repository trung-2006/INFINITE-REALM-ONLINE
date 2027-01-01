import {
  createDefaultTutorialProgressDTO,
  type CharacterTutorialProgressDTO,
  type Floor1TutorialStepId,
  type UpdateTutorialProgressPayloadDTO,
} from "@infinite-realm/shared";

export interface TutorialPersistenceTransport {
  getTutorialProgress(
    token: string,
    characterId: string,
  ): Promise<{ tutorialProgress: CharacterTutorialProgressDTO }>;
  updateTutorialProgress(
    token: string,
    characterId: string,
    payload: UpdateTutorialProgressPayloadDTO,
  ): Promise<{ tutorialProgress: CharacterTutorialProgressDTO }>;
}

/**
 * Persists character-scoped Tutorial progress to PostgreSQL via `apps/api`
 * ONLY when meaningful transitions occur (debounced, zero polling, zero 20 Hz loops).
 */
export class TutorialProgressAdapter {
  private readonly transport: TutorialPersistenceTransport | null;
  private authToken: string | null = null;
  private characterId: string | null = null;
  private persisted: CharacterTutorialProgressDTO | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPayload: UpdateTutorialProgressPayloadDTO | null = null;
  private inFlight = false;
  private disposed = false;

  constructor(transport: TutorialPersistenceTransport | null) {
    this.transport = transport;
  }

  public hydrate(input: {
    readonly authToken: string | null;
    readonly characterId: string | null;
    readonly initialProgress?: CharacterTutorialProgressDTO | null;
  }): CharacterTutorialProgressDTO {
    this.clearTimer();
    this.pendingPayload = null;
    this.authToken = input.authToken;
    this.characterId = input.characterId;

    const base =
      input.initialProgress ??
      createDefaultTutorialProgressDTO(input.characterId ?? "offline_local");
    this.persisted = base;
    return base;
  }

  public getPersistedSnapshot(): CharacterTutorialProgressDTO | null {
    return this.persisted;
  }

  public queuePersist(
    payload: UpdateTutorialProgressPayloadDTO,
    immediate = false,
  ): void {
    if (this.disposed || !this.transport || !this.authToken || !this.characterId) {
      return;
    }

    // Merge with any queued payload so rapid transitions coalesce cleanly
    const prev = this.pendingPayload;
    const mergedCompleted = Array.from(
      new Set<Floor1TutorialStepId>([
        ...(prev?.completeStepIds ?? []),
        ...(payload.completeStepIds ?? []),
      ]),
    );
    const mergedHints = Array.from(
      new Set<string>([...(prev?.dismissHintIds ?? []), ...(payload.dismissHintIds ?? [])]),
    );

    this.pendingPayload = {
      currentStepId: payload.currentStepId ?? prev?.currentStepId,
      completeStepIds: mergedCompleted.length > 0 ? mergedCompleted : undefined,
      dismissHintIds: mergedHints.length > 0 ? mergedHints : undefined,
      skipped: payload.skipped ?? prev?.skipped,
      paused: payload.paused ?? prev?.paused,
      completed: payload.completed ?? prev?.completed,
    };

    if (immediate) {
      this.clearTimer();
      void this.flush();
      return;
    }

    if (this.pendingTimer === null) {
      this.pendingTimer = setTimeout(() => {
        this.pendingTimer = null;
        void this.flush();
      }, 280);
    }
  }

  public async flush(): Promise<CharacterTutorialProgressDTO | null> {
    if (this.disposed || this.inFlight || !this.pendingPayload) {
      return this.persisted;
    }
    if (!this.transport || !this.authToken || !this.characterId) {
      this.pendingPayload = null;
      return this.persisted;
    }

    const payload = this.pendingPayload;
    this.pendingPayload = null;
    this.inFlight = true;
    try {
      const res = await this.transport.updateTutorialProgress(
        this.authToken,
        this.characterId,
        payload,
      );
      if (!this.disposed) {
        this.persisted = res.tutorialProgress;
      }
      return res.tutorialProgress;
    } catch {
      // Non-fatal: tutorial UI remains usable and server truth wins on next sync/reload
      return this.persisted;
    } finally {
      this.inFlight = false;
      if (!this.disposed && this.pendingPayload) {
        this.queuePersist({}, false);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearTimer();
    this.pendingPayload = null;
  }

  private clearTimer(): void {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
  }
}
