# TASK 006 REPORT — NPC & INTERACTION FRAMEWORK

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn chính thức:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử:** Windows 11 (64-bit), Node.js `v24.22.1`, npm `11.19.1`, React `19.3.1`, TypeScript `7.1.2`, Vite `8.4.6`, Babylon.js `9.40.0`, Zustand `5.1.1`, Chrome GPU (`ANGLE Intel(R) UHD Graphics D3D11`, `1280×800`)
- **Trạng thái:** Đã hoàn thiện, kiểm thử đủ **31/31** hạng mục — **Chờ Game Director nghiệm thu**

---

## 1. Kiến trúc hệ thống NPC

Hệ thống NPC được tổ chức dạng module độc lập tại `apps/web/src/game/npc/` mà không viết lại `GameEngine`, `WorldManager`, `CharacterController` hay tạo `InputManager` thứ hai:

```text
apps/web/src/game/npc/
├── types/
│   └── NPC.types.ts            # NPCType, NPCConfig (id/name/title/type/position/rotationY/interactionRadius/dialogueId/zoneId/visual), DialogueDefinition, INPCModel, INPCNetworkSyncAdapter
├── config/
│   └── NPCConfig.ts            # DIALOGUE_REGISTRY (data-driven theo dialogueId) + FLOOR_01_NPCS (Aeliana, Blacksmith, Scholar)
├── models/
│   └── NPCModelFactory.ts      # Shared NPCMaterialPalette + ProceduralAnimeNPCModel + seam thay thế GLB/GLTF (INPCModel)
├── NPCNameplate.ts             # Bảng tên & chức danh 3D Billboard (DynamicTexture + Plane) phía trên đầu mỗi NPC, dispose sạch
├── NPCEntity.ts                # Thực thể NPC kết nối TransformNode + INPCModel + NPCNameplate + interactionState
├── NPCManager.ts               # Quản lý nhiều NPC theo map, đăng ký/gỡ collider, chống duplicate khi reload, dispose đầy đủ
├── NPCInteractionManager.ts    # Phát hiện phạm vi, ngăn tương tác xuyên tường (GroundPhysics.hasLineOfSightXZ), chọn NPC gần nhất
└── NPCDialogueManager.ts       # Quản lý hội thoại theo dialogueId, đa nhánh, phím E tiếp tục/đóng node cuối, chặn mở chồng
```

---

## 2. Interaction Flow & Dialogue Flow

### Interaction Flow
1. Mỗi frame trong render loop duy nhất của `GameEngine`, `NPCManager.update(dt, elapsedSeconds)` cập nhật IDLE animation & `NPCNameplate` cho mọi NPC đang hoạt động.
2. `NPCInteractionManager.update(playerX, playerZ, activeDialogueNpcId)` quét các NPC chưa `dispose`:
   - Bỏ qua nếu hộp thoại đang mở (`activeDialogueNpcId !== null`).
   - Kiểm tra khoảng cách ngang `distance <= interactionRadius`.
   - Kiểm tra `GroundPhysics.hasLineOfSightXZ(playerX, playerZ, npcX, npcZ)` để **ngăn tương tác xuyên tường công trình/tường thành**.
   - Nếu có nhiều NPC trong phạm vi, chọn duy nhất **NPC gần nhất**.
3. Khi có NPC hợp lệ: đồng bộ `nearbyNpc` qua `GameCanvas -> useGameStore -> GameHUD`, hiển thị tên NPC + chức danh + **`[E] Tương tác`**; khi rời phạm vi, prompt biến mất và hủy NPC được chọn.
4. Nhấn phím `E` (edge-triggered `!event.repeat`, không kích hoạt lặp khi giữ phím) -> `NPCDialogueManager.openDialogue(nearestEntity)`.

### Dialogue Flow
1. `NPCDialogueManager` tra cứu `dialogueId` trong `DIALOGUE_REGISTRY` (`NPCConfig.ts` — không hardcode hội thoại trong React).
2. Mở node gốc (`rootNodeId`), khóa điều khiển nhân vật qua `CharacterController.setControlLocked(true)` (khóa `WASD`, `Shift`, `Space`, đưa vận tốc ngang về `0`, vẫn giữ camera `ArcRotateCamera` hoạt động bình thường).
3. `DialogueBox.tsx` hiển thị tên NPC, chức danh, nội dung, các nút lựa chọn và nút đóng (`Esc`) với hiệu ứng chuyển cảnh nhẹ (`hudSlideUpFade`, `dialogueTextFade`).
4. Chọn lựa chọn -> chuyển tới `nextNodeId` tương ứng, quay lại root (`RETURN_ROOT`) hoặc đóng (`END_DIALOGUE`). Trên node kết thúc 1 lựa chọn (như lời tạm biệt của Aeliana), nhấn `E` cũng đóng hội thoại gọn gàng.
5. Khi đóng hội thoại (`Escape`, nút `Đóng`, lựa chọn kết thúc, hoặc `E` ở node kết thúc): gọi `CharacterController.setControlLocked(false)` và `InputManager.resetAll()` để khôi phục điều khiển tức thì, không bao giờ bị kẹt phím.

---

## 3. NPC tại Floor 1 — Aethelgard (`STARTING_CITY`)

| ID | Name | Title | Type | Dialogue ID | Position `(X, Y, Z)` | Rotation Y |
| --- | --- | --- | --- | --- | --- | --- |
| `npc_aethelgard_guide_001` | **Aeliana** | **Người Dẫn Đường Aethelgard** | `GUIDE` | `dlg_aeliana_intro` | `(3.4, 0.0, -4.2)` | `-2.26 rad` |
| `npc_blacksmith` | **Blacksmith** | **Thợ Rèn Lò Aether** | `BLACKSMITH` | `dlg_blacksmith_intro` | `(13.4, 0.0, -10.8)` | `-1.57 rad` |
| `npc_scholar` | **Scholar** | **Học Giả Thư Viện Ma Thuật** | `SCHOLAR` | `dlg_scholar_intro` | `(-17.4, 0.0, 3.4)` | `+1.73 rad` |

### Nội dung hội thoại Aeliana (`dlg_aeliana_intro`)
- **Mở đầu:** *"Chào mừng ngươi đến với Aethelgard. Đây là tầng đầu tiên của thế giới mà ngươi sắp khám phá."*
- **Lựa chọn 1 — `Đây là nơi nào?`:** *"Đây là Aethelgard, vùng đất khởi đầu của những người bước chân vào thế giới này."*
- **Lựa chọn 2 — `Ta cần làm gì tiếp theo?`:** *"Hãy khám phá Sanctuary Plaza, tìm hiểu những khu vực xung quanh và chuẩn bị cho hành trình phía trước."*
- **Lựa chọn 3 — `Tạm biệt.`:** *"Chúc ngươi có một hành trình thuận lợi. Hẹn gặp lại!"* -> Kết thúc hội thoại (`[E]` hoặc click).

---

## 4. Danh sách file tạo mới và chỉnh sửa

### File tạo mới
1. `apps/web/src/game/npc/types/NPC.types.ts`
2. `apps/web/src/game/npc/config/NPCConfig.ts`
3. `apps/web/src/game/npc/models/NPCModelFactory.ts`
4. `apps/web/src/game/npc/NPCNameplate.ts`
5. `apps/web/src/game/npc/NPCEntity.ts`
6. `apps/web/src/game/npc/NPCManager.ts`
7. `apps/web/src/game/npc/NPCInteractionManager.ts`
8. `apps/web/src/game/npc/NPCDialogueManager.ts`
9. `apps/web/src/components/DialogueBox.tsx`
10. `docs/TASK_006_REPORT.md`
11. `docs/evidence/task006/*.png` (8 ảnh bằng chứng thực tế)

### File chỉnh sửa
1. `apps/web/src/game/physics/GroundPhysics.ts` — thêm `removeCylinderCollider(id)` và `hasLineOfSightXZ(...)` chống tương tác xuyên tường.
2. `apps/web/src/game/input/InputManager.ts` — tích hợp `KeyE` / `Escape` edge-triggered (`consumeInteractPress`, `consumeCancelPress`) trên cùng `InputManager` hiện có.
3. `apps/web/src/game/character/CharacterController.ts` — thêm `setControlLocked(locked)` / `isControlLocked()` khóa `WASD`, `Shift`, `Space` khi hội thoại mở.
4. `apps/web/src/game/engine/GameEngine.ts` — tích hợp vòng đời NPC, phím `E`/`Escape`, `input.resetAll()` khi đóng hội thoại, và `dispose()` đầy đủ.
5. `apps/web/src/stores/useGameStore.ts` — thêm `nearbyNpc`, `activeDialogue`, `npcCount`, `pendingDialogueChoice`, `pendingDialogueCloseSeq`.
6. `apps/web/src/components/GameCanvas.tsx` — cầu nối sự kiện giữa `GameEngine` và `useGameStore`.
7. `apps/web/src/components/GameHUD.tsx` — hiển thị prompt `[E] Tương tác`, `<DialogueBox />`, `Active NPCs` và phím `E`.
8. `apps/web/src/index.css` — giao diện Anime Fantasy MMORPG kèm hiệu ứng chuyển cảnh nhẹ cho prompt và hộp thoại.
9. `docs/DEVELOPMENT_STATUS.md` — đồng bộ Task 005-B thành Completed / Accepted và cập nhật Task 006.
10. `README.md` — cập nhật trạng thái, điều khiển và gallery ảnh chụp Task 006.

---

## 5. Ảnh bằng chứng thực tế (`docs/evidence/task006/`)

### NPC Aeliana + 3D Nameplate từ vị trí spawn (ngoài phạm vi — chưa có prompt)
![Aeliana & Nameplate tại Spawn](evidence/task006/01_spawn_aeliana_nameplate.png)

### Vào phạm vi Aeliana — Hiển thị Nameplate + Prompt `[E] Tương tác`
![Aeliana Interaction Prompt](evidence/task006/02_aeliana_prompt.png)

### Giao diện Dialogue UI — Lời chào mở đầu của Aeliana
![Aeliana Dialogue Root](evidence/task006/03_aeliana_dialogue_root.png)

### Lựa chọn 1 (`Đây là nơi nào?`) -> Phản hồi tương ứng
![Aeliana Choice 1](evidence/task006/04_aeliana_choice_where.png)

### Lựa chọn 2 (`Ta cần làm gì tiếp theo?`) -> Phản hồi tương ứng
![Aeliana Choice 2](evidence/task006/05_aeliana_choice_next.png)

### Lựa chọn 3 (`Tạm biệt.`) -> Phản hồi tạm biệt + `[E] Kết thúc hội thoại`
![Aeliana Choice 3](evidence/task006/06_aeliana_choice_farewell.png)

### Đa NPC tại Starting City — Blacksmith & Scholar cùng 3D Nameplate
| Blacksmith + Nameplate (`144 FPS`) | Scholar + Nameplate (`145 FPS`) |
| :---: | :---: |
| ![Blacksmith Nameplate](evidence/task006/07_blacksmith_nameplate.png) | ![Scholar Nameplate](evidence/task006/08_scholar_nameplate.png) |

---

## 6. Kết quả kiểm thử (31/31 PASS)

Nguồn thực thi thực tế: `verify_npc_unit.mjs` (Babylon.js `NullEngine`) và `verify_task006_e2e.mjs` (Chrome GPU D3D11 trực tiếp tại `http://localhost:5173`).

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| --- | --- | --- | --- |
| 1 | NPC xuất hiện đúng vị trí | **PASS** | `npc_aethelgard_guide_001` tại `(3.4, 0, -4.2)`, `npc_blacksmith` tại `(13.4, 0, -10.8)`, `npc_scholar` tại `(-17.4, 0, 3.4)` |
| 2 | NPC có mô hình 3D | **PASS** | Mô hình Anime Fantasy nhiều khớp + trang phục + phụ kiện riêng (`88` mesh thân + `3` nameplate = `91` mesh) |
| 3 | Nameplate hiển thị | **PASS** | Billboard 3D `NPCNameplate` hiển thị rõ tên & chức danh trên cả 3 NPC (ảnh `01`–`08`) |
| 4 | Không tạo trùng NPC | **PASS** | Gọi `loadNPCsForMap` lần 2 giữ nguyên `91` mesh / `3` collider; quay lại từ `MP Test` vẫn đúng `492` mesh / `3` NPC |
| 5 | Dispose không để lại mesh | **PASS** | Sau `npcManager.dispose()`: `0` mesh, `0` material, `0` collider, `nameplate.isDisposed() === true` |
| 6 | Ngoài phạm vi không có prompt | **PASS** | Tại spawn `(0, 0, -7)` cách Aeliana `4.40m > 3.6m`: `npcPromptVisible === false` |
| 7 | Vào phạm vi có prompt | **PASS** | Tiến tới `(1.6, 0, -5.4)`: hiển thị `Aeliana`, `Người Dẫn Đường Aethelgard`, `[E] Tương tác` |
| 8 | Nhấn E mở hội thoại | **PASS** | Nhấn `KeyE` mở `npc-dialogue-box` của `Aeliana` đúng lời chào |
| 9 | Rời phạm vi prompt biến mất | **PASS** | Lùi ra ngoài bán kính `3.6m`: `npcPromptVisible === false` |
| 10 | Nhiều NPC chọn NPC gần nhất (+ chặn xuyên tường) | **PASS** | `findNearestInteractableNPC` chọn đúng NPC gần hơn khi 2 vùng chồng lấn; `hasLineOfSightXZ` chặn tương tác xuyên tường |
| 11 | Nội dung hội thoại chính xác | **PASS** | Khớp 100% từng ký tự lời mở đầu của Aeliana |
| 12 | Chuyển node đúng | **PASS** | Chuyển đúng `root -> node_where -> node_next -> node_goodbye` |
| 13 | Mỗi lựa chọn có phản hồi khác nhau | **PASS** | Cả 3 lựa chọn trả về đúng 3 nội dung phản hồi riêng biệt (ảnh `04`, `05`, `06`) |
| 14 | Đóng hội thoại hoạt động | **PASS** | Xác minh đóng bằng phím `E` ở node kết thúc, phím `Escape` và nút `Đóng` |
| 15 | Không mở dialogue chồng nhau | **PASS** | `dialogueMgr.openDialogue(smith)` trả về `false` khi đang mở hội thoại `Aeliana` |
| 16 | WASD bị khóa | **PASS** | Giữ `W` 550ms khi hội thoại mở: dịch chuyển `< 0.02m`, `anim === IDLE` |
| 17 | Shift bị khóa | **PASS** | Giữ `Shift + W` khi hội thoại mở: `sprint === WALK`, `speed === 0` |
| 18 | Space bị khóa | **PASS** | Giữ `Space` khi hội thoại mở: `Δy < 0.02m`, `grounded === YES` |
| 19 | Điều khiển được khôi phục | **PASS** | Sau khi đóng hội thoại, đi `S` 350ms dịch chuyển `> 0.6m` bình thường |
| 20 | Không bị kẹt phím | **PASS** | Giữ `W` khi nhấn `Escape` -> `input.resetAll()` xóa trạng thái phím, `speed < 0.05` sau khi đóng |
| 21 | Camera hoạt động bình thường | **PASS** | Kéo chuột trong khi mở hội thoại thay đổi `camera.alpha` trơn tru |
| 22 | Starting City hoạt động | **PASS** | Zone `STARTING_CITY` hiển thị đúng, spawn & di chuyển ổn định |
| 23 | Outskirts hoạt động | **PASS** | Chuyển zone `OUTSKIRTS` thành công |
| 24 | Mystic Forest hoạt động | **PASS** | Chuyển zone `MYSTIC_FOREST` thành công |
| 25 | Dungeon Gate hoạt động | **PASS** | Chuyển zone `DUNGEON_GATE` và hiện prompt cổng Dungeon |
| 26 | Di chuyển và nhảy hoạt động | **PASS** | Xác nhận đủ 5 animation states `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL` |
| 27 | Va chạm không bị ảnh hưởng | **PASS** | Chạy thẳng vào đài phun nước `(0, 2)` bị chặn chuẩn tại `z < -0.5` |
| 28 | HUD không bị lỗi | **PASS** | Crest, tọa độ, FPS, Debug panel, prompt và Dialogue UI không chồng lấn |
| 29 | Multiplayer test panel vẫn hoạt động | **PASS** | Bấm `MP Test` mở `"Internal Multiplayer Verification — Room \"world\""`, quay lại 3D World sạch sẽ (`492` mesh, `3` NPC) |
| 30 | Không có Console Error | **PASS** | `consoleErrors: 0` |
| 31 | Không có Unhandled Exception | **PASS** | `pageErrors: 0` |

---

## 7. Build, Typecheck & Hiệu năng

### Build & Typecheck
Chạy tại thư mục gốc `C:\Projects\INFINITE-REALM-ONLINE`:
- `npm run typecheck`: **PASS** (exit code `0` cho cả 4 workspace: `shared`, `api`, `realtime`, `web`).
- `npm run build`: **PASS** (exit code `0` cho cả 4 workspace; Vite 8 build hoàn tất trong `1.47s`, `3262` modules).

### Hiệu năng đo thực tế (Chrome GPU D3D11)
| Chỉ số | Task 005-B Baseline | Task 006 (3 NPC + 3D Nameplate + UI) |
| --- | --- | --- |
| **FPS trung bình** | `144.0 FPS` | `140.8 FPS` (đỉnh `145 FPS`, thấp nhất `122 FPS`, ổn định `144–147 FPS` khi đứng trong thành) |
| **Mesh count** | `401` | `492` (`+88` mesh NPC + `+3` plane Nameplate) |
| **Collider count** | `105` | `108` (`+3` cylinder collider NPC) |
| **Console Errors / Exceptions** | `0 / 0` | `0 / 0` |

---

## 8. Các vấn đề / giới hạn còn tồn tại

1. **Mô hình 3D NPC dạng Procedural Anime Fantasy:** Dùng procedural geometry + shared materials + IDLE animation cho giai đoạn prototype; đã tách sẵn interface `INPCModel` và `NPCEntity.attachModel()` để thay bằng `.glb/.gltf` về sau.
2. **NPC chạy hoàn toàn phía client:** Đã có seam `INPCNetworkSyncAdapter`, chưa đồng bộ multiplayer (đúng giới hạn Mục 13).
3. **Chưa triển khai các hệ thống gameplay sau:** Quest, Shop, Inventory, Combat, Skill, Enemy AI, Database, Account (đúng giới hạn Mục 13).
4. **Camera collision với tường công trình:** Khi người chơi đứng sát công trình (trước Blacksmith/Scholar) và tự xoay camera ra phía sau lưng NPC, camera hiện chỉ chống xuyên mặt đất chứ chưa raycast tường nhà (ngoài phạm vi thay đổi camera của Task 006).

---

**Đã hoàn thành đầy đủ Task 006 — dừng lại và chờ Game Director nghiệm thu.**
