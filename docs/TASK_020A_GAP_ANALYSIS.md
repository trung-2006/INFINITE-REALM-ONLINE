# TASK 020-A — AUDIT & GAP ANALYSIS (22 SYSTEMS)

- **Dự án:** INFINITE REALM ONLINE
- **Baseline kiểm toán:** `61833039973c621977ad15f8d24effe7395face9`
- **Phương pháp:** Kiểm tra trực tiếp mã nguồn across 5 workspaces (`shared`, `database`, `api`, `realtime`, `web`) kết hợp truy vết phụ thuộc bằng **Graphify** (`5,233` nodes, `13,857` edges, `0` circular imports).

---

## 1. Ma trận đánh giá 22 hệ thống hiện có

Phân loại rõ 4 mức độ trưởng thành thực tế:
- **Hoàn thành (Production / Ready):** Đầy đủ logic, server-authoritative, đã test & nối vào gameplay online.
- **Tích hợp một phần (Partially Integrated):** Hệ thống lõi đã chạy tốt nhưng thiếu dây nối sang hệ thống khác để chạy trơn tru 18 bước Vertical Slice.
- **Mới có khung (Framework Only):** Có cấu trúc/UI/hội thoại khung nhưng chưa có gameplay server thực tế.
- **Chưa có gameplay thực tế (Missing):** Chưa triển khai trong runtime.

| # | Hệ thống | Task gốc | Mức độ hiện tại | Đánh giá thực tế từ mã nguồn |
| --- | --- | --- | --- | --- |
| 1 | **Character Controller** | 004 / 019-E-HF | **Hoàn thành** | WASD, sprint, jump, fall, slope limit `0.85`, negative terrain height, collider parity client/server. |
| 2 | **Character Animation & 3D Models** | 019-B / B-P / C-HF | **Hoàn thành** | `anime_swordsman_player.glb` (11 clips) + 7 GLB NPC/Monster/Boss (CC0), `ModelCache` refCount, LOD 4 bậc, Shadow Budget. |
| 3 | **Camera** | 004 / 019-E-HF | **Hoàn thành** | `ThirdPersonCamera` + ground/terrain clearance thực tế. |
| 4 | **World / Terrain / City / Foliage** | 005 / 019-E/F/G | **Hoàn thành** | 4 biome, 42 terrain chunks, 700m×700m Sanctuary Capital (8 districts, 123 buildings, 144 shared colliders), 2,399 foliage thin instances, 24 hero colliders, post-GC 0 leak. |
| 5 | **Atmosphere (Lighting/Sky/Weather/Audio)** | 019-H / 019-HF | **Hoàn thành** | 2-light budget, mượt độc lập FPS (`1 - e^(-k*dt)`), `setAtmosphereIndoorOverride()`, Dungeon tắt sky/rain. |
| 6 | **NPC Interaction** | 006 / 019-C | **Tích hợp một phần** | Framework + 3 NPC hoạt động, **NHƯNG phát hiện lỗi lệch NPC ID & tọa độ giữa Client và Server** (xem Mục 2 — Gap G1). |
| 7 | **Quest System** | 012 / 012-A / 015 | **Tích hợp một phần** | 4 quest đầu hoạt động và có PG persistence, **NHƯNG thiếu 4 loại objective mới** (`GATHER_RESOURCE`, `DISCOVER_LOCATION`, `CLEAR_DUNGEON`, `DEFEAT_BOSS`), thiếu push `QUEST_PROGRESS_SYNC` realtime và bị nhân bản catalog ở 3 nơi (G2, G3, G4). |
| 8 | **Enemy AI** | 007 / 015 | **Hoàn thành** | 7-state FSM server-authoritative (`Forest Wolf`, `Dungeon Wolf`, `Skeleton Guard`, `Elite`, `Boss`), respawn, sync `WorldState`. |
| 9 | **Combat** | 007 / 015 | **Hoàn thành** | Server-authoritative hit/crit/defense/death/respawn, 0 local damage khi online. |
| 10 | **Skills** | 009 / 015 | **Hoàn thành** | 4 kỹ năng active (`1–4`), MP resource, cooldown, projectile/AOE trên server. |
| 11 | **Progression & Stats** | 008 / 014 / 015 | **Hoàn thành** | Level/EXP/STR/VIT/AGI/DEX, `computeFinalCharacterStats` authoritative, `CharacterStatusPanel`. |
| 12 | **Inventory** | 010 / 014-A / 019-I-HF | **Hoàn thành** | 30 slots + Gold, PG `FOR UPDATE`, `planMultiItemInventoryPlacement` chống mất đồ khi đầy túi. |
| 13 | **Equipment** | 011 / 014-A / 019-B | **Tích hợp một phần** | 6 slot + atomic swap + 3D socket + multiplayer sync hoàn chỉnh. **Tuy nhiên** `STARTER_INVENTORY_ITEMS` đang tặng sẵn cả 6 món (kể cả `equip_wolf_fang_necklace` Lv.2) ngay lúc tạo NV, còn Blacksmith chế tạo/cường hóa mới là **Framework Only** (hội thoại báo "chưa mở cửa") — cần chốt luồng Bước 14 sạch sẽ (G7). |
| 14 | **Loot** | 010 / 015 | **Hoàn thành** | Server loot roll (`SERVER_ENEMY_LOOT_TABLE`), 3D drops, owner-locked pickup, PG persistence. |
| 15 | **Dungeon** | 013 / 015 | **Tích hợp một phần** | 3 waves + 2 cổng phong ấn + instance cô lập hoàn chỉnh, **NHƯNG thiếu cổng server-side `DUNGEON_UNLOCKED`** trong `GameSimulation.handleDungeonEnter()` và `DUNGEON_COMPLETED` chưa nối vào Quest (G5, G3). |
| 16 | **Boss** | 013 / 015 | **Tích hợp một phần** | `Ancient Ruin Guardian` Lv.5 `600 HP`, 3 phases, 3D telegraph, thưởng chống claim 2 lần; chưa nối `ENEMY_KILLED(isBoss)` sang Quest `DEFEAT_BOSS` (G3). |
| 17 | **Party** | 016 / 017 | **Hoàn thành** | Tối đa 5 người, Party Chat XSS-safe, Party Dungeon, Party Travel cross-room. |
| 18 | **Guild** | 018 | **Hoàn thành** | PG 4 bảng, RBAC 4 cấp, Cross-Room Chat/Presence, Guild EXP khi claim Quest. |
| 19 | **Multiplayer & Multi-Instance** | 015 / 015-A / 017 | **Hoàn thành** | 20 Hz Colyseus, `WorldStateRenderer`, overflow sharding, Safe Room Transfer 8 bước, 0 leak. |
| 20 | **Persistence & Server Authority** | 014 / 014-A / 019-I-HF | **Hoàn thành** | PG 17.12, Prisma 6, 5 endpoint `SERVER_EVENT` khóa `403`, `PersistenceQueue` retry + `enqueueAndWait`, `FOR UPDATE`. |
| 21 | **World Interaction & Exploration** | 019-I / 019-I-HF | **Tích hợp một phần** | 16 interactables 4 biome, gather lifecycle cứng hóa, `discoveryReady` gate, strict `INVENTORY_FULL` atomic; **NHƯNG `persistWorldInteractionReward()` chưa gọi `applyQuestEventInTx()`** (G3). |
| 22 | **Vertical Slice Flow & Onboarding Director** | **Mới (020)** | **Chưa có gameplay thực tế** | Chưa có máy trạng thái 10 bước server-derived (`INITIALIZING` → `BOSS_DEFEATED`), chưa có chỉ dẫn liền mạch từ Bước 1 → Bước 18 trên HUD (G6). |

---

## 2. Danh sách chi tiết các lỗ hổng tích hợp & triển khai trùng lặp (Verified Gaps)

### Gap G1 — Sai lệch NPC ID và Tọa độ giữa Client, API và Realtime (LỖI THỰC TẾ)
- **Bằng chứng mã nguồn:**
  - `apps/web/src/game/npc/config/NPCConfig.ts`:
    - Aeliana `npc_aethelgard_guide_001` tại `(3.4, 0, -4.2)`
    - Blacksmith `npc_blacksmith` tại `(13.4, 0, -10.8)`
    - Scholar `npc_scholar` tại `(-17.4, 0, 3.4)`
  - `apps/realtime/src/config/WorldSimulationConfig.ts` (`SIM_NPC_LOCATIONS`):
    - `npc_aethelgard_guide_001` tại `(0, -2.2)` *(lệch ~3.95m so với model 3D client!)*
    - `npc_blacksmith_001` tại `(13.5, -6.5)` *(khác cả ID lẫn tọa độ `z` lệch 4.3m!)*
    - `npc_scholar_001` tại `(-13.5, 3.5)` *(khác cả ID lẫn tọa độ `x` lệch 3.9m!)*
  - `apps/api/src/config/gameCatalog.ts` (`SERVER_NPC_CATALOG`): dùng `npc_blacksmith_001` và `npc_scholar_001`.
- **Hệ quả:** Khi người chơi đứng cạnh model 3D của Blacksmith hoặc Scholar để nhấn `E` trả nhiệm vụ hay nâng cấp trang bị, `GameSimulation.handleNpcInteract()` sẽ từ chối vì sai ID hoặc sai khoảng cách.
- **Hướng xử lý (Task 020-B):** Hợp nhất `FLOOR1_NPC_CATALOG` vào `packages/shared`, giữ alias tương thích nếu cần và căn chỉnh chính xác 1 tọa độ duy nhất trên cả Client, API và Realtime.

### Gap G2 — Nhân bản 3 lần dữ liệu Catalog (Duplicate Implementations)
- **Quests** bị định nghĩa lặp ở 3 file: `apps/web/src/game/quest/config/QuestConfig.ts`, `apps/api/src/config/gameCatalog.ts` (`SERVER_QUEST_CATALOG`), `apps/realtime/src/config/WorldSimulationConfig.ts` (`SIM_QUEST_SPECS`).
- **Items / Equipment / Loot Tables** bị định nghĩa lặp ở 3 file: `apps/web/src/game/inventory/config/ItemConfig.ts` (+ `EquipmentDatabase.ts`), `apps/api/src/config/gameCatalog.ts` (`SERVER_ITEM_CATALOG` / `SERVER_ENEMY_LOOT_TABLE`), `apps/realtime/src/config/WorldSimulationConfig.ts` (`SIM_ITEM_STACK_RULES` / `SIM_EQUIPMENT_BONUSES` / `SIM_LOOT_TABLE`).
- **Hệ quả:** Bất kỳ bổ sung Quest/Item/Gear nào cho Vertical Slice đều có nguy cơ lệch giữa 3 workspace.
- **Hướng xử lý (Task 020-B):** Di chuyển catalog dùng chung sang `packages/shared/src/catalog/` (theo đúng mô hình sạch của `packages/shared/src/world/worldInteractables.ts` ở Task 019-I) và re-export tại các app để không phá import cũ.

### Gap G3 — Đứt gãy dây nối World Interaction & Dungeon/Boss → Quest System
- `AuthoritativeGameplaySink.persistWorldInteractionReward()` hiện chỉ ghi `player_world_discoveries`, EXP, Gold, Inventory — **chưa gọi `applyQuestEventInTx()`** cho `GATHER_RESOURCE`, `DISCOVER_LOCATION` hay `COLLECT_ITEM`.
- `AuthoritativeGameplaySink.persistDungeonComplete()` và `persistEnemyKill(isBoss=true)` **chưa kích hoạt** `CLEAR_DUNGEON` / `DEFEAT_BOSS`.
- `SERVER_QUEST_CATALOG` và `SIM_QUEST_SPECS` chỉ hỗ trợ 4 objective type (`TALK_TO_NPC`, `KILL_ENEMY`, `COLLECT_ITEM`, `COMPLETE_QUEST`); `REACH_ZONE` chỉ tồn tại ở client `Quest.types.ts` mà không có trên server.
- **Hướng xử lý (Task 020-B):** Mở rộng `applyQuestEventInTx()` dùng chung cho cả 8 loại objective (bao gồm 4 loại mới), nối từ `persistWorldInteractionReward()`, `persistDungeonComplete()` và `persistEnemyKill()`.

### Gap G4 — Thiếu đẩy tiến độ Quest thời gian thực (Realtime Quest Sync)
- Sau khi `AuthoritativeGameplaySink` cập nhật tiến độ quest trong PostgreSQL, `WorldRoom` hiện không phát gói tin `QUEST_PROGRESS_SYNC`; client phải chờ debounced HTTP `GET /api/characters/:id`.
- Chiều ngược lại: khi client gọi REST `POST /quests/:id/accept` hoặc `/claim`, `WorldRoom` không có tín hiệu refresh cache trạng thái quest/unlock ngay lập tức.
- **Hướng xử lý (Task 020-B):** Bổ sung `QUEST_PROGRESS_SYNC` (Server → Client) sau TX commit và `CHARACTER_STATE_SYNC_REQUEST` (Client → Server) đọc trực tiếp từ PostgreSQL.

### Gap G5 — Thiếu cổng xác thực `DUNGEON_UNLOCKED` phía Server
- `GameSimulation.handleDungeonEnter()` hiện chỉ kiểm tra `player && !player.isDead && dungeonId === "dungeon_aethelgard_ancient_ruins"`. Bất kỳ nhân vật Lv.1 vừa tạo nào chạy thẳng tới `z = 120` cũng có thể vào Dungeon ngay, bỏ qua toàn bộ bước 4–15 của Vertical Slice.
- **Hướng xử lý (Task 020-C):** Bổ sung kiểm tra `dungeonUnlocked` đọc từ PostgreSQL trong `WorldRoom` / `GameSimulation.handleDungeonEnter()`, đồng thời giữ cơ chế tương thích ngược sạch cho các bài test regression Task 013/015.

### Gap G6 — Thiếu State Machine & Onboarding Guidance (10 trạng thái Vertical Slice)
- Hiện chưa có `deriveVerticalSliceState()` và chưa có lớp điều hướng trực quan (`VerticalSliceDirectorHUD`) chỉ ra bước tiếp theo (ví dụ: đang cần nói chuyện Aeliana → săn 3 Forest Wolf → thu thập & khám phá → về trả quest → mặc trang bị nâng cấp → mở khóa & vào Dungeon).
- **Hướng xử lý (Task 020-C):** Xây dựng `deriveVerticalSliceState()` thuần túy trong `packages/shared`, phát qua `GET /api/characters/:id` & `VERTICAL_SLICE_STATE_SYNC`, và hiển thị qua banner/tracker gọn nhẹ không ảnh hưởng FPS.

### Gap G7 — Bước 14 (Nâng cấp trang bị) & Starter Kit Overlap
- Hiện `STARTER_INVENTORY_ITEMS` cấp sẵn tất cả 6 món trang bị ngay lúc tạo nhân vật, kể cả `equip_wolf_fang_necklace` (`requiredLevel: 2`) vốn trùng với phần thưởng của `quest_new_beginning`. Trong khi đó, NPC Blacksmith chỉ là dialogue placeholder ("chưa mở cửa chế tạo").
- **Hướng xử lý (Task 020-C):** Không cần xây hệ thống Enhancement `+1..+15` phức tạp gây phình scope. Giải pháp sạch cho Vertical Slice: giữ nguyên tương thích Starter Kit cho test cũ, bổ sung **1–2 món trang bị Tier 1 nâng cấp thực sự** (như `equip_aethelgard_iron_blade` hoặc `equip_outskirts_warden_cloak`) làm phần thưởng Quest mốc / đổi qua Blacksmith quest turn-in (server-authoritative), để Bước 14 là thao tác trang bị nâng cấp có giá trị thực về chỉ số chiến đấu (ATK/DEF/HP) trước khi bước vào Dungeon.

### Gap G8 — Tồn dư Offline Prototype Managers trên Client (Cần giữ kỷ luật Cutover)
- `apps/web/src/game/` vẫn chứa `EnemyManager`, `DungeonManager`, `LootDropManager`, `QuestManager` cục bộ từ các Task 007–013 (được giữ lại cho offline fallback/unit test và đã bị vô hiệu hóa khi `onlineSessionExpected === true` ở Task 015-A).
- **Rủi ro:** Nếu lập trình viên mới nối tính năng 020-B vào local manager thay vì `WorldRoom` + `WorldStateRenderer` + `BackendApiClient`, sẽ phá vỡ Server Authority.
- **Hướng kiểm soát:** Mọi luồng 020-B/C/D bắt buộc đi qua `RealtimeClient` / `BackendApiClient` khi `onlineSessionExpected === true` và có test xác nhận 0 client authority.

---

## 3. Hạng mục ngoài phạm vi Vertical Slice Floor 1 (Chủ động trì hoãn)

- Hệ thống Crafting / Enhancement (`+1..+N`) chuyên sâu và NPC Shop / Player Trading economy.
- Skill Tree nhánh mở rộng ngoài 4 kỹ năng active hiện có.
- Floor 2–100 content, map và boss mới.
- Redis Pub/Sub & Horizontal Multi-Node Cluster (hiện single-node `apps/realtime` đáp ứng dư thừa Vertical Slice).
