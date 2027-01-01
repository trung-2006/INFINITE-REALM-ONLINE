export type SharedNpcRole = "GUIDE" | "BLACKSMITH" | "SCHOLAR" | "MERCHANT" | "QUEST_GIVER";

export interface SharedNpcVisualSpec {
  readonly preset: "aeliana_guide" | "blacksmith" | "scholar";
  readonly accentColor: string;
  readonly icon: string;
  readonly nameplateHeight: number;
}

export interface SharedNpcCatalogEntry {
  readonly id: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly type: SharedNpcRole;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationY: number;
  readonly interactionRadius: number;
  readonly serverInteractRange: number;
  readonly colliderRadius: number;
  readonly dialogueId: string;
  readonly legacyAliases: readonly string[];
  readonly visual: SharedNpcVisualSpec;
}

/**
 * Single Source of Truth for Floor 1 — Aethelgard NPCs (Task 020-B).
 * Fixes Gap G1: Client 3D models, REST API, and Colyseus Realtime server now share
 * the exact same canonical NPC IDs and world coordinates (0.000m drift).
 * Legacy aliases (`npc_blacksmith_001`, `npc_scholar_001`) resolve cleanly to canonical IDs.
 */
export const FLOOR_01_SHARED_NPCS: readonly SharedNpcCatalogEntry[] = [
  {
    id: "npc_aethelgard_guide_001",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Aeliana",
    title: "Người Dẫn Đường Aethelgard",
    description:
      "Người dẫn đường tại Sanctuary Plaza, chào đón và định hướng cho các nhà thám hiểm mới.",
    type: "GUIDE",
    position: { x: 3.4, y: 0, z: -4.2 },
    rotationY: -2.26, // Faces Southwest toward player spawn (0, 0, -7)
    interactionRadius: 3.6,
    serverInteractRange: 5.5,
    colliderRadius: 0.42,
    dialogueId: "dlg_aeliana_intro",
    legacyAliases: [],
    visual: {
      preset: "aeliana_guide",
      accentColor: "#7ad3ff",
      icon: "✦",
      nameplateHeight: 2.68,
    },
  },
  {
    id: "npc_blacksmith",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Blacksmith",
    title: "Thợ Rèn Lò Aether",
    description: "Nghệ nhân rèn vũ khí đứng trước xưởng rèn phía Đông Nam Sanctuary Plaza.",
    type: "BLACKSMITH",
    position: { x: 13.4, y: 0, z: -10.8 },
    rotationY: -Math.PI / 2,
    interactionRadius: 3.6,
    serverInteractRange: 5.5,
    colliderRadius: 0.44,
    dialogueId: "dlg_blacksmith_intro",
    legacyAliases: ["npc_blacksmith_001"],
    visual: {
      preset: "blacksmith",
      accentColor: "#f59e0b",
      icon: "⚒",
      nameplateHeight: 2.7,
    },
  },
  {
    id: "npc_scholar",
    floorId: "floor_01",
    mapId: "floor_01_aethelgard",
    zoneId: "STARTING_CITY",
    name: "Scholar",
    title: "Học Giả Thư Viện Ma Thuật",
    description: "Nhà nghiên cứu cổ sử đứng trước Thư Viện Ma Thuật phía Tây Sanctuary Plaza.",
    type: "SCHOLAR",
    position: { x: -17.4, y: 0, z: 3.4 },
    rotationY: Math.PI / 2 + 0.16,
    interactionRadius: 3.6,
    serverInteractRange: 5.5,
    colliderRadius: 0.42,
    dialogueId: "dlg_scholar_intro",
    legacyAliases: ["npc_scholar_001"],
    visual: {
      preset: "scholar",
      accentColor: "#c084fc",
      icon: "◈",
      nameplateHeight: 2.95,
    },
  },
];

export const SHARED_NPC_BY_ID: Readonly<Record<string, SharedNpcCatalogEntry>> =
  Object.fromEntries(FLOOR_01_SHARED_NPCS.map((npc) => [npc.id, npc]));

const aliasMap = new Map<string, SharedNpcCatalogEntry>();
for (const npc of FLOOR_01_SHARED_NPCS) {
  aliasMap.set(npc.id, npc);
  for (const alias of npc.legacyAliases) {
    aliasMap.set(alias, npc);
  }
}

export const SHARED_NPC_LOOKUP_WITH_ALIASES: Readonly<Record<string, SharedNpcCatalogEntry>> =
  Object.fromEntries(aliasMap.entries());

export function resolveSharedNpc(rawNpcId: string): SharedNpcCatalogEntry | null {
  return aliasMap.get(rawNpcId) ?? null;
}

export function resolveCanonicalNpcId(rawNpcId: string): string | null {
  return aliasMap.get(rawNpcId)?.id ?? null;
}

export function getSharedNpcsByMap(mapId: string): readonly SharedNpcCatalogEntry[] {
  return FLOOR_01_SHARED_NPCS.filter((npc) => npc.mapId === mapId);
}
