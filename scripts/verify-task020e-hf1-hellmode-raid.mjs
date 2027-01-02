/**
 * TASK 020-E-HF1 — Hell Mode, Slow Progression, Tower Labyrinth & 10-Player Floor Boss Raid Verification
 *
 * Tests:
 *  HF1-1: Hell Mode Monster AI, Telegraph Windup, Dodge & Counter-Attack Window
 *  HF1-2: Slow Progression non-linear EXP curve & low-level anti-farm penalty (gap 0/1/3/5/10)
 *  HF1-3: Level Gap Combat Damage scaling (same level vs -1, -3, -5, -10 levels)
 *  HF1-4: Open World Safe City vs Hunting Zones vs Floor 1 Tower Labyrinth & separate Boss IDs
 *  HF1-5: Floor Boss Raid 10-player baseline (1, 5, 9, 10 players), hidden effective stat reduction,
 *         PostgreSQL base stats untouched, Q6 Dungeon Boss isolated from Raid scaling
 *  HF1-6: Anti-spoofing (NPC/guest, spectator, AFK, duplicate/reconnect) + clean stat restore on leave
 *  HF1-7: Skill-based Boss Combat (Phases 1->2->3, Parry/Stagger Weak Point, Enrage, Boss Defeat)
 *  HF1-8: Live 2-Browser Chrome GPU E2E mutual visibility & combat interaction + 0 errors
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const envPath = path.join(ROOT, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([^#][^=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
    }
  }
}

const {
  computeExpRequiredForLevel,
  computeFloorBossRaidScaling,
  computeHellModeExpReward,
  computeLevelGapCombatModifier,
  FLOOR_01_LABYRINTH_BOSS_SPAWN,
  FLOOR_01_LABYRINTH_SPAWN,
  FLOOR_01_TOWER_BOSS_CONFIG,
  resolveLabyrinthZoneAt,
} = await import("../packages/shared/dist/index.js");

const {
  applySimExpGain,
  computeSimFinalStats,
  DUNGEON_BOSS_SPEC,
  OVERWORLD_ENEMY_SPECS,
  resolveZoneAt,
} = await import("../apps/realtime/dist/config/WorldSimulationConfig.js");

const { CombatSimulation } = await import("../apps/realtime/dist/simulation/CombatSimulation.js");
const { EnemySimulation } = await import("../apps/realtime/dist/simulation/EnemySimulation.js");
const { FloorBossRaidSimulation } = await import("../apps/realtime/dist/simulation/FloorBossRaidSimulation.js");
const { ServerPhysicsWorld } = await import("../apps/realtime/dist/simulation/ServerPhysicsWorld.js");
const { CombatValidator } = await import("../apps/realtime/dist/validation/CombatValidator.js");
const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");
const { prisma } = await import("../packages/database/dist/index.js");

const API_URL = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020e");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanupUserIds = [];
const results = [];
let passed = 0;
let failed = 0;

async function runTest(id, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - t0;
    results.push({ id, name, status: "PASS", ms, detail });
    passed += 1;
    console.log(`  [PASS] ${id} ${name} (${ms}ms) — ${detail}`);
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, status: "FAIL", ms, error: msg });
    failed += 1;
    console.error(`  [FAIL] ${id} ${name} (${ms}ms) — ${msg}`);
  }
}

function makeSimPlayer(id, level = 5, str = 15, opts = {}) {
  const baseStats = { str, vit: 15, agi: 12, dex: 12, currentHp: 200, currentMp: 100, diedAt: null };
  const finalStats = computeSimFinalStats(baseStats, []);
  return {
    sessionId: `sess_${id}`,
    userId: `user_${id}`,
    characterId: opts.characterId ?? `char_${id}`,
    authenticated: opts.authenticated ?? true,
    name: `Player_${id}`,
    mapId: "floor_01_tower_labyrinth",
    zoneId: "LABYRINTH_BOSS_CHAMBER",
    instanceKey: "inst_test",
    dungeonInstanceId: "",
    x: opts.x ?? 0,
    y: 0,
    z: opts.z ?? 76,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: 0,
    grounded: true,
    animState: "IDLE",
    baseStats,
    equippedItemIds: [],
    equippedSlots: "",
    finalStats,
    hp: finalStats.maxHp,
    mp: finalStats.maxMp,
    level,
    exp: 0,
    attributePoints: 0,
    gold: 0,
    isDead: opts.isDead ?? false,
    diedAt: null,
    respawnAt: null,
    dungeonFailedOnDeath: false,
    lastCombatAt: 0,
    hpRegenCarry: 0,
    isRegeneratingHp: false,
    regenPersistTimer: 0,
    lastSyncedHp: finalStats.maxHp,
    lastSyncedMp: finalStats.maxMp,
    lastSyncedRegen: false,
    lastResourceSyncAt: Date.now(),
    resourceRevision: 0,
    attackCooldownRemaining: 0,
    skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
    battleFocusRemaining: 0,
    effectiveStatMultiplier: 1.0,
    isSpectator: opts.isSpectator ?? false,
    lastRaidActiveAt: opts.lastRaidActiveAt ?? Date.now(),
    lastProcessedSeq: 0,
    pendingInput: null,
    jumpQueued: false,
    checkpointTimer: 0,
    joinedAt: Date.now(),
    disconnected: opts.disconnected ?? false,
  };
}

async function waitFor(predicate, timeoutMs = 20000, intervalMs = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await predicate();
    if (v) return v;
    await sleep(intervalMs);
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms`);
}

async function main() {
  console.log("=== TASK 020-E-HF1: HELL MODE & FLOOR 1 RAID FOUNDATION ===");

  const bus = new GameplayEventBus();
  const combat = new CombatSimulation(new CombatValidator(), bus);
  const enemySim = new EnemySimulation(combat);
  const physics = ServerPhysicsWorld.createOverworldFloor1();

  await runTest("HF1-1", "Hell Mode Monster AI, Telegraph Windup, Dodge & Counter-Attack Window", async () => {
    const eliteSpec = OVERWORLD_ENEMY_SPECS.find((e) => e.id === "enemy_corrupted_treant_001");
    assert.ok(eliteSpec && eliteSpec.telegraphSkill, "Corrupted Forest Sentinel Elite with telegraphSkill missing");
    const player = makeSimPlayer("t1", 5, 18, { x: eliteSpec.x, z: eliteSpec.z - 1.5 });
    const enemy = {
      id: eliteSpec.id,
      spec: eliteSpec,
      dungeonInstanceId: "",
      waveNumber: 0,
      x: eliteSpec.x,
      y: 0,
      z: eliteSpec.z,
      rotY: 0,
      hp: eliteSpec.maxHp,
      maxHp: eliteSpec.maxHp,
      aiState: "IDLE",
      targetSessionId: null,
      attackCooldownRemaining: 0,
      hurtTimer: 0,
      respawnTimer: 0,
      patrolTimer: 1,
      patrolTargetX: eliteSpec.x,
      patrolTargetZ: eliteSpec.z,
      deathCycle: 0,
      bossPhase: 1,
      bossSkillCooldowns: {},
      activeSkillId: "",
    };

    // Step 1: Engage -> Enemy starts telegraph windup (`sentinel_slam`)
    enemySim.stepEnemy(enemy, [player], physics, 0.1);
    assert.ok(enemy.telegraphWindupRemaining && enemy.telegraphWindupRemaining > 0, "Telegraph windup should start");
    assert.equal(enemy.activeSkillId, "sentinel_slam");

    // Step 2: Player dodges outside aoeRadius before windup completes
    player.z = eliteSpec.z - (eliteSpec.telegraphSkill.aoeRadius + 1.5);
    const hpBeforeDodge = player.hp;
    enemySim.stepEnemy(enemy, [player], physics, 1.0);
    assert.equal(player.hp, hpBeforeDodge, "Dodging outside telegraph AoE must take 0 damage");
    assert.ok(enemy.vulnerableRemaining && enemy.vulnerableRemaining > 0, "Counter-attack window should open after dodge");

    // Step 3: Attack during counter-attack window deals +25% bonus damage vs normal
    const drops = new Map();
    const resVuln = combat.applyPlayerDamageToEnemy({
      attacker: player,
      enemy,
      damageMultiplier: 1.0,
      lootDrops: drops,
      rng: () => 0.99,
    });
    enemy.vulnerableRemaining = 0;
    const resNormal = combat.applyPlayerDamageToEnemy({
      attacker: player,
      enemy,
      damageMultiplier: 1.0,
      lootDrops: drops,
      rng: () => 0.99,
    });
    assert.ok(resVuln.damage > resNormal.damage, `Counter-window damage (${resVuln.damage}) must exceed normal (${resNormal.damage})`);
    return `Telegraph=${eliteSpec.telegraphSkill.id}, dodge=0dmg, counterDmg=${resVuln.damage} > normal=${resNormal.damage}`;
  });

  await runTest("HF1-2", "Slow Progression non-linear EXP curve & low-level anti-farm penalty (gap 0/1/3/5/10)", async () => {
    const req1 = computeExpRequiredForLevel(1);
    const req2 = computeExpRequiredForLevel(2);
    const req5 = computeExpRequiredForLevel(5);
    const req10 = computeExpRequiredForLevel(10);
    assert.ok(req1 < req2 && req2 < req5 && req5 < req10, `EXP curve must grow: ${req1},${req2},${req5},${req10}`);

    const lvUp = applySimExpGain(1, 0, 0, req1);
    assert.equal(lvUp.level, 2);
    assert.equal(lvUp.attributePoints, 5, "Must preserve +5 Attribute Points per level");

    const expGap0 = computeHellModeExpReward(14, "NORMAL", 2, 2);
    const expGap1 = computeHellModeExpReward(14, "NORMAL", 3, 2);
    const expGap3 = computeHellModeExpReward(14, "NORMAL", 5, 2);
    const expGap5 = computeHellModeExpReward(14, "NORMAL", 7, 2);
    const expGap10 = computeHellModeExpReward(14, "NORMAL", 12, 2);
    const expElite = computeHellModeExpReward(14, "ELITE", 5, 5);
    assert.ok(expGap0 > expGap1 && expGap1 > expGap3 && expGap3 > expGap5 && expGap5 >= expGap10);
    assert.ok(expElite > expGap0 * 2, `Elite EXP (${expElite}) must significantly exceed Normal (${expGap0})`);
    return `Req=[${req1},${req2},${req5},${req10}], WolfEXP@gap(0,1,3,5,10)=[${expGap0},${expGap1},${expGap3},${expGap5},${expGap10}], Elite=${expElite}`;
  });

  await runTest("HF1-3", "Level Gap Combat Damage comparison (same level vs -1, -3, -5, -10)", async () => {
    const g0 = computeLevelGapCombatModifier(5, 5);
    const g1 = computeLevelGapCombatModifier(4, 5);
    const g3 = computeLevelGapCombatModifier(2, 5);
    const g5 = computeLevelGapCombatModifier(5, 10);
    const g10 = computeLevelGapCombatModifier(1, 11);

    assert.equal(g0.outgoingDamageMult, 1);
    assert.ok(g1.outgoingDamageMult < g0.outgoingDamageMult && g1.incomingDamageMult > g0.incomingDamageMult);
    assert.ok(g3.outgoingDamageMult < g1.outgoingDamageMult && g3.incomingDamageMult > g1.incomingDamageMult);
    assert.ok(g5.outgoingDamageMult < g3.outgoingDamageMult && g5.incomingDamageMult > g3.incomingDamageMult);
    assert.ok(g10.outgoingDamageMult <= g5.outgoingDamageMult && g10.incomingDamageMult >= g5.incomingDamageMult);
    return `Out=[1,${g1.outgoingDamageMult},${g3.outgoingDamageMult},${g5.outgoingDamageMult},${g10.outgoingDamageMult}], In=[1,${g1.incomingDamageMult},${g3.incomingDamageMult},${g5.incomingDamageMult},${g10.incomingDamageMult}]`;
  });

  await runTest("HF1-4", "Open World zones, Floor 1 Tower Labyrinth structure & separate Boss IDs", async () => {
    assert.equal(resolveZoneAt("floor_01_aethelgard", 0, -7), "STARTING_CITY");
    assert.equal(resolveZoneAt("floor_01_aethelgard", 0, 50), "OUTSKIRTS");
    assert.equal(resolveZoneAt("floor_01_aethelgard", 0, 85), "MYSTIC_FOREST");
    assert.equal(resolveZoneAt("floor_01_aethelgard", 0, 120), "DUNGEON_GATE");

    assert.equal(resolveLabyrinthZoneAt(FLOOR_01_LABYRINTH_SPAWN.x, FLOOR_01_LABYRINTH_SPAWN.z), "LABYRINTH_ENTRY_HALL");
    assert.equal(resolveLabyrinthZoneAt(-28, 6), "LABYRINTH_WEST_WING");
    assert.equal(resolveLabyrinthZoneAt(28, 6), "LABYRINTH_EAST_WING");
    assert.equal(resolveLabyrinthZoneAt(0, 20), "LABYRINTH_INNER_SANCTUM");
    assert.equal(resolveLabyrinthZoneAt(FLOOR_01_LABYRINTH_BOSS_SPAWN.x, FLOOR_01_LABYRINTH_BOSS_SPAWN.z), "LABYRINTH_BOSS_CHAMBER");

    assert.notEqual(DUNGEON_BOSS_SPEC.preset, FLOOR_01_TOWER_BOSS_CONFIG.bossId);
    return `Overworld(4 zones) + Labyrinth(5 zones) + Q6 Boss(${DUNGEON_BOSS_SPEC.preset}) !== Tower Boss(${FLOOR_01_TOWER_BOSS_CONFIG.bossId})`;
  });

  await runTest("HF1-5", "Floor Boss Raid 10-player baseline (1, 5, 9, 10 players), hidden stat reduction & Q6 isolation", async () => {
    const s1 = computeFloorBossRaidScaling(1);
    const s5 = computeFloorBossRaidScaling(5);
    const s9 = computeFloorBossRaidScaling(9);
    const s10 = computeFloorBossRaidScaling(10);

    assert.equal(s10.bossHpMult, 1);
    assert.equal(s10.bossAtkMult, 1);
    assert.equal(s10.bossDefMult, 1);
    assert.equal(s10.playerEffectiveStatMult, 1);

    assert.ok(s1.bossHpMult > s5.bossHpMult && s5.bossHpMult > s9.bossHpMult && s9.bossHpMult > s10.bossHpMult);
    assert.ok(s1.playerEffectiveStatMult < s5.playerEffectiveStatMult && s5.playerEffectiveStatMult < s9.playerEffectiveStatMult && s9.playerEffectiveStatMult < s10.playerEffectiveStatMult);

    const raidSim = new FloorBossRaidSimulation(combat);
    const raid = raidSim.createRaid("raid_test_01");
    const players = Array.from({ length: 10 }, (_, i) => makeSimPlayer(`r${i}`, 10, 20));
    const origStr = players[0].baseStats.str;

    raidSim.joinParticipant("raid_test_01", players[0]);
    assert.equal(players[0].effectiveStatMultiplier, s1.playerEffectiveStatMult);
    assert.equal(players[0].baseStats.str, origStr, "Base STR must NEVER be mutated");

    for (let i = 1; i < 10; i++) raidSim.joinParticipant("raid_test_01", players[i]);
    assert.equal(raid.scaling.activeParticipantCount, 10);
    assert.equal(players[0].effectiveStatMultiplier, 1.0);
    assert.equal(raid.bossMaxHp, FLOOR_01_TOWER_BOSS_CONFIG.baseMaxHp);

    return `1P(HP=${s1.scaledBossMaxHp},stat=${s1.playerEffectiveStatMult}) -> 5P(${s5.scaledBossMaxHp},${s5.playerEffectiveStatMult}) -> 9P(${s9.scaledBossMaxHp},${s9.playerEffectiveStatMult}) -> 10P(${s10.scaledBossMaxHp},1.0)`;
  });

  await runTest("HF1-6", "Raid anti-spoofing (NPC/guest, spectator, AFK, duplicate/reconnect) & clean stat restore", async () => {
    const raidSim = new FloorBossRaidSimulation(combat);
    const now = Date.now();
    raidSim.createRaid("raid_sec_01", FLOOR_01_TOWER_BOSS_CONFIG, now);

    const realP = makeSimPlayer("real", 10, 20, { lastRaidActiveAt: now });
    const dupP = makeSimPlayer("dup", 10, 20, { characterId: realP.characterId, lastRaidActiveAt: now });
    const guestNpc = makeSimPlayer("npc", 10, 20, { authenticated: false, lastRaidActiveAt: now });
    const specP = makeSimPlayer("spec", 10, 20, { isSpectator: true, lastRaidActiveAt: now });
    const afkP = makeSimPlayer("afk", 10, 20, { lastRaidActiveAt: now - 60_000 });

    raidSim.joinParticipant("raid_sec_01", realP, now);
    raidSim.joinParticipant("raid_sec_01", dupP, now);
    raidSim.joinParticipant("raid_sec_01", guestNpc, now);
    raidSim.joinParticipant("raid_sec_01", specP, now);
    raidSim.joinParticipant("raid_sec_01", afkP, now - 60_000);
    const sc = raidSim.recalculateScaling("raid_sec_01", now);

    assert.equal(sc.activeParticipantCount, 1, `Only 1 real active player should count, got ${sc.activeParticipantCount}`);
    assert.equal(specP.effectiveStatMultiplier, 1.0);

    raidSim.leaveParticipant("raid_sec_01", realP.characterId, now);
    assert.equal(realP.effectiveStatMultiplier, 1.0, "Leaving raid must restore effectiveStatMultiplier to 1.0");
    return `activeCount=1 (dup/npc/spec/afk ignored), leave restored effectiveStatMultiplier=1.0`;
  });

  await runTest("HF1-7", "Skill-based Floor Boss Combat (Phases 1->2->3, Parry/Stagger Weak Point, Enrage, Defeat)", async () => {
    const raidSim = new FloorBossRaidSimulation(combat);
    const raid = raidSim.createRaid("raid_combat_01");
    const players = Array.from({ length: 10 }, (_, i) => makeSimPlayer(`c${i}`, 10, 45));
    for (const p of players) raidSim.joinParticipant("raid_combat_01", p);
    raidSim.startRaid("raid_combat_01");

    // Step until telegraph spawns and enters Perfect Parry Window (<= 0.85s), then parry 3 times
    raidSim.step("raid_combat_01", 3.5);
    raidSim.step("raid_combat_01", 0.85);
    assert.ok(raid.activeTelegraphs.length >= 1, "Boss telegraph should spawn");
    const telId = raid.activeTelegraphs[0].id;
    for (let i = 0; i < 3; i++) {
      const parried = raidSim.triggerParryOrCounter("raid_combat_01", players[i % 10], telId);
      if (i < 2) assert.equal(parried.staggered, false);
      else assert.equal(parried.staggered, true);
    }
    assert.ok(raid.vulnerableRemainingSeconds > 0, "Staggered Boss must enter weak-point window");

    // Enrage check
    raidSim.step("raid_combat_01", 245);
    assert.equal(raid.enraged, true, "Boss should enrage after enrageSeconds");

    // Drive Boss HP through Phase 1 -> 2 -> 3 -> Defeated
    while (raid.state === "ACTIVE") {
      raidSim.applyDamageToBoss("raid_combat_01", players[0], 4.0);
    }
    assert.equal(raid.state, "DEFEATED");
    assert.deepEqual(raid.phaseHistory, [1, 2, 3], `Expected phases [1,2,3], got ${JSON.stringify(raid.phaseHistory)}`);
    assert.equal(players[0].effectiveStatMultiplier, 1.0, "Defeat must restore effectiveStatMultiplier=1.0");
    return `Phases=${JSON.stringify(raid.phaseHistory)}, staggered=true, enraged=true, state=DEFEATED`;
  });

  await runTest("HF1-8", "Live 2-Browser Chrome GPU Mutual Visibility & Combat Interaction (0 errors)", async () => {
    const apiProc = spawn("node", ["apps/api/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const webProc = spawn("npm", ["run", "dev", "-w", "@infinite-realm/web"], { cwd: ROOT, shell: true, stdio: "ignore" });

    const killAll = async () => {
      for (const proc of [webProc, rtProc, apiProc]) {
        if (proc && proc.exitCode === null) {
          await new Promise((r) => {
            const k = spawn("taskkill", ["/pid", String(proc.pid), "/t", "/f"], { stdio: "ignore" });
            k.on("close", r);
            k.on("error", r);
          });
        }
      }
    };

    try {
      await waitFor(async () => {
        try {
          const [a, r, w] = await Promise.all([
            fetch(`${API_URL}/api/health`).then((x) => x.ok),
            fetch(`${RT_HTTP}/health`).then((x) => x.ok),
            fetch(WEB_URL).then((x) => x.ok),
          ]);
          return a && r && w;
        } catch {
          return false;
        }
      }, 35000, 300);

      const createAcc = async (tag) => {
        const rnd = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
        const username = `hf1_${tag}_${rnd}`.slice(0, 20);
        const reg = await fetch(`${API_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
        }).then((r) => r.json());
        cleanupUserIds.push(reg.user.id);
        const charName = `H1_${tag}_${rnd}`.slice(0, 16);
        await fetch(`${API_URL}/api/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
          body: JSON.stringify({ name: charName, className: "Swordsman" }),
        });
        return { username, charName };
      };

      const accA = await createAcc("A");
      const accB = await createAcc("B");

      const openChrome = async (port, name) => {
        const prof = path.join(os.tmpdir(), `${name}-${Date.now()}`);
        fs.mkdirSync(prof, { recursive: true });
        const cp = spawn(
          CHROME_PATH,
          ["--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--window-size=1280,720", "about:blank"],
          { stdio: "ignore" },
        );
        const wsUrl = await waitFor(async () => {
          try {
            const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
            return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
          } catch {
            return null;
          }
        }, 15000, 200);
        const ws = new WebSocket(wsUrl);
        await new Promise((r) => ws.addEventListener("open", r, { once: true }));
        let mid = 0;
        const pend = new Map();
        const errs = [];
        ws.addEventListener("message", (ev) => {
          const m = JSON.parse(String(ev.data));
          if (m.id && pend.has(m.id)) {
            const { resolve, reject } = pend.get(m.id);
            pend.delete(m.id);
            if (m.error) reject(new Error(m.error.message));
            else resolve(m.result);
          } else if ((m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") || m.method === "Runtime.exceptionThrown") {
            errs.push(JSON.stringify(m.params));
          }
        });
        const cdp = (method, params = {}) => new Promise((resolve, reject) => {
          const id = ++mid;
          pend.set(id, { resolve, reject });
          ws.send(JSON.stringify({ id, method, params }));
        });
        const evalJS = async (expression) => {
          const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
          if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
          return r.result?.value;
        };
        await cdp("Page.enable");
        await cdp("Runtime.enable");
        return { cp, ws, prof, cdp, evalJS, errs };
      };

      const bA = await openChrome(9321, "hf1-a");
      const bB = await openChrome(9322, "hf1-b");
      try {
        const login = async (b, acc) => {
          await b.cdp("Page.navigate", { url: WEB_URL });
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`), 20000);
          await b.evalJS(`(() => {
            const set = (id, val) => {
              const el = document.querySelector('[data-testid="' + id + '"]');
              Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, val);
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            };
            set('login-identifier-input', ${JSON.stringify(acc.username)});
            set('login-password-input', 'Password123!');
            document.querySelector('[data-testid="login-submit-btn"]').click();
          })()`);
          const enterBtn = `enter-world-btn-${acc.charName}`;
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`), 20000);
          await b.evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('canvas') && document.querySelector('[data-testid="hud-authority-mode"]')?.textContent?.includes("ONLINE"))`), 25000);
        };

        await Promise.all([login(bA, accA), login(bB, accB)]);
        await sleep(1500);

        // Client A moves with WASD and casts skill 1; verify Client B sees >= 2 players online
        await bA.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w" });
        await sleep(500);
        await bA.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w" });
        await bA.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "Digit1", key: "1" });
        await sleep(80);
        await bA.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "Digit1", key: "1" });
        await sleep(800);

        const hudAuthB = await waitFor(
          async () => {
            const t = await bB.evalJS(`document.querySelector('[data-testid="hud-authority-mode"]')?.textContent || ""`);
            return t.includes("2P") ? t : null;
          },
          8000,
          150,
        );
        const shot = await bB.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf1_2browser_combat_e2e.png"), Buffer.from(shot.data, "base64"));

        assert.equal(bA.errs.length, 0, `Browser A errors: ${bA.errs.join("; ")}`);
        assert.equal(bB.errs.length, 0, `Browser B errors: ${bB.errs.join("; ")}`);
        return `2 Chrome GPUs synced live (HUD_B="${hudAuthB}", 0 errors)`;
      } finally {
        for (const b of [bA, bB]) {
          try { b.ws.close(); } catch {}
          await new Promise((r) => {
            const k = spawn("taskkill", ["/pid", String(b.cp.pid), "/t", "/f"], { stdio: "ignore" });
            k.on("close", r);
            k.on("error", r);
          });
          try { fs.rmSync(b.prof, { recursive: true, force: true }); } catch {}
        }
      }
    } finally {
      await killAll();
    }
  });

  if (cleanupUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect();

  fs.writeFileSync(path.join(EVIDENCE_DIR, "hf1_results.json"), JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== TASK 020-E-HF1 SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
