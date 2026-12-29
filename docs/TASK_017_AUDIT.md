# TASK 017 AUDIT — WORLD MULTIPLAYER EXPANSION (MAP INSTANCE & ZONE TRANSITION)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** Task 001 → Task 016 (Commit `e159cf5de6416fd6699e1a2d9684848df06adfc8`)
- **Ngày kiểm toán:** 2026-12-29

---

## 1. Kiến trúc Thế giới & Multiplayer Hiện tại

| Hạng mục Kiểm toán | Thực trạng Trước Task 017 | Điểm Cần Nâng cấp trong Task 017 |
| --- | --- | --- |
| **1. World hiện tại hoạt động thế nào** | Toàn bộ Floor 1 (`floor_01_aethelgard`) chạy chung trong 1 Colyseus `WorldRoom` duy nhất (`maxClients = 50`). Toàn bộ người chơi kết nối vào `world` nhận chung toàn bộ snapshot `players`, `enemies`, `lootDrops`. | Tách phân vùng theo `MapInstance` / `ZoneInstance` (`filterBy(["instanceKey"])`) để người chơi cùng khu vực/instance nhìn thấy nhau và người chơi ở khu vực/instance khác **không nhận entity snapshot thừa**, trong khi vẫn tương thích ngược với `floor_01_shared` cho các test cũ. |
| **2. Map ID & Zone ID** | Client (`ZoneConfig.ts`) và Server (`WorldSimulationConfig.ts`) đều hardcode `floor_01_aethelgard`, `dungeon_aethelgard_ruins`, `STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE` rải rác ở nhiều file. | Xây dựng **World Registry cấu hình tập trung** (`packages/shared/src/worldRegistry.ts`) theo phân cấp `World → Floor → Map → Zone → SpawnPoint → TransitionPortal`, chuẩn hóa 5 khu vực Floor 1 (`SANCTUARY_PLAZA`, `EMERALD_OUTSKIRTS`, `LUMINA_MYSTIC_FOREST`, `AETHELGARD_DUNGEON_GATE`, `AETHELGARD_ANCIENT_RUINS`) với alias tương thích 100% ID hiện có. |
| **3. Cơ chế Spawn** | Server `GameSimulation` đọc tọa độ từ DB (`character.position`), reset về `(0, 0, -7)` nếu đang ở map dungeon. Client `SpawnManager` có điểm spawn từng zone nhưng chưa có cổng chuyển vùng server-authoritative. | Server quyết định 100% `destinationMapId`, `destinationZoneId`, `destinationSpawnPointId`, `(x, y, z, rotY)` từ World Registry; từ chối mọi tọa độ đích client tự gửi. |
| **4. Quản lý Người chơi** | `WorldRoom` giữ `characterToSession: Map<string, string>` **cục bộ trong từng Room** (`this.characterToSession`). | Nếu có nhiều Room/Instance cùng chạy trên 1 node, `characterToSession` cục bộ **không phát hiện được duplicate player xuyên Room**! Cần `RealtimeNodeCoordinator` cấp tiến trình theo dõi `(characterId → { roomId, instanceKey, sessionId })` và cưỡng chế duy nhất 1 session toàn cục. |
| **5. Cơ chế Chuyển Dungeon** | `DungeonSimulation` tạo `SimDungeonInstance` ngay bên trong `WorldRoom` hiện tại và lọc `dungeonInstanceId` phía client. | Giữ nguyên toàn bộ logic `DungeonSimulation` + Party Dungeon đã nghiệm thu; tích hợp vào `MapTransitionManager` để theo dõi nhất quán chuyển vùng Overworld ↔ Dungeon. |
| **6. Phụ thuộc WorldRoom hiện tại** | `PartyManager` hiện được khởi tạo bên trong từng `WorldRoom` (`this.partyManager = new PartyManager()`). | **Nguy cơ mất Party khi chuyển Room!** Nếu Player A chuyển từ Room `SANCTUARY_PLAZA` sang Room `EMERALD_OUTSKIRTS`, `PartyManager` cục bộ của Room cũ sẽ mất dấu Player A và Room mới không biết Party cũ! |
| **7. Giải pháp Bảo toàn Party (không cần Redis)** | Kiến trúc hiện tại chạy trên 1 node Node.js/Colyseus. | Nâng `PartyManager` lên singleton cấp node thông qua `RealtimeNodeCoordinator` (kèm interface seam `INodeRoomCoordinator` cho multi-node Redis sau này): mọi `WorldRoom` cùng chia sẻ `PartyManager`, định tuyến tin nhắn `PARTY_STATE` / `PARTY_CHAT_MESSAGE` / `PARTY_TRAVEL_REQUEST` xuyên Room tức thì! |
| **8. Nguy cơ Duplicate Player & Mất Dữ liệu khi Chuyển Room** | Chưa có quy trình Reserve → Prepare → Confirm → Transfer → Cleanup → Rollback; nếu client disconnect giữa chừng dễ mất reservation hoặc tồn tại song song ở 2 Room. | Triển khai `MapTransitionManager` với máy trạng thái 8 bước, `transferId` duy nhất (idempotent), TTL timeout tự động rollback, flush `PersistenceQueue` trước khi rời source room và dọn source state ngay khi destination xác nhận nhận người chơi. |

---

## 2. Kiểm toán Bảo toàn Dữ liệu & Tương thích Ngược

- **PostgreSQL 17 (`packages/database`):** Bảng `characters` đã có `mapId`, `zoneId`, `posX`, `posY`, `posZ`, `rotationY` — **không cần thêm bảng thừa hay phá migration Task 014**.
- **NPC Aeliana, Blacksmith, Scholar & 3 Forest Wolves & Quest 1–4 & Boss Ancient Ruin Guardian:** Toàn bộ tọa độ, ID và logic giữ nguyên 100%, được ánh xạ vào `FLOOR_01_WORLD_REGISTRY` để không vỡ bất kỳ hệ thống nào từ Task 004 → Task 016.
