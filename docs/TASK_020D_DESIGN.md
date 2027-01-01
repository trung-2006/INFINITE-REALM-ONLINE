# TASK 020-D — GUIDED HUD & FLOOR 1 TUTORIAL ARCHITECTURE & DESIGN

- **Dự án:** INFINITE REALM ONLINE
- **Baseline:** `f96720d52606d2b8b1f6bbf4bca6a390e3e850b2` (Task 020-C-HF3 Accepted)
- **Ngày thiết kế:** 2027-01-01
- **Nguyên tắc tối thượng:** Guided HUD & Tutorial là lớp hướng dẫn (**presentation layer**) đọc dữ liệu thật từ Shared Catalog (020-B) & Authoritative Gameplay State Machine (020-C). Không tạo Quest System thứ hai, không tạo Gameplay State Machine thứ hai, không tạo HUD trùng lặp, mọi tiến trình gameplay vẫn do Server Authoritative quyết định.

---

## 1. Tóm tắt Kiểm toán Trước Khi Triển khai (Pre-Implementation Audit)

1. **Shared Catalog (`packages/shared/src/catalog/`):**
   - `floor1Npcs.ts`: Aeliana (`npc_aethelgard_guide_001` tại `x=3.4, z=-4.2`), Blacksmith (`13.4, -10.8`), Scholar (`-17.4, 3.4`).
   - `floor1Quests.ts`: 6 quest Floor 1 (`quest_welcome_aethelgard`, `quest_first_hunt`, `quest_wolf_hunter`, `quest_new_beginning`, `quest_aethelgard_field_survey`, `quest_ancient_ruins_trial`).
   - `worldRegistry.ts`: 4 zone Overworld + `AETHELGARD_ANCIENT_RUINS` và 7 cổng chuyển vùng (`portal_gate_to_dungeon` tại `x=0, z=118.5`).
   - `worldInteractables.ts`: 16 đối tượng tương tác Floor 1 (resource, exploration tablet/landmark, chest).
2. **Gameplay State Machine & Realtime Sync (020-C):**
   - `GameEngine.ts` đã nhận `onQuestProgressSync`, `onGameplayStateSync`, `onDungeonUnlockStatus`, `onDungeonEntryResult` và lưu `authoritativeGameplayState` + `authoritativeDungeonUnlock`, nhưng chưa forward hai trường này sang `useGameStore`. Task 020-D nối callback vào Zustand (chỉ cập nhật khi nhận sự kiện server, 0 vòng lặp 20 Hz, 0 polling).
3. **UI hiện có (`apps/web/src/components/`):**
   - `QuestTrackerHUD.tsx` đang nằm bên trái dưới HP/MP/EXP bar. Để tránh trùng lặp 2 panel theo dõi mục tiêu, `QuestTrackerHUD` sẽ được hợp nhất / mở rộng trực tiếp thành **Guided Objective & Tutorial Panel** (khi Tutorial hoàn thành hoặc bị skip, panel tự thu gọn về chế độ Quest Tracker tiêu chuẩn).
   - `GameHUD.tsx` đã có thanh phím tắt `hud-controls` khớp 100% `InputManager.ts` (`W/A/S/D`, `Shift`, `Space`, `E`, `LMB/F`, `1–4`, `C`, `B`, `V`, `J`, `G`, `Mouse`). Giữ nguyên toàn bộ keybinding, chỉ bổ sung nút thu gọn/mở rộng Control Reminder để thân thiện màn hình nhỏ.
4. **Persistence (`packages/database/prisma/schema.prisma`):**
   - Chưa có bảng lưu tiến trình Tutorial. Bổ sung 1 bảng độc lập gọn nhẹ `character_tutorial_progresses` (`@unique` theo `character_id`, FK cascade → `characters`), hoàn toàn tách biệt với `character_quests`, `characters.gold`, `character_progressions`, `inventories` và `dungeon_completions`.

---

## 2. Kiến trúc Tutorial Engine & 9 Phase Floor 1

### 2.1. Shared Step Registry (`packages/shared/src/tutorial/floor1Tutorial.ts`)

| Phase | Step ID | Loại thẩm quyền | Điều kiện hoàn thành (Authoritative) |
| --- | --- | --- | --- |
| 1 | `tut_f1_welcome_controls` | `CLIENT_UX` | Di chuyển bằng `WASD` (và hướng dẫn Camera/Shift/Space/E), không chặn điều khiển; hoặc tự qua nếu Q1 đã được nhận trên server. |
| 2 | `tut_f1_meet_aeliana` | `SERVER_QUEST` | Server xác nhận `quest_welcome_aethelgard` ở trạng thái `ACTIVE`, `COMPLETED` hoặc `CLAIMED`. |
| 3 | `tut_f1_combat_basics` | `SERVER_HYBRID` | Đánh quái / dùng skill `1–4` / tiến triển `quest_first_hunt` hoặc `quest_wolf_hunter` (`currentCount > 0` hoặc `totalKills > 0` hoặc `COMPLETED`/`CLAIMED`). |
| 4 | `tut_f1_inventory_equipment` | `CLIENT_UX` | Mở Inventory `[B]` và/hoặc Equipment `[V]` để kiểm tra Potion & chỉ số trang bị (0 vật phẩm giả). |
| 5 | `tut_f1_quest_progression` | `SERVER_QUEST` | Server xác nhận hoàn thành/nhận thưởng ít nhất 1 nhiệm vụ khởi đầu (`quest_welcome_aethelgard` `COMPLETED`/`CLAIMED` hoặc `quest_new_beginning` `ACTIVE`/`COMPLETED`/`CLAIMED`). |
| 6 | `tut_f1_explore_aethelgard` | `SERVER_HYBRID` (`optional`) | Khám phá vùng ngoài Sanctuary Plaza (`OUTSKIRTS`/`MYSTIC_FOREST`/`DUNGEON_GATE`) hoặc thu thập/khám phá (Q5 `quest_aethelgard_field_survey` hoặc discovery count > 0). **Không bắt buộc để mở Dungeon.** |
| 7 | `tut_f1_ancient_ruins_unlock` | `SERVER_DUNGEON` | Hiển thị trạng thái từ `DUNGEON_UNLOCK_STATUS` (Q1 `COMPLETED`/`CLAIMED` + Q6 `ACTIVE`/`COMPLETED`/`CLAIMED`, không yêu cầu Q2–Q5). Tự nâng lên khi server báo `unlocked = true`; hoàn thành khi bước vào `DUNGEON_ACTIVE` (hoặc `BOSS_DEFEATED`). |
| 8 | `tut_f1_dungeon_guide` | `SERVER_DUNGEON` | Hoạt động trong `dungeon_aethelgard_ancient_ruins` (`DUNGEON_ACTIVE`): hướng dẫn 3 waves, cổng phong ấn, và 3 phase của Boss `Ancient Ruin Guardian`. Chỉ hoàn thành khi server xác nhận `BOSS_DEFEATED` hoặc Q6 `COMPLETED`/`CLAIMED`. |
| 9 | `tut_f1_complete` | `SERVER_DUNGEON` | Chỉ kích hoạt khi server xác nhận Q6 `COMPLETED`/`CLAIMED` hoặc `BOSS_DEFEATED`. Thông báo hoàn tất hướng dẫn Tầng 1, giữ Quest Tracker HUD và mở tự do gameplay. |

### 2.2. Tutorial Persistence & Anti-Fake Security

- Bảng PostgreSQL: `character_tutorial_progresses` (migration `20270101170000_add_character_tutorial_progress`).
- Endpoints (`apps/api/src/routes/characters.routes.ts`):
  - `GET /api/characters/:id/tutorial` (`READ`) — kiểm tra JWT + quyền sở hữu nhân vật.
  - `PUT /api/characters/:id/tutorial` (`PLAYER_ACTION`) — strict Zod schema, kiểm tra mọi `stepId` thuộc `FLOOR_01_TUTORIAL_STEPS`, chặn `400 INVALID_TUTORIAL_STEP` với ID lạ, và **xác minh trực tiếp điều kiện PostgreSQL** cho các step `SERVER_QUEST`/`SERVER_DUNGEON` (chặn `403 TUTORIAL_CONDITION_NOT_MET` nếu client cố giả mạo). Skip/pause chỉ đổi cờ giao diện, tuyệt đối không đụng vào EXP, Gold, Item, Quest hay Dungeon Unlock.
- Hydrate tự động trong `GET /api/characters/:id` (`FullCharacterSnapshotDTO.tutorialProgress`) — 0 polling, 0 DB query trong tick 20 Hz.

### 2.3. Client Tutorial Engine & Guided HUD

- `apps/web/src/game/tutorial/`:
  - `TutorialTypes.ts`
  - `TutorialConfig.ts`
  - `TutorialStepRegistry.ts`
  - `TutorialConditionEvaluator.ts`
  - `TutorialProgressAdapter.ts`
  - `TutorialEventBridge.ts`
  - `TutorialManager.ts`
  - `NavigationWaypoint3D.ts` (marker 3D bám cao độ terrain, tự ẩn khi trong Dungeon hoặc sai vùng, dispose sạch 0 leak)
  - `index.ts`
- UI Components:
  - `apps/web/src/components/GuidedHUD.tsx` (hợp nhất Main Objective Panel + Navigation Guide + Contextual Guide + Dungeon Wave/Boss Guide + Completion Toast — thay thế trực tiếp slot của `QuestTrackerHUD` để không tồn tại 2 tracker trùng lặp).
  - Nâng cấp `apps/web/src/components/GameHUD.tsx` (Control Reminder thu gọn/mở rộng, hiển thị `GuidedHUD` đồng bộ với trạng thái Dungeon/Dialogue/StatusPanel).

---

## 3. Danh sách File Dự kiến Thay đổi / Tạo mới

1. **Shared (`packages/shared`):**
   - `packages/shared/src/tutorial/floor1Tutorial.ts` *(mới)*
   - `packages/shared/src/types.ts` *(thêm `CharacterTutorialProgressDTO` vào `FullCharacterSnapshotDTO`)*
   - `packages/shared/src/index.ts` *(export tutorial module)*
2. **Database (`packages/database`):**
   - `packages/database/prisma/schema.prisma` *(model `CharacterTutorialProgress`)*
   - `packages/database/prisma/migrations/20270101170000_add_character_tutorial_progress/migration.sql` *(mới)*
3. **API (`apps/api`):**
   - `apps/api/src/repositories/TutorialRepository.ts` *(mới)*
   - `apps/api/src/repositories/CharacterRepository.ts` *(include `tutorialProgress`)*
   - `apps/api/src/services/PlayerLoadService.ts` *(map `tutorialProgress` trong `FullCharacterSnapshotDTO`)*
   - `apps/api/src/services/TutorialService.ts` *(mới — xác minh ownership, catalog & anti-fake server condition)*
   - `apps/api/src/routes/characters.routes.ts` *(thêm `GET/PUT /api/characters/:id/tutorial`)*
4. **Web (`apps/web`):**
   - `apps/web/src/game/tutorial/*` *(8 module + barrel mới)*
   - `apps/web/src/services/playerApi.ts` *(thêm `getTutorialProgress`, `updateTutorialProgress`)*
   - `apps/web/src/stores/useGameStore.ts` *(thêm `authoritativeGameplayState`, `dungeonUnlockStatus`, `tutorial`, `controlsReminderCollapsed`)*
   - `apps/web/src/game/engine/GameEngine.ts` *(nối `onGameplayStateChange`, `onDungeonUnlockChange`, `NavigationWaypoint3D`, `TutorialManager` hooks)*
   - `apps/web/src/components/GameCanvas.tsx` *(nối callback `GameEngine` ↔ `useGameStore`)*
   - `apps/web/src/components/GuidedHUD.tsx` *(mới — hợp nhất Guided Objective + Navigation + Contextual Guide + Tutorial Controls)*
   - `apps/web/src/components/QuestTrackerHUD.tsx` *(giữ tương thích hoặc ủy quyền sang `GuidedHUD` để không trùng lặp)*
   - `apps/web/src/components/GameHUD.tsx` & `apps/web/src/styles.css` *(tích hợp Dark Fantasy Anime UI responsive)*
5. **Testing & Docs:**
   - `scripts/verify-task020d-tutorial.mjs` *(Unit + API Integration + Anti-Fake + Multi-Character Isolation)*
   - `scripts/verify-task020d-browser.mjs` *(Chrome GPU E2E 17 bước + 2-Client isolation + FPS/leak benchmark + screenshots)*
   - `docs/TASK_020D_REPORT.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/evidence/task020d/`
