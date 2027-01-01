# TASK 019-I-HF REPORT — WORLD INTERACTION SECURITY & PERSISTENCE HARDENING

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Branch:** `main`
- **Baseline Commit:** `91d4ac8ac175a07c7bd8622f9b1958075688be23` (Task 019-I)
- **Status:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted; chưa triển khai Task 020 / Floor 2–100)
- **Evidence Folder:** `docs/evidence/task019i-hf/`

---

## 1. Root Causes đã xác định & khắc phục

1. **Part A — Gather Session Lifecycle (Node bị kẹt `GATHERING` khi đổi mục tiêu / rời phòng / chết / vượt tầm):**
   - Trong `WorldInteractionSimulation.startInteraction()`, khi session bắt đầu tương tác node B trong lúc đang sở hữu node A, `activeGathersBySession.set(sessionId, B)` ghi đè ngay mà không trả node A về `AVAILABLE`.
   - `WorldRoom.ts` chưa gọi giải phóng gather khi player bị evict chuyển phòng (`evictCharacterSession`), vào Dungeon (`DUNGEON_ENTER`), chết (`player.isDead`), hoặc đi vượt phạm vi trong `tick()`.
2. **Part B — Discovery Hydration Race Condition trên Reconnect:**
   - `WorldRoom.onJoin()` gọi `prisma.playerWorldDiscovery.findMany(...)` bất đồng bộ (fire-and-forget) nhưng `WorldInteractionSimulation` chưa có cổng trạng thái `discoveryReady`. Nếu client reconnect gửi ngay `WORLD_INTERACT_START` / `WORLD_INTERACT_COMPLETE` trước khi DB trả về, kiểm tra in-memory chưa thấy lịch sử rương đã mở.
   - Khi DB lỗi, không có retry có giới hạn và `WORLD_DISCOVERY_SYNC_REQUEST` trả về tiến độ rỗng.
3. **Part C & Part D — Inventory Full Silent Discard & Optimistic Reward Divergence:**
   - `AuthoritativeGameplaySink.persistWorldInteractionReward()` không pre-validate tổng sức chứa cho nhiều vật phẩm (trái với chính sách strict `INVENTORY_FULL` hiện có của `InventoryRepository.addItemStrict` và `persistLootClaim`), khiến phần `remaining > 0` bị bỏ lặng lẽ trong khi vẫn lưu `EXP`, `Gold` và `PlayerWorldDiscovery`.
   - `WorldRoom.ts` cộng `player.exp`/`player.gold`, đánh dấu rương `OPENED` và gửi `WORLD_INTERACT_RESULT` cho client **trước** khi PostgreSQL `$transaction` commit, gây nguy cơ lệch client ↔ server ↔ DB nếu DB rollback `INVENTORY_FULL` hoặc `ALREADY_CLAIMED`.

---

## 2. Danh sách File đã thay đổi / bổ sung

| File | Thay đổi chính |
| --- | --- |
| `apps/realtime/src/simulation/WorldInteractionSimulation.ts` | Thực thi nghiêm 1 active gather/session (`Start A → Start B` nhả node A → `AVAILABLE`, trả `changedNodes`), `cancelGather()`, `tick(nowMs, getSessionStatus)` tự nhả node khi chết / vào Dungeon / mất kết nối / vượt range / timeout `12s`; thêm cổng `discoveryReady` (`markCharacterHydrationPending`, `hydrateCharacterDiscoveries`, `markCharacterHydrationFailed`, chặn `DISCOVERY_NOT_READY`); tách 2 pha `prepareCompleteInteraction` → `commitPreparedInteraction` / `rollbackPreparedInteraction` + khóa `inFlightCharacters`/`inFlightRequestIds` |
| `apps/realtime/src/persistence/PersistenceQueue.ts` | Thêm `enqueueAndWait(partitionKey, job)` giữ nguyên thứ tự FIFO theo nhân vật, không chặn simulation tick 20Hz và trả Promise chỉ resolve sau khi PostgreSQL commit (hoặc reject đúng lỗi `PermanentPersistenceError`) |
| `apps/realtime/src/persistence/AuthoritativeGameplaySink.ts` | Thêm hàm thuần `planMultiItemInventoryPlacement()` tiền kiểm tra sức chứa đa vật phẩm (stack chưa đầy / stack đầy / còn 1 ô / đầy 30 ô / nhiều vật phẩm); nâng cấp `persistWorldInteractionReward()` ném `PermanentPersistenceError("INVENTORY_FULL")` trước mọi thao tác ghi DB + bắt lỗi Prisma `P2002` → `ALREADY_CLAIMED` |
| `apps/realtime/src/rooms/WorldRoom.ts` | Thêm `hydratePlayerDiscoveriesWithRetry()` (retry có giới hạn 3 lần, không cho bypass qua `WORLD_DISCOVERY_SYNC_REQUEST`); chuyển `WORLD_INTERACT_COMPLETE` sang 2 pha nguyên tử chờ `persistenceQueue.enqueueAndWait` trước khi gửi `WORLD_INTERACT_RESULT` (rollback sạch khi `INVENTORY_FULL`/`ALREADY_CLAIMED`); nhả gather khi evict phòng, vào Dungeon, và trong `500ms` tick |
| `apps/web/src/game/interaction/WorldInteractionService.ts` | Xử lý reset `activeGather` + hiển thị cảnh báo toast rõ ràng cho `INVENTORY_FULL`, `DISCOVERY_NOT_READY`, `PLAYER_DEAD`, `ALREADY_CLAIMED`, `PERSISTENCE_FAILED` |
| `scripts/verify-task019i-hf-unit.mjs` | Bộ 15 test đơn vị & PostgreSQL transaction thực tế (`IHU01–IHU15`) |
| `scripts/verify-task019i-hf-browser.mjs` | Bộ 5 test Chrome GPU + PostgreSQL + 2-Client Multiplayer (`IHB01–IHB05`) |

---

## 3. Chính sách Inventory Overflow & Tính toàn vẹn Transaction

- **Kiểm toán hệ thống hiện có:** Dự án chưa có Mailbox / Pending Reward; chính sách chuẩn hiện hành ở `InventoryRepository.addItemStrict` và `AuthoritativeGameplaySink.persistLootClaim` là **Strict Atomic Pre-Validation + Rollback (`INVENTORY_FULL`)** — không thay đổi schema DB, không tự tạo hệ thống mail phức tạp.
- **Bảo toàn 100% nguyên tử:**
  1. `planMultiItemInventoryPlacement()` kiểm tra đồng thời toàn bộ danh sách vật phẩm thưởng trước khi ghi bất kỳ dòng nào vào PostgreSQL.
  2. Nếu không đủ chỗ (kể cả trường hợp còn 1 ô nhưng thưởng 2 loại vật phẩm khác nhau, hoặc stack đã đạt `maxStack`), ném `PermanentPersistenceError("INVENTORY_FULL")` → PostgreSQL rollback toàn bộ `$transaction` (`EXP = 0`, `Gold = 0`, `Items = 0`, `PlayerWorldDiscovery = 0`).
  3. `WorldRoom` gọi `rollbackPreparedInteraction(prepared)` trả node về `AVAILABLE` (rương vẫn `UNLOCKED`, **không bị mất rương**), gửi `SERVER_REJECT(INVENTORY_FULL)` kèm cảnh báo cho người chơi. Khi người chơi dọn trống ô và mở lại, toàn bộ phần thưởng được lưu đầy đủ và nguyên tử.
  4. Không bao giờ phát `WORLD_INTERACT_RESULT` cho client khi PostgreSQL chưa commit thành công.

---

## 4. Kết quả Kiểm thử

### 4.1 Unit & PostgreSQL Transaction Tests (`scripts/verify-task019i-hf-unit.mjs` — **15/15 PASS**)
| ID | Kịch bản | Kết quả |
| --- | --- | --- |
| `IHU01` | Gather A → Gather B (nhả A → `AVAILABLE`, khóa B, chặn mismatch & request cũ) | **PASS** |
| `IHU02` | Gather cancellation (`cancelGather` → `AVAILABLE`, vô hiệu request cũ) | **PASS** |
| `IHU03` | Player chết khi đang thu thập (`tick` nhả node ngay lập tức) | **PASS** |
| `IHU04` | Disconnect khi đang thu thập (`removeSession` nhả node ngay lập tức) | **PASS** |
| `IHU05` | Di chuyển ra khỏi range khi đang thu thập (`tick` nhả node ngay lập tức) | **PASS** |
| `IHU06` | Gather timeout (`> 12s` nhả node về `AVAILABLE`) | **PASS** |
| `IHU07` | Chưa hydration ready → chặn `START`/`COMPLETE` (`DISCOVERY_NOT_READY`), guest không bị ảnh hưởng | **PASS** |
| `IHU08` | Hydration thành công → bật ready, chặn rương đã mở trong DB, cho phép tương tác mới | **PASS** |
| `IHU09` | Hydration thất bại → giữ trạng thái chưa ready, chặn tương tác an toàn | **PASS** |
| `IHU10` | Reconnect ngay sau khi mở rương → chặn trước hydration (`DISCOVERY_NOT_READY`) & sau hydration (`CHEST_ALREADY_OPENED`) | **PASS** |
| `IHU11` | Inventory đầy 30/30 & stack đầy `99/99` → từ chối overflow, 0 silent discard | **PASS** |
| `IHU12` | Còn 1 ô cho 2 vật phẩm (từ chối), merge stack chưa đầy (`50 → 53`), đủ 2 ô (thành công) | **PASS** |
| `IHU13` | PostgreSQL `$transaction` rollback toàn bộ (`gold=0, exp=0, disc=0`) khi `INVENTORY_FULL` | **PASS** |
| `IHU14` | PostgreSQL commit đầy đủ khi dọn trống ô + chống replay eventId & `ALREADY_CLAIMED` | **PASS** |
| `IHU15` | 2 người chơi tranh 1 tài nguyên + đổi mục tiêu + rollback recovery không để khóa vĩnh viễn | **PASS** |

### 4.2 Browser, Multiplayer & Database E2E (`scripts/verify-task019i-hf-browser.mjs` — **5/5 PASS**)
- `IHB01` (2 Clients — Target Switch): Client A bắt đầu thu thập `int_f1_city_relic_01` → Client B thấy `GATHERING` → Client A đổi mục tiêu → Client B lập tức thấy `AVAILABLE` và thu thập thành công (lưu PostgreSQL `dbB = 1`).
- `IHB02` (Reconnect Race): Client A mở rương (`gold = 25`), gọi `retryRealtimeReconnect()` và spam ngay `WORLD_INTERACT_START` + `WORLD_INTERACT_COMPLETE` sau `60ms` & `350ms` → PostgreSQL giữ nguyên `gold = 25 → 25`, `exp = 40 → 40`, `disc = 1`.
- `IHB03` (Inventory Full 30/30 Live DB): Lấp đầy 30/30 ô túi đồ Client B trong PostgreSQL, mở `int_f1_city_chest_common_01` → Server từ chối với toast `"Túi đồ đã đầy (30 ô) — hãy dọn trống ô trước khi nhận Minor Health Potion."`, rương giữ `UNLOCKED`, DB giữ nguyên `gold = 5`, `disc = 1`. Sau khi xóa 2 ô (còn 28/30) và mở lại → thành công nguyên tử (`OPENED`, `gold = 5 → 30`, `disc = 1 → 2`).
- `IHB04` (20 chu kỳ Floor 1 ↔ Dungeon, Post-GC): `meshes = 1240 → 1240`, `materials = 220 → 220`, `lights = 2`, JS Heap `194.15 → 194.68 MB (+0.53 MB)`, `0` leaks.
- `IHB05`: `0` console errors, `0` page errors trên cả 2 client.

---

## 5. Visual & DB Evidence (`docs/evidence/task019i-hf/`)

1. `01_node_released_for_client_b.png` — Client B thấy node `Mảnh Đá Cổng Thành Cổ` lập tức nhả về `AVAILABLE` (`[E] Thu thập`) sau khi Client A chuyển mục tiêu.
2. `02_inventory_full_rejected_safely.png` — Cảnh báo `Túi đồ đã đầy (30 ô)` từ server, rương vẫn đóng nguyên (`UNLOCKED`) và chưa tiêu thụ phần thưởng.
3. `03_chest_opened_after_freeing_slots.png` — Sau khi giải phóng 2 ô túi đồ, mở lại đúng rương đó thành công nguyên tử (+40 EXP · +25 Gold · Minor Health Potion ×1 · Aethelgard Timber ×3).
4. `unit-results.json` & `browser-results.json` — Kết quả kiểm thử kèm `dbEvidence` sau từng thao tác PostgreSQL.

---

## 6. Regression, Build, Typecheck & Graphify

- **Task 019-I-HF:** Unit/DB `15/15 PASS`, Browser/Multiplayer `5/5 PASS`.
- **Task 019-I:** Unit `10/10 PASS`, Browser/Multiplayer `8/8 PASS` (`meshes 1240→1240`, `cityFps = 58.4`).
- **Full Regression PASS:** Task 019-HF (`8/8`, `6/6`), Task 019-H (`6/6`, `6/6`), Task 019-G/G-HF (`8/8`, `5/5`, `4/4`), Task 019-F/F-HF (`8/8`, `5/5`, `7/7`), Task 019-E/E-HF (`12/12`, `4/4`, `5/5`, `7/7`), Task 012–013 (`6/6`), Task 014-A (`14/14`), Task 015-A (`9/9`), Task 017 (`23/23`), Task 018 (`35/35`).
- **Typecheck & Build:** **5/5 workspaces PASS**.
- **Graphify:** Đã cập nhật incremental, truy vết toàn bộ callers của `WorldInteractionSimulation` / `PersistenceQueue` / `persistWorldInteractionReward` / `planMultiItemInventoryPlacement`, **`0` circular imports**.

---

## 7. Known Limitations

1. Khi túi đồ đầy, phần thưởng bị từ chối nguyên tử (rương/tài nguyên được bảo toàn hoàn toàn để mở lại sau khi dọn ô) theo đúng chính sách strict `INVENTORY_FULL` hiện tại; hệ thống Mailbox / Pending Reward (nếu cần cho phần thưởng tự động cấp server về sau) sẽ được thiết kế riêng ở giai đoạn sau khi Game Director phê duyệt.
2. Trong lúc chờ PostgreSQL commit 1 giao dịch tương tác (`~5–15ms`), `inFlightCharacters` chặn nhân vật gửi chồng giao dịch thứ hai nhằm loại bỏ race condition; người chơi bình thường không bị ảnh hưởng do đã có cooldown `1000–1500ms`.
