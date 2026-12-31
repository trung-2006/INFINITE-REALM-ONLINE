# TASK 019-F — FLOOR 1 SANCTUARY CAPITAL CITY ARCHITECTURE DESIGN

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** `e0246419b4f280a88b8bc32fab9490e969ea4e58`
- **Mục tiêu:** Thiết kế kiến trúc module hóa `apps/web/src/game/city/` tái sử dụng cho 100 Floor và triển khai chi tiết **Floor 1 — Sanctuary Capital (Kingdom of Aethelgard)** quy mô 700 m × 700 m với 8 nhóm quận, các landmark biểu tượng, hệ thống công trình đa biến thể PBR, đường phố, LOD, batching và tương thích 100% Task 005–019-E-HF.

---

## 1. Kiến Trúc Module (`apps/web/src/game/city/`)

| # | Module | Trách nhiệm |
| :-: | --- | --- |
| 1 | `CityTypes.ts` | Định nghĩa kiểu dữ liệu chuẩn hóa cho 100 Floor: `CityDefinition`, `CityDistrictDef`, `CityBuildingSpec`, `CityBuildingArchetype`, `CityLandmarkSpec`, `CityStreetSpec`, `CityInteriorSlot`, `CityLODLevel`, `CityStats`. |
| 2 | `CityConfig.ts` | Cấu hình dữ liệu đầy đủ cho **Floor 1 — Sanctuary Capital** (`FLOOR_01_SANCTUARY_CAPITAL_CONFIG`): 700 m × 700 m, 8 quận, 10+ landmark, >120 công trình đa biến thể, mạng lưới đại lộ/phố/ngõ/quảng trường, danh mục cửa nội thất tương lai. |
| 3 | `CityRegistry.ts` | Đăng ký & tra cứu `CityDefinition` theo `mapId` / `floorId` (mở rộng Floor 2–100 chỉ cần thêm config vào registry). |
| 4 | `CityMaterialManager.ts` | Quản lý vật liệu PBR và `DynamicTexture` procedural cho kiến trúc (đá vôi trắng Aethelgard, tường vữa gỗ, đá tối, lát đá cuội, ngói đỏ, ngói xanh hoàng gia, mái đồng/vàng mặt trời, cửa sổ phát sáng, kính hoa hồng, gạch lò rèn, mái hiên chợ); độc lập với `WorldMaterialPalette`, dispose sạch. |
| 5 | `CityRoofGenerator.ts` | Sinh hình học mái đa dạng: mái dốc đầu hồi (gable), mái bốn mặt (hipped), chóp nhọn gothic (spire), mái vòm (dome), mái răng cưa thành lũy (battlement), mái xưởng nghiêng (shed), kèm ống khói và cửa sổ mái (dormer). |
| 6 | `CityFacadeGenerator.ts` | Sinh chi tiết mặt tiền: bệ đá plinth, khung gỗ nổi half-timber, cửa vòm, cửa sổ chia ô phát sáng, tầng trên nhô ra (jetty), ban công gỗ/đá, mái hiên cửa hàng, trụ chống tường (buttress). |
| 7 | `CityBuildingGenerator.ts` | Tổ hợp 10 archetype công trình (`MEDIEVAL_HOUSE`, `MULTI_FLOOR_TOWNHOUSE`, `SHOP`, `INN`, `BLACKSMITH_WORKSHOP`, `GUILD_HALL`, `WATCH_TOWER`, `CASTLE_KEEP`, `RELIGIOUS_CHAPEL`, `WAREHOUSE`) với biến thể có kiểm soát theo seed xác định. |
| 8 | `CityBuildingFactory.ts` | Dựng công trình theo quận và gộp tĩnh (`Mesh.MergeMeshes` theo cặp `(district, material, lod)`) để giữ draw calls thấp nhưng vẫn giữ chi tiết hình học cao. |
| 9 | `CityStreetBuilder.ts` | Dựng mạng lưới đại lộ chính, đường quận, phố thương mại, ngõ dân cư, quảng trường công cộng, cầu/bậc thang, cổng kết nối và hàng đèn/biển chỉ dẫn bằng `InstancedMesh`. |
| 10 | `CityLandmarkBuilder.ts` | Dựng các công trình biểu tượng có silhouette rõ từ xa: **Dawnspire Citadel (Grand Castle)**, **Cathedral of Dawn**, **Grand Clock Tower**, **Central Sun Fountain**, **Grand Market Hall**, **Monumental North Gate & Defensive Walls**, **Walkable Observation Terrace**. |
| 11 | `CityDistrictManager.ts` | Quản lý 8 quận chức năng (bounds, tâm quận, mesh LOD0/LOD1/LOD2, thống kê số công trình & mesh từng quận). |
| 12 | `CityInteriorRegistry.ts` | Đăng ký tọa độ cửa và metadata các nội thất tương lai (Guild Hall, Adventurer Inn, Blacksmith Workshop, Arcane Library, Cathedral Dawn Vault, Grand Castle Hall) — đảm bảo không có collider chặn cửa. |
| 13 | `CityColliderManager.ts` | Đăng ký collider vùng chơi (`box`, `cylinder`, `platform`) tương thích tuyệt đối với `ServerPhysicsWorld` và `GroundPhysics` (scope `"map"`), lưu danh mục collider mở rộng cho vùng 700 m × 700 m, dispose idempotent. |
| 14 | `CityLODManager.ts` | Chuyển đổi mức chi tiết LOD0 (≤95 m), LOD1 (95–220 m), LOD2 (>220 m) và culling theo khoảng cách cho các quận & landmark. |
| 15 | `CityDisposalManager.ts` | Theo dõi và giải phóng toàn bộ mesh, instance, material, texture, TransformNode theo cơ chế idempotent (`0` leak). |
| 16 | `CityWorldBuilder.ts` | Bộ điều phối mỏng kết nối toàn bộ module, cung cấp `build()`, `update(camX, camZ, elapsedSeconds)`, `getStats()`, `dispose()`. |
| 17 | `index.ts` | Barrel export chuẩn của subsystem `city/`. |

---

## 2. Quy Hoạch 8 Nhóm Quận — Sanctuary Capital (700 m × 700 m)

Lõi trung tâm `SANCTUARY_PLAZA` (`x ∈ [-34, 34], z ∈ [-30, 32]`) giữ nguyên 100% vị trí spawn, portal, NPC và collider gameplay; 8 nhóm quận trải rộng ra toàn bộ footprint `x ∈ [-350, 350], z ∈ [-350, 32]` (giữ phía Bắc `z > 34` hoàn toàn thông thoáng cho Emerald Outskirts, Lumina Forest và Dungeon Gate):

| # | District ID | Tên quận | Vùng tọa độ (X, Z) | Bản sắc kiến trúc & chức năng | Landmark / Điểm nhấn |
| :-: | --- | --- | --- | --- | --- |
| 1 | `CENTRAL_PLAZA` | Sanctuary Central Plaza | `X [-34..34], Z [-30..32]` | Quảng trường đá trắng vòng mặt trời, đại lộ chữ thập, nơi spawn & giao nhiệm vụ Aeliana | **Sun Fountain**, Dawn Rune Ring, 6 công trình lõi nâng cấp chi tiết |
| 2 | `GATE_DISTRICT` | North Gate & Bastion | `X [-64..64], Z [18..34]` | Cổng thành đá trắng hai tháp 16 m, cầu vòm trên cao, cờ xanh-đỏ, tường thành 2 lớp & tháp canh góc | **Monumental Main Gate**, Inner & Outer Defensive Walls |
| 3 | `CRAFTING_DISTRICT` | Forge & Alchemy Row | `X [14..165], Z [-65..26]` | Xưởng rèn đá sẫm–gạch lò, ống khói cao, mái xưởng nghiêng, kho quặng; bao quanh `npc_blacksmith` | **Great Aether Forge**, Smeltery Chimneys, Overlook Terrace |
| 4 | `COMMERCIAL_DISTRICT` | Dawnmarket Quarter | `X [-20..175], Z [-165..-34]` | Chợ lớn mái vòm mở, phố thương mại 2 tầng có mái hiên đỏ-vàng, quảng trường thương nhân, kho hàng | **Grand Market Hall**, Merchant Arcade, Striped Stalls |
| 5 | `GUILD_DISTRICT` | Hall of Oaths Quarter | `X [-175..-36], Z [-115..18]` | Khu hội quán & học thuật gần `npc_scholar` và `Guild Hall`, hành lang vòm, tháp phụ xanh hoàng gia | **Grand Hall of Oaths**, Arcane Courtyard, Banner Colonnade |
| 6 | `RESIDENTIAL_DISTRICT` | Garden Terraces | `X [-285..-42], Z [-230..24]` | Cụm nhà ở 1–3 tầng nửa gỗ ốp vữa trắng, mái ngói đỏ/cam/xanh đa dạng, ngõ lát đá, quảng trường giếng nước | **West Terrace Wells**, Multi-story Timber Townhouses |
| 7 | `CATHEDRAL_DISTRICT` | Cathedral of Dawn | `X [-195..-55], Z [-290..-130]` | Khu thánh địa yên tĩnh, sân lễ nghi đá trắng, cột chống gothic, kính hoa hồng mặt trời | **Cathedral of Dawn** (70 m), **Grand Clock Tower**, Dawn Obelisk |
| 8 | `ROYAL_DISTRICT` | Royal Citadel & Civic Quarter | `X [-150..150], Z [-340..-165]` | Trục hoàng gia lát đá rộng 22 m dẫn tới lâu đài trung tâm cùng khu hành chính Tòa Thị Chính & Văn Khố | **Dawnspire Citadel / Grand Castle** (115 m, rotating Sun Disc), **City Hall** |

---

## 3. Chiến Lược Hiệu Năng & Tích Hợp Runtime

- **Static Geometry Batching:** Công trình trong từng quận được gộp thành các mesh tĩnh theo vật liệu và bậc LOD (`LOD0` đầy đủ chi tiết, `LOD1` khối kiến trúc rút gọn), giảm từ hàng nghìn mesh nhỏ xuống khoảng `~110–150` mesh toàn thành phố.
- **Instancing:** Đèn đường, quầy chợ, cờ hiệu, cột đèn ngoại vi dùng `InstancedMesh` dùng chung template.
- **Shadow Budget:** Chỉ các landmark/công trình lõi gần Central Plaza đăng ký `shadowGenerator.addShadowCaster(...)`; toàn bộ công trình ngoại vi tắt castShadow để giữ ổn định trên Intel UHD và RTX 3050.
- **Tích hợp `MapManager.ts` & `StartingCityBuilder.ts`:**
  - `StartingCityBuilder.ts` trở thành adapter mỏng gọi `CityWorldBuilder` (qua `getCityDefinitionForMap("floor_01_aethelgard")`), trả về `BuiltSectionHandles` (có thêm trường `city?: CityWorldBuilder`).
  - `MapManager.ts` lưu `city: CityWorldBuilder | null` trên `LoadedMapRuntime` và `WorldManager.ts` expose `getCityBuilder()`.
  - `GameEngine.ts` bổ sung `getCityDiagnostics()` phục vụ kiểm thử và benchmark thực tế.
- **Không phá vỡ Task 005–019-E-HF:** Toàn bộ 12 box collider, 3 platform, 33 cylinder collider trong lõi thành phố giữ nguyên ID và tọa độ; 3 NPC giữ nguyên vị trí và không bị che khuất LOS; `z > 34` giữ nguyên địa hình và gameplay Outskirts/Forest/Dungeon Gate.
