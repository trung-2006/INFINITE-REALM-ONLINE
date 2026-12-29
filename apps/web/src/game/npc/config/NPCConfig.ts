import type { NPCConfig } from "../types/NPC.types";

/**
 * Data-driven NPC registry for Floor 1 — Aethelgard.
 * New NPCs can be added here without changing NPCManager, NPCInteractionManager, or UI code.
 *
 * Placement verification against StartingCityBuilder colliders:
 * - Player spawn: (0, 0, -7), facing +Z
 * - Aether Guide: (3.4, 0, -4.2) -> open Sanctuary Plaza edge, 4.40m from spawn, clear of fountain (0,2,r=2.75) & lamps (5.2,-8)
 * - Blacksmith:   (13.4, 0, -10.8) -> directly in front of Apothecary/Forge (minX=16.55), facing West toward plaza
 * - Scholar:      (-17.4, 0, 3.4) -> in front of Arcane Library (maxX=-20.25), clear of lamp (-16,2) & planters
 */
export const FLOOR_01_NPCS: readonly NPCConfig[] = [
  {
    id: "npc_aether_guide",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Aether Guide",
    title: "Hướng Dẫn Tân Thủ",
    description: "Người dẫn đường của Sanctuary Plaza, hỗ trợ các nhà thám hiểm mới đặt chân đến Tầng 1.",
    type: "GUIDE",
    visualPreset: "aether_guide",
    position: { x: 3.4, y: 0, z: -4.2 },
    rotationY: -2.26, // Faces Southwest toward player spawn (0, 0, -7)
    interactionRadius: 3.6,
    colliderRadius: 0.42,
    accentColor: "#7ad3ff",
    icon: "✦",
    dialogue: {
      rootNodeId: "root",
      greeting: "Chào mừng đến với Aethelgard, nhà thám hiểm.",
      nodes: {
        root: {
          id: "root",
          text: "Chào mừng đến với Aethelgard, nhà thám hiểm. Ta là Aether Guide của Sanctuary Plaza — nơi khởi đầu hành trình chinh phục 100 tầng tháp. Ngươi muốn tìm hiểu điều gì trước?",
          choices: [
            { id: "about_aethelgard", label: "1. Aethelgard là nơi nào?", nextNodeId: "aethelgard_info" },
            { id: "about_controls", label: "2. Làm thế nào để điều khiển và di chuyển?", nextNodeId: "controls_info" },
            { id: "about_outskirts", label: "3. Làm sao đến Emerald Outskirts?", nextNodeId: "outskirts_info" },
            { id: "goodbye", label: "4. Tạm biệt.", action: "END_DIALOGUE" },
          ],
        },
        aethelgard_info: {
          id: "aethelgard_info",
          text: "Aethelgard là thành phố khởi đầu của Tầng 1, được xây dựng quanh Đài Phun Nước Aether và Tháp Đồng Hồ cổ. Đây là vùng an toàn để các nhà thám hiểm gặp gỡ Thợ Rèn, Học Giả và chuẩn bị trước khi tiến ra ngoại ô.",
          choices: [
            { id: "to_outskirts_from_info", label: "Vậy bên ngoài cổng thành có gì?", nextNodeId: "outskirts_info" },
            { id: "back_root", label: "Quay lại câu hỏi khác", action: "RETURN_ROOT" },
            { id: "end_from_info", label: "Cảm ơn, hẹn gặp lại.", action: "END_DIALOGUE" },
          ],
        },
        controls_info: {
          id: "controls_info",
          text: "Dùng phím W, A, S, D để di chuyển theo hướng camera. Giữ Shift để chạy nhanh và nhấn Space để nhảy qua các bậc đá. Kéo chuột để xoay góc nhìn, cuộn chuột để thu phóng, và nhấn E khi đứng gần NPC để trò chuyện. (Hệ thống chiến đấu sẽ được mở khóa ở các giai đoạn phát triển tiếp theo.)",
          choices: [
            { id: "back_root", label: "Quay lại menu chính", action: "RETURN_ROOT" },
            { id: "end_from_controls", label: "Ta đã hiểu, tạm biệt.", action: "END_DIALOGUE" },
          ],
        },
        outskirts_info: {
          id: "outskirts_info",
          text: "Hãy đi thẳng về hướng Bắc dọc theo đại lộ lát đá chính, vượt qua Cổng Thành Bắc có hai tháp canh lớn. Ngay bên ngoài cổng là Emerald Outskirts với đồng cỏ xanh và hồ nước yên bình; đi tiếp qua cây cầu đá sẽ dẫn tới Mystic Forest và Cổng Dungeon Tầng 1.",
          choices: [
            { id: "back_root", label: "Hỏi chuyện khác", action: "RETURN_ROOT" },
            { id: "end_from_outskirts", label: "Ta sẽ lên đường ngay!", action: "END_DIALOGUE" },
          ],
        },
      },
    },
  },
  {
    id: "npc_blacksmith",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Blacksmith",
    title: "Thợ Rèn Lò Aether",
    description: "Nghệ nhân rèn vũ khí và giáp trụ đứng trước xưởng rèn phía Đông Nam Sanctuary Plaza.",
    type: "BLACKSMITH",
    visualPreset: "blacksmith",
    position: { x: 13.4, y: 0, z: -10.8 },
    rotationY: -Math.PI / 2, // Faces West toward Sanctuary Plaza
    interactionRadius: 3.6,
    colliderRadius: 0.44,
    accentColor: "#f59e0b",
    icon: "⚒",
    dialogue: {
      rootNodeId: "root",
      greeting: "Hừm, thêm một gương mặt mới ở Sanctuary Plaza! Lò rèn vẫn đang cháy rực đây.",
      nodes: {
        root: {
          id: "root",
          text: "Hừm, thêm một gương mặt mới ở Sanctuary Plaza! Ta phụ trách rèn đúc tại xưởng phía Đông Nam này. Hiện tại quầy giao dịch và lò chế tạo chưa mở cửa, nhưng ta có thể giải thích về vũ khí, trang bị và cường hóa.",
          choices: [
            { id: "ask_weapons", label: "1. Có những loại vũ khí nào tại Aethelgard?", nextNodeId: "weapons_info" },
            { id: "ask_armor", label: "2. Trang bị và giáp trụ quan trọng thế nào?", nextNodeId: "armor_info" },
            { id: "ask_enhance", label: "3. Cường hóa trang bị hoạt động ra sao?", nextNodeId: "enhance_info" },
            { id: "goodbye", label: "4. Tạm biệt bác thợ rèn.", action: "END_DIALOGUE" },
          ],
        },
        weapons_info: {
          id: "weapons_info",
          text: "Các nhà thám hiểm ở Tầng 1 thường chọn Trường Kiếm cân bằng, Song Đao tốc độ, Trượng Aether dẫn truyền ma lực hoặc Cung Tên tầm xa. Mọi vũ khí tốt đều cần hợp kim thép lạnh kết hợp tinh thể Aether tinh khiết.",
          choices: [
            { id: "weapons_to_enhance", label: "Làm sao để tăng sức mạnh vũ khí?", nextNodeId: "enhance_info" },
            { id: "back_root", label: "Quay lại chủ đề khác", action: "RETURN_ROOT" },
            { id: "end_weapons", label: "Cảm ơn, tôi đi đây.", action: "END_DIALOGUE" },
          ],
        },
        armor_info: {
          id: "armor_info",
          text: "Giáp nhẹ giúp di chuyển linh hoạt trong Mystic Forest, còn giáp bản kim loại bảo vệ tốt trước đòn đánh trực diện trong hầm ngục. Hãy chú ý cân bằng giữa phòng thủ và tốc độ phản ứng.",
          choices: [
            { id: "back_root", label: "Quay lại chủ đề khác", action: "RETURN_ROOT" },
            { id: "end_armor", label: "Hiểu rồi, hẹn gặp lại.", action: "END_DIALOGUE" },
          ],
        },
        enhance_info: {
          id: "enhance_info",
          text: "Cường hóa là kỹ thuật truyền năng lượng từ tinh thể Aether vào thớ kim loại để nâng chỉ số vũ khí và giáp. Khi hệ thống chế tạo và kho đồ được triển khai trong tương lai, ngươi có thể mang nguyên liệu quay lại đây để ta kiểm tra.",
          choices: [
            { id: "back_root", label: "Quay lại menu chính", action: "RETURN_ROOT" },
            { id: "end_enhance", label: "Tôi sẽ quay lại sau. Tạm biệt!", action: "END_DIALOGUE" },
          ],
        },
      },
    },
  },
  {
    id: "npc_scholar",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Scholar",
    title: "Học Giả Thư Viện Ma Thuật",
    description: "Nhà nghiên cứu cổ sử đứng trước Thư Viện Ma Thuật phía Tây, lưu giữ tri thức về Aethelgard và Tầng 1.",
    type: "SCHOLAR",
    visualPreset: "scholar",
    position: { x: -17.4, y: 0, z: 3.4 },
    rotationY: Math.PI / 2 + 0.16, // Faces East-Southeast toward the Cross Boulevard
    interactionRadius: 3.6,
    colliderRadius: 0.42,
    accentColor: "#c084fc",
    icon: "◈",
    dialogue: {
      rootNodeId: "root",
      greeting: "Xin chào, nhà thám hiểm. Những cuộn thư cổ vẫn đang thì thầm về lịch sử thế giới này.",
      nodes: {
        root: {
          id: "root",
          text: "Xin chào, nhà thám hiểm. Ta nghiên cứu cổ sử tại Thư Viện Ma Thuật phía Tây. Nếu ngươi muốn hiểu nguồn gốc của Aethelgard, Cổng Dungeon Tầng 1 hay bí ẩn của tòa tháp vô tận, cứ việc hỏi.",
          choices: [
            { id: "ask_history", label: "1. Lịch sử của Aethelgard là gì?", nextNodeId: "history_info" },
            { id: "ask_dungeon", label: "2. Cổng Dungeon Tầng 1 ở phía Bắc có gì đặc biệt?", nextNodeId: "dungeon_info" },
            { id: "ask_secrets", label: "3. Bí mật của thế giới 100 tầng là gì?", nextNodeId: "secrets_info" },
            { id: "goodbye", label: "4. Tạm biệt học giả.", action: "END_DIALOGUE" },
          ],
        },
        history_info: {
          id: "history_info",
          text: "Aethelgard được lập nên quanh mạch Aether nguyên thủy ngay dưới Đài Phun Nước trung tâm. Tháp Đồng Hồ ở góc Tây Bắc không chỉ báo giờ mà còn ổn định dòng chảy ma lực cho toàn bộ Sanctuary Plaza.",
          choices: [
            { id: "history_to_secrets", label: "Mạch Aether đó liên quan gì đến 100 tầng?", nextNodeId: "secrets_info" },
            { id: "back_root", label: "Quay lại câu hỏi khác", action: "RETURN_ROOT" },
            { id: "end_history", label: "Thật thú vị, tạm biệt.", action: "END_DIALOGUE" },
          ],
        },
        dungeon_info: {
          id: "dungeon_info",
          text: "Ở cực Bắc sau cánh rừng Mystic Forest là Cổng Dungeon Tầng 1 với hai cột obelisk cổ và vòng ma trận tím. Tương truyền chỉ những ai vượt qua thử thách phía sau cánh cổng ấy mới có thể mở đường lên Tầng 2.",
          choices: [
            { id: "back_root", label: "Quay lại câu hỏi khác", action: "RETURN_ROOT" },
            { id: "end_dungeon", label: "Ta sẽ đến quan sát cánh cổng đó.", action: "END_DIALOGUE" },
          ],
        },
        secrets_info: {
          id: "secrets_info",
          text: "Infinite Realm không phải một lục địa thông thường mà là 100 tầng thế giới xếp chồng, mỗi tầng mang sinh thái và quy luật Aether riêng. Những cụm tinh thể phát sáng trong Mystic Forest chính là mảnh vỡ rơi xuống từ các tầng cao hơn.",
          choices: [
            { id: "back_root", label: "Quay lại menu chính", action: "RETURN_ROOT" },
            { id: "end_secrets", label: "Cảm ơn về tri thức quý giá. Tạm biệt!", action: "END_DIALOGUE" },
          ],
        },
      },
    },
  },
];

export const NPC_CONFIG_BY_MAP: Readonly<Record<string, readonly NPCConfig[]>> = {
  floor_01_aethelgard: FLOOR_01_NPCS,
};

export function getNPCsForMap(mapId: string): readonly NPCConfig[] {
  return NPC_CONFIG_BY_MAP[mapId] ?? [];
}
