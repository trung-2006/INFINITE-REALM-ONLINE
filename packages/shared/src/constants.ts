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
} as const;
