# INFINITE REALM ONLINE — INSTANCE WORLD ARCHITECTURE

- **Tài liệu:** Kiến trúc thế giới theo mô hình INSTANCE cho 100 Floor.
- **Thuộc task:** Task 019-D-PRE — 100-Floor World Design Foundation.
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**; **chỉ mô tả data model và tích hợp, không viết code, không thay đổi runtime**.
- **Tham chiếu:** [WORLD_BIBLE.md](WORLD_BIBLE.md) · [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) · [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md) · [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md) · [../TASK_017_REPORT.md](../TASK_017_REPORT.md) · [../TASK_017_DESIGN.md](../TASK_017_DESIGN.md)

---

## 1. Nguyên Tắc Cốt Lõi

**WORLD CONNECTION = INSTANCE** là quyết định thiết kế bị khóa của Task 019-D-PRE:

1. **Không tạo một instance/bản đồ liền mạch duy nhất cho cả 100 Floor.** Mỗi Floor gồm nhiều instance độc lập (thành phố, ngoại thành/rừng, làng, dungeon, raid, Boss Arena, khu bí mật).
2. **Kế thừa và mở rộng Task 017** — không phát minh hệ thống song song:
   - **World Registry** (`packages/shared/src/worldRegistry.ts`): cây phân cấp `World → Floor → Map → Zone → SpawnPoint / TransitionPortal`.
   - **MapInstanceManager**: cấp phát instance theo `instanceKey`, kiểm soát `capacity`, giữ chỗ tạm thời (timed reservation), tự động chia shard `_01 → _02` khi đầy.
   - **MapTransitionManager**: quy trình **Safe Room Transfer 8 bước** (validate → reserve → snapshot/checkpoint → confirm destination → `transferId`/`MAP_TRANSFER_READY` → atomic consume tại đích → evict nguồn → `MAP_TRANSFER_COMPLETE`, timeout `8s` rollback).
   - **RealtimeNodeCoordinator**: hiện là in-process single-node coordinator có seam mở rộng multi-node; quản lý `characterPresence` toàn cục (mỗi nhân vật chỉ tồn tại ở một nơi, không nhân bản), `PartyManager` dùng chung và `sendToCharacter`.
   - **Colyseus room filter:** phòng realtime lọc theo `filterBy(["instanceKey"])` kèm metadata; client chuyển phòng bằng `RealtimeClient.executeRoomTransfer` và dọn dynamic entity bằng `worldStateRenderer.clearAllDynamicEntities()`.
3. **Mỗi instance có một `instanceKey` duy nhất**; mọi thực thể (người chơi, quái, NPC, Boss) chỉ tồn tại trong đúng một instance tại một thời điểm.
4. **Thiết kế dữ liệu trước, code sau:** tài liệu này định nghĩa schema và luồng; việc hiện thực hóa thuộc task riêng (ví dụ Task 019-E) sau khi Game Director nghiệm thu.

---

## 2. Mô Hình Dữ Liệu Instance

### 2.1. Trường dữ liệu bắt buộc

Mỗi instance được mô tả bằng 14 trường kiến trúc sau (không phải code runtime):

| Trường | Kiểu dữ liệu (đề xuất) | Mô tả | Ví dụ |
| --- | --- | --- | --- |
| `floorId` | string (`floor_01` … `floor_100`) | Floor sở hữu instance | `floor_01` |
| `regionId` | string (`region_01_aethelgard` … `region_10_origin`) | Region của Floor | `region_01_aethelgard` |
| `mapId` | string | Map logic trong World Registry | `floor_01_aethelgard`, `f001_aethelgard_dungeon` |
| `instanceType` | enum | Một trong 8 loại tại Mục 2.2 | `CITY` |
| `instanceKey` | string | Khóa duy nhất của instance runtime | `inst_f001_city_01` (legacy `inst_f1_sanctuary_plaza_01`) |
| `spawnPoint` | object `{ id, x, y, z, yaw }` | Điểm xuất hiện mặc định khi vào instance | `spawn_starting_city` (0, 0, 26) |
| `entryPoints` | array `<EntryPoint>` | Danh sách cổng/đường vào (từ instance khác hoặc từ spawn) | `portal_outskirts_to_city` |
| `exitPoints` | array `<ExitPoint>` | Danh sách cổng/đường ra tới instance khác | `portal_city_to_outskirts` |
| `capacity` | number | Số người chơi tối đa trong một instance (trước khi overflow shard) | `30` (CITY), `5` (DUNGEON), `20` (RAID) |
| `recommendedLevel` | number \| range | Cấp độ đề xuất / yêu cầu tối thiểu | `1`–`5` cho Floor 1 |
| `environmentProfile` | string / object | Hồ sơ môi trường: địa hình, thời tiết, nhiệt độ, sương, hiệu ứng nền | `grassland_day_mild` |
| `musicProfile` | string | Hồ sơ âm nhạc/âm thanh nền | `bgm_aethelgard_city` |
| `lightingProfile` | string / object | Hồ sơ ánh sáng: hướng nắng, màu sương, cường độ, shadow budget | `dawn_golden_soft` |
| `connectedInstances` | array `<InstanceLink>` | Danh sách instance liên kết (hai chiều) kèm điều kiện | `[{ to: "inst_f001_outskirts_01", via: "portal_city_to_outskirts", requiresLevel: 1 }]` |

### 2.2. Tám loại Instance

| `instanceType` | Vai trò | Chế độ | Capacity tham chiếu | Ghi chú |
| --- | --- | --- | :---: | --- |
| `CITY` | Thành phố trung tâm massive (safe hub) | `SHARDED_ZONE` | 25–30/shard (overflow `_02`, `_03`…) | Không PvP, không quái tấn công; đủ 8 nhóm quận |
| `VILLAGE` | Làng phụ (2 làng/Floor theo registry) | `SHARDED_ZONE` | 15–25 | Có dịch vụ nhẹ, quest phụ, lore địa phương |
| `WILDERNESS` | Đồng bằng, đồi, sa mạc, tuyết, núi, bãi biển… | `SHARDED_ZONE` | 25–30 | Có quái thường, tài nguyên, portal sang forest/village |
| `FOREST` | Rừng, rừng cổ, rừng pha lê, rừng sen… | `SHARDED_ZONE` | 20–25 | Có quái, cơ chế khám phá, lối vào dungeon/secret |
| `DUNGEON` | Dungeon riêng của Floor (nhiều sub-zone) | `PRIVATE_DUNGEON` | 5 (party) | Tạo theo run; reset khi không còn người; rate limit vào/ra |
| `RAID` | Raid 20 người tại Floor mốc (010, 020, …, 100) | `PRIVATE_RAID` | 20 | Nhiều phase, cơ chế phối hợp, tiến độ riêng |
| `BOSS_ARENA` | Đấu trường Floor Boss tách biệt | `PRIVATE_ARENA` | 5 (đơn/party) hoặc 20 (raid) | Cô lập hoàn toàn khỏi thành phố/wilderness |
| `SECRET_AREA` | Khu bí mật, Secret Vault, hang ẩn | `PRIVATE` / `SHARDED` | 5–10 | Mở bằng điều kiện khám phá; chứa bản đồ, lore, cảnh báo The Unmaking |

### 2.3. Quy ước định danh

| Thành phần | Định dạng | Ví dụ |
| --- | --- | --- |
| Floor ID | `floor_01` … `floor_100` | `floor_01`, `floor_61`, `floor_100` |
| Region ID | `region_01_aethelgard` … `region_10_origin` | `region_08_infernal` |
| Map ID | `f{NNN}_{slug}_{type}` (Floor 1 giữ legacy `floor_01_aethelgard` / `dungeon_aethelgard_ruins`) | `f061_glaciera_city`, `f061_glaciera_dungeon` |
| City | `inst_f{NNN}_city_01` (shard `_02`) | `inst_f061_city_01` |
| Wilderness | `inst_f{NNN}_outskirts_01` / `inst_f{NNN}_wild_01` | `inst_f061_outskirts_01` |
| Forest | `inst_f{NNN}_forest_01` | `inst_f061_forest_01` |
| Village | `inst_f{NNN}_village_{slug}_01` | `inst_f061_village_isfjord_01` |
| Dungeon | `inst_f{NNN}_dungeon_{runId}` | `inst_f061_dungeon_r_7f3a` |
| Boss Arena | `inst_f{NNN}_boss_{runId}` | `inst_f061_boss_r_7f3a` |
| Raid | `inst_f{NNN}_raid_{runId}` (chỉ Floor mốc) | `inst_f070_raid_r_2c9d` |
| Secret Area | `inst_f{NNN}_secret_{slug}_01` | `inst_f061_secret_frost_sigil_core_01` |

> **Tương thích runtime Task 017 (Floor 1):** các key runtime hiện tại `inst_f1_sanctuary_plaza_01`, `inst_f1_emerald_outskirts_01`, `inst_f1_lumina_mystic_forest_01`, `inst_f1_aethelgard_dungeon_gate_01`, shard overflow `_02`, và dungeon key `dng_srv_*` / `dng_pty_*` **không bị đổi** trong Task 019-D-PRE. Các key `inst_f001_*` trong tài liệu thiết kế là alias/chuẩn hóa tương lai; khi triển khai phải map tương thích (xem [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md)).

### 2.4. Ví dụ mô tả (pseudo-schema, không phải code runtime)

```json
{
  "floorId": "floor_01",
  "regionId": "region_01_aethelgard",
  "mapId": "floor_01_aethelgard",
  "instanceType": "CITY",
  "instanceKey": "inst_f001_city_01",
  "legacyInstanceKey": "inst_f1_sanctuary_plaza_01",
  "spawnPoint": { "id": "spawn_starting_city", "x": 0, "y": 0, "z": 26, "yaw": 0 },
  "entryPoints": [
    { "id": "portal_outskirts_to_city", "fromInstance": "inst_f001_outskirts_01", "x": 0, "y": 0, "z": 36, "requiresLevel": 1 }
  ],
  "exitPoints": [
    { "id": "portal_city_to_outskirts", "toInstance": "inst_f001_outskirts_01", "x": 0, "y": 0, "z": 32, "targetSpawn": "spawn_outskirts", "requiresLevel": 1, "cooldownMs": 1500 }
  ],
  "capacity": 30,
  "recommendedLevel": 1,
  "environmentProfile": "aethelgard_plaza_day_mild",
  "musicProfile": "bgm_aethelgard_sanctuary",
  "lightingProfile": "dawn_golden_soft",
  "connectedInstances": [
    { "to": "inst_f001_outskirts_01", "via": "portal_city_to_outskirts" },
    { "to": "inst_f001_village_hearthford_01", "via": "gate_west_road" }
  ]
}
```

```json
{
  "floorId": "floor_01",
  "regionId": "region_01_aethelgard",
  "mapId": "f001_aethelgard_dungeon",
  "legacyMapId": "dungeon_aethelgard_ruins",
  "instanceType": "DUNGEON",
  "instanceKey": "inst_f001_dungeon_{runId}",
  "legacyInstanceKeyPattern": "dng_pty_* / dng_srv_*",
  "spawnPoint": { "id": "spawn_dungeon_entrance", "x": 0, "y": 0, "z": 0, "yaw": 0 },
  "entryPoints": [
    { "id": "portal_gate_to_dungeon", "fromInstance": "inst_f001_ruins_gate_01", "x": 0, "y": 0, "z": 0, "requiresLevel": 2, "partyOnly": true }
  ],
  "exitPoints": [
    { "id": "dungeon_exit_to_gate", "toInstance": "inst_f001_ruins_gate_01", "x": 0, "y": 0, "z": 0, "targetSpawn": "spawn_dungeon_gate" }
  ],
  "capacity": 5,
  "recommendedLevel": "2–5",
  "environmentProfile": "ancient_ruins_interior_dusty",
  "musicProfile": "bgm_aethelgard_dungeon",
  "lightingProfile": "ruin_torch_amber",
  "connectedInstances": [
    { "to": "inst_f001_boss_{runId}", "via": "boss_chamber_seal_gate" },
    { "to": "inst_f001_ruins_gate_01", "via": "dungeon_exit_to_gate" }
  ]
}
```

> Các giá trị như `environmentProfile`, `musicProfile`, `lightingProfile` trong ví dụ là tên định danh hồ sơ thiết kế; catalog chi tiết sẽ do task triển khai runtime định nghĩa.

### 2.5. Mối quan hệ Instance ↔ Task 017

```mermaid
flowchart TD
  W["World: world_infinite_realm"] --> F1["Floor: floor_01"]
  F1 --> M1["Map: floor_01_aethelgard"]
  F1 --> M2["Map: dungeon_aethelgard_ruins"]
  M1 --> Z1["Zone: SANCTUARY_PLAZA (CITY shard)"]
  M1 --> Z2["Zone: EMERALD_OUTSKIRTS (WILDERNESS shard)"]
  M1 --> Z3["Zone: LUMINA_MYSTIC_FOREST (FOREST shard)"]
  M1 --> Z4["Zone: AETHELGARD_DUNGEON_GATE (WILDERNESS shard)"]
  M2 --> Z5["Zone: AETHELGARD_ANCIENT_RUINS (PRIVATE_DUNGEON)"]
  Z5 --> SZ["Sub-zones: DUNGEON_ENTRANCE → ... → BOSS_CHAMBER"]
  Z1 --> SP["SpawnPoint / TransitionPortal"]
```

- **World Registry** vẫn là nguồn sự thật cho phân cấp Floor/Map/Zone/Portal.
- **MapInstanceManager** cấp phát `instanceKey` và shard; với 100 Floor, mỗi Floor có namespace `inst_f{NNN}_*` riêng nên không xung đột.
- **MapTransitionManager** xử lý mọi chuyển map (kể cả chuyển Floor/Region) qua cùng một quy trình Safe Room Transfer.
- **RealtimeNodeCoordinator** giữ `characterPresence` toàn cục nên một nhân vật không thể xuất hiện đồng thời ở hai instance khi chuyển tầng.

---

## 3. Các Luồng Chuyển Và Vận Hành

### 3.1. Người Chơi Chuyển Giữa Các Map (Safe Room Transfer)

Mọi chuyển cảnh (CITY ↔ WILDERNESS ↔ FOREST ↔ VILLAGE ↔ DUNGEON ↔ SECRET_AREA ↔ Floor khác) dùng quy trình 8 bước của Task 017:

1. **Validate:** kiểm tra payload Zod `.strict()`, portal hợp lệ, khoảng cách tới portal, `recommendedLevel`, cooldown.
2. **Reserve:** `MapInstanceManager` giữ chỗ tạm thời (timed reservation) trong instance đích; nếu đầy, chọn overflow shard `_02` hoặc trả lỗi bận.
3. **Snapshot + Checkpoint:** lưu trạng thái nhân vật (vị trí, máu, quest, inventory…) và checkpoint an toàn.
4. **Confirm Destination:** xác nhận instance đích còn sống và reservation còn hiệu lực.
5. **Phát `transferId` + `MAP_TRANSFER_READY`:** client chuẩn bị chuyển phòng realtime.
6. **Atomic Consume tại đích:** trừ reservation, ghi nhận nhân vật vào instance đích (chống double-spend).
7. **Evict nguồn:** xóa nhân vật khỏi instance nguồn, cập nhật `characterPresence`.
8. **`MAP_TRANSFER_COMPLETE`:** client vào phòng mới, dọn entity động cũ (`worldStateRenderer.clearAllDynamicEntities()`); nếu quá **timeout `8s`** thì rollback về trạng thái trước chuyển.

**Chuyển Floor/Region:** cổng chuyển tầng (Great Ascent, Frost Descent, Frost Ascent, Ember Ascent, Light Ascent…) là `TransitionPortal` đặc biệt, yêu cầu thêm điều kiện: Floor Boss của tầng hiện tại đã bị đánh bại, level tối thiểu của Floor kế tiếp, và (với Floor mốc) hoàn thành Raid tương ứng.

### 3.2. Party Travel

- **Leader** gửi yêu cầu di chuyển tới instance đích (portal/Floor gate).
- Hệ thống gửi lời mời tới từng thành viên; thành viên **chấp nhận hoặc từ chối**; **không tự động kéo** người chơi đi.
- Thành viên chấp nhận đi qua cùng quy trình Safe Room Transfer (mỗi người có `transferId` riêng, cùng reservation nhóm nếu instance đích là DUNGEON/RAID/BOSS_ARENA).
- Nếu một thành viên rớt/timeout, những người còn lại vẫn vào đích; người rớt giữ nguyên trạng thái an toàn tại nguồn và có thể vào lại nếu instance còn chỗ.
- **Raid 20 người** dùng cơ chế tương tự với reservation nhóm 20 slot; nếu thiếu slot thì không khởi tạo raid.

### 3.3. Dungeon Instance Được Tạo Như Thế Nào

1. Người chơi/party tương tác cổng vào Dungeon tại `AETHELGARD_DUNGEON_GATE` (hoặc `inst_f{NNN}_dungeon_gate_01`).
2. Validate level, điều kiện quest/khóa (nếu có), **rate limit `dungeon_enter/exit 4 req / 5s`**.
3. `MapInstanceManager` kiểm tra xem đã có instance `PRIVATE_DUNGEON` phù hợp cho party chưa:
   - Party đang có run chưa đóng → tái sử dụng `dng_pty_{partyId}` / `inst_f{NNN}_dungeon_{runId}`.
   - Chưa có → tạo run mới với `runId` duy nhất, khởi tạo state quái, bẫy, sub-zone, Boss.
4. Với người chơi đơn hoặc server-run: tạo key `dng_srv_{...}` / `inst_f{NNN}_dungeon_{runId}`.
5. Thành viên đi qua Safe Room Transfer; khi tất cả rời đi hoặc run hoàn tất, instance được giải phóng (xem Mục 3.6).
6. **Floor 1 hiện tại:** dungeon `AETHELGARD_ANCIENT_RUINS` có sub-zone `DUNGEON_ENTRANCE … BOSS_CHAMBER`, capacity 5, level 2, gồm 3 wave quái, 2 Seal Gate, bẫy đá/nền sập và Boss `ANCIENT RUIN GUARDIAN` (600 HP, 3 phase). Thiết kế tương lai chỉ mở rộng không gian/tầng dungeon, **không thay đổi hành vi hiện tại** khi chưa có task riêng.

### 3.4. Xử Lý Khi Người Chơi Disconnect

- **Trong CITY/VILLAGE/WILDERNESS/FOREST (sharded):** nhân vật bị gỡ khỏi room realtime, `characterPresence` được cập nhật; nhân vật lưu checkpoint gần nhất; khi đăng nhập lại vào đúng instance/shard còn chỗ hoặc shard khác cùng map.
- **Trong DUNGEON/RAID:** nhân vật được giữ slot trong thời gian ân hạn ngắn (đề xuất 60–120 giây khi triển khai) để có thể kết nối lại vào run; nếu hết ân hạn hoặc party kết thúc run, nhân vật được đưa về điểm an toàn (`spawn_dungeon_gate` / thành phố) và slot được giải phóng.
- **Trong BOSS_ARENA:** tương tự với ân hạn ngắn; nếu Boss chưa bị đánh bại và party rời hết, Boss reset về trạng thái ban đầu; nếu Boss đã bị đánh bại, phần thưởng được chốt theo single reward claim hiện có (không nhân đôi khi reconnect).
- **Khi đang chuyển map (in-flight transfer):** nếu client mất kết nối trước `MAP_TRANSFER_COMPLETE`, hệ thống dùng `transferId` + snapshot để rollback an toàn (tối đa `8s`) về instance nguồn; không để nhân vật tồn tại ở hai nơi.
- **Ghi bền:** trạng thái nhân vật đi qua `PersistenceQueue`/checkpoint của Task 017 để không mất dữ liệu khi crash.

### 3.5. Boss Arena Được Cô Lập Ra Sao

- Khi người chơi/party vượt **Seal Gate** cuối dungeon (hoặc tương tác cổng Boss), hệ thống tạo/chuyển sang instance `BOSS_ARENA` riêng (`inst_f{NNN}_boss_{runId}`, capacity 5) tách hoàn toàn khỏi dungeon chính.
- **Cô lập trạng thái:** room realtime riêng theo `filterBy(["instanceKey"])`; không ai ngoài party vào được; không thể bị quấy rối hay nhận sự trợ giúp từ bên ngoài.
- **Đồng bộ Boss:** Boss chỉ tồn tại trong room Boss Arena; mọi đòn đánh, phase transition (ví dụ Phase 2 ở ≤70% HP, Phase 3 ở ≤30% HP) được server authority xử lý; client chỉ hiển thị.
- **Kết thúc trận:** khi Boss chết, hệ thống mở rương thưởng/portal trở về, đánh dấu Floor Boss defeated, ổn định Sigil Shard và (với Floor mốc) mở cổng chuyển tầng/Region; instance Boss Arena đóng sau khi tất cả người chơi rời đi hoặc hết thời gian đóng.
- **Raid 20 người (Floor mốc):** dùng `RAID` instance riêng (`inst_f{NNN}_raid_{runId}`, cap 20) hoặc mở rộng `BOSS_ARENA` capacity 20; kiến trúc chọn `RAID` riêng để tách cơ chế nhiều phase khỏi dungeon 5 người.

### 3.6. Khi Instance Hết Người Thì Được Giải Phóng Thế Nào

- **Sharded zones (CITY/VILLAGE/WILDERNESS/FOREST/SECRET_AREA công cộng):** khi số người chơi trong shard về 0 và hết thời gian chờ ngắn (grace period, đề xuất 30–60 giây), `MapInstanceManager` đánh dấu shard rỗng; shard `_02`+ có thể bị đóng và tài nguyên chunk/room được giải phóng; shard `_01` giữ "warm" hoặc tải lười (lazy load) theo chính sách runtime.
- **Private instances (DUNGEON/RAID/BOSS_ARENA):** giải phóng ngay khi không còn người chơi và hết ân hạn disconnect; xóa state run, thu hồi `runId`, giải phóng room và asset đã nạp cho run đó.
- **Client:** khi rời instance, client dọn dynamic entity (`clearAllDynamicEntities()`) và giải phóng asset không còn tham chiếu theo cơ chế cache/ref-count hiện có (tương thích các kiểm tra cache của Task 019-B/019-B-HF/019-B-P/019-C-HF).
- **Chống rò rỉ:** không giữ tham chiếu tới instance đã đóng; không giữ asset container của Floor cũ khi đã chuyển sang Floor khác (trừ cache dùng chung có giới hạn theo task tối ưu sau này).

### 3.7. Sơ Đồ Luồng Tổng Quát

```mermaid
sequenceDiagram
  participant P as Player/Party
  participant G as Gate/Portal
  participant T as MapTransitionManager
  participant I as MapInstanceManager
  participant R as RealtimeNodeCoordinator
  P->>G: Tương tác cổng (CITY → WILDERNESS / DUNGEON / FLOOR GATE)
  G->>T: Request transfer (Zod strict, level, distance, cooldown)
  T->>I: Reserve slot / overflow shard / create run
  I-->>T: Reservation OK (instanceKey, transferId)
  T->>T: Snapshot + checkpoint
  T-->>P: MAP_TRANSFER_READY
  P->>R: Atomic consume tại đích
  R->>R: Evict nguồn, cập nhật characterPresence
  R-->>P: MAP_TRANSFER_COMPLETE (timeout 8s rollback)
```

---

## 4. Tích Hợp Với Hệ Thống Hiện Có (Task 017) — Không Phá Vỡ

| Hệ thống hiện có | Vai trò trong mô hình 100 Floor | Ràng buộc |
| --- | --- | --- |
| `packages/shared/src/worldRegistry.ts` | Nguồn sự thật cho World/Floor/Map/Zone/SpawnPoint/TransitionPortal | Floor 1 giữ nguyên toàn bộ key, alias, tọa độ portal hiện có; Floor 2–100 chỉ bổ sung khi có task riêng |
| `MapInstanceManager` | Cấp phát instance, capacity, reservation, overflow shard | Giữ nguyên cơ chế `_01 → _02`; namespace `inst_f{NNN}_*` cho 100 Floor |
| `MapTransitionManager` | Safe Room Transfer 8 bước, timeout 8s, rollback | Mọi chuyển map/chuyển Floor dùng chung quy trình này |
| `RealtimeNodeCoordinator` | `characterPresence` toàn cục, `PartyManager`, `sendToCharacter` | Một nhân vật chỉ ở một instance; sẵn seam multi-node |
| `PartyManager` | Party 5 người, Raid 20 người (đề xuất mở rộng) | Party Travel không auto-pull; thành viên tự chấp nhận |
| `PersistenceQueue` | Snapshot/checkpoint nhân vật | Không mất dữ liệu khi chuyển map/disconnect |
| Colyseus rooms | Đồng bộ realtime theo `filterBy(["instanceKey"])` | Mỗi instance/shard một room (hoặc room ảo tương ứng) |
| `RealtimeClient.executeRoomTransfer` | Client chuyển phòng | Kèm `worldStateRenderer.clearAllDynamicEntities()` |
| Rate limit dungeon | `dungeon_enter/exit 4 req / 5s` | Áp dụng cho mọi dungeon/raid/Boss Arena của 100 Floor |

**Các thông số hiện có cần tôn trọng khi thiết kế:** snapshot realtime hiện tại `142–218 B/client`, thời gian tick trung bình `0.018–0.028 ms` (theo báo cáo Task 017); các task sau phải giữ hoặc cải thiện các chỉ số này khi mở rộng instance.

---

## 5. Floor 1 Mapping (Chi Tiết Tương Thích)

| Zone hiện tại (Task 017) | Legacy alias | `instanceType` (đề xuất) | `instanceKey` runtime hiện tại | Key thiết kế chuẩn hóa | Capacity | Level | Overflow |
| --- | --- | --- | --- | --- | :---: | :---: | --- |
| `SANCTUARY_PLAZA` | `STARTING_CITY` | `CITY` | `inst_f1_sanctuary_plaza_01` | `inst_f001_city_01` | 30 | 1 | `_02` |
| `EMERALD_OUTSKIRTS` | `OUTSKIRTS` | `WILDERNESS` | `inst_f1_emerald_outskirts_01` | `inst_f001_outskirts_01` | 30 | 1 | `_02` |
| `LUMINA_MYSTIC_FOREST` | `MYSTIC_FOREST` | `FOREST` | `inst_f1_lumina_mystic_forest_01` | `inst_f001_forest_01` | 25 | 2 | `_02` |
| `AETHELGARD_DUNGEON_GATE` | `DUNGEON_GATE` | `WILDERNESS` | `inst_f1_aethelgard_dungeon_gate_01` | `inst_f001_ruins_gate_01` | 25 | 2 | `_02` |
| `AETHELGARD_ANCIENT_RUINS` | — | `DUNGEON` | `dng_srv_*` / `dng_pty_*` | `inst_f001_dungeon_{runId}` | 5 | 2 | Không (private) |
| Boss Chamber (`BOSS_CHAMBER`) | — | `BOSS_ARENA` | trong dungeon run hiện tại | `inst_f001_boss_{runId}` | 5 | 2–5 | Không (private) |
| Villages / Secret Areas (thiết kế mới) | — | `VILLAGE` / `SECRET_AREA` | chưa tồn tại | `inst_f001_village_hearthford_01`, `inst_f001_village_sylvan_rest_01`, `inst_f001_secret_dawn_vault_01`, `inst_f001_secret_crystal_cave_01` | 15–25 / 5–10 | 1–5 | Tùy loại |

**Portal hiện tại được giữ nguyên:**

| Portal ID | Từ (tọa độ) | Tới (tọa độ) |
| --- | --- | --- |
| `portal_city_to_outskirts` | `(0, 0, 32)` | `spawn_outskirts` `(0, 0, 39)` |
| `portal_outskirts_to_city` | `(0, 0, 36)` | `spawn_starting_city` `(0, 0, 26)` |
| `portal_outskirts_to_forest` | `(0, 0, 68)` | `spawn_mystic_forest` `(0, 0, 75)` |
| `portal_forest_to_outskirts` | `(0, 0, 72)` | `spawn_outskirts_north` `(0, 0, 63)` |
| `portal_forest_to_gate` | `(0, 0, 104)` | `spawn_dungeon_gate` `(0, 0, 111)` |
| `portal_gate_to_forest` | `(0, 0, 108)` | `spawn_mystic_forest_north` `(0, 0, 99)` |

---

## 6. Rủi Ro & Biện Pháp Kiểm Soát

| Rủi ro | Ảnh hưởng | Biện pháp |
| --- | --- | --- |
| 100 Floor sinh quá nhiều instance/shard | Tốn RAM/VRAM, tăng tick time | Chỉ tải instance đang có người; giải phóng shard rỗng; namespace theo Floor; lazy load |
| Xung đột key khi thêm Floor mới | Lỗi chuyển map | Dùng namespace `inst_f{NNN}_*`; giữ legacy key Floor 1; validation tự động trước khi triển khai |
| Nhân bản nhân vật khi chuyển Floor | Dupe item/XP | Safe Room Transfer + `characterPresence` toàn cục + atomic consume + timeout rollback |
| Party bị kéo đi ngoài ý muốn | Trải nghiệm xấu | Party Travel yêu cầu từng thành viên chấp nhận |
| Boss Arena bị can thiệp từ ngoài | Phá vỡ trải nghiệm | Room riêng theo `instanceKey`, chỉ party được vào |
| Disconnect giữa trận Boss/Raid | Mất thưởng hoặc lỗi trạng thái | Ân hạn reconnect ngắn, checkpoint, single reward claim, rollback an toàn |
| Tài nguyên instance không được giải phóng | Rò rỉ bộ nhớ | Grace period + đóng room + `clearAllDynamicEntities()` + ref-count cache |

---

## 7. Điều Không Thuộc Phạm Vi Task 019-D-PRE

- Không viết code, không sửa `worldRegistry.ts`, `MapInstanceManager`, `MapTransitionManager`, `RealtimeNodeCoordinator`, `RealtimeClient`, `WorldStateRenderer`.
- Không tạo instance runtime cho Floor 2–100.
- Không thay đổi capacity, portal, tọa độ, rate limit hay timeout hiện có của Floor 1.
- Không triển khai Task 019-E.
