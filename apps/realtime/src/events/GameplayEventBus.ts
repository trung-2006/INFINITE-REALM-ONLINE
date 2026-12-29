import type { GameplayEvent } from "./GameplayEvent.js";

export type GameplayEventListener = (event: GameplayEvent) => void;

export class GameplayEventBus {
  private readonly listeners = new Set<GameplayEventListener>();

  public subscribe(listener: GameplayEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public emit(event: GameplayEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
