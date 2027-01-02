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

---

## 6. Task 020-E-HF1 — Hell Mode & Floor 1 Raid Foundation

- **Baseline:** `c60356f80fd3cac61dbff4667b130e3893da4bb4`
- **Trạng thái:** **Chờ nghiệm thu**

### Các hệ thống đã triển khai

1. **Hell Mode Combat, AI & Level Gap (`packages/shared/src/combat/hellModeCombat.ts`, `CombatSimulation.ts`, `EnemySimulation.ts`, `WorldSimulationConfig.ts`):**
   - Monster `level`, `tier` (`NORMAL`, `ELITE`, `MINI_BOSS`, `DUNGEON_BOSS`, `FLOOR_BOSS`), `archetype` (`PACK_HUNTER`, `SENTINEL`, `STALKER`, `GUARDIAN`, `FLOOR_BOSS`) và `telegraphSkill` windup -> dodge -> counter-attack window (`+25%` damage).
   - Quái nguy hiểm mới tại Lumina Mystic Forest (`Dire Shadow Wolf Lv.4`, `Corrupted Forest Sentinel Elite Lv.5`).
   - Level Gap combat modifier (`computeLevelGapCombatModifier`) áp dụng trực tiếp trong `CombatSimulation`: chênh 1–2 cấp tạo khác biệt rõ rệt, chênh 3–5–10 cấp giảm mạnh outgoing damage (`0.88 -> 0.64 -> 0.40 -> 0.15`) và tăng incoming damage (`1.16 -> 1.48 -> 1.80 -> 2.60`).
2. **Slow Progression & Anti-Farm (`computeExpRequiredForLevel`, `computeHellModeExpReward`, `applySimExpGain`):**
   - Đường cong EXP phi tuyến (`Lv1=100, Lv2=292, Lv5=1211, Lv10=3548`), giữ nguyên `+5 Attribute Points` mỗi cấp.
   - EXP quái thường thấp, Elite/Boss cao hơn tương ứng rủi ro, giảm mạnh EXP khi farm quái thấp cấp (`gap 0/1/3/5/10 = 14/11/4/1/1`).
3. **Floor 1 Tower Labyrinth & 10-Player Floor Boss Raid (`packages/shared/src/world/floor1Labyrinth.ts`, `floorBossRaid.ts`, `FloorBossRaidSimulation.ts`):**
   - Tách biệt hoàn toàn Q6 Dungeon Boss (`ancient_ruin_guardian_boss`, `DungeonSimulation` 3 phases `[1,2,3]`) với Floor 1 Tower Boss (`floor_01_tower_boss` — `Kaelen, The Iron Vanguard`).
   - 5 khu vực Labyrinth (`LABYRINTH_ENTRY_HALL`, `LABYRINTH_WEST_WING`, `LABYRINTH_EAST_WING`, `LABYRINTH_INNER_SANCTUM`, `LABYRINTH_BOSS_CHAMBER`).
   - **10-Player Baseline Raid Scaling:** dưới 10 người chơi thật (đủ điều kiện, không AFK >45s, không NPC/Bot/Spectator, chống trùng/reconnect), Server bí mật tăng Boss HP/ATK/DEF (`1P: 2.4x HP, 1.85x ATK, 1.65x DEF`) và giảm `effectiveStatMultiplier` (`1P: 0.48x -> 5P: 0.7111x -> 9P: 0.9422x -> 10P: 1.0x`) mà **không sửa PostgreSQL base stats**, **không hiện debuff UI**, và **khôi phục `1.0x`** ngay khi rời/kết thúc Raid.
   - Skill-based Floor Boss: 3 Phases (`[1,2,3]`), Telegraph AoE, Parry/Stagger Weak-Point Window (`1.5x` damage), Enrage (`240s`).

### Kết quả kiểm thử HF1 & Regression

- **HF1 Suite (`scripts/verify-task020e-hf1-hellmode-raid.mjs`):** **8/8 PASS** (`docs/evidence/task020e/hf1_results.json`, `hf1_2browser_combat_e2e.png`).
- **Vertical Slice 020-E (`scripts/verify-task020e-vertical-slice.mjs`):** **7/7 PASS** với Hell Mode + Slow Progression đang bật (`avgFPS = 45.4`, `minFPS = 36`, `0` console/page errors).
- **Task 014-A Security:** **14/14 PASS**.
- **Task 020-D-PRE Unit:** **12/12 PASS** (đã cập nhật ngưỡng Slow Progression Lv.1→3 = `392` EXP).
- **Task 020-D-PRE-HF2 / HF3+HF4:** **4/4 PASS** / **8/8 PASS**.
- **Build & Typecheck (`5/5` workspaces):** **PASS**.

### Phần nền tảng / giới hạn còn lại

- `FloorBossRaidSimulation` và `FLOOR_01_LABYRINTH_ZONES` đã hoàn chỉnh ở tầng shared + realtime simulation + test; phần 3D Babylon Tower Labyrinth mesh/portal & UI Raid Lobby 10 người chưa dựng thành scene riêng trong HF1.
