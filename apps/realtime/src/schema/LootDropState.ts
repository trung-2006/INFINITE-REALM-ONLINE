import { schema, t, type SchemaType } from "@colyseus/schema";

export const LootDropState = schema(
  {
    dropId: t.string(),
    itemId: t.string(),
    itemName: t.string(),
    quantity: t.number(),
    x: t.number(),
    y: t.number(),
    z: t.number(),
    ownerCharacterId: t.string(),
    dungeonInstanceId: t.string(),
    expiresAt: t.number(),
  },
  "LootDropState",
);
export type LootDropState = SchemaType<typeof LootDropState>;
