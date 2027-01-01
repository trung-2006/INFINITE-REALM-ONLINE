/**
 * Shared Floor 1 Tutorial Step Registry & Persistence DTOs (Task 020-D).
 *
 * Single Source of Truth shared across `apps/api` (validation & persistence)
 * and `apps/web` (TutorialEngine & GuidedHUD).
 *
 * Architectural guarantees:
 * - Tutorial is strictly a presentation/guidance layer over the authoritative
 *   Quest Catalog (Task 020-B) and Gameplay State Machine (Task 020-C).
 * - Completing or skipping Tutorial NEVER modifies EXP, Gold, Inventory,
 *   Quests, or Dungeon Unlock eligibility.
 * - Server-backed steps (`SERVER_QUEST`, `SERVER_DUNGEON`) can NEVER be marked
 *   completed by forged client payloads.
 */

export type TutorialAuthorityKind =
  | "CLIENT_UX"
  | "SERVER_QUEST"
  | "SERVER_HYBRID"
  | "SERVER_DUNGEON";

export type Floor1TutorialStepId =
  | "tut_f1_welcome_controls"
  | "tut_f1_meet_aeliana"
  | "tut_f1_combat_basics"
  | "tut_f1_inventory_equipment"
  | "tut_f1_quest_progression"
  | "tut_f1_explore_aethelgard"
  | "tut_f1_ancient_ruins_unlock"
  | "tut_f1_dungeon_guide"
  | "tut_f1_complete";

export interface TutorialNavigationHintSpec {
  readonly kind: "NPC" | "ZONE" | "PORTAL" | "INTERACTABLE" | "NONE";
  readonly targetId: string;
  readonly zoneId: string;
  readonly label: string;
}

export interface TutorialStepSpec {
  readonly id: Floor1TutorialStepId;
  readonly floorId: string;
  readonly phase: number;
  readonly phaseLabel: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly summary: string;
  readonly instructions: readonly string[];
  readonly prerequisiteStepIds: readonly Floor1TutorialStepId[];
  readonly optional: boolean;
  readonly authorityKind: TutorialAuthorityKind;
  readonly relatedQuestIds: readonly string[];
  readonly navigationHint: TutorialNavigationHintSpec;
  readonly completionNotification: string;
}

export interface CharacterTutorialProgressDTO {
  readonly characterId: string;
  readonly floorId: string;
  readonly currentStepId: Floor1TutorialStepId;
  readonly completedStepIds: readonly Floor1TutorialStepId[];
  readonly dismissedHintIds: readonly string[];
  readonly skipped: boolean;
  readonly paused: boolean;
  readonly completed: boolean;
  readonly completedAt: string | null;
  readonly skippedAt: string | null;
  readonly updatedAt: string;
}

export interface UpdateTutorialProgressPayloadDTO {
  readonly currentStepId?: Floor1TutorialStepId;
  readonly completeStepIds?: readonly Floor1TutorialStepId[];
  readonly dismissHintIds?: readonly string[];
  readonly skipped?: boolean;
  readonly paused?: boolean;
  readonly completed?: boolean;
}

export const FLOOR_01_TUTORIAL_STEPS: readonly TutorialStepSpec[] = [
  {
    id: "tut_f1_welcome_controls",
    floorId: "floor_01",
    phase: 1,
    phaseLabel: "Phase 1 · Khởi Đầu",
    title: "Chào Mừng Đến Aethelgard",
    shortTitle: "Điều khiển cơ bản",
    summary:
      "Bạn đã đặt chân tới Sanctuary Plaza — Thánh Đô Tầng 1 của Tháp Vô Tận. Hãy thử di chuyển và quan sát xung quanh.",
    instructions: [
      "Nhấn W / A / S / D để di chuyển nhân vật",
      "Kéo chuột (Mouse) để xoay góc nhìn, giữ Shift để chạy, Space để nhảy",
      "Phím E dùng để tương tác với NPC, vật phẩm rơi và điểm khám phá",
    ],
    prerequisiteStepIds: [],
    optional: false,
    authorityKind: "CLIENT_UX",
    relatedQuestIds: [],
    navigationHint: {
      kind: "NPC",
      targetId: "npc_aethelgard_guide_001",
      zoneId: "STARTING_CITY",
      label: "Sanctuary Plaza · Aeliana",
    },
    completionNotification: "Đã làm quen điều khiển cơ bản! Hãy tìm gặp Aeliana.",
  },
  {
    id: "tut_f1_meet_aeliana",
    floorId: "floor_01",
    phase: 2,
    phaseLabel: "Phase 2 · Gặp Aeliana",
    title: "Gặp Người Dẫn Đường Aeliana",
    shortTitle: "Nhận Q1 từ Aeliana",
    summary:
      "Người Dẫn Đường Aeliana đang chờ bạn ngay phía Đông Bắc quảng trường Sanctuary Plaza.",
    instructions: [
      "Di chuyển tới gần Aeliana theo chỉ dẫn điều hướng",
      "Nhấn E để mở hội thoại với Aeliana",
      "Nhận nhiệm vụ đầu tiên: Welcome to Aethelgard (Q1)",
    ],
    prerequisiteStepIds: ["tut_f1_welcome_controls"],
    optional: false,
    authorityKind: "SERVER_QUEST",
    relatedQuestIds: ["quest_welcome_aethelgard"],
    navigationHint: {
      kind: "NPC",
      targetId: "npc_aethelgard_guide_001",
      zoneId: "STARTING_CITY",
      label: "Aeliana — Sanctuary Plaza",
    },
    completionNotification: "Đã nhận nhiệm vụ Welcome to Aethelgard từ Aeliana!",
  },
  {
    id: "tut_f1_combat_basics",
    floorId: "floor_01",
    phase: 3,
    phaseLabel: "Phase 3 · Chiến Đấu",
    title: "Chiến Đấu & Kỹ Năng Cơ Bản",
    shortTitle: "Thử sức tại Outskirts",
    summary:
      "Tiến qua Cổng Bắc ra Emerald Outskirts để giao chiến với Forest Wolf, sử dụng kỹ năng và thu thập chiến lợi phẩm.",
    instructions: [
      "Nhấn Chuột Trái (LMB) hoặc F để tấn công cận chiến",
      "Nhấn phím 1–4 để thi triển kỹ năng và chú ý thanh HP/MP",
      "Giữ khoảng cách né đòn và nhấn E nhặt Wolf Fang rơi ra (Q2 / Q3)",
    ],
    prerequisiteStepIds: ["tut_f1_meet_aeliana"],
    optional: true,
    authorityKind: "SERVER_HYBRID",
    relatedQuestIds: ["quest_first_hunt", "quest_wolf_hunter"],
    navigationHint: {
      kind: "ZONE",
      targetId: "EMERALD_OUTSKIRTS",
      zoneId: "OUTSKIRTS",
      label: "Emerald Outskirts · Forest Wolf",
    },
    completionNotification: "Đã nắm vững chiến đấu cơ bản! Hãy kiểm tra Túi Đồ và Trang Bị.",
  },
  {
    id: "tut_f1_inventory_equipment",
    floorId: "floor_01",
    phase: 4,
    phaseLabel: "Phase 4 · Trang Bị",
    title: "Túi Đồ & Trang Bị Nhân Vật",
    shortTitle: "Kiểm tra Bag [B] & Gear [V]",
    summary:
      "Quản lý vật phẩm nhặt được, sử dụng bình hồi phục HP/MP và kiểm tra sức mạnh trang bị.",
    instructions: [
      "Nhấn B để mở Inventory — dùng Health / Mana Potion khi cần",
      "Nhấn V để mở Equipment Panel và quan sát chỉ số Base + Bonus",
      "Nhấn C để mở Character Status cộng điểm thuộc tính khi lên cấp",
    ],
    prerequisiteStepIds: ["tut_f1_meet_aeliana"],
    optional: true,
    authorityKind: "CLIENT_UX",
    relatedQuestIds: [],
    navigationHint: {
      kind: "NONE",
      targetId: "",
      zoneId: "STARTING_CITY",
      label: "Mở Túi [B] hoặc Trang Bị [V]",
    },
    completionNotification: "Đã làm quen hệ thống Túi Đồ và Trang Bị!",
  },
  {
    id: "tut_f1_quest_progression",
    floorId: "floor_01",
    phase: 5,
    phaseLabel: "Phase 5 · Nhiệm Vụ",
    title: "Theo Dõi & Hoàn Thành Nhiệm Vụ",
    shortTitle: "Trả nhiệm vụ & nhận thưởng",
    summary:
      "Theo dõi tiến trình trong Quest Journal [J], quay lại gặp Aeliana để hoàn thành Q1 và mở khóa chuỗi nhiệm vụ tiếp theo.",
    instructions: [
      "Nhấn J để xem Nhật Ký Nhiệm Vụ và chọn nhiệm vụ theo dõi",
      "Trò chuyện với Aeliana để hoàn thành Welcome to Aethelgard (Q1) và nhận thưởng",
      "Có thể tiếp tục chuỗi A New Beginning (Q4) sau khi hoàn tất Q1–Q3",
    ],
    prerequisiteStepIds: ["tut_f1_meet_aeliana"],
    optional: false,
    authorityKind: "SERVER_QUEST",
    relatedQuestIds: ["quest_welcome_aethelgard", "quest_new_beginning"],
    navigationHint: {
      kind: "NPC",
      targetId: "npc_aethelgard_guide_001",
      zoneId: "STARTING_CITY",
      label: "Trả nhiệm vụ cho Aeliana",
    },
    completionNotification: "Đã hoàn thành nhiệm vụ khởi đầu! Sẵn sàng khám phá Aethelgard.",
  },
  {
    id: "tut_f1_explore_aethelgard",
    floorId: "floor_01",
    phase: 6,
    phaseLabel: "Phase 6 · Khám Phá",
    title: "Khám Phá Thế Giới Aethelgard",
    shortTitle: "Khảo sát Tầng 1 (Tùy chọn)",
    summary:
      "Aethelgard trải dài từ Sanctuary Plaza qua Emerald Outskirts, Lumina Mystic Forest đến Ancient Ruins & Dungeon Gate.",
    instructions: [
      "Thu thập tài nguyên tự nhiên hoặc khám phá Bia Đá Cổ bằng phím E",
      "Nhiệm vụ bổ sung: Aethelgard Field Survey (Q5 — không bắt buộc để mở Dungeon)",
      "Quay lại Aeliana nhận Ancient Ruins Trial (Q6) bất cứ lúc nào để mở Hầm Ngục",
    ],
    prerequisiteStepIds: ["tut_f1_quest_progression"],
    optional: true,
    authorityKind: "SERVER_HYBRID",
    relatedQuestIds: ["quest_aethelgard_field_survey"],
    navigationHint: {
      kind: "INTERACTABLE",
      targetId: "int_f1_city_tablet_01",
      zoneId: "STARTING_CITY",
      label: "Bia Khởi Nguyên Aethelgard",
    },
    completionNotification: "Đã ghi nhận dấu ấn khám phá Aethelgard!",
  },
  {
    id: "tut_f1_ancient_ruins_unlock",
    floorId: "floor_01",
    phase: 7,
    phaseLabel: "Phase 7 · Mở Hầm Ngục",
    title: "Mở Khóa Aethelgard Ancient Ruins",
    shortTitle: "Mở & tiến vào Ancient Ruins",
    summary:
      "Điều kiện máy chủ mở Hầm Ngục Tầng 1: Hoàn thành Q1 (Welcome to Aethelgard) và nhận Q6 (Ancient Ruins Trial).",
    instructions: [
      "Xác nhận trạng thái mở khóa Dungeon trực tiếp từ máy chủ",
      "Nếu chưa nhận Q6, hãy gặp Aeliana nhận Ancient Ruins Trial",
      "Di chuyển tới Cổng Hầm Ngục phía Bắc (Dungeon Gate) và nhấn E để tiến vào",
    ],
    prerequisiteStepIds: ["tut_f1_quest_progression"],
    optional: false,
    authorityKind: "SERVER_DUNGEON",
    relatedQuestIds: ["quest_welcome_aethelgard", "quest_ancient_ruins_trial"],
    navigationHint: {
      kind: "PORTAL",
      targetId: "portal_gate_to_dungeon",
      zoneId: "DUNGEON_GATE",
      label: "Cổng Hầm Ngục · Ancient Ruins",
    },
    completionNotification: "Đã mở khóa và bước vào Aethelgard Ancient Ruins!",
  },
  {
    id: "tut_f1_dungeon_guide",
    floorId: "floor_01",
    phase: 8,
    phaseLabel: "Phase 8 · Hầm Ngục & Boss",
    title: "Chinh Phục Ancient Ruins & Boss",
    shortTitle: "3 Waves & Ancient Ruin Guardian",
    summary:
      "Vượt qua 3 đợt quái cổ đại để phá vỡ 2 cổng phong ấn và đối đầu Boss 3-Phase Ancient Ruin Guardian.",
    instructions: [
      "Hạ sạch từng đợt quái (Wave 1 → Wave 3) để mở Cổng Phong Ấn",
      "Quan sát cảnh báo đỏ (Telegraph) dưới mặt đất và né đòn Boss",
      "Đánh bại Ancient Ruin Guardian qua 3 Phase để hoàn tất Q6",
    ],
    prerequisiteStepIds: ["tut_f1_ancient_ruins_unlock"],
    optional: false,
    authorityKind: "SERVER_DUNGEON",
    relatedQuestIds: ["quest_ancient_ruins_trial"],
    navigationHint: {
      kind: "ZONE",
      targetId: "AETHELGARD_ANCIENT_RUINS",
      zoneId: "DUNGEON_ENTRANCE",
      label: "Aethelgard Ancient Ruins",
    },
    completionNotification: "Xuất sắc! Bạn đã đánh bại Ancient Ruin Guardian!",
  },
  {
    id: "tut_f1_complete",
    floorId: "floor_01",
    phase: 9,
    phaseLabel: "Phase 9 · Hoàn Tất",
    title: "Hoàn Thành Hướng Dẫn Tầng 1",
    shortTitle: "Chinh phục Aethelgard",
    summary:
      "Chúc mừng nhà thám hiểm! Bạn đã vượt qua thử thách Ancient Ruins và sẵn sàng tự do khám phá toàn bộ Vương Quốc Aethelgard.",
    instructions: [
      "Nhận phần thưởng Dungeon và trả Q6 (Ancient Ruins Trial) nếu chưa nhận",
      "Tiếp tục khám phá 16 điểm bí mật, Party/Guild và hoàn thiện trang bị Tầng 1",
    ],
    prerequisiteStepIds: ["tut_f1_dungeon_guide"],
    optional: false,
    authorityKind: "SERVER_DUNGEON",
    relatedQuestIds: ["quest_ancient_ruins_trial"],
    navigationHint: {
      kind: "NPC",
      targetId: "npc_aethelgard_guide_001",
      zoneId: "STARTING_CITY",
      label: "Aeliana — Sanctuary Plaza",
    },
    completionNotification: "Hoàn tất hướng dẫn Tầng 1 — Aethelgard! Chúc bạn chinh phục Tháp Vô Tận!",
  },
];

export const FLOOR_01_TUTORIAL_STEP_IDS: readonly Floor1TutorialStepId[] =
  FLOOR_01_TUTORIAL_STEPS.map((s) => s.id);

export const SHARED_TUTORIAL_STEP_BY_ID: Readonly<Record<string, TutorialStepSpec>> =
  Object.fromEntries(FLOOR_01_TUTORIAL_STEPS.map((s) => [s.id, s]));

export const DEFAULT_FLOOR_01_TUTORIAL_STEP_ID: Floor1TutorialStepId = "tut_f1_welcome_controls";

export function isValidFloor1TutorialStepId(value: string): value is Floor1TutorialStepId {
  return Object.prototype.hasOwnProperty.call(SHARED_TUTORIAL_STEP_BY_ID, value);
}

export function getTutorialStepById(stepId: string): TutorialStepSpec | null {
  return SHARED_TUTORIAL_STEP_BY_ID[stepId] ?? null;
}

export function createDefaultTutorialProgressDTO(
  characterId: string,
  nowIso = new Date().toISOString(),
): CharacterTutorialProgressDTO {
  return {
    characterId,
    floorId: "floor_01",
    currentStepId: DEFAULT_FLOOR_01_TUTORIAL_STEP_ID,
    completedStepIds: [],
    dismissedHintIds: [],
    skipped: false,
    paused: false,
    completed: false,
    completedAt: null,
    skippedAt: null,
    updatedAt: nowIso,
  };
}
