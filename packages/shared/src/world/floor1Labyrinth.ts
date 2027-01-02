/**
 * TASK 020-E-HF1 — Floor 1 Tower Labyrinth Structure
 *
 * Distinct from Q6 Field Dungeon (`dungeon_aethelgard_ancient_ruins`).
 * Defines multi-room corridors, west/east branches, inner sanctum, and the Floor 1 Tower Boss Chamber.
 */

export interface LabyrinthZoneSpec {
  readonly id:
    | "LABYRINTH_ENTRY_HALL"
    | "LABYRINTH_WEST_WING"
    | "LABYRINTH_EAST_WING"
    | "LABYRINTH_INNER_SANCTUM"
    | "LABYRINTH_BOSS_CHAMBER";
  readonly name: string;
  readonly priority: number;
  readonly bounds: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  };
}

export const FLOOR_01_LABYRINTH_MAP_ID = "floor_01_tower_labyrinth" as const;
export const FLOOR_01_LABYRINTH_SPAWN = { x: 0, y: 0, z: -42 } as const;
export const FLOOR_01_LABYRINTH_BOSS_SPAWN = { x: 0, y: 0, z: 76 } as const;

export const FLOOR_01_LABYRINTH_ZONES: readonly LabyrinthZoneSpec[] = [
  {
    id: "LABYRINTH_ENTRY_HALL",
    name: "Tiền Sảnh Mê Cung Tháp Tầng 1",
    priority: 10,
    bounds: { minX: -14, maxX: 14, minZ: -48, maxZ: -16 },
  },
  {
    id: "LABYRINTH_WEST_WING",
    name: "Nhánh Tây — Hành Lang Đá Cổ",
    priority: 20,
    bounds: { minX: -46, maxX: -14, minZ: -16, maxZ: 28 },
  },
  {
    id: "LABYRINTH_EAST_WING",
    name: "Nhánh Đông — Hành Lang Phù Văn",
    priority: 20,
    bounds: { minX: 14, maxX: 46, minZ: -16, maxZ: 28 },
  },
  {
    id: "LABYRINTH_INNER_SANCTUM",
    name: "Nội Điện Tháp Vô Tận",
    priority: 30,
    bounds: { minX: -14, maxX: 14, minZ: -16, maxZ: 46 },
  },
  {
    id: "LABYRINTH_BOSS_CHAMBER",
    name: "Phòng Boss Tầng 1 — Kaelen's Citadel",
    priority: 40,
    bounds: { minX: -24, maxX: 24, minZ: 46, maxZ: 96 },
  },
];

export function resolveLabyrinthZoneAt(x: number, z: number): LabyrinthZoneSpec["id"] {
  const sorted = [...FLOOR_01_LABYRINTH_ZONES].sort((a, b) => b.priority - a.priority);
  for (const zone of sorted) {
    if (
      x >= zone.bounds.minX &&
      x <= zone.bounds.maxX &&
      z >= zone.bounds.minZ &&
      z <= zone.bounds.maxZ
    ) {
      return zone.id;
    }
  }
  return "LABYRINTH_ENTRY_HALL";
}
