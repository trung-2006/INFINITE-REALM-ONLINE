import "dotenv/config";
import { createServer } from "node:http";
import { Server, matchMaker } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  DEFAULT_PORTS,
  GAME_NAME,
  REALTIME_ROOM_NAME,
  REALTIME_STATUS_ROUTE,
  type RealtimeStatusResponse,
} from "@infinite-realm/shared";
import { WorldRoom } from "./rooms/WorldRoom.js";

const SERVICE_NAME = "infinite-realm-realtime";
const PORT = Number(process.env.REALTIME_PORT ?? DEFAULT_PORTS.realtime);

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

    app.get("/", (_req, res) => {
      res.json({
        service: SERVICE_NAME,
        game: GAME_NAME,
        room: REALTIME_ROOM_NAME,
        status: REALTIME_STATUS_ROUTE,
      });
    });
  },
});

gameServer.define(REALTIME_ROOM_NAME, WorldRoom);

await gameServer.listen(PORT);

console.log(`[realtime] ${GAME_NAME} realtime server listening on ws://localhost:${PORT}`);
console.log(
  `[realtime] Room "${REALTIME_ROOM_NAME}" registered · health: http://localhost:${PORT}${REALTIME_STATUS_ROUTE}`,
);
