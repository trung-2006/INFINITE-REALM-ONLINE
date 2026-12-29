import crypto from "node:crypto";
import { AppError } from "../utils/errors.js";

/**
 * Private unforgeable symbol brand.
 * Cannot be constructed from JSON payloads, HTTP headers, or browser clients.
 * Only trusted server-side runtimes (e.g. Colyseus WorldRoom / DungeonRoom or
 * verified in-process server services) can obtain a TrustedServerContext via
 * createTrustedServerContext().
 */
const TRUSTED_SERVER_BRAND: unique symbol = Symbol("INFINITE_REALM_TRUSTED_SERVER_CONTEXT");

export type TrustedServerSource =
  | "COLYSEUS_WORLD_ROOM"
  | "COLYSEUS_DUNGEON_ROOM"
  | "API_INTERNAL_AUTHORITY";

export interface TrustedServerContext {
  readonly [TRUSTED_SERVER_BRAND]: true;
  readonly source: TrustedServerSource;
  readonly serverInstanceId: string;
  readonly eventId: string;
  readonly issuedAt: Date;
}

export function createTrustedServerContext(
  source: TrustedServerSource,
  serverInstanceId: string,
): TrustedServerContext {
  const trimmed = serverInstanceId.trim();
  if (!trimmed) {
    throw new AppError(500, "INVALID_SERVER_CONTEXT", "TrustedServerContext yêu cầu serverInstanceId hợp lệ.");
  }

  return Object.freeze({
    [TRUSTED_SERVER_BRAND]: true as const,
    source,
    serverInstanceId: trimmed,
    eventId: `srv_evt_${crypto.randomBytes(8).toString("hex")}`,
    issuedAt: new Date(),
  });
}

export function assertTrustedServerContext(
  ctx: unknown,
): asserts ctx is TrustedServerContext {
  if (
    typeof ctx !== "object" ||
    ctx === null ||
    !(TRUSTED_SERVER_BRAND in ctx) ||
    (ctx as Record<symbol, unknown>)[TRUSTED_SERVER_BRAND] !== true
  ) {
    throw new AppError(
      403,
      "UNTRUSTED_SERVER_CONTEXT",
      "Thao tác SERVER_EVENT yêu cầu TrustedServerContext hợp lệ từ máy chủ authoritative.",
    );
  }
}
