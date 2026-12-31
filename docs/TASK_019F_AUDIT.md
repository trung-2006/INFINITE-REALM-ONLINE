# TASK 019-F — FLOOR 1 SANCTUARY CAPITAL CITY ARCHITECTURE AUDIT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** Commit `e0246419b4f280a88b8bc32fab9490e969ea4e58` (Task 019-E + Task 019-E-HF ACCEPTED)
- **Ngày thực hiện:** 2026-12-31
- **Mục tiêu audit:** Rà soát tài liệu World Design đã khóa, hiện trạng mã nguồn thành phố cũ (`StartingCityBuilder.ts`), đồ thị phụ thuộc Graphify và toàn bộ ràng buộc tương thích Task 005–019-E-HF trước khi xây dựng hệ thống kiến trúc thành phố module hóa.

---

## 1. Tổng Hợp Yêu Cầu Từ 7 Tài Liệu World Design

1. **`WORLD_BIBLE.md` & `FLOOR_REGISTRY.md` (Floor 001 — Aethelgard):**
   - Bản sắc: Vương quốc Anime Fantasy khởi đầu — thành phố lâu đài trắng trên đồng cỏ lục bảo, mái ngói đỏ-vàng, xanh hoàng gia, biểu tượng mặt trời mọc (**Dawn Oath / Dawn Sigil**).
   - Palette khóa: Trắng ngà `#F4F1E6`, xanh hoàng gia `#1E4FA3`, vàng mặt trời `#E8B923`, ngói đỏ `#B5482A`, đá vôi trắng `#EDE6D6`, lục bảo `#4A9A5A`.
   - Main Landmark: **Dawnspire Citadel / Grand Castle** nhìn thấy từ Central Plaza, Main Gate và Emerald Outskirts.
2. **`CITY_DESIGN_STANDARD.md` & `FLOOR_001_AETHELGARD_DESIGN.md`:**
   - Quy mô mục tiêu: **700 m × 700 m** (MASSIVE).
   - **8 nhóm quận bắt buộc:** Central Plaza, Royal District (Grand Castle), Residential District (Garden Terraces), Commercial District (Dawnmarket), Guild District (Hall of Oaths), Crafting District (Forge & Alchemy Row), Cathedral / Temple District (Cathedral of Dawn) & Administrative District, Gate District (Main Gate & Defensive Walls).
   - Phân cấp đường phố: Đại lộ chính (14–24 m), đường quận (8–14 m), phố thương mại (6–10 m), ngõ dân cư (3–5 m).
   - Nguyên tắc hiệu năng: batching/merging theo quận & vật liệu, instancing cho prop lặp, LOD cho công trình/landmark, frustum culling, collider đơn giản chỉ cho công trình cần thiết, dọn tài nguyên sạch khi chuyển instance.
3. **`INSTANCE_WORLD_ARCHITECTURE.md` & `WORLD_ART_DIRECTION.md`:**
   - Tương thích 100% Task 017: giữ `floor_01`, `floor_01_aethelgard`, `dungeon_aethelgard_ruins`, zone keys (`SANCTUARY_PLAZA` / `STARTING_CITY`, `EMERALD_OUTSKIRTS`, `LUMINA_MYSTIC_FOREST`, `AETHELGARD_DUNGEON_GATE`), 9 spawn points, 7 portals, 3 NPCs, 3 Forest Wolves, 4 Quests, Dungeon 3 waves + Boss 3 Phase.
   - Không đưa foliage production vào Task 019-F (thuộc Task 019-G).

---

## 2. Hiện Trạng Mã Nguồn & Đồ Thị Phụ Thuộc (Graphify)

### 2.1. Hiện trạng `StartingCityBuilder.ts` (746 dòng)
- Thành phố cũ chỉ gói gọn trong `68 m × 62 m` (`x ∈ [-34, 34], z ∈ [-30, 32]`): 1 quảng trường nhỏ, 1 đài phun nước, 1 tháp đồng hồ, 6 căn nhà mẫu đơn giản, 5 đoạn tường hộp, 1 cổng Bắc, 1 đài ngắm cảnh, 14 đèn, 8 bồn hoa, 8 cây.
- Toàn bộ xây dựng nằm trong một hàm thủ tục `buildStartingCity()` cứng cho Floor 1, không có hệ thống District, không có Building Archetype Registry, không có LOD, không có static geometry batching, không thể tái sử dụng cho Floor 2–100.
- Toàn bộ dùng `StandardMaterial` đơn sắc từ `WorldMaterialPalette`, chưa có PBR materials hay chi tiết kiến trúc phong phú (ban công, mái vòm, cửa kính hoa hồng, cửa sổ khung chia ô, ống khói, hành lang vòm, lâu đài, thánh đường, khu chợ).

### 2.2. Kết quả truy vết Graphify (`graphify-out/graph.json`: 4.354 nodes, 11.669 edges, 0 import cycles)
- **`MapManager.ts`:** Gọi bởi `WorldManager.ts`. Trong `loadMap("floor_01_aethelgard")`, chạy toàn bộ map builders bên trong `this.physics.runInScope("map", () => { ... })`. `unloadCurrentMap()` gọi `section.dispose()` + `this.physics.clearScope("map")` + `this.physics.setTerrainHeightProvider(null)`.
- **`TerrainWorldBuilder.ts`:** Tạo và quản lý 42 terrain chunks (`x ∈ [-96, 96], z ∈ [-64, 160]`), đã làm phẳng chính xác toàn bộ lõi thành phố `x ∈ [-42, 42], z ∈ [-36, 38]` ở `y = 0` và kết nối `TerrainHeightProvider` vào `GroundPhysics`.
- **`GroundPhysics.ts`:** Có scoped collider ownership (`"map"` vs `"external"`), upsert chống trùng ID theo `id`, hỗ trợ terrain âm/dương và slope limit.
- **`NPCManager.ts`:** Đăng ký 3 NPC (`npc_aethelgard_guide_001` tại `(3.4, 0, -4.2)`, `npc_blacksmith` tại `(13.4, 0, -10.8)`, `npc_scholar` tại `(-17.4, 0, 3.4)`) cùng 3 cylinder collider ngoài scope `"map"`.
- **`ServerPhysicsWorld.ts` (`apps/realtime`):** Dùng các collider đồng bộ trong `FLOOR_01_BOUNDS` (`x ∈ [-64, 64], z ∈ [-30, 124]`): 12 box colliders trong thành phố (`clock_tower`, 6 tòa nhà lõi, 5 tường thành), 3 cylinder colliders chính (`city_fountain`, `north_gate_tower_W/E`), 3 platforms (`overlook_step1/step2/deck`).

---

## 3. Ràng Buộc Quan Trọng & Rủi Ro Cần Kiểm Soát

| Hạng mục | Ràng buộc / Rủi ro | Biện pháp kiểm soát |
| --- | --- | --- |
| Tương thích Outskirts / Forest / Dungeon Gate | `z > 34` là Emerald Outskirts, Forest Wolves, Lumina Forest, Dungeon Gate | Không đặt bất kỳ công trình thành phố nào vượt qua `z = 34`; mở rộng 700 m × 700 m phát triển về phía Nam, Tây, Đông quanh lõi Central Plaza |
| Tương thích collider Task 015 / 017 / 019-E-HF | `verify-task019e-hf-browser.mjs` và `ServerPhysicsWorld` kỳ vọng đúng `5` platforms, `17` boxes, `105` cylinders (102 map + 3 NPC) trong vùng chơi Floor 1 | `CityColliderManager` đăng ký đúng bộ collider playable của lõi thành phố (`12` boxes, `3` platforms, `33` cylinders) bên trong scope `"map"`; các quận ngoại vi nằm sau tường thành kiên cố được lưu metadata collider sẵn sàng cho instance thành phố mở rộng sau này |
| Hiệu năng GPU Intel UHD / RTX 3050 | 120+ công trình chi tiết nếu tạo mesh rời sẽ gây >2.000 draw calls | Gộp mesh tĩnh theo `(districtId, materialId, lodLevel)` qua `Mesh.MergeMeshes` + `InstancedMesh` cho đèn/quầy/cột lặp; chia LOD theo khoảng cách; tắt shadow cho công trình xa |
| Rò rỉ tài nguyên khi chuyển map/dungeon | 20–100 chu kỳ `floor_01_aethelgard ↔ dungeon_aethelgard_ruins` phải đạt 0 leak | Toàn bộ mesh, instance, PBR material và DynamicTexture của city do `CityDisposalManager` quản lý idempotent, gắn vào `BuiltSectionHandles.dispose()` của `MapManager` |
| Không phá NPC LOS & Quest | Aeliana, Blacksmith, Scholar không bị tường/công trình che khuất hoặc đẩy vị trí | Giữ nguyên 100% tọa độ 3 NPC và khoảng sân trống trước mặt mỗi NPC |
