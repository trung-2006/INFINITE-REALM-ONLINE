# TASK 020-C REPORT — DUNGEON UNLOCK & AUTHORITATIVE GAMEPLAY STATE MACHINE

- **Dự án:** INFINITE REALM ONLINE
- **Task:** Task 020-C — Dungeon Unlock & Authoritative Gameplay State Machine
- **Trạng thái:** **Chờ Game Director nghiệm thu** *(không tự đánh dấu Accepted)*
- **Baseline commit:** `772e55ecf44f4f3c05cca1c89d501dae5f5976d8` (Task 020-B — Accepted)
- **Phạm vi kiểm soát:** Chỉ triển khai State Machine 10 trạng thái, cổng Server-Authoritative Dungeon Unlock Floor 1 trên toàn bộ điểm truy cập, và đồng bộ Realtime point-to-point. **Không** triển khai Guided HUD (`020-D`), **không** triển khai Full Vertical Slice E2E mở rộng (`020-E`), **không** xây Enhancement/Shop/Floor 2–100/Redis.

---

## 1. Kiến trúc Authoritative Gameplay State Machine

Triển khai tại `packages/shared/src/gameplay/gameplayStateMachine.ts` (xuất qua `@infinite-realm/shared`) để cả `apps/api`, `apps/realtime`, `apps/web` dùng chung một định nghĩa bất biến:

- **Đủ 10 trạng thái chuẩn (`AuthoritativeGameplayState`):**
  `INITIALIZING` → `CHARACTER_READY` → `WORLD_ENTERED` → `QUEST_ACTIVE` → `QUEST_OBJECTIVES_COMPLETE` → `QUEST_READY_TO_TURN_IN` → `QUEST_COMPLETED` → `DUNGEON_UNLOCKED` → `DUNGEON_ACTIVE` → `BOSS_DEFEATED`.
- **Phân tách sub-state trực giao nhất quán:** Đồng thời cung cấp `characterPhase` (`INITIALIZING | CHARACTER_READY | WORLD_ENTERED`), `questPhase` (`NONE | QUEST_ACTIVE | QUEST_OBJECTIVES_COMPLETE | QUEST_READY_TO_TURN_IN | QUEST_COMPLETED`) và `dungeonPhase` (`LOCKED | DUNGEON_UNLOCKED | DUNGEON_ACTIVE | BOSS_DEFEATED`).
- **Kiểm soát chuyển trạng thái hợp lệ:** `VALID_GAMEPLAY_STATE_TRANSITIONS` + `isValidGameplayStateTransition(from, to)` chặn mọi bước nhảy trái phép (ví dụ `INITIALIZING → BOSS_DEFEATED`, `WORLD_ENTERED → DUNGEON_ACTIVE`, `DUNGEON_UNLOCKED → BOSS_DEFEATED`).
- **Pure Projection chống drift:** `deriveAuthoritativeGameplayState()` tính trực tiếp từ dữ liệu PostgreSQL (`character_quests`, `dungeon_progress`, `dungeon_completions`) + trạng thái `DungeonSimulation` hiện hành trên server — client **không thể** tự ghi đè trạng thái và trạng thái **không bao giờ lệch** sau reconnect hay server restart.

---

## 2. Điều kiện mở khóa Dungeon Floor 1 (`DUNGEON_UNLOCK_RULES`)

- **Dungeon ID:** `dungeon_aethelgard_ancient_ruins` (thiết kế dạng registry theo `dungeonId`, sẵn sàng mở rộng Floor 2–100).
- **Điều kiện xác minh phía Server từ PostgreSQL (`evaluateDungeonUnlockStatus`):**
  1. Hoàn thành Q1 `quest_welcome_aethelgard` (`state ∈ {COMPLETED, CLAIMED}`).
  2. Đã nhận Q6 `quest_ancient_ruins_trial` (`state ∈ {ACTIVE, COMPLETED, CLAIMED}`).
  - **Không** yêu cầu hoàn thành Q6 mới được vào Dungeon vì Q6 chính là nhiệm vụ yêu cầu vượt Dungeon và đánh Boss.
- **Mã lỗi & lý do thống nhất:** `DUNGEON_LOCKED` (kèm `reasonCode`: `DUNGEON_LOCKED_Q1_INCOMPLETE`, `DUNGEON_LOCKED_Q6_NOT_ACCEPTED`, `DUNGEON_NOT_FOUND`, `ALREADY_IN_DUNGEON`, `DUNGEON_ALREADY_ACTIVE`, `DUNGEON_DIRECT_ROOM_FORBIDDEN`, `USE_DUNGEON_ENTER_FLOW`, `FORBIDDEN_CLIENT_FIELD`).

---

## 3. Luồng Xác thực Phía Server (Khóa toàn bộ 6 đường truy cập)

| Đường truy cập | File kiểm soát | Cơ chế xác thực Server-Authoritative |
| --- | --- | --- |
| **REST `POST /api/characters/:id/dungeon/start`** | `DungeonRepository.ts`, `characters.routes.ts` | `.strict()` Zod schema; kiểm tra `evaluateDungeonUnlockStatus()` từ PostgreSQL trong TX `FOR UPDATE` (`403 DUNGEON_LOCKED`); chặn vào trùng lượt (`409 DUNGEON_ALREADY_ACTIVE`); kiểm tra ownership (`403 FORBIDDEN`). |
| **REST `GET /api/characters/:id/gameplay-state`** | `PlayerLoadService.ts`, `characters.routes.ts`, `EndpointClassification.ts` | Endpoint `READ` trả `{ gameplayState, dungeonUnlockStatus }` đọc 100% từ PostgreSQL. |
| **Realtime `DUNGEON_ENTER`** | `WorldRoom.ts`, `AuthoritativeGameplaySink.ts`, `GameSimulation.ts` | Async ngoài tick 20 Hz; rate limit + `.strict()` schema (chặn `characterId`/`unlocked`/`bossDefeated`/`gameplayState`); khóa in-flight `dungeonEntryInFlight`; xác minh `verifyDungeonUnlockFromDb()` từ PostgreSQL; chặn vào 2 lần (`ALREADY_IN_DUNGEON`). |
| **Realtime `PARTY_DUNGEON_START` & `PARTY_DUNGEON_JOIN`** | `WorldRoom.ts`, `GameSimulation.ts` | Xác minh `verifyDungeonUnlockFromDb()` cho **cả Trưởng nhóm lẫn từng thành viên tham gia** — không cho phép đi ké Party để lách điều kiện mở khóa. |
| **Instance Transfer / Portal / Direct Room Join** | `WorldRoom.ts` (`onJoin`), `MapTransitionManager.ts` | `onJoin()` chặn tuyệt đối join trực tiếp phòng `AETHELGARD_ANCIENT_RUINS` (`DUNGEON_DIRECT_ROOM_FORBIDDEN`); `portal_gate_to_dungeon` trả `USE_DUNGEON_ENTER_FLOW`; `createPartyTravelRequest` chặn `PRIVATE_DUNGEON`. |
| **Reconnect Recovery** | `WorldRoom.ts` (`onJoin`), `AuthVerifier.ts`, `AuthoritativeGameplaySink.ts` | Nếu có bản ghi `ACTIVE` trong PostgreSQL khi reconnect, server **bắt buộc** kiểm tra lại `evaluateDungeonUnlockStatus()` trước khi khôi phục vào Dungeon; bản ghi trái phép bị đánh dấu `FAILED` và đưa nhân vật về Overworld an toàn. |

---

## 4. Luồng Dungeon, Boss 3 Phase & Tích hợp Quest Q6

- Giữ nguyên trọn vẹn `DungeonSimulation` (Task 013/015): 3 đợt quái tuần tự (Wave 1 → Wave 2 mở cổng Sanctuary → Wave 3 mở cổng Boss Chamber) + Boss `Ancient Ruin Guardian` Lv.5 `600 HP` với **3 phases** (`100%` / `70%` Ruin Shockwave / `30%` Ancient Energy Eruption) được mô phỏng 100% trên server.
- Khi Boss bị tiêu diệt và Dungeon hoàn tất trên server:
  - `AuthoritativeGameplaySink.persistEnemyKill(isBoss=true)` cập nhật `DEFEAT_BOSS` của Q6 trong cùng TX PostgreSQL.
  - `AuthoritativeGameplaySink.persistDungeonCompleted()` chỉ cập nhật `CLEAR_DUNGEON` khi chuyển trạng thái lần đầu `ACTIVE → COMPLETED` (chống duplicate), sau đó đẩy point-to-point `QUEST_PROGRESS_SYNC` + `DUNGEON_UNLOCK_STATUS` + `GAMEPLAY_STATE_SYNC(BOSS_DEFEATED)`.
  - Bảo toàn tuyệt đối Task 012-A reward isolation và cơ chế claim thưởng nguyên tử 1 lần duy nhất (`FOR UPDATE`).

---

## 5. Đồng bộ Realtime Point-to-Point (Zero Leakage)

Bổ sung 3 sự kiện trong `@infinite-realm/shared` (không tạo message trùng, không broadcast dữ liệu riêng tư cho phòng):
- `SERVER_EVENT_TYPES.GAMEPLAY_STATE_SYNC` (`ServerGameplayStateSyncDTO`)
- `SERVER_EVENT_TYPES.DUNGEON_UNLOCK_STATUS` (`DungeonUnlockStatusDTO`)
- `SERVER_EVENT_TYPES.DUNGEON_ENTRY_RESULT` (`ServerDungeonEntryResultDTO`)

Các sự kiện chỉ gửi point-to-point tới đúng chủ sở hữu khi có chuyển mốc thực sự (join/reconnect, `CHARACTER_STATE_SYNC_REQUEST`, `DUNGEON_ENTER`/`EXIT`, hoàn thành Quest, hạ Boss / hoàn thành Dungeon) — **0 polling, 0 snapshot dư thừa**.

---

## 6. Persistence, Reconnect & Server Restart Recovery

Đã kiểm chứng trực tiếp bằng bài test thật trên PostgreSQL 17 + Colyseus:
- **Server Crash / Restart giữa Dungeon (`DB08`):** Kill tiến trình `apps/realtime` đột ngột khi nhân vật đang ở Wave 2 (`wavesCleared=2`), khởi động lại server hoàn toàn mới → Client A reconnect khôi phục chính xác `instanceId`, `wavesCleared=2`, `gateSanctuaryOpen=true`, `GAMEPLAY_STATE_SYNC=DUNGEON_ACTIVE`.
- **Tampered Active Run Guard (`DB09`):** Chèn bản ghi `ACTIVE` trái phép vào PostgreSQL cho nhân vật chưa mở khóa → reconnect bị từ chối vào Dungeon (`dungeonInstanceId=""`) và bản ghi bị đánh dấu `FAILED`.
- **Duplicate Claim & Concurrent Race (`DB05`, `E2E05`):** 8 request `/dungeon/claim` đồng thời + 8 request `/quests/quest_ancient_ruins_trial/claim` đồng thời → đúng **1/8** thành công mỗi loại, 7/8 nhận `409`, tổng Gold khớp chính xác (`300 Gold` / `320 Gold`), reconnect xong bấm claim lại vẫn bị chặn `409` với `0` duplicate.

---

## 7. Kết quả Kiểm thử Bảo mật, Unit, DB, Realtime & Browser E2E

### 7.1. Unit + Database + Realtime + Recovery (`scripts/verify-task020c-unit-db-realtime.mjs`) — **20/20 PASS**
Evidence: `docs/evidence/task020c/unit-db-realtime-results.json`

| Nhóm | Mã test | Kết quả | Tóm tắt xác minh |
| --- | --- | --- | --- |
| **Unit (6/6)** | `UT01`–`UT06` | **PASS** | Đủ 10 trạng thái, 10/10 chuyển hợp lệ, 11/11 bước nhảy sai bị chặn, điều kiện mở Dungeon Q1+Q6(ACTIVE) chính xác, `InputValidator` chặn `characterId`/`dungeonUnlocked`/`bossDefeated`/`gameplayState`, `GameSimulation` chặn vào trùng & sai `dungeonId`. |
| **DB & API (6/6)** | `DB01`–`DB06` | **PASS** | Fresh char `403 DUNGEON_LOCKED`, Q1-only `403 DUNGEON_LOCKED`, Q1+Q6 `201` + double start `409 DUNGEON_ALREADY_ACTIVE` + forged extra field `400`, 3 waves + Boss → Q6 `COMPLETED` & `BOSS_DEFEATED`, 8x concurrent claim races (`1/8` win, `300 Gold` exact), cross-account `403` & fake dungeonId `404`. |
| **Realtime (6/6)** | `RT01`–`RT06` | **PASS** | Locked `DUNGEON_ENTER` → `DUNGEON_LOCKED` & `0` leak sang Client B, forged `dungeonId`/`characterId`/`boss_defeated`/`dungeon_completed` bị từ chối, direct room join (`DUNGEON_DIRECT_ROOM_FORBIDDEN`) & portal (`USE_DUNGEON_ENTER_FLOW`) & locked Party Dungeon bị chặn, unlock → `DUNGEON_UNLOCKED` → `DUNGEON_ACTIVE`, duplicate enter `ALREADY_IN_DUNGEON`, rapid spam `RATE_LIMITED`. |
| **Recovery (2/2)** | `DB08`–`DB09` | **PASS** | Server restart khôi phục đúng Wave 2 + `DUNGEON_ACTIVE`; bản ghi `ACTIVE` trái phép cho nhân vật khóa bị chặn và đánh dấu `FAILED`. |

### 7.2. Live Chrome GPU 2-Client Browser E2E (`scripts/verify-task020c-browser.mjs`) — **6/6 PASS (đủ 12 bước)**
Evidence: `docs/evidence/task020c/browser-results.json` & 4 screenshots (`01_fresh_char_dungeon_locked.png`, `02_dungeon_unlocked_and_entered.png`, `03_boss_defeated_q6_live.png`, `04_after_reconnect_preserved.png`).

- `E2E01`: Fresh char bị chặn `DUNGEON_LOCKED` (`DUNGEON_LOCKED_Q1_INCOMPLETE`), ở nguyên Overworld.
- `E2E02`: Nói chuyện Aeliana hoàn thành & claim Q1 → nhận Q6 → nhận live `DUNGEON_UNLOCK_STATUS(unlocked=true)` & `GAMEPLAY_STATE_SYNC(DUNGEON_UNLOCKED)`.
- `E2E03`: Mở & vào Ancient Ruins thành công (`DUNGEON_ENTRY_RESULT(ok=true)`, `DUNGEON_ACTIVE`).
- `E2E04`: Hoàn thành 3 waves & đánh bại Boss qua đủ **3 phases `[1, 2, 3]`** → Q6 (`CLEAR_DUNGEON=1/1`, `DEFEAT_BOSS=1/1`) & `BOSS_DEFEATED` cập nhật live trên HUD.
- `E2E05`: Claim thưởng Dungeon + Q6 1 lần (`200, 200`, `320 Gold`) → Reload/Reconnect giữ nguyên `BOSS_DEFEATED` & `CLAIMED` → Claim lại bị chặn (`409, 409`, Gold giữ nguyên `320`).
- `E2E06`: Client B nhận **`0`** gói tin riêng tư rò rỉ từ Client A; **`0`** console errors; **`0`** page errors.

---

## 8. Regression Suite, Build/Typecheck & Graphify (**147/147 PASS**)

| Hạng mục | Kết quả | Chi tiết |
| --- | --- | --- |
| Task 012 & 013 (+ 012-A isolation) (`verify-task012-013-regression.mjs`) | **6/6 PASS** | Quest 1–4, 012-A isolation, Dungeon 3 waves & Boss 3 phases |
| Task 014-A Security & Authority (`verify-task014a-security.mjs`) | **14/14 PASS** | Gồm cả xác minh `403 DUNGEON_LOCKED` mới |
| Task 015-A WorldState & 20x Reconnect (`verify-task015a-worldstate.mjs`) | **9/9 PASS** | 20/20 reconnect `meshes 1256→1256 (Δ=0)`, `materials 221→221 (Δ=0)` |
| Task 017 World Expansion (`verify-task017-world.mjs`) | **23/23 PASS** | Safe Room Transfer, overflow sharding, Party Travel, Party Dungeon, 20x transfer `0` leak |
| Task 018 Persistent Guild (`verify-task018-guild.mjs`) | **35/35 PASS** | Guild DB, RBAC, Cross-Room Chat, Chrome GPU `63 FPS` |
| Task 019-I-HF World Interaction Hardening (`verify-task019i-hf-unit.mjs`) | **15/15 PASS** | Gather lifecycle, hydration gate, strict atomic `INVENTORY_FULL` rollback |
| Task 020-B Shared Catalog & Quest Wiring (`verify-task020b-unit-db-realtime.mjs`) | **19/19 PASS** | Shared catalog parity, 8 objectives, point-to-point `QUEST_PROGRESS_SYNC` |
| **Task 020-C Unit + DB + Realtime + Recovery + Browser E2E** | **26/26 PASS** | 20/20 unit/DB/RT/recovery + 6/6 Chrome GPU 2-client E2E |
| **`npm run typecheck` & `npm run build`** | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` (Vite `3,613` modules in `1.81s`) |
| **Graphify** | **PASS** | `5,498` nodes, `14,632` edges (`18` state machine nodes), **`0` import cycles**, **`0` boundary violations** |

---

## 9. Hiệu năng (Performance Benchmark)

Evidence: `docs/evidence/task020c/performance-summary.json`
- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **0 SQL đồng bộ trong vòng lặp 20 Hz:** Mọi xác minh mở khóa Dungeon và đồng bộ trạng thái chạy bất đồng bộ ngoài simulation tick, không có polling.
- **Realtime Server Tick:** `avgTickMs = 0.042–0.053 ms` (Task 017, 10 clients / 5 instances), `0.085 ms` (`p95 = 0.173 ms`, Task 015-A E2E), `snapshotBytes = 142–218 B/client`.
- **Resource Lifecycle:** `20/20` reconnect `0` mesh/material leak (`1256 → 1256`, `221 → 221`); `20/20` zone transfer `0` reservation/occupancy leak.

---

## 10. Các giới hạn còn tồn tại (Đúng phạm vi Task 020-C)

1. **Chưa có Guided HUD / Tutorial UI hiển thị trực quan các bước 1–18 và điều kiện mở khóa trên giao diện màn hình chính** — thuộc **Task 020-D**.
2. **Chưa chạy Full Vertical Slice 18-step E2E mở rộng** — thuộc **Task 020-E**.
3. **Chưa triển khai Enhancement `+1..+15`, Shop/Trading, Floor 2–100 hoặc Redis multi-node.**
4. *Lưu ý kỹ thuật nhỏ về regression test cũ:* 3 script test viết trước khi có Dungeon Unlock (`verify-task014a-security.mjs`, `verify-task015a-worldstate.mjs`, `verify-task017-world.mjs`) đã được cập nhật phần thiết lập fixture (hoàn thành Q1 + nhận Q6 hợp lệ trước khi thử vào Dungeon) để phản ánh đúng cổng bảo mật bắt buộc mới mà **không** tắt kiểm tra trên production và **không** hạ bất kỳ tiêu chuẩn kiểm thử nào.
