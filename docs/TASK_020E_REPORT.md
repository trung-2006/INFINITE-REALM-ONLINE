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

---

## 9. Task 020-E-HF4 — Global Floor Raid Integrity & Real Boss Combat

- **Baseline:** `fdfad0b805c711f100ad7d2cd56a01b1f3fd2382`
- **Trạng thái:** **Chờ nghiệm thu**

### Các vấn đề đã khắc phục

1. **Attack Validation Order & `unlockedSkillIds` ([FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [SimEntities.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/SimEntities.ts), [GameSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/GameSimulation.ts)):**
   - Kiểm tra toàn bộ điều kiện (participant, sống, `LABYRINTH_BOSS_CHAMBER`, `unlockedSkillIds` từ DB, level, MP, cooldown, khoảng cách, hướng nhìn `rotY`) **trước** khi trừ MP, đặt cooldown hoặc gây sát thương.
   - Đánh sai hướng, ngoài tầm hoặc skill chưa mở khóa giữ nguyên 100% MP và cooldown.
2. **Strict Parry Validation (`triggerParryOrCounter`):**
   - Bắt buộc client gửi đúng `telegraphId` (`TELEGRAPH_ID_REQUIRED`); từ chối ID giả/hết hạn (`NO_PARRYABLE_TELEGRAPH`) và vị trí ngoài vùng AoE telegraph (`PARRY_OUT_OF_TELEGRAPH_ZONE`).
   - Giữ cơ chế 1-parry-per-telegraph (`ALREADY_PARRIED_TELEGRAPH`) và giảm 50% sát thương thực tế của đòn Telegraph.
3. **Global Floor Clear PostgreSQL Locking ([AuthoritativeGameplaySink.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/persistence/AuthoritativeGameplaySink.ts), [WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts)):**
   - Dùng `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` trên `floor_progressions` **trước** khi cấp bất kỳ EXP/Gold/Completion nào.
   - Chỉ một Raid thắng quyền Clear toàn máy chủ (`wonGlobalClear = true`); Raid thứ hai không cấp thưởng (`newlyRewardedCharacterIds = []`).
   - Tách Global Floor Clear khỏi danh sách reward: nếu Boss bị đánh bại mà `participantCharacterIds = []`, vẫn lưu `cleared = true` và mở `floor_2_unlocked = true`.
   - Đồng bộ `FLOOR_PROGRESSION_SYNC` và kết thúc Raid (`DEFEATED`) tới mọi `WorldRoom` đang hoạt động.
4. **Fail-Closed Startup Hydration & Live UI Zone Sync ([WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - `WorldRoom.onJoin()` chờ `floorProgressionInitPromise`; nếu PostgreSQL lỗi -> Fail Closed (`503 FLOOR_PROGRESSION_UNAVAILABLE`) và chặn `LABYRINTH_ENTER`/`RAID_*` (`FLOOR_PROGRESSION_NOT_READY`).
   - Sửa `LabyrinthRaidPanel.tsx` dùng `resolveLabyrinthZoneAt(playerPos.x, playerPos.z)` để cập nhật zone & nút `Strike Boss` ngay khi người chơi bước vào `LABYRINTH_BOSS_CHAMBER`.

### Kết quả kiểm thử HF4 & Benchmark 60s

- **HF4 Suite (`scripts/verify-task020e-hf4-global-raid.mjs`):** **4/4 PASS** ([hf4_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf4_results.json), [hf4_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf4_perf_60s.json), `hf4_real_boss_combat.png`, `hf4_real_boss_parry.png`):
  - `HF4-1`: Sai hướng / ngoài tầm / skill chưa mở khóa -> 0 MP & 0 cooldown bị mất.
  - `HF4-2`: Thiếu/giả `telegraphId` & ngoài vùng AoE bị từ chối; Parry hợp lệ giảm mult `1.6->0.8` và chặn replay.
  - `HF4-3`: 2 WorldRoom concurrent clear -> strictly `1/2` thắng & `1/2` nhận thưởng; empty reward list vẫn mở `floor2Unlocked = true`.
  - `HF4-4`: 2 Chrome GPU thật đi bộ qua Labyrinth vào Boss Chamber, bấm **Strike Boss** (`Boss HP 13466 -> 13465` trên cả 2 Client), bấm **Parry** (`Stagger: 1/3`), `0` console/page errors.
- **Benchmark Chrome 60 giây (`hf4_perf_60s.json`):** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` — **21.6 FPS avg** (khi chạy song song 2 Chrome GPU headless + API + Realtime + Vite dev trên cùng iGPU).
- **Regression:** **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.
- **Giới hạn còn lại:** `verify-task020e-vertical-slice.mjs` (viết trước HF1) chưa cập nhật chiến thuật cho Hell Mode `PACK_HUNTER` + Level Gap.

---

## 10. Task 020-E-HF5 — Skill-Based Boss Combat & Real Raid Completion

- **Baseline:** `6f44e61ec40a33f97729554c80b7f16fd766b987`
- **Trạng thái:** **Chờ nghiệm thu**

### Các nâng cấp đã triển khai

1. **Perfect Parry Window ([floorBossRaid.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/shared/src/combat/floorBossRaid.ts), [FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - Cấu hình cửa sổ Parry (`FLOOR_01_BOSS_PARRY_WINDOW`: `openBeforeImpactSeconds = 0.85`, `closeBeforeImpactSeconds = 0.0`).
   - Parry quá sớm (`remainingSeconds > 0.85`) trả `PARRY_TOO_EARLY`; quá muộn trả `NO_PARRYABLE_TELEGRAPH`.
   - `RaidTelegraphSnapshotDTO.parryWindowOpen` thông báo thời điểm mở cửa sổ Parry để UI hiển thị `Boss Windup (Wait)` -> `PARRY NOW!`.
   - Parry hợp lệ giảm 50% `damageMultiplier`, cộng Stagger và `+50` contribution score.
2. **3 Distinct Boss Phases (`FloorBossRaidSimulation.step`):**
   - **Phase 1 (`100% -> 65%`):** `vanguard_halberd_sweep` (bán kính `5.5m`, chu kỳ `4.2s`).
   - **Phase 2 (`65% -> 30%`):** luân phiên `iron_shield_bash` (`4.8m` nhắm vào người chơi gần nhất) và `vanguard_twin_cleave` (`6.5m`, chu kỳ `3.2s`).
   - **Phase 3 (`<= 30%` / Enraged):** `iron_cataclysm` (`8.5m`, parryable) kết hợp `crimson_aftershock` (`4.5m`, không thể parry — phải né, chu kỳ `2.4s` / `1.8s` khi Enrage).
3. **Scaling & Anti-Leech (`applyDamageToBoss`, `getEligibleRewardCharacterIds`):**
   - Công thức sát thương mới (`Math.max(Math.round(effectiveAtk * 0.25), Math.round(effectiveAtk - bossDef * 0.45))`) bảo đảm giữ chênh lệch `1P < 5P < 9P < 10P` mà không kẹt ở 1 HP.
   - Anti-Leech: yêu cầu thời gian tham gia tối thiểu (`5_000 ms`) và điểm đóng góp tối thiểu (`25` điểm từ Damage / Parry `+50` / Support `+30`).
4. **Performance Optimization ([LabyrinthSceneBuilder.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/world/LabyrinthSceneBuilder.ts)):**
   - Pool các Telegraph disc mesh thay vì tạo/hủy mỗi `200ms` và giữ đúng **2 PointLights** trong Tower Labyrinth.
   - `1-Chrome GPU 60s` (`hf5_perf_1chrome_60s.json`): `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` đạt **36.8 FPS avg** (tăng từ 21.6 FPS của HF4), `min = 6.3 FPS`, `heap = 221.02 MB`, `0` console/page errors.

### Kết quả kiểm thử HF5 & Regression

- **HF5 Suite (`scripts/verify-task020e-hf5-skill-raid.mjs`):** **5/5 PASS** ([hf5_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf5_results.json), [hf5_labyrinth_perf.png](file:///C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/../INFINITE-REALM-ONLINE/docs/evidence/task020e/hf5_labyrinth_perf.png)):
  - `HF5-1`: Perfect Parry early (`PARRY_TOO_EARLY`), valid (`0.65s`), late (`NO_PARRYABLE_TELEGRAPH`).
  - `HF5-2`: 3 Boss Phases độc lập (`P1`, `P2`, `P3`).
  - `HF5-3`: Anti-Leech loại 1-damage leecher & late joiner `<5s`, giữ damage & support contributor.
  - `HF5-4`: **10 tài khoản thật qua Colyseus** vào Labyrinth đánh bại Kaelen qua đủ Phase `1->2->3`, ghi `10` completion PostgreSQL, **`SIGKILL` Realtime Server** -> khởi động lại -> reconnect giữ nguyên `DEFEATED`, `bossHp=0`, `floor2Unlocked=true`, `RAID_JOIN` bị từ chối `RAID_NOT_ACTIVE`.
  - `HF5-5`: 1-Chrome GPU 60s benchmark `36.8 FPS avg`, `0` errors.
- **Regression:** **HF4 4/4 PASS**, **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.

---

## 11. Task 020-E-HF6 — Raid Roster Lock, Skill-Based Combat & Boss Enrage (`HP <= 50%`)

- **Baseline:** `0adc26e6388387ebc7114b81f191028d9ee61b2d`
- **Trạng thái:** **Chờ nghiệm thu**

### Các hệ thống đã hoàn thiện

1. **Raid Roster Lock (`LOBBY` -> `ACTIVE`) ([FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - Raid khởi tạo ở trạng thái `LOBBY`; khi `RAID_START` (hoặc đòn đánh hợp lệ đầu tiên), Server khóa danh sách `lockedParticipantIds` (`rosterLocked = true`) và tính Hidden Scaling đúng một lần.
   - Sau khi khóa, người mới gia nhập chỉ được đưa vào `Spectator` (`RAID_ROSTER_LOCKED`); disconnect/AFK/leave không làm giảm HP/chỉ số Boss; participant gốc reconnect khôi phục đúng slot cũ.
2. **Boss Enrage System (`HP <= 50%`) ([floorBossRaid.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/shared/src/combat/floorBossRaid.ts), `FloorBossRaidSimulation.ts`, [LabyrinthSceneBuilder.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/world/LabyrinthSceneBuilder.ts)):**
   - Khi Boss HP lần đầu giảm xuống `<= 50%` Max HP, Server kích hoạt `enraged = true` **đúng một lần** (`ENRAGE_TRANSITION` -> `CHASE`), tăng `ATK` (`1.35x`), `DEF` (`1.25x`), `Attack Speed` (`1.35x`) và `Movement Speed` (`1.45x`), kết hợp chính xác với Hidden Scaling.
   - Mở khóa `enraged_berserk_rush`, Boss chủ động truy đuổi mục tiêu trong Boss Chamber (`bossX, bossZ`), hiển thị `ENRAGE ACTIVATED` trên HUD và Aura đỏ + xung phát sáng trên Kaelen 3D.
3. **PostgreSQL Enrage & Roster Lock Persistence ([schema.prisma](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/database/prisma/schema.prisma), [AuthoritativeGameplaySink.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/persistence/AuthoritativeGameplaySink.ts)):**
   - Bổ sung bảng `floor_boss_raid_states` (`FloorBossRaidState`) lưu `status`, `bossHp`, `bossMaxHp`, `bossPhase`, `enrageTriggered`, `rosterLocked`, `lockedParticipantIds`, `bossX`, `bossZ`, `aiState`.
   - Khi `WorldRoom.onCreate()` khởi động lại sau `SIGKILL`, tự động khôi phục đúng trạng thái Enrage và Roster Lock.

### Kết quả kiểm thử HF6 & Benchmark 60s

- **HF6 Suite (`scripts/verify-task020e-hf6-enrage-raid.mjs`):** **4/4 PASS** ([hf6_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_results.json), [hf6_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_perf_60s.json), [hf6_enrage_raid_e2e.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_enrage_raid_e2e.png)):
  - `HF6-1`: 1P đánh Boss xuống 50% HP, 9 người mới vào đều bị ép Spectator, Boss HP không đổi (`7200`), reconnect giữ đúng slot.
  - `HF6-2`: `51% HP` chưa Enrage, `<= 50% HP` kích hoạt Enrage đúng 1 lần (`ATK 78->105`, `DEF 30->38`, `Spd 3.2->4.64`), truy đuổi mục tiêu (`z 76->67.6`).
  - `HF6-3`: Enrage & Roster Lock lưu PostgreSQL và khôi phục sau `SIGKILL` Realtime Server (`hp=6678/14400`), người thứ 3 vào bị chặn `RAID_ROSTER_LOCKED`.
  - `HF6-4`: 2 Chrome GPU thật `Start Raid` + `Strike Boss` (`13466->13460` đồng bộ 2 Client), `0` lỗi console/page.
- **Benchmark Chrome 60s (2-Chrome đồng thời trên Intel UHD):** `avg = 30.2 FPS`, `1% low = 16 FPS`, `p99 = 62.5 ms` ([hf6_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_perf_60s.json)).
- **Regression:** **HF5 5/5 PASS**, **HF4 4/4 PASS**, **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.
- **Ghi chú trung thực về test:** 10-player scaling (`HF5-4`) sử dụng 10 client Colyseus tự động với 10 tài khoản/Character ID độc lập (không phải 10 người chơi thật).

### Phần nền tảng / giới hạn còn lại

- `FloorBossRaidSimulation` và `FLOOR_01_LABYRINTH_ZONES` đã hoàn chỉnh ở tầng shared + realtime simulation + test; phần 3D Babylon Tower Labyrinth mesh/portal & UI Raid Lobby 10 người chưa dựng thành scene riêng trong HF1.

---

## 7. Task 020-E-HF2 — Live Floor Boss Raid & Playable Tower Labyrinth

- **Baseline:** `8f4a0741d41593d950cf902e4dbebf7bfa6c87ad`
- **Trạng thái:** **Chờ nghiệm thu**

### Các hệ thống đã triển khai

1. **PostgreSQL Floor Progression & Idempotent Raid Clear (`packages/database/prisma/schema.prisma`, `AuthoritativeGameplaySink.ts`):**
   - Bổ sung 2 bảng `floor_progressions` (`FloorProgression`) và `floor_boss_raid_completions` (`FloorBossRaidCompletion`, `@@unique([raidInstanceId, characterId])`).
   - `persistFloorBossRaidClearInTx`: xác nhận `FloorBossRaidCompletion` chống nhận thưởng trùng, cộng EXP/Gold cho participant hợp lệ, đánh dấu `floor_01` `cleared = true` và `floor2Unlocked = true` toàn máy chủ.
   - Tách biệt hoàn toàn khỏi Q6 `dungeon_aethelgard_ancient_ruins`.
2. **Playable 3D Tower Labyrinth & 1:1 Client/Server Colliders (`packages/shared/src/world/floor1Labyrinth.ts`, `ServerPhysicsWorld.ts`, `apps/web/src/game/world/LabyrinthSceneBuilder.ts`):**
   - `FLOOR_01_LABYRINTH_BOX_COLLIDERS` (`21` box colliders cho Entry Hall, West Wing, East Wing, Inner Sanctum, Boss Chamber & cổng vòm trung tâm `x ∈ [-5, 5], z = 46`).
   - Dựng scene 3D Babylon.js (`LabyrinthSceneBuilder`) gồm cổng Overworld `(18, 0, 112)`, sàn đá, tường 1:1 với collider server, trần dầm, 5 đèn đuốc, Kaelen 3D & vòng AoE Telegraph chia sẻ material (0 leak), đăng ký collider scoped `labyrinth_floor_01` vào `GroundPhysics`.
3. **Live Realtime & Client Raid Integration (`GameSimulation.ts`, `WorldRoom.ts`, `RealtimeClient.ts`, `GameEngine.ts`, `useGameStore.ts`, `GameCanvas.tsx`, `LabyrinthRaidPanel.tsx`):**
   - Nối đầy đủ `LABYRINTH_ENTER`/`EXIT`, `RAID_JOIN`/`LEAVE`/`SPECTATE`/`PARRY`/`ATTACK_BOSS` và broadcast `LABYRINTH_STATE_SYNC`, `RAID_STATE_SYNC` (5 Hz), `RAID_BOSS_DEFEATED`, `FLOOR_PROGRESSION_SYNC`.
   - `triggerParryOrCounter` kiểm tra participant, sống, `LABYRINTH_BOSS_CHAMBER`, khoảng cách `<= 12m`, và telegraph `parryable` đang hoạt động.
   - `LabyrinthRaidPanel` hiển thị Boss HP, Phase, Stagger, Telegraph/Parry, Raid Roster và huy hiệu `FLOOR 1 CLEARED · FLOOR 2 UNLOCKED` — **không hiển thị bất kỳ debuff hay hệ số ẩn nào**.
4. **Monster AI Archetypes (`EnemySimulation.ts`, `CombatSimulation.ts`):**
   - Hoàn thiện hành vi `PACK_HUNTER` (gọi đồng đội `<= 8.5m`), `STALKER` (áp sát tốc độ `1.25x`), `SENTINEL` (wide slam), và `GUARDIAN` (`guardian_brace` giảm `50%` sát thương nhận vào).

### Kết quả kiểm thử HF2 & Regression

- **HF2 Suite (`scripts/verify-task020e-hf2-raid-labyrinth.mjs`):** **6/6 PASS** (`docs/evidence/task020e/hf2_results.json`, `hf2_labyrinth_2players.png`):
  - `HF2-1`: 21 Labyrinth box colliders chặn đường tắt (`z=44.55`), mở cổng trung tâm.
  - `HF2-2`: 10-Player Scaling `1P=14400 -> 5P=10667 -> 9P=6934 -> 10P=6000 (1.0x)`, chặn AFK/Spectator/Guest, DTO không rò rỉ debuff ẩn.
  - `HF2-3`: Outsider/out-of-chamber/no-telegraph bị từ chối; Parry -> Weak Point -> Enrage -> Phases `1->2->3` -> `DEFEATED`, restore `1.0x`.
  - `HF2-4`: PostgreSQL `FloorProgression` (`floor2Unlocked=true`) & `FloorBossRaidCompletion` idempotent (`gold=500` chỉ cộng 1 lần).
  - `HF2-5`: `PACK_HUNTER` aggro share + `GUARDIAN` brace (`25 < 51`).
  - `HF2-6`: 2 Chrome GPU thật vào Overworld Portal -> `Enter Tower Labyrinth` -> `Join Raid` (`Raid Roster (2)`) -> di chuyển WASD -> `Exit`, `0` console/page errors.
- **Task 020-E-HF1 (`scripts/verify-task020e-hf1-hellmode-raid.mjs`):** **8/8 PASS**.
- **Task 014-A Security (`scripts/verify-task014a-security.mjs`):** **14/14 PASS**.
- **Task 020-D-PRE Unit (`scripts/verify-task020d-pre-unit.mjs`):** **12/12 PASS**.
- **Task 020-D-PRE-HF2 / HF3+HF4:** **4/4 PASS** / **8/8 PASS**.
- **Build & Typecheck (`5/5` workspaces):** **PASS**.

---

## 9. Task 020-E-HF4 — Global Floor Raid Integrity & Real Boss Combat

- **Baseline:** `fdfad0b805c711f100ad7d2cd56a01b1f3fd2382`
- **Trạng thái:** **Chờ nghiệm thu**

### Các vấn đề đã khắc phục

1. **Attack Validation Order & `unlockedSkillIds` ([FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [SimEntities.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/SimEntities.ts), [GameSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/GameSimulation.ts)):**
   - Kiểm tra toàn bộ điều kiện (participant, sống, `LABYRINTH_BOSS_CHAMBER`, `unlockedSkillIds` từ DB, level, MP, cooldown, khoảng cách, hướng nhìn `rotY`) **trước** khi trừ MP, đặt cooldown hoặc gây sát thương.
   - Đánh sai hướng, ngoài tầm hoặc skill chưa mở khóa giữ nguyên 100% MP và cooldown.
2. **Strict Parry Validation (`triggerParryOrCounter`):**
   - Bắt buộc client gửi đúng `telegraphId` (`TELEGRAPH_ID_REQUIRED`); từ chối ID giả/hết hạn (`NO_PARRYABLE_TELEGRAPH`) và vị trí ngoài vùng AoE telegraph (`PARRY_OUT_OF_TELEGRAPH_ZONE`).
   - Giữ cơ chế 1-parry-per-telegraph (`ALREADY_PARRIED_TELEGRAPH`) và giảm 50% sát thương thực tế của đòn Telegraph.
3. **Global Floor Clear PostgreSQL Locking ([AuthoritativeGameplaySink.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/persistence/AuthoritativeGameplaySink.ts), [WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts)):**
   - Dùng `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` trên `floor_progressions` **trước** khi cấp bất kỳ EXP/Gold/Completion nào.
   - Chỉ một Raid thắng quyền Clear toàn máy chủ (`wonGlobalClear = true`); Raid thứ hai không cấp thưởng (`newlyRewardedCharacterIds = []`).
   - Tách Global Floor Clear khỏi danh sách reward: nếu Boss bị đánh bại mà `participantCharacterIds = []`, vẫn lưu `cleared = true` và mở `floor_2_unlocked = true`.
   - Đồng bộ `FLOOR_PROGRESSION_SYNC` và kết thúc Raid (`DEFEATED`) tới mọi `WorldRoom` đang hoạt động.
4. **Fail-Closed Startup Hydration & Live UI Zone Sync ([WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - `WorldRoom.onJoin()` chờ `floorProgressionInitPromise`; nếu PostgreSQL lỗi -> Fail Closed (`503 FLOOR_PROGRESSION_UNAVAILABLE`) và chặn `LABYRINTH_ENTER`/`RAID_*` (`FLOOR_PROGRESSION_NOT_READY`).
   - Sửa `LabyrinthRaidPanel.tsx` dùng `resolveLabyrinthZoneAt(playerPos.x, playerPos.z)` để cập nhật zone & nút `Strike Boss` ngay khi người chơi bước vào `LABYRINTH_BOSS_CHAMBER`.

### Kết quả kiểm thử HF4 & Benchmark 60s

- **HF4 Suite (`scripts/verify-task020e-hf4-global-raid.mjs`):** **4/4 PASS** ([hf4_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf4_results.json), [hf4_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf4_perf_60s.json), `hf4_real_boss_combat.png`, `hf4_real_boss_parry.png`):
  - `HF4-1`: Sai hướng / ngoài tầm / skill chưa mở khóa -> 0 MP & 0 cooldown bị mất.
  - `HF4-2`: Thiếu/giả `telegraphId` & ngoài vùng AoE bị từ chối; Parry hợp lệ giảm mult `1.6->0.8` và chặn replay.
  - `HF4-3`: 2 WorldRoom concurrent clear -> strictly `1/2` thắng & `1/2` nhận thưởng; empty reward list vẫn mở `floor2Unlocked = true`.
  - `HF4-4`: 2 Chrome GPU thật đi bộ qua Labyrinth vào Boss Chamber, bấm **Strike Boss** (`Boss HP 13466 -> 13465` trên cả 2 Client), bấm **Parry** (`Stagger: 1/3`), `0` console/page errors.
- **Benchmark Chrome 60 giây (`hf4_perf_60s.json`):** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` — **21.6 FPS avg** (khi chạy song song 2 Chrome GPU headless + API + Realtime + Vite dev trên cùng iGPU).
- **Regression:** **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.
- **Giới hạn còn lại:** `verify-task020e-vertical-slice.mjs` (viết trước HF1) chưa cập nhật chiến thuật cho Hell Mode `PACK_HUNTER` + Level Gap.

---

## 10. Task 020-E-HF5 — Skill-Based Boss Combat & Real Raid Completion

- **Baseline:** `6f44e61ec40a33f97729554c80b7f16fd766b987`
- **Trạng thái:** **Chờ nghiệm thu**

### Các nâng cấp đã triển khai

1. **Perfect Parry Window ([floorBossRaid.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/shared/src/combat/floorBossRaid.ts), [FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - Cấu hình cửa sổ Parry (`FLOOR_01_BOSS_PARRY_WINDOW`: `openBeforeImpactSeconds = 0.85`, `closeBeforeImpactSeconds = 0.0`).
   - Parry quá sớm (`remainingSeconds > 0.85`) trả `PARRY_TOO_EARLY`; quá muộn trả `NO_PARRYABLE_TELEGRAPH`.
   - `RaidTelegraphSnapshotDTO.parryWindowOpen` thông báo thời điểm mở cửa sổ Parry để UI hiển thị `Boss Windup (Wait)` -> `PARRY NOW!`.
   - Parry hợp lệ giảm 50% `damageMultiplier`, cộng Stagger và `+50` contribution score.
2. **3 Distinct Boss Phases (`FloorBossRaidSimulation.step`):**
   - **Phase 1 (`100% -> 65%`):** `vanguard_halberd_sweep` (bán kính `5.5m`, chu kỳ `4.2s`).
   - **Phase 2 (`65% -> 30%`):** luân phiên `iron_shield_bash` (`4.8m` nhắm vào người chơi gần nhất) và `vanguard_twin_cleave` (`6.5m`, chu kỳ `3.2s`).
   - **Phase 3 (`<= 30%` / Enraged):** `iron_cataclysm` (`8.5m`, parryable) kết hợp `crimson_aftershock` (`4.5m`, không thể parry — phải né, chu kỳ `2.4s` / `1.8s` khi Enrage).
3. **Scaling & Anti-Leech (`applyDamageToBoss`, `getEligibleRewardCharacterIds`):**
   - Công thức sát thương mới (`Math.max(Math.round(effectiveAtk * 0.25), Math.round(effectiveAtk - bossDef * 0.45))`) bảo đảm giữ chênh lệch `1P < 5P < 9P < 10P` mà không kẹt ở 1 HP.
   - Anti-Leech: yêu cầu thời gian tham gia tối thiểu (`5_000 ms`) và điểm đóng góp tối thiểu (`25` điểm từ Damage / Parry `+50` / Support `+30`).
4. **Performance Optimization ([LabyrinthSceneBuilder.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/world/LabyrinthSceneBuilder.ts)):**
   - Pool các Telegraph disc mesh thay vì tạo/hủy mỗi `200ms` và giữ đúng **2 PointLights** trong Tower Labyrinth.
   - `1-Chrome GPU 60s` (`hf5_perf_1chrome_60s.json`): `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` đạt **36.8 FPS avg** (tăng từ 21.6 FPS của HF4), `min = 6.3 FPS`, `heap = 221.02 MB`, `0` console/page errors.

### Kết quả kiểm thử HF5 & Regression

- **HF5 Suite (`scripts/verify-task020e-hf5-skill-raid.mjs`):** **5/5 PASS** ([hf5_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf5_results.json), [hf5_labyrinth_perf.png](file:///C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/../INFINITE-REALM-ONLINE/docs/evidence/task020e/hf5_labyrinth_perf.png)):
  - `HF5-1`: Perfect Parry early (`PARRY_TOO_EARLY`), valid (`0.65s`), late (`NO_PARRYABLE_TELEGRAPH`).
  - `HF5-2`: 3 Boss Phases độc lập (`P1`, `P2`, `P3`).
  - `HF5-3`: Anti-Leech loại 1-damage leecher & late joiner `<5s`, giữ damage & support contributor.
  - `HF5-4`: **10 tài khoản thật qua Colyseus** vào Labyrinth đánh bại Kaelen qua đủ Phase `1->2->3`, ghi `10` completion PostgreSQL, **`SIGKILL` Realtime Server** -> khởi động lại -> reconnect giữ nguyên `DEFEATED`, `bossHp=0`, `floor2Unlocked=true`, `RAID_JOIN` bị từ chối `RAID_NOT_ACTIVE`.
  - `HF5-5`: 1-Chrome GPU 60s benchmark `36.8 FPS avg`, `0` errors.
- **Regression:** **HF4 4/4 PASS**, **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.

---

## 11. Task 020-E-HF6 — Raid Roster Lock, Skill-Based Combat & Boss Enrage (`HP <= 50%`)

- **Baseline:** `0adc26e6388387ebc7114b81f191028d9ee61b2d`
- **Trạng thái:** **Chờ nghiệm thu**

### Các hệ thống đã hoàn thiện

1. **Raid Roster Lock (`LOBBY` -> `ACTIVE`) ([FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - Raid khởi tạo ở trạng thái `LOBBY`; khi `RAID_START` (hoặc đòn đánh hợp lệ đầu tiên), Server khóa danh sách `lockedParticipantIds` (`rosterLocked = true`) và tính Hidden Scaling đúng một lần.
   - Sau khi khóa, người mới gia nhập chỉ được đưa vào `Spectator` (`RAID_ROSTER_LOCKED`); disconnect/AFK/leave không làm giảm HP/chỉ số Boss; participant gốc reconnect khôi phục đúng slot cũ.
2. **Boss Enrage System (`HP <= 50%`) ([floorBossRaid.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/shared/src/combat/floorBossRaid.ts), `FloorBossRaidSimulation.ts`, [LabyrinthSceneBuilder.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/world/LabyrinthSceneBuilder.ts)):**
   - Khi Boss HP lần đầu giảm xuống `<= 50%` Max HP, Server kích hoạt `enraged = true` **đúng một lần** (`ENRAGE_TRANSITION` -> `CHASE`), tăng `ATK` (`1.35x`), `DEF` (`1.25x`), `Attack Speed` (`1.35x`) và `Movement Speed` (`1.45x`), kết hợp chính xác với Hidden Scaling.
   - Mở khóa `enraged_berserk_rush`, Boss chủ động truy đuổi mục tiêu trong Boss Chamber (`bossX, bossZ`), hiển thị `ENRAGE ACTIVATED` trên HUD và Aura đỏ + xung phát sáng trên Kaelen 3D.
3. **PostgreSQL Enrage & Roster Lock Persistence ([schema.prisma](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/database/prisma/schema.prisma), [AuthoritativeGameplaySink.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/persistence/AuthoritativeGameplaySink.ts)):**
   - Bổ sung bảng `floor_boss_raid_states` (`FloorBossRaidState`) lưu `status`, `bossHp`, `bossMaxHp`, `bossPhase`, `enrageTriggered`, `rosterLocked`, `lockedParticipantIds`, `bossX`, `bossZ`, `aiState`.
   - Khi `WorldRoom.onCreate()` khởi động lại sau `SIGKILL`, tự động khôi phục đúng trạng thái Enrage và Roster Lock.

### Kết quả kiểm thử HF6 & Benchmark 60s

- **HF6 Suite (`scripts/verify-task020e-hf6-enrage-raid.mjs`):** **4/4 PASS** ([hf6_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_results.json), [hf6_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_perf_60s.json), [hf6_enrage_raid_e2e.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_enrage_raid_e2e.png)):
  - `HF6-1`: 1P đánh Boss xuống 50% HP, 9 người mới vào đều bị ép Spectator, Boss HP không đổi (`7200`), reconnect giữ đúng slot.
  - `HF6-2`: `51% HP` chưa Enrage, `<= 50% HP` kích hoạt Enrage đúng 1 lần (`ATK 78->105`, `DEF 30->38`, `Spd 3.2->4.64`), truy đuổi mục tiêu (`z 76->67.6`).
  - `HF6-3`: Enrage & Roster Lock lưu PostgreSQL và khôi phục sau `SIGKILL` Realtime Server (`hp=6678/14400`), người thứ 3 vào bị chặn `RAID_ROSTER_LOCKED`.
  - `HF6-4`: 2 Chrome GPU thật `Start Raid` + `Strike Boss` (`13466->13460` đồng bộ 2 Client), `0` lỗi console/page.
- **Benchmark Chrome 60s (2-Chrome đồng thời trên Intel UHD):** `avg = 30.2 FPS`, `1% low = 16 FPS`, `p99 = 62.5 ms` ([hf6_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_perf_60s.json)).
- **Regression:** **HF5 5/5 PASS**, **HF4 4/4 PASS**, **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.
- **Ghi chú trung thực về test:** 10-player scaling (`HF5-4`) sử dụng 10 client Colyseus tự động với 10 tài khoản/Character ID độc lập (không phải 10 người chơi thật).
- **Ghi chú regression `verify-task020e-vertical-slice.mjs`:** Do `HF1` đã bật Hell Mode (`PACK_HUNTER` gọi đồng đội & Level Gap damage), bot E2E cũ của `020-E` chưa điều chỉnh chiến thuật cho Hell Mode (chạy trước khi có `HF1` đạt 7/7 PASS, `avgFPS = 45.4`).

---

## 8. Task 020-E-HF3 — Floor Boss Raid Authority & Complete E2E

- **Baseline:** `2be35a3e2a464cd905246e2f6c61ce44d2c097d4`
- **Trạng thái:** **Chờ nghiệm thu**

### Các lỗi đã khắc phục

1. **Boss Damage Authority (`FloorBossRaidSimulation.attackBossAuthoritative`, `WorldRoom.ts`, Client):**
   - Xóa hoàn toàn `skillMult` khỏi client; `WorldRoom` từ chối ngay payload có `skillMult` với mã `FORGED_RAID_PAYLOAD`.
   - Client chỉ gửi `{ skillId }` (hoặc `basic_attack`); Server tự xác minh người tham gia, sống, đứng trong `LABYRINTH_BOSS_CHAMBER`, khoảng cách, hướng nhìn (`rotY` dot product), cấp mở khóa kỹ năng, MP, cooldown và tự tính sát thương.
2. **Parry Anti-Spam & Real Boss Mechanics (`FloorBossRaidSimulation.triggerParryOrCounter`):**
   - Mỗi Telegraph có `id` duy nhất và `parriedTelegraphs` theo dõi theo từng nhân vật: mỗi người chỉ Parry tối đa 1 lần / Telegraph (`ALREADY_PARRIED_TELEGRAPH` chặn spam).
   - Parry hợp lệ giảm 50% `damageMultiplier` của đòn đánh Telegraph thực tế, cộng Stagger và chỉ mở Weak Point (`1.5x`) khi đạt đủ `staggerThreshold`.
3. **Raid Rewards Authority (`getEligibleRewardCharacterIds`):**
   - Chỉ cấp thưởng cho người chơi thật đang sống, online, không AFK, không phải Spectator, và có đóng góp thực tế (gây sát thương hoặc Parry).
4. **Raid Persistence & Restart Recovery (`WorldRoom.ts`, `GameSimulation.ts`):**
   - `defaultFloorRaidId` được scope theo phòng (`raid_floor_01_${instanceKey}`), tránh xung đột giữa các `WorldRoom`.
   - Chỉ đánh dấu `finalizedFloorRaidIds` **sau khi** PostgreSQL transaction commit thành công (kèm retry tối đa 3 lần khi lỗi DB).
   - Khi `WorldRoom.onCreate()` khởi động sau restart, đọc `FloorProgression` từ PostgreSQL: nếu `floor_01` đã `cleared`, giữ Raid ở trạng thái `DEFEATED`, không hồi sinh lại ở trạng thái `ACTIVE`.

### Kết quả kiểm thử HF3 & Regression

- **HF3 Suite (`scripts/verify-task020e-hf3-raid-authority.mjs`):** **6/6 PASS** (`docs/evidence/task020e/hf3_results.json`, `hf3_raid_boss_combat.png`).
- **HF2 Suite (`scripts/verify-task020e-hf2-raid-labyrinth.mjs`):** **6/6 PASS**.
- **HF1 Suite (`scripts/verify-task020e-hf1-hellmode-raid.mjs`):** **8/8 PASS**.
- **Build & Typecheck (`5/5` workspaces):** **PASS**.

---

## 9. Task 020-E-HF4 — Global Floor Raid Integrity & Real Boss Combat

- **Baseline:** `fdfad0b805c711f100ad7d2cd56a01b1f3fd2382`
- **Trạng thái:** **Chờ nghiệm thu**

### Các vấn đề đã khắc phục

1. **Attack Validation Order & `unlockedSkillIds` ([FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [SimEntities.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/SimEntities.ts), [GameSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/GameSimulation.ts)):**
   - Kiểm tra toàn bộ điều kiện (participant, sống, `LABYRINTH_BOSS_CHAMBER`, `unlockedSkillIds` từ DB, level, MP, cooldown, khoảng cách, hướng nhìn `rotY`) **trước** khi trừ MP, đặt cooldown hoặc gây sát thương.
   - Đánh sai hướng, ngoài tầm hoặc skill chưa mở khóa giữ nguyên 100% MP và cooldown.
2. **Strict Parry Validation (`triggerParryOrCounter`):**
   - Bắt buộc client gửi đúng `telegraphId` (`TELEGRAPH_ID_REQUIRED`); từ chối ID giả/hết hạn (`NO_PARRYABLE_TELEGRAPH`) và vị trí ngoài vùng AoE telegraph (`PARRY_OUT_OF_TELEGRAPH_ZONE`).
   - Giữ cơ chế 1-parry-per-telegraph (`ALREADY_PARRIED_TELEGRAPH`) và giảm 50% sát thương thực tế của đòn Telegraph.
3. **Global Floor Clear PostgreSQL Locking ([AuthoritativeGameplaySink.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/persistence/AuthoritativeGameplaySink.ts), [WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts)):**
   - Dùng `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` trên `floor_progressions` **trước** khi cấp bất kỳ EXP/Gold/Completion nào.
   - Chỉ một Raid thắng quyền Clear toàn máy chủ (`wonGlobalClear = true`); Raid thứ hai không cấp thưởng (`newlyRewardedCharacterIds = []`).
   - Tách Global Floor Clear khỏi danh sách reward: nếu Boss bị đánh bại mà `participantCharacterIds = []`, vẫn lưu `cleared = true` và mở `floor_2_unlocked = true`.
   - Đồng bộ `FLOOR_PROGRESSION_SYNC` và kết thúc Raid (`DEFEATED`) tới mọi `WorldRoom` đang hoạt động.
4. **Fail-Closed Startup Hydration & Live UI Zone Sync ([WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - `WorldRoom.onJoin()` chờ `floorProgressionInitPromise`; nếu PostgreSQL lỗi -> Fail Closed (`503 FLOOR_PROGRESSION_UNAVAILABLE`) và chặn `LABYRINTH_ENTER`/`RAID_*` (`FLOOR_PROGRESSION_NOT_READY`).
   - Sửa `LabyrinthRaidPanel.tsx` dùng `resolveLabyrinthZoneAt(playerPos.x, playerPos.z)` để cập nhật zone & nút `Strike Boss` ngay khi người chơi bước vào `LABYRINTH_BOSS_CHAMBER`.

### Kết quả kiểm thử HF4 & Benchmark 60s

- **HF4 Suite (`scripts/verify-task020e-hf4-global-raid.mjs`):** **4/4 PASS** ([hf4_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf4_results.json), [hf4_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf4_perf_60s.json), `hf4_real_boss_combat.png`, `hf4_real_boss_parry.png`):
  - `HF4-1`: Sai hướng / ngoài tầm / skill chưa mở khóa -> 0 MP & 0 cooldown bị mất.
  - `HF4-2`: Thiếu/giả `telegraphId` & ngoài vùng AoE bị từ chối; Parry hợp lệ giảm mult `1.6->0.8` và chặn replay.
  - `HF4-3`: 2 WorldRoom concurrent clear -> strictly `1/2` thắng & `1/2` nhận thưởng; empty reward list vẫn mở `floor2Unlocked = true`.
  - `HF4-4`: 2 Chrome GPU thật đi bộ qua Labyrinth vào Boss Chamber, bấm **Strike Boss** (`Boss HP 13466 -> 13465` trên cả 2 Client), bấm **Parry** (`Stagger: 1/3`), `0` console/page errors.
- **Benchmark Chrome 60 giây (`hf4_perf_60s.json`):** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` — **21.6 FPS avg** (khi chạy song song 2 Chrome GPU headless + API + Realtime + Vite dev trên cùng iGPU).
- **Regression:** **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.
- **Giới hạn còn lại:** `verify-task020e-vertical-slice.mjs` (viết trước HF1) chưa cập nhật chiến thuật cho Hell Mode `PACK_HUNTER` + Level Gap.

---

## 10. Task 020-E-HF5 — Skill-Based Boss Combat & Real Raid Completion

- **Baseline:** `6f44e61ec40a33f97729554c80b7f16fd766b987`
- **Trạng thái:** **Chờ nghiệm thu**

### Các nâng cấp đã triển khai

1. **Perfect Parry Window ([floorBossRaid.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/shared/src/combat/floorBossRaid.ts), [FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - Cấu hình cửa sổ Parry (`FLOOR_01_BOSS_PARRY_WINDOW`: `openBeforeImpactSeconds = 0.85`, `closeBeforeImpactSeconds = 0.0`).
   - Parry quá sớm (`remainingSeconds > 0.85`) trả `PARRY_TOO_EARLY`; quá muộn trả `NO_PARRYABLE_TELEGRAPH`.
   - `RaidTelegraphSnapshotDTO.parryWindowOpen` thông báo thời điểm mở cửa sổ Parry để UI hiển thị `Boss Windup (Wait)` -> `PARRY NOW!`.
   - Parry hợp lệ giảm 50% `damageMultiplier`, cộng Stagger và `+50` contribution score.
2. **3 Distinct Boss Phases (`FloorBossRaidSimulation.step`):**
   - **Phase 1 (`100% -> 65%`):** `vanguard_halberd_sweep` (bán kính `5.5m`, chu kỳ `4.2s`).
   - **Phase 2 (`65% -> 30%`):** luân phiên `iron_shield_bash` (`4.8m` nhắm vào người chơi gần nhất) và `vanguard_twin_cleave` (`6.5m`, chu kỳ `3.2s`).
   - **Phase 3 (`<= 30%` / Enraged):** `iron_cataclysm` (`8.5m`, parryable) kết hợp `crimson_aftershock` (`4.5m`, không thể parry — phải né, chu kỳ `2.4s` / `1.8s` khi Enrage).
3. **Scaling & Anti-Leech (`applyDamageToBoss`, `getEligibleRewardCharacterIds`):**
   - Công thức sát thương mới (`Math.max(Math.round(effectiveAtk * 0.25), Math.round(effectiveAtk - bossDef * 0.45))`) bảo đảm giữ chênh lệch `1P < 5P < 9P < 10P` mà không kẹt ở 1 HP.
   - Anti-Leech: yêu cầu thời gian tham gia tối thiểu (`5_000 ms`) và điểm đóng góp tối thiểu (`25` điểm từ Damage / Parry `+50` / Support `+30`).
4. **Performance Optimization ([LabyrinthSceneBuilder.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/world/LabyrinthSceneBuilder.ts)):**
   - Pool các Telegraph disc mesh thay vì tạo/hủy mỗi `200ms` và giữ đúng **2 PointLights** trong Tower Labyrinth.
   - `1-Chrome GPU 60s` (`hf5_perf_1chrome_60s.json`): `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` đạt **36.8 FPS avg** (tăng từ 21.6 FPS của HF4), `min = 6.3 FPS`, `heap = 221.02 MB`, `0` console/page errors.

### Kết quả kiểm thử HF5 & Regression

- **HF5 Suite (`scripts/verify-task020e-hf5-skill-raid.mjs`):** **5/5 PASS** ([hf5_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf5_results.json), [hf5_labyrinth_perf.png](file:///C:/Users/Admin/.gemini/antigravity/brain/f9759c7a-aa67-45a4-afd2-8b56e5d07077/../INFINITE-REALM-ONLINE/docs/evidence/task020e/hf5_labyrinth_perf.png)):
  - `HF5-1`: Perfect Parry early (`PARRY_TOO_EARLY`), valid (`0.65s`), late (`NO_PARRYABLE_TELEGRAPH`).
  - `HF5-2`: 3 Boss Phases độc lập (`P1`, `P2`, `P3`).
  - `HF5-3`: Anti-Leech loại 1-damage leecher & late joiner `<5s`, giữ damage & support contributor.
  - `HF5-4`: **10 tài khoản thật qua Colyseus** vào Labyrinth đánh bại Kaelen qua đủ Phase `1->2->3`, ghi `10` completion PostgreSQL, **`SIGKILL` Realtime Server** -> khởi động lại -> reconnect giữ nguyên `DEFEATED`, `bossHp=0`, `floor2Unlocked=true`, `RAID_JOIN` bị từ chối `RAID_NOT_ACTIVE`.
  - `HF5-5`: 1-Chrome GPU 60s benchmark `36.8 FPS avg`, `0` errors.
- **Regression:** **HF4 4/4 PASS**, **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.

---

## 11. Task 020-E-HF6 — Raid Roster Lock, Skill-Based Combat & Boss Enrage (`HP <= 50%`)

- **Baseline:** `0adc26e6388387ebc7114b81f191028d9ee61b2d`
- **Trạng thái:** **Chờ nghiệm thu**

### Các hệ thống đã hoàn thiện

1. **Raid Roster Lock (`LOBBY` -> `ACTIVE`) ([FloorBossRaidSimulation.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/simulation/FloorBossRaidSimulation.ts), [WorldRoom.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/rooms/WorldRoom.ts), [LabyrinthRaidPanel.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/LabyrinthRaidPanel.tsx)):**
   - Raid khởi tạo ở trạng thái `LOBBY`; khi `RAID_START` (hoặc đòn đánh hợp lệ đầu tiên), Server khóa danh sách `lockedParticipantIds` (`rosterLocked = true`) và tính Hidden Scaling đúng một lần.
   - Sau khi khóa, người mới gia nhập chỉ được đưa vào `Spectator` (`RAID_ROSTER_LOCKED`); disconnect/AFK/leave không làm giảm HP/chỉ số Boss; participant gốc reconnect khôi phục đúng slot cũ.
2. **Boss Enrage System (`HP <= 50%`) ([floorBossRaid.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/shared/src/combat/floorBossRaid.ts), `FloorBossRaidSimulation.ts`, [LabyrinthSceneBuilder.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/world/LabyrinthSceneBuilder.ts)):**
   - Khi Boss HP lần đầu giảm xuống `<= 50%` Max HP, Server kích hoạt `enraged = true` **đúng một lần** (`ENRAGE_TRANSITION` -> `CHASE`), tăng `ATK` (`1.35x`), `DEF` (`1.25x`), `Attack Speed` (`1.35x`) và `Movement Speed` (`1.45x`), kết hợp chính xác với Hidden Scaling.
   - Mở khóa `enraged_berserk_rush`, Boss chủ động truy đuổi mục tiêu trong Boss Chamber (`bossX, bossZ`), hiển thị `ENRAGE ACTIVATED` trên HUD và Aura đỏ + xung phát sáng trên Kaelen 3D.
3. **PostgreSQL Enrage & Roster Lock Persistence ([schema.prisma](file:///C:/Projects/INFINITE-REALM-ONLINE/packages/database/prisma/schema.prisma), [AuthoritativeGameplaySink.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/realtime/src/persistence/AuthoritativeGameplaySink.ts)):**
   - Bổ sung bảng `floor_boss_raid_states` (`FloorBossRaidState`) lưu `status`, `bossHp`, `bossMaxHp`, `bossPhase`, `enrageTriggered`, `rosterLocked`, `lockedParticipantIds`, `bossX`, `bossZ`, `aiState`.
   - Khi `WorldRoom.onCreate()` khởi động lại sau `SIGKILL`, tự động khôi phục đúng trạng thái Enrage và Roster Lock.

### Kết quả kiểm thử HF6 & Benchmark 60s

- **HF6 Suite (`scripts/verify-task020e-hf6-enrage-raid.mjs`):** **4/4 PASS** ([hf6_results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_results.json), [hf6_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_perf_60s.json), [hf6_enrage_raid_e2e.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_enrage_raid_e2e.png)):
  - `HF6-1`: 1P đánh Boss xuống 50% HP, 9 người mới vào đều bị ép Spectator, Boss HP không đổi (`7200`), reconnect giữ đúng slot.
  - `HF6-2`: `51% HP` chưa Enrage, `<= 50% HP` kích hoạt Enrage đúng 1 lần (`ATK 78->105`, `DEF 30->38`, `Spd 3.2->4.64`), truy đuổi mục tiêu (`z 76->67.6`).
  - `HF6-3`: Enrage & Roster Lock lưu PostgreSQL và khôi phục sau `SIGKILL` Realtime Server (`hp=6678/14400`), người thứ 3 vào bị chặn `RAID_ROSTER_LOCKED`.
  - `HF6-4`: 2 Chrome GPU thật `Start Raid` + `Strike Boss` (`13466->13460` đồng bộ 2 Client), `0` lỗi console/page.
- **Benchmark Chrome 60s (2-Chrome đồng thời trên Intel UHD):** `avg = 30.2 FPS`, `1% low = 16 FPS`, `p99 = 62.5 ms` ([hf6_perf_60s.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task020e/hf6_perf_60s.json)).
- **Regression:** **HF5 5/5 PASS**, **HF4 4/4 PASS**, **HF3 6/6 PASS**, **HF2 6/6 PASS**, **HF1 8/8 PASS**, **Build & Typecheck 5/5 PASS**.
- **Ghi chú trung thực về test:** 10-player scaling (`HF5-4`) sử dụng 10 client Colyseus tự động với 10 tài khoản/Character ID độc lập (không phải 10 người chơi thật).
