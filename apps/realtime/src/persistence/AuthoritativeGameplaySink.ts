import crypto from "node:crypto";
import { DungeonRunState, prisma, Prisma, QuestState } from "@infinite-realm/database";
import {
  applySimExpGain,
  SIM_ITEM_STACK_RULES,
  SIM_QUEST_SPECS,
} from "../config/WorldSimulationConfig.js";

const REALTIME_TRUSTED_BRAND: unique symbol = Symbol("REALTIME_TRUSTED_SERVER_CONTEXT");

export interface RealtimeTrustedContext {
  readonly [REALTIME_TRUSTED_BRAND]: true;
  readonly source: "COLYSEUS_WORLD_ROOM" | "COLYSEUS_DUNGEON_ROOM";
  readonly roomId: string;
  readonly eventId: string;
  readonly issuedAt: Date;
}

export function createRealtimeTrustedContext(
  source: "COLYSEUS_WORLD_ROOM" | "COLYSEUS_DUNGEON_ROOM",
  roomId: string,
  eventId?: string,
): RealtimeTrustedContext {
  return Object.freeze({
    [REALTIME_TRUSTED_BRAND]: true as const,
    source,
    roomId,
    eventId: eventId ?? `rt_evt_${crypto.randomBytes(8).toString("hex")}`,
    issuedAt: new Date(),
  });
}

function assertRealtimeTrustedContext(ctx: unknown): asserts ctx is RealtimeTrustedContext {
  if (
    typeof ctx !== "object" ||
    ctx === null ||
    !(REALTIME_TRUSTED_BRAND in ctx) ||
    (ctx as Record<symbol, unknown>)[REALTIME_TRUSTED_BRAND] !== true
  ) {
    throw new Error("UNTRUSTED_REALTIME_CONTEXT");
  }
}

export class PermanentPersistenceError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "PermanentPersistenceError";
    this.code = code;
  }
}

/**
 * Authoritative Realtime -> PostgreSQL 17 Gameplay Sink (Task 015).
 *
 * Bridges Colyseus server simulation events directly into PostgreSQL 17 using:
 * - Unforgeable TrustedServerContext (private Symbol brand — zero static secrets)
 * - ACID prisma.$transaction(...)
 * - PostgreSQL row-level FOR UPDATE locking on character rows
 * - Event-level idempotency (safe across PersistenceQueue retries; zero double rewards)
 */
export class AuthoritativeGameplaySink {
  private readonly processedEventIds = new Set<string>();

  private markProcessed(eventId: string): boolean {
    if (this.processedEventIds.has(eventId)) {
      return false;
    }
    this.processedEventIds.add(eventId);
    // Keep bounded memory footprint
    if (this.processedEventIds.size > 10_000) {
      const oldest = this.processedEventIds.values().next().value;
      if (oldest) this.processedEventIds.delete(oldest);
    }
    return true;
  }

  private async lockCharacter(characterId: string, tx: Prisma.TransactionClient): Promise<boolean> {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM characters
      WHERE id = ${characterId}::uuid AND deleted_at IS NULL
      FOR UPDATE
    `;
    return rows.length > 0;
  }

  public async persistEnemyKill(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly enemyPreset: string;
      readonly expReward: number;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const prog = await tx.characterProgression.findUnique({
        where: { characterId: input.characterId },
      });
      if (!prog) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Thiếu bảng progression.");
      }

      const next = applySimExpGain(prog.level, prog.exp, prog.attributePoints, input.expReward);
      await tx.characterProgression.update({
        where: { characterId: input.characterId },
        data: {
          level: next.level,
          exp: next.exp,
          attributePoints: next.attributePoints,
          totalKills: { increment: 1 },
          unlockedSkillIds: next.unlockedSkillIds,
        },
      });

      await this.applyQuestEventInTx(
        input.characterId,
        { type: "KILL_ENEMY", targetId: input.enemyPreset, count: 1 },
        tx,
      );

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistLootClaim(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly itemId: string;
      readonly quantity: number;
      readonly dropId: string;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    const spec = SIM_ITEM_STACK_RULES[input.itemId];
    if (!spec || !Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new PermanentPersistenceError("INVALID_LOOT_ITEM", `Item không hợp lệ: ${input.itemId}`);
    }

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const inventory = await tx.inventory.findUnique({
        where: { characterId: input.characterId },
        include: { items: { orderBy: { slotIndex: "asc" } } },
      });
      if (!inventory) {
        throw new PermanentPersistenceError("INVENTORY_NOT_FOUND", "Không tìm thấy túi đồ.");
      }

      const occupied = new Map(inventory.items.map((r) => [r.slotIndex, r]));

      // Pre-validate free capacity before any DB writes
      let needed = input.quantity;
      if (spec.stackable) {
        for (const row of inventory.items) {
          if (needed <= 0) break;
          if (row.itemId === input.itemId && row.quantity < spec.maxStack) {
            needed -= Math.min(needed, spec.maxStack - row.quantity);
          }
        }
      }
      if (needed > 0) {
        let empty = 0;
        for (let s = 0; s < inventory.capacity; s++) {
          if (!occupied.has(s)) empty += 1;
        }
        if (empty * (spec.stackable ? spec.maxStack : 1) < needed) {
          throw new PermanentPersistenceError("INVENTORY_FULL", "Túi đồ đã đầy khi lưu loot.");
        }
      }

      let remaining = input.quantity;
      if (spec.stackable) {
        for (const row of inventory.items) {
          if (remaining <= 0) break;
          if (row.itemId === input.itemId && row.quantity < spec.maxStack) {
            const add = Math.min(remaining, spec.maxStack - row.quantity);
            await tx.inventoryItem.update({
              where: { id: row.id },
              data: { quantity: row.quantity + add },
            });
            remaining -= add;
          }
        }
      }

      for (let slot = 0; slot < inventory.capacity && remaining > 0; slot++) {
        if (occupied.has(slot)) continue;
        const add = spec.stackable ? Math.min(remaining, spec.maxStack) : 1;
        await tx.inventoryItem.create({
          data: {
            inventoryId: inventory.id,
            slotIndex: slot,
            itemId: input.itemId,
            quantity: add,
            metadata: { source: "COLYSEUS_SERVER_LOOT", dropId: input.dropId },
          },
        });
        occupied.set(slot, {
          id: "",
          inventoryId: inventory.id,
          slotIndex: slot,
          itemId: input.itemId,
          quantity: add,
          metadata: null,
          updatedAt: new Date(),
        });
        remaining -= add;
      }

      await this.applyQuestEventInTx(
        input.characterId,
        { type: "COLLECT_ITEM", targetId: input.itemId, count: input.quantity },
        tx,
      );

      await tx.character.update({
        where: { id: input.characterId },
        data: { version: { increment: 1 } },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistNpcInteract(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly npcId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await this.applyQuestEventInTx(
        input.characterId,
        { type: "TALK_TO_NPC", targetId: input.npcId, count: 1 },
        tx,
      );
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistDungeonStart(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly instanceId: string; readonly dungeonId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;

      const existing = await tx.dungeonCompletion.findUnique({
        where: { instanceId: input.instanceId },
      });
      if (existing) return;

      const progress = await tx.dungeonProgress.upsert({
        where: {
          characterId_dungeonId: {
            characterId: input.characterId,
            dungeonId: input.dungeonId,
          },
        },
        update: {},
        create: {
          characterId: input.characterId,
          dungeonId: input.dungeonId,
          completionCount: 0,
        },
      });

      await tx.dungeonCompletion.updateMany({
        where: { characterId: input.characterId, state: DungeonRunState.ACTIVE },
        data: { state: DungeonRunState.FAILED, completedAt: new Date() },
      });

      await tx.dungeonCompletion.create({
        data: {
          dungeonProgressId: progress.id,
          characterId: input.characterId,
          instanceId: input.instanceId,
          dungeonId: input.dungeonId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: 0,
          bossDefeated: false,
        },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistDungeonWaveCleared(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly instanceId: string; readonly waveNumber: number },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await tx.dungeonCompletion.updateMany({
        where: {
          instanceId: input.instanceId,
          characterId: input.characterId,
          state: DungeonRunState.ACTIVE,
          wavesCleared: { lt: input.waveNumber },
        },
        data: { wavesCleared: input.waveNumber },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistDungeonCompleted(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly instanceId: string;
      readonly dungeonId: string;
      readonly completionTimeSeconds: number;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;

      const run = await tx.dungeonCompletion.findUnique({
        where: { instanceId: input.instanceId },
      });
      if (!run || run.characterId !== input.characterId) return;

      const guard = await tx.dungeonCompletion.updateMany({
        where: {
          id: run.id,
          characterId: input.characterId,
          state: DungeonRunState.ACTIVE,
        },
        data: {
          state: DungeonRunState.COMPLETED,
          wavesCleared: Math.max(run.wavesCleared, 3),
          bossDefeated: true,
          completionTimeSeconds: input.completionTimeSeconds,
          completedAt: new Date(),
        },
      });
      if (guard.count === 0) return;

      const prog = await tx.dungeonProgress.findUnique({ where: { id: run.dungeonProgressId } });
      const nextBest =
        prog?.bestTimeSeconds != null
          ? Math.min(prog.bestTimeSeconds, input.completionTimeSeconds)
          : input.completionTimeSeconds;

      await tx.dungeonProgress.update({
        where: { id: run.dungeonProgressId },
        data: {
          completionCount: { increment: 1 },
          bestTimeSeconds: nextBest,
          lastCompletedAt: new Date(),
        },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistDungeonExited(
    ctx: RealtimeTrustedContext,
    input: { readonly characterId: string; readonly instanceId: string },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await tx.dungeonCompletion.updateMany({
        where: {
          instanceId: input.instanceId,
          characterId: input.characterId,
          state: DungeonRunState.ACTIVE,
        },
        data: {
          state: DungeonRunState.FAILED,
          completedAt: new Date(),
        },
      });
    });

    this.markProcessed(ctx.eventId);
  }

  public async persistCheckpoint(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly mapId: string;
      readonly zoneId: string;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly rotY: number;
      readonly currentHp: number;
      readonly currentMp: number;
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) return;
      await tx.character.update({
        where: { id: input.characterId },
        data: {
          mapId: input.mapId,
          zoneId: input.zoneId,
          posX: input.x,
          posY: input.y,
          posZ: input.z,
          rotationY: input.rotY,
          version: { increment: 1 },
        },
      });
      await tx.characterStats.update({
        where: { characterId: input.characterId },
        data: {
          currentHp: Math.max(0, Math.round(input.currentHp)),
          currentMp: Math.max(0, Math.round(input.currentMp)),
        },
      });
    });
  }

  private async applyQuestEventInTx(
    characterId: string,
    event: {
      readonly type: "KILL_ENEMY" | "COLLECT_ITEM" | "TALK_TO_NPC";
      readonly targetId: string;
      readonly count: number;
    },
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const activeQuests = await tx.characterQuest.findMany({
      where: { characterId, state: QuestState.ACTIVE },
      include: { objectives: true },
    });
    if (activeQuests.length === 0) return;

    let anyCompleted = false;
    for (const row of activeQuests) {
      const spec = SIM_QUEST_SPECS.find((q) => q.id === row.questId);
      if (!spec) continue;

      let touched = false;
      const doneMap = new Map(row.objectives.map((o) => [o.id, o.completed]));
      for (const objSpec of spec.objectives) {
        if (objSpec.type !== event.type || objSpec.targetId !== event.targetId) continue;
        const objRow = row.objectives.find((o) => o.objectiveId === objSpec.id);
        if (!objRow || objRow.completed) continue;
        const nextCount = Math.min(objRow.requiredCount, objRow.currentCount + event.count);
        const nextDone = nextCount >= objRow.requiredCount;
        await tx.characterQuestObjective.update({
          where: { id: objRow.id },
          data: { currentCount: nextCount, completed: nextDone },
        });
        doneMap.set(objRow.id, nextDone);
        touched = true;
      }

      if (touched && row.objectives.every((o) => doneMap.get(o.id) === true)) {
        await tx.characterQuest.update({
          where: { id: row.id },
          data: { state: QuestState.COMPLETED, completedAt: new Date() },
        });
        anyCompleted = true;
      }
    }

    if (anyCompleted) {
      const all = await tx.characterQuest.findMany({
        where: { characterId },
        include: { objectives: true },
      });
      const byId = new Map(all.map((q) => [q.questId, q]));
      for (const spec of SIM_QUEST_SPECS) {
        if (spec.prerequisiteQuestIds.length === 0) continue;
        const target = byId.get(spec.id);
        if (!target || target.state !== QuestState.LOCKED) continue;
        const ok = spec.prerequisiteQuestIds.every((pid) => {
          const p = byId.get(pid);
          return p && (p.state === QuestState.COMPLETED || p.state === QuestState.CLAIMED);
        });
        if (ok) {
          await tx.characterQuest.update({
            where: { id: target.id },
            data: { state: QuestState.AVAILABLE },
          });
          for (const obj of target.objectives) {
            if (obj.objectiveId.startsWith("obj_done_q")) {
              await tx.characterQuestObjective.update({
                where: { id: obj.id },
                data: { currentCount: obj.requiredCount, completed: true },
              });
            }
          }
        }
      }
    }
  }

  /**
   * Task 019-I: Authoritative PostgreSQL persistence for World Interaction, Gathering,
   * Exploration Discovery & Treasure Chest rewards (FOR UPDATE lock + idempotency).
   */
  public async persistWorldInteractionReward(
    ctx: RealtimeTrustedContext,
    input: {
      readonly characterId: string;
      readonly floorId: string;
      readonly mapId: string;
      readonly zoneId: string;
      readonly interactableId: string;
      readonly kind: string;
      readonly oneTime: boolean;
      readonly expGained: number;
      readonly goldGained: number;
      readonly items: readonly { readonly itemId: string; readonly quantity: number }[];
    },
  ): Promise<void> {
    assertRealtimeTrustedContext(ctx);
    if (this.processedEventIds.has(ctx.eventId)) return;

    await prisma.$transaction(async (tx) => {
      const locked = await this.lockCharacter(input.characterId, tx);
      if (!locked) {
        throw new PermanentPersistenceError("CHARACTER_NOT_FOUND", "Nhân vật không tồn tại.");
      }

      const existing = await tx.playerWorldDiscovery.findUnique({
        where: {
          characterId_interactableId: {
            characterId: input.characterId,
            interactableId: input.interactableId,
          },
        },
      });

      if (input.oneTime && existing) {
        throw new PermanentPersistenceError(
          "ALREADY_CLAIMED",
          `Đối tượng ${input.interactableId} đã được nhận thưởng trước đó.`,
        );
      }

      if (existing) {
        await tx.playerWorldDiscovery.update({
          where: { id: existing.id },
          data: { count: { increment: 1 } },
        });
      } else {
        await tx.playerWorldDiscovery.create({
          data: {
            characterId: input.characterId,
            floorId: input.floorId,
            mapId: input.mapId,
            zoneId: input.zoneId,
            interactableId: input.interactableId,
            kind: input.kind,
            count: 1,
          },
        });
      }

      if (input.expGained > 0) {
        const prog = await tx.characterProgression.findUnique({
          where: { characterId: input.characterId },
        });
        if (prog) {
          const next = applySimExpGain(prog.level, prog.exp, prog.attributePoints, input.expGained);
          await tx.characterProgression.update({
            where: { characterId: input.characterId },
            data: {
              level: next.level,
              exp: next.exp,
              attributePoints: next.attributePoints,
              unlockedSkillIds: next.unlockedSkillIds,
            },
          });
        }
      }

      if (input.items.length > 0) {
        const inventory = await tx.inventory.findUnique({
          where: { characterId: input.characterId },
          include: { items: { orderBy: { slotIndex: "asc" } } },
        });
        if (inventory) {
          const occupied = new Map(inventory.items.map((r) => [r.slotIndex, r]));
          for (const drop of input.items) {
            const spec = SIM_ITEM_STACK_RULES[drop.itemId];
            if (!spec || !Number.isInteger(drop.quantity) || drop.quantity <= 0) continue;
            let remaining = drop.quantity;
            if (spec.stackable) {
              for (const row of inventory.items) {
                if (remaining <= 0) break;
                if (row.itemId === drop.itemId && row.quantity < spec.maxStack) {
                  const add = Math.min(remaining, spec.maxStack - row.quantity);
                  await tx.inventoryItem.update({
                    where: { id: row.id },
                    data: { quantity: row.quantity + add },
                  });
                  row.quantity += add;
                  remaining -= add;
                }
              }
            }
            for (let slot = 0; slot < inventory.capacity && remaining > 0; slot++) {
              if (occupied.has(slot)) continue;
              const add = spec.stackable ? Math.min(remaining, spec.maxStack) : 1;
              const created = await tx.inventoryItem.create({
                data: {
                  inventoryId: inventory.id,
                  slotIndex: slot,
                  itemId: drop.itemId,
                  quantity: add,
                  metadata: { source: "WORLD_INTERACTION", interactableId: input.interactableId },
                },
              });
              occupied.set(slot, created);
              inventory.items.push(created);
              remaining -= add;
            }
          }
        }
      }

      await tx.character.update({
        where: { id: input.characterId },
        data: {
          ...(input.goldGained > 0 ? { gold: { increment: input.goldGained } } : {}),
          version: { increment: 1 },
        },
      });
    });

    this.markProcessed(ctx.eventId);
  }
}
