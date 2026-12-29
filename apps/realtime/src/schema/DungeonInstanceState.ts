import { schema, t, type SchemaType } from "@colyseus/schema";

export const DungeonInstanceState = schema(
  {
    instanceId: t.string(),
    dungeonId: t.string(),
    ownerCharacterId: t.string(),
    state: t.string(),
    currentWave: t.number(),
    wavesCleared: t.number(),
    totalWaves: t.number(),
    gateSanctuaryOpen: t.boolean(),
    gateBossOpen: t.boolean(),
    bossHp: t.number(),
    bossMaxHp: t.number(),
    bossPhase: t.number(),
    bossDefeated: t.boolean(),
    rewardClaimed: t.boolean(),
  },
  "DungeonInstanceState",
);
export type DungeonInstanceState = SchemaType<typeof DungeonInstanceState>;
