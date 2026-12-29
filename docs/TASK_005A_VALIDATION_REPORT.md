# TASK 005-A — BÁO CÁO KIỂM THỬ BỔ SUNG WORLD SYSTEM

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày kiểm thử:** 2026-12-29
- **Môi trường kiểm thử thực tế:**
  - OS: Windows 11 (64-bit)
  - Trình duyệt: Google Chrome `159.0.0.0` (`--headless=new`, bật GPU acceleration ANGLE Direct3D11)
  - WebGL Renderer đo thực tế: `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`
  - GPU phần cứng trên máy: Intel(R) UHD Graphics + NVIDIA GeForce RTX 3050 6GB Laptop GPU *(Chrome thực tế chạy trên Intel UHD Graphics D3D11; không suy đoán FPS trên RTX 3050)*
  - Viewport: `1280×800`
- **Tuân thủ nguyên tắc:** **Không sửa bất kỳ dòng mã nguồn nào** trong `apps/` hay `packages/`, không thêm tính năng, không đổi kiến trúc; giữ nguyên 100% code Task 003, 004 và 005. Mọi kết quả đều dựa trên đo đạc trực tiếp trong Chrome bằng phím điều khiển thực tế (`W/A/S/D/Shift/Space`).

---

## 1. Tổng hợp kết quả theo hạng mục

| Hạng mục | Kết quả tổng thể | Tóm tắt bằng chứng |
| --- | --- | --- |
| **Collision — Starting City (6 tòa nhà, Tháp Đồng Hồ, Đài phun nước, Tường & Cổng Bắc, Đèn & Bồn hoa)** | **PASS** (14/14 phép thử thực tế đạt) | Không đi xuyên, trượt mượt dọc tường/góc, đi vòng qua không kẹt |
| **Collision — Outdoor & Forest (Cây rừng, Đá, Tinh thể)** | **PASS** (3/3 đại diện thực tế đạt) | Chặn đúng bán kính thân cây/đá/tinh thể, trượt và đi vòng bình thường |
| **Collision — Obelisk & Cổng Dungeon** | **PASS (Obelisk) / PARTIAL–UNVERIFIABLE (collider vật lý Cổng Dungeon sau biên Bắc)** | Obelisk chặn và trượt đúng; Cổng Dungeon an toàn nhưng bị biên Bắc `maxZ = 121.5` chặn trước khi chạm `BoxCollider` ở `z = 122.2–123.1` |
| **World Bounds (4 hướng: Tây, Đông, Nam, Bắc)** | **PASS** (4/4 hướng đạt) | Kẹp chính xác `-64`, `+64`, `-30`, `+121.5`, không rung/kẹt/dịch chuyển lạ, camera ổn định `α:-1.57 β:1.32 r:8.2` |
| **WalkablePlatform (Bậc quan sát, Cầu gỗ ven hồ, Bệ điện thờ)** | **FAIL (đi thẳng lên không nhảy / đi xuyên cạnh bên) — PASS (nhảy lên, đứng trên & rời khỏi)** | Cả 3 platform cao `0.37–0.45m > stepUpTolerance (0.28m)` và thiếu collider thành bên → đi bộ thẳng không tự bước lên mà xuyên vào cạnh ở `y = 0`; nhảy lên và hạ xuống đều hoạt động chính xác |
| **Zone & Spawn (4 zone + kiểm tra nhấp nháy ranh giới)** | **PASS** (kèm 1 ghi nhận khe hở vùng Tây Nam/Đông Nam ngoài tường thành) | Chuyển qua lại mượt tại `z = 34`, `70`, `106`, `0` nhấp nháy khi đứng sát ranh giới, 4 điểm spawn & HUD chính xác |
| **Hiệu năng (Chrome GPU acceleration)** | **PASS** | `144 FPS` trung bình / `144 FPS` thấp nhất (52 mẫu qua 4 zone; một số khung chụp lúc chạy `132–139 FPS`), `393` meshes (`164` instances), `105` colliders, `99.19 MB` JS Heap TB (`105.48 MB` max), `1,043.3 MB` RAM tổng 8 tiến trình Chrome, `0` lỗi console |

---

## 2. Kết quả chi tiết — Kiểm thử Collision

Với mỗi vật cản được kiểm thử trực tiếp bằng chuỗi phím: **(1) Đi thẳng `Shift + hướng vào vật cản`** → **(2) Đi chéo vào góc** → **(3) Trượt dọc theo vật cản** → **(4) Đi vòng thoát ra** và xác nhận không xuyên (`penetrated = false`), không kẹt (`slideMoved > 0.6m` & `clearMoved > 0.6m`).

| Nhóm | Vật thể kiểm thử thực tế | Kết quả | Tọa độ chặn thẳng | Tọa độ đi chéo | Trượt dọc (`m`) | Thoát ra (`m`) | Ảnh bằng chứng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **6 tòa nhà Starting City** | `building_guild_hall` `(20, 15)` | **PASS** | `(15.70, 15.43)` | `(15.70, 19.09)` | `5.64` | `4.92` | `collision-guild-hall.png` |
| **6 tòa nhà Starting City** | `building_adventurer_inn` `(-20, -11)` | **PASS** | `(-16.00, -11.29)` | `(-16.00, -14.91)` | `2.23` | `5.03` | — |
| **6 tòa nhà Starting City** | `building_apothecary_forge` `(20, -11)` | **PASS** | `(16.20, -11.13)` | `(16.20, -14.67)` | `5.65` | `4.61` | — |
| **6 tòa nhà Starting City** | `building_arcane_library` `(-24, 2)` | **PASS** | `(-19.90, 1.65)` | `(-19.90, 5.27)` | `5.68` | `4.86` | — |
| **6 tòa nhà Starting City** | `building_merchant_pavilion` `(24, 2)` | **PASS** | `(20.10, 2.19)` | `(20.10, -1.62)` | `4.47` | `4.81` | — |
| **6 tòa nhà Starting City** | `building_south_watchhouse` `(-11, -23)` | **PASS** | `(-11.05, -19.50)` | `(-14.63, -19.50)` | `5.59` | `4.70` | — |
| **Tháp Đồng Hồ** | `clock_tower` `(-19, 15)` | **PASS** | `(-15.65, 15.31)` | `(-16.34, 18.84)` | `1.12` | `4.29` | `collision-clock-tower.png` |
| **Đài phun nước** | `city_fountain` `(0, 2, r=2.75)` | **PASS** | `(0.00, -1.10)` | `(3.84, 1.45)` | `5.68` | `4.80` | `collision-fountain.png` |
| **Tường thành & 2 tháp cổng Bắc** | `wall_south` `(z=-30)` | **PASS** | `(0.00, -28.55)` | `(3.52, -28.55)` | `5.59` | `4.81` | — |
| **Tường thành & 2 tháp cổng Bắc** | `wall_north_e` `(21.5, 32)` | **PASS** | `(15.91, 33.45)` | `(19.61, 33.45)` | `5.60` | `4.76` | — |
| **Tường thành & 2 tháp cổng Bắc** | `north_gate_tower_W` `(-6.8, 32)` | **PASS** | `(-8.06, 34.39)` | `(-5.64, 34.44)` | `5.54` | `4.73` | — |
| **Tường thành & 2 tháp cổng Bắc** | `north_gate_tower_E` `(6.8, 32)` | **PASS** | `(7.54, 34.60)` | `(4.29, 33.31)` | `5.59` | `4.81` | — |
| **Đèn đường & Bồn hoa** | `lamp_2` `(-5.2, -8)` | **PASS** | `(-7.88, -8.49)` *(lệch trượt qua)* | `(-10.91, -4.90)` | `5.53` | `4.70` | — |
| **Đèn đường & Bồn hoa** | `planter_0` `(-9.2, -9.2)` | **PASS** | `(-9.80, -7.70)` | `(-14.19, -11.45)` | `5.67` | `3.46` | — |
| **Cây rừng** | `forest_tree_7` `(-10, 74)` | **PASS** | `(-12.87, 73.13)` *(trượt qua thân)* | `(-16.92, 76.66)` | `5.47` | `4.76` | — |
| **Đá & Tinh thể** | `boulder_5` `(-8.5, 81)` | **PASS** | `(-7.31, 80.37)` | `(-8.67, 83.07)` | `5.51` | `0.79` | — |
| **Đá & Tinh thể** | `crystal_0` `(-6.8, 75)` | **PASS** | `(-5.70, 75.00)` | `(-8.83, 78.58)` | `5.30` | `4.76` | `collision-forest-crystal.png` |
| **Obelisk & Cổng Dungeon** | `dungeon_obelisk_0` `(-9.2, 111)` | **PASS** | `(-7.90, 111.00)` | `(-10.92, 114.56)` | `5.43` | `4.70` | — |
| **Obelisk & Cổng Dungeon** | `dungeon_portal_threshold` `(0, 124)` | **UNVERIFIABLE (collider bị biên Bắc che trước)** | `(0.00, 121.50)` | `(3.70, 121.50)` | `5.61` | `4.49` | `collision-dungeon-gate.png` |

### Các vật thể chưa kiểm thử riêng từng cái (UNVERIFIABLE từng instance riêng lẻ)
- Tường thành: `wall_west`, `wall_east`, `wall_north_w` (cùng hàm tạo `BoxCollider` với `wall_south` & `wall_north_e` nhưng chưa chạy thử từng đoạn riêng).
- Đèn đường & bồn hoa: 13 đèn còn lại (`lamp_0..1`, `lamp_3..13`), 7 bồn hoa còn lại (`planter_1..7`), 8 cây cảnh thành phố (`city_tree_0..7`).
- Ngoài thành & Rừng: 27 cây rừng còn lại (`forest_tree_0..6`, `8..27`), 11 tảng đá còn lại (`boulder_0..4`, `6..11`), 4 tinh thể có collider còn lại (`crystal_1..4`), cối xay gió (`meadow_windmill`), 3 biển chỉ đường (`signpost_0..2`), tâm hồ (`outskirts_pond`), bàn thờ điện thờ (`mystic_shrine_altar`).
- Khu vực Dungeon Gate: 3 obelisk còn lại (`dungeon_obelisk_1..3`), 2 trụ cổng đá (`dungeon_pillar_W/E`), 2 vách đá sau cổng (`dungeon_cliff_W/E`) và `dungeon_portal_threshold` — lưu ý **các collider đặt sau `z = 121.5` không thể chạm tới trực tiếp** do biên Bắc `playableBounds.maxZ = 121.5` đã chặn nhân vật trước đó.

---

## 3. Kết quả chi tiết — Kiểm thử World Bounds (4 hướng)

| Hướng | Biên cấu hình | Tọa độ khi đẩy liên tục | Tọa độ sau thả phím | Tọa độ sau đi ngược lại | Camera tại biên | Zone hiển thị | Kết quả | Ảnh |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Tây** | `minX = -64` | `(-64.00, 0.00, 39.00)` | `(-64.00, 39.00)` | `(-59.66, 39.00)` | `α:-1.57 β:1.32 r:8.2` | `OUTSKIRTS` | **PASS** | `bounds-west.png` |
| **Đông** | `maxX = 64` | `(64.00, 0.00, 39.00)` | `(64.00, 39.00)` | `(59.75, 39.00)` | `α:-1.57 β:1.32 r:8.2` | `OUTSKIRTS` | **PASS** | `bounds-east.png` |
| **Nam** *(ngoài tường thành tại `x = -47.88`)* | `minZ = -30` | `(-47.88, 0.00, -30.00)` | `(-47.88, -30.00)` | `(-47.88, -25.75)` | `α:-1.57 β:1.32 r:8.2` | `OUTSKIRTS` *(xem mục 7)* | **PASS** | `bounds-south.png` |
| **Bắc** | `maxZ = 121.5` | `(0.00, 0.00, 121.50)` | `(0.00, 121.50)` | `(0.00, 117.21)` | `α:-1.57 β:1.32 r:8.2` | `DUNGEON_GATE` | **PASS** | `bounds-north.png` |

- Không có hiện tượng rơi khỏi bản đồ, không dịch chuyển bất thường, không rung/kẹt tại biên, camera giữ nguyên góc và khoảng cách ổn định.

---

## 4. Kết quả chi tiết — Kiểm thử WalkablePlatform

| Platform | Thử đi bộ thẳng lên (không nhảy) | Thử nhảy lên (`Space`) | Rời khỏi platform | Đánh giá | Ảnh |
| --- | --- | --- | --- | --- | --- |
| **Bậc quan sát thành phố** (`overlook_step1` `0.45m`, `step2` `0.90m`, `deck` `1.35m`) | **FAIL** — nhân vật đi thẳng vào bên trong cạnh `step1` ở `(11.35, y=0.00, -16.79)` thay vì tự bước lên hoặc bị chặn cạnh | **PASS** — nhảy lần 1 lên `y = 0.90` (`grounded=YES`), nhảy lần 2 lên `deck y = 1.35` (`grounded=YES`) | **PASS** — đi ra ngoài hạ cánh về `y = 0.00` (`grounded=YES`) | **FAIL (đi thẳng / va chạm cạnh bên)** / **PASS (nhảy & đứng trên)** | `platform-overlook.png` |
| **Cầu gỗ ven hồ** (`pond_pier` `topY = 0.37m`) | **FAIL** — đi thẳng từ Đông vào `(-12.79, y=0.00, 52.05)` xuyên vào thân/gầm cầu ở `y = 0` | **PASS** — nhảy lên đứng đúng trên mặt cầu `(-12.98, y=0.37, 52.05, grounded=YES)` | **PASS** — rời cầu về `y = 0.00` (`grounded=YES`) | **FAIL (đi thẳng / va chạm cạnh bên)** / **PASS (nhảy & đứng trên)** | `platform-pier.png` |
| **Bệ điện thờ rừng** (`mystic_shrine_dais` `topY = 0.45m`) | **FAIL** — đi thẳng từ Tây vào `(18.15, y=0.00, 88.12)` xuyên vào cạnh bệ ở `y = 0` | **PASS** — nhảy lên đứng đúng trên bệ `(18.20, y=0.45, 88.12, grounded=YES)` | **PASS** — rời bệ về `y = 0.00` (`grounded=YES`) | **FAIL (đi thẳng / va chạm cạnh bên)** / **PASS (nhảy & đứng trên)** | `platform-shrine.png` |

- **Nguyên nhân kỹ thuật đã xác minh:**
  1. `GroundPhysics.stepUpTolerance = 0.28`, trong khi chiều cao của cả 3 platform là `0.37m` (`pond_pier`) và `0.45m` (`overlook_step1`, `mystic_shrine_dais`) đều lớn hơn `0.28m`, nên `getGroundHeightAt()` trả về `0` khi nhân vật đi bộ từ `y = 0` tới.
  2. Các platform hiện chỉ gọi `physics.addPlatform(...)` mà không đăng ký `BoxCollider` chắn thành bên (khi `y < topY - stepUpTolerance`), dẫn tới nhân vật đi xuyên vào bên trong khối hộp của bậc/cầu/bệ nếu không nhảy.
  3. Ghi nhận thêm lỗi thẩm mỹ nhỏ trên ảnh `platform-pier.png`: vòng đá bờ hồ (`outskirtsPondRim`) cắt ngang qua giữa cầu gỗ tại `x ≈ -12.7`.

---

## 5. Kết quả chi tiết — Kiểm thử Zone & Spawn

### Chuyển đổi qua lại giữa 4 Zone & kiểm tra nhấp nháy tại ranh giới
| Ranh giới | Đi sang Nam | Đi sang Bắc | Quay lại Nam | Số lần đổi zone khi đứng yên sát biên (8 mẫu / 800ms) | Kết quả |
| --- | --- | --- | --- | --- | --- |
| `STARTING_CITY ↔ OUTSKIRTS` (`z = 34`) | `STARTING_CITY` (`z = 30.53`) | `OUTSKIRTS` (`z = 37.07`) | `STARTING_CITY` (`z = 30.47`) | `1` (ổn định tại `z = 34.23`, `0` nhấp nháy) | **PASS** |
| `OUTSKIRTS ↔ MYSTIC_FOREST` (`z = 70`) | `OUTSKIRTS` (`z = 67.09`) | `MYSTIC_FOREST` (`z = 73.28`) | `OUTSKIRTS` (`z = 66.65`) | `1` (ổn định tại `z = 70.14`, `0` nhấp nháy) | **PASS** |
| `MYSTIC_FOREST ↔ DUNGEON_GATE` (`z = 106`) | `MYSTIC_FOREST` (`z = 103.00`) | `DUNGEON_GATE` (`z = 109.41`) | `MYSTIC_FOREST` (`z = 102.84`) | `1` (ổn định tại `z = 106.14`, `0` nhấp nháy) | **PASS** |

### Kiểm tra 4 điểm Spawn & cập nhật HUD
| Zone ID | Tọa độ spawn đo được | Tên hiển thị HUD | Kết quả |
| --- | --- | --- | --- |
| `STARTING_CITY` | `(0.00, 0.00, -7.00)` | `Sanctuary Plaza` | **PASS** |
| `OUTSKIRTS` | `(0.00, 0.00, 39.00)` | `Emerald Outskirts` | **PASS** |
| `MYSTIC_FOREST` | `(0.00, 0.00, 75.00)` | `Lumina Mystic Forest` | **PASS** |
| `DUNGEON_GATE` | `(0.00, 0.00, 111.00)` | `Aethelgard Dungeon Gate` | **PASS** |

- **Ghi nhận khe hở vùng phủ Zone (Minor):** Hai dải đất ngoài tường Đông/Tây thành phố (`x ∈ [-64, -36]` và `x ∈ [36, 64]` với `z ∈ [-30, 34]`) không nằm trong `bounds` của `STARTING_CITY` (`x ∈ [-36, 36]`) lẫn `OUTSKIRTS` (`z ∈ [34, 70]`). Khi đi tới `(-47.88, -30.00)`, `ZoneManager` giữ nguyên zone gần nhất (`OUTSKIRTS`) nên không crash/nhấp nháy, nhưng phạm vi zone chưa phủ kín 100% hình chữ nhật `playableBounds`.

---

## 6. Kết quả chi tiết — Kiểm thử Hiệu năng (Chrome GPU Acceleration)

Đo thực tế trên Google Chrome `159.0.0.0` (ANGLE Intel UHD Graphics Direct3D11, `1280×800`, 52 mẫu FPS qua cả 4 zone khi đang chạy và đứng yên):

| Chỉ số | Giá trị đo thực tế | Ghi chú |
| --- | --- | --- |
| **WebGL GPU Renderer** | `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11)` | Hardware GPU acceleration đang bật |
| **FPS trung bình (52 mẫu / 4 zone)** | **`144.0 FPS`** | Đạt ngưỡng VSync 144Hz của màn hình trên cả 4 zone |
| **FPS thấp nhất (trong 52 mẫu định kỳ)** | **`144 FPS`** | *(Ghi nhận thêm: trong ảnh chụp lúc vừa chuyển hướng nhanh gần nhiều công trình ở Starting City, HUD ghi nhận tức thời `132 FPS` và `139 FPS`)* |
| **FPS cao nhất** | **`144 FPS`** | — |
| **Tổng số mesh (`scene.meshes.length`)** | **`393`** | Gồm `229` mesh thường (nhân vật, công trình, template) + `164` `InstancedMesh` |
| **Số instance (`createInstance`)** | **`164`** | Starting City: `60` (28 đèn, 16 bồn hoa, 16 cây); Outdoor/Forest: `104` (72 cây rừng, 12 đá, 14 bụi, 6 tinh thể) |
| **Số collider** | **`105`** (+ `5` `WalkablePlatform`) | `BoxCollider` + `CylinderCollider` trong `GroundPhysics` |
| **JS Heap (Chrome `performance.memory`)** | **`99.19 MB`** TB / **`105.48 MB`** max | Đo trực tiếp từ tab trình duyệt |
| **RAM tiến trình Chrome QA (Working Set)** | **`1,043.3 MB`** | Tổng 8 tiến trình Chrome (`browser + GPU + renderer + utility`) |
| **Lỗi Console / Runtime Exception** | **`0` lỗi / `0` exception** | Không có cảnh báo hay lỗi runtime trong quá trình kiểm thử |

---

## 7. Bằng chứng ảnh chụp (`docs/evidence/task005a/`)

| File | Nội dung |
| --- | --- |
| `docs/evidence/task005a/collision-fountain.png` | Kiểm thử va chạm Đài phun nước |
| `docs/evidence/task005a/collision-clock-tower.png` | Kiểm thử va chạm Tháp Đồng Hồ (`139 FPS`) |
| `docs/evidence/task005a/collision-guild-hall.png` | Kiểm thử va chạm Guild Hall (`132 FPS`) |
| `docs/evidence/task005a/collision-forest-crystal.png` | Kiểm thử va chạm Tinh thể Rừng Huyền Bí |
| `docs/evidence/task005a/collision-dungeon-gate.png` | Kiểm thử Cổng Dungeon & biên Bắc |
| `docs/evidence/task005a/platform-overlook.png` | Kiểm thử Bậc quan sát thành phố |
| `docs/evidence/task005a/platform-pier.png` | Đứng trên Cầu gỗ ven hồ `y = 0.37` (`144 FPS`) |
| `docs/evidence/task005a/platform-shrine.png` | Đứng trên Bệ điện thờ rừng `y = 0.45` (`144 FPS`) |
| `docs/evidence/task005a/bounds-west.png` | Chạm biên Tây `x = -64.00` |
| `docs/evidence/task005a/bounds-east.png` | Chạm biên Đông `x = 64.00` |
| `docs/evidence/task005a/bounds-south.png` | Chạm biên Nam `z = -30.00` |
| `docs/evidence/task005a/bounds-north.png` | Chạm biên Bắc `z = 121.50` |

![Collision Guild Hall](evidence/task005a/collision-guild-hall.png)

![Platform Wooden Pier](evidence/task005a/platform-pier.png)

![Platform Mystic Shrine](evidence/task005a/platform-shrine.png)

---

## 8. Đề xuất xử lý cho Game Director (chưa sửa code theo đúng quy tắc Task 005-A)

1. **Ưu tiên 1 — Sửa lỗi `WalkablePlatform` xuyên cạnh bên (FAIL ở mục 4):**
   - **Đề xuất:** Bổ sung hàm xử lý thành bên cho platform trong `GroundPhysics` (coi phần thân dưới `topY - stepUpTolerance` như `BoxCollider` khi nhân vật ở thấp hơn mặt platform) **hoặc** giảm chiều cao bước đầu/cầu gỗ xuống `≤ 0.25m` (hoặc nâng `stepUpTolerance` lên `0.46m` cho bậc thang/bệ thấp) để nhân vật bước lên tự nhiên mà không xuyên cạnh.
2. **Ưu tiên 2 — Đồng bộ `playableBounds.maxZ` với Cổng Dungeon:**
   - **Đề xuất:** Nới `maxZ` từ `121.5` lên `123.5` (hoặc đặt ngưỡng portal ở `z = 122.0`) để nhân vật chạm trực tiếp vào collider vật lý của trụ cổng đá & ngưỡng portal thay vì dừng sớm hơn ~1.5m.
3. **Ưu tiên 3 — Khép kín vùng phủ Zone & chỉnh nhẹ viền hồ:**
   - **Đề xuất:** Mở rộng `OUTSKIRTS` (hoặc thêm vách/rào ngăn vòng sau tường Đông/Tây) để không có vùng nằm ngoài `ZoneConfig.bounds`; đồng thời tạo khoảng hở trên `outskirtsPondRim` tại vị trí cầu gỗ `pondWoodenPier` để viền đá không cắt ngang mặt cầu.

Đang dừng lại và chờ Game Director xem xét nghiệm thu Task 005-A.
