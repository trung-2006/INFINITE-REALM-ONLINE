/**
 * TASK 019-I-HF — Comprehensive 15-Case Unit & Real PostgreSQL Transaction Suite (IHU01-IHU15).
 * Covers Parts A (Gather Lifecycle), B (Hydration Readiness), C (Inventory Full & Overflow),
 * and D (Persistence Idempotency, Rollback & Contention).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config({ path: "C:\\Projects\\INFINITE-REALM-ONLINE\\.env" });

import { prisma } from "@infinite-realm/database";
import { WorldInteractionSimulation } from "../apps/realtime/src/simulation/WorldInteractionSimulation.ts";
import {
  AuthoritativeGameplaySink,
  createRealtimeTrustedContext,
  PermanentPersistenceError,
  planMultiItemInventoryPlacement,
} from "../apps/realtime/src/persistence/AuthoritativeGameplaySink.ts";
import { PersistenceQueue } from "../apps/realtime/src/persistence/PersistenceQueue.ts";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019i-hf");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

const NODE_A = { id: "int_f1_outskirts_tree_01", x: 9.5, z: 42.0 };
const NODE_B = { id: "int_f1_outskirts_ore_01", x: -9.5, z: 48.0 };
const CHEST = { id: "int_f1_city_chest_common_01", x: 10.5, z: 21.0 };

// IHU01: Gather A -> Gather B releases A, locks B, blocks old A request & blocks Start A -> Complete B
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.hydrateCharacterDiscoveries("c1", []);
  const sA = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_A",
    requiresHydration: true,
    nowMs: 1000,
  });
  // Attempt Start A -> Complete B (mismatch) must fail
  const mismatch = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_B.x,
    playerZ: NODE_B.z,
    playerAlive: true,
    interactableId: NODE_B.id,
    requestId: "req_A",
    requiresHydration: true,
    nowMs: 3000,
  });
  // Switch target: Start B must release Node A -> AVAILABLE and lock Node B -> GATHERING
  const sB = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_B.x,
    playerZ: NODE_B.z,
    playerAlive: true,
    interactableId: NODE_B.id,
    requestId: "req_B",
    requiresHydration: true,
    nowMs: 1200,
  });
  const snapA = sim.getNodeSnapshot(NODE_A.id);
  const snapB = sim.getNodeSnapshot(NODE_B.id);
  // Replaced old request A must NEVER complete
  const oldAComplete = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_A",
    requiresHydration: true,
    nowMs: 4000,
  });
  const ok =
    sA.ok &&
    !mismatch.ok &&
    mismatch.code === "INTERACT_NOT_STARTED" &&
    sB.ok &&
    sB.changedNodes.some((n) => n.interactableId === NODE_A.id && n.state === "AVAILABLE") &&
    sB.changedNodes.some((n) => n.interactableId === NODE_B.id && n.state === "GATHERING") &&
    snapA?.state === "AVAILABLE" &&
    snapB?.state === "GATHERING" &&
    !oldAComplete.ok &&
    oldAComplete.code === "INTERACT_NOT_STARTED";
  record(
    "IHU01",
    "Gather A -> Gather B releases node A, locks node B, blocks mismatch & replaced request",
    ok,
    `snapA=${snapA?.state}, snapB=${snapB?.state}, mismatch=${mismatch.ok ? "ok" : mismatch.code}, oldA=${oldAComplete.ok ? "ok" : oldAComplete.code}`,
  );
}

// IHU02: Gather cancellation restores AVAILABLE cleanly
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_cancel_1",
    nowMs: 1000,
  });
  const released = sim.cancelGather("s1");
  const snap = sim.getNodeSnapshot(NODE_A.id);
  const compAfterCancel = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_cancel_1",
    nowMs: 4000,
  });
  record(
    "IHU02",
    "Gather cancellation releases node to AVAILABLE and invalidates active request",
    released?.state === "AVAILABLE" && snap?.state === "AVAILABLE" && !compAfterCancel.ok,
    `released=${released?.state}, afterCancel=${compAfterCancel.ok ? "ok" : compAfterCancel.code}`,
  );
}

// IHU03: Player death during gathering releases node immediately
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_dead_1",
    nowMs: 1000,
  });
  const tickReleased = sim.tick(1500, () => ({ x: NODE_A.x, z: NODE_A.z, alive: false, inDungeon: false }));
  const snap = sim.getNodeSnapshot(NODE_A.id);
  record(
    "IHU03",
    "Player death during gathering immediately releases locked node to AVAILABLE",
    tickReleased.some((n) => n.interactableId === NODE_A.id && n.state === "AVAILABLE") && snap?.state === "AVAILABLE",
    `tickReleased=${tickReleased.length}, state=${snap?.state}`,
  );
}

// IHU04: Disconnect during gathering releases node immediately
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_dc_1",
    nowMs: 1000,
  });
  const released = sim.removeSession("s1");
  const snap = sim.getNodeSnapshot(NODE_A.id);
  record(
    "IHU04",
    "Disconnect during gathering releases locked node to AVAILABLE",
    released?.state === "AVAILABLE" && snap?.state === "AVAILABLE" && sim.getActiveGatherForSession("s1") === null,
    `released=${released?.state}, active=${sim.getActiveGatherForSession("s1")}`,
  );
}

// IHU05: Move out of range during gathering releases node immediately
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_oor_1",
    nowMs: 1000,
  });
  const tickReleased = sim.tick(1500, () => ({ x: NODE_A.x + 12, z: NODE_A.z, alive: true, inDungeon: false }));
  const snap = sim.getNodeSnapshot(NODE_A.id);
  record(
    "IHU05",
    "Moving out of range during gathering releases locked node to AVAILABLE",
    tickReleased.some((n) => n.interactableId === NODE_A.id && n.state === "AVAILABLE") && snap?.state === "AVAILABLE",
    `tickReleased=${tickReleased.length}, state=${snap?.state}`,
  );
}

// IHU06: Gather timeout (>12s) releases node cleanly
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_to_1",
    nowMs: 1000,
  });
  const before = sim.tick(10_000);
  const after = sim.tick(14_000);
  record(
    "IHU06",
    "Gather timeout (>12s) releases stale node back to AVAILABLE",
    before.length === 0 && after.some((n) => n.interactableId === NODE_A.id && n.state === "AVAILABLE"),
    `before=${before.length}, after=${after.length}, state=${sim.getNodeSnapshot(NODE_A.id)?.state}`,
  );
}

// IHU07: Hydration not ready blocks START & COMPLETE without mutating node state
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.markCharacterHydrationPending("char_auth_1");
  const st = sim.startInteraction({
    sessionId: "s1",
    characterId: "char_auth_1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_unhyd_1",
    requiresHydration: true,
    nowMs: 1000,
  });
  const cp = sim.completeInteraction({
    sessionId: "s1",
    characterId: "char_auth_1",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_unhyd_2",
    requiresHydration: true,
    nowMs: 1000,
  });
  // Unauthenticated guest still works normally
  const guestOk = sim.startInteraction({
    sessionId: "guest_1",
    characterId: "guest_1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_guest_1",
    requiresHydration: false,
    nowMs: 1000,
  });
  record(
    "IHU07",
    "Before hydration ready, authenticated START/COMPLETE return DISCOVERY_NOT_READY (guests unaffected)",
    !st.ok &&
      st.code === "DISCOVERY_NOT_READY" &&
      !cp.ok &&
      cp.code === "DISCOVERY_NOT_READY" &&
      guestOk.ok,
    `start=${st.ok ? "ok" : st.code}, complete=${cp.ok ? "ok" : cp.code}, guest=${guestOk.ok}`,
  );
}

// IHU08: Hydration success enables valid interaction and enforces persisted discoveries
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.markCharacterHydrationPending("char_auth_2");
  sim.hydrateCharacterDiscoveries("char_auth_2", [
    {
      interactableId: CHEST.id,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "STARTING_CITY",
      kind: "TREASURE_CHEST",
      count: 1,
      firstClaimedAt: new Date().toISOString(),
    },
  ]);
  const chestAgain = sim.completeInteraction({
    sessionId: "s2",
    characterId: "char_auth_2",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_hyd_chest",
    requiresHydration: true,
    nowMs: 1000,
  });
  const treeStart = sim.startInteraction({
    sessionId: "s2",
    characterId: "char_auth_2",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "req_hyd_tree",
    requiresHydration: true,
    nowMs: 1000,
  });
  record(
    "IHU08",
    "Hydration success marks character ready, enforces DB chest state & permits new interactions",
    sim.isCharacterHydrationReady("char_auth_2") &&
      !chestAgain.ok &&
      chestAgain.code === "CHEST_ALREADY_OPENED" &&
      treeStart.ok,
    `ready=${sim.isCharacterHydrationReady("char_auth_2")}, chest=${chestAgain.ok ? "ok" : chestAgain.code}, tree=${treeStart.ok}`,
  );
}

// IHU09: Hydration failure keeps character unready and blocked
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.markCharacterHydrationPending("char_fail");
  sim.markCharacterHydrationFailed("char_fail");
  const blocked = sim.completeInteraction({
    sessionId: "s3",
    characterId: "char_fail",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_fail_1",
    requiresHydration: true,
    nowMs: 1000,
  });
  record(
    "IHU09",
    "Hydration failure never marks character ready and keeps interactions safely blocked",
    !sim.isCharacterHydrationReady("char_fail") && !blocked.ok && blocked.code === "DISCOVERY_NOT_READY",
    `ready=${sim.isCharacterHydrationReady("char_fail")}, code=${blocked.ok ? "ok" : blocked.code}`,
  );
}

// IHU10: Reconnect immediately after opening chest blocks pre-hydration & post-hydration duplicate claims
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.hydrateCharacterDiscoveries("char_rec", []);
  const firstOpen = sim.completeInteraction({
    sessionId: "s_old",
    characterId: "char_rec",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_open_1",
    requiresHydration: true,
    nowMs: 1000,
  });
  // Reconnect resets ready -> pending until DB hydration finishes
  sim.markCharacterHydrationPending("char_rec");
  const raceStart = sim.startInteraction({
    sessionId: "s_new",
    characterId: "char_rec",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_race_start",
    requiresHydration: true,
    nowMs: 1100,
  });
  const raceComplete = sim.completeInteraction({
    sessionId: "s_new",
    characterId: "char_rec",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_race_complete",
    requiresHydration: true,
    nowMs: 1150,
  });
  // Hydrate from DB row
  sim.hydrateCharacterDiscoveries("char_rec", [
    {
      interactableId: CHEST.id,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "STARTING_CITY",
      kind: "TREASURE_CHEST",
      count: 1,
      firstClaimedAt: new Date(1000).toISOString(),
    },
  ]);
  const postHydrate = sim.completeInteraction({
    sessionId: "s_new",
    characterId: "char_rec",
    playerX: CHEST.x,
    playerZ: CHEST.z,
    playerAlive: true,
    interactableId: CHEST.id,
    requestId: "req_post_hyd",
    requiresHydration: true,
    nowMs: 3000,
  });
  record(
    "IHU10",
    "Reconnect race right after opening chest blocks pre-hydration & post-hydration duplicate claims",
    firstOpen.ok &&
      !raceStart.ok &&
      raceStart.code === "DISCOVERY_NOT_READY" &&
      !raceComplete.ok &&
      raceComplete.code === "DISCOVERY_NOT_READY" &&
      !postHydrate.ok &&
      postHydrate.code === "CHEST_ALREADY_OPENED",
    `raceStart=${raceStart.ok ? "ok" : raceStart.code}, raceComp=${raceComplete.ok ? "ok" : raceComplete.code}, post=${postHydrate.ok ? "ok" : postHydrate.code}`,
  );
}

// IHU11 & IHU12: Inventory capacity planner (full, 1 slot left, partial stack, full stack, multi-item, sufficient)
{
  const makeFullRows = (count, itemId = "equip_apprentice_sword", qty = 1) =>
    Array.from({ length: count }, (_, i) => ({ id: `r${i}`, slotIndex: i, itemId, quantity: qty }));

  // 30/30 completely full -> rejects new item
  const pFull = planMultiItemInventoryPlacement(30, makeFullRows(30), [
    { itemId: "item_aethelgard_timber", quantity: 2 },
  ]);
  // 29/30 (1 slot left) with 2 distinct reward items -> MUST reject cleanly (no partial fit!)
  const pOneSlotTwoItems = planMultiItemInventoryPlacement(30, makeFullRows(29), [
    { itemId: "item_minor_health_potion", quantity: 1 },
    { itemId: "item_aethelgard_timber", quantity: 2 },
  ]);
  // 30/30 full slots BUT existing partial stack of timber (qty 50 < 99) -> MUST succeed via stack merge!
  const rowsWithPartialStack = [
    ...makeFullRows(29),
    { id: "r29", slotIndex: 29, itemId: "item_aethelgard_timber", quantity: 50 },
  ];
  const pPartialStackOk = planMultiItemInventoryPlacement(30, rowsWithPartialStack, [
    { itemId: "item_aethelgard_timber", quantity: 3 },
  ]);
  // 30/30 full slots AND existing stack is FULL (qty 99 === maxStack 99) -> MUST reject!
  const rowsWithFullStack = [
    ...makeFullRows(29),
    { id: "r29", slotIndex: 29, itemId: "item_aethelgard_timber", quantity: 99 },
  ];
  const pFullStackReject = planMultiItemInventoryPlacement(30, rowsWithFullStack, [
    { itemId: "item_aethelgard_timber", quantity: 1 },
  ]);
  // 28/30 (2 slots left) with 2 distinct reward items -> MUST succeed!
  const pTwoSlotsOk = planMultiItemInventoryPlacement(30, makeFullRows(28), [
    { itemId: "item_minor_health_potion", quantity: 2 },
    { itemId: "item_aethelgard_timber", quantity: 3 },
  ]);

  record(
    "IHU11",
    "Inventory planner rejects completely full inventory and full-stack overflow with zero silent discard",
    !pFull.ok && !pFullStackReject.ok && pFull.overflowItemId === "item_aethelgard_timber",
    `full=${pFull.ok}, fullStack=${pFullStackReject.ok}, overflow=${pFull.overflowItemId}x${pFull.overflowQuantity}`,
  );
  record(
    "IHU12",
    "Inventory planner handles 1-slot multi-item rejection, partial-stack merge, and sufficient-slot placement",
    !pOneSlotTwoItems.ok &&
      pPartialStackOk.ok &&
      pPartialStackOk.updates.length === 1 &&
      pPartialStackOk.updates[0].nextQuantity === 53 &&
      pTwoSlotsOk.ok &&
      pTwoSlotsOk.creates.length === 2,
    `1slot2items=${pOneSlotTwoItems.ok}, partialMerge=${pPartialStackOk.ok}(qty=${pPartialStackOk.updates[0]?.nextQuantity}), 2slotsOk=${pTwoSlotsOk.ok}`,
  );
}

// IHU13 & IHU14: Real PostgreSQL 17 atomic rollback on INVENTORY_FULL + duplicate/idempotency prevention
{
  const suffix = crypto.randomBytes(4).toString("hex");
  const user = await prisma.user.create({
    data: {
      email: `t19ihf_${suffix}@iro.test`,
      username: `t19ihf_${suffix}`,
      account: { create: { passwordHash: "test_hash_only" } },
      characters: {
        create: {
          name: `IHF_${suffix.slice(0, 6)}`,
          gold: 0,
          stats: { create: {} },
          progression: { create: { level: 1, exp: 0, attributePoints: 0 } },
          inventory: {
            create: {
              capacity: 30,
              items: {
                create: Array.from({ length: 30 }, (_, idx) => ({
                  slotIndex: idx,
                  itemId: "equip_apprentice_sword",
                  quantity: 1,
                })),
              },
            },
          },
        },
      },
    },
    include: { characters: { include: { inventory: true } } },
  });
  const charId = user.characters[0].id;
  const invId = user.characters[0].inventory.id;
  const sink = new AuthoritativeGameplaySink();
  const queue = new PersistenceQueue();

  try {
    // 1. Attempt chest reward while 30/30 full -> MUST fail with INVENTORY_FULL and rollback EXP, Gold, Items, Discovery
    let fullErrCode = "";
    const ctx1 = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit", `evt_full_${suffix}`);
    try {
      await queue.enqueueAndWait(charId, {
        eventId: ctx1.eventId,
        label: "UNIT_FULL_ROLLBACK",
        execute: () =>
          sink.persistWorldInteractionReward(ctx1, {
            characterId: charId,
            floorId: "floor_01",
            mapId: "floor_01_aethelgard",
            zoneId: "STARTING_CITY",
            interactableId: CHEST.id,
            kind: "TREASURE_CHEST",
            oneTime: true,
            expGained: 40,
            goldGained: 25,
            items: [
              { itemId: "item_minor_health_potion", quantity: 1 },
              { itemId: "item_aethelgard_timber", quantity: 2 },
            ],
          }),
      });
    } catch (e) {
      fullErrCode = e instanceof PermanentPersistenceError ? e.code : String(e);
    }

    const afterRollback = await prisma.character.findUnique({
      where: { id: charId },
      include: { progression: true, worldDiscoveries: true, inventory: { include: { items: true } } },
    });
    const rollbackClean =
      fullErrCode === "INVENTORY_FULL" &&
      afterRollback.gold === 0 &&
      afterRollback.progression.exp === 0 &&
      afterRollback.worldDiscoveries.length === 0 &&
      afterRollback.inventory.items.length === 30;

    // 2. Free 2 slots -> retry chest reward -> MUST commit atomically!
    await prisma.inventoryItem.deleteMany({
      where: { inventoryId: invId, slotIndex: { in: [28, 29] } },
    });
    const ctx2 = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit", `evt_ok_${suffix}`);
    await queue.enqueueAndWait(charId, {
      eventId: ctx2.eventId,
      label: "UNIT_COMMIT_OK",
      execute: () =>
        sink.persistWorldInteractionReward(ctx2, {
          characterId: charId,
          floorId: "floor_01",
          mapId: "floor_01_aethelgard",
          zoneId: "STARTING_CITY",
          interactableId: CHEST.id,
          kind: "TREASURE_CHEST",
          oneTime: true,
          expGained: 40,
          goldGained: 25,
          items: [
            { itemId: "item_minor_health_potion", quantity: 1 },
            { itemId: "item_aethelgard_timber", quantity: 2 },
          ],
        }),
    });

    // 3. Replaying same eventId (idempotent retry) MUST NOT duplicate gold/exp/items!
    await sink.persistWorldInteractionReward(ctx2, {
      characterId: charId,
      floorId: "floor_01",
      mapId: "floor_01_aethelgard",
      zoneId: "STARTING_CITY",
      interactableId: CHEST.id,
      kind: "TREASURE_CHEST",
      oneTime: true,
      expGained: 40,
      goldGained: 25,
      items: [{ itemId: "item_minor_health_potion", quantity: 1 }],
    });

    // 4. Fresh eventId attempting duplicate one-time chest claim MUST throw ALREADY_CLAIMED!
    let dupErrCode = "";
    const ctx3 = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "room_unit", `evt_dup_${suffix}`);
    try {
      await sink.persistWorldInteractionReward(ctx3, {
        characterId: charId,
        floorId: "floor_01",
        mapId: "floor_01_aethelgard",
        zoneId: "STARTING_CITY",
        interactableId: CHEST.id,
        kind: "TREASURE_CHEST",
        oneTime: true,
        expGained: 40,
        goldGained: 25,
        items: [],
      });
    } catch (e) {
      dupErrCode = e instanceof PermanentPersistenceError ? e.code : String(e);
    }

    const afterCommit = await prisma.character.findUnique({
      where: { id: charId },
      include: { progression: true, worldDiscoveries: true, inventory: { include: { items: true } } },
    });

    record(
      "IHU13",
      "PostgreSQL transaction rolls back EXP, Gold, Items & Discovery atomically on INVENTORY_FULL",
      rollbackClean,
      `err=${fullErrCode}, postRollback(gold=${afterRollback.gold}, exp=${afterRollback.progression.exp}, disc=${afterRollback.worldDiscoveries.length})`,
    );
    record(
      "IHU14",
      "PostgreSQL commits full reward once slots free & prevents duplicate event/one-time claims",
      afterCommit.gold === 25 &&
        afterCommit.progression.exp === 40 &&
        afterCommit.worldDiscoveries.length === 1 &&
        afterCommit.inventory.items.length === 30 &&
        dupErrCode === "ALREADY_CLAIMED",
      `gold=${afterCommit.gold}, exp=${afterCommit.progression.exp}, disc=${afterCommit.worldDiscoveries.length}, dupErr=${dupErrCode}`,
    );
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
  }
}

// IHU15: Two players competing for one resource (with switch + rollback recovery)
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  sim.hydrateCharacterDiscoveries("c1", []);
  sim.hydrateCharacterDiscoveries("c2", []);

  // P1 starts A, P2 blocked by BUSY
  const p1A = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "race_p1_A",
    requiresHydration: true,
    nowMs: 1000,
  });
  const p2Busy = sim.startInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "race_p2_busy",
    requiresHydration: true,
    nowMs: 1050,
  });
  // P1 switches to B -> A immediately released -> P2 immediately acquires A & completes!
  const p1B = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_B.x,
    playerZ: NODE_B.z,
    playerAlive: true,
    interactableId: NODE_B.id,
    requestId: "race_p1_B",
    requiresHydration: true,
    nowMs: 1100,
  });
  const p2TakeA = sim.startInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "race_p2_A",
    requiresHydration: true,
    nowMs: 1150,
  });
  const p2Complete = sim.completeInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: NODE_A.x,
    playerZ: NODE_A.z,
    playerAlive: true,
    interactableId: NODE_A.id,
    requestId: "race_p2_A",
    requiresHydration: true,
    nowMs: 2500,
  });
  // Simulate P1 prepare -> rollback (e.g. INVENTORY_FULL) -> node B returns AVAILABLE!
  const p1PrepB = sim.prepareCompleteInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: NODE_B.x,
    playerZ: NODE_B.z,
    playerAlive: true,
    interactableId: NODE_B.id,
    requestId: "race_p1_B",
    requiresHydration: true,
    nowMs: 2800,
  });
  const rb = p1PrepB.ok ? sim.rollbackPreparedInteraction(p1PrepB.prepared) : { changedNodes: [] };
  const snapB = sim.getNodeSnapshot(NODE_B.id);

  record(
    "IHU15",
    "Two players competing on one resource + target switch + DB rollback recovery keep zero locks",
    p1A.ok &&
      !p2Busy.ok &&
      p2Busy.code === "INTERACTABLE_BUSY" &&
      p1B.ok &&
      p2TakeA.ok &&
      p2Complete.ok &&
      p1PrepB.ok &&
      rb.changedNodes.some((n) => n.interactableId === NODE_B.id && n.state === "AVAILABLE") &&
      snapB?.state === "AVAILABLE",
    `p2Busy=${p2Busy.ok ? "ok" : p2Busy.code}, p2TakeA=${p2TakeA.ok}, p2Done=${p2Complete.ok}, rollbackB=${snapB?.state}`,
  );
}

await prisma.$disconnect();

fs.writeFileSync(
  path.join(EVIDENCE_DIR, "unit-results.json"),
  JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2),
);
const failed = results.filter((r) => !r.pass);
console.log(`TASK 019-I-HF UNIT SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
