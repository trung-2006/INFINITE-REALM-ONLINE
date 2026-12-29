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
