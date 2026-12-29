import cors from "cors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import {
  API_ROUTES,
  GAME_NAME,
  PROTOCOL_VERSION,
  type ApiErrorResponse,
  type HealthResponse,
  type InfoResponse,
} from "@infinite-realm/shared";
import { ENV } from "./config/env.js";
import { apiRateLimiter } from "./middleware/rateLimiter.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createCharactersRouter } from "./routes/characters.routes.js";
import { createGuildsRouter } from "./routes/guilds.routes.js";
import { AppError } from "./utils/errors.js";

const SERVICE_NAME = "infinite-realm-api";
const SERVICE_VERSION = "0.2.0";

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: ENV.CORS_ORIGIN === "*" ? true : ENV.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "128kb" }));
  app.use("/api", apiRateLimiter);

  // Preserved Task 003 endpoints (100% backward compatible)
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
      environment: ENV.NODE_ENV,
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

  // Task 014 — Auth & Authoritative Character Persistence routes
  app.use("/api/auth", createAuthRouter());
  app.use("/api/characters", createCharactersRouter());
  // Task 018 — Persistent Guild & Community routes
  app.use("/api/guilds", createGuildsRouter());

  // 404 handler
  app.use((req: Request, res: Response<ApiErrorResponse>) => {
    res.status(404).json({
      error: "Not Found",
      message: `Route ${req.method} ${req.originalUrl} does not exist`,
      timestamp: new Date().toISOString(),
    });
  });

  // Global error handler — never leaks stack traces, DATABASE_URL, or secrets
  app.use((err: unknown, _req: Request, res: Response<ApiErrorResponse>, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.code,
        message: err.message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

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

    console.error("[api] Unhandled error:", err instanceof Error ? err.message : "Unknown error");
    res.status(500).json({
      error: "Internal Server Error",
      message: "An unexpected error occurred",
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}
