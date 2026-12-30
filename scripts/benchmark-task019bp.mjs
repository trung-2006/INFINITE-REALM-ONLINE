/**
 * TASK 019-B-P — CHARACTER RENDERING PERFORMANCE BENCHMARK (BEFORE / AFTER)
 *
 * Identical environment, identical 30s warmup + 30s steady-state measurement per scenario:
 *  1. 1 Local Player
 *  2. 1 Local + 1 Remote Player (NEAR, 6/6 gear)
 *  3. 1 Local + 5 Remote Players (6 total, all NEAR in Sanctuary Plaza, Weapon + Chest)
 *  4. 1 Local + 10 Remote Players (11 total: 5 NEAR + 3 MID + 2 FAR)
 *  5. Disconnect all 10 Remote Players -> verify cleanup delta = 0
 *  6. 20x Consecutive Reconnects -> verify 0 resource leaks
 *
 * Measures: Average FPS, 1% Low FPS, Min/Max FPS, Avg/P99 Frame Time (ms),
 * Hardware WebGL2 Draw Calls/frame, Meshes, Active Meshes, Materials, Textures,
 * Skeletons, Skeleton Prepares/frame, Active AnimationGroups, Animation Updates/frame,
 * JS Heap (MB), and Cleanup Delta.
 *
 * Usage:
 *   node scripts/benchmark-task019bp.mjs --phase=before
 *   node scripts/benchmark-task019bp.mjs --phase=after
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import { Client as ColyseusClient } from "@colyseus/sdk";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");
const { REALTIME_ROOM_NAME, SERVER_EVENT_TYPES } = await import(
  "../packages/shared/dist/index.js"
);

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019bp");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";
const WS_URL = "ws://localhost:2567";

const phaseArg = process.argv.find((a) => a.startsWith("--phase="))?.split("=")[1] ?? "before";
const PHASE = phaseArg === "after" ? "after" : "before";
const WARMUP_MS = Number(process.argv.find((a) => a.startsWith("--warmupMs="))?.split("=")[1] ?? 30000);
const MEASURE_MS = Number(process.argv.find((a) => a.startsWith("--measureMs="))?.split("=")[1] ?? 30000);

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${route} -> ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function createTestPlayer(prefix, opts = {}) {
  const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(Math.random() * 900 + 100)}`;
  const username = `bp_${PHASE}_${prefix}_${suffix}`;
  const email = `${username}@iro.test`;
  const password = "Password123!";
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password });
  const token = reg.token;
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `BP_${prefix}_${suffix.slice(-4)}`, className: "Swordsman" },
    token,
  );
  const character = charRes.character;
  if (opts.level && opts.level > 1) {
    await prisma.characterProgression.update({
      where: { characterId: character.id },
      data: { level: opts.level },
    });
  }
  if (opts.pos) {
    await apiJson(
      `/api/characters/${character.id}`,
      "PATCH",
      { zoneId: opts.zoneId ?? "STARTING_CITY", posX: opts.pos.x, posY: 0, posZ: opts.pos.z },
      token,
    );
  }
  return { token, user: reg.user, character };
}

async function launchChromeCdp(port, profileName) {
  const profileDir = path.join(os.tmpdir(), profileName);
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.mkdirSync(profileDir, { recursive: true });

  const proc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--use-gl=angle",
      "--use-angle=d3d11",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--enable-precise-memory-info",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--window-size=1366,768",
      "about:blank",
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
    throw new Error(`Chrome CDP port ${port} failed to start`);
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

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Log.enable");

  const evalJS = async (expression) => {
    const res = await cdp("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  };

  const navigate = async (url) => {
    await cdp("Page.navigate", { url });
    await sleep(400);
  };

  const capturePng = async (filename) => {
    const res = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(res.data, "base64"));
  };

  const close = () => {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
  };

  return { evalJS, navigate, capturePng, consoleErrors, pageErrors, close };
}

async function enterWorld(br, player) {
  await br.navigate(`${WEB_URL}/`);
  await sleep(300);
  await br.evalJS(`sessionStorage.setItem("iro_auth_token", ${JSON.stringify(player.token)})`);
  await br.navigate(`${WEB_URL}/`);

  const clicked = await waitFor(
    () =>
      br.evalJS(`(() => {
        const btns = Array.from(document.querySelectorAll("button"));
        const enterBtn = btns.find((b) => /Vào Thế Giới/i.test(b.textContent || ""));
        if (enterBtn) { enterBtn.click(); return true; }
        return false;
      })()`),
    15000,
    200,
  );
  if (!clicked) throw new Error("Could not find 'Vào Thế Giới' button");

  const onlineReady = await waitFor(
    () =>
      br.evalJS(`(() => {
        const eng = window.__IRO_ENGINE__;
        if (!eng) return false;
        const auth = eng.getAuthorityDiagnostics();
        const pc = eng.getPlayerCharacterDiagnostics();
        if (auth.mode === "DISCONNECTED" && pc.modelType === "gltf") {
          eng.retryRealtimeReconnect();
          return false;
        }
        return auth.mode === "ONLINE" && pc.modelType === "gltf";
      })()`),
    30000,
    400,
  );
  if (!onlineReady) {
    const diag = await br.evalJS(`(() => ({
      hasEngine: Boolean(window.__IRO_ENGINE__),
      auth: window.__IRO_ENGINE__?.getAuthorityDiagnostics?.() ?? null,
      pc: window.__IRO_ENGINE__?.getPlayerCharacterDiagnostics?.() ?? null,
      text: document.body?.innerText?.slice(0, 300) ?? "",
    }))()`).catch(() => null);
    console.error("enterWorld failure diag:", JSON.stringify(diag), "consoleErrors:", br.consoleErrors, "pageErrors:", br.pageErrors);
    throw new Error("GameEngine did not reach ONLINE + gltf");
  }
  await sleep(500);
}

/**
 * Installs a read-only hardware WebGL2 draw-call + Babylon skeleton/animation probe inside Chrome.
 * Does NOT modify gameplay or rendering logic; identical between BEFORE and AFTER runs.
 */
async function installPerfProbe(br) {
  await br.evalJS(`(() => {
    if (window.__IRO_PERF_PROBE__) return true;
    const eng = window.__IRO_ENGINE__;
    const scene = eng.scene;
    const bEngine = eng.engine;
    const gl = bEngine._gl;

    let frameDrawCalls = 0;
    let lastFrameDrawCalls = 0;
    let frameSkelPrepares = 0;
    let lastFrameSkelPrepares = 0;
    let frameAnimEvaluations = 0;
    let lastFrameAnimEvaluations = 0;

    if (gl && !gl.__iroHooked) {
      gl.__iroHooked = true;
      for (const fnName of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
        if (typeof gl[fnName] === "function") {
          const orig = gl[fnName].bind(gl);
          gl[fnName] = function (...args) {
            frameDrawCalls += 1;
            return orig(...args);
          };
        }
      }
    }

    // Track per-frame skeleton.prepare() calls across active skeletons
    const patchedSkeletons = new WeakSet();
    const patchSkeletons = () => {
      for (const sk of scene.skeletons) {
        if (!patchedSkeletons.has(sk)) {
          patchedSkeletons.add(sk);
          const origPrepare = sk.prepare.bind(sk);
          sk.prepare = function (...args) {
            frameSkelPrepares += 1;
            return origPrepare(...args);
          };
        }
      }
    };

    const probe = {
      recording: false,
      frameTimesMs: [],
      drawCallsSamples: [],
      skelPreparesSamples: [],
      animUpdatesSamples: [],
      activeMeshesSamples: [],
      lastTime: performance.now(),
      start() {
        this.frameTimesMs = [];
        this.drawCallsSamples = [];
        this.skelPreparesSamples = [];
        this.animUpdatesSamples = [];
        this.activeMeshesSamples = [];
        this.lastTime = performance.now();
        this.recording = true;
      },
      stop() {
        this.recording = false;
      },
    };

    scene.onBeforeRenderObservable.add(() => {
      patchSkeletons();
      frameDrawCalls = 0;
      frameSkelPrepares = 0;
      let playingGroups = 0;
      for (const ag of scene.animationGroups) {
        if (ag.isPlaying) playingGroups += 1;
      }
      frameAnimEvaluations = playingGroups;
    });

    scene.onAfterRenderObservable.add(() => {
      const now = performance.now();
      const dtMs = now - probe.lastTime;
      probe.lastTime = now;
      lastFrameDrawCalls = frameDrawCalls;
      lastFrameSkelPrepares = frameSkelPrepares;
      lastFrameAnimEvaluations = frameAnimEvaluations;

      if (probe.recording && dtMs > 0 && dtMs < 5000) {
        probe.frameTimesMs.push(dtMs);
        probe.drawCallsSamples.push(lastFrameDrawCalls);
        probe.skelPreparesSamples.push(lastFrameSkelPrepares);
        probe.animUpdatesSamples.push(lastFrameAnimEvaluations);
        probe.activeMeshesSamples.push(scene.getActiveMeshes().length);
      }
    });

    window.__IRO_PERF_PROBE__ = probe;
    return true;
  })()`);
}

async function readResourceSnapshot(br) {
  return br.evalJS(`(() => {
    const eng = window.__IRO_ENGINE__;
    const auth = eng.getAuthorityDiagnostics();
    const pc = eng.getPlayerCharacterDiagnostics();
    const scene = eng.scene;
    const mem = performance.memory ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;
    const sg = eng.worldManager?.getShadowGenerator?.();
    const shadowCasters = sg?.getShadowMap?.()?.renderList?.length ?? 0;
    let playingAnimGroups = 0;
    for (const ag of scene.animationGroups) {
      if (ag.isPlaying) playingAnimGroups += 1;
    }
    const perfDiag = typeof eng.getCharacterPerformanceDiagnostics === "function"
      ? eng.getCharacterPerformanceDiagnostics()
      : null;
    return {
      remotePlayerCount: auth.remotePlayerCount,
      cachedContainers: pc.assetLoader.cachedContainers,
      activeInstances: pc.assetLoader.activeInstances,
      meshes: pc.assetLoader.sceneMeshCount,
      activeMeshes: scene.getActiveMeshes().length,
      materials: pc.assetLoader.sceneMaterialCount,
      textures: pc.assetLoader.sceneTextureCount,
      skeletons: pc.assetLoader.sceneSkeletonCount,
      animationGroups: pc.assetLoader.sceneAnimationGroupCount,
      playingAnimGroups,
      shadowCasters,
      jsHeapMb: mem,
      perfDiag,
    };
  })()`);
}

async function runSteadyStateMeasurement(br, label, warmupMs, measureMs) {
  console.log(`\n[${PHASE.toUpperCase()}] Scenario: ${label}`);
  console.log(`  Warmup ${(warmupMs / 1000).toFixed(0)}s...`);
  await sleep(warmupMs);

  console.log(`  Measuring steady-state ${(measureMs / 1000).toFixed(0)}s...`);
  await br.evalJS(`window.__IRO_PERF_PROBE__.start()`);
  const t0 = performance.now();
  await sleep(measureMs);
  const elapsedSec = (performance.now() - t0) / 1000;
  await br.evalJS(`window.__IRO_PERF_PROBE__.stop()`);

  const stats = await br.evalJS(`(() => {
    const p = window.__IRO_PERF_PROBE__;
    const dts = p.frameTimesMs.slice().sort((a, b) => a - b);
    const n = dts.length;
    if (n === 0) return null;
    const avg = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
    const avgMs = avg(dts);
    const p99Ms = dts[Math.min(n - 1, Math.floor(n * 0.99))];
    const p95Ms = dts[Math.min(n - 1, Math.floor(n * 0.95))];
    const minMs = dts[0];
    const maxMs = dts[n - 1];
    return {
      frames: n,
      avgFrameMs: Number(avgMs.toFixed(2)),
      p95FrameMs: Number(p95Ms.toFixed(2)),
      p99FrameMs: Number(p99Ms.toFixed(2)),
      averageFps: Number((1000 / avgMs).toFixed(1)),
      onePercentLowFps: Number((1000 / p99Ms).toFixed(1)),
      minFps: Number((1000 / maxMs).toFixed(1)),
      maxFps: Number((1000 / minMs).toFixed(1)),
      avgDrawCalls: Number(avg(p.drawCallsSamples).toFixed(1)),
      avgSkelPreparesPerFrame: Number(avg(p.skelPreparesSamples).toFixed(1)),
      avgPlayingAnimGroups: Number(avg(p.animUpdatesSamples).toFixed(1)),
      avgActiveMeshes: Number(avg(p.activeMeshesSamples).toFixed(1)),
    };
  })()`);

  const resources = await readResourceSnapshot(br);
  const result = {
    label,
    warmupSeconds: Number((warmupMs / 1000).toFixed(1)),
    measureSeconds: Number(elapsedSec.toFixed(2)),
    ...stats,
    ...resources,
  };
  console.log(
    `  => Avg FPS: ${result.averageFps} | 1% Low: ${result.onePercentLowFps} | DrawCalls: ${result.avgDrawCalls} | Meshes: ${result.meshes} (active ${result.avgActiveMeshes}) | ShadowCasters: ${result.shadowCasters} | Skels: ${result.skeletons} (prep/f: ${result.avgSkelPreparesPerFrame}) | AnimGrps: ${result.animationGroups} (playing: ${result.avgPlayingAnimGroups}) | Tex: ${result.textures} | Heap: ${result.jsHeapMb}MB`,
  );
  return result;
}

async function spawnRemoteBot(prefix, pos, equipFull6 = false) {
  const zoneId = pos.z >= 30 ? "OUTSKIRTS" : "STARTING_CITY";
  const p = await createTestPlayer(prefix, { level: 2, pos, zoneId });
  await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_apprentice_sword", slot: "WEAPON" }, p.token);
  await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_novice_armor", slot: "CHEST" }, p.token);
  if (equipFull6) {
    await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_novice_helmet", slot: "HELMET" }, p.token);
    await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_leather_gloves", slot: "GLOVES" }, p.token);
    await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_traveler_boots", slot: "BOOTS" }, p.token);
    await apiJson(`/api/characters/${p.character.id}/equipment/equip`, "POST", { itemId: "equip_wolf_fang_necklace", slot: "ACCESSORY" }, p.token);
  }
  const rm = await new ColyseusClient(WS_URL).joinOrCreate(REALTIME_ROOM_NAME, {
    token: p.token,
    characterId: p.character.id,
  });
  rm.onMessage(SERVER_EVENT_TYPES.PARTY_STATE, () => {});
  rm.onMessage(SERVER_EVENT_TYPES.GUILD_PRESENCE_SYNC, () => {});
  return { player: p, room: rm };
}

async function main() {
  const runTimestamp = new Date().toISOString();
  const commitHash = execSync("git rev-parse HEAD", { cwd: ROOT, encoding: "utf8" }).trim();

  console.log(`\n=== TASK 019-B-P CHARACTER RENDERING BENCHMARK (${PHASE.toUpperCase()}) ===`);
  console.log(`Run Timestamp : ${runTimestamp}`);
  console.log(`Git Commit    : ${commitHash}`);
  console.log(`Warmup / Meas : ${WARMUP_MS / 1000}s / ${MEASURE_MS / 1000}s`);

  // Strict Isolation Gate
  const preMetrics = await fetch("http://localhost:2567/metrics").then((r) => r.json());
  if (preMetrics.globalPlayers !== 0) {
    console.error(`[ABORT] globalPlayers=${preMetrics.globalPlayers} (must be 0 before benchmark).`);
    await disconnectDatabase();
    process.exit(1);
  }

  let browser = null;
  const botRooms = [];

  try {
    const localPlayer = await createTestPlayer("local", { level: 2, pos: { x: 0, z: -6.5 } });
    // Equip local player with Weapon + Armor so local player stays full-quality representative
    await apiJson(`/api/characters/${localPlayer.character.id}/equipment/equip`, "POST", { itemId: "equip_apprentice_sword", slot: "WEAPON" }, localPlayer.token);
    await apiJson(`/api/characters/${localPlayer.character.id}/equipment/equip`, "POST", { itemId: "equip_novice_armor", slot: "CHEST" }, localPlayer.token);

    browser = await launchChromeCdp(9255, `iro-bench-019bp-${PHASE}-${Date.now()}`);
    await enterWorld(browser, localPlayer);
    await installPerfProbe(browser);

    // ── Scenario 1: 1 Local Player ──────────────────────────────────────────────────────────
    const s1 = await runSteadyStateMeasurement(browser, "1_local_player", WARMUP_MS, MEASURE_MS);
    await browser.capturePng(`${PHASE}-01-1player.png`);

    // ── Scenario 2: 1 Local + 1 Remote (NEAR, 6/6 gear) ─────────────────────────────────────
    const bot1 = await spawnRemoteBot("r1", { x: 0.0, z: -1.8 }, true);
    botRooms.push(bot1.room);
    await waitFor(
      () =>
        browser.evalJS(`(() => {
          const rps = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers || [];
          return rps.length === 1 && rps[0].modelType === "gltf" && rps[0].attachedVisualSlots.length === 6;
        })()`),
      20000,
      250,
    );
    const s2 = await runSteadyStateMeasurement(browser, "2_players_1local_1remote", WARMUP_MS, MEASURE_MS);
    await browser.capturePng(`${PHASE}-02-2players.png`);

    // ── Scenario 3: 1 Local + 5 Remote (6 total, all NEAR in Plaza) ─────────────────────────
    const nearPos = [
      { x: -3.2, z: -3.0 },
      { x: -1.6, z: -2.2 },
      { x: 1.6, z: -2.2 },
      { x: 3.2, z: -3.0 },
    ];
    for (let i = 0; i < nearPos.length; i++) {
      const b = await spawnRemoteBot(`r${i + 2}`, nearPos[i], false);
      botRooms.push(b.room);
    }
    await waitFor(
      () =>
        browser.evalJS(`(() => {
          const rps = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers || [];
          return rps.length === 5 && rps.every((p) => p.modelType === "gltf" && p.attachedVisualSlots.includes("WEAPON"));
        })()`),
      25000,
      250,
    );
    const s3 = await runSteadyStateMeasurement(browser, "6_players_1local_5remote_near", WARMUP_MS, MEASURE_MS);
    await browser.capturePng(`${PHASE}-03-6players.png`);

    // ── Scenario 4: 1 Local + 10 Remote (11 total: 5 NEAR + 3 MID + 2 FAR) ─────────────────
    const extraPos = [
      // 3 MID (18-26m from local at z=-6.5 -> z=13, 16, 19)
      { x: -2.5, z: 13.5 },
      { x: 0.0, z: 16.5 },
      { x: 2.5, z: 19.5 },
      // 2 FAR (40-48m from local at z=-6.5 -> z=35, 42)
      { x: -2.0, z: 35.0 },
      { x: 2.0, z: 42.0 },
    ];
    for (let i = 0; i < extraPos.length; i++) {
      const b = await spawnRemoteBot(`r${i + 6}`, extraPos[i], false);
      botRooms.push(b.room);
    }
    await waitFor(
      () =>
        browser.evalJS(`(() => {
          const rps = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers || [];
          return rps.length === 10 && rps.every((p) => p.modelType === "gltf");
        })()`),
      30000,
      250,
    );
    const s4 = await runSteadyStateMeasurement(browser, "11_players_1local_10remote_mixed", WARMUP_MS, MEASURE_MS);
    await browser.capturePng(`${PHASE}-04-11players.png`);

    // ── Scenario 5: Disconnect all 10 Remotes & verify cleanup delta ────────────────────────
    for (const rm of botRooms) {
      await rm.leave(true);
    }
    botRooms.length = 0;
    await waitFor(
      () => browser.evalJS(`window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayerCount === 0`),
      15000,
      200,
    );
    await sleep(1000);
    const afterCleanup = await readResourceSnapshot(browser);
    const cleanupDelta = {
      meshesDelta: afterCleanup.meshes - s1.meshes,
      materialsDelta: afterCleanup.materials - s1.materials,
      texturesDelta: afterCleanup.textures - s1.textures,
      skeletonsDelta: afterCleanup.skeletons - s1.skeletons,
      animationGroupsDelta: afterCleanup.animationGroups - s1.animationGroups,
      shadowCastersDelta: afterCleanup.shadowCasters - s1.shadowCasters,
      jsHeapBeforeMb: s1.jsHeapMb,
      jsHeapAfterMb: afterCleanup.jsHeapMb,
    };
    console.log(`\n[${PHASE.toUpperCase()}] Scenario 5 Cleanup Delta:`, JSON.stringify(cleanupDelta));

    // ── Scenario 6: 20 Consecutive Reconnects Leak Check ────────────────────────────────────
    const preReconnect = await readResourceSnapshot(browser);
    let reconnectSuccesses = 0;
    for (let i = 0; i < 20; i++) {
      const ok = await browser.evalJS(`window.__IRO_ENGINE__.retryRealtimeReconnect()`);
      if (ok) reconnectSuccesses += 1;
      await sleep(220);
    }
    await sleep(600);
    const postReconnect = await readResourceSnapshot(browser);
    const reconnect20 = {
      cycles: 20,
      succeeded: reconnectSuccesses,
      meshesDelta: postReconnect.meshes - preReconnect.meshes,
      materialsDelta: postReconnect.materials - preReconnect.materials,
      texturesDelta: postReconnect.textures - preReconnect.textures,
      skeletonsDelta: postReconnect.skeletons - preReconnect.skeletons,
      animationGroupsDelta: postReconnect.animationGroups - preReconnect.animationGroups,
      zeroLeak:
        reconnectSuccesses === 20 &&
        postReconnect.meshes === preReconnect.meshes &&
        postReconnect.materials === preReconnect.materials &&
        postReconnect.textures === preReconnect.textures &&
        postReconnect.skeletons === preReconnect.skeletons &&
        postReconnect.animationGroups === preReconnect.animationGroups,
    };
    console.log(`[${PHASE.toUpperCase()}] Scenario 6 Reconnect 20x:`, JSON.stringify(reconnect20));

    const output = {
      phase: PHASE,
      runTimestamp,
      commitHash,
      warmupSeconds: WARMUP_MS / 1000,
      measureSeconds: MEASURE_MS / 1000,
      consoleErrors: browser.consoleErrors.length,
      pageErrors: browser.pageErrors.length,
      scenarios: {
        onePlayer: s1,
        twoPlayers: s2,
        sixPlayers: s3,
        elevenPlayers: s4,
      },
      afterDisconnectAllRemotes: {
        snapshot: afterCleanup,
        deltaVsOnePlayer: cleanupDelta,
      },
      reconnect20,
    };

    const outPath = path.join(EVIDENCE_DIR, `benchmark-${PHASE}.json`);
    fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
    console.log(`\nSaved ${outPath}`);
  } finally {
    for (const rm of botRooms) {
      try { await rm.leave(true); } catch {}
    }
    if (browser) {
      try { await browser.evalJS(`window.__IRO_ENGINE__?.dispose()`); } catch {}
      browser.close();
    }
    await disconnectDatabase();
  }
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDatabase();
  process.exit(1);
});
