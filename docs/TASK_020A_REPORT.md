# TASK 020-A REPORT — FLOOR 1 GAMEPLAY INTEGRATION ARCHITECTURE

- **Dự án:** INFINITE REALM ONLINE
- **Task:** Task 020-A — Floor 1 Gameplay Integration Architecture
- **Trạng thái:** **Chờ Game Director nghiệm thu** *(không tự đánh dấu Accepted)*
- **Baseline commit:** `61833039973c621977ad15f8d24effe7395face9`
- **Thay đổi runtime code:** **0 dòng** (đúng phạm vi: chỉ kiểm toán kiến trúc, thiết kế tích hợp & lập lộ trình triển khai, không chạm runtime trước khi Game Director duyệt)

---

## 1. Tóm tắt bộ tài liệu bàn giao (Deliverables)

| # | Tài liệu | Nội dung chính |
| --- | --- | --- |
| 1 | `docs/TASK_020A_INTEGRATION_ARCHITECTURE.md` | Sơ đồ kiến trúc tích hợp 5 lớp, ranh giới sở hữu Client/API/Realtime/PG, lớp tích hợp Quest-to-Gameplay (không viết lại Task 012), máy trạng thái Vertical Slice 10 trạng thái server-derived, ngân sách hiệu năng & rủi ro mở rộng multiplayer. |
| 2 | `docs/TASK_020A_GAMEPLAY_FLOW.md` | Luồng chơi đầy đủ 18 bước Floor 1 Vertical Slice (Character Creation → Boss Reward) với trigger event, module sở hữu, nơi lưu trữ, quyền Client/Server, điều kiện chuyển bước và quy tắc reconnect/party. |
| 3 | `docs/TASK_020A_EVENT_CONTRACTS.md` | Hợp đồng Shared DTO (`VerticalSliceStateDTO`, Unified Catalogs), REST API (`READ`/`PLAYER_ACTION`/`SERVER_EVENT`), Colyseus Realtime Messages/Events (`QUEST_PROGRESS_SYNC`, `VERTICAL_SLICE_STATE_SYNC`, `CHARACTER_STATE_SYNC_REQUEST`), nội bộ `GameplayEvent`, mã lỗi, retry/idempotency và quy tắc đồng bộ 2+ clients. |
| 4 | `docs/TASK_020A_GAP_ANALYSIS.md` | Kiểm toán trung thực toàn bộ 22 hệ thống từ mã nguồn thực tế, phân loại 4 mức độ trưởng thành và bóc tách 8 lỗ hổng tích hợp cụ thể (`G1`–`G8`). |
| 5 | `docs/TASK_020A_IMPLEMENTATION_ROADMAP.md` | Lộ trình triển khai chia 4 pha rõ ràng (`020-B` → `020-E`) có tiêu chí nghiệm thu định lượng, không cần sửa DB schema phá vỡ, bảo toàn 100% tương thích ngược. |
| 6 | `docs/TASK_020A_REPORT.md` | Báo cáo tổng hợp, kết quả kiểm định Graphify và build/typecheck toàn workspace. |

---

## 2. Phát hiện kiểm toán quan trọng nhất (Từ mã nguồn thực tế)

1. **Lỗi lệch NPC ID & tọa độ giữa Client và Server (`G1`):**
   - `apps/web/src/game/npc/config/NPCConfig.ts` dùng `npc_blacksmith` `(13.4, -10.8)`, `npc_scholar` `(-17.4, 3.4)`, Aeliana `(3.4, -4.2)`.
   - `apps/realtime/src/config/WorldSimulationConfig.ts` và `apps/api/src/config/gameCatalog.ts` lại dùng `npc_blacksmith_001` `(13.5, -6.5)`, `npc_scholar_001` `(-13.5, 3.5)`, Aeliana `(0, -2.2)`.
   - **Tác động:** Tương tác online với Blacksmith & Scholar bị lệch ID/tọa độ, cần hợp nhất vào `packages/shared` ngay tại Task 020-B.
2. **Nhân bản 3 lần dữ liệu Catalog (`G2`):** Quests, Items/Equipment và Loot Tables đang bị chép lặp ở `apps/web`, `apps/api`, `apps/realtime`. Cần gom về `packages/shared/src/catalog/` theo mô hình chuẩn của `worldInteractables.ts` (Task 019-I).
3. **Đứt dây nối World Interaction & Dungeon/Boss → Quest (`G3`):** `AuthoritativeGameplaySink.persistWorldInteractionReward()`, `persistDungeonComplete()` và `persistEnemyKill(isBoss=true)` chưa kích hoạt `applyQuestEventInTx()` cho `GATHER_RESOURCE`, `DISCOVER_LOCATION`, `CLEAR_DUNGEON`, `DEFEAT_BOSS`.
4. **Thiếu đẩy tiến độ Quest Realtime (`G4`):** Sau khi TX ghi tiến độ quest thành công, `WorldRoom` chưa đẩy `QUEST_PROGRESS_SYNC` nên client phải chờ debounced HTTP refresh.
5. **Thiếu cổng xác thực `DUNGEON_UNLOCKED` phía Server (`G5`):** `GameSimulation.handleDungeonEnter()` hiện chưa kiểm tra điều kiện mở khóa Dungeon từ PostgreSQL.
6. **Chưa có Vertical Slice State Machine & Guided HUD (`G6`) và cần chốt luồng Bước 14 (`G7`):** Đã thiết kế `deriveVerticalSliceState()` thuần túy từ dữ liệu server (10 trạng thái, 0 quyền client, không lệch khi reconnect) và lộ trình trang bị nâng cấp Tier 1 sạch sẽ không làm phình scope sang hệ thống Enhancement `+1..+15`.

---

## 3. Kiểm định Graphify (Dependencies, Event Flow & Boundaries)

Chạy cập nhật gia tăng và kiểm tra đồ thị phụ thuộc sau khi hoàn thiện tài liệu:

- **Lệnh kiểm tra:** `graphify update . --no-cluster` + phân tích directed `imports` graph trên `graphify-out/graph.json`.
- **Kết quả:**
  - Tổng số node: **`5,300`**
  - Tổng số edge: **`14,071`** (`13,882` cạnh có hướng duy nhất)
  - Vòng lặp import (`IMPORT_CYCLES`): **`0`**
  - Vi phạm ranh giới Client/Server (`BOUNDARY_VIOLATIONS` — `apps/web` import `apps/api`/`apps/realtime`/`packages/database` hoặc `packages/shared` import ngược lên `apps/*`): **`0`**
- **Chiều phụ thuộc xác minh hợp lệ:**
  - `packages/shared` ← `packages/database`, `apps/api`, `apps/realtime`, `apps/web`
  - `packages/database` ← `apps/api`, `apps/realtime` *(tuyệt đối không nối sang `apps/web`)*
  - `apps/web` chỉ giao tiếp qua REST (`BackendApiClient`) và Colyseus WS (`RealtimeClient`).

---

## 4. Kiểm định Build & Typecheck (5/5 Workspaces)

Chạy trên `C:\Projects\INFINITE-REALM-ONLINE` (không thay đổi runtime code):

| Lệnh | Kết quả | Chi tiết |
| --- | --- | --- |
| `npm run typecheck` | **PASS (5/5)** | `@infinite-realm/shared`, `@infinite-realm/database` (Prisma Client `6.19.3`), `@infinite-realm/api`, `@infinite-realm/realtime`, `@infinite-realm/web` (`tsc --noEmit` 0 lỗi) |
| `npm run build` | **PASS (5/5)** | Build thành công cả 5 workspace; `apps/web` Vite `8.4.6` build `3,607` modules trong `1.63s`, 0 lỗi |

---

## 5. Giới hạn & Ràng buộc giữ nguyên

- **Không triển khai code gameplay Task 020-B/C/D/E** trong Task 020-A.
- **Không mở rộng Floor 2–100** và không sửa đổi schema database hiện tại.
- **Không thay đổi hay phá vỡ bất kỳ endpoint REST / Colyseus message hiện có nào.**
- Sẵn sàng chuyển sang **Task 020-B** ngay sau khi Game Director nghiệm thu bộ tài liệu Task 020-A.
