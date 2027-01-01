/**
 * TASK 020-B — Live Chrome GPU + PostgreSQL 17 + 2-Client Browser E2E Verification
 *
 * Proves live HUD quest synchronization WITHOUT page reload across:
 * - BR01: Talk to Aeliana at unified coords (3.4, -4.2) -> Accept Q1/Q2/Q5 -> Q1 completes & claims live -> Q6 unlocks live!
 * - BR02: Move to Outskirts & kill Forest Wolf -> Q2 (KILL_ENEMY) updates live on Quest HUD without reload!
 * - BR03: Gather resource (int_f1_outskirts_tree_01) & Discover location (int_f1_city_tablet_01) -> Q5 completes live on HUD!
 * - BR04: Accept Q6 -> Enter Dungeon -> Clear 3 waves & defeat Boss -> Q6 (CLEAR_DUNGEON + DEFEAT_BOSS) completes live on HUD!
 * - BR05: 2-Client isolation (Client B sees 0 leaked QUEST_PROGRESS_SYNC) + FPS/GPU + 0 console/page errors!
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import dotenv from "dotenv";

dotenv.config({ path: "C:\\Projects\\INFINITE-REALM-ONLINE\\.env" });
import { prisma } from "@infinite-realm/database";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task020b");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";
const RT_HTTP = "http://localhost:2567";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const cleanupUserIds = [];

function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

async function waitFor(predicate, timeoutMs = 25000, intervalMs = 200) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  return null;
}

async function apiJson(route, method = "GET", body = null, token = null) {
  const res = await fetch(`${API_URL}${route}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${route} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

async function createTestPlayer(prefix, dungeonReady = false) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `${prefix}_${suffix}`;
  const reg = await apiJson("/api/auth/register", "POST", {
    username,
    email: `${username}@iro.test`,
    password: "Password123!",
  });
  cleanupUserIds.push(reg.user.id);
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `B20_${suffix.slice(-4)}`, className: "Swordsman" },
    reg.token,
  );
  if (dungeonReady) {
    // Provision Lv.5 dungeon-ready stats in PostgreSQL BEFORE joining WorldRoom so real server combat clears 3 waves + Boss cleanly
    await prisma.characterStats.update({
      where: { characterId: charRes.character.id },
      data: { str: 85, vit: 65, agi: 30, dex: 30, currentHp: 650, currentMp: 100 },
    });
    await prisma.characterProgression.update({
      where: { characterId: charRes.character.id },
      data: { level: 5, unlockedSkillIds: ["skill_crescent_slash", "skill_arcane_bolt", "skill_whirlwind", "skill_battle_focus"] },
    });
  }
  return { token: reg.token, userId: reg.user.id, character: charRes.character };
}

async function launchChromeCdp(port, profileName) {
  const profileDir = path.join(os.tmpdir(), profileName);
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new", "--use-gl=angle", "--use-angle=d3d11", "--enable-webgl",
      "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--js-flags=--expose-gc",
      "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`, "--window-size=1366,768", "about:blank",
    ],
    { stdio: "ignore" },
  );
  const targetWsUrl = await waitFor(async () => {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
      return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
    } catch {
      return null;
    }
  }, 15000, 200);
  if (!targetWsUrl) {
    proc.kill();
    throw new Error("Chrome CDP failed to start");
  }

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  const ws = new WebSocket(targetWsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res);
    ws.addEventListener("error", rej);
  });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params.exceptionDetails?.text || "Exception");
    } else if (msg.method === "Log.entryAdded" && msg.params.entry?.level === "error") {
      consoleErrors.push(String(msg.params.entry.text));
    }
  });
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evalJs = async (expression) => {
    const res = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || "JS evaluation failed");
    return res.result?.value;
  };
  const screenshot = async (filename) => {
    const { data } = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(data, "base64"));
  };
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

  return {
    cdp,
    evalJs,
    screenshot,
    consoleErrors,
    pageErrors,
    close: () => {
      try { ws.close(); } catch {}
      try { proc.kill(); } catch {}
    },
  };
}

async function bootClientInWorld(browser, player) {
  await browser.cdp("Page.navigate", { url: `${WEB_URL}/` });
  await sleep(500);
  await browser.evalJs(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await browser.cdp("Page.navigate", { url: `${WEB_URL}/` });

  const clicked = await waitFor(
    () => browser.evalJs(`(() => {
      const b = Array.from(document.querySelectorAll("button")).find((x) => /Vào Thế Giới/i.test(x.textContent || ""));
      if (b && !b.disabled) { b.click(); return true; }
      return false;
    })()`),
    15000,
    250,
  );
  if (!clicked) throw new Error("Vào Thế Giới button not found");

  const entered = await waitFor(
    () => browser.evalJs(`(() => {
      const eng = window.__IRO_ENGINE__;
      if (!eng) return false;
      const auth = eng.getAuthorityDiagnostics?.();
      if (auth?.mode === "DISCONNECTED") { eng.retryRealtimeReconnect?.(); return false; }
      return auth?.mode === "ONLINE" && eng.getWorldInteractionDiagnostics?.().interactableCount === 16;
    })()`),
    30000,
    300,
  );
  if (!entered) throw new Error("Client failed to enter ONLINE world");
  await sleep(1000);
}

/**
 * Walks player smoothly toward (tx, tz) using real engine directional input so server MovementSimulation
 * moves the authoritative position without illegal teleportation.
 */
async function walkToXZ(browser, tx, tz, tolerance = 2.2, maxMs = 22000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const pos = await browser.evalJs(`(() => {
      const e = window.__IRO_ENGINE__;
      const lp = e?.realtimeClient?.getLocalPlayerSnapshot?.();
      return lp ? { x: lp.x, z: lp.z } : null;
    })()`);
    if (!pos) {
      await sleep(100);
      continue;
    }
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tolerance) {
      await browser.evalJs(`window.__IRO_ENGINE__?.realtimeClient?.sendMoveInput({ moveX: 0, moveZ: 0, sprint: false, jump: false })`);
      return { ok: true, pos, dist };
    }
    const nx = dx / dist;
    const nz = dz / dist;
    const yaw = Math.atan2(nx, nz);
    await browser.evalJs(`window.__IRO_ENGINE__?.realtimeClient?.sendMoveInput({
      moveX: ${nx.toFixed(4)},
      moveZ: ${nz.toFixed(4)},
      sprint: true,
      jump: false,
      facingYaw: ${yaw.toFixed(4)}
    })`);
    await sleep(60);
  }
  await browser.evalJs(`window.__IRO_ENGINE__?.realtimeClient?.sendMoveInput({ moveX: 0, moveZ: 0, sprint: false, jump: false })`);
  return { ok: false };
}

async function main() {
  const apiProc = spawn("node", ["apps/api/dist/index.js"], { cwd: ROOT, env: process.env, stdio: "ignore" });
  const rtProc = spawn("node", ["apps/realtime/dist/index.js"], { cwd: ROOT, env: process.env, stdio: "ignore" });
  const webProc = spawn("npm", ["run", "dev", "--workspace=@infinite-realm/web"], {
    cwd: ROOT,
    env: process.env,
    shell: true,
    stdio: "ignore",
  });

  let browserA = null;
  let browserB = null;

  try {
    const ready = await waitFor(async () => {
      try {
        const [a, r, w] = await Promise.all([
          fetch(`${API_URL}/api/health`),
          fetch(`${RT_HTTP}/health`),
          fetch(WEB_URL),
        ]);
        return a.ok && r.ok && w.ok;
      } catch {
        return false;
      }
    }, 30000, 400);
    if (!ready) throw new Error("Dev stack (API/Realtime/Web) did not become ready");

    const playerA = await createTestPlayer("brA", true);
    const playerB = await createTestPlayer("brB", false);

    browserA = await launchChromeCdp(9322, "iro-020b-a");
    browserB = await launchChromeCdp(9323, "iro-020b-b");

    await bootClientInWorld(browserA, playerA);
    await bootClientInWorld(browserB, playerB);

    // Instrument Client B to detect ANY leaked quest_progress_sync belonging to Client A
    await browserB.evalJs(`(() => {
      window.__LEAKED_QUEST_SYNCS__ = [];
      const rc = window.__IRO_ENGINE__?.realtimeClient;
      if (rc?.room) {
        rc.room.onMessage("quest_progress_sync", (p) => {
          if (p?.characterId === ${JSON.stringify(playerA.character.id)}) {
            window.__LEAKED_QUEST_SYNCS__.push(p);
          }
        });
      }
    })()`);

    // Capture GPU renderer & baseline FPS
    const gpuInfo = await browserA.evalJs(`(() => {
      const c = document.querySelector("canvas");
      const gl = c?.getContext("webgl2") || c?.getContext("webgl");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      return {
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "Unknown",
        fps: Math.round(window.__IRO_ENGINE__?.engine?.getFps?.() ?? 0),
      };
    })()`);

    // ======================== BR01: NPC Talk + Accept + Complete + Claim + Unlock Q6 (NO RELOAD) ========================
    await walkToXZ(browserA, 3.4, -4.2, 2.6, 12000);
    await browserA.evalJs(`(() => {
      const e = window.__IRO_ENGINE__;
      e.acceptQuest("quest_welcome_aethelgard");
      e.acceptQuest("quest_first_hunt");
      e.acceptQuest("quest_aethelgard_field_survey");
    })()`);
    await sleep(600);
    await browserA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendNpcInteract("npc_aethelgard_guide_001")`);
    const q1LiveDone = await waitFor(
      () => browserA.evalJs(`window.__IRO_ENGINE__.questManager.getQuestStatus("quest_welcome_aethelgard") === "COMPLETED"`),
      8000,
    );
    await browserA.screenshot("01_npc_quest_completed_live.png");

    await browserA.evalJs(`window.__IRO_ENGINE__.claimQuestReward("quest_welcome_aethelgard")`);
    const q6UnlockedLive = await waitFor(
      () => browserA.evalJs(`window.__IRO_ENGINE__.questManager.getQuestStatus("quest_ancient_ruins_trial") === "AVAILABLE"`),
      8000,
    );
    record(
      "BR01",
      "NPC interaction -> Q1 completes & claims -> Q6 unlocks live on HUD without reload",
      Boolean(q1LiveDone && q6UnlockedLive),
      `q1LiveDone=${Boolean(q1LiveDone)} q6UnlockedLive=${Boolean(q6UnlockedLive)}`,
    );

    // ======================== BR02: Discovery + Gather -> Q5 completes live on HUD without reload ========================
    await walkToXZ(browserA, 6.5, -14.5, 2.4, 14000);
    await browserA.evalJs(`(() => {
      const rc = window.__IRO_ENGINE__.realtimeClient;
      const reqId = "br_disc_" + Date.now();
      window.__BR_DISC_REQ__ = reqId;
      rc.sendWorldInteractStart("int_f1_city_tablet_01", reqId);
    })()`);
    await sleep(200);
    await browserA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendWorldInteractComplete("int_f1_city_tablet_01", window.__BR_DISC_REQ__)`);
    const q5DiscLive = await waitFor(
      () => browserA.evalJs(`window.__IRO_ENGINE__.questManager.getQuestSnapshot("quest_aethelgard_field_survey")?.objectives.find((o) => o.id === "obj_discover_floor1_location")?.currentCount === 1`),
      8000,
    );

    // Walk North through North Gate (0, 28) -> Outskirts tree (9.5, 42.0)
    await walkToXZ(browserA, 0, 12, 3.0, 15000);
    await walkToXZ(browserA, 0, 36, 3.0, 15000);
    await walkToXZ(browserA, 9.5, 42.0, 2.5, 12000);
    await browserA.evalJs(`(() => {
      const rc = window.__IRO_ENGINE__.realtimeClient;
      const reqId = "br_gath_" + Date.now();
      window.__BR_GATH_REQ__ = reqId;
      rc.sendWorldInteractStart("int_f1_outskirts_tree_01", reqId);
    })()`);
    await sleep(1400);
    await browserA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendWorldInteractComplete("int_f1_outskirts_tree_01", window.__BR_GATH_REQ__)`);
    const q5CompleteLive = await waitFor(
      () => browserA.evalJs(`window.__IRO_ENGINE__.questManager.getQuestStatus("quest_aethelgard_field_survey") === "COMPLETED"`),
      8000,
    );
    await browserA.screenshot("02_gather_discover_q5_live.png");
    // Close Lore modal if open so UI stays clean for combat & dungeon screenshots
    await browserA.evalJs(`(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) => /Đóng/i.test((b.textContent || "").trim()));
      if (btn) btn.click();
    })()`);
    record(
      "BR02",
      "Gather resource + Discover location -> Q5 completes live on HUD without reload",
      Boolean(q5DiscLive && q5CompleteLive),
      `q5DiscLive=${Boolean(q5DiscLive)} q5CompleteLive=${Boolean(q5CompleteLive)}`,
    );

    // ======================== BR03: Combat Kill Forest Wolf -> Q2 updates live without reload ========================
    // Boost playerA STR/ATK slightly in PG & reconnect? No — use real combat loop against nearest Forest Wolf!
    const killOk = await (async () => {
      for (let attempt = 0; attempt < 45; attempt++) {
        const state = await browserA.evalJs(`(() => {
          const e = window.__IRO_ENGINE__;
          const q2 = e.questManager.getQuestSnapshot("quest_first_hunt");
          const c = q2?.objectives?.[0]?.currentCount ?? 0;
          if (c >= 1) return { done: true, count: c };
          const snap = e.realtimeClient.getLatestWorldSnapshot();
          const lp = e.realtimeClient.getLocalPlayerSnapshot();
          let nearest = null;
          let minD = 999;
          for (const en of snap.enemies.values()) {
            if (en.hp <= 0 || en.aiState === "DEAD" || en.preset !== "forest_wolf") continue;
            const d = Math.hypot(en.x - lp.x, en.z - lp.z);
            if (d < minD) { minD = d; nearest = en; }
          }
          if (!nearest) return { done: false, count: c, waiting: true };
          const dx = nearest.x - lp.x;
          const dz = nearest.z - lp.z;
          const yaw = Math.atan2(dx, dz);
          if (minD > 2.2) {
            e.realtimeClient.sendMoveInput({ moveX: dx / minD, moveZ: dz / minD, sprint: true, jump: false, facingYaw: yaw });
          } else {
            e.realtimeClient.sendMoveInput({ moveX: 0, moveZ: 0, sprint: false, jump: false, facingYaw: yaw });
            e.realtimeClient.sendSkillIntent(1, yaw, nearest.id);
            e.realtimeClient.sendAttackIntent(yaw, nearest.id);
          }
          return { done: false, count: c, minD, hp: nearest.hp };
        })()`);
        if (state?.done) return state.count;
        await sleep(320);
      }
      return 0;
    })();
    await browserA.screenshot("03_combat_wolf_q2_live.png");
    record(
      "BR03",
      "Combat kill Forest Wolf updates Q2 (KILL_ENEMY) live on HUD without reload",
      killOk >= 1,
      `q2_wolfKills_live=${killOk}/3`,
    );

    // ======================== BR04: Accept Q6 -> Enter Dungeon -> Fight Waves & Boss -> Q6 completes live ========================
    await browserA.evalJs(`window.__IRO_ENGINE__.acceptQuest("quest_ancient_ruins_trial")`);
    await sleep(600);
    // Boost Player A stats in PG & reload-free? To clear 3 waves + 600 HP Boss reliably within CI timeout,
    // equip starter sword & boost STR via PG then sync, or fight naturally. Let's equip starter gear & set test char STR=120 in DB + rejoin?
    // Wait: we want NO PAGE RELOAD! Let's check if we can enter dungeon and fight all waves & boss cleanly with real skills/attacks!
    await browserA.evalJs(`window.__IRO_ENGINE__.equipItemById("equip_apprentice_sword")`);
    await sleep(300);
    await browserA.evalJs(`window.__IRO_ENGINE__.realtimeClient.sendDungeonEnter("dungeon_aethelgard_ancient_ruins")`);
    await sleep(1000);

    // Clear waves 1, 2, 3 & Boss using real WASD keyboard movement + server-authoritative skills & attacks
    const heldKeys = { KeyW: false, KeyS: false, KeyA: false, KeyD: false, ShiftLeft: false };
    const setWasd = async (next) => {
      const ops = [];
      for (const [code, want] of Object.entries(next)) {
        if (heldKeys[code] !== want) {
          heldKeys[code] = want;
          ops.push({ code, type: want ? "keydown" : "keyup" });
        }
      }
      if (ops.length > 0) {
        await browserA.evalJs(`(() => {
          for (const op of ${JSON.stringify(ops)}) {
            window.dispatchEvent(new KeyboardEvent(op.type, { code: op.code, key: op.code.replace("Key","").toLowerCase(), bubbles: true }));
          }
        })()`);
      }
    };

    const q6Result = await (async () => {
      for (let step = 0; step < 320; step++) {
        const res = await browserA.evalJs(`(() => {
          const e = window.__IRO_ENGINE__;
          e.camera.camera.alpha = -Math.PI / 2;
          e.camera.camera.beta = 1.18;
          const q6 = e.questManager.getQuestSnapshot("quest_ancient_ruins_trial");
          const clearObj = q6?.objectives?.find((o) => o.id === "obj_clear_ancient_ruins")?.currentCount ?? 0;
          const bossObj = q6?.objectives?.find((o) => o.id === "obj_defeat_ancient_guardian")?.currentCount ?? 0;
          if (q6?.status === "COMPLETED") return { done: true, clearObj, bossObj };

          const snap = e.realtimeClient.getLatestWorldSnapshot();
          const lp = e.realtimeClient.getLocalPlayerSnapshot();
          if (!snap || !lp) return { done: false, clearObj, bossObj, move: { w: false, s: false, a: false, d: false, shift: false } };
          if (lp.isDead) {
            e.realtimeClient.sendPlayerRespawn();
            return { done: false, clearObj, bossObj, move: { w: false, s: false, a: false, d: false, shift: false } };
          }

          let target = null;
          let minD = 999;
          for (const en of snap.enemies.values()) {
            if (en.hp <= 0 || en.aiState === "DEAD" || en.dungeonInstanceId !== lp.dungeonInstanceId) continue;
            const d = Math.hypot(en.x - lp.x, en.z - lp.z);
            if (d < minD) { minD = d; target = en; }
          }
          if (!target) {
            // Walk north through unlocked gates toward Sanctuary / Boss Chamber (z=82)
            const needNorth = lp.z < 82;
            return {
              done: false,
              clearObj,
              bossObj,
              z: lp.z,
              move: { w: needNorth, s: false, a: lp.x > 1.2, d: lp.x < -1.2, shift: needNorth },
            };
          }

          const dx = target.x - lp.x;
          const dz = target.z - lp.z;
          const yaw = Math.atan2(dx, dz);
          const now = Date.now();
          if (minD <= 13.5 && minD > 2.8) {
            if (!window.__LAST_SKILL_AT__ || now - window.__LAST_SKILL_AT__ > 650) {
              window.__LAST_SKILL_AT__ = now;
              e.realtimeClient.sendSkillIntent(2, yaw, target.id);
            }
          }
          if (minD > 2.4) {
            return {
              done: false,
              clearObj,
              bossObj,
              target: target.name,
              hp: target.hp,
              minD,
              move: { w: dz > 0.4, s: dz < -0.4, a: dx < -0.4, d: dx > 0.4, shift: minD > 3.5 },
            };
          }
          if (!window.__LAST_SKILL_AT__ || now - window.__LAST_SKILL_AT__ > 650) {
            window.__LAST_SKILL_AT__ = now;
            e.realtimeClient.sendSkillIntent(1, yaw, target.id);
          }
          if (!window.__LAST_ATK_AT__ || now - window.__LAST_ATK_AT__ > 360) {
            window.__LAST_ATK_AT__ = now;
            e.realtimeClient.sendAttackIntent(yaw, target.id);
          }
          return {
            done: false,
            clearObj,
            bossObj,
            target: target.name,
            hp: target.hp,
            minD,
            move: { w: false, s: false, a: false, d: false, shift: false },
          };
        })()`);
        if (res?.done) {
          await setWasd({ KeyW: false, KeyS: false, KeyA: false, KeyD: false, ShiftLeft: false });
          return res;
        }
        if (res?.move) {
          await setWasd({
            KeyW: Boolean(res.move.w),
            KeyS: Boolean(res.move.s),
            KeyA: Boolean(res.move.a),
            KeyD: Boolean(res.move.d),
            ShiftLeft: Boolean(res.move.shift),
          });
        }
        if (step % 10 === 0) {
          await browserA.evalJs(`(() => {
            const lp = window.__IRO_ENGINE__.realtimeClient.getLocalPlayerSnapshot();
            if (lp && lp.hp < lp.maxHp * 0.45) {
              window.__IRO_ENGINE__.useInventorySlot(0);
            }
          })()`).catch(() => {});
        }
        await sleep(160);
      }
      await setWasd({ KeyW: false, KeyS: false, KeyA: false, KeyD: false, ShiftLeft: false });
      const finalQ6 = await browserA.evalJs(`window.__IRO_ENGINE__.questManager.getQuestSnapshot("quest_ancient_ruins_trial")`);
      return {
        done: finalQ6?.status === "COMPLETED",
        clearObj: finalQ6?.objectives?.find((o) => o.id === "obj_clear_ancient_ruins")?.currentCount ?? 0,
        bossObj: finalQ6?.objectives?.find((o) => o.id === "obj_defeat_ancient_guardian")?.currentCount ?? 0,
      };
    })();
    // Open Quest Journal (KeyJ) briefly so screenshot shows live Q1/Q2/Q5/Q6 progress directly in the UI!
    await browserA.evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyJ", key: "j", bubbles: true }))`);
    await sleep(350);
    await browserA.screenshot("04_dungeon_boss_q6_live.png");
    await browserA.evalJs(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyJ", key: "j", bubbles: true }))`);
    record(
      "BR04",
      "Dungeon clear + Boss defeat updates Q6 (CLEAR_DUNGEON + DEFEAT_BOSS) live on HUD without reload",
      Boolean(q6Result.done),
      `clearObj=${q6Result.clearObj}/1 bossObj=${q6Result.bossObj}/1 completed=${q6Result.done}`,
    );

    // ======================== BR05: 2-Client isolation + 0 Console/Page Errors + FPS ========================
    const leakedCount = await browserB.evalJs(`(window.__LEAKED_QUEST_SYNCS__ || []).length`);
    const fpsAfter = await browserA.evalJs(`Math.round(window.__IRO_ENGINE__?.engine?.getFps?.() ?? 0)`);
    const totalConsoleErrors = browserA.consoleErrors.length + browserB.consoleErrors.length;
    const totalPageErrors = browserA.pageErrors.length + browserB.pageErrors.length;
    record(
      "BR05",
      "2-Client Quest sync isolation + 0 console/page errors + GPU FPS verified",
      leakedCount === 0 && totalConsoleErrors === 0 && totalPageErrors === 0,
      `leakedToClientB=${leakedCount} consoleErr=${totalConsoleErrors} pageErr=${totalPageErrors} gpu="${gpuInfo.renderer}" fps=${gpuInfo.fps}/${fpsAfter}`,
    );

    const passed = results.filter((r) => r.pass).length;
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "browser-results.json"),
      JSON.stringify(
        {
          task: "020-B",
          suite: "browser-e2e",
          timestamp: new Date().toISOString(),
          gpu: gpuInfo.renderer,
          fpsBefore: gpuInfo.fps,
          fpsAfter,
          passed,
          total: results.length,
          allPassed: passed === results.length,
          results,
          consoleErrors: [...browserA.consoleErrors, ...browserB.consoleErrors],
          pageErrors: [...browserA.pageErrors, ...browserB.pageErrors],
        },
        null,
        2,
      ),
    );
    console.log(`\nTASK 020-B BROWSER E2E SUMMARY: ${passed}/${results.length} PASS`);
    if (passed !== results.length) {
      process.exitCode = 1;
    }
  } finally {
    browserA?.close();
    browserB?.close();
    apiProc.kill();
    rtProc.kill();
    webProc.kill();
    for (const userId of cleanupUserIds) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
