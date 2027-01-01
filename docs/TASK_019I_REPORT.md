# TASK 019-I REPORT — WORLD INTERACTION & EXPLORATION SYSTEM

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `0c0bee62322298e7328da4fa623c985c982a9e22` (Task 019-HF)
- **Status:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted; chưa triển khai Task 020 / Floor 2–100)
- **Evidence Folder:** `docs/evidence/task019i/`

---

## 1. Kiến trúc hệ thống (100-Floor Reusable, Zero Duplication)

Hệ thống được thiết kế configuration-driven, dùng chung một nguồn sự thật duy nhất tại `@infinite-realm/shared`, tích hợp trực tiếp vào **Inventory/Loot** (Task 010), **NPC Line-of-Sight** (Task 006), **Server Authority & PostgreSQL 17** (Task 014-A / 015 / 015-A), và **Map Lifecycle** (Task 017 / 019-E–H).

### 1.1 Shared Catalog (`packages/shared/src/world/worldInteractables.ts`)
- Định nghĩa `WorldInteractableDefinition`, `WorldInteractableKind` (`RESOURCE_TREE`, `RESOURCE_ORE`, `RESOURCE_HERB`, `RESOURCE_RELIC`, `EXPLORATION_POINT`, `TREASURE_CHEST`), `TreasureChestTier` (`COMMON`, `RARE`, `HIDDEN`), `WorldInteractableState`.
- 16 đối tượng tương tác thực tế cho **Floor 1 — Kingdom of Aethelgard** (4 đối tượng/biome, tọa độ không chồng lấn collider/NPC/cổng):
  - **Sanctuary Capital (4):** `int_f1_city_tablet_01` (Bia Khởi Nguyên — Lore), `int_f1_city_landmark_01` (Mạch Nguồn Đài Phun Nước — Lore), `int_f1_city_chest_common_01` (Rương Phổ Thông Cổng Bắc), `int_f1_city_relic_01` (Mảnh Đá Cổng Thành Cổ).
  - **Emerald Outskirts (4):** `int_f1_outskirts_tree_01` (Cây Sồi Lục Bảo), `int_f1_outskirts_ore_01` (Mạch Quặng Bạc Silverbrook), `int_f1_outskirts_landmark_01` (Cột Mốc Thương Nhân — Lore), `int_f1_outskirts_chest_common_01` (Rương Phổ Thông Bờ Sông).
  - **Lumina Mystic Forest (4):** `int_f1_forest_herb_01` (Thảo Dược Phát Sáng Lumina), `int_f1_forest_tree_01` (Cổ Thụ Nhựa Aether), `int_f1_forest_secret_01` (Đền Thờ Rừng Lumina Bí Ẩn — Lore), `int_f1_forest_chest_rare_01` (Rương Hiếm Rừng Sâu).
  - **Ancient Ruins (4):** `int_f1_ruins_ore_01` (Mạch Đá Cổ Ngữ), `int_f1_ruins_tablet_01` (Bia Đá Cổ Aethelgard Ruins — Lore), `int_f1_ruins_relic_01` (Di Vật Pha Lê Cổ Đại), `int_f1_ruins_chest_hidden_01` (Rương Ẩn Phế Tích Cổ).
- Bổ sung 4 nguyên liệu mới vào catalog Inventory hiện có (không tạo inventory mới): `item_aethelgard_timber`, `item_silver_ore`, `item_lumina_herb`, `item_runestone_shard`.

### 1.2 Client Modules (`apps/web/src/game/interaction/`)
| Module | Vai trò |
| --- | --- |
| `WorldInteractionTypes.ts` | Kiểu dữ liệu HUD (`NearbyWorldInteractableInfo`, `ActiveGatherState`, `ActiveLoreModal`, `WorldInteractionToast`, `WorldInteractionHUDState`) |
| `WorldInteractionRegistry.ts` | Tra cứu đối tượng theo `mapId` / `id` từ `@infinite-realm/shared` |
| `WorldInteractable.ts` | Thực thể 3D sử dụng **Shared Material Pool** (17 `StandardMaterial` dùng chung, **0 extra lights**, 0 mesh mới khi tương tác, hỗ trợ hiệu ứng pulse/nắp rương mở/trạng thái cạn kiệt & dispose sạch) |
| `WorldInteractionDetector.ts` | Phát hiện mục tiêu trong tầm, tái sử dụng `LineOfSightChecker` từ Task 006 (`NPCInteractionManager`), ưu tiên theo `canInteract → priority → distance → id` |
| `WorldInteractionFeedback.ts` | Quản lý Toast phần thưởng & Lore Modal tự hết hạn |
| `WorldInteractionService.ts` | Điều phối tải/dọn theo `WorldManager.onMapLoaded`, thanh tiến trình thu thập có đồng bộ mốc thời gian với server, đồng bộ trạng thái node & tiến độ khám phá |
| `index.ts` | Barrel export |

### 1.3 Server Authority & Database Persistence
- **PostgreSQL 17 (`packages/database/prisma/schema.prisma`):** Thêm bảng `player_world_discoveries` (`@@unique([characterId, interactableId])`, `@@index([characterId, floorId])`) — hỗ trợ 100 tầng, gắn chặt với `Character`.
- **Realtime Simulation (`apps/realtime/src/simulation/WorldInteractionSimulation.ts`):**
  - Kiểm tra khoảng cách với vị trí authoritative của người chơi (`interactionRadius + 1.25m`).
  - Kiểm tra thời gian thu thập (`GATHER_TOO_EARLY`), khóa độc quyền node đang thu thập (`INTERACTABLE_BUSY`), cạn kiệt (`INTERACTABLE_DEPLETED`) và hồi sinh định kỳ qua `tick()`.
  - Kiểm tra cooldown theo nhân vật (`INTERACT_COOLDOWN`) và chống replay `requestId` (`DUPLICATE_REQUEST`).
  - Chặn nhận thưởng trùng cho rương (`CHEST_ALREADY_OPENED`) & điểm khám phá (`ALREADY_DISCOVERED`).
  - Roll phần thưởng 100% phía server từ `WorldInteractableDefinition`.
- **Validation & Rate Limiting (`InputValidator.ts`, `RateLimiter.ts`):** `.strict()` chặn mọi trường giả mạo (`gold`, `exp`, `itemId`, `x`, `z`...) bằng `FORBIDDEN_CLIENT_FIELD`.
- **ACID Persistence (`AuthoritativeGameplaySink.persistWorldInteractionReward`):** Khóa hàng `FOR UPDATE` trên `characters`, xác minh unique constraint chống nhận trùng ngay cả khi retry/reload, cộng EXP/Gold/Inventory nguyên tử.
- **API Read Endpoint (`apps/api/src/routes/characters.routes.ts`):** `GET /api/characters/:id/discoveries?floorId=floor_01`.

---

## 2. Kết quả Kiểm thử

### 2.1 Unit Tests (`scripts/verify-task019i-unit.mjs` — **10/10 PASS**)
- `WI01`: Detector ưu tiên đúng `priority`, khoảng cách và Line-of-Sight.
- `WI02`: Server chặn tương tác ngoài tầm (`INTERACT_OUT_OF_RANGE`) và chấp nhận trong tầm.
- `WI03`: Server chặn cooldown (`INTERACT_COOLDOWN`) và replay `requestId` (`DUPLICATE_REQUEST`).
- `WI04`: Thu thập tài nguyên kiểm tra thời gian (`GATHER_TOO_EARLY`), chuyển `DEPLETED` và roll vật phẩm phía server.
- `WI05`: Node cạn kiệt từ chối thu thập mới cho tới khi `tick()` hồi sinh về `AVAILABLE`.
- `WI06`: Điểm khám phá trả Lore + cập nhật tiến độ `1/16 (6%)` và chặn nhận trùng (`ALREADY_DISCOVERED`).
- `WI07`: Rương kho báu roll loot table + 90 Gold phía server và chặn mở lần 2 (`CHEST_ALREADY_OPENED`).
- `WI08`: 2 người chơi cùng tranh 1 node thảo dược -> đúng 1 người nhận thưởng (`INTERACTABLE_BUSY` → `INTERACTABLE_DEPLETED`, 0 nhân bản).
- `WI09`: `InputValidator` chặn payload giả mạo `gold`/`itemId` bằng `FORBIDDEN_CLIENT_FIELD`.
- `WI10`: 0 circular imports trong `apps/web/src/game/interaction/`.

### 2.2 Browser, PostgreSQL & 2-Client Multiplayer E2E (`scripts/verify-task019i-browser.mjs` — **8/8 PASS**)
- `WIB01`: Floor 1 tải đủ 16 đối tượng tương tác + badge `Khám phá Tầng 1: 0/16 (0%)`.
- `WIB02`: Nhân vật đi bộ WASD tới `Bia Khởi Nguyên Aethelgard`, mở Lore modal, lưu thành công vào PostgreSQL (`GET /api/characters/:id/discoveries`).
- `WIB03`: Mở `Rương Tiếp Tế Cổng Bắc`, nhận Gold/Item trong PostgreSQL (`gold = 40`), gửi lại yêu cầu mở trùng bị chặn (`gold` giữ nguyên `40`).
- `WIB04`: 2 client thật cùng nhấn thu thập `Mảnh Đá Cổng Thành Cổ` đồng thời -> đúng 1 client thắng (`aWon=true, bWon=false`), cả 2 client đồng bộ trạng thái `DEPLETED`.
- `WIB05`: Đi bộ sang Emerald Outskirts, khai thác `Cây Sồi Lục Bảo`, nhận `item_aethelgard_timber` vào Inventory PostgreSQL & hiện trạng thái `Đang hồi sinh (20s)`.
- `WIB06`: Reload/Reconnect khôi phục đúng `DISCOVERED`/`OPENED` từ PostgreSQL và chặn tuyệt đối nhận lại thưởng rương (`gold = 45 → 45`).
- `WIB07`: 20 chu kỳ Floor 1 ↔ Dungeon (Post-GC): `meshes = 1240 → 1240`, `materials = 220 → 220`, `lights = 2`, JS Heap `188.57 → 193.30 MB (+4.73 MB)`, `0` leaks.
- `WIB08`: `0` console errors, `0` page errors trên cả 2 client.

---

## 3. Visual Evidence (`docs/evidence/task019i/`)

1. `01_exploration_lore.png` — Lore modal `Biên Niên Sử Vương Quốc Aethelgard` (+35 EXP · +15 Gold) & tiến độ `1/16 (6%)`.
2. `02_treasure_chest_opened.png` — Rương Tiếp Tế Cổng Bắc mở nắp + toast thưởng + tiến độ `2/16 (13%)`.
3. `03_resource_gathering_bar.png` — 2 người chơi thật cùng tương tác Mảnh Đá Cổng Thành Cổ với thanh tiến trình thu thập & log server chặn nhận trùng.
4. `04_outskirts_tree_gathered.png` — Cây Sồi Lục Bảo tại Emerald Outskirts sau khi khai thác (`Đang hồi sinh (20s)`), nhân vật lên Lv.2 & tiến độ `4/16 (25%)`.
5. `unit-results.json` & `browser-results.json` — Số liệu kiểm thử chi tiết.

---

## 4. Performance, Resource Lifecycle, Regression, Build & Graphify

- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`, `1366×768`.
- **Chi phí tài nguyên 16 World Interactables:** `+53` meshes (`1187 → 1240`), `+17` shared materials (`203 → 220`), `+0` textures (`68`), `+0` lights (`2`), 0 mesh mới khi tương tác, **0 leak** qua 20 chu kỳ Floor 1 ↔ Dungeon.
- **Regression:** Task 019-I (`10/10` unit, `8/8` browser), Task 019-HF (`8/8`, `6/6`), Task 019-H (`6/6`, `6/6`), Task 019-G/G-HF (`8/8`, `5/5`, `4/4`), Task 019-F/F-HF (`8/8`, `5/5`, `7/7`), Task 019-E/E-HF (`12/12`, `4/4`, `5/5`, `7/7`), Task 012–013 (`6/6`), Task 015-A (`9/9`), Task 017 (`23/23`), Task 018 (`35/35`), Task 019-B (`14/14`), Task 019-B-P (`6/6`), Task 019-C-HF (`HF01–HF09` đã xác minh PASS).
- **Typecheck & Build:** **5/5 workspaces PASS**.
- **Graphify:** Đã cập nhật incremental, **`0` circular imports**.

---

## 5. Known Limitations

1. Các đối tượng tương tác 3D hiện dùng procedural low-poly mesh chia sẻ `StandardMaterial` (nhẹ, 0 texture mới, 0 extra lights); có thể nâng cấp sang GLB prop chuyên dụng ở giai đoạn art polish sau mà không đổi `WorldInteractionService` hay giao thức server.
2. Mục tiêu thu thập nguyên liệu chưa gắn trực tiếp vào bảng Quest mới (giữ nguyên 4 Quest hiện có của Task 012 theo phạm vi không mở rộng ngoài Task 019-I).
