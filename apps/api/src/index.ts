import "dotenv/config";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import {
  API_ROUTES,
  DEFAULT_PORTS,
  GAME_NAME,
  PROTOCOL_VERSION,
  type ApiErrorResponse,
  type HealthResponse,
  type InfoResponse,
} from "@infinite-realm/shared";

const SERVICE_NAME = "infinite-realm-api";
const SERVICE_VERSION = "0.1.0";
const PORT = Number(process.env.API_PORT ?? DEFAULT_PORTS.api);

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN ?? "*" }));
app.use(express.json());

app.get(API_ROUTES.health, (_req: Request, res: Response<HealthResponse>) => {
  res.json({
    status: "ok",
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  });
});

app.get(API_ROUTES.info, (_req: Request, res: Response<InfoResponse>) => {
  res.json({
    name: GAME_NAME,
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    environment: process.env.NODE_ENV ?? "development",
    protocolVersion: PROTOCOL_VERSION,
    timestamp: new Date().toISOString(),
    endpoints: {
      health: API_ROUTES.health,
      info: API_ROUTES.info,
    },
  });
});

app.get("/", (_req: Request, res: Response) => {
  res.json({
    service: SERVICE_NAME,
    message: `${GAME_NAME} API`,
    health: API_ROUTES.health,
    info: API_ROUTES.info,
  });
});

// 404 handler
app.use((req: Request, res: Response<ApiErrorResponse>) => {
  res.status(404).json({
    error: "Not Found",
    message: `Route ${req.method} ${req.originalUrl} does not exist`,
    timestamp: new Date().toISOString(),
  });
});

// Global error handler
app.use((err: unknown, _req: Request, res: Response<ApiErrorResponse>, _next: NextFunction) => {
  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.parse.failed"
  ) {
    res.status(400).json({
      error: "Bad Request",
      message: "Invalid JSON payload",
      timestamp: new Date().toISOString(),
    });
    return;
  }

  console.error("[api] Unhandled error:", err);
  res.status(500).json({
    error: "Internal Server Error",
    message: "An unexpected error occurred",
    timestamp: new Date().toISOString(),
  });
});

const server = app.listen(PORT, () => {
  console.log(`[api] ${GAME_NAME} API listening on http://localhost:${PORT}`);
});

const shutdown = (signal: string) => {
  console.log(`[api] Received ${signal}, shutting down...`);
  server.close(() => process.exit(0));
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
