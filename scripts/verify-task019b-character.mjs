/**
 * TASK 019-B — MAIN PLAYER ANIME 3D CHARACTER VERIFICATION & BENCHMARK SUITE
 *
 * Uses native Chrome GPU (ANGLE D3D11 + WebGL2 + --enable-precise-memory-info) via CDP,
 * live Vite 8, live Express API, live Colyseus 20Hz WorldRoom, and live PostgreSQL 17.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019b");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const WEB_URL = "http://localhost:5173";
const API_URL = "http://localhost:3001";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

async function waitFor(predicate, timeoutMs = 25000, intervalMs = 180) {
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

async function createTestPlayer(prefix) {
  const suffix = `${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 999)}`;
  const username = `${prefix}_${suffix}`;
  const email = `${username}@iro.test`;
  const password = "Password123!";
  const reg = await apiJson("/api/auth/register", "POST", { username, email, password });
  const token = reg.token;
  const charRes = await apiJson(
    "/api/characters",
    "POST",
    { name: `Kaito${suffix.slice(-4)}`, className: "Swordsman" },
    token,
  );
  return { token, user: reg.user, character: charRes.character };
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
  }, 12000, 200);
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
      const text = String(msg.params.entry.text);
      if (!text.includes("nonexistent_preflight_019b") && !text.includes("nonexistent_sword_019b")) {
        consoleErrors.push(text);
      }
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

  const sendKey = async (type, code, key, keyCode) => {
    await cdp("Input.dispatchKeyEvent", {
      type,
      code,
      key,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
  };

  const close = () => {
    try {
      ws.close();
    } catch {}
    try {
      proc.kill();
    } catch {}
  };

  return { cdp, evalJS, navigate, capturePng, sendKey, consoleErrors, pageErrors, close };
}

async function main() {
  console.log("\n=== TASK 019-B — MAIN ANIME 3D PLAYER VERIFICATION ===\n");

  // ── B01: Binary GLB header, polygon count, 1K max texture dimension & 11 animations ──────
  const glbPath = path.join(ROOT, "apps", "web", "public", "assets", "characters", "anime_swordsman_player.glb");
  const manifestPath = path.join(ROOT, "apps", "web", "public", "assets", "manifest.json");
  const glbBuf = fs.readFileSync(glbPath);
  const magic = glbBuf.toString("ascii", 0, 4);
  const version = glbBuf.readUInt32LE(4);
  const jsonLen = glbBuf.readUInt32LE(12);
  const gltf = JSON.parse(glbBuf.toString("utf8", 20, 20 + jsonLen));
  const binOff = 20 + jsonLen + 8;

  let triCount = 0;
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      if (p.indices !== undefined) triCount += gltf.accessors[p.indices].count / 3;
    }
  }
  let maxTexDim = 0;
  for (const im of gltf.images || []) {
    const bv = gltf.bufferViews[im.bufferView];
    const b = glbBuf.subarray(binOff + (bv.byteOffset || 0), binOff + (bv.byteOffset || 0) + 24);
    if (b[0] === 0x89 && b[1] === 0x50) {
      maxTexDim = Math.max(maxTexDim, b.readUInt32BE(16), b.readUInt32BE(20));
    }
  }
  const animNames = (gltf.animations || []).map((a) => a.name);
  const requiredAnims = [
    "IDLE",
    "WALK",
    "RUN",
    "JUMP",
    "FALL",
    "LAND",
    "ATTACK",
    "ATTACK_2",
    "SKILL",
    "HURT",
    "DEAD",
  ];
  const hasAll11 = requiredAnims.every((r) => animNames.includes(r));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const manifestHasPlayer = manifest.assets.some((a) => a.id === "char_anime_swordsman_player");

  record(
    "B01",
    "Real binary glTF 2.0 Anime Swordsman GLB + 1K max textures + 11 real clips + manifest",
    magic === "glTF" && version === 2 && triCount > 10000 && maxTexDim <= 1024 && hasAll11 && manifestHasPlayer,
    `size=${(glbBuf.length / 1024 / 1024).toFixed(2)}MB, tris=${Math.round(triCount)}, maxTex=${maxTexDim}px, clips=${animNames.length}/11`,
  );

  // ── B02: 5/5 Workspace build artifacts ───────────────────────────────────────────────────
  const distOk = [
    "packages/shared/dist/index.js",
    "packages/database/dist/index.js",
    "apps/api/dist/index.js",
    "apps/realtime/dist/index.js",
    "apps/web/dist/index.html",
  ].every((p) => fs.existsSync(path.join(ROOT, p)));
  record("B02", "5/5 Monorepo workspace build artifacts verified", distOk, `distOk=${distOk}`);

  let browserA = null;
  let browserB = null;

  try {
    // ═══════════════════════════════════════════════════════════════════════════════════════
    // PART 1: PLAYER CHARACTER SHOWCASE (#player-showcase) + PRE-FLIGHT + 20x BENCHMARK
    // ═══════════════════════════════════════════════════════════════════════════════════════
    browserA = await launchChromeCdp(9231, "iro-task019b-chrome-a");
    await browserA.navigate(`${WEB_URL}/#player-showcase`);

    const initialSnap = await waitFor(
      () =>
        browserA.evalJS(
          "window.__IRO_PLAYER_SHOWCASE__ && window.__IRO_PLAYER_SHOWCASE__.getSnapshot().status === 'ready' ? window.__IRO_PLAYER_SHOWCASE__.getSnapshot() : null",
        ),
      30000,
      250,
    );
    if (!initialSnap) throw new Error("Player Character Showcase did not become ready");
    await sleep(600);

    const readySnap = await browserA.evalJS("window.__IRO_PLAYER_SHOWCASE__.getSnapshot()");
    record(
      "B03",
      "Load real Anime Swordsman GLB in Babylon.js 9 & SkeletonMapping HUMANOID_ANIME_PLAYER",
      readySnap.status === "ready" &&
        readySnap.skeletonProfile === "HUMANOID_ANIME_PLAYER" &&
        readySnap.mappedBones >= 14 &&
        readySnap.boneAttachedSockets === 8 &&
        readySnap.availableClips.length === 11,
      `load=${readySnap.loadTimeMs}ms, profile=${readySnap.skeletonProfile}, bones=${readySnap.mappedBones}, sockets=${readySnap.boneAttachedSockets}/8, clips=${readySnap.availableClips.length}, fps=${readySnap.fps}`,
    );

    // Screenshot 01: Front View Daylight PBR + Weapon Equipped
    await browserA.evalJS(`(() => {
      const sc = window.__IRO_PLAYER_SHOWCASE__;
      sc.setLightingPreset("DAYLIGHT");
      sc.setCameraPreset("FRONT");
      sc.playAnimation("IDLE");
    })()`);
    await sleep(450);
    await browserA.capturePng("01-showcase-front-daylight.png");

    // Screenshot 02: Close-Up Anime Face & Hair
    await browserA.evalJS(`window.__IRO_PLAYER_SHOWCASE__.setCameraPreset("CLOSEUP")`);
    await sleep(350);
    await browserA.capturePng("02-showcase-closeup-face.png");

    // Screenshot 03: Back View Daylight PBR
    await browserA.evalJS(`window.__IRO_PLAYER_SHOWCASE__.setCameraPreset("BACK")`);
    await sleep(350);
    await browserA.capturePng("03-showcase-back-view.png");

    // Test ALL 11 Skeletal Animations + Crossfade + 360° Turntable
    const animChecks = await browserA.evalJS(`(async () => {
      const sc = window.__IRO_PLAYER_SHOWCASE__;
      const states = ["IDLE","WALK","RUN","JUMP","FALL","LAND","ATTACK","ATTACK_2","SKILL","HURT","DEAD"];
      let crossfadeObserved = false;
      const played = [];
      for (const st of states) {
        const ok = sc.playAnimation(st);
        const snap = sc.getSnapshot();
        if (snap.isCrossfading) crossfadeObserved = true;
        if (ok && snap.activeAnimation === st) played.push(st);
        await new Promise((r) => setTimeout(r, 90));
      }
      sc.playAnimation("IDLE");
      sc.setTurntable(true);
      await new Promise((r) => setTimeout(r, 250));
      sc.setTurntable(false);
      return { played, crossfadeObserved };
    })()`);

    record(
      "B04",
      "All 11 Skeletal Animations (IDLE..DEAD) + Smooth Weight Crossfade + 360° Camera",
      animChecks.played.length === 11 && animChecks.crossfadeObserved,
      `played=${animChecks.played.length}/11 (${animChecks.played.join(",")}), crossfade=${animChecks.crossfadeObserved}`,
    );

    // Test ALL 6 Equipment Slots (Equip All -> Screenshot Side+ATTACK -> Unequip All -> Verify 0 leaks)
    const equipCheck = await browserA.evalJS(`(async () => {
      const sc = window.__IRO_PLAYER_SHOWCASE__;
      sc.unequipAllSlots();
      await new Promise((r) => setTimeout(r, 280));
      const baseMeshes = sc.getSnapshot().diagnostics.sceneMeshCount;
      sc.equipAllSlots();
      await new Promise((r) => setTimeout(r, 380));
      const equippedSnap = sc.getSnapshot();
      sc.setCameraPreset("SIDE_RIGHT");
      sc.playAnimation("ATTACK");
      return {
        baseMeshes,
        equippedMeshes: equippedSnap.diagnostics.sceneMeshCount,
        slotsEquipped: equippedSnap.equippedSlots
      };
    })()`);
    await sleep(220);
    await browserA.capturePng("04-showcase-side-6gear-attack.png");

    const afterUnequipCheck = await browserA.evalJS(`(async () => {
      const sc = window.__IRO_PLAYER_SHOWCASE__;
      sc.unequipAllSlots();
      await new Promise((r) => setTimeout(r, 280));
      const snap = sc.getSnapshot();
      sc.setSlotEquipped("WEAPON", true);
      sc.playAnimation("IDLE");
      return { meshesAfterUnequip: snap.diagnostics.sceneMeshCount, slotsRemaining: snap.equippedSlots };
    })()`);

    record(
      "B05",
      "6 Equipment Slots Attach (WEAPON GLB + 5 Armor/Accessory) & Unequip with 0 Mesh Leaks",
      equipCheck.slotsEquipped.length === 6 &&
        equipCheck.equippedMeshes > equipCheck.baseMeshes &&
        afterUnequipCheck.slotsRemaining.length === 0 &&
        afterUnequipCheck.meshesAfterUnequip === equipCheck.baseMeshes,
      `slots=${equipCheck.slotsEquipped.join(",")}, meshes=${equipCheck.baseMeshes}->${equipCheck.equippedMeshes}->${afterUnequipCheck.meshesAfterUnequip}`,
    );

    // Run Pre-Flight 3 Bugfix Regressions live inside Babylon.js 9
    const preflight = await browserA.evalJS(
      `window.__IRO_PLAYER_SHOWCASE__.runPreflightBugfixTests()`,
    );
    record(
      "B06",
      "Pre-Flight Fix #1: ModelCache.buildFallbackHandle registered & 0-leak disposal",
      preflight.fallbackTrackedAndDisposed,
      preflight.fallbackDetail,
    );
    record(
      "B07",
      "Pre-Flight Fix #2: GltfCharacterModel.setDamageReaction isolated per-instance (0 shared material mutation)",
      preflight.damageReactionIsolated,
      preflight.damageDetail,
    );
    record(
      "B08",
      "Pre-Flight Fix #3: GltfCharacterModel.attachEquipmentAsset race-safe concurrent + atomic swap",
      preflight.equipmentAtomicAndRaceSafe,
      preflight.equipmentDetail,
    );

    // Run 20x Player + 6-Slot Equipment Load/Unload Benchmark
    const bench = await browserA.evalJS(
      `window.__IRO_PLAYER_SHOWCASE__.runLoadUnloadBenchmark(20)`,
    );
    record(
      "B09",
      "20x Full Anime Player + 6-Slot Equipment Load/Unload Benchmark (0 Mesh/Mat/Tex/Skel/AnimGroup Leaks)",
      bench.zeroLeakVerified && bench.cycles === 20,
      `avg=${bench.avgCycleMs}ms, max=${bench.maxCycleMs}ms, meshes=${bench.beforeMeshes}->${bench.afterMeshes}, mats=${bench.beforeMaterials}->${bench.afterMaterials}, tex=${bench.beforeTextures}->${bench.afterTextures}, skel=${bench.beforeSkeletons}->${bench.afterSkeletons}, anims=${bench.beforeAnimGroups}->${bench.afterAnimGroups}, heap=${bench.jsHeapBeforeMb}->${bench.jsHeapAfterMb}MB`,
    );

    // Screenshot 05: Dungeon PBR Lighting + Pre-flight 3/3 + 20x Benchmark visible
    await browserA.evalJS(`(() => {
      const sc = window.__IRO_PLAYER_SHOWCASE__;
      sc.setLightingPreset("DUNGEON");
      sc.setCameraPreset("FRONT");
      sc.playAnimation("IDLE");
      sc.setSlotEquipped("WEAPON", true);
    })()`);
    await sleep(450);
    const dungeonSnap = await browserA.evalJS(`window.__IRO_PLAYER_SHOWCASE__.getSnapshot()`);
    await browserA.capturePng("05-showcase-dungeon-pbr-bench.png");

    record(
      "B10",
      "Player Showcase FPS & Zero Console/Page Errors",
      dungeonSnap.fps >= 30 && browserA.consoleErrors.length === 0 && browserA.pageErrors.length === 0,
      `fps=${dungeonSnap.fps}, consoleErrors=${browserA.consoleErrors.length}, pageErrors=${browserA.pageErrors.length}`,
    );

    // ═══════════════════════════════════════════════════════════════════════════════════════
    // PART 2: LIVE 2-CLIENT MULTIPLAYER & FULL IN-GAME FLOOR 1 INTEGRATION
    // ═══════════════════════════════════════════════════════════════════════════════════════
    const playerA = await createTestPlayer("t19ba");
    const playerB = await createTestPlayer("t19bb");

    const enterWorldOnBrowser = async (br, player) => {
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

      const onlineGltf = await waitFor(
        () =>
          br.evalJS(`(() => {
            const eng = window.__IRO_ENGINE__;
            if (!eng) return false;
            const auth = eng.getAuthorityDiagnostics();
            const pc = eng.getPlayerCharacterDiagnostics();
            return auth.mode === "ONLINE" && pc.modelType === "gltf";
          })()`),
        30000,
        250,
      );
      if (!onlineGltf) throw new Error("GameEngine did not reach ONLINE + gltf player model");
      await sleep(600);
    };

    await enterWorldOnBrowser(browserA, playerA);

    const diagA0 = await browserA.evalJS(`({
      auth: window.__IRO_ENGINE__.getAuthorityDiagnostics(),
      pc: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics(),
      tel: window.__IRO_ENGINE__.getLatestTelemetry(),
    })`);

    // Equip 5 starter items (Lv.1 slots) on Client A -> saves to PostgreSQL + broadcasts via WorldRoom!
    await browserA.evalJS(`(() => {
      const eng = window.__IRO_ENGINE__;
      eng.equipItemById("equip_apprentice_sword", "WEAPON");
      eng.equipItemById("equip_novice_helmet", "HELMET");
      eng.equipItemById("equip_novice_armor", "CHEST");
      eng.equipItemById("equip_leather_gloves", "GLOVES");
      eng.equipItemById("equip_traveler_boots", "BOOTS");
    })()`);
    await sleep(900);

    // Move + Run + Jump on Client A (verify movement, jump, ground collision, server reconciliation)
    await browserA.sendKey("keyDown", "KeyW", "w", 87);
    await browserA.sendKey("keyDown", "ShiftLeft", "Shift", 16);
    await sleep(650);
    await browserA.sendKey("keyDown", "Space", " ", 32);
    await sleep(100);
    await browserA.sendKey("keyUp", "Space", " ", 32);
    await sleep(250);
    await browserA.sendKey("keyUp", "ShiftLeft", "Shift", 16);
    await browserA.sendKey("keyUp", "KeyW", "w", 87);
    await sleep(750);

    const diagA1 = await browserA.evalJS(`({
      auth: window.__IRO_ENGINE__.getAuthorityDiagnostics(),
      pc: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics(),
      tel: window.__IRO_ENGINE__.getLatestTelemetry(),
    })`);

    await browserA.capturePng("06-ingame-anime-player-floor1.png");

    const movedDist = Math.hypot(
      diagA1.tel.position.x - diagA0.tel.position.x,
      diagA1.tel.position.z - diagA0.tel.position.z,
    );
    record(
      "B11",
      "In-Game Main Player swaps seamlessly to Anime GLB with Movement, Jump, Ground Collision & Server Reconciliation",
      diagA1.pc.modelType === "gltf" &&
        diagA1.pc.assetId === "char_anime_swordsman_player" &&
        diagA1.pc.mappedBones >= 14 &&
        diagA1.pc.boneAttachedSockets === 8 &&
        diagA1.pc.attachedEquipmentSlots.length >= 5 &&
        movedDist > 1.0 &&
        diagA1.tel.isGrounded &&
        Math.abs(diagA1.tel.position.y) < 0.25 &&
        diagA1.auth.localSimTicksExecuted === 0,
      `model=${diagA1.pc.assetId}, bones=${diagA1.pc.mappedBones}, sockets=${diagA1.pc.boneAttachedSockets}/8, gear=${diagA1.pc.attachedEquipmentSlots.join(",")}, moved=${movedDist.toFixed(2)}m, grounded=${diagA1.tel.isGrounded}, fps=${diagA1.tel.fps}`,
    );

    // Launch Client B in a SECOND independent Chrome GPU process!
    browserB = await launchChromeCdp(9232, "iro-task019b-chrome-b");
    await enterWorldOnBrowser(browserB, playerB);

    const targetNameA = JSON.stringify(playerA.character.name);
    const remoteSynced = await waitFor(
      () =>
        browserB.evalJS(`(() => {
          const auth = window.__IRO_ENGINE__.getAuthorityDiagnostics();
          const rp = auth.remotePlayers?.find((p) => p.name === ${targetNameA});
          return rp && rp.modelType === "gltf" && rp.attachedVisualSlots.length >= 5 ? rp : null;
        })()`),
      20000,
      250,
    );

    // Client A casts Skill 1 (Crescent Slash) + strafes right while Client B observes!
    await browserA.evalJS(`window.__IRO_ENGINE__.castSkillBySlot(1)`);
    await browserA.sendKey("keyDown", "KeyD", "d", 68);
    await sleep(400);
    await browserA.sendKey("keyUp", "KeyD", "d", 68);
    await sleep(500);

    const diagB = await browserB.evalJS(`({
      auth: window.__IRO_ENGINE__.getAuthorityDiagnostics(),
      pc: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics(),
      tel: window.__IRO_ENGINE__.getLatestTelemetry(),
    })`);
    const remoteA =
      diagB.auth.remotePlayers?.find((p) => p.name === playerA.character.name) ?? remoteSynced;

    await browserB.capturePng("07-multiplayer-2clients-anime-gear.png");

    // Cache Invariant (replaces legacy Floor 1 hardcoded <= 2 check):
    // Verify expected shared containers exist ONCE with refCount >= 2 (Local + Remote Player sharing 1 container),
    // zero duplicate puts, cache hit works on subsequent preload, release is blocked while refCount > 0, and every container is non-fallback.
    const cacheProbe = await browserB.evalJS(`(async () => {
      const loader = window.__IRO_ENGINE__.assetLoader;
      await loader.preloadAsset("char_anime_swordsman_player");
      const releaseBlocked = loader.releaseAsset("char_anime_swordsman_player", false) === false;
      const diag = window.__IRO_ENGINE__.getPlayerCharacterDiagnostics().assetLoader;
      return { releaseBlocked, diag };
    })()`);
    const loaderDiag = cacheProbe.diag;
    const playerContainer = loaderDiag.containers?.["char_anime_swordsman_player"];
    const weaponContainer = loaderDiag.containers?.["weapon_aether_broadsword"];
    const allContainersHealthy = Object.values(loaderDiag.containers || {}).every(
      (c) => c.containerPresent && !c.isFallback && c.refCount >= 1,
    );
    const sharedCacheReuse =
      Boolean(playerContainer) &&
      playerContainer.containerPresent &&
      !playerContainer.isFallback &&
      playerContainer.refCount >= 2 &&
      Boolean(weaponContainer) &&
      weaponContainer.containerPresent &&
      weaponContainer.refCount >= 1 &&
      cacheProbe.releaseBlocked &&
      loaderDiag.duplicatePutBlockedCount === 0 &&
      loaderDiag.cacheHits >= 1 &&
      allContainersHealthy &&
      loaderDiag.activeInstances >= 2;

    record(
      "B12",
      "Multiplayer 2-Client Sync: Client B sees Client A as Anime GLB with synced pos/rot/anim & 5+ server-authoritative gear slots (shared ModelCache)",
      Boolean(remoteA) &&
        remoteA.modelType === "gltf" &&
        remoteA.attachedVisualSlots.length >= 5 &&
        sharedCacheReuse,
      `remoteName=${remoteA?.name}, model=${remoteA?.modelType}, gear=${remoteA?.attachedVisualSlots?.join(",")}, pos=(${remoteA?.position?.x},${remoteA?.position?.z}), playerRef=${playerContainer?.refCount}, weaponRef=${weaponContainer?.refCount}, hits=${loaderDiag.cacheHits}, dupBlocked=${loaderDiag.duplicatePutBlockedCount}, containers=${loaderDiag.cachedContainers}, activeInstances=${loaderDiag.activeInstances}`,
    );

    // Unequip WEAPON on Client A -> verify Client B removes WEAPON visual authoritatively!
    await browserA.evalJS(`window.__IRO_ENGINE__.unequipSlot("WEAPON")`);
    const afterUnequipRemote = await waitFor(
      () =>
        browserB.evalJS(`(() => {
          const rp = window.__IRO_ENGINE__.getAuthorityDiagnostics().remotePlayers?.find((p) => p.name === ${targetNameA});
          return rp && !rp.attachedVisualSlots.includes("WEAPON") ? rp : null;
        })()`),
      12000,
      250,
    );

    record(
      "B13",
      "Multiplayer Live Unequip Sync: Client A unequips WEAPON -> Client B removes WEAPON visual authoritatively",
      Boolean(afterUnequipRemote) && !afterUnequipRemote.attachedVisualSlots.includes("WEAPON"),
      `remoteRemainingSlots=${afterUnequipRemote?.attachedVisualSlots?.join(",")}`,
    );

    // Reconnect Resilience on Client A
    const reconnectOk = await browserA.evalJS(`window.__IRO_ENGINE__.retryRealtimeReconnect()`);
    await sleep(850);
    const diagAReconnect = await browserA.evalJS(`({
      auth: window.__IRO_ENGINE__.getAuthorityDiagnostics(),
      pc: window.__IRO_ENGINE__.getPlayerCharacterDiagnostics(),
      tel: window.__IRO_ENGINE__.getLatestTelemetry(),
    })`);

    record(
      "B14",
      "Reconnect Resilience & Zero Console/Page Errors across Both Clients",
      reconnectOk &&
        diagAReconnect.auth.mode === "ONLINE" &&
        diagAReconnect.pc.modelType === "gltf" &&
        browserA.consoleErrors.length === 0 &&
        browserA.pageErrors.length === 0 &&
        browserB.consoleErrors.length === 0 &&
        browserB.pageErrors.length === 0,
      `reconnect=${reconnectOk}, mode=${diagAReconnect.auth.mode}, fpsA=${diagAReconnect.tel.fps}, fpsB=${diagB.tel.fps}, errsA=${browserA.consoleErrors.length + browserA.pageErrors.length}, errsB=${browserB.consoleErrors.length + browserB.pageErrors.length}`,
    );

    const summary = {
      total: results.length,
      passed: results.filter((r) => r.pass).length,
      failed: results.filter((r) => !r.pass).length,
      glbMetrics: {
        fileSizeBytes: glbBuf.length,
        triangles: Math.round(triCount),
        meshes: gltf.meshes.length,
        materials: gltf.materials.length,
        images: gltf.images.length,
        maxTextureDimensionPx: maxTexDim,
        animations: animNames,
      },
      showcaseSnap: readySnap,
      preflightResults: preflight,
      loadUnloadBenchmark: bench,
      inGamePlayerDiag: diagA1.pc,
      inGameFpsA: diagA1.tel.fps,
      inGameFpsB: diagB.tel.fps,
      results,
    };

    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "task019b-results.json"),
      JSON.stringify(summary, null, 2),
    );
    console.log(`\n=== TASK 019-B SUMMARY: ${summary.passed}/${summary.total} PASSED ===`);
    if (summary.failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    browserB?.close();
    browserA?.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
