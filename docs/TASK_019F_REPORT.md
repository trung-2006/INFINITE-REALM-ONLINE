# TASK 019-F REPORT — FLOOR 1 SANCTUARY CAPITAL CITY ARCHITECTURE

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `e0246419b4f280a88b8bc32fab9490e969ea4e58` (Task 019-E + 019-E-HF Accepted)
- **Trạng thái:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted, không bắt đầu Task 019-G)

---

## 1. Tổng quan triển khai

Triển khai hệ thống **City Architecture** module hóa, tái sử dụng cho 100 tầng tại `apps/web/src/game/city/` và dựng **Floor 1 — Sanctuary Capital (Kingdom of Aethelgard)** quy mô **700 m × 700 m** (`x ∈ [-350, 350], z ∈ [-350, 32]`), tuân thủ hoàn toàn quy hoạch 8 phân khu của `FLOOR_001_AETHELGARD_DESIGN.md` & `CITY_DESIGN_STANDARD.md` đồng thời giữ nguyên 100% tương thích gameplay/collider/NPC/Portal/Dungeon từ Task 005 đến Task 019-E-HF và không lấn sang `z > 34` (Emerald Outskirts / Lumina Forest / Dungeon Gate).

---

## 2. Danh sách Module & File thay đổi

### A. City Architecture Subsystem (`apps/web/src/game/city/` — 17 files)
1. `CityTypes.ts` — Hợp đồng kiểu dữ liệu (`CityDefinition`, `CityDistrictDef`, `CityBuildingSpec`, `CityLandmarkSpec`, `CityStreetSpec`, `CityInteriorSlot`, `CityColliderSpec`, `CityStats`).
2. `CityConfig.ts` — Cấu hình deterministic `FLOOR_01_SANCTUARY_CAPITAL_CONFIG` (`seed = 101906`, `700 × 700 m`, 8 districts, 10 landmarks, 123 buildings, 16 streets/plazas, 7 interior slots, 48 playable colliders + 127 planned outer colliders).
3. `CityRegistry.ts` — Registry mở rộng cho 100 tầng (`getCityDefinitionForMap`, `getCityDefinitionForFloor`, `listRegisteredCityDefinitions`).
4. `CityMaterialManager.ts` — Pool 24 `PBRMaterial` cô lập + 18 `DynamicTexture` 256×256 (đá ashlar, tường khung gỗ, đá lát quảng trường/đường, ngói đỏ/xanh hoàng gia/vàng đất/ngọc/xám đá, gạch lò rèn, cửa sổ phát sáng, kính màu hoa hồng, mái hiên sọc, mặt đồng hồ). Đóng băng (`freeze()`) và dispose riêng từng instance.
5. `CityRoofGenerator.ts` — 6 kiểu mái (`GABLE`, `HIPPED`, `SPIRE`, `DOME`, `BATTLEMENT`, `SHED`) + dormer, sống mái, chóp vàng, ống khói ở LOD0.
6. `CityFacadeGenerator.ts` — Cửa chính + khung gỗ, dầm ngang/dọc, cửa sổ nhiều tầng, mái hiên vải sọc, ban công tầng trên, trụ chống (buttress), lò rèn phát sáng.
7. `CityBuildingGenerator.ts` — Tổ hợp đế đá, thân nhiều tầng (nhô tầng trên kiểu medieval fantasy), mặt tiền, mái, tháp phụ (turret annex) và bake world transform.
8. `CityBuildingFactory.ts` — Static geometry batching bằng `Mesh.MergeMeshes` theo `(districtId, lod, matKey)` cho LOD0/LOD1/LOD2 + đóng băng world matrix.
9. `CityStreetBuilder.ts` — Đại lộ Hoàng gia, quảng trường Sun Mosaic, đường phân khu, ngõ hẻm, bậc thang nghi lễ, nền đá ngoại vi ngoài vùng terrain (`[-96..96, -64..160]` để 0 z-fighting), cùng instanced đèn đường, bồn hoa, cây cảnh lõi plaza, cờ hiệu hoàng gia và sạp chợ.
10. `CityLandmarkBuilder.ts` — 10 công trình biểu tượng silhouette cao (không dùng hộp đơn điệu).
11. `CityDistrictManager.ts` — Điều phối batching & đăng ký nhóm LOD cho từng phân khu.
12. `CityLODManager.ts` — Chuyển đổi LOD động theo khoảng cách camera (`LOD0 ≤ 120 m`, `LOD1 ≤ 260 m`, `LOD2 > 260 m`).
13. `CityInteriorRegistry.ts` — Quản lý 7 cửa vào công trình không bị collider chặn cho giai đoạn interior sau.
14. `CityColliderManager.ts` — Đăng ký 48 collider vùng playable trong scope `"map"` của `GroundPhysics` (đồng bộ 100% với `ServerPhysicsWorld`) và dispose idempotent.
15. `CityDisposalManager.ts` — Dọn dẹp toàn bộ tài nguyên Babylon.js an toàn, idempotent.
16. `CityWorldBuilder.ts` — Orchestrator mỏng (`build`, `update`, `getStats`, `getDistricts`, `dispose`).
17. `index.ts` — Barrel export.

### B. Tích hợp Runtime Floor 1
- `apps/web/src/game/world/builders/StartingCityBuilder.ts` — Ủy quyền sang `CityWorldBuilder` thông qua `getCityDefinitionForMap("floor_01_aethelgard")`.
- `apps/web/src/game/world/builders/TerrainBuilder.ts` — Bổ sung `readonly city?: CityWorldBuilder` vào `BuiltSectionHandles`.
- `apps/web/src/game/world/MapManager.ts` — Lưu trữ `city: CityWorldBuilder | null` trên `LoadedMapRuntime`.
- `apps/web/src/game/world/WorldManager.ts` — Bổ sung `getCityBuilder()`.
- `apps/web/src/game/engine/GameEngine.ts` — Bổ sung `getCityDiagnostics()`, `setDebugCameraLookAt(...)` và guard `debugCameraOverride` trong render loop.

### C. Kiểm thử & Tài liệu
- `docs/TASK_019F_AUDIT.md`, `docs/TASK_019F_DESIGN.md`, `docs/TASK_019F_REPORT.md`, `docs/DEVELOPMENT_STATUS.md`
- `scripts/verify-task019f-city.mjs`, `scripts/verify-task019f-browser.mjs`
- `docs/evidence/task019f/` (9 ảnh chụp thực tế + `benchmark.json` + `unit-results.json` + `regression_batch_a.log` + `regression_batch_b.log`)

---

## 3. Quy hoạch 8 Phân khu, 10 Landmark & 10 Archetype

### 8 Phân khu (`700 m × 700 m`, tổng 123 công trình, `maxZ = 24.1 m ≤ 34 m`)
| Phân khu | Số nhà | Meshes (3 LOD) | Đặc trưng kiến trúc |
| --- | ---: | ---: | --- |
| `CENTRAL_PLAZA` | 6 | 12 | Lõi playable, Sun Mosaic, Sun Fountain, 6 công trình cốt lõi, Aeliana |
| `GATE_DISTRICT` | 6 | 18 | Cổng Bắc đôi, tường thành nội/ngoại vi, tháp canh & doanh trại |
| `CRAFTING_DISTRICT` | 18 | 26 | Khu rèn gạch đỏ, lò rèn phát sáng, xưởng & kho hàng (gần Blacksmith) |
| `COMMERCIAL_DISTRICT` | 21 | 23 | Dawnmarket Grand Hall, mái ngói đỏ/vàng, sạp chợ sọc, quán trọ |
| `GUILD_DISTRICT` | 16 | 24 | Hall of Oaths mái vòm xanh/ngọc, thư viện & học viện (gần Scholar) |
| `RESIDENTIAL_DISTRICT` | 29 | 26 | Nhà khung gỗ 2–4 tầng nhiều biến thể, ngõ hẻm lát đá |
| `CATHEDRAL_DISTRICT` | 8 | 19 | Cathedral of Dawn 70 m, Dawn Obelisk, tu viện & bậc thang nghi lễ |
| `ROYAL_DISTRICT` | 19 | 21 | Dawnspire Citadel 112 m, City Hall, Đại lộ Hoàng gia & lâu đài quý tộc |

### 10 Công trình Biểu tượng (Landmarks)
1. **Dawnspire Citadel (Grand Castle)** tại `(0, -258)` — Đế 2 tầng, 4 tháp góc mái xanh hoàng gia, tháp trung tâm 112 m, cửa sổ kính màu, Sun Disc vàng & lõi tinh thể xoay/nhấp nhô.
2. **Cathedral of Dawn** tại `(-125, -210)` — Gian chính chữ thập, 10 trụ bay (flying buttresses), cửa sổ Hoa Hồng kính màu phát sáng, tháp chuông đôi 70 m.
3. **Grand Clock Tower** tại `(-19, 15)` — Trụ chống góc, 4 mặt đồng hồ, chóp xanh + vòng hào quang xoay.
4. **Central Sun Fountain** tại `(0, 2)` — Bồn đá viền vàng, mặt nước, tinh thể cyan + vòng halo xoay.
5. **Monumental North Gate** tại `(0, 32)` — Tháp canh đôi, cầu cổng, cờ hoàng gia, Dawn Crest xoay.
6. **Inner & Outer Defensive Walls** — Tường thành nội vi playable + tường thành ngoại vi 700 m với 10 pháo đài góc (`z ≤ 32`).
7. **Dawnmarket Grand Hall** tại `(85, -95)` — Hành lang cột đá, mái vòm ngói đỏ, cửa sổ tầng mái phát sáng.
8. **Aethelgard City Hall & Archives** tại `(105, -225)` — Mặt tiền hàng cột, mái vòm ngọc viền vàng.
9. **Monument of the First Dawn (Obelisk)** tại `(-85, -158)` — Trụ đá 28 m, 2 vòng rune cyan, quả cầu vàng lơ lửng.
10. **South-East Observation Terrace** tại `(11.5, -19)` — 3 bậc nền đi bộ được (`overlook_step1/2/deck`).

### 10 Building Archetypes (123 biến thể kiểm soát)
`MEDIEVAL_HOUSE`, `MULTI_FLOOR_TOWNHOUSE`, `SHOP`, `INN`, `BLACKSMITH_WORKSHOP`, `GUILD_HALL`, `WATCH_TOWER`, `CASTLE_KEEP`, `RELIGIOUS_CHAPEL`, `WAREHOUSE`.

---

## 4. Kết quả Kiểm thử & Benchmark Hiệu năng (GPU Thực tế)

- **GPU Renderer:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **Browser / Resolution:** Google Chrome (WebGL2 ANGLE D3D11) · `1366 × 768`

### Benchmark 5 Kịch bản (`docs/evidence/task019f/benchmark.json`)
| Kịch bản | Avg FPS | Min FPS | Total Meshes | Active Meshes | Materials | Textures | JS Heap (MB) | Active LOD (0/1/2) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| **City Plaza** | **58.0** | 37.2 | 720 | 338 | 181 | 52 | 272.06 | 2 / 5 / 1 |
| **Market District** | **101.5** | 41.7 | 720 | 90 | 181 | 52 | 266.20 | 3 / 4 / 1 |
| **Residential District** | **112.5** | 53.2 | 720 | 23 | 181 | 52 | 276.39 | 3 / 1 / 4 |
| **Full City Aerial (700m)** | **69.0** | 34.6 | 720 | 247 | 181 | 52 | 270.70 | 2 / 2 / 4 |
| **Camera Flythrough** | **105.2** | 51.8 | 720 | 38 | 181 | 52 | 260.92 | động |

### Lifecycle, LOD & Collider Parity
- **Collider Parity Floor 1:** `5` platforms, `17` boxes, `105` cylinders (102 map + 3 NPC) — khớp 100% với `ServerPhysicsWorld` và Task 019-E-HF.
- **20 chu kỳ Floor 1 ↔ Dungeon:** `meshes 720 → 720`, `materials 181 → 181`, `textures 51 → 51`, `cylinders 105 → 105` (**0 leak**).
- **Dynamic LOD:** `COMMERCIAL_DISTRICT` chuyển `LOD0` khi ở gần, `RESIDENTIAL_DISTRICT` chuyển `LOD2` khi ở Market và về `LOD0` khi di chuyển sang Residential.
- **Console / Page Errors:** `0` console errors, `0` uncaught page errors.

---

## 5. Kết quả Unit Tests, Regression, Build & Graphify

| Bộ kiểm thử | Kết quả | Chi tiết |
| --- | :---: | --- |
| `verify-task019f-city.mjs` | **8/8 PASS** | Footprint 700×700, 8 districts, 10 landmarks, 10 archetypes (123 buildings), 48 playable colliders, 7 unobstructed doors, 0 circular imports |
| `verify-task019f-browser.mjs` | **7/7 PASS** | City diagnostics, collider parity, player walking (`4.78m`), NPC Aeliana dialogue, dynamic LOD, 20-cycle 0-leak, 0 errors |
| `verify-task019e-terrain.mjs` | **12/12 PASS** | Terrain Floor 1 không suy giảm |
| `verify-task019e-hf-unit.mjs` | **4/4 PASS** | Negative terrain, slope, shared height, 2-player sim |
| `verify-task019e-hf-browser.mjs` | **5/5 PASS** | 100-cycle collider lifecycle (`5/17/105`), multiplayer terrain |
| `verify-task012-013-regression.mjs` | **6/6 PASS** | Quest 1–4 + Dungeon 3 waves & Boss 3-Phase |
| `verify-task015a-worldstate.mjs` | **PASS** | Server-authoritative WorldState & reconnect |
| `verify-task017-world.mjs` | **PASS** | Multi-instance & Safe Room Transfer |
| `verify-task018-guild.mjs` | **35/35 PASS** | Persistent Guild, RBAC, Cross-Room Chat, UI E2E |
| `verify-task019b-character.mjs` | **14/14 PASS** | Main Player GLB, 11 anims, 6 equipment slots, 2-client sync |
| `verify-task019bp-lod.mjs` | **6/6 PASS** | Character LOD, Shadow Budget, 0 leak |
| `verify-task019c-hf.mjs` | **9/9 PASS** | NPC/Monster/Boss GLB, cache invariants, 20x reconnect/dungeon |
| `npm run typecheck` & `npm run build` | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` |
| Graphify Incremental Update | **PASS** | `4,560` nodes, `12,248` edges, **`0` import cycles** |

---

## 6. Bằng chứng Hình ảnh (`docs/evidence/task019f/`)

- `01_aerial_city_overview.png` — Toàn cảnh 700 m × 700 m Sanctuary Capital từ trên cao
- `02_main_plaza.png` — Sanctuary Central Plaza, Sun Mosaic, Sun Fountain & Aeliana
- `03_central_castle.png` — Dawnspire Citadel (Grand Castle) với 4 tháp xanh & cửa sổ kính màu
- `04_market_district.png` — Dawnmarket Grand Hall, hàng cột & sạp chợ sọc
- `05_residential_district.png` — Garden Terraces với nhà khung gỗ nhiều tầng & ngõ đá
- `06_cathedral.png` — Cathedral of Dawn với tháp chuông đôi & cửa sổ hoa hồng kính màu
- `07_city_gate.png` — Monumental North Gate hướng ra Emerald Outskirts & Dungeon Gate
- `08_player_walking_city.png` — Nhân vật di chuyển trực tiếp trong thành phố
- `09_npc_interaction.png` — Hội thoại trực tiếp với NPC Aeliana giữa quảng trường

---

## 7. Giới hạn phạm vi (theo chỉ đạo Task 019-F)

- Vùng ngoại vi ngoài tường thành nội (`x ∉ [-34, 34]` hoặc `z < -30`) chưa mở playable bounds trong Task 019-F để bảo toàn nguyên vẹn `ServerPhysicsWorld` Task 017/019-E-HF; 127 outer colliders đã được định nghĩa sẵn trong `plannedOuterColliderCount` cho bước mở rộng instance tiếp theo.
- Không triển khai foliage production (thuộc Task 019-G) và không xây Floor 2–100.
