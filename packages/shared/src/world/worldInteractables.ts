export type WorldInteractableKind =
  | "RESOURCE_TREE"
  | "RESOURCE_ORE"
  | "RESOURCE_HERB"
  | "RESOURCE_RELIC"
  | "EXPLORATION_POINT"
  | "TREASURE_CHEST";

export type TreasureChestTier = "COMMON" | "RARE" | "HIDDEN";

export type WorldInteractableState =
  | "AVAILABLE"
  | "GATHERING"
  | "DEPLETED"
  | "LOCKED"
  | "UNLOCKED"
  | "OPENED"
  | "DISCOVERED";

export interface WorldInteractableLootEntry {
  readonly itemId: string;
  readonly dropChance: number;
  readonly minQuantity: number;
  readonly maxQuantity: number;
}

export interface WorldInteractableRewardSpec {
  readonly exp: number;
  readonly gold: number;
  readonly lootTable: readonly WorldInteractableLootEntry[];
}

export interface WorldInteractableDefinition {
  readonly id: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly biome: "SANCTUARY_CAPITAL" | "EMERALD_OUTSKIRTS" | "LUMINA_MYSTIC_FOREST" | "ANCIENT_RUINS";
  readonly kind: WorldInteractableKind;
  readonly name: string;
  readonly subtitle: string;
  readonly promptAction: string;
  readonly x: number;
  readonly z: number;
  readonly interactionRadius: number;
  readonly gatherDurationMs: number;
  readonly cooldownMs: number;
  readonly respawnSeconds: number;
  readonly priority: number;
  readonly treasureTier?: TreasureChestTier;
  readonly loreTitle?: string;
  readonly loreBody?: string;
  readonly reward: WorldInteractableRewardSpec;
}

/**
 * Floor 1 — Kingdom of Aethelgard (16 reachable, collision-free interactables across 4 biomes).
 * Reusable 100-Floor registry keyed by mapId / floorId.
 */
export const FLOOR_01_WORLD_INTERACTABLES: readonly WorldInteractableDefinition[] = [
  // ======================== SANCTUARY CAPITAL (4) ========================
  {
    id: "int_f1_city_tablet_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    biome: "SANCTUARY_CAPITAL",
    kind: "EXPLORATION_POINT",
    name: "Bia Khởi Nguyên Aethelgard",
    subtitle: "Di tích lịch sử · Sanctuary Plaza",
    promptAction: "Khám phá",
    x: 6.5,
    z: -14.5,
    interactionRadius: 3.4,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 80,
    loreTitle: "Biên Niên Sử Vương Quốc Aethelgard",
    loreBody:
      "Thánh Đô Aethelgard được dựng trên nền đá cổ từ Kỷ Nguyên Đầu Tiên — nơi trăm tầng Tháp Vô Tận bắt đầu giao hòa với dòng chảy Aether.",
    reward: { exp: 35, gold: 15, lootTable: [] },
  },
  {
    id: "int_f1_city_landmark_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    biome: "SANCTUARY_CAPITAL",
    kind: "EXPLORATION_POINT",
    name: "Mạch Nguồn Đài Phun Nước",
    subtitle: "Địa danh · Sanctuary Plaza",
    promptAction: "Kiểm tra",
    x: -6.5,
    z: -14.5,
    interactionRadius: 3.4,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 78,
    loreTitle: "Dòng Chảy Aether Trung Tâm",
    loreBody:
      "Tinh thể xanh trên đỉnh đài phun nước lọc tinh khí từ sông Silverbrook, bảo hộ mọi mạo hiểm giả đặt chân đến Tầng 1.",
    reward: { exp: 35, gold: 15, lootTable: [] },
  },
  {
    id: "int_f1_city_chest_common_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    biome: "SANCTUARY_CAPITAL",
    kind: "TREASURE_CHEST",
    treasureTier: "COMMON",
    name: "Rương Tiếp Tế Cổng Bắc",
    subtitle: "Rương Phổ Thông · Gate District",
    promptAction: "Mở rương",
    x: 10.5,
    z: 21.0,
    interactionRadius: 3.2,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 90,
    reward: {
      exp: 40,
      gold: 25,
      lootTable: [
        { itemId: "item_minor_health_potion", dropChance: 1.0, minQuantity: 1, maxQuantity: 2 },
        { itemId: "item_aethelgard_timber", dropChance: 1.0, minQuantity: 2, maxQuantity: 3 },
      ],
    },
  },
  {
    id: "int_f1_city_relic_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    biome: "SANCTUARY_CAPITAL",
    kind: "RESOURCE_RELIC",
    name: "Mảnh Đá Cổng Thành Cổ",
    subtitle: "Vật liệu khám phá · Gate District",
    promptAction: "Thu thập",
    x: -10.5,
    z: 21.0,
    interactionRadius: 3.2,
    gatherDurationMs: 1000,
    cooldownMs: 1500,
    respawnSeconds: 25,
    priority: 70,
    reward: {
      exp: 15,
      gold: 5,
      lootTable: [
        { itemId: "item_runestone_shard", dropChance: 1.0, minQuantity: 1, maxQuantity: 2 },
      ],
    },
  },

  // ======================== EMERALD OUTSKIRTS (4) ========================
  {
    id: "int_f1_outskirts_tree_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    biome: "EMERALD_OUTSKIRTS",
    kind: "RESOURCE_TREE",
    name: "Cây Sồi Lục Bảo",
    subtitle: "Tài nguyên gỗ · Emerald Outskirts",
    promptAction: "Khai thác gỗ",
    x: 9.5,
    z: 42.0,
    interactionRadius: 3.4,
    gatherDurationMs: 1200,
    cooldownMs: 1500,
    respawnSeconds: 20,
    priority: 70,
    reward: {
      exp: 18,
      gold: 0,
      lootTable: [
        { itemId: "item_aethelgard_timber", dropChance: 1.0, minQuantity: 2, maxQuantity: 3 },
      ],
    },
  },
  {
    id: "int_f1_outskirts_ore_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    biome: "EMERALD_OUTSKIRTS",
    kind: "RESOURCE_ORE",
    name: "Mạch Quặng Bạc Silverbrook",
    subtitle: "Quặng khoáng · Emerald Outskirts",
    promptAction: "Đào quặng",
    x: -9.5,
    z: 48.0,
    interactionRadius: 3.4,
    gatherDurationMs: 1400,
    cooldownMs: 1500,
    respawnSeconds: 25,
    priority: 72,
    reward: {
      exp: 22,
      gold: 0,
      lootTable: [
        { itemId: "item_silver_ore", dropChance: 1.0, minQuantity: 1, maxQuantity: 2 },
      ],
    },
  },
  {
    id: "int_f1_outskirts_landmark_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    biome: "EMERALD_OUTSKIRTS",
    kind: "EXPLORATION_POINT",
    name: "Cột Mốc Thương Nhân Silverbrook",
    subtitle: "Địa danh · Emerald Outskirts",
    promptAction: "Khám phá",
    x: 10.5,
    z: 56.0,
    interactionRadius: 3.5,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 80,
    loreTitle: "Tuyến Đường Thương Nhân Cổ",
    loreBody:
      "Con đường đá nối Thánh Đô với Rừng Lumina từng là huyết mạch vận chuyển dược thảo phát sáng trước khi bầy Forest Wolf xuất hiện.",
    reward: { exp: 45, gold: 20, lootTable: [] },
  },
  {
    id: "int_f1_outskirts_chest_common_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    biome: "EMERALD_OUTSKIRTS",
    kind: "TREASURE_CHEST",
    treasureTier: "COMMON",
    name: "Rương Lữ Khách Bờ Sông",
    subtitle: "Rương Phổ Thông · Emerald Outskirts",
    promptAction: "Mở rương",
    x: -8.5,
    z: 62.0,
    interactionRadius: 3.2,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 90,
    reward: {
      exp: 50,
      gold: 35,
      lootTable: [
        { itemId: "item_minor_mana_potion", dropChance: 1.0, minQuantity: 1, maxQuantity: 2 },
        { itemId: "item_silver_ore", dropChance: 1.0, minQuantity: 2, maxQuantity: 2 },
      ],
    },
  },

  // ======================== LUMINA MYSTIC FOREST (4) ========================
  {
    id: "int_f1_forest_herb_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "MYSTIC_FOREST",
    biome: "LUMINA_MYSTIC_FOREST",
    kind: "RESOURCE_HERB",
    name: "Thảo Dược Phát Sáng Lumina",
    subtitle: "Thảo dược hiếm · Lumina Forest",
    promptAction: "Hái thảo dược",
    x: 8.5,
    z: 78.0,
    interactionRadius: 3.4,
    gatherDurationMs: 1000,
    cooldownMs: 1500,
    respawnSeconds: 20,
    priority: 74,
    reward: {
      exp: 24,
      gold: 0,
      lootTable: [
        { itemId: "item_lumina_herb", dropChance: 1.0, minQuantity: 1, maxQuantity: 3 },
      ],
    },
  },
  {
    id: "int_f1_forest_tree_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "MYSTIC_FOREST",
    biome: "LUMINA_MYSTIC_FOREST",
    kind: "RESOURCE_TREE",
    name: "Cổ Thụ Nhựa Aether",
    subtitle: "Tài nguyên rừng cổ · Lumina Forest",
    promptAction: "Thu hoạch gỗ",
    x: -9.5,
    z: 84.0,
    interactionRadius: 3.4,
    gatherDurationMs: 1300,
    cooldownMs: 1500,
    respawnSeconds: 25,
    priority: 70,
    reward: {
      exp: 26,
      gold: 0,
      lootTable: [
        { itemId: "item_aethelgard_timber", dropChance: 1.0, minQuantity: 2, maxQuantity: 3 },
        { itemId: "item_lumina_herb", dropChance: 0.5, minQuantity: 1, maxQuantity: 1 },
      ],
    },
  },
  {
    id: "int_f1_forest_secret_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "MYSTIC_FOREST",
    biome: "LUMINA_MYSTIC_FOREST",
    kind: "EXPLORATION_POINT",
    name: "Đền Thờ Rừng Lumina Bí Ẩn",
    subtitle: "Địa điểm bí mật · Lumina Forest",
    promptAction: "Khám phá bí ẩn",
    x: 10.0,
    z: 94.0,
    interactionRadius: 3.6,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 85,
    loreTitle: "Lời Thì Thầm Của Rừng Lumina",
    loreBody:
      "Các học giả cổ đại tin rằng những tinh thể phát sáng giữa rừng Lumina là mảnh vỡ rơi xuống từ Tầng 10 khi Đại Phong Ấn hình thành.",
    reward: { exp: 60, gold: 30, lootTable: [] },
  },
  {
    id: "int_f1_forest_chest_rare_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "MYSTIC_FOREST",
    biome: "LUMINA_MYSTIC_FOREST",
    kind: "TREASURE_CHEST",
    treasureTier: "RARE",
    name: "Rương Kho Báu Rừng Sâu",
    subtitle: "Rương Hiếm · Lumina Forest",
    promptAction: "Mở rương hiếm",
    x: -10.0,
    z: 96.0,
    interactionRadius: 3.3,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 92,
    reward: {
      exp: 75,
      gold: 60,
      lootTable: [
        { itemId: "item_lumina_herb", dropChance: 1.0, minQuantity: 2, maxQuantity: 3 },
        { itemId: "item_ancient_fragment", dropChance: 1.0, minQuantity: 1, maxQuantity: 2 },
      ],
    },
  },

  // ======================== ANCIENT RUINS (4) ========================
  {
    id: "int_f1_ruins_ore_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "DUNGEON_GATE",
    biome: "ANCIENT_RUINS",
    kind: "RESOURCE_ORE",
    name: "Mạch Đá Cổ Ngữ",
    subtitle: "Quặng cổ đại · Ancient Ruins",
    promptAction: "Khai thác quặng cổ",
    x: 9.0,
    z: 108.0,
    interactionRadius: 3.4,
    gatherDurationMs: 1400,
    cooldownMs: 1500,
    respawnSeconds: 28,
    priority: 72,
    reward: {
      exp: 28,
      gold: 0,
      lootTable: [
        { itemId: "item_silver_ore", dropChance: 1.0, minQuantity: 1, maxQuantity: 2 },
        { itemId: "item_runestone_shard", dropChance: 0.75, minQuantity: 1, maxQuantity: 2 },
      ],
    },
  },
  {
    id: "int_f1_ruins_tablet_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "DUNGEON_GATE",
    biome: "ANCIENT_RUINS",
    kind: "EXPLORATION_POINT",
    name: "Bia Đá Cổ Aethelgard Ruins",
    subtitle: "Bia đá cổ · Ancient Ruins",
    promptAction: "Đọc bia cổ",
    x: -9.0,
    z: 110.0,
    interactionRadius: 3.6,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 86,
    loreTitle: "Cảnh Báo Trước Cổng Phế Tích",
    loreBody:
      "\"Người Gác Đền không bao giờ ngủ. Chỉ những ai thấu hiểu dòng chảy của Tầng 1 mới đủ tư cách mở cánh cổng dẫn lên tầng cao hơn.\"",
    reward: { exp: 75, gold: 35, lootTable: [] },
  },
  {
    id: "int_f1_ruins_relic_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "DUNGEON_GATE",
    biome: "ANCIENT_RUINS",
    kind: "RESOURCE_RELIC",
    name: "Di Vật Pha Lê Cổ Đại",
    subtitle: "Vật liệu khám phá · Ancient Ruins",
    promptAction: "Thu thập di vật",
    x: 7.5,
    z: 116.0,
    interactionRadius: 3.4,
    gatherDurationMs: 1200,
    cooldownMs: 1500,
    respawnSeconds: 30,
    priority: 74,
    reward: {
      exp: 30,
      gold: 10,
      lootTable: [
        { itemId: "item_runestone_shard", dropChance: 1.0, minQuantity: 2, maxQuantity: 3 },
      ],
    },
  },
  {
    id: "int_f1_ruins_chest_hidden_01",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "DUNGEON_GATE",
    biome: "ANCIENT_RUINS",
    kind: "TREASURE_CHEST",
    treasureTier: "HIDDEN",
    name: "Rương Ẩn Phế Tích Cổ",
    subtitle: "Rương Ẩn · Ancient Ruins",
    promptAction: "Mở rương ẩn",
    x: -8.0,
    z: 117.0,
    interactionRadius: 3.4,
    gatherDurationMs: 0,
    cooldownMs: 1000,
    respawnSeconds: 0,
    priority: 95,
    reward: {
      exp: 100,
      gold: 90,
      lootTable: [
        { itemId: "item_ancient_fragment", dropChance: 1.0, minQuantity: 2, maxQuantity: 3 },
        { itemId: "item_minor_health_potion", dropChance: 1.0, minQuantity: 2, maxQuantity: 2 },
      ],
    },
  },
];

const INTERACTABLES_BY_MAP = new Map<string, readonly WorldInteractableDefinition[]>([
  ["floor_01_aethelgard", FLOOR_01_WORLD_INTERACTABLES],
]);

const INTERACTABLE_BY_ID = new Map<string, WorldInteractableDefinition>(
  FLOOR_01_WORLD_INTERACTABLES.map((item) => [item.id, item]),
);

export function getWorldInteractablesForMap(mapId: string): readonly WorldInteractableDefinition[] {
  return INTERACTABLES_BY_MAP.get(mapId) ?? [];
}

export function getWorldInteractableById(id: string): WorldInteractableDefinition | null {
  return INTERACTABLE_BY_ID.get(id) ?? null;
}

export function isOneTimeWorldInteractable(kind: WorldInteractableKind): boolean {
  return kind === "EXPLORATION_POINT" || kind === "TREASURE_CHEST";
}

export function isResourceWorldInteractable(kind: WorldInteractableKind): boolean {
  return (
    kind === "RESOURCE_TREE" ||
    kind === "RESOURCE_ORE" ||
    kind === "RESOURCE_HERB" ||
    kind === "RESOURCE_RELIC"
  );
}
