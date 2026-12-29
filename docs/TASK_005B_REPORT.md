# TASK 005-B — BÁO CÁO WORLD SYSTEM BUGFIX & POLISH

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử thực tế:** Windows 11, Google Chrome `159.0.0.0` GPU acceleration (`ANGLE Intel UHD Graphics Direct3D11`, `1280×800`).
- **Tuân thủ quy tắc bảo toàn:** Giữ nguyên toàn bộ Task 003, 004, 005; không thay đổi stack, không viết lại `GameEngine` hay `CharacterController`, không thêm gameplay mới.

---

## 1. Nguyên nhân từng lỗi, File đã sửa & Cách sửa

### Ưu tiên 1 — `WalkablePlatform` xuyên cạnh bên & bước lên không mượt
- **Nguyên nhân:**
  1. `GroundPhysics.defaultStepUpTolerance = 0.28m` nhỏ hơn chiều cao bước của `overlook_step1/2/deck` (`0.45m` mỗi bậc), `pond_pier` (`0.37m`), và `mystic_shrine_dais` (`0.45m`).
  2. `GroundPhysics.resolveHorizontalCollisions()` trước đây chỉ kiểm tra `boxColliders` và `cylinderColliders`, **không kiểm tra thành bên của `platforms`** khi nhân vật thấp hơn mặt platform → đi bộ vào cạnh platform bị xuyên vào phần thân ở `y = 0`.
  3. `mystic_shrine_dais` có hình trụ tròn (`r = 3.6m`) nhưng dùng AABB hình vuông nên 4 góc hơi lồi khỏi hình trụ.
- **File đã sửa:**
  - `apps/web/src/game/physics/GroundPhysics.ts`
  - `apps/web/src/game/world/builders/StartingCityBuilder.ts`
  - `apps/web/src/game/world/builders/OutdoorZoneBuilder.ts`
- **Cách sửa:**
  - Giữ nguyên `defaultStepUpTolerance = 0.28` toàn cục (không nâng tùy tiện).
  - Bổ sung cấu hình riêng có kiểm soát cho từng platform: `maxStepUp?: number` và `cylinderRadius?: number` trên `WalkablePlatform` (`overlook_*`: `maxStepUp: 0.46`; `pond_pier`: `maxStepUp: 0.38`; `mystic_shrine_dais`: `maxStepUp: 0.46, cylinderRadius: 3.6`).
  - Trong `resolveHorizontalCollisions()`: bổ sung bước chặn thành bên cho mọi `WalkablePlatform` khi `position.y + effectiveStepUp < platform.topY` (hỗ trợ cả AABB và hình trụ) → thành cao (ví dụ cạnh bên của `overlook_deck` 1.35m hoặc `overlook_step2` 0.90m khi đi từ đất `y = 0`) bị chặn cứng, tuyệt đối không xuyên.
  - Trong `stepVertical()`: khi nhân vật đủ điều kiện bước lên (`verticalVelocity <= 0 && position.y < groundHeight`), nội suy độ cao bước lên mượt ở tốc độ `9.0 m/s` với `isGrounded = true` (không giật/nhấp nháy `JUMP`/`FALL`).
  - Thu gọn `supportMargin = Math.min(radius, 0.18)` để khi rời mép platform nhân vật hạ xuống đúng cạnh hình học.

### Ưu tiên 2 — Cổng Dungeon và `playableBounds.maxZ`
- **Nguyên nhân:** `playableBounds.maxZ` trước đây là `121.5`, trong khi collider trụ cổng đá (`dungeon_pillar_W/E`) bắt đầu tại `z = 122.2`, ngưỡng portal (`dungeon_portal_threshold`) bắt đầu tại `z = 123.1`, và vách đá (`dungeon_cliff_W/E`) bắt đầu tại `z = 123.5` → nhân vật dừng sớm tại `121.5` trước khi tiếp xúc collider cổng.
- **Xác minh vật cản phía sau trước khi điều chỉnh:**
  - Cổng + trụ cổng phủ liên tục `x ∈ [-7.0, 7.0]` (`z = 122.2..126.5`).
  - Vách đá Đông/Tây phủ liên tục `x ∈ [-27.5, -5.5]` và `[5.5, 27.5]` (`z = 123.5..131.5`).
  - Địa hình nền `floor01TerrainGround` kéo dài tới `z = 156` (dư `32m` sau `maxZ = 124.0`), không có hố trống.
- **File đã sửa:** `apps/web/src/game/world/config/MapConfig.ts`
- **Cách sửa:** Nâng `playableBounds.maxZ` từ **`121.5` → `124.0`**.

### Ưu tiên 3 — Khép kín Zone Coverage
- **Nguyên nhân:** `STARTING_CITY` chỉ phủ `x ∈ [-36, 36], z ∈ [-34, 34]`, `OUTSKIRTS` chỉ phủ `z ∈ [34, 70]`, và `DUNGEON_GATE` chỉ phủ `x ∈ [-46, 46]`, để hở hai dải đất ngoài tường Đông/Tây (`|x| ∈ [36, 64], z ∈ [-30, 34]`) và hai góc Tây Bắc/Đông Bắc (`|x| ∈ [46, 64], z ∈ [106, 124]`).
- **File đã sửa:** `apps/web/src/game/world/config/ZoneConfig.ts`
- **Cách sửa (giữ nguyên tên & ID 4 Zone, tận dụng thứ tự `priority` trong `ZoneManager`):**
  - `STARTING_CITY` (`priority: 10`): `x ∈ [-35, 35], z ∈ [-34, 34]` (khớp nội khu tường thành tại `x = ±34`).
  - `OUTSKIRTS` (`priority: 20`): mở rộng `z` từ `[34, 70]` → **`[-34, 70]`** (`x ∈ [-70, 70]`) → bao phủ trọn vẹn vùng ngoại ô phía Tây/Đông tường thành mà không lấn nội thành.
  - `MYSTIC_FOREST` (`priority: 30`): giữ nguyên `x ∈ [-70, 70], z ∈ [70, 106]`.
  - `DUNGEON_GATE` (`priority: 40`): mở rộng `x` từ `[-46, 46]` → **`[-70, 70]`**, `z ∈ [106, 136]`.

### Ưu tiên 4 — Chỉnh viền hồ (`outskirtsPondRim`) và cầu gỗ (`pondWoodenPier`)
- **Nguyên nhân:** `outskirtsPondRim` dùng `CreateTorus` kín 360° (`y = 0.14`, đỉnh `0.49m`) cắt xuyên ngang mặt cầu gỗ `pondWoodenPier` (`topY = 0.37m`) tại `x ≈ -12.7`.
- **File đã sửa:** `apps/web/src/game/world/builders/OutdoorZoneBuilder.ts`
- **Cách sửa:**
  - Thay `CreateTorus` kín bằng cung ống đá hở `CreateTube` chạy từ góc `+0.22 rad` đến `2π - 0.22 rad`, mở gọn khoảng `z ∈ [49.97, 54.03]` ôm trọn cầu gỗ `z ∈ [50.7, 53.3]` không xuyên mặt cầu.
  - Thêm 2 trụ đá đầu cầu (`pondPierBollard_N/S`) tại hai đầu cung đá và 6 cọc gỗ đỡ cầu cắm xuống lòng hồ (`pondPierPiling_*`) giúp không lộ đáy hồ hay khe hở từ mọi góc nhìn.

---

## 2. So sánh tọa độ & thông số trước và sau khi sửa

| Hạng mục | Trước sửa (Task 005-A) | Sau sửa (Task 005-B) |
| --- | --- | --- |
| Đi bộ thẳng vào `overlook_step1` (`z=-16.2`) | `y = 0.00` (xuyên cạnh) | **`y = 0.45`** (bước lên mượt, `grounded=YES`) |
| Đi bộ thẳng vào cạnh Tây `overlook_deck` (`1.35m`) từ `y=0` | `y = 0.00` (xuyên thân) | **Bị chặn tại `x = 7.75, y = 0.00`** (không xuyên) |
| Đi bộ thẳng vào `pond_pier` (`0.37m`) | `y = 0.00` (xuyên cạnh) | **`y = 0.37`** (bước lên mượt, `grounded=YES`) |
| Đi bộ thẳng vào `mystic_shrine_dais` (`0.45m`) | `y = 0.00` (xuyên cạnh) | **`y = 0.45`** (bước lên mượt, `grounded=YES`) |
| `playableBounds.maxZ` | `121.5` | **`124.0`** |
| Chặn tại ngưỡng Portal Dungeon (`x = 0`) | `z = 121.50` (chưa chạm collider) | **`z = 122.75`** (`dungeon_portal_threshold`) |
| Chặn tại 2 Trụ cổng đá Dungeon (`x = ±5.2`) | `z = 121.50` (chưa chạm collider) | **`z = 121.85`** (`dungeon_pillar_W/E`) |
| Chặn tại Vách đá sau cổng (`x = ±14`) | `z = 121.50` (chưa chạm collider) | **`z = 123.15`** (`dungeon_cliff_W/E`) |
| `OUTSKIRTS` bounds | `x[-70,70], z[34,70]` | **`x[-70,70], z[-34,70]`** |
| `DUNGEON_GATE` bounds | `x[-46,46], z[106,132]` | **`x[-70,70], z[106,136]`** |
| `outskirtsPondRim` | Torus kín 360° cắt ngang cầu | **Cung đá hở (`±0.22 rad`) + 2 trụ đá + 6 cọc cầu** |
| Tổng số mesh (`scene.meshes.length`) | `393` | **`401`** (+8 mesh nhẹ cho trụ đá & cọc cầu) |

---

## 3. Kết quả kiểm thử từng Platform (A–H)

| Phép thử | Bậc quan sát (`0.45 / 0.90 / 1.35m`) | Cầu gỗ ven hồ (`0.37m`) | Bệ điện thờ (`0.45m`, tròn) |
| --- | --- | --- | --- |
| **Chặn thành cao từ đất (`y = 0`)** | **PASS** — cạnh Tây `overlook_deck`: chặn tại `x = 7.75, y = 0.00`; cạnh Nam chặn tại `z = -24.35, y = 0.00` | N/A (`0.37m` là bậc bước lên được) | N/A (`0.45m` là bệ bước lên được) |
| **A. Đi bộ thẳng vào cạnh** | **PASS** — lên tuần tự `step1: y=0.45` → `step2: y=0.90` → `deck: y=1.35` (`WALK`, `grounded=YES`) | **PASS** — lên `(-13.29, y=0.37, 52.21, grounded=YES)` | **PASS** — lên `(17.89, y=0.45, 87.93, grounded=YES)` |
| **B. Đi chéo vào cạnh** | **PASS** — lên `(11.77, y=0.45, -15.75, grounded=YES)` | **PASS** — lên `(-11.94, y=0.37, 51.62, grounded=YES)` | **PASS** — lên `(17.42, y=0.45, 87.30, grounded=YES)` |
| **C. Chạy nhanh (`Shift`) vào cạnh** | **PASS** — chạy liền 3 bậc lên `deck: y=1.35, z=-21.34, grounded=YES` | **PASS** — chạy lên `(-14.01, y=0.37, grounded=YES)` | **PASS** — chạy lên `(18.20, y=0.45, grounded=YES)` |
| **D. Nhảy lên (`Space`)** | **PASS** — hạ cánh `y=0.90, z=-17.09, grounded=YES` | **PASS** — hạ cánh `(-12.58, y=0.37, grounded=YES)` | **PASS** — hạ cánh `(18.00, y=0.45, grounded=YES)` |
| **E. Đi lại trên mặt platform** | **PASS** — đi trên deck tới `(13.43, y=1.35, -20.52, grounded=YES)` | **PASS** — đi dọc cầu tới `(-15.10, y=0.37, grounded=YES)` | **PASS** — đi quanh bệ `(18.44, y=0.45, 86.2)` & trượt quanh bàn thờ `(20.23, 0.45, 86.80)` |
| **F. Đi xuống khỏi platform** | **PASS** — rơi về `(5.26, y=0.00, grounded=YES)` | **PASS** — về `(-9.45, y=0.00, grounded=YES)` | **PASS** — về `(14.44, y=0.00, grounded=YES)` |
| **G/H. Không xuyên / không kẹt** | **PASS** | **PASS** | **PASS** |

---

## 4. Kết quả kiểm thử Dungeon Gate & World Bounds Bắc mới (`maxZ = 124.0`)

| Phép thử | Kết quả | Tọa độ đo thực tế |
| --- | --- | --- |
| Đi thẳng vào ngưỡng Portal (`0, 123.1`) | **PASS** | Dừng đúng `z = 122.75` (`123.1 - 0.35`), camera `α:-1.57 β:1.32 r:8.2` |
| Đi thẳng & chéo vào Trụ cổng Tây (`-5.2, 124`) | **PASS** | Dừng thẳng tại `(-5.59, 121.85)`; đi chéo trượt mượt sang vách Tây `(-8.56, 123.15)` |
| Đi thẳng & chéo vào Trụ cổng Đông (`+5.2, 124`) | **PASS** | Dừng thẳng tại `(6.01, 121.85)`; đi chéo trượt mượt sang vách Đông `(8.90, 123.15)` |
| Đi vào Vách đá sau cổng (`x = ±14`) | **PASS** | Dừng đúng tại `z = 123.15` cả 2 bên, không xuyên sau cổng |
| Biên Bắc ngoài rìa (`x = -33.88`) & đi ngược ra | **PASS** | Kẹp sạch tại `z = 124.00`, đi ngược về `z = 118.78`, camera ổn định, zone `DUNGEON_GATE` |
| Tương tác trên bệ Portal `(0, 118.5)` | **PASS** | Hiện banner `Cổng Hầm Ngục Tầng 1 — Tháp Cổ Aethelgard` ở dưới giữa màn hình |

---

## 5. Kết quả kiểm thử Zone Coverage

| Tọa độ kiểm thử | Zone trả về | Tên hiển thị HUD | Kết quả |
| --- | --- | --- | --- |
| `(-47.98, 0.29)` *(gần `(-47.88, 0)`)* | `OUTSKIRTS` | `Emerald Outskirts` | **PASS** |
| `(-47.98, -29.76)` *(gần `(-47.88, -30)`)* | `OUTSKIRTS` | `Emerald Outskirts` | **PASS** |
| `(47.97, 0.27)` *(gần `(47.88, 0)`)* | `OUTSKIRTS` | `Emerald Outskirts` | **PASS** |
| `(47.97, -29.50)` *(gần `(47.88, -30)`)* | `OUTSKIRTS` | `Emerald Outskirts` | **PASS** |
| `(-51.22, 114.15)` *(góc Tây Bắc)* | `DUNGEON_GATE` | `Aethelgard Dungeon Gate` | **PASS** |
| 3 ranh giới `z = 34`, `70`, `106` (cả hai phía + đứng yên 8 mẫu) | Chuyển đúng cả 2 chiều, `uniqueZonesWhileStill = 1` (0 nhấp nháy) | Cập nhật khớp tức thì | **PASS** |

---

## 6. Kết quả kiểm thử hồi quy (15/15 PASS)

1. **Build 4 workspaces (`npm run build`):** **PASS** (exit `0`, Vite build `1.72s`).
2. **Typecheck 4 workspaces (`npm run typecheck`):** **PASS** (exit `0`).
3. **Spawn đúng vị trí:** **PASS** — `(0.00, 0.00, -7.00)`, `STARTING_CITY`.
4. **WASD hoạt động:** **PASS** — đi bộ `4.80 m/s`.
5. **Shift chạy nhanh:** **PASS** — chạy nhanh `8.60 m/s`.
6. **Space nhảy:** **PASS** — `JUMP` (`y = 0.39, vy = 7.42`) → `FALL` (`y = 1.36, vy = -3.26`) → tiếp đất (`y = 0.00, grounded = YES`).
7. **Camera theo nhân vật & xoay chuột:** **PASS** — kéo chuột đổi `α: -1.57 → -0.53`, `β: 1.32 → 1.58`, `r: 8.2`.
8. **Animation 5 trạng thái:** **PASS** — đủ `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`.
9. **Collision công trình thành phố:** **PASS** — Đài phun nước chặn tại `z = -1.10`.
10. **Collision ngoài thành & rừng:** **PASS** — Bàn thờ điện thờ trên `mystic_shrine_dais` trượt tròn tại `dist = 1.22m`, không xuyên.
11. **World Bounds 4 hướng:** **PASS** — Tây `-64.00`, Đông `+64.00`, Nam `-29.76..-30.00`, Bắc `+124.00`.
12. **Chuyển đổi 4 Zone:** **PASS** — không nhấp nháy.
13. **Tương tác tại Dungeon Gate:** **PASS** — banner hiển thị rõ.
14. **Console error & exception:** **PASS** — `0` console error, `0` exception.
15. **Hiệu năng FPS trước và sau:** **PASS** — giữ nguyên `144 FPS` khóa VSync!

### So sánh hiệu năng (Chrome GPU Acceleration — ANGLE Intel UHD Graphics D3D11)

| Chỉ số | Trước sửa (Task 005-A) | Sau sửa (Task 005-B) | Đánh giá |
| --- | --- | --- | --- |
| FPS trung bình | `144.0 FPS` (52 mẫu) | **`144.0 FPS`** (40 mẫu) | Không giảm |
| FPS thấp nhất / cao nhất | `144 / 144 FPS` | **`144 / 145 FPS`** | Ổn định 100% |
| Meshes / Colliders | `393 / 105` | **`401 / 105`** | +8 mesh nhẹ (trụ & cọc cầu) |
| JS Heap (TB / Max) | `99.19 / 105.48 MB` | **`105.52 / 117.22 MB`** | Bình thường |
| Chrome RAM (8 tiến trình) | `1,043.3 MB` | **`1,105.1 MB`** | Bình thường |

---

## 7. Ảnh chụp thực tế (`docs/evidence/task005b/`)

- Bậc quan sát đứng trên tầng cao nhất `y = 1.35` (`145 FPS`): `docs/evidence/task005b/task005b-overlook-deck.png`
- Cầu gỗ ven hồ góc gameplay (`144 FPS`, không còn viền đá cắt cầu): `docs/evidence/task005b/task005b-pier-gameplay.png`
- Cầu gỗ ven hồ góc nhìn từ trên cao (`β = 0.28`, `144 FPS`): `docs/evidence/task005b/task005b-pier-overhead.png`
- Bệ điện thờ rừng (`y = 0.45`, `144 FPS`): `docs/evidence/task005b/task005b-shrine-dais.png`
- Tiếp xúc trực tiếp ngưỡng Portal Dungeon (`z = 122.75`, `144 FPS`): `docs/evidence/task005b/task005b-dungeon-portal-contact.png`
- Kiểm thử vùng ngoại vi Tây Nam `(-47.98, -29.76)` hiển thị `OUTSKIRTS` (`144 FPS`): `docs/evidence/task005b/task005b-zone-sw-coverage.png`

![Observation Terrace Deck y=1.35](evidence/task005b/task005b-overlook-deck.png)

![Pond Pier Gameplay View](evidence/task005b/task005b-pier-gameplay.png)

![Pond Pier Overhead View](evidence/task005b/task005b-pier-overhead.png)

![Dungeon Portal Direct Contact](evidence/task005b/task005b-dungeon-portal-contact.png)

---

## 8. Lỗi / Giới hạn còn tồn tại (ghi nhận trung thực)

1. **Camera bị tường che khi đứng sát phía sau tường Nam (`z ≈ -25`, nhìn hướng Bắc):** Vì `ThirdPersonCamera` hiện chỉ chống xuyên mặt đất (`enforceGroundClearance`), chưa có raycast kéo camera lại gần khi có tường cao nằm giữa camera và nhân vật (ngoài phạm vi Task 005-B; nên bổ sung camera wall-collision ở task nâng cấp camera sau).
2. **Đồ họa procedural prototype & kích thước bundle Vite (`7.74 MB`):** Giữ nguyên theo giới hạn của giai đoạn hiện tại, chưa tối ưu tree-shaking/asset GLB.

Đã dừng sau khi hoàn thành **Task 005-B** và chờ Game Director nghiệm thu. Không tự ý chuyển sang Task 006.
