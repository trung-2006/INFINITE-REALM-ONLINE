# TASK 019-E — PRE-FLIGHT AUDIT (FLOOR 1 TERRAIN & LANDSCAPE)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Nhánh:** `main`
- **Baseline commit theo yêu cầu:** `db696f30c6f818ef22871645a0e7cc35d63b71c0`
- **HEAD khi audit:** `4138c94` (`chore: ignore graphify-out artifacts`, nằm trên `db696f3`)
- **Ngày audit:** 2026-12-30
- **Phạm vi:** chỉ đọc và phân tích trước khi triển khai Task 019-E.

---

## 1. Hiện Trạng Terrain & Thế Giới Floor 1

### 1.1. Terrain hiện tại được tạo ở đâu

- `apps/web/src/game/world/builders/TerrainBuilder.ts` tạo:
  - `floor01TerrainGround` bằng `MeshBuilder.CreateGround` với `width: mapConfig.terrainSize.width`, `height: mapConfig.terrainSize.depth`, `subdivisions: 6`, đặt tại `(0, 0, mapConfig.terrainSize.centerZ)`.
  - Material: `palette.grassMat` (StandardMaterial dùng chung từ `SharedMaterials.ts`).
  - `FLOOR_01_MAP_CONFIG.terrainSize = { width: 190, depth: 220, centerZ: 46 }`.
- Ngoài ra `TerrainBuilder` tạo:
  - 7 dải `dirtRoad_*` phẳng ở `y = 0.018`.
  - 9 `distantPeak_*` (cylinder núi xa) và 3 cụm `skyIsland_*` (đảo nổi).
- Không có dữ liệu heightmap, không có chunk, không có LOD, không có material PBR, không có collider địa hình; toàn bộ mặt đất ngầm định `y = 0`.

### 1.2. Luồng quản lý Map / Zone / Spawn

- `WorldManager` (`apps/web/src/game/world/WorldManager.ts`):
  - Khởi tạo `MapManager`, `ZoneManager`, `SpawnManager`.
  - `loadMap(mapId)` gọi `mapManager.loadMap(mapConfig)`, nạp zone và spawn.
  - `update(playerX, playerZ, elapsedSeconds)` gọi `activeMapRuntime.updateAmbient(elapsedSeconds)` và cập nhật zone/interaction marker.
- `MapManager` (`apps/web/src/game/world/MapManager.ts`):
  - `loadMap()` gọi `unloadCurrentMap()`, `physics.clear()`, `physics.setWorldBounds(mapConfig.playableBounds)`.
  - Tạo atmosphere (2 đèn: Hemispheric + Directional), `ShadowGenerator`, `WorldMaterialPalette`.
  - Với `floor_01_aethelgard`: gọi lần lượt `buildTerrainAndBackdrop`, `buildStartingCity`, `buildOutdoorAndMysticForest`, `buildDungeonGate`.
  - Với `dungeon_aethelgard_ruins`: gọi `buildAethelgardDungeonMap` (không được thay đổi).
  - `dispose()` gọi dispose các section, palette, shadow generator, đèn.
- `ZoneManager` / `ZoneConfig`:
  - 4 zone overworld: `STARTING_CITY` (X −35…35, Z −34…34), `OUTSKIRTS` (X −70…70, Z −34…70), `MYSTIC_FOREST` (X −70…70, Z 70…106), `DUNGEON_GATE` (X −70…70, Z 106…136).
  - Dungeon: 4 zone `DUNGEON_ENTRANCE`, `DUNGEON_CORRIDOR`, `DUNGEON_SANCTUARY`, `DUNGEON_BOSS_CHAMBER`.
- `WorldConfig`: `DEFAULT_WORLD_CONFIG` gồm `FLOOR_01_MAP_CONFIG` và `DUNGEON_AETHELGARD_MAP_CONFIG`, shadow map 1024.
- `packages/shared/src/worldRegistry.ts`: nguồn sự thật Task 017 gồm zone canonical, 9 spawn, 7 portal, bounds, capacity, policy.

### 1.3. GroundPhysics & va chạm hiện tại

- `apps/web/src/game/physics/GroundPhysics.ts`:
  - `baseGroundY = 0`; `getGroundHeightAt()` bắt đầu từ `baseGroundY`, sau đó xét `WalkablePlatform` (hình chữ nhật hoặc trụ) với `maxStepUp` (mặc định 0.28).
  - `getSurfaceHeightForCamera()` cũng bắt đầu từ `baseGroundY` + platform.
  - `resolveHorizontalCollisions()` xử lý BoxCollider, CylinderCollider, cạnh WalkablePlatform (2 pass).
  - `stepVertical()` xử lý step-up mượt (`stepUpSpeed = 9.0`), trọng lực, grounded epsilon.
  - `clampToWorldBounds()` kẹp theo `playableBounds` (X −64…64, Z −30…124).
- `ThirdPersonCamera.enforceGroundClearance()` dùng `physics.getSurfaceHeightForCamera()`.
- `WorldStateRenderer` dùng `physics.getSurfaceHeightForCamera()` khi đặt loot trên mặt đất.

### 1.4. Server-authoritative physics

- `apps/realtime/src/simulation/ServerPhysicsWorld.ts` là bản port Babylon-free của `GroundPhysics`, cũng dùng `baseGroundY = 0` và `FLOOR_01_*` colliders/platforms từ `WorldSimulationConfig.ts`.
- `GameSimulation`, `EnemySimulation`, `DungeonSimulation` spawn player/enemy tại `y = 0`.
- `MovementSimulation` gọi `ServerPhysicsWorld.stepVertical()`.
- Kết luận: mọi vị trí gameplay hiện tại (spawn, portal, NPC, Forest Wolf, công trình, bàn thờ, cầu gỗ) đều giả định `y = 0`.

### 1.5. Props / water / collider hiện có

- `StartingCityBuilder`: plaza, boulevard, fountain, clock tower, 6 tòa nhà, tường thành, cổng bắc, observation terrace (3 platform), đèn, chậu hoa, cây; tất cả đặt theo `y = 0`, có box/cylinder collider.
- `OutdoorZoneBuilder`:
  - Pond tại `(-22, 52)` bán kính 9.2, mặt nước `y = 0.04`, rim đá, cầu gỗ `pond_pier` (`topY = 0.37`), cylinder collider hồ `(-20.2, 52, r=6.4)`.
  - Stream tại `(-21, 69)`, kích thước 3.4 × 24, `y = 0.035`.
  - Windmill tại `(24, 50)`, collider bán kính 3.0.
  - 29 cây, 12 boulders, 14 bushes, 6 crystals, shrine dais tại `(20, 88)` (`topY = 0.45`), collider tương ứng.
- `DungeonGateBuilder`: courtyard tại `(0, 115.5)` bán kính 12.2 (`y = 0.028`), interaction pad `(0, 118.5)`, archway `z = 124`, 4 obelisks, cliff walls, portal threshold collider.
- Dungeon map (`DungeonMapBuilder`) hoàn toàn tách biệt, không được thay đổi.

### 1.6. Ràng buộc tương thích Task 017 / test hiện có

- Spawns: `(0,0,-7)`, `(0,0,26)`, `(0,0,39)`, `(0,0,63)`, `(0,0,75)`, `(0,0,99)`, `(0,0,111)`, `(0,0,113.5)`, `(0,0,-28)`.
- NPCs: Aeliana `(3.4,0,-4.2)`, Blacksmith `(13.4,0,-10.8)`, Scholar `(-17.4,0,3.4)`.
- Forest Wolves: `(7.5,0,50.5)`, `(-6.8,0,60.0)`, `(18.0,0,57.0)`.
- Portals: `(0,0,32)`, `(0,0,36)`, `(0,0,68)`, `(0,0,72)`, `(0,0,104)`, `(0,0,108)`, `(0,0,118.5)`.
- Test `verify-task019b-character.mjs` B11 kiểm tra `|tel.position.y| < 0.25` sau di chuyển/nhảy tại Sanctuary Plaza.
- Nhiều test regression tạo nhân vật với `PATCH posY = 0` và đi bộ bằng input thật; server authoritative vẫn dùng `y = 0`.
- `verify-task019c-hf.mjs` kiểm tra 0 leak sau 20 reconnect và 20 chu kỳ dungeon, 0 console/page errors.

---

## 2. Phát Hiện & Quyết Định Kiến Trúc

### 2.1. Xung đột cần giải quyết

Yêu cầu Task 019-E đòi hỏi terrain có độ cao thật, `TerrainHeightProvider` và `GroundPhysics` không dựa vào `y = 0` cố định. Tuy nhiên runtime Task 017 và server authoritative đang giả định toàn bộ vùng chơi phẳng ở `y = 0`.

### 2.2. Quyết định

1. **Tạo height field deterministic dùng chung trong `packages/shared/src/terrain/`** (`floor1TerrainHeight.ts`, `floor1TerrainData.ts`) để client, test và tương lai server dùng cùng một nguồn.
2. **Giữ hành lang gameplay phẳng chính xác `y = 0`** thông qua các mask làm phẳng có kiểm soát:
   - Sanctuary Capital plateau (X −42…42, Z −36…38).
   - Đường thương nhân uốn lượn từ Z −36…132.
   - Đồng cỏ sói, hồ hiện có + cầu gỗ, cối xay gió, đài Shrine + đường nhánh, sân Dungeon Gate.
   - Nhờ vậy toàn bộ spawn, portal, NPC, quái, công trình, collider và server `y = 0` giữ nguyên 100%.
3. **Tạo địa hình thật ở vùng ngoại vi** (ngoài hành lang gameplay):
   - Đồi thoải đa tần số, thung lũng, sống núi đá vôi, cao nguyên Ancient Ruins, vách đá.
   - Thung lũng sông Silverbrook, lòng hồ Mirrowater, suối Lumina.
4. **Tích hợp `TerrainHeightProvider` vào `GroundPhysics`**:
   - `getGroundHeightAt()` lấy `max(baseGroundY, terrainHeight)` thay vì chỉ `baseGroundY`.
   - `getSurfaceHeightForCamera()` dùng độ cao terrain + mặt nước.
   - Thêm `constrainToWalkableSlope()` chặn đi lên sườn dốc > ngưỡng (0.85) trong `CharacterController`.
   - Server authoritative không đổi trong Task 019-E vì hành lang gameplay vẫn `y = 0`; height field đã đặt trong shared để có thể đồng bộ server ở task mở rộng sau.
5. **Không xóa procedural fallback**: `TerrainBuilder` vẫn tạo ground phẳng cũ cho map không có terrain definition; Floor 1 dùng `TerrainWorldBuilder`.
6. **Water hiện có giữ nguyên** (pond + pier + stream cũ), bổ sung 3 vùng nước mới có tên theo thiết kế: Silverbrook River, Mirrowater Lake, Lumina Forest Stream.
7. **Không thay đổi**: dungeon map/physics, NPC/Enemy/Boss config, quest, combat, DB schema, portal IDs, spawn IDs, zone keys.

---

## 3. Kết Luận Audit

- Đã xác định đầy đủ điểm tạo terrain cũ, luồng MapManager/WorldManager/ZoneManager, GroundPhysics, server physics, props, water, bounds, spawn/portal/NPC/enemy và các test ràng buộc.
- Phương án “shared deterministic height field + flattened gameplay corridor + real surrounding landscape + TerrainHeightProvider in GroundPhysics” thỏa yêu cầu Task 019-E mà không phá vỡ Task 017 hay server authoritative hiện tại.
- Sẵn sàng triển khai theo thiết kế tại `docs/TASK_019E_DESIGN.md`.
