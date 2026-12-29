# TASK 015-A REPORT — CLIENT WORLDSTATE RENDERING & AUTHORITY CUTOVER

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Repository:** `https://github.com/trung-2006/INFINITE-REALM-ONLINE` (nhánh `main`)
- **Base Commit (Task 015):** `5cf4aa33bbf2a051bb82569c49c418fbd14f8ed0`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử thực tế:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · PostgreSQL `17.12` (`postgresql-x64-17`) · Colyseus `0.18.12` (20 Hz) · Babylon.js `9` · React `19` · Vite `8.4.6` · Google Chrome GPU (`ANGLE D3D11`)

---

## 1. Tóm tắt Triển khai & Authority Cutover

Task 015-A hoàn tất quá trình cắt bỏ mô phỏng gameplay cục bộ trên client khi ở chế độ `ONLINE` và kết nối 100% thực thể động (`players`, `enemies`, `lootDrops`, `dungeons`, Boss HP/Phase/Telegraph/Death, Combat & Skill VFX) từ Colyseus `WorldState` sang Babylon.js:

1. **`WorldStateAdapter` (`apps/web/src/game/network/WorldStateAdapter.ts`):**
   - Tầng chuyển đổi thuần TypeScript (không phụ thuộc Babylon.js), trích xuất `MapSchema` của Colyseus (`players`, `enemies`, `lootDrops`, `dungeons`) thành snapshot có ID ổn định.
   - Tính diff `added / updated / removedIds` tất định (`diffSnapshot`), đảm bảo **0 bản sao trùng lặp** dù nhận lặp nhiều snapshot hoặc reconnect liên tục.
2. **`WorldStateRenderer` (`apps/web/src/game/network/WorldStateRenderer.ts`):**
   - Quản lý toàn bộ vòng đời Babylon.js của các thực thể server-authoritative:
     - **Remote Players:** nội suy mượt + hoạt ảnh + nameplate thông qua `RemotePlayerManager`.
     - **Server Enemies & Boss (`ANCIENT RUIN GUARDIAN`):** nội suy vị trí/góc quay, ánh xạ đầy đủ 7 trạng thái AI (`IDLE`, `PATROL`, `CHASE`, `ATTACK`, `HURT`, `DEAD`, `RETURN`), thanh HP 3D cập nhật đúng HP/MaxHP từ server, đổi sắc diện Boss Phase `1 → 2 → 3`, hiệu ứng hit flash khi nhận `COMBAT_HIT`, làm mờ/ẩn khi `DEAD` và hiện lại khi respawn.
     - **Server Loot Drops:** dựng `LootDropEntity` 3D theo `WorldState.lootDrops`, tìm vật phẩm gần nhất (`findNearestLoot`) để hiển thị prompt `[E]`, gửi `LOOT_PICKUP` intent và chỉ gỡ visual khi server xóa drop khỏi `WorldState`.
     - **Server Dungeon & Boss Visuals:** dựng 2 cổng phong ấn động (Sanctuary / Boss Gate) mở/đóng theo `gateSanctuaryOpen` / `gateBossOpen`, vòng cảnh báo AoE 3D cho `BOSS_TELEGRAPH`, cổng thoát Dungeon, và xuất `DungeonHUDState` 100% từ `WorldState.dungeons`.
     - **Zero-Leak Cleanup:** `clearAllDynamicEntities()` giải phóng toàn bộ mesh/node thực thể động nhưng giữ lại shared material palette để tránh tạo trùng material khi reconnect.
3. **`RealtimeClient` & Strict Authority Mode (`apps/web/src/game/network/RealtimeClient.ts`):**
   - Phân tách tường minh `NetworkAuthorityMode`: `CONNECTING | ONLINE | RECONNECTING | DISCONNECTED | OFFLINE`.
   - Khi mất kết nối ở phiên đã đăng nhập: **tạm dừng toàn bộ mutation gameplay cục bộ**, xóa thực thể động, hiển thị banner `RECONNECTING` / `DISCONNECTED` kèm nút thử lại thủ công (`retryManualReconnect`), tự động kết nối lại theo backoff — **tuyệt đối không âm thầm hạ cấp về chế độ Offline hay ghi dữ liệu giả vào PostgreSQL**.
4. **Cắt đứt Local Simulation trong `GameEngine` (`apps/web/src/game/engine/GameEngine.ts`):**
   - Khi `onlineSessionExpected === true`:
     - **Không spawn quái cục bộ** (`localEnemyCount === 0`).
     - **Không chạy** `enemyManager.update(...)`, `lootDropManager.update/tryPickupNearest(...)`, `combatManager.tryPlayerAttack(...)`, `skillManager.tryUseSkillBySlot/update(...)`, `dungeonManager.update(...)` (`localSimTicksExecuted === 0`).
     - Mọi hành động (di chuyển, đánh thường, kỹ năng `1–4`, nhặt loot `E`, tương tác NPC, vào/thoát Dungeon) chỉ gửi intent lên Colyseus server; VFX/Hit/Death/Telegraph chỉ phát theo sự kiện xác nhận từ server; Inventory/Progression/Quest đồng bộ lại từ PostgreSQL sau khi server xác nhận.
   - Bổ sung `getAuthorityDiagnostics()` (chỉ gắn `window.__IRO_ENGINE__` ở chế độ `DEV`) phục vụ đo đạc thực tế số mesh, material, local/server enemies và số tick local simulation.
5. **Hai lỗi Server phát hiện & vá dứt điểm trong quá trình E2E:**
   - **Lỗi 1 (Thoát Dungeon vẫn giữ trạng thái `ACTIVE` trong PostgreSQL):** Bổ sung sự kiện `DUNGEON_EXITED` (`GameplayEvent.ts`, `DungeonSimulation.ts`, `AuthoritativeGameplaySink.ts`, `WorldRoom.ts`) để khi người chơi chủ động thoát Dungeon, bản ghi `DungeonCompletion` đang `ACTIVE` được đánh dấu `FAILED` trong DB, không kéo ngược người chơi vào lại Dungeon sau khi reload.
   - **Lỗi 2 (Ghost Session `+28` mesh khi reconnect sạch với close code `1000`):** `@colyseus/sdk` khi gọi `room.leave(true)` có thể đóng WebSocket với mã `1000` (bên cạnh `4000`). Cập nhật `WorldRoom.onLeave` kiểm tra `code === 4000 || code === 1000` cùng cờ `wasReplaced` giúp dọn ngay phiên cũ — đưa kết quả 20 chu kỳ reconnect liên tiếp về **chính xác `0` mesh leak và `0` material leak**.
   - **Polish UI/Console:** Khử lặp toast `"Đã kết nối Server Authoritative..."` theo chuyển đổi trạng thái `lastNetworkMode` và thêm inline SVG favicon trong `apps/web/index.html` loại bỏ lỗi 404 `/favicon.ico` (`0` console errors).

---

## 2. Kết quả 20 Bài Kiểm thử Bắt buộc (Mục H — Phân tách Thực tế vs Unit)

Mọi hạng mục bên dưới đều được chạy thật trên hệ thống đang hoạt động (API `:3001`, Colyseus `:2567`, Vite `:5173`, PostgreSQL `17.12`, Chrome GPU). Các suite đã chạy:
- `node scripts/verify-task015a-worldstate.mjs` → **9/9 PASS (0 FAIL)**
- `node scripts/verify-task015-multiplayer.mjs` → **25/25 PASS (0 FAIL)**
- `node scripts/verify-task014a-security.mjs` → **14/14 PASS (0 FAIL)**
- `npm run typecheck && npm run build` → **5/5 Workspaces PASS (0 errors)**

| # | Yêu cầu Kiểm thử (Mục H) | Loại Test | Suite & Case Thực thi | Kết quả Thực đo | Trạng thái |
| :---: | --- | --- | --- | --- | :---: |
| 1 | Hai client cùng nhìn thấy cùng 1 enemy | Live 2-Client E2E | `verify-task015a` `#01` | Cả 2 client thấy đúng 3 ID duy nhất (`enemy_forest_wolf_001..003`), `wolf_001 HP=100` khớp nhau | **PASS** |
| 2 | Client A đánh enemy → Client B thấy HP thay đổi | Live 2-Client E2E | `verify-task015a` `#02` | `wolf_001` HP giảm đồng bộ `100 → 75` trên cả A & B; B nhận `COMBAT_HIT` | **PASS** |
| 3 | Enemy chết → biến mất / chuyển `DEAD` trên cả hai client | Live 2-Client E2E | `verify-task015a` `#03` & `verify-task015` `#18` | Cả A & B đồng bộ `hp=0`, `aiState="DEAD"`, cùng nhận `ENEMY_DIED` duy nhất; PG chỉ ghi đúng `25 EXP` | **PASS** |
| 4 | Không xuất hiện enemy trùng khi nhận nhiều snapshot | Live E2E + Unit | `verify-task015a` `#01`, `#14`, `#19` | `WorldStateAdapter.diffSnapshot`: `add=1, repeatAdd=0, update=1, remove=1`; Chrome GPU `srvEnemies=3` (3 ID duy nhất), `localEnemies=0` | **PASS** |
| 5 | Loot spawn hiển thị trên cả hai client | Live 2-Client E2E | `verify-task015a` `#03` | `dropsA` và `dropsB` trùng khớp tuyệt đối (`item_wolf_fang x1`) | **PASS** |
| 6 | Client A nhặt loot → loot biến mất trên Client B | Live 2-Client E2E | `verify-task015a` `#03` | Sau khi A gửi `LOOT_PICKUP`, `lootDrops.has(dropId) === false` trên cả A & B | **PASS** |
| 7 | Client B không nhặt lại được loot đã bị nhặt | Live 2-Client E2E | `verify-task015a` `#03` & `verify-task015` `#19` | Ninja-loot bị chặn `LOOT_OWNED_BY_OTHER`; nhặt lại sau khi A nhặt bị chặn `LOOT_UNAVAILABLE`; PG chỉ lưu `item_wolf_fang x1` | **PASS** |
| 8 | Dungeon wave & seal gates đồng bộ đúng server | Live Server E2E | `verify-task015a` `#08` & `verify-task015` `#15` | `dng_srv_*` đồng bộ `currentWave`, `wavesCleared (0→1→2→3)`, `gateSanctuaryOpen`, `gateBossOpen`, 3 mobs Wave 1 (`HP 85→60`) | **PASS** |
| 9 | Boss HP đồng bộ đúng server | Live Server E2E | `verify-task015` `#15` | `WorldState.dungeons[id].bossHp` & `enemies[bossId].hp` cập nhật theo sát thương server cho tới `0/600` | **PASS** |
| 10 | Boss phase đổi đúng theo server (`1 → 2 → 3`) | Live Server E2E | `verify-task015` `#15` | Xác nhận đầy đủ chuyển pha `[1, 2, 3]` trên `ANCIENT RUIN GUARDIAN` từ server simulation | **PASS** |
| 11 | Boss chết & hoàn thành Dungeon đồng bộ | Live Server E2E | `verify-task015` `#15` | `bossDefeated=true`, `PG completionCount=1`, nhận thưởng lần 1 `200 (+150g)`, lần 2 `409` | **PASS** |
| 12 | Disconnect giữa trận không làm crash client/server | Live Multi-Client E2E | `verify-task015a` `#12` & `verify-task015` `#16` | Client A rời phòng giữa phiên/combat, lưu checkpoint PG, Room B không ảnh hưởng, `/health` OK | **PASS** |
| 13 | Reconnect hiển thị lại đúng WorldState | Live Multi-Client E2E | `verify-task015a` `#12` & `verify-task015` `#17` | Reconnect khôi phục đầy đủ `2` players + `3` server enemies + trạng thái PG (`gold=150`) | **PASS** |
| 14 | Không có local EnemyAI chạy khi `ONLINE` | Live Chrome GPU E2E | `verify-task015a` `#14` | `diag.mode === "ONLINE"`, `diag.localEnemyCount === 0`, `diag.localSimTicksExecuted === 0` (cả Plaza & Outskirts) | **PASS** |
| 15 | Không có local Combat simulation khi `ONLINE` | Live Chrome GPU E2E | `verify-task015a` `#14` | `localSimTicksExecuted === 0`, `serverSyncTicksExecuted > 0`; đánh/skill chỉ gửi intent lên server | **PASS** |
| 16 | Không leak mesh/material sau 20 lần reconnect | Live Chrome GPU E2E | `verify-task015a` `#16` | **20/20 chu kỳ reconnect liên tiếp:** meshes `580 → 580 (delta = 0)`, materials `120 → 120 (delta = 0)` | **PASS** |
| 17 | Không tạo duplicate player/enemy | Live Chrome GPU E2E | `verify-task015a` `#14`, `#16` | Trước & sau 20 lần reconnect: `remotePlayerCount === 1`, `renderedServerEnemyCount === 3` (0 trùng) | **PASS** |
| 18 | Không có console errors trong trình duyệt | Live Chrome GPU E2E | `verify-task015a` `#18` | CDP `Log.entryAdded` & `Runtime.exceptionThrown`: **`consoleErrors = 0`, `pageErrors = 0`** | **PASS** |
| 19 | Build và Typecheck toàn bộ workspace | Build / Typecheck | `npm run typecheck && npm run build` | **5/5 workspaces PASS** (`shared`, `database`, `api`, `realtime`, `web` — Vite `3338 modules` trong `1.45s`) | **PASS** |
| 20 | Regression Task 004–014-A & Task 015 không vỡ | Full Regression | `verify-task015` (`25/25`) + `verify-task014a` (`14/14`) | Toàn bộ Auth, Persistence, Security Hardening, Concurrency Locks, Anti-Cheat & Task 003 guest smoke PASS 100% | **PASS** |

---

## 3. Kết quả Hiệu năng Thực đo (Mục I)

### 3.1. Client Babylon.js (Google Chrome GPU — ANGLE D3D11, `1280×800`)

| Ngữ cảnh đo | FPS Thực tế | Meshes | Materials | Colliders | Local Enemies / Local Sim Ticks | Console / Page Errors |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Sanctuary Plaza (`ONLINE · 2P`, 3 NPCs, 3 server enemies) | **128 FPS** | `580` | `120` | `108` | `0` / `0` | `0` / `0` |
| Sau 20 chu kỳ reconnect liên tiếp (Sanctuary Plaza) | **128 FPS** | **`580` (`Δ=0`)** | **`120` (`Δ=0`)** | `108` | `0` / `0` | `0` / `0` |
| Emerald Outskirts (trực diện 2 server Forest Wolf + Target Frame) | **135 FPS** | `608` | `120` | `108` | `0` / `0` | `0` / `0` |

### 3.2. Colyseus Server Authoritative (`20 Hz` · `verify-task015-multiplayer.mjs` live run)

| Số Client Đồng thời | Avg Tick (ms) | P95 Tick (ms) | Max Tick (ms) | RSS (MB) | Heap Used (MB) | Snapshot (~Bytes) | Avg RTT (ms) | Messages Sent |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **2 clients** | `0.054 ms` | `0.161 ms` | `0.239 ms` | `102.11 MB` | `29.50 MB` | `~572 B` | `1.25 ms` | `96` |
| **5 clients** | `0.059 ms` | `0.096 ms` | `0.107 ms` | `101.93 MB` | `29.53 MB` | `~974 B` | `1.30 ms` | `240` |
| **10 clients** | `0.082 ms` | `0.178 ms` | `0.382 ms` | `102.45 MB` | `29.62 MB` | `~1600 B` | `1.05 ms` | `480` |

- Trạng thái `PersistenceQueue` sau phiên E2E Task 015-A: `enqueued = 43`, `succeeded = 43`, `retried = 0`, `failed = 0`, `pending = 0`.

---

## 4. Bằng chứng Ảnh chụp Thực tế (`docs/evidence/task015a/`)

| Sanctuary Plaza — `ONLINE · 2P`, Remote Player `Aria_6tkw`, `127 FPS`, `580` Meshes | Emerald Outskirts — Server Forest Wolves + Target `CHASE · 100/100 HP`, `135 FPS` |
| :---: | :---: |
| ![Online Authoritative WorldState Synced](evidence/task015a/01_online_authoritative_worldstate_synced.png) | ![Outskirts Server Wolves Rendered](evidence/task015a/02_outskirts_server_wolves_rendered.png) |

---

## 5. Danh sách File Tạo mới & Chỉnh sửa

### Tạo mới
- `docs/TASK_015A_AUDIT.md` — Bảng kiểm toán 6 hệ thống trước khi code.
- `docs/TASK_015A_DESIGN.md` — Thiết kế `WorldStateAdapter`, `WorldStateRenderer`, chế độ authority & 0-leak reconnect.
- `docs/TASK_015A_REPORT.md` — Báo cáo kiểm thử và nghiệm thu Task 015-A.
- `apps/web/src/game/network/WorldStateAdapter.ts` — Trích xuất snapshot + diff ổn định theo ID.
- `apps/web/src/game/network/WorldStateRenderer.ts` — Render Remote Players, Server Enemies/Boss, Server Loot Drops, Server Dungeon Seal Gates & Boss Telegraph AoE.
- `scripts/verify-task015a-worldstate.mjs` — Bộ kiểm thử E2E thực tế 2 client + Chrome GPU + 20× reconnect leak check.
- `docs/evidence/task015a/01_online_authoritative_worldstate_synced.png`
- `docs/evidence/task015a/02_outskirts_server_wolves_rendered.png`

### Chỉnh sửa
- `apps/web/src/game/network/RealtimeClient.ts` — `NetworkAuthorityMode`, backoff reconnect, đăng ký đủ sự kiện server & `retryManualReconnect()`.
- `apps/web/src/game/engine/GameEngine.ts` — Cắt đứt hoàn toàn local simulation khi `ONLINE`, tích hợp `WorldStateRenderer`, khử lặp toast, `getAuthorityDiagnostics()`.
- `apps/web/src/game/combat/CombatManager.ts` — `recordServerCritical(...)` & `targetOverride` cho Target Frame từ server.
- `apps/web/src/services/playerApi.ts` — Bổ sung `claimDungeonReward(...)`.
- `apps/web/src/stores/useGameStore.ts`, `apps/web/src/components/GameCanvas.tsx`, `apps/web/src/components/GameHUD.tsx` — Badge trạng thái `ONLINE · XP · Yms`, banner `RECONNECTING` / `DISCONNECTED` + nút thử lại.
- `apps/web/index.html` — Inline SVG favicon loại bỏ lỗi `/favicon.ico` 404.
- `apps/realtime/src/events/GameplayEvent.ts`, `apps/realtime/src/simulation/DungeonSimulation.ts`, `apps/realtime/src/persistence/AuthoritativeGameplaySink.ts`, `apps/realtime/src/rooms/WorldRoom.ts` — Lưu trạng thái `DUNGEON_EXITED` vào PostgreSQL và xử lý close code `1000` / `wasReplaced` tránh ghost player khi reconnect.
- `docs/DEVELOPMENT_STATUS.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/SECURITY_NOTES.md`, `README.md`.

---

## 6. Giới hạn Trung thực Còn tồn tại

1. **Đồ họa nhân vật & quái:** Vẫn dùng procedural Babylon.js mesh theo đúng phạm vi Task 015-A (chưa thay thế bằng asset GLB/GLTF).
2. **Inventory / Equipment `PLAYER_ACTION`:** Thao tác mặc/tháo trang bị, dùng bình hồi phục, vứt vật phẩm vẫn đi qua REST API `apps/api` (được bảo vệ bằng JWT + Ownership + `FOR UPDATE` transaction trên PostgreSQL) và đồng bộ lại snapshot; chưa chuyển sang WebSocket message riêng.
3. **Ngoài phạm vi Task 015-A:** Chưa triển khai Party/Guild, Trading, Shop/Crafting hoặc mở rộng đa node bằng Redis.
4. **Chế độ Offline Prototype:** Chỉ dành cho luồng không có session xác thực; khi đã đăng nhập Online, mọi sự cố mạng luôn giữ chế độ `RECONNECTING` / `DISCONNECTED` và tạm dừng mutation gameplay cho tới khi kết nối lại thành công.
