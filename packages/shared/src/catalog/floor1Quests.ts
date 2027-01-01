export type SharedQuestObjectiveType =
  | "TALK_TO_NPC"
  | "KILL_ENEMY"
  | "COLLECT_ITEM"
  | "COMPLETE_QUEST"
  | "GATHER_RESOURCE"
  | "DISCOVER_LOCATION"
  | "CLEAR_DUNGEON"
  | "DEFEAT_BOSS";

export const ALL_SHARED_QUEST_OBJECTIVE_TYPES: readonly SharedQuestObjectiveType[] = [
  "TALK_TO_NPC",
  "KILL_ENEMY",
  "COLLECT_ITEM",
  "COMPLETE_QUEST",
  "GATHER_RESOURCE",
  "DISCOVER_LOCATION",
  "CLEAR_DUNGEON",
  "DEFEAT_BOSS",
] as const;

export type SharedQuestAvailability = "AVAILABLE_AT_START" | "PREREQUISITE_LOCKED";

export interface SharedQuestObjectiveSpec {
  readonly id: string;
  readonly type: SharedQuestObjectiveType;
  readonly description: string;
  readonly targetId: string;
  readonly requiredCount: number;
  readonly countExistingInventoryOnAccept?: boolean;
}

export interface SharedQuestRewardSpec {
  readonly exp: number;
  readonly gold: number;
  readonly items: readonly { readonly itemId: string; readonly quantity: number }[];
}

export interface SharedQuestCatalogEntry {
  readonly id: string;
  readonly floorId: string;
  readonly name: string;
  readonly description: string;
  readonly giverNpcId: string;
  readonly turnInNpcId: string;
  readonly requiredLevel: number;
  readonly availability: SharedQuestAvailability;
  readonly prerequisiteQuestIds: readonly string[];
  readonly objectives: readonly SharedQuestObjectiveSpec[];
  readonly rewards: SharedQuestRewardSpec;
}

export const AELIANA_CANONICAL_NPC_ID = "npc_aethelgard_guide_001" as const;

/**
 * Single Source of Truth for Floor 1 Quests (Task 020-B).
 * Consolidates apps/web QuestConfig, apps/api SERVER_QUEST_CATALOG, and apps/realtime SIM_QUEST_SPECS.
 * - Preserves all 4 Task 012 quests (`quest_welcome_aethelgard`, `quest_first_hunt`,
 *   `quest_wolf_hunter`, `quest_new_beginning`) with identical IDs, objectives & rewards.
 * - Adds Q5 (`quest_aethelgard_field_survey`: Gather Resource + Discover Location)
 *   and Q6 (`quest_ancient_ruins_trial`: Clear Dungeon + Defeat Boss).
 */
export const FLOOR_01_SHARED_QUESTS: readonly SharedQuestCatalogEntry[] = [
  {
    id: "quest_welcome_aethelgard",
    floorId: "floor_01",
    name: "Welcome to Aethelgard",
    description:
      "Làm quen với Sanctuary Plaza và trò chuyện cùng Người Dẫn Đường Aeliana để nắm bắt hành trình tại Tầng 1.",
    giverNpcId: AELIANA_CANONICAL_NPC_ID,
    turnInNpcId: AELIANA_CANONICAL_NPC_ID,
    requiredLevel: 1,
    availability: "AVAILABLE_AT_START",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_talk_aeliana",
        type: "TALK_TO_NPC",
        description: "Trò chuyện cùng Aeliana tại Sanctuary Plaza",
        targetId: AELIANA_CANONICAL_NPC_ID,
        requiredCount: 1,
      },
    ],
    rewards: { exp: 50, gold: 20, items: [] },
  },
  {
    id: "quest_first_hunt",
    floorId: "floor_01",
    name: "First Hunt",
    description:
      "Rời cổng Bắc tiến vào Emerald Outskirts và tiêu diệt 3 cá thể Forest Wolf để chứng minh khả năng chiến đấu.",
    giverNpcId: AELIANA_CANONICAL_NPC_ID,
    turnInNpcId: AELIANA_CANONICAL_NPC_ID,
    requiredLevel: 1,
    availability: "AVAILABLE_AT_START",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_kill_forest_wolf",
        type: "KILL_ENEMY",
        description: "Tiêu diệt Forest Wolf tại Emerald Outskirts",
        targetId: "forest_wolf",
        requiredCount: 3,
      },
    ],
    rewards: { exp: 100, gold: 40, items: [] },
  },
  {
    id: "quest_wolf_hunter",
    floorId: "floor_01",
    name: "Wolf Hunter",
    description:
      "Thu thập 3 Wolf Fang rơi ra từ Forest Wolf sau khi nhận nhiệm vụ để giúp thành phố chuẩn bị vật liệu.",
    giverNpcId: AELIANA_CANONICAL_NPC_ID,
    turnInNpcId: AELIANA_CANONICAL_NPC_ID,
    requiredLevel: 1,
    availability: "AVAILABLE_AT_START",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_collect_wolf_fang",
        type: "COLLECT_ITEM",
        description: "Thu thập Wolf Fang (nhặt mới sau khi nhận nhiệm vụ)",
        targetId: "item_wolf_fang",
        requiredCount: 3,
        countExistingInventoryOnAccept: false,
      },
    ],
    rewards: { exp: 150, gold: 60, items: [] },
  },
  {
    id: "quest_new_beginning",
    floorId: "floor_01",
    name: "A New Beginning",
    description:
      "Hoàn thành cả ba thử thách khởi đầu (Welcome to Aethelgard, First Hunt, Wolf Hunter) và báo cáo lại với Aeliana để nhận vòng cổ Wolf Fang Necklace.",
    giverNpcId: AELIANA_CANONICAL_NPC_ID,
    turnInNpcId: AELIANA_CANONICAL_NPC_ID,
    requiredLevel: 1,
    availability: "PREREQUISITE_LOCKED",
    prerequisiteQuestIds: [
      "quest_welcome_aethelgard",
      "quest_first_hunt",
      "quest_wolf_hunter",
    ],
    objectives: [
      {
        id: "obj_done_q1",
        type: "COMPLETE_QUEST",
        description: "Hoàn thành nhiệm vụ Welcome to Aethelgard",
        targetId: "quest_welcome_aethelgard",
        requiredCount: 1,
      },
      {
        id: "obj_done_q2",
        type: "COMPLETE_QUEST",
        description: "Hoàn thành nhiệm vụ First Hunt",
        targetId: "quest_first_hunt",
        requiredCount: 1,
      },
      {
        id: "obj_done_q3",
        type: "COMPLETE_QUEST",
        description: "Hoàn thành nhiệm vụ Wolf Hunter",
        targetId: "quest_wolf_hunter",
        requiredCount: 1,
      },
      {
        id: "obj_report_aeliana",
        type: "TALK_TO_NPC",
        description: "Báo cáo hoàn thành thử thách tân thủ với Aeliana",
        targetId: AELIANA_CANONICAL_NPC_ID,
        requiredCount: 1,
      },
    ],
    rewards: {
      exp: 200,
      gold: 100,
      items: [{ itemId: "equip_wolf_fang_necklace", quantity: 1 }],
    },
  },
  {
    id: "quest_aethelgard_field_survey",
    floorId: "floor_01",
    name: "Aethelgard Field Survey",
    description:
      "Khảo sát hệ sinh thái và di tích Tầng 1: thu thập 1 tài nguyên tự nhiên và khám phá 1 địa điểm cổ tích tại Aethelgard.",
    giverNpcId: AELIANA_CANONICAL_NPC_ID,
    turnInNpcId: AELIANA_CANONICAL_NPC_ID,
    requiredLevel: 1,
    availability: "AVAILABLE_AT_START",
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_gather_floor1_resource",
        type: "GATHER_RESOURCE",
        description: "Thu thập 1 tài nguyên tự nhiên (gỗ, quặng, thảo dược hoặc cổ vật)",
        targetId: "ANY_RESOURCE",
        requiredCount: 1,
      },
      {
        id: "obj_discover_floor1_location",
        type: "DISCOVER_LOCATION",
        description: "Khám phá 1 địa điểm hoặc bia đá cổ trên Tầng 1",
        targetId: "ANY_LOCATION",
        requiredCount: 1,
      },
    ],
    rewards: {
      exp: 180,
      gold: 80,
      items: [{ itemId: "item_minor_health_potion", quantity: 2 }],
    },
  },
  {
    id: "quest_ancient_ruins_trial",
    floorId: "floor_01",
    name: "Ancient Ruins Trial",
    description:
      "Tiến vào hầm ngục Aethelgard Ancient Ruins ở cực Bắc, vượt qua 3 đợt quái và đánh bại Boss Ancient Ruin Guardian.",
    giverNpcId: AELIANA_CANONICAL_NPC_ID,
    turnInNpcId: AELIANA_CANONICAL_NPC_ID,
    requiredLevel: 1,
    availability: "PREREQUISITE_LOCKED",
    prerequisiteQuestIds: ["quest_welcome_aethelgard"],
    objectives: [
      {
        id: "obj_clear_ancient_ruins",
        type: "CLEAR_DUNGEON",
        description: "Vượt qua hầm ngục Aethelgard Ancient Ruins",
        targetId: "dungeon_aethelgard_ancient_ruins",
        requiredCount: 1,
      },
      {
        id: "obj_defeat_ancient_guardian",
        type: "DEFEAT_BOSS",
        description: "Đánh bại Boss Ancient Ruin Guardian",
        targetId: "ancient_ruin_guardian_boss",
        requiredCount: 1,
      },
    ],
    rewards: {
      exp: 300,
      gold: 150,
      items: [{ itemId: "item_ancient_fragment", quantity: 2 }],
    },
  },
];

export const SHARED_QUEST_BY_ID: Readonly<Record<string, SharedQuestCatalogEntry>> =
  Object.fromEntries(FLOOR_01_SHARED_QUESTS.map((q) => [q.id, q]));

export interface SharedQuestEventMatchInput {
  readonly type: SharedQuestObjectiveType;
  readonly targetId: string;
  readonly secondaryTargetId?: string;
}

/**
 * Pure deterministic matcher shared across API, Realtime Sink, and Web tracker.
 * Supports exact targetId matches as well as category targets (`ANY_RESOURCE`, `ANY_LOCATION`,
 * resource kind like `RESOURCE_TREE`, or specific interactableId).
 */
export function doesQuestEventMatchObjective(
  objective: Pick<SharedQuestObjectiveSpec, "type" | "targetId">,
  event: SharedQuestEventMatchInput,
): boolean {
  if (objective.type !== event.type) {
    return false;
  }
  if (objective.targetId === event.targetId) {
    return true;
  }
  if (event.secondaryTargetId && objective.targetId === event.secondaryTargetId) {
    return true;
  }
  if (objective.type === "GATHER_RESOURCE" && objective.targetId === "ANY_RESOURCE") {
    return true;
  }
  if (objective.type === "DISCOVER_LOCATION" && objective.targetId === "ANY_LOCATION") {
    return true;
  }
  return false;
}
