# INFINITE REALM ONLINE — TASK 010 REPORT
## INVENTORY & LOOT SYSTEM

- **Ngày hoàn thành:** 2026-12-29
- **Đường dẫn dự án:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Môi trường kiểm thử:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · React `19.3.1` · TypeScript `7.1.2` · Vite `8.4.6` · Babylon.js `9.40.0` · Zustand `5.1.1` · Chrome GPU (`ANGLE Intel(R) UHD Graphics Direct3D11`, `1280×800`)
- **Trạng thái kiểm thử:** **34/34 PASS** · `npm run typecheck` (4/4 workspace PASS) · `npm run build` (4/4 workspace PASS) · **0** Console Error · **0** Unhandled Exception

---

## 1. Kiến trúc Inventory & Loot System

Hệ thống Inventory và Loot được triển khai thành module độc lập tại `apps/web/src/game/inventory/`, tách rõ trách nhiệm giữa dữ liệu vật phẩm, quy tắc xếp chồng/kiểm tra sức chứa, ví Gold, hiệu ứng tiêu hao, bảng rơi loot và thực thể 3D trên mặt đất.

```text
CombatManager (onEnemyKilled) ──► GameEngine ──► EnemyEntity.claimLootOnce() (1 lần / chu kỳ chết)
                                                        │
                                                        ▼
                                            LootDropManager + LootManager
                                            (LOOT_TABLE_BY_ENEMY_PRESET — tách khỏi EnemyEntity)
                                                        │
                                                        ▼ (Spawns 3D LootDropEntity + shared materials)
InputManager (Phím E / B) ──► GameEngine
  ├── Ưu tiên E: 1. Dialogue đang mở  →  2. NPC gần nhất hợp lệ  →  3. Loot gần nhất hợp lệ (<= 2.6m & LOS)
  └── Phím B: Mở/đóng InventoryPanel (khóa WASD, Shift, Space, 1–4, LMB/J; giữ Camera hoạt động)
                                                        │
                                                        ▼
                                                InventoryManager (30 slots + Gold wallet >= 0)
                                                  ├── ItemDatabase (kiểm tra ID hợp lệ)
                                                  ├── InventoryValidator (chống số âm, tính added/remaining)
                                                  ├── InventorySlot × 30 (tự xếp chồng <= maxStack)
                                                  └── ItemUseManager ──► PlayerHealth.heal() / SkillResource.restore()
                                                        │
                                                        ▼ (Immutable InventoryHUDState + NearbyLootInfo)
useGameStore (Zustand) ──► InventoryPanel (30 ô, Rarity, Inspector, Use/Drop) & GameHUD ([E] Nhặt vật phẩm)
```

### Ranh giới kiến trúc & seam tương lai
- Không tạo `GameEngine`, `InputManager` hay `CombatManager` thứ hai.
- React UI **chỉ đọc snapshot** từ `useGameStore` và phát command (`requestUseInventorySlot`, `requestDropInventorySlot`) — tuyệt đối không tự sửa dữ liệu túi đồ, Gold hay HP/MP.
- Chuẩn bị interface `IInventoryPersistenceAdapter` và `ILootAuthority` (chế độ `client-prototype`) cho giai đoạn PostgreSQL/Prisma & server-authoritative loot sau này.

---

## 2. Danh sách file tạo mới và chỉnh sửa

### File tạo mới (11 file)

| STT | Đường dẫn | Trách nhiệm |
| --- | --- | --- |
| 1 | `apps/web/src/game/inventory/types/Item.types.ts` | Định nghĩa đầy đủ types/interfaces cho Item (`CONSUMABLE`, `MATERIAL`, `EQUIPMENT`, `QUEST`), 5 cấp `Rarity`, Slot, Loot Table, Pickup, HUD snapshot & seams |
| 2 | `apps/web/src/game/inventory/config/ItemConfig.ts` | Hằng số `INVENTORY_CAPACITY = 30`, `LOOT_PICKUP_RADIUS = 2.6m`, `LOOT_DESPAWN_SECONDS = 60s`, 4 vật phẩm khởi đầu, `LOOT_TABLE_BY_ENEMY_PRESET`, màu rarity |
| 3 | `apps/web/src/game/inventory/ItemDatabase.ts` | Sổ đăng ký read-only tra cứu và xác thực sự tồn tại của Item ID |
| 4 | `apps/web/src/game/inventory/InventorySlot.ts` | Quản lý 1 ô túi đồ với bất biến số lượng không âm |
| 5 | `apps/web/src/game/inventory/InventoryValidator.ts` | Xác thực thuần túy cho thêm/xóa/tính toán sức chứa mà không biến đổi state |
| 6 | `apps/web/src/game/inventory/InventoryManager.ts` | Quản lý 30 ô túi đồ, tự xếp chồng theo `maxStack`, tách rõ `added`/`remaining`, ví Gold không âm và phát snapshot |
| 7 | `apps/web/src/game/inventory/ItemUseManager.ts` | Xử lý vật phẩm tiêu hao kết nối `PlayerHealth.heal()` và `SkillResource.restore()` với đầy đủ điều kiện chặn |
| 8 | `apps/web/src/game/inventory/LootManager.ts` | Quay bảng rơi loot độc lập với `EnemyEntity`, hỗ trợ `createSeededRng()` xác định cho kiểm thử |
| 9 | `apps/web/src/game/inventory/LootDropEntity.ts` | Thực thể 3D vật phẩm rơi trên mặt đất (tinh thể đa diện + vòng sáng + cột sáng mảnh theo rarity, shared materials, tự `dispose()`) |
| 10 | `apps/web/src/game/inventory/LootDropManager.ts` | Quản lý vòng đời rơi/tự biến mất sau 60s, tìm loot gần nhất có LOS & kiểm tra túi đầy trước khi xóa vật phẩm trên đất |
| 11 | `apps/web/src/components/InventoryPanel.tsx` | Giao diện Túi Đồ Anime Fantasy MMORPG (lưới `6×5 = 30` ô, Gold, màu rarity, bảng chi tiết, nút `Use` / `Drop 1`, cảnh báo túi đầy) |

### File chỉnh sửa (9 file mã nguồn + 3 file tài liệu)

| STT | Đường dẫn | Nội dung chỉnh sửa |
| --- | --- | --- |
| 1 | `apps/web/src/game/combat/PlayerHealth.ts` | Bổ sung `heal(amount)` kẹp chặt `[0, maxHp]`, không hồi khi `DEAD` |
| 2 | `apps/web/src/game/skills/SkillResource.ts` | Bổ sung `restore(amount, isPlayerDead)` kẹp chặt `[0, maxMp]`, không hồi khi `DEAD` |
| 3 | `apps/web/src/game/enemy/EnemyEntity.ts` | Bổ sung cờ `lootClaimed` & `claimLootOnce()` (reset ở `respawn()`), giữ cấu hình loot hoàn toàn tách khỏi `EnemyEntity` |
| 4 | `apps/web/src/game/combat/CombatManager.ts` | Thêm callback `onEnemyKilled(enemy)` ở cả đòn đánh thường và đòn kỹ năng |
| 5 | `apps/web/src/game/input/InputManager.ts` | Bổ sung phím `KeyB` edge-triggered (`consumeInventoryTogglePress()`), reset sạch khi `blur`/`visibilitychange` |
| 6 | `apps/web/src/game/engine/GameEngine.ts` | Sở hữu `InventoryManager`, `ItemUseManager`, `LootDropManager`; ưu tiên `E` đơn mục tiêu; khóa movement/combat/skill khi mở Inventory; `dispose()` đầy đủ |
| 7 | `apps/web/src/stores/useGameStore.ts` | Thêm `inventory`, `inventoryPanelOpen`, `selectedInventorySlot`, `nearbyLoot`, `pendingInventoryUse`, `pendingInventoryDrop` |
| 8 | `apps/web/src/components/GameCanvas.tsx` | Đồng bộ trạng thái mở/đóng Inventory và chuyển command Use/Drop sang `GameEngine` |
| 9 | `apps/web/src/components/GameHUD.tsx` & `apps/web/src/index.css` | Nút `Bag [B]`, prompt `[E] Nhặt vật phẩm`, toast nhặt đồ, phím `B Túi đồ`, gắn `<InventoryPanel />` căn giữa không chồng lấn Status/Debug/Hotbar/Dialogue |
| 10 | `docs/TASK_010_REPORT.md` | Báo cáo nghiệm thu Task 010 (file này) |
| 11 | `docs/DEVELOPMENT_STATUS.md` | Đồng bộ Task 009 -> `Completed / Accepted`, cập nhật Task 010 -> `Chờ nghiệm thu` |
| 12 | `README.md` | Cập nhật trạng thái Task 001 → Task 010, phím `B` và gallery 64 ảnh bằng chứng |

---

## 3. Item Database, Inventory Logic, Loot Table & Flows

### A. Item Database (`ItemConfig.ts` + `ItemDatabase.ts`)
Định nghĩa đầy đủ 4 loại `ItemType` (`CONSUMABLE`, `MATERIAL`, `EQUIPMENT`, `QUEST` — riêng `EQUIPMENT` & `QUEST` chỉ khai báo type) và 5 cấp độ hiếm (`COMMON`, `UNCOMMON`, `RARE`, `EPIC`, `LEGENDARY`):

| ID | Tên | Loại | Rarity | Icon | Max Stack | Sell Value | Hiệu ứng |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| `item_minor_health_potion` | Minor Health Potion | `CONSUMABLE` | `COMMON` | `🧪` | `20` | `5 Gold` | Hồi `50 HP` (kẹp `maxHp`) |
| `item_minor_mana_potion` | Minor Mana Potion | `CONSUMABLE` | `COMMON` | `💧` | `20` | `5 Gold` | Hồi `40 MP` (kẹp `maxMp`) |
| `item_wolf_fang` | Wolf Fang | `MATERIAL` | `COMMON` | `🦴` | `99` | `3 Gold` | Nguyên liệu |
| `item_wolf_pelt` | Wolf Pelt | `MATERIAL` | `UNCOMMON` | `🐾` | `99` | `8 Gold` | Nguyên liệu |

*(Ghi chú triển khai thực tế: `new InventoryManager()` khởi tạo rỗng hoàn toàn `0/30` ô và `0 Gold`. Riêng phiên chơi thực tế trong `GameEngine` cấp sẵn bộ vật tư tân thủ `3× Minor Health Potion` + `3× Minor Mana Potion` thông qua `STARTER_CONSUMABLES` để người chơi kiểm nghiệm ngay tính năng tiêu hao khi chưa có Shop ở Task 010.)*

### B. Logic Inventory & Gold
- **Dung lượng:** `30` ô cố định (`slotIndex` từ `0` đến `29`).
- **Xếp chồng tự động:** Pass 1 cộng dồn vào các ô cùng `itemId` chưa chạm `maxStack`; Pass 2 điền tiếp vào các ô trống đến tối đa `maxStack`.
- **Chống mất vật phẩm khi đầy:** `addItem()` luôn trả về `{ added, remaining, fullyAdded, reason }`. Khi nhặt loot lúc túi đầy hoặc chỉ còn một phần chỗ trống, số lượng `remaining` được giữ nguyên trên mặt đất.
- **Ví Gold:** Khởi tạo `0 Gold`, `addGold()` / `removeGold()` từ chối giá trị âm hoặc vượt số dư -> đảm bảo Gold không bao giờ âm.

### C. Loot Table (`forest_wolf`) & Drop Flow
- **Wolf Fang (`item_wolf_fang`):** tỷ lệ rơi **`60%`**, số lượng **`1–2`**.
- **Wolf Pelt (`item_wolf_pelt`):** tỷ lệ rơi **`25%`**, số lượng **`1`**.
- **Chu kỳ rơi & hồi sinh:** Khi Forest Wolf chết, `CombatManager` gọi `onEnemyKilled(enemy)` -> `LootDropManager.spawnLootForEnemy(enemy)` kiểm tra `enemy.claimLootOnce()` đảm bảo **chỉ quay loot tối đa 1 lần cho mỗi lần chết**. Khi `enemy.respawn()` chạy sau `8s`, cờ được đặt lại để lần chết kế tiếp có thể rơi loot mới.
- **Tự biến mất:** Vật phẩm bỏ lại trên đất tự hủy và `dispose()` sạch sau `60s`.

### D. Consumable Flow (`ItemUseManager.ts`)
- Từ chối dùng nếu ô trống, không phải `CONSUMABLE`, nhân vật đang `DEAD`, hoặc HP/MP đã đầy — **không trừ item** và hiển thị rõ lý do trên giao diện.
- Khi hợp lệ: hồi tối đa `50 HP` (không vượt `maxHp`) hoặc `40 MP` (không vượt `maxMp`) rồi trừ đúng `1` item.

### E. Thứ tự ưu tiên phím `E` & Khóa Input (`GameEngine.ts`)
1. **Ưu tiên 1 — Dialogue đang mở:** Phím `E` tiếp tục/đóng hội thoại theo logic Task 006.
2. **Ưu tiên 2 — NPC gần nhất hợp lệ:** Phím `E` mở hội thoại NPC (và ẩn prompt Loot để không bao giờ kích hoạt đồng thời cả hai).
3. **Ưu tiên 3 — Loot gần nhất hợp lệ (`<= 2.6m` & có LOS):** Phím `E` nhặt vật phẩm vào túi đồ.
4. **Khi Inventory mở (`B`):** Khóa `WASD`, `Shift`, `Space`, phím kỹ năng `1–4` và đòn đánh (`LMB / J`); camera xoay chuột vẫn hoạt động; khi đóng (`B` hoặc `Escape`), reset phím tránh kẹt phím và khôi phục điều khiển tức thì.

---

## 4. Kết quả Build & Typecheck (4/4 Workspace)

| Lệnh | Phạm vi | Kết quả | Chi tiết thực tế |
| --- | --- | :---: | --- |
| `npm run typecheck` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`, 0 lỗi TypeScript |
| `npm run build` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`; Vite `8.4.6` build `@infinite-realm/web` trong `1.50s` (`3297` modules) |

---

## 5. Kết quả Kiểm thử Bắt buộc (34/34 PASS)

Kết hợp 2 lớp kiểm thử thực tế:
1. **Unit & Seeded RNG Suite (`verify_task010_unit.mjs`)** trên Babylon `NullEngine` + Mulberry32 `createSeededRng(2026010)` (`10,000` lượt mô phỏng + boundary RNG xác định).
2. **Live GPU Chrome E2E Suite (`verify_task010_e2e.mjs`)** chạy trực tiếp trên `http://localhost:5173` (`1280×800`) cùng API (`:3001`) và Colyseus (`:2567`).

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| :-: | --- | :---: | --- |
| 1 | Build 4/4 workspace | **PASS** | `npm run build` exit code `0` (`3297` modules, `1.50s`) |
| 2 | Typecheck 4/4 workspace | **PASS** | `npm run typecheck` exit code `0` trên cả 4 workspace |
| 3 | Inventory khởi tạo 30 slots | **PASS** | Unit `capacity === 30, slots.length === 30`; E2E đếm đúng `30` ô lưới `6×5` (`01_inventory_initial_30slots.png`) |
| 4 | Thêm item thành công | **PASS** | Unit `addItem()` thêm hợp lệ và từ chối ID không tồn tại (`INVALID_ITEM`) / số lượng âm (`INVALID_QUANTITY`) |
| 5 | Item xếp chồng đúng | **PASS** | Unit `15 + 10` Health Potion tự dồn thành ô 0 (`20`) + ô 1 (`5`); tổng `countItem === 25` |
| 6 | Không vượt max stack | **PASS** | Unit Health Potion kẹp `20`, Wolf Fang `120` tách thành ô 2 (`99`) + ô 3 (`21`) |
| 7 | Túi đầy từ chối item | **PASS** | Unit lấp đầy 30 ô -> `addItem("item_wolf_pelt", 2)` trả `added: 0, reason: "INVENTORY_FULL"` |
| 8 | Không mất item khi túi đầy | **PASS** | Unit chỉ còn 5 chỗ trống, thêm 12 -> `added: 5, remaining: 7`; nhặt loot lúc túi đầy giữ nguyên drop trên đất |
| 9 | Wolf Fang drop đúng tỷ lệ cấu hình (`60%`, `1–2`) | **PASS** | Boundary RNG (`0.599 -> drop`, `0.600 -> miss`); Monte Carlo `10,000` lượt seeded: **`60.16%`** (`qty=1: 2915`, `qty=2: 3101`) |
| 10 | Wolf Pelt drop đúng tỷ lệ cấu hình (`25%`, `1`) | **PASS** | Boundary RNG (`0.249 -> drop`, `0.250 -> miss`); Monte Carlo `10,000` lượt seeded: **`25.56%`** (100% `qty=1`) |
| 11 | Không tạo loot hai lần | **PASS** | Unit gọi `spawnLootForEnemy(wolf01)` lần 2 trên cùng lần chết trả về `0` drop nhờ `claimLootOnce()` |
| 12 | Loot respawn đúng chu kỳ quái chết mới | **PASS** | Unit gọi `wolf01.respawn()` -> tiêu diệt lần 2 -> rơi mới đầy đủ loot |
| 13 | Nhặt loot bằng `E` | **PASS** | E2E tiêu diệt Forest Wolf -> rơi `Wolf Fang ×2` (`03`), nhấn `E` -> `"Đã nhặt Wolf Fang ×2."`, `Bag 2/30 -> 3/30` (`04`) |
| 14 | Loot biến mất sau khi nhặt | **PASS** | Unit `activeDropCount === 0` & `drop.isDisposed() === true`; E2E tinh thể biến mất, mesh ổn định `552` (`04`) |
| 15 | Không nhặt khi túi đầy | **PASS** | Unit `tryPickupNearest` lúc túi đầy trả `INVENTORY_FULL`, `activeDropCount` giữ nguyên `1` |
| 16 | Không nhặt xuyên khoảng cách | **PASS** | Unit khoảng cách `5m > 2.6m` trả `OUT_OF_RANGE`; chặn bởi tường trả `NO_LOS` |
| 17 | Không tương tác NPC và Loot cùng lúc | **PASS** | Unit đặt loot cạnh Aeliana -> 1 lần nhấn `E` chỉ mở hội thoại Aeliana, loot vẫn nguyên trên đất (`activeDropCount === 1`) |
| 18 | Health Potion hồi đúng HP (`+50`, kẹp `maxHp`) | **PASS** | Unit `30 -> 80 -> 100 HP`; E2E thực tế `90/100 HP -> 100/100 HP` sau khi nhấn `Use` (`05`) |
| 19 | Mana Potion hồi đúng MP (`+40`, kẹp `maxMp`) | **PASS** | Unit `40 -> 80 -> 100 MP`, không vượt `maxMp = 100` |
| 20 | Không sử dụng potion khi `DEAD` | **PASS** | Unit ở `0 HP (DEAD)` từ chối cả HP/MP Potion (`PLAYER_DEAD`), không trừ item |
| 21 | Không dùng potion khi HP/MP đầy | **PASS** | Unit trả `HP_FULL`/`MP_FULL`; E2E nhấn `Use` ở `100/100 HP` báo `"HP đã đầy..."`, số lượng giữ `3 / 20` (`02`) |
| 22 | Số lượng item giảm đúng sau khi dùng | **PASS** | Unit giảm `3 -> 2 -> 1`; E2E sau khi `Use` Health Potion giảm `3 -> 2` và `Drop 1` Mana Potion giảm `3 -> 2` (`05`) |
| 23 | Gold không âm | **PASS** | Unit khởi tạo `0`, `addGold(25) -> 25`, `removeGold(30) -> false` (giữ `25`), `removeGold(-5) -> false`; HUD hiển thị `0 Gold` |
| 24 | Inventory mở bằng `B` | **PASS** | E2E nhấn `KeyB` -> mở `inventory-panel` tức thì (`01_inventory_initial_30slots.png`) |
| 25 | Inventory đóng bằng `B` | **PASS** | E2E nhấn `KeyB` lần 2 -> đóng `inventory-panel` sạch sẽ |
| 26 | Input khóa khi Inventory mở | **PASS** | E2E giữ `W` (`350ms`) & nhấn `1` khi Inventory mở -> tọa độ giữ nguyên `(0.00, 0.00, -7.00)` và MP giữ `100/100` |
| 27 | Input khôi phục khi đóng | **PASS** | E2E đóng bằng `B` rồi nhấn `W` -> nhân vật di chuyển bình thường, không kẹt phím |
| 28 | NPC Dialogue vẫn hoạt động | **PASS** | E2E hồi quy tiếp cận Aeliana, nhấn `E` mở hội thoại và `Escape` đóng thành công |
| 29 | Character Status vẫn hoạt động | **PASS** | E2E mở song song Character Status (`C`) + Inventory (`B`) không chồng lấn (`06_inventory_status_hotbar_layout.png`) |
| 30 | Skill Hotbar vẫn hoạt động | **PASS** | E2E thi triển `Crescent Slash` (`CRITICAL -90 HP`, CD `4.1s`) song song hệ thống loot (`03`, `04`, `06`) |
| 31 | Combat và Enemy AI vẫn hoạt động | **PASS** | Forest Wolf aggro, tấn công (`100 -> 90 HP`), nhận sát thương, chết (`DEAD`), thưởng `+25 EXP` và hồi sinh bình thường |
| 32 | Cả 4 zone vẫn hoạt động | **PASS** | E2E hồi quy dịch chuyển qua đủ 4 zone (`STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE`) |
| 33 | Không có console error | **PASS** | `0` console error trong toàn bộ phiên E2E |
| 34 | Không có unhandled exception | **PASS** | `0` page error / unhandled rejection trong toàn bộ phiên E2E |

---

## 6. Hiệu năng, Mesh Count & Console Errors

| Chỉ số | Trước Task 010 (Task 009) | Sau Task 010 (Đo thực tế Chrome GPU) | Nhận xét |
| --- | --- | --- | --- |
| **FPS trung bình (combat/outskirts)** | `125.8 FPS` | **`132.1 FPS`** (min `118 FPS`, max `143 FPS`, City `120 FPS`) | Ổn định ở mức rất cao, không sụt giảm hiệu năng |
| **Số mesh trong scene (steady-state)** | `552` | **`552`** (`108` colliders) | **0 mesh rò rỉ** sau khi rơi loot, nhặt loot & tự `dispose()` (unit `dispose()` trả về `0` mesh / `0` material) |
| **Console Errors / Exceptions** | `0` / `0` | **`0` / `0`** | Sạch hoàn toàn |

---

## 7. Ảnh chụp Bằng chứng (`docs/evidence/task010/`)

### 1. Mở Túi Đồ bằng phím `B` — 30 ô (`6×5`), `0 Gold`, khóa di chuyển & chiến đấu
![Inventory Initial 30 Slots](evidence/task010/01_inventory_initial_30slots.png)

### 2. Xem chi tiết vật phẩm (`Minor Health Potion`) & Chặn dùng khi HP đã đầy (không trừ item)
![Inventory Item Detail](evidence/task010/02_inventory_item_detail.png)

### 3. Rơi Loot 3D trên mặt đất sau khi diệt Forest Wolf (`Wolf Fang ×2`) + Prompt `[E] Nhặt vật phẩm`
![Wolf Loot Drop Prompt](evidence/task010/03_wolf_loot_drop_prompt.png)

### 4. Nhấn `E` nhặt vật phẩm — Tinh thể loot biến mất, Toast `"Đã nhặt Wolf Fang ×2."`, Bag cập nhật `3/30`
![Loot Picked Up Toast](evidence/task010/04_loot_picked_up_toast.png)

### 5. Túi Đồ sau khi nhặt `Wolf Fang`, dùng `Minor Health Potion` (`90 -> 100 HP`, `3 -> 2`) & `Drop 1` (`3 -> 2`)
![Inventory With Loot and Use Potion](evidence/task010/05_inventory_with_loot_and_use_potion.png)

### 6. Bố cục tổng hợp — Character Status (`C`) + Inventory (`B`) + Debug + Skill Hotbar (Không chồng lấn)
![Inventory Status Hotbar Layout](evidence/task010/06_inventory_status_hotbar_layout.png)

---

## 8. Các giới hạn còn tồn tại (Báo cáo trung thực)

1. **Mô hình Loot & Icon ở mức Prototype:** Thực thể loot rơi trên đất sử dụng procedural mesh (polyhedron + torus ring + light beam với shared materials), và icon trong ô túi đồ dùng ký hiệu Emoji/Unicode phân biệt — chưa dùng model 3D riêng từng vật phẩm hay bộ icon minh họa vẽ tay.
2. **Client-side Prototype:** Toàn bộ Inventory, Gold và Loot đang chạy phía client (`client-prototype`). Chưa lưu bền vững vào PostgreSQL/Prisma và chưa đồng bộ loot/inventory qua Colyseus.
3. **Vật tư khởi đầu tạm thời:** Phiên chơi trong `GameEngine` cấp sẵn `3× Minor Health Potion` và `3× Minor Mana Potion` để phục vụ kiểm nghiệm trực tiếp nút `Use` trong giai đoạn chưa có Shop.
4. **Hạng mục ngoài phạm vi Task 010 (chưa triển khai):** Equipment thực tế, Shop mua bán, Crafting, Quest, Trading, Auction, Guild Storage, Database Persistence, Multiplayer Inventory/Loot Sync.

---

**Kết luận:** Task 010 — Inventory & Loot System đã hoàn thành đầy đủ yêu cầu kỹ thuật và đạt **34/34 PASS**. Đã dừng theo đúng điều kiện kết thúc (chưa triển khai Task 011) và chờ Game Director kiểm tra, nghiệm thu.
