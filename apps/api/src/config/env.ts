import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Load root monorepo .env reliably regardless of working directory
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
    "[api] JWT_SECRET is missing or too short (minimum 16 chars). Configure it in local .env.",
  );
}

export const ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  API_PORT: Number(process.env.API_PORT ?? 3001),
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  JWT_SECRET: rawJwtSecret,
  JWT_EXPIRES_IN_SECONDS: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 7 * 24 * 60 * 60),
  MAX_CHARACTERS_PER_USER: Number(process.env.MAX_CHARACTERS_PER_USER ?? 4),
  BCRYPT_ROUNDS: Number(process.env.BCRYPT_ROUNDS ?? 10),
  AUTH_RATE_LIMIT_MAX: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 60),
  API_RATE_LIMIT_MAX: Number(process.env.API_RATE_LIMIT_MAX ?? 600),
} as const;
