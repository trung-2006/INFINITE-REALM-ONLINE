import type { DialogueDefinition, NPCConfig } from "../types/NPC.types";

/**
 * Data-driven Dialogue registry keyed by dialogueId.
 * Kept strictly separate from React UI components so dialogues scale cleanly.
 */
export const DIALOGUE_REGISTRY: Readonly<Record<string, DialogueDefinition>> = {
  dlg_aeliana_intro: {
    dialogueId: "dlg_aeliana_intro",
    npcId: "npc_aethelgard_guide_001",
    speaker: "Aeliana",
    rootNodeId: "root",
    nodes: {
      root: {
        id: "root",
        speaker: "Aeliana",
        text: "Chào mừng ngươi đến với Aethelgard. Đây là tầng đầu tiên của thế giới mà ngươi sắp khám phá.",
        choices: [
          { id: "where_is_this", label: "Đây là nơi nào?", nextNodeId: "node_where" },
          { id: "what_next", label: "Ta cần làm gì tiếp theo?", nextNodeId: "node_next" },
          { id: "farewell", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      node_where: {
        id: "node_where",
        speaker: "Aeliana",
        text: "Đây là Aethelgard, vùng đất khởi đầu của những người bước chân vào thế giới này.",
        choices: [
          { id: "ask_next_from_where", label: "Ta cần làm gì tiếp theo?", nextNodeId: "node_next" },
          { id: "back_root", label: "Quay lại lời chào ban đầu", action: "RETURN_ROOT" },
          { id: "farewell_from_where", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      node_next: {
        id: "node_next",
        speaker: "Aeliana",
        text: "Hãy khám phá Sanctuary Plaza, tìm hiểu những khu vực xung quanh và chuẩn bị cho hành trình phía trước.",
        choices: [
          { id: "ask_where_from_next", label: "Đây là nơi nào?", nextNodeId: "node_where" },
          { id: "back_root", label: "Quay lại lời chào ban đầu", action: "RETURN_ROOT" },
          { id: "farewell_from_next", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      node_goodbye: {
        id: "node_goodbye",
        speaker: "Aeliana",
        text: "Chúc ngươi có một hành trình thuận lợi. Hẹn gặp lại!",
        choices: [
          { id: "end_dialogue", label: "Kết thúc hội thoại", action: "END_DIALOGUE" },
        ],
      },
    },
  },
  dlg_blacksmith_intro: {
    dialogueId: "dlg_blacksmith_intro",
    npcId: "npc_blacksmith",
    speaker: "Blacksmith",
    rootNodeId: "root",
    nodes: {
      root: {
        id: "root",
        speaker: "Blacksmith",
        text: "Lò rèn của Aethelgard luôn rực lửa! Quầy giao dịch và chế tạo chưa mở cửa, nhưng ta có thể chia sẻ kinh nghiệm về vũ khí và trang bị.",
        choices: [
          { id: "ask_weapons", label: "Có những loại vũ khí nào tại Aethelgard?", nextNodeId: "weapons_info" },
          { id: "ask_enhance", label: "Cường hóa trang bị hoạt động ra sao?", nextNodeId: "enhance_info" },
          { id: "farewell", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      weapons_info: {
        id: "weapons_info",
        speaker: "Blacksmith",
        text: "Các nhà thám hiểm ở Tầng 1 thường chọn Trường Kiếm cân bằng, Song Đao tốc độ, Trượng Aether dẫn truyền ma lực hoặc Cung Tên tầm xa.",
        choices: [
          { id: "weapons_to_enhance", label: "Làm sao để tăng sức mạnh vũ khí?", nextNodeId: "enhance_info" },
          { id: "back_root", label: "Quay lại chủ đề khác", action: "RETURN_ROOT" },
          { id: "end_weapons", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      enhance_info: {
        id: "enhance_info",
        speaker: "Blacksmith",
        text: "Cường hóa truyền năng lượng tinh thể Aether vào thớ kim loại để nâng chỉ số vũ khí và giáp. Khi hệ thống chế tạo mở khóa, hãy quay lại đây.",
        choices: [
          { id: "back_root", label: "Quay lại menu chính", action: "RETURN_ROOT" },
          { id: "end_enhance", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      node_goodbye: {
        id: "node_goodbye",
        speaker: "Blacksmith",
        text: "Giữ lưỡi kiếm sắc bén và bình an trên mọi nẻo đường, nhà thám hiểm!",
        choices: [
          { id: "end_dialogue", label: "Kết thúc hội thoại", action: "END_DIALOGUE" },
        ],
      },
    },
  },
  dlg_scholar_intro: {
    dialogueId: "dlg_scholar_intro",
    npcId: "npc_scholar",
    speaker: "Scholar",
    rootNodeId: "root",
    nodes: {
      root: {
        id: "root",
        speaker: "Scholar",
        text: "Xin chào, nhà thám hiểm. Ta nghiên cứu cổ sử tại Thư Viện Ma Thuật phía Tây. Ngươi muốn tra cứu ghi chép nào?",
        choices: [
          { id: "ask_history", label: "Lịch sử của Aethelgard là gì?", nextNodeId: "history_info" },
          { id: "ask_dungeon", label: "Cổng Dungeon Tầng 1 ở phía Bắc có gì đặc biệt?", nextNodeId: "dungeon_info" },
          { id: "farewell", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      history_info: {
        id: "history_info",
        speaker: "Scholar",
        text: "Aethelgard được lập nên quanh mạch Aether nguyên thủy dưới Đài Phun Nước trung tâm. Tháp Đồng Hồ ở góc Tây Bắc giúp ổn định dòng chảy ma lực của thành phố.",
        choices: [
          { id: "history_to_dungeon", label: "Còn Cổng Dungeon phía Bắc thì sao?", nextNodeId: "dungeon_info" },
          { id: "back_root", label: "Quay lại câu hỏi khác", action: "RETURN_ROOT" },
          { id: "end_history", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      dungeon_info: {
        id: "dungeon_info",
        speaker: "Scholar",
        text: "Ở cực Bắc sau rừng Mystic Forest là Cổng Dungeon Tầng 1 với hai cột obelisk cổ và vòng ma trận tím — nơi thử thách các nhà thám hiểm muốn tiến lên tầng cao hơn.",
        choices: [
          { id: "back_root", label: "Quay lại câu hỏi khác", action: "RETURN_ROOT" },
          { id: "end_dungeon", label: "Tạm biệt.", nextNodeId: "node_goodbye" },
        ],
      },
      node_goodbye: {
        id: "node_goodbye",
        speaker: "Scholar",
        text: "Nguyện ánh sáng tri thức soi đường cho bước chân của ngươi!",
        choices: [
          { id: "end_dialogue", label: "Kết thúc hội thoại", action: "END_DIALOGUE" },
        ],
      },
    },
  },
};

export function getDialogueById(dialogueId: string): DialogueDefinition | null {
  return DIALOGUE_REGISTRY[dialogueId] ?? null;
}

/**
 * Data-driven NPC registry for Floor 1 — Aethelgard.
 * Primary Guide NPC: Aeliana (`npc_aethelgard_guide_001`) at Sanctuary Plaza,
 * accompanied by Blacksmith and Scholar to validate multi-NPC architecture.
 */
export const FLOOR_01_NPCS: readonly NPCConfig[] = [
  {
    id: "npc_aethelgard_guide_001",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Aeliana",
    title: "Người Dẫn Đường Aethelgard",
    description: "Người dẫn đường tại Sanctuary Plaza, chào đón và định hướng cho các nhà thám hiểm mới.",
    type: "GUIDE",
    position: { x: 3.4, y: 0, z: -4.2 },
    rotationY: -2.26, // Faces Southwest toward player spawn (0, 0, -7)
    interactionRadius: 3.6,
    colliderRadius: 0.42,
    dialogueId: "dlg_aeliana_intro",
    visual: {
      preset: "aeliana_guide",
      accentColor: "#7ad3ff",
      icon: "✦",
      nameplateHeight: 2.68,
    },
  },
  {
    id: "npc_blacksmith",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Blacksmith",
    title: "Thợ Rèn Lò Aether",
    description: "Nghệ nhân rèn vũ khí đứng trước xưởng rèn phía Đông Nam Sanctuary Plaza.",
    type: "BLACKSMITH",
    position: { x: 13.4, y: 0, z: -10.8 },
    rotationY: -Math.PI / 2,
    interactionRadius: 3.6,
    colliderRadius: 0.44,
    dialogueId: "dlg_blacksmith_intro",
    visual: {
      preset: "blacksmith",
      accentColor: "#f59e0b",
      icon: "⚒",
      nameplateHeight: 2.7,
    },
  },
  {
    id: "npc_scholar",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Scholar",
    title: "Học Giả Thư Viện Ma Thuật",
    description: "Nhà nghiên cứu cổ sử đứng trước Thư Viện Ma Thuật phía Tây Sanctuary Plaza.",
    type: "SCHOLAR",
    position: { x: -17.4, y: 0, z: 3.4 },
    rotationY: Math.PI / 2 + 0.16,
    interactionRadius: 3.6,
    colliderRadius: 0.42,
    dialogueId: "dlg_scholar_intro",
    visual: {
      preset: "scholar",
      accentColor: "#c084fc",
      icon: "◈",
      nameplateHeight: 2.95,
    },
  },
];

export const NPC_CONFIG_BY_MAP: Readonly<Record<string, readonly NPCConfig[]>> = {
  floor_01_aethelgard: FLOOR_01_NPCS,
};

export function getNPCsForMap(mapId: string): readonly NPCConfig[] {
  return NPC_CONFIG_BY_MAP[mapId] ?? [];
}
