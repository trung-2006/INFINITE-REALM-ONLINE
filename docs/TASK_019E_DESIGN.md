# TASK 019-E — DESIGN (FLOOR 1 TERRAIN SYSTEM)

- **Dự án:** INFINITE REALM ONLINE
- **Task:** 019-E — Floor 1 Terrain & Landscape Reconstruction
- **Phạm vi:** Floor 1 — Aethelgard (`floor_01_aethelgard`), nền tảng tái sử dụng cho 100 Floor và instance architecture.
- **Tài liệu liên quan:** `docs/TASK_019E_AUDIT.md`, `docs/world/FLOOR_001_AETHELGARD_DESIGN.md`, `docs/world/INSTANCE_WORLD_ARCHITECTURE.md`.

---

## 1. Kiến Trúc Tổng Thể

Hệ thống terrain được tách thành module độc lập, configuration-driven, deterministic seed, chunk-based, có LOD, frustum culling và cleanup rõ ràng. Không có `TerrainManager` khổng lồ.

### 1.1. Shared deterministic height field

- `packages/shared/src/terrain/floor1TerrainHeight.ts`
  - `FLOOR_01_TERRAIN_SEED = 1019`.
  - Hash noise + `valueNoise2D` + `fbm2D` (4 octaves).
  - Các nguồn hình dạng: rolling hills, broad valley, limestone ridge, Ancient Ruins plateau/cliff band, Mirrowater lake basin, Silverbrook river valley, Lumina forest stream channel, gameplay flatten masks, shallow basin dưới pond hiện có.
  - API: `getFloor1TerrainHeightAt(x,z,seed)`, `getFloor1TerrainSampleAt(x,z,seed)` (height, slope, normal, zoneKey, materialProfileId), `getFloor1TerrainSlopeAt`, `getFloor1TerrainZoneKey`, `getFloor1TerrainMaterialProfile`.
- `packages/shared/src/terrain/floor1TerrainData.ts`
  - Chunk size 32 m, terrain bounds X −96…96, Z −64…160 (42 chunk: 6 × 7).
  - LOD distances: LOD0 ≤ 72 m, LOD1 ≤ 150 m, LOD2 > 150 m.
  - LOD resolutions: 17 / 9 / 5 vertices mỗi cạnh.
  - Slope limit mặc định 0.85.
  - Định nghĩa 3 vùng nước mới: `water_mirrowater_lake`, `water_silverbrook_river`, `water_lumina_stream`.
  - Material layer profile cho 4 khu vực và hàm `selectFloor1TerrainLayer()` theo độ cao, độ dốc, biome.
  - Hàm `getFloor1TerrainLodLevel()`, `getFloor1TerrainChunkCount()`.

### 1.2. Các module trong `apps/web/src/game/terrain/`

| # | Module | Trách nhiệm |
| :---: | --- | --- |
| 1 | `TerrainTypes.ts` | Interface dùng chung: `TerrainDefinition`, `TerrainProfileConfig`, `TerrainChunkGeometry`, `TerrainChunkStats`, `TerrainDebugMode`, `TerrainBuildOptions` |
| 2 | `TerrainConfig.ts` | `FLOOR_01_TERRAIN_DEFINITION`: seed, chunk size, bounds, LOD, slope, 4 profile, material layers, water bodies |
| 3 | `TerrainRegistry.ts` | Registry `mapId -> TerrainDefinition`, profile lookup, `makeTerrainChunkId(instanceKey, cx, cz)` cho instance-ready |
| 4 | `TerrainGenerator.ts` | Sinh `VertexData` thuần deterministic: positions, normals từ height field, UV, index theo material bucket, perimeter skirt 2.2 m chống khe hở LOD |
| 5 | `TerrainChunk.ts` | Tạo 3 mesh LOD (17/9/5) cho mỗi chunk, gán `MultiMaterial` + `SubMesh` theo layer, bật/tắt LOD, dispose |
| 6 | `TerrainChunkManager.ts` | Quản lý 42 chunk (6×7), load/unload/reload chunk, cập nhật LOD theo camera, stats, debug mode |
| 7 | `TerrainHeightProvider.ts` | Cache height sample, `getHeightAt`, `getSlopeAt`, `getNormalAt`, `getWaterLevelAt`, `getWaterDepthAt`, `getSurfaceHeightForCamera` |
| 8 | `TerrainMaterialManager.ts` | Tạo bộ `PBRMaterial` riêng cho từng profile (không mutate `WorldMaterialPalette`), `MultiMaterial`, debug material/wireframe |
| 9 | `TerrainTextureManager.ts` | Sinh 8 procedural `DynamicTexture` (256×256, wrap, tiling) cho Grass, Dirt, Rock, Limestone, Sand, Gravel, Wet soil, Riverbed |
| 10 | `TerrainLODManager.ts` | Tính LOD theo khoảng cách camera, đếm số chunk mỗi LOD |
| 11 | `TerrainColliderManager.ts` | Đăng ký collider mặt nước sâu (hồ, sông, suối) vào `GroundPhysics`; shore vẫn đi bộ được |
| 12 | `TerrainWaterManager.ts` | Tạo mesh nước (disc hồ, ribbon sông/suối), PBR material trong suốt, UV scroll, dispose |
| 13 | `TerrainDisposalManager.ts` | Quản lý callback dispose, idempotent, đảm bảo cleanup đúng thứ tự |
| 14 | `TerrainWorldBuilder.ts` | Orchestrator mỏng: khởi tạo các manager, build, update, debug mode, stats, dispose |
| 15 | `index.ts` | Barrel export |

---

## 2. Bốn Nhóm Địa Hình Floor 1

| Nhóm địa hình | Profile | Đặc điểm triển khai |
| --- | --- | --- |
| A. Sanctuary Capital | `AETHELGARD_CITY` | Plateau phẳng `y = 0` trong X −42…42, Z −36…38; chuyển tiếp dốc nhẹ ra rìa; nền ổn định cho NPC, công trình và City Construction Task 019-F |
| B. Emerald Outskirts | `EMERALD_OUTSKIRTS` | Đồi thoải, thung lũng, sống núi đá vôi ngoài hành lang; Silverbrook River uốn quanh X ≈ −42; Mirrowater Lake tại (−50, 78); pond + pier + windmill + đồng cỏ sói giữ phẳng |
| C. Lumina Mystic Forest | `LUMINA_FOREST` | Địa hình chênh cao, ụ đất, thung lũng nhỏ, suối Lumina tại X ≈ 46; đài Shrine (20, 88) và đường nhánh phẳng để đặt crystal/Shrine |
| D. Ancient Ruins & Dungeon Gate | `ANCIENT_RUINS` | Cao nguyên đá vôi +3.6 m, dải vách đá, sân cổng dungeon (0, 115.5) phẳng; không thay đổi dungeon gameplay |

---

## 3. Material & Texture

- 8 lớp vật liệu: `grass`, `dirt`, `rock`, `limestone`, `sand`, `gravel`, `wet_soil`, `riverbed`.
- Phân bổ theo profile:
  - `AETHELGARD_CITY`: grass, dirt, limestone, gravel, rock.
  - `EMERALD_OUTSKIRTS`: grass, dirt, gravel, sand, riverbed, wet_soil.
  - `LUMINA_FOREST`: grass, dirt, wet_soil, rock, riverbed.
  - `ANCIENT_RUINS`: limestone, rock, gravel, sand, dirt.
- Chọn layer theo độ cao/độ dốc/vùng nước/biome bằng `selectFloor1TerrainLayer()`; mỗi triangle được gán bucket material và gom thành `SubMesh` trong một mesh/chunk.
- Mỗi profile có `MultiMaterial` riêng với `PBRMaterial` riêng; texture procedural riêng; dispose đầy đủ. Không sửa material dùng chung của `SharedMaterials.ts`.

---

## 4. Chunk, LOD, Frustum Culling

- Chunk size 32 m; 42 chunk phủ toàn bộ terrain bounds.
- Mỗi chunk có 3 LOD mesh (17×17, 9×9, 5×5). Chỉ một LOD active mỗi thời điểm.
- Skirt chu vi hạ 2.2 m che khe hở khi hai chunk lân cận khác LOD.
- Chunk là mesh riêng ở tọa độ world nên Babylon frustum culling hoạt động tự nhiên; `alwaysSelectAsActiveMesh = false`.
- Chunk ID dạng `terrain_{instanceKey}_c{cx}_{cz}` để sẵn sàng cho instance hóa.

---

## 5. Water System

- `Mirrowater Lake`: disc bán kính 13.5 tại (−50, 78), mực nước −0.45; lòng hồ −1.43 (sâu ~0.98 m).
- `Silverbrook River`: ribbon uốn theo `getSilverbrookRiverX(z)` từ Z 16…128, rộng 12 m, mực nước −0.35; lòng sông sâu > 1 m.
- `Lumina Forest Stream`: ribbon theo `getForestStreamX(z)` từ Z 68…112, rộng 5.6 m, mực nước −0.25.
- PBR water material trong suốt (alpha 0.74), `needDepthPrePass = true` chống z-fighting, UV scroll nhẹ trong `updateAmbient`.
- Collider trụ chặn vùng nước sâu; bờ hồ/sông vẫn đi bộ được. Pond + cầu gỗ hiện có giữ nguyên.

---

## 6. Physics & Collision

- `GroundPhysics` nhận `TerrainHeightProviderLike` qua `setTerrainHeightProvider()`.
- `getGroundHeightAt()` và `getSurfaceHeightForCamera()` lấy độ cao terrain thực thay vì chỉ `baseGroundY`.
- `CharacterController` gọi `physics.constrainToWalkableSlope(pos, prevX, prevZ, 0.85)` trước khi resolve va chạm; sườn dốc hơn ngưỡng bị chặn và reset horizontal velocity.
- Hành lang gameplay phẳng `y = 0` bảo đảm:
  - Không lệch với server authoritative `ServerPhysicsWorld` (`baseGroundY = 0`).
  - Không phá spawn/NPC/enemy/portal/dungeon/Safe Room Transfer.
  - Jump/Fall/Sprint giữ nguyên công thức hiện tại.
- `ThirdPersonCamera` và loot placement tự động dùng terrain height qua `GroundPhysics`.

---

## 7. Instance Compatibility

- Không đổi Floor ID, legacy map ID, canonical zone key, spawn point, portal, NPC/enemy/boss ID hay dungeon.
- `TerrainRegistry` hỗ trợ `mapId -> TerrainDefinition`; `TerrainWorldBuilder` nhận `instanceKey`; chunk ID gắn `instanceKey`.
- Floor 1 hiện dùng `inst_f1_floor_01_overworld_01`; các instance tương lai (`inst_f001_city_01`, `inst_f001_outskirts_01`, ...) có thể dùng cùng definition/seed hoặc definition riêng mà không sửa engine.
- Không triển khai 100 Floor, không triển khai City Architecture (Task 019-F), không triển khai foliage production (Task 019-G).

---

## 8. Performance Budget & Benchmark

- 42 chunk × 3 LOD mesh = 126 mesh; chỉ 1 LOD active/chunk → ~42 active terrain mesh (tùy camera).
- LOD0 17×17 (353 vertex kể cả skirt, 640 triangle), LOD1 9×9, LOD2 5×5.
- 25 material + 8 texture procedural 256×256 + 3 water mesh.
- Mục tiêu: ổn định trên RTX 3050 6GB / 16GB RAM và fallback Intel UHD; đo thực tế trong Chrome ANGLE D3D11 tại `docs/evidence/task019e/benchmark.json` (không dùng FPS giả định).
- Benchmark các kịch bản: Sanctuary Capital, Emerald Outskirts, Lumina Forest, Ancient Ruins, 20 chu kỳ load/unload map với kiểm tra leak mesh/material/texture.

---

## 9. Testing Plan

- **TT01–TT12** trong `scripts/verify-task019e-terrain.mjs`: deterministic seed, height sampling, chunk boundary, normals, LOD, material selection, collider/water accuracy, slope limit, water boundary, spawn height, chunk grid/reload, disposal contract.
- **BR01–BR08** trong `scripts/verify-task019e-browser.mjs`: runtime stats, height provider, walking, jump/fall, hill elevation/slope API, screenshots 13 ảnh, benchmark, 20 load/unload cycles leak check, 0 console/page errors.
- Regression: build/typecheck 5 workspace, các script Task 004/005/015-A/017/019-B/019-C/019-C-HF, 012/013.
