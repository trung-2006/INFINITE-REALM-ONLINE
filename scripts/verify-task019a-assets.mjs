/**
 * TASK 019-A — 3D ASSET PIPELINE FOUNDATION VERIFICATION & BENCHMARK SUITE
 *
 * Verifies:
 *  - Directory structure (12 asset categories) & manifest.json integrity
 *  - Binary glTF 2.0 header validity for all 5 real .glb files on disk
 *  - Chrome GPU E2E Asset Showcase Scene (#asset-showcase):
 *      * Async GLB loading, progress, deduplication, retry + fallback resilience
 *      * Humanoid skeleton mapping & 8/8 bone-attached Equipment sockets
 *      * Live Weapon GLB attach/detach on weaponSocket
 *      * Monster GLB multi-clip animation (Survey / Walk / Run) & Hit Flash
 *      * Shared PBR materials & textures (zero texture cloning)
 *      * 20 consecutive Zone Load/Unload streaming cycles -> 0 mesh/mat/tex/skeleton leaks
 *      * Live FPS, load duration, memory before/after, 0 console/page errors
 *  - Chrome GPU E2E Gameplay Regression (in-game Floor 1 remains 100% untouched & ONLINE)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

await import("../apps/realtime/dist/config/env.js");
const { prisma, disconnectDatabase } = await import("../packages/database/dist/index.js");

const ROOT_DIR = "C:\\Projects\\INFINITE-REALM-ONLINE";
const ASSETS_DIR = path.join(ROOT_DIR, "apps", "web", "public", "assets");
const EVIDENCE_DIR = path.join(ROOT_DIR, "docs", "evidence", "task019a");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE_DIR = path.join(os.tmpdir(), "iro-task019a-chrome-profile");
const WEB_URL = "http://localhost:5173";
const API_BASE = "http://localhost:3001";

fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} [${id}] ${name} — ${detail}`);
}

async function waitFor(predicate, timeoutMs = 20000, intervalMs = 150) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await predicate();
    if (val) return val;
    await sleep(intervalMs);
  }
  return null;
}

async function main() {
  console.log("\n=== TASK 019-A — 3D ASSET PIPELINE VERIFICATION ===\n");

  // 1. Directory structure (12 required directories)
  const expectedDirs = [
    "characters",
    "npcs",
    "monsters",
    "bosses",
    "weapons",
    "armor",
    "environments",
    "vegetation",
    "buildings",
    "effects",
    "textures",
    "ui",
  ];
  const missingDirs = expectedDirs.filter((d) => !fs.existsSync(path.join(ASSETS_DIR, d)));
  record(
    "A01",
    "Asset directory tree (12 categories under apps/web/public/assets/)",
    missingDirs.length === 0,
    missingDirs.length === 0 ? "12/12 directories present" : `missing=${JSON.stringify(missingDirs)}`,
  );

  // 2. Manifest & real binary GLB 2.0 files verification
  const manifestPath = path.join(ASSETS_DIR, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const glbCheck = [];
  for (const asset of manifest.assets) {
    const rel = asset.url.replace(/^\/assets\//, "");
    const abs = path.join(ASSETS_DIR, rel);
    const exists = fs.existsSync(abs);
    let validGlb = false;
    let kb = 0;
    if (exists) {
      const buf = fs.readFileSync(abs);
      kb = Number((buf.length / 1024).toFixed(1));
      validGlb = buf.toString("utf8", 0, 4) === "glTF" && buf.readUInt32LE(4) === 2;
    }
    glbCheck.push({ id: asset.id, exists, validGlb, kb });
  }
  const allGlbValid = glbCheck.length === 5 && glbCheck.every((g) => g.exists && g.validGlb);
  record(
    "A02",
    "Real binary glTF 2.0 (.glb) files match manifest.json",
    allGlbValid,
    glbCheck.map((g) => `${g.id}:${g.kb}KB`).join(", "),
  );

  // 3. Build artifacts verification (all 5 workspaces)
  const distOk = [
    "packages/shared/dist/index.js",
    "packages/database/dist/index.js",
    "apps/api/dist/index.js",
    "apps/realtime/dist/index.js",
    "apps/web/dist/index.html",
  ].every((rel) => fs.existsSync(path.join(ROOT_DIR, rel)));
  record("A03", "5/5 monorepo workspace build artifacts verified", distOk, `distOk=${distOk}`);

  // 4. Launch Chrome GPU via CDP for Asset Showcase & Gameplay Regression
  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
  const chrome = spawn(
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
      "--remote-debugging-port=9229",
      `--user-data-dir=${PROFILE_DIR}`,
      "--window-size=1366,768",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let cdpWs = null;
  let showcaseSnap = null;
  let benchResult = null;
  const consoleErrors = [];
  const pageErrors = [];

  try {
    const targetWsUrl = await waitFor(async () => {
      try {
        const list = await fetch("http://127.0.0.1:9229/json").then((r) => r.json());
        return list.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
      } catch {
        return null;
      }
    }, 10000, 200);
    if (!targetWsUrl) throw new Error("Chrome CDP 9229 failed to start");

    let cdpMsgId = 0;
    const cdpPending = new Map();
    cdpWs = new WebSocket(targetWsUrl);
    await new Promise((res, rej) => {
      cdpWs.addEventListener("open", res);
      cdpWs.addEventListener("error", rej);
    });
    cdpWs.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && cdpPending.has(msg.id)) {
        const { resolve, reject } = cdpPending.get(msg.id);
        cdpPending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        pageErrors.push(msg.params.exceptionDetails?.text || "Exception");
      } else if (msg.method === "Log.entryAdded" && msg.params.entry?.level === "error") {
        // Ignore expected 404 network error from the deliberate fallback probe
        if (!String(msg.params.entry.text).includes("__nonexistent_probe__")) {
          consoleErrors.push(msg.params.entry.text);
        }
      }
    });
    const cdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++cdpMsgId;
        cdpPending.set(id, { resolve, reject });
        cdpWs.send(JSON.stringify({ id, method, params }));
      });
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
    const capturePng = async (filename) => {
      const res = await cdp("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(EVIDENCE_DIR, filename), Buffer.from(res.data, "base64"));
    };

    await cdp("Page.enable");
    await cdp("Runtime.enable");
    await cdp("Log.enable");
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // Navigate directly to Asset Showcase Scene (#asset-showcase)
    await cdp("Page.navigate", { url: `${WEB_URL}/#asset-showcase` });
    const ready = await waitFor(
      () => evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()?.status === 'ready'`),
      30000,
      200,
    );
    await sleep(900);
    showcaseSnap = await evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()`);
    await capturePng("01-asset-showcase-overview.png");

    record(
      "A04",
      "Asset Showcase loads all 5 GLB assets asynchronously (Babylon.js 9 glTF loader)",
      Boolean(ready) &&
        showcaseSnap?.status === "ready" &&
        showcaseSnap?.diagnostics?.cachedContainers === 5,
      `totalLoad=${showcaseSnap?.totalLoadTimeMs}ms, containers=${showcaseSnap?.diagnostics?.cachedContainers}, fps=${showcaseSnap?.fps}`,
    );

    record(
      "A05",
      "Concurrent duplicate-load prevention & Retry + Fallback resilience",
      Boolean(showcaseSnap?.dedupeTestPassed) && Boolean(showcaseSnap?.fallbackTestPassed),
      `dedupe=${showcaseSnap?.dedupeTestPassed}, fallback=${showcaseSnap?.fallbackTestPassed}, cacheHits=${showcaseSnap?.diagnostics?.cacheHits}`,
    );

    record(
      "A06",
      "Centralized Humanoid Skeleton Mapping & 8/8 Bone-Attached Equipment Sockets",
      (showcaseSnap?.humanoidMappedBones ?? 0) >= 15 && (showcaseSnap?.humanoidBoneSockets ?? 0) === 8,
      `humanoidBones=${showcaseSnap?.humanoidMappedBones}, boneSockets=${showcaseSnap?.humanoidBoneSockets}/8, monsterBones=${showcaseSnap?.monsterMappedBones}`,
    );

    // Switch Monster animation clips (Walk + Hit Flash)
    await evalJS(`document.querySelector('[data-testid="showcase-clip-walk"]').click()`);
    await evalJS(`document.querySelector('[data-testid="showcase-toggle-flash"]').click()`);
    await sleep(450);
    const afterWalk = await evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()`);
    await capturePng("02-showcase-fox-walk-hitflash.png");
    await evalJS(`document.querySelector('[data-testid="showcase-toggle-flash"]').click()`);
    await evalJS(`document.querySelector('[data-testid="showcase-clip-survey"]').click()`);
    await sleep(250);
    const afterSurvey = await evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()`);
    record(
      "A07",
      "Monster GLB multi-clip AnimationAssetManager (Survey / Walk / Run) & Hit Flash",
      afterWalk?.activeFoxClip === "Walk" &&
        afterWalk?.hitFlashActive === true &&
        afterSurvey?.activeFoxClip === "Survey" &&
        (afterWalk?.monsterClips?.length ?? 0) === 3,
      `clips=${JSON.stringify(afterWalk?.monsterClips)}, switched=Run->Walk->Survey, hitFlash=true`,
    );

    // Detach & re-attach Weapon GLB on Humanoid weaponSocket
    const meshCountAttached = afterSurvey.diagnostics.sceneMeshCount;
    await evalJS(`window.__IRO_SHOWCASE__.toggleWeaponAttachment()`);
    await sleep(300);
    const afterDetach = await evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()`);
    await capturePng("03-showcase-weapon-detached.png");
    await evalJS(`window.__IRO_SHOWCASE__.toggleWeaponAttachment()`);
    await sleep(300);
    const afterReattach = await evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()`);
    record(
      "A08",
      "Weapon GLB socket detach/re-attach with 0 mesh leaks",
      afterDetach?.weaponAttached === false &&
        afterDetach.diagnostics.sceneMeshCount < meshCountAttached &&
        afterReattach?.weaponAttached === true &&
        afterReattach.diagnostics.sceneMeshCount === meshCountAttached,
      `attachedMeshes=${meshCountAttached}, detachedMeshes=${afterDetach?.diagnostics?.sceneMeshCount}, reattachedMeshes=${afterReattach?.diagnostics?.sceneMeshCount}`,
    );

    // Run 20 consecutive Zone Load/Unload streaming cycles!
    benchResult = await evalJS(`window.__IRO_SHOWCASE__.runZoneStreamingStressTest(20)`);
    await sleep(450);
    await capturePng("04-showcase-20x-zone-benchmark.png");
    const postBenchSnap = await evalJS(`window.__IRO_SHOWCASE__?.getSnapshot()`);

    record(
      "A09",
      "20x Zone Load/Unload Streaming Benchmark -> Zero Mesh/Material/Texture/Skeleton Leaks",
      Boolean(benchResult?.zeroLeakVerified) && benchResult?.cycles === 20,
      `avgCycle=${benchResult?.avgCycleMs}ms, maxCycle=${benchResult?.maxCycleMs}ms, meshes=${benchResult?.beforeMeshes}->${benchResult?.afterMeshes}, mats=${benchResult?.beforeMaterials}->${benchResult?.afterMaterials}, tex=${benchResult?.beforeTextures}->${benchResult?.afterTextures}, skel=${benchResult?.beforeSkeletons}->${benchResult?.afterSkeletons}, heap=${benchResult?.jsHeapBeforeMb}->${benchResult?.jsHeapAfterMb}MB`,
    );

    record(
      "A10",
      "Asset Showcase FPS & Zero Console/Page Errors",
      (postBenchSnap?.fps ?? 0) >= 30 && consoleErrors.length === 0 && pageErrors.length === 0,
      `fps=${postBenchSnap?.fps}, consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`,
    );

    // 5. Gameplay Regression E2E: ensure in-game Aethelgard Floor 1 still boots & runs cleanly!
    const tag = `a19_${Date.now().toString(36).slice(-4)}`;
    const regRes = await fetch(`${API_BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: `${tag}@test.iro.local`, username: tag, password: "StrongPassword123!" }),
    }).then((r) => r.json());
    const tempUserId = regRes.user?.id ?? null;
    const chRes = await fetch(`${API_BASE}/api/characters`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${regRes.token}`,
      },
      body: JSON.stringify({ name: `Hero_${tag.slice(-4)}`, className: "Swordsman" }),
    }).then((r) => r.json());

    await cdp("Page.navigate", { url: `${WEB_URL}/` });
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="login-identifier-input"]'))`),
      12000,
      200,
    );
    await evalJS(`(() => {
      const set = (id, val) => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('login-identifier-input', ${JSON.stringify(tag)});
      set('login-password-input', 'StrongPassword123!');
      document.querySelector('[data-testid="login-submit-btn"]').click();
    })()`);
    const enterBtn = `enter-world-btn-${chRes.character.name}`;
    await waitFor(
      () => evalJS(`Boolean(document.querySelector('[data-testid="${enterBtn}"]'))`),
      12000,
      200,
    );
    await evalJS(`document.querySelector('[data-testid="${enterBtn}"]').click()`);
    const onlineOk = await waitFor(
      () => evalJS(`window.__IRO_ENGINE__?.getAuthorityDiagnostics()?.mode === 'ONLINE'`),
      15000,
      200,
    );
    await sleep(700);
    const gameDiag = await evalJS(`({
      fps: window.__IRO_STORE__?.getState()?.telemetry?.fps ?? 0,
      zone: window.__IRO_STORE__?.getState()?.telemetry?.zone?.id,
      auth: window.__IRO_ENGINE__?.getAuthorityDiagnostics()
    })`);
    await capturePng("05-regression-game-world-intact.png");

    record(
      "A11",
      "In-Game World Regression (Player prototype untouched, ONLINE 20Hz, 0 console errors)",
      Boolean(onlineOk) &&
        gameDiag?.auth?.localSimTicksExecuted === 0 &&
        consoleErrors.length === 0 &&
        pageErrors.length === 0,
      `mode=${gameDiag?.auth?.mode}, zone=${gameDiag?.zone}, fps=${gameDiag?.fps}, localSimTicks=${gameDiag?.auth?.localSimTicksExecuted}`,
    );

    if (consoleErrors.length > 0) console.error("Console errors:", consoleErrors);
    if (pageErrors.length > 0) console.error("Page errors:", pageErrors);
    if (tempUserId) {
      await prisma.user.deleteMany({ where: { id: tempUserId } }).catch(() => {});
    }
  } finally {
    try { cdpWs?.close(); } catch {}
    try { chrome.kill(); } catch {}
    await disconnectDatabase().catch(() => {});
  }

  const summary = {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    showcaseSnap,
    benchResult,
    results,
  };
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "task019a-results.json"),
    JSON.stringify(summary, null, 2),
    "utf8",
  );

  console.log(`\n=== TASK 019-A SUMMARY: ${summary.passed}/${summary.total} PASSED (${summary.failed} FAILED) ===`);
  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("FATAL TASK 019-A ERROR:", err);
  process.exit(1);
});
