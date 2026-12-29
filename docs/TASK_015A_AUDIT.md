# TASK 015-A — CLIENT WORLDSTATE RENDERING & AUTHORITY AUDIT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Base Commit:** `5cf4aa33bbf2a051bb82569c49c418fbd14f8ed0` (Task 015)
- **Ngày kiểm toán:** 2026-12-29

---

## 1. Bảng Đối chiếu Server ↔ Client Hiện trạng (Trước Task 015-A)

| # | Thực thể / Hệ thống | 1. Dữ liệu Server đã có (`WorldState` + Events) | 2. Dữ liệu Client đã nhận (`RealtimeClient`) | 3. Dữ liệu Client đã render trong Babylon.js | 4. Hệ thống Local còn mô phỏng gameplay | 5. Nguy cơ Double-Simulation (Server + Local) |
| :---: | --- | --- | --- | --- | --- | --- |
| **1** | **Players (`WorldState.players`)** | `id`, `characterId`, `name`, `mapId`, `zoneId`, `dungeonInstanceId`, `x/y/z`, `vx/vy/vz`, `rotY`, `grounded`, `animState`, `hp/maxHp`, `mp/maxMp`, `level`, `exp`, `attributePoints`, `gold`, `isDead`, `battleFocusRemaining`, `lastProcessedSeq` | Đã đọc `getLocalPlayerSnapshot()` & `getRemotePlayers()` | **Local:** hòa giải vị trí (`PredictionReconciler`). **Remote:** đã render 3D + nameplate (`RemotePlayerManager`). **Chưa đồng bộ** HP/MP/Level/EXP/Gold/isDead từ `WorldState.players` vào HUD! | `PlayerHealth`, `SkillResource` (hồi MP local), `ProgressionManager` (cộng EXP local khi giết quái local) | **CAO:** HP/MP/EXP/Level trên client có thể lệch hoàn toàn với server sau combat! |
| **2** | **Enemies (`WorldState.enemies`)** | `id`, `preset`, `name`, `mapId`, `dungeonInstanceId`, `waveNumber`, `x/y/z`, `rotY`, `hp/maxHp`, `aiState` (7 states), `isBoss`, `bossPhase`, `activeSkillId` | Mới có helper `getServerEnemies()` nhưng **chưa subscribe / chưa dùng** trong `GameEngine.ts` | **CHƯA RENDER** từ `WorldState.enemies`! | `EnemyManager.update(...)` vẫn spawn 3 Forest Wolf cục bộ và chạy `EnemyAIController` + `EnemySpawner` cục bộ! | **RẤT CAO:** Hai client nhìn thấy vị trí/HP/trạng thái sống chết của quái hoàn toàn khác nhau! |
| **3** | **Loot Drops (`WorldState.lootDrops`)** | `dropId`, `itemId`, `itemName`, `quantity`, `x/y/z`, `ownerCharacterId`, `dungeonInstanceId`, `expiresAt` + events `LOOT_SPAWNED`, `LOOT_CLAIMED` | **Chưa đọc** `WorldState.lootDrops` và chưa subscribe `LOOT_SPAWNED` / `LOOT_CLAIMED` | **CHƯA RENDER** từ `WorldState.lootDrops`! | `LootDropManager.spawnLootForEnemy(...)` & `tryPickupNearest(...)` tự roll loot và tự cộng vào `InventoryManager` cục bộ! | **RẤT CAO:** Loot sinh cục bộ không khớp server; hai client không thấy cùng 1 loot; nhấn `E` tự thêm đồ cục bộ không qua server! |
| **4** | **Combat & Skills (`COMBAT_HIT`, `SKILL_CAST`, `ENEMY_DIED`)** | Server xác thực range, facing, LOS, cooldown, MP, unlock level, tính damage/crit, phát `COMBAT_HIT`, `SKILL_CAST`, `ENEMY_DIED` | Nhận `COMBAT_HIT` (chỉ in log) & `SERVER_REJECT`; chưa dùng `SKILL_CAST` / `ENEMY_DIED` | Chỉ gửi `sendAttackIntent`/`sendSkillIntent` **song song** với chạy local | `CombatManager.tryPlayerAttack(...)` & `SkillManager.tryUseSkillBySlot(...)` vẫn chạy song song và tự trừ HP enemy local, tự tính crit, tự cộng EXP! | **RẤT CAO:** Client chạy double-combat (vừa gọi server vừa tự tính damage/death/EXP local)! |
| **5** | **Dungeon & Boss (`WorldState.dungeons`, `BOSS_TELEGRAPH`, `DUNGEON_UPDATE`)** | `instanceId`, `dungeonId`, `ownerCharacterId`, `state`, `currentWave`, `wavesCleared`, `totalWaves`, `gateSanctuaryOpen`, `gateBossOpen`, `bossHp/bossMaxHp`, `bossPhase`, `bossDefeated`, `rewardClaimed` + `BOSS_TELEGRAPH` | **Chưa đọc** `WorldState.dungeons` và chưa xử lý `DUNGEON_UPDATE` / `BOSS_TELEGRAPH` | **CHƯA RENDER** từ `WorldState.dungeons`! | `DungeonManager.update(...)`, `DungeonSpawnManager`, `BossManager`, `BossAI`, `BossSkillManager` vẫn chạy hoàn toàn cục bộ! | **RẤT CAO:** Boss HP, Phase, Wave, Seal Gates, Telegraph chạy cục bộ lệch với server instance! |
| **6** | **Online / Reconnecting / Offline Mode** | Colyseus giữ 15s reconnect window (`allowReconnection`) và lưu checkpoint PostgreSQL | `RealtimeClient.onLeave` chỉ set `connected = false` | Chưa có trạng thái `ONLINE` / `RECONNECTING` / `OFFLINE` trên Store/HUD | Khi mất mạng, `GameEngine` vẫn âm thầm chạy toàn bộ local simulation | **CAO:** Nguy cơ âm thầm rơi về chế độ local sau khi rớt mạng hoặc người chơi tưởng vẫn đang online! |

---

## 2. Kết luận Audit & Các Điểm Cần Cắt Đứt (Authority Cutover)

1. **Khi `ONLINE` (đã kết nối Colyseus `WorldRoom`):**
   - **TẮT HOÀN TOÀN** mọi vòng lặp mô phỏng cục bộ trong `GameEngine.ts`:
     - Không spawn enemy local (`enemyManager.clearEnemies()`), không gọi `enemyManager.update(...)`.
     - Không chạy `combatManager.tryPlayerAttack(...)` để trừ HP / cộng EXP local; LMB/F chỉ gửi `PLAYER_ATTACK` intent + diễn hoạt ảnh chém cơ bản (VFX hit/crit/death chỉ render từ `COMBAT_HIT` & `ENEMY_DIED` của server).
     - Không chạy `skillManager.tryUseSkillBySlot(...)` để trừ MP / trừ HP enemy local; phím `1–4` chỉ gửi `PLAYER_SKILL` intent, VFX chỉ render từ `SKILL_CAST` của server.
     - Không chạy `lootDropManager.spawnLootForEnemy(...)` hay `lootDropManager.tryPickupNearest(...)` local; nhấn `E` gần loot gửi `LOOT_PICKUP` intent và chờ server xác nhận `LOOT_CLAIMED` + đồng bộ lại Inventory/Quest từ backend.
     - Không chạy `dungeonManager.update(...)` / `BossAI` / `DungeonSpawnManager` local; `WorldStateRenderer` đồng bộ trực tiếp bản đồ Dungeon, 2 cổng phong ấn, Boss 3D, Boss Phase tint, Boss Telegraph 3D và `DungeonHUDState` từ `WorldState.dungeons` + `WorldState.enemies` + `BOSS_TELEGRAPH`!
2. **Khi `RECONNECTING` (phiên online bị rớt mạng):**
   - Giữ khóa toàn bộ local gameplay mutation (không chạy local EnemyAI, Combat, Loot, Dungeon, không tự chuyển sang offline).
   - Tự động thử kết nối lại Colyseus (tối đa 3 lần với backoff); khi nối lại thành công → đồng bộ lại toàn bộ `WorldState` (players, enemies, lootDrops, dungeons) sạch sẽ không trùng mesh; nếu thất bại → hiển thị thông báo lỗi rõ ràng trên HUD kèm nút thử lại / về màn hình chọn nhân vật.
3. **Khi `OFFLINE` (chỉ khi không có `authToken` / chạy dev prototype không server):**
   - Giữ nguyên toàn bộ prototype local Task 004–013 để không phá regression và phục vụ dev cục bộ; tuyệt đối không ghi dữ liệu gameplay giả lên PostgreSQL và hiển thị rõ nhãn `OFFLINE (Local Prototype)` trên HUD.
