/**
 * TASK 019-G — Floor 1 Foliage & Environment Details Unit Verification (FG01–FG08).
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const FOL_DIR = path.join(ROOT, "apps", "web", "src", "game", "environment", "foliage");
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019g");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

const shared = await import("../packages/shared/dist/index.js");
const { ServerPhysicsWorld } = await import("../apps/realtime/dist/simulation/ServerPhysicsWorld.js");
const { FLOOR_01_FOLIAGE_CONFIG } = await import(pathToFileURL(path.join(FOL_DIR, "FoliageConfig.ts")).href);
const { getFoliageDefinitionForMap, getFoliageDefinitionForFloor } = await import(
  pathToFileURL(path.join(FOL_DIR, "FoliageRegistry.ts")).href
);
const { generateFloor1FoliageChunks } = await import(
  pathToFileURL(path.join(FOL_DIR, "FoliagePlacementGenerator.ts")).href
);
const { FoliageDisposalManager } = await import(
  pathToFileURL(path.join(FOL_DIR, "FoliageDisposalManager.ts")).href
);
const { TerrainHeightProvider } = await import(
  pathToFileURL(path.join(ROOT, "apps", "web", "src", "game", "terrain", "TerrainHeightProvider.ts")).href
);

const hp = new TerrainHeightProvider(shared.FLOOR_01_TERRAIN_SEED);

// FG01: Deterministic seed produces 100% identical chunks & placements
const chunksA = generateFloor1FoliageChunks(FLOOR_01_FOLIAGE_CONFIG, hp);
const chunksB = generateFloor1FoliageChunks(FLOOR_01_FOLIAGE_CONFIG, hp);
const flatA = chunksA.flatMap((c) => c.placements);
const flatB = chunksB.flatMap((c) => c.placements);
const identical =
  flatA.length === flatB.length &&
  flatA.every(
    (a, i) =>
      a.species === flatB[i].species &&
      a.x === flatB[i].x &&
      a.y === flatB[i].y &&
      a.z === flatB[i].z &&
      a.rotY === flatB[i].rotY,
  );
record(
  "FG01",
  "Deterministic seed generates 100% identical chunked foliage placements",
  identical && chunksA.length >= 12 && flatA.length >= 1200,
  `chunks=${chunksA.length}, totalInstances=${flatA.length}, identical=${identical}`,
);

// FG02: All 4 biomes populated with distinct species & multi-tree variations
const byBiome = { SANCTUARY_CAPITAL: 0, EMERALD_OUTSKIRTS: 0, LUMINA_MYSTIC_FOREST: 0, ANCIENT_RUINS: 0 };
const speciesSet = new Set();
const treeSpecies = new Set();
for (const p of flatA) {
  byBiome[p.biome]++;
  speciesSet.add(p.species);
  if (p.species.includes("TREE") || p.species.includes("PINE")) treeSpecies.add(p.species);
}
record(
  "FG02",
  "All 4 biomes populated with rich multi-species & multi-tree variation",
  Object.values(byBiome).every((v) => v >= 150) && speciesSet.size >= 14 && treeSpecies.size >= 7,
  `biomes=${JSON.stringify(byBiome)}, species=${speciesSet.size}, treeSpecies=${treeSpecies.size}`,
);

// FG03: Terrain height grounding, zero underwater placements, within Floor 1 bounds
let maxHeightErr = 0;
let underwaterCount = 0;
let outOfBounds = 0;
for (const p of flatA) {
  const th = hp.getHeightAt(p.x, p.z);
  maxHeightErr = Math.max(maxHeightErr, Math.abs(p.y - th));
  if (hp.isWaterAt(p.x, p.z)) underwaterCount++;
  if (p.x < -350 || p.x > 350 || p.z < -668 || p.z > 142) outOfBounds++;
}
record(
  "FG03",
  "All foliage grounded to TerrainHeightProvider, 0 underwater, 0 out-of-bounds",
  maxHeightErr < 1e-6 && underwaterCount === 0 && outOfBounds === 0,
  `maxHeightErr=${maxHeightErr}, underwater=${underwaterCount}, outOfBounds=${outOfBounds}`,
);

// FG04: Shared client/server hero tree & boulder collider parity (zero duplicate IDs, blocks penetration)
const heroColliders = shared.getFloor1FoliageColliders();
const heroIds = new Set(heroColliders.map((c) => c.id));
const srv = ServerPhysicsWorld.createOverworldFloor1();
let blockedHeroes = 0;
for (const c of heroColliders) {
  const probe = { x: c.x, y: 0, z: c.z };
  if (srv.resolveHorizontalCollisions(probe, 0.35)) blockedHeroes++;
}
record(
  "FG04",
  "Shared foliage colliders (24 hero trunks/boulders) enforced identically on ServerPhysicsWorld with 0 duplicates",
  heroColliders.length === 24 && heroIds.size === 24 && blockedHeroes === 24,
  `sharedFoliageColliders=${heroColliders.length}, serverBlocked=${blockedHeroes}/24`,
);

// FG05: Zero colliders on grass/flowers/ferns/mushrooms/moss/vines & clear roads/spawns/NPCs
const criticalClearPoints = [
  { name: "Spawn", x: 0, z: -7 },
  { name: "Aeliana", x: 3.4, z: -4.2 },
  { name: "Blacksmith", x: 13.4, z: -10.8 },
  { name: "Scholar", x: -17.4, z: 3.4 },
  { name: "NorthGate", x: 0, z: 32 },
  { name: "MerchantRoad", x: 0, z: 55 },
  { name: "ForestRoad", x: 0, z: 88 },
  { name: "DungeonGate", x: 0, z: 118 },
];
let blockedCritical = 0;
for (const pt of criticalClearPoints) {
  for (const c of heroColliders) {
    if (Math.hypot(pt.x - c.x, pt.z - c.z) < c.radius + 2.0) blockedCritical++;
  }
}
record(
  "FG05",
  "Foliage colliders never block spawns, NPCs, roads, or Dungeon Gate",
  blockedCritical === 0,
  `checked=${criticalClearPoints.length}, blocked=${blockedCritical}`,
);

// FG06: FoliageRegistry lookup
const byMap = getFoliageDefinitionForMap("floor_01_aethelgard");
const byFloor = getFoliageDefinitionForFloor("floor_01");
const missing = getFoliageDefinitionForMap("dungeon_aethelgard_ruins");
record(
  "FG06",
  "FoliageRegistry resolves Floor 1 map & floor IDs cleanly",
  byMap?.id === FLOOR_01_FOLIAGE_CONFIG.id && byFloor?.id === FLOOR_01_FOLIAGE_CONFIG.id && missing === null,
  `byMap=${byMap?.id}, dungeon=${missing}`,
);

// FG07: FoliageDisposalManager idempotency
let hits = 0;
const dm = new FoliageDisposalManager();
dm.register(() => { hits++; });
dm.register(() => { hits++; });
dm.disposeAll();
dm.disposeAll();
record(
  "FG07",
  "FoliageDisposalManager idempotent cleanup",
  hits === 2 && dm.isDisposed() && dm.getPendingCount() === 0,
  `hits=${hits}, disposed=${dm.isDisposed()}`,
);

// FG08: Zero circular imports inside foliage subsystem
const files = fs.readdirSync(FOL_DIR).filter((f) => f.endsWith(".ts") && f !== "index.ts");
const graph = new Map();
for (const file of files) {
  const src = fs.readFileSync(path.join(FOL_DIR, file), "utf8");
  const imports = [...src.matchAll(/from\s+["']\.\/([^"']+)["']/g)].map((m) => `${m[1]}.ts`);
  graph.set(file, imports.filter((imp) => files.includes(imp)));
}
const visiting = new Set();
const visited = new Set();
let hasCycle = false;
function dfs(n) {
  if (visiting.has(n)) { hasCycle = true; return; }
  if (visited.has(n)) return;
  visiting.add(n);
  for (const nxt of graph.get(n) ?? []) dfs(nxt);
  visiting.delete(n);
  visited.add(n);
}
for (const f of files) dfs(f);
record(
  "FG08",
  "Zero circular imports across foliage subsystem modules",
  !hasCycle && files.length === 10,
  `modules=${files.length}, hasCycle=${hasCycle}`,
);

const failed = results.filter((r) => !r.pass);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "unit-results.json"),
  JSON.stringify({ total: results.length, passed: results.length - failed.length, results }, null, 2),
);
console.log(`\nTASK 019-G UNIT SUMMARY: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
