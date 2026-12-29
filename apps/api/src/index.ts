import "./config/env.js";
import { disconnectDatabase } from "@infinite-realm/database";
import { GAME_NAME } from "@infinite-realm/shared";
import { createApp } from "./app.js";
import { ENV } from "./config/env.js";

const app = createApp();

const server = app.listen(ENV.API_PORT, () => {
  console.log(`[api] ${GAME_NAME} API listening on http://localhost:${ENV.API_PORT}`);
});

const shutdown = async (signal: string) => {
  console.log(`[api] Received ${signal}, shutting down...`);
  server.close(async () => {
    await disconnectDatabase().catch(() => {});
    process.exit(0);
  });
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
