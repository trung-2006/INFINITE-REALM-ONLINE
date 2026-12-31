# TASK 019-G REPORT — FLOOR 1 FOLIAGE & ENVIRONMENT DETAILS

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `6af7baad729d2c7715117d652cab9931af74d781` (Task 019-E + 019-E-HF + 019-F + 019-F-HF Accepted)
- **Trạng thái:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted, không bắt đầu Task 019-H)

---

## 1. Tổng quan & Kiến trúc Foliage System

Triển khai hệ thống **Foliage & Environment Details** module hóa, tái sử dụng cho 100 tầng tại `apps/web/src/game/environment/foliage/` và tích hợp trực tiếp vào `TerrainWorldBuilder` (`TerrainHeightProvider`, `GroundPhysics`, `MapManager`), sử dụng **Babylon.js Thin Instances** (`matrix` + `color` buffer) theo chunk không gian `128 m × 128 m` với LOD theo khoảng cách và nguồn collider dùng chung client/server tại `packages/shared/src/environment/floor1FoliageData.ts`.

### Modules đã triển khai (11 files)
- `FoliageTypes.ts`, `FoliageConfig.ts`, `FoliageRegistry.ts`, `FoliageMaterialManager.ts` (19 PBR materials cô lập + 13 procedural 128×128 textures), `FoliagePlacementGenerator.ts`, `FoliageInstanceBuilder.ts` (Thin Instances LOD0/LOD1), `FoliageLODManager.ts`, `FoliageColliderManager.ts`, `FoliageDisposalManager.ts`, `FoliageWorldBuilder.ts`, `index.ts`.
- **Tích hợp runtime:** `TerrainWorldBuilder.ts`, `ServerPhysicsWorld.ts`, `GameEngine.ts`, `packages/shared/src/environment/floor1FoliageData.ts`.

### Asset Sources & Licenses
- Toàn bộ hình học thực vật & vật thể môi trường trong Task 019-G là **100% original procedural multi-part PBR geometry & procedural Canvas2D textures** sinh trực tiếp bằng Babylon.js (IP nội bộ dự án, không thêm file bên thứ ba nào → không phát sinh nghĩa vụ bản quyền mới trong `ASSET_LICENSES.md`).

---

## 2. Phân bố 4 Biome & Đa dạng Loài (`seed = 101907`, `2,399` Thin Instances / `41` chunks)

| Biome | Số Instances | Loài đặc trưng (18 loài / 7 biến thể cây) |
| --- | ---: | --- |
| **A. Sanctuary Capital** | `570` | Cây hoa anh đào (`CITY_BLOSSOM_TREE`), cây bách hoàng gia (`CITY_CYPRESS_TREE`), bồn hoa (`CITY_FLOWER_BED`), bụi cảnh (`SHRUB_BUSH`), dải cỏ (`GRASS_CLUSTER`) — không che đường phố, cửa nhà, quảng trường hay landmark |
| **B. Emerald Outskirts** | `630` | Sồi đồng cỏ (`OUTSKIRTS_OAK_TREE`), bạch dương (`OUTSKIRTS_BIRCH_TREE`), hoa dại (`WILDFLOWER_PATCH`), cụm cỏ, bụi cây, đá rêu (`MOSSY_BOULDER`), thân cây đổ (`FALLEN_LOG`) — mật độ tăng dần về phía rìa rừng |
| **C. Lumina Mystic Forest** | `830` | Cổ thụ rễ nổi tán xanh-tím (`LUMINA_ELDER_TREE`), thông linh hồn (`LUMINA_SPIRIT_PINE`), dương xỉ (`FOREST_FERN`), nấm phát sáng (`LUMINA_MUSHROOM`), rễ cây nổi (`EXPOSED_ROOT`), thảm rêu (`MOSS_CARPET`), bụi rừng, thân cây đổ |
| **D. Ancient Ruins** | `369` | Cây khô xoắn (`RUINS_DEAD_TREE`), đá cổ rêu (`MOSSY_BOULDER`), dây leo (`RUIN_VINE`), rễ cổ (`EXPOSED_ROOT`), thảm rêu, cỏ khô thưa, bụi nhỏ — giữ thoáng hoàn toàn cổng Dungeon |

---

## 3. Deterministic Seed, Terrain Grounding & Collision Parity

- **Deterministic Seed (`FG01`):** Chạy lại `generateFloor1FoliageChunks(seed=101907)` cho kết quả **100% trùng khớp** từng vị trí, góc xoay và loài (`2,399/2,399` instances).
- **Terrain Height Integration (`FG03`):** Toàn bộ `2,399` instances lấy cao độ và vector pháp tuyến từ `TerrainHeightProvider`: **`maxHeightErr = 0`**, **`0` dưới mặt nước**, **`0` ngoài bounds Floor 1**.
- **Shared Collision Parity (`FG04`, `FG05`):**
  - **Không tạo collider** cho cỏ, hoa, nấm, dương xỉ, rêu, dây leo, bụi nhỏ.
  - **24 hero tree trunks & mossy boulders** định nghĩa tại `packages/shared/src/environment/floor1FoliageData.ts` được nạp đồng nhất trên cả Client (`FoliageColliderManager → GroundPhysics`) và Server (`ServerPhysicsWorld.createOverworldFloor1()`): `24/24` chặn xuyên vật thể trên server, `0` trùng ID, `0` chặn spawn / NPC / đường đi / cửa / cổng Dungeon.
  - Tổng Floor 1 colliders: `5` platforms, `149` boxes, `129` cylinders (`102` map + `24` shared foliage + `3` NPC).

---

## 4. LOD, Hiệu năng & Memory Lifecycle (So sánh với Task 019-F-HF)

- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` · Chrome WebGL2 · `1366 × 768` (`docs/evidence/task019g/benchmark.json`).
- **Tối ưu thực hiện:** Nâng kích thước chunk foliage từ `64 m → 128 m` giúp giảm số master meshes từ `975 → 452` (`-53.6%`), cải thiện mạnh FPS tại City Plaza (`47.4 → 56.3 FPS`), Lumina Forest (`76.3 → 97.0 FPS`), Ancient Ruins (`85.4 → 115.0 FPS`) và giảm JS Heap steady-state xuống `215–233 MB`.

| Kịch bản | 019-G Avg FPS | 019-G Min FPS | Frame Time (ms) | Active Meshes | JS Heap (MB) | So với 019-F-HF (Avg FPS) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **City Plaza** | **56.3** | 37.2 | 17.76 | 374 | 215.37 | 60.9 (-7.5%, không suy giảm nghiêm trọng) |
| **City Residential** | **106.7** | 56.8 | 9.37 | 48 | 217.62 | 116.4 |
| **Emerald Outskirts** | **75.4** | 48.5 | 13.27 | 261 | 227.33 | mới đo |
| **Lumina Mystic Forest** | **97.0** | 59.9 | 10.30 | 189 | 216.09 | mới đo |
| **Ancient Ruins** | **115.0** | 80.6 | 8.70 | 124 | 218.19 | mới đo |
| **Full Floor 1** | **55.4** | 35.1 | 18.04 | 412 | 233.30 | mới đo |
| **Camera Flythrough** | **90.1** | 46.7 | 11.10 | 127 | 229.22 | 113.6 (1P) |
| **Player Walking (1P)** | **58.7** | 22.6 | 17.03 | 424 | 231.22 | *(019-F-HF chỉ đo 2P song song: 36.6 FPS — không so sánh trực tiếp 1P với 2P)* |

- **Thông số đồng bộ từ `FoliageConfig.ts`:** `chunkSize = 128 m` (`41` chunks), `lod0 = 115 m`, `lod1 = 240 m`, `clutterCull = 145 m`, `treeCull = 380 m`, `19` PBR materials (`13` procedural textures), `18` species (`7` tree species), `452` chunk master meshes (chia sẻ GPU `Geometry` theo loài).
- **Dynamic LOD (`FB03`):** `lod0: 4 chunks`, `lod1: 20 chunks`, `culled: 17 chunks` (ảnh `06_foliage_lod.png` hiển thị rõ vùng xanh LOD0 gần và vàng hổ phách LOD1 trung bình).
- **Memory & Lifecycle (`019-G-HF`):** Xem chi tiết kiểm chứng 20/50/100 chu kỳ có GC tại `docs/TASK_019G_HF_REPORT.md` & `docs/evidence/task019g-hf/heap-lifecycle.json`.

---

## 5. Kết quả Regression, Build/Typecheck & Graphify (15/15 Suites PASS)

| Bộ kiểm thử | Kết quả | Chi tiết |
| --- | :---: | --- |
| `verify-task019g-foliage.mjs` | **8/8 PASS** | Seed deterministic, 4 biomes, 18 species, terrain grounding, 24/24 server parity, 0 cycles |
| `verify-task019g-browser.mjs` | **5/5 PASS** | 2,399 Thin Instances, walking, dynamic LOD, 20-cycle 0-leak, 0 errors |
| `verify-task019f-city.mjs` | **8/8 PASS** | True 700×700 city config & 0 cycles |
| `verify-task019f-hf.mjs` | **5/5 PASS** | 8/8 districts walk, 2-client South Archway (`0` snaps), client/server parity |
| `verify-task019f-browser.mjs` | **7/7 PASS** | City diagnostics, Aeliana NPC, LOD, 20-cycle 0-leak |
| `verify-task019e-terrain.mjs` | **12/12 PASS** | Floor 1 terrain & water boundaries |
| `verify-task019e-hf-unit.mjs` | **4/4 PASS** | Negative terrain, slope, shared height, 2-player sim |
| `verify-task019e-hf-browser.mjs` | **5/5 PASS** | 100-cycle collider lifecycle (`5/149/129`, `0` leaks, `0` dupes) |
| `verify-task012-013-regression.mjs` | **6/6 PASS** | Quest 1–4 + Dungeon 3 waves & Boss 3-Phase |
| `verify-task015a-worldstate.mjs` | **9/9 PASS** | Authoritative WorldState & 20x reconnect |
| `verify-task017-world.mjs` | **23/23 PASS** | Multi-instance, sharding & Safe Room Transfer |
| `verify-task018-guild.mjs` | **35/35 PASS** | Persistent Guild, RBAC, Cross-Room Chat, UI E2E |
| `verify-task019b-character.mjs` | **14/14 PASS** | Main Player GLB, 11 anims, 6 equipment slots, 2-client sync |
| `verify-task019bp-lod.mjs` | **6/6 PASS** | Character LOD, Shadow Budget, 0 leak |
| `verify-task019c-hf.mjs` | **9/9 PASS** | NPC/Monster/Boss GLB, Boss 3-phase, 20x reconnect & 20x dungeon 0-leak |
| `npm run typecheck` & `npm run build` | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` |
| Graphify Incremental Update | **PASS** | `0` import cycles |

---

## 6. Ảnh Bằng Chứng (`docs/evidence/task019g/`)

- `01_city_gardens.png` — Cây hoa anh đào & vườn cảnh dọc Đại lộ Hoàng gia
- `02_city_residential_trees.png` — Cây cảnh & bồn hoa tại Khu Dân cư
- `03_emerald_outskirts.png` — Đồng cỏ Emerald Outskirts với sồi, bạch dương, hoa dại, đá rêu
- `04_lumina_forest.png` — Rừng huyền bí Lumina với cổ thụ xanh-tím, dương xỉ, nấm phát sáng, rễ nổi
- `05_ancient_ruins.png` — Tàn tích cổ với cây khô, đá rêu, dây leo, cỏ thưa (Cổng Dungeon thông thoáng)
- `06_foliage_lod.png` — Chế độ hiển thị LOD (xanh lá = LOD0 gần, vàng hổ phách = LOD1 tầm trung)
- `07_full_floor1_overview.png` — Toàn cảnh Floor 1 tích hợp địa hình, thành phố & thảm thực vật
- `08_player_walking_environment.png` — Nhân vật di chuyển trực tiếp qua môi trường thực vật mới
