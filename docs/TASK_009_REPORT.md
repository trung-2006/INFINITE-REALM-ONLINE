# INFINITE REALM ONLINE — TASK 009 REPORT
## SKILL SYSTEM & ACTIVE ABILITIES

- **Ngày hoàn thành:** 2026-12-29
- **Đường dẫn dự án:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Môi trường kiểm thử:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · React `19.3.1` · TypeScript `7.1.2` · Vite `8.4.6` · Babylon.js `9.40.0` · Zustand `5.1.1` · Chrome GPU (`ANGLE Intel(R) UHD Graphics Direct3D11`, `1280×800`)
- **Trạng thái kiểm thử:** **34/34 PASS** · `npm run typecheck` (4/4 workspace PASS) · `npm run build` (4/4 workspace PASS) · **0** Console Error · **0** Unhandled Exception

---

## 1. Kiến trúc Skill System

Hệ thống kỹ năng được xây dựng thành module độc lập tại `apps/web/src/game/skills/`, tách biệt hoàn toàn giữa cấu hình dữ liệu, quản lý tài nguyên MP, cooldown, chọn mục tiêu, đường đạn projectile, hiệu ứng 3D VFX và giao diện React HUD.

```text
InputManager (Phím 1 / 2 / 3 / 4 — edge-triggered)
        │  hoặc click ô kỹ năng trên SkillHotbar (command qua Zustand)
        ▼
GameEngine (1 render loop duy nhất)
        │
        ▼
SkillManager  ──► ISkillExecutionAuthority (ClientSkillExecutionAuthority — seam cho Server Authority)
  ├── SkillConfig.ts           (4 định nghĩa kỹ năng data-driven + cấu hình MP & buff)
  ├── SkillResource.ts         (Quản lý MP độc lập với PlayerHealth, regen theo dt)
  ├── SkillCooldownManager.ts  (Theo dõi cooldown từng skill & tick 1 lần/frame)
  ├── SkillTargeting.ts        (Quạt trước mặt, đơn mục tiêu có LOS, vòng tròn AoE, tự buff)
  ├── SkillProjectile.ts       (Projectile 18 m/s cho Arcane Bolt, va chạm tường & mục tiêu)
  ├── SkillEffectFactory.ts    (Shared materials + Procedural VFX tự dispose sau khi hết hạn)
  └── CombatManager.applySkillHitOnEnemy(...)
        └── ICombatAuthority / DamageCalculator (STR + DEX Crit x2 + Battle Focus +50%)
              └── EnemyEntity.claimKillReward() -> ProgressionManager (không thưởng EXP trùng)
        │
        ▼ (Immutable SkillHUDState snapshot)
useGameStore (Zustand) ──► GameHUD (MP Bar) & SkillHotbar (4 ô kỹ năng, lock, CD, buff, toast)
```

### Nguyên tắc bảo toàn & ranh giới kiến trúc
- Không tạo `GameEngine`, `InputManager` hay `CombatManager` thứ hai.
- React UI **chỉ đọc snapshot** (`skills: SkillHUDState`) và gửi lệnh `requestCastSkill(slot)` — không tự trừ MP, không tự đặt cooldown, không trực tiếp sửa HP quái vật.
- Giữ nguyên toàn bộ công thức Level/EXP/STR/VIT/AGI/DEX của Task 008 và cơ chế Combat/Enemy/NPC/World của Task 003–007.
- Chuẩn bị interface `ISkillExecutionAuthority` và `ClientSkillExecutionAuthority` để nâng cấp lên server-authoritative skill execution trên Colyseus ở các task multiplayer sau (không giả vờ đã đồng bộ multiplayer trong Task 009).

---

## 2. Danh sách file tạo mới và chỉnh sửa

### File tạo mới (9 file)

| STT | Đường dẫn | Trách nhiệm |
| --- | --- | --- |
| 1 | `apps/web/src/game/skills/types/Skill.types.ts` | Định nghĩa đầy đủ types/interfaces cho Skill, MP, Cooldown, Buff, Targeting, Validation, HUD snapshot & `ISkillExecutionAuthority` |
| 2 | `apps/web/src/game/skills/config/SkillConfig.ts` | Cấu hình MP (`100/100`, `5 MP/s`) và 4 kỹ năng chính thức (`Crescent Slash`, `Arcane Bolt`, `Whirlwind`, `Battle Focus`) |
| 3 | `apps/web/src/game/skills/SkillResource.ts` | Quản lý MP độc lập với `PlayerHealth`, kẹp `[0, maxMp]`, hồi MP theo `dt` 1 lần/frame và dừng khi `DEAD` |
| 4 | `apps/web/src/game/skills/SkillCooldownManager.ts` | Quản lý thời gian hồi chiêu riêng từng kỹ năng, ngăn kích hoạt lặp |
| 5 | `apps/web/src/game/skills/SkillTargeting.ts` | Chọn mục tiêu hợp lệ (hình quạt `3.5m`, đơn mục tiêu hướng bắn `14m`, bán kính `4m`), tích hợp kiểm tra tường LOS và lọc enemy `DEAD` |
| 6 | `apps/web/src/game/skills/SkillEffectFactory.ts` | Tạo và tự động `dispose()` hiệu ứng 3D (Crescent Arc, Arcane Bolt Impact, Whirlwind Ring, Battle Focus Aura) dùng shared materials |
| 7 | `apps/web/src/game/skills/SkillProjectile.ts` | Quản lý đạn phép `Arcane Bolt` bay `18 m/s`, kiểm tra va chạm tường theo bước ngắn (sub-stepping), va chạm quái vật & tự hủy hết tầm |
| 8 | `apps/web/src/game/skills/SkillManager.ts` | Bộ điều phối toàn bộ quy trình kiểm tra 10 điều kiện, tiêu hao MP, cooldown, buff, projectile, VFX và phát snapshot |
| 9 | `apps/web/src/components/SkillHotbar.tsx` | Giao diện Skill Hotbar 4 ô Anime Fantasy MMORPG với 4 icon riêng biệt, phím `1–4`, MP cost, overlay khóa Level/CD/thiếu MP, timer buff & toast |

### File chỉnh sửa (7 file mã nguồn + 3 file tài liệu)

| STT | Đường dẫn | Nội dung chỉnh sửa |
| --- | --- | --- |
| 1 | `apps/web/src/game/combat/CombatManager.ts` | Thêm `setDamageBonusMultiplier` / `getDamageBonusMultiplier`, `pushSystemEvent`, `applySkillHitOnEnemy(...)` thống nhất qua `ICombatAuthority` và `claimKillReward()` |
| 2 | `apps/web/src/game/input/InputManager.ts` | Tích hợp phím `Digit1`–`Digit4` edge-triggered (`consumeSkillSlotPress()`), không lặp khi giữ phím, tự reset khi `blur` / `visibilitychange` |
| 3 | `apps/web/src/game/engine/GameEngine.ts` | Khởi tạo, cập nhật `skillManager.update(dt, pos)` 1 lần/frame, nối phím `1–4` & `castSkillBySlot()`, và `dispose()` đầy đủ |
| 4 | `apps/web/src/stores/useGameStore.ts` | Bổ sung `skills: SkillHUDState`, `pendingSkillCast`, `requestCastSkill`, `clearPendingSkillCast` |
| 5 | `apps/web/src/components/GameCanvas.tsx` | Kết nối `onSkillsChange` và gửi command `pendingSkillCast` từ UI sang `GameEngine` |
| 6 | `apps/web/src/components/GameHUD.tsx` | Bổ sung thanh **MP Bar** vào khung nhân vật góc trên trái, gắn `<SkillHotbar />` và hướng dẫn phím `1–4 Kỹ năng` |
| 7 | `apps/web/src/index.css` | Thiết kế CSS cho MP Bar, Skill Hotbar, Active Buff Pill, Feedback Toast; căn chỉnh lại `.status-panel` (`top: 244px`) và `.hud-npc-prompt` (`bottom: 168px`) để không chồng lấn |
| 8 | `docs/TASK_009_REPORT.md` | Báo cáo nghiệm thu Task 009 (file này) |
| 9 | `docs/DEVELOPMENT_STATUS.md` | Đồng bộ Task 008 -> `Completed / Accepted`, cập nhật Task 009 -> `Chờ nghiệm thu` |
| 10 | `README.md` | Cập nhật trạng thái Task 001 → Task 009, phím điều khiển `1–4` và gallery ảnh bằng chứng |

---

## 3. Công thức MP & Cấu hình 4 Kỹ năng

### A. Hệ thống MP (`SkillResource.ts`)
- **Max MP:** `100` (không thêm thuộc tính `INT` trong Task 009).
- **Current MP khởi tạo:** `100`.
- **Tốc độ hồi MP:** `5 MP / giây`.
- **Công thức hồi theo frame:** `currentMp = min(maxMp, currentMp + 5 * dt)` khi `isAlive === true` và `dt > 0`.
- **Giới hạn an toàn:**
  - MP luôn nằm trong đoạn `[0, 100]`.
  - Khi nhân vật `DEAD`: dừng hồi MP hoàn toàn.
  - Chỉ gọi `regenerate(dt)` đúng 1 lần mỗi frame trong `GameEngine` render loop.
  - Kỹ năng thất bại ở bất kỳ bước kiểm tra nào **không tiêu hao MP** và **không bắt đầu cooldown**.

### B. Cấu hình 4 kỹ năng (`SkillConfig.ts`)

| Phím | ID | Tên | Icon | Unlock Lv | MP Cost | Cooldown | Phạm vi / Tốc độ / Thời lượng | Sát thương / Hiệu ứng | Mục tiêu & VFX |
| :---: | --- | --- | :---: | :---: | :---: | :---: | --- | --- | --- |
| `1` | `skill_crescent_slash` | **Crescent Slash** | `☽` | `1` | `20` | `5s` | Tầm `3.5m`, hình quạt trước mặt (`130°`) | `1.8 × attackDamage` | Tất cả quái hợp lệ trong hình quạt (có kiểm tra tường LOS); lưỡi kiếm năng lượng hình cung màu xanh ngọc |
| `2` | `skill_arcane_bolt` | **Arcane Bolt** | `✦` | `2` | `15` | `4s` | Tầm `14m`, tốc độ đạn `18 m/s` | `1.4 × attackDamage` | 1 mục tiêu hợp lệ theo hướng bắn; quả cầu + đuôi năng lượng xanh dương, va chạm tường sẽ nổ hủy và không xuyên tường |
| `3` | `skill_whirlwind` | **Whirlwind** | `❂` | `3` | `35` | `9s` | Bán kính `4m` xung quanh nhân vật | `1.1 × attackDamage` | Tất cả quái hợp lệ trong bán kính `4m` (có kiểm tra tường LOS); vòng chém năng lượng tím xoay quanh nhân vật |
| `4` | `skill_battle_focus` | **Battle Focus** | `⚔` | `5` | `30` | `20s` | Hiệu lực `8s` | `+50%` sát thương (`multiplier = 1.5`), **không cộng dồn** | Tự thân (không cần mục tiêu); aura vàng kim xoay quanh nhân vật + hiển thị đồng hồ buff trên HUD |

---

## 4. Targeting Logic, Damage Integration & VFX Lifecycle

### A. Kiểm tra điều kiện & Targeting (`SkillManager.ts` + `SkillTargeting.ts`)
Trước khi cho phép thi triển, `SkillManager` kiểm tra tuần tự 10 điều kiện:
1. Nhân vật còn sống (`!playerHealth.isDead()`).
2. Không bị khóa hành động (không đang mở hội thoại NPC `activeDialogue` và `actionBlocked === false`).
3. Nhân vật đã đạt `level >= skill.unlockLevel`.
4. `cooldownManager.isReady(skill.id)` (`remaining <= 0`).
5. `mpResource.hasEnough(skill.mpCost)`.
6. Kiểm tra mục tiêu hợp lệ theo loại kỹ năng:
   - **Crescent Slash:** Lọc tất cả quái còn sống trong khoảng cách `<= 3.5m`, nằm trong góc hình quạt phía trước nhân vật và **không bị che khuất bởi tường** (`GroundPhysics.hasLineOfSight`).
   - **Arcane Bolt:** Chọn mục tiêu ưu tiên gần nhất trong hướng nhìn/hướng bắn (`<= 14m`, có LOS) để lấy hướng bay chuẩn; đạn bay vật lý ở `18 m/s` với sub-stepping chống xuyên tường (`GroundPhysics.resolveHorizontalCollision` / LOS) và chỉ gây sát thương cho quái sống đầu tiên chạm phải, tự hủy khi chạm tường hoặc hết tầm `14m`.
   - **Whirlwind:** Lọc tất cả quái còn sống trong bán kính `<= 4.0m` quanh nhân vật và có LOS (không xuyên tường).
   - **Battle Focus:** Không yêu cầu mục tiêu; nếu buff đang kích hoạt, không cộng dồn hệ số sát thương (`1.5×` giữ nguyên, chỉ làm mới thời gian theo quy tắc non-stacking nếu cooldown đã hết).
7. Nếu kiểm tra thất bại: trả `SkillCastResult { ok: false, reason, message }`, phát thông báo đỏ lên HUD, **0 MP bị trừ** và **0 giây cooldown**.

### B. Tích hợp sát thương (`CombatManager.ts` + `DamageCalculator.ts`)
- Mọi đòn kỹ năng gây sát thương đều đi qua `CombatManager.applySkillHitOnEnemy(...)` -> `ICombatAuthority.resolveDamage(...)`:
  - `baseDamage = progression.getDerivedStats().attackDamage` (đã bao gồm `STR`).
  - `effectiveMultiplier = skill.damageMultiplier * combatManager.getDamageBonusMultiplier()` (với `Battle Focus` active = `1.5`, bình thường = `1.0`).
  - `critChance = progression.getDerivedStats().critChance` (từ `DEX`, tối đa `50%`).
  - Khi chí mạng: nhân thêm `critMultiplier = 2.0`, hiện hiệu ứng Critical Hit vàng và log `CRIT!`.
- Khi HP quái về `0`, gọi `enemy.claimKillReward()` (cơ chế một lần duy nhất cho mỗi chu kỳ sống của quái) để cộng EXP cho `ProgressionManager` — đảm bảo **không bao giờ thưởng EXP hai lần** và **không thưởng EXP nếu quái chưa chết**.

### C. Vòng đời VFX & tối ưu hiệu năng (`SkillEffectFactory.ts` + `SkillProjectile.ts`)
- Dùng chung `StandardMaterial` (shared materials) cho từng nhóm màu năng lượng để tránh tạo material mới mỗi lần cast.
- Mọi hiệu ứng tức thời (`Crescent Slash` ~`0.35s`, `Whirlwind` ~`0.45s`, `Arcane Bolt` impact burst ~`0.28s`) được theo dõi trong mảng `activeEffects` và tự động gọi `mesh.dispose()` ngay khi `elapsed >= duration`.
- `Battle Focus` aura gắn với nhân vật trong đúng `8.0s`, tự ẩn/hủy khi hết buff, khi nhân vật chết hoặc khi scene `dispose()`.
- Toàn bộ tài nguyên (`SkillManager.dispose()`, `SkillEffectFactory.dispose()`, `SkillProjectile.dispose()`) được dọn sạch khi component unmount -> kiểm chứng bằng unit test để lại **`0` mesh và `0` material**.

---

## 5. Kết quả Build & Typecheck (4/4 Workspace)

| Lệnh | Phạm vi | Kết quả | Chi tiết thực tế |
| --- | --- | :---: | --- |
| `npm run typecheck` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`, 0 lỗi TypeScript |
| `npm run build` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`; Vite `8.4.6` build `@infinite-realm/web` thành công trong `1.50s` (`3287` modules) |

---

## 6. Kết quả Kiểm thử Bắt buộc (34/34 PASS)

Kiểm thử kết hợp 2 lớp thực tế:
1. **Unit & Simulation Verification (`verify_task009_unit.mjs`)** trên Babylon `NullEngine` thật với đầy đủ `GroundPhysics`, `EnemyManager`, `CombatManager`, `ProgressionManager`, `SkillManager`.
2. **Live Browser GPU E2E Verification (`verify_task009_e2e.mjs`)** chạy trực tiếp trên Chrome bật GPU acceleration (`1280×800`, `http://localhost:5173`) kèm API (`:3001`) và Colyseus Realtime (`:2567`).

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| :-: | --- | :---: | --- |
| 1 | Build 4/4 workspace | **PASS** | `npm run build` exit code `0` (`shared`, `api`, `realtime`, `web` — Vite `1.50s`) |
| 2 | Typecheck 4/4 workspace | **PASS** | `npm run typecheck` exit code `0` trên cả 4 workspace |
| 3 | MP khởi tạo đúng | **PASS** | HUD & Unit xác nhận `100 / 100 MP` khi khởi tạo (`01_skill_hotbar_initial.png`) |
| 4 | MP regeneration đúng | **PASS** | Unit xác nhận `+5 MP/s` theo `dt`; E2E xác nhận MP tự hồi `80 -> 100` sau khi cast Crescent Slash |
| 5 | MP không vượt Max MP | **PASS** | Unit xác nhận regen kéo dài vẫn kẹp tại `100.0 / 100` |
| 6 | MP không xuống dưới 0 | **PASS** | Unit xác nhận `consume()` từ chối khi thiếu MP, giá trị luôn `>= 0` |
| 7 | Skill 1 mở khóa đúng (`Lv.1`) | **PASS** | `Crescent Slash` sẵn sàng ngay ở Level 1 (`01_skill_hotbar_initial.png`) |
| 8 | Skill 2 mở khóa đúng (`Lv.2`) | **PASS** | Khóa ở `Lv.1` (`02_skill_locked_feedback.png`), mở khóa ngay khi đạt `Lv.2` (`04_level2_arcane_bolt_unlocked.png`) |
| 9 | Skill 3 mở khóa đúng (`Lv.3`) | **PASS** | Unit xác nhận khóa ở `Lv.2`, mở khóa & thi triển thành công ở `Lv.3` |
| 10 | Skill 4 mở khóa đúng (`Lv.5`) | **PASS** | Unit xác nhận khóa ở `Lv.3–4`, mở khóa & kích hoạt thành công ở `Lv.5` |
| 11 | Crescent Slash gây đúng damage (`1.8×`) | **PASS** | `attackDamage = 25` -> gây đúng `45 HP` normal (`100 -> 55 HP` trong `03_crescent_slash_vfx_and_cd.png`), `90 HP` khi Crit |
| 12 | Arcane Bolt di chuyển đúng (`18 m/s`) | **PASS** | Unit & E2E xác nhận projectile bay ở `18 m/s`, trúng Forest Wolf gây đúng `35 HP` (`100 -> 65 HP` trong `05_arcane_bolt_cast.png`) |
| 13 | Arcane Bolt không xuyên tường | **PASS** | Unit đặt tường chắn giữa player và wolf -> projectile dừng & tự hủy khi va tường, `wolf.hp` giữ nguyên `100/100` |
| 14 | Whirlwind gây damage theo bán kính (`4m`) | **PASS** | Unit đặt 2 Forest Wolf trong bán kính `4m` -> cả 2 cùng nhận đúng `28 HP` (`1.1 × 25`) đồng thời |
| 15 | Battle Focus tăng damage `+50%` | **PASS** | Unit kích hoạt Battle Focus (`1.5×`) -> Crescent Slash gây đúng `68 HP` (`round(25 × 1.8 × 1.5)`), wolf còn `32/100 HP` |
| 16 | Battle Focus không cộng dồn | **PASS** | Unit kích hoạt lại Battle Focus -> `damageBonusMultiplier` giữ nguyên `1.5` (không thành `2.0` hay `2.25`), hết sau `8s` về `1.0` |
| 17 | Critical Hit vẫn hoạt động | **PASS** | Unit xác nhận Critical Hit của kỹ năng nhân `×2` (`90 HP` với Crescent Slash) và kích hoạt log/VFX Crit |
| 18 | Không sử dụng kỹ năng khi thiếu MP | **PASS** | Unit xác nhận trả `INSUFFICIENT_MP`, không trừ MP, không chạy cooldown |
| 19 | Không sử dụng kỹ năng khi cooldown | **PASS** | E2E & Unit nhấn lại phím `1` trong lúc CD `4.8s` -> bị chặn (`ON_COOLDOWN`), MP không đổi |
| 20 | Không sử dụng kỹ năng khi DEAD | **PASS** | Unit & E2E xác nhận khi `HP = 0 (DEAD)`, cast kỹ năng bị chặn (`PLAYER_DEAD`) và MP ngừng hồi |
| 21 | Không sử dụng kỹ năng trong NPC dialogue | **PASS** | E2E mở hội thoại Aeliana -> Hotbar ẩn, nhấn phím `1` bị chặn (`ACTION_BLOCKED`), MP giữ nguyên `100/100` |
| 22 | Không sử dụng kỹ năng khi chưa mở khóa | **PASS** | E2E nhấn phím `2` ở `Lv.1` -> toast `"Arcane Bolt mở khóa ở Level 2 (hiện tại Lv.1)."`, MP giữ `100/100` (`02_skill_locked_feedback.png`) |
| 23 | Skill cooldown cập nhật đúng | **PASS** | E2E xác nhận Slot 1 đếm ngược `4.8s` (`03`), Slot 2 đếm ngược `3.8s -> 2.8s` (`05`, `06`) |
| 24 | MP bar cập nhật đúng | **PASS** | HUD cập nhật tức thời `100/100 -> 80/100 -> 100/100 -> 86/100` trên ảnh chụp thực tế |
| 25 | Skill Hotbar cập nhật đúng | **PASS** | 4 icon riêng biệt (`☽`, `✦`, `❂`, `⚔`), trạng thái khóa/mở khóa, cooldown overlay & toast khớp hoàn toàn |
| 26 | Skill VFX tự dispose | **PASS** | Unit `getActiveEffectCount() === 0` sau khi kết thúc VFX; E2E mesh count ổn định `552` (0 mesh rò rỉ); `dispose()` còn `0` mesh & `0` material |
| 27 | Không gây damage lên enemy DEAD | **PASS** | Unit xác nhận kỹ năng bỏ qua enemy ở trạng thái `DEAD`, không trừ HP âm |
| 28 | Không nhận EXP hai lần | **PASS** | Unit xác nhận `claimKillReward()` chỉ thưởng `25 EXP` đúng 1 lần duy nhất cho mỗi lần tiêu diệt Forest Wolf |
| 29 | NPC Aeliana vẫn hoạt động | **PASS** | E2E hồi quy xác nhận Aeliana hiển thị, prompt `[E] Tương tác`, mở/chọn hội thoại & đóng bằng `Escape` bình thường |
| 30 | Cả 4 zone vẫn hoạt động | **PASS** | E2E hồi quy dịch chuyển & kiểm tra đủ `STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE` |
| 31 | Character Status vẫn hoạt động | **PASS** | E2E mở/đóng bảng `C`, hiển thị chính xác Level, EXP, STR/VIT/AGI/DEX, Derived Stats song song với Hotbar (`06_status_and_hotbar_together.png`) |
| 32 | Combat Task 007 & Progression Task 008 vẫn hoạt động | **PASS** | Đánh thường, EXP kill reward, Level Up (`Lv.1 -> Lv.2`), AI 7 trạng thái & respawn đều hoạt động bình thường |
| 33 | Không có console error | **PASS** | `0` console error trong toàn bộ phiên E2E |
| 34 | Không có unhandled exception | **PASS** | `0` page error / unhandled rejection trong toàn bộ phiên E2E |

---

## 7. Hiệu năng, Mesh Count & Console Errors

| Chỉ số | Trước Task 009 (Task 008) | Sau Task 009 (Đo thực tế Chrome GPU) | Nhận xét |
| --- | --- | --- | --- |
| **FPS trung bình (combat/outskirts)** | `128.8 FPS` | **`125.8 FPS`** (min `122 FPS`, max `137 FPS` tại Starting City) | Ổn định ở mức cao, không sụt giảm nghiêm trọng |
| **Số mesh trong scene (steady-state)** | `552` | **`552`** | **0 mesh rò rỉ** sau khi cast Crescent Slash, Arcane Bolt, Level Up & Death VFX |
| **Số collider** | `108` | **`108`** | Bảo toàn hoàn toàn hệ thống va chạm |
| **Console Errors / Exceptions** | `0` / `0` | **`0` / `0`** | Không có lỗi runtime hay cảnh báo lỗi Babylon.js |

---

## 8. Ảnh chụp Bằng chứng (`docs/evidence/task009/`)

### 1. HUD khởi tạo — MP Bar (`100/100`) & Skill Hotbar 4 ô (Lv.1 chỉ mở Crescent Slash)
![Skill Hotbar Initial](evidence/task009/01_skill_hotbar_initial.png)

### 2. Kiểm tra khóa theo Level — Nhấn phím `2` ở Lv.1 (bị chặn, không mất MP)
![Skill Locked Feedback](evidence/task009/02_skill_locked_feedback.png)

### 3. Thi triển Crescent Slash (`1`) — VFX lưỡi kiếm năng lượng, `-45 HP`, `-20 MP`, Cooldown `4.8s`
![Crescent Slash VFX and Cooldown](evidence/task009/03_crescent_slash_vfx_and_cd.png)

### 4. Lên Level 2 — Hiệu ứng Level Up vàng & Mở khóa Arcane Bolt (`2`) trên Hotbar
![Level 2 Arcane Bolt Unlocked](evidence/task009/04_level2_arcane_bolt_unlocked.png)

### 5. Thi triển Arcane Bolt (`2`) — Đạn phép trúng Forest Wolf (`-35 HP` -> `65/100 HP`), Cooldown `3.8s`
![Arcane Bolt Cast](evidence/task009/05_arcane_bolt_cast.png)

### 6. Bố cục HUD tổng hợp — Character Status (`C`) + Skill Hotbar + Combat Log + Dead Banner (Không chồng lấn)
![Status and Hotbar Together](evidence/task009/06_status_and_hotbar_together.png)

---

## 9. Các giới hạn còn tồn tại (Báo cáo trung thực)

1. **VFX & Animation ở mức Procedural Prototype:** Các hiệu ứng `Crescent Slash`, `Arcane Bolt`, `Whirlwind`, `Battle Focus` sử dụng procedural meshes (ribbon/torus/sphere/octahedron + emissive shared materials) và animation nhân vật dùng lại/tương thích procedural rig hiện có — chưa phải particle shader nghệ thuật hay animation skeletal từ file GLB/GLTF chuyên nghiệp.
2. **Icon kỹ năng là Placeholder ký hiệu:** 4 ô kỹ năng dùng 4 ký hiệu vector/Unicode phân biệt (`☽`, `✦`, `❂`, `⚔`) kết hợp bảng màu riêng, chưa dùng bộ icon nghệ thuật vẽ tay.
3. **Client-side Prototype:** Toàn bộ MP, cooldown, projectile và tính sát thương kỹ năng đang chạy phía client (`ClientSkillExecutionAuthority`). Chưa đồng bộ kỹ năng/VFX qua Colyseus và chưa có server-authoritative validation.
4. **Hạng mục ngoài phạm vi Task 009 (giữ nguyên chưa triển khai):** Skill Tree, Passive Skills, Weapon Mastery, chỉ số `INT`, Equipment, Inventory, Quest, Party, Guild, PvP, Boss Skills, Database Persistence.

---

**Kết luận:** Task 009 — Skill System & Active Abilities đã hoàn thành đầy đủ yêu cầu kỹ thuật và vượt qua **34/34** bài kiểm thử. Đã dừng theo đúng điều kiện kết thúc (không tự triển khai Task 010) và sẵn sàng chờ Game Director kiểm tra, nghiệm thu.
