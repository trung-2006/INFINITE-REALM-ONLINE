import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const evidenceDir = path.join(root, "docs", "evidence", "task019e");
fs.mkdirSync(evidenceDir, { recursive: true });

const shared = await import("../packages/shared/dist/index.js");
const { TerrainHeightProvider } = await import("../apps/web/src/game/terrain/TerrainHeightProvider.ts");
const { generateTerrainChunkGeometry } = await import("../apps/web/src/game/terrain/TerrainGenerator.ts");
const { TerrainDisposalManager } = await import("../apps/web/src/game/terrain/TerrainDisposalManager.ts");

const results = [];
const check = (id, name, fn) => {
  try {
    const detail = fn();
    results.push({ id, name, status: "PASS", detail: detail ?? "" });
  } catch (err) {
    results.push({ id, name, status: "FAIL", detail: err instanceof Error ? err.message : String(err) });
  }
};
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const provider = new TerrainHeightProvider(shared.FLOOR_01_TERRAIN_SEED);

// TT01 — Deterministic seed
check("TT01", "Deterministic seed produces identical terrain", () => {
  const pts = [[0, 0], [55, 42], [-60, 95], [70, 130], [30, 58]];
  for (const [x, z] of pts) {
    const a = shared.getFloor1TerrainHeightAt(x, z, 1019);
    const b = shared.getFloor1TerrainHeightAt(x, z, 1019);
    const c = provider.getHeightAt(x, z);
    assert(a === b && a === c, `Mismatch at ${x},${z}: ${a} vs ${b} vs ${c}`);
  }
  const seedA = shared.getFloor1TerrainHeightAt(60, 50, 1019);
  const seedB = shared.getFloor1TerrainHeightAt(60, 50, 2020);
  assert(Math.abs(seedA - seedB) > 0.01, "Different seeds must differ");
  return "identical across calls + provider; alternate seed differs";
});

// TT02 — Height sampling
check("TT02", "Height sampling spans real elevation while gameplay corridor is flat", () => {
  let min = Infinity;
  let max = -Infinity;
  for (let z = -60; z <= 156; z += 4) {
    for (let x = -92; x <= 92; x += 4) {
      const h = shared.getFloor1TerrainHeightAt(x, z);
      min = Math.min(min, h);
      max = Math.max(max, h);
    }
  }
  assert(min < -1.5, `min height too shallow: ${min}`);
  assert(max > 6, `max height too low: ${max}`);
  for (const [x, z] of [[0, -7], [0, 39], [0, 75], [0, 111], [20, 88], [-13.8, 52]]) {
    assert(Math.abs(provider.getHeightAt(x, z)) < 0.001, `Corridor point ${x},${z} not flat`);
  }
  return `range [${min.toFixed(2)}, ${max.toFixed(2)}]m; corridor flat`;
});

// TT03 — Chunk boundary continuity
check("TT03", "Adjacent chunk boundaries share identical heights (no seams)", () => {
  const layers = shared.FLOOR_01_MATERIAL_LAYERS_BY_PROFILE.EMERALD_OUTSKIRTS;
  const left = generateTerrainChunkGeometry(0, 32, 32, 17, 1019, layers);
  const right = generateTerrainChunkGeometry(32, 32, 32, 17, 1019, layers);
  let maxDiff = 0;
  for (let r = 0; r < 17; r++) {
    const leftIndex = (r * 17 + 16) * 3 + 1;
    const rightIndex = (r * 17 + 0) * 3 + 1;
    maxDiff = Math.max(maxDiff, Math.abs(left.positions[leftIndex] - right.positions[rightIndex]));
    assert(left.positions[leftIndex * 1 - 1] === 32 && right.positions[rightIndex - 1] === 32, "boundary X mismatch");
  }
  assert(maxDiff < 1e-9, `boundary height diff ${maxDiff}`);
  return `max edge height diff ${maxDiff}`;
});

// TT04 — Normal generation
check("TT04", "Generated chunk normals are unit-length and point upward", () => {
  const layers = shared.FLOOR_01_MATERIAL_LAYERS_BY_PROFILE.EMERALD_OUTSKIRTS;
  const geom = generateTerrainChunkGeometry(0, 32, 32, 17, 1019, layers);
  let minY = Infinity;
  for (let i = 0; i < geom.vertexCount; i++) {
    const nx = geom.normals[i * 3];
    const ny = geom.normals[i * 3 + 1];
    const nz = geom.normals[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz);
    assert(Math.abs(len - 1) < 0.02, `normal length ${len} at ${i}`);
    assert(ny > 0.15, `normal points downward at ${i}: ${ny}`);
    minY = Math.min(minY, ny);
  }
  return `vertices ${geom.vertexCount}, triangles ${geom.triangleCount}, min normal Y ${minY.toFixed(3)}`;
});

// TT05 — LOD transitions
check("TT05", "LOD distance thresholds return expected levels", () => {
  assert(shared.getFloor1TerrainLodLevel(0) === 0, "0m should be LOD0");
  assert(shared.getFloor1TerrainLodLevel(72) === 0, "72m should be LOD0");
  assert(shared.getFloor1TerrainLodLevel(73) === 1, "73m should be LOD1");
  assert(shared.getFloor1TerrainLodLevel(150) === 1, "150m should be LOD1");
  assert(shared.getFloor1TerrainLodLevel(151) === 2, "151m should be LOD2");
  return "LOD0 <=72m, LOD1 <=150m, LOD2 >150m";
});

// TT06 — Material layer selection
check("TT06", "All 8 material layers are used and match profile constraints", () => {
  const counts = {};
  let invalid = 0;
  for (let z = -60; z <= 156; z += 4) {
    for (let x = -92; x <= 92; x += 4) {
      const layer = shared.selectFloor1TerrainLayer(x, z);
      counts[layer] = (counts[layer] ?? 0) + 1;
      const profile = shared.getFloor1TerrainMaterialProfile(x, z);
      const allowed = shared.FLOOR_01_MATERIAL_LAYERS_BY_PROFILE[profile];
      if (!allowed.includes(layer)) invalid++;
    }
  }
  for (const layer of ["grass", "dirt", "rock", "limestone", "sand", "gravel", "wet_soil", "riverbed"]) {
    assert((counts[layer] ?? 0) > 0, `layer ${layer} never used`);
  }
  assert(invalid === 0, `${invalid} samples violated profile layer rules`);
  const steep = shared.getFloor1TerrainSampleAt(74, 46);
  const steepLayer = shared.selectFloor1TerrainLayer(74, 46);
  return `counts ${JSON.stringify(counts)}; sample(74,46) slope ${steep.slope.toFixed(2)} => ${steepLayer}`;
});

// TT07 — Collider / water boundary accuracy
check("TT07", "Water bodies have positive depth and collider radii inside shores", () => {
  for (const body of shared.FLOOR_01_WATER_BODIES) {
    if (body.kind === "lake") {
      const h = provider.getHeightAt(body.centerX, body.centerZ);
      assert(body.waterLevel - h > 0.4, `lake depth too shallow: ${body.waterLevel - h}`);
      assert(body.colliderRadius < body.radius, "lake collider must be inside shore");
    } else if (body.kind === "river") {
      const z = (body.minZ + body.maxZ) / 2;
      const x = shared.getSilverbrookRiverX(z);
      const h = provider.getHeightAt(x, z);
      assert(body.waterLevel - h > 0.4, `river depth too shallow: ${body.waterLevel - h}`);
      assert(body.colliderRadius < body.halfWidth, "river collider must be inside banks");
    } else {
      const z = (body.minZ + body.maxZ) / 2;
      const x = shared.getForestStreamX(z);
      const h = provider.getHeightAt(x, z);
      assert(body.waterLevel - h > 0.15, `stream depth too shallow: ${body.waterLevel - h}`);
      assert(body.colliderRadius < body.halfWidth, "stream collider must be inside banks");
    }
  }
  const stats = provider.getWaterBodyCount();
  assert(stats === 3, `expected 3 water bodies, got ${stats}`);
  return "Mirrowater Lake, Silverbrook River, Lumina Stream depth + collider checks pass";
});

// TT08 — Slope limit
check("TT08", "Steep terrain exceeds slope limit while gameplay corridor stays walkable", () => {
  let maxSlope = 0;
  let steepCount = 0;
  for (let z = -60; z <= 156; z += 2) {
    for (let x = -92; x <= 92; x += 2) {
      const s = provider.getSlopeAt(x, z);
      maxSlope = Math.max(maxSlope, s);
      if (s > shared.FLOOR_01_TERRAIN_MAX_SLOPE) steepCount++;
    }
  }
  assert(steepCount > 0, "expected steep slopes for slope-limit gameplay");
  const corridorSlope = provider.getSlopeAt(0, 50);
  assert(corridorSlope < 0.02, `corridor slope too steep: ${corridorSlope}`);
  return `max slope ${maxSlope.toFixed(2)}, steep cells ${steepCount} (>${shared.FLOOR_01_TERRAIN_MAX_SLOPE}), corridor slope ${corridorSlope.toFixed(3)}`;
});

// TT09 — Water boundaries
check("TT09", "Water body query returns correct regions and water level", () => {
  assert(shared.getFloor1WaterBodyAt(-50, 78)?.id === "water_mirrowater_lake", "lake lookup failed");
  assert(shared.getFloor1WaterBodyAt(0, 50) === null, "corridor must not be water");
  const lake = shared.getFloor1WaterBodyAt(-50, 78);
  assert(lake && lake.waterLevel > provider.getHeightAt(-50, 78), "water level must be above lake bed");
  assert(shared.getFloor1WaterDepthAt(0, 50) === 0, "dry corridor depth must be 0");
  assert(shared.getFloor1WaterDepthAt(-50, 78) > 0.4, "lake depth should be positive");
  return "lake/river/stream regions + dry corridor verified";
});

// TT10 — Spawn heights
check("TT10", "All Floor 1 spawn points resolve to walkable terrain height", () => {
  const spawns = shared.getAllZoneDefinitions().flatMap((z) => z.spawnPoints);
  assert(spawns.length >= 9, `expected >= 9 spawns, got ${spawns.length}`);
  for (const spawn of spawns) {
    const h = provider.getHeightAt(spawn.position.x, spawn.position.z);
    const slope = provider.getSlopeAt(spawn.position.x, spawn.position.z);
    assert(Math.abs(h) < 0.001, `spawn ${spawn.id} height ${h}`);
    assert(slope < 0.05, `spawn ${spawn.id} slope ${slope}`);
  }
  return `${spawns.length} spawns at y=0, slope < 0.05`;
});

// TT11 — Chunk grid & unload/reload determinism
check("TT11", "Chunk grid covers terrain bounds and rebuild is deterministic", () => {
  const count = shared.getFloor1TerrainChunkCount();
  assert(count === 42, `expected 42 chunks, got ${count}`);
  const layers = shared.FLOOR_01_MATERIAL_LAYERS_BY_PROFILE.EMERALD_OUTSKIRTS;
  const a = generateTerrainChunkGeometry(32, 32, 32, 9, 1019, layers);
  const b = generateTerrainChunkGeometry(32, 32, 32, 9, 1019, layers);
  assert(a.vertexCount === b.vertexCount && a.indices.length === b.indices.length, "rebuild geometry differs");
  for (let i = 0; i < a.positions.length; i += 97) {
    assert(a.positions[i] === b.positions[i], "rebuild position mismatch");
  }
  return `42 chunks (6x7) cover bounds; unload/reload geometry deterministic (${a.vertexCount} verts)`;
});

// TT12 — Resource disposal contract
check("TT12", "TerrainDisposalManager disposes every registered callback exactly once", () => {
  const disposal = new TerrainDisposalManager();
  let count = 0;
  disposal.register(() => count++);
  disposal.register(() => count++);
  disposal.register(() => count++);
  assert(disposal.getPendingCount() === 3, "expected 3 pending disposals");
  disposal.disposeAll();
  disposal.disposeAll();
  assert(count === 3, `expected 3 disposals, got ${count}`);
  assert(disposal.getPendingCount() === 0, "pending disposal list not cleared");
  return "3/3 callbacks disposed once; idempotent second dispose";
});

const passed = results.filter((r) => r.status === "PASS").length;
const report = {
  task: "TASK_019-E",
  suite: "terrain-unit-tests",
  timestamp: new Date().toISOString(),
  passed,
  failed: results.length - passed,
  total: results.length,
  results,
};
fs.writeFileSync(path.join(evidenceDir, "terrain-tests.json"), JSON.stringify(report, null, 2));
fs.writeFileSync(
  path.join(evidenceDir, "terrain-tests.log"),
  results.map((r) => `${r.id} ${r.status} — ${r.name}: ${r.detail}`).join("\n") + `\n\nTOTAL: ${passed}/${results.length} PASS\n`,
);
console.log(report.results.map((r) => `${r.id} ${r.status} ${r.detail}`).join("\n"));
console.log(`\nTOTAL: ${passed}/${results.length} PASS`);
process.exit(report.failed === 0 ? 0 : 1);
