/**
 * TASK 012 (Quest & Mission System + Quest Reward Event Isolation)
 * & TASK 013 (Dungeon Gameplay & 3-Phase Boss System) Regression Suite.
 *
 * Uses Vite SSR loader to execute the real TypeScript Task 012 modules cleanly in Node,
 * plus the compiled @infinite-realm/realtime authoritative GameSimulation & DungeonSimulation.
 */
import path from "node:path";
import { createServer } from "vite";

const ROOT = process.cwd();
const WEB_ROOT = path.join(ROOT, "apps", "web");

const results = [];
function record(id, title, pass, detail) {
  results.push({ id, title, pass: Boolean(pass), detail });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${title} — ${detail}`);
}

const vite = await createServer({
  root: WEB_ROOT,
  appType: "custom",
  logLevel: "silent",
  server: { middlewareMode: true },
});

try {
  // ── TASK 012 REGRESSION ─────────────────────────────────────────────────────────────────────
  const { ProgressionManager } = await vite.ssrLoadModule("/src/game/progression/ProgressionManager.ts");
  const { InventoryManager } = await vite.ssrLoadModule("/src/game/inventory/InventoryManager.ts");
  const { EquipmentManager } = await vite.ssrLoadModule("/src/game/equipment/EquipmentManager.ts");
  const { QuestEventBus } = await vite.ssrLoadModule("/src/game/quest/QuestEventBus.ts");
  const { QuestManager } = await vite.ssrLoadModule("/src/game/quest/QuestManager.ts");

  const eventBus = new QuestEventBus();
  const progression = new ProgressionManager();
  const inventory = new InventoryManager({
    onItemAdded: (itemId, quantityAdded) => {
      eventBus.emit({ type: "ITEM_COLLECTED", itemId, quantityAdded });
    },
  });
  const equipment = new EquipmentManager(inventory, progression);
  const quests = new QuestManager(progression, inventory, { eventBus, equipment });

  // Q1: Welcome to Aethelgard (NPC_INTERACT -> aeliana -> +50 EXP, +20 Gold, claim once)
  const q1Acc = quests.acceptQuest("quest_welcome_aethelgard");
  eventBus.emit({ type: "NPC_INTERACT", npcId: "npc_aethelgard_guide_001" });
  const q1BeforeClaim = quests.getQuestSnapshot("quest_welcome_aethelgard");
  const q1Claim1 = quests.claimReward("quest_welcome_aethelgard");
  const q1Claim2 = quests.claimReward("quest_welcome_aethelgard");
  record(
    "Q12-01",
    "Quest 1 (Welcome to Aethelgard) completes on NPC talk & prevents double-claim",
    q1Acc.ok &&
      q1BeforeClaim?.status === "COMPLETED" &&
      q1Claim1.ok &&
      !q1Claim2.ok &&
      inventory.getGold() === 20,
    `status=${q1BeforeClaim?.status}, claim1=${q1Claim1.ok}, claim2=${q1Claim2.ok}, gold=${inventory.getGold()}`,
  );

  // Q2: First Hunt (KILL_ENEMY -> forest_wolf x3, deduplicates same deathCycleId)
  const q2Acc = quests.acceptQuest("quest_first_hunt");
  eventBus.emit({ type: "ENEMY_KILLED", enemyInstanceId: "w1", enemyPreset: "forest_wolf", enemyName: "Forest Wolf", deathCycleId: 1 });
  // Duplicate event for same deathCycleId must be ignored
  eventBus.emit({ type: "ENEMY_KILLED", enemyInstanceId: "w1", enemyPreset: "forest_wolf", enemyName: "Forest Wolf", deathCycleId: 1 });
  const midQ2 = quests.getQuestSnapshot("quest_first_hunt")?.objectives[0]?.currentCount;
  eventBus.emit({ type: "ENEMY_KILLED", enemyInstanceId: "w2", enemyPreset: "forest_wolf", enemyName: "Forest Wolf", deathCycleId: 1 });
  eventBus.emit({ type: "ENEMY_KILLED", enemyInstanceId: "w3", enemyPreset: "forest_wolf", enemyName: "Forest Wolf", deathCycleId: 1 });
  const q2Snap = quests.getQuestSnapshot("quest_first_hunt");
  const q2Claim = quests.claimReward("quest_first_hunt");
  record(
    "Q12-02",
    "Quest 2 (First Hunt) deduplicates death cycles & grants +100 EXP +40 Gold",
    q2Acc.ok &&
      midQ2 === 1 &&
      q2Snap?.status === "COMPLETED" &&
      q2Claim.ok &&
      inventory.getGold() === 60,
    `midAfterDup=${midQ2}, status=${q2Snap?.status}, gold=${inventory.getGold()}`,
  );

  // Q3: Wolf Hunter (COLLECT_ITEM wolf_fang x3) + Task 012-A Quest Reward Event Isolation
  const q3Acc = quests.acceptQuest("quest_wolf_hunter");
  // Simulate Quest/System reward addItem with emitCollectEvent = false -> MUST NOT progress Q3!
  const sysAdd = inventory.addItem("item_wolf_fang", 1, true, false);
  const q3AfterIsolatedAdd = quests.getQuestSnapshot("quest_wolf_hunter")?.objectives[0]?.currentCount;
  // Simulate real player loot pickup (emitCollectEvent = true) -> MUST progress Q3!
  inventory.addItem("item_wolf_fang", 1, false, true);
  inventory.addItem("item_wolf_fang", 2, false, true);
  const q3Snap = quests.getQuestSnapshot("quest_wolf_hunter");
  const q3Claim = quests.claimReward("quest_wolf_hunter");
  record(
    "Q12-03",
    "Task 012-A Quest Reward Event Isolation & Quest 3 (Wolf Hunter) progression",
    q3Acc.ok &&
      sysAdd.fullyAdded &&
      q3AfterIsolatedAdd === 0 &&
      q3Snap?.status === "COMPLETED" &&
      q3Claim.ok &&
      inventory.getGold() === 120,
    `isolatedProgress=${q3AfterIsolatedAdd}, status=${q3Snap?.status}, gold=${inventory.getGold()}`,
  );

  // Q4: A New Beginning unlocks ONLY after Q1+Q2+Q3 claimed & grants EXP+Gold+Reward Gear without ITEM_COLLECTED leak
  const q4StatusBefore = quests.getQuestStatus("quest_new_beginning");
  const q4Acc = quests.acceptQuest("quest_new_beginning");
  eventBus.emit({ type: "NPC_INTERACT", npcId: "npc_aethelgard_guide_001" });
  const q4Claim = quests.claimReward("quest_new_beginning");
  const q4Claim2 = quests.claimReward("quest_new_beginning");
  record(
    "Q12-04",
    "Quest 4 (A New Beginning) prerequisite unlock, atomic reward gear, and no double-claim",
    q4StatusBefore === "AVAILABLE" &&
      q4Acc.ok &&
      q4Claim.ok &&
      !q4Claim2.ok &&
      inventory.getGold() === 220 &&
      inventory.countItem("equip_wolf_fang_necklace") === 1 &&
      progression.getSnapshot().level >= 2,
    `before=${q4StatusBefore}, claim1=${q4Claim.ok}, claim2=${q4Claim2.ok}, gold=${inventory.getGold()}, necklace=${inventory.countItem("equip_wolf_fang_necklace")}, level=${progression.getSnapshot().level}`,
  );

  // ── TASK 013 AUTHORITATIVE DUNGEON & BOSS 3-PHASE REGRESSION ────────────────────────────────
  const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");
  const { GameSimulation } = await import("../apps/realtime/dist/simulation/GameSimulation.js");

  const simBus = new GameplayEventBus();
  const sim = new GameSimulation(simBus);
  const events = [];
  simBus.subscribe((ev) => events.push(ev));

  const hero = sim.addAuthenticatedPlayer("sess_dng_reg", {
    id: "char_dng_reg",
    userId: "user_dng_reg",
    name: "DungeonRegHero",
    className: "Swordsman",
    mapId: "floor_01_aethelgard",
    zoneId: "DUNGEON_GATE",
    position: { x: 0, y: 0, z: 112, rotationY: 0 },
    baseStats: { str: 25, vit: 80, agi: 60, dex: 20, currentHp: 900, currentMp: 200 },
    progression: { level: 10, exp: 0, expToNextLevel: 1000, attributePoints: 0 },
    equipment: [],
    inventory: [],
    quests: [],
    dungeonCompletions: [],
    gold: 0,
  });

  const enterRes = sim.handleDungeonEnter(hero.sessionId, "dungeon_aethelgard_ancient_ruins");
  const dngId = enterRes.ok ? enterRes.instance.instanceId : "";
  const w1Mobs = Array.from(sim.enemies.values()).filter((e) => e.dungeonInstanceId === dngId);

  let atkSeq = 0;
  const fightUntil = (m, stopCond) => {
    for (let guard = 0; guard < 600 && !stopCond(); guard++) {
      hero.x = m.x;
      hero.z = m.z - 1.2;
      hero.vx = 0;
      hero.vz = 0;
      hero.hp = hero.finalStats.maxHp;
      hero.attackCooldownRemaining = 0;
      const yaw = Math.atan2(m.x - hero.x, m.z - hero.z);
      const r = sim.handleAttackIntent(hero.sessionId, {
        seq: ++atkSeq,
        timestamp: Date.now(),
        facingYaw: yaw,
        targetEnemyId: m.id,
      });
      if (!r.ok && guard === 0) {
        console.log(`[DEBUG] attack failed on ${m.id} (wave=${m.waveNumber}): ${r.code} ${r.message}`);
      }
      sim.step(0.05);
    }
  };
  const killWave = (mobs) => {
    for (const m of mobs) {
      fightUntil(m, () => m.aiState === "DEAD" || m.hp <= 0);
    }
  };
  killWave(w1Mobs);
  const w2Mobs = Array.from(sim.enemies.values()).filter(
    (e) => e.dungeonInstanceId === dngId && e.waveNumber === 2 && e.aiState !== "DEAD",
  );
  killWave(w2Mobs);
  const w3Mobs = Array.from(sim.enemies.values()).filter(
    (e) => e.dungeonInstanceId === dngId && e.waveNumber === 3 && e.aiState !== "DEAD",
  );
  const hasEliteW3 = w3Mobs.some((e) => e.spec.preset === "ancient_guardian_elite");
  killWave(w3Mobs);

  const boss = Array.from(sim.enemies.values()).find((e) => e.dungeonInstanceId === dngId && e.spec.isBoss);
  if (!boss) {
    throw new Error(`Boss missing! w1=${w1Mobs.length}, w2=${w2Mobs.length}, w3=${w3Mobs.length}, alive=${Array.from(sim.enemies.values()).filter(e=>e.dungeonInstanceId===dngId&&e.aiState!=="DEAD").map(e=>`${e.id}:${e.hp}`)}`);
  }
  const p1Phase = boss?.bossPhase;

  // Drop Boss <= 70% (420 HP) -> Phase 2 + Ruin Shockwave telegraph
  fightUntil(boss, () => boss.bossPhase >= 2);
  for (let i = 0; i < 65; i++) sim.step(0.05);
  const p2Phase = boss.bossPhase;
  const p2Tele = events.find((e) => e.type === "BOSS_TELEGRAPH" && e.payload?.skillId === "skill_ruin_shockwave")?.payload;

  // Drop Boss <= 30% (180 HP) -> Phase 3 + Ancient Energy Eruption telegraph
  fightUntil(boss, () => boss.bossPhase >= 3);
  for (let i = 0; i < 85; i++) sim.step(0.05);
  const p3Phase = boss.bossPhase;
  const p3Tele = events.find(
    (e) => e.type === "BOSS_TELEGRAPH" && e.payload?.skillId === "skill_ancient_energy_eruption",
  )?.payload;

  // Kill Boss -> DEAD, AI stopped, Dungeon Completed, Clean Exit
  fightUntil(boss, () => boss.aiState === "DEAD" || boss.hp <= 0);
  sim.step(0.05);
  const dngCompleted = events.some((e) => e.type === "DUNGEON_COMPLETED");
  const aiStoppedAtDead = boss.aiState === "DEAD" && boss.hp === 0;
  const exitRes = sim.handleDungeonExit(hero.sessionId);
  const remainingDngEnemies = Array.from(sim.enemies.values()).filter((e) => e.dungeonInstanceId === dngId);

  record(
    "D13-01",
    "Dungeon Waves 1-3 (incl. Elite Skeleton) unlock gates & spawn Boss Ancient Ruin Guardian (600 HP)",
    enterRes.ok && w1Mobs.length === 3 && w2Mobs.length === 3 && w3Mobs.length === 3 && hasEliteW3 && Boolean(boss) && boss.maxHp === 600,
    `w1=${w1Mobs.length}, hasEliteW3=${hasEliteW3}, bossMaxHp=${boss?.maxHp}`,
  );
  record(
    "D13-02",
    "Boss 3-Phase progression (P1->P2 Ruin Shockwave->P3 Ancient Energy Eruption->DEAD->Exit cleanup)",
    p1Phase === 1 &&
      p2Phase === 2 &&
      Boolean(p2Tele) &&
      p3Phase === 3 &&
      Boolean(p3Tele) &&
      aiStoppedAtDead &&
      dngCompleted &&
      exitRes.exited &&
      exitRes.instanceClosed &&
      remainingDngEnemies.length === 0,
    `phases=${p1Phase}->${p2Phase}->${p3Phase}, p2Tele=${p2Tele?.skillName}, p3Tele=${p3Tele?.skillName}(zones=${p3Tele?.zones?.length}), completed=${dngCompleted}, exitClosed=${exitRes.instanceClosed}, leftover=${remainingDngEnemies.length}`,
  );

  const passed = results.filter((r) => r.pass).length;
  console.log(`\n=== TASK 012 & 013 REGRESSION SUMMARY: ${passed}/${results.length} PASSED ===`);
  if (passed !== results.length) process.exitCode = 1;
} finally {
  await vite.close();
}
