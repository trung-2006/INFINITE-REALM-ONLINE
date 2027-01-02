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
export const FLOOR_01_LABYRINTH_OVERWORLD_PORTAL = { x: 18, y: 0, z: 112, radius: 4.0 } as const;

export const FLOOR_01_LABYRINTH_BOUNDS = {
  minX: -46,
  maxX: 46,
  minZ: -48,
  maxZ: 96,
} as const;

export interface LabyrinthBoxColliderSpec {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxY: number;
  readonly zoneId?: LabyrinthZoneSpec["id"];
}

/**
 * Shared 1:1 Client/Server Labyrinth walls, corridors, West/East wing dividers,
 * Inner Sanctum choke points, and Boss Chamber barrier (prevents wall-clipping & shortcuts).
 */
export const FLOOR_01_LABYRINTH_BOX_COLLIDERS: readonly LabyrinthBoxColliderSpec[] = [
  // Outer Perimeter Walls
  { id: "lab_wall_south", minX: -16, maxX: 16, minZ: -50, maxZ: -48, maxY: 8 },
  { id: "lab_wall_north", minX: -26, maxX: 26, minZ: 96, maxZ: 98, maxY: 10 },
  { id: "lab_wall_entry_w", minX: -16, maxX: -14, minZ: -48, maxZ: -16, maxY: 8 },
  { id: "lab_wall_entry_e", minX: 14, maxX: 16, minZ: -48, maxZ: -16, maxY: 8 },
  // West Wing Perimeter
  { id: "lab_wall_west_outer", minX: -48, maxX: -46, minZ: -16, maxZ: 28, maxY: 8 },
  { id: "lab_wall_west_south", minX: -48, maxX: -14, minZ: -18, maxZ: -16, maxY: 8 },
  { id: "lab_wall_west_north", minX: -48, maxX: -14, minZ: 28, maxZ: 30, maxY: 8 },
  // East Wing Perimeter
  { id: "lab_wall_east_outer", minX: 46, maxX: 48, minZ: -16, maxZ: 28, maxY: 8 },
  { id: "lab_wall_east_south", minX: 14, maxX: 48, minZ: -18, maxZ: -16, maxY: 8 },
  { id: "lab_wall_east_north", minX: 14, maxX: 48, minZ: 28, maxZ: 30, maxY: 8 },
  // Inner Sanctum Walls (with doorways x in [-14,-14] & [14,14] for z in [2, 10])
  { id: "lab_wall_sanctum_w_s", minX: -15, maxX: -13, minZ: -16, maxZ: 2, maxY: 8 },
  { id: "lab_wall_sanctum_w_n", minX: -15, maxX: -13, minZ: 10, maxZ: 46, maxY: 8 },
  { id: "lab_wall_sanctum_e_s", minX: 13, maxX: 15, minZ: -16, maxZ: 2, maxY: 8 },
  { id: "lab_wall_sanctum_e_n", minX: 13, maxX: 15, minZ: 10, maxZ: 46, maxY: 8 },
  // Direct shortcut blocker inside Entry->Sanctum (forces players around pillar/wings)
  { id: "lab_entry_center_block", minX: -6, maxX: 6, minZ: -17, maxZ: -15, maxY: 8 },
  // Interior Labyrinth Maze Dividers in West & East Wings
  { id: "lab_west_baffle_1", minX: -32, maxX: -30, minZ: -16, maxZ: 14, maxY: 8 },
  { id: "lab_east_baffle_1", minX: 30, maxX: 32, minZ: -2, maxZ: 28, maxY: 8 },
  // Boss Chamber Perimeter (only open via central arch x in [-5, 5] at z=46)
  { id: "lab_wall_boss_gate_w", minX: -26, maxX: -5, minZ: 45, maxZ: 47, maxY: 10 },
  { id: "lab_wall_boss_gate_e", minX: 5, maxX: 26, minZ: 45, maxZ: 47, maxY: 10 },
  { id: "lab_wall_boss_w", minX: -26, maxX: -24, minZ: 46, maxZ: 96, maxY: 10 },
  { id: "lab_wall_boss_e", minX: 24, maxX: 26, minZ: 46, maxZ: 96, maxY: 10 },
];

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
