import {
  AELIANA_CANONICAL_NPC_ID,
  FLOOR_01_SHARED_QUESTS,
} from "@infinite-realm/shared";
import type { QuestDefinition } from "../types/Quest.types";

export const AELIANA_NPC_ID = AELIANA_CANONICAL_NPC_ID;

/**
 * Floor 1 quests derived strictly from the Single Source of Truth in `@infinite-realm/shared`
 * (Task 020-B). Includes all 4 Task 012 quests plus Q5 (`quest_aethelgard_field_survey`)
 * and Q6 (`quest_ancient_ruins_trial`).
 */
export const QUEST_CONFIGS: readonly QuestDefinition[] = FLOOR_01_SHARED_QUESTS.map((q) => ({
  id: q.id,
  name: q.name,
  description: q.description,
  giverNpcId: q.giverNpcId,
  turnInNpcId: q.turnInNpcId,
  requiredLevel: q.requiredLevel,
  prerequisiteQuestIds: [...q.prerequisiteQuestIds],
  objectives: q.objectives.map((o) => ({
    id: o.id,
    type: o.type,
    description: o.description,
    targetId: o.targetId,
    requiredCount: o.requiredCount,
    ...(o.countExistingInventoryOnAccept !== undefined
      ? { countExistingInventoryOnAccept: o.countExistingInventoryOnAccept }
      : {}),
  })),
  rewards: {
    exp: q.rewards.exp,
    gold: q.rewards.gold,
    items: q.rewards.items.map((item) => ({ ...item })),
  },
}));
