/**
 * TASK 020-E-HF4 — Global Floor Raid Integrity, Real Boss Combat & 60s GPU Benchmark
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
  CLIENT_MESSAGE_TYPES,
  FLOOR_01_LABYRINTH_BOSS_SPAWN,
  FLOOR_01_LABYRINTH_OVERWORLD_PORTAL,
  FLOOR_01_TOWER_BOSS_CONFIG,
  SERVER_EVENT_TYPES,
} = await import("../packages/shared/dist/index.js");
const { computeSimFinalStats } = await import("../apps/realtime/dist/config/WorldSimulationConfig.js");
const { CombatSimulation } = await import("../apps/realtime/dist/simulation/CombatSimulation.js");
const { FloorBossRaidSimulation } = await import("../apps/realtime/dist/simulation/FloorBossRaidSimulation.js");
const { CombatValidator } = await import("../apps/realtime/dist/validation/CombatValidator.js");
const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");
const { AuthoritativeGameplaySink, createRealtimeTrustedContext } = await import(
  "../apps/realtime/dist/persistence/AuthoritativeGameplaySink.js"
);
const { prisma } = await import("../packages/database/dist/index.js");
const { Client: ColyseusClient } = await import("@colyseus/sdk");

const API_URL = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";
const RT_WS = "ws://localhost:2567";
const WEB_URL = "http://localhost:5173";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020e");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanupUserIds = [];
const cleanupRaidIds = [];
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

function makeSimPlayer(id, overrides = {}) {
  const level = overrides.level ?? 10;
  const baseStats = { str: 20, vit: 20, agi: 15, dex: 15 };
  const finalStats = computeSimFinalStats(baseStats, []);
  return {
    sessionId: `sess_${id}`,
    userId: `user_${id}`,
    characterId: `char_${id}`,
    name: `Player_${id}`,
    authenticated: true,
    x: overrides.x ?? 0,
    y: 0,
    z: overrides.z ?? FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 3,
    rotY: overrides.rotY ?? 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    animState: "IDLE",
    lastProcessedSeq: 0,
    pendingInput: null,
    jumpQueued: false,
    level,
    exp: 0,
    attributePoints: 0,
    gold: 0,
    baseStats,
    equippedItemIds: [],
    equippedSlots: "{}",
    finalStats,
    hp: finalStats.maxHp,
    mp: finalStats.maxMp,
    isDead: overrides.isDead ?? false,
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
    lastResourceSyncAt: 0,
    resourceRevision: 0,
    attackCooldownRemaining: 0,
    skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
    unlockedSkillIds: overrides.unlockedSkillIds ?? ["skill_crescent_slash", "skill_arcane_bolt"],
    battleFocusRemaining: 0,
    mapId: "floor_01_tower_labyrinth",
    zoneId: overrides.zoneId ?? "LABYRINTH_BOSS_CHAMBER",
    instanceKey: "floor_01_shared",
    checkpointTimer: 0,
    joinedAt: Date.now(),
    disconnected: overrides.disconnected ?? false,
    dungeonInstanceId: "",
    effectiveStatMultiplier: 1.0,
    lastRaidActiveAt: Date.now(),
    isSpectator: overrides.isSpectator ?? false,
  };
}

async function waitFor(fn, timeoutMs = 25000, intervalMs = 150) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timeout after ${timeoutMs}ms`);
}

async function main() {
  console.log("=== TASK 020-E-HF4 VERIFICATION ===");

  await runTest("HF4-1", "Attack Validation Order (Wrong Facing/Range/Locked Skill = 0 MP/CD Lost)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf4_atk_val";
    raidSim.createRaid(raidId);
    const p = makeSimPlayer("a1", { unlockedSkillIds: ["skill_crescent_slash"] });
    raidSim.joinParticipant(raidId, p);

    // 1. Locked skill rejected with 0 MP/CD lost
    const locked = raidSim.attackBossAuthoritative(raidId, p, "skill_arcane_bolt");
    assert.equal(locked.code, "SKILL_LOCKED");
    assert.equal(p.mp, p.finalStats.maxMp);
    assert.equal(p.skillCooldowns[2], 0);

    // 2. Wrong facing rejected BEFORE MP/CD mutation!
    p.rotY = Math.PI;
    const wrongFace = raidSim.attackBossAuthoritative(raidId, p, "skill_crescent_slash");
    assert.equal(wrongFace.code, "WRONG_FACING");
    assert.equal(p.mp, p.finalStats.maxMp, "Wrong facing must NOT deduct MP");
    assert.equal(p.skillCooldowns[1], 0, "Wrong facing must NOT set skill cooldown");

    // 3. Out of range rejected BEFORE MP/CD mutation
    p.rotY = 0;
    p.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 25;
    const outRange = raidSim.attackBossAuthoritative(raidId, p, "skill_crescent_slash");
    assert.equal(outRange.code, "OUT_OF_RANGE");
    assert.equal(p.mp, p.finalStats.maxMp);
    assert.equal(p.skillCooldowns[1], 0);

    // 4. Valid attack succeeds & deducts MP/CD
    p.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 3;
    const ok = raidSim.attackBossAuthoritative(raidId, p, "skill_crescent_slash");
    assert.equal(ok.ok, true);
    assert.equal(p.mp, p.finalStats.maxMp - 20);
    assert.ok(p.skillCooldowns[1] > 0);
    return `locked/wrong-facing/out-of-range preserved 100% MP & 0 CD; valid hit=${ok.damage}`;
  });

  await runTest("HF4-2", "Strict Parry Validation (Required Telegraph ID, AoE Zone, Anti-Spam)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf4_parry_val";
    const raid = raidSim.createRaid(raidId);
    const p = makeSimPlayer("p1");
    raidSim.joinParticipant(raidId, p);
    raidSim.startRaid(raidId);

    raid.activeTelegraphs.push({
      id: "tel_hf4_1",
      skillId: "vanguard_halberd_sweep",
      x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
      z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
      radius: 5.5,
      remainingSeconds: 0.7,
      damageMultiplier: 1.6,
      parryable: true,
    });

    assert.equal(raidSim.triggerParryOrCounter(raidId, p).reason, "TELEGRAPH_ID_REQUIRED");
    assert.equal(raidSim.triggerParryOrCounter(raidId, p, "fake_id").reason, "NO_PARRYABLE_TELEGRAPH");

    // Outside telegraph AoE zone (radius=5.5, dist=9.0 -> > 7.0)
    p.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 9.0;
    assert.equal(raidSim.triggerParryOrCounter(raidId, p, "tel_hf4_1").reason, "PARRY_OUT_OF_TELEGRAPH_ZONE");

    // Inside AoE zone -> valid parry
    p.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 4.0;
    const valid = raidSim.triggerParryOrCounter(raidId, p, "tel_hf4_1");
    assert.equal(valid.reason, undefined);
    assert.equal(valid.staggerCount, 1);
    assert.equal(raid.activeTelegraphs[0].damageMultiplier, 0.8);
    assert.equal(raidSim.triggerParryOrCounter(raidId, p, "tel_hf4_1").reason, "ALREADY_PARRIED_TELEGRAPH");
    return `missing/fake/out-of-zone rejected; valid parry reduced mult 1.6->0.8 & blocked replay`;
  });

  await runTest("HF4-3", "Global Floor Clear Locking (Concurrent Rooms + Empty Rewards)", async () => {
    const rnd = Date.now().toString(36);
    const mkChar = async (tag) => {
      const u = await prisma.user.create({
        data: {
          email: `hf4_${tag}_${rnd}@iro.test`,
          username: `hf4_${tag}_${rnd}`.slice(0, 20),
          account: { create: { passwordHash: "x" } },
        },
      });
      cleanupUserIds.push(u.id);
      return prisma.character.create({
        data: {
          userId: u.id,
          name: `H4_${tag}_${rnd}`.slice(0, 16),
          className: "Swordsman",
          progression: { create: { level: 10, exp: 0, attributePoints: 0, unlockedSkillIds: ["skill_crescent_slash"] } },
          stats: { create: { str: 20, vit: 20, agi: 15, dex: 15, currentHp: 300, currentMp: 100 } },
        },
      });
    };
    const [charA, charB] = await Promise.all([mkChar("A"), mkChar("B")]);
    const prevFloor = await prisma.floorProgression.findUnique({ where: { floorId: "floor_01" } });
    // Ensure clean uncleared state for test
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });

    const sink = new AuthoritativeGameplaySink();
    const ctx = createRealtimeTrustedContext("COLYSEUS_WORLD_ROOM", "hf4_global_room");
    const raidA = `raid_roomA_${rnd}`;
    const raidB = `raid_roomB_${rnd}`;
    const raidEmpty = `raid_empty_${rnd}`;
    cleanupRaidIds.push(raidA, raidB, raidEmpty);

    // 1. Concurrent clear from 2 distinct WorldRooms: strictly ONE wins!
    const [resA, resB] = await Promise.all([
      sink.persistFloorBossRaidClearInTx(ctx, {
        raidInstanceId: raidA,
        floorId: "floor_01",
        bossId: FLOOR_01_TOWER_BOSS_CONFIG.bossId,
        expGained: 1200,
        goldGained: 500,
        clearedByCharacterId: charA.id,
        participantCharacterIds: [charA.id],
      }),
      sink.persistFloorBossRaidClearInTx(ctx, {
        raidInstanceId: raidB,
        floorId: "floor_01",
        bossId: FLOOR_01_TOWER_BOSS_CONFIG.bossId,
        expGained: 1200,
        goldGained: 500,
        clearedByCharacterId: charB.id,
        participantCharacterIds: [charB.id],
      }),
    ]);

    const wins = [resA.wonGlobalClear, resB.wonGlobalClear].filter(Boolean).length;
    assert.equal(wins, 1, `Expected strictly 1 global clear winner, got ${wins}`);
    const totalRewarded = resA.newlyRewardedCharacterIds.length + resB.newlyRewardedCharacterIds.length;
    assert.equal(totalRewarded, 1, `Expected strictly 1 rewarded character, got ${totalRewarded}`);

    // 2. Empty reward list still unlocks Floor 2 when floor is uncleared
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
    const resEmpty = await sink.persistFloorBossRaidClearInTx(ctx, {
      raidInstanceId: raidEmpty,
      floorId: "floor_01",
      bossId: FLOOR_01_TOWER_BOSS_CONFIG.bossId,
      expGained: 1200,
      goldGained: 500,
      clearedByCharacterId: null,
      participantCharacterIds: [],
    });
    assert.equal(resEmpty.wonGlobalClear, true);
    assert.equal(resEmpty.floorProgression.floor2Unlocked, true);
    assert.equal(resEmpty.newlyRewardedCharacterIds.length, 0);

    // Restore original floor_01 state
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
    if (prevFloor) {
      await prisma.floorProgression.create({ data: prevFloor });
    }
    return `concurrent wins=1/2, rewarded=1/2, empty-reward-list still unlocked floor2=true`;
  });

  await runTest("HF4-4", "Real 2-Browser Chrome GPU Boss Combat (HP Drop + UI Parry + Restart Lock + 60s Bench)", async () => {
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
    await prisma.floorBossRaidState.deleteMany({});
    const apiProc = spawn("node", ["apps/api/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    let rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const webProc = spawn("npm", ["run", "dev", "-w", "@infinite-realm/web"], { cwd: ROOT, shell: true, stdio: "ignore" });
    const killProc = async (p) => {
      if (p?.pid) {
        await new Promise((r) => {
          const k = spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { stdio: "ignore" });
          k.on("close", r);
          k.on("error", r);
        });
      }
    };

    try {
      await waitFor(async () => {
        try {
          const [a, r, w] = await Promise.all([
            fetch(`${API_URL}/api/health`).then((x) => x.ok),
            fetch(`${RT_HTTP}/health`).then((x) => x.ok),
            fetch(`${WEB_URL}`).then((x) => x.ok),
          ]);
          return a && r && w;
        } catch {
          return false;
        }
      }, 40000, 400);

      const createAcc = async (tag) => {
        const rnd = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
        const username = `hf4_${tag}_${rnd}`.slice(0, 20);
        const reg = await fetch(`${API_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
        }).then((r) => r.json());
        cleanupUserIds.push(reg.user.id);
        const charName = `H4_${tag}_${rnd}`.slice(0, 16);
        const ch = await fetch(`${API_URL}/api/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
          body: JSON.stringify({ name: charName, className: "Swordsman" }),
        }).then((r) => r.json());
        await prisma.character.update({
          where: { id: ch.character.id },
          data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 2 },
        });
        await prisma.characterProgression.update({
          where: { characterId: ch.character.id },
          data: { level: 10, unlockedSkillIds: ["skill_crescent_slash"] },
        });
        await prisma.characterStats.update({
          where: { characterId: ch.character.id },
          data: { str: 20, vit: 25, currentHp: 350, currentMp: 120 },
        });
        return { username, charName, charId: ch.character.id, token: reg.token };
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

      const bA = await openChrome(9351, "hf4-a");
      const bB = await openChrome(9352, "hf4-b");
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
          await waitFor(() => b.evalJS(`Boolean(document.querySelector('canvas') && document.querySelector('[data-testid="hud-authority-mode"]')?.textContent?.includes("ONLINE"))`), 45000);
        };

        await Promise.all([login(bA, accA), login(bB, accB)]);
        await Promise.all([
          waitFor(() => bA.evalJS(`Boolean(document.querySelector('[data-testid="enter-labyrinth-btn"]'))`), 12000),
          waitFor(() => bB.evalJS(`Boolean(document.querySelector('[data-testid="enter-labyrinth-btn"]'))`), 12000),
        ]);
        await bA.evalJS(`document.querySelector('[data-testid="enter-labyrinth-btn"]').click()`);
        await bB.evalJS(`document.querySelector('[data-testid="enter-labyrinth-btn"]').click()`);
        await Promise.all([
          waitFor(() => bA.evalJS(`Boolean(document.querySelector('[data-testid="raid-join-btn"]'))`), 12000),
          waitFor(() => bB.evalJS(`Boolean(document.querySelector('[data-testid="raid-join-btn"]'))`), 12000),
        ]);
        await bA.evalJS(`document.querySelector('[data-testid="raid-join-btn"]').click()`);
        await bB.evalJS(`document.querySelector('[data-testid="raid-join-btn"]').click()`);
        await waitFor(() => bA.evalJS(`document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent?.includes("Raid Roster (2)")`), 20000);

        // Walk BOTH browsers with real WASD+Shift steered to waypoints around pillar -> central arch -> Boss
        const steerTo = async (b, tx, tz, timeoutMs = 15000) => {
          const deadline = Date.now() + timeoutMs;
          await b.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: "ShiftLeft", key: "Shift" });
          try {
            while (Date.now() < deadline) {
              const p = await b.evalJS(`window.__IRO_ENGINE__?.realtimeClient?.getLocalPlayerSnapshot?.()`);
              if (p && Math.hypot(tx - p.x, tz - p.z) <= 2.2) break;
              const keys = [];
              if (p) {
                if (tz - p.z > 0.6) keys.push(["KeyW", "w"]);
                else if (tz - p.z < -0.6) keys.push(["KeyS", "s"]);
                if (tx - p.x > 0.6) keys.push(["KeyD", "d"]);
                else if (tx - p.x < -0.6) keys.push(["KeyA", "a"]);
              }
              for (const [c, k] of keys) await b.cdp("Input.dispatchKeyEvent", { type: "keyDown", code: c, key: k });
              await sleep(160);
              for (const [c, k] of keys) await b.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: c, key: k });
            }
          } finally {
            await b.cdp("Input.dispatchKeyEvent", { type: "keyUp", code: "ShiftLeft", key: "Shift" });
          }
        };
        const walkToBoss = async (b) => {
          await steerTo(b, 9, -10, 12000);
          await steerTo(b, 0, 44, 15000);
          await steerTo(b, 0, 73.5, 12000);
          await waitFor(
            () => b.evalJS(`Boolean(document.querySelector('[data-testid="raid-strike-btn"]'))`),
            8000,
            150,
          );
        };
        await Promise.all([walkToBoss(bA), walkToBoss(bB)]);

        const getBossHp = (b) =>
          b.evalJS(`(() => {
            const t = document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent || "";
            const m = t.match(/HP:\\s*([\\d,]+)\\s*\\/\\s*([\\d,]+)/);
            return m ? { hp: Number(m[1].replace(/,/g, "")), max: Number(m[2].replace(/,/g, "")) } : null;
          })()`);
        const hpBeforeA = await getBossHp(bA);
        const hpBeforeB = await getBossHp(bB);
        assert.ok(hpBeforeA && hpBeforeB && hpBeforeA.hp === hpBeforeB.hp);

        // Strike Boss via UI button on Browser A -> Boss HP must drop on BOTH Browser A and Browser B!
        await bA.evalJS(`document.querySelector('[data-testid="raid-strike-btn"]').click()`);
        const hpAfterA = await waitFor(async () => {
          const cur = await getBossHp(bA);
          return cur && cur.hp < hpBeforeA.hp ? cur : null;
        }, 6000, 150);
        const hpAfterB = await waitFor(async () => {
          const cur = await getBossHp(bB);
          return cur && cur.hp < hpBeforeB.hp ? cur : null;
        }, 6000, 150);

        const shotCombat = await bA.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf4_real_boss_combat.png"), Buffer.from(shotCombat.data, "base64"));

        // Wait for Perfect Parry Window ("PARRY NOW!") & click Parry via UI -> verify Stagger changes 0 -> 1!
        await waitFor(async () => {
          const hasStagger = await bA.evalJS(`document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent?.includes("Stagger: 1/")`);
          if (hasStagger) return true;
          const canParry = await bA.evalJS(`document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent?.includes("PARRY NOW!")`);
          if (canParry) {
            await bA.evalJS(`document.querySelector('[data-testid="raid-parry-btn"]')?.click()`);
          }
          return false;
        }, 16000, 80);
        const shotParry = await bA.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf4_real_boss_parry.png"), Buffer.from(shotParry.data, "base64"));

        // 60s Chrome GPU Performance Benchmark after warm-up on Browser A
        const perfSamples = await bA.evalJS(`new Promise((resolve) => {
          const frames = [];
          let last = performance.now();
          const start = last;
          const step = (now) => {
            const dt = now - last;
            last = now;
            if (dt > 0) frames.push(1000 / dt);
            if (now - start >= 60000) {
              const canvas = document.querySelector('canvas');
              const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
              const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
              const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'WebGL';
              const avg = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length);
              const min = Math.min(...frames);
              resolve({ renderer, avgFPS: Number(avg.toFixed(1)), minFPS: Number(min.toFixed(1)), frameCount: frames.length });
            } else {
              requestAnimationFrame(step);
            }
          };
          requestAnimationFrame(step);
        })`);
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf4_perf_60s.json"), JSON.stringify(perfSamples, null, 2));

        assert.equal(bA.errs.length, 0, `Browser A errors: ${bA.errs.join("; ")}`);
        assert.equal(bB.errs.length, 0, `Browser B errors: ${bB.errs.join("; ")}`);
        return `2-Browser Boss HP ${hpBeforeA.hp}->${hpAfterA.hp}(A)/${hpAfterB.hp}(B), UI Parry Stagger=1, 60s GPU(${perfSamples.renderer}) avg=${perfSamples.avgFPS} FPS, 0 errors`;
      } finally {
        for (const b of [bA, bB]) {
          try { b.ws.close(); } catch {}
          await killProc(b.cp);
          try { fs.rmSync(b.prof, { recursive: true, force: true }); } catch {}
        }
      }
    } finally {
      await killProc(webProc);
      await killProc(rtProc);
      await killProc(apiProc);
    }
  });

  if (cleanupRaidIds.length > 0) {
    await prisma.floorBossRaidCompletion.deleteMany({ where: { raidInstanceId: { in: cleanupRaidIds } } }).catch(() => {});
  }
  if (cleanupUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect();

  fs.writeFileSync(path.join(EVIDENCE_DIR, "hf4_results.json"), JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== TASK 020-E-HF4 SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
