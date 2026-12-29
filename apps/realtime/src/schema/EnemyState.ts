import { schema, t, type SchemaType } from "@colyseus/schema";

export const EnemyState = schema(
  {
    id: t.string(),
    preset: t.string(),
    name: t.string(),
    mapId: t.string(),
    dungeonInstanceId: t.string(),
    waveNumber: t.number(),
    x: t.number(),
    y: t.number(),
    z: t.number(),
    rotY: t.number(),
    hp: t.number(),
    maxHp: t.number(),
    aiState: t.string(),
    isBoss: t.boolean(),
    bossPhase: t.number(),
    activeSkillId: t.string(),
  },
  "EnemyState",
);
export type EnemyState = SchemaType<typeof EnemyState>;
