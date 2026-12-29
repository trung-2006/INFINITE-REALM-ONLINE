import { Room, type Client } from "colyseus";
import type { WorldRoomOptions } from "@infinite-realm/shared";
import { PlayerState, WorldState } from "../schema/WorldState.js";

export class WorldRoom extends Room<{ state: WorldState }> {
  override maxClients = 50;

  override onCreate(options: WorldRoomOptions) {
    this.setState(new WorldState());
    this.autoDispose = true;
    console.log(`[realtime] WorldRoom created (options: ${JSON.stringify(options)})`);
  }

  override onJoin(client: Client, options?: WorldRoomOptions) {
    const player = new PlayerState();
    player.id = client.sessionId;
    player.name = options?.name?.trim() || `Adventurer-${client.sessionId.slice(0, 6)}`;
    player.x = 0;
    player.y = 0;
    player.z = 0;
    player.joinedAt = Date.now();

    this.state.players.set(client.sessionId, player);
    console.log(`[realtime] Player joined: ${player.name} (${client.sessionId})`);
  }

  override onLeave(client: Client, code?: number) {
    this.state.players.delete(client.sessionId);
    console.log(`[realtime] Player left: ${client.sessionId} (code=${code ?? "none"})`);
  }

  override onDispose() {
    console.log("[realtime] WorldRoom disposed");
  }
}
