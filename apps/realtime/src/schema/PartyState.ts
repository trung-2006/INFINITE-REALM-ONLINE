import { schema, t, type SchemaType } from "@colyseus/schema";
import { PARTY_CONSTANTS, type PartyMemberDTO, type PartySnapshotDTO } from "@infinite-realm/shared";

/**
 * Colyseus Schema definition for a single Party Member (Task 016).
 * Kept private per Party (sent exclusively to members of that Party, never broadcast globally).
 */
export const PartyMemberState = schema(
  {
    memberId: t.string(),
    memberName: t.string(),
    level: t.number(),
    mapId: t.string(),
    zoneId: t.string(),
    instanceId: t.string(),
    dungeonInstanceId: t.string(),
    hp: t.number(),
    maxHp: t.number(),
    mp: t.number(),
    maxMp: t.number(),
    isOnline: t.boolean(),
    isDead: t.boolean(),
    isLeader: t.boolean(),
    joinedAt: t.number(),
  },
  "PartyMemberState",
);
export type PartyMemberState = SchemaType<typeof PartyMemberState>;

/**
 * Colyseus Schema definition for a Party (Task 016).
 */
export const PartyState = schema(
  {
    partyId: t.string(),
    leaderId: t.string(),
    activeDungeonInstanceId: t.string(),
    activeDungeonId: t.string(),
    dungeonJoinLocked: t.boolean(),
    updatedAt: t.number(),
    members: t.map(PartyMemberState),
  },
  "PartyState",
);
export type PartyState = SchemaType<typeof PartyState>;

export function serializePartyState(state: PartyState): PartySnapshotDTO {
  const members: PartyMemberDTO[] = [];
  state.members.forEach((m) => {
    members.push({
      memberId: m.memberId,
      memberName: m.memberName,
      level: m.level,
      mapId: m.mapId,
      zoneId: m.zoneId,
      instanceId: m.instanceId,
      dungeonInstanceId: m.dungeonInstanceId,
      hp: m.hp,
      maxHp: m.maxHp,
      mp: m.mp,
      maxMp: m.maxMp,
      isOnline: m.isOnline,
      isDead: m.isDead,
      isLeader: m.isLeader,
      joinedAt: m.joinedAt,
    });
  });

  // Stable display order: Leader first, then earliest joinedAt
  members.sort((a, b) => {
    if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
    return a.joinedAt - b.joinedAt;
  });

  return {
    partyId: state.partyId,
    leaderId: state.leaderId,
    maxMembers: PARTY_CONSTANTS.MAX_MEMBERS,
    activeDungeonInstanceId: state.activeDungeonInstanceId,
    activeDungeonId: state.activeDungeonId,
    dungeonJoinLocked: state.dungeonJoinLocked,
    members,
    updatedAt: state.updatedAt,
  };
}
