import type { QuestDefinition } from "../types/Quest.types";

export const AELIANA_NPC_ID = "npc_aethelgard_guide_001";

/**
 * Four Floor 1 prototype quests defined in Task 012.
 * All quests are given by Aeliana (`npc_aethelgard_guide_001`), while the schema
 * supports attaching quests to Blacksmith, Scholar, or future NPCs via `giverNpcId`.
 */
export const QUEST_CONFIGS: readonly QuestDefinition[] = [
  {
    id: "quest_welcome_aethelgard",
    name: "Welcome to Aethelgard",
    description:
      "Làm quen với Sanctuary Plaza và trò chuyện cùng Người Dẫn Đường Aeliana để nắm bắt hành trình tại Tầng 1.",
    giverNpcId: AELIANA_NPC_ID,
    turnInNpcId: AELIANA_NPC_ID,
    requiredLevel: 1,
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: "obj_talk_aeliana",
        type: "TALK_TO_NPC",
        description: "Trò chuyện cùng Aeliana tại Sanctuary Plaza",
        targetId: AELIANA_NPC_ID,
        requiredCount: 1,
      },
    ],
    rewards: {
      exp: 50,
      gold: 20,
      items: [],
    },
  },
  {
    id: "quest_first_hunt",
    name: "First Hunt",
    description:
      "Rời cổng Bắc tiến vào Emerald Outskirts và tiêu diệt 3 cá thể Forest Wolf để chứng minh khả năng chiến đấu.",
    giverNpcId: AELIANA_NPC_ID,
    turnInNpcId: AELIANA_NPC_ID,
    requiredLevel: 1,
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
    rewards: {
      exp: 100,
      gold: 40,
      items: [],
    },
  },
  {
    id: "quest_wolf_hunter",
    name: "Wolf Hunter",
    description:
      "Thu thập 3 Wolf Fang rơi ra từ Forest Wolf sau khi nhận nhiệm vụ để giúp thành phố chuẩn bị vật liệu.",
    giverNpcId: AELIANA_NPC_ID,
    turnInNpcId: AELIANA_NPC_ID,
    requiredLevel: 1,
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
    rewards: {
      exp: 150,
      gold: 60,
      items: [],
    },
  },
  {
    id: "quest_new_beginning",
    name: "A New Beginning",
    description:
      "Hoàn thành cả ba thử thách khởi đầu (Welcome to Aethelgard, First Hunt, Wolf Hunter) và báo cáo lại với Aeliana để nhận vòng cổ Wolf Fang Necklace.",
    giverNpcId: AELIANA_NPC_ID,
    turnInNpcId: AELIANA_NPC_ID,
    requiredLevel: 1,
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
        targetId: AELIANA_NPC_ID,
        requiredCount: 1,
      },
    ],
    rewards: {
      exp: 200,
      gold: 100,
      items: [{ itemId: "equip_wolf_fang_necklace", quantity: 1 }],
    },
  },
];
