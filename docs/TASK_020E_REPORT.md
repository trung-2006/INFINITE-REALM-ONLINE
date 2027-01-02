# TASK 020-E — FULL VERTICAL SLICE & FLOOR 1 GAMEPLAY INTEGRATION REPORT

- **Dự án:** INFINITE REALM ONLINE
- **Baseline:** `015c75f5207e188816447990d97a0475c00dca51`
- **Trạng thái:** **Chờ nghiệm thu** (chờ Game Director review)

## 1. Mục tiêu & Phạm vi

Kiểm chứng toàn bộ hành trình chơi MMORPG xuyên suốt tại **Floor 1 — Aethelgard** thông qua UI, bàn phím/chuột, API Express, Colyseus 20 Hz Realtime, PostgreSQL 17 và Chrome GPU thật (không gọi trực tiếp Zustand/GameEngine/Realtime handler để giả lập gameplay):

`Đăng ký / Tạo nhân vật -> Spawn Sanctuary Plaza -> Khám phá thành phố & Bia Khởi Nguyên -> Aeliana (Q1..Q5) -> Trang bị (B/V) -> Emerald Outskirts & Lumina Forest (Combat, Skill, Loot, Gather, Potions, OOC Regen, Level Up & Attribute C) -> Mở khóa & Chinh phục Ancient Ruins Dungeon (3 Waves + 3-Phase Boss) -> Nhận thưởng Dungeon & Q6 -> Multiplayer 2-Client & Benchmark 60s`.

## 2. Kết quả Full Vertical Slice E2E (`scripts/verify-task020e-vertical-slice.mjs`)

- **Tổng kết:** **7/7 PASS** (`docs/evidence/task020e/vertical_slice_results.json`)

| Step | Kịch bản kiểm thử | Kết quả | Thời gian |
|---|---|---|---|
| `VS-01` | Đăng ký, tạo nhân vật qua Auth/Character UI & Spawn tại Sanctuary Plaza `(0,0,-7)` | **PASS** | 11.0s |
| `VS-02` | WASD + gặp Aeliana nhận & hoàn thành Q1 (`+50 EXP, +20 Gold`), nhận Q2/Q3/Q5, xác minh Dungeon bị khóa khi chưa nhận Q6 | **PASS** | 3.1s |
| `VS-03` | Mở Inventory (`B`), trang bị `equip_apprentice_sword`, kiểm tra Equipment (`V`) `1/6`, `Attack Damage = 33` | **PASS** | 0.7s |
| `VS-04` | Khám phá Bia Khởi Nguyên (`Q5`), qua Cổng Bắc sang `OUTSKIRTS`, thu hoạch tài nguyên (`Q5`), tiêu diệt Forest Wolves (`Q2=COMPLETED`), nhặt Wolf Fang (`Q3=COMPLETED`), dùng Mana Potion & OOC Regen | **PASS** | 39.3s |
| `VS-05` | Trả Q2/Q3/Q5, nhận & hoàn thành Q4 (`equip_wolf_fang_necklace`), trang bị đủ bộ `6/6` (`B`), cộng điểm thuộc tính (`C`), nhận Q6 mở khóa Ancient Ruins, vượt 3 Waves + Boss 3 Phase (`Ancient Ruin Guardian`), nhận thưởng Dungeon & trả Q6 (`Q1..Q6 = CLAIMED`, `DungeonCompletion = COMPLETED`, `bossDefeated = true`, `AncientFragments = 5`) | **PASS** | 141.3s |
| `VS-06` | Multiplayer 2-Client: Client B không nhận rò rỉ dữ liệu private của Client A, bị chặn `DUNGEON_LOCKED` khi chưa đủ Q1+Q6 | **PASS** | 0.5s |
| `VS-07` | Benchmark Chrome GPU 60 giây liên tục: `avgFPS = 44.3`, `minFPS = 36`, `0` console errors, `0` page errors | **PASS** | 60.3s |

## 3. Bằng chứng (Evidence — `docs/evidence/task020e/`)

- `01_spawn_sanctuary_plaza.png` — Spawn Sanctuary Plaza sau đăng ký & tạo nhân vật qua UI.
- `02_aeliana_quests_accepted.png` — Hội thoại Aeliana, Q1 Claimed, Q2/Q3/Q5 Accepted.
- `03_emerald_outskirts_exploration.png` — Di chuyển qua Cổng Bắc vào Emerald Outskirts.
- `04_outskirts_combat_and_loot.png` — Chiến đấu Forest Wolf, nhặt loot & hoàn thành Q2/Q3/Q5.
- `05_dungeon_gate_unlocked.png` — Cổng Hầm Ngục Ancient Ruins mở khóa sau khi nhận Q6.
- `06_dungeon_wave_1.png` — Bên trong Ancient Ruins (`Wave 1/3`, trang bị `2/6` -> `6/6`).
- `07_dungeon_boss_cleared.png` — Đánh bại Boss 3 Phase `Ancient Ruin Guardian`, nhận thưởng Dungeon & Hoàn thành Hướng dẫn Tầng 1.
- `08_q1_to_q6_all_claimed.png` — Về gặp Aeliana nhận thưởng Q6 (`Lv.6`, `HP 188/240 +4.8/s`, `6/6 Gear`, `Q1..Q6 CLAIMED`).
- `perf_60s.json`, `vertical_slice_results.json`.

## 4. Regression, Build & Typecheck

- **Typecheck (`5/5` workspaces):** **PASS**
- **Build (`5/5` workspaces):** **PASS**
- **Task 014-A Security (`scripts/verify-task014a-security.mjs`):** **14/14 PASS**
- **Task 020-D-PRE Unit (`scripts/verify-task020d-pre-unit.mjs`):** **12/12 PASS**
- **Task 020-D-PRE-HF2 (`scripts/verify-task020d-pre-hf2.mjs`):** **4/4 PASS**
- **Task 020-D-PRE-HF3 + HF4 (`scripts/verify-task020d-pre-hf3.mjs`):** **8/8 PASS** (UI `B`/`V` Equip/Unequip + Reload, `0` REST `/equipment` calls)

## 5. Giới hạn còn tồn tại

- Phạm vi Task 020-E chỉ triển khai và kiểm chứng **Floor 1 — Aethelgard** (Floor 2–100 chưa triển khai theo đúng thiết kế).
- Kiến trúc Realtime hiện chạy single-node Colyseus + PostgreSQL 17 (chưa dùng Redis/Multi-node).
