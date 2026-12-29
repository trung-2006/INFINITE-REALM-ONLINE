# ASSET LICENSES — INFINITE REALM ONLINE

- **Cập nhật lần cuối:** 2026-12-29 (Task 019-B — Main Player Anime 3D Character)
- **Chính sách bản quyền:** Chỉ sử dụng tài nguyên miễn phí hợp pháp (`CC0 1.0`, `CC-BY 4.0`, `MIT`) hoặc tài nguyên tự tạo cho dự án. Tuyệt đối **không** dùng asset lậu, asset không rõ giấy phép, asset game thương mại hay nhân vật bản quyền (SAO, v.v.).
- **Nguyên tắc trung thực:** Chỉ liệt kê các file `.glb` thực sự tồn tại trên đĩa dưới `apps/web/public/assets/`. Ghi rõ tài sản nào chỉ là placeholder kiểm thử pipeline và tài sản nào còn thiếu cho Task 019-B+.

---

## 1. Danh sách Asset 3D thực tế đang có trong dự án (6 file `.glb`)

| Asset ID | Tên | File Path | Nguồn | Giấy phép | Attribution | Kích thước file | Polygon (Triangles) | Texture Size | Animation List | Trạng thái |
| --- | --- | --- | --- | --- | --- | :---: | :---: | --- | --- | --- |
| `char_anime_swordsman_player` | **Aethelgard Anime Swordsman (Main Player)** | `apps/web/public/assets/characters/anime_swordsman_player.glb` | Base mesh/rig: [Pixiv VRoid Studio Official Sample `HairSample_Male.vrm`](https://github.com/madjin/vrm-samples/blob/master/vroid/beta/HairSample_Male.vrm) + 1K PBR Swordsman retexture & 11 skeletal clips (`scripts/build-anime-player-glb.mjs`) | **CC0 1.0** | Base model: Pixiv VRoid Studio Sample (CC0 1.0 Public Domain, Commercial Allowed); Outfit PBR styling & 11 animations: INFINITE REALM ONLINE (CC0 1.0) | `6,467.8 KB` (`6.32 MB`) | `24,858` | `17× <= 1024×1024 PNG` (1K PBR Albedo + Normal) | `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`, `LAND`, `ATTACK`, `ATTACK_2`, `SKILL`, `HURT`, `DEAD` (18 mapped bones) | **Production Candidate — Nhân vật Player chính thức (Task 019-B)** |
| `char_humanoid_showcase` | Humanoid Rigged Showcase (`CesiumMan`) | `apps/web/public/assets/characters/humanoid_cesium_man.glb` | [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan) | **CC-BY 4.0** | Model by Analytical Graphics, Inc. (Cesium) — CC-BY 4.0 | `427.8 KB` | `4,672` | `1× 1024×1024 JPEG` | `Anim_0` (Walk cycle, 19 joints) | **Pipeline Test Asset Only** (KHÔNG dùng làm Player chính thức) |
| `monster_beast_fox` | Quadruped Beast Showcase (`Fox`) | `apps/web/public/assets/monsters/beast_fox.glb` | [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox) | **CC0 1.0** (Model) / **CC-BY 4.0** (Rig & Animation) | Model by PixelMannen (CC0); Rigging & animation by Tomáš Mariančík / tomkranis (CC-BY 4.0) | `159.0 KB` | `576` | `1× 1024×1024 PNG` | `Survey`, `Walk`, `Run` (24 joints) | **Placeholder kiểm thử Pipeline** |
| `env_fantasy_street_lantern` | Fantasy Street Lantern (`Lantern`) | `apps/web/public/assets/environments/fantasy_street_lantern.glb` | [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern) | **CC0 1.0** | Initial model by Microsoft / sbtron; updates by Frank Galligan (CC0 1.0 Public Domain) | `9,340.1 KB` | `5,394` | `4× 2048×2048 PNG` (Albedo, Normal, MetallicRoughness, Emissive) | None (static prop) | **Production Candidate** (cần tối ưu nén 1K KTX2/WebP ở Task 019-B) |
| `weapon_aether_broadsword` | Aether Apprentice Broadsword | `apps/web/public/assets/weapons/aether_broadsword.glb` | Tự tạo cho dự án (`scripts/generate-showcase-weapon-glb.mjs`) | **CC0 1.0** | INFINITE REALM ONLINE Project (Self-authored binary glTF 2.0) | `54.9 KB` | `512` | Textureless (`4× PBR MetallicRoughness + Emissive` materials) | None (attachable weapon) | **Self-authored Placeholder** (gắn socket tay phải) |
| `effect_pbr_calibration_bottle` | PBR Calibration Vessel (`WaterBottle`) | `apps/web/public/assets/effects/pbr_material_test_bottle.glb` | [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/WaterBottle) | **CC0 1.0** | Model by Microsoft (CC0 1.0 Public Domain) | `8,756.5 KB` | `4,510` | `4× 2048×2048 PNG` (Albedo, Normal, MetallicRoughness, Occlusion) | None (calibration test) | **PBR Material Calibration Test** (chỉ dùng trong Showcase Scene) |

---

## 2. Danh sách Asset 3D còn thiếu (Kế hoạch bổ sung từ Task 019-B trở đi)

| Danh mục (`apps/web/public/assets/`) | Hiện có | Còn thiếu để thay thế hoàn chỉnh Floor 1 |
| --- | :---: | --- |
| `characters/` | **1 Production (`anime_swordsman_player.glb`)** + 1 test (`CesiumMan`) | Nhân vật nữ chính / tùy chọn class (Mage, Ranger) trong các task sau |
| `npcs/` | 0 | 3 NPC Anime Fantasy: Aeliana (Guide), Blacksmith, Scholar |
| `monsters/` | 1 placeholder (`Fox`) | Forest Wolf, Dungeon Wolf, Skeleton Guard, Ancient Guardian Elite |
| `bosses/` | 0 | Ancient Ruin Guardian (Boss 3-Phase + anim Telegraph/Rampage) |
| `weapons/` | 1 placeholder (`Aether Broadsword`) | Bộ vũ khí theo cấp/độ hiếm (Staff, Greatsword, Dagger, Shield) |
| `armor/` | 0 | Helmet, Chest Armor, Gloves, Boots, Accessory theo 6 slot Equipment |
| `buildings/` | 0 | Nhà phố Anime Fantasy, Guild Hall, Tháp đồng hồ, Tường thành & Cổng Bắc |
| `vegetation/` | 0 | Cây xanh, bụi cỏ, hoa, cây rừng Lumina (hỗ trợ Thin Instances + LOD) |
| `environments/` | 1 (`Lantern`) | Đá, cầu gỗ, tinh thể ma thuật, cổng Dungeon cổ đại, bệ điện thờ |
| `textures/` | 0 | Shared PBR textures tối ưu 512/1024 (Cobblestone, Meadow Grass, Dirt Road, Ancient Stone) |
| `effects/` | 1 calibration (`WaterBottle`) | Mesh VFX kỹ năng & hào quang (Crescent Slash arc, Whirlwind, Boss Shockwave) |
| `ui/` | 0 | Bộ icon kỹ năng, trang bị, vật phẩm và huy hiệu Guild chuẩn 2D |
