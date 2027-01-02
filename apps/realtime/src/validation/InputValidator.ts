import { z } from "zod";
import type {
  ClientAllocateAttributePayload,
  ClientAttackIntentPayload,
  ClientCharacterStateSyncRequestPayload,
  ClientDungeonEnterPayload,
  ClientEquipItemPayload,
  ClientGuildChatSendPayload,
  ClientGuildSyncRequestPayload,
  ClientLootPickupPayload,
  ClientMapTransferAckPayload,
  ClientMapTransitionRequestPayload,
  ClientMoveInputPayload,
  ClientNpcInteractPayload,
  ClientPartyChatSendPayload,
  ClientPartyDungeonJoinPayload,
  ClientPartyDungeonStartPayload,
  ClientPartyInvitationActionPayload,
  ClientPartyInvitePayload,
  ClientPartyTargetMemberPayload,
  ClientPartyTravelRequestPayload,
  ClientPartyTravelRespondPayload,
  ClientSkillIntentPayload,
  ClientUnequipSlotPayload,
  ClientUseConsumablePayload,
  ClientWorldDiscoverySyncRequestPayload,
  ClientWorldInteractCompletePayload,
  ClientWorldInteractStartPayload,
} from "@infinite-realm/shared";

/**
 * Strict input schemas — every schema uses `.strict()` so any forged gameplay field
 * (e.g. x, y, z, position, damage, isCritical, enemyHp, enemyDead, exp, gold, itemId,
 * questCompleted, waveCleared, dungeonCompleted) is IMMEDIATELY rejected!
 */
const moveInputSchema = z
  .object({
    seq: z.number().int().positive(),
    timestamp: z.number().finite().positive(),
    moveX: z.number().finite().min(-1.05).max(1.05),
    moveZ: z.number().finite().min(-1.05).max(1.05),
    sprint: z.boolean(),
    jump: z.boolean(),
    facingYaw: z.number().finite().min(-20).max(20).optional(),
  })
  .strict();

const attackIntentSchema = z
  .object({
    seq: z.number().int().positive(),
    timestamp: z.number().finite().positive(),
    facingYaw: z.number().finite().min(-20).max(20),
    targetEnemyId: z.string().min(1).max(96).optional(),
  })
  .strict();

const skillIntentSchema = z
  .object({
    seq: z.number().int().positive(),
    timestamp: z.number().finite().positive(),
    slot: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    facingYaw: z.number().finite().min(-20).max(20),
    targetEnemyId: z.string().min(1).max(96).optional(),
  })
  .strict();

const lootPickupSchema = z
  .object({
    dropId: z.string().min(1).max(96),
  })
  .strict();

const npcInteractSchema = z
  .object({
    npcId: z.string().min(1).max(96),
  })
  .strict();

const dungeonEnterSchema = z
  .object({
    dungeonId: z.string().min(1).max(96),
  })
  .strict();

const partyEmptySchema = z.object({}).strict();

const partyInviteSchema = z
  .object({
    targetCharacterId: z.string().min(1).max(96).optional(),
    targetName: z.string().min(1).max(64).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.targetCharacterId || v.targetName), {
    message: "Cần chỉ định người chơi cần mời.",
  });

const partyInvitationActionSchema = z
  .object({
    invitationId: z.string().min(1).max(96),
  })
  .strict();

const partyTargetMemberSchema = z
  .object({
    targetCharacterId: z.string().min(1).max(96),
  })
  .strict();

const partyChatSendSchema = z
  .object({
    content: z.string().min(1).max(240),
  })
  .strict();

const partyDungeonStartSchema = z
  .object({
    dungeonId: z.string().min(1).max(96),
  })
  .strict();

const partyDungeonJoinSchema = z
  .object({
    instanceId: z.string().min(1).max(96),
  })
  .strict();

const mapTransitionRequestSchema = z
  .object({
    portalId: z.string().min(1).max(96),
    clientRequestId: z.string().min(1).max(96).optional(),
  })
  .strict();

const mapTransferAckSchema = z
  .object({
    transferId: z.string().min(1).max(96),
  })
  .strict();

const partyTravelRequestSchema = z
  .object({
    portalId: z.string().min(1).max(96).optional(),
    targetZoneKey: z.string().min(1).max(64).optional(),
  })
  .strict();

const partyTravelRespondSchema = z
  .object({
    travelRequestId: z.string().min(1).max(96),
    accept: z.boolean(),
  })
  .strict();

const guildChatSendSchema = z
  .object({
    content: z.string().min(1).max(240),
  })
  .strict();

const guildSyncRequestSchema = z
  .object({
    reason: z.string().min(1).max(64).optional(),
  })
  .strict();

const worldInteractStartSchema = z
  .object({
    interactableId: z.string().min(1).max(96),
    requestId: z.string().min(4).max(96),
  })
  .strict();

const worldInteractCompleteSchema = z
  .object({
    interactableId: z.string().min(1).max(96),
    requestId: z.string().min(4).max(96),
  })
  .strict();

const worldDiscoverySyncRequestSchema = z
  .object({
    floorId: z.string().min(1).max(32).optional(),
  })
  .strict();

const characterStateSyncRequestSchema = z
  .object({
    reason: z
      .enum(["QUEST_ACCEPTED", "QUEST_CLAIMED", "MANUAL_REFRESH", "RECONNECT"])
      .optional(),
  })
  .strict();

const useConsumableSchema = z
  .object({
    slotIndex: z.number().int().min(0).max(29),
    requestId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{8,64}$/, "requestId phải gồm 8-64 ký tự hợp lệ."),
  })
  .strict();

const allocateAttributeSchema = z
  .object({
    attribute: z.enum(["str", "vit", "agi", "dex"]),
  })
  .strict();

const playerRespawnSchema = z.object({}).strict();

const equipItemSchema = z
  .object({
    itemId: z.string().min(1).max(64),
    slot: z.enum(["WEAPON", "HELMET", "CHEST", "GLOVES", "BOOTS", "ACCESSORY"]).optional(),
  })
  .strict();

const unequipSlotSchema = z
  .object({
    slot: z.enum(["WEAPON", "HELMET", "CHEST", "GLOVES", "BOOTS", "ACCESSORY"]),
  })
  .strict();

export type ValidationResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: string; readonly message: string };

const FORBIDDEN_CLIENT_KEYS = new Set([
  "x",
  "y",
  "z",
  "position",
  "pos",
  "damage",
  "finalDamage",
  "isCritical",
  "crit",
  "enemyHp",
  "hp",
  "enemyDead",
  "enemyDeath",
  "exp",
  "expReward",
  "level",
  "gold",
  "itemId",
  "quantity",
  "loot",
  "questCompleted",
  "questProgress",
  "delta",
  "waveCleared",
  "waveNumber",
  "dungeonCompleted",
  "bossDead",
  "bossDefeated",
  "characterId",
  "dungeonUnlocked",
  "gameplayState",
  "rewardClaimed",
  "unlocked",
  "leaderId",
  "memberId",
  "senderId",
  "senderCharacterId",
  "inviterCharacterId",
  "partyId",
  "guildId",
  "senderRank",
  "rank",
  "destinationX",
  "destinationY",
  "destinationZ",
  "destX",
  "destY",
  "destZ",
  "targetX",
  "targetY",
  "targetZ",
  "mapId",
  "zoneId",
  "destinationMapId",
  "destinationZoneId",
  "spawnPointId",
  "healAmount",
  "manaAmount",
  "mp",
  "maxHp",
  "maxMp",
  "attributePoints",
  "amount",
  "points",
  "str",
  "vit",
  "agi",
  "dex",
  "isDead",
  "lifeState",
  "respawnAt",
  "diedAt",
]);

function detectForbiddenPayloadKey(raw: unknown): string | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_CLIENT_KEYS.has(key)) {
      return key;
    }
  }
  return null;
}

export class InputValidator {
  public validateMoveInput(raw: unknown): ValidationResult<ClientMoveInputPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong player_input.`,
      };
    }
    const parsed = moveInputSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_MOVE_INPUT",
        message: parsed.error.issues[0]?.message ?? "Dữ liệu di chuyển không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateAttackIntent(raw: unknown): ValidationResult<ClientAttackIntentPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong player_attack.`,
      };
    }
    const parsed = attackIntentSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_ATTACK_INTENT",
        message: parsed.error.issues[0]?.message ?? "Yêu cầu tấn công không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateSkillIntent(raw: unknown): ValidationResult<ClientSkillIntentPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong player_skill.`,
      };
    }
    const parsed = skillIntentSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_SKILL_INTENT",
        message: parsed.error.issues[0]?.message ?? "Yêu cầu kỹ năng không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateLootPickup(raw: unknown): ValidationResult<ClientLootPickupPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong loot_pickup.`,
      };
    }
    const parsed = lootPickupSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_LOOT_PICKUP", message: "Yêu cầu nhặt vật phẩm không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateNpcInteract(raw: unknown): ValidationResult<ClientNpcInteractPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong npc_interact.`,
      };
    }
    const parsed = npcInteractSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_NPC_INTERACT", message: "Yêu cầu tương tác NPC không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateDungeonEnter(raw: unknown): ValidationResult<ClientDungeonEnterPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong dungeon_enter.`,
      };
    }
    const parsed = dungeonEnterSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_DUNGEON_ENTER", message: "Mã Dungeon không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyEmpty(raw: unknown, msgType: string): ValidationResult<Record<string, never>> {
    const normalized = raw === undefined || raw === null ? {} : raw;
    const forbidden = detectForbiddenPayloadKey(normalized);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong ${msgType}.`,
      };
    }
    const parsed = partyEmptySchema.safeParse(normalized);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_PARTY_PAYLOAD", message: `Payload ${msgType} không hợp lệ.` };
    }
    return { ok: true, data: {} };
  }

  public validatePartyInvite(raw: unknown): ValidationResult<ClientPartyInvitePayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong party_invite.`,
      };
    }
    const parsed = partyInviteSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_PARTY_INVITE",
        message: parsed.error.issues[0]?.message ?? "Yêu cầu mời Party không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyInvitationAction(
    raw: unknown,
    msgType: string,
  ): ValidationResult<ClientPartyInvitationActionPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong ${msgType}.`,
      };
    }
    const parsed = partyInvitationActionSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_PARTY_INVITATION_ID", message: "Mã lời mời Party không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyTargetMember(
    raw: unknown,
    msgType: string,
  ): ValidationResult<ClientPartyTargetMemberPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong ${msgType}.`,
      };
    }
    const parsed = partyTargetMemberSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_PARTY_TARGET", message: "Mã thành viên Party không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyChatSend(raw: unknown): ValidationResult<ClientPartyChatSendPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong party_chat_send.`,
      };
    }
    const parsed = partyChatSendSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_PARTY_CHAT",
        message: "Nội dung Party Chat phải từ 1 đến 200 ký tự.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyDungeonStart(raw: unknown): ValidationResult<ClientPartyDungeonStartPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong party_dungeon_start.`,
      };
    }
    const parsed = partyDungeonStartSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_DUNGEON_ENTER", message: "Mã Party Dungeon không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyDungeonJoin(raw: unknown): ValidationResult<ClientPartyDungeonJoinPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong party_dungeon_join.`,
      };
    }
    const parsed = partyDungeonJoinSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_DUNGEON_INSTANCE", message: "Mã Instance Dungeon không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateMapTransitionRequest(
    raw: unknown,
  ): ValidationResult<ClientMapTransitionRequestPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được tự gửi tọa độ/vùng đích "${forbidden}" trong map_transition_request.`,
      };
    }
    const parsed = mapTransitionRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_MAP_TRANSITION",
        message: "Yêu cầu chuyển vùng phải chỉ định portalId hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateMapTransferAck(raw: unknown): ValidationResult<ClientMapTransferAckPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong map_transfer_ack.`,
      };
    }
    const parsed = mapTransferAckSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_TRANSFER_ID", message: "Mã transferId không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyTravelRequest(raw: unknown): ValidationResult<ClientPartyTravelRequestPayload> {
    const normalized = raw === undefined || raw === null ? {} : raw;
    const forbidden = detectForbiddenPayloadKey(normalized);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong party_travel_request.`,
      };
    }
    const parsed = partyTravelRequestSchema.safeParse(normalized);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_PARTY_TRAVEL", message: "Yêu cầu di chuyển Party không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePartyTravelRespond(raw: unknown): ValidationResult<ClientPartyTravelRespondPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong party_travel_respond.`,
      };
    }
    const parsed = partyTravelRespondSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_PARTY_TRAVEL_RESPONSE", message: "Phản hồi di chuyển Party không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateGuildChatSend(raw: unknown): ValidationResult<ClientGuildChatSendPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong guild_chat_send.`,
      };
    }
    const parsed = guildChatSendSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_GUILD_CHAT",
        message: "Nội dung Guild Chat phải từ 1 đến 200 ký tự.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateGuildSyncRequest(raw: unknown): ValidationResult<ClientGuildSyncRequestPayload> {
    const normalized = raw === undefined || raw === null ? {} : raw;
    const forbidden = detectForbiddenPayloadKey(normalized);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong guild_sync_request.`,
      };
    }
    const parsed = guildSyncRequestSchema.safeParse(normalized);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_GUILD_SYNC",
        message: "Yêu cầu đồng bộ Guild không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateWorldInteractStart(raw: unknown): ValidationResult<ClientWorldInteractStartPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong world_interact_start.`,
      };
    }
    const parsed = worldInteractStartSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_WORLD_INTERACT", message: "Yêu cầu bắt đầu tương tác không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateWorldInteractComplete(raw: unknown): ValidationResult<ClientWorldInteractCompletePayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong world_interact_complete.`,
      };
    }
    const parsed = worldInteractCompleteSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_WORLD_INTERACT", message: "Yêu cầu hoàn tất tương tác không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateWorldDiscoverySyncRequest(
    raw: unknown,
  ): ValidationResult<ClientWorldDiscoverySyncRequestPayload> {
    const normalized = raw === undefined || raw === null ? {} : raw;
    const forbidden = detectForbiddenPayloadKey(normalized);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong world_discovery_sync_request.`,
      };
    }
    const parsed = worldDiscoverySyncRequestSchema.safeParse(normalized);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_DISCOVERY_SYNC", message: "Yêu cầu đồng bộ khám phá không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateCharacterStateSyncRequest(
    raw: unknown,
  ): ValidationResult<ClientCharacterStateSyncRequestPayload> {
    const normalized = raw === undefined || raw === null ? {} : raw;
    const forbidden = detectForbiddenPayloadKey(normalized);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong character_state_sync_request.`,
      };
    }
    const parsed = characterStateSyncRequestSchema.safeParse(normalized);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_CHARACTER_STATE_SYNC",
        message: "Yêu cầu đồng bộ trạng thái nhân vật không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateUseConsumable(raw: unknown): ValidationResult<ClientUseConsumablePayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong use_consumable.`,
      };
    }
    const parsed = useConsumableSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_CONSUMABLE_PAYLOAD",
        message: "Ô vật phẩm tiêu hao không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validateAllocateAttribute(raw: unknown): ValidationResult<ClientAllocateAttributePayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong allocate_attribute.`,
      };
    }
    const parsed = allocateAttributeSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_ATTRIBUTE_PAYLOAD",
        message: "Thuộc tính cần cộng không hợp lệ.",
      };
    }
    return { ok: true, data: parsed.data };
  }

  public validatePlayerRespawn(raw: unknown): ValidationResult<Record<string, never>> {
    const normalized = raw === undefined || raw === null ? {} : raw;
    const forbidden = detectForbiddenPayloadKey(normalized);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được giả mạo trường "${forbidden}" trong player_respawn.`,
      };
    }
    const parsed = playerRespawnSchema.safeParse(normalized);
    if (!parsed.success) {
      return {
        ok: false,
        code: "INVALID_RESPAWN_PAYLOAD",
        message: "Payload yêu cầu hồi sinh không hợp lệ.",
      };
    }
    return { ok: true, data: {} };
  }

  public validateEquipItem(raw: unknown): ValidationResult<ClientEquipItemPayload> {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return { ok: false, code: "INVALID_EQUIP_PAYLOAD", message: "Thông tin trang bị không hợp lệ." };
    }
    for (const key of Object.keys(raw)) {
      if (key !== "itemId" && key !== "slot") {
        return {
          ok: false,
          code: "FORBIDDEN_CLIENT_FIELD",
          message: `Client không được gửi trường "${key}" trong equip_item.`,
        };
      }
    }
    const parsed = equipItemSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_EQUIP_PAYLOAD", message: "Thông tin trang bị không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }

  public validateUnequipSlot(raw: unknown): ValidationResult<ClientUnequipSlotPayload> {
    const forbidden = detectForbiddenPayloadKey(raw);
    if (forbidden) {
      return {
        ok: false,
        code: "FORBIDDEN_CLIENT_FIELD",
        message: `Client không được gửi trường "${forbidden}" trong unequip_slot.`,
      };
    }
    const parsed = unequipSlotSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, code: "INVALID_UNEQUIP_PAYLOAD", message: "Ô trang bị không hợp lệ." };
    }
    return { ok: true, data: parsed.data };
  }
}
