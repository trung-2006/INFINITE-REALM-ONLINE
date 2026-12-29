# TASK 015-A — ARCHITECTURE DESIGN
## CLIENT WORLDSTATE RENDERING & AUTHORITY CUTOVER

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Mục tiêu:** Chuyển 100% hiển thị Enemy, Loot, Combat VFX, Dungeon & Boss trên trình duyệt sang mô hình **Authoritative WorldState Driven** khi kết nối Colyseus, cắt bỏ hoàn toàn double-simulation local khi online và không tạo rò rỉ mesh/material qua nhiều lần reconnect.

---

## 1. Cấu trúc Module Mới & Cập nhật (`apps/web/src/game/network/`)

```text
apps/web/src/game/network/
├── RealtimeClient.ts           # Nâng cấp: đọc đầy đủ players, enemies, lootDrops, dungeons; subscribe events
│                               # (COMBAT_HIT, ENEMY_DIED, SKILL_CAST, BOSS_TELEGRAPH, LOOT_SPAWNED, LOOT_CLAIMED,
│                               #  DUNGEON_UPDATE, PROGRESSION_SYNC, SERVER_REJECT); auto-reconnect state machine
├── WorldStateAdapter.ts        # Chuyển đổi Colyseus WorldState (MapSchema) thành snapshot ổn định theo ID
│                               # (players, enemies, lootDrops, dungeons) + phát diff add/change/remove không trùng lặp
├── WorldStateRenderer.ts       # Điều khiển toàn bộ visual 3D authoritative trong Babylon.js:
│                               #  - RemotePlayerManager (players khác + nameplate 3D)
│                               #  - AuthoritativeEnemyRenderer (EnemyModelFactory + EnemyHealthBar + 7-state anim + interpolation + Boss Phase tint)
│                               #  - AuthoritativeLootRenderer (LootDropEntity + expiry/owner + E-key proximity)
│                               #  - AuthoritativeDungeonVisuals (Seal Gates 3D + Boss Telegraph AoE rings + Exit Portal + DungeonHUDState)
│                               #  - Cleanup 100% mesh/material khi disconnect / đổi instance / reconnect (0 leak sau 20 lần reconnect!)
├── PredictionReconciler.ts     # Giữ nguyên prediction/reconciliation chỉ cho chuyển động nhân vật local (không quyết định gameplay)
└── RemotePlayerManager.ts      # Giữ nguyên & tích hợp bên trong WorldStateRenderer
```

---

## 2. Chế độ Hoạt động (`NetworkAuthorityMode`)

```ts
export type NetworkAuthorityMode = "CONNECTING" | "ONLINE" | "RECONNECTING" | "DISCONNECTED" | "OFFLINE";
```

| Chế độ | Điều kiện | Hành vi Simulation & Rendering |
| --- | --- | --- |
| **`ONLINE`** | Đã kết nối Colyseus `WorldRoom` bằng phiên xác thực | **Server là nguồn dữ liệu duy nhất.** `WorldStateRenderer` render Players, Enemies, Loot, Dungeon, Boss, Telegraph, Combat/Skill VFX. **Tắt 100%** local `EnemyManager.update`, local `CombatManager` damage, local `SkillManager` damage/MP, local `LootDropManager` spawn/pickup, local `DungeonManager` AI/waves/boss! |
| **`RECONNECTING`** | Phiên `ONLINE` bị mất kết nối đột ngột | Khóa toàn bộ local gameplay mutation (không chuyển về offline, không ghi dữ liệu giả). Hiển thị banner `Đang kết nối lại máy chủ...`. Thử kết nối lại tối đa 3 lần; thành công → dọn sạch visual cũ và resync toàn bộ `WorldState` từ server. |
| **`DISCONNECTED`** | Hết số lần thử reconnect thất bại | Giữ khóa local gameplay mutation; hiển thị thông báo rõ ràng + nút kết nối lại / quay về chọn nhân vật. |
| **`OFFLINE`** | Chạy không có `authToken` (dev prototype cục bộ) | Chạy prototype local Task 004–013; hiển thị nhãn `OFFLINE (Local Prototype)`; tuyệt đối không gửi ghi dữ liệu giả lên PostgreSQL. |

---

## 3. Luồng Đồng bộ Từng Hệ thống Khi `ONLINE`

### A. Enemy & Boss Rendering (`WorldStateRenderer`)
- Duy trì `Map<enemyId, RenderedEnemy>` theo **ID ổn định từ server** (`enemy_forest_wolf_001`, `<instanceId>_w1_wolf_1`, `<instanceId>_boss_ancient_ruin_guardian`).
- Chỉ hiển thị enemy có `enemy.dungeonInstanceId === localPlayer.dungeonInstanceId`.
- Khi enemy xuất hiện mới → tạo đúng 1 `IEnemyModel` (tái sử dụng `createEnemyModel` & `EnemyMaterialPalette` dùng chung) + `EnemyHealthBar` (ẩn cho Boss vì Boss dùng `BossHPBar` top-center).
- Mỗi frame: nội suy mượt `(x, y, z)` và `rotY` về tọa độ server (`blend = min(1, 14 * dt)`), cập nhật HP/MaxHP từ server, phát hit flash khi HP giảm, chạy `model.updateAnimation(aiState, dt, elapsed, speed, timer)`, đổi màu phase Boss (`model.setPhaseTint(bossPhase)`), ẩn xác mượt khi `aiState === "DEAD"` (sau 1.4s / 2.2s) và hiện lại khi server respawn (`hp > 0 && aiState !== "DEAD"`).
- Khi enemy biến mất khỏi `WorldState.enemies` (hoặc đổi instance) → gọi `dispose()` sạch cả `healthBar`, `model`, `rootNode` và xóa khỏi Map.

### B. Loot Rendering (`WorldStateRenderer`)
- Duy trì `Map<dropId, RenderedLoot>` theo `dropId` ổn định từ server (`WorldState.lootDrops`), lọc theo `dungeonInstanceId === localPlayer.dungeonInstanceId`.
- Dùng `LootDropEntity` + `LootMaterialPalette` dùng chung (không tạo mới material cho mỗi món).
- Khi nhấn `E` gần loot (`dist <= 4.0m`): **chỉ gửi `realtimeClient.sendLootPickup(dropId)`** (không tự thêm vào `InventoryManager`, không tự xóa mesh!).
- Khi server xác nhận (`LOOT_CLAIMED` và xóa `dropId` khỏi `WorldState.lootDrops`): `WorldStateRenderer` xóa mesh tương ứng, nếu `claimerSessionId === localSessionId` thì đồng bộ lại Inventory & Quest thực tế từ `GET /api/characters/:id` (sau độ trễ ngắn chờ `PersistenceQueue` ghi xong, hoặc cập nhật lạc quan hiển thị thông báo đã nhặt từ event server rồi hydrate từ PostgreSQL).

### C. Dungeon & Boss Visuals (`WorldStateRenderer`)
- Khi `localPlayer.dungeonInstanceId` chuyển từ `""` sang `dng_srv_*`: chuyển bản đồ visual sang `dungeon_aethelgard_ruins` (tái sử dụng `WorldManager.loadMap("dungeon_aethelgard_ruins")`), dựng 2 cổng phong ấn 3D (`dungeon_gate_sanctuary`, `dungeon_gate_boss`) & collider cổng tương ứng.
- Khi server mở `gateSanctuaryOpen` / `gateBossOpen`: gỡ mesh & collider cổng phong ấn tương ứng ngay lập tức.
- Khi nhận `BOSS_TELEGRAPH` từ server: dựng các vòng cảnh báo AoE 3D đúng tọa độ `zones`, bán kính `radius`, đếm ngược `telegraphSeconds` và tự `dispose()` sạch khi hết thời gian.
- Khi `bossDefeated === true`: dựng cổng thoát Exit Portal 3D và mở `DungeonCompletePanel` với nút nhận thưởng gọi trực tiếp `POST /api/characters/:id/dungeon/claim` (authoritative backend!).
- Toàn bộ `DungeonHUDState` (wave hiện tại, `wavesCleared`, objectives, Boss HP/Phase/Name, kết quả hoàn thành) được tổng hợp trực tiếp từ `WorldState.dungeons` + `WorldState.enemies` — **0% từ `BossAI` hoặc `DungeonSimulation` local**.

### D. Combat Visual Authority
- Khi `ONLINE`:
  - LMB / F → gửi `PLAYER_ATTACK` intent + chạy `controller.triggerAttackAnim()` + `combatEffects.spawnPlayerSlash(...)` (chỉ visual vung kiếm, **không tính damage / không sửa HP enemy**).
  - Phím `1–4` → gửi `PLAYER_SKILL` intent (**không trừ MP / không tính damage local**).
  - Sự kiện từ server:
    - `COMBAT_HIT` → `combatEffects.spawnHitBurst(pos, isCritical)`, hit flash trên `RenderedEnemy`, ghi combat log & critical banner trên HUD; nếu `targetType === "PLAYER"` là mình → `controller.triggerHurtAnim()`.
    - `SKILL_CAST` → `SkillEffectFactory` render hiệu ứng 3D (Crescent Slash arc, Arcane Bolt projectile visual, Whirlwind spin, Battle Focus aura) cho mọi người chơi trong cùng instance!
    - `ENEMY_DIED` → `combatEffects.spawnDeathBurst(pos)`, ghi log EXP từ server!
    - `WorldState.players.get(localSessionId)` → đồng bộ trực tiếp `PlayerHealth` (HP/MaxHP/isDead), `SkillResource` (MP/MaxMP), `ProgressionManager` (Level/EXP/AttributePoints) và `InventoryManager` (Gold) lên HUD!

---

## 4. Kiểm tra Không Rò rỉ Mesh / Material (20× Reconnect Guarantee)

- Toàn bộ `EnemyMaterialPalette` và `LootMaterialPalette` được tạo **một lần duy nhất** trên `WorldStateRenderer` và tái sử dụng cho mọi enemy/loot; khi `clearAll()` chạy lúc disconnect / reconnect, toàn bộ `RenderedEnemy`, `RenderedLoot`, `RemotePlayer`, `SealGate`, `BossTelegraph`, `ExitPortal` đều gọi `.dispose()` triệt để (mesh + DynamicTexture + per-entity material).
- Đưa phép kiểm tra **20 chu kỳ disconnect/reconnect liên tiếp** với đếm số `scene.meshes.length` và `scene.materials.length` vào test bắt buộc để chứng minh delta = `0`!
