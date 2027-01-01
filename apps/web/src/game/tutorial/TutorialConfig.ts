import type { DungeonGuideTip, SupportedControlItem } from "./TutorialTypes";

/**
 * Exact control reminder table matching `InputManager.ts` bindings (zero invented keys).
 */
export const SUPPORTED_CONTROL_ITEMS: readonly SupportedControlItem[] = [
  { keys: "W/A/S/D", label: "Di chuyển", group: "movement" },
  { keys: "Mouse", label: "Điều khiển góc nhìn", group: "movement" },
  { keys: "Shift", label: "Chạy nhanh", group: "movement" },
  { keys: "Space", label: "Nhảy", group: "movement" },
  { keys: "E", label: "Tương tác", group: "movement" },
  { keys: "LMB / F", label: "Tấn công", group: "combat" },
  { keys: "1–4", label: "Sử dụng Skill", group: "combat" },
  { keys: "B", label: "Inventory", group: "ui" },
  { keys: "J", label: "Quest Journal", group: "ui" },
  { keys: "C", label: "Character Status", group: "ui" },
  { keys: "V", label: "Equipment", group: "ui" },
  { keys: "G", label: "Guild", group: "ui" },
] as const;

export const FLOOR_01_ZONE_LABELS: Readonly<Record<string, string>> = {
  STARTING_CITY: "Sanctuary Plaza",
  SANCTUARY_PLAZA: "Sanctuary Plaza",
  OUTSKIRTS: "Emerald Outskirts",
  EMERALD_OUTSKIRTS: "Emerald Outskirts",
  MYSTIC_FOREST: "Lumina Mystic Forest",
  LUMINA_MYSTIC_FOREST: "Lumina Mystic Forest",
  DUNGEON_GATE: "Aethelgard Dungeon Gate",
  AETHELGARD_DUNGEON_GATE: "Aethelgard Dungeon Gate",
  DUNGEON_ENTRANCE: "Aethelgard Ancient Ruins",
  DUNGEON_CORRIDOR: "Ancient Ruins · Hành Lang",
  DUNGEON_SANCTUARY: "Ancient Ruins · Điện Phong Ấn",
  DUNGEON_BOSS_CHAMBER: "Ancient Ruins · Đại Sảnh Boss",
  AETHELGARD_ANCIENT_RUINS: "Aethelgard Ancient Ruins",
};

export function getDungeonGuideForLiveState(input: {
  readonly currentWave: number;
  readonly totalWaves: number;
  readonly allWavesCleared: boolean;
  readonly bossActive: boolean;
  readonly bossPhase: number;
  readonly bossName: string;
  readonly bossDefeated: boolean;
}): DungeonGuideTip {
  if (input.bossDefeated) {
    return {
      stageLabel: "HẦM NGỤC HOÀN TẤT",
      title: `${input.bossName} Đã Bị Đánh Bại`,
      tips: [
        "Nhận phần thưởng Dungeon trên bảng kết quả hoặc tại cổng thoát",
        "Tiến độ Q6 (Ancient Ruins Trial) đã được máy chủ ghi nhận",
      ],
      isBossStage: true,
    };
  }

  if (input.bossActive || input.allWavesCleared) {
    const phaseTip =
      input.bossPhase >= 3
        ? "Phase 3 (Cuồng Nộ): Đòn diện rộng liên hoàn — ưu tiên né vòng đỏ rồi tung kỹ năng [1–4]!"
        : input.bossPhase === 2
          ? "Phase 2 (Nổi Giận): Boss kích hoạt Ancient Energy Eruption — di chuyển liên tục khỏi vùng cảnh báo!"
          : "Phase 1 (Thức Tỉnh): Quan sát Ruin Shockwave màu đỏ dưới đất, né kịp rồi phản công!";
    return {
      stageLabel: `BOSS · PHASE ${Math.max(1, input.bossPhase)}/3`,
      title: `Đối Đầu ${input.bossName}`,
      tips: [
        phaseTip,
        "Theo dõi thanh HP/MP và dùng Potion trong túi [B] khi HP thấp",
      ],
      isBossStage: true,
    };
  }

  const waveNum = Math.max(1, input.currentWave);
  const gateTip =
    waveNum === 1
      ? "Hạ toàn bộ quái Đợt 1 để mở Cổng Phong Ấn Thứ Nhất tiến vào Hành Lang Cổ."
      : waveNum === 2
        ? "Đợt 2 xuất hiện Skeleton Warrior — dùng kỹ năng diện rộng [3] hoặc bắn xa [2] để giữ khoảng cách."
        : "Đợt 3 là đợt cuối trước Đại Sảnh Boss — hạ sạch để phá Cổng Phong Ấn Boss!";

  return {
    stageLabel: `WAVE ${waveNum}/${input.totalWaves}`,
    title: "Aethelgard Ancient Ruins — 3 Đợt Quái",
    tips: [
      gateTip,
      "Cổng phong ấn tự động mở sau khi máy chủ xác nhận sạch đợt quái hiện tại.",
    ],
    isBossStage: false,
  };
}
