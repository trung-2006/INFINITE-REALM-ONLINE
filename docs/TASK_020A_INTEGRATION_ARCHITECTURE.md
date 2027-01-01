# TASK 020-A — FLOOR 1 GAMEPLAY INTEGRATION ARCHITECTURE

- **Dự án:** INFINITE REALM ONLINE
- **Giai đoạn:** Task 020-A — Floor 1 Gameplay Integration Architecture (Mở đầu giai đoạn Vertical Slice)
- **Baseline commit:** `61833039973c621977ad15f8d24effe7395face9` (sau Task 019-I-HF)
- **Phạm vi:** Kiến trúc tích hợp & quy hoạch hệ thống cho Floor 1 Vertical Slice (không viết lại hệ thống đã hoàn thành, không mở rộng Floor 2–100, không phá API hiện có)

---

## 1. Mục tiêu kiến trúc

INFINITE REALM ONLINE hiện đã sở hữu 22 phân hệ nền tảng hoạt động độc lập từ Task 001 đến Task 019-I-HF (từ Babylon.js 9 3D World/Terrain/City/Foliage/Atmosphere, Character/Entity GLB, Combat/Skill/Dungeon/Boss, Party/Guild/Multi-Instance, World Interaction đến PostgreSQL 17 + Colyseus 20 Hz Server Authority).

Mục tiêu của **Task 020-A** là thiết kế **lớp kiến trúc tích hợp (Gameplay Integration Layer)** nối toàn bộ các phân hệ rời rạc đó thành một vòng lặp MMORPG Vertical Slice liền mạch 18 bước trên Floor 1 — Aethelgard, với 5 nguyên tắc bất biến:

1. **Single Source of Truth tại `packages/shared`:** Chấm dứt phân mảnh 3 bản sao catalog (Quests, Items, NPCs, Loot Tables) giữa `apps/web`, `apps/api`, `apps/realtime`.
2. **Strict Server Authority (100%):** Mọi quyết định về Quest completion, EXP, Level Up, Loot, Gathering, Discovery, Equipment stats, Dungeon unlock, Boss defeat và Vertical Slice state đều xuất phát từ Server + PostgreSQL 17. Client chỉ gửi input/action và render state được server xác nhận.
3. **Zero System Duplication:** Tái sử dụng nguyên vẹn Task 006 (NPC), Task 010–011 (Inventory/Equipment), Task 012 (Quest Framework), Task 013/015 (Dungeon/Boss), Task 014-A (Authority), Task 017 (Safe Transfer), Task 019-I/I-HF (World Interaction). Chỉ xây **Integration Layer** và **Projection Layer**.
4. **Atomic & Idempotent Persistence:** Mọi giao dịch thưởng sử dụng `SELECT ... FOR UPDATE` + `PersistenceQueue.enqueueAndWait` + khóa chống trùng (`eventId` / unique constraint PostgreSQL).
5. **100-Floor Extensibility:** Mọi hợp đồng sự kiện, Objective Hook và Progression State Machine đều tham số hóa theo `floorId` / `mapId` / `questId`, sẵn sàng mở rộng sang Floor 2–100 mà không thay đổi kiến trúc lõi.

---

## 2. Sơ đồ kiến trúc tích hợp tổng thể

```mermaid
flowchart TD
    subgraph SHARED["packages/shared (Single Source of Truth)"]
        SH_CAT["Unified Catalogs: Quests, Items, NPCs, Interactables, WorldRegistry"]
        SH_DTO["Integration DTOs & Contracts: GameplayEvent, VerticalSliceStateDTO, QuestSyncDTO"]
        SH_PHY["Deterministic World Physics: TerrainField, Floor1CityPhysics, FoliageHeroColliders"]
    end

    subgraph WEB["apps/web (Babylon.js 9 Client — Presentation & Input Only)"]
        UI_AUTH["Auth & Character Select UI"]
        ENGINE["GameEngine (Coordinator)"]
        WORLD_ENV["World Stack: Terrain + City + Foliage + Atmosphere"]
        WS_RENDER["WorldStateRenderer (Authoritative Online View)"]
        INT_UI["Interaction Stack: NPCInteraction + WorldInteractionService + Priority E"]
        HUD_VS["HUD & Guided Flow: QuestTrackerHUD + VerticalSliceDirectorHUD + Panels"]
        API_CL["BackendApiClient (REST: READ & PLAYER_ACTION)"]
        RT_CL["RealtimeClient (Colyseus WS: Inputs & Events)"]
    end

    subgraph API["apps/api (Express 5 REST — Account, CRUD & Transactional Player Actions)"]
        AUTH_API["Auth & Character CRUD (/api/auth, /api/characters)"]
        ACT_API["Validated Actions: Equip/Unequip, UseItem, AllocateAttr, Quest Accept/Claim, Dungeon Claim"]
        VS_PROJ["VerticalSliceStateProjector (Read-Only Derived State from PG)"]
        SGA["ServerGameplayAuthorityService (INTERNAL TrustedServerContext Only)"]
    end

    subgraph RT["apps/realtime (Colyseus 0.18 — 20 Hz Authoritative Simulation)"]
        ROOM["WorldRoom (AuthVerifier + RateLimiter + InputValidator)"]
        SIM_CORE["GameSimulation: Movement + Combat + Skill + EnemyAI + Loot + DungeonSimulation"]
        SIM_WI["WorldInteractionSimulation: Gather + Discovery + Chest + Hydration Gate"]
        Q_HOOK["QuestGameplayIntegrationHook (Maps Domain Events -> Quest Objective Deltas)"]
        P_QUEUE["PersistenceQueue (Async Retry + enqueueAndWait Atomic)"]
        SINK["AuthoritativeGameplaySink (TX + FOR UPDATE + Idempotency)"]
    end

    subgraph DB["PostgreSQL 17 (@infinite-realm/database — Prisma 6)"]
        PG_CHAR["characters / character_stats / inventory_items / character_equipment"]
        PG_QUEST["character_quests / character_quest_objectives"]
        PG_WORLD["player_world_discoveries / dungeon_runs / character_dungeon_progress"]
        PG_SOCIAL["guilds / guild_members / player_sessions"]
    end

    SHARED --> WEB
    SHARED --> API
    SHARED --> RT

    UI_AUTH --> API_CL
    ENGINE --> WORLD_ENV
    ENGINE --> WS_RENDER
    ENGINE --> INT_UI
    ENGINE --> HUD_VS
    ENGINE --> API_CL
    ENGINE --> RT_CL

    API_CL <--> AUTH_API
    API_CL <--> ACT_API
    API_CL <--> VS_PROJ

    RT_CL <--> ROOM
    ROOM --> SIM_CORE
    ROOM --> SIM_WI
    SIM_CORE --> Q_HOOK
    SIM_WI --> Q_HOOK
    Q_HOOK --> P_QUEUE
    P_QUEUE --> SINK

    AUTH_API --> DB
    ACT_API --> DB
    VS_PROJ --> DB
    SGA --> DB
    SINK --> DB
    SINK -. "Post-Commit Sync: QUEST_PROGRESS_SYNC / PROGRESSION_SYNC / VERTICAL_SLICE_STATE" .-> ROOM
```

---

## 3. Phân ranh giới sở hữu Client / API / Realtime / Database

| Lớp | Trách nhiệm duy nhất | Nghiêm cấm |
| --- | --- | --- |
| **`packages/shared`** | Định nghĩa DTO, message constants, catalog đọc chung (Items, Quests, NPCs, Interactables, WorldRegistry), deterministic collision/terrain math. | Không chứa DB client, không chứa Babylon scene, không chứa secret/logic biến đổi state. |
| **`apps/web`** | Render 3D (Terrain, City, Foliage, Atmosphere, GLB Characters/Entities), nội suy vị trí remote players, phát hiện interactable gần nhất (chỉ để hiện prompt UI), gửi `PLAYER_INPUT` / `PLAYER_ACTION`, hiển thị state từ server. | **Không** tự tính sát thương online, **không** tự cộng EXP/Gold/Item, **không** tự đánh dấu Quest/Discovery/Dungeon hoàn thành, **không** tự chuyển trạng thái Vertical Slice. |
| **`apps/api`** | Auth (bcrypt + JWT + `PlayerSession`), Character CRUD, load full snapshot (`GET /api/characters/:id`), các `PLAYER_ACTION` giao dịch nguyên tử (Equip/Unequip, UseItem, AllocateAttr, Quest Accept/Claim, Guild CRUD), tính toán read-only `VerticalSliceStateDTO`. | **Không** mở HTTP cho `SERVER_EVENT` (5 endpoint legacy khóa cứng `403 SERVER_AUTHORITY_REQUIRED`), **không** mô phỏng physics/AI theo tick. |
| **`apps/realtime`** | Vòng lặp 20 Hz (`50 ms`), xác thực di chuyển/va chạm/slope/water/city/foliage, Combat & Skill, Enemy AI, Loot drop/pickup, World Interaction (Gather/Explore/Chest + `discoveryReady` gate), Dungeon 3 waves + Boss 3 phase, Safe Room Transfer, đồng bộ Party/Guild/WorldState, phát `GameplayEvent` vào `PersistenceQueue`. | **Không** tin payload thưởng/vị trí tùy tiện từ client, **không** chạy DB query đồng bộ bên trong tick 20 Hz (mọi I/O DB đi qua `PersistenceQueue` bất đồng bộ hoặc `enqueueAndWait` ngoài hot tick). |
| **`PostgreSQL 17`** | Nguồn sự thật bền vững cho Character, Stats, Inventory, Equipment, Quests, Objectives, World Discoveries, Dungeon Progress, Guilds, Sessions; khóa `SELECT ... FOR UPDATE` chống race condition. | Không có nguồn lưu trữ song song (như `localStorage` cho gameplay state online). |

---

## 4. Kiến trúc lớp tích hợp Quest-to-Gameplay (Không xây lại Task 012)

Hệ thống Quest Task 012 đã có đầy đủ cấu trúc dữ liệu (`CharacterQuest`, `CharacterQuestObjective`, `QuestJournalPanel`, `QuestTrackerHUD`, `QuestNotification`, `POST /quests/:questId/accept`, `POST /quests/:questId/claim`). Thay vì viết lại Task 012, kiến trúc mới chèn một **Quest Gameplay Integration Layer** siêu mỏng gồm 3 thành phần:

### 4.1. Mở rộng `QuestObjectiveType` trong `@infinite-realm/shared`

| Objective Type | Trạng thái hiện tại | Nguồn sự kiện Server (Authoritative) | Target ID mẫu (Floor 1) |
| --- | --- | --- | --- |
| `TALK_TO_NPC` | Đã có (012/015) | `NPC_INTERACT` sau kiểm tra range + NPC catalog | `npc_aethelgard_guide_001`, `npc_blacksmith`, `npc_scholar` |
| `KILL_ENEMY` | Đã có (012/015) | `ENEMY_KILLED` từ `CombatSimulation` | `forest_wolf`, `dungeon_wolf`, `skeleton_guard` |
| `COLLECT_ITEM` | Đã có (012/015) | `LOOT_CLAIMED` + `WORLD_INTERACT_REWARD` (chỉ material/gather, **không** tính quest reward — giữ nguyên fix Task 012-A) | `item_wolf_fang`, `item_aethelgard_timber`, `item_lumina_herb` |
| `COMPLETE_QUEST` | Đã có (012/015) | `POST /quests/:id/claim` thành công trong cùng TX | `quest_welcome_aethelgard`, `quest_first_hunt`, `quest_wolf_hunter` |
| **`GATHER_RESOURCE`** | **Bổ sung (020-B)** | `WORLD_INTERACT_COMPLETE` (loại `RESOURCE_TREE` / `RESOURCE_ORE` / `RESOURCE_HERB`) trong `persistWorldInteractionReward` | `resource_type:timber` hoặc `interactableId` cụ thể |
| **`DISCOVER_LOCATION`** | **Bổ sung (020-B)** | `WORLD_INTERACT_COMPLETE` (loại `EXPLORATION_POINT` / `ANCIENT_TABLET` / `HIDDEN_LANDMARK`) sau commit `player_world_discoveries` | `explore_ruins_tablet_01`, `explore_forest_shrine_01` |
| **`CLEAR_DUNGEON`** | **Bổ sung (020-B)** | `DUNGEON_COMPLETED` từ `DungeonSimulation` trong `persistDungeonComplete` | `dungeon_aethelgard_ancient_ruins` |
| **`DEFEAT_BOSS`** | **Bổ sung (020-B)** | `ENEMY_KILLED` với `isBoss === true` trong `persistEnemyKill` | `ancient_ruin_guardian_boss` |

> **Chống đếm lặp & chống khai thác:**
> - Giữ nguyên quy tắc Task 012-A (`emitCollectEvent = false` cho vật phẩm đến từ phần thưởng Quest/Dungeon).
> - Mọi tiến độ Quest đều cập nhật trong cùng PostgreSQL `$transaction` với sự kiện gốc (`persistEnemyKill`, `persistLootClaim`, `persistNpcInteract`, `persistWorldInteractionReward`, `persistDungeonComplete`) thông qua hàm dùng chung `applyQuestEventInTx()`.
> - Khi `persistWorldInteractionReward()` chạy trên `EXPLORATION_POINT` hoặc `TREASURE_CHEST`, bản ghi `player_world_discoveries` có `UNIQUE(characterId, interactableId)` nên replay không thể kích hoạt `DISCOVER_LOCATION` lần hai.
> - Sau khi TX commit thành công, `AuthoritativeGameplaySink` trả về danh sách `questUpdates` để `WorldRoom` đẩy ngay gói `QUEST_PROGRESS_SYNC` (và `VERTICAL_SLICE_STATE_SYNC` nếu mốc thay đổi) về đúng client sở hữu — loại bỏ hoàn toàn độ trễ chờ poll HTTP.

### 4.2. Chuỗi Quest Vertical Slice Floor 1 (Mở rộng tương thích ngược Task 012)

Giữ nguyên 100% 4 Quest ID của Task 012 để bảo toàn toàn bộ regression test (`verify-task012-013-regression.mjs`), bổ sung thêm 2 quest nối sang Gathering/Exploration và Dungeon/Boss:

1. `quest_welcome_aethelgard` *(Task 012 — giữ nguyên)*: Nói chuyện với Aeliana (`TALK_TO_NPC`).
2. `quest_first_hunt` *(Task 012 — giữ nguyên)*: Tiêu diệt 3 Forest Wolf (`KILL_ENEMY`).
3. `quest_wolf_hunter` *(Task 012 — giữ nguyên)*: Thu thập 3 Wolf Fang (`COLLECT_ITEM`).
4. `quest_new_beginning` *(Task 012 — giữ nguyên)*: Hoàn thành 3 quest trên & báo cáo Aeliana (`COMPLETE_QUEST` + `TALK_TO_NPC`), nhận `equip_wolf_fang_necklace`.
5. `quest_aethelgard_field_survey` *(Bổ sung Task 020-B — mở khóa song song hoặc sau Q1)*: Thu thập 1 nguyên liệu ngoài thành (`GATHER_RESOURCE`) + Khám phá 1 điểm di tích/rừng (`DISCOVER_LOCATION`), báo cáo Scholar/Aeliana -> cấp chứng nhận **Mở khóa Dungeon** (`DUNGEON_UNLOCKED`) & trang bị nâng cấp Tier 1.
6. `quest_ancient_ruins_trial` *(Bổ sung Task 020-B — mở khóa khi `DUNGEON_UNLOCKED`)*: Vào `dungeon_aethelgard_ancient_ruins`, vượt 3 wave (`CLEAR_DUNGEON`), đánh bại `ancient_ruin_guardian_boss` (`DEFEAT_BOSS`), nhận thưởng Boss & hoàn thành Floor 1 Vertical Slice.

*(Lưu ý tương thích test cũ: Với các test regression Task 013/015 chạy thẳng Dungeon trên nhân vật test, thiết kế cổng `DUNGEON_UNLOCKED` phải hỗ trợ cờ config môi trường hoặc kiểm tra minh bạch cho Vertical Slice mode/character progression mà không phá `verify-task012-013-regression.mjs` và `verify-task015a-worldstate.mjs`.)*

---

## 5. Máy trạng thái Vertical Slice (Server-Verified State Machine)

Máy trạng thái gồm đúng **10 trạng thái chuẩn** được **suy diễn tất định (deterministic pure projection)** từ dữ liệu PostgreSQL + runtime authoritative state của `WorldRoom` — **không bao giờ lưu cờ tự ý từ client và không để client mutate trực tiếp**.

```mermaid
stateDiagram-v2
    [*] --> INITIALIZING
    INITIALIZING --> CHARACTER_READY : Auth JWT valid & Character loaded from PG
    CHARACTER_READY --> WORLD_ENTERED : Colyseus WorldRoom joined & discoveryReady=true
    WORLD_ENTERED --> QUEST_ACTIVE : >=1 Floor 1 Quest IN_PROGRESS in PG
    QUEST_ACTIVE --> QUEST_OBJECTIVES_COMPLETE : All objectives of active milestone quest met in PG
    QUEST_OBJECTIVES_COMPLETE --> QUEST_READY_TO_TURN_IN : Quest status == COMPLETED (unclaimed) in PG
    QUEST_READY_TO_TURN_IN --> QUEST_COMPLETED : POST /quests/:id/claim committed in PG
    QUEST_COMPLETED --> QUEST_ACTIVE : Player accepts next Floor 1 quest
    QUEST_COMPLETED --> DUNGEON_UNLOCKED : Server verifies prereq quests & gear/level gate
    DUNGEON_UNLOCKED --> DUNGEON_ACTIVE : WorldRoom creates authoritative DungeonInstance
    DUNGEON_ACTIVE --> DUNGEON_UNLOCKED : Player exits or wipes before Boss defeat
    DUNGEON_ACTIVE --> BOSS_DEFEATED : DungeonSimulation verifies Boss HP=0 & PG DungeonRun COMPLETED
```

### 5.1. Bảng quy tắc xác nhận Server cho từng trạng thái

| # | Trạng thái | Điều kiện xác nhận Server (Authoritative Proof) | Nguồn chân lý |
| --- | --- | --- | --- |
| 1 | `INITIALIZING` | Client đang xác thực JWT hoặc chưa tải xong snapshot `GET /api/characters/:id`. | `apps/api` Auth + `PlayerSession` |
| 2 | `CHARACTER_READY` | `GET /api/characters/:id` thành công, nhân vật thuộc tài khoản, `deletedAt == null`. | PostgreSQL `characters` |
| 3 | `WORLD_ENTERED` | `WorldRoom.onJoin()` xác thực thành công, spawn vào `floor_01_aethelgard`, `discoveryReady.has(characterId) === true`. | `WorldRoom` + `WorldInteractionSimulation` |
| 4 | `QUEST_ACTIVE` | Có ít nhất 1 quest Floor 1 ở trạng thái `IN_PROGRESS` với ít nhất 1 objective chưa đạt `requiredCount`. | PostgreSQL `character_quests` + `character_quest_objectives` |
| 5 | `QUEST_OBJECTIVES_COMPLETE` | Toàn bộ objective gameplay (Kill/Gather/Discover/Talk) của quest hiện hành đạt `currentCount >= requiredCount` trên server. | PostgreSQL `character_quest_objectives` |
| 6 | `QUEST_READY_TO_TURN_IN` | `character_quests.status === 'COMPLETED'` và `claimedAt == null` (sẵn sàng giao NPC & gọi `/claim`). | PostgreSQL `character_quests` |
| 7 | `QUEST_COMPLETED` | Quest mốc đầu (`quest_new_beginning` hoặc quest trước đó) có `status === 'CLAIMED'` trong PostgreSQL. | PostgreSQL `character_quests` |
| 8 | `DUNGEON_UNLOCKED` | Server xác nhận điều kiện mở khóa Dungeon đạt (hoàn thành chuỗi khởi đầu + trang bị tối thiểu/level yêu cầu) trước khi cho phép `DUNGEON_ENTER`. | PostgreSQL `character_quests` + `character_equipment` + `characters.level` |
| 9 | `DUNGEON_ACTIVE` | Session đang thuộc `DungeonSimulation` instance trạng thái `ACTIVE` trong `WorldRoom` và có `DungeonRun(status='IN_PROGRESS')`. | `DungeonSimulation` + PostgreSQL `dungeon_runs` |
| 10 | `BOSS_DEFEATED` | `DungeonSimulation` xác nhận 3/3 wave + `ancient_ruin_guardian_boss` bị tiêu diệt, `DungeonRun.status === 'COMPLETED'`, thưởng đã sẵn sàng hoặc đã claim (`rewardClaimed`). | `DungeonSimulation` + PostgreSQL `dungeon_runs` & `character_dungeon_progress` |

> **Thiết kế anti-drift:** Vì trạng thái Vertical Slice là một **pure projection** từ dữ liệu authoritative trong PostgreSQL + `WorldRoom` (tính qua hàm `deriveVerticalSliceState(characterSnapshot, activeDungeonState)` đặt tại `packages/shared`), trạng thái này **không bao giờ bị lệch** sau khi reconnect, F5, hoặc chuyển room!

---

## 6. Ngân sách hiệu năng & Rủi ro mở rộng Multiplayer (Performance & Scaling Budgets)

Bảo toàn 100% các tối ưu đã nghiệm thu ở Task 019-B-P, 019-C-HF, 019-E/F/G/H/HF và 019-I-HF:

### 6.1. Ngân sách Server & Persistence

| Chỉ số | Ngân sách mục tiêu | Hiện trạng đo được / Cơ chế bảo vệ |
| --- | --- | --- |
| **Realtime Simulation Tick** | `50 ms` (`20 Hz`, target CPU `< 12 ms/tick` ở 30 CCU/room) | `SimulationClock` cố định 20 Hz; không chạy SQL trong tick loop. |
| **Network Snapshot Bandwidth** | `< 350 B/client/tick` (hiện tại `142–218 B/client` sau Task 017) | Colyseus schema delta-encoding; các event hiếm (`QUEST_PROGRESS_SYNC`, `VERTICAL_SLICE_STATE_SYNC`) chỉ gửi point-to-point cho đúng session khi có thay đổi. |
| **Event Push Overhead** | `<= 2` gói tin điều khiển thêm cho mỗi hành động hoàn thành (Kill/Gather/Discover) | Gộp `QUEST_PROGRESS_SYNC` theo batch trong 1 lần commit TX thay vì gửi từng objective rời. |
| **PostgreSQL TX Latency** | P50 `< 15 ms`, P95 `< 50 ms`, P99 `< 120 ms` (localhost PG 17.12) | Row-level lock `SELECT ... FOR UPDATE` giới hạn trên 1 `characterId`; `PersistenceQueue` retry tối đa 3 lần với backoff & idempotency key. |
| **Overflow Sharding** | Tối đa `30` players / `WorldRoom` instance | `MapInstanceManager` (Task 017) tự tách shard overflow (`floor_01_shared#2`) khi vượt ngưỡng. |

### 6.2. Ngân sách Client (Intel UHD Graphics fallback & RTX 3050 target)

| Chỉ số | Ngân sách mục tiêu | Baseline đã kiểm chứng (Task 019-G-HF / 019-HF / 019-I-HF) |
| --- | --- | --- |
| **FPS Floor 1 (Intel UHD 1280×720)** | Average `>= 55 FPS` (City Plaza `>= 60 FPS`), Min `>= 35 FPS` | City/Outskirts/Forest/Ruins đạt `60.9–122.8 FPS` trên Intel UHD. |
| **Active Lights Budget** | Đúng **2 lights** (`1 Hemispheric + 1 Directional`) | Khóa cứng ở Task 019-H/HF; nghiêm cấm thêm Dynamic PointLight cho quest/interactable. |
| **Asset Loading Budget** | Tải GLB qua `ModelCache` (refCount, zero duplicate) | 100% entity GLB dùng chung container cache; UI Vertical Slice chỉ thêm DOM/CSS nhẹ (`0` mesh mới mỗi frame). |
| **Memory & Disposal Budget** | Post-GC JS Heap delta `< +15 MB` sau 20 chu kỳ Floor 1 ↔ Dungeon; `0` mesh/material/texture/observer leak | Task 019-I-HF đo post-GC `+0.53 MB` sau 20 chu kỳ, `0` leak. |

### 6.3. Rủi ro mở rộng Multiplayer & Biện pháp kiểm soát

1. **Hot-row contention trên `characters`:** Nếu player vừa đánh quái, vừa nhặt loot, vừa claim quest cùng mili-giây, các TX `FOR UPDATE` trên cùng `characterId` có thể xếp hàng -> *Kiểm soát:* serialize persistence cùng `characterId` qua `PersistenceQueue` per-character lane + giữ TX ngắn (`< 20 ms`), không gọi network trong TX.
2. **REST API (`apps/api`) vs Realtime (`apps/realtime`) dual-writer trên cùng DB:** Quest Accept/Claim và Equipment Equip chạy ở `apps/api` trong khi Kill/Gather/Loot chạy ở `apps/realtime` -> *Kiểm soát:* mọi ghi DB đều qua cùng PostgreSQL 17 với `FOR UPDATE`; ngay sau khi REST API commit (Equip / Quest Accept / Quest Claim), client gửi tín hiệu sync nhẹ (`EQUIPMENT_SYNC_REQUEST` / `CHARACTER_STATE_SYNC_REQUEST`) để `WorldRoom` nạp lại trạng thái đã commit trực tiếp từ PostgreSQL (không tin dữ liệu client gửi lên).
3. **Single-node coordinator giới hạn ngang:** `RealtimeNodeCoordinator` và `GuildRealtimeCoordinator` hiện chạy in-memory trong 1 process `apps/realtime`. Rủi ro này không ảnh hưởng Vertical Slice Floor 1 (1 node đáp ứng hàng trăm CCU), nhưng đã được đánh dấu rõ để chuyển sang Redis Pub/Sub khi mở rộng multi-node sau giai đoạn 020.
