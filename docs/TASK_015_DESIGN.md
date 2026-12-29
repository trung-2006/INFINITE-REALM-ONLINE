# TASK 015 — TECHNICAL DESIGN
## SERVER-AUTHORITATIVE MULTIPLAYER FOUNDATION

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Kiến trúc mục tiêu:** Nâng cấp `apps/realtime` (`@infinite-realm/realtime`) thành máy chủ mô phỏng gameplay authoritative 20 Hz tích hợp trực tiếp PostgreSQL 17 (Prisma) và đồng bộ 2 chiều với Babylon.js client (`apps/web`).

---

## 1. Cấu trúc Module (`apps/realtime/src/`)

Tuân thủ chặt nguyên tắc tách biệt **Networking (`WorldRoom`)**, **Schema (`schema/`)**, **Validation (`validation/`)**, **Simulation (`simulation/`)**, **Events (`events/`)** và **Persistence (`persistence/`)**:

```text
apps/realtime/src/
├── index.ts                              # Colyseus WebSocketTransport + /health + metrics + graceful shutdown
├── config/
│   ├── env.ts                            # Nạp .env gốc, JWT_SECRET, REALTIME_PORT, TICK_HZ (20 Hz)
│   └── WorldSimulationConfig.ts          # Tọa độ collider Floor 1 & Dungeon, platforms, enemies, skills, boss, loot
├── schema/
│   ├── PlayerState.ts                    # Schema đồng bộ người chơi (vị trí, vận tốc, HP/MP, level, anim, lastProcessedSeq)
│   ├── EnemyState.ts                     # Schema đồng bộ quái vật & Boss (vị trí, HP, AI state, bossPhase, activeSkill)
│   ├── LootDropState.ts                  # Schema vật phẩm rơi trên mặt đất (dropId, itemId, qty, owner, expiresAt)
│   ├── DungeonInstanceState.ts           # Schema phiên Dungeon (waves, gates, boss, state)
│   └── WorldState.ts                     # Root Colyseus Schema (serverTick, players, enemies, lootDrops, dungeons)
├── validation/
│   ├── InputValidator.ts                 # Zod strict schema; từ chối position/damage/death/exp/loot/quest/dungeon giả
│   ├── MovementValidator.ts              # Kiểm soát vector di chuyển, sequence đơn điệu chống replay
│   ├── CombatValidator.ts                # Kiểm tra sống/chết, range, facing dot, LOS qua tường, cooldown, MP, unlock level
│   └── RateLimiter.ts                    # Sliding-window rate limiter theo sessionId và loại message
├── simulation/
│   ├── SimulationClock.ts                # Fixed-timestep 20 Hz (50ms) + đo tick time min/avg/max/p95
│   ├── ServerPhysicsWorld.ts             # Vật lý thuần TypeScript (AABB, Cylinder, WalkablePlatform, LOS XZ, WorldBounds)
│   ├── MovementSimulation.ts             # WASD, Walk/Run, Jump, Gravity, Collision, Bounds, Zone Detection
│   ├── CombatSimulation.ts               # Tính sát thương đánh thường từ BaseStats + Equipment + Buff + Crit + Defense
│   ├── SkillSimulation.ts                # 4 kỹ năng active + Projectile Arcane Bolt (18 m/s + va chạm tường) + hồi MP 5/s
│   ├── EnemySimulation.ts                # 7-state FSM (IDLE/PATROL/CHASE/ATTACK/HURT/DEAD/RETURN) + respawn 8s
│   ├── DungeonSimulation.ts              # Quản lý instance, 3 waves, 2 gates, Boss 3-Phase + 2 skill telegraph & AoE
│   └── GameSimulation.ts                 # Điều phối toàn bộ vòng lặp tick (100% độc lập khỏi Colyseus)
├── events/
│   ├── GameplayEvent.ts                  # Sự kiện chuẩn hóa có eventId duy nhất (chống trùng lặp)
│   └── GameplayEventBus.ts               # Pub/Sub tách rời Simulation ↔ WorldRoom ↔ PersistenceQueue
├── persistence/
│   ├── AuthVerifier.ts                   # Xác thực JWT + PlayerSession PostgreSQL + kiểm tra ownership nhân vật
│   ├── AuthoritativeGameplaySink.ts      # Ghi DB qua TrustedServerContext + prisma.$transaction + FOR UPDATE + idempotency
│   └── PersistenceQueue.ts               # Hàng đợi bất đồng bộ có retry (exponential backoff) & dead-letter log
└── rooms/
    └── WorldRoom.ts                      # Lớp mạng mỏng: auth, rate-limit, dispatch vào GameSimulation, reconnect 15s
```

---

## 2. Luồng Dữ liệu & Tách Biệt Authority

```mermaid
flowchart LR
  C["Babylon.js Client (apps/web)"] -- "player_input (seq, moveX, moveZ, sprint, jump)\nplayer_attack / player_skill / loot_pickup" --> W["WorldRoom (Colyseus 20 Hz)"]
  W --> V["InputValidator + RateLimiter"]
  V --> S["GameSimulation (Movement + Combat + Skills + Enemy AI + Dungeon/Boss)"]
  S -- "Colyseus Delta State + Events" --> C
  S -- "GameplayEvent (unique eventId)" --> Q["PersistenceQueue (Async + Retry + Idempotent)"]
  Q -- "TrustedServerContext + prisma.$transaction + FOR UPDATE" --> DB[("PostgreSQL 17.12")]
```

### Nguyên tắc Chống Gian lận Cốt lõi
1. **Input-only Client Protocol:** Mọi schema message dùng `.strict()`. Nếu client gửi bất kỳ trường cấm nào (`x`, `y`, `z`, `position`, `damage`, `isCritical`, `enemyHp`, `enemyDead`, `exp`, `gold`, `itemId`, `questCompleted`, `waveCleared`, `dungeonCompleted`) → **bị từ chối ngay (`REJECTED_FORBIDDEN_PAYLOAD`)**, ghi log sự kiện bảo mật và **không thay đổi trạng thái mô phỏng**.
2. **Input Sequence Monotonicity:** Mỗi `player_input` mang số thứ tự `seq` nguyên dương tăng nghiêm ngặt (`seq > lastProcessedSeq`). Gói tin replay hoặc gói tin cũ bị loại bỏ lập tức.
3. **Server-Owned Loot & Race Protection:** Khi quái chết trên server, chỉ `EnemySimulation` / `GameSimulation` phát đúng **1** `ENEMY_KILLED` với `eventId` duy nhất (`kill_<enemyId>_<cycle>`). Loot sinh trên server có `dropId` duy nhất và cờ nguyên tử `claimed = false`; khi nhiều client gửi `loot_pickup` cùng lúc, chỉ client đầu tiên vượt qua kiểm tra phạm vi (`<= 4.0m`) + quyền sở hữu loot (ưu tiên killer 15 giây đầu, sau đó mở chung) mới được chuyển trạng thái `claimed = true` và đẩy vào `PersistenceQueue`.
4. **Non-Blocking DB Persistence & Recovery:**
   - Simulation tick 20 Hz **tuyệt đối không `await` truy vấn PostgreSQL**.
   - Các sự kiện quan trọng (`ENEMY_KILLED`, `LOOT_CLAIMED`, `NPC_INTERACT`, `DUNGEON_STARTED`, `DUNGEON_WAVE_CLEARED`, `DUNGEON_COMPLETED`, `PLAYER_CHECKPOINT`) được đưa vào `PersistenceQueue` chạy nền tuần tự theo `characterId` với tối đa 3 lần retry (exponential backoff) và kiểm tra `processedEventIds` để đảm bảo **idempotency** (retry không bao giờ cộng EXP/Gold/Item hai lần).
   - Khi khởi động hoặc reconnect vào nhân vật đang có phiên `DungeonCompletion(state=ACTIVE)` trong PostgreSQL, server đọc lại `wavesCleared` từ DB để phục hồi hoặc đóng an toàn phiên cũ nếu đã quá hạn.

---

## 3. Tích hợp Client (`apps/web/src/game/network/`)

- **`RealtimeClient.ts`:** Kết nối `ws://localhost:2567`, join room `"world"` kèm `{ token, characterId }`, gửi input đã lọc theo tần suất 20 Hz, lắng nghe state delta & broadcast events (`combat_hit`, `enemy_died`, `skill_cast`, `boss_telegraph`, `loot_spawned`, `loot_claimed`, `progression_sync`, `server_reject`).
- **`PredictionReconciler.ts`:** Lưu hàng đợi input chưa được server xác nhận (`seq > lastProcessedSeq`); khi nhận snapshot từ server, hòa giải mượt (bỏ qua sai số `< 0.18m`, lerp êm trong `0.18m..2.5m`, snap cứng nếu `> 2.5m` như khi dịch chuyển vào/ra Dungeon).
- **`RemotePlayerManager.ts`:** Render các người chơi khác trong cùng bản đồ/instance bằng `PlayerCharacter` + `CharacterAnimator` với nội suy vị trí/góc quay mượt và thanh tên 3D.
