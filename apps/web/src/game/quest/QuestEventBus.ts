import type { QuestEvent } from "./types/Quest.types";

export type QuestEventListener = (event: QuestEvent) => void;

/**
 * Decoupled event bus for Quest progress updates (NPC interaction, Enemy death,
 * Item collection, Zone transition, Quest completion).
 * Eliminates per-frame GameEngine polling and deduplicates enemy kill cycles.
 */
export class QuestEventBus {
  private readonly listeners = new Set<QuestEventListener>();
  private readonly processedKillCycles = new Set<string>();

  public subscribe(listener: QuestEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Emits a quest event.
   * - Deduplicates ENEMY_KILLED by `${enemyInstanceId}:${deathCycleId}` so one death NEVER counts twice.
   * - Ignores ITEM_COLLECTED with quantityAdded <= 0.
   */
  public emit(event: QuestEvent): boolean {
    if (event.type === "ENEMY_KILLED") {
      const killKey = `${event.enemyInstanceId}:${event.deathCycleId}`;
      if (this.processedKillCycles.has(killKey)) {
        return false;
      }
      this.processedKillCycles.add(killKey);
    }

    if (event.type === "ITEM_COLLECTED" && event.quantityAdded <= 0) {
      return false;
    }

    for (const listener of this.listeners) {
      listener(event);
    }
    return true;
  }

  public clear(): void {
    this.listeners.clear();
    this.processedKillCycles.clear();
  }
}
