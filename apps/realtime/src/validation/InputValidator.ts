import { z } from "zod";
import type {
  ClientAttackIntentPayload,
  ClientDungeonEnterPayload,
  ClientLootPickupPayload,
  ClientMoveInputPayload,
  ClientNpcInteractPayload,
  ClientPartyChatSendPayload,
  ClientPartyDungeonJoinPayload,
  ClientPartyDungeonStartPayload,
  ClientPartyInvitationActionPayload,
  ClientPartyInvitePayload,
  ClientPartyTargetMemberPayload,
  ClientSkillIntentPayload,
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
  "leaderId",
  "memberId",
  "senderId",
  "senderCharacterId",
  "inviterCharacterId",
  "partyId",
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
}
