# TASK 017 REPORT — WORLD MULTIPLAYER EXPANSION (MAP INSTANCE & ZONE TRANSITION)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Repository:** `https://github.com/trung-2006/INFINITE-REALM-ONLINE` (nhánh `main`)
- **Base Commit (Task 016):** `e159cf5de6416fd6699e1a2d9684848df06adfc8`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử thực tế:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · PostgreSQL `17.12` (`postgresql-x64-17`) · Colyseus `0.18.12` (20 Hz) · Babylon.js `9` · React `19` · Vite `8.4.6` · Google Chrome GPU (`ANGLE D3D11`)

---

## 1. Tóm tắt Kiến trúc Đã Triển khai

1. **Configuration-Driven World Hierarchy (`packages/shared/src/worldRegistry.ts`):**
   - Chuẩn hóa đầy đủ phân cấp `World → Floor (floor_01) → Map (floor_01_aethelgard, dungeon_aethelgard_ruins) → Zone → SpawnPoint & TransitionPortal`.
   - Chuẩn hóa 5 khu vực Floor 1 (**`SANCTUARY_PLAZA`**, **`EMERALD_OUTSKIRTS`**, **`LUMINA_MYSTIC_FOREST`**, **`AETHELGARD_DUNGEON_GATE`**, **`AETHELGARD_ANCIENT_RUINS`**) kèm ánh xạ alias 100% tương thích ngược (`STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE`), giữ nguyên NPC Aeliana/Blacksmith/Scholar, 3 Forest Wolves, 4 Quests và Boss 3 Phase `ANCIENT RUIN GUARDIAN`.
2. **Multi-Instance Room Management & Global Anti-Duplicate (`apps/realtime/src/world/`):**
   - **`RealtimeNodeCoordinator.ts`** (interface seam `IRealtimeNodeCoordinator` sẵn sàng mở rộng đa node, vận hành in-process không cần Redis): giữ 1 `PartyManager` duy nhất toàn node, bảng hiện diện toàn cục `characterPresence` cưỡng chế **0 duplicate player** xuyên tất cả Colyseus Rooms, và định tuyến sự kiện Party/Chat/Travel xuyên Room.
   - **`MapInstanceManager.ts`:** quản lý `ZoneInstanceRecord` theo cấu hình sức chứa từng zone, theo dõi occupancy + timed reservations, tự động tạo overflow shard (`inst_f1_sanctuary_plaza_01 → _02`) khi đầy.
   - **`WorldRoom.ts` & `index.ts`:** đăng ký `filterBy(["instanceKey"])`, gắn metadata Colyseus (`floorId`, `mapId`, `zoneKey`, `instanceKey`, `capacity`, `instancePolicy`), chỉ spawn quái thuộc đúng `zoneKey` trong room sharded (giảm `~88%` dung lượng snapshot mỗi client!).
3. **Safe Room Transfer 8 Bước (`apps/realtime/src/world/MapTransitionManager.ts`):**
   - Thực thi đầy đủ 8 bước: **Validate** (auth, portal từ Registry, khoảng cách, sống/chết, level, cooldown `1.2s`, anti-spam, chặn mọi tọa độ/map/zone giả bằng Zod `.strict()`) → **Reserve Destination** → **Prepare Character Snapshot + Pre-Transfer Checkpoint** → **Confirm Destination Room Ready** → **Issue `transferId` (`MAP_TRANSFER_READY`)** → **Consume `transferId` nguyên tử tại Room đích + Sync WorldState** → **Evict & Cleanup Source State** → **Confirm `MAP_TRANSFER_COMPLETE` + Auto Timeout & Rollback**.
4. **Cross-Zone Party & Party Travel (`PartyHUD.tsx`, `RealtimeClient.ts`, `GameEngine.ts`):**
   - Mở rộng `PartyMemberState` / `PartyMemberDTO` đồng bộ `mapId`, `zoneId`, `instanceId` theo thời gian thực xuyên Room; Party Chat & Party Dungeon hoạt động hoàn chỉnh khi thành viên di chuyển giữa các Zone.
   - Leader có thể gửi **Party Travel Request** (`✦ Gọi nhóm tới đây`) → thành viên nhận popup `Triệu tập Di chuyển Party` để chủ động **Di chuyển cùng** (thực thi Safe Room Transfer sang đúng instance của Leader) hoặc **Từ chối** (không bao giờ tự ý kéo người chơi).
   - Client `RealtimeClient.executeRoomTransfer` + `GameEngine.onMapTransferComplete` dọn sạch toàn bộ thực thể động cũ (`worldStateRenderer.clearAllDynamicEntities()`) khi chuyển phòng → **`0` mesh leak** (`584 → 584`).

---

## 2. Kết quả Toàn bộ 24 Bài Kiểm thử Bắt buộc (Mục XII)

Tổng hợp 5 suite đã chạy thật (**96/96 test PASS, 0 FAIL**):
- `node scripts/verify-task017-world.mjs` → **23/23 PASS (0 FAIL)**
- `node scripts/verify-task016-party.mjs` → **25/25 PASS (0 FAIL)** (regression)
- `node scripts/verify-task015a-worldstate.mjs` → **9/9 PASS (0 FAIL)** (regression)
- `node scripts/verify-task015-multiplayer.mjs` → **25/25 PASS (0 FAIL)** (regression)
- `node scripts/verify-task014a-security.mjs` → **14/14 PASS (0 FAIL)** (regression)
- `npm run typecheck && npm run build` → **5/5 Workspaces PASS (0 errors)**

| # | Yêu cầu Kiểm thử (Mục XII) | Loại Test | Kết quả Thực đo | Trạng thái |
| :---: | --- | --- | --- | :---: |
| 1 | Chuyển City → Outskirts | Live Multi-Room E2E | `portal_city_to_outskirts` → `inst_f1_emerald_outskirts_01`, server spawn `(0,0,39)`, `3` wolves | **PASS** |
| 2 | Chuyển Outskirts → Forest | Live Multi-Room E2E | `portal_outskirts_to_forest` → `inst_f1_lumina_mystic_forest_01`, spawn `z=75` | **PASS** |
| 3 | Chuyển Forest → Dungeon Gate | Live Multi-Room E2E | `portal_forest_to_gate` → `inst_f1_aethelgard_dungeon_gate_01`, spawn `z=111` | **PASS** |
| 4 | Vào Dungeon | Live E2E | `DUNGEON_ENTER` từ `AETHELGARD_DUNGEON_GATE` → `dng_srv_*`, `mapId=dungeon_aethelgard_ruins` | **PASS** |
| 5 | Rời Dungeon | Live E2E | `DUNGEON_EXIT` → quay về `DUNGEON_GATE` (`z=113.5`) an toàn | **PASS** |
| 6 | Chuyển vùng không mất EXP | Live + PostgreSQL | Hạ Forest Wolf (+25 EXP) → chuyển qua 3 vùng + Dungeon → live `EXP=25`, PG `EXP=25` | **PASS** |
| 7 | Chuyển vùng không mất Inventory | Live + PostgreSQL | Số lượng stack túi đồ trong PG giữ nguyên (`7/30`) sau toàn bộ chuyển vùng | **PASS** |
| 8 | Chuyển vùng không mất Equipment | Live + PostgreSQL | `equip_apprentice_sword` vẫn đang trang bị trong PG sau 3 lần chuyển vùng | **PASS** |
| 9 | Chuyển vùng không mất Party | Live Cross-Room E2E | Party `2/5` giữ nguyên qua 3 room khác nhau; Party Chat gửi từ Dungeon Gate đến Sanctuary Plaza thành công | **PASS** |
| 10 | Hai người cùng khu vực nhìn thấy nhau | Live Room E2E | Cả A & B trong `inst_f1_sanctuary_plaza_01` thấy đúng `players=2, enemies=0` | **PASS** |
| 11 | Hai người khác khu vực không nhận entity thừa | Live Isolation E2E | Sanctuary(`players=1, enemies=0`) tách biệt hoàn toàn Outskirts(`players=1, enemies=3`) | **PASS** |
| 12 | Không duplicate player | Global + Sharding | `metrics.globalPlayers=2` (0 trùng); overflow sharding `inst_f1_sanctuary_plaza_01 → _02` | **PASS** |
| 13 | Chống giả mạo tọa độ đích | Live Security E2E | Gửi `x/z` hoặc `destinationZoneId` giả → `FORBIDDEN_CLIENT_FIELD`; đứng xa cổng → `PORTAL_OUT_OF_RANGE` | **PASS** |
| 14 | Chống chuyển vùng liên tục | Live Security E2E | Gửi yêu cầu thứ 2 ngay sau transfer bị chặn `TRANSITION_COOLDOWN` | **PASS** |
| 15 | Transfer timeout | Unit / Clock TTL | Quá hạn `transferTimeoutMs` → tự động rollback, reservation `1→0`, tiêu thụ muộn bị `TRANSFER_EXPIRED` | **PASS** |
| 16 | Transfer rollback | Unit / Failure Sim | Destination room lỗi → `TRANSFER_ROLLED_BACK`, `reservations=0`, `pendingTransfers=0` | **PASS** |
| 17 | Disconnect trong quá trình transfer | Live Multi-Room E2E | Ngắt kết nối sau `MAP_TRANSFER_READY` → `WorldRoom.onLeave` tự rollback, `pendingTransfers=0` | **PASS** |
| 18 | Reconnect sau transfer | Live + PostgreSQL | Reconnect tải đúng `zoneId=DUNGEON_GATE` (`z=111`) từ PG, Party `2/5` còn nguyên | **PASS** |
| 19 | Party member ở 2 khu vực + Party Travel | Live Cross-Room E2E | Hiển thị `DUNGEON_GATE` vs `STARTING_CITY`; Leader gửi Travel → B chưa tự bay; B Accept → vào đúng instance của A | **PASS** |
| 20 | Dungeon Party vẫn hoạt động | Live Party Dungeon | A & B khởi tạo & tham gia `dng_pty_*` sạch sẽ ngay từ phòng `AETHELGARD_DUNGEON_GATE` | **PASS** |
| 21 | 20 lần chuyển vùng liên tiếp không leak | 20× Transfer Stress | `20/20` transfers OK: `activeOccupancy=1`, `pendingTransfers=0`, `reservations=0`, Chrome `584→584` meshes | **PASS** |
| 22 | Không console errors | Live Chrome GPU E2E | Cross-zone Party HUD, Party Travel Invite & chuyển thật sang `inst_f1_emerald_outskirts_01` (`127 FPS`) → **`0` console / page errors** | **PASS** |
| 23 | Build/typecheck toàn bộ workspace | Build / Typecheck | **5/5 workspaces PASS** (`shared`, `database`, `api`, `realtime`, `web` — Vite `3341 modules` trong `1.51s`) | **PASS** |
| 24 | Regression Task 014-A → Task 016 | Full Regression | Task 016 (`25/25`) + Task 015-A (`9/9`) + Task 015 (`25/25`) + Task 014-A (`14/14`) = **73/73 PASS** | **PASS** |

---

## 3. Kết quả Hiệu năng Đa Vùng & Đa Instance Thực đo (Mục XIII)

| Kịch bản | Clients | Zones | Instances | Avg Tick (ms) | Avg RTT (ms) | P95 RTT (ms) | Snapshot / Client | RSS (MB) | Heap (MB) | Entities | Chrome GPU FPS |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 2 clients (2 Zones) | **2** | **2** | **2** | `0.028 ms` | `0.90 ms` | `2 ms` | **`142 B`** | `95.31 MB` | `29.97 MB` | `6` | `127 FPS` |
| 5 clients (4 Zones) | **5** | **4** | **4** | `0.019 ms` | `0.44 ms` | `1 ms` | **`217 B`** | `97.23 MB` | `29.16 MB` | `9` | `127 FPS` |
| 10 clients (4 Zones / 5 Instances + Shard `#02`) | **10** | **4** | **5** | `0.018 ms` | `0.70 ms` | `2 ms` | **`218 B`** | `97.82 MB` | `29.86 MB` | `14` | `127 FPS` |

- **Nhận xét:** Phân tách instance theo Zone giúp giảm dung lượng snapshot truyền tới từng client từ `~1600–2598 B` (1 phòng chung) xuống còn **`142–218 B`** (**giảm ~88% băng thông**) trong khi giữ `avgTick` chỉ `0.018 ms` (dư `99.96%` ngân sách `50 ms/tick`).

---

## 4. Bằng chứng Ảnh chụp Thực tế (`docs/evidence/task017/`)

| Popup `Triệu tập Di chuyển Party` (trước transfer, `floor_01_shared`, `120 FPS`, `584` meshes) | Sau Safe Room Transfer vào `inst_f1_emerald_outskirts_01` (`127 FPS`, `584` meshes `Δ=0`, `Gear 1/6`, `25 EXP`) |
| :---: | :---: |
| ![Cross-Zone Party and Travel Invite](evidence/task017/01_cross_zone_party_and_travel_invite.png) | ![Transferred to Outskirts Instance Live](evidence/task017/02_transferred_to_outskirts_instance_live.png) |

---

## 5. Giới hạn & Định hướng Mở rộng Trung thực

1. **Single-Node Coordinator (không dùng Redis trong Task 017):** `LocalNodeCoordinator` vận hành tối ưu cho 1 node Colyseus; interface `IRealtimeNodeCoordinator` đã được tách sạch làm seam để thay bằng adapter Redis Pub/Sub + Presence ở giai đoạn mở rộng đa node sau này.
2. **Đồ họa 3D:** Giữ nguyên procedural mesh hiện tại theo đúng phạm vi Task 017 (nâng cấp visual asset thuộc Task 019).
