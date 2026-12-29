# TASK 014-A — SECURITY & GAMEPLAY AUTHORITY HARDENING REPORT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Base Commit:** `acedd97ef6db776d5be095dde4d7a71cd7572615`
- **Ngày hoàn thành:** 2026-12-29
- **Database thực tế:** **PostgreSQL 17.12** (`postgresql-x64-17 Running`, `localhost:5432`, giữ nguyên toàn bộ migration Task 014)
- **Báo cáo kiểm toán chi tiết:** [`docs/TASK_014A_SECURITY_AUDIT.md`](TASK_014A_SECURITY_AUDIT.md) | [`docs/SECURITY_NOTES.md`](SECURITY_NOTES.md)

---

## 1. Tóm tắt Các Thay đổi Chính

### A. Tầng Authority Mới (`apps/api/src/authority/`)
- `EndpointClassification.ts` — Bảng phân loại toàn bộ endpoint backend thành **`READ`**, **`PLAYER_ACTION`**, **`SERVER_EVENT`** và danh sách 5 đường dẫn `SERVER_EVENT` bị khóa cứng trên HTTP.
- `TrustedServerContext.ts` — Ngữ cảnh máy chủ tin cậy gắn **private `unique symbol` brand** không thể giả mạo từ HTTP/JSON (không dùng secret tĩnh ở frontend).
- `IAuthoritativeGameplaySink.ts` — Interface chuẩn hóa sẵn sàng tích hợp trực tiếp với **Colyseus (`apps/realtime`)** ở các task multiplayer sau (`recordVerifiedEnemyKill`, `grantVerifiedLoot`, `recordVerifiedNpcInteraction`, `recordVerifiedDungeonWaveClear`, `completeVerifiedDungeonRun`).
- `ServerGameplayAuthorityService.ts` — Thực thi mọi sự kiện `SERVER_EVENT` trong `prisma.$transaction(...)` kèm khóa hàng `FOR UPDATE`, tự tra cứu EXP/Loot Table/Quest Objectives/Dungeon Waves từ `gameCatalog.ts`, chống replay kill/loot event và xác minh số lượng quái từng wave trước khi hoàn thành Dungeon.

### B. Siết Bảo mật Routes, Services & Repositories (`apps/api/src/`)
- `routes/characters.routes.ts` — Khóa cứng cả 5 đường dẫn `POST /inventory/add`, `/progression/enemy-kill`, `/quests/:questId/progress`, `/dungeon/wave-clear`, `/dungeon/complete` bằng `403 SERVER_AUTHORITY_REQUIRED`; chỉ giữ lại các endpoint `READ` và `PLAYER_ACTION` hợp lệ.
- `services/PlayerSaveService.ts` — Xóa hoàn toàn 5 phương thức nguy hiểm khỏi dịch vụ client; bổ sung `lockCharacterRow(characterId, tx)` (`SELECT ... FOR UPDATE`) cho mọi mutation transaction; chặn tự tăng `currentHp` qua `PATCH /api/characters/:id`.
- `repositories/CharacterRepository.ts` — Thêm `lockCharacterRow` (`FOR UPDATE`) và `findFullByIdInternal`.
- `repositories/InventoryRepository.ts` — Pre-validate tổng sức chứa túi đồ trước khi ghi DB để `INVENTORY_FULL` luôn sạch 100% không tác dụng phụ.
- `repositories/QuestRepository.ts` — Thay `incrementObjective(delta)` bằng `applyVerifiedGameplayEvent(...)` chỉ nhận sự kiện gameplay đã xác minh (`KILL_ENEMY`, `COLLECT_ITEM` từ loot thật, `TALK_TO_NPC`); giữ nguyên `claimRewardAtomic` chống nhận thưởng trùng.
- `repositories/DungeonRepository.ts` — Bổ sung `ServerDungeonStateRegistry` khởi tạo và theo dõi quái từng wave (Wave 1: 3, Wave 2: 4, Wave 3: 3, Boss: 1) trên server.
- `config/gameCatalog.ts` — Bổ sung `SERVER_ENEMY_LOOT_TABLE`, `rollServerLootForEnemy`, `SERVER_NPC_CATALOG`, chi tiết `waves` + `bossPreset` cho Dungeon và `type/targetId` cho 4 Quest Floor 1.

### C. Làm sạch Frontend (`apps/web/src/`)
- `services/playerApi.ts` — Xóa `addInventoryItem` và `recordEnemyKill`.
- `game/engine/GameEngine.ts` — Xóa lời gọi `playerApi.recordEnemyKill(...)` từ client; không nhúng bất kỳ secret tĩnh hay header giả lập server nào trong frontend.

### D. Script Kiểm thử Tự động trong Repo (`scripts/`)
- `scripts/verify-task014a-security.mjs` — Bộ test 14 hạng mục chạy trực tiếp trên PostgreSQL 17.12 thật + Express HTTP + Colyseus.

---

## 2. Kết quả Kiểm thử Thực tế (`node scripts/verify-task014a-security.mjs`)

**Tổng kết: `14/14 PASSED (0 FAILED)`**

| # | Phân loại | Kịch bản Kiểm thử | Kết quả | Bằng chứng Thực tế |
| :---: | :---: | --- | :---: | --- |
| 01 | **DB + Auth** | Kết nối PostgreSQL 17.12, đăng ký User A/B, tạo Character A | **PASS** | `PG 17.12 live`, không ảnh hưởng migration Task 014 |
| 02 | **Security / Inventory** | Gọi trực tiếp `POST /inventory/add` qua HTTP (cả test server & live `:3001`) | **PASS** | `403 SERVER_AUTHORITY_REQUIRED`, túi đồ trong PG giữ nguyên `8` slot (0 item giả) |
| 03 | **Security / EXP** | Spam 10 request `POST /progression/enemy-kill` liên tục qua HTTP | **PASS** | `10/10` trả `403 SERVER_AUTHORITY_REQUIRED`, PG giữ nguyên `Lv.1, EXP=0, Kills=0` |
| 04 | **Security / Quest** | Gửi Quest Progress giả (`delta: 3`) & thử claim sớm | **PASS** | `progress` → `403`, `claim` → `409`, PG giữ nguyên `ACTIVE, count=0, gold=0` |
| 05 | **Security / Dungeon** | Gửi `wave-clear` giả (1..3), `complete` giả & thử `claim` khi chưa chiến đấu | **PASS** | `wave-clear(1..3)` → `403`, `complete` → `403`, `claim` → `409`, PG `waves=0, boss=false` |
| 06 | **Security / PATCH** | Tiêm `gold/level/exp` & thử tự hồi HP miễn phí qua `PATCH` vs dùng Health Potion hợp lệ | **PASS** | Tiêm chỉ số → `400`; tự hồi HP `60->100` bị chặn (giữ `60`); dùng Potion hồi `60->100` (`qty 3->2`) |
| 07 | **Security / Authority** | Giả mạo `TrustedServerContext` bằng plain JSON + quét tĩnh toàn bộ `apps/web/src` | **PASS** | `403 UNTRUSTED_SERVER_CONTEXT`; `0` secret tĩnh & `0` lời gọi bị cấm trong `apps/web/src` |
| 08 | **Server Authority** | Luồng `TrustedServerContext`: NPC talk, 3 Wolf kills (EXP + Server Loot -> Q1/Q2/Q3), từ chối wave/complete trước khi diệt quái, hoàn tất 3 wave + Boss thật | **PASS** | Chặn `WAVE_NOT_VERIFIED_CLEARED` & `BOSS_NOT_VERIFIED_DEFEATED` (`409`); sau khi diệt đủ quái 3 wave + Boss → `COMPLETED` |
| 09 | **Concurrency / Quest** | Gửi **10 request HTTP đồng thời** (`Promise.all`) nhận thưởng Quest 1 | **PASS** | **Đúng `1/10` thành công (`200`), `9/10` bị chặn (`409`)**, Gold tăng đúng `+20` 1 lần |
| 10 | **Concurrency / Dungeon** | Gửi **10 request HTTP đồng thời** (`Promise.all`) nhận thưởng Dungeon | **PASS** | **Đúng `1/10` thành công (`200`), `9/10` bị chặn (`409`)**, Gold tăng đúng `+150` 1 lần |
| 11 | **Concurrency / Attributes** | Gửi **19 request HTTP đồng thời** cộng STR khi chỉ có `15` điểm thuộc tính | **PASS** | **Đúng `15/19` thành công, `4/4` vượt mức bị chặn (`409`)**, PG `attributePoints=0, STR+15` |
| 12 | **Regression** | Equip/Unequip, Drop item, Cross-account `403`, Logout thu hồi token (`401`), Live API `:3001` & Colyseus `:2567` | **PASS** | Toàn bộ chức năng hợp lệ & dịch vụ nền hoạt động bình thường |
| 13 | **Concurrency / Inventory** | Gửi **5 request HTTP đồng thời** dùng Health Potion khi ô chỉ còn `qty=2` | **PASS** | **Đúng `2/5` thành công**, `qty=0`, không âm, không nhân bản hồi máu |
| 14 | **Transaction / Rollback** | Nhận thưởng Dungeon khi túi đồ đầy `30/30` | **PASS** | `409 INVENTORY_FULL`, kiểm chứng trực tiếp PG: rollback sạch `rewardClaimed=false, gold=0` |

---

## 3. Kết quả Build & Typecheck Toàn Monorepo

- `npm run typecheck` — **PASS 5/5 workspaces** (`@infinite-realm/shared`, `@infinite-realm/database`, `@infinite-realm/api`, `@infinite-realm/realtime`, `@infinite-realm/web` — `0` lỗi TypeScript).
- `npm run build` — **PASS 5/5 workspaces** (Prisma Client generated sạch, `apps/api`, `apps/realtime`, `apps/web` build `3333` modules thành công trong `1.46s`).

---

## 4. Ghi nhận Trung thực về Phạm vi

- PostgreSQL `17.12` và migration `20261229114232_init_player_persistence` được bảo toàn nguyên vẹn 100%.
- Toàn bộ lỗ hổng cho phép client tự tạo item, tự cộng EXP, tự tăng Quest progress, tự clear wave/complete Dungeon và race condition nhận thưởng đồng thời đã được vá triệt để.
- Vì **server-authoritative combat (Colyseus)** chưa triển khai trong phạm vi Task 014-A, dự án **không tuyên bố Dungeon hay Combat đã chống gian lận hoàn chỉnh end-to-end**; giao diện `IAuthoritativeGameplaySink` đã sẵn sàng để tích hợp trực tiếp ở Task Multiplayer tiếp theo.

**Trạng thái Task 014-A:** Hoàn tất và **dừng lại chờ Game Director nghiệm thu**.
