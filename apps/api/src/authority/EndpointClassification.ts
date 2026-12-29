/**
 * Endpoint & Gameplay Authority Classification Registry (Task 014-A).
 *
 * Every backend operation is classified into exactly one authority tier:
 * - READ: Read-only query (public health/info or authenticated owned data).
 * - PLAYER_ACTION: Client-initiated action strictly validated against server state & ownership.
 * - SERVER_EVENT: Authoritative gameplay outcome (kills, loot, quest objective progress,
 *   dungeon wave clears, boss defeat). NEVER callable directly from client HTTP requests;
 *   only callable from a verified TrustedServerContext (in-process server runtime / future Colyseus).
 */
export type EndpointAuthorityClass = "READ" | "PLAYER_ACTION" | "SERVER_EVENT";

export interface ClassifiedEndpointSpec {
  readonly method: "GET" | "POST" | "PATCH" | "DELETE" | "INTERNAL";
  readonly path: string;
  readonly authorityClass: EndpointAuthorityClass;
  readonly clientAccessible: boolean;
  readonly description: string;
}

export const API_ENDPOINT_CLASSIFICATION: readonly ClassifiedEndpointSpec[] = [
  // --- System (READ) ---
  { method: "GET", path: "/", authorityClass: "READ", clientAccessible: true, description: "Service root info" },
  { method: "GET", path: "/api/health", authorityClass: "READ", clientAccessible: true, description: "Service healthcheck" },
  { method: "GET", path: "/api/info", authorityClass: "READ", clientAccessible: true, description: "Service metadata" },

  // --- Auth (READ / PLAYER_ACTION) ---
  { method: "POST", path: "/api/auth/register", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Account registration (bcrypt + JWT + PlayerSession)" },
  { method: "POST", path: "/api/auth/login", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Account login (rate-limited)" },
  { method: "POST", path: "/api/auth/logout", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Revoke active session" },
  { method: "GET", path: "/api/auth/me", authorityClass: "READ", clientAccessible: true, description: "Fetch current authenticated user profile" },

  // --- Character CRUD & Safe Player State (READ / PLAYER_ACTION) ---
  { method: "GET", path: "/api/characters", authorityClass: "READ", clientAccessible: true, description: "List owned active characters" },
  { method: "GET", path: "/api/characters/:id", authorityClass: "READ", clientAccessible: true, description: "Load owned character full snapshot with server-computed FinalStats" },
  { method: "POST", path: "/api/characters", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Create character (max 4, unique name, server-defined starter kit)" },
  { method: "PATCH", path: "/api/characters/:id", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Update safe fields only (name/position/zone/HP loss only; strict schema rejects gold/exp/level/stats)" },
  { method: "DELETE", path: "/api/characters/:id", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Safe soft-delete owned character" },

  // --- Character Validated Player Actions (PLAYER_ACTION) ---
  { method: "POST", path: "/api/characters/:id/attributes/allocate", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Spend 1 server-owned attribute point (row-locked atomic transaction)" },
  { method: "POST", path: "/api/characters/:id/inventory/remove", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Drop/discard owned item from inventory slot" },
  { method: "POST", path: "/api/characters/:id/inventory/use", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Consume owned consumable item (server applies heal & decrements qty atomically)" },
  { method: "POST", path: "/api/characters/:id/equipment/equip", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Equip owned equipment from inventory (server validates type/slot/level & swaps atomically)" },
  { method: "POST", path: "/api/characters/:id/equipment/unequip", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Unequip equipped gear back to inventory (rejects when bag full)" },
  { method: "POST", path: "/api/characters/:id/quests/:questId/accept", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Accept AVAILABLE quest after server prerequisite validation" },
  { method: "POST", path: "/api/characters/:id/quests/:questId/claim", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Atomically claim server-defined rewards for a server-verified COMPLETED quest" },
  { method: "POST", path: "/api/characters/:id/dungeon/start", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Initialize server-owned dungeon instance & server wave roster" },
  { method: "POST", path: "/api/characters/:id/dungeon/claim", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Atomically claim server-defined rewards for a server-verified COMPLETED dungeon run" },

  // --- Authoritative Server Gameplay Events (SERVER_EVENT — LOCKED AGAINST CLIENT HTTP) ---
  { method: "INTERNAL", path: "ServerGameplayAuthorityService.grantVerifiedLoot", authorityClass: "SERVER_EVENT", clientAccessible: false, description: "Roll & grant loot from server loot table (replaces removed POST /inventory/add)" },
  { method: "INTERNAL", path: "ServerGameplayAuthorityService.recordVerifiedEnemyKill", authorityClass: "SERVER_EVENT", clientAccessible: false, description: "Award server EXP, roll loot, advance KILL_ENEMY & dungeon wave state (replaces removed POST /progression/enemy-kill)" },
  { method: "INTERNAL", path: "ServerGameplayAuthorityService.recordVerifiedNpcInteraction", authorityClass: "SERVER_EVENT", clientAccessible: false, description: "Advance TALK_TO_NPC objectives from verified NPC interaction (replaces removed POST /quests/:questId/progress)" },
  { method: "INTERNAL", path: "ServerGameplayAuthorityService.recordVerifiedDungeonWaveClear", authorityClass: "SERVER_EVENT", clientAccessible: false, description: "Verify server wave enemy state & persist wave clear (replaces removed POST /dungeon/wave-clear)" },
  { method: "INTERNAL", path: "ServerGameplayAuthorityService.completeVerifiedDungeonRun", authorityClass: "SERVER_EVENT", clientAccessible: false, description: "Verify 3/3 waves + boss kill & mark dungeon COMPLETED (replaces removed POST /dungeon/complete)" },
] as const;

/**
 * Legacy Task 014 routes explicitly locked with 403 SERVER_AUTHORITY_REQUIRED
 * so client calls can NEVER mint items, farm EXP, forge quest progress, or fake dungeon clears.
 */
export const LOCKED_SERVER_EVENT_HTTP_PATHS: readonly string[] = [
  "/:id/inventory/add",
  "/:id/progression/enemy-kill",
  "/:id/quests/:questId/progress",
  "/:id/dungeon/wave-clear",
  "/:id/dungeon/complete",
] as const;
