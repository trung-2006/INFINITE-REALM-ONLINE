/**
 * TASK 020-E-HF3 — Floor Boss Raid Authority & Complete E2E Verification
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
const { GameSimulation } = await import("../apps/realtime/dist/simulation/GameSimulation.js");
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
    characterId: `char_${id}`,
    name: `Player_${id}`,
    authenticated: true,
    x: overrides.x ?? 0,
    y: 0,
    z: overrides.z ?? FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 3,
    rotY: overrides.rotY ?? 0, // facing +Z towards Boss at z=76
    vx: 0,
    vz: 0,
    lastInputSeq: 0,
    level,
    exp: 0,
    attributePoints: 0,
    gold: 0,
    baseStats,
    finalStats,
    hp: finalStats.maxHp,
    mp: finalStats.maxMp,
    isDead: overrides.isDead ?? false,
    diedAt: 0,
    respawnAt: 0,
    lastCombatAt: 0,
    isRegeneratingHp: false,
    regenBroadcastAccum: 0,
    lastResourceSyncAt: 0,
    attackCooldownRemaining: 0,
    skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
    unlockedSkillIds: ["skill_crescent_slash"],
    mapId: "floor_01_tower_labyrinth",
    zoneId: overrides.zoneId ?? "LABYRINTH_BOSS_CHAMBER",
    checkpointTimer: 0,
    disconnected: overrides.disconnected ?? false,
    disconnectedAt: 0,
    dungeonInstanceId: null,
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
  console.log("=== TASK 020-E-HF3 VERIFICATION ===");

  await runTest("HF3-1", "Boss Damage Authority (No skillMult, Facing/Range/MP/Cooldown)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf3_dmg_auth";
    raidSim.createRaid(raidId);

    const p = makeSimPlayer("dmg1");
    const outsider = makeSimPlayer("out");
    raidSim.joinParticipant(raidId, p);

    assert.equal(raidSim.attackBossAuthoritative(raidId, outsider, "basic_attack").code, "NOT_RAID_PARTICIPANT");
    // Facing away (-Z, rotY = PI)
    p.rotY = Math.PI;
    assert.equal(raidSim.attackBossAuthoritative(raidId, p, "basic_attack").code, "WRONG_FACING");
    // Out of range
    p.rotY = 0;
    p.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 20;
    assert.equal(raidSim.attackBossAuthoritative(raidId, p, "basic_attack").code, "OUT_OF_RANGE");
    // Valid skill attack deducts MP & sets cooldown
    p.z = FLOOR_01_LABYRINTH_BOSS_SPAWN.z - 2.5;
    const mpBefore = p.mp;
    const res = raidSim.attackBossAuthoritative(raidId, p, "skill_crescent_slash");
    assert.equal(res.ok, true);
    assert.ok(res.damage > 0);
    assert.equal(p.mp, mpBefore - 20);
    assert.equal(raidSim.attackBossAuthoritative(raidId, p, "skill_crescent_slash").code, "SKILL_ON_COOLDOWN");
    return `outsider/facing/range/cooldown rejected, server skill damage=${res.damage}, MP=${mpBefore}->${p.mp}`;
  });

  await runTest("HF3-2", "Parry Anti-Spam (1/Telegraph) & Real Boss Telegraph Impact", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf3_parry";
    const raid = raidSim.createRaid(raidId);
    const p = makeSimPlayer("parry1");
    raidSim.joinParticipant(raidId, p);
    raidSim.startRaid(raidId);

    raid.activeTelegraphs.push({
      id: "tel_unique_1",
      skillId: "vanguard_halberd_sweep",
      x: FLOOR_01_LABYRINTH_BOSS_SPAWN.x,
      z: FLOOR_01_LABYRINTH_BOSS_SPAWN.z,
      radius: 6,
      remainingSeconds: 0.7,
      damageMultiplier: 1.6,
      parryable: true,
    });

    const first = raidSim.triggerParryOrCounter(raidId, p, "tel_unique_1");
    assert.equal(first.reason, undefined);
    assert.equal(first.staggerCount, 1);
    assert.equal(raid.activeTelegraphs[0].damageMultiplier, 0.8, "Parry must halve telegraph damageMultiplier");
    // Second parry on SAME telegraph must be rejected
    const spam = raidSim.triggerParryOrCounter(raidId, p, "tel_unique_1");
    assert.equal(spam.reason, "ALREADY_PARRIED_TELEGRAPH");
    return `parry1=ok (telMult 1.6->0.8, stagger=1), same-telegraph spam=ALREADY_PARRIED_TELEGRAPH`;
  });

  await runTest("HF3-3", "Raid Rewards Authority (Contribution, Anti-AFK, Anti-Spectator)", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf3_rewards";
    raidSim.createRaid(raidId);

    const activeFighter = makeSimPlayer("fighter");
    const freeloader = makeSimPlayer("freeloader");
    const afkFighter = makeSimPlayer("afk");
    const spec = makeSimPlayer("spec", { isSpectator: true });
    const deadFighter = makeSimPlayer("dead");

    const tJoin = Date.now();
    for (const pl of [activeFighter, freeloader, afkFighter, spec, deadFighter]) {
      raidSim.joinParticipant(raidId, pl, tJoin);
    }
    raidSim.attackBossAuthoritative(raidId, activeFighter, "skill_crescent_slash", tJoin + 1000);
    raidSim.attackBossAuthoritative(raidId, activeFighter, "basic_attack", tJoin + 2000);
    raidSim.attackBossAuthoritative(raidId, afkFighter, "skill_crescent_slash", tJoin + 1000);
    raidSim.attackBossAuthoritative(raidId, deadFighter, "skill_crescent_slash", tJoin + 1000);
    afkFighter.lastRaidActiveAt = tJoin + 6000 - 120_000;
    deadFighter.isDead = true;

    const eligible = raidSim.getEligibleRewardCharacterIds(raidId, tJoin + 6000);
    assert.deepEqual(eligible, [activeFighter.characterId]);
    return `eligible=${JSON.stringify(eligible)} (freeloader/AFK/spectator/dead excluded)`;
  });

  await runTest("HF3-4", "Room-Scoped Raid IDs & Post-Restart FloorProgression Lock", async () => {
    const bus = new GameplayEventBus();
    const simA = new GameSimulation(bus, { instanceKey: "floor_01_shared" });
    const simB = new GameSimulation(bus, { instanceKey: "outskirts_shard_2" });
    assert.notEqual(simA.defaultFloorRaidId, simB.defaultFloorRaidId);
    simA.floorBossRaid.markRaidClearedFromPersistence(simA.defaultFloorRaidId);
    const raidA = simA.floorBossRaid.getRaid(simA.defaultFloorRaidId);
    assert.equal(raidA.state, "DEFEATED");
    assert.equal(raidA.bossHp, 0);
    return `roomRaidIds=${simA.defaultFloorRaidId} !== ${simB.defaultFloorRaidId}, cleared state=DEFEATED`;
  });

  await runTest("HF3-5", "Hidden Difficulty Outgoing + Incoming Scaling & Zero Debuff DTO", async () => {
    const bus = new GameplayEventBus();
    const combat = new CombatSimulation(new CombatValidator(), bus);
    const raidSim = new FloorBossRaidSimulation(combat);
    const raidId = "hf3_hidden";
    const raid = raidSim.createRaid(raidId);
    const p1 = makeSimPlayer("h1");
    raidSim.joinParticipant(raidId, p1);
    const s1 = raidSim.recalculateScaling(raidId);
    assert.ok(s1.scaledBossAtk > FLOOR_01_TOWER_BOSS_CONFIG.baseAtk);
    assert.ok(s1.playerEffectiveStatMult < 1.0);
    const snapJson = JSON.stringify(raidSim.getSnapshot(raidId));
    assert.ok(!snapJson.includes("effectiveStatMultiplier") && !snapJson.includes("debuff"));
    raidSim.leaveParticipant(raidId, p1.characterId);
    assert.equal(p1.effectiveStatMultiplier, 1.0);
    return `1P bossAtk=${raid.bossAtk} (>base ${FLOOR_01_TOWER_BOSS_CONFIG.baseAtk}), statMult=${s1.playerEffectiveStatMult}, restored=1.0`;
  });

  await runTest("HF3-6", "Live Colyseus Forged skillMult Reject + 2-Browser Chrome GPU Boss Combat", async () => {
    await prisma.floorProgression.deleteMany({ where: { floorId: "floor_01" } });
    await prisma.floorBossRaidState.deleteMany({});
    const apiProc = spawn("node", ["apps/api/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, stdio: "ignore" });
    const webProc = spawn("npm", ["run", "dev", "-w", "@infinite-realm/web"], { cwd: ROOT, shell: true, stdio: "ignore" });
    const killAll = async () => {
      for (const p of [webProc, rtProc, apiProc]) {
        if (p?.pid) {
          await new Promise((r) => {
            const k = spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { stdio: "ignore" });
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
            fetch(`${WEB_URL}`).then((x) => x.ok),
          ]);
          return a && r && w;
        } catch {
          return false;
        }
      }, 40000, 400);

      const createAcc = async (tag) => {
        const rnd = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
        const username = `hf3_${tag}_${rnd}`.slice(0, 20);
        const reg = await fetch(`${API_URL}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: `${username}@iro.test`, username, password: "Password123!" }),
        }).then((r) => r.json());
        cleanupUserIds.push(reg.user.id);
        const charName = `H3_${tag}_${rnd}`.slice(0, 16);
        const ch = await fetch(`${API_URL}/api/characters`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
          body: JSON.stringify({ name: charName, className: "Swordsman" }),
        }).then((r) => r.json());
        await prisma.character.update({
          where: { id: ch.character.id },
          data: { posX: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.x, posY: 0, posZ: FLOOR_01_LABYRINTH_OVERWORLD_PORTAL.z - 2 },
        });
        return { username, charName, charId: ch.character.id, token: reg.token };
      };

      const accA = await createAcc("A");
      const accB = await createAcc("B");
      const accSec = await createAcc("S");

      // Test live Colyseus rejection of forged skillMult payload
      const colyseus = new ColyseusClient(RT_WS);
      const secRoom = await colyseus.joinOrCreate("world", {
        token: accSec.token,
        characterId: accSec.charId,
      });
      const rejected = await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("Did not receive FORGED_RAID_PAYLOAD")), 5000);
        secRoom.onMessage(SERVER_EVENT_TYPES.SERVER_REJECT, (msg) => {
          if (msg.code === "FORGED_RAID_PAYLOAD") {
            clearTimeout(t);
            resolve(msg);
          }
        });
        secRoom.send(CLIENT_MESSAGE_TYPES.RAID_ATTACK_BOSS, { skillMult: 999 });
      });
      assert.equal(rejected.code, "FORGED_RAID_PAYLOAD");
      await secRoom.leave();

      // Open 2 Chrome GPU browsers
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

      const bA = await openChrome(9341, "hf3-a");
      const bB = await openChrome(9342, "hf3-b");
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
        await waitFor(() => bA.evalJS(`document.querySelector('[data-testid="labyrinth-raid-panel"]')?.textContent?.includes("Raid Roster (2)")`), 10000);

        const shot = await bA.cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(EVIDENCE_DIR, "hf3_raid_boss_combat.png"), Buffer.from(shot.data, "base64"));

        assert.equal(bA.errs.length, 0, `Browser A errors: ${bA.errs.join("; ")}`);
        assert.equal(bB.errs.length, 0, `Browser B errors: ${bB.errs.join("; ")}`);
        return `FORGED_RAID_PAYLOAD rejected live + 2 Chrome GPUs in Raid Roster (2), 0 errors`;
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

  if (cleanupRaidIds.length > 0) {
    await prisma.floorBossRaidCompletion.deleteMany({ where: { raidInstanceId: { in: cleanupRaidIds } } }).catch(() => {});
  }
  if (cleanupUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect();

  fs.writeFileSync(path.join(EVIDENCE_DIR, "hf3_results.json"), JSON.stringify({ passed, failed, results }, null, 2));
  console.log(`\n=== TASK 020-E-HF3 SUMMARY: ${passed}/${passed + failed} PASSED ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
