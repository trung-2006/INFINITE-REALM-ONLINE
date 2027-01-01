/**
 * TASK 019-I — Unit Verification Suite (WI01-WI10):
 * Detection, Distance, Cooldown, Replay, Resource Depletion/Respawn,
 * Exploration Tracking, Chest Duplicate Prevention, 2-Player Contention,
 * Server Authority Forgery Rejection & Zero Circular Imports.
 */
import fs from "node:fs";
import path from "node:path";
import { FLOOR_01_WORLD_INTERACTABLES } from "../packages/shared/src/world/worldInteractables.ts";
import { WorldInteractionSimulation } from "../apps/realtime/src/simulation/WorldInteractionSimulation.ts";
import { InputValidator } from "../apps/realtime/src/validation/InputValidator.ts";
import { findBestWorldInteractable } from "../apps/web/src/game/interaction/WorldInteractionDetector.ts";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019i");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

// WI01: Detection, priority & LOS
{
  const tablet = FLOOR_01_WORLD_INTERACTABLES.find((d) => d.id === "int_f1_city_tablet_01");
  const chest = FLOOR_01_WORLD_INTERACTABLES.find((d) => d.id === "int_f1_city_chest_common_01");
  const cands = [
    {
      definition: tablet,
      getState: () => "AVAILABLE",
      isDisposed: () => false,
      getDistanceXZ: (x, z) => Math.hypot(x - tablet.x, z - tablet.z),
      getRespawnRemainingSeconds: () => 0,
    },
    {
      definition: { ...chest, x: tablet.x + 0.5, z: tablet.z },
      getState: () => "UNLOCKED",
      isDisposed: () => false,
      getDistanceXZ: (x, z) => Math.hypot(x - (tablet.x + 0.5), z - tablet.z),
      getRespawnRemainingSeconds: () => 0,
    },
  ];
  const m1 = findBestWorldInteractable(tablet.x, tablet.z, cands, false);
  const mLosBlocked = findBestWorldInteractable(tablet.x, tablet.z, cands, false, () => false);
  const mFar = findBestWorldInteractable(999, 999, cands, false);
  record(
    "WI01",
    "Interaction detector selects higher-priority actionable target, respects distance & LOS",
    m1?.info.id === chest.id && mLosBlocked === null && mFar === null,
    `picked=${m1?.info.id}(prio=${m1?.info.priority}), losBlocked=${mLosBlocked}, far=${mFar}`,
  );
}

// WI02: Server distance validation
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  const far = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 0,
    playerZ: 0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_far_1",
    nowMs: 1000,
  });
  const near = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 9.5,
    playerZ: 42.0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_near_1",
    nowMs: 1000,
  });
  record(
    "WI02",
    "Server rejects out-of-range interaction and accepts valid proximity",
    !far.ok && far.code === "INTERACT_OUT_OF_RANGE" && near.ok,
    `far=${far.ok ? "ok" : far.code}, near=${near.ok}`,
  );
}

// WI03: Cooldown & replay requestId prevention
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  const c1 = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 6.5,
    playerZ: -14.5,
    playerAlive: true,
    interactableId: "int_f1_city_tablet_01",
    requestId: "req_replay_01",
    nowMs: 5000,
  });
  const replay = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: -6.5,
    playerZ: -14.5,
    playerAlive: true,
    interactableId: "int_f1_city_landmark_01",
    requestId: "req_replay_01",
    nowMs: 9000,
  });
  const cd = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: -6.5,
    playerZ: -14.5,
    playerAlive: true,
    interactableId: "int_f1_city_landmark_01",
    requestId: "req_cd_02",
    nowMs: 5200,
  });
  record(
    "WI03",
    "Server enforces interaction cooldown & blocks replayed requestId",
    c1.ok && !replay.ok && replay.code === "DUPLICATE_REQUEST" && !cd.ok && cd.code === "INTERACT_COOLDOWN",
    `first=${c1.ok}, replay=${replay.ok ? "ok" : replay.code}, cooldown=${cd.ok ? "ok" : cd.code}`,
  );
}

// WI04 & WI05: Resource gathering duration, depletion, server reward & respawn
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  const st = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 9.5,
    playerZ: 42.0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_tree_1",
    nowMs: 10_000,
  });
  const early = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 9.5,
    playerZ: 42.0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_tree_1",
    nowMs: 10_300,
  });
  const done = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 9.5,
    playerZ: 42.0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_tree_1",
    nowMs: 11_300,
  });
  const whileDepleted = sim.startInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: 9.5,
    playerZ: 42.0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_tree_2",
    nowMs: 12_000,
  });
  const respawned = sim.tick(35_000);
  const afterRespawn = sim.startInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: 9.5,
    playerZ: 42.0,
    playerAlive: true,
    interactableId: "int_f1_outskirts_tree_01",
    requestId: "req_tree_3",
    nowMs: 35_100,
  });
  record(
    "WI04",
    "Resource gathering validates duration, depletes node & rolls server material reward",
    st.ok &&
      !early.ok &&
      early.code === "GATHER_TOO_EARLY" &&
      done.ok &&
      done.result.state === "DEPLETED" &&
      done.result.items.some((i) => i.itemId === "item_aethelgard_timber"),
    `early=${early.ok ? "ok" : early.code}, items=${done.ok ? JSON.stringify(done.result.items) : "none"}`,
  );
  record(
    "WI05",
    "Depleted resource rejects gathering until respawn tick restores AVAILABLE",
    !whileDepleted.ok &&
      whileDepleted.code === "INTERACTABLE_DEPLETED" &&
      respawned.some((n) => n.interactableId === "int_f1_outskirts_tree_01" && n.state === "AVAILABLE") &&
      afterRespawn.ok,
    `depleted=${whileDepleted.ok ? "ok" : whileDepleted.code}, respawned=${respawned.length}, after=${afterRespawn.ok}`,
  );
}

// WI06: Exploration discovery tracking & duplicate prevention
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  const first = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: -9.0,
    playerZ: 110.0,
    playerAlive: true,
    interactableId: "int_f1_ruins_tablet_01",
    requestId: "req_exp_1",
    nowMs: 1000,
  });
  const dup = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: -9.0,
    playerZ: 110.0,
    playerAlive: true,
    interactableId: "int_f1_ruins_tablet_01",
    requestId: "req_exp_2",
    nowMs: 5000,
  });
  const prog = sim.getDiscoveryProgress("c1");
  record(
    "WI06",
    "Exploration point grants lore + discovery progress once and blocks duplicate claims",
    first.ok &&
      Boolean(first.result.loreTitle) &&
      !dup.ok &&
      dup.code === "ALREADY_DISCOVERED" &&
      prog.discoveredIds.includes("int_f1_ruins_tablet_01") &&
      prog.totalInteractables === 16,
    `discovered=${prog.discoveredCount}/${prog.totalInteractables} (${prog.completionPercent}%), dup=${dup.ok ? "ok" : dup.code}`,
  );
}

// WI07: Treasure chest open & duplicate reward prevention
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  const open1 = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: -8.0,
    playerZ: 117.0,
    playerAlive: true,
    interactableId: "int_f1_ruins_chest_hidden_01",
    requestId: "req_chest_1",
    nowMs: 1000,
  });
  const open2 = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: -8.0,
    playerZ: 117.0,
    playerAlive: true,
    interactableId: "int_f1_ruins_chest_hidden_01",
    requestId: "req_chest_2",
    nowMs: 5000,
  });
  record(
    "WI07",
    "Treasure chest rolls server loot table once and blocks duplicate opening",
    open1.ok &&
      open1.result.state === "OPENED" &&
      open1.result.goldGained === 90 &&
      open1.result.items.length >= 2 &&
      !open2.ok &&
      open2.code === "CHEST_ALREADY_OPENED",
    `gold=${open1.ok ? open1.result.goldGained : 0}, items=${open1.ok ? open1.result.items.length : 0}, dup=${open2.ok ? "ok" : open2.code}`,
  );
}

// WI08: Two players competing on the same resource node simultaneously
{
  const sim = new WorldInteractionSimulation("floor_01_aethelgard", "floor_01", () => 0.1);
  const p1Start = sim.startInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 8.5,
    playerZ: 78.0,
    playerAlive: true,
    interactableId: "int_f1_forest_herb_01",
    requestId: "req_race_1",
    nowMs: 20_000,
  });
  const p2Start = sim.startInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: 8.5,
    playerZ: 78.0,
    playerAlive: true,
    interactableId: "int_f1_forest_herb_01",
    requestId: "req_race_2",
    nowMs: 20_050,
  });
  const p1Done = sim.completeInteraction({
    sessionId: "s1",
    characterId: "c1",
    playerX: 8.5,
    playerZ: 78.0,
    playerAlive: true,
    interactableId: "int_f1_forest_herb_01",
    requestId: "req_race_1",
    nowMs: 21_100,
  });
  const p2After = sim.startInteraction({
    sessionId: "s2",
    characterId: "c2",
    playerX: 8.5,
    playerZ: 78.0,
    playerAlive: true,
    interactableId: "int_f1_forest_herb_01",
    requestId: "req_race_3",
    nowMs: 21_200,
  });
  record(
    "WI08",
    "Two players contesting the same resource node yield strictly 1 reward (0 duplication)",
    p1Start.ok &&
      !p2Start.ok &&
      p2Start.code === "INTERACTABLE_BUSY" &&
      p1Done.ok &&
      !p2After.ok &&
      p2After.code === "INTERACTABLE_DEPLETED",
    `p1=${p1Done.ok}, p2During=${p2Start.ok ? "ok" : p2Start.code}, p2After=${p2After.ok ? "ok" : p2After.code}`,
  );
}

// WI09: Strict InputValidator rejects forged client reward/coordinate fields
{
  const validator = new InputValidator();
  const forgedGold = validator.validateWorldInteractComplete({
    interactableId: "int_f1_city_chest_common_01",
    requestId: "req_forge_1",
    gold: 99999,
  });
  const forgedItem = validator.validateWorldInteractComplete({
    interactableId: "int_f1_city_chest_common_01",
    requestId: "req_forge_2",
    itemId: "equip_apprentice_sword",
  });
  const valid = validator.validateWorldInteractComplete({
    interactableId: "int_f1_city_chest_common_01",
    requestId: "req_valid_1",
  });
  record(
    "WI09",
    "InputValidator strictly rejects forged reward/item fields from client",
    !forgedGold.ok &&
      forgedGold.code === "FORBIDDEN_CLIENT_FIELD" &&
      !forgedItem.ok &&
      forgedItem.code === "FORBIDDEN_CLIENT_FIELD" &&
      valid.ok,
    `forgedGold=${forgedGold.ok ? "ok" : forgedGold.code}, forgedItem=${forgedItem.ok ? "ok" : forgedItem.code}, valid=${valid.ok}`,
  );
}

// WI10: Zero circular imports across client interaction subsystem
{
  const dir = path.join(ROOT, "apps", "web", "src", "game", "interaction");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "index.ts");
  const adj = new Map();
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), "utf-8");
    const deps = [];
    for (const m of src.matchAll(/from\s+["']\.\/([^"']+)["']/g)) {
      deps.push(`${m[1].replace(/\.ts$/, "")}.ts`);
    }
    adj.set(f, deps);
  }
  const visited = new Set();
  const stack = new Set();
  let hasCycle = false;
  const dfs = (u) => {
    visited.add(u);
    stack.add(u);
    for (const v of adj.get(u) ?? []) {
      if (!visited.has(v)) dfs(v);
      else if (stack.has(v)) hasCycle = true;
    }
    stack.delete(u);
  };
  for (const f of files) if (!visited.has(f)) dfs(f);
  record(
    "WI10",
    "Zero circular imports across client World Interaction modules",
    !hasCycle && files.length === 6,
    `modules=${files.length}, hasCycle=${hasCycle}`,
  );
}

fs.writeFileSync(
  path.join(EVIDENCE_DIR, "unit-results.json"),
  JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2),
);
const failed = results.filter((r) => !r.pass);
console.log(`TASK 019-I UNIT SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
