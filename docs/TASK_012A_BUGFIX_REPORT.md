# INFINITE REALM ONLINE — TASK 012-A BUGFIX REPORT
## QUEST REWARD EVENT ISOLATION

- **Ngày hoàn thành:** 2026-12-29
- **Đường dẫn dự án:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Môi trường kiểm thử:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · React `19.3.1` · TypeScript `7.1.2` · Vite `8.4.6` · Babylon.js `9.40.0` · Zustand `5.1.1`
- **Trạng thái kiểm thử:** **10/10 PASS** (Task 012-A Isolation) + **3/3 bộ kiểm thử hồi quy PASS** (`Quest`, `Equipment/Combat/Progression`, `Inventory/Loot`) · `npm run typecheck` (4/4 workspace PASS) · `npm run build` (4/4 workspace PASS)

---

## 1. Nguyên nhân lỗi

Trong `apps/web/src/game/inventory/InventoryManager.ts`, chữ ký hàm `addItem()` được thiết kế như sau:

```ts
public addItem(
  itemId: string,
  quantity = 1,
  silent = false,
  emitCollectEvent = true,
): InventoryAddResult
```

Khi `added > 0 && emitCollectEvent === true`, `InventoryManager` gọi `this.onItemAdded?.(item.id, added)`, từ đó `GameEngine` phát sự kiện `{ type: "ITEM_COLLECTED", itemId, quantityAdded }` vào `QuestEventBus` để `QuestObjectiveTracker` cập nhật các mục tiêu `COLLECT_ITEM`.

Tuy nhiên tại `apps/web/src/game/quest/QuestRewardManager.ts` (dòng 58), khi thêm vật phẩm phần thưởng nhiệm vụ vào túi đồ, mã nguồn gọi:

```ts
const addRes = this.inventory.addItem(rewardItem.itemId, rewardItem.quantity, true);
```

Do bỏ qua tham số thứ tư `emitCollectEvent`, giá trị mặc định `true` được áp dụng -> mọi vật phẩm thưởng từ nhiệm vụ đều phát sự kiện `ITEM_COLLECTED` sang `QuestEventBus`.

---

## 2. Phân tích lỗi & Luồng sự kiện

| Luồng nghiệp vụ | Vị trí gọi `addItem()` | `emitCollectEvent` | Kết quả mong muốn |
| --- | --- | :---: | --- |
| **Nhặt Loot rơi từ quái (Forest Wolf)** | `LootDropManager.ts:231` (`addItem(id, qty, true)`) | `true` (mặc định) | **Phát `ITEM_COLLECTED`** khi `added > 0` -> tăng tiến độ `COLLECT_ITEM` |
| **Starter items / Unequip / Swap rollback** | `GameEngine.ts`, `EquipmentManager.ts` (`addItem(..., true, false)`) | `false` | Không phát `ITEM_COLLECTED` |
| **Nhận vật phẩm Quest Reward (trước khi sửa)** | `QuestRewardManager.ts:58` (`addItem(id, qty, true)`) | `true` *(LỖI)* | Bị tính nhầm thành người chơi tự thu thập -> có thể làm tăng sai tiến độ nhiệm vụ `COLLECT_ITEM` đang `ACTIVE` |
| **Nhận vật phẩm Quest Reward (sau khi sửa)** | `QuestRewardManager.ts:58` (`addItem(id, qty, true, false)`) | `false` *(ĐÚNG)* | Vật phẩm thưởng vẫn vào túi đồ, **không phát `ITEM_COLLECTED`**, không tăng sai `COLLECT_ITEM` |

---

## 3. File đã sửa

| STT | Đường dẫn | Nội dung sửa đổi |
| --- | --- | --- |
| 1 | `apps/web/src/game/quest/QuestRewardManager.ts` | Truyền rõ tham số thứ tư `false` tại dòng 58: `this.inventory.addItem(rewardItem.itemId, rewardItem.quantity, true, false)` |
| 2 | `docs/TASK_012A_BUGFIX_REPORT.md` | Báo cáo sửa lỗi & kiểm chứng Task 012-A (file này) |
| 3 | `docs/DEVELOPMENT_STATUS.md` | Ghi nhận hoàn thành sửa lỗi Task 012-A (`Chờ nghiệm thu`) |

Không sửa đổi bất kỳ module không liên quan nào, không thay đổi kiến trúc tổng thể và không xóa code cũ.

---

## 4. Giải pháp

- Giữ nguyên chữ ký chuẩn `InventoryManager.addItem(itemId, quantity = 1, silent = false, emitCollectEvent = true)` và giữ nguyên luồng nhặt Loot tại `LootDropManager.ts`.
- Sửa lời gọi tại `QuestRewardManager.ts` (dòng 58) sang `this.inventory.addItem(rewardItem.itemId, rewardItem.quantity, true, false)` để cô lập hoàn toàn vật phẩm phần thưởng nhiệm vụ khỏi sự kiện `ITEM_COLLECTED`.
- Bảo toàn nguyên vẹn toàn bộ giao dịch nguyên tử: kiểm tra trước sức chứa `canInventoryFitAllRewards`, cơ chế rollback khi có vật phẩm thêm thất bại, cộng `Gold`, cộng `EXP`, cập nhật `EquipmentManager` khi lên cấp, và chặn nhận thưởng hai lần (`ALREADY_CLAIMED`).

---

## 5. Kết quả Build & Typecheck (4/4 Workspace)

| Lệnh | Phạm vi | Kết quả | Chi tiết thực tế |
| --- | --- | :---: | --- |
| `npm run typecheck` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`, 0 lỗi TypeScript |
| `npm run build` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`; Vite `8.4.6` build `@infinite-realm/web` trong `1.45s` (`3315` modules) |

---

## 6. Kết quả Kiểm thử Thực tế (10/10 PASS + Hồi quy PASS)

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| :-: | --- | :---: | --- |
| 1 | Nhặt `Wolf Fang` từ Forest Wolf phát `ITEM_COLLECTED` | **PASS** | `verify_task012a_isolation.mjs`: `dropMgr.tryPickupNearest()` sau khi hạ `enemy_forest_wolf_001` phát đúng 1 sự kiện `{ type: "ITEM_COLLECTED", itemId: "item_wolf_fang", quantityAdded: 1 }` |
| 2 | Tiến độ `COLLECT_ITEM` tăng chính xác | **PASS** | `quest_wolf_hunter` tăng chính xác `0/3 → 1/3` sau khi nhặt `Wolf Fang ×1` từ Forest Wolf |
| 3 | Túi đầy không phát sự kiện sai | **PASS** | Lấp đầy `30/30` ô -> `tryPickupNearest()` trả `INVENTORY_FULL`, số sự kiện `ITEM_COLLECTED` giữ nguyên (`1`), tiến độ `quest_wolf_hunter` giữ nguyên `1/3` |
| 4 | Nhận vật phẩm Quest Reward không phát `ITEM_COLLECTED` | **PASS** | Nhận thưởng nhiệm vụ cho `item_wolf_fang ×2` -> `inventory.countItem("item_wolf_fang") === 2`, phát **`0` sự kiện `ITEM_COLLECTED`**, `quest_wolf_hunter` giữ nguyên `1/3` (không tăng sai thành `3/3`) |
| 5 | Nhận nhiều vật phẩm thưởng không phát sự kiện | **PASS** | Nhận thưởng 3 vật phẩm cùng lúc (`Wolf Fang ×2`, `Wolf Pelt ×1`, `Minor Health Potion ×2`) -> cả 3 vào túi đầy đủ, phát **`0` sự kiện `ITEM_COLLECTED`**, `quest_wolf_hunter` vẫn giữ nguyên `1/3` |
| 6 | Rollback khi thêm phần thưởng thất bại | **PASS** | Mô phỏng thất bại ở vật phẩm thứ 2 trong vòng lặp `grantRewardsAtomically()` -> trả `INVENTORY_FULL`, vật phẩm thứ 1 được rollback sạch (`count === 0`), `Gold === 0`, `EXP === 0` |
| 7 | `EXP`, `Gold` và vật phẩm được cộng chính xác | **PASS** | Hoàn thành đủ 4 quest Floor 1 -> `Level 3`, `EXP 200/300`, `Gold 220` (`20 + 40 + 60 + 100`), `Wolf Fang Necklace ×1` trong Inventory (và phát `0` sự kiện `ITEM_COLLECTED` ở Q4) |
| 8 | Không thể nhận thưởng hai lần | **PASS** | Gọi `claimReward()` lần 2 trên `quest_welcome_aethelgard` và `quest_new_beginning` đều trả `ALREADY_CLAIMED` |
| 9 | Cả 4 nhiệm vụ Floor 1 hoạt động bình thường | **PASS** | `verify_task012a_isolation.mjs` & `verify_task012_unit.mjs` xác nhận cả Q1, Q2, Q3, Q4 chạy trọn vòng đời `LOCKED → AVAILABLE → ACTIVE → COMPLETED → CLAIMED` |
| 10 | Inventory, Equipment, Combat, Loot và Progression không bị regression | **PASS** | Chạy toàn bộ 3 bộ hồi quy thực tế (`verify_task012_unit.mjs`, `verify_task011_unit.mjs`, `verify_task010_unit.mjs`) -> **100% PASS**, `0` mesh / `0` material rò rỉ |

---

## 7. Bằng chứng đầu ra kiểm thử thực tế

```json
{
  "status": "ALL_TASK012A_ISOLATION_TESTS_PASSED",
  "lootCollectEventsEmitted": 1,
  "singleRewardCollectEventsEmitted": 0,
  "multiRewardCollectEventsEmitted": 0,
  "q4RewardCollectEventsEmitted": 0,
  "rollbackVerified": true,
  "floor1Quests4of4Verified": true
}
{
  "status": "ALL_TASK012_UNIT_TESTS_PASSED",
  "finalLevel": 3,
  "finalExp": 200,
  "finalGold": 220,
  "rewardItemCount": 1
}
{
  "status": "ALL_TASK011_UNIT_TESTS_PASSED",
  "equippedFullSetStats": {
    "maxHp": 160,
    "attackDamage": 35,
    "defense": 5,
    "attackCooldown": 0.53,
    "critChancePct": 6.5
  },
  "wolfHitMitigatedFrom10To": 8,
  "meshesAfter20SwapCyclesLeak": 0,
  "remainingMeshesAfterDispose": 0,
  "remainingMaterialsAfterDispose": 0
}
{
  "status": "ALL_TASK010_UNIT_TESTS_PASSED",
  "seededMonteCarlo": {
    "trials": 10000,
    "wolfFangRate": 60.16,
    "wolfFangQty1": 2915,
    "wolfFangQty2": 3101,
    "wolfPeltRate": 25.56
  },
  "remainingMeshesAfterDispose": 0,
  "remainingMaterialsAfterDispose": 0
}
```

---

## 8. Các lỗi còn tồn tại

- Không phát hiện lỗi kỹ thuật hay regression mới sau khi sửa.
- Các giới hạn phạm vi đã nêu tại `docs/TASK_012_REPORT.md` (client-side prototype, chưa có DB persistence / multiplayer sync / 3D quest marker) giữ nguyên không thay đổi theo đúng phạm vi Task 012-A.

---

**Kết luận:** Đã khắc phục dứt điểm lỗi rò rỉ sự kiện `ITEM_COLLECTED` từ phần thưởng nhiệm vụ tại `QuestRewardManager.ts`. Đã dừng theo đúng điều kiện kết thúc (không triển khai Task 013) và chờ Game Director nghiệm thu.
