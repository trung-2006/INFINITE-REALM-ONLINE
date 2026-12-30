# INFINITE REALM ONLINE — FLOOR 001 AETHELGARD DESIGN (VERTICAL SLICE)

- **Tài liệu:** Bản thiết kế chi tiết Floor 1 — **Aethelgard**, vertical slice chuẩn của toàn bộ dự án.
- **Thuộc task:** Task 019-D-PRE — 100-Floor World Design Foundation.
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**.
- **Phạm vi:** Tài liệu thuần thiết kế. **Không sửa map hiện tại**, không thay đổi `WorldConfig`, `MapConfig`, `ZoneConfig`, `WorldRegistry`, NPC/Enemy/Boss, `GameEngine`, `WorldStateRenderer`, asset hay gameplay hiện có trong Task 019-D-PRE.
- **Nguyên tắc bảo tồn:** Giữ nguyên Boss **ANCIENT RUIN GUARDIAN** (600 HP, 3 Phase), NPC hiện có (**Aeliana**, **Blacksmith**, **Scholar**), **3 Forest Wolves**, **4 quest** hiện có, toàn bộ zone key/alias/spawn/portal/instance key của Task 017. Phần thiết kế không gian mở rộng dưới đây là định hướng cho map tương lai, **không thay thế runtime hiện tại**.
- **Tham chiếu:** [WORLD_BIBLE.md](WORLD_BIBLE.md) · [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) · [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md) · [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) · [WORLD_ART_DIRECTION.md](WORLD_ART_DIRECTION.md) · [../TASK_017_REPORT.md](../TASK_017_REPORT.md)

---

## 1. Tổng Quan Floor 1 — Aethelgard

- **Floor ID:** `floor_01` · **Floor Name:** Aethelgard · **Region ID:** `region_01_aethelgard`
- **Cấp độ:** Lv 1–5 (Boss Lv.5).
- **Bản sắc:** Vương quốc Anime Fantasy khởi đầu — thành phố lâu đài trắng trên đồng cỏ lục bảo, mái ngói đỏ-vàng, biểu tượng mặt trời mọc, lời thề **Dawn Oath** và **Dawn Sigil** đang mờ dần.
- **Palette:** Trắng ngà `#F4F1E6`, xanh hoàng gia `#1E4FA3`, vàng mặt trời `#E8B923`, ngói đỏ `#B5482A`, lục bảo `#4A9A5A`.
- **Vai trò vertical slice:** Floor 1 là khuôn mẫu cho toàn bộ 100 Floor về: thành phố massive đủ 8 nhóm quận, chuỗi instance nối tiếp, dungeon 4 khu vực với 2 Seal Gate + 3 wave, Boss 3 Phase, bí mật liên kết, và luồng nhiệm vụ dẫn dắt người chơi.

### 1.1. Luồng Hành Trình Tổng Thể

```mermaid
flowchart LR
  C["Sanctuary Capital\n(CITY · inst_f001_city_01)"] --> O["Emerald Outskirts\n(WILDERNESS · inst_f001_outskirts_01)"]
  O --> F["Lumina Mystic Forest\n(FOREST · inst_f001_forest_01)"]
  F --> G["Ancient Ruins & Dungeon Gate\n(WILDERNESS · inst_f001_ruins_gate_01)"]
  G --> D["Aethelgard Ancient Ruins\n(DUNGEON · inst_f001_dungeon_runId)"]
  D --> B["Boss Arena\n(BOSS_ARENA · inst_f001_boss_runId)"]
  O -. "nhánh phụ: đường thương nhân" .-> V1["Hearthford\n(VILLAGE tương lai)"]
  F -. "nhánh phụ: bìa rừng" .-> V2["Sylvan Rest\n(VILLAGE tương lai)"]
  C -. "bí mật" .-> S1["Hidden Crypt of the Dawn Vault\n(SECRET_AREA tương lai)"]
  F -. "bí mật" .-> S2["Lumina Crystal Cave\n(SECRET_AREA tương lai)"]
```

---

## 2. Hiện Trạng Runtime Task 017 (Phải Giữ Nguyên)

### 2.1. Zone, Map & Instance Hiện Tại

| Zone key (canonical) | Legacy zone | Tên hiển thị | Map ID | Bounds hiện tại | Capacity | Level | Policy | Instance key runtime |
| --- | --- | --- | --- | --- | :---: | :---: | --- | --- |
| `SANCTUARY_PLAZA` | `STARTING_CITY` | Sanctuary Plaza — Thành Khởi Đầu | `floor_01_aethelgard` | X −35…35, Z −34…34 | 30 | 1 | `SHARDED_ZONE` | `inst_f1_sanctuary_plaza_01` (overflow `_02`) |
| `EMERALD_OUTSKIRTS` | `OUTSKIRTS` | Emerald Outskirts — Ngoại Ô Thảo Nguyên | `floor_01_aethelgard` | X −70…70, Z −34…70 | 30 | 1 | `SHARDED_ZONE` | `inst_f1_emerald_outskirts_01` |
| `LUMINA_MYSTIC_FOREST` | `MYSTIC_FOREST` | Lumina Mystic Forest — Rừng Huyền Bí | `floor_01_aethelgard` | X −70…70, Z 70…106 | 25 | 2 | `SHARDED_ZONE` | `inst_f1_lumina_mystic_forest_01` |
| `AETHELGARD_DUNGEON_GATE` | `DUNGEON_GATE` | Aethelgard Dungeon Gate — Cổng Hầm Ngục | `floor_01_aethelgard` | X −70…70, Z 106…136 | 25 | 2 | `SHARDED_ZONE` | `inst_f1_aethelgard_dungeon_gate_01` |
| `AETHELGARD_ANCIENT_RUINS` | `DUNGEON_ENTRANCE` (+ sub-zones `DUNGEON_CORRIDOR`, `DUNGEON_SANCTUARY`, `DUNGEON_BOSS_CHAMBER`) | Aethelgard Ancient Ruins — Hầm Ngục Tầng 1 | `dungeon_aethelgard_ruins` | X −24…24, Z −35…108 | 5 | 2 | `PRIVATE_DUNGEON` | `dng_srv_*` / `dng_pty_*` |

### 2.2. Spawn Points Hiện Tại

| Spawn ID | Zone | Vị trí | Ghi chú |
| --- | --- | --- | --- |
| `spawn_starting_city` | `SANCTUARY_PLAZA` | `(0, 0, -7)` | Quảng Trường Trung Tâm |
| `spawn_city_north_gate` | `SANCTUARY_PLAZA` | `(0, 0, 26)` | Bên Trong Cổng Bắc |
| `spawn_outskirts` | `EMERALD_OUTSKIRTS` | `(0, 0, 39)` | Cổng Bắc Thảo Nguyên |
| `spawn_outskirts_north` | `EMERALD_OUTSKIRTS` | `(0, 0, 63)` | Bìa Bắc Thảo Nguyên |
| `spawn_mystic_forest` | `LUMINA_MYSTIC_FOREST` | `(0, 0, 75)` | Lối Vào Rừng Huyền Bí |
| `spawn_mystic_forest_north` | `LUMINA_MYSTIC_FOREST` | `(0, 0, 99)` | Lối Ra Phía Bắc Rừng |
| `spawn_dungeon_gate` | `AETHELGARD_DUNGEON_GATE` | `(0, 0, 111)` | Sân Chờ Cổng Hầm Ngục |
| `spawn_dungeon_exit_return` | `AETHELGARD_DUNGEON_GATE` | `(0, 0, 113.5)` | Trước Cổng Cổ Đại |
| `spawn_dungeon_entrance` | `AETHELGARD_ANCIENT_RUINS` | `(0, 0, -28)` | Tiền Sảnh Cổ Tháp |

### 2.3. Portals Hiện Tại

| Portal ID | Nguồn → Đích | Vị trí nguồn | Spawn đích | Ghi chú |
| --- | --- | --- | --- | --- |
| `portal_city_to_outskirts` | `SANCTUARY_PLAZA` → `EMERALD_OUTSKIRTS` | `(0, 0, 32)` | `spawn_outskirts` | Cổng Bắc |
| `portal_outskirts_to_city` | `EMERALD_OUTSKIRTS` → `SANCTUARY_PLAZA` | `(0, 0, 36)` | `spawn_city_north_gate` | Cổng Thành |
| `portal_outskirts_to_forest` | `EMERALD_OUTSKIRTS` → `LUMINA_MYSTIC_FOREST` | `(0, 0, 68)` | `spawn_mystic_forest` | Lối Bắc |
| `portal_forest_to_outskirts` | `LUMINA_MYSTIC_FOREST` → `EMERALD_OUTSKIRTS` | `(0, 0, 72)` | `spawn_outskirts_north` | Lối Nam |
| `portal_forest_to_gate` | `LUMINA_MYSTIC_FOREST` → `AETHELGARD_DUNGEON_GATE` | `(0, 0, 104)` | `spawn_dungeon_gate` | Đường Cổ |
| `portal_gate_to_forest` | `AETHELGARD_DUNGEON_GATE` → `LUMINA_MYSTIC_FOREST` | `(0, 0, 108)` | `spawn_mystic_forest_north` | Lối Về |
| `portal_gate_to_dungeon` | `AETHELGARD_DUNGEON_GATE` → `AETHELGARD_ANCIENT_RUINS` | `(0, 0, 118.5)` | `spawn_dungeon_entrance` | `isDungeonPortal: true`, `dungeonId: dungeon_aethelgard_ancient_ruins` |

### 2.4. NPC, Quái & Quest Hiện Tại

| Thực thể | ID / Vị trí | Ghi chú |
| --- | --- | --- |
| **Aeliana** — Aethelgard Guide | `npc_aethelgard_guide_001` / `(3.4, 0, -4.2)` | Giver & turn-in của cả 4 quest hiện có; GLB `npc_aeliana_guide.glb` |
| **Blacksmith** — Forge Master | `npc_blacksmith` / `(13.4, 0, -10.8)` | NPC rèn hiện có; GLB `npc_blacksmith.glb` |
| **Scholar** — Arcane Researcher | `npc_scholar` / `(-17.4, 0, 3.4)` | NPC tri thức hiện có; GLB `npc_scholar.glb` |
| **Forest Wolf ×3** | `enemy_forest_wolf_001..003` trong `EMERALD_OUTSKIRTS` | Quái cấp thấp duy nhất hiện có ngoài dungeon |
| **Quest 1 — Welcome to Aethelgard** | `quest_welcome_aethelgard` | Nói chuyện với Aeliana; thưởng 50 EXP, 20 Gold |
| **Quest 2 — First Hunt** | `quest_first_hunt` | Tiêu diệt 3 Forest Wolf; thưởng 100 EXP, 40 Gold |
| **Quest 3 — Wolf Hunter** | `quest_wolf_hunter` | Thu thập 3 Wolf Fang (nhặt mới sau khi nhận quest); thưởng 150 EXP, 60 Gold |
| **Quest 4 — A New Beginning** | `quest_new_beginning` | Hoàn thành 3 quest trên + báo cáo Aeliana; thưởng 200 EXP, 100 Gold, Wolf Fang Necklace |

> **Lưu ý:** Toàn bộ ID, tọa độ, chỉ số, phần thưởng trên là hiện trạng Task 017/012/013 và **không được thay đổi** trong Task 019-D-PRE.

---

## 3. A. Sanctuary Capital (Aethelgard)

### 3.1. Vai Trò & Quy Mô

Sanctuary Capital là **thành phố trung tâm massive** của Floor 1 — trái tim của vương quốc Aethelgard, nơi hội tụ **8 nhóm quận chức năng** theo chuẩn [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md). Trong runtime hiện tại, `SANCTUARY_PLAZA` (bounds X −35…35, Z −34…34) là **lõi quảng trường trung tâm**; thiết kế tương lai mở rộng thành Sanctuary Capital quy mô 700 m × 700 m với lõi hiện tại nằm tại Central Plaza, giữ nguyên mọi tọa độ spawn/NPC/portal hiện có.

**Palette thành phố:** trắng ngà `#F4F1E6`, xanh hoàng gia `#1E4FA3`, vàng mặt trời `#E8B923`, ngói đỏ `#B5482A`, đá vôi trắng `#EDE6D6`, lục bảo `#4A9A5A`.

**Kiến trúc chủ đạo:** đá vôi trắng, mái ngói đỏ-vàng, biểu tượng mặt trời mọc trên mọi công trình dân sự, tháp canh vuông có cờ xanh hoàng gia, đèn lồng vàng ấm, cổng vòm đá trắng chạm hình đĩa mặt trời.

### 3.2. Master Plan & Các Quận

| Quận | Chức năng | Thành phần chính | Vị trí tương đối so với Central Plaza hiện tại | Dịch vụ / POI |
| --- | --- | --- | --- | --- |
| **Central Plaza** | Trung tâm spawn, giao tiếp, bảng nhiệm vụ, event | Quảng trường đá trắng đường kính ~80 m, đài phun nước mặt trời, đài quan sát hướng, bảng nhiệm vụ, khu vực biểu diễn | Lõi hiện tại (X −35…35, Z −34…34), spawn `spawn_starting_city` (0,0,-7) | Aeliana `(3.4,0,-4.2)`, bảng quest, biển chỉ 4 hướng, điểm trở về sau dungeon |
| **Royal District** | Quyền lực, main quest, lore hoàng gia | **Grand Castle** (lâu đài trắng mái xanh-vàng, tháp cờ, sân trong, hào khô), phòng hội đồng, tượng vua sáng lập | Phía Bắc/Đông Bắc Central Plaza (sau tường thành nội) | NPC quan chức tương lai, cổng vào Grand Castle (mở theo tiến trình), điểm ngắm toàn thành |
| **Residential District** | Nhà ở, sinh hoạt, lore đời thường | Cụm nhà mái đỏ, ngõ đá, giếng làng, vườn nhỏ, tiệm bánh, quảng trường nhỏ | Phía Tây/Tây Bắc Central Plaza | NPC ambient, nhà trọ/nghỉ, lore về Dawn Oath |
| **Commercial District** | Chợ, thương nhân, đổi chác | Chợ trung tâm có mái che, dãy phố buôn 2 bên đại lộ, kho hàng nhỏ, quầy hàng lưu niệm | Phía Nam/Đông Nam Central Plaza, dọc đại lộ chính | Thương nhân tương lai, quầy dược phẩm, kho/ngân hàng |
| **Guild District** | Hiệp hội, party, bảng tin, nhiệm vụ phụ | Tòa nhà Guild Hall mái vòm, bảng tin nhiệm vụ, quầy đăng ký party, phòng họp nhóm | Phía Tây Nam Central Plaza | Guild/Party hub tương lai; gần Scholar |
| **Crafting District** | Rèn, chế tạo, kho vật liệu | Xưởng rèn của Blacksmith, lò than, bàn chế tạo, kho quặng, sân thử vũ khí | Phía Đông Central Plaza, quanh `npc_blacksmith` `(13.4,0,-10.8)` | Rèn/chế tạo tương lai; giữ nguyên vị trí Blacksmith hiện tại |
| **Cathedral / Temple** | Tôn giáo, di sản Dawn Sigil, lore First Architects | **Cathedral** đá trắng-vàng mái vòm cao, cửa kính mặt trời, tháp chuông bình minh, nghĩa trang anh hùng | Phía Bắc Central Plaza, nhìn thẳng trục Grand Castle | Hầm mộ Hidden Crypt (Secret tương lai), NPC tu sĩ tương lai |
| **Administrative District** | Hành chính, văn khố, bảng tin thành phố | Tòa thị chính mái xanh, thư viện, văn phòng hội đồng, đài thiên văn nhỏ | Giữa Commercial và Royal, gần đại lộ chính | Bảng thông báo sự kiện, lore văn bản |
| **Gate District / Main Gate** | Cổng thành, kiểm soát ra vào, bến xe | **Main Gate** đá trắng-vàng, trạm gác, biển chỉ đường, bãi xe hàng, quầy nhiệm vụ tiền đồn | Phía Bắc Central Plaza tại `(0,0,32)` | `portal_city_to_outskirts` → Emerald Outskirts; NPC gác tương lai |

> **Ghi chú tương thích:** `SANCTUARY_PLAZA` hiện tại đã chứa đủ dấu ấn của Central Plaza, Crafting (Blacksmith), Guild/Học giả (Scholar), và Gate (spawn_city_north_gate + portal_city_to_outskirts). Các quận còn lại là quy hoạch mở rộng tương lai ra ngoài bounds hiện tại; **không dịch chuyển NPC, spawn hay portal hiện có**.

### 3.3. Landmark & Công Trình Biểu Tượng

| Loại | Tên | Mô tả thiết kế |
| --- | --- | --- |
| Main Landmark | **Grand Castle** | Lâu đài trắng cao 90 m với 4 tháp mái xanh-vàng, cổng chính chạm đĩa mặt trời, sân trong có tượng vua đầu tiên; nhìn thấy từ Central Plaza và Main Gate |
| Secondary Landmark | **Cathedral of Dawn** | Thánh đường mái vòm trắng-vàng cao 70 m, cửa kính hoa hồng hình mặt trời mọc, tháp chuông vang lúc bình minh |
| Secondary Landmark | **Main Gate** | Cổng thành đá trắng cao 24 m, hai tháp gác, cờ xanh hoàng gia, cổng mở về phía Emerald Outskirts |
| Secondary Landmark | **Sun Fountain** | Đài phun nước mặt trời ở Central Plaza, điểm hẹn tự nhiên của người chơi |
| Secondary Landmark | **Dawn Obelisk** | Cột đá khắc 3 rune (liên kết bí mật Dawn Vault) đặt tại sân Cathedral |

### 3.4. Dịch Vụ & Luồng Người Chơi Trong Thành Phố

- **Vừa vào game:** spawn `spawn_starting_city` `(0,0,-7)` → thấy Sun Fountain, Aeliana ngay gần `(3.4,0,-4.2)` → nhận quest Welcome to Aethelgard.
- **Blacksmith** `(13.4,0,-10.8)` ở rìa Crafting District — có thể bổ sung chức năng rèn/chế tạo ở task sau, nhưng hiện giữ nguyên NPC.
- **Scholar** `(-17.4,0,3.4)` ở rìa Guild/Temple — lore về Dawn Sigil, First Architects và gợi ý về Lumina.
- **Hướng ra ngoài:** đại lộ chính từ Central Plaza đi về phía Bắc tới `spawn_city_north_gate` `(0,0,26)` → Main Gate `(0,0,32)` → `portal_city_to_outskirts` → `spawn_outskirts` `(0,0,39)`.
- **Quay về:** `portal_outskirts_to_city` `(0,0,36)` → `spawn_city_north_gate` `(0,0,26)`.
- **An toàn:** không quái, không PvP; đủ dịch vụ trong bán kính đi bộ ngắn quanh Central Plaza.

### 3.5. Không Gian Công Cộng, Hạn Chế & Điều Hướng

- **Public Spaces:** Central Plaza (80 m), quảng trường nhỏ Residential (20 m), sân trước Cathedral, sân trong Grand Castle (mở theo quest), khu vườn ven tường thành.
- **Restricted Areas:** sảnh trong Grand Castle (mở sau khi hoàn thành quest Floor 1 tương lai), hầm mộ Cathedral (Dawn Vault — mở bằng 3 rune obelisk ở Ancient Ruins), kho vũ khí Crafting.
- **Vertical Architecture:** tường thành cao 20–30 m; tháp Grand Castle 90 m; Cathedral 70 m; đường đi bộ có bậc thang và cầu đá; không có khoảng rơi không thể thoát.
- **Wayfinding:** Main Landmark Grand Castle nhìn thấy từ mọi hướng; biển chỉ dẫn tại Central Plaza (Bắc: Main Gate/Emerald Outskirts, Đông: Crafting, Tây: Guild/Residential, Nam: Commercial, Đông Bắc: Grand Castle, Tây Bắc: Cathedral).

---

## 4. B. Emerald Outskirts

### 4.1. Vai Trò & Bố Cục

**Emerald Outskirts** là vùng hoang dã cấp thấp đầu tiên (Lv 1), nơi người chơi rời thành phố lần đầu để làm quen chiến đấu và khám phá. Trong runtime hiện tại là zone `EMERALD_OUTSKIRTS` (X −70…70, Z −34…70), spawn `spawn_outskirts` `(0,0,39)` và `spawn_outskirts_north` `(0,0,63)`.

**Địa hình & thành phần bắt buộc:**

| Khu vực | Mô tả thiết kế | Vị trí tương đối |
| --- | --- | --- |
| **Đồng cỏ lục bảo (Grasslands)** | Đồng cỏ xanh trải rộng, hoa dại vàng-trắng, bụi cây, đá ven đường, cối xay gió nhỏ ở xa | Phần trung tâm phía Nam, từ Z 34–55 |
| **Đồi (Hills)** | Đồi cỏ thoai thoải, mỏm đá trắng, cây đơn độc, điểm ngắm thành phố | Hai bên sườn Đông/Tây, Z 40–65 |
| **Đường thương nhân (Merchant Road)** | Đường đá sỏi rộng 6–8 m, cột mốc dặm, xe hàng bỏ không, biển chỉ hướng Hearthford, đèn dầu ven đường | Trục Bắc–Nam nối thành phố với bìa rừng, rẽ nhánh Tây tới Hearthford |
| **Sông (River)** | Sông Silverbrook uốn khúc từ Tây sang Đông, cầu đá nhỏ, bãi sỏi, thác nhỏ | Cắt ngang đồng cỏ, có 2 cầu qua sông |
| **Hồ (Lake)** | Hồ nước trong phản chiếu bầu trời, bến gỗ, bè nhỏ, hoa súng | Phía Đông Bắc ngoại thành |
| **Trang trại (Farms)** | 3–4 cụm trang trại mái đỏ, hàng rào gỗ, đồng lúa mì, chuồng ngựa, cối xay gió | Phía Tây ngoại thành, gần đường tới Hearthford |
| **Quái cấp thấp** | **3 Forest Wolf hiện có** (`enemy_forest_wolf_001..003`), vùng sinh sản (tương lai) tại đồng cỏ/đồi, không áp sát cổng thành | Trung tâm đồng cỏ, cách cổng thành >25 m |

### 4.2. Điểm Nhấn & Luồng Khám Phá

- **Từ cổng thành** `(0,0,39)` nhìn thấy: đường thương nhân dẫn thẳng lên phía Bắc, cánh đồng trang trại bên trái, hồ nước bên phải, thành phố phía sau.
- **Tuyến chính:** đi theo đường thương nhân qua đồng cỏ (khu 3 Forest Wolf) → bìa rừng `spawn_outskirts_north` `(0,0,63)` → `portal_outskirts_to_forest` `(0,0,68)` → Lumina Mystic Forest.
- **Tuyến phụ (tương lai):** nhánh Tây theo biển chỉ tới làng **Hearthford** (`inst_f001_village_hearthford_01`); nhánh Đông tới hồ/bến gỗ; các mỏm đá ven đường là điểm khám phá nhỏ.
- **Exploration mechanics:** đài quan sát trên đồi (đánh dấu địa điểm trên bản đồ tương lai), cầu đá qua sông, bậc đá nhảy qua suối, dấu chân thương nhân dẫn tới Hearthford, hái hoa/thảo dược dọc đường.
- **An toàn:** quái không hung dữ vô cớ ngoài bán kính; người chơi mới không bị quây; cổng quay về thành phố luôn mở.

### 4.3. Tương Thích Task 017

- Giữ nguyên portal `portal_outskirts_to_city` `(0,0,36)` → `spawn_city_north_gate` `(0,0,26)`.
- Giữ nguyên 3 Forest Wolf hiện có; nếu thêm quái tương lai phải đảm bảo không làm hỏng quest First Hunt (yêu cầu tiêu diệt 3 Forest Wolf) và Wolf Hunter (rơi Wolf Fang).
- Không đổi bounds hiện tại trong task này.

---

## 5. C. Lumina Mystic Forest

### 5.1. Vai Trò & Bố Cục

**Lumina Mystic Forest** là rừng cổ huyền bí (Lv 2), nơi linh khí và tinh thể pha lê giao thoa, giấu các đền thờ cổ và khu vực bí mật. Runtime hiện tại là zone `LUMINA_MYSTIC_FOREST` (X −70…70, Z 70…106), spawn `spawn_mystic_forest` `(0,0,75)` và `spawn_mystic_forest_north` `(0,0,99)`.

| Khu vực | Mô tả thiết kế | Vị trí tương đối |
| --- | --- | --- |
| **Rừng cổ (Ancient Forest)** | Cây thân lớn 200–400 năm, tán rậm lọc nắng xanh-lục, rêu phát sáng nhẹ, sương mờ buổi sáng | Bao trùm phần lớn zone, Z 70–106 |
| **Cây khổng lồ (Giant Trees)** | 3–5 cây cổ thụ đường kính 8–12 m, rễ nổi, hốc cây, cầu rễ tự nhiên, đèn hoa phát sáng | Trục giữa rừng, làm landmark điều hướng |
| **Đền thờ cổ (Ancient Shrines)** | 3 đền đá trắng rêu phủ thờ Dawn Sigil/Lumina, bàn thờ tinh thể, bậc đá dẫn lên | Đông, Tây và Bắc rừng |
| **Crystal formations** | Cụm tinh thể pha lê xanh-lục-vàng mọc từ đất và thân cây, phát sáng nhẹ, cộng hưởng khi lại gần | Xen trong rừng, gần các đền và lối mòn |
| **Khu vực bí mật** | **Lumina Crystal Cave** (`inst_f001_secret_crystal_cave_01` tương lai) sau thác nước/khe đá phía Đông; lối mòn ẩn sau rễ cây khổng lồ | Bí mật, mở bằng crystal resonance |
| **Lối mòn** | Đường mòn đất rêu nối Nam → Bắc, nhánh tới các đền, suối nhỏ, cầu thân cây | Nối `(0,0,75)` → `(0,0,99)` |

### 5.2. Điểm Nhấn & Cơ Chế Khám Phá

- **Từ lối vào Nam** `(0,0,75)`: thấy đường mòn dẫn vào rừng, cây khổng lồ đầu tiên ở phía Bắc; `portal_forest_to_outskirts` `(0,0,72)` quay về Emerald Outskirts.
- **Lối ra Bắc** `(0,0,99)`: gần đền Bắc và `portal_forest_to_gate` `(0,0,104)` → `spawn_dungeon_gate` `(0,0,111)`.
- **Cơ chế khám phá:** crystal resonance (chạm/kích hoạt cụm tinh thể mở lối mòn ẩn hoặc cầu rễ); đọc bia đền cổ để biết lore Dawn Sigil; luồn qua hốc cây khổng lồ; tìm hang sau thác nước (Lumina Crystal Cave).
- **Liên kết bí mật:** 1 trong 3 rune obelisk (cùng với 2 rune ở Ancient Ruins/Cathedral tương lai) có thể giấu trong đền cổ Lumina để mở **Hidden Crypt of the Dawn Vault** dưới Cathedral.
- **Làng phụ tương lai:** **Sylvan Rest** (`inst_f001_village_sylvan_rest_01`) ở bìa Tây rừng — làng thợ rừng/cây.

### 5.3. Tương Thích Task 017

- Giữ nguyên spawn/portal/bounds hiện tại; hiện runtime chưa có enemy trong zone này (`enemySpawnIds: []`) — nếu thêm quái tương lai phải ở task riêng và không ảnh hưởng Task 017.
- Giữ nguyên `portal_forest_to_outskirts` `(0,0,72)` và `portal_gate_to_forest` `(0,0,108)`.

---

## 6. D. Ancient Ruins & Dungeon Gate

### 6.1. Vai Trò & Bố Cục

**Ancient Ruins** (zone `AETHELGARD_DUNGEON_GATE`, Lv 2) là vùng phế tích cổ trước cổng vào Aethelgard Ancient Ruins Dungeon — nơi người chơi chuẩn bị trước khi vào instance riêng. Runtime hiện tại: bounds X −70…70, Z 106…136; spawn `spawn_dungeon_gate` `(0,0,111)`; spawn `spawn_dungeon_exit_return` `(0,0,113.5)`.

| Khu vực | Mô tả thiết kế | Vị trí tương đối |
| --- | --- | --- |
| **Sân phế tích (Surface Ruins)** | Cột đá trắng-vàng đổ nát, tường thấp, bậc đá rêu, tượng vệ binh cổ không đầu, bia đá khắc ký tự | Trải khắp sân chờ từ Z 108–130 |
| **Hầm ngầm / Cổng cổ đại (Underground Entrance)** | Cửa hang đá khổng lồ chạm hình đĩa mặt trời, bậc thang dẫn xuống, 2 trụ đá phát sáng ký tự cổ | Tại `(0,0,118.5)` — `portal_gate_to_dungeon` |
| **Cổng Dungeon (Dungeon Gate)** | Cổng đá khổng lồ phong ấn ánh sáng vàng, cơ chế mở bằng level/portal; biển cảnh báo Lv 2, party 5 người | Tâm sân phía Bắc |
| **Cấu trúc cổ đại khác** | Đài quan sát đổ nát, bệ đá rune (1 trong 3 rune obelisk mở Dawn Vault), hồ nước phản chiếu, cầu đá gãy | Hai bên sườn sân |

### 6.2. Luồng & Điểm Nhấn

- **Từ rừng** `(0,0,111)` nhìn thấy sân phế tích và cổng đá khổng lồ phía Bắc.
- **Quay về rừng:** `portal_gate_to_forest` `(0,0,108)` → `spawn_mystic_forest_north` `(0,0,99)`.
- **Vào dungeon:** tiến tới `portal_gate_to_dungeon` `(0,0,118.5)` → instance `AETHELGARD_ANCIENT_RUINS` tại `spawn_dungeon_entrance` `(0,0,-28)`.
- **Ra khỏi dungeon:** trở về `spawn_dungeon_exit_return` `(0,0,113.5)` (hoặc vị trí `overworldReturnPosition` hiện tại của dungeon).
- **Khám phá:** kích hoạt rune obelisk, đọc bia đá cảnh báo về "người gác đền cổ đại", quan sát hồ phản chiếu chỉ đường tới cổng.
- **An toàn:** không có quái ngoài sân phế tích hiện tại; quái chính nằm trong dungeon instance.

### 6.3. Tương Thích Task 017

- Giữ nguyên toàn bộ tọa độ spawn/portal (`(0,0,111)`, `(0,0,113.5)`, `(0,0,118.5)`, `(0,0,108)`).
- Giữ nguyên `isDungeonPortal: true`, `dungeonId: "dungeon_aethelgard_ancient_ruins"`, `minLevel: 1` (khuyến nghị Lv 2).

---

## 7. E. Aethelgard Ancient Ruins Dungeon

### 7.1. Tổng Quan

- **Map ID:** `dungeon_aethelgard_ruins` (thiết kế chuẩn hóa tương lai: `f001_aethelgard_dungeon`).
- **Instance:** `PRIVATE_DUNGEON`, capacity **5**, recommended level **2**, min level **1**, time limit **600 giây**.
- **Entry:** `spawn_dungeon_entrance` `(0,0,-28)` từ `portal_gate_to_dungeon`.
- **Exit:** cổng thoát tại `z = 98` (bán kính 3.8), trả về `overworldReturnPosition` `(0,0,113.5)`.
- **Cấu trúc:** 4 khu vực chính + 2 Seal Gate + 3 wave quái + Boss Arena.

### 7.2. Sơ Đồ Không Gian & Các Khu Vực

```mermaid
flowchart TB
  E["1. Entrance Hall\nZ −34…−14 · Tiền Sảnh Cổ Tháp\nspawn_dungeon_entrance (0,0,-28)"] --> C["2. Ruined Corridor\nZ −14…24 · Hành Lang Đổ Nát\nWave 1 → Wave 2"]
  C --> G1{"Seal Gate 1\nPhong Ấn Thánh Điện\nz = 23.5 · mở sau Wave 2"}
  G1 --> S["3. Ancient Sanctuary\nZ 24…62 · Thánh Điện Cổ Đại\nWave 3"]
  S --> G2{"Seal Gate 2\nPhong Ấn Đấu Trường Boss\nz = 61.5 · mở sau Wave 3"}
  G2 --> BC["4. Boss Chamber / Boss Arena\nZ 62…106 · Đấu Trường Ancient Guardian\nBoss spawn (0,0,86)"]
  BC --> R["Rương thưởng & Exit Portal\nz = 98"]
```

| Khu vực | Sub-zone key | Khoảng Z (hiện tại) | Nửa chiều rộng | Mô tả thiết kế không gian |
| --- | --- | --- | :---: | --- |
| **Entrance Hall** | `DUNGEON_ENTRANCE` | −34…−14 | 14 | Tiền sảnh cổ tháp: sàn đá lát vòng mặt trời, 4 cột đá chạm rune, đuốc vàng, bậc thang dẫn sâu; điểm spawn `(0,0,-28)`. |
| **Ruined Corridor** | `DUNGEON_CORRIDOR` | −14…24 | 10 | Hành lang đổ nát: cột gãy, đá rơi, khe nứt sàn (bẫy nền sập), hốc tường có đuốc; nơi diễn ra Wave 1 và Wave 2. |
| **Ancient Sanctuary** | `DUNGEON_SANCTUARY` | 24…62 | 18 | Thánh điện cổ đại: sảnh tròn mái vòm sập một phần, bệ thờ đá, vòng rune phát sáng dưới sàn, tượng vệ binh cổ; nơi diễn ra Wave 3 và mở Seal Gate 2. |
| **Boss Chamber / Boss Arena** | `DUNGEON_BOSS_CHAMBER` | 62…106 | 24 | Đấu trường Boss hình chữ nhật bo góc, sàn đá khắc vòng mặt trời lớn, 4 trụ đá phát sáng ở góc, vòng ngoài rộng cho cơ chế né; Boss spawn `(0,0,86)`, exit portal `z = 98`. |

### 7.3. Seal Gates

| Gate ID | Tên | Vị trí | Kích thước | Màu accent | Mở khóa |
| --- | --- | --- | --- | --- | --- |
| `dungeon_gate_sanctuary` | Phong Ấn Thánh Điện | `z = 23.5` | halfWidth 9.8, height 5.5 | Tím `[0.55, 0.35, 1.0]` | Sau khi hoàn thành Wave 2 |
| `dungeon_gate_boss` | Phong Ấn Đấu Trường Boss | `z = 61.5` | halfWidth 9.8, height 6.2 | Đỏ-hồng `[1.0, 0.32, 0.42]` | Sau khi hoàn thành Wave 3 |

**Thiết kế tương lai:** mỗi Seal Gate có 2 trụ rune hai bên; khi wave tương ứng kết thúc, rune sáng lên, cửa đá trượt lên và mở đường; giữ nguyên logic mở khóa hiện tại.

### 7.4. Các Wave Quái Hiện Tại (Giữ Nguyên)

| Wave | Khu vực | Tên | Trigger | Quái | Mở khóa |
| :---: | --- | --- | --- | --- | --- |
| 1 | `DUNGEON_CORRIDOR` | Đợt 1 — Hành Lang Tiên Phong | `minZ = -18` | 2 Dungeon Wolf + 1 Skeleton Guard | — |
| 2 | `DUNGEON_CORRIDOR` | Đợt 2 — Vệ Binh Hành Lang | `minZ = -18` | 2 Skeleton Guard + 1 Dungeon Wolf | `dungeon_gate_sanctuary` |
| 3 | `DUNGEON_SANCTUARY` | Đợt 3 — Thủ Hộ Thánh Điện | `minZ = 24` | 1 Ancient Guardian Elite + 2 Skeleton Guard | `dungeon_gate_boss` |

### 7.5. Floor Boss — ANCIENT RUIN GUARDIAN (Giữ Nguyên)

| Thuộc tính | Giá trị hiện tại |
| --- | --- |
| Tên | **ANCIENT RUIN GUARDIAN** — Người Gác Đền Cổ Đại · Tầng 1 |
| Boss ID | `boss_ancient_ruin_guardian` |
| Level / HP / Damage | Lv 5 · 600 HP · 14 damage |
| Vị trí spawn | `(0, 0, 86)` |
| Arena bounds | X −20.5…20.5, Z 64.5…101.5 |
| Aggro / Melee range | 28 / 3.1 |
| Phase 1 — Awakening | HP > 70%: đòn cận chiến cổ ngữ (14 dmg, cooldown 2.4s), tốc độ 2.4 |
| Phase 2 — Rampage | HP ≤ 70%: cuồng nộ, mở **Ruin Shockwave** (26 dmg, bán kính 5.5, telegraph 1.4s, cooldown 6.5s, 1 vùng), tốc độ 3.2, melee 18 |
| Phase 3 — Ancient Fury | HP ≤ 30%: mở **Ancient Energy Eruption** (32 dmg, bán kính 3.4, telegraph 1.3s, cooldown 5.5s, **3 vùng**), tốc độ 3.8, melee 22 |
| Kết thúc | Boss gục → tan thành cát đá, mở rương thưởng; reward: 350 EXP, 150 Gold, 1 Ancient Guardian Core, 3 Ancient Fragment, 1 Guardian Armor Fragment; single reward claim |
| Exit | Cổng thoát `z = 98`, bán kính 3.8 → về `(0,0,113.5)` |

### 7.6. Ghi Chú Thiết Kế Tương Lai (Không Sửa Runtime)

- **Mở rộng không gian:** có thể kéo dài Entrance/Corridor/Sanctuary, thêm hốc phụ chứa lore hoặc rương ẩn, thêm cột/đổ nát trang trí, tăng nhịp khám phá mà vẫn giữ 4 khu vực chức năng và 2 Seal Gate.
- **Boss Arena:** giữ kích thước đủ rộng cho 3 vùng Ancient Energy Eruption và vòng Ruin Shockwave; khi triển khai instance `BOSS_ARENA` riêng (`inst_f001_boss_{runId}`) vẫn giữ nguyên chỉ số, phase và reward hiện tại.
- **Tương thích nhiệm vụ:** không đổi cơ chế đếm wave/Seal Gate làm hỏng luồng dungeon hiện có (Task 013/019-C-HF).

---

## 8. Hệ Thống Bí Mật Floor 1 (Thiết Kế Tương Lai)

| Secret Area | Key dự kiến | Điều kiện mở | Nội dung |
| --- | --- | --- | --- |
| **Hidden Crypt of the Dawn Vault** | `inst_f001_secret_dawn_vault_01` | Kích hoạt 3 rune obelisk (Cathedral, Ancient Ruins, Lumina Shrine) | Hầm mộ cổ dưới Cathedral, bia đá về Dawn Oath và cảnh báo đầu tiên về The Unmaking, rương trang bị lore |
| **Lumina Crystal Cave** | `inst_f001_secret_crystal_cave_01` | Crystal resonance tại Crystal Hollow (Lumina Mystic Forest) | Hang pha lê sau thác nước, tinh thể hiếm, bia đá First Architects, rương ẩn |

> Các bí mật trên là **thiết kế tương lai**; runtime hiện tại chưa có instance/cơ chế này. Không triển khai trong Task 019-D-PRE.

---

## 9. Luồng Quest Hiện Có & Đề Xuất Mở Rộng (Tách Biệt Rõ)

### 9.1. Luồng Hiện Có (Giữ Nguyên 100%)

1. **Welcome to Aethelgard** — nhận từ Aeliana tại Central Plaza → nói chuyện với Aeliana → hoàn thành (50 EXP, 20 Gold).
2. **First Hunt** — nhận từ Aeliana → rời cổng Bắc vào Emerald Outskirts → tiêu diệt 3 Forest Wolf → trả Aeliana (100 EXP, 40 Gold).
3. **Wolf Hunter** — nhận từ Aeliana → thu thập 3 Wolf Fang rơi mới từ Forest Wolf sau khi nhận quest → trả Aeliana (150 EXP, 60 Gold).
4. **A New Beginning** — hoàn thành 3 quest trên → báo cáo Aeliana → nhận 200 EXP, 100 Gold, **Wolf Fang Necklace**.

### 9.2. Đề Xuất Mở Rộng Tương Lai (Không Thuộc Runtime Hiện Tại)

- Main quest arc Floor 1: Aeliana giới thiệu Scholar và Blacksmith; Scholar kể về Dawn Sigil suy yếu; người chơi khám phá Lumina, tìm 3 rune obelisk, mở Dawn Vault, nhận nhiệm vụ vào Aethelgard Ancient Ruins đánh bại Ancient Ruin Guardian để ổn định mảnh Sigil đầu tiên; sau khi thắng Boss, cổng **Great Ascent** (Floor 010/011 tương lai) được mở khóa theo tiến trình 100 Floor.
- Quest phụ tương lai: giúp dân làng Hearthford, khám phá Lumina Shrine, thu thập tinh thể cho Scholar, rèn trang bị đầu tiên tại Blacksmith.
- **Tất cả đề xuất trên chỉ là thiết kế; không viết code, không thêm quest vào runtime trong Task 019-D-PRE.**

---

## 10. Instance Mapping Floor 1 (Tương Thích Task 017)

| Instance thiết kế | Legacy runtime key | Type | Map ID | Capacity | Level | Trạng thái |
| --- | --- | --- | --- | :---: | :---: | --- |
| `inst_f001_city_01` | `inst_f1_sanctuary_plaza_01` | `CITY` | `floor_01_aethelgard` | 30 | 1 | Runtime hiện có (alias thiết kế) |
| `inst_f001_outskirts_01` | `inst_f1_emerald_outskirts_01` | `WILDERNESS` | `floor_01_aethelgard` | 30 | 1 | Runtime hiện có (alias thiết kế) |
| `inst_f001_forest_01` | `inst_f1_lumina_mystic_forest_01` | `FOREST` | `floor_01_aethelgard` | 25 | 2 | Runtime hiện có (alias thiết kế) |
| `inst_f001_ruins_gate_01` | `inst_f1_aethelgard_dungeon_gate_01` | `WILDERNESS` | `floor_01_aethelgard` | 25 | 2 | Runtime hiện có (alias thiết kế) |
| `inst_f001_dungeon_{runId}` | `dng_srv_*` / `dng_pty_*` | `DUNGEON` | `dungeon_aethelgard_ruins` | 5 | 2 | Runtime hiện có (alias thiết kế) |
| `inst_f001_boss_{runId}` | trong dungeon run hiện tại | `BOSS_ARENA` | `dungeon_aethelgard_ruins` (Boss Chamber) | 5 | 2–5 | Tương lai (tách instance riêng) |
| `inst_f001_village_hearthford_01` | — | `VILLAGE` | `f001_hearthford_village` (tương lai) | 20 | 1–3 | Tương lai |
| `inst_f001_village_sylvan_rest_01` | — | `VILLAGE` | `f001_sylvan_rest_village` (tương lai) | 20 | 2–4 | Tương lai |
| `inst_f001_secret_dawn_vault_01` | — | `SECRET_AREA` | `f001_dawn_vault` (tương lai) | 5 | 3–5 | Tương lai |
| `inst_f001_secret_crystal_cave_01` | — | `SECRET_AREA` | `f001_crystal_cave` (tương lai) | 5 | 2–4 | Tương lai |

---

## 11. Hiệu Năng & Art Notes Cho Floor 1

- **Palette & ánh sáng:** nắng vàng bình minh dịu (`dawn_golden_soft`), trời xanh nhạt, sương sớm mỏng; tông trắng-ngà, xanh hoàng gia, vàng mặt trời, ngói đỏ, lục bảo.
- **Asset hiện có tái sử dụng:** `npc_aeliana_guide.glb`, `npc_blacksmith.glb`, `npc_scholar.glb`, Forest Wolf GLB, `boss_ancient_ruin_guardian` GLB (theo Task 019-C / 019-C-HF); không tạo GLB mới trong Task 019-D-PRE.
- **Thành phố tương lai:** áp dụng chunking 6–12 vùng, LOD cho công trình, instancing nhà ở/đèn/cây, giới hạn shadow cho landmark + NPC gần; không tải toàn bộ thành phố cùng lúc.
- **Wilderness/Forest tương lai:** terrain chunking theo ô 32–64 m, instancing cây/cỏ/đá, LOD cây khổng lồ, culling theo tầm nhìn và sương mù; không đặt FPS giả định.
- **Dungeon hiện tại:** giữ nguyên ngân sách hiệu năng đã đạt trong Task 013/017; không thêm chi tiết gây tăng tải khi chưa đo thực tế.
- **Chuyển cảnh:** dùng Safe Room Transfer + `worldStateRenderer.clearAllDynamicEntities()` + cache ref-count hiện có; không giữ asset Floor 1 khi chuyển sang Floor khác trong tương lai.

---

## 12. Checklist Xác Nhận Phạm Vi Task 019-D-PRE

- [x] Tài liệu mô tả đầy đủ 5 khu vực A–E của Floor 1 theo yêu cầu Mục IX.
- [x] Giữ nguyên Boss `ANCIENT RUIN GUARDIAN` (600 HP, 3 Phase, 2 skill, reward hiện tại).
- [x] Giữ nguyên NPC Aeliana, Blacksmith, Scholar; 3 Forest Wolves; 4 quest hiện có.
- [x] Giữ nguyên zone key, legacy alias, spawn, portal, tọa độ, capacity, instance key runtime của Task 017.
- [x] Không sửa map hiện tại, không tạo map 3D/terrain/GLB mới, không sửa source code.
- [x] Phần mở rộng (thành phố massive ngoài lõi hiện tại, làng, secret areas, quest mới, Boss Arena tách riêng) được ghi rõ là **thiết kế tương lai**, không thuộc runtime hiện tại.
- [x] Trạng thái: **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted).
