import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { DungeonRunState, prisma } from "@infinite-realm/database";
import type { FullCharacterSnapshotDTO } from "@infinite-realm/shared";
import { REALTIME_ENV } from "../config/env.js";
import { computeSimFinalStats, PROGRESSION_RULES } from "../config/WorldSimulationConfig.js";

interface JwtPayloadShape {
  readonly sub: string;
  readonly sid: string;
  readonly username: string;
}

export interface VerifiedJoinResult {
  readonly userId: string;
  readonly sessionId: string;
  readonly character: FullCharacterSnapshotDTO;
  readonly activeDungeonRun: {
    readonly id: string;
    readonly instanceId: string;
    readonly dungeonId: string;
    readonly wavesCleared: number;
    readonly bossDefeated: boolean;
    readonly partySessionId: string | null;
    readonly partySimulationInstanceId: string | null;
  } | null;
}

export class RealtimeAuthError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RealtimeAuthError";
    this.code = code;
  }
}

/**
 * Verifies real JWT signature + active non-revoked PostgreSQL PlayerSession
 * + strict character ownership (prevents cross-account hijacking on WebSocket join).
 */
export class AuthVerifier {
  public async verifyCharacterJoin(
    token: string,
    characterId: string,
  ): Promise<VerifiedJoinResult> {
    if (!token || !characterId) {
      throw new RealtimeAuthError("UNAUTHORIZED", "Thiếu token xác thực hoặc ID nhân vật.");
    }

    let decoded: JwtPayloadShape;
    try {
      decoded = jwt.verify(token, REALTIME_ENV.JWT_SECRET) as JwtPayloadShape;
    } catch {
      throw new RealtimeAuthError("INVALID_TOKEN", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }

    if (!decoded.sub || !decoded.sid) {
      throw new RealtimeAuthError("INVALID_TOKEN", "Payload JWT không hợp lệ.");
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = await prisma.playerSession.findUnique({
      where: { id: decoded.sid },
      include: { user: { include: { account: true } } },
    });

    if (
      !session ||
      session.userId !== decoded.sub ||
      session.tokenHash !== tokenHash ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      session.user.account?.status !== "ACTIVE"
    ) {
      throw new RealtimeAuthError("SESSION_INVALID", "Phiên đăng nhập đã bị thu hồi hoặc hết hạn.");
    }

    const record = await prisma.character.findFirst({
      where: { id: characterId, deletedAt: null },
      include: {
        stats: true,
        progression: true,
        inventory: { include: { items: { orderBy: { slotIndex: "asc" } } } },
        equipments: true,
        quests: { include: { objectives: true } },
        dungeonProgresses: true,
      },
    });

    if (!record) {
      throw new RealtimeAuthError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
    }
    if (record.userId !== decoded.sub) {
      throw new RealtimeAuthError(
        "FORBIDDEN",
        "Không có quyền điều khiển nhân vật thuộc tài khoản khác.",
      );
    }
    if (!record.stats || !record.progression || !record.inventory) {
      throw new RealtimeAuthError("CHARACTER_INCOMPLETE", "Dữ liệu nhân vật không đầy đủ.");
    }

    const finalStats = computeSimFinalStats(
      record.stats,
      record.equipments.map((e) => e.itemId),
    );

    const activeRun = await prisma.dungeonCompletion.findFirst({
      where: { characterId: record.id, state: DungeonRunState.ACTIVE },
      orderBy: { startedAt: "desc" },
      include: {
        partyDungeonMembership: {
          include: { session: { select: { id: true, simulationInstanceId: true } } },
        },
      },
    });

    const character: FullCharacterSnapshotDTO = {
      id: record.id,
      userId: record.userId,
      name: record.name,
      className: record.className,
      mapId: record.mapId,
      zoneId: record.zoneId,
      position: {
        x: record.posX,
        y: record.posY,
        z: record.posZ,
        rotationY: record.rotationY,
      },
      gold: record.gold,
      version: record.version,
      baseStats: {
        str: record.stats.str,
        vit: record.stats.vit,
        agi: record.stats.agi,
        dex: record.stats.dex,
        currentHp: Math.min(finalStats.maxHp, record.stats.currentHp),
        currentMp: Math.min(finalStats.maxMp, record.stats.currentMp),
        diedAt: record.stats.diedAt ? record.stats.diedAt.toISOString() : null,
      },
      finalStats,
      progression: {
        level: record.progression.level,
        exp: record.progression.exp,
        expRequired: PROGRESSION_RULES.expBasePerLevel * record.progression.level,
        attributePoints: record.progression.attributePoints,
        totalKills: record.progression.totalKills,
        unlockedSkillIds: Array.isArray(record.progression.unlockedSkillIds)
          ? (record.progression.unlockedSkillIds as string[])
          : ["skill_crescent_slash"],
      },
      inventory: {
        capacity: record.inventory.capacity,
        items: record.inventory.items.map((i) => ({
          slotIndex: i.slotIndex,
          itemId: i.itemId,
          quantity: i.quantity,
          metadata: (i.metadata as Record<string, unknown> | null) ?? null,
        })),
      },
      equipment: record.equipments.map((e) => ({
        slot: e.slot,
        itemId: e.itemId,
        equippedAt: e.equippedAt.toISOString(),
      })),
      quests: record.quests.map((q) => ({
        questId: q.questId,
        state: q.state,
        acceptedAt: q.acceptedAt?.toISOString() ?? null,
        completedAt: q.completedAt?.toISOString() ?? null,
        claimedAt: q.claimedAt?.toISOString() ?? null,
        objectives: q.objectives.map((o) => ({
          objectiveId: o.objectiveId,
          currentCount: o.currentCount,
          requiredCount: o.requiredCount,
          completed: o.completed,
        })),
      })),
      dungeonProgress: record.dungeonProgresses.map((d) => ({
        dungeonId: d.dungeonId,
        completionCount: d.completionCount,
        bestTimeSeconds: d.bestTimeSeconds,
        lastCompletedAt: d.lastCompletedAt?.toISOString() ?? null,
      })),
      updatedAt: record.updatedAt.toISOString(),
    };

    return {
      userId: decoded.sub,
      sessionId: session.id,
      character,
      activeDungeonRun: activeRun
        ? {
            id: activeRun.id,
            instanceId: activeRun.instanceId,
            dungeonId: activeRun.dungeonId,
            wavesCleared: activeRun.wavesCleared,
            bossDefeated: activeRun.bossDefeated,
            partySessionId: activeRun.partyDungeonMembership?.sessionId ?? null,
            partySimulationInstanceId:
              activeRun.partyDungeonMembership?.session?.simulationInstanceId ?? null,
          }
        : null,
    };
  }
}
