export interface HealthResponse {
  status: "ok";
  service: string;
  timestamp: string;
}

export interface InfoResponse {
  name: string;
  service: string;
  version: string;
  environment: string;
  protocolVersion: string;
  timestamp: string;
  endpoints: {
    health: string;
    info: string;
  };
}

export interface PlayerStateDTO {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  joinedAt: number;
}

export interface WorldRoomOptions {
  name?: string;
}

export interface RealtimeStatusResponse {
  status: "ok";
  service: string;
  room: string;
  rooms: number;
  clients: number;
  timestamp: string;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
  timestamp: string;
}
