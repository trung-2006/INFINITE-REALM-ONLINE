# TASK 019-G-HF REPORT — FOLIAGE MEMORY LIFECYCLE, FULL BIOME GAMEPLAY & DOCUMENTATION HARDENING

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `9560abfd2964784ada37b135dbe00d614210397a` (Task 019-G)
- **Parent:** `6af7baad729d2c7715117d652cab9931af74d781` (Task 019-F-HF)
- **Trạng thái:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted, không bắt đầu Task 019-H)

---

## 1. Heap Growth Root Cause & Sửa triệt để

### Nguyên nhân gốc rễ (`beforeHeapMB = 342.99` → `afterHeapMB = 1758.44` ở 019-G)
1. **Không có cơ hội GC trong vòng lặp đồng bộ (`for (let i = 0; i < 20; i++)`):** Script `verify-task019g-browser.mjs` gọi 20 chu kỳ `loadMap("dungeon") + loadMap("floor_01")` liên tiếp trong 1 lần `evalJs` đồng bộ mà không nhường event loop và không chạy GC, khiến toàn bộ temporary `Float32Array`, `VertexData`, `DynamicTexture` `<canvas>` và Babylon mesh trung gian tích tụ chưa được V8 thu gom tại thời điểm đọc `performance.memory.usedJSHeapSize`.
2. **Tạo lặp GPU `Geometry` cho từng chunk foliage (`921` geometries):** `FoliageInstanceBuilder.ts` trước đây gọi `buildSpeciesParts()` + `Mesh.MergeMeshes()` mới cho mỗi `(chunk, species, lod)` → sinh dư ~407 GPU `Geometry` buffer mỗi lần nạp Floor 1.
3. **Thứ tự LIFO dispose & buffer cleanup chưa tối ưu:** `FoliageWorldBuilder.ts` đăng ký `materials.dispose()` cuối cùng (chạy trước `instanceBuilder.dispose()`), chưa giải phóng tường minh Thin Instance buffers (`thinInstanceSetBuffer("matrix"|"color", null)`) và chưa zero-size offscreen `<canvas>` của `DynamicTexture` trước `tex.dispose()`.

### Giải pháp kỹ thuật đã triển khai
- **`FoliageInstanceBuilder.ts`:** Xây dựng geometry mẫu **1 lần duy nhất mỗi `(species, lod)`** trong `templateCache`, dùng `tpl.clone(..., true, false)` để chia sẻ cùng GPU `Geometry` giữa 41 chunks, sau đó `tpl.dispose(false, false)`. Khi `dispose()` giải phóng rõ `thinInstanceSetBuffer("matrix"|"color", null)` trước `m.dispose(false, false)` → giảm tổng số `scene.geometries` trên Floor 1 từ **`921 → 514`** (`-44.2%`).
- **`FoliageWorldBuilder.ts`:** Đảo thứ tự đăng ký vào `FoliageDisposalManager` để LIFO chạy đúng chuẩn: **`lodManager.clear()` → `instanceBuilder.dispose()` → `materials.dispose()`**.
- **`FoliageMaterialManager.ts`, `CityMaterialManager.ts`, `TerrainTextureManager.ts`:** Zero-size offscreen `<canvas>` (`width = 0; height = 0`) trước `tex.dispose()` để giải phóng ngay backing store 2D canvas.

---

## 2. Kết quả Memory & JS Heap Lifecycle (20 / 50 / 100 chu kỳ + GC)

Kiểm thử bằng `scripts/verify-task019g-hf-heap.mjs` trên Chrome GPU thật với `--js-flags=--expose-gc` + CDP `HeapProfiler.collectGarbage` (**chỉ dùng trong test harness, không dùng trong production**). Bằng chứng lưu tại `docs/evidence/task019g-hf/heap-lifecycle.json` và các file `snapshot-20/50/100-cycles.json`:

| Mốc đo | JS Heap (MB) | Total Heap (MB) | Meshes | Geometries | Materials | MultiMat | Textures | TransformNodes | Lights | Observers | Cylinders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |
| **Before Test (post-GC)** | **188.70** | 191.96 | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **In Dungeon (post-GC)** | **152.99** | 155.28 | 202 | 181 | 144 | 0 | 25 | 565 | 2 | 0/0 | 25 |
| **After Warm-up (post-GC)** | **188.29** | 189.79 | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **After 20 cycles (pre-GC)** | 470.97 | — | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **After 20 cycles (post-GC)** | **193.66** | 196.13 | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **After 50 cycles (pre-GC)** | 364.93 | — | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **After 50 cycles (post-GC)** | **194.71** | 198.80 | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **After 100 cycles (pre-GC)** | 397.92 | — | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |
| **After 100 cycles (post-GC)** | **197.43** | 199.53 | 1184 | 514 | 200 | 4 | 65 | 566 | 2 | 0/0 | 129 |

- **Kết luận Memory Lifecycle:**
  - `resourcesStable = true`: 100% chỉ số Babylon (`meshes`, `geometries`, `materials`, `multiMaterials`, `textures`, `transformNodes`, `lights`, `observers`, `colliders`) **bằng chính xác nhau qua 20, 50 và 100 chu kỳ** (`0` leak).
  - `heapPlateau = true`: JS Heap sau GC phẳng rõ rệt — từ warm-up tới 100 chu kỳ chỉ lệch **`+9.14 MB`**, và suốt 50 chu kỳ cuối (`50 → 100`) chỉ tăng **`+2.72 MB`** (`194.71 → 197.43 MB`), không tăng tuyến tính theo số chu kỳ.

---

## 3. Full 4-Biome Real WASD Gameplay Walkthrough & Shared Collision

Kiểm thử bằng `scripts/verify-task019g-hf-walkthrough.mjs` — **100% điều khiển bàn phím WASD + Shift thật, không dùng `teleportDebug`, không dùng `setDebugCameraLookAt`** (`docs/evidence/task019g-hf/4-biome-gameplay-walkthrough.json`):

| # | Biome | Zone thực tế | Vị trí Player `(x, y, z)` | Camera Synced | Snaps | Max Y Err | Ảnh Gameplay thực tế |
| :---: | --- | --- | --- | :---: | ---: | ---: | --- |
| 1 | **Sanctuary Capital** | `STARTING_CITY` | `(-0.3, 0.00, 19.0)` | YES | 0 | 0.000 | `gameplay_01_sanctuary_capital.png` |
| 2 | **Emerald Outskirts** | `OUTSKIRTS` | `(-0.2, 0.00, 45.0)` | YES | 0 | 0.000 | `gameplay_02_emerald_outskirts.png` |
| 3 | **Lumina Mystic Forest** | `MYSTIC_FOREST` | `(-0.1, 0.00, 85.6)` | YES | 0 | 0.015 | `gameplay_03_lumina_forest.png` |
| 4 | **Ancient Ruins** | `DUNGEON_GATE` | `(0.0, 0.00, 111.8)` | YES | 0 | 0.015 | `gameplay_04_ancient_ruins.png` |

- **Kiểm tra va chạm thực tế (`GW02`):** Điều khiển nhân vật bằng WASD tiến thẳng vào tâm tảng đá rêu shared `foliage_outskirts_rock_01` tại `(-14, 39, r=1.05)`: nhân vật bị chặn bên ngoài bán kính tại `(-14.97, 40.02)`, `distFromBoulderCenter = 1.41 m ≥ 1.15 m`. Đường chính thông thoáng, cỏ/hoa/dương xỉ/nấm không gây kẹt chuyển động.

---

## 4. Kết quả Multiplayer 2 Client (Outskirts & Lumina Forest)

Bằng chứng tại `docs/evidence/task019g-hf/multiplayer-walkthrough.json` & `gameplay_05_multiplayer_outskirts_forest.png`:
- Hai client Chrome GPU thật cùng điều khiển bằng **WASD thật** đi song song từ Sanctuary Plaza qua Cổng Bắc → Emerald Outskirts (`OUTSKIRTS`, `z ≈ 44 m`) → Lumina Mystic Forest (`MYSTIC_FOREST`):
  - **Client A:** `z = 81.6 m`, `snaps = 0`, `maxYError = 0.000 m`, `remotes = 1`.
  - **Client B:** `z = 82.2 m`, `snaps = 0`, `maxYError = 0.000 m`, `remotes = 1`.
- `0` console errors, `0` uncaught page errors trên cả hai client.

---

## 5. Revalidation Hiệu năng (Strict 1P — GPU Thực tế)

- **GPU Renderer:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` *(Chrome trên máy này đang chạy Intel UHD Graphics; không ghi RTX 3050)*
- **Browser / Resolution / Mode:** Google Chrome (WebGL2 ANGLE D3D11) · `1366 × 768` · **Strict 1P** (`Client B` đã đóng hoàn toàn trước khi đo, `docs/evidence/task019g-hf/performance-benchmark.json`):

| Kịch bản (Strict 1P) | Avg FPS | Min FPS | Frame Time (ms) | Active Meshes | Meshes | Materials | Textures | Foliage Instances | Active LOD `(0/1/cull)` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **Player Walking (1P Real WASD)** | **85.6** | 36.5 | 11.68 | 277 | 1184 | 200 | 65 | 2399 | 4 / 16 / 21 |
| **City Plaza** | **58.3** | 44.1 | 17.14 | 375 | 1200 | 201 | 67 | 2399 | 4 / 20 / 17 |
| **City Residential** | **107.8** | 74.1 | 9.27 | 48 | 1200 | 201 | 67 | 2399 | 2 / 16 / 23 |
| **Emerald Outskirts** | **79.7** | 49.3 | 12.55 | 296 | 1200 | 201 | 67 | 2399 | 4 / 17 / 20 |
| **Lumina Mystic Forest** | **95.3** | 58.1 | 10.49 | 224 | 1200 | 201 | 67 | 2399 | 2 / 16 / 23 |
| **Ancient Ruins** | **123.3** | 54.3 | 8.11 | 129 | 1200 | 201 | 67 | 2399 | 2 / 16 / 23 |
| **Full Floor 1 (Debug Overview)** | **88.4** | 28.4 | 11.31 | 392 | 1184 | 200 | 65 | 2399 | 4 / 22 / 15 |
| **Camera Flythrough** | **98.5** | 49.8 | 10.15 | 133 | 1184 | 200 | 65 | 2399 | 2 / 16 / 23 |

*(Ghi chú: Phân biệt rõ ảnh gameplay `gameplay_01..05_*.png` dùng camera thứ 3 theo nhân vật và ảnh debug `debug_01_full_floor1_overview.png` dùng camera toàn cảnh.)*

---

## 6. Đồng bộ Tài liệu & Comment Nguồn Sự Thật

Đã đồng bộ 100% thông số triển khai thực tế từ `FoliageConfig.ts`, `FoliageMaterialManager.ts`, `FoliageInstanceBuilder.ts` vào `FoliageWorldBuilder.ts`, `docs/TASK_019G_AUDIT.md`, `docs/TASK_019G_DESIGN.md`, `docs/TASK_019G_REPORT.md`:
- `chunkSize = 128 m` (`41` chunks), `lod0 = 115 m`, `lod1 = 240 m`, `clutterCull = 145 m`, `treeCull = 380 m`
- `19` PBR materials (`17` biome/species + `2` LOD debug), `13` procedural textures, `18` species (`7` tree species), `452` chunk master meshes (chia sẻ GPU `Geometry`), `2,399` Thin Instances (`SANCTUARY_CAPITAL: 570`, `EMERALD_OUTSKIRTS: 630`, `LUMINA_MYSTIC_FOREST: 830`, `ANCIENT_RUINS: 369`), `24` shared hero colliders.

---

## 7. Regression (15/15 Suites PASS), Build/Typecheck & Graphify

| Bộ kiểm thử | Kết quả |
| --- | :---: |
| `verify-task019g-hf-heap.mjs` (20/50/100 cycles + GC) | **PASS** (`resourcesStable=true`, `heapPlateau=true`, `+2.72 MB` qua 50→100 cycles) |
| `verify-task019g-hf-walkthrough.mjs` (4-Biome WASD + 2P + 1P Perf) | **4/4 PASS** |
| `verify-task019g-foliage.mjs` | **8/8 PASS** |
| `verify-task019g-browser.mjs` | **5/5 PASS** |
| `verify-task019f-city.mjs` | **8/8 PASS** |
| `verify-task019f-hf.mjs` | **5/5 PASS** |
| `verify-task019f-browser.mjs` | **7/7 PASS** |
| `verify-task019e-terrain.mjs` | **12/12 PASS** |
| `verify-task019e-hf-unit.mjs` | **4/4 PASS** |
| `verify-task019e-hf-browser.mjs` | **5/5 PASS** (100-cycle `5/149/129`, `meshes=1184→1184`, `mats=200→200`) |
| `verify-task012-013-regression.mjs` | **6/6 PASS** |
| `verify-task015a-worldstate.mjs` | **9/9 PASS** |
| `verify-task017-world.mjs` | **23/23 PASS** |
| `verify-task018-guild.mjs` | **35/35 PASS** |
| `verify-task019b-character.mjs` | **14/14 PASS** |
| `verify-task019bp-lod.mjs` | **6/6 PASS** |
| `verify-task019c-hf.mjs` | **9/9 PASS** |
| `npm run typecheck` & `npm run build` | **5/5 PASS** |
| Graphify Incremental Update | **PASS (`0` import cycles)** |

---

## 8. Known Limitations

- Chrome headless trên máy kiểm thử chạy GPU tích hợp `Intel(R) UHD Graphics` qua ANGLE D3D11 (Windows GPU preference mặc định cho Chrome); chưa chạy thêm lượt riêng trên NVIDIA RTX 3050.
- Chưa triển khai wind shader / weather / lighting overhaul (thuộc phạm vi các task sau, không thuộc Task 019-G-HF).
