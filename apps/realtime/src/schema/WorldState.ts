import { schema, t, type SchemaType } from "@colyseus/schema";
import { DungeonInstanceState } from "./DungeonInstanceState.js";
import { EnemyState } from "./EnemyState.js";
import { LootDropState } from "./LootDropState.js";
import { PlayerState } from "./PlayerState.js";

export { DungeonInstanceState, EnemyState, LootDropState, PlayerState };

export const WorldState = schema(
  {
    serverTick: t.number(),
    serverTime: t.number(),
    mapId: t.string(),
    instanceKey: t.string(),
    zoneKey: t.string(),
    players: t.map(PlayerState),
    enemies: t.map(EnemyState),
    lootDrops: t.map(LootDropState),
    dungeons: t.map(DungeonInstanceState),
  },
  "WorldState",
);
export type WorldState = SchemaType<typeof WorldState>;
