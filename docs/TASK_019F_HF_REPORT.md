# TASK 019-F-HF REPORT — CITY FOOTPRINT, PLAYABLE DISTRICTS & SERVER-AUTHORITY HARDENING

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `07da28a3c6e7ce37d33098eb3cbd82d7d6c82bb7` (Task 019-F)
- **Trạng thái:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted, không bắt đầu Task 019-G)

---

## 1. Root Cause các vấn đề ở Task 019-F

1. **Footprint thực tế chỉ 700 m × 382 m:** `CityConfig.ts` khai báo `footprintWidth = 700, footprintDepth = 700` nhưng đặt `bounds = { minX: -350, maxX: 350, minZ: -350, maxZ: 32 }` → chiều sâu thực tế chỉ `32 - (-350) = 382 m`.
2. **Chỉ Central Plaza là vùng playable:** Tường nội vi (`wall_south`, `wall_west`, `wall_east`) khép kín hoàn toàn, `FLOOR_01_BOUNDS` chỉ tới `minX: -64, maxX: 64, minZ: -30`, `STARTING_CITY` chỉ tới `[-35..35, -34..34]`, và `getFloor1TerrainHeightAt` chỉ làm phẳng `[-42..42, -36..38]`.
3. **Thiếu nguồn collider chung cho 7 phân khu ngoại vi giữa Client & Server:** 117 công trình ngoại vi, tường 700 m và 5 landmark lớn chỉ mới được đếm trong `plannedOuterColliderCount`, chưa đưa vào `GroundPhysics` và `ServerPhysicsWorld` từ cùng một nguồn dữ liệu dùng chung. Ngoài ra, `clock_tower` có sai lệch nhẹ giữa server (`[-20..-14]`) và client (`[-22..-16]`).
4. **Tối ưu render & texture:** Mọi `DynamicTexture` trong `CityMaterialManager` đều cấp phát `256×256` kể cả pattern lặp đơn giản, và các static merged meshes chưa bật `doNotSyncBoundingInfo = true`.

---

## 2. Footprint Thực tế Sau Sửa (True 700 m × 700 m)

Định nghĩa tại nguồn dùng chung `packages/shared/src/city/floor1CityPhysics.ts`:
- `FLOOR_01_CITY_FOOTPRINT.bounds`: `minX = -350`, `maxX = 350`, `minZ = -668`, `maxZ = 32`
  - **Chiều rộng thực tế:** `350 - (-350) = 700 m`
  - **Chiều sâu thực tế:** `32 - (-668) = 700 m`
  - **Bảo toàn North Gate & Emerald Outskirts:** `maxZ = 32 ≤ 34`, `maxBuildingZ = 22.8 m` (0 xâm lấn vùng `z > 34`).
- `getFloor1TerrainHeightAt(x, z)` bổ sung `sanctuaryCapitalPlateauMask = rectFlattenMask(x, z, -352, 352, -670, 26, 6)` làm phẳng chính xác `y = 0.00000 m` cho toàn bộ 700 m × 700 m thành phố mà không làm thay đổi bất kỳ điểm địa hình nào ở `z > 34` (Emerald Outskirts / Silverbrook River / Mirrowater Lake / Lumina Forest / Ancient Ruins).
- Nền đá ngoại vi (`CityStreetBuilder.ts`) mở rộng phủ kín `z ∈ [-670, -64]` (ngoài phạm vi chunk terrain `[-96..96, -64..160]` → 0 z-fighting).
- Tường thành ngoại vi 700 m × 700 m đặt tại `x = ±346`, `z = -664`, `z = 30` kèm 12 pháo đài góc.

---

## 3. Bản đồ 8 Phân khu (700 m × 700 m) & Kết nối Giao thông

| # | Phân khu | Bounds `(minX..maxX, minZ..maxZ)` | Công trình & Landmark chính | Lối kết nối |
| :---: | --- | --- | --- | --- |
| A | `CENTRAL_PLAZA` | `[-34..34, -30..32]` | Sun Fountain `(0,2)`, Clock Tower `(-19,15)`, 6 công trình lõi, Aeliana | 4 cổng vòm hướng Bắc/Nam/Tây/Đông |
| B | `GATE_DISTRICT` | `[-140..140, 10..32]` | Monumental North Gate `(0,32)`, 6 doanh trại & tháp canh | Cổng Bắc `x ∈ [-4.4, 4.4]` ra Emerald Outskirts |
| C | `CRAFTING_DISTRICT` | `[42..330, -145..22]` | 18 xưởng rèn, lò rèn & kho hàng | Cổng vòm Đông (`x=34, z ∈ [-5,9]`) + đường vành đai Bắc `z=-48` |
| D | `COMMERCIAL_DISTRICT` | `[28..330, -340..-145]` | Dawnmarket Grand Hall `(115,-235)`, 10 sạp chợ, 21 cửa hàng/quán trọ | Đường nối Market `x=115` + vành đai `z=-152`, `z=-345` |
| E | `GUILD_DISTRICT` | `[-195..-42, -175..22]` | Cloister Square `(-118,-52)`, 16 hội quán & học viện | Cổng vòm Tây (`x=-34, z ∈ [-5,9]`) + vành đai `z=-48` |
| F | `RESIDENTIAL_DISTRICT` | `[-335..-195, -420..22]` | 29 nhà khung gỗ nhiều tầng, trục đường `x=-255` & 2 ngõ lát đá | Nối thẳng trục Đông-Tây `z=2`, `z=-48`, `z=-152`, `z=-345` |
| G | `CATHEDRAL_DISTRICT` | `[-245..-55, -540..-295]` | Cathedral of Dawn `(-145,-425)`, Dawn Obelisk `(-105,-335)`, 8 tu viện | Quảng trường nghi lễ `(-145,-365)` & vành đai Nam `z=-345` |
| H | `ROYAL_DISTRICT` | `[-180..325, -655..-355]` | Dawnspire Citadel `(0,-560)`, City Hall `(145,-460)`, 19 lâu đài/dinh thự | Đại lộ Hoàng gia rộng `22 m` (`z=-30..-500`) qua cổng Nam |

---

## 4. Playable Bounds Có Kiểm Soát

- `FLOOR_01_PLAYABLE_BOUNDS` (dùng chung cho `MapConfig.ts` & `WorldSimulationConfig.ts`):
  - `minX: -344`, `maxX: 344`, `minZ: -662`, `maxZ: 124.0`
- `STARTING_CITY` zone bounds (cả client `ZoneConfig.ts` và server `WorldSimulationConfig.ts`):
  - `minX: -350`, `maxX: 350`, `minZ: -668`, `maxZ: 34` (giữ nguyên `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE`).
- Bảo vệ ranh giới ngang của Outskirts/Forest/Dungeon Gate (`z > 34`): 2 box collider biên `outskirts_bound_west` (`[-352..-64, 34..128]`) và `outskirts_bound_east` (`[64..352, 34..128]`) giữ người chơi ở `z > 34` luôn trong `x ∈ [-64, 64]`.

---

## 5. Đồng bộ Collider Client ↔ Server (Single Source of Truth)

Tạo `packages/shared/src/city/floor1CityPhysics.ts`, xuất từ `@infinite-realm/shared` và nạp trực tiếp vào cả `CityConfig.ts` (client) lẫn `WorldSimulationConfig.ts` / `ServerPhysicsWorld.ts` (server):
- **144 City Box Colliders** (0 trùng ID): `clock_tower` (`[-22..-16, 12..18]` đã đồng bộ khớp 100%), toàn bộ **123 công trình** (6 lõi + 117 ngoại vi), **8 đoạn tường nội vi** chừa 4 cổng vòm mở, **5 tường thành ngoại vi 700 m**, **5 landmark lớn** (Citadel, Cathedral, Market Hall, City Hall, Dawn Obelisk), **2 biên ngang Outskirts**.
- **Tổng Floor 1 Boxes:** `144` city + `5` dungeon gate = **`149` boxes** (khớp 100% client & server).
- **Tổng Floor 1 Cylinders:** `105` (`102` map gồm `33` city + `14` terrain water + `55` outdoor/forest/dungeon gate + `3` NPC — không mất bất kỳ NPC collider nào).
- **Tổng Floor 1 Platforms:** `5` (`3` city terrace + `2` outdoor/shrine).
- **Cửa công trình:** `7/7` `CityInteriorSlot` không bị collider chặn (`blocked = 0`).
- **Kiểm chứng chống xuyên công trình trên `ServerPhysicsWorld`:** `6/6` tòa nhà & landmark ngoại vi (`craft_forge_0`, `market_bldg_0`, `res_house_0`, `dawnspire_citadel`, `cathedral_of_dawn`, `main_market_hall`) chặn va chạm 100%; `4/4` cổng vòm (Bắc/Nam/Tây/Đông) thông thoáng 100%.

---

## 6. Kết quả Di chuyển trong 8 Phân khu & Multiplayer 2 Client

- **Authoritative movement 8/8 phân khu (`HF03`):** Di chuyển 4 hướng tại đường phố của từng phân khu trên `ServerPhysicsWorld`:
  - `CENTRAL_PLAZA`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `GATE_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `CRAFTING_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `COMMERCIAL_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `GUILD_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `RESIDENTIAL_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `CATHEDRAL_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
  - `ROYAL_DISTRICT`: `16 m`, `maxErrY = 0.0000`, `zone = STARTING_CITY` — **PASS**
- **Live 2-Client Authoritative Multiplayer trên Chrome GPU (`HF04`):**
  - Hai client thật (`HF_a_569` và `HF_b_730`) cùng chạy nhanh qua **Cổng vòm Nam (`z = -30`)** từ Central Plaza ra Đại lộ Hoàng gia tới `z = -55.4 m` (Client A) và `z = -55.8 m` (Client B).
  - Kết quả: **`y = 0.00 m`**, **`snaps = 0`** ở cả hai client, **`maxYError = 0.000 m`**, không teleport correction bất thường, hiển thị đồng bộ nhân vật đối phương trực tiếp (`10_district_walkthrough_multiplayer.png`).

---

## 7. Tối ưu & Benchmark Hiệu năng (GPU Thực tế)

- **Tối ưu đã áp dụng:**
  - `CityMaterialManager.ts`: giảm kích thước `DynamicTexture` từ `256×256` xuống `128×128` cho các texture lặp nền (`cobble`, `tiles`, `brick`, `wood`, `awning`), giữ `256×256` cho texture cận cảnh quan trọng (`ashlar`, `timber_plaster`, `window`, `stained_glass`, `clock`).
  - `CityBuildingFactory.ts`, `CityStreetBuilder.ts`, `CityLandmarkBuilder.ts`: bật `doNotSyncBoundingInfo = true` trên toàn bộ static merged meshes đã `freezeWorldMatrix()`.
- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` · Chrome WebGL2 · `1366 × 768` (`docs/evidence/task019f-hf/hf-benchmark.json`):

| Kịch bản | Avg FPS | Min FPS | Total Meshes | Active Meshes | Materials | Textures | JS Heap (MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **City Plaza** | **60.9** | 39.5 | 748 | 319 | 182 | 54 | 278.47 |
| **Market District** | **113.6** | 50.3 | 748 | 67 | 182 | 54 | 267.41 |
| **Residential District** | **116.4** | 70.4 | 748 | 26 | 182 | 54 | 289.66 |
| **Full City Aerial (700×700)** | **122.8** | 42.6 | 732 | 121 | 181 | 52 | 274.60 |
| **Camera Flythrough (8 Districts)** | **113.6** | 44.1 | 732 | 22 | 181 | 52 | 266.07 |
| **Player Walking (2-Client District Transition)** | **36.6** | 14.1 | 748 | 385 | 182 | 54 | 286.76 |

*(Ghi chú: Kịch bản Player Walking chạy đồng thời 2 tiến trình Chrome WebGL2 song song trên cùng GPU tích hợp Intel UHD Graphics.)*

---

## 8. Kết quả Regression, Build/Typecheck & Graphify

| Bộ kiểm thử | Kết quả | Chi tiết |
| --- | :---: | --- |
| `verify-task019f-city.mjs` | **8/8 PASS** | True `700×700` (`z:[-668,32]`), 8 districts, 10 landmarks, 123 buildings, 144 shared boxes, 7 doors, 0 cycles |
| `verify-task019f-hf.mjs` | **5/5 PASS** | Footprint, client/server collider parity, 8/8 districts walk, 2-client South Archway (`0` snaps), 0 errors |
| `verify-task019f-browser.mjs` | **7/7 PASS** | City diagnostics, `149` boxes / `105` cylinders / `5` platforms, Aeliana NPC, LOD, 20-cycle **0 leak** (`732→732`) |
| `verify-task019e-terrain.mjs` | **12/12 PASS** | Terrain Floor 1 & water boundaries nguyên vẹn |
| `verify-task019e-hf-unit.mjs` | **4/4 PASS** | Negative terrain, slope, shared height, 2-player sim |
| `verify-task019e-hf-browser.mjs` | **5/5 PASS** | 100-cycle collider lifecycle (`5/149/105`, `0` leaks, `0` dupes) *(cập nhật assertion cứng `17` → kiểm tra bất biến khớp `floor1Initial >= 17` và chữ ký `sortedBoxSig`)* |
| `verify-task012-013-regression.mjs` | **6/6 PASS** | Quest 1–4 + Dungeon 3 waves & Boss 3-Phase |
| `verify-task015a-worldstate.mjs` | **9/9 PASS** | Authoritative WorldState & 20x reconnect |
| `verify-task017-world.mjs` | **23/23 PASS** | Multi-instance, overflow sharding & Safe Room Transfer |
| `verify-task018-guild.mjs` | **35/35 PASS** | Persistent Guild, RBAC, Cross-Room Chat, UI E2E |
| `verify-task019b-character.mjs` | **14/14 PASS** | Main Player GLB, 11 anims, 6 equipment slots, 2-client sync |
| `verify-task019bp-lod.mjs` | **6/6 PASS** | Character LOD, Shadow Budget, 0 leak |
| `verify-task019c-hf.mjs` | **9/9 PASS** | NPC/Monster/Boss GLB, Boss 3-phase, 20x reconnect & 20x dungeon 0-leak |
| `npm run typecheck` & `npm run build` | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` |
| Graphify Incremental Update | **PASS** | `0` import cycles sau cập nhật |

---

## 9. Bằng chứng Hình ảnh 8 Phân khu (`docs/evidence/task019f-hf/`)

- `01_central_plaza.png` — Central Plaza
- `02_gate_district.png` — Gate District (Monumental North Gate)
- `03_crafting_district.png` — Crafting & Forge Quarter
- `04_commercial_district.png` — Dawnmarket Commercial District
- `05_guild_district.png` — Hall of Oaths Guild Quarter
- `06_residential_district.png` — Garden Terraces Residential Quarter
- `07_cathedral_district.png` — Cathedral of Dawn Sacred Quarter
- `08_royal_district.png` — Dawnspire Royal Citadel District
- `09_aerial_700x700_overview.png` — Toàn cảnh 700 m × 700 m Sanctuary Capital
- `10_district_walkthrough_multiplayer.png` — 2 client thật chạy qua cổng Nam ra Đại lộ Hoàng gia

---

## 10. Giới hạn còn tồn tại

- Toàn bộ 8 phân khu hiện dùng chung 1 instance `SANCTUARY_PLAZA` (`STARTING_CITY`) để giữ nguyên 100% tương thích Task 017; việc tách thành nhiều sub-instance thành phố (nếu cần cho CCU cao) thuộc giai đoạn mở rộng instance sau.
- Nội thất bên trong công trình (`CityInteriorSlot.enabledInRuntime = false`) và hệ thống cây cối/foliage production (Task 019-G) chưa được kích hoạt trong phạm vi Task 019-F-HF.
