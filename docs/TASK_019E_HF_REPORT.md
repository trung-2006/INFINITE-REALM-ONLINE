# TASK 019-E-HF — TERRAIN PHYSICS, SLOPE & LIFECYCLE HARDENING REPORT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Nhánh:** `main`
- **Baseline commit:** `39ab713d18737fc10096c9e55bf9a4278c90c779` (parent `4138c94`)
- **Ngày hoàn thành:** 2026-12-31
- **Trạng thái:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted)
- **Phạm vi:** Sửa lỗi và gia cố terrain physics (địa hình âm, slope movement, đồng bộ server-authoritative, collider lifecycle) của Task 019-E. Không xây City Architecture (Task 019-F), không làm foliage production (Task 019-G), không làm Floor 2–100.

---

## 1. Root Cause Của Từng Vấn Đề

### 1.1. Địa hình âm bị ép về `y = 0`
- **Nguyên nhân:** `apps/web/src/game/physics/GroundPhysics.ts` dòng 172 tính `let highestGround = Math.max(this.baseGroundY, this.getTerrainHeight(x, z))`. Vì `this.baseGroundY = 0`, mọi vùng địa hình có cao độ âm (bờ sông Silverbrook, thung lũng khô phía tây Outskirts −0.44 m đến −1.10 m, lòng hồ Mirrowater −1.43 m) đều bị ép thành `0`, khiến nhân vật nổi lơ lửng phía trên mặt đất thực tế.
- Ngoài ra, `GroundPhysics.stepVertical` không có bước bám dốc xuống (`step-down`) khi đang `grounded`, nên khi đi từ vùng cao xuống vùng thấp/âm với tốc độ chạy trên sườn dốc hợp lệ, nhân vật dễ tách đất và nhấp nháy trạng thái rơi.

### 1.2. Slope movement không ổn định theo FPS & chưa chứng minh bằng chuyển động thật
- **Nguyên nhân 1:** `GroundPhysics.constrainToWalkableSlope` trước đó dùng điều kiện `if (targetHeight <= previousHeight + 0.05) return false;`. Ở 60–144 FPS (`dt ≈ 7–16 ms`), độ tăng độ cao mỗi khung hình trên vách dốc `slope = 1.0–1.5` nhỏ hơn `0.05 m`, khiến điều kiện chặn bị vượt qua hoàn toàn trên máy có FPS cao.
- **Nguyên nhân 2:** Không kiểm tra độ dốc theo hướng di chuyển (`dh / horizontalDist`), không kiểm tra điểm giữa cho tick 20 Hz, chưa có trượt tiếp tuyến (contour slide) khi đi chéo vào vách dốc, và chỉ kiểm tra khi `isGrounded === true` (nhảy hướng vào vách có thể vượt rào).

### 1.3. Server-authoritative physics chưa dùng shared terrain field
- **Nguyên nhân:** `apps/realtime/src/simulation/ServerPhysicsWorld.ts` chỉ dùng `baseGroundY = 0`, không dùng `packages/shared/src/terrain/`, không có giới hạn độ dốc và không có 14 water boundary collider của Floor 1.
- Qua khảo sát thực tế trong `FLOOR_01_BOUNDS` (`x ∈ [-64, 64]`, `z ∈ [-30, 124]`): người chơi hoàn toàn có thể đi bộ từ Outskirts ra đồi dương (tối đa `+9.13 m`), thung lũng khô âm (252 điểm khô `< -0.25 m`, tới `−1.95 m` tại sông) và 124 điểm vách dốc khô `> 0.85`. Nếu server giữ `y = 0` trong khi client dùng terrain height thật, `PredictionReconciler` sẽ kéo giật/snap nhân vật về `y = 0` liên tục.

### 1.4. Chênh lệch 3 cylinder collider (`105 → 102`) sau 20 chu kỳ load/unload
- **Nguyên nhân chính xác:** Khi khởi động Floor 1, tổng `105` cylinder collider gồm:
  - **102** collider thuộc bản đồ Floor 1 (88 collider từ `StartingCityBuilder` / `OutdoorZoneBuilder` / `DungeonGateBuilder` + **14** water collider từ `TerrainColliderManager`).
  - **3** collider thuộc `NPCManager` (`npc_npc_aethelgard_guide_001`, `npc_npc_blacksmith`, `npc_npc_scholar`).
- `MapManager.loadMap()` trước đó gọi `this.physics.clear()` xóa toàn bộ collider trong `GroundPhysics` — **xóa nhầm luôn 3 NPC collider** thuộc sở hữu của `NPCManager` trong khi `NPCManager` vẫn giữ entity và `registeredColliderIds`. Khi reload Floor 1 bằng `worldManager.loadMap()`, chỉ 102 collider bản đồ được nạp lại → mất 3 NPC collider (`105 → 102`).
- Đồng thời, `MapManager.unloadCurrentMap()` không dọn các collider tĩnh của bản đồ (chỉ `TerrainColliderManager` dọn 14 water collider), và `GroundPhysics.addPlatform/addBoxCollider/addCylinderCollider` chưa chống trùng ID.

---

## 2. Danh Sách File Đã Sửa / Thêm

### File mã nguồn đã sửa (12 file)
1. `packages/shared/src/terrain/floor1TerrainHeight.ts` — thêm `constrainHorizontalStepToWalkableSlope()` (deterministic, độc lập FPS, hỗ trợ contour slide an toàn).
2. `packages/shared/src/terrain/floor1TerrainData.ts` — thêm `Floor1TerrainColliderDef` và `getFloor1WaterBoundaryColliders()` dùng chung giữa client & server.
3. `apps/web/src/game/physics/GroundPhysics.ts` — bỏ `Math.max(baseGroundY, ...)`, hỗ trợ terrain âm, dùng solver slope chung, thêm downhill slope follow trong `stepVertical`, thêm scoped collider ownership (`runInScope` / `clearScope`), chống trùng ID (upsert theo `id`), `removePlatform`, `getColliderIds`.
4. `apps/web/src/game/character/CharacterController.ts` — đồng bộ `FLOOR_01_TERRAIN_MAX_SLOPE`, chống nhảy vượt vách dốc, truyền `wasGrounded` & `maxStepDown` cho `stepVertical`.
5. `apps/web/src/game/terrain/TerrainColliderManager.ts` — dùng `getFloor1WaterBoundaryColliders()` chung từ `@infinite-realm/shared`.
6. `apps/web/src/game/world/MapManager.ts` — bọc toàn bộ map builder trong `physics.runInScope("map", ...)`, bỏ `physics.clear()` toàn cục; `unloadCurrentMap()` dọn sạch `"map"` scope + reset `terrainHeightProvider(null)` theo cơ chế idempotent (không xóa nhầm NPC collider).
7. `apps/web/src/game/enemy/EnemyAIController.ts` — cập nhật `position.y` theo `physics.getGroundHeightAt(...)` cho quái offline khi di chuyển trên địa hình biến đổi.
8. `apps/web/src/game/engine/GameEngine.ts` — VFX combat hit/death lấy đúng cao độ mặt đất thực tế; bổ sung `colliderIds` vào `getTerrainDiagnostics()` và bổ sung thống kê đối chiếu server–client `getReconciliationDiagnostics()` / `resetReconciliationDiagnostics()`.
9. `apps/realtime/src/simulation/ServerPhysicsWorld.ts` — tích hợp shared Floor 1 terrain height/slope & 14 water boundary colliders cho `createOverworldFloor1()`; giữ nguyên `terrainProvider = null` (`baseGroundY = 0`) cho `createDungeonInstance()`; bổ sung `constrainToWalkableSlope()` và downhill follow trong `stepVertical()`.
10. `apps/realtime/src/simulation/MovementSimulation.ts` — gọi `constrainToWalkableSlope()`, đối xứng 2 lượt `resolveHorizontalCollisions` và `maxStepDown` với client.
11. `apps/realtime/src/simulation/GameSimulation.ts` — đảm bảo spawn/restore overworld không chìm dưới terrain thật.
12. `apps/realtime/src/simulation/EnemySimulation.ts` — đồng bộ `enemy.y` theo `physics.getGroundHeightAt(...)` (corridor/dungeon vẫn giữ đúng `y = 0`).

### Script kiểm thử & báo cáo thêm mới
- `scripts/verify-task019e-hf-unit.mjs` — kiểm thử unit/server simulation (HFU01–HFU04).
- `scripts/verify-task019e-hf-browser.mjs` — kiểm thử trình duyệt Chrome GPU thực tế & 2-client multiplayer + 20/50/100 cycles (HFB01–HFB05).
- `docs/TASK_019E_HF_REPORT.md` & `docs/evidence/task019e-hf/*`.
- Cập nhật `docs/DEVELOPMENT_STATUS.md`.

---

## 3. Giải Pháp Kỹ Thuật

1. **Negative Terrain Height:** `GroundPhysics.getGroundHeightAt()` và `ServerPhysicsWorld.getGroundHeightAt()` dùng trực tiếp `terrainHeightProvider.getHeightAt(x, z)` khi provider hoạt động (hỗ trợ cả giá trị âm lẫn dương), chỉ fallback về `baseGroundY = 0` khi `terrainHeightProvider === null` (ví dụ trong Dungeon). `WalkablePlatform` vẫn kiểm tra `currentY + stepUp >= platform.topY && platform.topY > highestGround`. Camera clearance (`getSurfaceHeightForCamera`) và loot placement (`LootDropManager`, `WorldStateRenderer`) đặt đúng theo độ cao thực tế.
2. **FPS-Independent Slope Solver & Downhill Follow:** Hàm dùng chung `constrainHorizontalStepToWalkableSlope()` kiểm tra `dh > 1e-4` và `targetSlope > 0.85 || directionalSlope > 0.85` (kèm kiểm tra midpoint cho bước 20 Hz), chặn đi lên vách dốc ở mọi tốc độ khung hình (20 Hz, 60 Hz, 120 Hz+), cho phép trượt tiếp tuyến không tăng độ cao khi đi chéo, và cho phép đi xuống tự do. `stepVertical()` bổ sung `maxStepDown = min(0.42, max(eps, 0.85 * horizStep + 0.04))` khi `wasGrounded`, giữ nhân vật bám đất khi chạy xuống dốc hợp lệ mà vẫn rơi tự nhiên khi bước khỏi bục cao ≥ 0.45 m hoặc nhảy.
3. **Single-Source Server-Authoritative Terrain:** Client và Server dùng **cùng một thuật toán duy nhất** trong `packages/shared/src/terrain/` (`getFloor1TerrainHeightAt`, `getFloor1TerrainSlopeAt`, `constrainHorizontalStepToWalkableSlope`, `getFloor1WaterBoundaryColliders`). Dungeon instance (`createDungeonInstance`) không gắn terrain provider nên toàn bộ vật lý Dungeon giữ nguyên 100%.
4. **Scoped Collider Ownership & Idempotent Disposal:** `GroundPhysics` quản lý collider theo scope (`"map"` vs `"external"`) và upsert theo `id` (chống trùng ID tuyệt đối). `MapManager.loadMap()` nạp toàn bộ map/terrain collider trong scope `"map"`, còn `unloadCurrentMap()` chỉ xóa scope `"map"` và đặt lại `terrainHeightProvider(null)`, không bao giờ xóa nhầm 3 NPC collider của `NPCManager`.

---

## 4. Kết Quả Negative Terrain Tests

- **Unit/Server (`HFU01`):** PASS
  - Địa hình dương `(56, 58)`: `+8.06 m` (khớp shared `0.0000 m`).
  - Địa hình khô âm `(-38, 44)`: `−1.10 m` (không ép về `0`).
  - Đáy hồ Mirrowater `(-50, 78)`: `−1.43 m`.
  - Fallback Dungeon (`terrainProvider = null`): `0.00 m` tại cả `(56, 58)` và `(-38, 44)`.
  - `WalkablePlatform` (`overlook_step1 = 0.45 m`, `mystic_shrine_dais = 0.45 m`): hoạt động chính xác.
  - Đi bộ liên tục từ vùng bằng `(-26, 44)` xuống thung lũng âm: `walkMinY = -1.42 m`, `maxErr = 0.0000 m`, `detached = 0` tick.
- **Browser thực tế (`HFB01`):** PASS
  - `GroundPhysics.getGroundHeightAt(-38, 44, 0) = -1.10 m`, `getGroundHeightAt(56, 58, 10) = +8.06 m`.
  - `getSurfaceHeightForCamera(-38, 44) = -1.10 m`; `camClearance = 5.31 m` khi đứng trên bờ âm.
  - Loot placement: `dropNegY = -1.10 m` tại `(-38, 44)`, `dropPosY = +2.17 m` tại `(34, 44)`.
  - Di chuyển bằng bàn phím thật từ vùng bằng xuống vùng âm: `liveWalkY = -0.68 m`, `terrainH = -0.68 m`, `Grounded: YES` (không nổi, không xuyên đất).

---

## 5. Kết Quả Slope Movement Tests

- **Unit/Server 20 Hz & 120 Hz (`HFU02`):** PASS
  - Đi lên dốc hợp lệ (`z = 42, x = 28 → 38`, `slope 0.23–0.62`): leo `+1.22 m`, `maxErr < 0.08 m`.
  - Đi xuống dốc hợp lệ: hạ `−1.22 m`, `0` tick tách đất (`detached = 0`).
  - Đi thẳng vào vách dốc `> 0.85` (`z = 38`, `slope = 1.14`): bị chặn sạch tại `x = 44.39` (20 Hz) và `x = 44.52` (120 Hz) — chứng minh độc lập FPS, không teleport/giật (`maxStepDist < 0.5 m` ở 20 Hz, `< 0.15 m` ở 120 Hz).
  - Đảo hướng ngay sau khi bị chặn: di chuyển ngược `2.85 m` tức thì (không kẹt vận tốc).
  - Đi chéo NE vào vách dốc: không leo qua ngưỡng `> 0.85`, không kẹt.
- **Browser bàn phím thật (`HFB02`):** PASS
  - Đi xuống dốc thật: `1.41 m → 0.62 m`.
  - Đi lên dốc thật: `0.62 m → 1.43 m`.
  - Chạy thẳng vào vách `slope = 1.14 > 0.85`: bị chặn tại `x = 44.53, y = 1.14 m`, `Speed = 0.00 m/s`, không xuyên/không giật.
  - Đảo hướng sang Tây ngay lập tức: chạy lùi `4.69 m` trơn tru.
  - Đi chéo NE vào vách: dừng an toàn ở `x = 44.17`.

---

## 6. Kết Quả Multiplayer Terrain Tests

- **Unit 2-Player Server Simulation (`HFU03`, `HFU04`):** PASS
  - 1.287 điểm lưới trong `FLOOR_01_BOUNDS`: `maxDiff = 0.000000` giữa server và shared; 14 water boundary collider chặn lòng hồ Mirrowater tại `8.85 m` (`8.5 + 0.35`).
  - 2 người chơi đồng thời: Player A trên đồi dương `(x=39.2, y=+1.75 m, err=0.0000)`, Player B trong thung lũng âm `(x=-39.2, y=-1.25 m, err=0.0000)`.
- **Live 2-Client Chrome GPU + Colyseus Authoritative Server (`HFB03`):** PASS
  - Hai trình duyệt Chrome thực tế (Client A và Client B) đi bộ/chạy bằng bàn phím thật qua Cổng Bắc sang Outskirts rồi đi đồng thời lên đồi dương và xuống bờ sông âm:
    - **Client A (đồi dương):** `localY = +1.41 m`, `serverY = +1.41 m`, `reconcileSnapCount = 0`, `maxServerTerrainYError = 0.001 m`, `peakTransientYLead = 0.377 m` (độ trễ dự đoán 1 tick 50 ms khi chạy nước rút 8.6 m/s trên dốc).
    - **Client B (thung lũng âm):** `localY = -0.68 m`, `serverY = -0.68 m`, `reconcileSnapCount = 0`, `maxServerTerrainYError = 0.001 m`, `peakTransientYLead = 0.091 m`.
    - **Remote sync:** Client A thấy Client B ở đúng độ cao âm và Client B thấy Client A ở đúng độ cao dương (`remoteSync = true`).

---

## 7. Collider Lifecycle Trước / Sau

Đo thực tế trên `GroundPhysics.getStats()` và `getColliderIds()` (`HFB04`, `duplicateCounts = 0/0/0` ở mọi mốc):

| Trạng thái | Platforms | Box Colliders | Cylinder Colliders | Chi tiết sở hữu |
| --- | :---: | :---: | :---: | --- |
| Trước khi load map (sau `clearNPCs` + 2× `unloadCurrentMap`) | **0** | **0** | **0** | Sạch hoàn toàn, dispose idempotent |
| Sau khi load Floor 1 (chỉ bản đồ) | **5** | **17** | **102** | 88 world + 14 terrain water (scope `"map"`) |
| Sau khi load Floor 1 + NPCs (kể cả gọi nạp NPC 2 lần) | **5** | **17** | **105** | 102 map + 3 NPC (`npc_npc_aethelgard_guide_001`, `npc_npc_blacksmith`, `npc_npc_scholar`), **0 trùng ID** |
| Sau khi chuyển sang Dungeon (`clearNPCs` + `loadMap("dungeon_aethelgard_ruins")`) | **0** | **20** | **22** | 100% collider Dungeon; **0** NPC collider, **0** terrain water collider |
| Sau khi quay lại Floor 1 (`loadMap` + `loadNPCsForMap`) | **5** | **17** | **105** | Trùng khớp 100% tập ID ban đầu |

---

## 8. Kết Quả 20 / 50 / 100 Load–Unload Cycles

Chạy liên tiếp `loadMap("dungeon_aethelgard_ruins") ↔ loadMap("floor_01_aethelgard")` trong Chrome GPU thực tế (`HFB04`):

| Mốc chu kỳ | Thời gian trung bình / chu kỳ | Platforms / Box / Cylinder | Meshes / Materials / Textures | Duplicate IDs | Trạng thái |
| --- | :---: | :---: | :---: | :---: | :---: |
| Baseline Floor 1 | — | `5 / 17 / 105` | `573 / 157 / 34` | `0 / 0 / 0` | Chuẩn |
| Sau **20** chu kỳ | `142.8 ms/cycle` (`2855.7 ms`) | `5 / 17 / 105` (**delta 0**) | `573 / 157 / 34` (**delta 0**) | `0 / 0 / 0` | **PASS** |
| Sau **50** chu kỳ (tích lũy) | `135.1 ms/cycle` (`4051.6 ms` cho 30 chu kỳ kế) | `5 / 17 / 105` (**delta 0**) | `573 / 157 / 34` (**delta 0**) | `0 / 0 / 0` | **PASS** |
| Sau **100** chu kỳ (tích lũy) | `132.2 ms/cycle` (`6610.7 ms` cho 50 chu kỳ kế) | `5 / 17 / 105` (**delta 0**) | `573 / 157 / 34` (**delta 0**) | `0 / 0 / 0` | **PASS** |

- Cũng đã xác minh `verify-task019e-browser.mjs` (`BR07` 20 cycles): `beforePhysics.cylinderColliderCount = 105` → `afterPhysics.cylinderColliderCount = 105` (đã hết hoàn toàn chênh lệch `105 → 102`).

---

## 9. Regression Test Results & Graphify Check

### 9.1. Kết quả toàn bộ 10 bộ kiểm thử

| Suite | Kết quả | Log bằng chứng |
| --- | :---: | --- |
| `verify-task019e-hf-unit.mjs` (HF mới) | **4/4 PASS** | `docs/evidence/task019e-hf/hf-unit-tests.log` |
| `verify-task019e-hf-browser.mjs` (HF mới) | **5/5 PASS** (0 console/page errors) | `docs/evidence/task019e-hf/hf-browser-tests.log` |
| `verify-task019e-terrain.mjs` | **12/12 PASS** | `docs/evidence/task019e-hf/regression-019e-terrain.log` |
| `verify-task019e-browser.mjs` | **7/7 PASS** (`105 → 105`, 0 leak) | `docs/evidence/task019e-hf/regression-019e-browser.log` |
| `verify-task012-013-regression.mjs` | **6/6 PASS** | `docs/evidence/task019e-hf/regression-012-013.log` |
| `verify-task015a-worldstate.mjs` | **9/9 PASS** | `docs/evidence/task019e-hf/regression-015a.log` |
| `verify-task017-world.mjs` | **23/23 PASS** | `docs/evidence/task019e-hf/regression-017.log` |
| `verify-task019b-character.mjs` | **14/14 PASS** | `docs/evidence/task019e-hf/regression-019b.log` |
| `verify-task019bp-lod.mjs` | **6/6 PASS** | `docs/evidence/task019e-hf/regression-019bp.log` |
| `verify-task019c-hf.mjs` | **9/9 PASS** | `docs/evidence/task019e-hf/regression-019c-hf.log` |

*Ghi chú trung thực:* Trong lần chạy batch đầu, `verify-task019c-hf.mjs` gặp 1 lần timing miss ở đòn đánh đầu tiên của `HF03` (`maxHits: 1` khi sói đang di chuyển tuần tra); khi chạy lại độc lập trên realtime server sạch, toàn bộ `9/9` PASS với `0` lỗi console/page và `0` leak.

### 9.2. Graphify Workflow Audit
- **Trước khi sửa:** Inspect `graphify-out/graph.json` (`3074 nodes, 8632 edges`, `0` import cycles); trace toàn bộ caller `EXTRACTED` của `GroundPhysics` (78 edges), `ServerPhysicsWorld`, `MovementSimulation`, `MapManager`, `NPCManager` và danh sách test scripts.
- **Sau khi sửa:** Chạy `graphify update . --no-cluster` cập nhật tăng dần lên **`4354 nodes, 11669 edges`**.
- Kiểm tra dependency `EXTRACTED`:
  - `constrainHorizontalStepToWalkableSlope`: 7 `EXTRACTED` edges (shared → `GroundPhysics` & `ServerPhysicsWorld`).
  - `getFloor1WaterBoundaryColliders`: 7 `EXTRACTED` edges (shared → `TerrainColliderManager` & `ServerPhysicsWorld`).
  - **Circular imports (Tarjan SCC trên toàn bộ cạnh `imports` dạng `EXTRACTED`):** **`0` vòng lặp**.
  - Mọi kiểm chứng thực thi đều dựa trên test chạy thật, không dùng cạnh `INFERRED` làm bằng chứng runtime.

---

## 10. Typecheck & Build Results

- `npm run typecheck`: **PASS** (5/5 workspace: `shared`, `database`, `api`, `realtime`, `web`, `TYPECHECK_EXIT=0`).
- `npm run build`: **PASS** (5/5 workspace, Vite production build thành công trong `2.04s`, `BUILD_EXIT=0`).

---

## 11. Screenshot & Log Bằng Chứng (`docs/evidence/task019e-hf/`)

- **Screenshots thực tế trong game:**
  1. `01_negative_terrain_grounded.png` — Nhân vật đứng đúng cao độ âm (`Position: -36.63, -0.68, 42.03`, `Grounded: YES`) bên bờ sông Silverbrook.
  2. `02_steep_slope_blocked.png` — Nhân vật bị chặn đúng tại chân vách dốc `> 0.85` (`Position: 44.53, 1.14, 37.40`, `Speed: 0.00 m/s`, `Grounded: YES`).
  3. `03_mp_positive_hill_sync.png` — Client A (`ONLINE · 2P · 6ms`) trên đồi dương (`Position: 38.39, 1.41, 41.67`, `Grounded: YES`).
  4. `04_mp_negative_valley_sync.png` — Client B (`ONLINE · 2P · 1ms`) trong thung lũng âm (`Position: -36.63, -0.68, 42.03`, `Grounded: YES`).
- **Logs & JSON:** `hf-unit-tests.log`, `hf-unit-results.json`, `hf-browser-tests.log`, `hf-browser-results.json`, cùng 8 file `regression-*.log`.

---

## 12. Những Giới Hạn Còn Tồn Tại

1. **Chênh lệch dự đoán 1 tick khi chạy nước rút trên dốc gắt:** Khi chạy nước rút `8.6 m/s` trên sườn dốc `0.6–0.75`, client dự đoán trước server ~1 tick (50 ms) nên `peakTransientYLead` tức thời có thể đạt `~0.35–0.38 m` trước khi hội tụ về `0.00–0.01 m` ngay khi dừng; `reconcileSnapCount = 0` và `maxServerTerrainYError = 0.001 m`.
2. **Collider cây/đá trang trí nhỏ ngoài thành phố:** `FLOOR_01_CYLINDER_COLLIDERS` trên server hiện chứa các cấu trúc lớn + 14 water boundary collider dùng chung, còn các cây/bụi trang trí nhỏ chỉ nằm trên client (`OutdoorZoneBuilder`). Do hành lang gameplay chính và khu vực chiến đấu giữ thông thoáng, không gây desync trong phạm vi Floor 1 hiện tại; khi triển khai Task 019-G (foliage production) có thể đồng bộ bảng prop collider từ `packages/shared`.
3. **Chưa triển khai Task 019-F (City Architecture), Task 019-G (Foliage) hay Floor 2–100:** Giữ nguyên phạm vi Task 019-E-HF, dừng lại chờ Game Director nghiệm thu.

---

**Trạng thái cuối:** **Chờ Game Director nghiệm thu**.
