import "./config/env.js";
import { createServer } from "node:http";
import { Server, matchMaker } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { disconnectDatabase } from "@infinite-realm/database";
import {
  GAME_NAME,
  REALTIME_METRICS_ROUTE,
  REALTIME_ROOM_NAME,
  REALTIME_STATUS_ROUTE,
  type RealtimeStatusResponse,
} from "@infinite-realm/shared";
import { REALTIME_ENV } from "./config/env.js";
import { getActiveWorldRoomMetrics, WorldRoom } from "./rooms/WorldRoom.js";
import { sharedMapInstanceManager } from "./world/MapInstanceManager.js";
import { sharedMapTransitionManager } from "./world/MapTransitionManager.js";
import { sharedNodeCoordinator } from "./world/RealtimeNodeCoordinator.js";
import { sharedGuildCoordinator } from "./guild/GuildRealtimeCoordinator.js";
import { sharedPartyDungeonRecoveryService } from "./dungeon/PartyDungeonRecoveryService.js";

const SERVICE_NAME = "infinite-realm-realtime";
const PORT = REALTIME_ENV.REALTIME_PORT;

const httpServer = createServer();

const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
  }),
  express: (app) => {
    app.get(REALTIME_STATUS_ROUTE, async (_req, res) => {
      try {
        const rooms = await matchMaker.query({});
        const clients = rooms.reduce((sum, room) => sum + (room.clients ?? 0), 0);
        const payload: RealtimeStatusResponse = {
          status: "ok",
          service: SERVICE_NAME,
          room: REALTIME_ROOM_NAME,
          rooms: rooms.length,
          clients,
          timestamp: new Date().toISOString(),
        };
        res.json(payload);
      } catch (error) {
        console.error("[realtime] Failed to query rooms:", error);
        res.status(500).json({
          error: "Internal Server Error",
          message: "Unable to query realtime rooms",
          timestamp: new Date().toISOString(),
        });
      }
    });

    app.get(REALTIME_METRICS_ROUTE, (_req, res) => {
      const mem = process.memoryUsage();
      res.json({
        service: SERVICE_NAME,
        tickHz: REALTIME_ENV.TICK_HZ,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: {
          rss: Number((mem.rss / 1024 / 1024).toFixed(2)),
          heapUsed: Number((mem.heapUsed / 1024 / 1024).toFixed(2)),
          heapTotal: Number((mem.heapTotal / 1024 / 1024).toFixed(2)),
        },
        cpuUsage: process.cpuUsage(),
        globalPlayers: sharedNodeCoordinator.getActiveGlobalCharacterCount(),
        pendingTransfers: sharedMapTransitionManager.getPendingTransferCount(),
        recoveredPartySessions: sharedPartyDungeonRecoveryService.getRecoveredSessionCount(),
        guildMetrics: sharedGuildCoordinator.getMetrics(),
        instances: sharedMapInstanceManager.listInstances(),
        rooms: getActiveWorldRoomMetrics(),
        timestamp: new Date().toISOString(),
      });
    });

    app.get("/", (_req, res) => {
      res.json({
        service: SERVICE_NAME,
        game: GAME_NAME,
        room: REALTIME_ROOM_NAME,
        tickHz: REALTIME_ENV.TICK_HZ,
        status: REALTIME_STATUS_ROUTE,
        metrics: REALTIME_METRICS_ROUTE,
      });
    });
  },
});

gameServer.define(REALTIME_ROOM_NAME, WorldRoom).filterBy(["instanceKey"]);

const recoverySummary = await sharedPartyDungeonRecoveryService.recoverActiveSessionsOnStartup(
  sharedNodeCoordinator.partyManager,
);
console.log(
  `[realtime] Startup Party Dungeon recovery: scanned=${recoverySummary.scannedSessions}, recovered=${recoverySummary.recoveredSessions}, failedCorrupted=${recoverySummary.failedCorruptedSessions}, failedOrphanRuns=${recoverySummary.failedOrphanRuns}`,
);

await gameServer.listen(PORT);

console.log(
  `[realtime] ${GAME_NAME} authoritative server listening on ws://localhost:${PORT} (${REALTIME_ENV.TICK_HZ} Hz)`,
);
console.log(
  `[realtime] Room "${REALTIME_ROOM_NAME}" registered · health: http://localhost:${PORT}${REALTIME_STATUS_ROUTE} · metrics: http://localhost:${PORT}${REALTIME_METRICS_ROUTE}`,
);

const shutdown = async (signal: string) => {
  console.log(`[realtime] Received ${signal}, gracefully shutting down...`);
  try {
    await gameServer.gracefullyShutdown(false);
  } finally {
    await disconnectDatabase().catch(() => {});
    process.exit(0);
  }
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
