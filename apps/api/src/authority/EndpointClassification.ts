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
  { method: "GET", path: "/api/characters/:id/gameplay-state", authorityClass: "READ", clientAccessible: true, description: "Load server-derived authoritative Gameplay State & Dungeon Unlock status from PostgreSQL" },
  { method: "GET", path: "/api/characters/:id/tutorial", authorityClass: "READ", clientAccessible: true, description: "Load character-scoped Floor 1 tutorial progress from PostgreSQL" },
  { method: "PATCH", path: "/api/characters/:id/tutorial", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Update tutorial UI progress/skip/pause with strict catalog & server-condition anti-fake checks (never mutates EXP/Gold/Quest/Dungeon)" },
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

  // --- Persistent Guild System (Task 018) ---
  { method: "GET", path: "/api/guilds/search", authorityClass: "READ", clientAccessible: true, description: "Public Guild directory search (name/level/leader/memberCount only; zero private data)" },
  { method: "GET", path: "/api/guilds/my", authorityClass: "READ", clientAccessible: true, description: "Fetch owned character's private Guild details, members & logs" },
  { method: "GET", path: "/api/guilds/invitations/incoming", authorityClass: "READ", clientAccessible: true, description: "List pending unexpired Guild invitations for owned character" },
  { method: "GET", path: "/api/guilds/logs", authorityClass: "READ", clientAccessible: true, description: "List Guild activity logs (members only)" },
  { method: "POST", path: "/api/guilds", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Create persistent Guild (unique normalizedName, single guild/character)" },
  { method: "POST", path: "/api/guilds/invitations", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Invite player to Guild (Officer+ only, anti-spam & duplicate guard)" },
  { method: "POST", path: "/api/guilds/invitations/:invitationId/accept", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Race-safe transactional Guild invitation acceptance (max 50 cap)" },
  { method: "POST", path: "/api/guilds/invitations/:invitationId/decline", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Decline incoming Guild invitation" },
  { method: "DELETE", path: "/api/guilds/invitations/:invitationId", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Cancel pending Guild invitation (Officer+ only)" },
  { method: "PATCH", path: "/api/guilds/members/:targetCharacterId/rank", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Promote/demote Guild member within server-enforced rank matrix" },
  { method: "POST", path: "/api/guilds/transfer-leader", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Atomically transfer Guild Leadership (Leader only)" },
  { method: "DELETE", path: "/api/guilds/members/:targetCharacterId", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Kick lower-ranked Guild member (never Leader/self; preserves Inventory/EXP/Party)" },
  { method: "POST", path: "/api/guilds/leave", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Leave Guild (Leader must transfer or disband; never disbands Party)" },
  { method: "DELETE", path: "/api/guilds", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Disband Guild (Leader only)" },
  { method: "PATCH", path: "/api/guilds/announcement", authorityClass: "PLAYER_ACTION", clientAccessible: true, description: "Update XSS-sanitized Guild announcement (Leader/Vice Leader only)" },
  { method: "INTERNAL", path: "GuildService.grantGuildExpFromServer", authorityClass: "SERVER_EVENT", clientAccessible: false, description: "Authoritative Guild EXP & Level Up (locked POST /api/guilds/exp returns 403)" },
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
