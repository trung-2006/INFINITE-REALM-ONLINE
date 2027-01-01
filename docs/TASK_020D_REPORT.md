# TASK 020-D — GUIDED HUD & FLOOR 1 TUTORIAL SYSTEM REPORT

- **Dự án:** INFINITE REALM ONLINE
- **Baseline đã nghiệm thu:** `f96720d52606d2b8b1f6bbf4bca6a390e3e850b2` (Task 020-C-HF3 Accepted)
- **Ngày hoàn thành:** 2027-01-01
- **Trạng thái:** **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted)

---

## 1. Kiến trúc Guided HUD

Triển khai giao diện hướng dẫn thống nhất theo phong cách **Anime Fantasy MMORPG — Dark Fantasy UI** mà **không tạo panel trùng lặp** với Quest Tracker hiện có:

- **Main Objective Panel thống nhất (`apps/web/src/components/GuidedHUD.tsx`, `QuestTrackerHUD.tsx` ủy quyền trực tiếp sang `GuidedHUD`):**
  - Hiển thị tên nhiệm vụ/bước hướng dẫn đang hoạt động, tiến độ từng mục tiêu (`0/1`, `2/3`, `1/1`), khu vực mục tiêu, trạng thái hoàn thành (`HOÀN THÀNH` / `ĐANG LÀM`), nút thu gọn (`−`/`+`), `Tạm dừng`/`Tiếp`, `Bỏ qua` và nút mở nhanh Quest Journal `[J]`.
  - Khi Tutorial hoàn tất hoặc bị bỏ qua, panel tự chuyển mượt về chế độ Quest Tracker tiêu chuẩn (giữ nguyên toàn bộ `data-testid` cũ của Task 012/020-B/020-C).
- **Navigation Guide (`guided-navigation-strip` + `NavigationWaypoint3D.ts`):**
  - Hiển thị tên mục tiêu, khu vực đích, khoảng cách thời gian thực (`m`), mũi tên hướng tương đối theo góc nhìn camera (`↑ ↗ → ↘ ↓ ↙ ← ↖`), và cổng chuyển vùng trung gian khi mục tiêu ở khu vực khác.
  - **100% tọa độ đọc từ Shared Catalog (`@infinite-realm/shared`):** `FLOOR_01_SHARED_NPCS`, `FLOOR_01_TRANSITION_PORTALS`, `FLOOR_01_WORLD_INTERACTABLES`, `getDefaultSpawnForZone()`. Không hardcode lại tọa độ NPC trong UI.
  - **3D Waypoint (`NavigationWaypoint3D.ts`):** 2 mesh nhẹ + 1 `StandardMaterial` phát sáng (0 light thêm), luôn bám cao độ mặt đất `GroundPhysics.getTerrainHeightAt(x, z)`, tự ẩn khi vào Dungeon hoặc ở khoảng cách < 2.6 m (không xuyên tường/địa hình).
- **Contextual Guide (`guided-contextual-hint`):**
  - Một thẻ gợi ý duy nhất có ưu tiên cao nhất (NPC gần → `[E]`, Loot rơi → `[E]`, Tài nguyên/Khám phá → `[E]`, Đang chiến đấu → `[LMB/F/1–4]`, Nhiệm vụ xong → quay lại Aeliana/`[J]`, Dungeon đã mở → tiến tới Dungeon Gate), hỗ trợ ẩn từng gợi ý (`DISMISS_HINT`) và tự biến mất sau khi hoàn tất.
- **Control Reminder (`hud-controls-reminder` trong `GameHUD.tsx`):**
  - Bổ sung nút thu gọn/mở rộng `Phím [−]` / `Phím tắt [+]` trên thanh phím tắt hiện có, chỉ hiển thị đúng các phím mà `InputManager.ts` hỗ trợ (`W/A/S/D`, `Shift`, `Space`, `E`, `LMB/F`, `1–4`, `C`, `B`, `V`, `J`, `G`, `Mouse`), không thay đổi bất kỳ keybinding nào.
- **Responsive Dark Fantasy CSS (`apps/web/src/index.css`):**
  - Hỗ trợ `16:9` (`1366×768`, `1920×1080`) và màn hình nhỏ (`<= 1120px`, `max-height: 760px`), có scroll nội bộ và tự căn vị trí bên dưới `DungeonObjectiveHUD` khi vào Dungeon để tuyệt đối không che nhân vật, Boss hay `BossHPBar`.

---

## 2. Kiến trúc Tutorial Engine (`apps/web/src/game/tutorial/`)

Xây dựng 8 module độc lập + barrel export (0 circular imports, 0 FSM trùng với Task 020-C):

| Module | Trách nhiệm |
| --- | --- |
| `TutorialTypes.ts` | Định nghĩa ViewModel (`TutorialHUDState`, `NavigationGuideState`, `ContextualGuideItem`, `DungeonGuideTip`, `GuidedObjectiveSummary`). |
| `TutorialConfig.ts` | Bảng phím tắt khớp `InputManager.ts`, nhãn khu vực Floor 1, nội dung hướng dẫn động theo Wave 1–3 & 3 Phase của Boss `Ancient Ruin Guardian`. |
| `TutorialStepRegistry.ts` | Đọc cấu hình 9 Phase Floor 1 từ `@infinite-realm/shared` (`FLOOR_01_TUTORIAL_STEPS`), tra cứu & kiểm tra prerequisite. |
| `TutorialConditionEvaluator.ts` | Hàm thuần xác định ánh xạ trực tiếp từ trạng thái máy chủ (`AuthoritativeGameplayStateSnapshotDTO`, `DungeonUnlockStatusDTO`, `QuestHUDState`, `DungeonHUDState`) + quan sát UX không chặn (`ClientUxObservations`). |
| `TutorialEventBridge.ts` | Ghi nhận tín hiệu UX không chặn (WASD, mở `[B]`/`[V]`/`[J]`, tung kỹ năng/tấn công) và quản lý hàng đợi thông báo đơn có chống lặp (`shownNotificationIds`). |
| `TutorialProgressAdapter.ts` | Hydrate từ `FullCharacterSnapshotDTO.tutorialProgress` và debounce ghi `PATCH /api/characters/:id/tutorial` chỉ khi trạng thái thực sự thay đổi (**0 polling**). |
| `NavigationWaypoint3D.ts` | Đèn chỉ dẫn 3D gọn nhẹ trên mặt đất (2 mesh, 1 material, 0 light), dispose sạch khi chuyển map/unmount. |
| `TutorialManager.ts` | Điều phối toàn bộ vòng đời (pause/resume/skip/dismiss/navigation/contextual guide), kèm `computeStateFingerprint()` chống re-render React dư thừa. |

---

## 3. Tutorial Flow — 9 Phase Floor 1 (`packages/shared/src/tutorial/floor1Tutorial.ts`)

| Phase | Step ID | Thẩm quyền | Hành vi |
| --- | --- | --- | --- |
| 1 | `tut_f1_welcome_controls` | `CLIENT_UX` | Chào mừng tại Sanctuary Plaza, hướng dẫn WASD/Mouse/Shift/Space/E mà không khóa điều khiển. |
| 2 | `tut_f1_meet_aeliana` | `SERVER_QUEST` | Dẫn tới Aeliana (`npc_aethelgard_guide_001`) nhận Q1 `quest_welcome_aethelgard` (chỉ hoàn tất khi server ghi nhận Q1). |
| 3 | `tut_f1_combat_basics` | `SERVER_HYBRID` | Hướng dẫn tấn công, kỹ năng `1–4`, theo dõi HP/MP, nhặt Wolf Fang (`quest_first_hunt`, `quest_wolf_hunter`). |
| 4 | `tut_f1_inventory_equipment` | `CLIENT_UX` | Mở Inventory `[B]`, Equipment `[V]`, Status `[C]` (không cấp vật phẩm giả). |
| 5 | `tut_f1_quest_progression` | `SERVER_QUEST` | Theo dõi Quest `[J]`, trả nhiệm vụ khởi đầu (`quest_welcome_aethelgard`, giới thiệu `quest_new_beginning`). |
| 6 | `tut_f1_explore_aethelgard` | `SERVER_HYBRID` *(tùy chọn)* | Giới thiệu 5 vùng Aethelgard & Q5 `quest_aethelgard_field_survey` (**không bắt buộc để mở Dungeon**). |
| 7 | `tut_f1_ancient_ruins_unlock` | `SERVER_DUNGEON` | Đọc trực tiếp từ `DUNGEON_UNLOCK_STATUS`: hiển thị Locked/thiếu điều kiện hoặc **ĐÃ MỞ KHÓA** ngay khi Q1 hoàn thành + nhận Q6 (không yêu cầu Q2–Q5). |
| 8 | `tut_f1_dungeon_guide` | `SERVER_DUNGEON` | Hướng dẫn sống trong Ancient Ruins: Wave 1–3, cổng phong ấn, và 3 Phase Boss `Ancient Ruin Guardian`. |
| 9 | `tut_f1_complete` | `SERVER_DUNGEON` | Chỉ kích hoạt khi server xác nhận Q6 `COMPLETED`/`CLAIMED` hoặc `BOSS_DEFEATED`; hiện banner chúc mừng, giữ nguyên Quest Tracker và mở tự do gameplay. |

---

## 4. Quest Integration & 5. Gameplay State Integration

- **Không tạo Quest System thứ hai:** `TutorialManager` đọc trực tiếp từ `QuestManager` (đã đồng bộ từ PostgreSQL & `QUEST_PROGRESS_SYNC` Task 020-B) và `FLOOR_01_SHARED_QUESTS`.
- **Không tạo Gameplay State Machine thứ hai:** Nối trực tiếp các sự kiện authoritative từ `GameEngine.ts` sang Zustand (`useGameStore`):
  - `onGameplayStateChange` ← `GAMEPLAY_STATE_SYNC` & `FullCharacterSnapshotDTO.gameplayState`
  - `onDungeonUnlockChange` ← `DUNGEON_UNLOCK_STATUS`, `DUNGEON_ENTRY_RESULT` & `FullCharacterSnapshotDTO.dungeonUnlockStatus`
  - `onQuestProgressSync` ← `QUEST_PROGRESS_SYNC`
- **Không tin Client:** Mọi quyết định hoàn thành Q1, mở khóa Ancient Ruins, Boss bị đánh bại và hoàn tất Tutorial đều bắt buộc có xác nhận từ dữ liệu server.

---

## 6. Tutorial Persistence (PostgreSQL 17 & Anti-Fake Security)

- **Prisma Migration:** `packages/database/prisma/migrations/20270101170000_add_character_tutorial_progress/migration.sql` (đã deploy lên PostgreSQL 17.12).
- **Bảng:** `character_tutorial_progresses` với `UNIQUE (character_id)` và `FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE`, tách biệt 100% khỏi `character_quests`, `characters.gold`, `character_progressions`, `inventory_items` và `dungeon_completions`.
- **REST Endpoints (`apps/api/src/routes/characters.routes.ts` & `TutorialService.ts`):**
  - `GET /api/characters/:id/tutorial` (`READ`) — xác minh JWT & quyền sở hữu nhân vật.
  - `PATCH /api/characters/:id/tutorial` (`PLAYER_ACTION`) — strict Zod schema, từ chối step ID giả (`400 INVALID_TUTORIAL_STEP`), từ chối trường lạ (`400 VALIDATION_ERROR`), và **xác minh trực tiếp điều kiện PostgreSQL** trước khi cho phép hoàn thành các step `SERVER_QUEST`/`SERVER_DUNGEON` hoặc `completed = true` (`403 TUTORIAL_CONDITION_NOT_MET`).
  - `GET /api/characters/:id` trả kèm `tutorialProgress` trong `FullCharacterSnapshotDTO` giúp khôi phục tức thì khi login/reload/đổi thiết bị mà không cần polling.
  - Bỏ qua (`skipped = true`) chỉ ảnh hưởng giao diện, tuyệt đối không cộng EXP/Gold/Item và không mở khóa Dungeon.

---

## 7. Realtime Integration & Sửa lỗi Phối hợp phát hiện trong Regression

- `GameEngine` chỉ cập nhật Tutorial khi có thay đổi thực tế (dựa trên sự kiện server + bộ đếm `0.5s` sẵn có + fingerprint chống render trùng), **0 DB query trong tick 20 Hz**, **0 thông tin riêng tư bị broadcast cho người chơi khác**.
- **Vá kèm lỗi phát hiện khi chạy Regression Task 017:** Trong `apps/web/src/game/network/RealtimeClient.ts`, truyền tường minh `instanceKey: requestedInstanceKey` (`"floor_01_shared"` khi không chỉ định) trong `joinOrCreate()` thay vì bỏ trống — ngăn Colyseus `filterBy(["instanceKey"])` ghép nhầm client mới vào một shard zone (như `inst_f1_emerald_outskirts_01`) đang mở sẵn. Đã xác nhận fix này giữ 100% cả Task 017 (**23/23 PASS**) lẫn Task 020-C-HF3 (**5/5 PASS**).

---

## 8. UI Screenshots (`docs/evidence/task020d/`)

1. `01_phase1_welcome_guided_hud.png` — Nhân vật mới vào Sanctuary Plaza: Guided HUD Phase 1, Navigation chỉ tới Aeliana (`4.4m`) + 3D Waypoint cyan, Dungeon Pill Locked, thanh Control Reminder có nút `Phím [−]`.
2. `02_phase2_3_aeliana_q1_accepted.png` — Sau di chuyển WASD thật tới Aeliana & nhận Q1: Toast hoàn tất Phase 2, Guided HUD chuyển sang Phase 3 (`2/9`), theo dõi `Welcome to Aethelgard (0/1)` và hiển thị Contextual Guide `[E] Tương tác cùng Aeliana`.
3. `03_phase7_dungeon_unlocked_hud.png` — Sau hoàn thành Q1 & nhận Q6: Guided HUD nhận `DUNGEON_UNLOCK_STATUS(unlocked=true)` chuyển sang Phase 7 (`5/9`), pill xanh **`✦ Ancient Ruins: ĐÃ MỞ KHÓA`**, Navigation tự chuyển hướng qua `Cổng Bắc → Emerald Outskirts` (`36.0m`).
4. `04_phase8_dungeon_boss_guide.png` — Bên trong Ancient Ruins khi đối đầu `ANCIENT RUIN GUARDIAN`: thẻ đỏ `BOSS · PHASE 1/3` nằm gọn dưới `DungeonObjectiveHUD` (0 đè nút `Thoát Dungeon`, 0 che nhân vật & `BossHPBar`).
5. `05_phase9_tutorial_completed.png` — Sau khi hạ Boss & Q6 `COMPLETED`: Banner chúc mừng `★ HOÀN TẤT HƯỚNG DẪN TẦNG 1`, Quest Tracker bên trái vẫn mở đầy đủ (`1/1`, `1/1`, `Gặp Aeliana hoặc mở [J] để nhận thưởng!`), gameplay hoàn toàn tự do.
6. `06_clientB_isolated_phase1.png` — Client B đăng nhập song song: giữ nguyên Phase 1 (`0/9`), `Ancient Ruins: Chưa mở khóa`, không lộ bất kỳ trạng thái Quest/Tutorial nào từ Client A.

---

## 9. Kết quả Unit, Integration & Browser E2E

### 9.1. Unit & API/PostgreSQL Integration (`scripts/verify-task020d-tutorial.mjs`) — **20/20 PASS**

Evidence: `docs/evidence/task020d/unit-integration-results.json`

| Nhóm | Số test | Kết quả | Nội dung kiểm chứng |
| --- | --- | --- | --- |
| Unit (`TD01–TD11`) | 11 | **11/11 PASS** | Step Registry (9 phase), Prerequisites & Q2–Q5 không chặn Dungeon, 9-Phase Progression, Skip/Pause/Resume, Reconnect không lặp toast, Quest/Dungeon mapping, Anti-Fake client flags, Notification dedup, Shared Catalog Navigation & cross-zone portal routing. |
| API + PostgreSQL (`TD12–TD20`) | 9 | **9/9 PASS** | Khởi tạo & lưu PG, Logout/Login khôi phục đúng tiến độ, Cách ly đa nhân vật & `403` cross-account, Skip giữ nguyên 100% Gold/EXP/Quest/DungeonUnlock, Chặn step ID giả (`400 INVALID_TUTORIAL_STEP`) & extra fields (`400`), Chặn 7 payload giả mạo server-step (`403 TUTORIAL_CONDITION_NOT_MET`), Xác thực Q1+Q6 thật → Dungeon Unlock & Boss Clear → `completed=true`, Unique index PG & 0 ô nhiễm bảng Quest. |

### 9.2. Chrome GPU Browser E2E (`scripts/verify-task020d-browser.mjs`) — **8/8 PASS**

Evidence: `docs/evidence/task020d/browser-e2e-results.json`

| Mã | Kịch bản | Kết quả | Bằng chứng thực tế |
| --- | --- | --- | --- |
| `E2E01` | Đăng nhập mới → Guided HUD Phase 1 + Nav + Locked Pill + Controls toggle | **PASS** | `step=tut_f1_welcome_controls`, `nav="Aeliana"`, `unlocked=false`, `ctrlToggle=true/true` |
| `E2E02` | WASD thật → Phase 2 → nhận Q1 → Phase 3 & cập nhật HUD | **PASS** | `afterWASD=tut_f1_meet_aeliana`, `afterQ1=tut_f1_combat_basics`, `title="Welcome to Aethelgard"` |
| `E2E03` | Skill `[1]` + Bag `[B]` + Gear `[V]` + Quest `[J]` → Phase 3 & 4 hoàn tất | **PASS** | `step=tut_f1_quest_progression`, 4 bước hoàn tất |
| `E2E04` | Hoàn thành Q1 + nhận Q6 → Guided HUD hiển thị Dungeon Unlocked (Phase 7) | **PASS** | `pill="✦ Ancient Ruins: ĐÃ MỞ KHÓA"`, `nav="Cổng Hầm Ngục Ancient Ruins"` |
| `E2E05` | Vào Dungeon → `WAVE 1/3` → hạ 3 wave → `BOSS · PHASE 1/3` không che trung tâm | **PASS** | `wave1=WAVE 1/3`, `boss=BOSS · PHASE 1/3 (ANCIENT RUIN GUARDIAN)` |
| `E2E06` | Hạ Boss + Q6 `COMPLETED` → Phase 9 & Banner hoàn tất | **PASS** | `step=tut_f1_complete`, `completed=true`, `gameplayState=BOSS_DEFEATED`, `banner=true` |
| `E2E07` | Reload & Reconnect → khôi phục `completed=true`, 0 lặp popup | **PASS** | `completed=true`, `showTutorialCard=false`, `notification=null` |
| `E2E08` | 2-Client Isolation (Client B ở Phase 1, 0 rò rỉ) + GPU FPS + 0 errors | **PASS** | Client B `step=tut_f1_welcome_controls, done=0, unlocked=false, q6=LOCKED`, `errs=0/0` |

---

## 10. Performance Benchmark & Resource Lifecycle

- **GPU thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` (1366×768, Chrome Headless D3D11).
- **FPS với Guided HUD + 3D Waypoint hoạt động:** **`47.7 FPS` trung bình / `43 FPS` tối thiểu** (2 tiến trình Chrome GPU song song; 0 giảm hiệu năng đáng kể so với baseline).
- **Babylon.js Resource Budget & Leak Check:** `NavigationWaypoint3D` chỉ thêm đúng `2` meshes + `1` material (`0` lights); kiểm chứng qua **20 chu kỳ reconnect liên tiếp** trong `verify-task015a-worldstate.mjs`: `meshes 1258 → 1258 (delta = 0)`, `materials 222 → 222 (delta = 0)`.
- **Realtime 20 Hz:** `avgTickMs = 0.037–0.101 ms`, `p95TickMs <= 0.358 ms`, `0` DB query trong vòng lặp tick.

---

## 11. Regression, Build/Typecheck & Graphify (**158/158 PASS**)

| Suite | Kết quả | Ghi chú |
| --- | --- | --- |
| **Task 020-D Unit & API/PG Integration** (`verify-task020d-tutorial.mjs`) | **20/20 PASS** | Anti-fake, persistence, isolation, 9 phases |
| **Task 020-D Chrome GPU Browser E2E** (`verify-task020d-browser.mjs`) | **8/8 PASS** | 2-client isolation, `47.7 FPS`, `0` console/page errors |
| Task 012 / 012-A & 013 (`verify-task012-013-regression.mjs`) | **6/6 PASS** | NPC, Quest, Inventory, Equipment, Dungeon & Boss |
| Task 014-A Security & Authority (`verify-task014a-security.mjs`) | **14/14 PASS** | Hard-locked endpoints, concurrency, rollback |
| Task 015-A WorldState & 20x Reconnect (`verify-task015a-worldstate.mjs`) | **9/9 PASS** | `20/20` reconnect `0` mesh/material leak, `0` errors |
| Task 017 World Expansion & Zone Transfer (`verify-task017-world.mjs`) | **23/23 PASS** | Cross-zone Party Travel, `20/20` transfer leak check, `0` errors |
| Task 019-I-HF World Interaction (`verify-task019i-hf-unit.mjs`) | **15/15 PASS** | Gather lifecycle, discovery hydration, inventory overflow |
| Task 020-B Shared Catalog & Quest Wiring (`verify-task020b-unit-db-realtime.mjs`) | **19/19 PASS** | `0.0000m` NPC drift, 8 objective types, point-to-point sync |
| Task 020-C Unit + DB + Realtime (`verify-task020c-unit-db-realtime.mjs`) | **20/20 PASS** | 10-state FSM & PostgreSQL Dungeon Unlock |
| Task 020-C Chrome GPU 2-Client E2E (`verify-task020c-browser.mjs`) | **6/6 PASS** | `0` leak, `0` console/page errors |
| Task 020-C-HF Concurrency & Party (`verify-task020c-hf.mjs`) | **13/13 PASS** | 10x concurrent dungeon start, Party authority |
| Task 020-C-HF3 Cross-Shard Affinity (`verify-task020c-hf3.mjs`) | **5/5 PASS** | 4 real OS restarts, 2 Chrome GPU auto-reroute |
| **`npm run typecheck` & `npm run build`** | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` (Vite `3,624` modules) |
| **Graphify (`--update --code-only`)** | **PASS** | `5,781` nodes, `15,252` edges, **`0` runtime import cycles** (chỉ 1 `import type` có sẵn từ 020-C giữa `types.ts` ↔ `gameplayStateMachine.ts`, `0` cycle trong 18 file 020-D), **`0` `apps/web/src` → server boundary violations** |

---

## 12. Giới hạn Còn tồn tại (Known Limitations)

1. **Scope chỉ giới hạn Floor 1 — Aethelgard:** Step Registry thiết kế sẵn `floorId` để mở rộng Floor 2–100, nhưng nội dung hướng dẫn mới chỉ triển khai cho Floor 1.
2. **Định tuyến Navigation theo cổng trực tiếp (chưa có NavMesh pathfinding 3D):** Mục tiêu cùng vùng hiển thị đường thẳng + 3D Waypoint bám terrain; mục tiêu khác vùng định hướng tới cổng chuyển vùng kế tiếp (`FLOOR_01_TRANSITION_PORTALS`).
3. **Quan sát UX Phase 1 & 4 là tín hiệu giao diện phía client:** `tut_f1_welcome_controls` (di chuyển WASD) và `tut_f1_inventory_equipment` (mở `[B]`/`[V]`) chỉ là trạng thái giao diện (không thưởng EXP/Gold/Item, không ảnh hưởng Quest hay Dungeon Unlock); toàn bộ bước gameplay cốt lõi (`meet_aeliana`, `quest_progression`, `ancient_ruins_unlock`, `dungeon_guide`, `complete`) vẫn bị khóa cứng bởi xác minh PostgreSQL phía server.
4. **Full 18-step Vertical Slice E2E mở rộng:** Dành cho **Task 020-E** theo đúng lộ trình.
