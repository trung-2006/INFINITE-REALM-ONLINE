# TASK 020-B REPORT — SHARED CATALOG UNIFICATION & QUEST-TO-GAMEPLAY WIRING

- **Dự án:** INFINITE REALM ONLINE
- **Task:** Task 020-B — Shared Catalog Unification & Quest-to-Gameplay Wiring
- **Trạng thái:** **Chờ Game Director nghiệm thu** *(không tự đánh dấu Accepted)*
- **Baseline commit:** `2f88614f952dd92ef291298159c7e19f4b78f290` (Task 020-A — Accepted)
- **Phạm vi kiểm soát:** Chỉ triển khai Shared Catalog & Quest-to-Gameplay Wiring + Realtime Quest Sync. **Không** triển khai Dungeon Unlock State Machine (`020-C`), **không** triển khai Guided HUD (`020-D`), **không** xây Enhancement `+1..+15`, **không** mở rộng Floor 2–100, **không** tạo migration DB phá vỡ.

---

## 1. Kiến trúc Shared Catalog (Single Source of Truth)

Hợp nhất hoàn toàn 3 bản sao catalog phân mảnh ở `apps/web`, `apps/api`, `apps/realtime` về thư mục trung tâm `packages/shared/src/catalog/`:

| Module | Trách nhiệm | Người tiêu thụ (Zero duplication) |
| --- | --- | --- |
| `packages/shared/src/catalog/floor1Npcs.ts` | 3 NPC Floor 1 chuẩn (`npc_aethelgard_guide_001`, `npc_blacksmith`, `npc_scholar`), tọa độ duy nhất, zone/map, `interactionRadius`, `serverInteractRange`, legacy aliases (`npc_blacksmith_001`, `npc_scholar_001`), `resolveSharedNpc()`, `resolveCanonicalNpcId()`. | `apps/web` (`NPCConfig.ts`), `apps/api` (`gameCatalog.ts`), `apps/realtime` (`WorldSimulationConfig.ts`, `AuthoritativeGameplaySink.ts`) |
| `packages/shared/src/catalog/floor1Items.ts` | Toàn bộ 17 vật phẩm (11 consumable/material + 6 equipment), `SHARED_STARTER_INVENTORY_ITEMS`, `SHARED_STARTER_CONSUMABLES`, `SHARED_STARTER_EQUIPMENT_IDS`, bộ kiểm tra sức chứa đa vật phẩm `planSharedMultiItemInventoryPlacement()`. | `apps/web` (`ItemConfig.ts`, `EquipmentConfig.ts`), `apps/api` (`gameCatalog.ts`, `QuestRepository.ts`), `apps/realtime` (`WorldSimulationConfig.ts`, `AuthoritativeGameplaySink.ts`) |
| `packages/shared/src/catalog/floor1LootTables.ts` | 5 bảng loot quái/Boss Floor 1 (`forest_wolf`, `dungeon_wolf`, `skeleton_guard`, `ancient_guardian_elite`, `ancient_ruin_guardian_boss`), bảng EXP `FLOOR_01_SHARED_ENEMY_EXP`, hàm `rollSharedEnemyLoot()` (server vẫn giữ 100% quyền random online). | `apps/web` (`ItemConfig.ts`), `apps/api` (`gameCatalog.ts`), `apps/realtime` (`WorldSimulationConfig.ts`) |
| `packages/shared/src/catalog/floor1Quests.ts` | Đủ 8 `SharedQuestObjectiveType`, 6 Quest Floor 1 (`Q1`–`Q6`, giữ nguyên 4 Quest ID Task 012 + thêm Q5 & Q6), `floorId`, `availability`, `prerequisiteQuestIds`, `rewards`, bộ khớp mục tiêu tất định `doesQuestEventMatchObjective()`. | `apps/web` (`QuestConfig.ts`, `QuestObjectiveTracker.ts`), `apps/api` (`gameCatalog.ts`, `QuestRepository.ts`), `apps/realtime` (`WorldSimulationConfig.ts`, `AuthoritativeGameplaySink.ts`) |
| `packages/shared/src/catalog/index.ts` | Barrel export tái xuất qua `packages/shared/src/index.ts`. | Toàn monorepo (`@infinite-realm/shared`) |

---

## 2. Khắc phục triệt để lệch NPC ID & Tọa độ (Gap G1 — 0.000m Drift)

| NPC | Canonical ID | Legacy Alias hỗ trợ | Tọa độ đồng bộ Client / API / Realtime | Độ lệch đo được (`UT02`) |
| --- | --- | --- | --- | --- |
| **Aeliana** | `npc_aethelgard_guide_001` | — | `(3.4, 0, -4.2)` | **`0.0000 m`** |
| **Blacksmith** | `npc_blacksmith` | `npc_blacksmith_001` → `npc_blacksmith` | `(13.4, 0, -10.8)` | **`0.0000 m`** |
| **Scholar** | `npc_scholar` | `npc_scholar_001` → `npc_scholar` | `(-17.4, 0, 3.4)` | **`0.0000 m`** |

---

## 3. Tích hợp Quest-to-Gameplay & Luồng Sự kiện (8 Objective Types · 6 Quests)

Tái sử dụng trọn vẹn Quest System Task 012 (`CharacterQuest`, `CharacterQuestObjective`, `QuestRepository`, `AuthoritativeGameplaySink.applyQuestEventInTx`) — **không tạo Quest System thứ hai**:

| Nguồn sự kiện Server | Handler trong `AuthoritativeGameplaySink` / `QuestRepository` | Objective Type kích hoạt | Cùng PostgreSQL `$transaction` |
| --- | --- | --- | --- |
| Giết quái thường | `persistEnemyKill()` | `KILL_ENEMY` | Có (`FOR UPDATE`) |
| Hạ gục Boss | `persistEnemyKill(isBoss = true)` | `KILL_ENEMY` + `DEFEAT_BOSS` | Có (`FOR UPDATE`) |
| Nhặt loot server | `persistLootClaim()` | `COLLECT_ITEM` | Có (`FOR UPDATE`) |
| Nói chuyện NPC | `persistNpcInteract()` | `TALK_TO_NPC` (resolve canonical ID) | Có (`FOR UPDATE`) |
| Thu thập tài nguyên | `persistWorldInteractionReward(RESOURCE_*)` | `GATHER_RESOURCE` + `COLLECT_ITEM` | Có (`FOR UPDATE` + strict `INVENTORY_FULL` rollback) |
| Khám phá địa điểm | `persistWorldInteractionReward(EXPLORATION_POINT)` | `DISCOVER_LOCATION` | Có (`FOR UPDATE` + unique guard) |
| Hoàn thành Dungeon | `persistDungeonCompleted()` | `CLEAR_DUNGEON` (chỉ khi `ACTIVE → COMPLETED`) | Có (`FOR UPDATE`) |
| Claim thưởng Quest | `QuestRepository.claimRewardAtomic()` | `COMPLETE_QUEST` + mở khóa quest phụ thuộc | Có (`FOR UPDATE` + **bảo toàn Task 012-A: KHÔNG emit `COLLECT_ITEM`**) |

### 6 Quest Floor 1 xác minh nội dung:
- **Q1** `quest_welcome_aethelgard`: `TALK_TO_NPC` (`npc_aethelgard_guide_001`) — giữ nguyên Task 012.
- **Q2** `quest_first_hunt`: `KILL_ENEMY` (`forest_wolf` ×3) — giữ nguyên Task 012.
- **Q3** `quest_wolf_hunter`: `COLLECT_ITEM` (`item_wolf_fang` ×3, không đếm đồ cũ) — giữ nguyên Task 012.
- **Q4** `quest_new_beginning`: `COMPLETE_QUEST` (Q1, Q2, Q3) + `TALK_TO_NPC` (Aeliana) — giữ nguyên Task 012.
- **Q5** `quest_aethelgard_field_survey`: `GATHER_RESOURCE` (`ANY_RESOURCE` ×1) + `DISCOVER_LOCATION` (`ANY_LOCATION` ×1) — phần thưởng `180 EXP`, `80 Gold`, `Minor Health Potion ×2`.
- **Q6** `quest_ancient_ruins_trial` (prerequisite: `quest_welcome_aethelgard`): `CLEAR_DUNGEON` (`dungeon_aethelgard_ancient_ruins` ×1) + `DEFEAT_BOSS` (`ancient_ruin_guardian_boss` ×1) — phần thưởng `300 EXP`, `150 Gold`, `Ancient Fragment ×2`.

*Lưu ý tương thích dữ liệu nhân vật cũ:* `ensureCatalogQuestsForCharacter()` / `ensureCatalogQuestsInTx()` tự động bổ sung không phá hủy các dòng Q5/Q6 còn thiếu khi load hoặc xử lý quest mà không cần DB migration.

---

## 4. Toàn vẹn Giao dịch (Transaction Integrity) & Đồng bộ Realtime

1. **Atomic Rollback:** Mọi tiến độ Quest đều ghi trong cùng `prisma.$transaction` với sự kiện gốc (`FOR UPDATE` khóa dòng `characters`). Khi `persistWorldInteractionReward` thất bại `INVENTORY_FULL` (`DB02`), toàn bộ Discovery, EXP, Gold, Inventory **và** Quest Progress đều rollback `0` thay đổi.
2. **Realtime Point-to-Point Sync:**
   - Bổ sung `SERVER_EVENT_TYPES.QUEST_PROGRESS_SYNC` (`ServerQuestProgressSyncDTO`) và `CLIENT_MESSAGE_TYPES.CHARACTER_STATE_SYNC_REQUEST` (`ClientCharacterStateSyncRequestPayload`, rate limit riêng `10/5s`, `.strict()` Zod schema chặn mọi trường giả mạo).
   - `WorldRoom.emitQuestProgressSync()` **chỉ chạy sau khi PostgreSQL transaction commit thành công** và gửi **point-to-point** (`sendToCharacter`) tới duy nhất session sở hữu — **tuyệt đối không broadcast** cho phòng.
   - Khi REST `POST /quests/:id/accept` hoặc `/claim` thành công trên client, `GameEngine` gửi `CHARACTER_STATE_SYNC_REQUEST`; `WorldRoom` bỏ qua payload client, đọc thẳng từ PostgreSQL và trả `QUEST_PROGRESS_SYNC`.
   - Khi reconnect vào `WorldRoom`, server tự động hydrate từ PostgreSQL và gửi `QUEST_PROGRESS_SYNC` (`reason: "RECONNECT_HYDRATE"`), đảm bảo không mất và không nhân bản tiến độ.
   - `QuestManager.applyAuthoritativeSync()` cập nhật tức thời `QuestTrackerHUD`, `QuestJournalPanel` và toast thông báo **không cần reload trang**.
   - **0 truy vấn SQL đồng bộ trong vòng lặp 20 Hz:** Mọi I/O DB đi qua `PersistenceQueue` bất đồng bộ (tuần tự theo `characterId`) hoặc handler bất đồng bộ ngoài simulation tick.

---

## 5. Kết quả Kiểm thử (100% PASS)

### 5.1. Unit, Database & Realtime Tests (`scripts/verify-task020b-unit-db-realtime.mjs`) — **19/19 PASS**
Evidence JSON: `docs/evidence/task020b/unit-db-realtime-results.json`

| Nhóm | Mã test | Kết quả | Chi tiết xác minh |
| --- | --- | --- | --- |
| **Unit (7/7)** | `UT01`–`UT07` | **PASS** | NPC ID/alias parity, `0.0000 m` coord drift, 17 items / 6 equips / 5 loot tables parity, 6 quests & 8 objective types, Q5/Q6 prerequisites, `InputValidator` reject `FORBIDDEN_CLIENT_FIELD`, 3 apps tiêu thụ `@infinite-realm/shared`. |
| **Database (8/8)** | `DB01`–`DB08` | **PASS** | Atomic TX cả 6 nguồn sự kiện (Q1–Q6), rollback `INVENTORY_FULL` (`gatherObj=0`, `exp=0`, `disc=0`), duplicate `eventId` idempotent, concurrent kills `3/3`, concurrent gathering `40 EXP`, duplicate discovery `ALREADY_CLAIMED`, duplicate dungeon/boss claim blocked (`completionCount=1`), Task 012-A reward isolation (`Q3=0/3`) + unlock Q6. |
| **Realtime (4/4)** | `RT01`–`RT04` | **PASS** | `QUEST_PROGRESS_SYNC` sau `NPC_INTERACT` & `WORLD_INTERACT`, **0 rò rỉ chéo** sang Client B (`leakedFromA=0`), `CHARACTER_STATE_SYNC_REQUEST` đọc PG & chặn payload giả mạo (`FORBIDDEN_CLIENT_FIELD`), reconnect hydrate chính xác (`Q1=CLAIMED`, `Q5_discover=1/1`, `Q6=AVAILABLE`). |

### 5.2. Live Chrome GPU 2-Client Browser E2E (`scripts/verify-task020b-browser.mjs`) — **5/5 PASS**
Evidence JSON & Screenshots: `docs/evidence/task020b/browser-results.json`, `01_npc_quest_completed_live.png`, `02_gather_discover_q5_live.png`, `03_combat_wolf_q2_live.png`, `04_dungeon_boss_q6_live.png`

| Mã test | Kịch bản trình duyệt thật (Không reload trang) | Kết quả |
| --- | --- | --- |
| `BR01` | Gặp Aeliana `(3.4, -4.2)` → nhận Q1/Q2/Q5 → Q1 hoàn thành & claim live → mở khóa Q6 live | **PASS** (`q1LiveDone=true`, `q6UnlockedLive=true`) |
| `BR02` | Khám phá `int_f1_city_tablet_01` + khai thác gỗ `int_f1_outskirts_tree_01` → Q5 (`GATHER_RESOURCE` + `DISCOVER_LOCATION`) hoàn thành live | **PASS** (`q5DiscLive=true`, `q5CompleteLive=true`) |
| `BR03` | Chiến đấu tiêu diệt Forest Wolf tại Outskirts → Q2 (`KILL_ENEMY`) tăng live `1/3` | **PASS** (`q2_wolfKills_live=1/3`) |
| `BR04` | Nhận Q6 → vào `AETHELGARD ANCIENT RUINS` → vượt 3 đợt quái & hạ Boss `Ancient Ruin Guardian` → Q6 (`CLEAR_DUNGEON` + `DEFEAT_BOSS`) hoàn thành live | **PASS** (`clearObj=1/1`, `bossObj=1/1`, `completed=true`) |
| `BR05` | 2-Client isolation + 0 console errors + 0 page errors + GPU FPS | **PASS** (`leakedToClientB=0`, `consoleErr=0`, `pageErr=0`, Intel UHD Graphics) |

### 5.3. Hiệu năng (Performance)
- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` (2 clients đồng thời trên cùng máy: `46–55 FPS` ở Sanctuary/Outskirts, `55–62 FPS` ở benchmark 017/018).
- **Server 20 Hz tick:** `avgTickMs = 0.047–0.053 ms` (10 clients / 5 instances), `snapshotBytes = 142–217 B/client` — **0 SQL đồng bộ trong tick loop**, không suy giảm hiệu năng so với baseline Task 019.

### 5.4. Regression Suite & Build/Typecheck (100% PASS)

| Bộ kiểm thử | Kết quả | Chi tiết |
| --- | --- | --- |
| Task 012 & 013 (+ 006 / 010–011 / 012-A) (`verify-task012-013-regression.mjs`) | **6/6 PASS** | Quest 1–4, Reward isolation 012-A, Dungeon 3 waves & 3-phase Boss |
| Task 014-A Security & Authority (`verify-task014a-security.mjs`) | **14/14 PASS** | Khóa 5 route `SERVER_EVENT` (`403`), concurrency `FOR UPDATE`, rollback |
| Task 015-A WorldState & Authority Cutover (`verify-task015a-worldstate.mjs`) | **9/9 PASS** | 2-client sync, 0 local sim, 20/20 reconnect `0` mesh/material leak |
| Task 017 World Expansion (`verify-task017-world.mjs`) | **23/23 PASS** | Safe Room Transfer, overflow sharding, cross-zone Party, 20x transfer `0` leak |
| Task 018 Persistent Guild (`verify-task018-guild.mjs`) | **35/35 PASS** | Guild DB, RBAC, Cross-Room Chat & Presence, Chrome GPU `62 FPS` |
| Task 019-I-HF World Interaction Hardening (`verify-task019i-hf-unit.mjs`) | **15/15 PASS** | Gather lifecycle, `discoveryReady` gate, atomic `INVENTORY_FULL` rollback |
| **Task 020-B Unit + DB + Realtime + Browser** | **24/24 PASS** | 19/19 unit/DB/realtime + 5/5 browser E2E |
| **`npm run typecheck` & `npm run build`** | **5/5 PASS** | `shared`, `database` (Prisma `6.19.3`), `api`, `realtime`, `web` (Vite `3,612` modules) |

---

## 6. Kiểm định Graphify

- **Lệnh:** `graphify update . --no-cluster` + phân tích directed `imports` graph trên `graphify-out/graph.json`.
- **Kết quả sau triển khai:**
  - Tổng node: **`5,425`** | Tổng edge: **`14,389`** (`14,191` directed)
  - Shared catalog nodes (`packages/shared/src/catalog/*`): **`47`**
  - Import cycles (`IMPORT_CYCLES`): **`0`**
  - Vi phạm ranh giới Client/Server (`BOUNDARY_VIOLATIONS`): **`0`**
  - Xác nhận cả `apps/web`, `apps/api`, `apps/realtime` đều tiêu thụ trực tiếp từ `@infinite-realm/shared` (không còn định nghĩa catalog trùng lặp).

---

## 7. Giới hạn còn tồn tại (Chủ động giữ đúng phạm vi Task 020-B)

1. **Chưa có cổng chặn `DUNGEON_UNLOCKED` & Vertical Slice State Machine 10 trạng thái** — thuộc **Task 020-C**.
2. **Chưa có Guided HUD / Waypoint chỉ dẫn 18 bước & hội thoại ngữ cảnh mở rộng cho Blacksmith/Scholar** — thuộc **Task 020-D**.
3. **Chưa chạy chứng nhận E2E toàn trình 18 bước Vertical Slice** — thuộc **Task 020-E**.
4. **Chưa triển khai Enhancement `+1..+15`, Shop/Trading hoặc Floor 2–100.**
