import { SERVER_EVENT_TYPES, type PartyNotificationDTO } from "@infinite-realm/shared";
import { PartyManager, type InternalParty } from "../party/PartyManager.js";
import { serializePartyState } from "../schema/PartyState.js";
import type { SimPlayer } from "../simulation/SimEntities.js";

export interface GlobalCharacterPresence {
  readonly characterId: string;
  readonly roomId: string;
  readonly instanceKey: string;
  readonly sessionId: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly updatedAt: number;
}

export interface RoomBridge {
  readonly roomId: string;
  readonly instanceKey: string;
  readonly sendToSession: (sessionId: string, type: string, payload: unknown) => void;
  readonly evictCharacterSession: (characterId: string, expectedSessionId: string, reason: string) => void;
  readonly getSimPlayerByCharacterId: (characterId: string) => SimPlayer | undefined;
  readonly getAllAuthenticatedPlayers: () => Iterable<SimPlayer>;
}

/**
 * Multi-node expansion seam (Task 017):
 * Currently implemented in-process for single-node Colyseus deployment (no Redis required).
 * Future multi-node scaling can swap this coordinator for a Redis Pub/Sub + Presence adapter
 * without rewriting WorldRoom, PartyManager, or MapTransitionManager.
 */
export interface IRealtimeNodeCoordinator {
  readonly partyManager: PartyManager;
  registerRoom(bridge: RoomBridge): void;
  unregisterRoom(roomId: string): void;
  bindCharacterSession(presence: GlobalCharacterPresence): void;
  unbindCharacterSession(characterId: string, sessionId: string): void;
  getCharacterPresence(characterId: string): GlobalCharacterPresence | undefined;
  findSimPlayerAcrossRooms(characterId: string): SimPlayer | undefined;
  findSimPlayerByNameAcrossRooms(name: string): SimPlayer | undefined;
  sendToCharacter(characterId: string, type: string, payload: unknown): boolean;
  sendPartyStateToMembers(party: InternalParty): void;
  sendPartyMessageToMembers(party: InternalParty, type: string, payload: unknown): void;
  sendPartyNotificationToMembers(party: InternalParty, notification: PartyNotificationDTO): void;
  collectAllAuthenticatedPlayers(): Map<string, SimPlayer>;
}

export class LocalNodeCoordinator implements IRealtimeNodeCoordinator {
  public readonly partyManager = new PartyManager();
  private readonly roomsById = new Map<string, RoomBridge>();
  private readonly roomsByInstanceKey = new Map<string, RoomBridge>();
  private readonly characterPresence = new Map<string, GlobalCharacterPresence>();

  public registerRoom(bridge: RoomBridge): void {
    this.roomsById.set(bridge.roomId, bridge);
    this.roomsByInstanceKey.set(bridge.instanceKey, bridge);
  }

  public unregisterRoom(roomId: string): void {
    const bridge = this.roomsById.get(roomId);
    if (!bridge) return;
    this.roomsById.delete(roomId);
    if (this.roomsByInstanceKey.get(bridge.instanceKey)?.roomId === roomId) {
      this.roomsByInstanceKey.delete(bridge.instanceKey);
    }
    for (const [charId, pres] of this.characterPresence.entries()) {
      if (pres.roomId === roomId) {
        this.characterPresence.delete(charId);
      }
    }
  }

  public getRoomByInstanceKey(instanceKey: string): RoomBridge | undefined {
    return this.roomsByInstanceKey.get(instanceKey);
  }

  public getRoomById(roomId: string): RoomBridge | undefined {
    return this.roomsById.get(roomId);
  }

  /**
   * Global anti-duplicate-player invariant:
   * A characterId can NEVER exist in two rooms or two sessions simultaneously!
   * Evicts any previous room/session before binding the new authoritative presence.
   */
  public bindCharacterSession(presence: GlobalCharacterPresence): void {
    const prev = this.characterPresence.get(presence.characterId);
    if (prev && (prev.roomId !== presence.roomId || prev.sessionId !== presence.sessionId)) {
      const oldRoom = this.roomsById.get(prev.roomId);
      oldRoom?.evictCharacterSession(
        presence.characterId,
        prev.sessionId,
        prev.roomId !== presence.roomId ? "TRANSFERRED_TO_NEW_ROOM" : "SESSION_REPLACED",
      );
    }
    this.characterPresence.set(presence.characterId, presence);
  }

  public unbindCharacterSession(characterId: string, sessionId: string): void {
    const cur = this.characterPresence.get(characterId);
    if (cur && cur.sessionId === sessionId) {
      this.characterPresence.delete(characterId);
    }
  }

  public getCharacterPresence(characterId: string): GlobalCharacterPresence | undefined {
    return this.characterPresence.get(characterId);
  }

  public getActiveGlobalCharacterCount(): number {
    return this.characterPresence.size;
  }

  public findSimPlayerAcrossRooms(characterId: string): SimPlayer | undefined {
    const pres = this.characterPresence.get(characterId);
    if (!pres) return undefined;
    return this.roomsById.get(pres.roomId)?.getSimPlayerByCharacterId(characterId);
  }

  public findSimPlayerByNameAcrossRooms(name: string): SimPlayer | undefined {
    const lower = name.trim().toLowerCase();
    for (const bridge of this.roomsById.values()) {
      for (const p of bridge.getAllAuthenticatedPlayers()) {
        if (p.authenticated && p.name.toLowerCase() === lower) {
          return p;
        }
      }
    }
    return undefined;
  }

  public sendToCharacter(characterId: string, type: string, payload: unknown): boolean {
    const pres = this.characterPresence.get(characterId);
    if (!pres) return false;
    const room = this.roomsById.get(pres.roomId);
    if (!room) return false;
    room.sendToSession(pres.sessionId, type, payload);
    return true;
  }

  public sendPartyMessageToMembers(party: InternalParty, type: string, payload: unknown): void {
    party.state.members.forEach((m) => {
      this.sendToCharacter(m.memberId, type, payload);
    });
  }

  public sendPartyStateToMembers(party: InternalParty): void {
    const snapshot = serializePartyState(party.state);
    this.sendPartyMessageToMembers(party, SERVER_EVENT_TYPES.PARTY_STATE, snapshot);
  }

  public sendPartyNotificationToMembers(
    party: InternalParty,
    notification: PartyNotificationDTO,
  ): void {
    this.sendPartyMessageToMembers(party, SERVER_EVENT_TYPES.PARTY_NOTIFICATION, notification);
  }

  public collectAllAuthenticatedPlayers(): Map<string, SimPlayer> {
    const result = new Map<string, SimPlayer>();
    for (const bridge of this.roomsById.values()) {
      for (const p of bridge.getAllAuthenticatedPlayers()) {
        if (p.authenticated && p.characterId) {
          result.set(p.characterId, p);
        }
      }
    }
    return result;
  }
}

export const sharedNodeCoordinator = new LocalNodeCoordinator();
