# TASK 019-B-P — CHARACTER RENDERING PERFORMANCE AUDIT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày kiểm toán:** 2026-12-30
- **Baseline Commit:** `ca0bfee129761ae5437bb6dc23f11cd31dd8c538`
- **Bằng chứng đo nền trước tối ưu:** [`docs/evidence/task019bp/benchmark-before.json`](./evidence/task019bp/benchmark-before.json) & [`docs/evidence/task019bp/benchmark-before.log`](./evidence/task019bp/benchmark-before.log)
- **Môi trường đo thực tế:** Windows 11, Chrome GPU (`--headless=new --use-gl=angle --use-angle=d3d11 --enable-webgl`), `1366×768`, **30s warmup + 30s steady-state** mỗi kịch bản.

---

## 1. Tóm tắt số liệu đo nền thực tế (BEFORE Optimization)

| Kịch bản (`30s` warmup + `30s` đo ổn định) | Avg FPS | 1% Low FPS | Avg Frame (ms) | Draw Calls / Frame | Meshes (Active) | Shadow Casters | Skeletons (`prep/f`) | AnimGroups (`playing`) | Textures | JS Heap (MB) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1 Player** (1 Local) | **32.1** | **18.6** | 31.13 | **658.9** | 666 (`478.9`) | **314** | 3 (`3.0`) | 11 (`1.0`) | 19 | 272.59 |
| **2 Players** (1L + 1R NEAR 6/6) | **25.2** | **16.7** | 39.68 | **960.9** | 822 (`634.9`) | **469** | 6 (`6.0`) | 22 (`2.0`) | 23 | 328.34 |
| **6 Players** (1L + 5R NEAR) | **12.8** | **7.9** | 78.39 | **2,057.0** | 1,390 (`1,203.0`) | **1,033** | 18 (`18.0`) | 66 (`6.0`) | 39 | 619.22 |
| **11 Players** (1L + 10R mix) | **7.2** | **4.3** | 139.30 | **3,433.7** | 2,100 (`1,913.1`) | **1,738** | 33 (`33.0`) | 121 (`10.1`) | 59 | 940.87 |

**Phân tích biên chi phí theo mỗi Remote Player trước tối ưu:**
- Mỗi Remote Player mới bổ sung **`+145` đến `+156` meshes** (`131` từ nhân vật GLB + `1` nameplate + `9–24` trang bị), **`+275` đến `+302` WebGL2 draw calls/frame** (pass chính + pass shadow), **`+155` shadow casters**, **`+3` skeletons (273 xương)** và **`+11` AnimationGroups**.
- Chi phí tăng tuyến tính quá cao (`~9.5 ms/frame` mỗi remote player) khiến 6 người chơi rơi xuống **`12.8 FPS`** (`1% low: 7.9 FPS`) và 11 người chơi rơi xuống **`7.2 FPS`** (`1% low: 4.3 FPS`).

---

## 2. Phân tích 10 thành phần trong luồng hiển thị nhân vật

### 2.1. Skinned Mesh (`anime_swordsman_player.glb` & `ModelCache.ts`) — **BOTTLENECK #1 (Nghiêm trọng nhất)**
- **Phát hiện thực tế khi đọc cấu trúc nhị phân GLB:**
  - `anime_swordsman_player.glb` chứa **3 meshes** nhưng tách thành **131 primitives** riêng biệt:
    - `Hair001.baked`: **114 primitives** dùng **cùng 1 material duy nhất (`F00_000_Hair_00_HAIR`)**, cùng parent, cùng skeleton, cùng chữ ký vertex (`JOINTS_0,NORMAL,POSITION,TEXCOORD_0,WEIGHTS_0`), `0` morph targets!
    - `Body.baked`: **7 primitives** (trong đó **4 primitives** dùng chung `M00_001_01_Body_00_SKIN`).
    - `Face.baked`: **10 primitives** (trong đó **2 primitives** dùng chung `M00_000_00_Face_00_SKIN`).
  - Trình nạp glTF của Babylon.js tạo **131 `Mesh` độc lập cho mỗi người chơi**.
  - **Chi phí thực tế:** `131` draw calls pass chính + `131` draw calls pass shadow = **`262` draw calls cho 1 nhân vật**. Với 11 người chơi, riêng tóc tiêu tốn `11 × 114 × 2 = 2,508` draw calls/frame!
- **File liên quan:** `apps/web/src/game/assets/ModelCache.ts`, `apps/web/src/game/assets/AssetLoader.ts`.
- **Phương án xử lý (không sửa file `.glb` gốc):** Tạo `ContainerMeshOptimizer.ts` chạy **1 lần duy nhất** khi `ModelCache.put()` nạp `AssetContainer`: gộp các mesh cùng `(parent, skeleton, material)` không có morph target bằng `Mesh.MergeMeshes(..., disposeSource=true, allow32BitsIndices=true)`. Giảm **`131` → `14` skinned meshes/nhân vật (giảm 9.36×)**, giữ nguyên 100% chất lượng hình ảnh pixel-identical.
- **Rủi ro gameplay:** Không. Giữ nguyên file `.glb`, `SkeletonMapping.ts`, và toàn bộ 8 socket trang bị.

### 2.2. Skeleton Update (`ModelCache.ts`, `GltfCharacterModel.ts`) — **BOTTLENECK #2 (Nghiêm trọng)**
- **Phát hiện thực tế:**
  - `anime_swordsman_player.glb` xuất 3 `skins` (`Face`, `Body`, `Hair`), mỗi skin có `91` khớp xương.
  - Kiểm tra nhị phân xác nhận **cả 3 danh sách `joints` giống nhau 100%** và **cả 3 bộ `inverseBindMatrices` (`5,824 bytes` mỗi bộ) giống nhau từng byte (`IBM0 === IBM1 === IBM2: true`)**.
  - Hiện tại mỗi nhân vật tạo **3 `Skeleton` độc lập** → 11 người chơi cập nhật **`33` skeletons (`3,003` ma trận xương + `33` texture ma trận xương động trên GPU mỗi frame)**.
- **File liên quan:** `apps/web/src/game/assets/ModelCache.ts`, `apps/web/src/game/assets/adapters/GltfCharacterModel.ts`.
- **Phương án xử lý:** Trong `ContainerMeshOptimizer.ts`, hợp nhất các `Skeleton` đồng nhất trong `AssetContainer` về **1 `Skeleton` duy nhất** trước khi `instantiateModelsToScene()`. Đồng thời bật `skeleton.doNotSyncBoundingInfo = true` để tránh duyệt 24,858 đỉnh tính lại bounding box trên CPU mỗi frame, và bỏ qua `skeleton.prepare()` ở các frame không step animation đối với Remote Player ở mức `MID`/`FAR`.
- **Rủi ro gameplay:** Không. `resolveSkeletonMap` luôn lấy `skeletons[0]` (giữ nguyên 18 bones + 8 sockets).

### 2.3. Shadow Rendering (`MapManager.ts`, `PlayerCharacter.ts`, `RemotePlayerManager.ts`, `EquipmentVisualManager.ts`) — **BOTTLENECK #3 (Nghiêm trọng)**
- **Phát hiện thực tế:**
  - `MapManager.ts` dùng `ShadowGenerator(1024, sunLight)` với `useBlurExponentialShadowMap = true; blurKernel = 12`.
  - Mọi `RemotePlayer` đăng ký **toàn bộ 131 mesh nhân vật + toàn bộ mesh trang bị** làm shadow caster không phân biệt khoảng cách hay số lượng (`1,738` shadow casters ở 11 người chơi!).
  - Ngay cả Local Player cũng đang đưa 8 mesh mắt/lông mi/miệng siêu nhỏ (`EyeWhite`, `EyeIris`, `FaceEyelash`...) vào shadow map mà không tạo điểm ảnh bóng đổ hữu ích nào.
- **File liên quan:** `apps/web/src/game/world/MapManager.ts`, `apps/web/src/game/character/PlayerCharacter.ts`, `apps/web/src/game/network/RemotePlayerManager.ts`, `apps/web/src/game/equipment/EquipmentVisualManager.ts`.
- **Phương án xử lý:**
  1. Lọc danh sách shadow caster của `GltfCharacterModel` chỉ gồm mesh tạo bóng hình khối (Body, Clothing, Hair, Face skin) — loại bỏ 8 mesh chi tiết mắt/lông mi nhỏ (giữ bóng Local Player sắc nét 100%, giảm từ 131 → 6 shadow casters/nhân vật).
  2. Xây dựng **`CharacterShadowBudgetManager`**: Local Player luôn giữ bóng đầy đủ; Remote Player chỉ được cấp bóng trong tầm `NEAR` (`≤ 15m`, có hysteresis `1.5m`), ưu tiên theo khoảng cách gần nhất với giới hạn cấu hình `maxRemoteShadowCasters = 2`. Remote ở `MID`/`FAR`/`CULLED` không đổ bóng.
- **Rủi ro gameplay:** Không. Không đổi ánh sáng môi trường (`HemisphericLight` / `DirectionalLight`).

### 2.4. AnimationGroup Update (`AnimationAssetManager.ts`, `CharacterAnimator.ts`, `RemotePlayerManager.ts`) — **BOTTLENECK #4**
- **Phát hiện thực tế:**
  - Mỗi Remote Player chạy `AnimationGroup.start()` liên tục trên `scene._activeAnimatables` ở tốc độ khung hình đầy đủ ngay cả khi ở khoảng cách `20–70m` hoặc đứng hoàn toàn ngoài frustum camera.
  - Ở `11` người chơi, `121` `AnimationGroup` tồn tại và `10–11` nhóm được Babylon đánh giá toàn bộ 91 bone channels mỗi frame.
- **File liên quan:** `apps/web/src/game/assets/AnimationAssetManager.ts`, `apps/web/src/game/assets/adapters/GltfCharacterModel.ts`, `apps/web/src/game/network/RemotePlayerManager.ts`.
- **Phương án xử lý:**
  - Giữ Local Player và Remote `NEAR` (`0–15m`) chạy mượt liên tục không giới hạn.
  - Remote `MID` (`15–35m`): chuyển sang chế độ step theo chu kỳ `1/24s` (~24 Hz) thông qua `goToFrame()` có nội suy chuyển trạng thái lập tức (không reset clip khi `WorldState` gửi lại cùng trạng thái).
  - Remote `FAR` (`35–70m`): step theo chu kỳ `1/10s` (~10 Hz).
  - Remote `CULLED`: tạm dừng hoàn toàn `AnimationGroup.pause()` (0 chi phí đánh giá kênh xương, 0 reset khi quay lại vùng nhìn).
- **Rủi ro gameplay:** Thấp — cần kiểm tra kỹ chuyển tiếp mọi trạng thái `IDLE/WALK/RUN/JUMP/FALL/ATTACK/HURT/DEAD` và khôi phục ngay lập tức khi quay lại `NEAR`.

### 2.5. Material & Texture (`EquipmentVisualManager.ts`, `MaterialManager.ts`, `ModelCache.ts`) — **BOTTLENECK #5**
- **Phát hiện thực tế:**
  - `ModelCache` chia sẻ tốt 14 PBR materials và 17 textures của nhân vật GLB.
  - Tuy nhiên `EquipmentVisualManager.ts:39` dùng `private readonly materialCache = new Map(...)` **riêng cho từng instance**. Với 10 Remote Players mặc giáp/vũ khí, cảnh phát sinh thêm `+58` bản sao `PBRMetallicRoughnessMaterial` trùng lặp (`123 → 181` materials ở 11 người chơi), tăng shader state switches.
- **File liên quan:** `apps/web/src/game/equipment/EquipmentVisualManager.ts`, `apps/web/src/game/assets/MaterialManager.ts`.
- **Phương án xử lý:** Chia sẻ material trang bị PBR thông qua `assetLoader.materialManager.getOrCreatePbrMaterial(...)` khi có `assetLoader` (chỉ tạo cache cục bộ nếu không truyền `assetLoader`), đảm bảo không tăng số material theo số lượng người chơi và giữ `0` leak khi dispose.
- **Rủi ro gameplay:** Không. Giữ nguyên hiển thị 6/6 slot trang bị và `attachedVisualSlots`.

### 2.6. Nameplate DynamicTexture (`RemotePlayerManager.ts`) — **BOTTLENECK #6**
- **Phát hiện thực tế:**
  - Mỗi Remote Player tạo 1 `DynamicTexture(320×64)` + `StandardMaterial` + Billboard `Plane` luôn bật ngay cả khi ở xa `35–70m` hoặc ngoài frustum.
  - Mỗi nameplate tiêu tốn 1 draw call alpha-blended + cập nhật ma trận billboard mỗi frame.
- **File liên quan:** `apps/web/src/game/network/RemotePlayerManager.ts`.
- **Phương án xử lý:** Tắt hiển thị nameplate (`nameplate.setEnabled(false)`) ở mức `FAR` (`35–70m`) và `CULLED`; giữ nguyên hiển thị sắc nét ở `NEAR` và `MID`, vẽ lại canvas chỉ khi `name` hoặc `level` thay đổi.
- **Rủi ro gameplay:** Không.

### 2.7. Equipment Attachment (`EquipmentVisualManager.ts`, `GltfCharacterModel.ts`)
- **Phát hiện thực tế:**
  - `weapon_aether_broadsword` chia sẻ `AssetContainer` qua `ModelCache` (tốt, `5` meshes/kiếm).
  - Các slot giáp/phụ kiện (`HELMET`: 4 meshes, `CHEST`: 4 meshes, `GLOVES`: 4 meshes, `BOOTS`: 4 meshes, `ACCESSORY`: 2 meshes) gắn trực tiếp vào bone sockets và đều được đẩy vào `shadowGenerator`.
- **Phương án xử lý:** Chỉ đẩy vũ khí (và giáp thân nếu thuộc ngân sách bóng `NEAR`) vào `CharacterShadowBudgetManager`, không đẩy các chi tiết nhỏ (nhẫn/vòng cổ/găng/giày/vương miện) của Remote Player vào shadow map; tắt bóng toàn bộ trang bị Remote ngoài ngân sách.

### 2.8. Remote Player Update & WorldStateRenderer (`GameEngine.ts`, `WorldStateRenderer.ts`, `RemotePlayerManager.ts`) — **BOTTLENECK #7**
- **Phát hiện thực tế:**
  - `GameEngine.ts:978` gọi `this.worldStateRenderer.syncFromWorldState(worldSnap, sid, nextDungeonId)` **mỗi frame render** ngay cả khi `worldSnap` không thay đổi (chỉ cập nhật ở 20 Hz từ Colyseus), tạo mảng tạm `remoteList[]` và `Set` mới ở 60+ Hz.
  - `RemotePlayerManager.update(dt)` nội suy và cập nhật `CharacterAnimator` cho mọi người chơi bất kể khoảng cách và frustum.
- **File liên quan:** `apps/web/src/game/engine/GameEngine.ts`, `apps/web/src/game/network/WorldStateRenderer.ts`, `apps/web/src/game/network/RemotePlayerManager.ts`.
- **Phương án xử lý:**
  - Chỉ gọi `syncFromWorldState` khi tham chiếu `worldSnap` hoặc `nextDungeonId` thực sự thay đổi (tránh làm lại 3× công việc không cần thiết mỗi giây).
  - Tích hợp `RemoteCharacterLODController` vào `RemotePlayerManager.update(...)` để bỏ qua hoàn toàn cập nhật hình ảnh/animation cho các entity `CULLED`.

### 2.9. Frustum Visibility (`ThirdPersonCamera.ts`, `RemotePlayerManager.ts`) — **BOTTLENECK #8**
- **Phát hiện thực tế:**
  - Không có tầng kiểm tra frustum ở cấp entity cho Remote Players: nhân vật đứng sau lưng camera vẫn chạy đầy đủ `AnimationGroup`, `skeleton.prepare()`, nội suy và shadow pass.
- **File liên quan:** `apps/web/src/game/network/RemotePlayerManager.ts`, `apps/web/src/game/camera/ThirdPersonCamera.ts`.
- **Phương án xử lý:** Kiểm tra `scene.activeCamera.isInFrustum(boundingSphere)` (với bán kính bao an toàn `2.2m` quanh tâm nhân vật để tránh cắt nhầm ở mép màn hình) + khoảng cách `> farMaxDistance (70m)` để chuyển sang `CULLED`, khôi phục tức thì khi quay camera trở lại.

### 2.10. Babylon Render Loop & Engine Configuration (`GameEngine.ts`) — **BOTTLENECK #9**
- **Phát hiện thực tế:**
  - `GameEngine.ts:204` bật `preserveDrawingBuffer: true` mặc dù không có lệnh `canvas.toDataURL()` nào trong toàn bộ `apps/web/src/` — cờ này ép ANGLE D3D11 sao chép toàn bộ framebuffer mỗi frame.
  - `scene.skipPointerMovePicking` đang để mặc định `false`, khiến Babylon duyệt danh sách mesh khi di chuyển chuột.
  - `GameEngine.ts:1080` phát đồng loạt `7` React/Zustand callbacks ở `20 Hz` kể cả khi Inventory/Equipment/Quest/Dungeon không thay đổi, tăng áp lực GC (`JS Heap` lên tới `941 MB` ở 11 players).
- **File liên quan:** `apps/web/src/game/engine/GameEngine.ts`.
- **Phương án xử lý:**
  - Tắt `preserveDrawingBuffer: false` trên `GameEngine` (CDP `Page.captureScreenshot` đọc từ compositor nên hoàn toàn không bị ảnh hưởng).
  - Đặt `scene.skipPointerMovePicking = true` (gameplay dùng `InputManager` + `GroundPhysics`, không dùng pointer-move raypick).
  - Giữ nguyên tần suất telemetry `20 Hz` nhưng tránh gọi dư thừa `syncFromWorldState` khi snapshot trùng tham chiếu.

---

## 3. Dự báo tác động tối ưu hóa

| Tối ưu hóa | Tác động trực tiếp | Rủi ro |
| --- | --- | :---: |
| `ContainerMeshOptimizer`: Gộp 114 Hair + 4 Body + 2 Face primitives → `14` meshes | Giảm **`-89%`** mesh & draw calls của mỗi nhân vật (`131 → 14`) | Rất thấp (pixel-identical) |
| `ContainerMeshOptimizer`: Hợp nhất 3 duplicate 91-bone skeletons → `1` skeleton | Giảm **`-67%`** skeleton prepares & GPU bone textures | Rất thấp (IBM giống nhau từng byte) |
| `CharacterShadowBudgetManager` + lọc mesh tạo bóng | Giảm shadow casters từ `314 → ~189` (1P) và `1,738 → ~201` (11P) | Thấp (giữ bóng Local 100%) |
| `RemoteCharacterLOD` (`NEAR`/`MID`/`FAR`/`CULLED`) + Animation & Skeleton throttling | Giảm animation/skeleton/nameplate cost ở `MID`/`FAR`/`CULLED` | Thấp (có hysteresis 1.5m) |
| Shared Equipment PBR Materials + `preserveDrawingBuffer: false` + `skipPointerMovePicking = true` + deduplicate `syncFromWorldState` | Giảm material switches, framebuffer blit & CPU overhead | Rất thấp |
