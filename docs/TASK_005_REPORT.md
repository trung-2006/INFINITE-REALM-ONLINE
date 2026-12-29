# TASK 005 — BÁO CÁO WORLD ENVIRONMENT & MAP SYSTEM

- **Dự án:** INFINITE REALM ONLINE
- **Đường dẫn:** `C:\Projects\INFINITE-REALM-ONLINE`
- **Ngày hoàn thành:** 2026-12-29
- **Stack:** React 19 + TypeScript + Vite 8 + Babylon.js 9 + Zustand 5
- **Phạm vi:** Hệ thống quản lý thế giới (World/Map/Zone/Spawn), bản đồ 3D đầu tiên **Floor 1: Aethelgard** gồm 4 khu vực (`STARTING_CITY`, `OUTSKIRTS`, `MYSTIC_FOREST`, `DUNGEON_GATE`), hệ thống va chạm ngang & giới hạn bản đồ tích hợp vào `GroundPhysics` / `CharacterController`, tối ưu instancing & ánh sáng, và cập nhật HUD hiển thị tên khu vực + tọa độ nhân vật. Không triển khai dungeon gameplay, combat hay multiplayer movement.

---

## 1. Kiến trúc hệ thống Thế giới (`apps/web/src/game/world/`)

Tách thành các module độc lập, sẵn sàng mở rộng cho mô hình nhiều bản đồ / 100 tầng MMORPG:

```text
apps/web/src/game/world/
├── config/
│   ├── WorldConfig.ts          # Cấu hình thế giới, danh sách bản đồ, kế hoạch 100 tầng, shadow budget
│   ├── MapConfig.ts            # Cấu hình Floor 1 (bounds, terrain, atmosphere, zones, interaction markers)
│   └── ZoneConfig.ts           # Định nghĩa 4 zone (STARTING_CITY, OUTSKIRTS, MYSTIC_FOREST, DUNGEON_GATE) + spawn points
├── builders/
│   ├── SharedMaterials.ts      # Bộ material + DynamicTexture procedural dùng chung (cỏ, đá lát, đường đất, mặt đồng hồ)
│   ├── TerrainBuilder.ts       # Mặt đất, đường đất nối các zone, dãy núi chân trời & đảo bay trên cao
│   ├── StartingCityBuilder.ts  # Quảng trường, đài phun nước ma thuật, tháp đồng hồ, 6 tòa nhà fantasy, tường/cổng thành, đèn/cây/bồn hoa instanced, bậc quan sát
│   ├── OutdoorZoneBuilder.ts   # Ngoại ô thảo nguyên, hồ & suối nước + cầu gỗ, cối xay gió, 28 cây rừng instanced (thông & cây linh hồn), đá, bụi cây, cụm tinh thể & điện thờ
│   └── DungeonGateBuilder.ts   # Sân chờ đá cổ, 4 trụ obelisk + mảnh tinh thể bay, cổng đá khổng lồ, cổng ma thuật xoáy phát sáng, vòng tương tác tương lai
├── ZoneManager.ts              # Xác định zone hiện tại theo (x, z), phát sự kiện onZoneChange
├── SpawnManager.ts             # Quản lý spawn point theo từng zone và spawn mặc định
├── MapManager.ts               # Nạp/gỡ MapConfig vào Scene, đăng ký collider/bounds vào GroundPhysics, giải phóng sạch tài nguyên
└── WorldManager.ts             # Điều phối trung tâm (MapManager + ZoneManager + SpawnManager), hỗ trợ loadMap() & phát hiện điểm tương tác
```

### Các file được chỉnh sửa (bảo toàn 100% Task 003 & Task 004)
- `apps/web/src/game/physics/GroundPhysics.ts`: bổ sung `BoxCollider`, `CylinderCollider`, `resolveHorizontalCollisions()` (2 vòng trượt mượt dọc tường/vật cản, không kẹt), `WorldBounds` hình chữ nhật và `clear()`.
- `apps/web/src/game/character/CharacterController.ts`: tích hợp `resolveHorizontalCollisions()` sau bước di chuyển ngang và thêm `teleportTo()` cho `SpawnManager`.
- `apps/web/src/game/camera/ThirdPersonCamera.ts`: cập nhật `camera.target.copyFrom(...)`, thêm `snapToTarget()` giữ nguyên khoảng cách/góc camera khi chuyển điểm spawn; chỉnh góc nhìn mặc định (`beta = 1.32`, `radius = 8.2`) để bao quát chân trời & công trình thành phố.
- `apps/web/src/game/character/CharacterConfig.ts`: cập nhật `DEFAULT_CAMERA_CONFIG` (`initialBeta = 1.32`, `initialRadius = 8.2`, `upperRadiusLimit = 15.0`).
- `apps/web/src/game/engine/GameEngine.ts`: tích hợp `WorldManager`, spawn nhân vật theo `SpawnManager`, xuất telemetry gồm `mapName`, `zone`, `nearbyInteraction`, `colliderCount`, và hàm `spawnAtZone()`.
- `apps/web/src/stores/useGameStore.ts`, `apps/web/src/components/GameCanvas.tsx`, `apps/web/src/components/GameHUD.tsx`, `apps/web/src/index.css`: bổ sung hiển thị tên khu vực hiện tại, mã zone, tọa độ `X / Y / Z` (luôn hiển thị kể cả khi tắt Debug), banner tương tác Dungeon Gate ở dưới giữa màn hình và nút test nhanh 4 điểm spawn trong Debug Panel.

---

## 2. Thiết kế 4 Khu vực (Floor 1: Aethelgard)

| Zone ID | Tên hiển thị | Phạm vi (X, Z) | Spawn Point | Công trình & cảnh quan chính |
| --- | --- | --- | --- | --- |
| `STARTING_CITY` | Sanctuary Plaza (`Thành Khởi Đầu`) | `X: [-36, 36]`, `Z: [-34, 34]` | `(0, 0, -7)` | Quảng trường lát đá, Đài phun nước Tinh thể, Tháp Đồng Hồ (4 mặt đồng hồ + vòng hào quang), 6 tòa nhà Fantasy nhiều lớp (đế đá, khung gỗ, mái dốc màu, cửa sổ sáng, mái hiên, tháp phụ, ống khói), tường thành + Cổng Bắc 2 tháp (lối mở 9.2m), 14 đèn đường ma thuật, 8 bồn hoa, 8 cây cảnh, bậc quan sát leo được |
| `OUTSKIRTS` | Emerald Outskirts (`Ngoại Ô Thảo Nguyên`) | `X: [-70, 70]`, `Z: [34, 70]` | `(0, 0, 39)` | Đường đất nối từ Cổng Bắc, đồng cỏ xanh, Hồ & Suối nước + cầu gỗ đứng ngắm cảnh, Cối xay gió cánh quay (phía Đông), biển chỉ đường, cây cối, đá và bụi cây |
| `MYSTIC_FOREST` | Lumina Mystic Forest (`Rừng Huyền Bí`) | `X: [-70, 70]`, `Z: [70, 106]` | `(0, 0, 75)` | 28 cây rừng instanced (thông xanh & cây linh hồn tím phát sáng), đường mòn rõ ràng + lối rẽ vào Điện Thờ Rừng (`20, 0, 88`), đá, bụi cây, các cụm tinh thể xanh/tím phát sáng chuyển động |
| `DUNGEON_GATE` | Aethelgard Dungeon Gate (`Cổng Hầm Ngục`) | `X: [-46, 46]`, `Z: [106, 132]` | `(0, 0, 111)` | Sân chờ đá cổ, 4 trụ Obelisk + mảnh tinh thể bay, Cổng đá khổng lồ cổ đại, Cổng ma thuật phát sáng với 2 vòng rune xoay đồng tâm, bệ tương tác tương lai tại `(0, 0, 118.5)`, vách đá chắn phía sau |

- **Cảnh quan chiều sâu chân trời:** Dãy núi đa giác thấp bao quanh chân trời và 3 đảo bay lơ lửng phía trên (gợi mở thế giới 100 tầng).

---

## 3. Va chạm, Giới hạn Bản đồ & Hiệu năng

### Collision & World Boundary
- Tổng cộng **105 colliders** (`BoxCollider` cho nhà, tường thành, trụ cổng dungeon, vách đá; `CylinderCollider` cho đài phun nước, tháp cổng, đèn đường, bồn hoa, cối xay gió, 28 thân cây rừng, tảng đá, cụm tinh thể, obelisk) + **5 nền đi bộ nâng cao** (`WalkablePlatform` cho bậc quan sát thành phố, cầu gỗ ven hồ, bệ điện thờ).
- **World Bounds:** Kẹp mềm trong `X ∈ [-64, 64]`, `Z ∈ [-30, 121.5]` — không thể rơi khỏi bản đồ hoặc đi xuyên phía sau cổng hầm ngục.
- Chạy 2 vòng xử lý va chạm ngang mỗi frame giúp nhân vật trượt mượt dọc tường và không bị kẹt góc.

### Tối ưu hiệu năng (Performance)
- **Babylon `createInstance()`:** áp dụng cho đèn đường (14), bồn hoa (8), cây thành phố (8), cây rừng (28), tảng đá (12), bụi cây (14), tinh thể ma thuật (6).
- **Material & Texture dùng chung:** 1 bảng `SharedMaterials` duy nhất với 4 `DynamicTexture` nhỏ tạo hoàn toàn bằng canvas (0 tải asset nặng bên ngoài).
- **Ánh sáng:** Chỉ đúng **2 nguồn sáng** (`HemisphericLight` + `DirectionalLight`), dùng `emissiveColor` cho đèn ma thuật & tinh thể để không tốn đèn động.
- **FPS thực đo:** `23–33 FPS` trong webview phần mềm (ngang bằng và cao hơn mức `16–25 FPS` của Task 004 trên cùng môi trường kiểm thử).

---

## 4. Kết quả kiểm thử thực tế (`http://localhost:5173`)

| # | Hạng mục kiểm thử | Kết quả | Bằng chứng đo thực tế |
| --- | --- | --- | --- |
| 1 | `npm run typecheck` (4 workspaces) | **PASS** | Exit code `0`, không lỗi TypeScript |
| 2 | `npm run build` (4 workspaces) | **PASS** | Exit code `0`, Vite build `1.90s` |
| 3 | Khởi tạo `STARTING_CITY` & Spawn | **PASS** | `READY`, `393 meshes / 105 colliders`, `23–24 FPS`, Zone `STARTING_CITY` (`Sanctuary Plaza`), vị trí `0.00, 0.00, -7.00`, `0` console error |
| 4 | Va chạm công trình (Đài phun nước `0, 0, 2`) | **PASS** | Chạy thẳng `Shift+W` 1.8s dừng đúng ở `z = -1.10` (không đi xuyên); bấm `D` rồi `W` trượt tự do tới `(2.81, 0.00, 0.69)`, không bị kẹt |
| 5 | Chuyển zone liền mạch qua Cổng Bắc (`STARTING_CITY` ↔ `OUTSKIRTS`) | **PASS** | Chạy Nam từ `z = 39` qua cổng `z = 32` tới `z = 29.10` → HUD tự đổi `STARTING_CITY`; chạy Bắc ngược lại `z = 38.42` → HUD tự đổi `OUTSKIRTS` |
| 6 | Khám phá `MYSTIC_FOREST` | **PASS** | Spawn `(0, 0, 75)` → chạy dọc đường mòn tới `(0, 0, 82.05)`, hiển thị `Lumina Mystic Forest` (`MYSTIC_FOREST`), `24–25 FPS` |
| 7 | `DUNGEON_GATE`, bệ tương tác & giới hạn bản đồ | **PASS** | Đi vào `(0, 0, 118.65)` → hiện banner tương tác dưới giữa màn hình (`Cổng Hầm Ngục Tầng 1 — Tháp Cổ Aethelgard`, không đè HUD trên); chạy tiếp về Bắc bị kẹp sạch tại `z = 121.50` (`maxZ`), không rơi/xuyên cổng |
| 8 | UI hiển thị Tên khu vực & Tọa độ khi tắt Debug | **PASS** | Bấm `Debug: OFF` ẩn bảng telemetry; `hud-zone-name`, `hud-zone-id` và `hud-coords` vẫn hiển thị rõ |
| 9 | Console trình duyệt | **PASS** | `0` console errors qua toàn bộ các bước kiểm thử |

---

## 5. Ảnh chụp thực tế các khu vực

- **Starting City (`STARTING_CITY`):** `docs/evidence/task005-starting-city.png`
- **Emerald Outskirts (`OUTSKIRTS`):** `docs/evidence/task005-outskirts.png`
- **Lumina Mystic Forest (`MYSTIC_FOREST`):** `docs/evidence/task005-mystic-forest.png`
- **Aethelgard Dungeon Gate (`DUNGEON_GATE` + Interaction Prompt):** `docs/evidence/task005-dungeon-gate.png`

![Starting City — Sanctuary Plaza](evidence/task005-starting-city.png)

![Emerald Outskirts](evidence/task005-outskirts.png)

![Lumina Mystic Forest](evidence/task005-mystic-forest.png)

![Aethelgard Dungeon Gate](evidence/task005-dungeon-gate.png)

---

## 6. Giới hạn hiện tại & Ghi chú

1. **Đồ họa procedural prototype:** Toàn bộ công trình, cây cối và nhân vật đều dựng từ procedural geometry + `DynamicTexture` (ngân sách 0 đồng, không vi phạm bản quyền); chưa dùng bộ asset 3D GLB/texture PBR hoàn chỉnh.
2. **Kiểm thử va chạm chuyên sâu:** Đã kiểm thử trực tiếp va chạm Đài phun nước, cổng Bắc, ngưỡng cổng Dungeon và biên Bắc (`maxZ = 121.5`); chưa chạy kiểm thử tự động va chạm từng tòa nhà riêng lẻ hoặc leo bậc quan sát/cầu gỗ (các collider và platform đều đã đăng ký chuẩn hóa trong `GroundPhysics`).
3. **Cảnh báo bundle Vite:** Chunk `index-*.js` ~`7.74 MB` (`1.75 MB` gzip) do barrel import `@babylonjs/core` (giữ nguyên từ Task 003/004, sẽ tối ưu code splitting khi vào giai đoạn tối ưu bundle).
4. **Tính năng ngoài phạm vi Task 005:** Chưa có dungeon gameplay, chuyển map/loading multiplayer, NPC, quái vật, combat hay cơ sở dữ liệu.

Đang dừng lại và chờ Game Director nghiệm thu Task 005.
