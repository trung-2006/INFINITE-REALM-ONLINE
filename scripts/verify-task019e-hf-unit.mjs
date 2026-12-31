/**
 * TASK 019-E-HF — Deterministic Physics, Negative Terrain, Slope Movement &
 * Server-Authoritative Terrain Compatibility Unit Suite.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const evidenceDir = path.join(root, "docs", "evidence", "task019e-hf");
fs.mkdirSync(evidenceDir, { recursive: true });

const shared = await import("../packages/shared/dist/index.js");
const { ServerPhysicsWorld } = await import("../apps/realtime/dist/simulation/ServerPhysicsWorld.js");
const { MovementSimulation } = await import("../apps/realtime/dist/simulation/MovementSimulation.js");
const { GameSimulation } = await import("../apps/realtime/dist/simulation/GameSimulation.js");
const { GameplayEventBus } = await import("../apps/realtime/dist/events/GameplayEventBus.js");

const results = [];
const check = (id, name, fn) => {
  try {
    const detail = fn();
    results.push({ id, name, status: "PASS", detail: detail ?? "" });
    console.log(`[PASS] ${id} ${name} — ${detail}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, status: "FAIL", detail: msg });
    console.log(`[FAIL] ${id} ${name} — ${msg}`);
  }
};
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

function makeTestPlayer(id, x, z, physics) {
  const y = physics.getGroundHeightAt(x, z, 0);
  return {
    sessionId: id,
    userId: `u_${id}`,
    characterId: `c_${id}`,
    authenticated: false,
    name: id,
    mapId: "floor_01_aethelgard",
    zoneId: "OUTSKIRTS",
    instanceKey: "inst_f1_floor_01_overworld_01",
    dungeonInstanceId: "",
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: 0,
    grounded: true,
    animState: "IDLE",
    baseStats: { str: 10, vit: 10, agi: 10, dex: 10, currentHp: 100, currentMp: 100 },
    equippedItemIds: [],
    equippedSlots: "",
    finalStats: {
      totalStr: 10, totalVit: 10, totalAgi: 10, totalDex: 10,
      maxHp: 100, maxMp: 100, attackDamage: 25, defense: 0,
      attackCooldown: 0.55, critChance: 0.05, critMultiplier: 2,
    },
    hp: 100,
    mp: 100,
    level: 1,
    exp: 0,
    attributePoints: 0,
    gold: 0,
    isDead: false,
    attackCooldownRemaining: 0,
    skillCooldowns: { 1: 0, 2: 0, 3: 0, 4: 0 },
    battleFocusRemaining: 0,
    lastProcessedSeq: 0,
    pendingInput: null,
    jumpQueued: false,
    checkpointTimer: 0,
    joinedAt: Date.now(),
    disconnected: false,
  };
}

const overworldPhysics = ServerPhysicsWorld.createOverworldFloor1();
const dungeonPhysics = ServerPhysicsWorld.createDungeonInstance(false, false);
const moveSim = new MovementSimulation();

// HFU01 — Negative terrain height, positive terrain, fallback & platforms
check("HFU01", "ServerPhysicsWorld supports negative/positive terrain, platforms & dungeon y=0 fallback", () => {
  const posH = overworldPhysics.getGroundHeightAt(56, 58, 10);
  const negDryH = overworldPhysics.getGroundHeightAt(-38, 44, 0);
  const negLakeH = overworldPhysics.getGroundHeightAt(-50, 78, 0);
  const flatH = overworldPhysics.getGroundHeightAt(0, -7, 0);
  const dngPosH = dungeonPhysics.getGroundHeightAt(56, 58, 0);
  const dngNegH = dungeonPhysics.getGroundHeightAt(-38, 44, 0);

  assert(posH > 7.5 && Math.abs(posH - shared.getFloor1TerrainHeightAt(56, 58)) < 1e-6, `positive height mismatch: ${posH}`);
  assert(negDryH < -1.0 && Math.abs(negDryH - shared.getFloor1TerrainHeightAt(-38, 44)) < 1e-6, `negative dry terrain clamped: ${negDryH}`);
  assert(negLakeH < -1.3 && Math.abs(negLakeH - shared.getFloor1TerrainHeightAt(-50, 78)) < 1e-6, `negative lakebed clamped: ${negLakeH}`);
  assert(Math.abs(flatH) < 1e-6, `corridor not flat: ${flatH}`);
  assert(dngPosH === 0 && dngNegH === 0, `dungeon must keep baseGroundY=0, got ${dngPosH}/${dngNegH}`);

  // Walkable platforms still elevate above y=0 terrain
  const step1 = overworldPhysics.getGroundHeightAt(11.5, -16.2, 0.2);
  const shrine = overworldPhysics.getGroundHeightAt(20, 88, 0.2);
  assert(Math.abs(step1 - 0.45) < 1e-6, `overlook_step1 broken: ${step1}`);
  assert(Math.abs(shrine - 0.45) < 1e-6, `mystic_shrine_dais broken: ${shrine}`);

  // Walk smoothly from flat (y=0) down into negative dry terrain (y=-1.10) without floating or clipping
  const p = makeTestPlayer("neg_walk", -26, 44, overworldPhysics);
  let maxErr = 0;
  let minY = p.y;
  let detachedCount = 0;
  for (let i = 0; i < 65; i++) {
    p.pendingInput = { seq: i + 1, moveX: -1, moveZ: 0, sprint: false, jump: false, facingYaw: -Math.PI / 2, clientTimeMs: i * 50 };
    moveSim.stepPlayer(p, overworldPhysics, 0.05);
    const th = shared.getFloor1TerrainHeightAt(p.x, p.z);
    maxErr = Math.max(maxErr, Math.abs(p.y - th));
    minY = Math.min(minY, p.y);
    if (!p.grounded) detachedCount++;
  }
  assert(minY < -0.9, `player did not descend into negative terrain: minY=${minY}`);
  assert(maxErr < 0.06, `player floated or clipped on negative descent: maxErr=${maxErr}`);
  assert(detachedCount === 0, `player detached from ground during valid negative descent: ${detachedCount} ticks`);
  return `pos=${posH.toFixed(2)}m negDry=${negDryH.toFixed(2)}m dng=0.00m walkMinY=${minY.toFixed(2)}m maxErr=${maxErr.toFixed(4)}m detached=0`;
});

// HFU02 — Real slope movement tests (valid uphill, steep > 0.85 blocked, downhill, multi-dir, no stuck velocity, FPS-independent)
check("HFU02", "Real slope movement blocks >0.85 uphill at 20Hz & 120Hz, allows valid uphill/downhill, no stuck velocity", () => {
  // A. Valid uphill (z=42, x=28 -> 38, slope 0.23..0.62)
  const up = makeTestPlayer("uphill", 28, 42, overworldPhysics);
  const startUpY = up.y;
  let maxUpErr = 0;
  for (let i = 0; i < 45; i++) {
    up.pendingInput = { seq: i + 1, moveX: 1, moveZ: 0, sprint: false, jump: false, facingYaw: Math.PI / 2, clientTimeMs: i * 50 };
    moveSim.stepPlayer(up, overworldPhysics, 0.05);
    const th = shared.getFloor1TerrainHeightAt(up.x, up.z);
    maxUpErr = Math.max(maxUpErr, Math.abs(up.y - th));
  }
  assert(up.y - startUpY > 1.0, `valid uphill did not climb: ${startUpY.toFixed(2)} -> ${up.y.toFixed(2)}`);
  assert(maxUpErr < 0.08, `uphill ground error too large: ${maxUpErr}`);

  // B. Valid downhill (reverse back West from current uphill position)
  const startDownY = up.y;
  let downDetached = 0;
  let maxDownErr = 0;
  for (let i = 0; i < 45; i++) {
    up.pendingInput = { seq: 100 + i, moveX: -1, moveZ: 0, sprint: false, jump: false, facingYaw: -Math.PI / 2, clientTimeMs: i * 50 };
    moveSim.stepPlayer(up, overworldPhysics, 0.05);
    const th = shared.getFloor1TerrainHeightAt(up.x, up.z);
    maxDownErr = Math.max(maxDownErr, Math.abs(up.y - th));
    if (!up.grounded) downDetached++;
  }
  assert(startDownY - up.y > 0.9, `valid downhill did not descend: ${startDownY.toFixed(2)} -> ${up.y.toFixed(2)}`);
  assert(downDetached === 0 && maxDownErr < 0.06, `downhill float/clip: detached=${downDetached} err=${maxDownErr}`);

  // C. Steep uphill (>0.85) blocked at BOTH 20Hz AND 120Hz (z=38, x=41 -> 48 where slope reaches 1.14)
  const runSteep = (dt, steps) => {
    const p = makeTestPlayer(`steep_${Math.round(1 / dt)}`, 41, 38, overworldPhysics);
    let maxStepDist = 0;
    for (let i = 0; i < steps; i++) {
      const px = p.x;
      const pz = p.z;
      p.pendingInput = { seq: i + 1, moveX: 1, moveZ: 0, sprint: true, jump: false, facingYaw: Math.PI / 2, clientTimeMs: i * dt * 1000 };
      moveSim.stepPlayer(p, overworldPhysics, dt);
      maxStepDist = Math.max(maxStepDist, Math.hypot(p.x - px, p.z - pz));
    }
    const blockedX = p.x;
    const blockedSlope = shared.getFloor1TerrainSlopeAt(p.x, p.z);
    // D. Immediately reverse West after being blocked -> must NOT have stuck velocity
    for (let i = 0; i < Math.round(0.6 / dt); i++) {
      p.pendingInput = { seq: 1000 + i, moveX: -1, moveZ: 0, sprint: false, jump: false, facingYaw: -Math.PI / 2, clientTimeMs: i * dt * 1000 };
      moveSim.stepPlayer(p, overworldPhysics, dt);
    }
    const reversedDist = blockedX - p.x;
    return { blockedX, blockedSlope, maxStepDist, reversedDist };
  };

  const s20 = runSteep(0.05, 50);
  const s120 = runSteep(1 / 120, 300);
  assert(s20.blockedX < 45.8, `20Hz climbed steep cliff! blockedX=${s20.blockedX}`);
  assert(s120.blockedX < 45.8, `120Hz climbed steep cliff! blockedX=${s120.blockedX}`);
  assert(s20.maxStepDist < 0.5 && s120.maxStepDist < 0.15, `teleport/jitter detected: ${s20.maxStepDist}/${s120.maxStepDist}`);
  assert(s20.reversedDist > 1.8 && s120.reversedDist > 1.8, `stuck velocity after slope block: rev20=${s20.reversedDist} rev120=${s120.reversedDist}`);

  // E. Diagonal approach into cliff slides or stops without climbing steep slope
  const diag = makeTestPlayer("diag_steep", 44.2, 38, overworldPhysics);
  const diagStartH = diag.y;
  const invSqrt2 = Math.SQRT1_2;
  for (let i = 0; i < 30; i++) {
    diag.pendingInput = { seq: i + 1, moveX: invSqrt2, moveZ: invSqrt2, sprint: false, jump: false, facingYaw: Math.PI / 4, clientTimeMs: i * 50 };
    moveSim.stepPlayer(diag, overworldPhysics, 0.05);
  }
  assert(diag.x < 46.0 && diag.y <= diagStartH + 0.6, `diagonal climbed steep cliff: (${diag.x.toFixed(2)}, ${diag.y.toFixed(2)}, ${diag.z.toFixed(2)})`);

  return `uphill=+${(startDownY - startUpY).toFixed(2)}m downhill=-${(startDownY - up.y).toFixed(2)}m(0 detach) blocked20Hz=${s20.blockedX.toFixed(2)} blocked120Hz=${s120.blockedX.toFixed(2)} rev=${s20.reversedDist.toFixed(2)}m`;
});

// HFU03 — Shared terrain formula + water boundary collider parity across FLOOR_01_BOUNDS
check("HFU03", "Server and shared terrain height + water boundary colliders match 100%", () => {
  let maxDiff = 0;
  let sampleCount = 0;
  for (let z = -30; z <= 124; z += 4) {
    for (let x = -64; x <= 64; x += 4) {
      const sh = shared.getFloor1TerrainHeightAt(x, z);
      const srv = overworldPhysics.getTerrainHeightAt(x, z);
      maxDiff = Math.max(maxDiff, Math.abs(sh - srv));
      sampleCount++;
    }
  }
  assert(maxDiff === 0, `server/shared height mismatch: ${maxDiff}`);

  // Water collider blocks walking straight into Mirrowater Lake center (-50, 78, colliderRadius=8.5)
  const wPlayer = makeTestPlayer("water_block", -39, 78, overworldPhysics);
  for (let i = 0; i < 60; i++) {
    wPlayer.pendingInput = { seq: i + 1, moveX: -1, moveZ: 0, sprint: true, jump: false, facingYaw: -Math.PI / 2, clientTimeMs: i * 50 };
    moveSim.stepPlayer(wPlayer, overworldPhysics, 0.05);
  }
  const distFromLakeCenter = Math.hypot(wPlayer.x - (-50), wPlayer.z - 78);
  assert(distFromLakeCenter >= 8.5 + 0.35 - 0.05, `server allowed walking into deep lake! dist=${distFromLakeCenter}`);
  const waterCols = shared.getFloor1WaterBoundaryColliders();
  assert(waterCols.length === 14, `expected 14 shared water colliders, got ${waterCols.length}`);
  return `samples=${sampleCount} maxDiff=0 waterColliders=${waterCols.length} lakeStopDist=${distFromLakeCenter.toFixed(2)}m`;
});

// HFU04 — Two-player authoritative GameSimulation on positive & negative terrain
check("HFU04", "Two-player GameSimulation steps accurately on positive hill and negative valley simultaneously", () => {
  const bus = new GameplayEventBus();
  const sim = new GameSimulation(bus);
  const pA = sim.addGuestPlayer("sess_A", "HillRunner");
  const pB = sim.addGuestPlayer("sess_B", "ValleyRunner");
  // Place in Outskirts starting approach (still server-side sim unit test)
  pA.x = 26; pA.z = 42; pA.y = sim.overworldPhysics.getGroundHeightAt(26, 42, 0);
  pB.x = -26; pB.z = 44; pB.y = sim.overworldPhysics.getGroundHeightAt(-26, 44, 0);

  let maxErrA = 0;
  let maxErrB = 0;
  for (let tick = 1; tick <= 55; tick++) {
    sim.applyMoveInput("sess_A", { seq: tick, moveX: 1, moveZ: 0, sprint: false, jump: false, facingYaw: Math.PI / 2, clientTimeMs: tick * 50 });
    sim.applyMoveInput("sess_B", { seq: tick, moveX: -1, moveZ: 0, sprint: false, jump: false, facingYaw: -Math.PI / 2, clientTimeMs: tick * 50 });
    sim.step(0.05);
    maxErrA = Math.max(maxErrA, Math.abs(pA.y - shared.getFloor1TerrainHeightAt(pA.x, pA.z)));
    maxErrB = Math.max(maxErrB, Math.abs(pB.y - shared.getFloor1TerrainHeightAt(pB.x, pB.z)));
  }
  assert(pA.y > 1.3 && maxErrA < 0.06, `Player A hill failed: y=${pA.y} err=${maxErrA}`);
  assert(pB.y < -0.9 && maxErrB < 0.06, `Player B negative valley failed: y=${pB.y} err=${maxErrB}`);
  return `pA=(${pA.x.toFixed(1)}, y=${pA.y.toFixed(2)}m, err=${maxErrA.toFixed(4)}) pB=(${pB.x.toFixed(1)}, y=${pB.y.toFixed(2)}m, err=${maxErrB.toFixed(4)})`;
});

const passed = results.filter((r) => r.status === "PASS").length;
const report = {
  task: "TASK_019-E-HF",
  suite: "hf-unit-physics-server",
  timestamp: new Date().toISOString(),
  passed,
  failed: results.length - passed,
  total: results.length,
  results,
};
fs.writeFileSync(path.join(evidenceDir, "hf-unit-results.json"), JSON.stringify(report, null, 2));
fs.writeFileSync(
  path.join(evidenceDir, "hf-unit-tests.log"),
  results.map((r) => `${r.id} ${r.status} — ${r.name}: ${r.detail}`).join("\n") + `\n\nTOTAL: ${passed}/${results.length} PASS\n`,
);
console.log(`\nHF UNIT TOTAL: ${passed}/${results.length} PASS`);
process.exit(report.failed === 0 ? 0 : 1);
