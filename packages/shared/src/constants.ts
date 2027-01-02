export const GAME_NAME = "INFINITE REALM ONLINE";
export const PROTOCOL_VERSION = "0.1.0";

export const DEFAULT_PORTS = {
  web: 5173,
  api: 3001,
  realtime: 2567,
  postgres: 5432,
  redis: 6379,
} as const;

export const API_ROUTES = {
  health: "/api/health",
  info: "/api/info",
  authRegister: "/api/auth/register",
  authLogin: "/api/auth/login",
  authLogout: "/api/auth/logout",
  authMe: "/api/auth/me",
  characters: "/api/characters",
  guilds: "/api/guilds",
} as const;

export const REALTIME_ROOM_NAME = "world" as const;
export const REALTIME_STATUS_ROUTE = "/health" as const;
export const REALTIME_METRICS_ROUTE = "/metrics" as const;

export const SERVER_TICK_HZ = 20 as const;
export const SERVER_TICK_MS = 1000 / SERVER_TICK_HZ;

export const CLIENT_MESSAGE_TYPES = {
  PLAYER_INPUT: "player_input",
  PLAYER_ATTACK: "player_attack",
  PLAYER_SKILL: "player_skill",
  LOOT_PICKUP: "loot_pickup",
  NPC_INTERACT: "npc_interact",
  DUNGEON_ENTER: "dungeon_enter",
  DUNGEON_EXIT: "dungeon_exit",
  PLAYER_RESPAWN: "player_respawn",
  PING: "ping",
  // Task 016 — Party & Social System
  PARTY_CREATE: "party_create",
  PARTY_INVITE: "party_invite",
  PARTY_ACCEPT: "party_accept",
  PARTY_DECLINE: "party_decline",
  PARTY_LEAVE: "party_leave",
  PARTY_KICK: "party_kick",
  PARTY_TRANSFER_LEADER: "party_transfer_leader",
  PARTY_DISBAND: "party_disband",
  PARTY_CHAT_SEND: "party_chat_send",
  PARTY_DUNGEON_START: "party_dungeon_start",
  PARTY_DUNGEON_JOIN: "party_dungeon_join",
  // Task 017 — Map Instance & Safe Zone Transition System
  MAP_TRANSITION_REQUEST: "map_transition_request",
  MAP_TRANSFER_ACK: "map_transfer_ack",
  PARTY_TRAVEL_REQUEST: "party_travel_request",
  PARTY_TRAVEL_RESPOND: "party_travel_respond",
  // Task 018 — Persistent Guild Realtime Messages
  GUILD_SYNC_REQUEST: "guild_sync_request",
  GUILD_CHAT_SEND: "guild_chat_send",
  // Task 019-B — Server-Authoritative Visual Equipment Sync (reads strictly from PostgreSQL)
  EQUIPMENT_SYNC_REQUEST: "equipment_sync_request",
  // Task 019-I — World Interaction & Exploration System
  WORLD_INTERACT_START: "world_interact_start",
  WORLD_INTERACT_COMPLETE: "world_interact_complete",
  WORLD_DISCOVERY_SYNC_REQUEST: "world_discovery_sync_request",
  // Task 020-B — Authoritative Character/Quest State Sync (reads strictly from PostgreSQL)
  CHARACTER_STATE_SYNC_REQUEST: "character_state_sync_request",
  // Task 020-D-PRE — Server-Authoritative Consumables & Attribute Allocation
  USE_CONSUMABLE: "use_consumable",
  ALLOCATE_ATTRIBUTE: "allocate_attribute",
  // Task 020-D-PRE-HF3 — Server-Authoritative Online Equipment
  EQUIP_ITEM: "equip_item",
  UNEQUIP_SLOT: "unequip_slot",
  // Task 020-E-HF2 — Live Tower Labyrinth & Floor Boss Raid
  LABYRINTH_ENTER: "labyrinth_enter",
  LABYRINTH_EXIT: "labyrinth_exit",
  RAID_JOIN: "raid_join",
  RAID_START: "raid_start",
  RAID_LEAVE: "raid_leave",
  RAID_SPECTATE: "raid_spectate",
  RAID_PARRY: "raid_parry",
  RAID_ATTACK_BOSS: "raid_attack_boss",
} as const;

export const SERVER_EVENT_TYPES = {
  COMBAT_HIT: "combat_hit",
  ENEMY_DIED: "enemy_died",
  SKILL_CAST: "skill_cast",
  BOSS_TELEGRAPH: "boss_telegraph",
  LOOT_SPAWNED: "loot_spawned",
  LOOT_CLAIMED: "loot_claimed",
  PROGRESSION_SYNC: "progression_sync",
  DUNGEON_UPDATE: "dungeon_update",
  SERVER_REJECT: "server_reject",
  PONG: "pong",
  // Task 016 — Party & Social System (strictly targeted to party members / invitees)
  PARTY_STATE: "party_state",
  PARTY_INVITATION_RECEIVED: "party_invitation_received",
  PARTY_INVITATION_RESOLVED: "party_invitation_resolved",
  PARTY_CHAT_MESSAGE: "party_chat_message",
  PARTY_NOTIFICATION: "party_notification",
  // Task 017 — Map Transition & Party Travel Events
  MAP_TRANSFER_READY: "map_transfer_ready",
  MAP_TRANSFER_COMPLETE: "map_transfer_complete",
  MAP_TRANSFER_FAILED: "map_transfer_failed",
  PARTY_TRAVEL_INVITE: "party_travel_invite",
  PARTY_TRAVEL_RESOLVED: "party_travel_resolved",
  // Task 018 — Guild Realtime Events (strictly targeted to members of the same Guild)
  GUILD_PRESENCE_SYNC: "guild_presence_sync",
  GUILD_CHAT_MESSAGE: "guild_chat_message",
  GUILD_EVENT: "guild_event",
  // Task 019-I — World Interaction & Exploration Events
  WORLD_INTERACT_STARTED: "world_interact_started",
  WORLD_INTERACT_RESULT: "world_interact_result",
  WORLD_DISCOVERY_SYNC: "world_discovery_sync",
  WORLD_INTERACTABLE_STATE: "world_interactable_state",
  // Task 020-B — Point-to-Point Authoritative Quest Progress Sync
  QUEST_PROGRESS_SYNC: "quest_progress_sync",
  // Task 020-C — Authoritative Gameplay State Machine & Dungeon Unlock Events (point-to-point only)
  GAMEPLAY_STATE_SYNC: "gameplay_state_sync",
  DUNGEON_UNLOCK_STATUS: "dungeon_unlock_status",
  DUNGEON_ENTRY_RESULT: "dungeon_entry_result",
  // Task 020-D-PRE — Authoritative Recovery, Resource & Progression Private Sync (point-to-point only)
  PLAYER_LIFE_STATE_SYNC: "player_life_state_sync",
  PLAYER_RESOURCE_SYNC: "player_resource_sync",
  CHARACTER_PROGRESSION_SYNC: "character_progression_sync",
  // Task 020-E-HF2 — Live Tower Labyrinth & Floor Boss Raid Events
  LABYRINTH_STATE_SYNC: "labyrinth_state_sync",
  RAID_STATE_SYNC: "raid_state_sync",
  RAID_BOSS_DEFEATED: "raid_boss_defeated",
  FLOOR_PROGRESSION_SYNC: "floor_progression_sync",
} as const;

export const PLAYER_RECOVERY_CONFIG = {
  /** Authoritative respawn countdown after player death (seconds). */
  RESPAWN_COUNTDOWN_SECONDS: 5,
  /** Canonical respawn zone key from FLOOR_01_ZONES_REGISTRY (spawn_starting_city -> 0, 0, -7). */
  RESPAWN_ZONE_KEY: "SANCTUARY_PLAZA",
  /** Seconds without taking OR dealing damage before out-of-combat HP regeneration starts. */
  HP_REGEN_OOC_DELAY_SECONDS: 8,
  /** Out-of-combat HP regeneration rate as a fraction of Max HP per second (2% Max HP / s). */
  HP_REGEN_PERCENT_PER_SECOND: 0.02,
  /** Throttled PostgreSQL checkpoint interval while regenerating HP (ms). */
  HP_REGEN_PERSIST_INTERVAL_MS: 4_000,
  /** Online Realtime session lease TTL in PostgreSQL (ms). */
  ONLINE_LEASE_TTL_MS: 30_000,
  /** Online Realtime session lease renewal cadence (ms). */
  ONLINE_LEASE_RENEW_MS: 10_000,
  /** Durable consumable request idempotency retention window (24h). */
  CONSUMABLE_IDEMPOTENCY_TTL_MS: 24 * 60 * 60 * 1000,
} as const;

export const GUILD_CONSTANTS = {
  MAX_MEMBERS: 50,
  NAME_MIN_LENGTH: 3,
  NAME_MAX_LENGTH: 28,
  DESCRIPTION_MAX_LENGTH: 240,
  ANNOUNCEMENT_MAX_LENGTH: 300,
  CHAT_MAX_LENGTH: 200,
  INVITATION_TTL_MS: 5 * 60 * 1000,
  INVITE_COOLDOWN_MS: 3_000,
  MAX_LEVEL: 20,
  EXP_BASE_PER_LEVEL: 200,
  QUEST_COMPLETION_GUILD_EXP: 50,
  EMBLEMS: [
    "aether_crest",
    "crimson_blade",
    "emerald_leaf",
    "astral_star",
    "obsidian_shield",
    "golden_crown",
  ] as const,
} as const;

export const TRANSITION_CONSTANTS = {
  TRANSFER_TIMEOUT_MS: 8_000,
  TRANSITION_COOLDOWN_MS: 1_200,
  PARTY_TRAVEL_TTL_MS: 30_000,
  DEFAULT_SHARED_INSTANCE_KEY: "floor_01_shared",
} as const;

export const PARTY_CONSTANTS = {
  MAX_MEMBERS: 5,
  INVITATION_TTL_MS: 30_000,
  INVITE_TARGET_COOLDOWN_MS: 5_000,
  CHAT_MAX_LENGTH: 200,
  OFFLINE_GRACE_MS: 60_000,
  LEADER_OFFLINE_TRANSFER_MS: 15_000,
} as const;

export const PARTY_DUNGEON_WRONG_ROOM_CODE = "PARTY_DUNGEON_WRONG_ROOM" as const;

export function formatPartyDungeonRoomRedirectError(
  targetInstanceKey: string,
  simulationInstanceId: string,
): string {
  return `${PARTY_DUNGEON_WRONG_ROOM_CODE}:${targetInstanceKey}:${simulationInstanceId}`;
}

export function parsePartyDungeonRoomRedirectError(
  message: string,
): { readonly targetInstanceKey: string; readonly simulationInstanceId: string } | null {
  const prefix = `${PARTY_DUNGEON_WRONG_ROOM_CODE}:`;
  const idx = message.indexOf(prefix);
  if (idx === -1) return null;
  const tail = message.slice(idx + prefix.length).trim();
  const firstColon = tail.indexOf(":");
  if (firstColon <= 0) return null;
  const targetInstanceKey = tail.slice(0, firstColon).trim();
  const rest = tail.slice(firstColon + 1).trim();
  const simulationInstanceId = rest.split(/\s+/)[0]?.trim() ?? "";
  if (!targetInstanceKey || !simulationInstanceId) return null;
  return { targetInstanceKey, simulationInstanceId };
}
