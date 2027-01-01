# TASK 020-A — FLOOR 1 VERTICAL SLICE IMPLEMENTATION ROADMAP

- **Dự án:** INFINITE REALM ONLINE
- **Baseline:** Task 020-A (`docs/TASK_020A_*`)
- **Mục tiêu:** Chia lộ trình triển khai giai đoạn 020 thành các task nhỏ, tách biệt rõ trách nhiệm, có tiêu chí nghiệm thu định lượng và **tuyệt đối không tự triển khai khi chưa được Game Director phê duyệt từng task**.

---

## 1. Tổng quan lộ trình giai đoạn 020

```mermaid
flowchart LR
    T20A["Task 020-A (Hiện tại)<br>Architecture, Flow, Contracts,<br>Gap Analysis & Roadmap"] --> T20B["Task 020-B<br>Shared Catalog Unification &<br>Quest-to-Gameplay Wiring"]
    T20B --> T20C["Task 020-C<br>Vertical Slice State Machine,<br>Dungeon Gate & Gear Upgrade Flow"]
    T20C --> T20D["Task 020-D<br>Guided HUD, NPC Context Flow<br>& UX Integration Polish"]
    T20D --> T20E["Task 020-E<br>Full 18-Step Vertical Slice E2E,<br>Multiplayer & Performance Sign-Off"]
```

---

## 2. Chi tiết từng Task tiếp theo

### Task 020-B — Shared Catalog Unification & Quest-to-Gameplay Wiring
- **Giải quyết Gaps:** `G1`, `G2`, `G3`, `G4`.
- **Phạm vi cốt lõi:**
  1. Tạo `packages/shared/src/catalog/` hợp nhất **Single Source of Truth** cho:
     - `floor1Npcs.ts` (sửa triệt để lệch ID & tọa độ `npc_blacksmith` / `npc_scholar` / `npc_aethelgard_guide_001` giữa Client, API và Realtime).
     - `floor1Quests.ts` (giữ nguyên 4 quest Task 012 + bổ sung `quest_aethelgard_field_survey` và `quest_ancient_ruins_trial`, hỗ trợ đủ 8 loại objective: `TALK_TO_NPC`, `KILL_ENEMY`, `COLLECT_ITEM`, `COMPLETE_QUEST`, `GATHER_RESOURCE`, `DISCOVER_LOCATION`, `CLEAR_DUNGEON`, `DEFEAT_BOSS`).
     - `floor1Items.ts` & `floor1LootTables.ts` (hợp nhất Item/Equipment/Loot Table, thêm 1–2 trang bị nâng cấp Tier 1 cho Bước 14).
  2. Nối **Quest-to-Gameplay Integration Hook** trong `AuthoritativeGameplaySink`:
     - `persistWorldInteractionReward()` → gọi `applyQuestEventInTx()` cho `GATHER_RESOURCE`, `DISCOVER_LOCATION`, `COLLECT_ITEM` (trong cùng `$transaction`).
     - `persistDungeonComplete()` → gọi `applyQuestEventInTx()` cho `CLEAR_DUNGEON`.
     - `persistEnemyKill()` với `isBoss === true` → gọi `applyQuestEventInTx()` cho `DEFEAT_BOSS`.
  3. Bổ sung `QUEST_PROGRESS_SYNC` (Server → Client) và `CHARACTER_STATE_SYNC_REQUEST` (Client → Server) trong `WorldRoom`.
  4. Kiểm tra chặt `INVENTORY_FULL` khi claim Quest/Dungeon reward trên `apps/api` bằng helper dùng chung (không silent discard).
- **Cổng nghiệm thu (Exit Criteria):**
  - 100% unit test cho 8 loại quest objective + NPC coord parity + realtime sync PASS.
  - Regression Task 006, 010–013, 014-A, 015-A, 019-I-HF đạt 100% PASS.
  - 5/5 workspace typecheck/build PASS; Graphify 0 circular imports.

---

### Task 020-C — Vertical Slice State Machine, Dungeon Unlock Gate & Gear Upgrade Flow
- **Giải quyết Gaps:** `G5`, `G6` (server logic), `G7`.
- **Phạm vi cốt lõi:**
  1. Triển khai hàm thuần túy `deriveVerticalSliceState()` tại `packages/shared` cho đủ **10 trạng thái** (`INITIALIZING` → `BOSS_DEFEATED`) kèm `dungeonUnlocked` & `dungeonUnlockMissingReasons`.
  2. Tích hợp `verticalSliceState` vào `GET /api/characters/:id` (API) và `VERTICAL_SLICE_STATE_SYNC` (`WorldRoom`).
  3. Bật cổng kiểm tra `DUNGEON_UNLOCKED` phía server trong `GameSimulation.handleDungeonEnter()` (trả `SERVER_REJECT: DUNGEON_LOCKED` nếu nhân vật chưa mở khóa; bảo toàn cơ chế test fixture cho regression Task 013/015).
  4. Hoàn thiện luồng Bước 14 (Trang bị nâng cấp Tier 1 nhận từ quest/Blacksmith turn-in → `POST /equipment/equip` → `EQUIPMENT_SYNC_REQUEST` → cập nhật chỉ số chiến đấu server & 3D visual socket).
- **Cổng nghiệm thu (Exit Criteria):**
  - Unit & integration tests xác minh đủ 10 chuyển trạng thái từ PostgreSQL, chặn bypass vào Dungeon từ client, reload/reconnect khôi phục đúng trạng thái 100%.
  - 0 khả năng client tự ghi đè Vertical Slice state.

---

### Task 020-D — Guided HUD, Contextual NPC Dialogue & Client UX Integration
- **Giải quyết Gaps:** `G6` (client UX), `G8` (guardrails).
- **Phạm vi cốt lõi:**
  1. Xây dựng `VerticalSliceDirectorHUD` gọn nhẹ (hiển thị mục tiêu hiện hành dựa 100% trên `VerticalSliceStateDTO` từ server, chỉ dẫn khoảng cách/hướng tới NPC, vùng Outskirts/Forest/Ruins, hoặc Dungeon Gate).
  2. Đồng bộ hội thoại ngữ cảnh cho **Aeliana**, **Blacksmith**, **Scholar** theo trạng thái Quest & Vertical Slice thực tế.
  3. Gắn phản hồi tức thời từ `QUEST_PROGRESS_SYNC` vào `QuestTrackerHUD` & `QuestNotification` (không cần reload trang hay chờ poll chậm).
  4. Bảo toàn 2-light budget, 0 dynamic mesh mỗi frame, 0 leak khi chuyển Floor 1 ↔ Dungeon.
- **Cổng nghiệm thu (Exit Criteria):**
  - Kiểm thử trình duyệt thật xác nhận người chơi mới có thể tự đi theo chỉ dẫn từ Bước 1 đến Bước 18 mà không cần lệnh debug.
  - FPS Intel UHD giữ `>= 55 FPS` trung bình; 20-cycle Floor 1 ↔ Dungeon post-GC 0 leak.

---

### Task 020-E — Full 18-Step Vertical Slice E2E, Multiplayer & Performance Certification
- **Mục tiêu:** Chứng nhận Floor 1 Vertical Slice hoàn chỉnh có thể chơi được từ đầu tới cuối.
- **Phạm vi kiểm thử bắt buộc:**
  1. **Single-player 18-step E2E thật trên trình duyệt (WASD + Click + E + Keys 1–4/B/V/J):** Tạo nhân vật mới → Login → Spawn Plaza → Gặp Aeliana → Nhận Quest → Ra Outskirts → Giết 3 Forest Wolf + nhặt loot → Gather tài nguyên → Khám phá điểm bí ẩn → Về thành trả Quest → Trang bị nâng cấp → Mở khóa Dungeon → Vào Dungeon → Diệt 3 wave + Boss `Ancient Ruin Guardian` → Nhận thưởng Boss (`BOSS_DEFEATED`).
  2. **Reconnect & Anti-Exploit Verification:** F5/reconnect tại nhiều mốc (sau nhận quest, sau mở rương, sau hạ Boss), xác minh 0 mất tiến độ và 0 nhân bản thưởng.
  3. **2-Client Multiplayer E2E:** 2 tài khoản cùng chơi Floor 1 (cạnh tranh node tài nguyên, cùng đi Party Dungeon đánh Boss, xác minh tiến độ & thưởng độc lập trong PostgreSQL).
  4. **Full Regression & Performance Benchmark:** Chạy toàn bộ bộ test Task 004–019 + benchmark Intel UHD / RTX ghi đúng GPU renderer thực tế + 20-cycle memory lifecycle.
- **Cổng nghiệm thu (Exit Criteria):**
  - 18/18 bước PASS trên trình duyệt + DB audit 100% khớp.
  - 0 console error, 0 page error, 0 resource leak, 5/5 build/typecheck PASS.

---

## 3. Nguyên tắc quản trị phạm vi (Scope Guardrails)

- Không gộp 020-B/C/D/E thành một PR khổng lồ: mỗi task có audit ngắn, test riêng, báo cáo riêng và chờ Game Director nghiệm thu.
- Không sửa database schema lớn nếu không chứng minh được là bắt buộc (các bảng `character_quests`, `character_quest_objectives`, `player_world_discoveries`, `dungeon_runs`, `character_dungeon_progress`, `character_equipment` hiện đã đủ để triển khai toàn bộ 020-B/C/D/E mà **không cần migration phá vỡ**).
- Không mở rộng sang Floor 2–100 hoặc hệ thống kinh tế/chế tạo nâng cao trong giai đoạn 020.
