# TASK 020-C REPORT — DUNGEON UNLOCK & AUTHORITATIVE GAMEPLAY STATE MACHINE

- **Dự án:** INFINITE REALM ONLINE
- **Task:** Task 020-C + Task 020-C-HF + Task 020-C-HF2 — Dungeon Unlock, Authoritative Gameplay State Machine, Concurrency, Party Authority & Persistent Party Dungeon Recovery
- **Trạng thái:** **Chờ Game Director nghiệm thu** *(không tự đánh dấu Accepted)*
- **Baseline commit:** `772e55ecf44f4f3c05cca1c89d501dae5f5976d8` (Task 020-B — Accepted) → `2c58aab9f0b2e90fac906eab0beac37a4672b647` (Task 020-C) → `4778fc589f2fa236d4e916d41a708ae42d93f180` (Task 020-C-HF) → **Task 020-C-HF2**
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

## 10. Các giới hạn còn tồn tại (Đúng phạm vi Task 020-C / 020-C-HF)

1. **Chưa có Guided HUD / Tutorial UI hiển thị trực quan các bước 1–18 và điều kiện mở khóa trên giao diện màn hình chính** — thuộc **Task 020-D**.
2. **Chưa chạy Full Vertical Slice 18-step E2E mở rộng** — thuộc **Task 020-E**.
3. **Chưa triển khai Enhancement `+1..+15`, Shop/Trading, Floor 2–100 hoặc Redis multi-node.**
4. **Giới hạn độ mịn khôi phục sau restart giữa đợt quái (intra-wave granularity):** PostgreSQL `dungeon_completions` lưu mốc theo cấp độ đợt (`wavesCleared`, `bossDefeated`, `state`, `instanceId`), không lưu snapshot HP từng con quái lẻ trong đợt đang đánh dở. Nếu `apps/api` hoặc `apps/realtime` restart giữa chừng Wave 2 (ví dụ mới giết 1/4 quái của Wave 2), cơ chế khôi phục sẽ giữ chính xác `instanceId`, `wavesCleared = 1` và tái tạo lại từ đầu Wave 2; các đợt đã hoàn tất (`wavesCleared`) và trạng thái hạ Boss (`bossDefeated = true`) được bảo toàn 100% qua restart.
5. **Phạm vi khôi phục Party khi không ở trong Dungeon:** Task 020-C-HF2 chỉ persist & rehydrate ngữ cảnh Party gắn với **Party Dungeon `ACTIVE`** (không xây hệ thống Persistent Party tổng quát cho Party ngoài Overworld và không dùng Redis/multi-node). Khi tất cả thành viên đang ở Overworld (không có Party Dungeon `ACTIVE`) mà tiến trình `apps/realtime` restart, Party thường ở Overworld vẫn ở RAM theo đúng phạm vi giới hạn Task.
6. *Lưu ý kỹ thuật nhỏ về regression test cũ:* 4 script test viết trước khi có Dungeon Unlock (`verify-task014a-security.mjs`, `verify-task015a-worldstate.mjs`, `verify-task016-party.mjs`, `verify-task017-world.mjs`) đã được cập nhật phần thiết lập fixture (hoàn thành Q1 + nhận Q6 hợp lệ trước khi thử vào Dungeon) để phản ánh đúng cổng bảo mật bắt buộc mới mà **không** tắt kiểm tra trên production và **không** hạ bất kỳ tiêu chuẩn kiểm thử nào.

---

## 11. TASK 020-C-HF — Dungeon Concurrency, Party Authority & Restart Recovery Hardening

Triển khai trực tiếp trên nền `2c58aab9f0b2e90fac906eab0beac37a4672b647` nhằm đóng triệt để 3 nhóm rủi ro thực tế trước khi nghiệm thu Task 020-C (không viết lại Dungeon, Quest hoặc State Machine).

### 11.1. Dungeon Entry Concurrency (PostgreSQL Row Lock + Partial Unique Index + Cross-Channel Reservation)

- **PostgreSQL Partial Unique Index:** Bổ sung migration không phá hủy `packages/database/prisma/migrations/20270101153000_unique_active_dungeon_run/migration.sql` (đã deploy trên PostgreSQL 17.12):
  ```sql
  CREATE UNIQUE INDEX IF NOT EXISTS "dungeon_completions_character_id_active_unique"
  ON "dungeon_completions" ("character_id")
  WHERE "state" = 'ACTIVE';
  ```
  Bảo đảm ở tầng nhân cơ sở dữ liệu rằng **không thể tồn tại quá 1 bản ghi `ACTIVE` cho cùng một `character_id`**, kể cả khi nhiều request đánh đồng thời xuyên API và nhiều phòng Realtime khác nhau.
- **API `DungeonRepository.startRun()` (`apps/api/src/repositories/DungeonRepository.ts`):**
  - Tự bảo đảm thực thi trong `prisma.$transaction(...)` nếu caller không truyền `tx`, luôn khóa hàng nhân vật bằng `SELECT id FROM characters WHERE id = $1::uuid AND deleted_at IS NULL FOR UPDATE`, xác minh điều kiện mở khóa + kiểm tra `ACTIVE` run nguyên tử trong cùng transaction, và bắt `Prisma P2002` ánh xạ chuẩn sang `AppError(409, "DUNGEON_ALREADY_ACTIVE")`.
- **Realtime `AuthoritativeGameplaySink` + `WorldRoom` (`apps/realtime/src/persistence/AuthoritativeGameplaySink.ts`, `apps/realtime/src/rooms/WorldRoom.ts`):**
  - Không còn phụ thuộc vào đọc `verifyDungeonUnlockFromDb()` rời rạc hay chỉ dựa vào `dungeonEntryInFlight` trong bộ nhớ của một `WorldRoom`.
  - Bổ sung `reserveAndStartAuthoritativeDungeonRun()` chạy trong một `prisma.$transaction` duy nhất (`FOR UPDATE` + kiểm tra Q1/Q6 + tạo bản ghi `ACTIVE` có partial unique index bảo vệ + bắt `P2002` → `DUNGEON_ALREADY_ACTIVE`), thực thi qua `persistenceQueue.enqueueAndWait()` **trước** khi khởi tạo `DungeonSimulation` instance.
  - Bổ sung `rollbackReservedDungeonRun()` xóa sạch bản ghi dự phòng 0-wave nếu kiểm tra hậu-`await` thất bại (ngắt kết nối, tử trận, thay đổi Party), bảo đảm **0 bản ghi mồ côi**.
  - Siết chặt `persistDungeonStart()`: giữ idempotent cho đúng `instanceId` đã reserve, loại bỏ hành vi âm thầm đánh `FAILED` bản ghi `ACTIVE` khác; từ chối bằng `PermanentPersistenceError("DUNGEON_ALREADY_ACTIVE")` nếu đã có phiên khác đang chạy.

### 11.2. Party Dungeon Authority Hardening (`PARTY_DUNGEON_START` & `PARTY_DUNGEON_JOIN`)

- **`PARTY_DUNGEON_START`:**
  - Chặn giả mạo `characterId`/`partyId`/`leaderId`/`unlocked` tại `InputValidator` (`FORBIDDEN_CLIENT_FIELD`); chỉ tin `actor.characterId` gắn với phiên JWT đã xác thực.
  - Xác minh điều kiện mở khóa + reserve `ACTIVE` run của Trưởng nhóm nguyên tử từ PostgreSQL.
  - **Tái xác minh toàn diện sau `await`:** kiểm tra lại kết nối còn sống, nhân vật còn sống & chưa ở trong Dungeon khác, Party vẫn tồn tại đúng `expectedPartyId`, vẫn còn là thành viên, vẫn giữ đúng quyền `leaderId === characterId`, và `party.state.activeDungeonInstanceId === ""`. Nếu bất kỳ điều kiện nào thay đổi trong lúc chờ DB (chuyển quyền Trưởng nhóm, rời/giải tán Party, disconnect) → lập tức rollback bản ghi DB dự phòng (`delta = 0`), **không tạo Dungeon Instance**.
- **`PARTY_DUNGEON_JOIN`:**
  - Xác minh **riêng từng thành viên** trực tiếp từ PostgreSQL (không thể đi ké Trưởng nhóm đã mở khóa).
  - Kiểm tra cả trước và sau `await`: thành viên còn online/sống/chưa vào Dungeon khác, Instance vẫn `ACTIVE` và `!joinLocked`, Party vẫn hợp lệ & trùng `inst.partyId`, thành viên vẫn nằm trong `party.state.members` và `inst.allowedCharacterIds`. Nếu bị kick/rời Party hoặc Instance khóa late-join trong lúc `await` → rollback bản ghi DB dự phòng, **không thêm vào Instance**, **0 bản ghi mồ côi**.

### 11.3. Persistence & Server Restart Recovery (`ServerDungeonStateRegistry`)

- **`apps/api/src/repositories/DungeonRepository.ts`:** Bổ sung `hydrateFromPersistedRun()` và `syncFromDb(instanceId, characterId, db)` trên `ServerDungeonStateRegistry`:
  - Tự động tái tạo chính xác `instanceId`, `wavesVerifiedCount`, `currentWaveNumber`, `remainingByPreset`, `bossRemaining`, `bossDefeated` từ bảng `dungeon_completions` khi bộ nhớ RAM bị xóa do restart `apps/api`.
  - Nếu bản ghi trong PostgreSQL đã bị đổi trạng thái (`FAILED`/`COMPLETED`) hoặc không khớp chủ sở hữu, `syncFromDb()` lập tức **xóa bỏ (evict)** entry cũ trong RAM để ngăn tuyệt đối tình trạng registry lệch với DB.
  - Bổ sung `DungeonRepository.recordBossDefeat()` ghi `bossDefeated = true` ngay trong cùng transaction khi Boss chết (giữ `state = ACTIVE` tới lúc `completeRun()`), bảo đảm kể cả khi `apps/api` restart giữa thời điểm hạ Boss và gọi `completeVerifiedDungeonRun()` vẫn khôi phục hoàn chỉnh.
- **`apps/api/src/authority/ServerGameplayAuthorityService.ts`:** Cả `recordVerifiedEnemyKill()`, `recordVerifiedDungeonWaveClear()` và `completeVerifiedDungeonRun()` đều đối soát `syncFromDb()` / `hydrateFromPersistedRun()` bên trong transaction `FOR UPDATE` trước khi phê duyệt tiến trình.

### 11.4. Kết quả Kiểm thử Chuyên biệt Task 020-C-HF (`scripts/verify-task020c-hf.mjs`) — **13/13 PASS**

Evidence: `docs/evidence/task020c/hf-hardening-results.json`

| Mã test | Nhóm | Kết quả | Bằng chứng thực thi |
| --- | --- | --- | --- |
| `HF01` | Concurrency / DB | **PASS** | `pg_indexes` xác nhận `dungeon_completions_character_id_active_unique`; chèn trực tiếp bản ghi `ACTIVE` thứ 2 bị PostgreSQL chặn bằng `P2002`. |
| `HF02` | Concurrency / API | **PASS** | **10 request đồng thời** `POST /api/characters/:id/dungeon/start`: đúng **1/10** thành công (`201`), **9/10** bị chặn (`409 DUNGEON_ALREADY_ACTIVE`), DB `delta = +1 ACTIVE`, **0 orphan**. |
| `HF03` | Concurrency / Realtime | **PASS** | **10 lời gọi đồng thời** `reserveAndStartAuthoritativeDungeonRun` từ 10 ngữ cảnh room độc lập (bỏ qua khóa RAM 1 phòng): đúng **1/10** thành công, **9/10** `DUNGEON_ALREADY_ACTIVE`, **0 orphan**. |
| `HF04` | Concurrency / Mixed | **PASS** | **10 request hỗn hợp đồng thời** (5 API + 4 Colyseus `DUNGEON_ENTER` + 1 cross-room sink) trên cùng 1 nhân vật: đúng **1** người thắng toàn cục, DB `ACTIVE = 1`, **0 orphan**, **0 trùng instance**. |
| `HF05` | Party Authority | **PASS** | Trưởng nhóm chưa mở khóa bị chặn `PARTY_DUNGEON_START` (`DUNGEON_LOCKED`, `0` instance, `0` dòng DB). |
| `HF06` | Party Authority | **PASS** | Thành viên chưa mở khóa **không thể đi ké** Trưởng nhóm đã mở khóa (`PARTY_DUNGEON_JOIN` → `DUNGEON_LOCKED`, `0` dòng DB, không vào `participantCharacterIds`). |
| `HF07` | Party Authority | **PASS** | Thành viên đã mở khóa tham gia hợp lệ (`2/2` participants trong cùng `dng_pty_*`, mỗi người đúng `1` dòng `ACTIVE`). |
| `HF08` | Party Security | **PASS** | Giả mạo `characterId` trong start/join bị chặn `FORBIDDEN_CLIENT_FIELD`; thành viên không phải Trưởng nhóm gọi start bị chặn `NOT_PARTY_LEADER`; người ngoài Party (dù đã mở khóa) gọi join bị chặn `DUNGEON_NOT_IN_PARTY` (`0` dòng DB). |
| `HF09` | Party Race | **PASS** | Chuyển quyền Trưởng nhóm giữa lúc đang chờ xác minh DB `PARTY_DUNGEON_START` → hủy `NOT_PARTY_LEADER`, **`0` instance được tạo**, rollback xóa sạch bản ghi dự phòng (`delta = 0`). |
| `HF10` | Party Race | **PASS** | Kick thành viên giữa lúc đang chờ xác minh DB `PARTY_DUNGEON_JOIN` → hủy `DUNGEON_NOT_IN_PARTY`, không thêm vào instance, rollback xóa sạch bản ghi dự phòng (`delta = 0`). |
| `HF11` | Restart Recovery (API) | **PASS** | Xóa trắng `serverDungeonStateRegistry` (mô phỏng restart `apps/api`) lần #1 sau Wave 2 và lần #2 sau khi hạ Boss (trước `completeVerifiedDungeonRun`): cả 2 lần đều tự tái tạo chính xác từ PostgreSQL → hoàn tất Dungeon (`COMPLETED`), cập nhật Q6 (`COMPLETED`), claim thưởng đúng 1 lần (`200` → `409`). |
| `HF12` | Drift Prevention | **PASS** | Khi dòng DB đổi sang `FAILED` ngoài luồng, `syncFromDb()` tự động evict entry cũ trong `serverDungeonStateRegistry` và từ chối kill (`403 INVALID_DUNGEON_INSTANCE`) & complete (`409 DUNGEON_NOT_ACTIVE`). |
| `HF13` | Restart Recovery (RT) | **PASS** | Reconnect phiên Realtime mới khôi phục chính xác `instanceId`, `wavesCleared = 2`, `currentWave = 3`, `gateSanctuaryOpen = true` từ PostgreSQL. |

### 11.5. Kết quả Regression Toàn phần sau Hardening (**160/160 PASS**)

| Suite | Kết quả |
| --- | --- |
| Task 012 / 012-A & 013 (`verify-task012-013-regression.mjs`) | **6/6 PASS** |
| Task 014-A Security & Authority (`verify-task014a-security.mjs`) | **14/14 PASS** |
| Task 015-A WorldState & 20x Reconnect (`verify-task015a-worldstate.mjs`) | **9/9 PASS** |
| Task 017 World Expansion & Zone Transfer (`verify-task017-world.mjs`) | **23/23 PASS** (Chrome GPU `39 FPS`, `0` console errors) |
| Task 018 Persistent Guild (`verify-task018-guild.mjs`) | **35/35 PASS** |
| Task 019-I-HF World Interaction Hardening (`verify-task019i-hf-unit.mjs`) | **15/15 PASS** |
| Task 020-B Shared Catalog & Quest Wiring (`verify-task020b-unit-db-realtime.mjs`) | **19/19 PASS** |
| Task 020-C Unit + DB + Realtime + Recovery (`verify-task020c-unit-db-realtime.mjs`) | **20/20 PASS** |
| Task 020-C Chrome GPU 2-Client Browser E2E (`verify-task020c-browser.mjs`) | **6/6 PASS** (`0` leak, `0` console/page errors, Intel UHD Graphics) |
| **Task 020-C-HF Concurrency, Party & Recovery (`verify-task020c-hf.mjs`)** | **13/13 PASS** |
| **`npm run typecheck` & `npm run build`** | **5/5 PASS** (`@infinite-realm/shared`, `database`, `api`, `realtime`, `web`, Vite `3,613` modules in `1.75s`) |
| **Graphify (`--update --code-only`)** | `5,521` nodes, `14,485` edges, **`0` import cycles**, **`0` `apps/web/src` → server boundary violations** |

---

## 12. TASK 020-C-HF2 — Persistent Party Dungeon Recovery (Real Process Restart)

Triển khai trên baseline `4778fc589f2fa236d4e916d41a708ae42d93f180` để khắc phục hoàn toàn việc Party Dungeon không thể phục hồi sau khi toàn bộ tiến trình `apps/realtime` khởi động lại (100% PostgreSQL 17, không Redis, không viết lại Party System).

### 12.1. Prisma Schema & Migration (PostgreSQL 17)

- Migration: `packages/database/prisma/migrations/20270101160000_persistent_party_dungeon_sessions/migration.sql` (đã deploy trực tiếp lên PostgreSQL 17.12).
- Bổ sung 2 bảng quan hệ chuẩn hóa + enum `PartyDungeonParticipantStatus` (`ALLOWED | JOINED | EXITED | COMPLETED | FAILED`):
  - `party_dungeon_sessions`: `id`, `party_id`, `dungeon_id`, `leader_character_id`, `simulation_instance_id` (`@unique`), `room_instance_key`, `state` (`DungeonRunState`), `waves_cleared`, `boss_defeated`, `join_locked`, `failure_reason`, `started_at`, `completed_at`, `updated_at`, kèm partial unique index `party_dungeon_sessions_party_id_active_unique` (`WHERE state = 'ACTIVE'`) chống tạo 2 session `ACTIVE` cho cùng một Party.
  - `party_dungeon_participants`: `id`, `session_id`, `character_id`, `dungeon_completion_id` (`@unique` FK → `dungeon_completions.id`), `db_instance_id` (`@unique`), `status`, `is_leader`, `joined_at`, `exited_at`, kèm `@@unique([sessionId, characterId])` chống nhân bản thành viên.

### 12.2. Kiến trúc Phục hồi & Atomic Failure Recovery

- **Startup Recovery (`apps/realtime/src/dungeon/PartyDungeonRecoveryService.ts` + `apps/realtime/src/index.ts`):**
  - Chạy trước `gameServer.listen(PORT)`: quét toàn bộ `party_dungeon_sessions` (`state = ACTIVE`) và các `dungeon_completions` mồ côi chứa `:`.
  - Xác minh toàn bộ session (dungeonId hợp lệ, ≥1 `JOINED` participant, Leader tồn tại, mỗi `JOINED` participant khớp đúng `dungeon_completions` `ACTIVE` & vẫn đạt điều kiện Q1+Q6, và không có dữ liệu hỏng như `bossDefeated = true` khi `wavesCleared < 3`).
  - **Failure Recovery nguyên tử (`failCorruptedSessionAtomic`):** bất kỳ session hỏng nào đều bị chuyển `state = FAILED` cùng toàn bộ `party_dungeon_participants` (`FAILED`) và toàn bộ `dungeon_completions` `ACTIVE` liên quan (`FAILED`) trong **1 PostgreSQL transaction duy nhất**, không cấp EXP/Gold/Item, ghi log rõ `sessionId` + `reason`, giải phóng hoàn toàn để người chơi vào Dungeon mới.
  - **Minimal Party Rehydration (`PartyManager.rehydratePartyForActiveDungeon`):** chỉ khôi phục đúng `partyId`, `leaderId` và danh sách thành viên hợp lệ của Party Dungeon `ACTIVE` từ PostgreSQL (không khôi phục invitation hết hạn, không thêm người ngoài, không mở lại quyền cho thành viên `EXITED`/bị kick).
- **`WorldRoom.onJoin` & Concurrency Safety (`apps/realtime/src/rooms/WorldRoom.ts`):**
  - Không còn bỏ qua active run chứa `:`; tra cứu & đối soát trực tiếp từ PostgreSQL qua `resolveParticipantReconnect()` có hàng đợi tuần tự hóa theo `simulationInstanceId` (chống race khi 2 thành viên reconnect cùng millisecond).
  - Bảo toàn phiên Dungeon khi `SESSION_REPLACED` (`DungeonSimulation.detachSessionForReconnect`): khi cùng một nhân vật mở kết nối mới thay thế socket cũ chưa kịp đóng, server tách session cũ mà **không** đánh `FAILED` bản ghi `ACTIVE` trong DB.
  - `persistDungeonBossDefeated()` lưu `bossDefeated = true, wavesCleared = 3` (khi `state = ACTIVE`) trước `persistDungeonCompleted()` trong FIFO queue; `persistDungeonCompleted()` & `persistDungeonExited()` dùng `SELECT ... FROM party_dungeon_sessions ... FOR UPDATE` để tránh race condition khi 2 thành viên hoàn tất/rời Dungeon cùng lúc; `persistDungeonCompleted()` cập nhật cả `CLEAR_DUNGEON` và `DEFEAT_BOSS` idempotent cho từng participant.

### 12.3. Phân loại Rõ Loại Kiểm thử Restart (Trung thực 100%)

| Loại kiểm thử | Phạm vi thực hiện | Bằng chứng |
| --- | --- | --- |
| **Registry Reset Simulation (`clearAllForTest`)** | Task 020-C-HF (`HF11`, `HF12`) kiểm thử `ServerDungeonStateRegistry` trong `apps/api`. | `docs/evidence/task020c/hf-hardening-results.json` |
| **Realtime Process Restart THẬT (`taskkill /F /T` / `SIGKILL` + spawn tiến trình mới)** | **Task 020-C-HF2 (`HF2-A`, `HF2-B`, `HF2-C`, `HF2-D`, `HF2-E2E`)** — kill thật `node apps/realtime/dist/index.js` bằng OS PID, spawn tiến trình mới với PID mới, kiểm chứng logs trước & sau restart. | `docs/evidence/task020c/hf2-recovery-results.json`, `hf2-realtime-logs.txt`, `hf2-postgres-records.json`, 2 Chrome GPU screenshots |
| **Database Restart** | *Không thực hiện restart service PostgreSQL trong task này* (PostgreSQL 17.12 chạy liên tục như nguồn sự thật bền vững). | — |

### 12.4. Kết quả Kiểm thử Real-Process Restart (`scripts/verify-task020c-hf2.mjs`) — **5/5 PASS**

Evidence: `docs/evidence/task020c/hf2-recovery-results.json`, `docs/evidence/task020c/hf2-postgres-records.json`, `docs/evidence/task020c/hf2-realtime-logs.txt`, `docs/evidence/task020c/hf2_01_clientA_leader_reconnected_party_dungeon.png`, `docs/evidence/task020c/hf2_02_clientB_member_reconnected_party_dungeon.png`.

| Mã test | Kịch bản | Kết quả | Bằng chứng thực thi thật |
| --- | --- | --- | --- |
| `HF2-A` | **Test A — Restart thật giữa Wave 2** | **PASS** | 2 thành viên mở/vào Party Dungeon, hoàn thành Wave 1 + hạ quái đầu Wave 2 → `SIGKILL` tiến trình thật (`PID 2376`) → khởi động tiến trình mới (`PID 18692`) → cả 2 reconnect khôi phục đúng `partyId`, `leaderId`, `simulationInstanceId`, `2/2` participants, `wavesCleared=1`, `currentWave=2`, `0` DB runs mới → tiếp tục chiến đấu hoàn tất Wave 2 live trên tiến trình mới! |
| `HF2-B` | **Test B — Restart thật sau Boss Defeat (trước completion)** | **PASS** | Hoàn tất 3 waves + hạ Boss → xác nhận PostgreSQL đã lưu `bossDefeated=true, wavesCleared=3, state=ACTIVE` cho cả session & 2 participant → `SIGKILL` tiến trình thật (`PID 8992`) trước khi commit completion → khởi động tiến trình mới (`PID 19080`) → khôi phục với `bossDefeated=true`, **Boss KHÔNG spawn lại**, tự hoàn tất `COMPLETED` trong PostgreSQL, **cập nhật Q6 `COMPLETED` cho CẢ HAI thành viên**, claim Dungeon & Q6 đúng 1 lần mỗi người (`200` → `409`). |
| `HF2-C` | **Test C — Invalid / Corrupted Party Sessions** | **PASS** | Kiểm chứng 6 trường hợp (0 `JOINED` participants, dữ liệu hỏng `bossDefeated=true & wavesCleared=1`, bản ghi `ACTIVE` mồ côi gắn session `FAILED`/`EXITED`, giả mạo `characterId` xuyên tài khoản, outsider): startup recovery chuyển `FAILED` nguyên tử, `0` dòng `ACTIVE` còn sót, `0` Gold/EXP/Item cấp nhầm, nhân vật được giải phóng vào được Dungeon mới ngay lập tức. |
| `HF2-D` | **Test D — Duplicate & Concurrency** | **PASS** | 2 thành viên reconnect đồng thời (`Promise.all`) sau restart thật → đúng `1` instance, `2` thành viên (không trùng); reconnect lặp lại → `0` duplicate; gọi REST API (`409 DUNGEON_ALREADY_ACTIVE`) & Realtime `PARTY_DUNGEON_START` (`ALREADY_IN_DUNGEON`) khi session cũ đang `ACTIVE` đều bị chặn, `DB runs delta = 0`. |
| `HF2-E2E` | **2-Client Chrome GPU Reconnect** | **PASS** | 2 tiến trình Chrome GPU độc lập (`Leader A` & `Member B`) reconnect vào đúng Party Dungeon đã khôi phục sau restart thật (`2/2 online`, `DUNGEON_ACTIVE`, `Party Chat (2)`, `0` console/page errors), chụp 2 ảnh bằng chứng (`hf2_01_*`, `hf2_02_*`). |

### 12.5. Regression Toàn phần, Build/Typecheck & Graphify sau Task 020-C-HF2 (**190/190 PASS**)

| Suite | Kết quả |
| --- | --- |
| Task 012 / 012-A & 013 (`verify-task012-013-regression.mjs`) | **6/6 PASS** |
| Task 014-A Security & Authority (`verify-task014a-security.mjs`) | **14/14 PASS** |
| Task 015-A WorldState & 20x Reconnect (`verify-task015a-worldstate.mjs`) | **9/9 PASS** |
| Task 016 Party & Social (`verify-task016-party.mjs`) | **25/25 PASS** (4-member Party Dungeon clear, double-claim 409, Chrome GPU `42 FPS`) |
| Task 017 World Expansion & Zone Transfer (`verify-task017-world.mjs`) | **23/23 PASS** (Chrome GPU `85 FPS`, `0` console errors) |
| Task 018 Persistent Guild (`verify-task018-guild.mjs`) | **35/35 PASS** (Chrome GPU `75 FPS`, `0` console errors) |
| Task 019-I-HF World Interaction Hardening (`verify-task019i-hf-unit.mjs`) | **15/15 PASS** |
| Task 020-B Shared Catalog & Quest Wiring (`verify-task020b-unit-db-realtime.mjs`) | **19/19 PASS** |
| Task 020-C Unit + DB + Realtime + Recovery (`verify-task020c-unit-db-realtime.mjs`) | **20/20 PASS** |
| Task 020-C Chrome GPU 2-Client Browser E2E (`verify-task020c-browser.mjs`) | **6/6 PASS** (`0` leak, `0` console/page errors) |
| Task 020-C-HF Concurrency, Party & Registry Recovery (`verify-task020c-hf.mjs`) | **13/13 PASS** |
| **Task 020-C-HF2 Persistent Party Dungeon Real-Process Recovery (`verify-task020c-hf2.mjs`)** | **5/5 PASS** |
| **`npm run typecheck` & `npm run build`** | **5/5 PASS** (`@infinite-realm/shared`, `database`, `api`, `realtime`, `web`; Vite `3,613` modules / `1.81s`) |
| **Graphify (`--update --code-only`)** | `5,587` nodes, `14,668` edges, **`0` import cycles**, **`0` `apps/web/src` → server boundary violations** |

---

## 13. TASK 020-C-HF3 — WorldRoom Affinity & Party Dungeon Reconnect Routing

Triển khai trên baseline `c6006d844a094a5ee5d35516a68b05255fb83fdb` để cưỡng chế **WorldRoom affinity** dựa trên PostgreSQL (`party_dungeon_sessions.room_instance_key`) khi người chơi reconnect vào Party Dungeon đang `ACTIVE` trên kiến trúc nhiều shard `WorldRoom`.

### 13.1. Root Cause & Thiết kế Kiến trúc

- **Lỗ hổng trước HF3:** `PartyDungeonRecoveryService.resolveParticipantReconnect()` nhận `roomInstanceKey` nhưng không đối chiếu với `rawSession.roomInstanceKey` lưu trong PostgreSQL trước khi gọi `restoreRecoveredPartyInstance()` trên `DungeonSimulation` của phòng hiện tại. Khi client reconnect nhầm vào Shard B (hoặc `floor_01_shared`) thay vì Shard A gốc, server vẫn bind nhân vật và có thể dựng bản sao `SimDungeonInstance` thứ 2 trong phòng sai.
- **Chiến lược Server-Authoritative Room Routing + Auto-Reroute (4 file source):**
  1. **`packages/shared/src/constants.ts`**: Bổ sung mã lỗi chuẩn `PARTY_DUNGEON_WRONG_ROOM_CODE = "PARTY_DUNGEON_WRONG_ROOM"` cùng `formatPartyDungeonRoomRedirectError(targetInstanceKey, simulationInstanceId)` và `parsePartyDungeonRoomRedirectError(message)`.
  2. **`apps/realtime/src/dungeon/PartyDungeonRecoveryService.ts`**:
     - Bổ sung `inspectParticipantRoomAffinity()` (tuần tự hóa theo `runSerialized(lockKey)`) dùng chung `validateParticipantAndRoomAffinityLocked()` với `resolveParticipantReconnect()`.
     - Bắt buộc đối chiếu `rawSession.roomInstanceKey === input.roomInstanceKey` trực tiếp từ PostgreSQL (không tin `instanceKey`/`partyId` từ client).
     - Khi lệch phòng: trả về `WRONG_WORLD_ROOM` kèm `targetRoomInstanceKey` đã xác thực từ PostgreSQL; **tuyệt đối không** gọi `restoreRecoveredPartyInstance()`, **không** sửa trạng thái `ACTIVE` trong DB, và **không** làm mất quyền truy cập của nhân vật.
     - Trong `resolveParticipantReconnect()` giữ defense-in-depth kiểm tra lại `roomInstanceKey` ngay cả khi được gọi trực tiếp.
  3. **`apps/realtime/src/rooms/WorldRoom.ts`**:
     - Chạy `inspectParticipantRoomAffinity()` ngay sau `authVerifier.verifyCharacterJoin()` và **TRƯỚC** mọi bước mutation: trước kiểm tra `INSTANCE_CAPACITY_FULL`, trước `sharedNodeCoordinator.bindCharacterSession()` (không evict socket hợp lệ trên Shard A), trước `simulation.addAuthenticatedPlayer()`, và trước `sharedMapInstanceManager.commitCharacterEntry()` (không ghi đè Overworld checkpoint).
     - Khi `WRONG_WORLD_ROOM`: ném `new ServerError(409, formatPartyDungeonRoomRedirectError(targetRoomInstanceKey, simulationInstanceId))`.
     - Khi `MATCHED`: cho phép bỏ qua giới hạn Overworld capacity đối với slot Party Dungeon hợp lệ mà nhân vật đang sở hữu trên đúng shard đích.
  4. **`apps/web/src/game/network/RealtimeClient.ts`**:
     - Trong `connect(token, characterId, options, redirectDepth = 0)`: tự động nhận diện `parsePartyDungeonRoomRedirectError(reason)` và tự reconnect sang `{ instanceKey: redirect.targetInstanceKey }` (giới hạn `redirectDepth < 1` chống vòng lặp), hoàn toàn trong suốt với người chơi (không bắt người chơi chọn shard thủ công).
     - Cập nhật `scheduleReconnect()` bảo toàn `{ instanceKey: this.activeInstanceKey, zoneKey: this.activeZoneKey }`.

### 13.2. Kết quả Kiểm thử Cross-Shard Real-Process Restart (`scripts/verify-task020c-hf3.mjs`) — **5/5 PASS**

- **Loại restart:** **REAL OS Process `SIGKILL` (`taskkill /F /T`) & Respawn** (`PID 14612 → 19168 → 2152 → 15008 → 4972`).
- **Shards kiểm chứng:** Shard A (`inst_f1_aethelgard_dungeon_gate_01`), Shard B (`inst_f1_aethelgard_dungeon_gate_02`), Shared Overworld (`floor_01_shared`).
- **Evidence:** `docs/evidence/task020c/hf3-cross-shard-results.json`, `docs/evidence/task020c/hf3-postgres-records.json`, `docs/evidence/task020c/hf3-realtime-logs.txt`, `docs/evidence/task020c/hf3_01_clientA_leader_shardA_reconnected.png`, `docs/evidence/task020c/hf3_02_clientB_member_auto_rerouted_shardA.png`.

| Mã test | Kịch bản | Kết quả | Bằng chứng thực thi thật |
| --- | --- | --- | --- |
| `HF3-A` | **Test A — Restart thật & reconnect đúng Shard A** | **PASS** | Tạo Party 2 thành viên trên Shard A (`inst_f1_aethelgard_dungeon_gate_01`), mở Party Dungeon `dng_pty_bdae416e0d2d5a9a5451`, xác nhận PG `roomInstanceKey = inst_f1_aethelgard_dungeon_gate_01` → kill thật `PID 14612` → spawn `PID 19168` → reconnect vào Shard A khôi phục đúng `dng_pty_bdae416e0d2d5a9a5451`, `2/2` participants, `0` DB runs mới. |
| `HF3-B` | **Test B — Reconnect sai Shard B / `floor_01_shared`** | **PASS** | Restart thật `PID 19168 → 2152`, giữ outsider sống trên Shard B → thử reconnect vào Shard B & `floor_01_shared` đều bị từ chối `409 PARTY_DUNGEON_WRONG_ROOM:inst_f1_aethelgard_dungeon_gate_01:...`, **`Shard B dungeons = 0`**, DB giữ nguyên `ACTIVE`, **socket hợp lệ trên Shard A không bị evict (`leftCode = null`)** khi Leader thử kết nối sai Shard B, và reconnect lại Shard A thành công. |
| `HF3-C` | **Test C — Concurrent Cross-Shard Reconnect** | **PASS** | Restart thật `PID 2152 → 15008`; 2 thành viên reconnect đồng thời (`A → Shard A`, `B → Shard B`, `A → Shard B`, `B → floor_01_shared`) + thử lặp lại trên Shard A → toàn hệ thống chỉ có đúng **`1` Dungeon Simulation Instance (`Shard A = 1, Shard B = 0`)**, `playersOnShardA = 2` (`0` trùng), `DB runs delta = 0`, `outsiderLeak = 0`, `SESSION_REPLACED` (`leftCode = 4001`) sạch sẽ. |
| `HF3-UNIT` | **Recovery Service Defense-in-Depth Guard** | **PASS** | Gọi trực tiếp `PartyDungeonRecoveryService.resolveParticipantReconnect()` với `roomInstanceKey` lệch trả `code = WRONG_WORLD_ROOM`, `targetRoom = inst_f1_aethelgard_dungeon_gate_01`, `restoreCalls = 0`, DB giữ nguyên `ACTIVE`. |
| `HF3-E2E` | **2-Client Chrome GPU Auto-Reroute** | **PASS** | Restart thật `PID 15008 → 4972`; 2 tiến trình Chrome GPU khởi động từ `floor_01_shared` mặc định → `RealtimeClient` **tự động điều hướng CẢ HAI về đúng Shard A (`inst_f1_aethelgard_dungeon_gate_01`)**, xác nhận `2/2 online`, `Shard A dungeons = 1`, **`Shard B dungeons = 0`**, `0` console/page errors, lưu 2 ảnh bằng chứng (`hf3_01_*`, `hf3_02_*`). |

### 13.3. Regression Toàn phần, Build/Typecheck & Graphify sau Task 020-C-HF3 (**195/195 PASS**)

| Suite | Kết quả |
| --- | --- |
| Task 012 / 012-A & 013 (`verify-task012-013-regression.mjs`) | **6/6 PASS** |
| Task 014-A Security & Authority (`verify-task014a-security.mjs`) | **14/14 PASS** |
| Task 015-A WorldState & 20x Reconnect (`verify-task015a-worldstate.mjs`) | **9/9 PASS** (`20/20` reconnect `0` mesh/material leak, `0` console/page errors) |
| Task 016 Party & Social (`verify-task016-party.mjs`) | **25/25 PASS** (4-member Party Dungeon clear, double-claim `409`, Chrome GPU `0` console/page errors) |
| Task 017 World Expansion & Zone Transfer (`verify-task017-world.mjs`) | **23/23 PASS** (Chrome GPU `31 FPS`, `20/20` transfers `0` leak, `0` console errors) |
| Task 018 Persistent Guild (`verify-task018-guild.mjs`) | **35/35 PASS** (Cross-room chat, concurrent races, Chrome GPU `0` console errors) |
| Task 019-I-HF World Interaction Hardening (`verify-task019i-hf-unit.mjs`) | **15/15 PASS** |
| Task 020-B Shared Catalog & Quest Wiring (`verify-task020b-unit-db-realtime.mjs`) | **19/19 PASS** |
| Task 020-C Unit + DB + Realtime + Recovery (`verify-task020c-unit-db-realtime.mjs`) | **20/20 PASS** |
| Task 020-C Chrome GPU 2-Client Browser E2E (`verify-task020c-browser.mjs`) | **6/6 PASS** (Intel UHD Graphics, `0` private leak, `0` console/page errors) |
| Task 020-C-HF Concurrency, Party & Registry Recovery (`verify-task020c-hf.mjs`) | **13/13 PASS** |
| Task 020-C-HF2 Persistent Party Dungeon Real-Process Recovery (`verify-task020c-hf2.mjs`) | **5/5 PASS** (`floor_01_shared`, post-Boss recovery, corrupted sessions, 2 Chrome GPU) |
| **Task 020-C-HF3 Cross-Shard WorldRoom Affinity & Auto-Reroute (`verify-task020c-hf3.mjs`)** | **5/5 PASS** (`Shard A`/`Shard B`/`floor_01_shared`, 4 real OS restarts, 2 Chrome GPU auto-reroute) |
| **`npm run typecheck` & `npm run build`** | **5/5 PASS** (`@infinite-realm/shared`, `database`, `api`, `realtime`, `web`; Vite `3,613` modules / `4.16s`) |
| **Graphify (`--update --code-only`)** | `5,619` nodes, `14,723` edges, **`0` runtime import cycles** (`1` type-only `import type` có sẵn từ 020-C giữa `types.ts` ↔ `gameplayStateMachine.ts`, `0` cycle trong các file HF3), **`0` `apps/web/src` → server boundary violations** |

### 13.4. Giới hạn Còn tồn tại (Known Limitations — Trung thực)

1. **Single-node Colyseus Realtime (chưa có Redis / Multi-Host Cluster):** Room affinity định tuyến chính xác giữa mọi `WorldRoom` shard nằm trong cùng tiến trình Realtime; định tuyến đa máy chủ vật lý (multi-host / Redis presence) nằm ngoài phạm vi Task 020-C-HF3.
2. **PartyManager ngoài Party Dungeon vẫn trong RAM:** Chỉ ngữ cảnh Party gắn với Party Dungeon `ACTIVE` được rehydrate từ PostgreSQL (`party_dungeon_sessions`), chưa nâng cấp thành Persistent Party toàn diện cho Overworld.
3. **Giới hạn 1 bước redirect (`redirectDepth < 1`):** `RealtimeClient` chỉ tự động chuyển hướng tối đa 1 hop mỗi lần `connect()` để ngăn vòng lặp vô hạn nếu dữ liệu phòng gặp lỗi bất thường; khi vượt quá sẽ rơi về cơ chế backoff/báo lỗi chuẩn.
4. **PostgreSQL Service Restart:** Các bài kiểm thử tập trung vào kill/respawn tiến trình thật của `apps/realtime` (4 lần `SIGKILL` thật), chưa thực hiện tắt/bật lại Windows service PostgreSQL 17.12.
