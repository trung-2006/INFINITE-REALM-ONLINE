import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const candidateEnvPaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(__dirname, "../../../../.env"),
  path.resolve(__dirname, "../../../.env"),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const rawJwtSecret = process.env.JWT_SECRET?.trim() ?? "";
if (!rawJwtSecret || rawJwtSecret.length < 16) {
  throw new Error(
    "[realtime] JWT_SECRET is missing or too short (minimum 16 chars). Configure it in local .env.",
  );
}

export const REALTIME_ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  REALTIME_PORT: Number(process.env.REALTIME_PORT ?? 2567),
  JWT_SECRET: rawJwtSecret,
  TICK_HZ: Math.min(30, Math.max(20, Number(process.env.REALTIME_TICK_HZ ?? 20))),
  RECONNECTION_GRACE_SECONDS: Number(process.env.RECONNECTION_GRACE_SECONDS ?? 15),
  LOOT_EXPIRE_MS: Number(process.env.LOOT_EXPIRE_MS ?? 45_000),
  LOOT_OWNER_LOCK_MS: Number(process.env.LOOT_OWNER_LOCK_MS ?? 15_000),
} as const;
