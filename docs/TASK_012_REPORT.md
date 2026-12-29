# INFINITE REALM ONLINE — TASK 012 REPORT
## QUEST & MISSION SYSTEM

- **Ngày hoàn thành:** 2026-12-29
- **Đường dẫn dự án:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Môi trường kiểm thử:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · React `19.3.1` · TypeScript `7.1.2` · Vite `8.4.6` · Babylon.js `9.40.0` · Zustand `5.1.1` · Chrome GPU (`ANGLE Intel(R) UHD Graphics Direct3D11`, `1280×800`)
- **Trạng thái kiểm thử:** **34/34 PASS** · `npm run typecheck` (4/4 workspace PASS) · `npm run build` (4/4 workspace PASS) · **0** Console Error · **0** Unhandled Exception

---

## 1. Kiến trúc Quest & Mission System

Hệ thống nhiệm vụ được xây dựng theo kiến trúc **event-driven** tại `apps/web/src/game/quest/` — hoàn toàn không quét `GameEngine` mỗi frame, tách rõ định nghĩa dữ liệu, bus sự kiện khử trùng lặp, theo dõi mục tiêu, xác thực tiên quyết và giao dịch phần thưởng nguyên tử (atomic transaction).

```text
Nguồn sự kiện (không polling mỗi frame):
  • GameEngine.openDialogue(npc)        ──► NPC_INTERACT
  • CombatManager.onEnemyKilled(enemy)  ──► ENEMY_KILLED (khử trùng lặp theo enemyInstanceId:deathCycleId)
  • InventoryManager.onItemAdded(...)   ──► ITEM_COLLECTED (chỉ phát SAU khi addItem() thêm thành công > 0)
  • WorldManager chuyển Zone            ──► ZONE_ENTERED (edge-triggered khi đổi zone)
  • QuestManager hoàn thành Quest       ──► QUEST_COMPLETED (mở khóa & hoàn tất mục tiêu tiên quyết)
                                                │
                                                ▼
                                         QuestEventBus
                                                │
                                                ▼
                                          QuestManager
  ├── QuestDatabase.ts           (4 nhiệm vụ mẫu Floor 1 — unique IDs)
  ├── QuestValidator.ts          (kiểm tra tiên quyết, chống nhận trùng, pre-flight túi đồ khi nhận thưởng)
  ├── QuestObjectiveTracker.ts   (5 loại objective: TALK_TO_NPC, KILL_ENEMY, COLLECT_ITEM, REACH_ZONE, COMPLETE_QUEST)
  └── QuestRewardManager.ts      (Atomic reward qua ProgressionManager + InventoryManager + EquipmentManager)
                                                │
                                                ▼ (Immutable QuestHUDState snapshot)
useGameStore (Zustand) ──► QuestJournalPanel [J], QuestTrackerHUD, QuestNotification, DialogueBox (Aeliana)
```

### Lưu ý phím điều khiển (không xung đột)
- Theo yêu cầu Task 012, phím **`J`** được gán để **mở/đóng Nhật Ký Nhiệm Vụ (`QuestJournalPanel`)**.
- Đòn đánh thường giữ nguyên **Chuột trái (`LMB`)** là phím chính và chuyển phím phụ trên bàn phím từ `J` sang **`F`** (`LMB / F`) để không xung đột với `J`, `B`, `C`, `V`, `E`, `WASD`, `Shift`, `Space`, `1–4`.

---

## 2. Danh sách file tạo mới và chỉnh sửa

### File tạo mới (11 file)

| STT | Đường dẫn | Trách nhiệm |
| --- | --- | --- |
| 1 | `apps/web/src/game/quest/types/Quest.types.ts` | Định nghĩa 5 `QuestObjectiveType`, 5 `QuestStatus`, `QuestDefinition`, `QuestEvent`, `QuestHUDState`, `QuestActionResult` & seam `IQuestSyncAdapter` |
| 2 | `apps/web/src/game/quest/config/QuestConfig.ts` | Dữ liệu 4 nhiệm vụ Floor 1 do Aeliana giao (`quest_welcome_aethelgard`, `quest_first_hunt`, `quest_wolf_hunter`, `quest_new_beginning`) |
| 3 | `apps/web/src/game/quest/QuestDatabase.ts` | Sổ đăng ký read-only tra cứu nhiệm vụ theo ID hoặc theo `giverNpcId` |
| 4 | `apps/web/src/game/quest/QuestEventBus.ts` | Event bus pub/sub khử trùng lặp kill cycle (`enemyInstanceId:deathCycleId`) và lọc item `quantityAdded <= 0` |
| 5 | `apps/web/src/game/quest/QuestValidator.ts` | Xác thực điều kiện tiên quyết, chống nhận/nhận thưởng trùng và mô phỏng sức chứa Inventory cho toàn bộ vật phẩm thưởng |
| 6 | `apps/web/src/game/quest/QuestObjectiveTracker.ts` | Theo dõi tiến độ 5 loại mục tiêu chỉ cho quest `ACTIVE`, tôn trọng cờ `countExistingInventoryOnAccept = false` |
| 7 | `apps/web/src/game/quest/QuestRewardManager.ts` | Giao dịch phát thưởng nguyên tử (`EXP` + `Gold` + `Item`) có pre-flight check và rollback bảo vệ khi túi đầy |
| 8 | `apps/web/src/game/quest/QuestManager.ts` | Điều phối vòng đời `LOCKED → AVAILABLE → ACTIVE → COMPLETED → CLAIMED`, phát thông báo và snapshot |
| 9 | `apps/web/src/components/QuestJournalPanel.tsx` | Giao diện Nhật Ký Nhiệm Vụ (`KeyJ`): danh sách quest, trạng thái, mô tả, objectives, rewards, nút Claim & Track |
| 10 | `apps/web/src/components/QuestTrackerHUD.tsx` | Bảng theo dõi mục tiêu gọn góc trái dưới HP/MP/EXP (tự ẩn khi mở `CharacterStatus [C]` hoặc `Dialogue`) |
| 11 | `apps/web/src/components/QuestNotification.tsx` | Thông báo nhận / cập nhật / hoàn thành / nhận thưởng / lỗi túi đầy không che nút tương tác |

### File chỉnh sửa (9 file mã nguồn + 3 file tài liệu)

| STT | Đường dẫn | Nội dung chỉnh sửa |
| --- | --- | --- |
| 1 | `apps/web/src/game/enemy/EnemyEntity.ts` | Bổ sung `deathCycleCount` tăng đúng 1 lần mỗi khi `killed === true` để khử trùng lặp kill event |
| 2 | `apps/web/src/game/inventory/InventoryManager.ts` | Bổ sung callback `onItemAdded(itemId, added)` chỉ kích hoạt SAU khi `addItem()` thêm thành công `added > 0` (tắt cho starter kit & unequip) |
| 3 | `apps/web/src/game/equipment/EquipmentManager.ts` | Truyền `emitCollectEvent = false` khi hoàn trả trang bị tháo ra hoặc rollback để không tính nhầm thành thu thập mới |
| 4 | `apps/web/src/game/input/InputManager.ts` | Gán `KeyJ` cho `consumeQuestTogglePress()` và `KeyF` làm phím phụ đánh thường cùng `LMB` |
| 5 | `apps/web/src/game/engine/GameEngine.ts` | Khởi tạo `QuestManager`, nối 4 nguồn sự kiện vào `QuestEventBus`, khóa movement/combat/skill khi mở `QuestJournal [J]`, thêm `acceptQuest` / `claimQuestReward` / `trackQuest` và `dispose()` |
| 6 | `apps/web/src/stores/useGameStore.ts` & `GameCanvas.tsx` | Thêm `quest: QuestHUDState`, `questPanelOpen`, `selectedQuestId` và command queue `pendingQuestAccept` / `Claim` / `Track` |
| 7 | `apps/web/src/components/DialogueBox.tsx` | Tích hợp khối **Nhiệm vụ từ NPC** ngay trong hội thoại của Aeliana (Accept / In Progress / Claim / All Claimed) mà vẫn giữ nguyên toàn bộ cây hội thoại cũ |
| 8 | `apps/web/src/components/GameHUD.tsx` & `index.css` | Gắn `<QuestJournalPanel />`, `<QuestTrackerHUD />`, `<QuestNotification />`, nút `Quest [J]` trên toolbar và phím `J Nhiệm vụ` + `LMB / F Đánh` |
| 9 | `docs/TASK_012_REPORT.md`, `DEVELOPMENT_STATUS.md`, `README.md` | Báo cáo Task 012, đồng bộ Task 011 -> `Completed / Accepted`, cập nhật gallery 76 PNG |

---

## 3. Dữ liệu 4 Nhiệm vụ, Hệ thống Sự kiện, NPC & Giao dịch Phần thưởng

### A. 4 Nhiệm vụ mẫu Floor 1 (`QuestConfig.ts`)

| # | ID | Tên | NPC | Điều kiện | Mục tiêu | Phần thưởng |
| :-: | --- | --- | :---: | --- | --- | --- |
| 1 | `quest_welcome_aethelgard` | **Welcome to Aethelgard** | Aeliana | Mở sẵn (`AVAILABLE`) | `TALK_TO_NPC`: nói chuyện cùng Aeliana (`1/1`) | `50 EXP`, `20 Gold` |
| 2 | `quest_first_hunt` | **First Hunt** | Aeliana | Mở sẵn (`AVAILABLE`) | `KILL_ENEMY`: tiêu diệt `3` Forest Wolf (`0/3`) | `100 EXP`, `40 Gold` |
| 3 | `quest_wolf_hunter` | **Wolf Hunter** | Aeliana | Mở sẵn (`AVAILABLE`) | `COLLECT_ITEM`: thu thập `3` Wolf Fang sau khi nhận (`0/3`) | `150 EXP`, `60 Gold` |
| 4 | `quest_new_beginning` | **A New Beginning** | Aeliana | Tiên quyết: Q1, Q2, Q3 (`LOCKED → AVAILABLE`) | `COMPLETE_QUEST` (Q1, Q2, Q3) + `TALK_TO_NPC` Aeliana | `200 EXP`, `100 Gold`, **Wolf Fang Necklace ×1** |

### B. Tích hợp NPC (`DialogueBox.tsx`)
- Khi nói chuyện với **Aeliana (`npc_aethelgard_guide_001`)**:
  - Chưa nhận quest (`AVAILABLE`): hiện nút **`Nhận nhiệm vụ`**.
  - Đang thực hiện (`ACTIVE`): hiện tiến độ trực tiếp (`0/3 IN PROGRESS`).
  - Đã hoàn thành (`COMPLETED`): hiện thẻ xanh lá nổi bật kèm nút **`Nhận thưởng`**.
  - Đã nhận hết (`CLAIMED`): hiện thông báo hoàn tất toàn bộ thử thách của Aeliana.
- Toàn bộ node hội thoại cũ của Aeliana, Blacksmith và Scholar giữ nguyên hoạt động bình thường; bất kỳ NPC nào gán `giverNpcId` trong `QuestConfig` đều tự động hỗ trợ giao/trả nhiệm vụ.

### C. Giao dịch Phần thưởng Nguyên tử (`QuestRewardManager.ts`)
1. Kiểm tra trạng thái `COMPLETED`, chưa `CLAIMED`, nhân vật còn sống.
2. **Pre-flight simulation (`canInventoryFitAllRewards`):** Mô phỏng toàn bộ vật phẩm thưởng vào bản sao 30 ô trước khi thay đổi bất kỳ dữ liệu nào.
3. Nếu túi đầy -> từ chối (`INVENTORY_FULL`), **không cộng EXP, không cộng Gold, không mất vật phẩm**, giữ nguyên trạng thái `COMPLETED` để người chơi dọn túi rồi nhận lại.
4. Nếu đủ chỗ -> thêm item (có rollback bảo vệ) → cộng Gold → cộng EXP (tự kích hoạt hiệu ứng Level Up nếu lên cấp) → chuyển sang `CLAIMED` (vĩnh viễn chặn nhận thưởng lần 2).

---

## 4. Kết quả Build & Typecheck (4/4 Workspace)

| Lệnh | Phạm vi | Kết quả | Chi tiết thực tế |
| --- | --- | :---: | --- |
| `npm run typecheck` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`, 0 lỗi TypeScript |
| `npm run build` | `shared`, `api`, `realtime`, `web` | **PASS** | Exit code `0`; Vite `8.4.6` build `@infinite-realm/web` trong `1.49s` (`3315` modules) |

---

## 5. Kết quả Kiểm thử Bắt buộc (34/34 PASS)

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| :-: | --- | :---: | --- |
| 1 | Build 4/4 workspace | **PASS** | `npm run build` exit code `0` (`3315` modules, `1.49s`) |
| 2 | Typecheck 4/4 workspace | **PASS** | `npm run typecheck` exit code `0` trên cả 4 workspace |
| 3 | QuestDatabase load đúng | **PASS** | Unit xác nhận nạp đủ `4` quest với ID duy nhất |
| 4 | Quest khởi tạo đúng trạng thái | **PASS** | Unit & E2E: Q1/Q2/Q3 = `AVAILABLE`, Q4 = `LOCKED` (`01_quest_journal_initial.png`) |
| 5 | Nhận quest từ Aeliana | **PASS** | E2E nhấn `E` gặp Aeliana -> bấm `Nhận nhiệm vụ` nhận thành công Q1, Q2, Q3 (`02`) |
| 6 | Không nhận quest trùng | **PASS** | Unit gọi `acceptQuest("quest_welcome_aethelgard")` lần 2 trả `ALREADY_ACTIVE` |
| 7 | `TALK_TO_NPC` objective | **PASS** | Unit (bỏ qua Blacksmith, hoàn tất khi gặp Aeliana) & E2E hoàn tất Q1 khi nói chuyện Aeliana (`03`) |
| 8 | `KILL_ENEMY` objective | **PASS** | Unit (3/3 Forest Wolf -> `COMPLETED`) & E2E diệt Forest Wolf tại Outskirts cập nhật `1/3` (`04`) |
| 9 | `COLLECT_ITEM` objective | **PASS** | Unit xác nhận 5 Wolf Fang có sẵn trước khi nhận KHÔNG tự tính; thu thập mới 1 + 2 = `3/3 COMPLETED` |
| 10 | `COMPLETE_QUEST` prerequisite | **PASS** | Unit: Q4 từ chối khi `LOCKED`, tự mở khóa `AVAILABLE` khi Q1+Q2+Q3 hoàn thành, 3 mục tiêu `COMPLETE_QUEST` tự đồng bộ `1/1` |
| 11 | Kill event không trùng | **PASS** | Unit phát 2 lần `ENEMY_KILLED` cùng `enemyInstanceId:deathCycleId = 1` -> lần 2 bị chặn (`false`), chỉ tính `1/3` |
| 12 | Item event chỉ phát khi thêm thành công | **PASS** | Unit lấp đầy 30 ô -> `addItem("item_wolf_fang", 2)` trả `added: 0` -> tiến độ Wolf Hunter giữ nguyên `0/3` |
| 13 | Tiến độ cập nhật đúng | **PASS** | Unit & E2E xác nhận tiến độ tăng đúng từng bước và kẹp tại `requiredCount` (`04`, `05`) |
| 14 | Quest `COMPLETED` đúng điều kiện | **PASS** | Unit & E2E xác nhận chỉ chuyển `COMPLETED` khi toàn bộ objectives đạt `requiredCount` (`03`) |
| 15 | Claim EXP | **PASS** | Unit (tổng `500 EXP` lên Level 3, `200/300`); E2E nhận Q1 cập nhật HUD EXP `0/100 -> 50/100` |
| 16 | Claim Gold | **PASS** | Unit (`20 + 40 + 60 + 100 = 220 Gold`); E2E mở túi `[B]` xác nhận `20 Gold` sau khi nhận thưởng Q1 |
| 17 | Claim Item | **PASS** | Unit nhận Q4 cộng đúng `1× Wolf Fang Necklace` (`equip_wolf_fang_necklace`) vào Inventory |
| 18 | Không nhận thưởng hai lần | **PASS** | Unit gọi `claimReward()` lần 2 trên Q1 & Q4 đều trả `ALREADY_CLAIMED`, EXP/Gold/Item giữ nguyên |
| 19 | Inventory đầy xử lý an toàn | **PASS** | Unit lấp 30/30 ô -> Claim Q4 trả `INVENTORY_FULL`, giữ `COMPLETED`, 0 EXP & 0 Gold bị cộng sớm; dọn 1 ô rồi Claim lại thành công 100% |
| 20 | Quest Journal mở bằng `J` | **PASS** | E2E nhấn `KeyJ` mở `quest-journal-panel` hiển thị đủ 4 nhiệm vụ (`01`) |
| 21 | Quest Journal đóng bằng `J` | **PASS** | E2E nhấn `KeyJ` lần 2 đóng `quest-journal-panel` sạch sẽ |
| 22 | Input lock | **PASS** | E2E giữ `W` & nhấn `1` khi mở Quest Journal -> vị trí giữ nguyên `(0.00, 0.00, -7.00)`, MP giữ `100/100` |
| 23 | Input restore | **PASS** | E2E đóng bằng `J` rồi nhấn `W` -> di chuyển bình thường, không kẹt phím |
| 24 | Quest Tracker HUD | **PASS** | E2E hiển thị bảng `◆ ĐANG THEO DÕI` góc trái cập nhật `1/3` (`04`, `05`) và tự ẩn khi mở `Status [C]` (`06`) |
| 25 | Quest Notification | **PASS** | E2E hiển thị banner `"HOÀN THÀNH NHIỆM VỤ!"` (`03`) và `"FIRST HUNT — Tiến độ cập nhật (1/3)"` (`04`) |
| 26 | NPC Dialogue vẫn hoạt động | **PASS** | E2E mở/chọn hội thoại Aeliana & đóng bằng `Escape` bình thường (`02`, `03`) |
| 27 | Inventory vẫn hoạt động | **PASS** | E2E mở bằng `B`, kiểm tra `20 Gold` & 30 ô bình thường |
| 28 | Equipment vẫn hoạt động | **PASS** | E2E mở/đóng bảng Trang Bị bằng `V` bình thường |
| 29 | Progression vẫn hoạt động | **PASS** | EXP thưởng nhiệm vụ (`+50`) & diệt quái (`+25` -> `75/100`) và Character Status (`C`) hoạt động đồng bộ (`06`) |
| 30 | Skill System vẫn hoạt động | **PASS** | `Crescent Slash` (`1`) gây sát thương & cooldown bình thường khi săn Forest Wolf (`05`, `06`) |
| 31 | Enemy AI và Combat vẫn hoạt động | **PASS** | Forest Wolf aggro, tấn công (`100 -> 80 HP`), chết (`DEAD`), rơi `Wolf Fang ×2` / `Wolf Pelt ×1` bình thường (`04`, `05`) |
| 32 | Cả 4 zone vẫn hoạt động | **PASS** | E2E hồi quy chuyển đủ `STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE` |
| 33 | Không console error | **PASS** | `0` console error trong toàn bộ phiên E2E |
| 34 | Không unhandled exception | **PASS** | `0` page error / unhandled rejection trong toàn bộ phiên E2E |

---

## 6. Hiệu năng, Mesh Count & Console Errors

| Chỉ số | Trước Task 012 (Task 011) | Sau Task 012 (Đo thực tế Chrome GPU) | Nhận xét |
| --- | --- | --- | --- |
| **FPS trung bình** | `133.6 FPS` | **`125.4 FPS`** (min `110 FPS`, max `138 FPS`) | Ổn định ở mức cao nhờ kiến trúc event-driven không polling mỗi frame |
| **Số mesh trong scene (steady-state)** | `552` (`108` colliders) | **`552`** (`108` colliders) | **0 mesh phát sinh / rò rỉ** |
| **Console Errors / Exceptions** | `0` / `0` | **`0` / `0`** | Hoàn toàn sạch lỗi |

---

## 7. Ảnh chụp Bằng chứng (`docs/evidence/task012/`)

### 1. Mở Nhật Ký Nhiệm Vụ bằng phím `J` — 4 Quest khởi tạo (`3 Có thể nhận`, `1 Chưa mở khóa`) & khóa input
![Quest Journal Initial](evidence/task012/01_quest_journal_initial.png)

### 2. Hội thoại Aeliana tích hợp nhận nhiệm vụ (`Welcome to Aethelgard`, `First Hunt`, `Wolf Hunter`)
![Aeliana Quest Dialogue](evidence/task012/02_aeliana_quest_dialogue.png)

### 3. Hoàn thành `Welcome to Aethelgard` — Banner thông báo & nút `Nhận thưởng` ngay trên Aeliana
![Aeliana Quest 1 Claimable](evidence/task012/03_aeliana_quest1_claimable.png)

### 4. Săn Forest Wolf tại Emerald Outskirts — Quest Tracker HUD (`1/3`) + Thông báo tiến độ + Loot rơi 3D
![Quest Tracker Live Progress](evidence/task012/04_quest_tracker_live_progress.png)

### 5. Nhật Ký Nhiệm Vụ (`J`) cập nhật trực tiếp (`1/4 Xong`, `First Hunt 1/3 ★`)
![Quest Journal Active Progress](evidence/task012/05_quest_journal_active_progress.png)

### 6. Bố cục tổng hợp — Character Status (`C`) + Quest Journal (`J`) + Debug + Hotbar (Tracker tự ẩn, không chồng lấn)
![Quest Journal and Status](evidence/task012/06_quest_journal_and_status.png)

---

## 8. Các giới hạn còn tồn tại (Báo cáo trung thực)

1. **Client-side Prototype (In-Session):** Tiến độ nhiệm vụ và trạng thái `CLAIMED` chỉ lưu trong bộ nhớ phiên hiện tại; chưa có lưu bền vững PostgreSQL/Prisma và chưa đồng bộ multiplayer qua Colyseus.
2. **Chưa có biểu tượng nổi `!` / `?` 3D trên đầu NPC:** Trạng thái nhiệm vụ của Aeliana hiện hiển thị trong hộp thoại, Nhật Ký `[J]` và Quest Tracker HUD — chưa dựng icon 3D quest marker trên đầu NPC.
3. **Thay đổi phím phụ đánh thường:** Phím `J` được chuyển sang mở/đóng Quest Journal theo đặc tả Task 012; đánh thường vẫn dùng **Chuột trái (`LMB`)** và phím phụ bàn phím đổi sang **`F`**.
4. **Hạng mục ngoài phạm vi Task 012 (chưa triển khai):** Daily/Weekly/Repeatable Quest, Guild Quest, Party Quest, PvP Quest, Quest Editor, Dynamic Procedural Quest, Database Persistence, Multiplayer Quest Sync.

---

**Kết luận:** Task 012 — Quest & Mission System đã hoàn thành đầy đủ yêu cầu kỹ thuật và đạt **34/34 PASS**. Đã dừng theo đúng điều kiện kết thúc (chưa triển khai Task 013) và sẵn sàng chờ Game Director kiểm tra, nghiệm thu.
