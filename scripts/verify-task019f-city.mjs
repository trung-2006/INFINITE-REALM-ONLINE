/**
 * TASK 019-F — Sanctuary Capital City Architecture Unit & Static Verification (CT01–CT08).
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = "C:\\Projects\\INFINITE-REALM-ONLINE";
const CITY_DIR = path.join(ROOT, "apps", "web", "src", "game", "city");
const EVIDENCE_DIR = path.join(ROOT, "docs", "evidence", "task019f");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const results = [];
function record(id, name, pass, detail) {
  results.push({ id, name, pass: Boolean(pass), detail: String(detail) });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${id} ${name} — ${detail}`);
}

const { FLOOR_01_SANCTUARY_CAPITAL_CONFIG } = await import(pathToFileURL(path.join(CITY_DIR, "CityConfig.ts")).href);
const { getCityDefinitionForMap, getCityDefinitionForFloor } = await import(pathToFileURL(path.join(CITY_DIR, "CityRegistry.ts")).href);
const { CityDisposalManager } = await import(pathToFileURL(path.join(CITY_DIR, "CityDisposalManager.ts")).href);
const { CityInteriorRegistry } = await import(pathToFileURL(path.join(CITY_DIR, "CityInteriorRegistry.ts")).href);

const cfg = FLOOR_01_SANCTUARY_CAPITAL_CONFIG;

// CT01: True 700x700 footprint (maxX-minX=700, maxZ-minZ=700) & 8 districts
const districtIds = new Set(cfg.districts.map((d) => d.id));
const realWidth = cfg.bounds.maxX - cfg.bounds.minX;
const realDepth = cfg.bounds.maxZ - cfg.bounds.minZ;
record(
  "CT01",
  "True 700m x 700m footprint & 8 distinct districts",
  cfg.footprintWidth === 700 &&
    cfg.footprintDepth === 700 &&
    realWidth === 700 &&
    realDepth === 700 &&
    cfg.bounds.maxZ <= 34 &&
    cfg.districts.length === 8 &&
    districtIds.size === 8,
  `footprint=${cfg.footprintWidth}x${cfg.footprintDepth}, realBounds=${realWidth}x${realDepth} (z:[${cfg.bounds.minZ},${cfg.bounds.maxZ}]), districts=${cfg.districts.length}`,
);

// CT02: All 10 iconic landmarks present & z <= 32
const landmarkKinds = new Set(cfg.landmarks.map((l) => l.kind));
const maxLandmarkZ = Math.max(...cfg.landmarks.map((l) => l.z));
record(
  "CT02",
  "10 iconic landmarks within city footprint (z <= 32)",
  cfg.landmarks.length === 10 && landmarkKinds.size === 10 && maxLandmarkZ <= 32,
  `landmarks=${cfg.landmarks.length}, uniqueKinds=${landmarkKinds.size}, maxZ=${maxLandmarkZ}`,
);

// CT03: 10 archetypes, >100 varied buildings, unique IDs, zero encroachment into z > 34
const archetypes = new Set(cfg.buildings.map((b) => b.archetype));
const buildingIds = new Set(cfg.buildings.map((b) => b.id));
const maxBuildingZ = Math.max(...cfg.buildings.map((b) => b.z + Math.max(b.width, b.depth) * 0.5));
const distinctSizes = new Set(cfg.buildings.map((b) => `${b.width}x${b.depth}x${b.floors}_${b.roofStyle}`));
record(
  "CT03",
  "10 building archetypes, controlled variation & zero Outskirts overlap",
  archetypes.size === 10 &&
    cfg.buildings.length >= 100 &&
    buildingIds.size === cfg.buildings.length &&
    maxBuildingZ <= 34 &&
    distinctSizes.size >= 40,
  `buildings=${cfg.buildings.length}, archetypes=${archetypes.size}, variations=${distinctSizes.size}, maxZ=${maxBuildingZ.toFixed(1)}`,
);

// CT04: Full shared playable colliders across all 8 districts (zero duplicates)
const { playableBoxes, playableCylinders, playablePlatforms } = cfg.colliders;
const boxIds = new Set(playableBoxes.map((c) => c.id));
const cylIds = new Set(playableCylinders.map((c) => c.id));
const platIds = new Set(playablePlatforms.map((c) => c.id));
record(
  "CT04",
  "Full shared city colliders across all 8 districts (zero duplicates)",
  playableBoxes.length >= 140 &&
    boxIds.size === playableBoxes.length &&
    playableCylinders.length === 33 &&
    cylIds.size === 33 &&
    playablePlatforms.length === 3 &&
    platIds.size === 3,
  `boxes=${playableBoxes.length}, cylinders=${playableCylinders.length}, platforms=${playablePlatforms.length}`,
);

// CT05: Interior registry doorways unobstructed (not inside any playable box collider)
const interiorReg = new CityInteriorRegistry(cfg.interiors);
let blockedDoors = 0;
for (const slot of interiorReg.getAll()) {
  for (const box of playableBoxes) {
    if (
      slot.doorX > box.minX &&
      slot.doorX < box.maxX &&
      slot.doorZ > box.minZ &&
      slot.doorZ < box.maxZ
    ) {
      blockedDoors++;
    }
  }
}
record(
  "CT05",
  "Interior doorway slots unobstructed by playable colliders",
  interiorReg.getCount() >= 7 && blockedDoors === 0,
  `slots=${interiorReg.getCount()}, blocked=${blockedDoors}`,
);

// CT06: CityRegistry lookup
const byMap = getCityDefinitionForMap("floor_01_aethelgard");
const byFloor = getCityDefinitionForFloor("floor_01");
const missing = getCityDefinitionForMap("dungeon_aethelgard_ruins");
record(
  "CT06",
  "CityRegistry resolves Floor 1 map & floor IDs cleanly",
  byMap?.id === cfg.id && byFloor?.id === cfg.id && missing === null,
  `byMap=${byMap?.id}, byFloor=${byFloor?.id}, dungeon=${missing}`,
);

// CT07: DisposalManager idempotency
let disposeHits = 0;
const dm = new CityDisposalManager();
dm.register(() => { disposeHits++; });
dm.register(() => { disposeHits++; });
dm.disposeAll();
dm.disposeAll();
record(
  "CT07",
  "CityDisposalManager idempotent cleanup",
  disposeHits === 2 && dm.isDisposed() && dm.getPendingCount() === 0,
  `disposeHits=${disposeHits}, disposed=${dm.isDisposed()}`,
);

// CT08: Zero circular imports inside apps/web/src/game/city/
const cityFiles = fs.readdirSync(CITY_DIR).filter((f) => f.endsWith(".ts") && f !== "index.ts");
const graph = new Map();
for (const file of cityFiles) {
  const src = fs.readFileSync(path.join(CITY_DIR, file), "utf8");
  const imports = [...src.matchAll(/from\s+["']\.\/([^"']+)["']/g)].map((m) => `${m[1]}.ts`);
  graph.set(file, imports.filter((imp) => cityFiles.includes(imp)));
}
const visiting = new Set();
const visited = new Set();
let hasCycle = false;
function dfs(node) {
  if (visiting.has(node)) { hasCycle = true; return; }
  if (visited.has(node)) return;
  visiting.add(node);
  for (const nxt of graph.get(node) ?? []) dfs(nxt);
  visiting.delete(node);
  visited.add(node);
}
for (const f of cityFiles) dfs(f);
record(
  "CT08",
  "Zero circular imports across city subsystem modules",
  !hasCycle && cityFiles.length === 16,
  `modules=${cityFiles.length}, hasCycle=${hasCycle}`,
);

const failed = results.filter((r) => !r.pass);
fs.writeFileSync(
  path.join(EVIDENCE_DIR, "unit-results.json"),
  JSON.stringify({ total: results.length, passed: results.length - failed.length, results }, null, 2),
);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
