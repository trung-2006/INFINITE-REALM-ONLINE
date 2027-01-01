# TASK 020-A — INTEGRATION & EVENT CONTRACTS

- **Dự án:** INFINITE REALM ONLINE
- **Baseline:** `61833039973c621977ad15f8d24effe7395face9`
- **Nguyên tắc:** Ưu tiên đặt toàn bộ DTO và hằng số sự kiện tại `packages/shared`; **tuyệt đối tương thích ngược** (không đổi tên/xóa API REST hay Colyseus message hiện có).

---

## 1. Kiến trúc Shared Contracts (`packages/shared`)

Các hợp đồng đề xuất bổ sung vào `packages/shared/src/` ở giai đoạn 020-B (chỉ mở rộng bổ sung, không phá vỡ type hiện hữu):

### 1.1. Vertical Slice State Machine DTO

```ts
export type VerticalSliceStage =
  | "INITIALIZING"
  | "CHARACTER_READY"
  | "WORLD_ENTERED"
  | "QUEST_ACTIVE"
  | "QUEST_OBJECTIVES_COMPLETE"
  | "QUEST_READY_TO_TURN_IN"
  | "QUEST_COMPLETED"
  | "DUNGEON_UNLOCKED"
  | "DUNGEON_ACTIVE"
  | "BOSS_DEFEATED";

export interface VerticalSliceStateDTO {
  readonly floorId: string; // "floor_01"
  readonly stage: VerticalSliceStage;
  readonly activeQuestId: string | null;
  readonly readyToTurnInQuestIds: readonly string[];
  readonly dungeonUnlocked: boolean;
  readonly dungeonUnlockMissingReasons: readonly string[];
  readonly activeDungeonInstanceId: string | null;
  readonly bossDefeatedCount: number;
  readonly guidanceTarget?: {
    readonly kind: "NPC" | "ZONE" | "INTERACTABLE" | "DUNGEON_GATE" | "EQUIPMENT";
    readonly targetId: string;
    readonly label: string;
    readonly x?: number;
    readonly z?: number;
  };
  readonly computedAt: number;
}
```

### 1.2. Unified Catalog Contracts (`packages/shared/src/catalog/`)

Định nghĩa nguồn sự thật duy nhất (Single Source of Truth) thay thế 3 bản sao ở `web` / `api` / `realtime`:
- `UnifiedNpcCatalogEntry`: `{ id, legacyAliases?: string[], name, title, zoneId, mapId, x, y, z, interactRadius }`
- `UnifiedQuestSpec`: mở rộng `QuestObjectiveType` gồm:
  `"TALK_TO_NPC" | "KILL_ENEMY" | "COLLECT_ITEM" | "COMPLETE_QUEST" | "GATHER_RESOURCE" | "DISCOVER_LOCATION" | "CLEAR_DUNGEON" | "DEFEAT_BOSS"`
- `UnifiedItemSpec`: hợp nhất `ItemConfig` / `EquipmentDatabase` / `SERVER_ITEM_CATALOG` / `SIM_EQUIPMENT_BONUSES`
- `UnifiedLootTableEntry`: hợp nhất `LootManager` / `SERVER_ENEMY_LOOT_TABLE` / `SIM_LOOT_TABLE`

---

## 2. Hợp đồng REST API (`apps/api` — Giữ nguyên 100% đường dẫn hiện hữu)

Tất cả endpoint tuân thủ phân loại Task 014-A (`READ` / `PLAYER_ACTION` / `SERVER_EVENT`):

| Method & Path | Authority Class | Mục đích trong Vertical Slice | Mở rộng tương thích ngược (Task 020-B/C) |
| --- | --- | --- | --- |
| `POST /api/auth/register` / `login` / `logout` | `PLAYER_ACTION` | Đăng ký, đăng nhập JWT + `PlayerSession` | Giữ nguyên |
| `GET /api/characters` | `READ` | Danh sách nhân vật sở hữu | Giữ nguyên |
| `POST /api/characters` | `PLAYER_ACTION` | Bước 1: Character Creation (khởi tạo bộ starter & quests Floor 1) | Khởi tạo thêm các quest Floor 1 Vertical Slice mới ở trạng thái `AVAILABLE` / `LOCKED` |
| `GET /api/characters/:id` | `READ` | Bước 2 & Reconnect: Load full snapshot + `ComputedFinalStatsDTO` | Bổ sung trường tùy chọn `verticalSliceState?: VerticalSliceStateDTO` (read-only derived from PG) |
| `POST /api/characters/:id/quests/:questId/accept` | `PLAYER_ACTION` | Bước 5: Nhận quest | Giữ nguyên contract; validate prerequisite trong `UnifiedQuestSpec` |
| `POST /api/characters/:id/quests/:questId/claim` | `PLAYER_ACTION` | Bước 13: Nhận thưởng quest nguyên tử (`FOR UPDATE`) | Giữ nguyên; kiểm tra sức chứa inventory trước khi phát item thưởng (`INVENTORY_FULL` trả `409`) |
| `POST /api/characters/:id/equipment/equip` | `PLAYER_ACTION` | Bước 14: Trang bị đồ nâng cấp | Giữ nguyên; trả snapshot + `ComputedFinalStatsDTO` mới |
| `POST /api/characters/:id/equipment/unequip` | `PLAYER_ACTION` | Quản lý trang bị | Giữ nguyên |
| `POST /api/characters/:id/attributes/allocate` | `PLAYER_ACTION` | Phân bổ điểm STR/VIT/AGI/DEX khi lên cấp | Giữ nguyên |
| `POST /api/characters/:id/inventory/use` | `PLAYER_ACTION` | Sử dụng HP/MP Potion | Giữ nguyên |
| `POST /api/characters/:id/dungeon/claim` | `PLAYER_ACTION` | Bước 18: Nhận thưởng Dungeon run `COMPLETED` (nếu chưa auto-grant) | Giữ nguyên; khóa `rewardClaimed` + chống `INVENTORY_FULL` mất đồ |
| `/:id/inventory/add`, `/progression/enemy-kill`, `/quests/:q/progress`, `/dungeon/wave-clear`, `/dungeon/complete` | `SERVER_EVENT` (**LOCKED**) | Cấm client gọi HTTP trực tiếp | **Giữ nguyên khóa cứng `403 SERVER_AUTHORITY_REQUIRED`** |

---

## 3. Hợp đồng Realtime Messages & Events (`apps/realtime` — Colyseus `WorldRoom`)

### 3.1. Client → Server Messages (`CLIENT_MESSAGE_TYPES`)

| Message | Trạng thái | Validation Server bắt buộc | Rate Limit Bucket |
| --- | --- | --- | --- |
| `player_input` | Hiện có | Zod `.strict()`, speed cap, `ServerPhysicsWorld` (Terrain + City + Foliage + Water + Slope) | 25/s |
| `player_attack` / `player_skill` | Hiện có | Alive check, cooldown, MP, range, LOS, target alive | 8/s |
| `loot_pickup` | Hiện có | Drop tồn tại, owner check, range `<= 4.5m`, atomic claim | 6/s |
| `npc_interact` | Hiện có | NPC tồn tại trong `UnifiedNpcCatalog`, range `<= 4.5m` (đồng bộ tọa độ client/server) | 4/s |
| `world_interact_start` | Hiện có (019-I-HF) | `discoveryReady === true`, 1-active-per-session (tự nhả node cũ), node `AVAILABLE`, range check | 5/s |
| `world_interact_complete` | Hiện có (019-I-HF) | Khớp `activeGather` session/node/requestId, đủ `durationMs`, 2-pha DB atomic + `INVENTORY_FULL` guard | 5/s |
| `dungeon_enter` | Hiện có (**bổ sung gate ở 020-B**) | Alive check, không ở trong dungeon khác, **server-verified `dungeonUnlocked === true`** | 2/5s |
| `dungeon_exit` / `player_respawn` | Hiện có | Valid session state, giải phóng gather node nếu có | 2/5s |
| `equipment_sync_request` | Hiện có (019-B-HF) | Đọc trực tiếp `character_equipment` & `ComputedFinalStatsDTO` từ PostgreSQL | 10/5s (bucket riêng) |
| **`character_state_sync_request`** | **Đề xuất mới (020-B)** | Đọc trực tiếp quests/level/unlocks từ PostgreSQL sau khi client vừa gọi REST `quest/accept` hoặc `quest/claim` để đồng bộ cache `WorldRoom` (không nhận dữ liệu từ payload client) | 10/5s |

### 3.2. Server → Client Events (`SERVER_EVENT_TYPES`)

| Event | Trạng thái | Phạm vi gửi | Payload cốt lõi |
| --- | --- | --- | --- |
| `combat_hit`, `skill_cast`, `enemy_died`, `boss_telegraph` | Hiện có | Broadcast cùng room / cùng `dungeonInstanceId` | Damage, crit, target HP, telegraph AOE |
| `loot_spawned`, `loot_claimed` | Hiện có | Broadcast cùng room / instance | `dropId`, `itemId`, `quantity`, `(x, z)`, `ownerCharacterId` |
| `progression_sync` | Hiện có | Point-to-point (chủ nhân vật) | `level`, `exp`, `attributePoints`, `gold`, `maxHp`, `maxMp` |
| `dungeon_update` | Hiện có | Broadcast thành viên cùng `dungeonInstanceId` | `status`, `waveNumber`, `unlockedGates`, `bossPhase`, `rewards` |
| `world_interact_started`, `world_interact_result`, `world_discovery_sync`, `world_interactable_state` | Hiện có (019-I/I-HF) | `interactable_state` broadcast room; kết quả & discovery sync point-to-point | Trạng thái node, kết quả gather/explore/chest, danh sách đã khám phá |
| **`quest_progress_sync`** | **Đề xuất mới (020-B)** | Point-to-point (chủ nhân vật) | `{ questId, status, objectives: [{ id, currentCount, requiredCount, completed }], sourceEventId, updatedAt }` |
| **`vertical_slice_state_sync`** | **Đề xuất mới (020-B)** | Point-to-point (chủ nhân vật) | `VerticalSliceStateDTO` (suy diễn từ server state sau mỗi mốc thay đổi) |
| `server_reject` | Hiện có | Point-to-point | `{ code, message, action, retryable? }` |

---

## 4. Hợp đồng GameplayEvent nội bộ (`apps/realtime/src/events/GameplayEvent.ts`)

Bổ sung hợp đồng sự kiện nội bộ giữa Simulation và `AuthoritativeGameplaySink`:

| Internal GameplayEvent | Producer | Sink Handler | Side-effects trong cùng PostgreSQL `$transaction` |
| --- | --- | --- | --- |
| `ENEMY_KILLED` | `CombatSimulation` | `persistEnemyKill()` | +EXP/LevelUp + `applyQuestEventInTx(KILL_ENEMY)` + nếu `isBoss`: `applyQuestEventInTx(DEFEAT_BOSS)` |
| `LOOT_CLAIMED` | `GameSimulation` | `persistLootClaim()` | +Inventory item (kiểm tra slot) + `applyQuestEventInTx(COLLECT_ITEM)` |
| `NPC_INTERACT` | `GameSimulation` | `persistNpcInteract()` | `applyQuestEventInTx(TALK_TO_NPC)` |
| **`WORLD_INTERACTION_COMPLETED`** | `WorldInteractionSimulation` | `persistWorldInteractionReward()` | Ghi `player_world_discoveries` (nếu 1-lần) + +EXP/Gold/Items (`planMultiItemInventoryPlacement`) + **`applyQuestEventInTx(GATHER_RESOURCE / DISCOVER_LOCATION / COLLECT_ITEM)`** |
| `DUNGEON_COMPLETED` | `DungeonSimulation` | `persistDungeonComplete()` | Cập nhật `dungeon_runs` (`COMPLETED`) + `character_dungeon_progress` + **`applyQuestEventInTx(CLEAR_DUNGEON)`** |

---

## 5. Sở hữu Trạng thái & Lưu trữ (State & Persistence Ownership)

| Dữ liệu | Authoritative Runtime Owner | Authoritative Persistent Owner (PG) | Client Cache Role |
| --- | --- | --- | --- |
| Vị trí, vận tốc, HP/MP tức thời | `WorldRoom` (`PlayerSimState`) | `characters` (checkpoint định kỳ + onLeave) | Interpolation & HUD |
| Enemy & Boss AI / HP / Waves | `EnemySimulation` / `DungeonSimulation` | `dungeon_runs` (milestone wave/complete) | `WorldStateRenderer` 3D view |
| Gather Node state (`AVAILABLE/GATHERING/DEPLETED`) | `WorldInteractionSimulation` | Không cần lưu (tái tạo theo chu kỳ respawn) | Visual mesh + prompt |
| Discovery & Opened Chests | `WorldInteractionSimulation` (sau `discoveryReady`) | `player_world_discoveries` | Journal/HUD & ẩn prompt mở lại |
| Inventory & Equipment & Gold | PostgreSQL (`FOR UPDATE`) + sync về `WorldRoom` | `inventory_items`, `character_equipment`, `characters.gold` | `InventoryPanel` / `EquipmentPanel` |
| Quests & Objectives | PostgreSQL (`FOR UPDATE`) + push `QUEST_PROGRESS_SYNC` | `character_quests`, `character_quest_objectives` | `QuestJournalPanel` / `QuestTrackerHUD` |
| Vertical Slice Stage | Pure function `deriveVerticalSliceState()` (Server) | Suy diễn từ PG (không cần cột dư thừa dễ drift) | `VerticalSliceDirectorHUD` |

---

## 6. Xử lý lỗi, Retry Policy & Idempotency

### 6.1. Mã lỗi chuẩn (`SERVER_REJECT` / HTTP JSON Error)

| Mã lỗi | HTTP / WS | Nguyên nhân | Hành vi Client |
| --- | --- | --- | --- |
| `SERVER_AUTHORITY_REQUIRED` | HTTP `403` | Cố gọi endpoint `SERVER_EVENT` từ client | Không retry; log cảnh báo bảo mật |
| `DISCOVERY_NOT_READY` | WS `server_reject` | Gửi `WORLD_INTERACT_*` trước khi hydrate PG xong | Chờ `WORLD_DISCOVERY_SYNC` rồi cho phép tương tác |
| `INVENTORY_FULL` | HTTP `409` / WS `world_interact_result` | Túi không đủ slot cho toàn bộ gói thưởng đa vật phẩm | Giữ nguyên rương/quest/node, hiện thông báo dọn túi; **0 mất đồ** |
| `DUNGEON_LOCKED` | WS `server_reject` | Cố vào Dungeon khi chưa đạt điều kiện `DUNGEON_UNLOCKED` | Hiện danh sách điều kiện còn thiếu từ `dungeonUnlockMissingReasons` |
| `NPC_OUT_OF_RANGE` / `INTERACT_OUT_OF_RANGE` | WS `server_reject` | Tọa độ server xa hơn bán kính tương tác | Không retry tự động; yêu cầu player lại gần |
| `ALREADY_CLAIMED` / `ALREADY_DISCOVERED` | HTTP `409` / WS `world_interact_result` | Replay nhận thưởng hoặc mở lại rương đã mở | Sync lại UI từ state server, không cộng thêm gì |
| `RATE_LIMITED` | HTTP `429` / WS `server_reject` | Vượt ngưỡng rate limit | Backoff UI theo cooldown |

### 6.2. Retry Policy & Idempotency

- **Fire-and-forget Gameplay Events (`ENEMY_KILLED`, `PLAYER_CHECKPOINT`, `NPC_INTERACT`):** Đẩy vào `PersistenceQueue` với `eventId` duy nhất; retry tối đa **3 lần** với exponential backoff (`150 ms → 450 ms → 1350 ms`) chỉ khi gặp lỗi kết nối/serialization tạm thời (`P2034` / deadlock / transient network); bỏ qua ngay lỗi nghiệp vụ (`ALREADY_CLAIMED`, `NOT_FOUND`).
- **2-Phase Atomic Interactions (`WORLD_INTERACT_COMPLETE`, `QUEST_CLAIM`, `DUNGEON_CLAIM`, `EQUIP`):** Dùng `PersistenceQueue.enqueueAndWait()` hoặc HTTP `$transaction` với `SELECT ... FOR UPDATE`. Chỉ commit in-memory & gửi thông báo thành công về client **sau khi** PostgreSQL xác nhận commit. Nếu TX rollback, hoàn tác in-memory (trả node/rương về trạng thái ban đầu).
- **Idempotency Keys:**
  - `player_world_discoveries`: `@@unique([characterId, interactableId])`.
  - `character_quests`: khóa row `status === 'COMPLETED' && claimedAt === null` -> chuyển `'CLAIMED'`.
  - `dungeon_runs`: khóa row `status === 'COMPLETED' && rewardClaimed === false` -> chuyển `rewardClaimed = true`.
  - `loot_drops`: khóa `claimedDrops` set theo `dropId` trên `GameSimulation` trước khi phát `LOOT_CLAIMED`.

---

## 7. Quy tắc đồng bộ Multiplayer (2+ Clients)

1. **Visibility chung trên Floor 1:** Di chuyển (`WorldState.players`), trang bị 3D (`equippedSlots`), đòn đánh/kỹ năng (`COMBAT_HIT`, `SKILL_CAST`), trạng thái quái (`WorldState.enemies`), trạng thái node tài nguyên (`WORLD_INTERACTABLE_STATE`: `AVAILABLE` / `GATHERING` / `DEPLETED`) được đồng bộ tới mọi client trong cùng `WorldRoom` (`floor_01_shared`).
2. **Tiến độ cá nhân bảo mật:** `QUEST_PROGRESS_SYNC`, `VERTICAL_SLICE_STATE_SYNC`, `WORLD_DISCOVERY_SYNC`, `PROGRESSION_SYNC`, `INVENTORY` chỉ gửi **point-to-point** tới đúng session sở hữu — không lộ thông tin riêng của người chơi khác.
3. **Cạnh tranh tài nguyên & Loot:**
   - Resource node: 1 session chiếm quyền `GATHERING` tại một thời điểm; nếu session A hủy/chuyển node/chết/disconnect, node lập tức về `AVAILABLE` và broadcast để session B có thể thu thập (đã cứng hóa ở Task 019-I-HF).
   - Exploration Point / Treasure Chest: trạng thái đã khám phá là **per-character** trong PostgreSQL — Player A mở rương không khóa vĩnh viễn Player B, và không ai mở trùng được 2 lần.
   - Party Dungeon: mọi thành viên trong party cùng chia sẻ `dungeonInstanceId`, nhận đồng bộ wave/gate/Boss telegraph và nhận thưởng cá nhân chống nhân bản khi Boss bị hạ.
