# TASK 017 DESIGN — WORLD MULTIPLAYER EXPANSION (MAP INSTANCE & ZONE TRANSITION)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Mục tiêu:** Thiết kế kiến trúc World → Floor → Map → Zone → SpawnPoint, `MapInstanceManager`, `MapTransitionManager` (Safe Room Transfer 8 bước), `RealtimeNodeCoordinator` (seam mở rộng đa node không cần Redis), Party Travel Request và zero-leak Client World Transition.

---

## 1. Phân cấp World Configuration-Driven (`packages/shared/src/worldRegistry.ts`)

```text
World ("world_infinite_realm")
 └── Floor ("floor_01" — Aethelgard)
      ├── Map ("floor_01_aethelgard" — Overworld)
      │    ├── Zone "SANCTUARY_PLAZA"        (legacy alias: "STARTING_CITY", cap: 30, lv: 1, policy: SHARDED_ZONE)
      │    ├── Zone "EMERALD_OUTSKIRTS"      (legacy alias: "OUTSKIRTS",     cap: 30, lv: 1, policy: SHARDED_ZONE)
      │    ├── Zone "LUMINA_MYSTIC_FOREST"   (legacy alias: "MYSTIC_FOREST", cap: 25, lv: 2, policy: SHARDED_ZONE)
      │    └── Zone "AETHELGARD_DUNGEON_GATE"(legacy alias: "DUNGEON_GATE",  cap: 25, lv: 2, policy: SHARDED_ZONE)
      └── Map ("dungeon_aethelgard_ruins" — Dungeon Instance)
           └── Zone "AETHELGARD_ANCIENT_RUINS" (sub-zones: DUNGEON_ENTRANCE..BOSS_CHAMBER, cap: 5, lv: 2, policy: PRIVATE_DUNGEON)
```

Mỗi `WorldZoneDefinition` chứa đầy đủ:
- `zoneKey` (chuẩn hóa Task 017), `legacyZoneId` (tương thích 100% Task 005–016), `name`, `subtitle`
- `floorId`, `mapId`, `bounds`, `collisionProfileId`
- `recommendedLevel`, `minLevel`, `requireAlive`
- `playerCapacity`, `instancePolicy` (`SHARDED_ZONE | SHARED_OVERWORLD | PRIVATE_DUNGEON`)
- `spawnPoints[]`, `npcIds[]`, `enemySpawnIds[]`, `transitionPortals[]`

### 1.1. Danh sách Cổng Chuyển Vùng Floor 1 (`FLOOR_01_TRANSITION_PORTALS`)
| Portal ID | Nguồn (Zone) | Đích (Zone) | Vị trí Cổng | Bán kính | Spawn Đích |
| --- | --- | --- | --- | :---: | --- |
| `portal_city_to_outskirts` | `SANCTUARY_PLAZA` (`STARTING_CITY`) | `EMERALD_OUTSKIRTS` (`OUTSKIRTS`) | `(0, 0, 32)` | `6.0m` | `spawn_outskirts` `(0, 0, 39)` |
| `portal_outskirts_to_city` | `EMERALD_OUTSKIRTS` (`OUTSKIRTS`) | `SANCTUARY_PLAZA` (`STARTING_CITY`) | `(0, 0, 36)` | `6.0m` | `spawn_starting_city` `(0, 0, 26)` |
| `portal_outskirts_to_forest` | `EMERALD_OUTSKIRTS` (`OUTSKIRTS`) | `LUMINA_MYSTIC_FOREST` (`MYSTIC_FOREST`) | `(0, 0, 68)` | `6.0m` | `spawn_mystic_forest` `(0, 0, 75)` |
| `portal_forest_to_outskirts` | `LUMINA_MYSTIC_FOREST` (`MYSTIC_FOREST`) | `EMERALD_OUTSKIRTS` (`OUTSKIRTS`) | `(0, 0, 72)` | `6.0m` | `spawn_outskirts_north` `(0, 0, 63)` |
| `portal_forest_to_gate` | `LUMINA_MYSTIC_FOREST` (`MYSTIC_FOREST`) | `AETHELGARD_DUNGEON_GATE` (`DUNGEON_GATE`) | `(0, 0, 104)` | `6.0m` | `spawn_dungeon_gate` `(0, 0, 111)` |
| `portal_gate_to_forest` | `AETHELGARD_DUNGEON_GATE` (`DUNGEON_GATE`) | `LUMINA_MYSTIC_FOREST` (`MYSTIC_FOREST`) | `(0, 0, 108)` | `6.0m` | `spawn_mystic_forest_north` `(0, 0, 99)` |

---

## 2. Kiến trúc Room & Instance Management (`apps/realtime/src/world/`)

### 2.1. `RealtimeNodeCoordinator.ts` (Single-Node Implementation + Multi-Node Seam)
- Giao diện `IRealtimeNodeCoordinator` thiết kế sẵn seam cho multi-node (Redis/NATS sau này), hiện triển khai in-process trên 1 node Colyseus:
  - Quản lý danh bạ Room đang hoạt động (`roomsByInstanceKey`, `roomsById`).
  - Quản lý **Global Character Presence** (`characterLocations: Map<characterId, { roomId, instanceKey, sessionId, zoneId, mapId }>`) đảm bảo bất biến: **1 nhân vật không bao giờ xuất hiện đồng thời ở 2 Room/Instance**.
  - Chia sẻ duy nhất 1 **`PartyManager`** toàn node → Party State, Party Chat, HP/MP/Zone/Instance HUD và **Party Travel Request** hoạt động liền mạch khi thành viên ở khác Room/Zone!
  - Định tuyến thông điệp đích danh `sendToCharacter(characterId, eventType, payload)` xuyên Room.

### 2.2. `MapInstanceManager.ts`
- Quản lý các `ZoneInstanceSlot`:
  - `instanceKey` (ví dụ `inst_f1_sanctuary_plaza_01`, tự động mở `_02` khi `_01` đạt `playerCapacity`, hoặc `floor_01_shared` cho chế độ tương thích ngược mặc định).
  - Theo dõi `activeCharacterIds: Set<string>` và `reservations: Map<transferId, InstanceReservation>`.
  - Kiểm tra sức chứa: `activeCharacterIds.size + reservations.size < capacity`.
  - Hỗ trợ Colyseus `matchMaker.findOneRoomAvailable` / `matchMaker.createRoom("world", { instanceKey, zoneKey, mapId, capacity })` và gắn `setMetadata({ floorId, mapId, zoneId, zoneKey, instanceKey, capacity, instancePolicy })`.

### 2.3. `MapTransitionManager.ts` — Quy trình Safe Room Transfer 8 Bước
1. **Validate Request:** Xác thực session JWT + `characterId`, kiểm tra rate limit & cooldown chuyển vùng (`1.5s` chống chuyển vùng liên tục), kiểm tra không bị trùng `transferId`/in-flight transfer (idempotency), xác minh `portalId` hợp lệ từ World Registry (tuyệt đối từ chối `x/y/z/mapId/zoneId` giả mạo từ client!), kiểm tra khoảng cách tới cổng (hoặc `travelRequestId` hợp lệ từ Party Travel), kiểm tra `requireAlive` & `minLevel`, chặn chuyển vùng thường khi đang kẹt trong Dungeon.
2. **Reserve Destination:** Gọi `MapInstanceManager.reserveSlot(destZone, characterId, transferId)` (tự cấp phát overflow instance `_02` nếu `_01` đầy).
3. **Prepare Character State:** Đóng gói `TransferSnapshot` (HP, MP, Level, EXP, AttributePoints, Gold, Zone, SpawnPoint, PartyId) và enqueue checkpoint vào `PersistenceQueue` (không mất EXP/Inventory/Equipment/HP/MP).
4. **Confirm Destination Ready:** Tạo/tìm Colyseus Room đích cho `destinationInstanceKey` qua `matchMaker`, xác nhận room sẵn sàng nhận `transferId`.
5. **Emit Transfer Ticket & Move Session:** Gửi `MAP_TRANSFER_READY` (`transferId`, `destinationRoomId`, `destinationInstanceKey`, `destinationMapId`, `destinationZoneId`, `spawnPosition`, `expiresAt`) về client; client kết nối vào `destinationRoomId` mang theo `{ token, characterId, transferId }`.
6. **Sync New WorldState:** Room đích xác minh `transferId` (chưa tiêu thụ, chưa hết hạn, đúng `characterId`), đặt nhân vật đúng `SpawnPoint` với nguyên vẹn chỉ số/túi đồ/trang bị/Party, tiêu thụ vé nguyên tử (idempotent!).
7. **Cleanup Source State:** Room nguồn gỡ ngay `SimPlayer` & giải phóng slot nguồn qua `RealtimeNodeCoordinator.evictPreviousSession(...)` → **0 duplicate player**!
8. **Confirm Complete + Timeout/Rollback:** Gửi `MAP_TRANSFER_COMPLETE` tới client. Nếu client disconnect hoặc quá hạn `TRANSFER_TIMEOUT_MS` (`8s`), `tick()` tự động **rollback** (trả slot đặt chỗ, đánh dấu `ROLLED_BACK`, giữ nhân vật an toàn tại checkpoint nguồn, không mất dữ liệu).

---

## 3. Tích hợp Party & Client Rendering

1. **Party Cross-Zone Sync & Party Travel Request:**
   - Mở rộng `PartyMemberState` / `PartyMemberDTO` thêm `zoneId` và `instanceId` (cùng `mapId` đã có).
   - `PartyHUD` hiển thị rõ tên Zone & mã Instance của từng thành viên (ví dụ `Sanctuary Plaza #01`, `Emerald Outskirts #01`).
   - **Không tự động kéo đồng đội** khi 1 người tự chuyển vùng.
   - Leader có thể gửi `PARTY_TRAVEL_REQUEST` (`{ targetZoneId }`) → đồng đội nhận popup `PARTY_TRAVEL_INVITE` với nút **Chấp nhận** (kích hoạt Safe Room Transfer sang đúng khu vực/instance của Leader) hoặc **Từ chối**.
2. **Client `RealtimeClient` & `WorldStateRenderer`:**
   - Khi nhận `MAP_TRANSFER_READY`, `RealtimeClient.executeRoomTransfer(ticket)` kết nối sang Room đích bằng `joinById(destinationRoomId, { token, characterId, transferId })`, gọi `worldStateRenderer.clearAllDynamicEntities()` dọn sạch entity cũ, đồng bộ lại toàn bộ entity vùng mới (`players`, `enemies`, `lootDrops`, `dungeons`), đồng bộ NPC vùng mới, giữ **0 mesh leak & 0 material leak** sau 20 lần chuyển vùng liên tiếp!
   - `WorldRoom` ở chế độ zone instance chỉ spawn quái thuộc đúng `zoneKey` đó (ví dụ: `EMERALD_OUTSKIRTS` chỉ có 3 Forest Wolves; `SANCTUARY_PLAZA` có 0 quái → giảm mạnh entity & snapshot size!).
