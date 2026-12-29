export type DungeonInstanceState = "IDLE" | "LOADING" | "ACTIVE" | "COMPLETED" | "FAILED" | "EXITED";

export interface DungeonInstanceRecord {
  readonly instanceId: string;
  readonly dungeonId: string;
  readonly state: DungeonInstanceState;
  readonly startedAt: number;
  readonly elapsedSeconds: number;
  readonly timeLimitSeconds: number;
  readonly returnMapId: string;
  readonly returnPosition: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rotationY: number;
  };
  readonly failReason: string | null;
}
