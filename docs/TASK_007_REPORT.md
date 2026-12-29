# TASK 007 REPORT — ENEMY & COMBAT FRAMEWORK

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn chính thức:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử:** Windows 11 (64-bit), Node.js `v24.22.1`, npm `11.19.1`, React `19.3.1`, TypeScript `7.1.2`, Vite `8.4.6`, Babylon.js `9.40.0`, Zustand `5.1.1`, Chrome GPU (`ANGLE Intel(R) UHD Graphics D3D11`, `1280×800`)
- **Trạng thái:** Đã hoàn thiện, kiểm thử đủ **32/32 hạng mục PASS** — **Chờ Game Director nghiệm thu**

---

## 1. Kiến trúc hệ thống Enemy & Combat

Hệ thống được tổ chức thành 2 module tách biệt, tích hợp vào `GameEngine`, `CharacterController`, `CharacterAnimator`, `InputManager` và `useGameStore` hiện có mà không tạo `GameEngine`/`InputManager` thứ hai hay viết lại hệ thống cũ:

```text
apps/web/src/game/
├── enemy/
│   ├── types/Enemy.types.ts         # EnemyType, EnemyAIState (7 states), EnemyConfig, IEnemyModel, IEnemyNetworkSyncAdapter
│   ├── config/EnemyConfig.ts        # Data-driven registry: 3 Forest Wolf tại OUTSKIRTS + territoryBounds
│   ├── models/EnemyModelFactory.ts  # Shared EnemyMaterialPalette + ProceduralForestWolfModel (articulated quadruped + hit flash)
│   ├── EnemyHealth.ts               # EnemyHealth (clamped >= 0) + 3D Billboard EnemyHealthBar (ẩn khi DEAD, >20m, hoặc bị tường che)
│   ├── EnemyAIController.ts         # 7-state FSM (IDLE/PATROL/CHASE/ATTACK/HURT/DEAD/RETURN) + collision + cooldown + leash
│   ├── EnemyEntity.ts               # Thực thể quái vật kết nối model, HP, health bar, AI, hit flash và respawn
│   ├── EnemySpawner.ts              # Quản lý bộ đếm hồi sinh (8s)
│   └── EnemyManager.ts              # Spawn không trùng ID, update AI/spawner, dispose sạch 0 mesh/material
└── combat/
    ├── Combat.types.ts              # PlayerHealthSnapshot, DamageCalculationInput/Result, CombatHUDState, ICombatAuthority
    ├── DamageCalculator.ts          # Tính sát thương thuần (tách khỏi UI, tái sử dụng cho server-authoritative về sau)
    ├── PlayerHealth.ts              # HP người chơi (100/100, không âm, chuyển DEAD khi = 0, chưa tự hồi sinh)
    ├── CombatEffects.ts             # Shared-material VFX (slash arc, hit impact, death burst, respawn shimmer) tự dispose
    └── CombatManager.ts             # Đánh thường (LMB/J), cooldown 0.55s, range/facing/wall-LOS, target HUD & combat log
```

### Kiến trúc sẵn sàng Multiplayer
- Mọi tính toán sát thương nằm trong `DamageCalculator` thông qua interface `ICombatAuthority` (`mode: "client-prototype"` hiện tại, sẵn sàng chuyển sang `"server-authoritative"` khi đồng bộ Colyseus ở các Task sau).
- UI (`GameHUD.tsx`) chỉ đọc snapshot từ `useGameStore`, **không bao giờ trực tiếp sửa HP của enemy hay player**.
- Không giả lập đồng bộ multiplayer enemy/combat trong Task 007.

---

## 2. Cấu hình Quái vật đầu tiên — Forest Wolf (`OUTSKIRTS`)

| ID | Tên | Loại | Khu vực | Vị trí Spawn `(X, Y, Z)` | HP | Damage | Walk / Run | Detection / Attack | Cooldown / Leash / Respawn |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `enemy_forest_wolf_001` | Forest Wolf | `BEAST` | `OUTSKIRTS` | `(7.5, 0.0, 50.5)` | `100` | `10` | `2.5` / `4.5 m/s` | `9.0m` / `1.8m` | `1.35s` / `16.0m` / `8.0s` |
| `enemy_forest_wolf_002` | Forest Wolf | `BEAST` | `OUTSKIRTS` | `(-6.8, 0.0, 60.0)` | `100` | `10` | `2.5` / `4.5 m/s` | `9.0m` / `1.8m` | `1.35s` / `16.0m` / `8.0s` |
| `enemy_forest_wolf_003` | Forest Wolf | `BEAST` | `OUTSKIRTS` | `(18.0, 0.0, 57.0)` | `100` | `10` | `2.5` / `4.5 m/s` | `9.0m` / `1.8m` | `1.35s` / `16.0m` / `8.0s` |

Cả 3 cá thể có `territoryBounds` giới hạn trong `OUTSKIRTS` (`x ∈ [-48, 48], z ∈ [35.5, 68.5]`) kết hợp `GroundPhysics.resolveHorizontalCollisions`, đảm bảo không bao giờ xuyên tường, xuyên cây/đá hoặc đuổi vượt vào `STARTING_CITY`.

---

## 3. AI State Machine & Combat Flow

### Enemy AI State Machine (7 trạng thái)
1. **`IDLE`**: đứng quan sát (`1.6–3.2s`); nếu người chơi còn sống tiến vào `<= 9m` với tầm nhìn không bị tường che (`hasLineOfSightXZ`) -> chuyển **`CHASE`**; hết thời gian chờ -> chuyển **`PATROL`**.
2. **`PATROL`**: đi bộ (`2.5 m/s`) tới điểm tuần tra ngẫu nhiên trong `patrolRadius` quanh spawn; liên tục kiểm tra phát hiện người chơi.
3. **`CHASE`**: chạy (`4.5 m/s`) đuổi theo người chơi; nếu vào tầm `<= 1.8m` -> **`ATTACK`**; nếu người chơi chết, ra ngoài `territoryBounds` hoặc vượt `returnDistance = 16m` -> **`RETURN`**.
4. **`ATTACK`**: xoay mặt về phía người chơi, chỉ tung đòn khi `attackCooldownTimer <= 0` (`1.35s`), tuyệt đối không đánh mỗi frame.
5. **`HURT`**: bật hit-flash đỏ/trắng + giật lùi `0.32s` khi nhận sát thương, sau đó tiếp tục **`CHASE`** hoặc **`RETURN`**.
6. **`DEAD`**: khi HP về `0`, dừng hoàn toàn AI (không di chuyển, không tấn công), phát animation ngã đổ & ẩn xác sau `1.4s`; `EnemySpawner` đếm ngược `8.0s` rồi hồi sinh đầy `100/100 HP` về **`IDLE`**.
7. **`RETURN`**: chạy về `spawnPosition`, hồi đầy HP khi về tới nhà và chuyển **`IDLE`**.

### Combat Flow
- **Input:** Nhấn chuột trái nhanh trên canvas (`pointerdown -> pointerup` dịch chuyển `< 6px`, không xung đột kéo xoay camera `ArcRotateCamera`) hoặc phím `J`.
- **Xác thực đòn đánh:** Chặn nếu nhân vật đang `DEAD`, đang mở hộp thoại NPC (`isActionBlocked`) hoặc chưa hết `cooldown = 0.55s`.
- **Kiểm tra trúng đòn:** Kiểm tra tầm đánh (`2.9m + colliderRadius`), góc mặt hướng về mục tiêu (`dot >= 0.25`), và đường nhìn không bị tường chắn (`hasLineOfSightXZ`).
- **Phản hồi:** Tính sát thương qua `DamageCalculator` (`25` damage/đòn), cập nhật HP & trạng thái `HURT`/`DEAD`, kích hoạt procedural animation (`ATTACK` / `HURT` / `DEAD`), hiệu ứng VFX (slash/hit/death/respawn), thanh HP 3D trên đầu quái, thanh Target HUD và Combat Feedback log.

---

## 4. Danh sách file tạo mới và chỉnh sửa

### File tạo mới
1. `apps/web/src/game/enemy/types/Enemy.types.ts`
2. `apps/web/src/game/enemy/config/EnemyConfig.ts`
3. `apps/web/src/game/enemy/models/EnemyModelFactory.ts`
4. `apps/web/src/game/enemy/EnemyHealth.ts`
5. `apps/web/src/game/enemy/EnemyAIController.ts`
6. `apps/web/src/game/enemy/EnemyEntity.ts`
7. `apps/web/src/game/enemy/EnemySpawner.ts`
8. `apps/web/src/game/enemy/EnemyManager.ts`
9. `apps/web/src/game/combat/Combat.types.ts`
10. `apps/web/src/game/combat/DamageCalculator.ts`
11. `apps/web/src/game/combat/PlayerHealth.ts`
12. `apps/web/src/game/combat/CombatEffects.ts`
13. `apps/web/src/game/combat/CombatManager.ts`
14. `docs/TASK_007_REPORT.md`
15. `docs/evidence/task007/*.png` (6 ảnh bằng chứng gameplay thực tế)

### File chỉnh sửa
1. `apps/web/src/game/character/CharacterAnimator.ts` — bổ sung procedural combat overlay (`ATTACK`, `HURT`, `DEAD`) giữ nguyên 5 trạng thái di chuyển cũ.
2. `apps/web/src/game/character/CharacterController.ts` — tách khóa `dialogueLocked` và `deadLocked`, thêm `setDead()`, `triggerAttackAnim()`, `triggerHurtAnim()`.
3. `apps/web/src/game/input/InputManager.ts` — bổ sung left-click tap trên canvas & phím `J` (`consumeAttackPress()`) trên cùng `InputManager` duy nhất.
4. `apps/web/src/game/engine/GameEngine.ts` — tích hợp `EnemyManager`, `PlayerHealth`, `CombatEffects`, `CombatManager` vào render loop & `dispose()`.
5. `apps/web/src/stores/useGameStore.ts` — thêm `combat: CombatHUDState` và `enemyCount`.
6. `apps/web/src/components/GameCanvas.tsx` — đồng bộ `onCombatChange` và `enemyCount` ra store.
7. `apps/web/src/components/GameHUD.tsx` — thêm Player HP bar, Enemy Target HP bar, Dead banner, Combat Feedback log, phím `LMB / J` và thông số Debug.
8. `apps/web/src/index.css` — bổ sung style Anime Fantasy cho các thành phần HUD chiến đấu.
9. `docs/DEVELOPMENT_STATUS.md` — đồng bộ Task 006 thành `Completed / Accepted` và ghi nhận Task 007.
10. `README.md` — cập nhật trạng thái, điều khiển và gallery ảnh chụp Task 007.

---

## 5. Ảnh chụp gameplay thực tế (`docs/evidence/task007/`)

### 1. Phát hiện Forest Wolf tại `OUTSKIRTS` (`CHASE` — `145 FPS`)
![Outskirts Wolf Spotted](evidence/task007/01_outskirts_wolf_spotted.png)

### 2. Quái vật tấn công & Người chơi nhận sát thương (`90/100 HP`, Hit VFX)
![Wolf Attack & Player Damaged](evidence/task007/02_wolf_aggro_and_damage.png)

### 3. Người chơi đánh thường (`LMB`) -> Quái chuyển `HURT`, HP giảm còn `25/100`
![Player Attack & Wolf HP Drop](evidence/task007/03_player_attack_wolf_hp_drop.png)

### 4. Quái vật hết HP (`0/100`, `DEAD`) kèm hiệu ứng tử vong
![Wolf Defeated](evidence/task007/04_wolf_defeated.png)

### 5. Quái vật hồi sinh sau 8 giây (`100/100 HP`, `144 FPS`)
![Wolf Respawned](evidence/task007/05_wolf_respawned.png)

### 6. Người chơi hết HP (`0/100`, trạng thái `DEAD`) & Quái quay về (`RETURN`)
![Player Dead State](evidence/task007/06_player_dead_state.png)

---

## 6. Kết quả kiểm thử (32/32 PASS)

Thực thi thực tế qua `npm run typecheck`, `npm run build`, `verify_task007_unit.mjs` (Babylon `NullEngine`) và `verify_task007_e2e.mjs` (Chrome GPU D3D11 tại `http://localhost:5173`):

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| --- | --- | --- | --- |
| 1 | Build 4/4 workspace | **PASS** | `npm run build` exit code `0` (`shared`, `api`, `realtime`, `web` — Vite `1.45s`) |
| 2 | Typecheck 4/4 workspace | **PASS** | `npm run typecheck` exit code `0` cả 4 workspace |
| 3 | Enemy spawn đúng vị trí | **PASS** | 3 Forest Wolf tại `(7.5, 50.5)`, `(-6.8, 60.0)`, `(18.0, 57.0)` trong `OUTSKIRTS` |
| 4 | Không tạo enemy trùng ID | **PASS** | Tiêm trùng `enemy_forest_wolf_001` bị từ chối; reload giữ nguyên `60` mesh / `3` enemy |
| 5 | Enemy `IDLE` | **PASS** | Trạng thái khởi tạo `IDLE` kèm breathing & quan sát |
| 6 | Enemy phát hiện người chơi | **PASS** | Phát hiện trong tầm `9m` có đường nhìn mở |
| 7 | Enemy `CHASE` | **PASS** | Đuổi theo ở `4.5 m/s` (ảnh `01`) |
| 8 | Enemy `ATTACK` | **PASS** | Vào tầm `<= 1.8m` chuyển `ATTACK`, tuân thủ cooldown `1.35s` (ảnh `02`) |
| 9 | Enemy không xuyên tường | **PASS** | Đặt tường chắn giữa sói và người chơi -> sói bị chặn và đòn đánh không xuyên tường |
| 10 | Enemy quay về vị trí ban đầu | **PASS** | Người chơi thoát khỏi phạm vi/chết -> sói chuyển `RETURN` về `spawnPosition` -> `IDLE` (ảnh `06` + unit test) |
| 11 | Người chơi đánh thường | **PASS** | Click chuột trái (`LMB`) trên canvas trúng mục tiêu trước mặt (ảnh `03`) |
| 12 | Kiểm tra attack cooldown | **PASS** | Đánh liên tiếp trong `< 0.55s` bị chặn với `reason: "COOLDOWN"` |
| 13 | Damage tính đúng | **PASS** | `DamageCalculator`: `25` sát thương cơ bản, `20` khi defense `10`, tối thiểu `1` |
| 14 | HP enemy giảm đúng | **PASS** | Giảm chính xác `100 -> 75 -> 50 -> 25 -> 0` (ảnh `03`, `04`) |
| 15 | Enemy chuyển `HURT` | **PASS** | Chuyển `HURT` + hit-flash khi trúng đòn (ảnh `03`) |
| 16 | Enemy chết khi HP bằng 0 | **PASS** | Chuyển `DEAD`, ngã đổ, death VFX & ẩn xác sau `1.4s` (ảnh `04`) |
| 17 | Enemy không tiếp tục tấn công khi chết | **PASS** | `deadStrikes === 0` suốt 40 tick khi đứng sát xác sói |
| 18 | Enemy hồi sinh đúng thời gian | **PASS** | Chưa hồi sinh ở `7.5s`, hồi sinh đầy `100/100 HP` sau `8.0s` (ảnh `05` + unit test) |
| 19 | Player nhận sát thương | **PASS** | Nhận `-10 HP` mỗi đòn từ Forest Wolf (`100 -> 90 -> ... -> 0`) (ảnh `02`, `06`) |
| 20 | Player HP không âm | **PASS** | Nhận `999` sát thương vẫn kẹp chặt tại `0` |
| 21 | Player chuyển `DEAD` khi HP bằng 0 | **PASS** | `playerLifeState === "DEAD"`, hiện banner `DEAD`, khóa di chuyển & tấn công (ảnh `06`) |
| 22 | Player HP bar hoạt động | **PASS** | Thanh HP top-left cập nhật tức thì từ `100/100` xuống `0/100` |
| 23 | Enemy HP bar hoạt động | **PASS** | Cả thanh HP 3D trên đầu sói lẫn Enemy Target HUD đồng bộ chính xác |
| 24 | NPC Aeliana vẫn hoạt động | **PASS** | Prompt `[E] Tương tác` & hội thoại Aeliana mở/đóng bình thường |
| 25 | Blacksmith và Scholar vẫn hoạt động | **PASS** | Prompt cả hai NPC hoạt động bình thường |
| 26 | Cả 4 zone cũ vẫn hoạt động | **PASS** | `STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE` đều PASS |
| 27 | Character movement và 5 animation cũ không bị hỏng | **PASS** | Đủ 5 trạng thái `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL` |
| 28 | Camera không bị lỗi | **PASS** | Kéo chuột xoay camera bình thường, không bị click tấn công cản trở |
| 29 | Collision không bị lỗi | **PASS** | Va chạm đài phun nước & địa hình hoạt động chuẩn |
| 30 | Multiplayer Test Panel không bị lỗi | **PASS** | Mở `MP Test` và quay lại 3D World sạch sẽ, không lỗi |
| 31 | Không có console error | **PASS** | `consoleErrors: 0` |
| 32 | Không có unhandled exception | **PASS** | `pageErrors: 0` |

---

## 7. Hiệu năng & Thông số Scene (Chrome GPU D3D11)

| Chỉ số | Trước Task 007 (Task 006) | Sau Task 007 (3 Enemy + 3D HP Bars + VFX) |
| --- | --- | --- |
| **FPS trung bình (trong combat)** | `140.8 FPS` | `137.8 FPS` (`118–147 FPS`, đứng tại Outskirts `144–145 FPS`) |
| **Mesh count** | `492` | `552` (`+60` mesh cho 3 Forest Wolf & 3 thanh HP 3D; VFX tự dispose sau 0.22–0.55s) |
| **Collider count** | `108` | `108` |
| **Active NPCs / Enemies** | `3 / 0` | `3 / 3` |
| **Console Errors / Exceptions** | `0 / 0` | `0 / 0` |

---

## 8. Giới hạn còn tồn tại

1. **Mô hình & Animation ở mức Procedural Prototype:** Forest Wolf được dựng từ procedural quadruped meshes với animation đi/chạy/vồ/bị đánh/ngã bằng transform pivot (không phải asset `.glb/.gltf` skeletal rig chất lượng cao); đã bọc sau `IEnemyModel` để thay thế về sau.
2. **Combat chạy phía client (Prototype):** Đã tách `DamageCalculator` và `ICombatAuthority`, chưa đồng bộ enemy/combat server-authoritative qua Colyseus (đúng giới hạn Mục 11 & 13).
3. **Chưa có hồi sinh nhân vật (Player Respawn):** Khi Player về `0 HP` sẽ giữ nguyên trạng thái `DEAD` cho tới khi tải lại trang (đúng yêu cầu Mục 7).
4. **Chưa có Boss, Skill, Inventory, Loot, Quest hay Dungeon gameplay** (đúng giới hạn Mục 13).

---

**Đã hoàn thành Task 007 — dừng lại và chờ Game Director kiểm tra & nghiệm thu.**
