# TASK 015 — PRE-IMPLEMENTATION AUDIT
## SERVER-AUTHORITATIVE MULTIPLAYER FOUNDATION

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Base Commit:** `0c829784644140dbb3824d1f719d31cf086c6ef6` (sau Task 014-A)
- **Ngày kiểm toán:** 2026-12-29

---

## 1. Kiểm toán Kiến trúc Hiện tại

### A. Realtime Server (`apps/realtime` — `@infinite-realm/realtime`)
- **Colyseus:** `0.18.12`, `@colyseus/schema` `5.0.53`, `@colyseus/ws-transport` `0.18.6`.
- **Hiện trạng `WorldRoom.ts` (35 dòng) & `WorldState.ts` (22 dòng):**
  - Chỉ có duy nhất `players: MapSchema<PlayerState>` với 6 trường tĩnh (`id`, `name`, `x`, `y`, `z`, `joinedAt`).
  - **Chưa có** vòng lặp fixed tick (`SimulationClock`), chưa có xác thực JWT/Session, chưa có quyền sở hữu nhân vật, chưa có input validator/rate limiter, chưa có movement physics, chưa có Enemy AI, chưa có Combat/Skill simulation, chưa có Loot, chưa có Dungeon/Boss và chưa nối với PostgreSQL 17.
  - Endpoint `GET /health` trả JSON chuẩn `RealtimeStatusResponse` (`status: "ok", room: "world"`).

### B. Client Gameplay (`apps/web/src/game/`)
Toàn bộ các hệ thống sau đang chạy tốt ở **client prototype** (Task 004–013), cần giữ nguyên phần render/animation/VFX/UI và chuyển **quyền quyết định trạng thái** lên server:
1. **Movement & Physics (`CharacterController.ts`, `CharacterConfig.ts`, `GroundPhysics.ts`):**
   - `walkSpeed = 4.8`, `runSpeed = 8.6`, `jumpVelocity = 8.5`, `gravity = -22.0`, `maxFallSpeed = -30.0`, `colliderRadius = 0.35`.
   - `GroundPhysics` thuần toán học 2D/3D (chỉ dùng `Vector3` ở chữ ký), hoàn toàn có thể tái sử dụng công thức AABB, Cylinder, WalkablePlatform, `hasLineOfSightXZ` và `WorldBounds` (`minX=-64, maxX=64, minZ=-30, maxZ=124`) trên Node.js server không phụ thuộc Babylon.js!
2. **Combat (`CombatManager.ts`, `DamageCalculator.ts`):**
   - Đánh thường: `range = 2.9m`, `minFacingDot = 0.25`, `cooldown = max(0.25, 0.6 - AGI * 0.005)`, sát thương từ `BaseStats + Equipment`, giảm sát thương bởi Defense (`min(raw*0.75, def*0.5)`), chí mạng `x2` (tối đa `50%`).
   - Đã có sẵn giao diện `ICombatAuthority` nhưng chưa nối server.
3. **Enemy AI (`EnemyConfig.ts`, `EnemyAIController.ts`):**
   - 3 cá thể `Forest Wolf` ở `OUTSKIRTS` (`100 HP`, `10 DMG`, `25 EXP`, `walk 2.5`, `run 4.5`, `detect 9m`, `attack 1.8m`, `cooldown 1.35s`, `return 16m`, `respawn 8s`).
   - 7 trạng thái AI: `IDLE`, `PATROL`, `CHASE`, `ATTACK`, `HURT`, `DEAD`, `RETURN`.
4. **Skills (`SkillConfig.ts`, `SkillManager.ts`):**
   - MP `100/100`, hồi `5 MP/s`.
   - 4 kỹ năng: `Crescent Slash` (Lv.1, 20 MP, 5s, 3.5m cone, 1.8×), `Arcane Bolt` (Lv.2, 15 MP, 4s, 14m, 18 m/s projectile, 1.4×), `Whirlwind` (Lv.3, 35 MP, 9s, 4m AoE, 1.1×), `Battle Focus` (Lv.5, 30 MP, 20s, +50% DMG trong 8s).
5. **Dungeon & Boss (`DungeonConfig.ts`, `BossConfig.ts`, `DungeonManager.ts`, `BossManager.ts`):**
   - `AETHELGARD ANCIENT RUINS`: 3 đợt quái (`Wave 1`: 2 Dungeon Wolf + 1 Skeleton Guard; `Wave 2`: 2 Skeleton Guard + 1 Dungeon Wolf; `Wave 3`: 1 Ancient Guardian Elite + 2 Skeleton Guard), 2 cổng phong ấn (`dungeon_gate_sanctuary`, `dungeon_gate_boss`), Boss `ANCIENT RUIN GUARDIAN` (`600 HP`, 3 Phase: `100% / 70% / 30%`, `Ruin Shockwave` 5.5m / 26 DMG, `Ancient Energy Eruption` 3× 3.4m / 32 DMG).
   - **Lưu ý độ lệch nhỏ đã phát hiện khi Audit:** `apps/api/src/config/gameCatalog.ts` của Task 014-A cấu hình tạm Wave 1 = 3 wolf, Wave 2 = 2 wolf + 2 skel, Wave 3 = 2 skel + 1 elite; cần đồng bộ chính xác với `DungeonConfig.ts` trên server simulation (đồng thời giữ tương thích 100% với `scripts/verify-task014a-security.mjs` của Task 014-A!).

### C. Persistence & Security Boundary (`apps/api`, `packages/database`)
- PostgreSQL `17.12` đang chạy ổn định (`localhost:5432`, database `infinite_realm`, 13 bảng + `_prisma_migrations`).
- Task 014-A đã khóa cứng 5 REST endpoint `SERVER_EVENT` (`403 SERVER_AUTHORITY_REQUIRED`), tạo `TrustedServerContext` (Symbol brand) & `IAuthoritativeGameplaySink`, và áp dụng PostgreSQL `FOR UPDATE` row lock.
- **Nhận định kiến trúc:** `apps/realtime` nằm cùng monorepo nên có thể dùng trực tiếp `@infinite-realm/database` (PostgreSQL 17 + Prisma) thông qua tầng `AuthoritativeGameplaySink` + `PersistenceQueue` nội bộ máy chủ (không qua HTTP trung gian, không dùng static secret ở frontend!).

---

## 2. Kết luận Phân chia Phạm vi Task 015

| Thành phần | Quyền quyết định sau Task 015 | Ghi chú tái sử dụng |
| --- | --- | --- |
| Movement, Jump, Gravity, Collisions, World Bounds | **Server (`apps/realtime`)** | Client dự đoán (prediction) & hòa giải (reconciliation) |
| Normal Attack, 4 Active Skills, Damage, Crit, MP, Cooldowns | **Server (`apps/realtime`)** | Client gửi intent; render VFX/damage numbers theo event server |
| Enemy 7-State AI, Aggro, Melee Attack, Death, Respawn | **Server (`apps/realtime`)** | Client nội suy vị trí & hiển thị animation/HP bar từ snapshot |
| EXP, Level Up, Loot Roll & Pickup Ownership, Quest Progress | **Server (`apps/realtime` → PostgreSQL)** | Ghi bất đồng bộ qua `PersistenceQueue` (retry + idempotent `eventId`) |
| Dungeon Instances, 3 Waves, 2 Gates, 3-Phase Boss & Skills | **Server (`apps/realtime` → PostgreSQL)** | Phục hồi trạng thái active từ DB; lưu completion/reward qua transaction |
| Auth, Character CRUD, Inventory/Equipment/Quest/Dungeon REST | **Giữ nguyên `apps/api` (Task 014 / 014-A)** | 0 breaking changes, 14/14 test Task 014-A tiếp tục PASS |
