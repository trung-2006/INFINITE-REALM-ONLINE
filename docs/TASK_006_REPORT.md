# TASK 006 REPORT — NPC & INTERACTION FRAMEWORK

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn chính thức:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử:** Windows 11 (64-bit), Node.js `v24.22.1`, npm `11.19.1`, React `19.3.1`, TypeScript `7.1.2`, Vite `8.4.6`, Babylon.js `9.40.0`, Zustand `5.1.1`, Chrome GPU (`ANGLE Intel(R) UHD Graphics D3D11`, `1280×800`)
- **Trạng thái:** Đã triển khai và kiểm thử thực tế — **Chờ Game Director nghiệm thu**

---

## 1. Kiến trúc hệ thống NPC

Hệ thống NPC được thiết kế tách biệt hoàn toàn dưới module `apps/web/src/game/npc/` theo hướng data-driven và dễ mở rộng cho Quest System, Shop System, Crafting System, Story Dialogue, NPC AI và Multiplayer NPC synchronization trong tương lai mà không viết lại `GameEngine` hay `CharacterController`:

```text
apps/web/src/game/npc/
├── types/
│   └── NPC.types.ts            # NPCType, NPCConfig, DialogueTree, INPCModel, NearbyNPCInfo, ActiveDialogueSnapshot, INPCNetworkSyncAdapter
├── config/
│   └── NPCConfig.ts            # Data-driven NPC registry & hội thoại đa nhánh cho Floor 1 — Aethelgard
├── models/
│   └── NPCModelFactory.ts      # Shared NPCMaterialPalette + ProceduralAnimeNPCModel + seam thay thế GLB/GLTF (INPCModel)
├── NPCEntity.ts                # Runtime entity cho từng NPC (vị trí, radius, interactionState, idle update, attachModel, dispose)
├── NPCManager.ts               # Quản lý vòng đời NPC theo map, chống duplicate mesh/collider khi reload, dispose sạch
├── NPCInteractionManager.ts    # Phát hiện phạm vi, chọn NPC gần nhất (pure helper + runtime state sync), bỏ qua NPC đã dispose
└── NPCDialogueManager.ts       # State machine hội thoại đa nhánh (chặn mở 2 hội thoại đồng thời, RETURN_ROOT, END_DIALOGUE, Escape)
```

### Tích hợp vòng đời & điều khiển
- **`GroundPhysics`**: bổ sung `removeCylinderCollider(id)` để `NPCManager` đăng ký và gỡ bỏ collider thân NPC sạch sẽ khi reload/dispose.
- **`InputManager`**: bổ sung phím kích hoạt theo cạnh lên (`!event.repeat && !pressedCodes.has(...)`) cho `KeyE` (`consumeInteractPress()`) và `Escape` (`consumeCancelPress()`), đảm bảo giữ phím `E` không kích hoạt lặp và không xung đột với `WASD`, `Shift`, `Space`.
- **`CharacterController`**: bổ sung `setControlLocked(locked: boolean)` để tạm khóa movement & jump khi hộp thoại đang mở (đưa vận tốc ngang về `0`, vẫn chạy trọng lực/IDLE animation và vẫn cập nhật `keyup` vật lý để không bao giờ bị kẹt phím khi đóng hội thoại). Camera `ArcRotateCamera` vẫn hoạt động bình thường.
- **`GameEngine`**: khởi tạo `NPCManager`, `NPCInteractionManager`, `NPCDialogueManager` trong cùng render loop duy nhất; đẩy state `nearbyNpc` & `activeDialogue` ra `GameCanvas` -> `useGameStore` -> `GameHUD` / `DialogueBox`; giải phóng hoàn toàn trong `dispose()`.
- **Chuẩn bị mở rộng Multiplayer:** `NPCDialogueManager` nhận `INPCNetworkSyncAdapter` (mặc định `mode: "client-only"`), sẵn sàng ghép đồng bộ Colyseus ở các giai đoạn sau mà không giả lập multiplayer ở Task 006.

---

## 2. Danh sách file tạo mới và chỉnh sửa

### File tạo mới
1. `apps/web/src/game/npc/types/NPC.types.ts`
2. `apps/web/src/game/npc/config/NPCConfig.ts`
3. `apps/web/src/game/npc/models/NPCModelFactory.ts`
4. `apps/web/src/game/npc/NPCEntity.ts`
5. `apps/web/src/game/npc/NPCManager.ts`
6. `apps/web/src/game/npc/NPCInteractionManager.ts`
7. `apps/web/src/game/npc/NPCDialogueManager.ts`
8. `apps/web/src/components/DialogueBox.tsx`
9. `docs/TASK_006_REPORT.md`
10. `docs/evidence/task006/*.png` (8 ảnh bằng chứng thực tế)

### File chỉnh sửa
1. `apps/web/src/game/physics/GroundPhysics.ts` — thêm `removeCylinderCollider(id)`.
2. `apps/web/src/game/input/InputManager.ts` — thêm `KeyE` / `Escape` edge-triggered (`consumeInteractPress`, `consumeCancelPress`) và `keys.interact`.
3. `apps/web/src/game/character/CharacterController.ts` — thêm `setControlLocked(locked)` / `isControlLocked()`.
4. `apps/web/src/game/engine/GameEngine.ts` — tích hợp `NPCManager`, `NPCInteractionManager`, `NPCDialogueManager`, phương thức `selectDialogueChoice` / `closeDialogue` và `dispose()`.
5. `apps/web/src/stores/useGameStore.ts` — thêm `nearbyNpc`, `activeDialogue`, `npcCount`, `pendingDialogueChoice`, `pendingDialogueCloseSeq`.
6. `apps/web/src/components/GameCanvas.tsx` — nối callback NPC/Dialogue và dispatch lựa chọn/đóng hội thoại về `GameEngine` (không hardcode logic NPC trong React).
7. `apps/web/src/components/GameHUD.tsx` — hiển thị prompt NPC (`Press E to interact`), render `<DialogueBox />`, hiển thị `Active NPCs` trong Debug panel, thêm phím `E` vào thanh hướng dẫn điều khiển.
8. `apps/web/src/index.css` — bổ sung style MMORPG cho `.hud-npc-prompt` và `.dialogue-box` (responsive, đồng bộ theme Anime Fantasy hiện tại).
9. `docs/DEVELOPMENT_STATUS.md` — cập nhật trạng thái Task 005-B và Task 006.

---

## 3. Vị trí & thiết kế 3 NPC tại `STARTING_CITY`

| ID | Tên & Vai trò | Tọa độ `(X, Y, Z)` | Hướng quay (`rotationY`) | Bán kính tương tác / collider | Đặc điểm mô hình 3D & IDLE animation |
| --- | --- | --- | --- | --- | --- |
| `npc_aether_guide` | **Aether Guide** (`GUIDE` — Hướng Dẫn Tân Thủ) | `(3.4, 0.0, -4.2)` | `-2.26 rad` (hướng Tây Nam về spawn `(0, 0, -7)`) | `3.6m` / `0.42m` | Áo choàng xanh thiên thanh + trắng ngà, vòng đầu vàng, tóc xanh bạc, cầm **Trượng Tinh Thể Aether** phát sáng; thở nhịp nhàng, nghiêng đầu, vung tay nhẹ & tinh thể chỉ thị xoay trên đầu. |
| `npc_blacksmith` | **Blacksmith** (`BLACKSMITH` — Thợ Rèn Lò Aether) | `(13.4, 0.0, -10.8)` | `-1.57 rad` (hướng Tây về Sanctuary Plaza, đứng trước `apothecary_forge`) | `3.6m` / `0.44m` | Dáng vai rộng, áo đỏ nâu + **tạp dề da**, giáp vai thép, băng trán thợ rèn + râu, cầm **Búa Rèn** tay phải; nhịp thở chắc, lắc nhẹ tay cầm búa & biểu tượng hổ phách trên đầu. |
| `npc_scholar` | **Scholar** (`SCHOLAR` — Học Giả Thư Viện Ma Thuật) | `(-17.4, 0.0, 3.4)` | `+1.73 rad` (hướng Đông-Đông Nam dọc đại lộ, đứng trước `arcane_library`) | `3.6m` / `0.42m` | Áo choàng tím chàm viền vàng, áo choàng lưng + **mũ pháp sư chóp nhọn**, **Sách Phép Ma Thuật bay lơ lửng** có vòng rune phát sáng bên tay trái; sách bay nhấp nhô & xoay liên tục trong IDLE. |

Tất cả 3 vị trí đều đã kiểm tra thực tế trên bản đồ `StartingCityBuilder`:
- Không chồng lấn công trình, đèn đường, bồn hoa, đài phun nước hay điểm spawn `(0, 0, -7)`.
- Cách điểm spawn hợp lý (`Aether Guide` cách `4.40m` nên nhìn thấy ngay khi vào game nhưng không tự bật prompt ở spawn).
- Có `CylinderCollider` riêng nên nhân vật không đi xuyên qua thân NPC.

---

## 4. Ảnh chụp bằng chứng thực tế (`docs/evidence/task006/`)

### Góc nhìn spawn & NPC 01 — Aether Guide
![Spawn & Aether Guide](evidence/task006/01_spawn_aether_guide_view.png)

### Prompt tương tác (`Press E to interact`) — Aether Guide
![Aether Guide Prompt](evidence/task006/02_aether_guide_prompt.png)

### Giao diện hội thoại MMORPG (Root Node) — Aether Guide
![Aether Guide Dialogue Root](evidence/task006/03_aether_guide_dialogue.png)

### Chuyển nhánh hội thoại & nút quay lại — Aether Guide
![Aether Guide Dialogue Branch](evidence/task006/04_aether_guide_branch.png)

### NPC 02 — Blacksmith trước xưởng rèn + Prompt tương tác
![Blacksmith NPC](evidence/task006/05_blacksmith_npc.png)

### Giao diện hội thoại — Blacksmith (Nhánh Vũ khí)
![Blacksmith Dialogue](evidence/task006/06_blacksmith_dialogue.png)

### NPC 03 — Scholar trước Thư Viện Ma Thuật + Prompt tương tác
![Scholar NPC](evidence/task006/07_scholar_npc.png)

### Giao diện hội thoại — Scholar (Nhánh Dungeon Floor 1)
![Scholar Dialogue](evidence/task006/08_scholar_dialogue.png)

---

## 5. Kết quả kiểm thử

### A. Kiểm thử Build & Typecheck (Mục 10F)
Lệnh đã chạy thực tế tại `C:\Projects\INFINITE-REALM-ONLINE`:
- `npm run typecheck` -> **PASS** (exit code `0`, cả 4 workspace `@infinite-realm/shared`, `@infinite-realm/api`, `@infinite-realm/realtime`, `@infinite-realm/web`).
- `npm run build` -> **PASS** (exit code `0`, Vite `8.4.6` production build hoàn tất trong `1.47s`, `3261` modules transformed).

### B. Kiểm thử Unit & Vòng đời Babylon NullEngine (`verify_npc_unit.mjs`)
| Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| --- | --- | --- |
| Tải đúng 3 NPC tại tọa độ cấu hình với ID duy nhất | **PASS** | `npc_aether_guide`, `npc_blacksmith`, `npc_scholar` (`88` mesh, `3` collider) |
| Gọi `loadNPCsForMap` lần 2 không tạo duplicate mesh/collider | **PASS** | Số mesh giữ nguyên `88`, số collider giữ nguyên `3` |
| IDLE animation biến đổi rig thực tế theo thời gian | **PASS** | `bodyPivot.position.y`, `headPivot.rotation.y`, `indicatorPivot.rotation.y` thay đổi rõ rệt giữa `t=0` và `t=0.75s` |
| Nhiều NPC gần nhau (vùng tương tác giao nhau): chọn NPC gần nhất | **PASS** | `findNearestInteractableNPC` chọn `npc_a` tại `0.8m` vs `2.2m`, tự chuyển sang `npc_b` tại `0.6m` vs `2.4m` |
| Bỏ qua NPC đã dispose ở cả tương tác lẫn hội thoại | **PASS** | `findNearestInteractableNPC` bỏ qua `disposedB`; `dialogueMgr.openDialogue(guide)` trả về `false` sau `dispose()` |
| Không mở đồng thời hai hội thoại & không tương tác khi đang hội thoại | **PASS** | `dialogueMgr.openDialogue(smith)` trả về `false` khi đang nói chuyện với `guide`; `interactionMgr.update(...)` trả về `null` |
| `NPCManager.dispose()` dọn sạch tài nguyên | **PASS** | Sau `dispose()`: `0` active NPC, `0` NPC mesh, `0` NPC material, `0` NPC collider |

### C. Kiểm thử thực tế End-to-End trên Chrome GPU (`verify_task006_e2e.mjs`)
| Nhóm | Hạng mục kiểm thử | Kết quả | Ghi chú đo thực tế |
| --- | --- | --- | --- |
| **A. NPC** | Cả 3 NPC xuất hiện đúng vị trí, đúng tên, mô hình phân biệt, có IDLE animation | **PASS** | `Active NPCs = 3`, xác minh hình ảnh trực quan trong 8 ảnh chụp |
| **B. Interaction** | Đi vào phạm vi: hiện prompt (`Press E to interact`); đi ra ngoài: ẩn prompt | **PASS** | Xác minh trên cả 3 NPC + đi ra/vào vùng Aether Guide |
| **B. Interaction** | Nhấn `E` mở đúng hội thoại; giữ phím `E` (autoRepeat 6 lần) không kích hoạt lặp | **PASS** | Hội thoại giữ nguyên ổn định, không nhấp nháy hay đóng/mở lặp |
| **C. Dialogue** | Đúng nội dung riêng của cả 3 NPC, chuyển node đa nhánh, quay lại root, đóng bằng `Escape` / nút `Đóng` / chọn `Tạm biệt` | **PASS** | Đã kiểm chứng cả 3 cách đóng (`Escape` ở Guide, `END_DIALOGUE` ở Blacksmith, nút `Đóng` ở Scholar) |
| **D. Player** | Khóa movement & jump khi hội thoại mở (`W` + `Space` 550ms -> vị trí không đổi `< 0.02m`, `IDLE`) | **PASS** | Nhân vật đứng yên hoàn toàn trong suốt hội thoại |
| **D. Player** | Camera vẫn xoay bình thường khi hội thoại mở | **PASS** | Kéo chuột phần trên viewport thay đổi `alpha` trơn tru |
| **D. Player** | Mở khóa điều khiển sau khi đóng hội thoại, không kẹt phím, di chuyển bình thường | **PASS** | `speed = 0.00` sau khi đóng, đi `S` dịch chuyển `> 0.6m` ngay lập tức |
| **E. Regression** | Spawn, Walk, Run, Jump, 5 animation states (`IDLE/WALK/RUN/JUMP/FALL`) | **PASS** | Đủ cả 5 trạng thái |
| **E. Regression** | Collision (đài phun nước `(0,2)`), chuyển đổi 4 zone, Dungeon Gate prompt | **PASS** | Chặn tại `z = -1.10`; 4/4 zone khớp; Dungeon Gate prompt hiển thị đúng |
| **E. Console** | Không có lỗi trong Browser Console hoặc Page Exception | **PASS** | `consoleErrors: 0`, `pageErrors: 0` |

---

## 6. Hiệu năng trước / sau Task 006 (Chrome GPU D3D11)

| Chỉ số | Trước Task 006 (Task 005-B baseline) | Sau Task 006 (3 NPC + Interaction + Dialogue) | Chênh lệch |
| --- | --- | --- | --- |
| **GPU Renderer** | ANGLE Intel(R) UHD Graphics D3D11 | ANGLE Intel(R) UHD Graphics D3D11 | Không đổi |
| **FPS trung bình** | `144.0 FPS` | `144.4 FPS` | `+0.4 FPS` (không suy giảm) |
| **FPS thấp nhất / cao nhất** | `144 / 145 FPS` | `143 / 146 FPS` | Ổn định |
| **Số Mesh trong Scene** | `401` | `489` | `+88` mesh (3 NPC dùng chung 19 `StandardMaterial`) |
| **Số Collider** | `105` | `108` | `+3` cylinder collider cho 3 NPC |
| **JS Heap trung bình** | `105.52 MB` | `111.52 MB` | `+6.00 MB` |
| **Console Errors** | `0` | `0` | `0` |

---

## 7. Giới hạn còn tồn tại

1. **Mô hình 3D NPC hiện ở mức Procedural Anime Fantasy Prototype:** Được dựng từ procedural mesh với tỷ lệ nhân vật, trang phục, phụ kiện và animation IDLE riêng cho từng vai trò, chưa phải model GLB/GLTF high-poly có rigging xương sản xuất. Tuy nhiên toàn bộ đã được bọc sau interface `INPCModel` và `NPCEntity.attachModel()` để thay bằng file `.glb/.gltf` về sau mà không sửa `NPCManager`.
2. **NPC chạy hoàn toàn phía client:** Đã chuẩn bị interface `INPCNetworkSyncAdapter`, chưa đồng bộ trạng thái NPC qua Colyseus server (đúng giới hạn phạm vi Task 006).
3. **Chưa có tính năng gameplay mở rộng:** Chưa triển khai Quest System, Shop System, Crafting, Inventory, Combat hay NPC AI tuần tra (đúng giới hạn Mục 12).
4. **Camera gần tường công trình:** Khi người chơi đứng trước Blacksmith hoặc Scholar (cạnh `apothecary_forge` / `arcane_library`) và tự xoay camera ra phía sau lưng NPC xuyên qua tường nhà, camera hiện chỉ chống xuyên mặt đất (`GroundPhysics`), chưa có raycast camera collision với tường nhà (giới hạn có từ Task 004/005, ngoài phạm vi thay đổi camera của Task 006).

---

## 8. Kết luận

Toàn bộ yêu cầu của **Task 006 — NPC & Interaction Framework** đã được triển khai đúng kiến trúc, kiểm thử thực tế trên cả unit test (`Babylon NullEngine`) lẫn trình duyệt GPU Chrome (`144.4 FPS`, `0` lỗi console), không phá vỡ các hệ thống Task 003/004/005/005-B.

**Dừng lại và chờ Game Director nghiệm thu Task 006.**
