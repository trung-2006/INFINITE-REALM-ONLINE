# TASK 004 — BÁO CÁO TRIỂN KHAI & KIỂM THỬ THIRD-PERSON CHARACTER CONTROLLER

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày hoàn thành:** 2026-12-29
- **Stack:** React 19 + TypeScript + Vite 8 + Babylon.js 9 + Zustand 5
- **Phạm vi:** Prototype gameplay đầu tiên — hệ thống nhân vật 3D góc nhìn thứ ba (Third-Person Character Controller), camera theo dõi, animation 5 trạng thái, vật lý trọng lực/nhảy và giao diện game toàn màn hình. Không triển khai multiplayer movement, inventory, skill, combat, database hay authentication.

---

## 1. Các file được tạo và sửa

### File tạo mới (`apps/web/src/`)
| File | Vai trò |
| --- | --- |
| `apps/web/src/game/engine/GameEngine.ts` | Khởi tạo duy nhất 1 Babylon `Engine`, 1 `Scene`, 1 render loop; quản lý `resize`, telemetry throttled (~20Hz) lên Zustand và `dispose()` đầy đủ khi unmount |
| `apps/web/src/game/scene/WorldScene.ts` | Dựng môi trường Anime Fantasy nhẹ (Sanctuary Plaza, nền cỏ/ô lưới procedural bằng `DynamicTexture`, 4 trụ rune + tinh thể bay, 2 bậc đá có thể nhảy lên, ánh sáng + đổ bóng `ShadowGenerator`) |
| `apps/web/src/game/camera/ThirdPersonCamera.ts` | `ArcRotateCamera` theo dõi nhân vật, xoay bằng chuột, giới hạn góc dọc/khoảng cách, chống xuyên mặt đất cơ bản, điều chỉnh độ nhạy chuột, vô hiệu hóa bàn phím mặc định của camera |
| `apps/web/src/game/character/CharacterConfig.ts` | Cấu hình TypeScript đầy đủ (`walkSpeed`, `runSpeed`, `jumpVelocity`, `gravity`, `rotationSpeed`, giới hạn camera, cấu trúc `modelType: "procedural" \| "gltf"` sẵn cho GLB/GLTF) |
| `apps/web/src/game/character/PlayerCharacter.ts` | Tách biệt hoàn toàn model 3D khỏi controller qua interface `ICharacterModel`; gồm `ProceduralAnimeCharacterModel` (đầu, tóc mái, đuôi tóc, mắt, cổ, thân, giáp vai, áo choàng, 2 tay + khuỷu, 2 chân + đầu gối + ủng) và hàm `attachModel()` để thay bằng GLB/GLTF sau này |
| `apps/web/src/game/character/CharacterAnimator.ts` | State machine 5 trạng thái (`IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`), nội suy mượt transform tay/chân/thân/đầu/áo choàng theo thời gian và hỗ trợ sẵn `AnimationGroup` khi gắn model GLB |
| `apps/web/src/game/character/CharacterController.ts` | Di chuyển theo hướng camera, chuẩn hóa chuyển động chéo, xoay nhân vật mượt theo hướng đi, tách tốc độ đi bộ/chạy nhanh, nhảy 1 lần khi tiếp đất, gọi `GroundPhysics` và `CharacterAnimator` |
| `apps/web/src/game/input/InputManager.ts` | Quản lý bàn phím WASD/Shift/Space không trùng lặp listener; `Space` edge-triggered (`consumeJumpPress()`); tự động `resetAll()` khi `window.blur`, `visibilitychange`, hoặc `focusin` vào ô input |
| `apps/web/src/game/physics/GroundPhysics.ts` | Tích phân trọng lực, giới hạn tốc độ rơi tối đa, kiểm tra độ cao mặt đất & bậc đá, chống rơi xuyên đất và giới hạn bán kính vùng chơi |
| `apps/web/src/components/GameCanvas.tsx` | Component React mỏng chỉ mount `<canvas>` và gọi `GameEngine` (không chứa logic điều khiển); đồng bộ `mouseSensitivity` và `dispose()` sạch khi unmount |
| `apps/web/src/components/GameHUD.tsx` | Giao diện game nổi trên nền 3D toàn màn hình: huy hiệu tên game, hướng dẫn phím `WASD/Shift/Space/Mouse` sáng theo phím bấm thực tế, FPS, badge trạng thái animation, nút bật/tắt Debug và thanh chỉnh độ nhạy chuột |
| `apps/web/src/stores/useGameStore.ts` | Zustand store mở rộng lưu `engineStatus`, `sceneInfo`, `debugEnabled`, `mouseSensitivity` và `telemetry` gameplay |

### File chỉnh sửa (giữ nguyên toàn bộ code Task 003)
| File | Thay đổi & lý do |
| --- | --- |
| `apps/web/src/store/useGameStore.ts` | Chuyển thành re-export từ `../stores/useGameStore` để giữ tương thích 100% với `BabylonScene.tsx` từ Task 003 đồng thời đáp ứng đúng thư mục `stores/` của Task 004 |
| `apps/web/src/App.tsx` | Chuyển màn hình chính sang viewport 3D toàn màn hình (`GameCanvas` + `GameHUD`), giữ nguyên luồng chuyển sang `MultiplayerTestPanel` (`#mp-test`) từ Task 003-A |
| `apps/web/src/index.css` | Bổ sung giao diện Anime Fantasy HUD toàn màn hình (`100vw × 100vh`) và giữ nguyên style của `MultiplayerTestPanel` |
| `docs/DEVELOPMENT_STATUS.md` | Cập nhật trạng thái Task 003 (Hoàn thành) và Task 004 (Chờ phê duyệt) |

> **Điều chỉnh cấu trúc so với gợi ý:** Thư mục `apps/web/src/store/` (số ít) từ Task 003 vẫn được giữ dưới dạng re-export sang `apps/web/src/stores/` (số nhiều) để không xóa hoặc làm vỡ file Task 003 (`BabylonScene.tsx`).

---

## 2. Kiến trúc Character Controller

Toàn bộ logic gameplay nằm trong `apps/web/src/game/`, tách biệt hoàn toàn với React:

```text
GameCanvas (React mount only)
  └── GameEngine (1 Engine, 1 Scene, 1 Render Loop, 1 Resize Listener)
        ├── InputManager        → Đọc WASD / Shift / Space (edge-triggered) + reset khi blur/focusin
        ├── GroundPhysics       → Trọng lực, độ cao mặt đất/bậc đá, giới hạn vùng chơi
        ├── WorldScene          → Môi trường Sanctuary Plaza, ánh sáng, đổ bóng
        ├── PlayerCharacter     → Root TransformNode + ICharacterModel (tách rời để swap GLB/GLTF)
        ├── ThirdPersonCamera   → ArcRotateCamera theo dõi nhân vật + chống xuyên đất
        └── CharacterController → Kết hợp Input + CameraForward/Right + Physics + CharacterAnimator
```

- **Tách Model khỏi Controller:** `CharacterController` chỉ thao tác vị trí (`rootNode`) và góc xoay (`visualRoot.rotation.y`) trên `PlayerCharacter`, không phụ thuộc vào mesh cụ thể.
- **Sẵn sàng thay GLB/GLTF:** Interface `ICharacterModel` định nghĩa `visualRoot`, `rig?` (cho procedural) và `animationGroups?` (cho GLB/GLTF). Khi tích hợp model GLB trong tương lai, chỉ cần nạp asset rồi gọi `playerCharacter.attachModel(gltfModel)` mà không sửa `CharacterController`.

---

## 3. Cách xử lý Camera (`ThirdPersonCamera.ts`)

- Dùng `ArcRotateCamera` đặt sau lưng nhân vật (`alpha = -π/2`, `beta = 1.15 rad`, `radius = 7.2`).
- **Tách biệt với WASD:** Gỡ bỏ `ArcRotateCameraKeyboardMoveInput` và đặt `panningSensibility = 0` để phím mũi tên/kéo chuột phải không làm lệch tâm hoặc tranh chấp input với nhân vật.
- **Theo dõi mượt:** Mỗi frame nội suy `currentTarget` theo `(x, y + 1.5, z)` bằng công thức không phụ thuộc FPS `1 - exp(-14 * dt)`.
- **Giới hạn góc & khoảng cách:** `lowerBetaLimit = 0.28`, `upperBetaLimit = π/2 + 0.12`, `lowerRadiusLimit = 3.2`, `upperRadiusLimit = 14.0`.
- **Chống xuyên mặt đất cơ bản:** Tính tọa độ thế giới `camY = target.y + radius * cos(beta)` và so với độ cao bề mặt `surfaceY + 0.45`; nếu camera hạ thấp hơn ngưỡng an toàn sẽ tự động kẹp `beta` lên trên.
- **Độ nhạy chuột:** `angularSensibilityX/Y = 550 / mouseSensitivity`, điều chỉnh trực tiếp qua thanh trượt trong Debug Panel (`0.4x – 2.5x`).
- **Hướng di chuyển theo camera:** Chiếu vector `(target - camera.position)` lên mặt phẳng `XZ` chuẩn hóa làm `forward`, và `Cross(Up, forward)` làm `right` (hệ tọa độ tay trái của Babylon.js).

---

## 4. Cách xử lý Animation (`CharacterAnimator.ts`)

- **5 trạng thái:** `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`.
- **Quy tắc chuyển trạng thái:**
  - `!isGrounded && verticalVelocity > 0.25` → `JUMP`
  - `!isGrounded && verticalVelocity <= 0.25` → `FALL`
  - `isGrounded && horizontalSpeed < 0.15` → `IDLE`
  - `isGrounded && isRunning && horizontalSpeed >= walkSpeed * 1.08` → `RUN`
  - Còn lại → `WALK`
- **Procedural animation tay/chân/thân/áo choàng:** Dùng bộ giảm chấn mượt `damp(current, target, 14, dt)` trên 12 khớp pivot (`pelvis`, `torso`, `head`, `cape`, 2 vai, 2 khuỷu tay, 2 hông, 2 đầu gối):
  - `IDLE`: nhịp thở nhẹ trên pelvis/ngực, tay đung đưa nhẹ, áo choàng phấp phới.
  - `WALK`: đánh tay chân đối xứng theo vận tốc, gập gối/khuỷu tự nhiên, xoay thân nhẹ.
  - `RUN`: nghiêng thân về trước, biên độ và tần số đánh tay chân lớn hơn, khuỷu gập mạnh, áo choàng bay ngược về sau.
  - `JUMP`: dáng bật lên (1 gối co, 1 chân duỗi, 2 tay nâng).
  - `FALL`: dáng rơi giữ thăng bằng (2 tay dang nhẹ, áo choàng tung cao).
- Khi gắn model GLB có `animationGroups`, `CharacterAnimator` tự động chuyển nhánh sang bật/tắt `AnimationGroup` theo đúng tên trạng thái.

---

## 5. Cách xử lý Trọng lực và Nhảy (`GroundPhysics.ts` + `CharacterController.ts`)

- **Thông số:** `walkSpeed = 4.8 m/s`, `runSpeed = 8.6 m/s`, `jumpVelocity = 8.5 m/s`, `gravity = -22.0 m/s²`, `maxFallSpeed = -30.0 m/s`.
- **Nhảy không spam giữa không trung:** `InputManager` chỉ xếp hàng nhảy trên sự kiện `keydown` không lặp (`!event.repeat`). `CharacterController` tiêu thụ cờ nhảy mỗi frame bằng `consumeJumpPress()` và chỉ kích hoạt khi `isGrounded === true`; mọi lần nhấn `Space` trên không đều bị bỏ qua.
- **Chống rơi xuyên đất:** Giới hạn `dt <= 0.05s` để tránh xuyên sàn khi tụt FPS/chuyển tab; `GroundPhysics.stepVertical()` luôn kẹp `y >= groundHeight`, đặt `verticalVelocity = 0` và `isGrounded = true` ngay khi tiếp đất.

---

## 6. Các phím điều khiển

| Phím | Chức năng |
| --- | --- |
| `W` | Di chuyển phía trước (theo hướng camera) |
| `S` | Di chuyển phía sau (theo hướng camera) |
| `A` | Di chuyển sang trái (theo hướng camera) |
| `D` | Di chuyển sang phải (theo hướng camera) |
| `Shift` | Giữ để chạy nhanh (`8.6 m/s` thay vì `4.8 m/s`) |
| `Space` | Nhảy (chỉ khi đang tiếp đất) |
| `Mouse Drag` | Kéo chuột để xoay camera quanh nhân vật |
| `Mouse Wheel` | Cuộn chuột để thu phóng khoảng cách camera |

---

## 7. Kết quả từng bài kiểm thử

Tất cả kiểm thử được chạy thực tế trên `http://localhost:5173` (viewport `1280×800`, 3 server `3001`/`2567`/`5173` đang chạy) và bằng lệnh CLI.

### 13 hạng mục bắt buộc

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng đo thực tế |
| --- | --- | --- | --- |
| 1 | Scene khởi tạo không lỗi | **PASS** | `debug-engine-status: READY`, `debug-meshes: 40`, `hud-fps: 16–33 FPS` (trong webview phần mềm), `0` console error |
| 2 | Nhân vật xuất hiện đúng vị trí | **PASS** | Spawn tại `Position: 0.00, 0.00, 0.00`, `Facing Yaw: 0.0°`, `Grounded: YES`, `Animation: IDLE` |
| 3 | WASD hoạt động | **PASS** | `W` tăng `+Z` (`0.00 → 2.68`), `S` giảm `-Z` (`13.11 → 12.25`), `A` giảm `-X` (`1.19 → -1.08`), `D` tăng `+X` |
| 4 | Nhân vật xoay đúng hướng | **PASS** | `W`: `0.0°`, `W+D`: `44.4°`, `A`: `270.4°`, `S`: `190.0°`; sau xoay camera `α=0.36`, `W` xoay đúng `249.1°` |
| 5 | Shift tăng tốc độ | **PASS** | Đi bộ `W`: `4.80 m/s` (`WALK`); giữ `Shift+W`: `8.60 m/s` (`Sprint: RUN`, `Animation: RUN`) |
| 6 | Space nhảy | **PASS** | Sau nhấn `Space`: `y = 0.22 m → đỉnh 1.41 m`, `vy = 7.89 m/s`, `Grounded: NO`, `Animation: JUMP` |
| 7 | Không thể nhảy liên tục giữa không trung | **PASS** | Nhấn `Space` thêm 2 lần khi đang ở `y = 1.41 m`: không có xung lực lên mới, nhân vật tiếp tục rơi xuống `y = 0.88 m`, `vy = -4.59 m/s` (`FALL`) |
| 8 | Nhân vật tiếp đất đúng | **PASS** | Hạ cánh sạch về `y = 0.00`, `vy = 0.00 m/s`, `Grounded: YES`, `Animation: IDLE`; không xuyên đất |
| 9 | Camera theo nhân vật | **PASS** | Nhân vật luôn nằm ở tâm khung hình sau khi chạy/đi hơn `12 m` khỏi điểm spawn |
| 10 | Camera xoay bằng chuột | **PASS** | Kéo chuột đổi camera từ `α:-1.57 β:1.15` sang `α:0.36 β:1.41` (và `α:0.92 β:1.25`); slider độ nhạy `1.0x → 1.8x → 1.5x` hoạt động; nhấn `W` đi đúng theo hướng camera mới (`ΔX=-3.28, ΔZ=-1.25`) |
| 11 | Animation chuyển trạng thái | **PASS** | Quan sát đủ cả 5 trạng thái: `IDLE` → `WALK` → `RUN` → `JUMP` → `FALL` → `IDLE`; ảnh chụp xác nhận chuyển động tay/chân/áo choàng rõ ràng |
| 12 | Không có lỗi nghiêm trọng trong browser console | **PASS** | `0` console errors qua toàn bộ các bước kiểm thử |
| 13 | Build và typecheck thành công | **PASS** | `npm run typecheck` exit `0`; `npm run build` exit `0` trên cả 4 workspaces (`shared`, `api`, `realtime`, `web`) |

### 4 hạng mục kiểm thử bổ sung + Debug UI

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng đo thực tế |
| --- | --- | --- | --- |
| 14 | Cửa sổ mất focus rồi lấy lại focus | **PASS (focusin + recovery) / UNVERIFIABLE (OS-level `window.blur` trong webview sandbox)** | Đã triển khai đủ listener `window.blur`, `visibilitychange` và `focusin`. Trong trình duyệt thử nghiệm: nhấn vào `<input>` slider khi đang giữ `W` đã dừng ngay (`4.47 m/s → 0.00 m/s`, `IDLE`), sau đó click lại canvas và giữ `W` điều khiển phục hồi (`4.64 m/s`, `WALK`). Riêng sự kiện `window.blur` cấp OS khi chuyển tab không được webview tự động phát ra nên chưa kiểm thử được trực tiếp trong harness |
| 15 | Nhấn giữ phím và thả phím | **PASS** | Giữ `W` duy trì ổn định `4.80 m/s` (`WALK`); thả phím giảm tốc mượt về `0.00 m/s` và trở về `IDLE` |
| 16 | Nhân vật di chuyển theo đường chéo | **PASS** | Giữ `W+D`: cả `X` (`0.00 → 1.19`) và `Z` (`11.92 → 13.11`) tăng đều, yaw `44.4°`, tốc độ chuẩn hóa `≤ 4.80 m/s` (không bị tăng $\sqrt{2}$ lần) |
| 17 | Đổi kích thước cửa sổ trình duyệt | **PASS** | Đổi `1280×800 → 960×600 → 1280×800`: canvas cập nhật đúng `960×600` rồi `1280×800`, `READY`, `0` lỗi |
| 18 | Nút bật/tắt chế độ Debug | **PASS** | Click `Debug: ON` → ẩn bảng telemetry (`Debug: OFF`), click lại → hiện lại (`Debug: ON`) |

---

## 8. Ảnh chụp nhân vật trong game

| Mô tả | Đường dẫn |
| --- | --- |
| Spawn góc nhìn thứ ba (IDLE) | `docs/evidence/task004-spawn-idle.png` |
| Góc 3/4 phía trước/bên (sau chỉnh đuôi tóc & mái) | `docs/evidence/task004-character-3quarter.png` |
| Chạy nhanh (`Shift + W`, trạng thái `RUN`, tốc độ `8.60 m/s`) | `docs/evidence/task004-running.png` |
| Nhảy trên không (`Space`, trạng thái `JUMP`, `vy = 7.89 m/s`) | `docs/evidence/task004-jumping.png` |

![Spawn góc nhìn thứ ba](evidence/task004-spawn-idle.png)

![Nhân vật góc 3/4](evidence/task004-character-3quarter.png)

![Trạng thái RUN](evidence/task004-running.png)

![Trạng thái JUMP](evidence/task004-jumping.png)

---

## 9. Lỗi còn tồn tại & Cảnh báo

1. **Cảnh báo kích thước bundle Vite (không chặn chạy):** `dist/assets/index-*.js` ~`7.71 MB` (`1.74 MB` gzip) do import `@babylonjs/core` theo barrel import. Sẽ tối ưu tree-shaking/code splitting ở giai đoạn tối ưu hóa.
2. **FPS trong môi trường trình duyệt tự động:** Đo ~`16–33 FPS` do webview chạy trong sandbox phần mềm (software/headless GPU rendering); trên trình duyệt desktop có GPU tăng tốc sẽ cao hơn nhiều.
3. **Kiểm thử `window.blur` cấp hệ điều hành:** Đã gắn listener `window.blur` + `visibilitychange` trong `InputManager.ts`, nhưng harness webview không phát native `window.blur` khi chuyển tab nội bộ; cần xác nhận lại khi người dùng Alt+Tab trực tiếp trên Chrome/Edge thực.
4. **Hạ tầng ngoài phạm vi Task 004:** PostgreSQL, Redis, Docker, `npm audit` (18 cảnh báo phụ thuộc trung gian) giữ nguyên theo báo cáo Task 003-A.

---

## 10. Giới hạn của model nhân vật

- **Model hiện tại là prototype hình học procedural** (`ProceduralAnimeCharacterModel`), gồm ~26 mesh cơ bản (hình cầu, trụ, hộp) phối màu theo định hướng Anime Fantasy (tóc xanh bạc có mái và đuôi tóc, mắt xanh, áo choàng đỏ tím, giáp vai bạc, thắt lưng vàng, ủng chiến binh).
- **Không phải model Anime hoàn chỉnh:** Chưa có lưới khuôn mặt chi tiết, chưa có skinned mesh, chưa có vải mềm (cloth physics), chưa có texture vẽ tay hay biểu cảm khuôn mặt.
- **Sẵn sàng nâng cấp:** Do đã tách rõ `PlayerCharacter` ↔ `ICharacterModel` và hỗ trợ `AnimationGroup` trong `CharacterAnimator`, ở task sau có thể thay bằng model `.glb`/`.gltf` miễn phí có giấy phép hợp lệ (ví dụ VRM/GLB CC0/MIT) mà không phải viết lại bộ điều khiển hay camera.

---

## 11. Kết luận

Task 004 đã hoàn thành toàn bộ hệ thống Third-Person Character Controller, Camera, 5 trạng thái Animation, vật lý trọng lực/nhảy và Anime Fantasy HUD, vượt qua build, typecheck và các bài kiểm thử chức năng thực tế trên trình duyệt với 0 lỗi console.

Đang dừng lại và chờ Game Director nghiệm thu trước khi chuyển sang Task 005.
