import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerState = schema(
  {
    id: t.string(),
    name: t.string(),
    x: t.number(),
    y: t.number(),
    z: t.number(),
    joinedAt: t.number(),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const WorldState = schema(
  {
    players: t.map(PlayerState),
  },
  "WorldState",
);
export type WorldState = SchemaType<typeof WorldState>;
