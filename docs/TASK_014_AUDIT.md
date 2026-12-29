# TASK 014 — PRE-IMPLEMENTATION AUDIT
## PLAYER PERSISTENCE & DATABASE FOUNDATION

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày kiểm tra:** 2026-12-29
- **Môi trường:** Windows 11 Home Single Language (64-bit) · Node.js `v24.22.1` · npm `11.19.1` · Git `2.56.0`
- **Nguyên tắc kiểm tra:** Chỉ đọc & kiểm tra thực tế; **không xóa** dữ liệu PostgreSQL cũ, **không bật WSL2**, **không cài Docker**, **không giả lập database**.

---

## 1. Kết luận nhanh về Trạng thái PostgreSQL (BLOCKER TRƯỚC KHI TRIỂN KHAI DB)

> **TRẠNG THÁI POSTGRESQL THỰC TẾ: CHƯA HOẠT ĐỘNG (NOT RUNNING / BROKEN INSTALLATION)**

Theo yêu cầu tại Mục 2 của Task 014 (*"Nếu PostgreSQL chưa hoạt động, báo cáo nguyên nhân và phương án cài đặt miễn phí trước khi triển khai các chức năng phụ thuộc database thật"*), đội ngũ kỹ thuật **dừng lại sau bước Audit** để báo cáo nguyên nhân chính xác và 3 phương án cài đặt PostgreSQL miễn phí trước khi chạy Prisma migration & triển khai các chức năng phụ thuộc database thật.

### Chi tiết kiểm tra PostgreSQL trên Windows
| Hạng mục kiểm tra | Kết quả thực tế |
| --- | --- |
| Windows Service (`Get-Service *postgres*`) | **Không có service nào** được đăng ký |
| Thư mục `C:\Program Files\PostgreSQL\19` | Tồn tại nhưng **chỉ còn thư mục `data/`** (`PG_VERSION = 19`, cập nhật lần cuối `2026-12-20 16:44:30`) |
| Thư mục `bin/` & nhị phân (`postgres.exe`, `psql.exe`, `pg_ctl.exe`) | **Mất hoàn toàn** — không tìm thấy trong `C:\Program Files\PostgreSQL\19` và không có trong `PATH` |
| Cổng TCP `5432` (`netstat -ano`) | **KHÔNG lắng nghe** (port đóng) |
| Quyền tiến trình hiện tại (`Administrator`) | `False` (non-elevated; không tự cài được Windows Service vào `C:\Program Files` nếu không có UAC) |
| Bộ cài có sẵn trên máy (`C:\Users\Admin\`) | Đã tải sẵn 4 bộ cài EDB Windows: `postgresql_15.exe` (`407 MB`), `postgresql_16.exe` (`409 MB`), `postgresql_17.exe` (`417 MB`), `postgresql_18.exe` (`419 MB`) |
| Trình quản lý gói (`winget`) | Có sẵn tại `C:\Users\Admin\AppData\Local\Microsoft\WindowsApps\winget.exe` |
| File `.env` gốc (`C:\Projects\INFINITE-REALM-ONLINE\.env`) | **Chưa tồn tại** (mới có `.env.example`) |
| Docker / WSL2 | Không cài Docker; không bật WSL2 (tuân thủ đúng quy định không tự ý bật/cài) |

### Nguyên nhân gốc rễ
Bản cài đặt PostgreSQL 19 trước đây tại `C:\Program Files\PostgreSQL\19` bị lỗi/gỡ dở: toàn bộ thư mục nhị phân `bin/` và Windows Service đã bị mất, chỉ để lại thư mục dữ liệu `C:\Program Files\PostgreSQL\19\data` (được giữ nguyên 100%, không đụng chạm). Vì vậy hiện tại không có tiến trình PostgreSQL nào chạy trên cổng `5432` để Prisma kết nối và chạy migration thật.

---

## 2. Phương án Cài đặt PostgreSQL Miễn Phí (0 đồng · Không Docker · Không WSL2)

Tất cả các phương án dưới đây **giữ nguyên 100% thư mục cũ `C:\Program Files\PostgreSQL\19\data`**:

### Phương án A — Cài Native PostgreSQL 17 (hoặc 18) từ bộ cài đã có sẵn (Khuyến nghị)
- **Chi phí:** 0 đồng (100% miễn phí, mã nguồn mở).
- **Cách thực hiện (Project Owner chạy 1 lần với quyền Administrator/UAC):**
  1. Chạy file đã có sẵn trên máy: `C:\Users\Admin\postgresql_17.exe` (hoặc `C:\Users\Admin\postgresql_18.exe`).
  2. Chọn thư mục cài đặt mới: `C:\Program Files\PostgreSQL\17` (tuyệt đối **không chọn** `...\19`).
  3. Chọn Port: `5432`, đặt mật khẩu superuser `postgres` (ví dụ mật khẩu local do bạn chọn), để cài Windows Service mặc định.
  4. Không cần cài Stack Builder ở bước cuối.
- **Ưu điểm:** Ổn định nhất trên Windows 11, tự khởi động cùng máy, không cần tải thêm 400 MB, Prisma kết nối trực tiếp qua `localhost:5432`.

### Phương án B — PostgreSQL 17 Portable Official Binaries (ZIP chính thức EDB — Không cần quyền Admin/UAC)
- **Chi phí:** 0 đồng.
- **Cách thực hiện (Development Team có thể thực thi tự động nếu được duyệt):**
  1. Tải gói nhị phân chính thức PostgreSQL 17 Windows x64 ZIP từ EnterpriseDB (`enterprisedb.com`).
  2. Giải nén vào thư mục độc lập `C:\Tools\pgsql-17` (không đụng `C:\Program Files\PostgreSQL\19`).
  3. Khởi tạo cluster mới bằng `initdb.exe` tại `C:\Tools\pgsql-17\data`, bật máy chủ bằng `pg_ctl.exe start` trên cổng `5432`, tạo database `infinite_realm`.
- **Ưu điểm:** Không cần quyền Administrator/UAC, là PostgreSQL thật 100% chạy local trên `localhost:5432`, chạy thật toàn bộ Prisma migrations & database tests.
- **Nhược điểm:** Cần chạy lệnh khởi động `pg_ctl start` khi khởi động lại máy (có thể cung cấp script `scripts/pg-local.ps1`).

### Phương án C — Cloud PostgreSQL Miễn Phí (Neon / Supabase Free Tier)
- **Chi phí:** 0 đồng (Free Tier).
- **Cách thực hiện:** Project Owner tạo 1 PostgreSQL database miễn phí trên Neon (`neon.tech`) hoặc Supabase (`supabase.com`), dán `DATABASE_URL` vào file `.env` cục bộ (đã nằm trong `.gitignore`).
- **Ưu điểm:** Không cần cài đặt gì trên Windows; tương thích 100% Prisma.
- **Nhược điểm:** Phụ thuộc kết nối Internet và độ trễ mạng cao hơn localhost.

---

## 3. Audit Cấu trúc Monorepo & Thành phần Hiện có

### A. Cấu trúc Workspaces (`package.json`)
- Root workspaces: `apps/*`, `packages/*`.
- Workspaces hiện có (4):
  1. `packages/shared` (`@infinite-realm/shared`): `constants.ts`, `types.ts` — chứa `DEFAULT_PORTS`, `API_ROUTES`, `HealthResponse`, `InfoResponse`, `PlayerStateDTO`, `RealtimeStatusResponse`, `ApiErrorResponse`.
  2. `apps/api` (`@infinite-realm/api`): Express `5.3.0`, TypeScript `7.1.2`, `cors`, `dotenv`, `tsx` — đang chạy trên cổng `3001` với `GET /api/health`, `GET /api/info`, `GET /`, xử lý 404/400/500. **Chưa có Prisma, auth, bcrypt/argon2, zod, rate-limiter hay repository layer.**
  3. `apps/realtime` (`@infinite-realm/realtime`): Colyseus `0.18.12`, `@colyseus/ws-transport`, Express `5.3.0` — đang chạy trên cổng `2567`, Room `world`, `GET /health`.
  4. `apps/web` (`@infinite-realm/web`): React `19.3.1`, Vite `8.4.6`, Babylon.js `9.40.0`, Zustand `5.1.1` — đang chạy trên cổng `5173`. Toàn bộ dữ liệu gameplay Task 004–013 đang lưu hoàn toàn trong RAM trình duyệt.
- Thư mục `infrastructure/database/` hiện chỉ có `.gitkeep`.
- **Đề xuất package database cho Monorepo:** Tạo workspace `packages/database` (`@infinite-realm/database`) chứa `prisma/schema.prisma`, `prisma/migrations/`, Prisma Client export & database helpers — đúng chuẩn `packages/*` đã khai báo sẵn trong root `package.json` (tự động tích hợp mà không phá vỡ cấu trúc hiện có).

### B. Audit Toàn bộ Dữ liệu & ID Hiện có trong Game (`apps/web/src/game/`)

Để bảo đảm 100% tương thích khi chuyển từ RAM sang PostgreSQL + Prisma, dưới đây là toàn bộ định danh và cấu trúc dữ liệu thực tế đang hoạt động ở Task 004–013:

#### 1. Character Stats & Progression (`ProgressionConfig.ts`, `SkillConfig.ts`)
- **Khởi tạo mặc định:** `level = 1`, `maxLevel = 100`, `exp = 0`, `attributePoints = 0`, `gold = 0`, `STR = 10`, `VIT = 10`, `AGI = 10`, `DEX = 10`, `maxAttributeValue = 200`.
- **Công thức server-authoritative (tính lại từ Base Stats + Equipment Bonus, không lưu trùng Final Stats nếu tính được):**
  - `expRequired = 100 * level`
  - `+5 attributePoints` mỗi lần lên cấp
  - `baseAttack = 15 + totalSTR * 1 + equip.attackBonus`
  - `maxHp = totalVIT * 10 + equip.hpBonus` (Level 1 mặc định: `100`)
  - `maxMp = 100` (hồi `5 MP/s`)
  - `attackCooldown = max(0.25, 0.60 - totalAGI * 0.005)`
  - `critChance = min(0.50, totalDEX * 0.005 + equip.critBonus)` (`critMultiplier = 2.0`)
  - `defense = equip.defenseBonus`
- **4 Kỹ năng mở khóa theo Level (`SkillId`):**
  - `skill_crescent_slash` (Lv.1)
  - `skill_arcane_bolt` (Lv.2)
  - `skill_whirlwind` (Lv.3)
  - `skill_battle_focus` (Lv.5)

#### 2. Inventory & Item Database (`ItemConfig.ts` + `EquipmentConfig.ts`)
- **Dung lượng túi:** `30` slots (`slotIndex: 0..29`), `Gold >= 0`.
- **7 Vật phẩm Consumable / Material (`ITEM_CONFIGS`):**
  - `item_minor_health_potion` (CONSUMABLE, COMMON, maxStack 20, heal 50 HP)
  - `item_minor_mana_potion` (CONSUMABLE, COMMON, maxStack 20, heal 40 MP)
  - `item_wolf_fang` (MATERIAL, COMMON, maxStack 99)
  - `item_wolf_pelt` (MATERIAL, UNCOMMON, maxStack 99)
  - `item_ancient_guardian_core` (MATERIAL, RARE, maxStack 20)
  - `item_ancient_fragment` (MATERIAL, UNCOMMON, maxStack 99)
  - `item_guardian_armor_fragment` (MATERIAL, RARE, maxStack 20)
- **6 Trang bị mẫu (`EQUIPMENT_CONFIGS`) & 6 Slot (`EquipmentSlotType`):**
  - `WEAPON`: `equip_apprentice_sword` (Lv.1, STR +3, ATK +5)
  - `HELMET`: `equip_novice_helmet` (Lv.1, VIT +2, HP +10)
  - `CHEST`: `equip_novice_armor` (Lv.1, VIT +3, DEF +5)
  - `GLOVES`: `equip_leather_gloves` (Lv.1, AGI +2)
  - `BOOTS`: `equip_traveler_boots` (Lv.1, AGI +2, DEX +1)
  - `ACCESSORY`: `equip_wolf_fang_necklace` (Lv.2, STR +2, DEX +2)

#### 3. Quest System (`QuestConfig.ts`)
- **4 Nhiệm vụ Floor 1 (NPC giao/trả: `npc_aethelgard_guide_001` — Aeliana):**
  1. `quest_welcome_aethelgard` — Objective: `obj_talk_aeliana` (`TALK_TO_NPC`, 1) — Thưởng: `50 EXP`, `20 Gold`
  2. `quest_first_hunt` — Objective: `obj_kill_forest_wolf` (`KILL_ENEMY`, `forest_wolf`, 3) — Thưởng: `100 EXP`, `40 Gold`
  3. `quest_wolf_hunter` — Objective: `obj_collect_wolf_fang` (`COLLECT_ITEM`, `item_wolf_fang`, 3) — Thưởng: `150 EXP`, `60 Gold`
  4. `quest_new_beginning` — Prerequisites: Q1+Q2+Q3; Objectives: `obj_done_q1`, `obj_done_q2`, `obj_done_q3`, `obj_report_aeliana` — Thưởng: `200 EXP`, `100 Gold`, `equip_wolf_fang_necklace ×1`
- **Trạng thái Quest:** `LOCKED | AVAILABLE | ACTIVE | COMPLETED | CLAIMED`

#### 4. Dungeon System (`DungeonConfig.ts`, `BossConfig.ts`)
- **Dungeon ID:** `dungeon_aethelgard_ancient_ruins` (`AETHELGARD ANCIENT RUINS`, Floor 1, map `dungeon_aethelgard_ruins`)
- **Boss ID:** `boss_ancient_ruin_guardian` (`ANCIENT RUIN GUARDIAN`, Lv.5, `600 HP`)
- **Phần thưởng hoàn thành:** `350 EXP`, `150 Gold`, `item_ancient_guardian_core ×1`, `item_ancient_fragment ×3`, `item_guardian_armor_fragment ×1`

#### 5. Frontend Store & GameEngine (`useGameStore.ts`, `GameEngine.ts`)
- Hiện tại `App.tsx` mở thẳng `GameCanvas` + `GameHUD` mà chưa có luồng `Login / Register → Character Selection / Creation → Loading Screen → Game World`.
- `useGameStore.ts` đang là store trung tâm duy nhất — Task 014 sẽ mở rộng trực tiếp `useGameStore` (không tạo store trùng lặp) với trạng thái auth/session, danh sách nhân vật, nhân vật đang chọn và trạng thái tải dữ liệu (`hydrated`), đồng thời **chặn render Game World cho tới khi toàn bộ dữ liệu nhân vật được tải từ backend**.
- Các manager trong `GameEngine.ts` (`ProgressionManager`, `PlayerHealth`, `SkillManager`, `InventoryManager`, `EquipmentManager`, `QuestManager`, `DungeonManager`) sẽ được bổ sung phương thức `hydrateFromServer(snapshot)` an toàn mà không phá vỡ bất kỳ API hay gameplay nào của Task 004–013.

---

## 4. Đề xuất Bước tiếp theo (Chờ Xác nhận Phương án PostgreSQL)

Vui lòng Project Owner / Game Director chọn **1 trong 3 phương án cài đặt PostgreSQL miễn phí** ở Mục 2:
1. **Phương án A (Khuyến nghị):** Bạn chạy `C:\Users\Admin\postgresql_17.exe` cài vào `C:\Program Files\PostgreSQL\17` (cổng `5432`) và cho biết đã hoàn tất + mật khẩu local để đội ngũ cấu hình `.env` cục bộ.
2. **Phương án B (Tự động không cần UAC):** Cho phép đội ngũ tải bản ZIP nhị phân chính thức PostgreSQL 17 Windows x64 vào `C:\Tools\pgsql-17` và khởi chạy PostgreSQL thật trên `localhost:5432` ngay lập tức.
3. **Phương án C (Cloud Free Tier):** Cung cấp `DATABASE_URL` từ Neon/Supabase Free Tier để ghi vào `.env` cục bộ (không commit Git).

Ngay khi PostgreSQL thật sẵn sàng, đội ngũ sẽ triển khai toàn bộ phần còn lại của Task 014 (Prisma schema + migration thật, Auth + Character + Save/Load APIs, Frontend Login/Register/Character Selection, 31 bài test gồm database tests thực tế, `TASK_014_DESIGN.md`, `SECURITY_NOTES.md`, `TASK_014_REPORT.md` và push GitHub).

---

## 5. Cập nhật Sau khi Xác nhận Phương án A (Đã xử lý Blocker)

- **Quyết định Project Owner:** Chọn **Phương án A** (cài Native PostgreSQL 17 từ bộ cài có sẵn `C:\Users\Admin\postgresql_17.exe`).
- **Kết quả cài đặt thực tế:**
  - Thư mục cài mới: `C:\Program Files\PostgreSQL\17` (thư mục cũ `C:\Program Files\PostgreSQL\19\data` được **giữ nguyên 100%**).
  - Windows Service: `postgresql-x64-17` — trạng thái **`Running` (`Automatic`)**.
  - Cổng TCP `5432`: **`LISTENING`** (`0.0.0.0:5432`, `[::]:5432`).
  - Phiên bản xác minh qua `SELECT version()`: **`PostgreSQL 17.12 on x86_64-windows, compiled by msvc-19.44.35230, 64-bit`**.
  - Database tạo mới: `infinite_realm`.
  - File `.env` cục bộ đã được tạo (chứa `DATABASE_URL` & `JWT_SECRET` ngẫu nhiên 96 ký tự hex) và đã xác minh nằm trong `.gitignore` (`git check-ignore -v .env` khớp dòng 19).
  - Prisma Migration `20261229114232_init_player_persistence` đã chạy thật và tạo đầy đủ **13 bảng game + `_prisma_migrations`**.

