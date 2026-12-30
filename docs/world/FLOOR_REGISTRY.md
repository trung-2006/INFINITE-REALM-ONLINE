# INFINITE REALM ONLINE — FLOOR REGISTRY (100 FLOORS)

- **Tài liệu:** Danh mục thiết kế 100 tầng của thế giới **INFINITE REALM ONLINE** (Task 019-D-PRE — World Design Foundation).
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**; chưa phải cấu hình runtime, chưa thay đổi code/map hiện tại.
- **Phạm vi:** 10 đại khu vực × 10 tầng = **100 Floor**, mỗi Floor có bản sắc riêng và đủ **28 trường dữ liệu bắt buộc** theo Mục VI của Task 019-D-PRE.
- **Tham chiếu:** [WORLD_BIBLE.md](WORLD_BIBLE.md) · [REGION_PROGRESSION.md](REGION_PROGRESSION.md) · [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md) · [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) · [WORLD_ART_DIRECTION.md](WORLD_ART_DIRECTION.md) · [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md)

---

## 0. Quy Ước Định Danh & Tiến Trình

### 0.1. Quy ước ID (thống nhất toàn bộ 100 Floor)

| Thành phần | Định dạng | Ví dụ |
| --- | --- | --- |
| Floor ID | `floor_01` … `floor_100` | `floor_001` không dùng; Floor 1 giữ `floor_01` theo Task 017 |
| Region ID | `region_01_aethelgard` … `region_10_origin` | `region_03_sakura` |
| Map ID | `f{NNN}_{slug}_{type}` | `f021_hanamori_city` |
| City instance | `inst_f{NNN}_city_01` (shard `_02` khi đầy) | `inst_f021_city_01` |
| Wilderness / Forest | `inst_f{NNN}_wild_01`, `inst_f{NNN}_forest_01` | `inst_f021_forest_01` |
| Village | `inst_f{NNN}_village_{slug}_01` | `inst_f021_village_hanasato_01` |
| Dungeon | `inst_f{NNN}_dungeon_{runId}` (private) | `inst_f021_dungeon_r_7f3a` |
| Boss Arena | `inst_f{NNN}_boss_{runId}` (isolated) | `inst_f021_boss_r_7f3a` |
| Secret Area | `inst_f{NNN}_secret_{slug}_01` | `inst_f021_secret_petal_crypt_01` |
| Raid (Floor mốc 010, 020, …, 100) | `inst_f{NNN}_raid_{runId}` | `inst_f010_raid_r_2c9d` |

> **Tương thích Task 017 (Floor 1):** `floor_01` giữ nguyên `floor_01_aethelgard` (overworld map), `dungeon_aethelgard_ruins`, các zone key `SANCTUARY_PLAZA`, `EMERALD_OUTSKIRTS`, `LUMINA_MYSTIC_FOREST`, `AETHELGARD_DUNGEON_GATE`, `AETHELGARD_ANCIENT_RUINS` và các alias `inst_f1_*`. Các instance mới của Floor 1 (`inst_f001_city_01`, `inst_f001_boss_{runId}`, …) là alias/quy hoạch mở rộng tương lai, không thay thế runtime hiện tại trong Task 019-D-PRE.

### 0.2. Tiến trình cấp độ

Mỗi Floor chiếm **5 cấp độ** (Floor 1 = Lv 1–5 khớp Boss `ANCIENT RUIN GUARDIAN` Lv.5 hiện tại):

| Đại khu vực | Floors | Level range | Milestone |
| --- | :---: | :---: | --- |
| R01 — Kingdom of Aethelgard | 001–010 | Lv 1–50 | Floor 010 — Crown of Dawn |
| R02 — Noctis Empire | 011–020 | Lv 51–100 | Floor 020 — Eclipse Throne |
| R03 — Sakura Dominion | 021–030 | Lv 101–150 | Floor 030 — Thousand Petals |
| R04 — Solaria Desert | 031–040 | Lv 151–200 | Floor 040 — Zenith Palace |
| R05 — Abyssal Kingdom | 041–050 | Lv 201–250 | Floor 050 — Abyssal Throne |
| R06 — Celestia | 051–060 | Lv 251–300 | Floor 060 — Empyrean Crown |
| R07 — Frozen Dominion | 061–070 | Lv 301–350 | Floor 070 — Frozen Throne |
| R08 — Infernal Realm | 071–080 | Lv 351–400 | Floor 080 — Infernal Throne |
| R09 — Elysian Sanctuary | 081–090 | Lv 401–450 | Floor 090 — Elysian Crown |
| R10 — Origin of Infinity | 091–100 | Lv 451–500 | Floor 100 — Infinity Nexus |

### 0.3. Quy ước đọc bản ghi Floor

Mỗi Floor gồm đủ 28 trường: **Floor ID, Floor Name, Region ID, World identity, Lore summary, Central city, City architecture, City districts, Main landmark, Terrain, Climate, Lighting, Color palette, Civilization, Culture, Wildlife, Wilderness areas, Optional villages, Dungeon concept, Dungeon instance, Floor Boss identity, Boss design, Main quest theme, Exploration mechanics, Level progression range, Instance connections, Secret content, Visual uniqueness rules**.

---

## REGION 01 — KINGDOM OF AETHELGARD (Floors 001–010)

### 001 — Aethelgard

- **Floor ID / Floor Name / Region ID:** `floor_01` · **Aethelgard** · `region_01_aethelgard`
- **World identity:** Vương quốc Anime Fantasy kinh điển khởi đầu — thành phố lâu đài trắng trên đồng cỏ lục bảo, nơi mọi hành trình 100 tầng bắt đầu.
- **Lore summary:** Aethelgard là vùng đất đầu tiên được các First Architects gieo mầm Dawn Sigil. Vương quốc giữ được hòa bình nhờ lời thề Dawn Oath, nhưng Dawn Sigil đang mờ dần và Ancient Ruin Guardian dưới phế tích chỉ còn là cái bóng của người canh giữ đầu tiên.
- **Central city:** **Sanctuary Capital (Aethelgard)** — thủ đô lâu đài trắng quy mô massive, trung tâm chính trị, tôn giáo và thương mại của cả vùng.
- **City architecture:** Đá vôi trắng kem, mái ngói đỏ-vàng, tháp lâu đài cao vút, tường thành đá hai lớp, cổng vòm vàng, đại lộ lát đá có biểu tượng mặt trời mọc; các khu nhà nửa gỗ ốp đá trắng.
- **City districts:** Central Plaza (Sanctuary Plaza), Royal District (Grand Castle & Cathedral), Residential District (Garden Terraces), Commercial District (Dawnmarket), Guild District (Hall of Oaths), Crafting District (Forge & Alchemy Row), Administrative District (City Hall & Archives), Main Gate & Gatewarden Bastion.
- **Main landmark:** **Dawnspire Citadel** — lâu đài-tháp mặt trời cao 180 m với đĩa vàng xoay phản chiếu ánh sáng ban mai, nhìn thấy từ Emerald Outskirts và Lumina Forest.
- **Terrain:** Đồng cỏ lục bảo nhấp nhô, đồi thấp, sông Silverbrook uốn quanh thành, hồ Mirrowater, vách đá vôi và các phế tích đá cổ ở rìa bắc.
- **Climate:** Ôn đới bốn mùa rõ rệt, nắng sớm dịu, mưa xuân ngắn, gió mát từ đồng cỏ.
- **Lighting:** Nắng vàng ấm buổi sớm, bóng đổ dài trên đồng cỏ, đèn lồng hổ phách trong thành về đêm; trời xanh trong.
- **Color palette:** Lục bảo `#2E8B57`, trắng ngà `#F4F1E6`, xanh hoàng gia `#1E4FA3`, vàng mặt trời `#E8B923`, ngói đỏ `#B5482A`.
- **Civilization:** Con người Aethelgard kết hợp High Elves cố vấn; xã hội phong kiến hiệp sĩ, hội đồng hiền triết và các guild thợ thủ công.
- **Culture:** Lễ Dawn Oath thề trung thành lúc bình minh, hội chợ thu hoạch, thi hiệp sĩ, truyền khẩu sử thi về First Architects.
- **Wildlife:** Forest Wolf (sói xám xanh), Meadow Hare, Dawn Hawk, Silverbrook River Sprite, Giant Stag hiền lành ở bìa rừng.
- **Wilderness areas:** **Emerald Outskirts** (đồng cỏ, đồi, đường thương nhân, sông/hồ, trang trại); **Lumina Mystic Forest** (rừng cổ, cây khổng lồ, crystal formations, đền cổ); **Ancient Ruins** (phế tích, hầm ngầm, cổng Dungeon).
- **Optional villages:** **Hearthford** (`inst_f001_village_hearthford_01`, làng nông trang ven sông); **Sylvan Rest** (`inst_f001_village_sylvan_rest_01`, làng cây của các thợ rừng ở bìa Lumina).
- **Dungeon concept:** **Aethelgard Ancient Ruins** — đền mặt trời chìm dưới phế tích, hành lang đổ nát, thánh đường phong ấn và phòng Boss; cơ chế 3 wave quái, 2 Seal Gate, bẫy đá và nền sập.
- **Dungeon instance:** `mapId: f001_aethelgard_dungeon` (legacy `dungeon_aethelgard_ruins`); `instanceKey: inst_f001_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f001_boss_{runId}` (BOSS_ARENA, cap 5, legacy sub-zone `AETHELGARD_ANCIENT_RUINS`).
- **Floor Boss identity:** **Ancient Ruin Guardian** — Colossus đá-bronze canh giữ Dawn Temple, 600 HP, 3 Phase.
- **Boss design:** Thân hình 4,2 m giáp đá nứt phát sáng vàng; Phase 1 (>70%) chém tay kiếm đá và dậm đất; Phase 2 (≤70%) kích hoạt **Ruin Shockwave** (3 vòng sóng đất lan theo hình tròn); Phase 3 (≤30%) triệu hồi **Ancient Energy Eruption** (3 vùng năng lượng nổ chậm có telegraph 3D); DEAD tan thành cát đá và mở rương thưởng.
- **Main quest theme:** Lời thề Dawn Oath, cứu Aeliana và người dân Sanctuary, tìm hiểu vì sao Dawn Sigil suy yếu, chứng minh bản lĩnh trước Ancient Ruin Guardian.
- **Exploration mechanics:** Rune obelisk resonance mở cửa đá ẩn; đài quan sát dùng telescope đánh dấu địa điểm; bậc đá nhảy qua suối; crystal resonance trong rừng mở đường mòn; dấu chân thương nhân dẫn tới Hearthford.
- **Level progression range:** Lv 1–5 (Boss Lv.5, khớp Task 013 hiện tại).
- **Instance connections:** `inst_f001_city_01` (legacy `inst_f1_sanctuary_plaza_01`) ↔ `inst_f001_outskirts_01` (legacy `inst_f1_emerald_outskirts_01`) ↔ `inst_f001_forest_01` (legacy `inst_f1_lumina_mystic_forest_01`) ↔ `inst_f001_ruins_gate_01` (legacy `inst_f1_aethelgard_dungeon_gate_01`) ↔ `inst_f001_dungeon_{runId}` → `inst_f001_boss_{runId}`; nhánh phụ tới `inst_f001_village_hearthford_01`, `inst_f001_village_sylvan_rest_01`, `inst_f001_secret_dawn_vault_01`, `inst_f001_secret_crystal_cave_01`.
- **Secret content:** **Hidden Crypt of the Dawn Vault** (`inst_f001_secret_dawn_vault_01`) dưới Cathedral, mở bằng 3 rune obelisk ở Ancient Ruins; **Lumina Crystal Cave** (`inst_f001_secret_crystal_cave_01`) sau thác nước ở Crystal Hollow.
- **Visual uniqueness rules:** Chỉ Floor 001 dùng đồng cỏ lục bảo + đá vôi trắng + đĩa mặt trời vàng làm bộ nhận diện; mọi công trình dân sự phải có mái ngói đỏ-vàng và biểu tượng mặt trời mọc; không dùng tháp đen gothic, băng tuyết hay đại dương.

### 002 — Windmere

- **Floor ID / Floor Name / Region ID:** `floor_02` · **Windmere** · `region_01_aethelgard`
- **World identity:** Thành phố vách đá lộng gió với cối xay gió khổng lồ và cầu treo bay giữa các mỏm đá — thủ phủ của những Windcaller.
- **Lore summary:** Windmere được xây trên các vách đá trắng để đón gió biển và giữ cho Wind Anchor của Aethelgard quay không ngừng. Cánh quạt lớn nhất từng bị gãy trong trận cuồng phong "The Broken Vane", để lại một ngôi đền gió chìm trong cuồng nộ.
- **Central city:** **Windmere** — thành phố bậc thang trên vách đá, nối các mỏm đá bằng cầu treo và thang gió.
- **City architecture:** Tường vôi trắng, khung gỗ sẫm, cánh cối xay đồng xanh, mái vải trắng cuộn như buồm, cầu treo dây gai, nhà khoét vào vách đá; các tháp gió xoắn ốc mở lỗ lấy gió.
- **City districts:** Central Plaza (Skyhub), Residential District (Cliffside Terraces), Commercial District (Sail Market), Industrial District (Windmill Foundry), Administrative District (Windward Hall), Gate District (Lift Gate & Cliff Harbor).
- **Main landmark:** **The Great Zephyr Mill** — cối xay gió cao 120 m với bốn cánh buồm đồng xanh, quay liên tục và phát sáng vào ban đêm.
- **Terrain:** Vách đá phấn trắng dựng đứng, hẻm núi gió, đảo đá lơ lửng, vịnh biển sâu; các mỏm đá nối nhau bằng cầu treo dài 40–90 m.
- **Climate:** Gió biển mát mạnh quanh năm, sương muối buổi sáng, mưa rào ngắn về chiều.
- **Lighting:** Ban ngày bạc sáng với bóng mây trôi nhanh; hoàng hôn cam rực trên vách đá; đèn buồm xanh lam dẫn đường ban đêm.
- **Color palette:** Xanh trời `#7EC8E3`, trắng phấn `#F2F0EA`, đồng xanh `#3E8E7E`, kem buồm `#E8DFC8`, cam hoàng hôn `#E07A3F`.
- **Civilization:** Windcaller clans (người gọi gió) và thợ đóng thuyền, sống theo các gia tộc cối xay; hội đồng Thuyền trưởng-Gió điều hành.
- **Culture:** Lễ hội Diều Gió, đấu thả diều trên vách đá, nhạc đàn hạc gió, lời thề trước cánh buồm lớn.
- **Wildlife:** Gale Falcon, Cliff Ram, Sky Jelly, Rope Snake, Saltwing Gull.
- **Wilderness areas:** **Howling Coast** (bờ đá dựng, hang gió); **Updraft Gorge** (hẻm núi luồng khí nâng); **Skyreef Islets** (đảo đá lơ lửng có cây bụi).
- **Optional villages:** **Cloudhook** (`inst_f002_village_cloudhook_01`, thôn treo trên mỏm đá phía đông); **Sailrest** (`inst_f002_village_sailrest_01`, làng thợ buồm ven vịnh).
- **Dungeon concept:** **The Broken Vane** — đền gió đổ nát bên trong cối xay khổng lồ, hành lang có cánh quạt xoay cắt ngang, luồng gió đẩy người chơi và bẫy rơi vực.
- **Dungeon instance:** `mapId: f002_windmere_dungeon`; `instanceKey: inst_f002_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f002_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Zephyra, the Gale Warden** — chim ưng bão khổng lồ bốn cánh với dây cương gió.
- **Boss design:** Sải cánh 14 m, lông trắng-xanh đồng; Phase 1 thả lốc xoáy nhỏ và lao móc; Phase 2 tạo 3 cột gió xoắn trên đấu trường, người chơi phải nép vào bóng đá; Phase 3 gọi bão lông vũ (mưa lông gây sát thương theo đường thẳng).
- **Main quest theme:** Sửa chữa Wind Anchor, tìm chiếc cánh buồm thất lạc trong The Broken Vane, hòa giải các gia tộc Windcaller đang tranh quyền điều khiển gió.
- **Exploration mechanics:** Nhảy lên luồng khí nâng (updraft) để bay qua hẻm núi; kéo cầu treo để nối đường; xoay cánh cối xay để mở cổng; thả diều đánh dấu điểm dịch chuyển.
- **Level progression range:** Lv 6–10.
- **Instance connections:** `inst_f002_city_01` ↔ `inst_f002_outskirts_01` ↔ `inst_f002_forest_01` ↔ `inst_f002_dungeon_{runId}` → `inst_f002_boss_{runId}`; `inst_f002_village_cloudhook_01`, `inst_f002_village_sailrest_01`, `inst_f002_secret_skyreef_grotto_01`.
- **Secret content:** **Skyreef Grotto** (`inst_f002_secret_skyreef_grotto_01`) sau thác gió ở Updraft Gorge — nơi ẩn giấu mảnh cánh buồm cổ của First Architects.
- **Visual uniqueness rules:** Mọi khu vực phải có ít nhất một cánh quạt gió/cầu treo trong khung hình; đường chân trời phải là vách đá dựng đứng + đảo đá lơ lửng; không dùng đồng cỏ bằng phẳng hay tường thành dày đặc kiểu Aethelgard.

### 003 — Ironhollow

- **Floor ID / Floor Name / Region ID:** `floor_03` · **Ironhollow** · `region_01_aethelgard`
- **World identity:** Thành phố lò rèn trong lòng núi với các mỏ sâu, cầu sắt và những lò nung không bao giờ tắt.
- **Lore summary:** Ironhollow hình thành quanh Hollow Anvil — chiếc đe thiên thạch rơi xuống núi từ thời First Architects. Các thợ rèn ở đây rèn cả vũ khí lẫn những mảnh ghép của World Anchor, nhưng mỏ sâu nhất đang bị một cỗ máy cổ đánh thức.
- **Central city:** **Ironhollow** — thành phố bậc thang khoét vào sườn núi lửa đã tắt, chia tầng từ cửa mỏ tới Quảng trường Đe.
- **City architecture:** Đá bazan đen, khung sắt gỉ, ống khói lò rèn khổng lồ, sàn gỗ-thép, thang máy xích, đường hầm mái vòm; cửa sổ lò nung phát sáng cam.
- **City districts:** Central Plaza (Anvil Square), Residential District (Tunnel Homes), Commercial District (Ore Exchange), Industrial District (Great Forge), Administrative District (Iron Citadel), Mining Guild Row, Deep Gate.
- **Main landmark:** **The Hollow Anvil** — chiếc đe sắt-thiên thạch khổng lồ lơ lửng trên lò nung trung tâm, tỏa nhiệt cam.
- **Terrain:** Núi đá sắc, miệng núi lửa tắt, giếng mỏ sâu 300 m, suối dung nham ngầm, sườn dốc đá gỉ.
- **Climate:** Khô lạnh trên cao, nóng ngột ngạt trong mỏ; khói than mỏng và gió núi mạnh.
- **Lighting:** Cam lò nung phản chiếu trên trần hầm; xanh lam mạng nhện trên mặt núi; đèn lồng sắt treo dọc đường hầm.
- **Color palette:** Xám sắt `#4A4F55`, cam gỉ `#C86428`, than `#1E1E20`, vàng nóng chảy `#F2A93B`, xanh núi `#315B6B`.
- **Civilization:** Các gia tộc thợ rèn người lùn (Dwarf-forged) và con người; mọi quyết định lớn được chốt bằng Forge Trials.
- **Culture:** Nghi thức thử lửa Forge Trials, hát thần chú trước đe, đeo mặt nạ sắt trong lễ trưởng thành, tôn thờ tổ tiên thợ rèn.
- **Wildlife:** Magma Ram, Tunnel Mole, Cinder Bat, Ore Golem (khoáng sản sống), Deepvein Beetle.
- **Wilderness areas:** **Rustridge Pass** (đèo đá gỉ); **Deepvein Caverns** (hang mỏ sâu có sông ngầm); **Ashfall Scree** (sườn đá đổ tro).
- **Optional villages:** **Coalrest** (`inst_f003_village_coalrest_01`, trại thợ mỏ); **Orehold** (`inst_f003_village_orehold_01`, làng luyện kim nhỏ).
- **Dungeon concept:** **Deepvein Foundry** — mỏ đang vận hành kết hợp xưởng lò rèn, đường ray xe goòng, van hơi nước, cầu treo sắt và lò nung khổng lồ.
- **Dungeon instance:** `mapId: f003_ironhollow_dungeon`; `instanceKey: inst_f003_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f003_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Ferrum, the Hollow Colossus** — người máy sắt khổng lồ với lò nung làm lõi.
- **Boss design:** Cao 5 m, giáp sắt gỉ nứt nẻ để lộ lõi than hồng; Phase 1 quét búa tay và ném mảnh sắt; Phase 2 mở lò nung, phun tia lửa hình nón; Phase 3 lõi lộ hoàn toàn, tăng tốc nhưng bị choáng nếu trúng đòn vào lõi.
- **Main quest theme:** Mở lại mỏ sâu bị phong tỏa, cứu nhóm thợ mỏ mất tích, thu hồi mảnh ghép World Anchor từ lò rèn cổ.
- **Exploration mechanics:** Đẩy xe goòng để kích hoạt cầu/cổng; xả van hơi nước làm nguội dung nham; đập tường quặng để mở lối tắt; đi thang máy xích giữa các tầng mỏ.
- **Level progression range:** Lv 11–15.
- **Instance connections:** `inst_f003_city_01` ↔ `inst_f003_outskirts_01` ↔ `inst_f003_dungeon_{runId}` → `inst_f003_boss_{runId}`; `inst_f003_village_coalrest_01`, `inst_f003_village_orehold_01`, `inst_f003_secret_forgemaster_tomb_01`.
- **Secret content:** **Forge Master's Tomb** (`inst_f003_secret_forgemaster_tomb_01`) sau bức tường quặng giả trong Deepvein — chứa bản thiết kế búa cổ và lore về First Architects.
- **Visual uniqueness rules:** Không gian phải có cấu trúc hầm/thép thẳng góc và lò nung cam; luôn có đường ray hoặc thang xích trong khung hình; cấm dùng cây xanh tươi hoặc đá trắng Aethelgard.

### 004 — Luminara

- **Floor ID / Floor Name / Region ID:** `floor_04` · **Luminara** · `region_01_aethelgard`
- **World identity:** Thành phố hồ pha lê phát sáng với những tháp pháp thuật soi bóng trên mặt nước trong như gương.
- **Lore summary:** Luminara nằm trên hồ Mirrowater nơi nước mưa thấm qua mạch pha lê cổ tạo thành dòng sáng. Các pháp sư Pha Lê gìn giữ Prism Lighthouse để dẫn lối cho tàu bè, nhưng ánh sáng của tháp đang bị hút cạn bởi một sinh vật trong lòng hồ.
- **Central city:** **Luminara** — thành phố đảo trên hồ pha lê, các quận nối nhau bằng cầu vòm trắng và đường thủy phát sáng.
- **City architecture:** Đá cẩm thạch trắng pha pha lê xanh trong, mái vòm thủy tinh, tháp xoắn ốc mảnh, cầu vòm cao, kênh nước phát quang; đèn lồng pha lê lơ lửng.
- **City districts:** Central Plaza (Mirrorwater Ring), Residential District (Crystal Terraces), Commercial District (Lantern Quay), Industrial District (Prism Works), Administrative District (Arcane Council Spire), Academy District, Watergate.
- **Main landmark:** **The Prism Lighthouse** — tháp pha lê cao 150 m khúc xạ ánh sáng hồ thành chùm sáng bảy màu quét qua thành phố.
- **Terrain:** Hồ pha lê trong vắt, đảo đá vôi karst, suối nước phát sáng, thác nước nhỏ đổ xuống hồ.
- **Climate:** Ôn hòa ẩm, mưa bụi thường xuyên, sương sớm lấp lánh trên mặt hồ.
- **Lighting:** Ban ngày tinh thể khúc xạ cầu vồng; ban đêm nước phát sáng xanh lam-hồng, tháp pha lê quét sáng.
- **Color palette:** Ngọc lam `#3FC1C9`, trắng ngọc trai `#F3F7F8`, tím oải hương `#8E7CC3`, hồng vàng `#E8A0BF`, vàng đồng `#D4AF37`.
- **Civilization:** Các pháp sư Pha Lê, thợ thủy tinh và ngư dân hồ; Hội đồng Arcane điều hành học viện và quản lý mạch nước.
- **Culture:** Lễ Lantern Tide thả đèn pha lê trên hồ, hát Crystal-song, nghệ thuật thổi thủy tinh, thi vẽ ánh sáng.
- **Wildlife:** Crystal Eel, Lake Serpent, Glasswing Heron, Prism Moth, Mirror Koi.
- **Wilderness areas:** **Lake Mirrowater** (hồ lớn với đảo nhỏ); **Prism Shoals** (bãi cạn pha lê); **Starfall Marsh** (đầm lầy phản chiếu sao trời).
- **Optional villages:** **Glassmere** (`inst_f004_village_glassmere_01`, làng nhà sàn trên hồ); **Lumen** (`inst_f004_village_lumen_01`, làng thợ thủy tinh ven bờ).
- **Dungeon concept:** **The Refraction Vault** — mê cung pha lê dưới lòng hồ, gồm phòng gương, tia sáng khúc xạ, cửa khóa bằng màu và bẫy lăng kính xoay.
- **Dungeon instance:** `mapId: f004_luminara_dungeon`; `instanceKey: inst_f004_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f004_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Lumina, the Prism Matriarch** — rồng pha lê dạng rắn nước tách tia sáng.
- **Boss design:** Thân dài 12 m, vảy pha lê trong suốt phản chiếu màu; Phase 1 phóng tia sáng thẳng; Phase 2 tách thành 3 bản thể pha lê, chỉ bản thể thật nhận sát thương khi bị chiếu sáng đúng màu; Phase 3 xoắn vòng quanh đấu trường tạo lưới tia sáng.
- **Main quest theme:** Khôi phục ánh sáng Prism Lighthouse, giải cứu các học viên mắc kẹt trong Refraction Vault, tìm hiểu mạch nước pha lê có liên hệ gì tới Dawn Sigil.
- **Exploration mechanics:** Xoay lăng kính để nối tia sáng mở cửa; đi trên bè pha lê; lặn xuống đoạn hồ nông có bong bóng khí; đàn thủy tinh kích hoạt cầu ánh sáng.
- **Level progression range:** Lv 16–20.
- **Instance connections:** `inst_f004_city_01` ↔ `inst_f004_outskirts_01` ↔ `inst_f004_dungeon_{runId}` → `inst_f004_boss_{runId}`; `inst_f004_village_glassmere_01`, `inst_f004_village_lumen_01`, `inst_f004_secret_mirror_grotto_01`.
- **Secret content:** **Mirror Grotto** (`inst_f004_secret_mirror_grotto_01`) phía sau Prism Shoals — nơi lưu giữ bản đồ tinh thể của 10 tầng Aethelgard.
- **Visual uniqueness rules:** Mọi cảnh phải có nước phản chiếu hoặc pha lê trong suốt; ánh sáng phải có thành phần khúc xạ/nhiều màu; cấm dùng đất đá khô cằn hay sắt gỉ.

### 005 — Thornveil

- **Floor ID / Floor Name / Region ID:** `floor_05` · **Thornveil** · `region_01_aethelgard`
- **World identity:** Thành phố rừng cổ trên những cây khổng lồ cao 300 m, nơi cây cối và kiến trúc sống hòa làm một.
- **Lore summary:** Thornveil mọc quanh Elderheart — cây tổ tiên do First Architects trồng để giữ nhịp sống của Aethelgard. Nhưng Elderheart đang héo dần vì một vết nứt bí ẩn dưới bộ rễ, và những sinh vật bảo vệ rừng trở nên hung dữ.
- **Central city:** **Thornveil** — thành phố tán cây bao quanh Elderheart, gồm các nền gỗ sống bám vào thân cây khổng lồ.
- **City architecture:** Sàn gỗ sống uốn theo thân cây, mái lá dệt, cầu dây leo, cửa vòm mọc từ rễ, đèn hoa phát sáng treo dọc thân; nhà khoét trong hốc cây.
- **City districts:** Central Plaza (Heartwood Ring), Residential District (Canopy Homes), Commercial District (Root Market), Industrial District (Sapworks), Administrative District (Elder Council Bough), Garden/Herb District, Root Gate.
- **Main landmark:** **The Elderheart Tree** — cây cổ thụ cao 320 m, thân rộng 45 m, tán lá phát sáng vàng lục về đêm.
- **Terrain:** Rừng nhiệt đới cổ, rễ cây khổng lồ nhô khỏi mặt đất, thung lũng sương, suối mạch chảy qua hốc rễ.
- **Climate:** Nóng ẩm, mưa rào ngắn, tia nắng vàng xuyên tán lá, sương mát về đêm.
- **Lighting:** Ánh sáng lọc qua tán lá xanh lục, hạt phấn vàng lơ lửng, hoa phát quang xanh tím về đêm.
- **Color palette:** Lục sẫm `#1F5E3B`, rêu `#6B8F4E`, hổ phách `#D99A2B`, hồng lan `#D982B5`, nâu vỏ `#4B3423`.
- **Civilization:** Wood Elves và các druid vòng tròn; xã hội bộ lạc gắn với cây, quyết định tại Elder Council Bough.
- **Culture:** Lễ Bloom Chant cầu mùa hoa, nghi thức kết ước với thú rừng, trao hạt giống thề nguyện, hát giữa tán cây.
- **Wildlife:** Thornback Panther, Canopy Ape, Glowbee, Root Stalker, Moss Owl.
- **Wilderness areas:** **Elderroot Grove** (rừng rễ cổ); **Whispering Canopy** (tán lá thì thầm, đường trên cao); **Sunken Rootways** (hầm rễ ngầm ẩm ướt).
- **Optional villages:** **Mossbell** (`inst_f005_village_mossbell_01`, làng dưới rễ); **Leafsong** (`inst_f005_village_leafsong_01`, làng trên tán cây).
- **Dungeon concept:** **The Rootbound Sanctum** — thánh đường sống trong lòng rễ Elderheart, tường là rễ chuyển động, cửa mở bằng hạt nở hoa, sàn gỗ nhớp và hốc gai.
- **Dungeon instance:** `mapId: f005_thornveil_dungeon`; `instanceKey: inst_f005_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f005_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Thornweald, the Elder Warden** — thần rừng hươu-cây khổng lồ với gạc gỗ và hoa bốn mùa.
- **Boss design:** Cao 6 m, thân gỗ rêu phủ, gạc hoa nở theo mùa; Phase 1 quét rễ gai; Phase 2 chuyển mùa (Hạ: dây leo trói; Thu: lá độc; Đông: băng gai; Xuân: hồi phục); Phase 3 gọi 4 Root Stalker hộ vệ.
- **Main quest theme:** Chữa lành Elderheart, tìm nguyên nhân vết nứt dưới rễ, hòa giải druid với những kẻ khai thác gỗ bất hợp pháp.
- **Exploration mechanics:** Leo rễ cây, đi thang dây leo tự co, đánh thức Seed Pod để mở cầu hoa, lắng nghe tiếng cây chỉ đường.
- **Level progression range:** Lv 21–25.
- **Instance connections:** `inst_f005_city_01` ↔ `inst_f005_forest_01` ↔ `inst_f005_dungeon_{runId}` → `inst_f005_boss_{runId}`; `inst_f005_village_mossbell_01`, `inst_f005_village_leafsong_01`, `inst_f005_secret_elderheart_hollow_01`.
- **Secret content:** **Elderheart Hollow** (`inst_f005_secret_elderheart_hollow_01`) bên trong thân cây — nơi có khắc tên 10 Floor của Aethelgard và một mảnh Origin Sigil.
- **Visual uniqueness rules:** Cấm công trình đá lớn; mọi kiến trúc phải mọc từ cây/rễ; khung hình luôn có tán lá tầng tầng lớp lớp và ánh sáng lọc xanh-vàng.

### 006 — Frostgate

- **Floor ID / Floor Name / Region ID:** `floor_06` · **Frostgate** · `region_01_aethelgard`
- **World identity:** Pháo đài miền bắc băng giá với tường thành đá đen phủ tuyết và những mái nhà sưởi ấm bằng lò than.
- **Lore summary:** Frostgate canh giữ ngọn đèn Bắc Cực của Aethelgard, ngăn cái lạnh cổ đại từ vùng băng phía trên tràn xuống đồng cỏ. Ngọn đèn đã tắt sau đêm bão tuyết "Longnight", và những người bảo vệ giờ chỉ còn là những bóng hình băng giá.
- **Central city:** **Frostgate** — thành phố pháo đài trên cao nguyên tuyết, bao quanh bởi tường đá đen và hào băng.
- **City architecture:** Đá granite đen, mái tuyết xanh, tường dày có lỗ bắn, lò sưởi đá giữa nhà, cầu băng qua hào, cổng gỗ sắt phủ tuyết; cửa sổ phát sáng hổ phách.
- **City districts:** Central Plaza (Hearth Square), Residential District (Snowrow), Commercial District (Fur Market), Industrial District (Icecutters' Yard), Administrative District (Frostgate Keep), Gatehouse.
- **Main landmark:** **The Glacier Crown Bastion** — pháo đài khoét vào khối băng xanh khổng lồ, đỉnh có đèn hiệu cực quang.
- **Terrain:** Đồng tuyết mênh mông, vách băng xanh, sông đóng băng, đồi thông phủ tuyết.
- **Climate:** Cận Bắc Cực, bão tuyết theo mùa, nhiệt độ âm sâu về đêm.
- **Lighting:** Ban ngày xanh trắng lạnh, bóng dài trên tuyết; đêm có cực quang xanh lá; cửa sổ lò sưởi ấm cam.
- **Color palette:** Xanh băng `#8FD3E8`, xám đá phiến `#3A4A5A`, trắng tuyết `#F7FAFC`, hổ phách lò `#E89B3C`, xanh thông `#2E5E4E`.
- **Civilization:** Con người miền bắc và Frost Rangers; xã hội quân sự-làng xóm, đứng đầu bởi Jarl của Frostgate Keep.
- **Culture:** Longnight Watch thắp đèn suốt đêm, thi tạc băng, thổi tù và thề trước cổng thành, kể chuyện lửa.
- **Wildlife:** Snow Wolf, Glacier Bear, Frost Hare, Ice Wisp, Northern Lynx.
- **Wilderness areas:** **Whitewind Plains** (đồng tuyết gió mạnh); **Glacier Maw** (hẻm băng sâu); **Frozen Pinewood** (rừng thông đóng băng).
- **Optional villages:** **Hearthstone** (`inst_f006_village_hearthstone_01`, làng lò sưởi ven tuyết); **Snowwatch** (`inst_f006_village_snowwatch_01`, trạm gác thợ săn).
- **Dungeon concept:** **The Rimebound Keep** — pháo đài đóng băng bị chôn dưới băng, hành lang có khóa băng, bẫy sàn trơn, cầu băng vỡ dần.
- **Dungeon instance:** `mapId: f006_frostgate_dungeon`; `instanceKey: inst_f006_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f006_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Bjorn, the Rimebound Jarl** — người khổng lồ băng mặc giáp đá đen với khiên băng.
- **Boss design:** Cao 5,5 m, râu băng xanh, giáp đá phủ sương; Phase 1 búa đá và khiên băng chặn đòn; Phase 2 đập đất tạo vòng băng gai; Phase 3 khiên vỡ, triệu hồi 2 Ice Wisp hồi máu, sát thương tăng mạnh.
- **Main quest theme:** Thắp lại ngọn đèn Bắc Cực, giải cứu đội tuần tra mất tích trong Rimebound Keep, tìm hiểu vì sao mùa đông kéo dài bất thường.
- **Exploration mechanics:** Trượt trên đường băng; đốt lửa than để làm tan cửa băng; tránh bão tuyết theo chu kỳ; dùng đèn hiệu để gọi thuyền băng.
- **Level progression range:** Lv 26–30.
- **Instance connections:** `inst_f006_city_01` ↔ `inst_f006_outskirts_01` ↔ `inst_f006_dungeon_{runId}` → `inst_f006_boss_{runId}`; `inst_f006_village_hearthstone_01`, `inst_f006_village_snowwatch_01`, `inst_f006_secret_frozen_cathedral_01`.
- **Secret content:** **Frozen Cathedral** (`inst_f006_secret_frozen_cathedral_01`) dưới hồ băng — nơi lưu giữ chuông băng của First Architects.
- **Visual uniqueness rules:** Mọi khu vực phải có tuyết hoặc băng chiếm ≥50% bề mặt; kiến trúc đá đen + mái tuyết + ánh lò sưởi cam; cấm cây xanh nhiệt đới hay sa mạc.

### 007 — Duskwatch

- **Floor ID / Floor Name / Region ID:** `floor_07` · **Duskwatch** · `region_01_aethelgard`
- **World identity:** Thành phố đầm lầy chạng vạng với đèn lồng nổi, nhà sàn và mặt hồ đen phản chiếu hoàng hôn vĩnh viễn.
- **Lore summary:** Duskwatch nằm nơi mặt trời không bao giờ lên quá đường chân trời, giữa đầm Blackwater. Người dân ở đây canh giữ Twilight Lantern — ngọn đèn giữ linh hồn những kẻ lạc lối không trở thành quái vật đầm lầy.
- **Central city:** **Duskwatch** — thành phố nhà sàn và tháp gỗ cong trên đầm lầy, nối nhau bằng cầu ván và thuyền đèn.
- **City architecture:** Gỗ sẫm phủ rêu, mái nghiêng lệch, nhà sàn trên cọc cao, tháp đèn lồng, cầu ván phát sáng hổ phách, cửa chớp chống sương.
- **City districts:** Central Plaza (Lantern Cross), Residential District (Stilt Row), Commercial District (Mist Market), Industrial District (Peatworks), Administrative District (Dusk Hall), Marshward.
- **Main landmark:** **The Twilight Lantern** — tháp đèn lồng khổng lồ nổi trên hồ đen, phát sáng cam tím cả ngày lẫn đêm.
- **Terrain:** Đầm lầy nước đen, rừng cây bách ngập nước, đảo sương, lối đi gỗ chìm.
- **Climate:** Mát ẩm, sương mù vĩnh viễn, mưa phùn dai dẳng.
- **Lighting:** Chạng vạng chàm tím, đèn lồng hổ phách, đom đóm xanh vàng, mặt nước phản chiếu tím.
- **Color palette:** Chàm `#2E2A5E`, xanh rêu `#3F5D3A`, hổ phách `#E39B3B`, than `#1F2328`, tím sương `#6D5B8E`.
- **Civilization:** Marsh folk và Night-watch rangers; sống theo từng cụm nhà sàn, luật đèn lồng là luật thiêng.
- **Culture:** Lễ Lantern Wake thả đèn cho người đã khuất, kể chuyện sương mù, hát câu cá chình, không bao giờ thắp lửa lớn.
- **Wildlife:** Marsh Lurker, Bog Owl, Glownewt, Dusk Stag, Mist Eel.
- **Wilderness areas:** **Blackwater Fen** (đầm nước đen); **Cypress Hollow** (rừng bách ngập nước); **Whisper Marsh** (đầm thì thầm, sương dày).
- **Optional villages:** **Reedhollow** (`inst_f007_village_reedhollow_01`, làng lau sậy); **Lantern's End** (`inst_f007_village_lanterns_end_01`, trạm đèn cuối đầm).
- **Dungeon concept:** **The Drowned Belfry** — tháp chuông chìm trong đầm, các phòng ngập nước theo thủy triều, chuông đá kích hoạt cửa và bẫy tiếng vang.
- **Dungeon instance:** `mapId: f007_duskwatch_dungeon`; `instanceKey: inst_f007_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f007_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Morvane, the Lantern Wraith** — hồn ma chúa đầm lầy mang đèn lồng ma thuật.
- **Boss design:** Thân hình gầy cao 3,5 m, áo choàng sương đen, đèn lồng lơ lửng; Phase 1 tạo bản sao sương mù; Phase 2 dập tắt đèn lồng khiến đấu trường tối, chỉ bản thể thật hiện khi nghe tiếng chuông; Phase 3 triệu hồi vòng sương độc co lại.
- **Main quest theme:** Tìm chiếc chuông thất lạc của Duskwatch, đưa linh hồn lạc lối về đèn, bảo vệ đầm khỏi sương độc lan rộng.
- **Exploration mechanics:** Đèn lồng soi đường mòn ẩn trong sương; lội nước nông và đi thuyền nhỏ; gõ chuông để mở cửa hoặc đổi hướng cầu; tránh vùng nước xoáy theo chu kỳ.
- **Level progression range:** Lv 31–35.
- **Instance connections:** `inst_f007_city_01` ↔ `inst_f007_outskirts_01` ↔ `inst_f007_dungeon_{runId}` → `inst_f007_boss_{runId}`; `inst_f007_village_reedhollow_01`, `inst_f007_village_lanterns_end_01`, `inst_f007_secret_moonlit_bell_01`.
- **Secret content:** **Moonlit Bell** (`inst_f007_secret_moonlit_bell_01`) dưới hồ đen — quả chuông bạc cổ có khắc bài thơ về 100 tầng.
- **Visual uniqueness rules:** Cảnh vật luôn ở chạng vạng tím, có sương mù tầng thấp và điểm sáng đèn lồng hổ phách; cấm ánh nắng trưa chói chang hoặc tuyết trắng.

### 008 — Emberfall

- **Floor ID / Floor Name / Region ID:** `floor_08` · **Emberfall** · `region_01_aethelgard`
- **World identity:** Thành phố biên viễn núi lửa với núi đỏ, thác dung nham và những ống khói đồng phun khói trên vách đá.
- **Lore summary:** Emberfall là tiền đồn của Aethelgard trước vành đai núi lửa đỏ, nơi các thợ rèn biên cương khai thác khoáng tinh thể lửa. Một mạch núi lửa bất thường đang phun trào từ "Cinderfall Spire", thức tỉnh loài thằn lằn lửa cổ.
- **Central city:** **Emberfall** — thành phố biên viễn xây trên thềm núi lửa đỏ, cầu kim loại bắc qua khe dung nham.
- **City architecture:** Bazan đen-đỏ, mái đồng, ống khói cong, sàn sắt trên khe lava, tường chắn nhiệt, đèn lồng thép; cầu treo xích nối các mỏm đá.
- **City districts:** Central Plaza (Cinder Ring), Residential District (Ashrow), Commercial District (Slag Market), Industrial District (Emberworks), Administrative District (Redpeak Hall), Frontier Gate.
- **Main landmark:** **The Cinderfall Spire** — tháp đá đỏ bên sườn núi lửa, có thác dung nham chảy qua chân tháp.
- **Terrain:** Núi lửa đỏ, cao nguyên tro, ống dung nham, vách đá bazan, sông lava đỏ.
- **Climate:** Nóng khô, gió tro, ban đêm lạnh nhanh trên cao nguyên.
- **Lighting:** Ban ngày trời đỏ mờ vì tro, ban đêm dung nham phát sáng cam-đỏ soi vách đá, khói xám cuộn.
- **Color palette:** Đen bazan `#1C1A1A`, đỏ than `#C8341E`, đồng `#B87333`, tro xám `#6E6A66`, cam lava `#F26A1B`.
- **Civilization:** Thợ rèn biên cương, thợ mỏ dung nham và kiểm lâm núi lửa; sống theo luật "không ai đi một mình vào ống lava".
- **Culture:** Ember Run chạy băng qua cầu lava lúc bình minh, múa lửa, thề trước lò rèn, kể chuyện núi lửa.
- **Wildlife:** Cinder Hound, Lava Salamander, Ash Roc, Magma Beetle, Ember Lizard.
- **Wilderness areas:** **Redpeak Slopes** (sườn núi đỏ); **Cinder Canyons** (hẻm núi tro); **Lava Tube Network** (mạng ống dung nham ngầm).
- **Optional villages:** **Slagcamp** (`inst_f008_village_slagcamp_01`, trại thợ mỏ); **Redrest** (`inst_f008_village_redrest_01`, làng nghỉ ven đèo).
- **Dungeon concept:** **The Cinder Caverns** — mạng ống dung nham với sàn đá nguội, mạch lava phun theo chu kỳ, van xả nước và cầu bazan mỏng.
- **Dungeon instance:** `mapId: f008_emberfall_dungeon`; `instanceKey: inst_f008_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f008_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Ignis, the Emberbound Tyrant** — rồng-thằn lằn khổng lồ giáp dung nham.
- **Boss design:** Dài 10 m, vảy đá đen nứt phát sáng cam; Phase 1 cắn và quét đuôi; Phase 2 phun cột lửa theo đường thẳng, để lại vũng lava; Phase 3 trồi xuống dung nham và trồi lên ở 3 vị trí ngẫu nhiên.
- **Main quest theme:** Ổn định mạch núi lửa, giải cứu thợ mỏ trong Cinder Caverns, tìm nguyên nhân Spire phun trào bất thường.
- **Exploration mechanics:** Dùng tinh thể nước làm nguội lava tạm thời; đi trên bè đá bazan; né đợt phun trào theo chu kỳ; trèo dây xích qua khe núi.
- **Level progression range:** Lv 36–40.
- **Instance connections:** `inst_f008_city_01` ↔ `inst_f008_outskirts_01` ↔ `inst_f008_dungeon_{runId}` → `inst_f008_boss_{runId}`; `inst_f008_village_slagcamp_01`, `inst_f008_village_redrest_01`, `inst_f008_secret_cinderheart_forge_01`.
- **Secret content:** **Cinderheart Forge** (`inst_f008_secret_cinderheart_forge_01`) trong lòng núi lửa — lò rèn cổ của First Architects vẫn còn lửa nguyên thủy.
- **Visual uniqueness rules:** Luôn có núi lửa/đá bazan đen + dung nham cam-đỏ; không khí có tro bay và ánh sáng đỏ; cấm dùng tuyết xanh hay pha lê lạnh.

### 009 — Silverkeep

- **Floor ID / Floor Name / Region ID:** `floor_09` · **Silverkeep** · `region_01_aethelgard`
- **World identity:** Thành phố bạc dưới ánh trăng với tháp cổ, đền mặt trăng và những hồ gương phản chiếu bầu trời sao.
- **Lore summary:** Silverkeep được xây bởi các học giả Mặt Trăng để quan sát Lunar Sigil — chiếc ấn bạc phản chiếu ánh trăng vào Dawn Sigil. Khi Lunar Mirror Tower mất đi ánh bạc, bóng tối bắt đầu nuốt dần các ngôi đền và thức tỉnh Silver Regent.
- **Central city:** **Silverkeep** — thành phố bậc thang bằng đá bạc trắng dưới ánh trăng, có các tháp mảnh và vườn trăng.
- **City architecture:** Đá bạc trắng, mái vòm trăng lưỡi liềm, tháp phản chiếu, cầu vòm mảnh, đài phun nước bạc, hàng cây bạch dương bạc; cửa sổ kính trăng.
- **City districts:** Central Plaza (Crescent Court), Residential District (Moonrow), Commercial District (Silver Bazaar), Industrial District (Glimmer Foundry), Administrative District (Lunar Council), Temple District.
- **Main landmark:** **The Lunar Mirror Tower** — tháp bạc cao 140 m phản chiếu ánh trăng thành tia sáng bạc quét khắp thành phố.
- **Terrain:** Đồi bạch dương bạc, hồ gương, bậc đá trăng, thung lũng sương bạc.
- **Climate:** Mát trong, đêm quang ít mây, sương bạc nhẹ buổi sáng.
- **Lighting:** Ánh trăng bạc xanh mát, sao vàng nhạt, đèn lồng bạc; ban ngày trời xanh nhạt dịu.
- **Color palette:** Bạc `#C9D6DF`, xanh đêm `#1B2A4A`, trắng `#F8FAFC`, vàng nhạt `#E6D8A8`, tím bạc `#8C9BC4`.
- **Civilization:** Học giả Mặt Trăng, thợ bạc và tu sĩ đền trăng; Hội đồng Lunar quản lý lịch trăng và các nghi lễ.
- **Culture:** Moonrise Vigil cầu nguyện lúc trăng lên, thơ gương, hợp xướng chuông bạc, lễ đặt tên sao.
- **Wildlife:** Moonlit Stag, Silver Fox, Night Moth, Mirror Wisp, Silver Owl.
- **Wilderness areas:** **Silverwood** (rừng bạch dương bạc); **Moonmirror Lake** (hồ gương phản chiếu trăng); **Starfall Ridge** (sống núi đá bạc).
- **Optional villages:** **Crescent Hollow** (`inst_f009_village_crescent_hollow_01`, làng ven hồ); **Silverbough** (`inst_f009_village_silverbough_01`, làng thợ bạc trong rừng).
- **Dungeon concept:** **The Lunar Crypt** — hầm mộ đền trăng với phòng gương bóng tối, cửa khóa bằng pha trăng, bẫy tia bạc và cầu trăng khuyết.
- **Dungeon instance:** `mapId: f009_silverkeep_dungeon`; `instanceKey: inst_f009_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f009_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Selene, the Silver Regent** — nữ thần hộ vệ giáp bạc với các phân thân gương.
- **Boss design:** Cao 3,2 m, giáp bạc khắc trăng, khiên gương; Phase 1 kiếm trăng và tia sáng; Phase 2 tạo 2 phân thân gương, chỉ bản thể phản chiếu ánh trăng mới bị tổn thương; Phase 3 triệu hồi vòng trăng lưỡi liềm thu nhỏ.
- **Main quest theme:** Thu hồi Lunar Sigil bị đánh cắp, thắp lại Lunar Mirror Tower, chuẩn bị cho hành trình tới Crown of Dawn.
- **Exploration mechanics:** Định vị gương để bẻ tia trăng mở cửa; đi trên cầu chỉ hiện dưới ánh trăng; dùng chuông bạc xua bóng tối; quan sát bản đồ sao để tìm đường.
- **Level progression range:** Lv 41–45.
- **Instance connections:** `inst_f009_city_01` ↔ `inst_f009_outskirts_01` ↔ `inst_f009_dungeon_{runId}` → `inst_f009_boss_{runId}`; `inst_f009_village_crescent_hollow_01`, `inst_f009_village_silverbough_01`, `inst_f009_secret_lunar_observatory_01`.
- **Secret content:** **Lunar Observatory** (`inst_f009_secret_lunar_observatory_01`) trên đỉnh Starfall Ridge — nơi ghi chép vị trí 10 tầng kế tiếp.
- **Visual uniqueness rules:** Tông màu chủ đạo phải là bạc + xanh đêm; mọi bề mặt đá/nước cần có phản chiếu; kiến trúc dùng đường cong trăng khuyết, cấm gỗ thô hay dung nham.

### 010 — Crown of Dawn

- **Floor ID / Floor Name / Region ID:** `floor_10` · **Crown of Dawn** · `region_01_aethelgard`
- **World identity:** Thủ đô hoàng gia tối cao của Aethelgard trên cao nguyên vàng, nơi vương miện mặt trời khổng lồ lơ lửng trên cung điện và mở cổng lên Noctis.
- **Lore summary:** Crown of Dawn là đỉnh cao của Kingdom of Aethelgard — nơi hội tụ cả 10 Dawn Sigil. Khi người chơi đánh thức Crown of Dawn, cổng Great Ascent lên Noctis mở ra, nhưng cũng để lộ sự thật: Eclipse Covenant của Noctis đã thất bại từ rất lâu.
- **Central city:** **Crown of Dawn** — thủ đô hoàng gia trên cao nguyên vàng, quy mô lớn gấp đôi Sanctuary Capital, có cung điện, đại giáo đường và quảng trường vương miện.
- **City architecture:** Đá trắng-ngà ốp vàng, mái vòm mặt trời, tháp đĩa vàng, cầu pha lê, cổng vòm cao 30 m, đại lộ rộng 40 m, tường thành trắng viền vàng; cờ đỏ tung bay khắp nơi.
- **City districts:** Central Plaza (Solar Crown Plaza), Royal District (Palace of Dawn), Residential District (Gilded Terraces), Commercial District (Dawnmarket), Industrial District (Sunforge), Administrative District (High Synod), Cathedral District (Grand Dawn Cathedral), Gate of Ascent.
- **Main landmark:** **The Crown of Dawn** — vương miện mặt trời vàng khổng lồ đường kính 120 m lơ lửng trên cung điện, phát sáng cả ngày lẫn đêm.
- **Terrain:** Cao nguyên vàng, đồng lúa chín, vách pha lê, biển mây dưới chân thành, hồ nước trong xanh.
- **Climate:** Vĩnh viễn buổi sáng vàng ấm, gió cao nguyên mát, không có bóng tối hoàn toàn.
- **Lighting:** Ánh bình minh vàng ấm kéo dài, bóng đổ mềm, đèn lồng pha lê vàng; mặt trời không bao giờ lên quá 30°.
- **Color palette:** Vàng `#F2C14E`, trắng ngà `#F8F4E8`, xanh trời `#5BA4CF`, đỏ thẫm `#A62B2B`, vàng kim `#D4A017`.
- **Civilization:** Hoàng triều Aethelgard, High Synod của các pháp sư và hiệp sĩ Dawn Oath; nơi hội tụ đại diện mọi vùng trong Region 1.
- **Culture:** Lễ đăng quang Dawn Oath, thi hiệp sĩ hoàng gia, hội mùa vàng, hợp xướng đại giáo đường.
- **Wildlife:** Dawn Lion, Sun Hawk, Golden Stag, Cloud Serpent, Dawn Phoenix (hiếm).
- **Wilderness areas:** **Dawnfields** (đồng lúa vàng); **Cloudsea Cliffs** (vách đá trên biển mây); **Sunlit Vale** (thung lũng nắng vàng).
- **Optional villages:** **Daybreak** (`inst_f010_village_daybreak_01`, làng hành hương); **Goldrest** (`inst_f010_village_goldrest_01`, làng nông trang cao nguyên).
- **Dungeon concept:** **The Solar Sanctum** — thánh đường-cung điện dưới lòng Palace of Dawn, gồm phòng gương mặt trời, cửa khóa tia sáng, bẫy cột lửa và đấu trường vương miện.
- **Dungeon instance:** `mapId: f010_crown_of_dawn_dungeon`; `instanceKey: inst_f010_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f010_boss_{runId}` (BOSS_ARENA, cap 5); Raid mode `inst_f010_raid_{runId}` (RAID, cap 20, mở sau khi hoàn thành Dungeon lần đầu).
- **Floor Boss identity:** **Aurelion, the Dawn Sovereign** — sư tử-hiệp sĩ vàng canh giữ vương miện.
- **Boss design:** Cao 4,8 m, giáp vàng khắc hình mặt trời, bờm lửa vàng; Phase 1 kiếm vàng và khiên sáng; Phase 2 gọi 4 cột sáng mặt trời, người chơi phải đứng trong bóng cột; Phase 3 hóa thành dạng sư tử mặt trời, lao thẳng và để lại vệt lửa vàng.
- **Main quest theme:** Thống nhất 10 Dawn Sigil, vượt thử thách Solar Sanctum, mở Great Ascent lên Noctis và chuẩn bị đối mặt với bí mật của Eclipse Covenant.
- **Exploration mechanics:** Gương mặt trời bẻ tia sáng mở cầu; nâng bệ đá theo tia nắng; cổng thử thách yêu cầu đủ 10 Sigil; cầu mây dẫn tới Gate of Ascent.
- **Level progression range:** Lv 46–50.
- **Instance connections:** `inst_f010_city_01` ↔ `inst_f010_outskirts_01` ↔ `inst_f010_dungeon_{runId}` → `inst_f010_boss_{runId}` → `inst_f010_raid_{runId}`; `inst_f010_village_daybreak_01`, `inst_f010_village_goldrest_01`, `inst_f010_secret_dawn_core_01`; **Great Ascent** → `inst_f011_city_01` (Floor 011 — Noctis).
- **Secret content:** **Dawn Core Vault** (`inst_f010_secret_dawn_core_01`) sau Solar Sanctum — nơi lưu giữ bản đồ 100 Floor và lời nhắn của First Architects về "The Unmaking".
- **Visual uniqueness rules:** Tông vàng-ngà-trời xanh, mọi kiến trúc có chi tiết mặt trời/vương miện; cảnh vật ở trên cao với biển mây; cấm tông tối gothic hoặc tuyết xanh của các vùng sau.

---

## REGION 02 — NOCTIS EMPIRE (Floors 011–020)

### 011 — Noctis

- **Floor ID / Floor Name / Region ID:** `floor_11` · **Noctis** · `region_02_noctis`
- **World identity:** Thủ đô đế quốc Gothic đen với tháp nhọn vươn cao, đại giáo đường đá đen và ánh đỏ thẫm từ những ô kính máu.
- **Lore summary:** Noctis được xây bởi những kẻ sống sót sau Eclipse Covenant — một hiệp ước cổ với thực thể bóng tối để đổi lấy sức mạnh. Đế quốc giữ trật tự bằng Blood Oath, nhưng đại giáo đường trung tâm đang phát ra tiếng gọi từ lòng đất.
- **Central city:** **Noctis** — thủ đô đế quốc Gothic quy mô massive, xây trên bảy tầng đá đen quanh Đại Giáo Đường.
- **City architecture:** Đá obsidian đen, mái vòm nhọn, tháp nhọn 120 m, cửa sổ kính đỏ, tượng gargoyle, cầu đá đen vắt qua vực sâu, đèn lồng đỏ máu; đường phố lát đá gạch đen.
- **City districts:** Central Plaza (Eclipse Square), Imperial District (Obsidian Palace), Residential District (Shadow Row), Commercial District (Night Market), Industrial District (Crimson Forge), Administrative District (Covenant Hall), Cathedral District (Dark Cathedral), Black Gate.
- **Main landmark:** **The Eclipse Spire** — tháp đen cao 180 m trên đỉnh Dark Cathedral, đỉnh tháp có vòng nhật thực đỏ lơ lửng.
- **Terrain:** Cao nguyên đá đen, hồ dung nham đỏ thẫm, rừng cây khô đen, vực sâu sương mù.
- **Climate:** Lạnh ẩm, mưa tro đỏ, sương đêm dày đặc.
- **Lighting:** Ban ngày xám tím u ám, ban đêm đèn đỏ máu và vầng nhật thực đỏ; ánh nến đỏ trong các ô cửa.
- **Color palette:** Đen obsidian `#141218`, đỏ máu `#8B1E2D`, tím khói `#3B2A4A`, bạc xỉn `#6E6A78`, cam cháy `#C05A2A`.
- **Civilization:** Đế quốc Noctis — tầng lớp quý tộc ma cà rồng, hiệp sĩ bóng tối và giáo sĩ Eclipse; luật lệ hà khắc, đứng đầu bởi Blood Regent.
- **Culture:** Lễ Eclipse Vigil dâng máu lên nhật thực, hợp xướng đại giáo đường, thời trang mặt nạ đen, lời thề máu.
- **Wildlife:** Shadow Hound, Crimson Bat, Gargoyle Whelp, Night Raven, Blood Moth.
- **Wilderness areas:** **Ashen Wastes** (đất tro đen); **Gloomwood** (rừng cây đen khô); **Crimson Mire** (đầm đỏ thẫm).
- **Optional villages:** **Nightfall** (`inst_f011_village_nightfall_01`, thôn ven thành); **Duskhollow** (`inst_f011_village_duskhollow_01`, làng thợ mộc đen).
- **Dungeon concept:** **The Black Crypt** — hầm mộ dưới Dark Cathedral, hành lang quan tài đá, cửa khóa bằng máu, bẫy chông sắt và phòng xác ướp.
- **Dungeon instance:** `mapId: f011_noctis_dungeon`; `instanceKey: inst_f011_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f011_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Vladric, the Crimson Archbishop** — tổng giám mục ma cà rồng canh giữ Dark Crypt.
- **Boss design:** Cao 3,5 m, áo choàng đỏ-đen, mũ giám mục sắt; Phase 1 phép máu đỏ và dơi; Phase 2 tạo vòng máu hút sinh lực; Phase 3 hóa thành dạng quái vật dơi khổng lồ.
- **Main quest theme:** Điều tra sự sụp đổ của Eclipse Covenant, cứu các nạn nhân bị giam trong Dark Cathedral, tìm chìa khóa lên các tầng Noctis.
- **Exploration mechanics:** Thắp nến đỏ theo thứ tự để mở cửa; tránh bẫy chông theo nhịp; dùng gương đen phản chiếu tia sáng đỏ; đi thuyền qua hồ dung nham.
- **Level progression range:** Lv 51–55.
- **Instance connections:** `inst_f011_city_01` ↔ `inst_f011_outskirts_01` ↔ `inst_f011_dungeon_{runId}` → `inst_f011_boss_{runId}`; `inst_f011_village_nightfall_01`, `inst_f011_village_duskhollow_01`, `inst_f011_secret_blood_archive_01`; quay lại `inst_f010_city_01` qua cổng hạ giới.
- **Secret content:** **Blood Archive** (`inst_f011_secret_blood_archive_01`) sau Dark Cathedral — lưu giữ văn tự cổ về Eclipse Covenant và 10 tầng Noctis.
- **Visual uniqueness rules:** Bắt buộc kiến trúc Gothic nhọn + đá đen + điểm sáng đỏ máu; bầu trời luôn có mây tím/đỏ; cấm đá trắng Aethelgard và cây xanh tươi.

### 012 — Ravenport

- **Floor ID / Floor Name / Region ID:** `floor_12` · **Ravenport** · `region_02_noctis`
- **World identity:** Hải cảng tối với tàu quạ đen, cầu tàu sương mù và những ngọn hải đăng đỏ trên vịnh không bao giờ bình minh.
- **Lore summary:** Ravenport là cửa ngõ hàng hải của Noctis, nơi buôn bán di vật cấm và vận chuyển quan tài cho đế quốc. Vịnh Black Tide gần đây nuốt chửng tàu bè vì một con quái vật biển cổ trỗi dậy từ xác tàu Drowned Fleet.
- **Central city:** **Ravenport** — thành phố cảng đen với các bến tàu gỗ đen, kho hàng và tháp hải đăng đỏ.
- **City architecture:** Gỗ đen, đá đen, mái nhọn, cầu tàu dài, cần cẩu sắt, tháp hải đăng đỏ, nhà kho mái vòm, mạng lưới dây thừng và đèn lồng đỏ.
- **City districts:** Central Plaza (Harbor Square), Residential District (Dockrow), Commercial District (Black Market Quay), Industrial District (Shipwright Yard), Administrative District (Admiralty Keep), Harbor Gate.
- **Main landmark:** **The Raven Lighthouse** — hải đăng đen cao 90 m với tượng quạ sắt khổng lồ trên đỉnh, phát sáng đỏ.
- **Terrain:** Vịnh biển đen, mỏm đá ngầm, bãi cát đen, hang biển, xác tàu đắm.
- **Climate:** Biển lạnh, sương muối dày, bão ngắn thường xuyên.
- **Lighting:** Xám xanh tối, đèn hải đăng đỏ quét qua sương, đèn lồng vàng bẩn trên cầu tàu.
- **Color palette:** Xanh biển đen `#16222E`, xám sương `#5C6B73`, đỏ hải đăng `#B22222`, nâu gỗ `#3A2A20`, vàng bẩn `#C9A227`.
- **Civilization:** Thương nhân biển, ngư dân và hải tặc bị quản thúc; Hội đồng Admiralty kiểm soát cảng.
- **Culture:** Lễ Raven Tide, kể chuyện tàu ma, đấu vật bến cảng, thề trên mỏ neo.
- **Wildlife:** Black Gull, Harbor Crab, Siren Eel, Raven Bat, Drowned Sailor (undead).
- **Wilderness areas:** **Black Tide Bay** (vịnh tối); **Wreckbone Shoals** (bãi xác tàu); **Smuggler's Cove** (vịnh buôn lậu).
- **Optional villages:** **Mistdock** (`inst_f012_village_mistdock_01`, làng chài sương); **Anchor's Rest** (`inst_f012_village_anchors_rest_01`, làng sửa tàu).
- **Dungeon concept:** **The Drowned Fleet** — hạm đội tàu ma chìm dưới vịnh, người chơi di chuyển giữa các xác tàu bằng cầu thang dây, chống nước dâng và quái thủy triều.
- **Dungeon instance:** `mapId: f012_ravenport_dungeon`; `instanceKey: inst_f012_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f012_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Captain Morvath, the Drowned Admiral** — thuyền trưởng ma cầm mỏ neo khổng lồ.
- **Boss design:** Cao 3 m, áo khoác hải quân rách, thân xanh tái; Phase 1 quét mỏ neo và bắn đại bác; Phase 2 gọi 2 lính thủy ma; Phase 3 triệu hồi xoáy nước đen trên sàn.
- **Main quest theme:** Điều tra tàu mất tích, đánh bại Drowned Admiral, thu hồi hải đồ cổ dẫn tới Blackglass.
- **Exploration mechanics:** Đi thuyền nhỏ giữa các xác tàu; kéo tời để hạ cầu; thắp đèn hải đăng phụ để soi đường; né vùng nước xoáy.
- **Level progression range:** Lv 56–60.
- **Instance connections:** `inst_f012_city_01` ↔ `inst_f012_outskirts_01` ↔ `inst_f012_dungeon_{runId}` → `inst_f012_boss_{runId}`; `inst_f012_village_mistdock_01`, `inst_f012_village_anchors_rest_01`, `inst_f012_secret_siren_grotto_01`.
- **Secret content:** **Siren Grotto** (`inst_f012_secret_siren_grotto_01`) trong hang đá ngầm — nơi giấu hải đồ sao của First Architects.
- **Visual uniqueness rules:** Luôn có mặt nước tối, tàu thuyền và ánh đèn đỏ; kiến trúc gỗ-đá đen phủ sương muối; cấm cây xanh và ánh nắng ấm.

### 013 — Blackglass

- **Floor ID / Floor Name / Region ID:** `floor_13` · **Blackglass** · `region_02_noctis`
- **World identity:** Thành phố gương obsidian với những tòa tháp đen phản chiếu bầu trời tím và những con phố bị nhân bản bởi ảo ảnh.
- **Lore summary:** Blackglass được xây trên một mỏ obsidian có khả năng phản chiếu ký ức. Cư dân dùng gương đen để lưu giữ linh hồn người chết, nhưng Mirror Hall trung tâm đang bị một thực thể trong gương chiếm giữ và bắt đầu tráo đổi bản thể.
- **Central city:** **Blackglass** — thành phố gương đen với các đại lộ lát obsidian bóng như nước và tháp gương cao tầng.
- **City architecture:** Obsidian đen bóng, kính đen, khung sắt mạ bạc, mái nhọn, cầu gương phản chiếu, tường phủ gương đen, đèn lồng tím.
- **City districts:** Central Plaza (Mirror Square), Residential District (Reflection Row), Commercial District (Glass Bazaar), Industrial District (Obsidian Works), Administrative District (Mirror Court), Gallery District.
- **Main landmark:** **The Mirror Hall** — cung điện gương đen khổng lồ với một tấm gương chính cao 60 m phản chiếu thế giới khác.
- **Terrain:** Cao nguyên obsidian, hồ gương đen, thung lũng kính vỡ, rừng cây đen pha lê.
- **Climate:** Lạnh khô, gió tím mang hạt kính lấp lánh, sương mỏng.
- **Lighting:** Ánh tím-xanh phản chiếu khắp nơi, đèn lồng tím, bầu trời đêm tím đỏ.
- **Color palette:** Đen obsidian `#101014`, tím `#4B2E6B`, xanh bạc `#7FA1C3`, đỏ rượu `#6E1E32`, trắng gương `#D8DEE9`.
- **Civilization:** Nghệ nhân gương, pháp sư phản chiếu và quý tộc Noctis; Hội đồng Mirror Court kiểm soát luật gương.
- **Culture:** Lễ Mirror Walk đi qua gương đen, thi khắc kính, kể chuyện song trùng, cấm nhìn quá lâu vào gương lớn.
- **Wildlife:** Mirror Wraith, Glass Spider, Obsidian Crow, Reflection Cat, Shard Golem.
- **Wilderness areas:** **Glass Wastes** (đồng kính vỡ); **Obsidian Forest** (rừng pha lê đen); **Echo Valley** (thung lũng vọng âm).
- **Optional villages:** **Shardwick** (`inst_f013_village_shardwick_01`, làng thợ kính); **Glimmer** (`inst_f013_village_glimmer_01`, làng ven hồ gương).
- **Dungeon concept:** **The Mirror Labyrinth** — mê cung gương obsidian với phòng tráo đổi, bản sao người chơi và cửa khóa bằng góc phản chiếu.
- **Dungeon instance:** `mapId: f013_blackglass_dungeon`; `instanceKey: inst_f013_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f013_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Speculum, the Mirror Tyrant** — chúa gương với thân hình ghép từ hàng trăm mảnh gương.
- **Boss design:** Cao 4 m, thân đa diện phản chiếu; Phase 1 bắn mảnh gương; Phase 2 tạo 2 bản sao đối xứng, chỉ bản thể không đổ bóng bị đánh trúng thật; Phase 3 gương vỡ tạo cơn mưa kính.
- **Main quest theme:** Giải thoát linh hồn bị giam trong Mirror Hall, ngăn thực thể gương tráo đổi dân làng, tìm gương nguyên thủy.
- **Exploration mechanics:** Xoay gương để nối đường phản chiếu; đập gương sai để lộ đường thật; đi qua gương chuyển vùng ngắn; giải đố đối xứng.
- **Level progression range:** Lv 61–65.
- **Instance connections:** `inst_f013_city_01` ↔ `inst_f013_outskirts_01` ↔ `inst_f013_dungeon_{runId}` → `inst_f013_boss_{runId}`; `inst_f013_village_shardwick_01`, `inst_f013_village_glimmer_01`, `inst_f013_secret_true_reflection_01`.
- **Secret content:** **True Reflection Chamber** (`inst_f013_secret_true_reflection_01`) sau Mirror Hall — căn phòng không có gương, lưu giữ ký ức gốc của Noctis.
- **Visual uniqueness rules:** Mọi cảnh phải có bề mặt phản chiếu đen bóng và tông tím-xanh; kiến trúc sắc cạnh đa diện; cấm tường gỗ ấm hay đồng cỏ.

### 014 — Veilspire

- **Floor ID / Floor Name / Region ID:** `floor_14` · **Veilspire** · `region_02_noctis`
- **World identity:** Thành phố sương mù với những tòa tháp mảnh vươn xuyên mây đen, chỉ nhìn thấy đỉnh tháp và ánh đèn xanh ma quái.
- **Lore summary:** Veilspire nằm trên dãy núi Veil, nơi sương mù dày đến mức che khuất cả thung lũng. Các pháp sư Màn Sương giữ những ngọn tháp để dự báo tương lai, nhưng một vết nứt trong tháp cao nhất đang thả ra những ký ức độc hại.
- **Central city:** **Veilspire** — thành phố tháp cao trên sườn núi sương, các tòa tháp nối nhau bằng cầu mây và thang xoắn.
- **City architecture:** Tháp đá đen mảnh cao 100–160 m, mái nhọn xanh đen, cầu vòm mờ, cửa sổ phát sáng xanh lục, dây leo sương bám tường, đèn lồng xanh.
- **City districts:** Central Plaza (Veil Ring), Residential District (Spire Row), Commercial District (Mist Market), Industrial District (Lensworks), Administrative District (Veil Council), High Spire.
- **Main landmark:** **The Veilspire** — tòa tháp cao nhất 220 m, đỉnh tháp luôn xuyên qua mây và phát ra chùm sáng xanh.
- **Terrain:** Núi cao sương mù, thung lũng mây, vách đá đen, rừng cây sương phủ.
- **Climate:** Mát lạnh, sương mù dày 80% thời gian, mưa bụi.
- **Lighting:** Xanh lục-xám mờ ảo, đèn lồng xanh, chùm sáng tháp quét qua sương.
- **Color palette:** Xanh sương `#4F6D7A`, xám đen `#262B30`, xanh lục ma `#3E7C6A`, bạc mờ `#A8B5C0`, tím xám `#5A5470`.
- **Civilization:** Pháp sư Màn Sương và thợ làm thấu kính; Hội đồng Veil sống tách biệt theo từng tòa tháp.
- **Culture:** Lễ Mist Reading đọc tương lai qua sương, thi kể chuyện mù, hát thấp trong tháp, cấm soi gương dưới sương.
- **Wildlife:** Mist Owl, Veil Stalker, Fog Moth, Spire Spider, Cloud Lynx.
- **Wilderness areas:** **Veil Ridge** (sống núi sương); **Mistwood** (rừng cây phủ sương); **Hollow Gorge** (hẻm núi trống).
- **Optional villages:** **Fogrest** (`inst_f014_village_fogrest_01`, làng ven sương); **Spirewatch** (`inst_f014_village_spirewatch_01`, trạm gác tháp).
- **Dungeon concept:** **The Mist Cathedral** — thánh đường chìm trong sương dưới tháp, hành lang chỉ hiện khi gió thổi, bẫy ảo ảnh và tiếng thì thầm.
- **Dungeon instance:** `mapId: f014_veilspire_dungeon`; `instanceKey: inst_f014_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f014_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Nyxara, the Veil Oracle** — nữ tiên tri mù mang mặt nạ sương, điều khiển ảo ảnh.
- **Boss design:** Cao 3 m, áo choàng sương xanh, mặt nạ bạc; Phase 1 tạo 3 ảo ảnh phân thân; Phase 2 che sương làm mù tầm nhìn, người chơi phải dựa vào âm thanh chuông; Phase 3 triệu hồi vòng sương độc.
- **Main quest theme:** Tìm kiếm sự thật trong Veilspire, cứu các pháp sư bị mất ký ức, mở đường tới Mourningfen.
- **Exploration mechanics:** Dùng chuông gió xua sương tạm thời; bám dây leo leo tháp; đi cầu mây khi gió lặng; giải đố thấu kính hội tụ ánh sáng xanh.
- **Level progression range:** Lv 66–70.
- **Instance connections:** `inst_f014_city_01` ↔ `inst_f014_outskirts_01` ↔ `inst_f014_dungeon_{runId}` → `inst_f014_boss_{runId}`; `inst_f014_village_fogrest_01`, `inst_f014_village_spirewatch_01`, `inst_f014_secret_oracle_chamber_01`.
- **Secret content:** **Oracle's Chamber** (`inst_f014_secret_oracle_chamber_01`) trên đỉnh Veilspire — nơi lưu giữ lời tiên tri về 100 tầng.
- **Visual uniqueness rules:** Mọi khu vực phải có sương mù che một phần khung hình và tháp cao nhọn; bảng màu xanh lục-xám; cấm bầu trời trong xanh rực rỡ.

### 015 — Mourningfen

- **Floor ID / Floor Name / Region ID:** `floor_15` · **Mourningfen** · `region_02_noctis`
- **World identity:** Thôn đầm lầy ma ám với những cây đen khô, mộ chìm và ánh lửa xanh ma trơi lơ lửng.
- **Lore summary:** Mourningfen là nơi chôn cất các nạn nhân của Eclipse Covenant. Người dân sống bằng nghề đốt đèn ma trơi dẫn linh hồn, nhưng một bóng ma mẹ khổng lồ đang kéo cả đầm lầy vào cõi chết.
- **Central city:** **Mourningfen** — thị trấn đầm lầy nhỏ nhưng có bố cục thành trì bằng cọc gỗ đen và các mộ đá bao quanh.
- **City architecture:** Nhà sàn gỗ đen lệch, mái rơm mục, hàng rào cọc nhọn, mộ đá xiêu vẹo, đèn ma trơi xanh, cầu ván hẹp.
- **City districts:** Central Plaza (Mourning Cross), Residential District (Fen Row), Commercial District (Bone Market), Industrial District (Embalmer's Yard), Administrative District (Mourning Hall), Graveyard Gate.
- **Main landmark:** **The Weeping Willow** — cây liễu đen khổng lồ rủ xuống giữa đầm, treo hàng trăm đèn lồng ma trơi.
- **Terrain:** Đầm lầy nước đen, mộ chìm, bãi lau sậy chết, hang cây khô.
- **Climate:** Lạnh ẩm, sương độc nhẹ, mưa đêm dai dẳng.
- **Lighting:** Xanh lục ma trơi, xám tím u ám, trăng mờ sau mây.
- **Color palette:** Đen bùn `#1B1F1C`, xanh ma trơi `#4FD1A5`, xám mộ `#5C5F5A`, tím thối `#3B2F45`, nâu gỗ mục `#3A2C20`.
- **Civilization:** Dân đầm lầy và pháp sư hồn; xã hội khép kín, tin vào luật "không gọi tên người chết sau nửa đêm".
- **Culture:** Lễ Mourning Lantern, hát ru linh hồn, khắc bia đá, kể chuyện ma đầm.
- **Wildlife:** Bog Wraith, Corpse Crow, Fen Serpent, Marsh Lantern (sống), Sorrow Toad.
- **Wilderness areas:** **Weeping Marsh** (đầm liễu khóc); **Gravewater Fen** (đầm mộ chìm); **Rotwood Hollow** (rừng gỗ mục).
- **Optional villages:** **Ashgrave** (`inst_f015_village_ashgrave_01`, làng mộ); **Willow's End** (`inst_f015_village_willows_end_01`, làng ven liễu).
- **Dungeon concept:** **The Mourning Crypt** — hầm mộ chìm dưới Weeping Willow, các phòng ngập nước, quan tài đá, bẫy linh hồn và cầu mộ.
- **Dungeon instance:** `mapId: f015_mourningfen_dungeon`; `instanceKey: inst_f015_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f015_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Mournmother, the Fen Matriarch** — bóng ma mẹ khổng lồ với hàng trăm cánh tay cây.
- **Boss design:** Cao 5 m, thân cây đen phủ rêu, mặt trắng như bia mộ; Phase 1 gọi tay cây từ đất; Phase 2 tạo vòng sương độc; Phase 3 hóa thành cây liễu khổng lồ quét cành.
- **Main quest theme:** Giải thoát linh hồn bị mắc kẹt, phá lời nguyền Mournmother, tìm cuốn sổ tên của Eclipse Covenant.
- **Exploration mechanics:** Đốt đèn ma trơi để tạo đường đi; đi cầu ván tránh vùng sụt; đọc bia mộ để mở cửa; dùng nước thánh xua sương độc.
- **Level progression range:** Lv 71–75.
- **Instance connections:** `inst_f015_city_01` ↔ `inst_f015_outskirts_01` ↔ `inst_f015_dungeon_{runId}` → `inst_f015_boss_{runId}`; `inst_f015_village_ashgrave_01`, `inst_f015_village_willows_end_01`, `inst_f015_secret_grave_of_oaths_01`.
- **Secret content:** **Grave of Oaths** (`inst_f015_secret_grave_of_oaths_01`) dưới Weeping Willow — mộ của những người ký Eclipse Covenant đầu tiên.
- **Visual uniqueness rules:** Tông đen-xanh ma trơi, cây khô và mộ đá xuất hiện khắp nơi; cấm hoa tươi và ánh nắng vàng.

### 016 — Ashen Court

- **Floor ID / Floor Name / Region ID:** `floor_16` · **Ashen Court** · `region_02_noctis`
- **World identity:** Thủ đô hoàng gia phủ tro xám với cung điện đá đen chôn dưới lớp tro núi lửa và những tán cây cháy dở.
- **Lore summary:** Ashen Court từng là kinh đô mùa hè của Noctis trước khi tro từ núi lửa Obsidian Reach phủ kín. Triều đình Ashen vẫn tồn tại như những hồn ma chính trị, và tro đang dần biến người sống thành tượng đá.
- **Central city:** **Ashen Court** — thành phố cung điện xám tro với các đại lộ phủ tro và mái vòm đen.
- **City architecture:** Đá đen phủ tro xám, mái vòm nhọn, tường cao có gờ than, cầu đá bắc qua hồ tro, đèn lồng tro xám, tượng đá phủ tro.
- **City districts:** Central Plaza (Ash Ring), Royal District (Ashen Palace), Residential District (Cinder Row), Commercial District (Ash Market), Industrial District (Kilnworks), Administrative District (Court of Ash), Gate of Embers.
- **Main landmark:** **The Ashen Palace** — cung điện đen khổng lồ với mái vòm phủ tro và tháp đồng hồ tro cao 130 m.
- **Terrain:** Đồng bằng tro xám, đồi đá đen, hồ tro, rừng cây cháy, mạch than ngầm.
- **Climate:** Khô nóng, tro bay lơ lửng, gió xám thường xuyên.
- **Lighting:** Xám bạc mờ, đèn lồng xám, hoàng hôn đỏ xuyên tro.
- **Color palette:** Xám tro `#6B6B6B`, đen than `#1F1F1F`, đỏ than `#A33A2A`, trắng tro `#C9C5BD`, nâu cháy `#4A3628`.
- **Civilization:** Quý tộc Ashen và thợ gốm than; triều đình suy tàn nhưng vẫn duy trì nghi lễ.
- **Culture:** Lễ Ashfall Court tưởng niệm người chết trong tro, thi tạc tượng tro, khiêu vũ mặt nạ tro.
- **Wildlife:** Ash Hound, Cinder Moth, Soot Crow, Ash Golem, Ember Rat.
- **Wilderness areas:** **Ash Plains** (đồng tro); **Charred Wood** (rừng cháy); **Kiln Hills** (đồi lò gốm).
- **Optional villages:** **Sootvale** (`inst_f016_village_sootvale_01`, làng thợ gốm); **Cinderpost** (`inst_f016_village_cinderpost_01`, trạm gác tro).
- **Dungeon concept:** **The Ashen Throne** — cung điện ngầm phủ tro, phòng ngai vàng, bẫy cột tro nóng và hành lang tượng hóa.
- **Dungeon instance:** `mapId: f016_ashen_court_dungeon`; `instanceKey: inst_f016_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f016_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **King Cinder, the Ashen Monarch** — quốc vương tro với vương miện than hồng.
- **Boss design:** Cao 4 m, giáp đen phủ tro, vương miện đỏ than; Phase 1 chém kiếm than và ném tro nóng; Phase 2 hóa đá tạm thời, chỉ nhận sát thương khi lộ lõi than; Phase 3 triệu hồi 2 Ash Golem.
- **Main quest theme:** Phá bỏ lời nguyền tro của triều đình Ashen, giải cứu người dân bị hóa đá, tìm con dấu hoàng gia.
- **Exploration mechanics:** Dùng bình nước làm nguội cột tro; đập tượng tro để mở đường; đi trên cầu than nóng theo nhịp; thắp lò than để soi đường.
- **Level progression range:** Lv 76–80.
- **Instance connections:** `inst_f016_city_01` ↔ `inst_f016_outskirts_01` ↔ `inst_f016_dungeon_{runId}` → `inst_f016_boss_{runId}`; `inst_f016_village_sootvale_01`, `inst_f016_village_cinderpost_01`, `inst_f016_secret_royal_ash_vault_01`.
- **Secret content:** **Royal Ash Vault** (`inst_f016_secret_royal_ash_vault_01`) dưới Ashen Palace — nơi cất giữ vương miện thật của Noctis.
- **Visual uniqueness rules:** Tro xám phải phủ mái nhà/đường phố; tông xám-đen-đỏ than; cấm cây xanh và nước trong.

### 017 — Bloodmoon Bastion

- **Floor ID / Floor Name / Region ID:** `floor_17` · **Bloodmoon Bastion** · `region_02_noctis`
- **World identity:** Pháo đài đỏ dưới trăng máu với tường thành đá đỏ, tháp canh đen và những chiến hào đầy gai sắt.
- **Lore summary:** Bloodmoon Bastion là pháo đài quân sự của Noctis, nơi quân đoàn Blood Oath được huấn luyện dưới ánh trăng máu. Một cuộc binh biến đã biến toàn bộ quân đoàn thành những hiệp sĩ bất tử khát máu.
- **Central city:** **Bloodmoon Bastion** — pháo đài-thành phố quân sự với vòng thành đỏ, doanh trại và tháp trăng máu.
- **City architecture:** Đá đỏ sẫm, tường thành cao 30 m có gai sắt, tháp canh đen, cổng sắt đỏ, doanh trại mái nhọn, cầu treo sắt, đèn lồng đỏ.
- **City districts:** Central Plaza (Blood Square), Residential District (Barracks Row), Commercial District (Armory Market), Industrial District (Red Forge), Administrative District (Bastion Keep), Gate of Oaths.
- **Main landmark:** **The Bloodmoon Tower** — tháp canh cao 150 m với đĩa trăng máu khổng lồ phía sau, nhuộm đỏ cả pháo đài.
- **Terrain:** Cao nguyên đá đỏ, hẻm núi khô, chiến hào, rừng gai đỏ.
- **Climate:** Lạnh khô, gió đỏ, đêm trăng máu kéo dài.
- **Lighting:** Ánh trăng đỏ thẫm, đèn lồng đỏ, bóng tối sâu trên tường thành.
- **Color palette:** Đỏ máu `#9B1B30`, đen thép `#1A181C`, xám đá `#5A4A4A`, bạc gai `#8C8C94`, cam đỏ `#D9532F`.
- **Civilization:** Quân đoàn Blood Oath — hiệp sĩ, chiến binh và tư tế chiến tranh; kỷ luật sắt, đứng đầu bởi Blood Marshal.
- **Culture:** Lễ Blood Moon Oath, thi đấu kiếm, thề trước trăng máu, kể chuyện chiến trường.
- **Wildlife:** Blood Wolf, Crimson Knight (undead), War Hawk, Iron Bat, Thorn Hound.
- **Wilderness areas:** **Red Trench** (chiến hào đỏ); **Bloodfang Ridge** (sống núi gai); **Scarred Field** (bãi chiến trường cũ).
- **Optional villages:** **Redcamp** (`inst_f017_village_redcamp_01`, trại quân nhu); **Oathwatch** (`inst_f017_village_oathwatch_01`, trạm gác biên).
- **Dungeon concept:** **The Crimson Keep** — pháo đài ngầm với hành lang doanh trại, sân tập, phòng ngục và phòng ngai của Blood Marshal.
- **Dungeon instance:** `mapId: f017_bloodmoon_bastion_dungeon`; `instanceKey: inst_f017_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f017_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Marshal Sanguis, the Bloodmoon Knight** — hiệp sĩ bất tử giáp đỏ cầm đại kiếm trăng máu.
- **Boss design:** Cao 4,2 m, giáp đỏ đen, mắt đỏ rực; Phase 1 chém kiếm và lao húc; Phase 2 gọi 2 Crimson Knight; Phase 3 hấp thụ trăng máu hồi máu và tăng tốc.
- **Main quest theme:** Dẹp binh biến Blood Oath, giải thoát linh hồn hiệp sĩ, tìm bằng chứng về âm mưu của triều đình Noctis.
- **Exploration mechanics:** Kéo cổng sắt bằng xích; đốt cầu gai; tránh bẫy mũi giáo từ tường; dùng khiên phản đòn trước cổng gác.
- **Level progression range:** Lv 81–85.
- **Instance connections:** `inst_f017_city_01` ↔ `inst_f017_outskirts_01` ↔ `inst_f017_dungeon_{runId}` → `inst_f017_boss_{runId}`; `inst_f017_village_redcamp_01`, `inst_f017_village_oathwatch_01`, `inst_f017_secret_blood_armory_01`.
- **Secret content:** **Blood Armory** (`inst_f017_secret_blood_armory_01`) dưới Crimson Keep — vũ khí cổ của quân đoàn và bản đồ tới Hollow Cathedral.
- **Visual uniqueness rules:** Mọi cảnh phải có ánh trăng đỏ và công trình quân sự đá đỏ-đen; cấm cây xanh tươi và kiến trúc dân sự mềm mại.

### 018 — Hollow Cathedral

- **Floor ID / Floor Name / Region ID:** `floor_18` · **Hollow Cathedral** · `region_02_noctis`
- **World identity:** Thành phố thánh đường bị bỏ hoang với mái vòm vỡ, chuông im lặng và những tu sĩ rỗng ruột lang thang trong sương.
- **Lore summary:** Hollow Cathedral từng là trung tâm đức tin của Noctis trước khi Eclipse Covenant bị phản bội. Các tu sĩ đã cố gắng phong ấn một thực thể bóng tối trong thánh đường chính, nhưng phong ấn vỡ và mọi linh hồn nơi đây bị rút cạn.
- **Central city:** **Hollow Cathedral** — thành phố thánh đường trắng xám bị bỏ hoang, các mái vòm vỡ nối nhau bằng hành lang đá.
- **City architecture:** Đá xám trắng nứt nẻ, mái vòm vỡ, cửa kính màu vỡ, tháp chuông nghiêng, ghế đá phủ bụi, nến cháy dở, dây leo khô.
- **City districts:** Central Plaza (Silent Square), Residential District (Novice Row), Commercial District (Relic Market), Industrial District (Bell Foundry), Administrative District (Chapter House), Sanctuary.
- **Main landmark:** **The Hollow Bell** — quả chuông đồng khổng lồ nứt đôi treo trong tháp chuông chính, không bao giờ kêu.
- **Terrain:** Đồi đá xám, nghĩa địa tu sĩ, hồ cạn, vườn khô, vực sương.
- **Climate:** Lạnh khô, gió xuyên qua mái vòm vỡ tạo tiếng rít, sương xám.
- **Lighting:** Xám trắng lạnh, ánh sáng xuyên qua cửa kính vỡ tạo đốm màu nhạt, nến vàng nhỏ.
- **Color palette:** Xám trắng `#B8B8B0`, xám đá `#6E6E68`, nâu gỗ `#4A3B2A`, đỏ kính mờ `#7A2E2E`, xanh kính mờ `#2E4A7A`.
- **Civilization:** Tàn dư giáo đoàn Noctis — các tu sĩ rỗng và người hành hương mất niềm tin.
- **Culture:** Lễ Silent Bell (không rung chuông), cầu nguyện im lặng, khắc tên vào ghế đá, truyền thuyết về "tiếng chuông thứ mười".
- **Wildlife:** Hollow Monk (undead), Bell Wraith, Ash Dove, Crypt Spider, Choir Bat.
- **Wilderness areas:** **Silent Graveyard** (nghĩa địa tu sĩ); **Broken Cloister** (hành lang tu viện đổ); **Ashen Garden** (vườn khô).
- **Optional villages:** **Chapel Rest** (`inst_f018_village_chapel_rest_01`, nhà trọ hành hương); **Bell's Fall** (`inst_f018_village_bells_fall_01`, làng dưới tháp chuông).
- **Dungeon concept:** **The Silent Nave** — lòng thánh đường chính với hàng cột đổ, ghế dài, phòng thánh tích và phong ấn bóng tối dưới bàn thờ.
- **Dungeon instance:** `mapId: f018_hollow_cathedral_dungeon`; `instanceKey: inst_f018_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f018_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **The Hollow Abbot** — trưởng tu viện rỗng ruột với vòng tròn bóng tối quanh đầu.
- **Boss design:** Cao 3,8 m, áo tu sĩ xám rách, thân rỗng phát sáng tím; Phase 1 triệu hồi Hollow Monk; Phase 2 rung chuông câm gây choáng theo sóng; Phase 3 mở vòng bóng tối hút máu.
- **Main quest theme:** Tìm lại tiếng chuông thật của Hollow Cathedral, phong ấn lại thực thể bóng tối, tìm mảnh vỡ Eclipse Covenant.
- **Exploration mechanics:** Đẩy ghế đá để mở lối; đánh thức nến để soi đường; leo tháp chuông bằng dây xích; giải đố kính màu chiếu sáng bàn thờ.
- **Level progression range:** Lv 86–90.
- **Instance connections:** `inst_f018_city_01` ↔ `inst_f018_outskirts_01` ↔ `inst_f018_dungeon_{runId}` → `inst_f018_boss_{runId}`; `inst_f018_village_chapel_rest_01`, `inst_f018_village_bells_fall_01`, `inst_f018_secret_undercroft_01`.
- **Secret content:** **The Undercroft** (`inst_f018_secret_undercroft_01`) dưới bàn thờ — nơi lưu giữ mảnh vỡ của Eclipse Covenant và danh sách tầng Noctis.
- **Visual uniqueness rules:** Công trình đá xám vỡ, kính màu vỡ và chuông là điểm nhấn; ánh sáng lạnh xuyên qua mái vòm; cấm mái ngói đỏ và cây xanh tươi.

### 019 — Obsidian Reach

- **Floor ID / Floor Name / Region ID:** `floor_19` · **Obsidian Reach** · `region_02_noctis`
- **World identity:** Thành phố núi lửa đen với những dòng obsidian nóng chảy, tháp đá đen và bầu trời đỏ đen không ngừng phun tro.
- **Lore summary:** Obsidian Reach là vùng đất khai thác obsidian cổ của Noctis, nơi lò nung dưới lòng đất vẫn chạy bằng năng lượng nhật thực. Mạch obsidian đang nứt vỡ và thứ gì đó đang trồi lên từ lõi hành tinh.
- **Central city:** **Obsidian Reach** — thành phố xây trên các thềm đá đen quanh dòng obsidian nóng chảy.
- **City architecture:** Obsidian đen bóng, mái vòm đen, cầu đá đen bắc qua dòng chảy, ống khói lửa đen, tháp quan sát đỏ; cửa sổ phát sáng đỏ.
- **City districts:** Central Plaza (Obsidian Ring), Residential District (Slag Row), Commercial District (Black Ore Market), Industrial District (Magma Foundry), Administrative District (Reach Citadel), Ash Gate.
- **Main landmark:** **The Obsidian Needle** — tháp đá đen cao 170 m nhô lên giữa dòng obsidian nóng chảy, phản chiếu ánh đỏ.
- **Terrain:** Núi lửa đen, dòng obsidian nóng chảy, cao nguyên đá đen, hang dung nham, ống thủy tinh núi lửa.
- **Climate:** Nóng khô, gió tro đen, ban đêm đỏ rực.
- **Lighting:** Đỏ-cam từ dòng obsidian, đen bóng phản chiếu, khói đen dày.
- **Color palette:** Đen obsidian `#0F0E12`, đỏ cam `#D9481E`, tím cháy `#4A2038`, xám tro `#5A5552`, vàng lửa `#F2A33A`.
- **Civilization:** Thợ mỏ obsidian và pháp sư lửa đen; xã hội công nghiệp nặng, đứng đầu bởi Reach Warden.
- **Culture:** Lễ Obsidian Flow, thi rèn kính núi lửa, kể chuyện lõi đất, thề trên mảnh obsidian.
- **Wildlife:** Obsidian Golem, Magma Serpent, Ash Drake, Cinder Scorpion, Black Slime.
- **Wilderness areas:** **Slag Canyon** (hẻm xỉ); **Magma Vein** (mạch dung nham đen); **Glassrock Field** (bãi đá thủy tinh núi lửa).
- **Optional villages:** **Blackforge** (`inst_f019_village_blackforge_01`, làng rèn đen); **Ashreach** (`inst_f019_village_ashreach_01`, trạm gác tro).
- **Dungeon concept:** **The Obsidian Core** — hang dung nham với cầu obsidian mỏng, sông lava đen và phòng lõi năng lượng nhật thực.
- **Dungeon instance:** `mapId: f019_obsidian_reach_dungeon`; `instanceKey: inst_f019_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f019_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Vulcanus, the Obsidian Warden** — quái vật giáp obsidian với lõi nhật thực đỏ.
- **Boss design:** Cao 5 m, thân đá đen nứt phát sáng đỏ; Phase 1 ném đá obsidian và đập đất; Phase 2 lộ lõi nhật thực, bắn tia đỏ xoay; Phase 3 nứt vỡ thành 3 mảnh di động.
- **Main quest theme:** Ổn định mạch obsidian, ngăn lõi nhật thực phát nổ, tìm đường tới Eclipse Throne.
- **Exploration mechanics:** Đi cầu obsidian mỏng; xả nước làm nguội dòng chảy; dùng kính obsidian lọc ánh sáng đỏ; trèo tháp Needle bằng móc sắt.
- **Level progression range:** Lv 91–95.
- **Instance connections:** `inst_f019_city_01` ↔ `inst_f019_outskirts_01` ↔ `inst_f019_dungeon_{runId}` → `inst_f019_boss_{runId}`; `inst_f019_village_blackforge_01`, `inst_f019_village_ashreach_01`, `inst_f019_secret_eclipse_heart_01`.
- **Secret content:** **Eclipse Heart** (`inst_f019_secret_eclipse_heart_01`) dưới Obsidian Needle — tinh thể nhật thực nguyên thủy.
- **Visual uniqueness rules:** Đá đen bóng + dòng obsidian đỏ cam là trọng tâm; bầu trời đỏ đen đầy tro; cấm nước trong xanh hay cây xanh.

### 020 — Eclipse Throne

- **Floor ID / Floor Name / Region ID:** `floor_20` · **Eclipse Throne** · `region_02_noctis`
- **World identity:** Kinh đô cuối cùng của Noctis trên đỉnh núi đen, nơi ngai vàng nhật thực lơ lửng giữa vòng tròn đá và mở cổng sang Sakura Dominion.
- **Lore summary:** Eclipse Throne là đỉnh cao quyền lực của Noctis — nơi Blood Regent cuối cùng ngồi trên ngai nhật thực, cố gắng kéo mặt trời trở lại. Khi người chơi đánh bại Eclipse Regent, bí mật về Eclipse Covenant được hé lộ: Noctis từng là đồng minh của Aethelgard trong việc xây World Anchor, nhưng đã bị lừa phản bội.
- **Central city:** **Eclipse Throne** — thủ đô đế quốc trên đỉnh núi đen, có cung điện ngai nhật thực, đại giáo đường và vòng tròn 12 tháp đen.
- **City architecture:** Đá đen bóng ốp bạc, mái vòm nhọn, 12 tháp đen bao quanh ngai vàng, cầu đá đen nối các tháp, cửa kính đỏ-vàng, tượng thần nhật thực.
- **City districts:** Central Plaza (Eclipse Ring), Royal District (Eclipse Palace), Residential District (Throne Row), Commercial District (Crimson Market), Industrial District (Eclipse Forge), Administrative District (Covenant Sanctum), Cathedral District (Grand Eclipse Cathedral), Ascent Gate.
- **Main landmark:** **The Eclipse Throne** — ngai vàng đen khổng lồ lơ lửng trên đỉnh cung điện, phía sau là vòng nhật thực đỏ-vàng đường kính 100 m.
- **Terrain:** Đỉnh núi lửa đen, cao nguyên đá obsidian, vực mây đỏ, hồ lava đen, rừng gai đen.
- **Climate:** Lạnh trên cao, gió đỏ khô, nhật thực vĩnh cửu che mặt trời.
- **Lighting:** Nhật thực đỏ-vàng bao trùm, tia vàng đỏ rìa nhật thực, đèn lồng đỏ-đen; bóng tối sâu kịch tính.
- **Color palette:** Đỏ nhật thực `#B22222`, đen obsidian `#121014`, vàng rìa `#E0A526`, tím đen `#2B1B3A`, bạc xỉn `#7D7A85`.
- **Civilization:** Triều đình Noctis, hiệp sĩ Eclipse và giáo sĩ nhật thực; nơi hội tụ đại diện mọi vùng Region 2.
- **Culture:** Lễ Great Eclipse, hợp xướng đại giáo đường, nghi thức kế vị trên ngai, thề máu cuối cùng.
- **Wildlife:** Eclipse Dragon Whelp, Night Lion, Crimson Phoenix, Shadow Stag, Throne Gargoyle.
- **Wilderness areas:** **Eclipse Cliffs** (vách đá nhật thực); **Crimson Cloud Sea** (biển mây đỏ); **Obsidian Peak** (đỉnh obsidian).
- **Optional villages:** **Reddawn** (`inst_f020_village_reddawn_01`, làng hành hương); **Nightgate** (`inst_f020_village_nightgate_01`, trạm gác cổng lên).
- **Dungeon concept:** **The Eclipse Sanctum** — cung điện ngầm dưới ngai vàng, gồm phòng gương nhật thực, hành lang 12 tháp, bẫy tia đỏ và đấu trường ngai.
- **Dungeon instance:** `mapId: f020_eclipse_throne_dungeon`; `instanceKey: inst_f020_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f020_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f020_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Eclipse Regent, the Fallen Sovereign** — quốc vương bóng tối mang vương miện nhật thực, cầm đại kiếm đen-đỏ.
- **Boss design:** Cao 5 m, giáp đen viền đỏ-vàng, áo choàng bóng tối; Phase 1 chém kiếm và bắn tia nhật thực; Phase 2 tách thành 3 bản thể ánh sáng/bóng tối; Phase 3 mở vòng nhật thực thu nhỏ trên sàn, gây sát thương theo vành khuyên.
- **Main quest theme:** Lật đổ Eclipse Regent, giải phóng Noctis khỏi lời nguyền nhật thực, hàn gắn quan hệ với Aethelgard và mở cổng lên Sakura Dominion.
- **Exploration mechanics:** Xoay 12 tháp để hội tụ tia nhật thực; đi trên cầu đá đen qua mây đỏ; kích hoạt gương nhật thực mở cổng; thắp đèn rìa nhật thực để mở đường.
- **Level progression range:** Lv 96–100.
- **Instance connections:** `inst_f020_city_01` ↔ `inst_f020_outskirts_01` ↔ `inst_f020_dungeon_{runId}` → `inst_f020_boss_{runId}` → `inst_f020_raid_{runId}`; `inst_f020_village_reddawn_01`, `inst_f020_village_nightgate_01`, `inst_f020_secret_covenant_origin_01`; **Crimson Ascent** → `inst_f021_city_01` (Floor 021 — Hanamori).
- **Secret content:** **Covenant Origin Vault** (`inst_f020_secret_covenant_origin_01`) dưới Eclipse Sanctum — nơi lưu giữ bản gốc Eclipse Covenant và lời cảnh báo về The Unmaking.
- **Visual uniqueness rules:** Nhật thực đỏ-vàng phải hiện diện trong mọi cảnh; kiến trúc đen ốp bạc + vòng tròn 12 tháp; cấm ánh nắng trưa và cây xanh tươi.

---

## REGION 03 — SAKURA DOMINION (Floors 021–030)

### 021 — Hanamori

- **Floor ID / Floor Name / Region ID:** `floor_21` · **Hanamori** · `region_03_sakura`
- **World identity:** Thủ đô hoa anh đào của Sakura Dominion — thành phố lầu gỗ đỏ, cổng torii và những con đường phủ cánh hoa hồng vĩnh viễn.
- **Lore summary:** Hanamori mọc quanh Sacred Sakura — cây anh đào nguyên thủy do Nữ Thần Mùa Xuân trồng để giữ nhịp bốn mùa. Sau khi Shogun rút Sunblade khỏi thân cây, cánh hoa không còn tàn mà cũng không kết quả, và các linh hồn hoa bắt đầu hóa đá.
- **Central city:** **Hanamori** — thủ đô Sakura quy mô lớn với hệ thống kênh hoa, cầu gỗ đỏ và khu vườn anh đào bao quanh lâu đài Shogun.
- **City architecture:** Gỗ sẫm đỏ, mái ngói cong xanh đen, cổng torii đỏ son, tường trắng phủ cánh hoa, chùa nhiều tầng, cầu vòm gỗ đỏ bắc qua kênh; đèn lồng giấy hồng vàng.
- **City districts:** Central Plaza (Petal Court), Residential District (Hanamachi Row), Commercial District (Sakura Bazaar), Industrial District (Dye & Paper Works), Administrative District (Shogun Palace), Temple District (Hanamori Shrine), South Gate (Torii Gate).
- **Main landmark:** **The Sacred Sakura** — cây anh đào khổng lồ cao 240 m giữa hồ nước, tán hoa phát sáng hồng về đêm.
- **Terrain:** Đồi thấp, sông Sakura, kênh đào, rừng anh đào, đầm hoa.
- **Climate:** Ôn hòa xuân vĩnh viễn, gió nhẹ mang cánh hoa, mưa hoa nhẹ.
- **Lighting:** Nắng hồng ấm, cánh hoa bay lấp lánh, đèn giấy hồng-vàng về đêm.
- **Color palette:** Hồng anh đào `#F4A6C0`, đỏ son `#C8342B`, xanh ngọc `#2E6E5E`, trắng giấy `#F8F4EE`, vàng nhạt `#E8C87A`.
- **Civilization:** Người Sakura và các miko, samurai giữ luật; xã hội phong kiến Nhật fantasy, đứng đầu bởi Shogun và Hội đồng Miko.
- **Culture:** Lễ Hanami Eternal, trà đạo, hát kagura, viết thơ haiku lên thẻ gỗ treo cây.
- **Wildlife:** Sakura Fox, Petal Moth, Crane Spirit, Koi Dragon (nhỏ), Blossom Tanuki.
- **Wilderness areas:** **Sakura Vale** (thung lũng anh đào); **Koi River** (sông koi phát sáng); **Petal Hills** (đồi hoa).
- **Optional villages:** **Hanazono** (`inst_f021_village_hanazono_01`, làng trồng hoa); **Torii Rest** (`inst_f021_village_torii_rest_01`, trạm nghỉ hành hương).
- **Dungeon concept:** **The Fallen Petal Shrine** — đền chìm dưới hồ Sakura, hành lang gỗ đỏ, cửa khóa bằng chuông gió và bẫy cánh hoa sắc.
- **Dungeon instance:** `mapId: f021_hanamori_dungeon`; `instanceKey: inst_f021_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f021_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Sakurahime, the Blossom Shogun** — nữ samurai hoa anh đào với katana cánh hoa.
- **Boss design:** Cao 3,2 m, giáp đỏ-hồng, tóc dài hoa; Phase 1 chém katana tạo vệt hoa; Phase 2 gọi 3 phân thân cánh hoa; Phase 3 mở vòng hoa xoáy gây sát thương liên tục.
- **Main quest theme:** Tìm nguyên nhân Sacred Sakura ngừng kết quả, giải thoát linh hồn hoa hóa đá, thu hồi mảnh Sunblade đầu tiên.
- **Exploration mechanics:** Rung chuông gió để mở cổng; đi thuyền qua kênh hoa; nhảy trên cánh hoa nổi; cầu treo gỗ đỏ nối các đảo.
- **Level progression range:** Lv 101–105.
- **Instance connections:** `inst_f021_city_01` ↔ `inst_f021_outskirts_01` ↔ `inst_f021_forest_01` ↔ `inst_f021_dungeon_{runId}` → `inst_f021_boss_{runId}`; `inst_f021_village_hanazono_01`, `inst_f021_village_torii_rest_01`, `inst_f021_secret_petal_crypt_01`.
- **Secret content:** **Petal Crypt** (`inst_f021_secret_petal_crypt_01`) dưới Sacred Sakura — nơi lưu giữ hạt giống hoa nguyên thủy và bản đồ 10 tầng Sakura.
- **Visual uniqueness rules:** Cánh hoa anh đào phải hiện diện trong mọi cảnh; kiến trúc gỗ đỏ + mái ngói cong + torii; cấm kiến trúc Gothic đá đen hay tuyết trắng.

### 022 — Kisaragi

- **Floor ID / Floor Name / Region ID:** `floor_22` · **Kisaragi** · `region_03_sakura`
- **World identity:** Thành phố đền thờ trên núi với hàng nghìn bậc đá, cổng torii đỏ dẫn lên đỉnh mây và đền thờ tỏa sáng.
- **Lore summary:** Kisaragi là nơi các miko cầu nguyện cho nhịp mùa của Sakura Dominion. Đền chính đang bị một linh hồn núi cũ nổi giận vì con người khai thác đá thiêng, khiến tuyết rơi trái mùa trên đỉnh núi.
- **Central city:** **Kisaragi** — thành phố đền thờ xây theo bậc núi, nối các đền bằng cầu gỗ và thang đá.
- **City architecture:** Gỗ đỏ son, mái ngói xanh rêu, cổng torii đỏ liên tiếp, đền nhiều tầng, tường đá rêu phủ, cầu gỗ cong, đèn lồng giấy trắng.
- **City districts:** Central Plaza (Shrine Steps), Residential District (Pilgrim Row), Commercial District (Omamori Market), Industrial District (Paper & Bell Works), Administrative District (High Shrine), Summit Sanctuary.
- **Main landmark:** **The Thousand Torii Stair** — con đường 1.000 cổng torii đỏ dẫn từ chân núi lên đền đỉnh núi cao 600 m.
- **Terrain:** Núi đá rêu, rừng thông đỏ, suối thiêng, mây núi, đỉnh tuyết trái mùa.
- **Climate:** Mát núi, sương sớm, tuyết bất thường trên đỉnh.
- **Lighting:** Nắng xuyên rừng thông, đèn lồng trắng dọc bậc đá, ánh vàng đền chính.
- **Color palette:** Đỏ torii `#C5302A`, xanh rêu `#3E5E3E`, xám đá `#6E6A64`, trắng sương `#E8EDF0`, vàng đền `#D8B24A`.
- **Civilization:** Miko và tu sĩ đền núi; cộng đồng hành hương sống dọc bậc đá.
- **Culture:** Lễ Kisaragi Purification, tẩy uế qua cổng torii, múa quạt, ghi điều ước lên ema.
- **Wildlife:** Mountain Tengu, Shrine Fox, Red-crowned Crane, Stone Kappa, Bell Spirit.
- **Wilderness areas:** **Torii Pass** (đèo torii); **Cedar Summit** (rừng thông đỉnh núi); **Sacred Spring** (suối thiêng).
- **Optional villages:** **Fumoto** (`inst_f022_village_fumoto_01`, làng chân núi); **Miyako** (`inst_f022_village_miyako_01`, làng miko).
- **Dungeon concept:** **The Shrine of Falling Snow** — đền ngầm trong núi với bậc đá vô tận, bẫy chuông, phòng tắm thanh tẩy và cổng torii khóa.
- **Dungeon instance:** `mapId: f022_kisaragi_dungeon`; `instanceKey: inst_f022_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f022_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Yukimori, the Mountain Shrine Lord** — linh hồn núi già với mặt nạ tengu và quạt gió tuyết.
- **Boss design:** Cao 4 m, áo choàng trắng-xanh, mặt nạ đỏ; Phase 1 quạt gió tuyết; Phase 2 gọi 2 Stone Kappa; Phase 3 tạo vòng băng trên bậc đá.
- **Main quest theme:** Làm dịu linh hồn núi, khôi phục nhịp tuyết đúng mùa, mở đường lên Tsukihana.
- **Exploration mechanics:** Đi qua torii để kích hoạt điểm lưu; leo bậc đá theo nhịp; rung chuông đền để xua sương; tắm suối thiêng hồi HP.
- **Level progression range:** Lv 106–110.
- **Instance connections:** `inst_f022_city_01` ↔ `inst_f022_outskirts_01` ↔ `inst_f022_forest_01` ↔ `inst_f022_dungeon_{runId}` → `inst_f022_boss_{runId}`; `inst_f022_village_fumoto_01`, `inst_f022_village_miyako_01`, `inst_f022_secret_tengu_vault_01`.
- **Secret content:** **Tengu Vault** (`inst_f022_secret_tengu_vault_01`) sau đền đỉnh núi — nơi cất giữ quạt thiêng và lời nhắn về Sunblade.
- **Visual uniqueness rules:** Cổng torii đỏ và bậc đá phải là motif chính; núi rêu + sương + tuyết đỉnh; cấm đồng bằng hoa anh đào rộng kiểu Hanamori.

### 023 — Tsukihana

- **Floor ID / Floor Name / Region ID:** `floor_23` · **Tsukihana** · `region_03_sakura`
- **World identity:** Thành phố hoa dưới trăng với những khu vườn bạc, hồ phản chiếu trăng và đền thờ ánh trăng.
- **Lore summary:** Tsukihana là thành phố của các miko mặt trăng, nơi hoa chỉ nở khi có trăng. Khi mặt trăng bị che bởi một vầng nhật thực tím kéo dài, hoa bắt đầu héo và linh hồn trăng trở nên hung dữ.
- **Central city:** **Tsukihana** — thành phố vườn đêm với các đền thờ mái cong bạc và cầu gỗ nối các đảo hoa.
- **City architecture:** Gỗ mun đen, mái ngói bạc, cổng torii bạc, đèn lồng giấy trắng-xanh, cầu cong bắc qua hồ, vườn hoa bạc; tường trắng ánh trăng.
- **City districts:** Central Plaza (Moonflower Court), Residential District (Tsukimi Row), Commercial District (Silver Petal Market), Industrial District (Moonpaper Works), Administrative District (Lunar Shrine), Garden District (Silver Gardens).
- **Main landmark:** **The Moonflower Mirror Lake** — hồ phản chiếu trăng tròn khổng lồ, giữa hồ là đảo hoa bạc nở rộ.
- **Terrain:** Hồ trăng, đồi hoa bạc, rừng tre bạc, đảo hoa, vách đá thấp.
- **Climate:** Mát mẻ, đêm trong, sương bạc nhẹ, gió hoa.
- **Lighting:** Ánh trăng bạc-xanh, hoa phát quang trắng, đèn lồng giấy xanh nhạt.
- **Color palette:** Bạc trăng `#D8E2EC`, xanh đêm `#1E2A44`, hồng bạc `#E8C4D8`, tím nhạt `#9C8AC4`, vàng nhạt `#E6D8A8`.
- **Civilization:** Miko mặt trăng và nghệ nhân hoa bạc; Hội đồng Tsukimi điều hành lễ trăng.
- **Culture:** Lễ Tsukimi, ngắm trăng trên hồ, hát thơ trăng, làm bánh trăng, thả đèn hoa.
- **Wildlife:** Moon Rabbit, Silver Koi, Night Crane, Lunar Moth, Tsukihana Fox.
- **Wilderness areas:** **Silver Garden** (vườn hoa bạc); **Moonlit River** (sông trăng); **Petal Island** (đảo hoa).
- **Optional villages:** **Tsukimi** (`inst_f023_village_tsukimi_01`, làng ngắm trăng); **Hanaori** (`inst_f023_village_hanaori_01`, làng dệt hoa).
- **Dungeon concept:** **The Moonlit Shrine** — đền ngầm dưới hồ trăng, phòng gương nước, cầu hoa nổi, bẫy ánh trăng và cửa khóa bằng pha trăng.
- **Dungeon instance:** `mapId: f023_tsukihana_dungeon`; `instanceKey: inst_f023_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f023_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Tsukuyomi, the Moonflower Kitsune** — cáo chín đuôi ánh trăng với hoa bạc trên lông.
- **Boss design:** Cao 3,5 m, chín đuôi phát sáng bạc; Phase 1 phóng cầu trăng và phân thân; Phase 2 tạo 3 vòng trăng thu nhỏ; Phase 3 hóa thành cáo khổng lồ lao qua hồ.
- **Main quest theme:** Khôi phục ánh trăng cho Tsukihana, giải thoát linh hồn hoa héo, tìm mảnh gương trăng dẫn tới Momiji.
- **Exploration mechanics:** Đi thuyền gỗ trên hồ trăng; kích hoạt đèn lồng trăng để mở cầu; soi gương nước tìm đường; nhảy trên lá hoa nổi.
- **Level progression range:** Lv 111–115.
- **Instance connections:** `inst_f023_city_01` ↔ `inst_f023_outskirts_01` ↔ `inst_f023_forest_01` ↔ `inst_f023_dungeon_{runId}` → `inst_f023_boss_{runId}`; `inst_f023_village_tsukimi_01`, `inst_f023_village_hanaori_01`, `inst_f023_secret_moon_palace_01`.
- **Secret content:** **Moon Palace** (`inst_f023_secret_moon_palace_01`) dưới hồ — nơi lưu giữ gương trăng nguyên thủy và bản đồ Sakura.
- **Visual uniqueness rules:** Tông bạc-xanh đêm, mặt hồ phản chiếu trăng phải xuất hiện; kiến trúc gỗ mun + mái bạc; cấm nắng gắt và hoa hồng rực như Hanamori.

### 024 — Momiji

- **Floor ID / Floor Name / Region ID:** `floor_24` · **Momiji** · `region_03_sakura`
- **World identity:** Thành phố rừng mùa thu với lá phong đỏ rực, suối nước nóng và những ngôi nhà gỗ trên sườn đồi.
- **Lore summary:** Momiji là vùng đất của các thợ rừng và tu sĩ mùa thu, nơi lá phong không bao giờ rụng hết. Một linh hồn mùa thu đang nổi giận vì lửa trại của con người đã thiêu cháy rừng thiêng, khiến lá phong hóa thành quái vật.
- **Central city:** **Momiji** — thành phố gỗ đỏ trên sườn đồi phong, có suối nước nóng và cầu treo gỗ.
- **City architecture:** Gỗ phong đỏ, mái ngói nâu-đỏ, cổng torii cam, nhà sàn trên đồi, cầu treo gỗ, lò sưởi đá, đèn lồng giấy cam đỏ.
- **City districts:** Central Plaza (Maple Court), Residential District (Hillside Homes), Commercial District (Autumn Market), Industrial District (Lacquer & Paper Works), Administrative District (Momiji Hall), Hot Spring District (Yumoto).
- **Main landmark:** **The Great Maple Tree** — cây phong khổng lồ cao 180 m với tán lá đỏ-vàng không rụng, nhìn thấy khắp thung lũng.
- **Terrain:** Đồi phong, suối nước nóng, thác nhỏ, rừng lá đỏ, hẻm núi.
- **Climate:** Mát khô mùa thu, gió lá, sương sớm.
- **Lighting:** Nắng vàng cam xuyên tán lá đỏ, đèn lồng cam, suối nước nóng bốc hơi.
- **Color palette:** Đỏ phong `#C8402A`, cam vàng `#E8902E`, nâu gỗ `#5A3A24`, xanh rêu `#4A5E3A`, trắng sương `#EDE6DA`.
- **Civilization:** Thợ rừng, thợ sơn mài và tu sĩ mùa thu; cộng đồng làng nghề ven suối nước nóng.
- **Culture:** Lễ Momiji Feast, tắm suối nước nóng, làm bánh lá phong, hát mùa thu.
- **Wildlife:** Maple Deer, Red Squirrel, Autumn Kitsune, Onsen Monkey, Leaf Moth.
- **Wilderness areas:** **Maple Forest** (rừng phong); **Hot Spring Valley** (thung lũng suối nóng); **Red Cliff** (vách đá đỏ).
- **Optional villages:** **Yumoto** (`inst_f024_village_yumoto_01`, làng suối nóng); **Kurenai** (`inst_f024_village_kurenai_01`, làng sơn mài).
- **Dungeon concept:** **The Crimson Grove** — rừng phong ngầm với cây đỏ khổng lồ, bẫy lá sắc, hơi nước nóng và cửa khóa bằng lửa lá.
- **Dungeon instance:** `mapId: f024_momiji_dungeon`; `instanceKey: inst_f024_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f024_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Momijimaru, the Autumn Ronin** — samurai lá phong với kiếm lửa đỏ.
- **Boss design:** Cao 3,4 m, giáp đỏ-cam lá phong; Phase 1 kiếm lửa lá; Phase 2 tạo cơn lốc lá đỏ; Phase 3 triệu hồi 2 Maple Deer hộ vệ.
- **Main quest theme:** Dập tắt linh hồn lửa giận dữ, cứu rừng phong thiêng, tìm ngọn lửa mùa thu nguyên thủy.
- **Exploration mechanics:** Tắm suối nước nóng hồi HP; đốt lá phong để mở đường; đi cầu treo qua thung lũng; nhảy qua suối đá.
- **Level progression range:** Lv 116–120.
- **Instance connections:** `inst_f024_city_01` ↔ `inst_f024_outskirts_01` ↔ `inst_f024_forest_01` ↔ `inst_f024_dungeon_{runId}` → `inst_f024_boss_{runId}`; `inst_f024_village_yumoto_01`, `inst_f024_village_kurenai_01`, `inst_f024_secret_autumn_heart_01`.
- **Secret content:** **Autumn Heart** (`inst_f024_secret_autumn_heart_01`) trong thân Great Maple Tree — nơi lưu giữ hạt giống mùa thu.
- **Visual uniqueness rules:** Lá phong đỏ-cam phủ khắp nơi, suối nước nóng bốc hơi là điểm nhấn; cấm hoa anh đào hồng và tuyết trắng.

### 025 — Mizukage

- **Floor ID / Floor Name / Region ID:** `floor_25` · **Mizukage** · `region_03_sakura`
- **World identity:** Thành phố thác nước và sông với những ngôi nhà gỗ trên mặt nước, cầu vồng bắc qua thác và đền thờ thủy thần.
- **Lore summary:** Mizukage nằm giữa hệ thống thác nước lớn nhất Sakura Dominion, nơi nước từ núi thiêng chảy qua 12 tầng thác. Nước đang cạn dần vì một con thủy long cổ bị đánh thức và khóa dòng chảy trong lòng núi.
- **Central city:** **Mizukage** — thành phố nước nối các tầng thác bằng cầu gỗ, bến thuyền và nhà sàn.
- **City architecture:** Gỗ trôi nổi, mái ngói xanh nước, cầu gỗ cong, bến thuyền gỗ, đền thờ thủy thần trên đảo đá, đèn lồng giấy xanh; nhà sàn chống lũ.
- **City districts:** Central Plaza (Waterfall Court), Residential District (River Row), Commercial District (River Market), Industrial District (Watermill Works), Administrative District (Mizukage Hall), Water Gate.
- **Main landmark:** **The Twelve-Tier Waterfall** — thác nước 12 tầng cao 260 m, mỗi tầng có đền thờ nhỏ và cầu vồng.
- **Terrain:** Thác nước nhiều tầng, sông rộng, hồ, đảo đá, rừng tre ven sông.
- **Climate:** Ẩm mát, sương nước, mưa rào ngắn.
- **Lighting:** Nắng xuyên màn nước tạo cầu vồng, đèn lồng xanh, sương trắng.
- **Color palette:** Xanh nước `#3E8FA8`, trắng sương `#EAF4F4`, xanh rêu `#3E6E5A`, nâu gỗ `#5A3A24`, vàng cầu vồng `#E8C86A`.
- **Civilization:** Ngư dân, thợ làm bánh nước và tu sĩ thủy thần; Hội đồng Mizu quản lý đập và lễ nước.
- **Culture:** Lễ Mizukage Waterfall, lễ rửa tội dưới thác, thi thuyền, hát nước.
- **Wildlife:** Water Koi Dragon, River Crane, Mizu Kappa, Waterfall Serpent, Blue Fox.
- **Wilderness areas:** **Twelve Falls** (thác 12 tầng); **Silver River** (sông bạc); **Mist Islet** (đảo sương).
- **Optional villages:** **Takimoto** (`inst_f025_village_takimoto_01`, làng chân thác); **Kawagane** (`inst_f025_village_kawagane_01`, làng thuyền).
- **Dungeon concept:** **The Drowned Shrine** — đền ngầm sau thác nước, hành lang ngập nước, cầu đá ướt, bẫy dòng chảy và phòng thủy thần.
- **Dungeon instance:** `mapId: f025_mizukage_dungeon`; `instanceKey: inst_f025_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f025_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Mizuchi, the Waterfall Dragon** — thủy long xanh trắng canh giữ dòng nước.
- **Boss design:** Dài 14 m, thân rắn nước phát sáng; Phase 1 phun tia nước; Phase 2 tạo xoáy nước trên sàn; Phase 3 trồi lên từ 3 thác nước xung quanh.
- **Main quest theme:** Giải phóng dòng nước khỏi thủy long, cứu các làng ven sông khỏi hạn hán, tìm ngọc nước dẫn tới Yukitsuru.
- **Exploration mechanics:** Đi thuyền qua sông; nhảy qua đá nổi; đóng/mở van nước để hạ mực nước; dùng cầu vồng để định hướng.
- **Level progression range:** Lv 121–125.
- **Instance connections:** `inst_f025_city_01` ↔ `inst_f025_outskirts_01` ↔ `inst_f025_forest_01` ↔ `inst_f025_dungeon_{runId}` → `inst_f025_boss_{runId}`; `inst_f025_village_takimoto_01`, `inst_f025_village_kawagane_01`, `inst_f025_secret_waterfall_cave_01`.
- **Secret content:** **Waterfall Cave** (`inst_f025_secret_waterfall_cave_01`) sau tầng thác thứ 12 — nơi lưu giữ ngọc nước nguyên thủy.
- **Visual uniqueness rules:** Thác nước nhiều tầng và cầu vồng phải hiện diện; kiến trúc gỗ trên nước; cấm đá đen gothic hay cánh hoa khô.

### 026 — Yukitsuru

- **Floor ID / Floor Name / Region ID:** `floor_26` · **Yukitsuru** · `region_03_sakura`
- **World identity:** Pháo đài phía đông tuyết phủ với mái chùa trắng, tường thành gỗ đỏ phủ tuyết và những cánh hạc giấy bay trong gió.
- **Lore summary:** Yukitsuru canh giữ cửa đông của Sakura Dominion, nơi tuyết núi gặp hoa anh đào. Pháo đài bị một băng linh cổ phong tỏa sau khi một tu sĩ phá vỡ lời thề mùa đông, khiến hạc giấy hóa thành quái vật băng.
- **Central city:** **Yukitsuru** — pháo đài-thành phố tuyết với chùa trắng và cầu gỗ phủ tuyết.
- **City architecture:** Gỗ đỏ sẫm, mái ngói trắng tuyết, tường thành gỗ đá, tháp canh mái cong, cầu gỗ phủ tuyết, đèn lồng giấy đỏ; cổng torii phủ tuyết.
- **City districts:** Central Plaza (Snow Crane Court), Residential District (Yuki Row), Commercial District (Winter Market), Industrial District (Paper Crane Works), Administrative District (Yukitsuru Keep), North Gate.
- **Main landmark:** **The Snow Crane Pagoda** — ngôi chùa 7 tầng mái trắng phủ tuyết, đỉnh có tượng hạc giấy khổng lồ bằng băng.
- **Terrain:** Đồi tuyết, rừng tre phủ tuyết, hồ đóng băng, vách đá đông.
- **Climate:** Lạnh, tuyết rơi nhẹ, gió đông khô.
- **Lighting:** Xanh trắng lạnh, nắng vàng nhạt trên tuyết, đèn lồng đỏ ấm.
- **Color palette:** Trắng tuyết `#F2F6FA`, đỏ gỗ `#A8342A`, xanh băng `#8CC8DC`, xám đá `#5A6470`, vàng đèn `#E8C070`.
- **Civilization:** Samurai vùng tuyết và các miko mùa đông; kỷ luật quân sự kết hợp tinh thần thiền.
- **Culture:** Lễ Yukitsuru Crane, gấp hạc giấy cầu bình an, tắm tuyết, hát đông.
- **Wildlife:** Snow Crane, Yuki Fox, Ice Tanuki, Frost Sparrow, Snow Monkey.
- **Wilderness areas:** **Snow Valley** (thung lũng tuyết); **Frozen Bamboo Grove** (rừng tre băng); **Crane Lake** (hồ hạc).
- **Optional villages:** **Shirayuki** (`inst_f026_village_shirayuki_01`, làng tuyết); **Kureha** (`inst_f026_village_kureha_01`, làng gấp hạc).
- **Dungeon concept:** **The Frozen Pagoda** — chùa băng ngầm 7 tầng, cầu treo đóng băng, bẫy hạc giấy sắc và phòng thiền băng.
- **Dungeon instance:** `mapId: f026_yukitsuru_dungeon`; `instanceKey: inst_f026_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f026_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Yukitsuru, the Ice Crane Empress** — nữ samurai băng với đôi cánh hạc giấy khổng lồ.
- **Boss design:** Cao 3,6 m, giáp trắng-xanh, cánh hạc giấy sắc; Phase 1 phi đao hạc giấy; Phase 2 tạo bão tuyết và 3 bản thể; Phase 3 đóng băng sàn thành các ô băng trơn.
- **Main quest theme:** Hóa giải băng linh, giải thoát linh hồn hạc giấy, mở con đường qua Raikyo.
- **Exploration mechanics:** Trượt trên hồ băng; gấp hạc giấy đặt lên bệ để mở cửa; đốt lửa sưởi tan băng; đi cầu gỗ phủ tuyết.
- **Level progression range:** Lv 126–130.
- **Instance connections:** `inst_f026_city_01` ↔ `inst_f026_outskirts_01` ↔ `inst_f026_forest_01` ↔ `inst_f026_dungeon_{runId}` → `inst_f026_boss_{runId}`; `inst_f026_village_shirayuki_01`, `inst_f026_village_kureha_01`, `inst_f026_secret_crane_shrine_01`.
- **Secret content:** **Crane Shrine** (`inst_f026_secret_crane_shrine_01`) dưới hồ băng — nơi lưu giữ lông hạc băng nguyên thủy.
- **Visual uniqueness rules:** Tuyết trắng + gỗ đỏ + hạc giấy là bộ nhận diện; kiến trúc chùa mái cong; cấm hoa anh đào hồng rực hay cát sa mạc.

### 027 — Raikyo

- **Floor ID / Floor Name / Region ID:** `floor_27` · **Raikyo** · `region_03_sakura`
- **World identity:** Thành phố núi sấm sét với những cột thu lôi khổng lồ, cầu treo dây xích và đền thờ thần sấm trên đỉnh mây đen.
- **Lore summary:** Raikyo được xây trên đỉnh Thunder Peak, nơi bão giông không ngừng đánh xuống. Các thợ rèn sấm rèn kiếm bằng tia sét, nhưng một con quái điểu sấm cổ đang chiếm giữ đền thờ và làm mất cân bằng điện trường.
- **Central city:** **Raikyo** — thành phố núi cao với các tháp thu lôi, đền thờ sấm và cầu dây xích nối các mỏm núi.
- **City architecture:** Gỗ đen-đỏ, mái ngói xanh sẫm, cột thu lôi đồng, cầu dây xích, đền thờ sấm với mái cong, đèn lồng điện xanh tím.
- **City districts:** Central Plaza (Thunder Court), Residential District (Storm Row), Commercial District (Thunder Market), Industrial District (Storm Forge), Administrative District (Raikyo Keep), High Peak Shrine.
- **Main landmark:** **The Thunder Spire** — cột thu lôi đồng cao 200 m trên đỉnh núi, liên tục hứng tia sét xanh tím.
- **Terrain:** Núi đá cao, đỉnh mây bão, rừng cây cháy sét, hẻm núi tối.
- **Climate:** Bão giông thường xuyên, mưa rào mạnh, gió cuồng.
- **Lighting:** Chớp xanh tím, mây đen, đèn lồng điện xanh; bầu trời tối quanh năm.
- **Color palette:** Xanh chớp `#6C8CFF`, tím bão `#3E2E6E`, đen mây `#1C1E26`, đỏ gỗ `#8A2E24`, đồng `#B07A3A`.
- **Civilization:** Thợ rèn sấm và tu sĩ thần sấm; xã hội võ sĩ khắc khổ, thề trước tia sét.
- **Culture:** Lễ Raikyo Thunder, thử thách đứng trên đài sét, rèn kiếm dưới bão, hát sấm.
- **Wildlife:** Thunder Falcon, Storm Wolf, Raiju Cub, Electric Serpent, Storm Monkey.
- **Wilderness areas:** **Thunder Ridge** (sống núi sấm); **Storm Canyon** (hẻm bão); **Lightning Forest** (rừng cháy sét).
- **Optional villages:** **Inazuma** (`inst_f027_village_inazuma_01`, làng thợ sét); **Kaminari** (`inst_f027_village_kaminari_01`, trạm gác bão).
- **Dungeon concept:** **The Thunder Shrine** — đền ngầm dưới Thunder Spire, hành lang dẫn điện, bẫy tia sét theo nhịp, cầu đồng và phòng thần sấm.
- **Dungeon instance:** `mapId: f027_raikyo_dungeon`; `instanceKey: inst_f027_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f027_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Raijin, the Thunder Rooster** — quái điểu sấm khổng lồ với mào điện và trống sấm.
- **Boss design:** Sải cánh 12 m, lông đen-xanh chớp; Phase 1 mổ và bắn tia sét; Phase 2 gọi 3 trụ sét trên sàn; Phase 3 đập trống tạo sóng âm kèm chớp.
- **Main quest theme:** Ổn định điện trường núi sấm, đánh thức đền thần sấm, lấy mảnh sét dẫn tới Kurotake.
- **Exploration mechanics:** Tránh cột sét theo chu kỳ; dùng cột thu lôi mở cửa; đi cầu dây xích; đặt tinh thể điện để kích hoạt bệ.
- **Level progression range:** Lv 131–135.
- **Instance connections:** `inst_f027_city_01` ↔ `inst_f027_outskirts_01` ↔ `inst_f027_forest_01` ↔ `inst_f027_dungeon_{runId}` → `inst_f027_boss_{runId}`; `inst_f027_village_inazuma_01`, `inst_f027_village_kaminari_01`, `inst_f027_secret_storm_core_01`.
- **Secret content:** **Storm Core** (`inst_f027_secret_storm_core_01`) dưới Thunder Spire — tinh thể sét nguyên thủy.
- **Visual uniqueness rules:** Chớp xanh tím + mây đen + cột thu lôi là bắt buộc; kiến trúc gỗ đen-đỏ + mái xanh sẫm; cấm trời quang nắng ấm.

### 028 — Kurotake

- **Floor ID / Floor Name / Region ID:** `floor_28` · **Kurotake** · `region_03_sakura`
- **World identity:** Thành phố rừng tre đen với những lối mòn xanh mướt, đền thờ ẩn trong rừng và tiếng sáo trúc vang xa.
- **Lore summary:** Kurotake là rừng tre đen thiêng liêng của Sakura Dominion, nơi các pháp sư trúc giữ trục cân bằng của thế giới. Một bóng ma kiếm sĩ cổ đang điên cuồng chặt phá rừng tre để tìm thanh kiếm bị mất, khiến rừng mọc sai hướng và mất lối.
- **Central city:** **Kurotake** — thành phố ẩn trong rừng tre đen, nhà gỗ thấp mái, cầu tre và đền trúc.
- **City architecture:** Tre đen đan thành tường, mái tranh trúc, cầu tre cong, cổng torii đen, đền thờ trúc nhiều tầng, đèn lồng giấy xanh lục.
- **City districts:** Central Plaza (Bamboo Court), Residential District (Grove Row), Commercial District (Bamboo Market), Industrial District (Lacquer & Flute Works), Administrative District (Kurotake Hall), Bamboo Gate.
- **Main landmark:** **The Black Bamboo Heart** — khóm tre đen khổng lồ cao 200 m mọc xoắn quanh một đền thờ trúc cổ.
- **Terrain:** Rừng tre đen dày đặc, suối nhỏ, đồi thấp, hang tre, sương xanh.
- **Climate:** Ẩm mát, mưa bụi, gió xào xạc qua tre.
- **Lighting:** Nắng xanh lọc qua tán tre, đom đóm xanh, đèn lồng giấy lục.
- **Color palette:** Xanh tre đậm `#1E4A3A`, đen trúc `#16201A`, vàng nắng `#C8D87A`, trắng sương `#DCE6DC`, nâu gỗ `#4A3A26`.
- **Civilization:** Pháp sư trúc, nghệ nhân sáo trúc và kiếm sĩ ẩn dật; sống theo luật "không chặt tre già".
- **Culture:** Lễ Kurotake Flute, thổi sáo trúc, thi kiếm đạo trong rừng, kể chuyện kiếm sĩ ma.
- **Wildlife:** Bamboo Panther, Black Tanuki, Flute Bird, Bamboo Serpent, Shadow Kitsune.
- **Wilderness areas:** **Black Bamboo Grove** (rừng tre đen); **Whispering Bamboo Path** (lối tre thì thầm); **Mist Spring** (suối sương).
- **Optional villages:** **Takehara** (`inst_f028_village_takehara_01`, làng làm sáo); **Chikurin** (`inst_f028_village_chikurin_01`, làng trúc).
- **Dungeon concept:** **The Bamboo Labyrinth** — mê cung tre đen với lối đi xoay theo tiếng sáo, bẫy tre gai và đền kiếm sĩ.
- **Dungeon instance:** `mapId: f028_kurotake_dungeon`; `instanceKey: inst_f028_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f028_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Kurogane, the Bamboo Ronin** — kiếm sĩ ma mặc giáp trúc đen cầm katana đen.
- **Boss design:** Cao 3,2 m, giáp trúc đen, mắt xanh lục; Phase 1 chém kiếm tạo vệt tre; Phase 2 phân thân giữa rừng tre; Phase 3 gọi mưa lá tre sắc.
- **Main quest theme:** Tìm thanh kiếm bị mất của Kurogane, làm dịu bóng ma, khôi phục lối mòn tre dẫn tới Amateru.
- **Exploration mechanics:** Thổi sáo trúc để mở đường; chém tre mở lối tắt; đi cầu tre; dùng đom đóm soi đường trong sương.
- **Level progression range:** Lv 136–140.
- **Instance connections:** `inst_f028_city_01` ↔ `inst_f028_outskirts_01` ↔ `inst_f028_forest_01` ↔ `inst_f028_dungeon_{runId}` → `inst_f028_boss_{runId}`; `inst_f028_village_takehara_01`, `inst_f028_village_chikurin_01`, `inst_f028_secret_bamboo_shrine_01`.
- **Secret content:** **Bamboo Shrine** (`inst_f028_secret_bamboo_shrine_01`) trong lòng rừng tre — nơi lưu giữ thanh katana nguyên thủy và bản đồ Sakura.
- **Visual uniqueness rules:** Tre đen xanh đậm phải chiếm phần lớn khung hình; kiến trúc trúc/gỗ thấp; cấm núi tuyết hay hoa anh đào rực.

### 029 — Amateru

- **Floor ID / Floor Name / Region ID:** `floor_29` · **Amateru** · `region_03_sakura`
- **World identity:** Thành phố đền thờ mặt trời với mái vàng rực, cổng torii đỏ-vàng và những đài lửa thiêng trên đồi cao.
- **Lore summary:** Amateru là trung tâm thờ mặt trời của Sakura Dominion, nơi các miko giữ ngọn lửa Amaterasu. Ngọn lửa đang chập chờn vì một linh hồn bóng tối đã chiếm giữ đền chính trong đêm không trăng, khiến nắng không thể lên đỉnh núi.
- **Central city:** **Amateru** — thành phố đền vàng trên đồi cao, các đền nối nhau bằng bậc đá và cầu đỏ.
- **City architecture:** Gỗ son đỏ, mái ngói vàng, cổng torii đỏ-vàng, đền thờ nhiều tầng, đài lửa đá, cầu gỗ cong, đèn lồng giấy vàng.
- **City districts:** Central Plaza (Sun Court), Residential District (Miko Row), Commercial District (Sunrise Market), Industrial District (Gold Leaf Works), Administrative District (Amateru Grand Shrine), Fire Sanctuary.
- **Main landmark:** **The Amaterasu Flame** — ngọn lửa vàng khổng lồ cháy trên đài đá giữa đền chính, không bao giờ tắt.
- **Terrain:** Đồi đá vàng, rừng thông đỏ, ruộng bậc thang, đỉnh núi mặt trời.
- **Climate:** Ấm áp khô, nắng nhiều, gió núi nhẹ.
- **Lighting:** Nắng vàng rực, lửa thiêng vàng cam, đèn lồng vàng; hoàng hôn đỏ.
- **Color palette:** Vàng mặt trời `#F2C14E`, đỏ son `#C5302A`, nâu gỗ `#5A3A24`, xanh thông `#2E5E4E`, trắng giấy `#F8F0E0`.
- **Civilization:** Miko mặt trời và tu sĩ lửa; Hội đồng Amateru điều hành nghi lễ mặt trời.
- **Culture:** Lễ Amateru Sunrise, múa lửa, cầu nắng, hát thần chú mặt trời.
- **Wildlife:** Sun Crane, Golden Fox, Fire Sparrow, Amateru Lion, Phoenix Chick.
- **Wilderness areas:** **Sunrise Hills** (đồi mặt trời); **Golden Pinewood** (rừng thông vàng); **Flame Terrace** (ruộng bậc thang lửa).
- **Optional villages:** **Hinode** (`inst_f029_village_hinode_01`, làng đón nắng); **Akari** (`inst_f029_village_akari_01`, làng đèn lửa).
- **Dungeon concept:** **The Sunfire Sanctum** — đền ngầm dưới Amaterasu Flame, hành lang nóng, cầu đá vàng, bẫy cột lửa và phòng mặt trời.
- **Dungeon instance:** `mapId: f029_amateru_dungeon`; `instanceKey: inst_f029_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f029_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Amaterasu, the Sunfire Mikoto** — nữ thần mặt trời với gương đồng và lửa vàng.
- **Boss design:** Cao 3,8 m, áo đỏ-vàng, gương đồng sau lưng; Phase 1 tia nắng và quạt lửa; Phase 2 tạo 3 vòng lửa xoay; Phase 3 hóa thành mặt trời thu nhỏ bắn tia theo hình nan hoa.
- **Main quest theme:** Thắp lại ngọn lửa Amaterasu, đánh đuổi bóng tối khỏi đền chính, chuẩn bị cho Thousand Petals.
- **Exploration mechanics:** Thắp đài lửa để mở cửa; dùng gương đồng bẻ tia nắng; đi bậc đá nóng; cầu đỏ bắc qua khe núi.
- **Level progression range:** Lv 141–145.
- **Instance connections:** `inst_f029_city_01` ↔ `inst_f029_outskirts_01` ↔ `inst_f029_forest_01` ↔ `inst_f029_dungeon_{runId}` → `inst_f029_boss_{runId}`; `inst_f029_village_hinode_01`, `inst_f029_village_akari_01`, `inst_f029_secret_sun_mirror_01`.
- **Secret content:** **Sun Mirror Vault** (`inst_f029_secret_sun_mirror_01`) dưới đền chính — nơi lưu giữ gương mặt trời nguyên thủy.
- **Visual uniqueness rules:** Vàng-đỏ son là tông chủ đạo, luôn có lửa thiêng hoặc ánh nắng vàng; kiến trúc đền đỏ mái vàng; cấm tuyết, nước sâu hay tông tối gothic.

### 030 — Thousand Petals

- **Floor ID / Floor Name / Region ID:** `floor_30` · **Thousand Petals** · `region_03_sakura`
- **World identity:** Thủ đô cuối cùng của Sakura Dominion trên cao nguyên hoa, nơi hàng nghìn cánh hoa khổng lồ xoay quanh cung điện Shogun và cổng lên Solaria.
- **Lore summary:** Thousand Petals là đỉnh cao của Sakura Dominion — nơi Shogun cuối cùng giữ nửa thanh Sunblade bị gãy. Khi người chơi đánh bại Shogun Hana, họ hàn gắn được chu kỳ bốn mùa và biết được rằng thanh kiếm gãy là chìa khóa mở cổng xuống Solaria Desert.
- **Central city:** **Thousand Petals** — thủ đô hoa khổng lồ với cung điện Shogun, đền thờ bốn mùa và đại lộ cánh hoa.
- **City architecture:** Gỗ đỏ son ốp vàng, mái ngói xanh-ngọc, cổng torii khổng lồ cao 40 m, tháp chùa 9 tầng, cầu gỗ cong dài 100 m, đèn lồng giấy hồng-vàng; các đài hoa xoay khổng lồ.
- **City districts:** Central Plaza (Thousand Petal Court), Royal District (Shogun Palace), Residential District (Hanamachi), Commercial District (Silk & Petal Market), Industrial District (Blade & Dye Works), Administrative District (Shogun Council), Temple District (Four Seasons Shrine), Great Torii Gate.
- **Main landmark:** **The Thousand Petal Crown** — vòng hoa khổng lồ đường kính 150 m lơ lửng trên cung điện Shogun, xoay chậm và đổi màu theo bốn mùa.
- **Terrain:** Cao nguyên hoa, rừng anh đào-phong-trúc đan xen, hồ gương, vách đá hoa.
- **Climate:** Bốn mùa luân phiên theo khu vực (Xuân-Hạ-Thu-Đông), nắng dịu, gió hoa.
- **Lighting:** Ánh sáng đổi theo mùa — hồng xuân, vàng hạ, cam thu, xanh băng đông; đèn lồng giấy rực rỡ.
- **Color palette:** Hồng `#F4A6C0`, đỏ son `#C5302A`, vàng `#F2C14E`, xanh ngọc `#2E6E5E`, tím hoàng gia `#6B3E8C`.
- **Civilization:** Triều đình Shogun, các miko bốn mùa và samurai hoa; nơi hội tụ đại diện mọi vùng Region 3.
- **Culture:** Lễ Thousand Petals, thi kiếm đạo, hợp xướng miko, lễ hội bốn mùa xoay vòng.
- **Wildlife:** Imperial Kitsune, Sakura Dragon Whelp, Four-Season Crane, Petal Lion, Golden Koi.
- **Wilderness areas:** **Petal Highlands** (cao nguyên hoa); **Four Seasons Vale** (thung lũng bốn mùa); **Cloud Sakura** (rừng anh đào trên mây).
- **Optional villages:** **Hana-no-Sato** (`inst_f030_village_hananosato_01`, làng hoa); **Tsuki-no-Ie** (`inst_f030_village_tsukinoie_01`, làng trăng).
- **Dungeon concept:** **The Sunblade Shrine** — đền ngầm dưới Shogun Palace, gồm 4 khu theo bốn mùa, cửa khóa bằng cánh hoa và phòng thanh kiếm gãy.
- **Dungeon instance:** `mapId: f030_thousand_petals_dungeon`; `instanceKey: inst_f030_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f030_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f030_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Shogun Hana, the Thousand Petal Blade** — nữ shogun với thanh Sunblade gãy và 4 bản thể theo mùa.
- **Boss design:** Cao 4 m, giáp đỏ-vàng, cầm Sunblade gãy phát sáng; Phase 1 chém kiếm và cánh hoa; Phase 2 đổi mùa liên tục (Xuân hồi máu, Hạ bùng nổ, Thu lá sắc, Đông băng sàn); Phase 3 hợp nhất 4 bản thể, dùng đòn chém toàn sân có telegraph.
- **Main quest theme:** Đánh bại Shogun Hana, hàn gắn chu kỳ bốn mùa, thu hồi nửa thanh Sunblade và mở cổng xuống Solaria Desert.
- **Exploration mechanics:** Đi qua 4 khu mùa để kích hoạt cửa; xoay vòng hoa khổng lồ để nâng cầu; thả đèn hoa để soi đường; dùng kiếm gãy mở phong ấn.
- **Level progression range:** Lv 146–150.
- **Instance connections:** `inst_f030_city_01` ↔ `inst_f030_outskirts_01` ↔ `inst_f030_forest_01` ↔ `inst_f030_dungeon_{runId}` → `inst_f030_boss_{runId}` → `inst_f030_raid_{runId}`; `inst_f030_village_hananosato_01`, `inst_f030_village_tsukinoie_01`, `inst_f030_secret_sunblade_forge_01`; **Dune Ascent** → `inst_f031_city_01` (Floor 031 — Solaria).
- **Secret content:** **Sunblade Forge** (`inst_f030_secret_sunblade_forge_01`) dưới Shogun Palace — nơi rèn lại thanh Sunblade và lưu giữ bản đồ 100 Floor.
- **Visual uniqueness rules:** Cánh hoa khổng lồ xoay + bốn mùa đan xen là motif độc quyền; kiến trúc đỏ-vàng-ngọc; cấm tông đen obsidian hay băng tuyết thuần túy.

---

## REGION 04 — SOLARIA DESERT (Floors 031–040)

### 031 — Solaria

- **Floor ID / Floor Name / Region ID:** `floor_31` · **Solaria** · `region_04_solaria`
- **World identity:** Thủ đô hoàng kim của sa mạc với cung điện vàng, chợ lạc đà và những mái vòm khảm ngọc dưới nắng chói chang.
- **Lore summary:** Solaria được xây quanh Golden Sun Obelisk — chiếc cột đá vàng hấp thụ ánh nắng thành năng lượng cho cả vùng. Nhưng mảnh Glass Sun đầu tiên đang chôn sâu dưới cung điện, tỏa ra bão cát thủy tinh và làm nước ngầm cạn kiệt.
- **Central city:** **Solaria** — thủ đô sa mạc massive với cung điện vàng, quảng trường chợ và vườn cọ trong tường thành đất nung.
- **City architecture:** Đá vàng sa thạch, mái vòm khảm ngọc lam, tháp gió bắt gió mát, cung điện mái vàng, tường thành đất nung dày 8 m, cổng vòm khảm vàng; đèn lồng đồng.
- **City districts:** Central Plaza (Golden Sun Plaza), Royal District (Solaria Palace), Residential District (Palm Quarter), Commercial District (Grand Bazaar), Industrial District (Glass & Dye Works), Administrative District (Sun Council), Water District (Oasis Gate), Dune Gate.
- **Main landmark:** **The Golden Sun Obelisk** — cột đá vàng cao 90 m giữa quảng trường trung tâm, phản chiếu nắng thành vầng sáng.
- **Terrain:** Sa mạc vàng, đồi cát, ốc đảo, hẻm đá sa thạch, sông ngầm.
- **Climate:** Nóng khô ban ngày, lạnh nhanh ban đêm, gió cát.
- **Lighting:** Nắng vàng chói, bóng đổ sắc nét, đèn lồng đồng ấm về đêm; bầu trời xanh thẫm.
- **Color palette:** Vàng cát `#E8B84A`, ngọc lam `#2E9CA8`, đất nung `#B85A2E`, trắng vôi `#F4E8D0`, tím hoàng hôn `#7A4E8C`.
- **Civilization:** Vương quốc Solaria — thương nhân, thợ khảm và các nhà thiên văn sa mạc; đứng đầu bởi Sun Queen.
- **Culture:** Lễ Golden Sun, thi khảm ngọc, kể chuyện nghìn lẻ đêm sa mạc, đua lạc đà.
- **Wildlife:** Sand Lion, Dune Scorpion, Golden Falcon, Desert Jackal, Sand Serpent.
- **Wilderness areas:** **Golden Dunes** (đồi cát vàng); **Oasis Belt** (vành đai ốc đảo); **Sandstone Canyon** (hẻm đá sa thạch).
- **Optional villages:** **Qasr** (`inst_f031_village_qasr_01`, làng ốc đảo); **Rimal** (`inst_f031_village_rimal_01`, làng cát).
- **Dungeon concept:** **The Golden Tomb** — lăng mộ ngầm dưới Solaria Palace, hành lang cát trượt, bẫy chông đồng và phòng mộ vua.
- **Dungeon instance:** `mapId: f031_solaria_dungeon`; `instanceKey: inst_f031_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f031_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Sun King Ra'zen, the Golden Warden** — xác ướp vua vàng cầm quyền trượng mặt trời.
- **Boss design:** Cao 4 m, băng quấn vàng, mắt phát sáng; Phase 1 quyền trượng cát vàng; Phase 2 gọi 2 xác ướp lính; Phase 3 tạo cột nắng thiêu đốt.
- **Main quest theme:** Tìm nguồn gốc bão cát thủy tinh, cứu các ốc đảo cạn nước, mở đường tới Sunspire.
- **Exploration mechanics:** Dùng la bàn cát và bóng cột để định hướng; che nắng theo chu kỳ; đào cát mở cổng; cưỡi lạc đà qua đồi cát.
- **Level progression range:** Lv 151–155.
- **Instance connections:** `inst_f031_city_01` ↔ `inst_f031_outskirts_01` ↔ `inst_f031_dungeon_{runId}` → `inst_f031_boss_{runId}`; `inst_f031_village_qasr_01`, `inst_f031_village_rimal_01`, `inst_f031_secret_sun_vault_01`.
- **Secret content:** **Sun Vault** (`inst_f031_secret_sun_vault_01`) dưới Obelisk — nơi lưu giữ mảnh Glass Sun đầu tiên và bản đồ Solaria.
- **Visual uniqueness rules:** Vàng sa mạc + ngọc lam khảm + tháp gió là bộ nhận diện; mọi cảnh có cát hoặc sa thạch; cấm rừng xanh và tuyết.

### 032 — Sunspire

- **Floor ID / Floor Name / Region ID:** `floor_32` · **Sunspire** · `region_04_solaria`
- **World identity:** Thành phố sa thạch cao tầng với những tháp đá vươn lên như mũi giáo và cầu treo giữa các đỉnh tháp.
- **Lore summary:** Sunspire được xây trên các cột đá sa thạch cao 200 m để tránh bão cát. Người dân dùng thang xích và tháp gió để sinh sống, nhưng một cơn lốc cát vĩnh cửu đang bao quanh tháp cao nhất.
- **Central city:** **Sunspire** — thành phố nhiều tầng trên các cột đá sa thạch, nối nhau bằng cầu treo và thang xích.
- **City architecture:** Sa thạch đỏ-vàng, tháp tròn cao, mái vòm nhỏ, cầu treo gỗ-dây, thang xích, cửa sổ nhỏ chống cát, đèn lồng đồng; mái che nắng vải đỏ.
- **City districts:** Central Plaza (Spire Court), Residential District (High Dwellings), Commercial District (Wind Market), Industrial District (Sandstone Quarry), Administrative District (Sunspire Keep), Lower Gate.
- **Main landmark:** **The Sunspire Needle** — tháp sa thạch cao nhất 240 m, đỉnh tháp có đĩa đồng hứng nắng.
- **Terrain:** Cột đá sa thạch, hẻm núi khô, cao nguyên cát, hang gió.
- **Climate:** Nóng khô, gió mạnh trên cao, cát mù.
- **Lighting:** Nắng vàng cam rọi trên đá đỏ, bóng tháp dài, đèn đồng ấm.
- **Color palette:** Đỏ sa thạch `#C86A3A`, vàng cát `#E8B84A`, nâu đất `#6E3E24`, trắng nắng `#F8F0DC`, xanh trời `#4A90B8`.
- **Civilization:** Thợ đá, thương nhân gió và lính canh tháp; Hội đồng Spire giữ luật cầu treo.
- **Culture:** Lễ Sunspire Wind, thi leo tháp, thả diều đá, kể chuyện tháp gió.
- **Wildlife:** Cliff Falcon, Sand Goat, Dune Lizard, Spire Bat, Rock Scorpion.
- **Wilderness areas:** **Sandstone Pillars** (rừng cột đá); **Windcut Canyon** (hẻm gió); **High Mesa** (cao nguyên đá).
- **Optional villages:** **Sakhra** (`inst_f032_village_sakhra_01`, làng thợ đá); **Rih** (`inst_f032_village_rih_01`, làng gió).
- **Dungeon concept:** **The Sunspire Catacombs** — hầm mộ dọc theo cột đá, cầu thang xoắn ốc, bẫy đá rơi và phòng đỉnh tháp.
- **Dungeon instance:** `mapId: f032_sunspire_dungeon`; `instanceKey: inst_f032_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f032_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Aurex, the Sunspire Hawk** — chim ưng đá khổng lồ với cánh sa thạch.
- **Boss design:** Sải cánh 14 m, thân đá đỏ-vàng; Phase 1 lao từ trên xuống; Phase 2 tạo 3 cột lốc cát; Phase 3 rụng lông đá gây sát thương vùng.
- **Main quest theme:** Làm dịu lốc cát quanh Sunspire Needle, cứu thợ đá mắc kẹt, tìm bản đồ tới Qamar Oasis.
- **Exploration mechanics:** Đu thang xích; đi cầu treo rung; dùng khiên chắn cát; trèo các cột đá theo đường vòng.
- **Level progression range:** Lv 156–160.
- **Instance connections:** `inst_f032_city_01` ↔ `inst_f032_outskirts_01` ↔ `inst_f032_dungeon_{runId}` → `inst_f032_boss_{runId}`; `inst_f032_village_sakhra_01`, `inst_f032_village_rih_01`, `inst_f032_secret_hawk_nest_01`.
- **Secret content:** **Hawk's Nest** (`inst_f032_secret_hawk_nest_01`) trên đỉnh Sunspire Needle — nơi có bản đồ sao sa mạc.
- **Visual uniqueness rules:** Cột đá sa thạch cao + cầu treo là motif chính; tông đỏ-vàng; cấm thành phố bằng phẳng hay kiến trúc gỗ đỏ Nhật.

### 033 — Qamar Oasis

- **Floor ID / Floor Name / Region ID:** `floor_33` · **Qamar Oasis** · `region_04_solaria`
- **World identity:** Thành phố ốc đảo dưới trăng với hồ nước xanh, vườn cọ bạc và những đền thờ ánh trăng giữa sa mạc.
- **Lore summary:** Qamar Oasis là ốc đảo thiêng của Solaria, nơi nước ngầm dâng lên dưới ánh trăng. Mạch nước đang bị một linh hồn trăng đen làm đục, khiến cây cọ bạc héo và người dân mất nguồn nước.
- **Central city:** **Qamar Oasis** — thành phố ốc đảo có hồ trung tâm, bao quanh bởi vườn cọ và đền trăng trắng.
- **City architecture:** Đá trắng-ngà, mái vòm bạc, cột trăng lưỡi liềm, cầu đá trắng qua hồ, nhà mái phẳng, đèn lồng bạc; vườn cọ bạc.
- **City districts:** Central Plaza (Moon Oasis Court), Residential District (Palm Row), Commercial District (Oasis Market), Industrial District (Waterworks), Administrative District (Qamar Hall), Moon Shrine.
- **Main landmark:** **The Moonwell** — hồ nước tròn đường kính 200 m phản chiếu trăng bạc, giữa hồ có đài phun nước trăng.
- **Terrain:** Ốc đảo lớn, hồ nước ngọt, đồi cát trắng, vườn cọ bạc, hang đá ngầm.
- **Climate:** Đêm mát ẩm, ngày nóng dịu, sương nước.
- **Lighting:** Ánh trăng bạc-xanh, nước phát sáng nhẹ, đèn lồng bạc; bầu trời sao rõ.
- **Color palette:** Bạc trăng `#D8E2EC`, xanh nước `#3E8FA8`, trắng cát `#F4F0E6`, xanh cọ `#4A7A5A`, vàng nhạt `#E6D8A8`.
- **Civilization:** Người ốc đảo và tu sĩ trăng; Hội đồng Qamar quản lý nước và lễ trăng.
- **Culture:** Lễ Qamar Moonrise, múa trăng trên cát, thơ trăng, thả đèn nước.
- **Wildlife:** Moon Gazelle, Oasis Crane, Silver Carp, Night Jackal, Palm Serpent.
- **Wilderness areas:** **Silver Dunes** (đồi cát bạc); **Palm Grove** (vườn cọ); **Moon Cave** (hang trăng).
- **Optional villages:** **Wahat** (`inst_f033_village_wahat_01`, làng ốc đảo nhỏ); **Sahra** (`inst_f033_village_sahra_01`, làng cát đêm).
- **Dungeon concept:** **The Moonwell Cavern** — hang ngầm dưới hồ, phòng ngập nước, cầu đá phản chiếu, bẫy dòng nước và phòng thánh trăng.
- **Dungeon instance:** `mapId: f033_qamar_oasis_dungeon`; `instanceKey: inst_f033_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f033_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Qamar, the Moon Oasis Spirit** — linh hồn cáo trăng nước với bờm nước bạc.
- **Boss design:** Cao 3,5 m, thân nước bạc, tai cáo dài; Phase 1 phun tia nước trăng; Phase 2 tạo 3 ảo ảnh nước; Phase 3 dâng nước ngập đấu trường thu dần.
- **Main quest theme:** Thanh tẩy nguồn nước Moonwell, giải thoát linh hồn trăng đen, mở đường tới Glass Dunes.
- **Exploration mechanics:** Đi thuyền nhỏ trên hồ; đặt gương trăng mở cửa; uống nước Moonwell hồi MP; đi cầu đá trắng.
- **Level progression range:** Lv 161–165.
- **Instance connections:** `inst_f033_city_01` ↔ `inst_f033_outskirts_01` ↔ `inst_f033_dungeon_{runId}` → `inst_f033_boss_{runId}`; `inst_f033_village_wahat_01`, `inst_f033_village_sahra_01`, `inst_f033_secret_moon_spring_01`.
- **Secret content:** **Moon Spring** (`inst_f033_secret_moon_spring_01`) dưới Moonwell — nước trăng nguyên thủy và bản đồ Solaria.
- **Visual uniqueness rules:** Nước xanh + cọ bạc + ánh trăng là bộ nhận diện; kiến trúc trắng mảnh; cấm đá đen gothic hay tuyết.

### 034 — Glass Dunes

- **Floor ID / Floor Name / Region ID:** `floor_34` · **Glass Dunes** · `region_04_solaria`
- **World identity:** Đô thị sa mạc thủy tinh với những cồn cát hóa thủy tinh phản chiếu và tòa tháp kính lấp lánh dưới nắng.
- **Lore summary:** Glass Dunes hình thành khi một mảnh Glass Sun vỡ rải xuống sa mạc, nung cát thành thủy tinh trong vắt. Cư dân sống bằng nghề mài kính và thu hoạch ánh sáng, nhưng thủy tinh đang nứt dần và cát thủy tinh bắt đầu xoáy thành lốc.
- **Central city:** **Glass Dunes** — thành phố kính trên vùng cát thủy tinh, các tòa tháp kính cao tầng phản chiếu nắng.
- **City architecture:** Kính thạch anh vàng-xanh, khung đồng, mái vòm kính, cầu kính, tường gương cát, tháp lăng kính xoay; mái che nắng bằng kính mờ.
- **City districts:** Central Plaza (Prism Court), Residential District (Glass Quarter), Commercial District (Lens Market), Industrial District (Glassworks), Administrative District (Prism Council), Dune Gate.
- **Main landmark:** **The Glass Dome** — mái vòm kính đường kính 180 m phản chiếu cả sa mạc và bầu trời, tỏa sáng như mặt trời thứ hai.
- **Terrain:** Cồn cát thủy tinh, đồng bằng kính nứt, hang thủy tinh, lốc cát thủy tinh.
- **Climate:** Nóng khô, lốc cát thủy tinh theo mùa, ban đêm lạnh.
- **Lighting:** Nắng khúc xạ qua kính tạo cầu vồng và đốm sáng, chói lóa ban ngày, tinh thể phát sáng xanh lam ban đêm.
- **Color palette:** Vàng kính `#E8C86A`, xanh kính `#4AC8C8`, trắng trong `#F8FAFA`, đồng `#B87333`, tím cát `#8A6AA8`.
- **Civilization:** Thợ thổi kính, thợ mài lăng kính và thương nhân gương; Hội đồng Prism kiểm soát mỏ kính.
- **Culture:** Lễ Glass Sun, thi khắc kính, kể chuyện ảo ảnh, chợ đổi gương.
- **Wildlife:** Glass Scorpion, Prism Hawk, Shard Lizard, Dune Moth, Sandglass Serpent.
- **Wilderness areas:** **Glass Sea** (biển cát thủy tinh); **Prism Valley** (thung lũng lăng kính); **Shard Canyons** (hẻm kính vỡ).
- **Optional villages:** **Zujaj** (`inst_f034_village_zujaj_01`, làng thổi kính); **Shatter** (`inst_f034_village_shatter_01`, làng ven mỏ).
- **Dungeon concept:** **The Prism Cave** — hang thủy tinh ngầm với phòng gương cát, cầu kính dễ vỡ, bẫy tia sáng hội tụ và phòng lõi Glass Sun.
- **Dungeon instance:** `mapId: f034_glass_dunes_dungeon`; `instanceKey: inst_f034_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f034_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Vitrea, the Glass Serpent** — rắn thủy tinh khổng lồ phản chiếu nhiều màu.
- **Boss design:** Dài 15 m, vảy kính trong suốt; Phase 1 phóng mảnh kính; Phase 2 tàng hình trong nắng chói, chỉ thấy bóng trên cát; Phase 3 vỡ thành 3 thân kính cùng tấn công.
- **Main quest theme:** Ngăn bão cát thủy tinh, thu thập mảnh Glass Sun, giải thoát thợ kính mất tích.
- **Exploration mechanics:** Xoay lăng kính để mở cửa; đi trên cát thủy tinh phát sáng; né lốc cát theo chu kỳ; dùng kính lọc nhìn đường ẩn.
- **Level progression range:** Lv 166–170.
- **Instance connections:** `inst_f034_city_01` ↔ `inst_f034_outskirts_01` ↔ `inst_f034_dungeon_{runId}` → `inst_f034_boss_{runId}`; `inst_f034_village_zujaj_01`, `inst_f034_village_shatter_01`, `inst_f034_secret_glass_core_01`.
- **Secret content:** **Glass Core** (`inst_f034_secret_glass_core_01`) dưới Glass Dome — lõi Glass Sun phát sáng và bản đồ tới Saffron Gate.
- **Visual uniqueness rules:** Mọi cảnh có cát thủy tinh/kính khúc xạ; tông vàng-xanh trong; kiến trúc kính + đồng; cấm đá đen hay cây xanh.

### 035 — Saffron Gate

- **Floor ID / Floor Name / Region ID:** `floor_35` · **Saffron Gate** · `region_04_solaria`
- **World identity:** Thủ đô thương mại sa mạc với những mái vòm nghệ tây, chợ gia vị khổng lồ và cổng caravan dẫn khắp Solaria.
- **Lore summary:** Saffron Gate là ngã tư thương mại của Solaria, nơi mọi đoàn caravan dừng chân trước khi vào sa mạc sâu. Một hội buôn bí mật đang buôn lậu mảnh Glass Sun và thuê lính đánh thuê phong tỏa cổng caravan.
- **Central city:** **Saffron Gate** — thành phố thương mại rộng lớn với chợ trung tâm, kho hàng và cổng caravan.
- **City architecture:** Sa thạch vàng-nghệ, mái vòm sọc đỏ-vàng, cổng thành lớn có tháp canh, nhà kho mái vòm, quán trọ nhiều tầng, cầu dẫn nước, đèn lồng đồng.
- **City districts:** Central Plaza (Caravan Plaza), Residential District (Merchant Row), Commercial District (Spice Bazaar), Industrial District (Warehouse Quarter), Administrative District (Gate Council), Caravan Gate.
- **Main landmark:** **The Saffron Gate** — cổng thành hai tháp cao 60 m khảm nghệ tây vàng-đỏ, mở về con đường caravan huyền thoại.
- **Terrain:** Sa mạc bằng phẳng, tuyến đường caravan, ốc đảo nhỏ, đồi cát.
- **Climate:** Nóng khô, gió cát nhẹ, đêm mát.
- **Lighting:** Nắng vàng cam, đèn lồng đồng, đuốc dọc đường caravan ban đêm.
- **Color palette:** Vàng nghệ `#E8A02E`, đỏ nghệ tây `#C8402A`, nâu đất `#6E4428`, trắng vải `#F4ECD8`, xanh ngọc `#2E8C8C`.
- **Civilization:** Các hội thương nhân, caravan master và lính đánh thuê; luật thương mại do Gate Council đặt ra.
- **Culture:** Lễ Saffron Gate Market, đấu giá gia vị, kể chuyện caravan, ký hợp đồng trên thảm.
- **Wildlife:** Caravan Camel, Sand Jackal, Spice Moth, Dune Viper, Trade Falcon.
- **Wilderness areas:** **Caravan Road** (đường caravan); **Spice Hills** (đồi gia vị); **Bandit Dunes** (đồi cát cướp).
- **Optional villages:** **Kafila** (`inst_f035_village_kafila_01`, trạm caravan); **Bazar** (`inst_f035_village_bazar_01`, làng chợ nhỏ).
- **Dungeon concept:** **The Smuggler's Vault** — kho ngầm dưới Saffron Gate với đường hầm buôn lậu, cửa khóa bằng thương hiệu và bẫy rập.
- **Dungeon instance:** `mapId: f035_saffron_gate_dungeon`; `instanceKey: inst_f035_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f035_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Zafran, the Spice Baron** — trùm buôn lậu khổng lồ với roi xích và giáp vàng-đỏ.
- **Boss design:** Cao 3,8 m, giáp thương nhân ốp vàng, roi xích dài; Phase 1 quất roi và ném tiền độc; Phase 2 gọi 2 lính đánh thuê; Phase 3 gọi lốc gia vị gây mù.
- **Main quest theme:** Triệt phá đường dây buôn lậu Glass Sun, giải phóng cổng caravan, lấy giấy thông hành tới Mirage Court.
- **Exploration mechanics:** Đàm phán/đổi gia vị với thương nhân NPC; mở kho bằng chìa khóa tìm được; đi đường hầm buôn lậu; đánh dấu đường caravan.
- **Level progression range:** Lv 171–175.
- **Instance connections:** `inst_f035_city_01` ↔ `inst_f035_outskirts_01` ↔ `inst_f035_dungeon_{runId}` → `inst_f035_boss_{runId}`; `inst_f035_village_kafila_01`, `inst_f035_village_bazar_01`, `inst_f035_secret_merchant_guild_01`.
- **Secret content:** **Merchant Guild Vault** (`inst_f035_secret_merchant_guild_01`) dưới chợ — nơi lưu giữ sổ sách hội buôn cổ và bản đồ Solaria.
- **Visual uniqueness rules:** Chợ gia vị nhiều màu, mái vòm sọc đỏ-vàng và cổng caravan là điểm nhấn; cấm không khí yên bình thôn quê hay rừng xanh.

### 036 — Mirage Court

- **Floor ID / Floor Name / Region ID:** `floor_36` · **Mirage Court** · `region_04_solaria`
- **World identity:** Thành phố cung điện ảo ảnh với những tòa tháp nửa thật nửa ảo, vườn gương và cung điện lơ lửng trên không trung sa mạc.
- **Lore summary:** Mirage Court được xây bằng ma thuật ảo ảnh để che giấu cung điện thật khỏi kẻ xâm lăng. Nhưng một pháp sư ảo ảnh phản bội đã đánh cắp lõi Mirage Core, khiến thật giả tráo đổi và cung điện bắt đầu nuốt chửng du khách.
- **Central city:** **Mirage Court** — thành phố cung điện trắng-vàng nằm trong một ốc đảo ảo ảnh khổng lồ, nhiều công trình chỉ hiện khi nhìn đúng góc.
- **City architecture:** Đá trắng ốp vàng, mái vòm ảo ảnh, cột thủy tinh, cầu lơ lửng, cổng gương, tường phủ họa tiết mắt; đèn lồng ảo sáng xanh-vàng.
- **City districts:** Central Plaza (Mirage Court), Royal District (Palace of Illusions), Residential District (Dream Row), Commercial District (Phantom Market), Industrial District (Mirror Works), Administrative District (Court of Whispers), Gate of Truth.
- **Main landmark:** **The Mirage Palace** — cung điện trắng-vàng khổng lồ lơ lửng trên ốc đảo, xuất hiện đầy đủ chỉ khi nhìn qua gương thánh.
- **Terrain:** Ốc đảo ảo, đồi cát trắng, hồ gương, vườn cột thủy tinh, vùng không gian bóp méo.
- **Climate:** Nóng dịu, gió cát mang hạt sáng, sương ảo ảnh.
- **Lighting:** Ánh sáng vàng-trắng lung linh, bóng đổ tráo đổi, đèn lồng xanh-vàng.
- **Color palette:** Trắng ảo `#F8F4FF`, vàng `#E8C86A`, xanh ảo `#6AC8D8`, tím mộng `#8A6AB8`, đỏ cát `#B85A3A`.
- **Civilization:** Pháp sư ảo ảnh, nghệ nhân gương và quý tộc Court; xã hội đầy mưu mô, luật "không tin mắt thường".
- **Culture:** Lễ Mirage Masquerade, vũ hội mặt nạ, thi tạo ảo ảnh, kể chuyện thật-giả.
- **Wildlife:** Mirage Cat, Phantom Peacock, Glass Butterfly, Illusion Fox, Sand Dancer.
- **Wilderness areas:** **Illusion Dunes** (đồi cát ảo); **Mirror Oasis** (ốc đảo gương); **Whisper Sands** (cát thì thầm).
- **Optional villages:** **Sarabi** (`inst_f036_village_sarabi_01`, làng ảo ảnh); **Ayn** (`inst_f036_village_ayn_01`, làng gương).
- **Dungeon concept:** **The Hall of Mirrors** — cung điện ngầm với vô số gương ảo, hành lang đảo ngược, bẫy phân thân và phòng Mirage Core.
- **Dungeon instance:** `mapId: f036_mirage_court_dungeon`; `instanceKey: inst_f036_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f036_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Shahryar, the Mirage Vizier** — đại thần ảo ảnh với mặt nạ vạn mặt.
- **Boss design:** Cao 3,8 m, áo choàng trắng-vàng, mặt nạ đổi liên tục; Phase 1 phân thân ảo ảnh; Phase 2 tráo đổi vị trí thật/ảo, chỉ bản thể có bóng đổ thật bị đánh trúng; Phase 3 tạo mê cung gương thu nhỏ.
- **Main quest theme:** Thu hồi Mirage Core, phân biệt thật giả, giải thoát du khách bị kẹt trong ảo ảnh, tìm đường tới Copperwind.
- **Exploration mechanics:** Soi gương thánh để phát hiện cầu thật; đi qua cổng ảo để dịch chuyển ngắn; giải đố góc nhìn; dùng cát màu đánh dấu đường thật.
- **Level progression range:** Lv 176–180.
- **Instance connections:** `inst_f036_city_01` ↔ `inst_f036_outskirts_01` ↔ `inst_f036_dungeon_{runId}` → `inst_f036_boss_{runId}`; `inst_f036_village_sarabi_01`, `inst_f036_village_ayn_01`, `inst_f036_secret_truth_chamber_01`.
- **Secret content:** **Truth Chamber** (`inst_f036_secret_truth_chamber_01`) dưới Mirage Palace — căn phòng duy nhất không bị ảnh hưởng ảo ảnh, lưu giữ bản đồ Solaria.
- **Visual uniqueness rules:** Kiến trúc trắng-vàng lơ lửng và hiệu ứng ảo ảnh/gương là bắt buộc; mọi cảnh có yếu tố thật-giả chồng lớp; cấm phong cách thô mộc hay hầm tối.

### 037 — Copperwind

- **Floor ID / Floor Name / Region ID:** `floor_37` · **Copperwind** · `region_04_solaria`
- **World identity:** Thị trấn hẻm núi gió với những vách đá đồng đỏ, cầu treo đồng và những cánh tuabin gió bằng đồng quay trong hẻm.
- **Lore summary:** Copperwind nằm trong hẻm núi gió tự nhiên của Solaria, nơi người dân dùng đồng đỏ để chế tạo tuabin và chuông gió. Một cơn bão từ tính bất thường đang xé toạc hẻm núi và làm tuabin phát nổ.
- **Central city:** **Copperwind** — thị trấn hẻm núi với nhà khoét đá đồng, cầu treo đồng và tuabin gió khổng lồ.
- **City architecture:** Đá đồng đỏ, mái đồng xanh gỉ, tuabin gió đồng, cầu treo dây đồng, nhà hầm trong vách đá, đèn lồng đồng; chuông gió treo khắp nơi.
- **City districts:** Central Plaza (Windbell Court), Residential District (Canyon Row), Commercial District (Copper Market), Industrial District (Turbine Works), Administrative District (Copperwind Hall), Canyon Gate.
- **Main landmark:** **The Copper Windmill** — tuabin gió đồng khổng lồ cao 100 m gắn vào vách hẻm núi, quay phát ra tiếng chuông.
- **Terrain:** Hẻm núi sâu, vách đá đồng đỏ, sông khô, hang gió, cao nguyên đá.
- **Climate:** Gió mạnh liên tục trong hẻm, nóng khô, bụi đồng.
- **Lighting:** Nắng cam chiếu vào hẻm, bóng sâu, ánh đồng đỏ lấp lánh; đèn lồng đồng xanh.
- **Color palette:** Đồng đỏ `#B85A3A`, đồng xanh gỉ `#4E8A7A`, vàng cát `#E0B060`, xám đá `#6A5A50`, cam nắng `#E88A3A`.
- **Civilization:** Thợ đồng, kỹ sư gió và thợ mỏ hẻm núi; cộng đồng thợ thủ công gắn với từng tuabin.
- **Culture:** Lễ Copperwind Bell, thi chế tuabin, hát chuông gió, kể chuyện hẻm núi.
- **Wildlife:** Canyon Ram, Copper Hawk, Wind Lizard, Bell Spider, Dust Coyote.
- **Wilderness areas:** **Copper Canyon** (hẻm đồng); **Windgap Pass** (đèo gió); **Red Mesa** (cao nguyên đỏ).
- **Optional villages:** **Nuhas** (`inst_f037_village_nuhas_01`, làng thợ đồng); **Riyah** (`inst_f037_village_riyah_01`, làng gió).
- **Dungeon concept:** **The Copper Foundry** — xưởng đồng ngầm trong hẻm núi, đường ống hơi, tuabin hỏng, bẫy điện từ và phòng lò đồng.
- **Dungeon instance:** `mapId: f037_copperwind_dungeon`; `instanceKey: inst_f037_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f037_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Copperhorn, the Wind Titan** — người máy đồng khổng lồ có sừng tuabin.
- **Boss design:** Cao 5 m, giáp đồng đỏ-xanh gỉ, sừng tuabin xoay; Phase 1 quét tay và phóng lưỡi dao gió; Phase 2 tạo lốc đồng hút người chơi; Phase 3 mở lò hơi phun hơi nóng.
- **Main quest theme:** Sửa chữa tuabin Copperwind, ổn định bão từ tính, tìm quặng đồng cổ dẫn tới Starwell.
- **Exploration mechanics:** Đi cầu treo đồng; dùng tuabin gió nâng bệ; tránh luồng gió mạnh theo nhịp; đập chuông đồng mở cửa.
- **Level progression range:** Lv 181–185.
- **Instance connections:** `inst_f037_city_01` ↔ `inst_f037_outskirts_01` ↔ `inst_f037_dungeon_{runId}` → `inst_f037_boss_{runId}`; `inst_f037_village_nuhas_01`, `inst_f037_village_riyah_01`, `inst_f037_secret_copper_core_01`.
- **Secret content:** **Copper Core** (`inst_f037_secret_copper_core_01`) dưới Copper Foundry — lõi đồng nguyên thủy và bản đồ tới Starwell.
- **Visual uniqueness rules:** Hẻm núi sâu + đồng đỏ + tuabin gió là bộ nhận diện; kiến trúc đồng/gỗ hầm; cấm hoa anh đào hay băng tuyết.

### 038 — Starwell

- **Floor ID / Floor Name / Region ID:** `floor_38` · **Starwell** · `region_04_solaria`
- **World identity:** Thành phố đài thiên văn sa mạc với những mái vòm bạc, tháp kính ngắm sao và giếng sao phát sáng giữa đồi cát đêm.
- **Lore summary:** Starwell được xây quanh một giếng thiên thạch cổ, nơi ánh sao rơi xuống và đọng thành nước bạc. Các nhà thiên văn sa mạc dùng nó để dự báo đường đi của Glass Sun, nhưng giếng đang bị một thực thể sao băng chiếm giữ.
- **Central city:** **Starwell** — thành phố đài thiên văn trên cao nguyên cát, các mái vòm bạc nối nhau bằng cầu kính.
- **City architecture:** Đá trắng-xanh, mái vòm bạc, tháp kính viễn vọng, cầu kính, giếng tròn phát sáng, đèn lồng sao xanh; nhà quan sát mái mở.
- **City districts:** Central Plaza (Star Well Court), Residential District (Astronomer Row), Commercial District (Star Market), Industrial District (Lens & Brass Works), Administrative District (Starwell Council), Observatory District.
- **Main landmark:** **The Starwell** — giếng tròn đường kính 80 m phát sáng xanh bạc, phản chiếu bầu trời sao và chòm sao của 100 tầng.
- **Terrain:** Cao nguyên cát đêm, đồi thiên thạch, hồ cạn, giếng sao, vách đá xanh.
- **Climate:** Mát khô, đêm trong lạnh, gió sao nhẹ.
- **Lighting:** Ánh sao xanh bạc, giếng phát sáng, đèn lồng sao; bầu trời đêm quang đãng.
- **Color palette:** Xanh sao `#4A6AB8`, bạc `#C8D8E8`, tím vũ trụ `#3A2E5E`, vàng cát `#D8B060`, trắng sao `#F4F8FF`.
- **Civilization:** Nhà thiên văn, thợ làm kính viễn vọng và tu sĩ sao; Hội đồng Starwell ghi chép bản đồ sao.
- **Culture:** Lễ Starfall Watch, đếm sao, thi vẽ bản đồ sao, kể chuyện chòm sao 100 tầng.
- **Wildlife:** Star Owl, Meteor Crab, Comet Fox, Night Moth, Sand Whale (hiếm).
- **Wilderness areas:** **Star Dunes** (đồi cát sao); **Meteor Field** (bãi thiên thạch); **Night Mesa** (cao nguyên đêm).
- **Optional villages:** **Najm** (`inst_f038_village_najm_01`, làng nhà thiên văn); **Kawkab** (`inst_f038_village_kawkab_01`, làng kính).
- **Dungeon concept:** **The Starwell Observatory** — đài thiên văn ngầm dưới giếng, phòng kính viễn vọng, cầu ánh sao, bẫy thiên thạch và phòng bản đồ sao.
- **Dungeon instance:** `mapId: f038_starwell_dungeon`; `instanceKey: inst_f038_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f038_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Astrael, the Starwell Oracle** — thực thể ánh sao dạng người với vòng chòm sao quanh thân.
- **Boss design:** Cao 3,6 m, thân tinh vân xanh bạc; Phase 1 bắn tia sao; Phase 2 tạo 3 chòm sao nối nhau gây sát thương; Phase 3 gọi mưa thiên thạch nhỏ.
- **Main quest theme:** Thanh tẩy Starwell, đọc bản đồ sao về Glass Sun, tìm đường tới Obsidian Sun.
- **Exploration mechanics:** Xoay kính viễn vọng để mở cửa; đi cầu ánh sao khi sao băng rơi; đặt gương sao hội tụ ánh sáng; dùng la bàn sao tìm đường.
- **Level progression range:** Lv 186–190.
- **Instance connections:** `inst_f038_city_01` ↔ `inst_f038_outskirts_01` ↔ `inst_f038_dungeon_{runId}` → `inst_f038_boss_{runId}`; `inst_f038_village_najm_01`, `inst_f038_village_kawkab_01`, `inst_f038_secret_star_map_vault_01`.
- **Secret content:** **Star Map Vault** (`inst_f038_secret_star_map_vault_01`) dưới Starwell — bản đồ sao hoàn chỉnh của 100 Floor.
- **Visual uniqueness rules:** Bầu trời sao + giếng phát sáng + mái vòm thiên văn là bắt buộc; tông xanh bạc-tím; cấm rừng xanh hay núi lửa.

### 039 — Obsidian Sun

- **Floor ID / Floor Name / Region ID:** `floor_39` · **Obsidian Sun** · `region_04_solaria`
- **World identity:** Thành phố sa mạc núi lửa với đá obsidian đen phản chiếu nắng, dòng thủy tinh nóng chảy và những đền thờ mặt trời đen.
- **Lore summary:** Obsidian Sun nằm trên miệng núi lửa giữa sa mạc, nơi một mảnh Glass Sun rơi xuống và nung chảy cát thành obsidian. Dân chúng thờ "Mặt Trời Đen" — nhật thực do tro núi lửa tạo ra — nhưng lõi núi lửa đang thức giấc.
- **Central city:** **Obsidian Sun** — thành phố đá đen trên miệng núi lửa, các đền thờ mái vòm đen viền vàng.
- **City architecture:** Obsidian đen bóng, mái vòm đen viền vàng, tháp đen phản chiếu nắng, cầu đá đen, đền thờ mặt trời đen, đèn lửa vàng.
- **City districts:** Central Plaza (Black Sun Plaza), Residential District (Obsidian Row), Commercial District (Glass & Salt Market), Industrial District (Lava Glassworks), Administrative District (Black Sun Temple), Crater Gate.
- **Main landmark:** **The Black Sun Disc** — đĩa obsidian khổng lồ đường kính 100 m lơ lửng trên miệng núi lửa, phản chiếu ánh nắng thành vầng đen-vàng.
- **Terrain:** Núi lửa sa mạc, dòng thủy tinh nóng chảy, cao nguyên obsidian, hang dung nham, đồi cát đen.
- **Climate:** Cực nóng ban ngày, lạnh ban đêm, gió tro đen.
- **Lighting:** Nắng chói phản chiếu trên obsidian, ánh vàng cam từ dòng chảy, bóng tối sắc nét.
- **Color palette:** Đen obsidian `#121014`, vàng mặt trời `#E8B84A`, đỏ cam `#D9481E`, xám tro `#5A5552`, trắng nắng `#F8F0DC`.
- **Civilization:** Tín đồ Mặt Trời Đen, thợ thủy tinh núi lửa và thợ mỏ obsidian; thần quyền kết hợp thương mại.
- **Culture:** Lễ Black Sun, thi nấu thủy tinh, cầu nguyện dưới nhật thực, kể chuyện lõi lửa.
- **Wildlife:** Obsidian Scarab, Lava Jackal, Black Sun Falcon, Glass Viper, Ash Golem.
- **Wilderness areas:** **Black Sand Dunes** (đồi cát đen); **Lava Glass Field** (bãi thủy tinh nóng chảy); **Crater Rim** (vành miệng núi lửa).
- **Optional villages:** **Sawad** (`inst_f039_village_sawad_01`, làng cát đen); **Zujaj al-Nar** (`inst_f039_village_zujajalnar_01`, làng thủy tinh lửa).
- **Dungeon concept:** **The Black Sun Forge** — xưởng ngầm dưới miệng núi lửa, sông thủy tinh nóng chảy, cầu obsidian, bẫy tia nắng hội tụ và phòng lõi.
- **Dungeon instance:** `mapId: f039_obsidian_sun_dungeon`; `instanceKey: inst_f039_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f039_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Sol-Negra, the Obsidian Sun Titan** — người khổng lồ obsidian với lõi mặt trời đen.
- **Boss design:** Cao 5,5 m, thân đá đen nứt phát sáng vàng; Phase 1 đập đất và ném mảnh obsidian; Phase 2 lõi mở, bắn tia vàng-đen xoay; Phase 3 tạo vòng lửa đen thu nhỏ.
- **Main quest theme:** Làm dịu lõi núi lửa, thu hồi mảnh Glass Sun thứ ba, chuẩn bị cho Zenith Palace.
- **Exploration mechanics:** Đi cầu obsidian qua dòng chảy; xả nước ngầm làm nguội; dùng gương đen lọc ánh nắng; trèo vành miệng núi lửa.
- **Level progression range:** Lv 191–195.
- **Instance connections:** `inst_f039_city_01` ↔ `inst_f039_outskirts_01` ↔ `inst_f039_dungeon_{runId}` → `inst_f039_boss_{runId}`; `inst_f039_village_sawad_01`, `inst_f039_village_zujajalnar_01`, `inst_f039_secret_sun_core_01`.
- **Secret content:** **Sun Core Vault** (`inst_f039_secret_sun_core_01`) dưới miệng núi lửa — mảnh Glass Sun thứ ba và bản đồ tới Zenith.
- **Visual uniqueness rules:** Obsidian đen bóng + nắng vàng + cát đen là motif; kiến trúc đền đen viền vàng; cấm cây xanh và sông nước trong.

### 040 — Zenith Palace

- **Floor ID / Floor Name / Region ID:** `floor_40` · **Zenith Palace** · `region_04_solaria`
- **World identity:** Cung điện đỉnh trời của Solaria trên cao nguyên sa mạc cao nhất, nơi Glass Sun hoàn chỉnh lơ lửng và mở cổng xuống Abyssal Kingdom.
- **Lore summary:** Zenith Palace là đỉnh cao của Solaria — nơi Sun Queen giữ Glass Sun hoàn chỉnh, chiếc gương phản chiếu ánh sáng của cả 100 Floor. Khi người chơi đánh bại Zenith Guardian, Glass Sun chỉ ra con đường xuống đáy biển và hé lộ rằng Solaria từng là nơi lưu giữ ký ức về The Unmaking.
- **Central city:** **Zenith Palace** — thủ đô cung điện trên cao nguyên cao nhất sa mạc, có sân đặt Glass Sun, đại đền mặt trời và vườn treo sa mạc.
- **City architecture:** Sa thạch trắng ốp vàng, mái vòm khảm ngọc lam-vàng, tháp trời cao 150 m, cầu thủy tinh, cung điện nhiều tầng, tường thành trắng-vàng; đèn lồng vàng.
- **City districts:** Central Plaza (Zenith Ring), Royal District (Palace of the Sun), Residential District (High Terrace), Commercial District (Golden Market), Industrial District (Sun Glassworks), Administrative District (Solaria Synod), Temple District (Grand Sun Temple), Gate of Descent.
- **Main landmark:** **The Zenith Glass Sun** — mặt trời thủy tinh vàng đường kính 120 m lơ lửng trên cung điện, chiếu tia sáng khắp sa mạc.
- **Terrain:** Cao nguyên sa mạc cao, vách đá trắng, biển cát dưới chân, ốc đảo treo, hang gió.
- **Climate:** Nắng trong mát trên cao, gió khô, đêm lạnh có sao.
- **Lighting:** Nắng vàng trắng trong veo, Glass Sun tỏa tia ấm, đèn lồng vàng; hoàng hôn tím-cam.
- **Color palette:** Vàng trắng `#F4D06A`, ngọc lam `#2E9CA8`, trắng cung điện `#F8F4E8`, tím hoàng hôn `#7A4E8C`, đỏ cát `#B85A2E`.
- **Civilization:** Triều đình Solaria, Sun Synod và thợ thủy tinh hoàng gia; nơi hội tụ đại diện mọi vùng Region 4.
- **Culture:** Lễ Zenith Sun, thi khảm ngọc, hợp xướng mặt trời, kể chuyện về biển sâu.
- **Wildlife:** Sun Lion, Zenith Phoenix, Glass Crane, Golden Jackal, Sky Serpent.
- **Wilderness areas:** **Zenith Plateau** (cao nguyên đỉnh); **Golden Cloud Sea** (biển mây vàng); **Sunfall Cliffs** (vách mặt trời lặn).
- **Optional villages:** **Qubbat** (`inst_f040_village_qubbat_01`, làng hành hương); **Nur** (`inst_f040_village_nur_01`, làng ánh sáng).
- **Dungeon concept:** **The Zenith Sanctum** — cung điện ngầm dưới Glass Sun, gồm phòng gương mặt trời, hành lang lăng kính, bẫy tia sáng và đấu trường đỉnh.
- **Dungeon instance:** `mapId: f040_zenith_palace_dungeon`; `instanceKey: inst_f040_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f040_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f040_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Zenith, the Sun Sovereign** — thần mặt trời cầm gương Glass Sun và đại kiếm ánh sáng.
- **Boss design:** Cao 5 m, giáp vàng-ngọc, gương Glass Sun trên ngực; Phase 1 chém kiếm ánh sáng và bắn tia; Phase 2 phản chiếu đòn đánh bằng gương, người chơi phải đánh từ sau; Phase 3 mở vòng nhật quang thu nhỏ trên sân.
- **Main quest theme:** Hoàn thiện Glass Sun, đánh bại Sun Sovereign, mở cổng xuống Abyssal Kingdom và chuẩn bị cho bí ẩn đáy biển.
- **Exploration mechanics:** Xoay lăng kính để hội tụ tia sáng; đi cầu thủy tinh; dùng gương phản chiếu đòn tấn công; nâng bệ đá bằng tia nắng.
- **Level progression range:** Lv 196–200.
- **Instance connections:** `inst_f040_city_01` ↔ `inst_f040_outskirts_01` ↔ `inst_f040_dungeon_{runId}` → `inst_f040_boss_{runId}` → `inst_f040_raid_{runId}`; `inst_f040_village_qubbat_01`, `inst_f040_village_nur_01`, `inst_f040_secret_sun_memory_01`; **Tide Descent** → `inst_f041_city_01` (Floor 041 — Nereid).
- **Secret content:** **Sun Memory Vault** (`inst_f040_secret_sun_memory_01`) dưới Zenith Palace — lưu giữ ký ức Glass Sun về 100 Floor và lời cảnh báo The Unmaking.
- **Visual uniqueness rules:** Cung điện trắng-vàng-ngọc trên cao nguyên + Glass Sun lơ lửng là độc quyền; cấm bóng tối gothic hay băng tuyết.

---

## REGION 05 — ABYSSAL KINGDOM (Floors 041–050)

### 041 — Nereid

- **Floor ID / Floor Name / Region ID:** `floor_41` · **Nereid** · `region_05_abyssal`
- **World identity:** Thủ đô dưới đáy biển với những mái vòm áp suất phát sáng, tháp san hô khổng lồ và đường thủy phát quang sinh học.
- **Lore summary:** Nereid là thủ đô của Abyssal Kingdom, được xây dưới mực nước sâu 400 m trong những mái vòm áp suất cổ. Người dân giữ Tideheart — trái tim thủy triều điều hòa biển cả — nhưng Tideheart đang đập yếu và các dòng thủy triều đen bắt đầu lan ra.
- **Central city:** **Nereid** — thủ đô đại dương quy mô massive với các mái vòm thủy tinh, tháp san hô và kênh nước phát sáng.
- **City architecture:** Mái vòm áp suất thủy tinh xanh, khung san hô trắng, tháp xoắn ốc, cầu thủy tinh, đường thủy nội bộ, đèn sinh học xanh lam-tím; các tòa nhà dạng vỏ sò và rạn san hô.
- **City districts:** Central Plaza (Tideheart Plaza), Residential District (Shell Quarter), Commercial District (Coral Bazaar), Industrial District (Pressure Works), Administrative District (Abyssal Palace), Temple District (Tide Temple), Watergate.
- **Main landmark:** **The Tideheart Dome** — mái vòm trung tâm đường kính 150 m chứa Tideheart phát sáng xanh lam, điều hòa dòng nước toàn thành.
- **Terrain:** Rạn san hô, đồng bằng biển sâu, rãnh nước, hang thủy tinh, rừng tảo khổng lồ.
- **Climate:** Áp suất sâu, nước lạnh xanh thẳm, dòng chảy nhẹ trong vòm; ngoài vòm có bão ngầm.
- **Lighting:** Sinh học xanh lam, tím và hồng; tia nắng yếu lọt từ mặt nước; đèn thủy tinh phát sáng.
- **Color palette:** Xanh biển sâu `#0E3A5C`, xanh lam phát sáng `#2EC4E8`, san hô hồng `#E86A8A`, trắng vỏ `#F0F4F8`, tím biển `#5A3E8C`.
- **Civilization:** Người Nereid (Merfolk) và các tu sĩ thủy triều; xã hội dưới nước phân tầng theo dòng chảy, đứng đầu bởi Tide Regent.
- **Culture:** Lễ Tideheart Beat, hát cá voi, thi bơi qua vòm, kể chuyện biển sâu.
- **Wildlife:** Reef Leviathan (non), Bioluminescent Jelly, Armored Crab, Sea Serpent, Coral Sprite.
- **Wilderness areas:** **Coral Gardens** (vườn san hô); **Abyssal Plain** (đồng bằng sâu); **Kelp Forest** (rừng tảo khổng lồ).
- **Optional villages:** **Coralia** (`inst_f041_village_coralia_01`, làng san hô); **Tidereach** (`inst_f041_village_tidereach_01`, làng thủy triều).
- **Dungeon concept:** **The Sunken Vault** — kho ngầm dưới Tideheart Dome, hành lang ngập nước, cửa khóa bằng dòng chảy và bẫy áp suất.
- **Dungeon instance:** `mapId: f041_nereid_dungeon`; `instanceKey: inst_f041_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f041_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Nerissa, the Tide Regent** — nữ hoàng nhân ngư giáp san hô, cầm đinh ba thủy triều.
- **Boss design:** Cao 3,5 m, đuôi cá xanh bạc, giáp san hô; Phase 1 đinh ba tạo sóng; Phase 2 gọi 2 Armored Crab; Phase 3 tạo xoáy nước bao quanh đấu trường.
- **Main quest theme:** Khôi phục nhịp Tideheart, làm sạch thủy triều đen, tìm con đường tới Coral Crown.
- **Exploration mechanics:** Bơi theo dòng chảy nước; đóng/mở van áp suất; thắp đèn sinh học soi đường; dùng vỏ sò làm bệ nâng.
- **Level progression range:** Lv 201–205.
- **Instance connections:** `inst_f041_city_01` ↔ `inst_f041_outskirts_01` ↔ `inst_f041_dungeon_{runId}` → `inst_f041_boss_{runId}`; `inst_f041_village_coralia_01`, `inst_f041_village_tidereach_01`, `inst_f041_secret_tideheart_vault_01`; quay lại `inst_f040_city_01` qua Tide Descent.
- **Secret content:** **Tideheart Vault** (`inst_f041_secret_tideheart_vault_01`) dưới vòm trung tâm — nơi lưu giữ ký ức nước và bản đồ Abyssal.
- **Visual uniqueness rules:** Mọi cảnh phải ở dưới nước với mái vòm áp suất và ánh sáng sinh học xanh lam-tím; kiến trúc san hô/vỏ sò; cấm bầu trời khô và cát sa mạc.

### 042 — Coral Crown

- **Floor ID / Floor Name / Region ID:** `floor_42` · **Coral Crown** · `region_05_abyssal`
- **World identity:** Thành phố cung điện san hô khổng lồ với những tháp san hô đỏ-hồng, cầu san hô và cung điện hình vương miện.
- **Lore summary:** Coral Crown được xây từ những rạn san hô sống lâu đời nhất đại dương, nơi các Coral Priestess giữ nhịp sống của rạn. Một bệnh san hô trắng đang lan nhanh và biến san hô thành đá chết, khiến thành phố mất dần ánh sáng.
- **Central city:** **Coral Crown** — thành phố san hô khổng lồ với cung điện vương miện và các khu vườn san hô sống.
- **City architecture:** San hô đỏ-hồng-trắng, mái vòm vỏ sò, tháp san hô xoắn, cầu san hô tự nhiên, cửa hang san hô, đèn sinh học hồng-vàng; các tòa nhà như hoa san hô nở.
- **City districts:** Central Plaza (Crown Ring), Royal District (Coral Palace), Residential District (Reef Row), Commercial District (Pearl & Coral Market), Industrial District (Coral Shaping Works), Administrative District (Coral Council), Temple District (Reef Shrine).
- **Main landmark:** **The Coral Crown Palace** — cung điện hình vương miện san hô cao 120 m, đỉnh có 7 ngọn tháp san hô phát sáng.
- **Terrain:** Rạn san hô lớn, đỉnh san hô, hang nước, bãi cát trắng, rãnh san hô.
- **Climate:** Nước ấm áp, dòng chảy nhẹ, ánh sáng lọc qua mặt nước.
- **Lighting:** Sinh học hồng-cam, tia nắng xanh lọt qua rạn, đèn san hô phát quang.
- **Color palette:** San hô hồng `#F06A8A`, san hô đỏ `#D8404A`, xanh nước `#2E8CA8`, trắng vỏ `#F8F4EE`, vàng sinh học `#F2C86A`.
- **Civilization:** Coral Priestess và thợ tạo san hô; xã hội mẫu hệ gắn với rạn, đứng đầu bởi Coral Matriarch.
- **Culture:** Lễ Coral Bloom, ghép san hô cầu mùa, hát rạn, chăm vườn san hô.
- **Wildlife:** Coral Dragonet, Reef Turtle, Clown Fish Spirit, Anemone Lurker, Seahorse Knight.
- **Wilderness areas:** **Coral Maze** (mê cung san hô); **Rose Reef** (rạn hồng); **White Reef** (rạn bạch hóa).
- **Optional villages:** **Madrepora** (`inst_f042_village_madrepora_01`, làng san hô); **Polyp** (`inst_f042_village_polyp_01`, làng polyp).
- **Dungeon concept:** **The Coral Throne** — cung điện san hô ngầm với hành lang san hô sống, cửa khóa bằng polyp phát sáng và bẫy gai san hô.
- **Dungeon instance:** `mapId: f042_coral_crown_dungeon`; `instanceKey: inst_f042_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f042_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Corallia, the Coral Queen** — nữ hoàng san hô với vương miện san hô đỏ và gậy san hô.
- **Boss design:** Cao 3,8 m, thân san hô đỏ-hồng, tóc san hô dài; Phase 1 gậy san hô quét; Phase 2 triệu hồi 3 Clown Fish Spirit; Phase 3 tạo vòng gai san hô thu nhỏ.
- **Main quest theme:** Chữa bệnh san hô trắng, cứu vườn san hô thiêng, tìm ngọc san hô dẫn tới Pearl Abyss.
- **Exploration mechanics:** Ghép mảnh san hô để mở cầu; bơi qua hang san hô; dùng đèn sinh học hồng soi polyp; trồng san hô kích hoạt bệ.
- **Level progression range:** Lv 206–210.
- **Instance connections:** `inst_f042_city_01` ↔ `inst_f042_outskirts_01` ↔ `inst_f042_dungeon_{runId}` → `inst_f042_boss_{runId}`; `inst_f042_village_madrepora_01`, `inst_f042_village_polyp_01`, `inst_f042_secret_coral_heart_01`.
- **Secret content:** **Coral Heart** (`inst_f042_secret_coral_heart_01`) dưới Coral Crown Palace — san hô mẹ nguyên thủy và bản đồ Abyssal.
- **Visual uniqueness rules:** San hô đỏ-hồng sống phải chiếm phần lớn cảnh vật; kiến trúc hữu cơ dạng vương miện/hoa; cấm đá đen gothic hay cát sa mạc.

### 043 — Pearl Abyss

- **Floor ID / Floor Name / Region ID:** `floor_43` · **Pearl Abyss** · `region_05_abyssal`
- **World identity:** Thành phố phát sáng ngọc trai với những mái vòm ngọc trai khổng lồ, đường phố lát xà cừ và vực sâu phát sáng dịu.
- **Lore summary:** Pearl Abyss nằm trên miệng một vực thẳm ngọc trai, nơi những con trai khổng lồ cổ đại tạo ra ánh sáng cho cả vùng biển sâu. Một kẻ săn ngọc trai đen đang phá vỡ vỏ trai để lấy Pearl Core, làm vực sâu sụp đổ.
- **Central city:** **Pearl Abyss** — thành phố ngọc trai quanh vực thẳm, các tòa nhà vỏ trai và cầu xà cừ nối các mỏm đá.
- **City architecture:** Vỏ trai trắng-xà cừ, mái vòm ngọc trai, cầu xà cừ cong, tháp tròn phát sáng, cửa vỏ sò, đèn ngọc trai trắng; mặt đường xà cừ óng ánh.
- **City districts:** Central Plaza (Pearl Rim), Residential District (Shell Terrace), Commercial District (Pearl Market), Industrial District (Pearl Diving Guild), Administrative District (Abyss Council), Deep Gate.
- **Main landmark:** **The Great Pearl** — viên ngọc trai khổng lồ đường kính 60 m lơ lửng trên vực thẳm, phát sáng trắng-xà cừ.
- **Terrain:** Vực thẳm sâu, rạn vỏ trai, đồng bằng xà cừ, hang ngọc, dòng nước xoáy.
- **Climate:** Nước lạnh sâu, áp suất cao, ánh sáng dịu.
- **Lighting:** Ánh ngọc trai trắng-xà cừ dịu, phản chiếu óng ánh, vực sâu tối dần.
- **Color palette:** Trắng ngọc trai `#F4F0F8`, xà cừ hồng `#E8B8C8`, xà cừ xanh `#B8D8E8`, xanh sâu `#102A44`, tím ngọc `#6A4E8C`.
- **Civilization:** Thợ lặn ngọc trai và tu sĩ ngọc; xã hội thợ thủ công tinh xảo, đứng đầu bởi Pearl Warden.
- **Culture:** Lễ Pearl Abyss, thi lặn ngọc, hát xà cừ, kể chuyện trai khổng lồ.
- **Wildlife:** Giant Clam, Pearl Jelly, Abyss Ray, Shell Crab, Luminous Eel.
- **Wilderness areas:** **Pearl Trench** (rãnh ngọc); **Shell Fields** (đồng vỏ trai); **Abyss Rim** (vành vực).
- **Optional villages:** **Nacre** (`inst_f043_village_nacre_01`, làng xà cừ); **Margarita** (`inst_f043_village_margarita_01`, làng ngọc).
- **Dungeon concept:** **The Pearl Cavern** — hang ngọc trai ngầm dưới vực, phòng vỏ trai khổng lồ, cầu xà cừ, bẫy dòng xoáy và phòng Pearl Core.
- **Dungeon instance:** `mapId: f043_pearl_abyss_dungeon`; `instanceKey: inst_f043_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f043_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Margaros, the Pearl Leviathan** — trai khổng lồ sống với xúc tu ngọc trai.
- **Boss design:** Dài 12 m, vỏ trai trắng-xà cừ, xúc tu phát sáng; Phase 1 đóng vỏ chặn đòn, mở vỏ phun tia ngọc; Phase 2 gọi 3 Pearl Jelly; Phase 3 tạo vực xoáy nhỏ.
- **Main quest theme:** Cứu vực ngọc trai khỏi sụp đổ, đánh bại Margaros, thu hồi Pearl Core dẫn tới Tidemourn.
- **Exploration mechanics:** Lặn sâu theo bong bóng khí; mở vỏ trai bằng đèn ngọc; đi cầu xà cừ; tránh dòng xoáy theo chu kỳ.
- **Level progression range:** Lv 211–215.
- **Instance connections:** `inst_f043_city_01` ↔ `inst_f043_outskirts_01` ↔ `inst_f043_dungeon_{runId}` → `inst_f043_boss_{runId}`; `inst_f043_village_nacre_01`, `inst_f043_village_margarita_01`, `inst_f043_secret_pearl_vault_01`.
- **Secret content:** **Pearl Vault** (`inst_f043_secret_pearl_vault_01`) dưới Great Pearl — ngọc trai nguyên thủy và bản đồ Abyssal.
- **Visual uniqueness rules:** Mọi cảnh có ngọc trai/xà cừ phát sáng và vực sâu; kiến trúc vỏ trai trắng óng ánh; cấm tông đỏ-hồng san hô rực hay sa mạc.

### 044 — Tidemourn

- **Floor ID / Floor Name / Region ID:** `floor_44` · **Tidemourn** · `region_05_abyssal`
- **World identity:** Thành phố cảng chìm với những con tàu đắm phủ rong, cầu tàu gãy và những ngọn hải đăng dưới nước vẫn quét sáng.
- **Lore summary:** Tidemourn từng là hải cảng trên mặt biển của Abyssal Kingdom trước khi một trận đại hồng thủy nhấn chìm cả thành phố. Những thủy thủ ma vẫn tuần tra cảng, và hải đăng chính đang phát tín hiệu gọi tàu ma từ khắp đại dương.
- **Central city:** **Tidemourn** — thành phố cảng chìm với các cầu tàu, kho hàng và hải đăng dưới nước.
- **City architecture:** Đá xanh phủ rong, gỗ tàu đắm, cầu tàu gãy, hải đăng thủy tinh, mái vòm áp suất cũ, dây xích neo khổng lồ, đèn hải đăng xanh.
- **City districts:** Central Plaza (Anchor Plaza), Residential District (Drowned Row), Commercial District (Wreck Market), Industrial District (Shipyard Ruins), Administrative District (Harbor Keep), Lighthouse Point.
- **Main landmark:** **The Drowned Lighthouse** — hải đăng thủy tinh cao 80 m dưới nước, ngọn đèn xanh vẫn quét qua các xác tàu.
- **Terrain:** Cảng chìm, xác tàu, rạn đá, bãi cát bùn, hang biển.
- **Climate:** Nước lạnh xanh, dòng chảy cảng, sương nước.
- **Lighting:** Xanh lục rong biển, đèn hải đăng xanh quét, ánh sáng mờ từ mặt nước.
- **Color palette:** Xanh rong `#2E5A4A`, xanh nước `#1E4A6A`, nâu gỗ mục `#4A3A2A`, trắng xương `#D8D4C8`, vàng hải đăng `#E8C86A`.
- **Civilization:** Thủy thủ ma, thợ lặn kho báu và dân cảng chìm; Hội đồng Harbor cố gắng duy trì trật tự.
- **Culture:** Lễ Tidemourn Bell, thả vòng hoa tưởng niệm tàu chìm, kể chuyện hải tặc, hát thủy thủ.
- **Wildlife:** Drowned Sailor (undead), Shipwreck Crab, Ghost Eel, Anchor Shark, Lantern Fish.
- **Wilderness areas:** **Wreck Field** (bãi xác tàu); **Mourning Bay** (vịnh than khóc); **Sunken Reef** (rạn chìm).
- **Optional villages:** **Portgrave** (`inst_f044_village_portgrave_01`, làng cảng chìm); **Bellbuoy** (`inst_f044_village_bellbuoy_01`, làng phao chuông).
- **Dungeon concept:** **The Drowned Harbor** — cảng ngầm với xác tàu lớn, khoang tàu, cầu dây neo, bẫy lưới sắt và phòng thuyền trưởng.
- **Dungeon instance:** `mapId: f044_tidemourn_dungeon`; `instanceKey: inst_f044_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f044_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Admiral Thalassa, the Drowned Captain** — thuyền trưởng ma nữ với mỏ neo khổng lồ.
- **Boss design:** Cao 3,8 m, áo khoác hải quân xanh rêu, mỏ neo xích; Phase 1 quét mỏ neo; Phase 2 gọi 2 Drowned Sailor; Phase 3 triệu hồi xoáy nước và súng đại bác.
- **Main quest theme:** Làm dịu thủy thủ ma, tắt tín hiệu hải đăng gọi tàu ma, tìm la bàn cổ dẫn tới Leviathan's Rest.
- **Exploration mechanics:** Bơi qua xác tàu; kéo xích neo để mở cổng; thắp đèn hải đăng phụ; tránh lưới sắt.
- **Level progression range:** Lv 216–220.
- **Instance connections:** `inst_f044_city_01` ↔ `inst_f044_outskirts_01` ↔ `inst_f044_dungeon_{runId}` → `inst_f044_boss_{runId}`; `inst_f044_village_portgrave_01`, `inst_f044_village_bellbuoy_01`, `inst_f044_secret_captains_cabin_01`.
- **Secret content:** **Captain's Cabin** (`inst_f044_secret_captains_cabin_01`) trong xác tàu lớn nhất — la bàn cổ và bản đồ tới Leviathan's Rest.
- **Visual uniqueness rules:** Xác tàu, cầu tàu gãy và hải đăng dưới nước phải hiện diện; tông xanh rong + gỗ mục; cấm san hô hồng rực hay cung điện ngọc.

### 045 — Leviathan's Rest

- **Floor ID / Floor Name / Region ID:** `floor_45` · **Leviathan's Rest** · `region_05_abyssal`
- **World identity:** Thành phố phế tích thủy sinh khổng lồ dựng trên bộ xương Leviathan cổ đại với cột sống như núi và xương sườn như mái vòm.
- **Lore summary:** Leviathan's Rest được xây trên xác của Leviathan đầu tiên — con thú khổng lồ từng giữ đại dương cân bằng. Các thợ xương và tu sĩ biển sống trong hốc xương, nhưng linh hồn Leviathan đang thức giấc vì bộ xương bị khai thác quá mức.
- **Central city:** **Leviathan's Rest** — thành phố phế tích trên bộ xương Leviathan, nhà cửa trong hốc xương và tháp xương.
- **City architecture:** Xương trắng khổng lồ, vỏ sò, san hô mọc trên xương, mái vòm xương sườn, cầu xương, tháp xương sống, đèn sinh học xanh lục; các công trình khoét vào đốt sống.
- **City districts:** Central Plaza (Rib Plaza), Residential District (Marrow Row), Commercial District (Bone Market), Industrial District (Bone Shaping Works), Administrative District (Leviathan Hall), Temple District (Spine Shrine).
- **Main landmark:** **The Leviathan Spine** — cột sống khổng lồ dài 400 m vươn cao khỏi đáy biển, mỗi đốt xương là một tòa tháp.
- **Terrain:** Bộ xương Leviathan khổng lồ, đồng bằng xương, rạn san hô, hang sâu, dòng chảy mạnh.
- **Climate:** Nước sâu lạnh, dòng chảy xoáy quanh xương, sương nước.
- **Lighting:** Sinh học xanh lục-vàng từ rong trên xương, ánh sáng mờ, đèn xương.
- **Color palette:** Trắng xương `#E8E4D8`, xanh rêu `#3E6A4A`, xanh biển `#1A3A54`, vàng lưu huỳnh `#C8B04A`, tím sâu `#4A2E5E`.
- **Civilization:** Thợ xương, tu sĩ Leviathan và dân chài xương; xã hội tôn thờ Leviathan, đứng đầu bởi Bone Priest.
- **Culture:** Lễ Leviathan Rest, hát xương, chạm khắc xương, kể chuyện thú khổng lồ.
- **Wildlife:** Bone Eel, Rib Crab, Leviathan Remora, Marrow Worm, Skeleton Fish.
- **Wilderness areas:** **Ribcage Caverns** (hang lồng ngực); **Spine Ridge** (sống xương); **Tail Abyss** (vực đuôi).
- **Optional villages:** **Ossea** (`inst_f045_village_ossea_01`, làng thợ xương); **Marrow** (`inst_f045_village_marrow_01`, làng tủy).
- **Dungeon concept:** **The Leviathan Heart** — hang ngực Leviathan với trái tim hóa thạch, cầu xương sườn, bẫy xương sắc và phòng linh hồn Leviathan.
- **Dungeon instance:** `mapId: f045_leviathans_rest_dungeon`; `instanceKey: inst_f045_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f045_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Leviathan, the Ancient Bone Lord** — linh hồn Leviathan trong bộ xương khổng lồ.
- **Boss design:** Dài 18 m, đầu xương khổng lồ, thân rỗng phát sáng xanh; Phase 1 cắn và quét đuôi xương; Phase 2 gọi 2 Bone Eel; Phase 3 tạo xoáy nước hút vào lồng ngực.
- **Main quest theme:** Làm dịu linh hồn Leviathan, ngăn khai thác xương bất hợp pháp, tìm xương nguyên thủy dẫn tới Saltspire.
- **Exploration mechanics:** Bơi qua lồng ngực xương; đi cầu xương sườn; dùng đèn xanh soi hang tủy; kích hoạt đốt sống mở cửa.
- **Level progression range:** Lv 221–225.
- **Instance connections:** `inst_f045_city_01` ↔ `inst_f045_outskirts_01` ↔ `inst_f045_dungeon_{runId}` → `inst_f045_boss_{runId}`; `inst_f045_village_ossea_01`, `inst_f045_village_marrow_01`, `inst_f045_secret_leviathan_heart_01`.
- **Secret content:** **Leviathan Heart** (`inst_f045_secret_leviathan_heart_01`) trong lồng ngực — trái tim hóa thạch và bản đồ Abyssal.
- **Visual uniqueness rules:** Xương Leviathan trắng khổng lồ là motif chính, mọi công trình xây trong/trên xương; tông trắng-xanh rêu; cấm cung điện vàng hay cây xanh.

### 046 — Saltspire

- **Floor ID / Floor Name / Region ID:** `floor_46` · **Saltspire** · `region_05_abyssal`
- **World identity:** Pháo đài tinh thể muối với những tháp muối trắng phát sáng, tường muối sắc và cánh cổng muối khổng lồ dưới đáy biển.
- **Lore summary:** Saltspire được xây từ tinh thể muối cổ kết tinh dưới áp suất sâu, nơi các Salt Wardens canh giữ trục muối giữ cân bằng mặn của đại dương. Một sinh vật muối khổng lồ đang ăn mòn trục và làm nước biển mất dần độ mặn.
- **Central city:** **Saltspire** — pháo đài-thành phố bằng tinh thể muối trắng-xanh, các tháp muối nhọn vươn cao.
- **City architecture:** Tinh thể muối trắng-xanh, mái vòm muối, tháp muối sắc nhọn, cầu muối trong, cửa hang muối, đèn tinh thể xanh; tường thành muối cao 20 m.
- **City districts:** Central Plaza (Salt Court), Residential District (Crystal Row), Commercial District (Salt Market), Industrial District (Salt Crystal Works), Administrative District (Saltspire Keep), Outer Gate.
- **Main landmark:** **The Great Salt Spire** — tháp tinh thể muối cao 160 m, phát sáng trắng-xanh và phản chiếu dòng nước.
- **Terrain:** Rừng tinh thể muối, thung lũng muối, hang muối, đồng bằng mặn, vực nước.
- **Climate:** Nước lạnh mặn, áp suất cao, dòng chảy mạnh.
- **Lighting:** Tinh thể muối phát sáng trắng-xanh, phản chiếu lung linh, đèn tinh thể xanh.
- **Color palette:** Trắng muối `#F4F8F8`, xanh băng `#A8D8E0`, xanh biển `#1E5A7A`, bạc `#C8D0D8`, xám đá `#5A6A70`.
- **Civilization:** Salt Wardens và thợ tinh thể muối; kỷ luật quân sự, đứng đầu bởi Salt Marshal.
- **Culture:** Lễ Saltspire Watch, thi khắc tinh thể muối, thề trước trục muối, hát biển mặn.
- **Wildlife:** Salt Golem, Crystal Crab, Brine Serpent, Salt Moth, Abyss Seal.
- **Wilderness areas:** **Salt Crystal Forest** (rừng tinh thể muối); **Brine Valley** (thung lũng mặn); **White Abyss** (vực trắng).
- **Optional villages:** **Salina** (`inst_f046_village_salina_01`, làng muối); **Halite** (`inst_f046_village_halite_01`, làng tinh thể).
- **Dungeon concept:** **The Salt Crystal Caverns** — hang tinh thể muối với cầu trong suốt, cột muối, bẫy tinh thể sắc và phòng trục muối.
- **Dungeon instance:** `mapId: f046_saltspire_dungeon`; `instanceKey: inst_f046_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f046_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Halithor, the Salt Warden** — người khổng lồ tinh thể muối với khiên muối.
- **Boss design:** Cao 4,5 m, thân tinh thể trắng-xanh; Phase 1 đập khiên tạo sóng muối; Phase 2 tạo cột muối nhọn từ sàn; Phase 3 vỡ thành nhiều mảnh tinh thể bay.
- **Main quest theme:** Bảo vệ trục muối, đánh bại Halithor, tìm tinh thể muối nguyên thủy dẫn tới Trenchlight.
- **Exploration mechanics:** Đi cầu muối trong suốt; đập tinh thể mở cửa; tránh vùng nước mặn ăn mòn; dùng tinh thể muối hội tụ ánh sáng.
- **Level progression range:** Lv 226–230.
- **Instance connections:** `inst_f046_city_01` ↔ `inst_f046_outskirts_01` ↔ `inst_f046_dungeon_{runId}` → `inst_f046_boss_{runId}`; `inst_f046_village_salina_01`, `inst_f046_village_halite_01`, `inst_f046_secret_salt_core_01`.
- **Secret content:** **Salt Core** (`inst_f046_secret_salt_core_01`) dưới Great Salt Spire — tinh thể muối nguyên thủy và bản đồ Abyssal.
- **Visual uniqueness rules:** Tinh thể muối trắng-xanh sắc nhọn là bộ nhận diện; kiến trúc muối pha lê; cấm san hô hồng hay xương động vật.

### 047 — Trenchlight

- **Floor ID / Floor Name / Region ID:** `floor_47` · **Trenchlight** · `region_05_abyssal`
- **World identity:** Khu định cư sâu trong rãnh đại dương với những đốm sáng sinh học xanh tím, nhà vỏ áp suất và cầu dây treo qua vực tối.
- **Lore summary:** Trenchlight nằm sâu nhất trong Abyssal Kingdom, nơi ánh sáng mặt trời không bao giờ chạm tới. Dân chúng sống nhờ năng lượng sinh học từ những sinh vật phát quang, nhưng một bóng tối cổ đại đang nuốt dần ánh sáng trong rãnh.
- **Central city:** **Trenchlight** — thành phố nhỏ trong rãnh sâu, các mái vòm áp suất nối bằng cầu dây và tháp đèn sinh học.
- **City architecture:** Vỏ áp suất đen, khung san hô đen, tháp đèn sinh học, cầu dây, nhà hình cầu phát sáng, đường hầm thủy tinh; đèn sinh học xanh tím-tím hồng.
- **City districts:** Central Plaza (Lightwell), Residential District (Deep Row), Commercial District (Glow Market), Industrial District (Bio-Lamp Works), Administrative District (Trench Hall), Abyss Gate.
- **Main landmark:** **The Trenchlight Well** — giếng sáng sinh học khổng lồ phát ra chùm sáng xanh tím chiếu khắp rãnh.
- **Terrain:** Rãnh đại dương sâu, vách đá đen, rừng sinh vật phát quang, hang tối, suối nước nóng ngầm.
- **Climate:** Áp suất cực cao, nước lạnh đen, dòng chảy chậm.
- **Lighting:** Sinh học xanh tím-hồng, đèn sinh học, bóng tối dày bao quanh.
- **Color palette:** Đen rãnh `#0A1420`, xanh sinh học `#2EE8C8`, tím phát quang `#6A4EE8`, hồng sinh học `#E85AA8`, xám đá `#2A3A44`.
- **Civilization:** Dân rãnh sâu và tu sĩ ánh sáng; xã hội thích nghi bóng tối, luật "không tắt đèn tuần tra".
- **Culture:** Lễ Trenchlight, thả đèn sinh học, hát trong bóng tối, kể chuyện ánh sáng đầu tiên.
- **Wildlife:** Anglerfish Leviathan (non), Glow Squid, Trench Eel, Bioluminescent Worm, Shadow Ray.
- **Wilderness areas:** **Deep Trench** (rãnh sâu); **Glow Forest** (rừng phát quang); **Black Abyss** (vực đen).
- **Optional villages:** **Lumen Deep** (`inst_f047_village_lumendeep_01`, làng ánh sáng); **Noctis Trench** (`inst_f047_village_noctistrench_01`, làng tối).
- **Dungeon concept:** **The Abyssal Caverns** — hang rãnh sâu với phòng tối hoàn toàn, đèn sinh học dẫn đường, bẫy áp suất và phòng sinh vật cổ.
- **Dungeon instance:** `mapId: f047_trenchlight_dungeon`; `instanceKey: inst_f047_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f047_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Lumivore, the Trench Devourer** — quái vật rãnh sâu khổng lồ với miệng phát sáng và xúc tu đen.
- **Boss design:** Dài 10 m, thân đen với các đốm sáng xanh tím; Phase 1 phóng xúc tu và bắn mực đen; Phase 2 tắt đèn đấu trường, chỉ lộ miệng sáng; Phase 3 hút ánh sáng tạo vùng tối gây sát thương.
- **Main quest theme:** Khôi phục ánh sáng Trenchlight, tiêu diệt Lumivore, tìm đường tới Siren's Veil.
- **Exploration mechanics:** Mang đèn sinh học để thấy đường; kích hoạt sinh vật phát quang mở cửa; tránh vùng tối tuyệt đối; bơi theo dòng nước ấm.
- **Level progression range:** Lv 231–235.
- **Instance connections:** `inst_f047_city_01` ↔ `inst_f047_outskirts_01` ↔ `inst_f047_dungeon_{runId}` → `inst_f047_boss_{runId}`; `inst_f047_village_lumendeep_01`, `inst_f047_village_noctistrench_01`, `inst_f047_secret_first_light_01`.
- **Secret content:** **First Light Shrine** (`inst_f047_secret_first_light_01`) dưới Trenchlight Well — ngọn đèn sinh học nguyên thủy và bản đồ Abyssal.
- **Visual uniqueness rules:** Tối là chủ đạo với điểm sáng sinh học xanh tím-hồng; mọi cảnh phải có yếu tố phát quang; cấm ánh nắng mặt trời và kiến trúc vàng trắng.

### 048 — Siren's Veil

- **Floor ID / Floor Name / Region ID:** `floor_48` · **Siren's Veil** · `region_05_abyssal`
- **World identity:** Thành phố ven biển phát quang sinh học với những màn sáng xanh-hồng lơ lửng, hang siren và rạn san hô pha lê.
- **Lore summary:** Siren's Veil là thành phố ven biển nơi các Siren dùng tiếng hát để dệt màn sáng sinh học che chở vùng biển. Một Siren trưởng đã bán giọng hát của mình cho bóng tối để đổi lấy quyền lực, khiến màn sáng suy yếu và tàu bè mất phương hướng.
- **Central city:** **Siren's Veil** — thành phố ven biển phát sáng với các tháp đá san hô và màn sáng sinh học bao quanh.
- **City architecture:** Đá san hô đen, mái vòm vỏ sò phát quang, tháp hát, cầu ánh sáng, hang siren, đèn sinh học xanh-hồng; tường phủ rong phát quang.
- **City districts:** Central Plaza (Song Plaza), Residential District (Siren Row), Commercial District (Pearl & Song Market), Industrial District (Glow Loom Works), Administrative District (Veil Court), Harbor Gate.
- **Main landmark:** **The Siren's Veil** — màn sáng sinh học khổng lồ cao 200 m lơ lửng trên vịnh, đổi màu theo tiếng hát.
- **Terrain:** Vịnh biển pha lê, hang siren, rạn san hô phát quang, bãi cát trắng, vách đá ven biển.
- **Climate:** Nước ấm dịu, gió biển nhẹ, sương sáng sinh học.
- **Lighting:** Sinh học xanh-hồng-tím, màn sáng lơ lửng, ánh trăng phản chiếu.
- **Color palette:** Xanh sinh học `#3EE8D8`, hồng san hô `#F06AA8`, tím siren `#8A4EE8`, trắng vỏ `#F8F4F0`, xanh biển `#1E5A7A`.
- **Civilization:** Các Siren, thợ dệt ánh sáng và ngư dân ven biển; Hội đồng Siren điều hành lễ hát.
- **Culture:** Lễ Veil Song, thi hát siren, dệt màn sáng, kể chuyện biển cả.
- **Wildlife:** Siren, Glow Jelly, Veil Ray, Song Fish, Pearl Crab.
- **Wilderness areas:** **Siren's Cove** (vịnh siren); **Glow Reef** (rạn phát quang); **Moonlit Shore** (bờ trăng).
- **Optional villages:** **Cantus** (`inst_f048_village_cantus_01`, làng hát); **Lumira** (`inst_f048_village_lumira_01`, làng ánh sáng).
- **Dungeon concept:** **The Siren's Grotto** — hang siren ngầm với màn sáng dẫn đường, bẫy tiếng hát gây mê và phòng Siren trưởng.
- **Dungeon instance:** `mapId: f048_sirens_veil_dungeon`; `instanceKey: inst_f048_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f048_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Melusine, the Veil Siren** — nữ hoàng siren với đuôi phát sáng và màn sáng hát.
- **Boss design:** Cao 3,5 m, đuôi xanh-hồng phát sáng, màn sáng quanh thân; Phase 1 sóng âm và màn sáng; Phase 2 hát gây mê, người chơi phải phá tinh thể âm thanh; Phase 3 triệu hồi 2 Veil Ray.
- **Main quest theme:** Khôi phục màn sáng Siren's Veil, giải thoát giọng hát bị đánh cắp, tìm đường tới Drowned Archive.
- **Exploration mechanics:** Đi thuyền nhỏ qua vịnh; dùng đèn sinh học soi hang; giải đố nốt nhạc để mở cửa; tránh vùng tiếng hát gây mê.
- **Level progression range:** Lv 236–240.
- **Instance connections:** `inst_f048_city_01` ↔ `inst_f048_outskirts_01` ↔ `inst_f048_dungeon_{runId}` → `inst_f048_boss_{runId}`; `inst_f048_village_cantus_01`, `inst_f048_village_lumira_01`, `inst_f048_secret_siren_heart_01`.
- **Secret content:** **Siren Heart** (`inst_f048_secret_siren_heart_01`) dưới Siren's Grotto — viên ngọc giọng hát nguyên thủy và bản đồ Abyssal.
- **Visual uniqueness rules:** Màn sáng sinh học nhiều màu và kiến trúc vỏ sò phát quang là bắt buộc; tông xanh-hồng-tím; cấm ánh sáng khô và đá đen núi lửa.

### 049 — Drowned Archive

- **Floor ID / Floor Name / Region ID:** `floor_49` · **Drowned Archive** · `region_05_abyssal`
- **World identity:** Thư viện cổ chìm dưới biển với những tháp sách đá khổng lồ, kệ sách san hô và những trang giấy phát sáng trong nước.
- **Lore summary:** Drowned Archive là thư viện lưu giữ toàn bộ lịch sử Abyssal Kingdom và những ghi chép về First Architects. Một Ink Leviathan sống trong thư viện đang nuốt chữ nghĩa, khiến ký ức của cả vùng biển phai nhạt.
- **Central city:** **Drowned Archive** — thành phố thư viện chìm với các tháp đá tròn, mái vòm sách và cầu đá nối các tầng.
- **City architecture:** Đá xanh phủ rong, tháp tròn nhiều tầng, kệ sách đá khổng lồ, mái vòm kính chìm, cầu đá, đèn mực xanh; hành lang dài như giá sách.
- **City districts:** Central Plaza (Reading Hall), Residential District (Scribe Row), Commercial District (Ink Market), Industrial District (Scriptorium), Administrative District (Archive Council), Deep Stacks.
- **Main landmark:** **The Great Stack** — tháp thư viện cao 180 m chứa hàng triệu cuốn sách đá, phát sáng xanh mực.
- **Terrain:** Thư viện chìm, hang đá, rạn san hô, rãnh nước, đồng bằng giấy đá.
- **Climate:** Nước lạnh yên ả, dòng chảy nhẹ, ánh sáng mờ.
- **Lighting:** Xanh mực phát sáng, đèn mực, tia sáng lọc qua mái vòm kính.
- **Color palette:** Xanh mực `#1E3A5A`, xanh rong `#3E6A5A`, vàng giấy `#D8C89A`, trắng đá `#D8E0E0`, tím mực `#5A3E7A`.
- **Civilization:** Tu sĩ thư viện, thợ chép sách và nhà lưu trữ; Hội đồng Archive bảo vệ tri thức.
- **Culture:** Lễ Drowned Archive, đọc sách dưới nước, thi chép kinh, kể chuyện lịch sử biển.
- **Wildlife:** Ink Spirit, Book Fish, Archive Crab, Quill Eel, Memory Jelly.
- **Wilderness areas:** **Sunken Stacks** (kệ sách chìm); **Ink Trench** (rãnh mực); **Coral Library** (thư viện san hô).
- **Optional villages:** **Scripta** (`inst_f049_village_scripta_01`, làng chép sách); **Folio** (`inst_f049_village_folio_01`, làng giấy đá).
- **Dungeon concept:** **The Forbidden Stacks** — tầng sách cấm với mê cung kệ sách, bẫy chữ sống, cửa khóa bằng câu đố và phòng Ink Leviathan.
- **Dungeon instance:** `mapId: f049_drowned_archive_dungeon`; `instanceKey: inst_f049_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f049_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Inkathor, the Ink Leviathan** — quái vật mực khổng lồ với xúc tu chữ viết.
- **Boss design:** Dài 12 m, thân mực đen-xanh, xúc tu chứa chữ phát sáng; Phase 1 quét xúc tu; Phase 2 xóa ký ức người chơi (làm mờ UI tạm thời); Phase 3 phun mực đen che sàn.
- **Main quest theme:** Cứu tri thức khỏi Inkathor, tìm ghi chép về The Unmaking, mở đường tới Abyssal Throne.
- **Exploration mechanics:** Đọc sách đá để mở cửa; dùng đèn mực soi chữ ẩn; giải đố câu hỏi lịch sử; đi cầu đá qua kệ sách.
- **Level progression range:** Lv 241–245.
- **Instance connections:** `inst_f049_city_01` ↔ `inst_f049_outskirts_01` ↔ `inst_f049_dungeon_{runId}` → `inst_f049_boss_{runId}`; `inst_f049_village_scripta_01`, `inst_f049_village_folio_01`, `inst_f049_secret_origin_scroll_01`.
- **Secret content:** **Origin Scroll Vault** (`inst_f049_secret_origin_scroll_01`) dưới Great Stack — cuộn giấy ghi nguồn gốc 100 Floor.
- **Visual uniqueness rules:** Kệ sách đá, tháp thư viện và mực phát sáng là bộ nhận diện; tông xanh mực-vàng giấy; cấm cung điện vàng hay núi lửa.

### 050 — Abyssal Throne

- **Floor ID / Floor Name / Region ID:** `floor_50` · **Abyssal Throne** · `region_05_abyssal`
- **World identity:** Cung điện đáy biển tối cao của Abyssal Kingdom với ngai san hô đen, mái vòm áp suất khổng lồ và cổng lên Celestia.
- **Lore summary:** Abyssal Throne là đỉnh cao của vùng biển sâu — nơi Abyssal Sovereign ngồi trên ngai san hô đen, giữ Tideheart hoàn chỉnh. Khi người chơi đánh bại Sovereign, biển cả trở lại cân bằng và cổng nước xoáy mở lên Celestia, đồng thời tiết lộ rằng Abyssal Kingdom đã chôn giữ ký ức về trận Đại Lụt đầu tiên.
- **Central city:** **Abyssal Throne** — thủ đô đáy biển massive với cung điện san hô đen, ngai thủy triều và quảng trường vòng nước.
- **City architecture:** San hô đen ốp ngọc trai, mái vòm áp suất khổng lồ, tháp xoắn ốc đen, cầu thủy tinh, cung điện nhiều tầng, đèn sinh học xanh lam-vàng; các cửa hang hình vương miện.
- **City districts:** Central Plaza (Tide Ring), Royal District (Abyssal Palace), Residential District (Deep Row), Commercial District (Trench Market), Industrial District (Tide Works), Administrative District (Sovereign Council), Temple District (Deep Temple), Ascent Gate.
- **Main landmark:** **The Abyssal Throne** — ngai san hô đen khổng lồ trên đỉnh cung điện, phía sau là vòng xoáy nước xanh phát sáng.
- **Terrain:** Đồng bằng biển sâu, rãnh tối, rạn san hô đen, vực nước xoáy, hang thủy tinh.
- **Climate:** Áp suất cực sâu, nước lạnh xanh thẳm, dòng chảy xoáy quanh cung điện.
- **Lighting:** Sinh học xanh lam-vàng, vòng xoáy phát sáng, đèn ngọc trai; bóng tối sâu.
- **Color palette:** Xanh biển sâu `#0A2440`, san hô đen `#1A1A24`, xanh phát sáng `#2EE8E8`, vàng ngọc `#E8C86A`, tím biển `#4A2E7A`.
- **Civilization:** Triều đình Abyssal, Tide Regent và các tu sĩ biển; nơi hội tụ đại diện mọi vùng Region 5.
- **Culture:** Lễ Abyssal Throne, hát cá voi, nghi thức kế vị ngai, thề trước Tideheart.
- **Wildlife:** Abyssal Dragon, Tide Serpent, Giant Jelly, Armored Kraken, Deep Leviathan Whelp.
- **Wilderness areas:** **Trench Rim** (vành rãnh); **Dark Current Sea** (biển dòng tối); **Coral Abyss** (vực san hô).
- **Optional villages:** **Thalassa** (`inst_f050_village_thalassa_01`, làng biển sâu); **Nereia** (`inst_f050_village_nereia_01`, làng thủy triều).
- **Dungeon concept:** **The Abyssal Sanctum** — cung điện ngầm dưới ngai, gồm phòng thủy triều, hành lang san hô đen, bẫy áp suất và đấu trường ngai.
- **Dungeon instance:** `mapId: f050_abyssal_throne_dungeon`; `instanceKey: inst_f050_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f050_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f050_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Abyssal Sovereign, the Tide Monarch** — quốc vương biển sâu với giáp san hô đen và đinh ba thủy triều.
- **Boss design:** Cao 5 m, giáp san hô đen ốp ngọc trai, đinh ba xanh; Phase 1 đinh ba tạo sóng lớn; Phase 2 triệu hồi 2 Armored Kraken; Phase 3 mở vòng xoáy nước ngập sàn thu dần.
- **Main quest theme:** Đánh bại Abyssal Sovereign, tái cân bằng Tideheart, mở cổng lên Celestia và chuẩn bị cho bí mật tầng trời.
- **Exploration mechanics:** Điều khiển dòng chảy bằng van nước; đi cầu thủy tinh; kích hoạt đèn sinh học mở cổng; tránh vòng xoáy theo chu kỳ.
- **Level progression range:** Lv 246–250.
- **Instance connections:** `inst_f050_city_01` ↔ `inst_f050_outskirts_01` ↔ `inst_f050_dungeon_{runId}` → `inst_f050_boss_{runId}` → `inst_f050_raid_{runId}`; `inst_f050_village_thalassa_01`, `inst_f050_village_nereia_01`, `inst_f050_secret_tide_memory_01`; **Tide Ascension** → `inst_f051_city_01` (Floor 051 — Auralis).
- **Secret content:** **Tide Memory Vault** (`inst_f050_secret_tide_memory_01`) dưới Abyssal Throne — ký ức đại dương về The Unmaking và bản đồ 100 Floor.
- **Visual uniqueness rules:** San hô đen + ánh sinh học xanh lam-vàng + vòng xoáy nước là độc quyền; kiến trúc cung điện biển sâu; cấm bầu trời khô hay cát sa mạc.

---

## REGION 06 — CELESTIA (Floors 051–060)

### 051 — Auralis

- **Floor ID / Floor Name / Region ID:** `floor_51` · **Auralis** · `region_06_celestia`
- **World identity:** Thủ đô nổi trên biển mây với những đảo trắng-vàng, cầu ánh sáng và vòng vương miện trời khổng lồ bao quanh thành phố.
- **Lore summary:** Auralis là thủ đô của Celestia, nơi các Skyborn giữ Sky Anchor — mỏ neo ánh sáng giữ các đảo nổi không trôi dạt. Sau khi Sky Anchor nứt, các đảo bắt đầu va chạm và những sinh vật mây trở nên hung dữ.
- **Central city:** **Auralis** — thủ đô nổi quy mô massive trên nhiều đảo trắng-vàng nối nhau bằng cầu ánh sáng.
- **City architecture:** Đá cẩm thạch trắng ốp vàng, mái vòm thiên thể, tháp vàng mảnh, cầu ánh sáng, bến mây, đài thiên văn; cửa kính xanh sao, đèn lồng vàng.
- **City districts:** Central Plaza (Aether Ring), Royal District (Aural Palace), Residential District (Cloud Terraces), Commercial District (Sky Bazaar), Industrial District (Aether Works), Administrative District (Sky Council), Sky Docks.
- **Main landmark:** **The Auralis Sky Crown** — vòng vàng khổng lồ đường kính 200 m lơ lửng quanh thành phố, phát sáng dịu.
- **Terrain:** Đảo nổi, biển mây, đá trời, thác mây, vườn treo trên không.
- **Climate:** Cao nguyên trời mát trong, gió nhẹ, mây dưới chân.
- **Lighting:** Nắng vàng-trắng trong veo, ánh sáng xanh từ cầu, đèn vàng; bầu trời xanh sâu.
- **Color palette:** Vàng trời `#F2D06A`, trắng mây `#F8FAFC`, xanh trời `#4A9AD8`, tím oải hương `#A89AD8`, bạc `#C8D4E0`.
- **Civilization:** Skyborn và học giả thiên thể; xã hội thanh tao, điều hành bởi Sky Council và các Sky Captain.
- **Culture:** Lễ Auralis Sky Crown, thả đèn trời, thi cầu ánh sáng, hát gió tầng cao.
- **Wildlife:** Cloud Whale, Sky Manta, Aether Falcon, Cloud Sprite, Sky Dolphin.
- **Wilderness areas:** **Cloud Sea** (biển mây); **Floating Isles** (đảo nổi); **Sky Reef** (rạn trời).
- **Optional villages:** **Nimbula** (`inst_f051_village_nimbula_01`, làng mây); **Aeris** (`inst_f051_village_aeris_01`, làng cầu trời).
- **Dungeon concept:** **The Sky Anchor Vault** — kho neo trời dưới đảo chính, hành lang trọng lực, cầu ánh sáng và bẫy gió.
- **Dungeon instance:** `mapId: f051_auralis_dungeon`; `instanceKey: inst_f051_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f051_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Aurelia, the Sky Warden** — chiến binh có cánh ánh sáng và thương vàng.
- **Boss design:** Cao 3,8 m, giáp trắng-vàng, cánh ánh sáng; Phase 1 thương và cánh quang; Phase 2 tạo 3 cột sáng trên sàn; Phase 3 bay lên tạo vòng lông vũ ánh sáng.
- **Main quest theme:** Sửa Sky Anchor, cứu các đảo nổi khỏi va chạm, tìm đường tới Cloudrest.
- **Exploration mechanics:** Nhảy qua cầu ánh sáng; dùng luồng gió nâng; kích hoạt Sky Anchor để nâng đảo; đi bến mây.
- **Level progression range:** Lv 251–255.
- **Instance connections:** `inst_f051_city_01` ↔ `inst_f051_outskirts_01` ↔ `inst_f051_dungeon_{runId}` → `inst_f051_boss_{runId}`; `inst_f051_village_nimbula_01`, `inst_f051_village_aeris_01`, `inst_f051_secret_sky_anchor_core_01`; quay lại `inst_f050_city_01` qua Tide Ascension.
- **Secret content:** **Sky Anchor Core** (`inst_f051_secret_sky_anchor_core_01`) dưới đảo chính — lõi neo trời và bản đồ Celestia.
- **Visual uniqueness rules:** Đảo trắng-vàng trên biển mây + cầu ánh sáng là bộ nhận diện; cấm đất liền khô hay đại dương.

### 052 — Cloudrest

- **Floor ID / Floor Name / Region ID:** `floor_52` · **Cloudrest** · `region_06_celestia`
- **World identity:** Thành phố mây với những mái vòm trắng mềm, cầu vồng bắc qua mây và vườn treo lơ lửng trong hơi nước.
- **Lore summary:** Cloudrest được xây trên một tầng mây đặc cổ, nơi Sky Shepherds chăn những đàn cừu mây và dệt mưa. Một con thú mây khổng lồ đang mất kiểm soát và làm đảo lộn thời tiết của cả vùng trời.
- **Central city:** **Cloudrest** — thành phố mây trắng với các mái vòm mềm, cầu vồng và vườn treo.
- **City architecture:** Đá mây trắng, mái vòm bông mây, cầu vồng cong, tháp tròn mềm, vườn treo, đèn lồng trắng; các tòa nhà như đám mây đông cứng.
- **City districts:** Central Plaza (Cloud Court), Residential District (Mist Homes), Commercial District (Rainbow Market), Industrial District (Vapor Works), Administrative District (Cloud Hall), Sky Dock.
- **Main landmark:** **The Cloudrest Sanctuary** — ngôi đền trắng khổng lồ nằm trên một đám mây vĩnh cửu, đỉnh đền phát sáng bảy màu.
- **Terrain:** Tầng mây dày, thung lũng mưa, cầu vồng thường trực, đảo mây, thác mưa.
- **Climate:** Mát ẩm, mưa bụi nhẹ, cầu vồng liên tục.
- **Lighting:** Ánh sáng trắng khuếch tán mềm, cầu vồng khúc xạ, đèn lồng trắng ấm.
- **Color palette:** Trắng mây `#F8FAFC`, xanh pastel `#A8D8F0`, hồng mây `#F4C8D8`, vàng nhạt `#F2E0A8`, tím mây `#C8B8E8`.
- **Civilization:** Sky Shepherds và Cloud Weavers; cộng đồng chăn mây, sống hòa với thời tiết.
- **Culture:** Lễ Cloudrest Rain, múa mưa, dệt mây, kể chuyện cừu mây.
- **Wildlife:** Cloud Sheep, Mist Bird, Rainbow Fish, Soft Jelly, Cloud Lamb.
- **Wilderness areas:** **Cloud Banks** (bờ mây); **Rainbow Bridge** (cầu vồng); **Mist Valley** (thung lũng sương).
- **Optional villages:** **Dewdrop** (`inst_f052_village_dewdrop_01`, làng sương); **Vapor** (`inst_f052_village_vapor_01`, làng hơi nước).
- **Dungeon concept:** **The Vapor Caverns** — hang mây ngầm với sàn mây đặc, cầu vồng dẫn đường, bẫy gió và phòng Cloud Shepherd.
- **Dungeon instance:** `mapId: f052_cloudrest_dungeon`; `instanceKey: inst_f052_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f052_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Cumulus, the Cloud Shepherd** — thú mây khổng lồ với sừng mây và gậy chăn mây.
- **Boss design:** Cao 5 m, thân mây trắng mềm; Phase 1 đập gậy tạo sóng gió; Phase 2 gọi 3 Cloud Sheep; Phase 3 tạo vòng mưa xoáy thu nhỏ.
- **Main quest theme:** Làm dịu Cumulus, ổn định thời tiết Cloudrest, tìm mảnh mây nguyên thủy dẫn tới Skyforge.
- **Exploration mechanics:** Đi trên sàn mây đặc; nhảy qua cầu vồng; dùng dù gió; thắp đèn mây soi đường.
- **Level progression range:** Lv 256–260.
- **Instance connections:** `inst_f052_city_01` ↔ `inst_f052_outskirts_01` ↔ `inst_f052_dungeon_{runId}` → `inst_f052_boss_{runId}`; `inst_f052_village_dewdrop_01`, `inst_f052_village_vapor_01`, `inst_f052_secret_rain_core_01`.
- **Secret content:** **Rain Core** (`inst_f052_secret_rain_core_01`) dưới Cloudrest Sanctuary — hạt mưa nguyên thủy và bản đồ Celestia.
- **Visual uniqueness rules:** Mây trắng pastel + cầu vồng là trọng tâm; kiến trúc mềm bo tròn; cấm đá đen gothic hay dung nham.

### 053 — Skyforge

- **Floor ID / Floor Name / Region ID:** `floor_53` · **Skyforge** · `region_06_celestia`
- **World identity:** Thành phố công nghiệp trên không với những bệ thép-đồng, lò nung nổi, bến khí cầu và cầu xích khổng lồ.
- **Lore summary:** Skyforge là xưởng chế tạo khí cầu và neo trời của Celestia, nơi các Sky Engineer rèn những mảnh ghép cho Sky Anchor. Một lò phản lực cổ đang quá tải và đe dọa thổi bay cả cụm đảo thép.
- **Central city:** **Skyforge** — thành phố thép-đồng trên các đảo nổi, có bến khí cầu và lò nung khổng lồ.
- **City architecture:** Thép xám, đồng thau, sàn lưới thép, lò nung nổi, ống khói cao, cầu xích, bến khí cầu, đèn lồng cam; bánh răng khổng lồ quay chậm.
- **City districts:** Central Plaza (Forge Ring), Residential District (Rivet Row), Commercial District (Airship Market), Industrial District (Sky Foundry), Administrative District (Forge Council), Sky Docks.
- **Main landmark:** **The Skyforge Anvil** — đe thép khổng lồ nổi trên lò nung sét, tỏa sáng cam-xanh.
- **Terrain:** Đảo thép nổi, mây bão, dòng khí nóng, tháp lò, bến khí cầu.
- **Climate:** Gió mạnh, bão điện từ, không khí nóng quanh lò.
- **Lighting:** Cam lò nung, xanh sét, xám thép; đèn lồng cam trên bến.
- **Color palette:** Xám thép `#5A626A`, đồng thau `#B88A3A`, cam lò `#E87A2A`, xanh sét `#6A9AE8`, trắng mây `#E8EEF4`.
- **Civilization:** Kỹ sư khí cầu, thợ rèn thép và phi công; Hội đồng Forge điều hành xưởng.
- **Culture:** Lễ Skyforge Regatta, đua khí cầu, thề thợ rèn, hát búa.
- **Wildlife:** Storm Eagle, Brass Golem, Cloud Shark, Spark Moth, Sky Ray.
- **Wilderness areas:** **Storm Cloud Belt** (vành mây bão); **Iron Isles** (đảo sắt); **Wind Tunnel** (hầm gió).
- **Optional villages:** **Rivetport** (`inst_f053_village_rivetport_01`, làng thợ tán); **Airhaven** (`inst_f053_village_airhaven_01`, làng phi công).
- **Dungeon concept:** **The Floating Foundry** — xưởng khí cầu ngầm với băng chuyền, cầu thép, lò hơi và phòng Forgemaster.
- **Dungeon instance:** `mapId: f053_skyforge_dungeon`; `instanceKey: inst_f053_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f053_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Forgemaster Talos, the Sky Titan** — người máy đồng-thép khổng lồ với búa tụ sét.
- **Boss design:** Cao 5,5 m, giáp thép-đồng, búa phát sét; Phase 1 búa đập và phóng tia sét; Phase 2 tạo băng chuyền xoay trên sàn; Phase 3 lò hơi quá tải, phun hơi nóng.
- **Main quest theme:** Ổn định lò phản lực Skyforge, đánh bại Talos, tìm động cơ khí cầu dẫn tới Starfall.
- **Exploration mechanics:** Đi khí cầu giữa các đảo; kéo cần gạt mở cầu xích; tránh tia sét theo chu kỳ; dùng băng chuyền di chuyển.
- **Level progression range:** Lv 261–265.
- **Instance connections:** `inst_f053_city_01` ↔ `inst_f053_outskirts_01` ↔ `inst_f053_dungeon_{runId}` → `inst_f053_boss_{runId}`; `inst_f053_village_rivetport_01`, `inst_f053_village_airhaven_01`, `inst_f053_secret_sky_engine_core_01`.
- **Secret content:** **Sky Engine Core** (`inst_f053_secret_sky_engine_core_01`) dưới Skyforge Anvil — lõi động cơ trời nguyên thủy.
- **Visual uniqueness rules:** Thép-đồng + bánh răng + khí cầu là motif chính; tông xám-cam-xanh sét; cấm cây xanh và san hô.

### 054 — Starfall

- **Floor ID / Floor Name / Region ID:** `floor_54` · **Starfall** · `region_06_celestia`
- **World identity:** Thành phố hố thiên thạch với những mảnh sao băng phát sáng, thủy tinh vũ trụ và đài thiên văn đổ nát.
- **Lore summary:** Starfall được xây quanh hố thiên thạch cổ nhất Celestia, nơi một mảnh Star Core rơi xuống và tạo nên vùng đất nổi. Các Star Miner đang khai thác Star Metal, nhưng lõi thiên thạch đang hút ngược trọng lực và kéo các mảnh vỡ lên trời.
- **Central city:** **Starfall** — thành phố hố thiên thạch với các tháp kim loại sao, mái vòm quan sát và cầu thủy tinh.
- **City architecture:** Kim loại sao đen-xanh, thủy tinh thiên thạch, mái vòm quan sát, tháp quan trắc, cầu thủy tinh, nhà khoét vào thành hố; đèn sao xanh.
- **City districts:** Central Plaza (Crater Ring), Residential District (Star Homes), Commercial District (Meteor Market), Industrial District (Star-metal Works), Administrative District (Crater Hall), Observatory District.
- **Main landmark:** **The Starfall Crater** — hố thiên thạch đường kính 300 m phát sáng xanh lam từ lõi.
- **Terrain:** Hố thiên thạch, bãi thủy tinh sao, mảnh vỡ nổi, đồng bằng đá đen, vực trọng lực.
- **Climate:** Mát lạnh, gió bụi sao, bầu trời đêm sâu.
- **Lighting:** Xanh sao băng phát sáng, tím vũ trụ, đèn sao xanh; ánh sáng lấp lánh.
- **Color palette:** Xanh đêm `#14203A`, xanh sao `#4AD8F0`, tím vũ trụ `#5A3E9A`, bạc `#C8D8E8`, vàng sao `#E8D06A`.
- **Civilization:** Star Miners và pháp sư thiên thạch; xã hội thợ mỏ sao, đứng đầu bởi Crater Warden.
- **Culture:** Lễ Starfall Vigil, thi khắc thiên thạch, kể chuyện sao rơi, đếm sao băng.
- **Wildlife:** Star Beast, Meteor Crab, Comet Bird, Void Moth, Shard Golem.
- **Wilderness areas:** **Crater Field** (bãi hố thiên thạch); **Glass Plain** (đồng bằng thủy tinh); **Debris Belt** (vành mảnh vỡ).
- **Optional villages:** **Crater's Edge** (`inst_f054_village_craters_edge_01`, làng ven hố); **Shardfall** (`inst_f054_village_shardfall_01`, làng thủy tinh).
- **Dungeon concept:** **The Meteor Core** — hang lõi thiên thạch với trọng lực đảo ngược, cầu mảnh vỡ nổi, bẫy sao băng và phòng Star Core.
- **Dungeon instance:** `mapId: f054_starfall_dungeon`; `instanceKey: inst_f054_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f054_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Starfall, the Meteor Titan** — người khổng lồ thiên thạch sống với lõi xanh.
- **Boss design:** Cao 5 m, thân đá sao đen phát sáng xanh; Phase 1 đập tay và ném mảnh thiên thạch; Phase 2 trọng lực đảo ngược kéo người chơi lên; Phase 3 lõi bộc lộ, bắn tia sao.
- **Main quest theme:** Ổn định trọng lực Starfall, đánh bại Meteor Titan, tìm Star Core dẫn tới Astral Library.
- **Exploration mechanics:** Nhảy thấp trọng lực; đi trên mảnh vỡ nổi; dùng đá nam châm mở cửa; tránh mưa thiên thạch.
- **Level progression range:** Lv 266–270.
- **Instance connections:** `inst_f054_city_01` ↔ `inst_f054_outskirts_01` ↔ `inst_f054_dungeon_{runId}` → `inst_f054_boss_{runId}`; `inst_f054_village_craters_edge_01`, `inst_f054_village_shardfall_01`, `inst_f054_secret_star_core_01`.
- **Secret content:** **Star Core Vault** (`inst_f054_secret_star_core_01`) dưới hố thiên thạch — lõi sao nguyên thủy và bản đồ Celestia.
- **Visual uniqueness rules:** Hố thiên thạch + thủy tinh sao xanh + mảnh vỡ nổi là bắt buộc; tông xanh đêm-tím; cấm kiến trúc gỗ hay san hô.

### 055 — Astral Library

- **Floor ID / Floor Name / Region ID:** `floor_55` · **Astral Library** · `region_06_celestia`
- **World identity:** Thành phố tri thức vũ trụ với những tháp thư viện nổi, kệ sách quay quanh và cầu chòm sao bằng ánh sáng.
- **Lore summary:** Astral Library lưu giữ bản đồ sao của toàn bộ 100 Floor và những ghi chép của First Architects. Các Astral Librarian đang bị một thực thể chữ nghĩa xâm chiếm: Forbidden Index — kẻ muốn xóa bỏ mọi tri thức về The Unmaking.
- **Central city:** **Astral Library** — thành phố thư viện nổi trên biển sao, các tháp trắng-xanh chứa kệ sách khổng lồ.
- **City architecture:** Đá trắng-xanh sao, mái vòm thiên thể, tháp tròn cao, kệ sách quay quanh trục, cầu chòm sao phát sáng, đèn rune xanh.
- **City districts:** Central Plaza (Reading Ring), Residential District (Scholar Spires), Commercial District (Knowledge Market), Industrial District (Scriptorium), Administrative District (Astral Council), Archive District.
- **Main landmark:** **The Astral Orrery** — mô hình cơ khí-ma thuật khổng lồ của 100 Floor lơ lửng giữa thư viện, các tầng quay chậm.
- **Terrain:** Đảo nổi thư viện, biển mây sao, cầu chòm sao, tháp sách, vườn tinh tú.
- **Climate:** Mát yên, không khí tĩnh, ánh sáng sao.
- **Lighting:** Xanh rune, vàng giấy cổ, bạc sao, bóng sâu trong thư viện.
- **Color palette:** Xanh đêm `#16203C`, vàng giấy `#D8C08A`, xanh rune `#4AE8E0`, trắng sao `#F0F4FA`, tím mực `#4A3A7A`.
- **Civilization:** Astral Librarian, nhà chép sách và Star-scribe; Hội đồng Archive bảo vệ tri thức.
- **Culture:** Lễ Astral Reading, đọc sao, thi vẽ bản đồ, kể chuyện 100 Floor.
- **Wildlife:** Astral Owl, Ink Spirit, Star Moth, Book Golem, Constellation Fox.
- **Wilderness areas:** **Star Cloud** (mây sao); **Floating Stacks** (kệ sách nổi); **Rune Bridge** (cầu rune).
- **Optional villages:** **Scriptor** (`inst_f055_village_scriptor_01`, làng chép sách); **Codex** (`inst_f055_village_codex_01`, làng lưu trữ).
- **Dungeon concept:** **The Forbidden Constellation** — thư viện ngầm với các chòm sao khóa cửa, câu đố thiên văn, bẫy chữ và phòng Forbidden Index.
- **Dungeon instance:** `mapId: f055_astral_library_dungeon`; `instanceKey: inst_f055_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f055_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **The Astral Archivist** — người bảo vệ thư viện dạng sách-golem khổng lồ.
- **Boss design:** Cao 4 m, thân gồm sách đá và rune xoay; Phase 1 phóng trang sách sắc; Phase 2 triệu hồi 3 Book Golem; Phase 3 mở sách cấm phát ra vòng chữ gây choáng.
- **Main quest theme:** Bảo vệ Astral Library khỏi Forbidden Index, đọc bản đồ 100 Floor, mở đường tới Halo Basilica.
- **Exploration mechanics:** Kích hoạt chòm sao nối cầu; xoay Orrery mở cửa; đọc sách rune mở bẫy; đi thang sách.
- **Level progression range:** Lv 271–275.
- **Instance connections:** `inst_f055_city_01` ↔ `inst_f055_outskirts_01` ↔ `inst_f055_dungeon_{runId}` → `inst_f055_boss_{runId}`; `inst_f055_village_scriptor_01`, `inst_f055_village_codex_01`, `inst_f055_secret_origin_codex_01`.
- **Secret content:** **Origin Codex** (`inst_f055_secret_origin_codex_01`) dưới Astral Orrery — cuốn sách ghi nguyên bản lịch sử 100 Floor.
- **Visual uniqueness rules:** Thư viện nổi + chòm sao rune + Orrery 100 tầng là độc quyền; tông xanh đêm-vàng giấy; cấm rừng hay núi lửa.

### 056 — Halo Basilica

- **Floor ID / Floor Name / Region ID:** `floor_56` · **Halo Basilica** · `region_06_celestia`
- **World identity:** Thánh đường trời với mái vòm trắng-vàng, cửa kính ánh sáng và vòng hào quang khổng lồ bao quanh thánh đường.
- **Lore summary:** Halo Basilica là trung tâm đức tin của Celestia, nơi Halo Choir hát những bài thánh ca giữ ánh sáng trời không tắt. Một Seraph sa ngã đã cướp mất Halo Ring và khiến thánh đường chìm dần vào bóng tối.
- **Central city:** **Halo Basilica** — thành phố thánh đường trắng-vàng nổi trên vách mây, các tháp chuông nối bằng cầu ánh sáng.
- **City architecture:** Đá trắng ốp vàng, mái vòm thánh đường, cửa kính màu ánh sáng, tháp chuông trắng, cầu ánh sáng, vòng hào quang vàng; đèn nến vàng.
- **City districts:** Central Plaza (Halo Ring), Residential District (Choir Homes), Commercial District (Pilgrim Market), Industrial District (Bell Foundry), Administrative District (Basilica Council), Sanctuary.
- **Main landmark:** **The Halo Ring** — vòng ánh sáng vàng đường kính 160 m bao quanh thánh đường chính, rung theo tiếng chuông.
- **Terrain:** Vách mây trắng, đảo nổi, thung lũng ánh sáng, cầu mây.
- **Climate:** Mát thanh, gió nhẹ, mây trắng dưới chân.
- **Lighting:** Tia sáng vàng thánh khiết, hào quang trắng-vàng, cửa kính đổ màu.
- **Color palette:** Trắng `#FAF8F0`, vàng `#F2D06A`, xanh trời `#6AB0E8`, hồng thánh `#F0C0D0`, bạc `#C8D0E0`.
- **Civilization:** Halo Choir, hiệp sĩ hào quang và tu sĩ trời; Hội đồng Basilica điều hành thánh ca.
- **Culture:** Lễ Halo Choir, hợp xướng thánh ca, rung chuông hào quang, lời thề ánh sáng.
- **Wildlife:** Halo Dove, Light Seraph (non), Cloud Lamb, Bell Wisp, Golden Lark.
- **Wilderness areas:** **Halo Cliffs** (vách hào quang); **Cloud Garden** (vườn mây); **Light Valley** (thung lũng ánh sáng).
- **Optional villages:** **Sanctum** (`inst_f056_village_sanctum_01`, làng thánh); **Chorale** (`inst_f056_village_chorale_01`, làng hát).
- **Dungeon concept:** **The Choir Vault** — thánh đường ngầm với hành lang âm thanh, bẫy chuông gây choáng, cửa khóa bằng hợp âm và phòng Seraph sa ngã.
- **Dungeon instance:** `mapId: f056_halo_basilica_dungeon`; `instanceKey: inst_f056_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f056_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Seraphiel, the Halo Guardian** — thiên thần sáu cánh giáp trắng-vàng.
- **Boss design:** Cao 4,2 m, sáu cánh ánh sáng, kiếm thánh; Phase 1 kiếm thánh và lông vũ sáng; Phase 2 tạo vòng hào quang xoay; Phase 3 gọi 2 Light Seraph.
- **Main quest theme:** Thu hồi Halo Ring, làm thức tỉnh Halo Choir, tìm đường tới Nimbus Gardens.
- **Exploration mechanics:** Rung chuông theo hợp âm mở cửa; đi cầu ánh sáng; dùng gương thánh bẻ tia sáng; cầu nguyện tại bàn thờ hồi HP.
- **Level progression range:** Lv 276–280.
- **Instance connections:** `inst_f056_city_01` ↔ `inst_f056_outskirts_01` ↔ `inst_f056_dungeon_{runId}` → `inst_f056_boss_{runId}`; `inst_f056_village_sanctum_01`, `inst_f056_village_chorale_01`, `inst_f056_secret_halo_core_01`.
- **Secret content:** **Halo Core** (`inst_f056_secret_halo_core_01`) dưới Halo Ring — lõi ánh sáng nguyên thủy và bản đồ Celestia.
- **Visual uniqueness rules:** Thánh đường trắng-vàng + vòng hào quang + tia sáng là bắt buộc; cấm tông đen gothic hay san hô.

### 057 — Nimbus Gardens

- **Floor ID / Floor Name / Region ID:** `floor_57` · **Nimbus Gardens** · `region_06_celestia`
- **World identity:** Thành phố vườn nổi với những đảo hoa treo, cầu dây leo và thác nước mây đổ xuống từ vườn trời.
- **Lore summary:** Nimbus Gardens là khu vườn thiêng của Celestia, nơi Sky Druids trồng những hạt giống mây tạo mưa cho cả vùng trời. Một loài hoa ký sinh khổng lồ đang hút hết dinh dưỡng của vườn và biến cây cối thành quái vật.
- **Central city:** **Nimbus Gardens** — thành phố vườn nổi với các đảo hoa, nhà kính và cầu dây leo.
- **City architecture:** Đá trắng phủ dây leo, mái vòm kính, nhà gỗ uốn theo cây, cầu dây leo, thác mây, vườn treo, đèn hoa phát sáng.
- **City districts:** Central Plaza (Garden Ring), Residential District (Petal Homes), Commercial District (Flower Market), Industrial District (Seed Works), Administrative District (Garden Council), Arboretum.
- **Main landmark:** **The Hanging Garden of Nimbus** — khu vườn nổi khổng lồ đường kính 200 m với thác nước mây đổ xuống vô tận.
- **Terrain:** Đảo vườn nổi, thác mây, cây hoa khổng lồ, cầu dây leo, mây mưa.
- **Climate:** Xuân ấm dịu, mưa bụi nhẹ, sương hoa.
- **Lighting:** Xanh lục-vàng dịu, cầu vồng sương, đèn hoa phát sáng.
- **Color palette:** Lục non `#6AC87A`, hồng hoa `#F4A0C0`, xanh trời `#8AD0F0`, vàng nhạt `#F2E0A0`, trắng mây `#F8FAFC`.
- **Civilization:** Sky Druids và thợ làm vườn; cộng đồng sống gắn với cây và mùa.
- **Culture:** Lễ Nimbus Bloom, gieo hạt mây, hát vườn, thi hoa nở.
- **Wildlife:** Sky Butterfly, Cloud Deer, Nectar Bird, Vine Spirit, Garden Sprite.
- **Wilderness areas:** **Cloud Garden** (vườn mây); **Vine Bridge** (cầu dây leo); **Blossom Falls** (thác hoa).
- **Optional villages:** **Flora** (`inst_f057_village_flora_01`, làng hoa); **Viridis** (`inst_f057_village_viridis_01`, làng vườn).
- **Dungeon concept:** **The Seed Vault** — nhà kính ngầm với hạt giống khổng lồ, dây leo chuyển động, bẫy phấn hoa và phòng Hoa Ký Sinh.
- **Dungeon instance:** `mapId: f057_nimbus_gardens_dungeon`; `instanceKey: inst_f057_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f057_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Nimbusa, the Garden Matriarch** — hoa-dryad khổng lồ với dây leo và cánh hoa sắc.
- **Boss design:** Cao 4,5 m, thân cây hoa hồng-lục, dây leo dài; Phase 1 quét dây leo; Phase 2 phun phấn hoa gây choáng; Phase 3 gọi 3 Vine Spirit.
- **Main quest theme:** Chữa bệnh hoa ký sinh, cứu vườn Nimbus, lấy hạt giống mây nguyên thủy dẫn tới Dawnbridge.
- **Exploration mechanics:** Đi cầu dây leo; tưới nước mây để cây nở cầu; dùng thang dây leo; tránh phấn hoa độc.
- **Level progression range:** Lv 281–285.
- **Instance connections:** `inst_f057_city_01` ↔ `inst_f057_outskirts_01` ↔ `inst_f057_dungeon_{runId}` → `inst_f057_boss_{runId}`; `inst_f057_village_flora_01`, `inst_f057_village_viridis_01`, `inst_f057_secret_cloud_seed_01`.
- **Secret content:** **Cloud Seed Vault** (`inst_f057_secret_cloud_seed_01`) dưới Hanging Garden — hạt giống mây nguyên thủy và bản đồ Celestia.
- **Visual uniqueness rules:** Đảo vườn nổi + thác mây + dây leo là bộ nhận diện; tông lục-hồng-trời; cấm sa mạc hay băng tuyết.

### 058 — Dawnbridge

- **Floor ID / Floor Name / Region ID:** `floor_58` · **Dawnbridge** · `region_06_celestia`
- **World identity:** Đô thị cầu trời khổng lồ với những nhịp cầu vàng bắc giữa các đảo, tháp thu phí và nhà treo trên dây cáp.
- **Lore summary:** Dawnbridge là cây cầu trời vĩ đại nhất Celestia, nối các đảo nổi bằng những nhịp cầu vàng dài hàng cây số. Một nhịp cầu trung tâm đã gãy và lũ quái cáp đang kéo sập các nhịp còn lại.
- **Central city:** **Dawnbridge** — thành phố cầu nối các đảo nổi, nhà cửa treo dọc hai bên cầu và tháp thu phí.
- **City architecture:** Cầu đá-vàng khổng lồ, tháp thu phí, cáp thép, nhà treo, mái vòm nhỏ, cầu dây, đèn lồng vàng dọc cầu; bánh răng đối trọng.
- **City districts:** Central Plaza (Span Court), Residential District (Bridge Homes), Commercial District (Bridge Market), Industrial District (Cable Works), Administrative District (Bridge Council), Gate Towers.
- **Main landmark:** **The Dawnbridge** — cây cầu trời dài 2 km bắc giữa hai đảo lớn, phát sáng vàng lúc bình minh.
- **Terrain:** Đảo nổi, vực mây sâu, nhịp cầu dài, tháp cáp, vùng gió mạnh.
- **Climate:** Gió cao, bình minh vàng rực, mây trôi nhanh.
- **Lighting:** Bình minh vàng, xanh trời, đèn cầu vàng; bóng cầu dài.
- **Color palette:** Vàng bình minh `#F2C86A`, xanh trời `#6AB0E8`, trắng đá `#F8F4E8`, đỏ tháp `#B84A3A`, xám cáp `#5A6470`.
- **Civilization:** Thợ xây cầu, thương nhân và phi công; Hội đồng Bridge điều hành thu phí.
- **Culture:** Lễ Dawnbridge Festival, thi thăng bằng trên cáp, nhảy cầu dây, kể chuyện người xây cầu.
- **Wildlife:** Bridge Falcon, Sky Goat, Cable Spider, Cloud Dolphin, Wind Sprite.
- **Wilderness areas:** **Cloud Chasm** (vực mây); **Sky Island Chain** (chuỗi đảo nổi); **Wind Gap** (hẻm gió).
- **Optional villages:** **Spanrest** (`inst_f058_village_spanrest_01`, làng thợ cầu); **Pierpoint** (`inst_f058_village_pierpoint_01`, làng trạm cầu).
- **Dungeon concept:** **The Broken Span** — nhịp cầu gãy ngầm với cáp treo, bánh răng đối trọng, bẫy rơi và phòng Bridge Colossus.
- **Dungeon instance:** `mapId: f058_dawnbridge_dungeon`; `instanceKey: inst_f058_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f058_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Dawnwarden, the Bridge Colossus** — người khổng lồ đá-vàng canh giữ cầu.
- **Boss design:** Cao 6 m, giáp đá trắng-vàng, xích cáp làm vũ khí; Phase 1 quét xích và dậm cầu; Phase 2 kéo sập các nhịp cầu tạo vùng trống; Phase 3 đối trọng quay quanh sàn.
- **Main quest theme:** Sửa nhịp cầu gãy, đánh bại Bridge Colossus, mở đường tới Celestial Observatory.
- **Exploration mechanics:** Đi dọc cầu, nhảy qua nhịp gãy; dùng cáp zipline; kéo đối trọng nâng cầu; tránh gió mạnh.
- **Level progression range:** Lv 286–290.
- **Instance connections:** `inst_f058_city_01` ↔ `inst_f058_outskirts_01` ↔ `inst_f058_dungeon_{runId}` → `inst_f058_boss_{runId}`; `inst_f058_village_spanrest_01`, `inst_f058_village_pierpoint_01`, `inst_f058_secret_bridge_core_01`.
- **Secret content:** **Bridge Core** (`inst_f058_secret_bridge_core_01`) dưới nhịp cầu chính — lõi đối trọng nguyên thủy và bản đồ Celestia.
- **Visual uniqueness rules:** Cầu trời vàng khổng lồ + vực mây + cáp thép là motif chính; tông vàng-trắng-xanh trời; cấm thành phố đất liền hay rừng.

### 059 — Celestial Observatory

- **Floor ID / Floor Name / Region ID:** `floor_59` · **Celestial Observatory** · `region_06_celestia`
- **World identity:** Thành phố đài thiên văn trời với những mái vòm bạc, tháp kính viễn vọng khổng lồ và vòng thấu kính lơ lửng.
- **Lore summary:** Celestial Observatory là nơi các nhà thiên văn trời quan sát vũ trụ và dự báo con đường lên Empyrean Crown. Thấu kính chính đã bị một thực thể ánh sáng chiếm giữ, khiến bầu trời bị bẻ cong và các vì sao biến mất.
- **Central city:** **Celestial Observatory** — thành phố đài thiên văn trên các đảo nổi cao, các mái vòm bạc nối bằng cầu kính.
- **City architecture:** Đá bạc-xanh, mái vòm bạc, tháp kính viễn vọng xoay, vòng thấu kính lơ lửng, cầu kính, đèn sao xanh; nhà quan sát mái mở.
- **City districts:** Central Plaza (Orbit Court), Residential District (Researcher Row), Commercial District (Lens Market), Industrial District (Optics Works), Administrative District (Observatory Council), Telescope Ring.
- **Main landmark:** **The Grand Celestial Lens** — thấu kính trời khổng lồ đường kính 80 m lơ lửng trên đài, hội tụ ánh sao.
- **Terrain:** Đảo nổi cao, biển mây sao, vòng thấu kính, thung lũng ánh sáng.
- **Climate:** Lạnh trong, trời quang, gió cao.
- **Lighting:** Ánh sao bạc-xanh, thấu kính phát sáng, đèn sao; bầu trời đêm sâu.
- **Color palette:** Bạc `#C8D8E8`, xanh đêm `#1A2A4A`, xanh thấu kính `#4AC8E8`, trắng sao `#F4F8FF`, tím vũ trụ `#5A3E8A`.
- **Civilization:** Nhà thiên văn trời và thợ làm thấu kính; Hội đồng Observatory ghi chép bản đồ sao.
- **Culture:** Lễ Celestial Alignment, quan sát nhật thực, thi mài thấu kính, kể chuyện vũ trụ.
- **Wildlife:** Lens Owl, Comet Ray, Star Jelly, Orbit Moth, Sky Swan.
- **Wilderness areas:** **Star Cloud** (mây sao); **Lens Field** (cánh đồng thấu kính); **Orbit Ring** (vòng quỹ đạo).
- **Optional villages:** **Polaris** (`inst_f059_village_polaris_01`, làng sao bắc cực); **Astra** (`inst_f059_village_astra_01`, làng sao).
- **Dungeon concept:** **The Lens Vault** — đài thiên văn ngầm với phòng thấu kính, cầu ánh sáng, bẫy tia hội tụ và phòng Celestial Watcher.
- **Dungeon instance:** `mapId: f059_celestial_observatory_dungeon`; `instanceKey: inst_f059_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f059_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **The Celestial Watcher** — thực thể mắt-thấu kính khổng lồ quan sát mọi hướng.
- **Boss design:** Đường kính 6 m, thân là mắt thấu kính nhiều lớp; Phase 1 bắn tia sáng; Phase 2 xoay thấu kính gây choáng theo hình quạt; Phase 3 tạo 3 ảnh sao phản chiếu.
- **Main quest theme:** Giải phóng Grand Lens, khôi phục bầu trời sao, mở đường tới Empyrean Crown.
- **Exploration mechanics:** Xoay thấu kính hội tụ ánh sáng mở cửa; đi cầu kính; dùng kính viễn vọng đánh dấu đường; né tia sáng.
- **Level progression range:** Lv 291–295.
- **Instance connections:** `inst_f059_city_01` ↔ `inst_f059_outskirts_01` ↔ `inst_f059_dungeon_{runId}` → `inst_f059_boss_{runId}`; `inst_f059_village_polaris_01`, `inst_f059_village_astra_01`, `inst_f059_secret_grand_lens_core_01`.
- **Secret content:** **Grand Lens Core** (`inst_f059_secret_grand_lens_core_01`) dưới Grand Lens — lõi thấu kính nguyên thủy và bản đồ Celestia.
- **Visual uniqueness rules:** Thấu kính khổng lồ + bầu trời sao + mái vòm bạc là bộ nhận diện; tông bạc-xanh đêm; cấm vườn hoa hay cầu vàng đơn thuần.

### 060 — Empyrean Crown

- **Floor ID / Floor Name / Region ID:** `floor_60` · **Empyrean Crown** · `region_06_celestia`
- **World identity:** Thủ đô tối cao của Celestia trên đỉnh trời, nơi vương miện ánh sáng khổng lồ bao quanh cung điện và mở cổng xuống Frozen Dominion.
- **Lore summary:** Empyrean Crown là đỉnh cao của Celestia — nơi Sky Sovereign giữ Empyrean Crown, mảnh ghép cuối của Sky Dome. Khi người chơi đánh bại Sky Sovereign, họ biết được rằng bầu trời từng là một mái vòm bảo vệ thế giới khỏi hư không, và mái vòm đang nứt dần.
- **Central city:** **Empyrean Crown** — thủ đô cung điện trên đỉnh trời với vương miện ánh sáng, đại thánh đường và quảng trường thiên thể.
- **City architecture:** Đá trắng ốp vàng-bạc, mái vòm thiên thể, tháp cao 180 m, cầu ánh sáng, cung điện nhiều tầng, đèn vàng-bạc; vòng vương miện khổng lồ quanh thành.
- **City districts:** Central Plaza (Empyrean Ring), Royal District (Palace of Light), Residential District (High Terrace), Commercial District (Sky Market), Industrial District (Light Works), Administrative District (Empyrean Council), Temple District (Grand Basilica), Gate of Descent.
- **Main landmark:** **The Empyrean Crown** — vương miện ánh sáng khổng lồ đường kính 180 m lơ lửng trên cung điện, phát sáng vàng-bạc khắp vùng trời.
- **Terrain:** Đảo nổi đỉnh trời, biển mây vàng, vách ánh sáng, cầu trời, vực mây sâu.
- **Climate:** Mát thanh, nắng vàng vĩnh cửu, gió nhẹ.
- **Lighting:** Nắng vàng-bạc, ánh sáng thiên thể, đèn vàng; bóng sâu kịch tính.
- **Color palette:** Vàng trời `#F4D87A`, trắng `#FAF8F0`, bạc `#D0D8E4`, xanh trời `#6AB0E8`, tím hoàng gia `#6A4A9A`.
- **Civilization:** Triều đình Celestia, Sky Sovereign và các hiệp sĩ ánh sáng; nơi hội tụ đại diện mọi vùng Region 6.
- **Culture:** Lễ Empyrean Crown, hợp xướng thiên thể, thi cầu ánh sáng, kể chuyện Sky Dome.
- **Wildlife:** Empyrean Dragon Whelp, Light Lion, Golden Phoenix, Sky Serpent, Crown Stag.
- **Wilderness areas:** **Empyrean Cliffs** (vách đỉnh trời); **Golden Cloud Sea** (biển mây vàng); **Skyfall Ridge** (sống trời).
- **Optional villages:** **Caelum** (`inst_f060_village_caelum_01`, làng trời); **Lumina** (`inst_f060_village_lumina_01`, làng ánh sáng).
- **Dungeon concept:** **The Empyrean Sanctum** — cung điện ngầm dưới vương miện, gồm phòng gương ánh sáng, hành lang thiên thể, bẫy tia vàng và đấu trường đỉnh.
- **Dungeon instance:** `mapId: f060_empyrean_crown_dungeon`; `instanceKey: inst_f060_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f060_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f060_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Empyrean Sovereign, the Sky Monarch** — quốc vương trời với giáp trắng-vàng và kiếm ánh sáng.
- **Boss design:** Cao 5 m, giáp trắng-vàng, cánh ánh sáng; Phase 1 kiếm ánh sáng và lông vũ; Phase 2 tạo 4 cột sáng thu nhỏ; Phase 3 mở vòng vương miện ánh sáng trên sàn.
- **Main quest theme:** Đánh bại Empyrean Sovereign, sửa Sky Dome, mở cổng xuống Frozen Dominion và chuẩn bị cho bí mật băng giá.
- **Exploration mechanics:** Đi cầu ánh sáng; xoay vương miện để mở cổng; dùng gương trời bẻ tia sáng; nâng bệ ánh sáng.
- **Level progression range:** Lv 296–300.
- **Instance connections:** `inst_f060_city_01` ↔ `inst_f060_outskirts_01` ↔ `inst_f060_dungeon_{runId}` → `inst_f060_boss_{runId}` → `inst_f060_raid_{runId}`; `inst_f060_village_caelum_01`, `inst_f060_village_lumina_01`, `inst_f060_secret_sky_dome_core_01`; **Frost Descent** → `inst_f061_city_01` (Floor 061 — Glaciera).
- **Secret content:** **Sky Dome Core** (`inst_f060_secret_sky_dome_core_01`) dưới Empyrean Crown — lõi mái vòm trời và bản đồ 100 Floor.
- **Visual uniqueness rules:** Vương miện ánh sáng khổng lồ + cung điện trắng-vàng trên đỉnh mây là độc quyền; cấm bóng tối gothic hay sa mạc.

---

## REGION 07 — FROZEN DOMINION (Floors 061–070)

### 061 — Glaciera

- **Floor ID / Floor Name / Region ID:** `floor_61` · **Glaciera** · `region_07_frozen`
- **World identity:** Thủ đô băng tinh thể với những tháp pha lê xanh trắng, kênh băng đóng vai trò đại lộ và vòm cực quang vĩnh cửu phủ trên cung điện.
- **Lore summary:** Glaciera là thủ đô của Frozen Dominion, nơi Frost Sigil — Ấn Băng nguyên thủy — được giữ trong lõi cung điện. Khi Sky Dome nứt vỡ, dòng hàn khí tràn xuống đây và đóng băng ký ức của cả một triều đại; chỉ còn Frost Warden Isolde nhớ con đường xuống Infernal Realm.
- **Central city:** **Glaciera** — thủ đô băng tinh thể quy mô massive xây trên hồ băng vĩnh cửu, gồm 12 tòa tháp pha lê bao quanh cung điện trung tâm.
- **City architecture:** Pha lê băng xanh trong suốt, đá trắng phủ sương, mái vòm băng nhiều lớp, cầu kính chịu lực, kênh băng đóng nắp kính, đèn tinh thể lam, tháp nhọn 90 m có rãnh dẫn sáng cực quang.
- **City districts:** Central Plaza (Aurora Plaza), Royal District (Palace of Frost), Residential District (Snowglass Ward), Commercial District (Frostlight Bazaar), Industrial District (Cryo Forge Quarter), Administrative District (Winter Council Hall), Temple District (Frozen Basilica), Gate District (Glaciera South Gate).
- **Main landmark:** **The Glacier Crown** — vương miện băng khổng lồ đường kính 120 m lơ lửng trên Palace of Frost, bên trong có Frost Sigil đập nhịp lam nhạt.
- **Terrain:** Hồ băng vĩnh cửu, đồng băng phẳng, dãy núi băng xanh, sông băng uốn khúc, hang pha lê.
- **Climate:** Cực lạnh khô, gió bắc đều, cực quang về đêm, tuyết mịn rơi lất phất.
- **Lighting:** Ánh lam-bạc khuếch tán từ pha lê và cực quang, đèn tinh thể ấm ở khu dân cư; bóng đổ sắc xanh sâu.
- **Color palette:** Xanh băng `#7AD4F0`, trắng tuyết `#F2F8FC`, xanh đêm `#163A5A`, lam pha lê `#4AB8E8`, bạc sương `#C8D8E4`, tím cực quang `#8A6AD8`.
- **Civilization:** Frostborn và các Nữ Hoàng Băng kế vị; xã hội quý tộc băng giá, điều hành bởi Winter Council và đội Frost Wardens.
- **Culture:** Lễ Aurora Vigil, hát thánh ca băng, thi điêu khắc pha lê, kể sử thi "Mùa Đông Dài".
- **Wildlife:** Frost Fox, Ice Stag, Snow Owl, Glacier Bear, Aurora Moth.
- **Wilderness areas:** **Frozen Mirror Lake** (hồ băng phản chiếu); **Glacier Reach** (sông băng); **Snowdrift Plains** (đồng tuyết).
- **Optional villages:** **Isfjord** (`inst_f061_village_isfjord_01`, làng chài băng); **Svalheim** (`inst_f061_village_svalheim_01`, làng chăn tuần lộc tuyết).
- **Dungeon concept:** **The Frost Vault** — cung điện ngầm dưới hồ băng, hành lang pha lê, cầu băng mỏng, bẫy lạnh sâu và phòng Frost Warden.
- **Dungeon instance:** `mapId: f061_glaciera_dungeon`; `instanceKey: inst_f061_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f061_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Frost Warden Isolde** — nữ chiến binh băng với hai lưỡi hái pha lê và áo choàng cực quang.
- **Boss design:** Cao 3,6 m, giáp pha lê xanh, mũ giáp vương miện; Phase 1 chém chéo và phóng phiến băng; Phase 2 triệu hồi 3 cột băng từ sàn có telegraph; Phase 3 bao sân bằng bão tuyết thu hẹp vòng an toàn.
- **Main quest theme:** Đánh thức ký ức triều đại băng, ổn định Frost Sigil, tìm đường qua Frostholm để tiến sâu vào Frozen Dominion.
- **Exploration mechanics:** Trượt trên kênh băng; đánh thức đài cực quang mở cửa pha lê; phá tảng băng chặn đường; bám luồng gió ấm trong hang.
- **Level progression range:** Lv 301–305.
- **Instance connections:** `inst_f061_city_01` ↔ `inst_f061_outskirts_01` ↔ `inst_f061_dungeon_{runId}` → `inst_f061_boss_{runId}`; `inst_f061_village_isfjord_01`, `inst_f061_village_svalheim_01`, `inst_f061_secret_frost_sigil_core_01`; quay lại `inst_f060_city_01` qua Frost Descent.
- **Secret content:** **Frost Sigil Core** (`inst_f061_secret_frost_sigil_core_01`) dưới Palace of Frost — lõi Frost Sigil và bản đồ Frozen Dominion.
- **Visual uniqueness rules:** Tháp pha lê xanh trong suốt + vòm cực quang + kênh băng là bộ nhận diện; cấm tường đá granite đen kiểu Frostgate hay chùa gỗ đỏ kiểu Yukitsuru.

### 062 — Frostholm

- **Floor ID / Floor Name / Region ID:** `floor_62` · **Frostholm** · `region_07_frozen`
- **World identity:** Thành phố cảng trên vịnh đóng băng với bến tàu băng, nhà dài mái tuyết và những chiếc xe trượt chó kéo chạy dọc bờ biển.
- **Lore summary:** Frostholm là cửa ngõ phía bắc của Frozen Dominion, nơi tàu cá đóng băng trong bến và người dân sống nhờ đèn hải đăng băng. Một con quái vật biển khổng lồ bị giam dưới lớp băng vịnh đã thức giấc sau tiếng chuông chìm, nuốt chửng các tàu thăm dò.
- **Central city:** **Frostholm** — thành phố cảng quy mô lớn trên vịnh đóng băng, nhà dài gỗ tuyết dựng trên cọc băng và cầu tàu băng.
- **City architecture:** Gỗ sồi phủ sương, tường băng nén, mái cong dày tuyết, nhà dài mái vòm thấp, tháp hải đăng pha lê, bến tàu trên băng dày, đường ống khói địa nhiệt.
- **City districts:** Central Plaza (Harbor Bell Square), Residential District (Longhouse Row), Commercial District (Frozen Fish Market), Industrial District (Ice Dockyard), Administrative District (Harbor Jarl Hall), Gate District (Vik Gate).
- **Main landmark:** **The Frozen Harbor Bell** — chuông đồng khổng lồ đóng băng giữa vịnh, gõ lên khi băng nứt để cảnh báo quái vật biển.
- **Terrain:** Vịnh băng, bờ tuyết dốc, tảng băng trôi, rừng thông phủ tuyết, hang hải cẩu.
- **Climate:** Gió biển buốt, sương muối, bão tuyết ngắn, nhiệt độ âm sâu.
- **Lighting:** Ánh xanh lạnh từ băng biển, đèn dầu hổ phách trong nhà dài, chớp sáng trên mặt băng nứt.
- **Color palette:** Xanh hải băng `#6AA8C8`, trắng tuyết `#F4F8FA`, nâu gỗ `#5A4232`, hổ phách đèn `#E8B86A`, xám sương `#98A8B4`.
- **Civilization:** Người Frostholm — thợ săn biển và thủy thủ băng, sống theo luật Harbor Jarl và hội đồng thuyền trưởng.
- **Culture:** Lễ Ringing of the Bell, đua xe trượt chó, kể chuyện biển băng, đan lưới tuyết.
- **Wildlife:** Ice Seal, Snow Bear, Frost Gull, Harbor Walrus, Icefang Eel.
- **Wilderness areas:** **Frozen Bay** (vịnh băng); **North Pine Shore** (bờ thông tuyết); **Drift Ice Fields** (cánh đồng băng trôi).
- **Optional villages:** **Harborvik** (`inst_f062_village_harborvik_01`, làng chài băng); **Skaldheim** (`inst_f062_village_skaldheim_01`, làng thơ ca phương bắc).
- **Dungeon concept:** **The Sunken Bell Vault** — khoang tàu chìm dưới vịnh băng, hành lang ngập nước đóng băng, bẫy băng nứt và phòng Harbor Devourer.
- **Dungeon instance:** `mapId: f062_frostholm_dungeon`; `instanceKey: inst_f062_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f062_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Harbor Devourer, the Icefang Leviathan** — rắn biển khổng lồ phủ vảy băng với hàm răng pha lê.
- **Boss design:** Dài 12 m, vảy băng xanh đậm; Phase 1 cắn lao và quét đuôi; Phase 2 lặn xuống tạo 3 vùng băng nứt; Phase 3 trồi lên phun luồng hàn khí hình nón.
- **Main quest theme:** Cứu các tàu thăm dò, đánh thức chuông cảng, đánh bại Harbor Devourer để mở tuyến đường băng lên Frostholm.
- **Exploration mechanics:** Đi trên băng dày tránh vùng băng mỏng; kéo dây chuông đánh thức hải đăng; dùng móc sắt vượt khe nứt; lần theo tiếng chuông chìm.
- **Level progression range:** Lv 306–310.
- **Instance connections:** `inst_f062_city_01` ↔ `inst_f062_outskirts_01` ↔ `inst_f062_dungeon_{runId}` → `inst_f062_boss_{runId}`; `inst_f062_village_harborvik_01`, `inst_f062_village_skaldheim_01`, `inst_f062_secret_sunken_bell_vault_01`.
- **Secret content:** **Sunken Bell Vault** (`inst_f062_secret_sunken_bell_vault_01`) dưới vịnh — khoang tàu cổ chứa la bàn dẫn tới Whitefang.
- **Visual uniqueness rules:** Bến tàu băng + nhà dài mái tuyết + chuông cảng là motif; cấm tháp pha lê cao kiểu Glaciera hay lâu đài đá đen.

### 063 — Whitefang

- **Floor ID / Floor Name / Region ID:** `floor_63` · **Whitefang** · `region_07_frozen`
- **World identity:** Pháo đài trên dãy núi răng trắng với những vách đá nhọn như nanh thú, thang máy gỗ-sắt và cầu dây bắc giữa các đỉnh.
- **Lore summary:** Whitefang là pháo đài khóa cửa núi phía đông Frozen Dominion, canh giữ tuyến đường lên Borealis. Một con thú cổ khổng lồ tên Whitefang Behemoth từng bị chôn dưới tuyết đã thức tỉnh, khiến các vách đá nanh trắng rung chuyển mỗi lần nó gầm.
- **Central city:** **Whitefang** — pháo đài-thành phố khoét vào các đỉnh núi hình nanh, nối bằng cầu dây và thang máy cơ khí.
- **City architecture:** Đá trắng xám nhọn, tường thành ôm vách núi, mái đá dốc phủ tuyết, cầu treo xích sắt, thang máy tời gỗ, lò sưởi đá, cửa hầm gia cố.
- **City districts:** Central Plaza (Fang Terrace), Residential District (Cliff Warrens), Commercial District (Fur & Ore Market), Industrial District (Mountain Quarry), Administrative District (Whitefang Keep), Gate District (Fang Gate).
- **Main landmark:** **The Whitefang Citadel** — pháo đài đỉnh núi cao 160 m với tháp canh hình nanh thú phủ băng vĩnh viễn.
- **Terrain:** Dãy núi răng trắng, khe núi sâu, sông băng treo, rừng thông tuyết, hang đá vôi.
- **Climate:** Lạnh núi cao, gió cắt da, tuyết xối xả theo đợt, sương mù dày buổi sáng.
- **Lighting:** Nắng bạc phản chiếu trên tuyết, đèn lò sưởi cam trong hầm, bóng núi dài sắc nét.
- **Color palette:** Trắng xám đá `#D8DCE0`, xám thép `#6A7480`, xanh rêu thông `#3A5A48`, cam lò sưởi `#E08A4A`, xanh băng `#8AC8E0`.
- **Civilization:** Người Whitefang — thợ mỏ, thợ săn núi và lính pháo đài; tổ chức theo Whitefang Keep và các thợ cả lò rèn.
- **Culture:** Lễ Fang Vigil, thi leo vách băng, kể chuyện Behemoth, chạm khắc nanh thú lên cửa nhà.
- **Wildlife:** Snow Leopard, Mountain Ram, Whitefang Wolf, Cliff Eagle, Ice Hare.
- **Wilderness areas:** **Fang Ridge** (sống núi nanh); **Quarry Chasm** (khe mỏ); **Snowpine Pass** (đèo thông tuyết).
- **Optional villages:** **Fangrest** (`inst_f063_village_fangrest_01`, làng thợ săn núi); **Highcrag** (`inst_f063_village_highcrag_01`, làng thợ mỏ trên cao).
- **Dungeon concept:** **The Fang Catacombs** — hầm mộ cổ trong lòng núi, cầu xương đá, bẫy đá lăn, hồ băng ngầm và phòng Whitefang Behemoth.
- **Dungeon instance:** `mapId: f063_whitefang_dungeon`; `instanceKey: inst_f063_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f063_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Whitefang Behemoth** — mãnh thú khổng lồ phủ giáp xương trắng với hai nanh băng dài 3 m.
- **Boss design:** Cao 5 m, lưng giáp đá xương trắng; Phase 1 vồ và quét nanh; Phase 2 húc đổ trụ đá gây đá rơi theo vùng; Phase 3 gầm tạo sóng xung kích tuyết hình tròn liên tiếp.
- **Main quest theme:** Trấn áp Whitefang Behemoth, mở tuyến đèo lên Borealis, bảo vệ các làng thợ mỏ khỏi lở tuyết.
- **Exploration mechanics:** Leo vách bằng búa móc; kích hoạt tời cầu treo; tránh vùng tuyết lở có dấu hiệu nứt; đốt lửa sưởi mở cửa hầm.
- **Level progression range:** Lv 311–315.
- **Instance connections:** `inst_f063_city_01` ↔ `inst_f063_outskirts_01` ↔ `inst_f063_dungeon_{runId}` → `inst_f063_boss_{runId}`; `inst_f063_village_fangrest_01`, `inst_f063_village_highcrag_01`, `inst_f063_secret_fang_catacombs_01`.
- **Secret content:** **Fang Catacombs** (`inst_f063_secret_fang_catacombs_01`) sâu dưới khe mỏ — hầm mộ vua núi cổ và bản đồ đường lên Borealis.
- **Visual uniqueness rules:** Núi răng trắng nhọn + thang máy tời + cầu dây là bộ nhận diện; cấm kiến trúc pha lê trong suốt hay nhà dài ven vịnh.

### 064 — Borealis

- **Floor ID / Floor Name / Region ID:** `floor_64` · **Borealis** · `region_07_frozen`
- **World identity:** Thành phố dưới vòm cực quang vĩnh cửu với những mái vòm kính, tháp lăng kính và cầu ruy băng ánh sáng bay giữa các đài quan sát.
- **Lore summary:** Borealis được dựng để quan sát và điều hòa dòng cực quang sau khi Sky Dome nứt. Cực quang giờ bị một thực thể ánh sáng tên Aurora Luminary khuếch đại quá mức, thiêu đốt mọi sinh vật lộ diện dưới trời đêm.
- **Central city:** **Borealis** — thành phố kính-cực quang quy mô massive, các mái vòm kính nối nhau bằng cầu lăng kính trên cao nguyên tuyết.
- **City architecture:** Mái vòm kính chịu lạnh, khung thép trắng, tháp lăng kính xoay, cầu kính phản quang, đèn sợi quang lam-lục, quảng trường lát băng đen phản chiếu.
- **City districts:** Central Plaza (Aurora Ring), Residential District (Prism Homes), Commercial District (Light Market), Industrial District (Lens Foundry), Administrative District (Borealis Observatory Council), Temple District (Sky Ribbon Chapel), Gate District (Northlight Gate).
- **Main landmark:** **The Borealis Prism** — lăng kính khổng lồ cao 140 m tách cực quang thành 5 dải màu và chiếu sáng toàn thành phố.
- **Terrain:** Cao nguyên tuyết, hồ băng đen, đồi thấp, dải cực quang uốn lượn, rừng bạch dương tuyết.
- **Climate:** Lạnh trong, trời đêm quang đãng kéo dài, cực quang mạnh, gió nhẹ.
- **Lighting:** Cực quang xanh-lục-tím chuyển động, đèn lăng kính, phản chiếu trên hồ băng đen; bóng mềm.
- **Color palette:** Lục cực quang `#5AE8B8`, xanh đêm `#0E2440`, tím cực quang `#8A5AD8`, hồng nhạt `#E8A8D8`, trắng băng `#F0F8FC`.
- **Civilization:** Người Borealis — nhà thiên văn băng, thợ làm lăng kính và tu sĩ Ánh Sáng Bắc; điều hành bởi Observatory Council.
- **Culture:** Lễ First Light of Borealis, múa dưới cực quang, thi làm lăng kính, kể chuyện "Dải Trời Xanh".
- **Wildlife:** Aurora Hare, Prism Owl, Snow Mink, Borealis Swan, Light Ray.
- **Wilderness areas:** **Aurora Fields** (cánh đồng cực quang); **Black Ice Lake** (hồ băng đen); **Birch Snowwood** (rừng bạch dương tuyết).
- **Optional villages:** **Lumivik** (`inst_f064_village_lumivik_01`, làng quan sát cực quang); **Skyveil** (`inst_f064_village_skyveil_01`, làng dệt ánh sáng).
- **Dungeon concept:** **The Aurora Prism Vault** — đài quan sát ngầm với hành lang gương, bẫy tia cực quang và phòng Aurora Luminary.
- **Dungeon instance:** `mapId: f064_borealis_dungeon`; `instanceKey: inst_f064_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f064_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Aurora Luminary** — linh thể rắn ánh sáng dài 10 m dệt từ cực quang, thân trong suốt phát sáng.
- **Boss design:** Thân dạng ruy băng phát sáng; Phase 1 quét dải sáng thẳng; Phase 2 tạo 3 vòng cực quang xoay trên sàn; Phase 3 phân tách thành 4 ảnh sáng bay quanh đấu trường.
- **Main quest theme:** Điều hòa lại cực quang, đánh bại Aurora Luminary, mở đường tới Iceglass và giải mã tín hiệu từ Sky Dome.
- **Exploration mechanics:** Xoay lăng kính đổi hướng cực quang mở cầu; né vùng sáng thiêu đốt trên tuyết; dùng gương bẻ tia sáng; trượt băng qua hồ đen.
- **Level progression range:** Lv 316–320.
- **Instance connections:** `inst_f064_city_01` ↔ `inst_f064_outskirts_01` ↔ `inst_f064_dungeon_{runId}` → `inst_f064_boss_{runId}`; `inst_f064_village_lumivik_01`, `inst_f064_village_skyveil_01`, `inst_f064_secret_aurora_prism_core_01`.
- **Secret content:** **Aurora Prism Core** (`inst_f064_secret_aurora_prism_core_01`) dưới The Borealis Prism — lõi lăng kính nguyên thủy và bản đồ Borealis.
- **Visual uniqueness rules:** Vòm kính + lăng kính cực quang + hồ băng đen là bộ nhận diện; cấm thành phố đá hay bến cảng; cực quang phải là trung tâm thị giác, không chỉ là skybox.

### 065 — Iceglass

- **Floor ID / Floor Name / Region ID:** `floor_65` · **Iceglass** · `region_07_frozen`
- **World identity:** Đô thị pha lê băng khổng lồ với các tòa nhà trong suốt cao tầng, cầu kính phản chiếu và xưởng cắt pha lê phát sáng khắp thành phố.
- **Lore summary:** Iceglass mọc lên từ mỏ pha lê băng nguyên thủy nhất của Frozen Dominion; mọi công trình ở đây được đúc nguyên khối từ băng tinh khiết. Trái tim pha lê nuôi thành phố đã bị Prism Colossus chiếm giữ, khiến toàn bộ ánh sáng bị bẻ cong và các tòa nhà bắt đầu nứt vỡ.
- **Central city:** **Iceglass** — đô thị pha lê quy mô massive với các tòa tháp trong suốt cao 120 m, đại lộ kính và cầu pha lê nhiều tầng.
- **City architecture:** Khối pha lê đúc nguyên khối, mặt kính trong suốt lộ cấu trúc sáng bên trong, mái chóp đa diện, cầu kính nối tầng, đèn khúc xạ bảy màu, sàn băng mài gương.
- **City districts:** Central Plaza (Prism Square), Residential District (Glass Terraces), Commercial District (Crystal Arcade), Industrial District (Crystal Cutters' Quarter), Administrative District (Iceglass Guildhall), Temple District (Hall of Reflections), Gate District (Clear Gate).
- **Main landmark:** **The Iceglass Spire** — tòa tháp pha lê đơn khối cao 180 m, bên trong có lõi sáng xoay liên tục phản chiếu khắp đồng bằng.
- **Terrain:** Đồng băng pha lê, rừng cột băng, hang tinh thể, hồ kính phẳng, sườn núi băng.
- **Climate:** Lạnh khô, trời trong, sương tinh thể lấp lánh, gió nhẹ.
- **Lighting:** Khúc xạ đa sắc qua pha lê, tia sáng chéo trong thành phố, đèn nội thất xanh-ngọc; bóng phản chiếu rõ.
- **Color palette:** Lam ngọc `#5AC8E8`, trắng pha lê `#F6FAFF`, hồng khúc xạ `#E8A8C8`, vàng nhạt `#F0E0A0`, tím thạch anh `#9A7AD8`.
- **Civilization:** Phường hội thợ cắt pha lê Iceglass và các gia tộc kiến trúc sư tinh thể; luật lệ dựa trên Guild Charter.
- **Culture:** Lễ Crystal Cutting, thi tạc tượng băng, trưng bày pha lê khúc xạ, kể chuyện "Trái Tim Băng".
- **Wildlife:** Crystal Crab, Glasswing Moth, Prism Snake, Ice Gecko, Shard Crow.
- **Wilderness areas:** **Crystal Fields** (cánh đồng tinh thể); **Mirror Flats** (đồng băng gương); **Shard Canyon** (hẻm núi mảnh pha lê).
- **Optional villages:** **Prismere** (`inst_f065_village_prismere_01`, làng thợ cắt pha lê); **Glintfjord** (`inst_f065_village_glintfjord_01`, làng đánh bắt cá băng).
- **Dungeon concept:** **The Crystal Heart Vault** — mỏ pha lê ngầm nhiều tầng, cầu kính dễ vỡ, bẫy gương hội tụ và phòng Prism Colossus.
- **Dungeon instance:** `mapId: f065_iceglass_dungeon`; `instanceKey: inst_f065_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f065_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **The Prism Colossus** — người khổng lồ pha lê đa diện cao 6 m, thân khúc xạ ánh sáng thành tia cắt.
- **Boss design:** Thân gồm nhiều mặt pha lê xoay; Phase 1 đấm đất và bắn tia khúc xạ; Phase 2 xoay mặt phản chiếu tạo 3 chùm tia quét; Phase 3 tự vỡ thành 5 mảnh bay rồi tái hợp gây nổ pha lê.
- **Main quest theme:** Giải phóng trái tim pha lê, đánh bại Prism Colossus, cứu Iceglass khỏi đổ vỡ và tìm dấu vết ký ức cổ trong tinh thể.
- **Exploration mechanics:** Xoay gương pha lê dẫn sáng mở cửa; đi cầu kính tránh mảnh vỡ; dùng tinh thể khúc xạ lộ đường ẩn; đập vỡ tường băng mỏng.
- **Level progression range:** Lv 321–325.
- **Instance connections:** `inst_f065_city_01` ↔ `inst_f065_outskirts_01` ↔ `inst_f065_dungeon_{runId}` → `inst_f065_boss_{runId}`; `inst_f065_village_prismere_01`, `inst_f065_village_glintfjord_01`, `inst_f065_secret_crystal_heart_01`.
- **Secret content:** **Crystal Heart Chamber** (`inst_f065_secret_crystal_heart_01`) sâu dưới The Iceglass Spire — trái tim pha lê nguyên thủy và bản đồ Iceglass.
- **Visual uniqueness rules:** Tòa nhà pha lê trong suốt cao tầng + khúc xạ đa sắc là độc quyền; cấm nhà gỗ, đá hay mái vòm cực quang đơn thuần.

### 066 — Snowgrave

- **Floor ID / Floor Name / Region ID:** `floor_66` · **Snowgrave** · `region_07_frozen`
- **World identity:** Thành phố cổ bị chôn vùi dưới tuyết với những đỉnh tháp nhô khỏi mặt tuyết, giàn khai quật treo và hầm mộ đá lạnh phát sáng đèn mỏ.
- **Lore summary:** Snowgrave từng là thủ đô của một đế chế mùa đông đã biến mất trong một đêm tuyết trắng; nay chỉ còn các nhà khảo cổ và người dân sống trên mái thành phố cổ. Ngôi mộ của Vị Vua Băng Cổ đã mở, và hồn ma của cả triều đại đang trỗi dậy dưới lớp băng.
- **Central city:** **Snowgrave** — thành phố khảo cổ quy mô lớn xây trên các mái và tháp của đô thị cổ chôn dưới tuyết, nối bằng giàn khai quật.
- **City architecture:** Đá xám cổ phủ tuyết, tháp vuông đổ nát nhô lên, mái lều da thú cho nhà khảo cổ, giàn gỗ treo đèn bão, cầu thang xoắn dẫn xuống hầm, cổng sắt rỉ phủ băng.
- **City districts:** Central Plaza (Excavation Square), Residential District (Tent Quarter), Commercial District (Relic Market), Industrial District (Diggers' Yard), Administrative District (Archive of Snowgrave), Temple District (Old Bell Chapel), Gate District (Grave Gate).
- **Main landmark:** **The Buried Crown Spire** — ngọn tháp cổ cao 150 m nhô khỏi tuyết, đỉnh gắn vương miện đá phủ băng của đế chế đã mất.
- **Terrain:** Đồng tuyết sâu, phế tích chôn vùi, hầm mộ đá, sông băng cắt ngang thành phố cổ, rừng thông chết.
- **Climate:** Lạnh ẩm, tuyết rơi dày, sương mù xám thường trực, đêm tĩnh lặng.
- **Lighting:** Đèn bão vàng ấm trong hầm, ánh xanh lạnh từ tuyết, bóng đổ dài trong hầm mộ; ánh sáng mờ ảo ban ngày.
- **Color palette:** Xám đá `#7A8088`, trắng tuyết xám `#E0E4E8`, xanh hầm lạnh `#3A5A6A`, vàng đèn bão `#E0B060`, nâu gỗ mục `#5A4838`.
- **Civilization:** Hội Khảo Cổ Snowgrave và hậu duệ của đế chế mùa đông; sống theo hội đồng khai quật và luật cấm mở mộ.
- **Culture:** Lễ Lantern of the Buried, kể chuyện đế chế mất tích, triển lãm cổ vật, nghi lễ tưởng niệm dưới hầm.
- **Wildlife:** Snowgrave Bat, Crypt Moth, Frozen Hound, Pale Raven, Tunnel Mole.
- **Wilderness areas:** **Buried District** (quận chôn vùi); **Frozen Chapel Field** (cánh đồng nhà nguyện); **Old Pine Graveyard** (nghĩa địa thông chết).
- **Optional villages:** **Relicrest** (`inst_f066_village_relicrest_01`, làng buôn cổ vật); **Lanternholm** (`inst_f066_village_lanternholm_01`, làng đèn hầm).
- **Dungeon concept:** **The King's Crypt** — hầm mộ vua băng nhiều tầng, hành lang quách đá, bẫy gai băng, thư viện đá và phòng Snowgrave Lich.
- **Dungeon instance:** `mapId: f066_snowgrave_dungeon`; `instanceKey: inst_f066_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f066_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Snowgrave Lich, the Frozen Sovereign** — xác ướp vua cổ mặc giáp đá phủ băng, tay cầm trượng sương.
- **Boss design:** Cao 3,8 m, giáp đá xám phủ băng; Phase 1 trượng băng và triệu hồi 2 lính xương băng; Phase 2 đóng băng nền theo vùng có telegraph; Phase 3 mở 4 hốc mộ phóng luồng sương.
- **Main quest theme:** Niêm phong lại lăng mộ vua băng, đánh bại Snowgrave Lich, bảo vệ kho cổ vật và đọc được ký ức về Frost Sigil.
- **Exploration mechanics:** Thắp đèn bão để soi đường hầm; dịch chuyển quách đá mở lối; tránh bẫy gai băng; dùng dây thừng vượt hố sụt.
- **Level progression range:** Lv 326–330.
- **Instance connections:** `inst_f066_city_01` ↔ `inst_f066_outskirts_01` ↔ `inst_f066_dungeon_{runId}` → `inst_f066_boss_{runId}`; `inst_f066_village_relicrest_01`, `inst_f066_village_lanternholm_01`, `inst_f066_secret_kings_crypt_01`.
- **Secret content:** **Frozen King's Crypt** (`inst_f066_secret_kings_crypt_01`) dưới hầm mộ chính — kho báu vua cổ và bản đồ dẫn tới Stormpeak.
- **Visual uniqueness rules:** Tháp cổ nhô khỏi tuyết + giàn khai quật + đèn bão là motif; cấm thành phố pha lê hay mái vòm kính hiện đại.

### 067 — Stormpeak

- **Floor ID / Floor Name / Region ID:** `floor_67` · **Stormpeak** · `region_07_frozen`
- **World identity:** Thành phố núi bão với các bậc thềm chắn gió, cột thu lôi khổng lồ, cáp treo vượt mây và sấm chớp tím đánh liên tục quanh đỉnh.
- **Lore summary:** Stormpeak nằm trên đỉnh núi nơi bão tuyết sinh ra từ thời First Architects; người dân xây tường chắn gió và thu sét để tồn tại. Một con chim khổng lồ tên Stormpeak Roc đã làm tổ trên đỉnh tháp sét, mỗi lần vỗ cánh lại gọi thêm giông bão.
- **Central city:** **Stormpeak** — thành phố nhiều tầng trên sườn núi bão, các thềm đá nối bằng cáp treo và thang sắt.
- **City architecture:** Đá đen-xám chống sét, tường chắn gió cong, mái kim loại nối đất, cột thu lôi pha lê, cáp treo cơ khí, nhà khoét đá có lò sưởi than, đèn điện tinh thể.
- **City districts:** Central Plaza (Thunder Terrace), Residential District (Windbreak Row), Commercial District (Storm Market), Industrial District (Lightning Works), Administrative District (Stormpeak Hall), Gate District (Sky Lift Gate).
- **Main landmark:** **The Stormpeak Needle** — cột thu lôi pha lê cao 200 m trên đỉnh núi, dẫn sét tím vào lò năng lượng của thành phố.
- **Terrain:** Đỉnh núi bão, vách đá dựng, mây giông, sông băng gãy, rừng thông nghiêng gió.
- **Climate:** Bão tuyết dữ dội, sấm chớp tím liên tục, gió giật cấp mạnh, nhiệt độ âm sâu.
- **Lighting:** Chớp tím trắng xé trời, đèn tinh thể điện xanh trong hầm, bóng tương phản cực mạnh.
- **Color palette:** Xám bão `#4A5260`, tím sét `#8A6AE8`, trắng chớp `#F4F8FF`, xanh điện `#4AD8E8`, đen đá `#1E222A`.
- **Civilization:** Người Stormpeak — thợ thu sét, kỹ sư cáp treo và lính gác núi; điều hành bởi Stormpeak Hall.
- **Culture:** Lễ Thunder Chorus, thi cột thu lôi, kể chuyện Roc, hát trong bão để giữ nhịp.
- **Wildlife:** Stormpeak Roc, Thunder Ram, Gale Hawk, Static Moth, Cliff Yeti.
- **Wilderness areas:** **Thunder Ridge** (sống núi sét); **Cloudbreak Cliff** (vách mây); **Windpines** (rừng thông nghiêng).
- **Optional villages:** **Windbreak** (`inst_f067_village_windbreak_01`, làng chắn gió); **Thunderfoot** (`inst_f067_village_thunderfoot_01`, làng dưới chân sét).
- **Dungeon concept:** **The Thunder Forge Vault** — hang núi ngầm nơi sét được dẫn vào lò rèn, hành lang điện, cầu sắt nhiễm điện và phòng Stormpeak Roc.
- **Dungeon instance:** `mapId: f067_stormpeak_dungeon`; `instanceKey: inst_f067_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f067_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Stormpeak Roc** — đại bàng bão khổng lồ sải cánh 14 m với lông kim loại dẫn điện tím.
- **Boss design:** Sải cánh 14 m, lông tím bạc; Phase 1 lao cắn và quạt cánh tạo gió; Phase 2 gọi 3 cột sét có vòng telegraph trên sàn; Phase 3 bay cao thả lông sét rơi rải rác.
- **Main quest theme:** Đánh bại Stormpeak Roc, ổn định mạng thu sét, mở tuyến cáp treo lên Winterhold và giải mã ghi chép về bão nguyên thủy.
- **Exploration mechanics:** Đi cáp treo giữa các thềm; nối mạch dẫn sét mở cổng; tránh vùng nhiễm điện; leo thang sắt khi gió lặng.
- **Level progression range:** Lv 331–335.
- **Instance connections:** `inst_f067_city_01` ↔ `inst_f067_outskirts_01` ↔ `inst_f067_dungeon_{runId}` → `inst_f067_boss_{runId}`; `inst_f067_village_windbreak_01`, `inst_f067_village_thunderfoot_01`, `inst_f067_secret_thunder_forge_01`.
- **Secret content:** **Thunder Forge** (`inst_f067_secret_thunder_forge_01`) dưới The Stormpeak Needle — lò rèn sét cổ và bản đồ Stormpeak.
- **Visual uniqueness rules:** Cột thu lôi khổng lồ + sấm tím + cáp treo núi là bộ nhận diện; cấm thành phố yên bình hay pha lê trong suốt.

### 068 — Winterhold

- **Floor ID / Floor Name / Region ID:** `floor_68` · **Winterhold** · `region_07_frozen`
- **World identity:** Pháo đài đế chế khổng lồ với ba vòng tường băng-đen đồng tâm, doanh trại mái vòm và quảng trường duyệt binh phủ tuyết.
- **Lore summary:** Winterhold là pháo đài quân sự tối cao của Frozen Dominion, nơi đế chế băng từng huấn luyện đội quân chống lại cái lạnh nguyên thủy. Đại tướng Frost Marshal đã tự phong ấn mình trong băng để chờ "trận chiến cuối cùng" — và giờ hắn tỉnh dậy, coi mọi kẻ xâm nhập là kẻ thù của đế chế.
- **Central city:** **Winterhold** — pháo đài-thành phố quy mô massive với ba vòng tường thành đồng tâm bao quanh cung điện đế chế.
- **City architecture:** Tường băng-đen khổng lồ cao 60 m, tháp canh vuông, mái vòm doanh trại, cầu nâng sắt, hào băng, đại lộ đá phủ tuyết, cửa cung điện chạm hình khiên băng.
- **City districts:** Central Plaza (Parade Ground), Royal District (Winterhold Palace), Residential District (Barracks Ward), Commercial District (Armory Market), Industrial District (Siege Forge), Administrative District (Imperial War Hall), Gate District (Outer Gate).
- **Main landmark:** **The Winterhold Imperial Wall** — bức tường băng-đen ba lớp dài 8 km, đỉnh có tháp chỉ huy phát sáng xanh.
- **Terrain:** Đồng băng rộng, hào băng, doanh trường tuyết, vách đá thấp, rừng thông chiến trường.
- **Climate:** Lạnh khô gay gắt, gió bắc mạnh, tuyết rơi đều, bầu trời xám thép.
- **Lighting:** Đèn pha tinh thể xanh trên tường, lửa lò rèn cam trong doanh trại, bóng tường dài; ánh sáng kỷ luật, lạnh lùng.
- **Color palette:** Đen băng `#1A2632`, xanh thép `#4A6A80`, trắng tuyết `#E8EEF2`, xám sắt `#6A7078`, cam lửa `#E07A3A`.
- **Civilization:** Đế chế quân sự Winterhold — quân đoàn Frost Legion, thợ rèn vũ khí và quý tộc chỉ huy; luật sắt của Imperial War Hall.
- **Culture:** Lễ Oath of the Wall, duyệt binh tuyết, thi đấu khiên băng, kể chuyện Frost Legion.
- **Wildlife:** War Hound, Snow Griffon, Frost Boar, Iron Crow, Armored Elk.
- **Wilderness areas:** **Outer Tundra** (đồng tuyết ngoại thành); **Siege Fields** (bãi chiến trận); **Frozen Moat** (hào băng).
- **Optional villages:** **Bastion** (`inst_f068_village_bastion_01`, làng tiền đồn); **Ironwinter** (`inst_f068_village_ironwinter_01`, làng rèn quân nhu).
- **Dungeon concept:** **The Imperial Winter Vault** — kho vũ khí ngầm dưới cung điện, hành lang doanh trại, bẫy cửa sập sắt và phòng Frost Marshal.
- **Dungeon instance:** `mapId: f068_winterhold_dungeon`; `instanceKey: inst_f068_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f068_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Imperial Frost Marshal** — đại tướng giáp băng-đen cao 4 m, cầm kích băng và khiên tháp.
- **Boss design:** Cao 4 m, giáp đen viền bạc; Phase 1 đâm kích và đập khiên; Phase 2 gọi 3 lính Frost Legion ảo ảnh; Phase 3 dậm đất tạo vòng băng lan và phóng kích xuyên sàn.
- **Main quest theme:** Vượt qua Frost Legion, đánh bại Imperial Frost Marshal, chiếm quyền chỉ huy Winterhold và mở đường tới Everfrost.
- **Exploration mechanics:** Mở cổng bằng mật lệnh thu được từ lính gác; vượt hào băng bằng cầu nâng; kích hoạt máy bắn đá phá tường; tránh bẫy cửa sập.
- **Level progression range:** Lv 336–340.
- **Instance connections:** `inst_f068_city_01` ↔ `inst_f068_outskirts_01` ↔ `inst_f068_dungeon_{runId}` → `inst_f068_boss_{runId}`; `inst_f068_village_bastion_01`, `inst_f068_village_ironwinter_01`, `inst_f068_secret_imperial_vault_01`.
- **Secret content:** **Imperial Winter Vault** (`inst_f068_secret_imperial_vault_01`) dưới War Hall — kho bí mật của đế chế và bản đồ dẫn tới Everfrost.
- **Visual uniqueness rules:** Ba vòng tường băng-đen đồng tâm + quảng trường duyệt binh là bộ nhận diện; cấm chợ dân sự ấm cúng hay cung điện pha lê.

### 069 — Everfrost

- **Floor ID / Floor Name / Region ID:** `floor_69` · **Everfrost** · `region_07_frozen`
- **World identity:** Thành phố trong lòng sông băng vĩnh cửu với các hang băng khổng lồ, thác băng đóng cứng và thang máy băng dẫn qua nhiều tầng băng xanh.
- **Lore summary:** Everfrost được khoét sâu vào con sông băng cổ nhất thế giới, nơi thời gian như ngừng trôi. Các thợ băng phát hiện một con voi ma mút khổng lồ bị đóng băng nguyên vẹn — và khi lõi băng tan chảy bất thường, Everfrost Mammoth tỉnh dậy, kéo theo cả dòng sông băng dịch chuyển.
- **Central city:** **Everfrost** — thành phố trong lòng sông băng quy mô massive, các quận nằm trên nhiều tầng hang băng nối bằng thang máy băng và cầu băng tự nhiên.
- **City architecture:** Vòm hang băng xanh khổng lồ, nhà chạm khắc trực tiếp vào vách băng, cửa sổ kính băng, thang máy tời băng, cầu băng tự nhiên, đèn tinh thể lục lam, thác băng treo.
- **City districts:** Central Plaza (Bluefall Hall), Residential District (Icevein Homes), Commercial District (Glacier Bazaar), Industrial District (Frost Carvers' Works), Administrative District (Glacier Council), Temple District (Hall of the Frozen Cascade), Gate District (Meltgate).
- **Main landmark:** **The Blue Ice Cascade** — thác băng khổng lồ cao 220 m đóng cứng giữa lòng thành phố, phát sáng xanh lam từ bên trong.
- **Terrain:** Sông băng khổng lồ, hang băng nhiều tầng, thác băng đóng cứng, hồ ngầm, khe băng sâu.
- **Climate:** Lạnh ổn định trong hang, gió hút qua khe băng, ánh sáng khúc xạ xanh lam.
- **Lighting:** Ánh xanh lam sâu xuyên qua băng dày, đèn tinh thể lục lam, phản chiếu lung linh trên vòm hang.
- **Color palette:** Lam sâu `#1E5A8A`, lục lam `#4AD0C8`, trắng băng `#E8F8FC`, xanh đen `#0E2A44`, bạc `#C0D4E0`.
- **Civilization:** Người Everfrost — thợ chạm băng, thủy thủ sông băng và học giả băng hà; điều hành bởi Glacier Council.
- **Culture:** Lễ Cascade Thaw, thi chạm khắc hang băng, kể chuyện voi ma mút, hát vang trong hang.
- **Wildlife:** Glacier Mammoth, Blue Ice Crab, Frost Penguin, Cave Seal, Crystal Eel.
- **Wilderness areas:** **Glacier Tunnels** (đường hầm sông băng); **Frozen Cascade Field** (cánh đồng thác băng); **Deep Crevasse** (khe băng sâu).
- **Optional villages:** **Bluefall** (`inst_f069_village_bluefall_01`, làng dưới thác băng); **Icevein** (`inst_f069_village_icevein_01`, làng mạch băng).
- **Dungeon concept:** **The Glacier Core Vault** — hang băng ngầm dưới Blue Ice Cascade, đường hầm trơn trượt, bẫy băng rơi và phòng Everfrost Mammoth.
- **Dungeon instance:** `mapId: f069_everfrost_dungeon`; `instanceKey: inst_f069_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f069_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Everfrost Mammoth** — voi ma mút băng khổng lồ cao 6 m với ngà băng trong suốt dài 4 m.
- **Boss design:** Cao 6 m, thân phủ lông tuyết trắng; Phase 1 húc ngà và giẫm chân; Phase 2 thổi luồng hàn khí hình quạt; Phase 3 gọi 3 mảnh băng rơi từ trần hang theo vòng telegraph.
- **Main quest theme:** Ổn định dòng sông băng, đánh bại Everfrost Mammoth, giải cứu các làng hang và mở lối lên Frozen Throne.
- **Exploration mechanics:** Trượt theo đường hầm băng; kích hoạt thang máy băng; phá màng băng mỏng; né vùng băng nứt dưới chân.
- **Level progression range:** Lv 341–345.
- **Instance connections:** `inst_f069_city_01` ↔ `inst_f069_outskirts_01` ↔ `inst_f069_dungeon_{runId}` → `inst_f069_boss_{runId}`; `inst_f069_village_bluefall_01`, `inst_f069_village_icevein_01`, `inst_f069_secret_glacier_core_01`.
- **Secret content:** **Glacier Core** (`inst_f069_secret_glacier_core_01`) sau Blue Ice Cascade — lõi sông băng cổ và bản đồ dẫn tới Frozen Throne.
- **Visual uniqueness rules:** Thành phố trong hang băng xanh lam + thác băng đóng cứng là độc quyền; cấm tháp pha lê ngoài trời hay tường thành quân sự.

### 070 — Frozen Throne

- **Floor ID / Floor Name / Region ID:** `floor_70` · **Frozen Throne** · `region_07_frozen`
- **World identity:** Thủ đô tối cao trên ngai băng khổng lồ giữa biển băng vĩnh cửu, nơi cung điện băng cao vút và cực quang xoáy quanh ngọn tháp trung tâm.
- **Lore summary:** Frozen Throne là đỉnh cao của Frozen Dominion, nơi Frost Monarch ngự trên ngai băng giữ Ấn Băng và phong ấn cửa ngõ xuống Infernal Realm. Khi người chơi đánh bại Frost Monarch, họ biết được rằng hàn khí của Frozen Dominion chỉ là lớp vỏ bọc cho ngọn lửa nguyên thủy đang chờ dưới đáy — và "The Unmaking" đã chạm tới cả trái tim băng.
- **Central city:** **Frozen Throne** — thủ đô cung điện băng trên biển băng, các tòa tháp băng trắng-xanh vươn cao 200 m quanh ngai trung tâm.
- **City architecture:** Cung điện băng trắng-xanh khổng lồ, tháp nhọn cao 200 m, cầu băng cong, vòm cực quang, sảnh đá pha lê, đèn tinh thể xanh-bạc, cổng chạm hình ngọn lửa bị đóng băng.
- **City districts:** Central Plaza (Throne Ring), Royal District (Palace of the Frozen Monarch), Residential District (Crown Ward), Commercial District (Aurora Bazaar), Industrial District (Frost Crystal Works), Administrative District (Winter Court), Temple District (Winterheart Chapel), Gate District (Thronegate).
- **Main landmark:** **The Frozen Throne** — ngai băng khổng lồ cao 120 m giữa cung điện, phía sau là cánh cổng băng chặn ngọn lửa Infernal Realm.
- **Terrain:** Biển băng vĩnh cửu, tháp băng, vực sâu đóng băng, vòm cực quang xoáy, dãy núi băng xa.
- **Climate:** Cực lạnh, không khí tĩnh lặng, cực quang xoáy liên tục, tuyết tinh thể lấp lánh.
- **Lighting:** Cực quang lam-tím xoáy, ánh băng trắng-xanh, đèn tinh thể bạc; tương phản ánh sáng lạnh đầy uy nghi.
- **Color palette:** Xanh cực quang `#4AD8E8`, tím sâu `#5A3A8A`, trắng băng `#F8FCFF`, bạc `#C8D4E0`, xanh đêm `#102848`.
- **Civilization:** Triều đình Frozen Dominion, Frost Monarch và các Frost Warden tối cao; nơi hội tụ đại diện mọi vùng Region 7.
- **Culture:** Lễ Winterheart Vigil, thi hành quyết định của Winter Court, kể sử thi "Ngọn Lửa Dưới Băng", nghi lễ đổi gác ngai.
- **Wildlife:** Frost Dragon Whelp, Ice Lion, Aurora Stag, Frozen Phoenix, Throne Wolf.
- **Wilderness areas:** **Eternal Ice Sea** (biển băng); **Aurora Vortex** (xoáy cực quang); **Throne Cliffs** (vách ngai băng).
- **Optional villages:** **Crownwatch** (`inst_f070_village_crownwatch_01`, làng canh ngai); **Winterrest** (`inst_f070_village_winterrest_01`, làng nghỉ chân dưới cực quang).
- **Dungeon concept:** **The Winterheart Vault** — cung điện ngầm dưới Frozen Throne, sảnh pha lê, cầu băng vỡ, bẫy hàn khí và phòng Frost Monarch.
- **Dungeon instance:** `mapId: f070_frozen_throne_dungeon`; `instanceKey: inst_f070_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f070_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f070_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Frost Monarch, King Aldric the Unthawed** — quốc vương băng với giáp pha lê trắng-xanh và đại kiếm hàn khí.
- **Boss design:** Cao 4,6 m, giáp băng trắng-xanh, áo choàng cực quang; Phase 1 chém kiếm băng và phóng mảnh băng; Phase 2 đóng băng 3 vùng sàn có telegraph và triệu hồi 2 Frost Warden; Phase 3 mở vòng cực quang xoáy quanh sân, đổi gió băng theo chiều kim đồng hồ.
- **Main quest theme:** Đánh bại Frost Monarch, ổn định Frost Sigil, hé lộ cửa ngõ xuống Infernal Realm và manh mối về ngọn lửa nguyên thủy dưới băng.
- **Exploration mechanics:** Đi cầu băng cong; xoay vòng cực quang mở cổng cung điện; thắp bát lửa băng để giữ ấm; dùng gương băng bẻ tia cực quang.
- **Level progression range:** Lv 346–350.
- **Instance connections:** `inst_f070_city_01` ↔ `inst_f070_outskirts_01` ↔ `inst_f070_dungeon_{runId}` → `inst_f070_boss_{runId}` → `inst_f070_raid_{runId}`; `inst_f070_village_crownwatch_01`, `inst_f070_village_winterrest_01`, `inst_f070_secret_winterheart_core_01`; **Frost Ascent** → `inst_f071_city_01` (Floor 071 — Inferna).
- **Secret content:** **Winterheart Core** (`inst_f070_secret_winterheart_core_01`) dưới Frozen Throne — lõi Ấn Băng, bản đồ 100 Floor và lời cảnh báo về The Unmaking.
- **Visual uniqueness rules:** Ngai băng khổng lồ + cực quang xoáy + cung điện trắng-xanh trên biển băng là độc quyền; cấm bất kỳ sắc lửa nóng nào ngoài cổng bị phong ấn.

---

## REGION 08 — INFERNAL REALM (Floors 071–080)

### 071 — Inferna

- **Floor ID / Floor Name / Region ID:** `floor_71` · **Inferna** · `region_08_infernal`
- **World identity:** Thủ đô địa ngục với các tháp obsidian sừng quỷ, kênh dung nham đóng vai trò đường phố và những brazier lửa đỏ không bao giờ tắt.
- **Lore summary:** Inferna là thủ đô của Infernal Realm, nơi Ember Sigil — Ấn Lửa nguyên thủy — được giữ trong lò lửa trung tâm. Sau khi cửa băng của Frozen Throne hé mở, hơi nóng tràn xuống đánh thức các thế lực địa ngục; Pit Warden Malgor đang siết chặt vòng phong tỏa quanh thành phố.
- **Central city:** **Inferna** — thủ đô obsidian quy mô massive xây trên cao nguyên dung nham, các tháp sừng đen bao quanh quảng trường lửa trung tâm.
- **City architecture:** Obsidian đen mài bóng, sắt đen rèn gai, mái vòm sừng quỷ, cầu xích qua kênh dung nham, tháp nhọn 130 m có cửa sổ lửa đỏ, đèn brazier khổng lồ, tường chắn nhiệt khắc ấn lửa.
- **City districts:** Central Plaza (Ember Ring), Royal District (Palace of Cinders), Residential District (Horn Ward), Commercial District (Brimstone Bazaar), Industrial District (Lava Smiths' Quarter), Administrative District (Pit Council Hall), Temple District (Shrine of the First Flame), Gate District (Cinder Gate).
- **Main landmark:** **The Crimson Spire** — tháp obsidian khổng lồ cao 180 m, đỉnh có brazier vĩnh cửu cháy xanh đỏ và giữ Ember Sigil.
- **Terrain:** Cao nguyên dung nham, kênh lava, đồng tro đen, vách bazan sắc nhọn, hang lửa.
- **Climate:** Cực nóng khô, gió tro, mưa tàn lửa nhẹ, nhiệt độ giảm nhẹ về đêm.
- **Lighting:** Ánh lửa đỏ-cam từ dung nham và brazier, ánh xanh tím của Ấn Lửa, bóng tối obsidian tương phản mạnh.
- **Color palette:** Đen obsidian `#16141A`, đỏ lửa `#D83A2A`, cam dung nham `#F07A2A`, vàng lưu huỳnh `#E8B84A`, tím địa ngục `#6A2A8A`.
- **Civilization:** Demonkin và các gia tộc quỷ lửa; xã hội phân tầng theo sức mạnh, điều hành bởi Pit Council và các Pit Wardens.
- **Culture:** Lễ Trial of Embers, đấu trường lửa, thi rèn vũ khí obsidian, kể sử thi "Ngọn Lửa Đầu Tiên".
- **Wildlife:** Hellhound, Ember Bat, Magma Salamander, Cinder Imp, Ash Raven.
- **Wilderness areas:** **Ember Plains** (đồng tro lửa); **Lava Channels** (kênh dung nham); **Basalt Spires** (rừng cột bazan).
- **Optional villages:** **Embergate** (`inst_f071_village_embergate_01`, làng cửa lửa); **Pyrelight** (`inst_f071_village_pyrelight_01`, làng thắp lửa).
- **Dungeon concept:** **The Pit Vault** — hầm đấu dưới Crimson Spire, hành lang obsidian, sàn lửa phun theo nhịp và phòng Pit Warden.
- **Dungeon instance:** `mapId: f071_inferna_dungeon`; `instanceKey: inst_f071_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f071_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Pit Warden Malgor** — quỷ chiến binh thân hình vạm vỡ với giáp obsidian và chùy lửa đỏ.
- **Boss design:** Cao 4,2 m, giáp obsidian viền dung nham; Phase 1 đập chùy và lao tới; Phase 2 gọi 3 cột lửa phun từ sàn có vòng telegraph; Phase 3 xoay chùy tạo vòng lửa lan rộng.
- **Main quest theme:** Đánh bại Pit Warden Malgor, ổn định Ember Sigil, mở tuyến đường qua Cinderfall để tiến sâu vào Infernal Realm.
- **Exploration mechanics:** Vượt cầu xích qua kênh dung nham; kích hoạt brazier mở cổng sắt; dùng khiên nhiệt băng qua vùng lửa; né dòng lava dâng theo nhịp.
- **Level progression range:** Lv 351–355.
- **Instance connections:** `inst_f071_city_01` ↔ `inst_f071_outskirts_01` ↔ `inst_f071_dungeon_{runId}` → `inst_f071_boss_{runId}`; `inst_f071_village_embergate_01`, `inst_f071_village_pyrelight_01`, `inst_f071_secret_ember_sigil_core_01`; quay lại `inst_f070_city_01` qua Frost Ascent.
- **Secret content:** **Ember Sigil Core** (`inst_f071_secret_ember_sigil_core_01`) dưới Crimson Spire — lõi Ember Sigil và bản đồ Infernal Realm.
- **Visual uniqueness rules:** Tháp obsidian sừng quỷ + kênh dung nham + brazier khổng lồ là bộ nhận diện; cấm tuyệt đối băng tuyết, đồng cỏ hay kiến trúc thánh đường trắng.

### 072 — Cinderfall

- **Floor ID / Floor Name / Region ID:** `floor_72` · **Cinderfall** · `region_08_infernal`
- **World identity:** Thành phố tro xám với mưa tro không ngừng rơi, nhà gạch đen mái bằng và những lò nung than hồng phát sáng trong sương tro.
- **Lore summary:** Cinderfall nằm dưới chân tro của núi lửa cổ, nơi người dân sống bằng nghề đốt than và lọc kim loại từ tro. Một con rồng tro khổng lồ tên Ashwing Wyrm đã chiếm lò nung lớn nhất, thổi tro phủ kín cả thành phố và biến bầu trời thành đêm vĩnh cửu.
- **Central city:** **Cinderfall** — thành phố gạch đen phủ tro quy mô lớn, các dãy nhà mái bằng nối nhau bằng cầu tro và ống khói đá.
- **City architecture:** Gạch bazan đen, mái bằng phủ tro xám, ống khói hình nón, lò nung than hồng, cầu thang gỗ hóa thạch, đèn lồng than đỏ, đường phố lát xỉ than.
- **City districts:** Central Plaza (Ash Square), Residential District (Soot Row), Commercial District (Coal Market), Industrial District (Great Kilns), Administrative District (Ashward Hall), Temple District (Chapel of Cinders), Gate District (Ashgate).
- **Main landmark:** **The Great Ash Kiln** — lò nung khổng lồ cao 110 m giữa thành phố, miệng lò luôn đỏ rực và phun cột tro cao 1 km.
- **Terrain:** Đồng tro, đồi xỉ than, mỏ than lộ thiên, khe núi lửa nguội, rừng cây hóa thạch.
- **Climate:** Nóng khô, mưa tro liên tục, sương tro làm giảm tầm nhìn, ban đêm lạnh nhẹ.
- **Lighting:** Ánh đỏ cam từ lò nung và than hồng, trời xám tro tối, đèn than nhấp nháy; bóng mờ ảo.
- **Color palette:** Xám tro `#6A6660`, đen than `#1C1A18`, đỏ than `#D84A2A`, cam hồng `#F0904A`, vàng tro `#C8A870`.
- **Civilization:** Người Cinderfall — thợ đốt than, thợ lọc kim loại và thương nhân than; tổ chức theo Ashward Hall và phường hội lò nung.
- **Culture:** Lễ Ashfall Remembrance, thi lọc kim loại, kể chuyện rồng tro, làm mặt nạ tro chống bụi.
- **Wildlife:** Ashwing Wyrm, Cinder Moth, Soot Hound, Coal Beetle, Ember Crow.
- **Wilderness areas:** **Ash Dunes** (đồi tro); **Fossil Wood** (rừng cây hóa thạch); **Kiln Fields** (cánh đồng lò nung).
- **Optional villages:** **Cindervale** (`inst_f072_village_cindervale_01`, làng lò than); **Sootmere** (`inst_f072_village_sootmere_01`, làng ven hồ tro).
- **Dungeon concept:** **The Ash Kiln Vault** — lò nung ngầm nhiều tầng, hành lang nóng, bẫy tro nóng phun và phòng Ashwing Wyrm.
- **Dungeon instance:** `mapId: f072_cinderfall_dungeon`; `instanceKey: inst_f072_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f072_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Ashwing Wyrm** — rồng tro khổng lồ sải cánh 12 m với vảy xám đen và hơi thở tro nóng.
- **Boss design:** Sải cánh 12 m, vảy tro xám; Phase 1 cắn và quét cánh tạo gió tro; Phase 2 bay lên phun luồng tro nóng hình nón; Phase 3 gọi 3 cột tro xoáy có telegraph trên sàn.
- **Main quest theme:** Dập tắt cơn cuồng nộ của Ashwing Wyrm, khôi phục lò nung, làm sạch bầu trời tro và tìm dấu vết của Ember Sigil.
- **Exploration mechanics:** Đi trên cầu tro tránh vùng sụt; kích hoạt van nước làm nguội đường; đốt lửa than để lộ cửa ẩn; dùng mặt nạ tro để qua vùng bụi mù.
- **Level progression range:** Lv 356–360.
- **Instance connections:** `inst_f072_city_01` ↔ `inst_f072_outskirts_01` ↔ `inst_f072_dungeon_{runId}` → `inst_f072_boss_{runId}`; `inst_f072_village_cindervale_01`, `inst_f072_village_sootmere_01`, `inst_f072_secret_ash_kiln_vault_01`.
- **Secret content:** **Ash Kiln Vault** (`inst_f072_secret_ash_kiln_vault_01`) dưới Great Ash Kiln — kho báu thợ lò cổ và bản đồ dẫn tới Ashen Maw.
- **Visual uniqueness rules:** Mưa tro xám + lò nung than hồng + mái bằng gạch đen là bộ nhận diện; cấm obsidian bóng loáng kiểu Inferna hay cây xanh.

### 073 — Ashen Maw

- **Floor ID / Floor Name / Region ID:** `floor_73` · **Ashen Maw** · `region_08_infernal`
- **World identity:** Thành phố vành đai xây quanh một vực núi lửa khổng lồ, các quận treo trên vách đá bằng xích sắt và cầu vòng qua miệng vực phát sáng đỏ.
- **Lore summary:** Ashen Maw được dựng quanh miệng vực sâu không đáy nơi dung nham chảy xuống lòng đất. Người dân treo nhà trên vách vực để lấy nhiệt và khai thác quặng. Một con rắn khổng lồ sống trong vực tên Chasm Wyrm Vorgath đã trườn lên, siết đứt nhiều cầu và đe dọa kéo cả thành phố xuống miệng vực.
- **Central city:** **Ashen Maw** — thành phố vòng quanh miệng vực quy mô massive, các quận nối nhau bằng cầu treo xích sắt và thang máy tời dọc vách.
- **City architecture:** Đá bazan đen khoét vách, nhà treo bằng xích sắt, cầu vòm qua miệng vực, tháp tời khổng lồ, mái kim loại chống nhiệt, đèn brazier treo dọc vách, cầu thang xoắn ốc.
- **City districts:** Central Plaza (Maw Rim Plaza), Residential District (Hanging Ward), Commercial District (Ore Bazaar), Industrial District (Vent Smelters), Administrative District (Rimward Hall), Temple District (Altar of the Deep), Gate District (Mawgate).
- **Main landmark:** **The Maw of Cinders** — miệng vực tròn đường kính 400 m với dòng dung nham đổ xuống như thác lửa khổng lồ.
- **Terrain:** Miệng núi lửa khổng lồ, vách đá thẳng đứng, thác dung nham, hang nhiệt, cầu đá tự nhiên.
- **Climate:** Nóng khô, gió nhiệt bốc lên từ vực, không khí lưu huỳnh, ban đêm vẫn ấm.
- **Lighting:** Ánh đỏ từ thác dung nham dưới vực hắt lên vách, đèn brazier treo, bóng đổ sâu hun hút.
- **Color palette:** Đen bazan `#1A1618`, đỏ thác lửa `#E84A2A`, cam sáng `#F89A3A`, xám khói `#7A7068`, vàng lưu huỳnh `#D8C050`.
- **Civilization:** Người Ashen Maw — thợ mỏ vách vực, thợ tời và thương nhân quặng; sống theo Rimward Hall và luật an toàn cầu xích.
- **Culture:** Lễ Drop of Cinders, thi kéo xích, kể chuyện rắn vực, làm dây cầu mới thay cầu cũ.
- **Wildlife:** Chasm Wyrm, Magma Bat, Rim Scorpion, Lava Vulture, Ash Spider.
- **Wilderness areas:** **Maw Rim** (vành vực); **Lava Falls** (thác dung nham); **Hanging Caverns** (hang treo vách).
- **Optional villages:** **Mawside** (`inst_f073_village_mawside_01`, làng vành vực); **Rimfall** (`inst_f073_village_rimfall_01`, làng dưới thác lửa).
- **Dungeon concept:** **The Maw Depths** — đường mòn vòng xuống vách vực, cầu xích đứt đoạn, bẫy nhiệt phun và phòng Chasm Wyrm.
- **Dungeon instance:** `mapId: f073_ashen_maw_dungeon`; `instanceKey: inst_f073_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f073_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Chasm Wyrm Vorgath** — rắn lửa khổng lồ dài 15 m sống trong miệng vực, vảy đen viền dung nham.
- **Boss design:** Dài 15 m, thân đốt xích; Phase 1 lao cắn và quật đuôi; Phase 2 lặn vào vực phun 3 luồng lửa từ miệng vực; Phase 3 trườn quanh đấu trường siết vòng lửa thu hẹp.
- **Main quest theme:** Đánh bại Chasm Wyrm Vorgath, gia cố cầu xích, cứu các quận treo và tìm đường lên Obsidian Forge.
- **Exploration mechanics:** Vượt cầu xích lung lay; dùng tời kéo cầu sập; tránh vùng nhiệt phun có dấu hiệu đỏ trên đá; đi thang máy vách vực.
- **Level progression range:** Lv 361–365.
- **Instance connections:** `inst_f073_city_01` ↔ `inst_f073_outskirts_01` ↔ `inst_f073_dungeon_{runId}` → `inst_f073_boss_{runId}`; `inst_f073_village_mawside_01`, `inst_f073_village_rimfall_01`, `inst_f073_secret_maw_heart_01`.
- **Secret content:** **Maw Heart** (`inst_f073_secret_maw_heart_01`) trên gờ đá giữa vực — lõi nhiệt cổ và bản đồ dẫn tới Obsidian Forge.
- **Visual uniqueness rules:** Thành phố vành vực treo bằng xích quanh miệng vực khổng lồ là độc quyền; cấm thành phố bằng phẳng hay cung điện trên cao.

### 074 — Obsidian Forge

- **Floor ID / Floor Name / Region ID:** `floor_74` · **Obsidian Forge** · `region_08_infernal`
- **World identity:** Thành trì công nghiệp địa ngục với các xưởng rèn khổng lồ bằng obsidian, cần cẩu sắt khổng lồ và kênh dung nham cấp nhiệt cho hàng trăm lò rèn.
- **Lore summary:** Obsidian Forge là trái tim công nghiệp của Infernal Realm, nơi vũ khí và giáp trụ cho cả vùng được rèn từ obsidian và sắt đen. Forge Titan Kaldor — cỗ máy chiến tranh cổ — đã chiếm lĩnh xưởng trung tâm và bắt đầu rèn một đội quân bất tử.
- **Central city:** **Obsidian Forge** — thành trì công nghiệp quy mô massive gồm các xưởng bậc thang, cầu trục sắt và ống khói phun lửa xanh.
- **City architecture:** Nhà xưởng obsidian khung sắt, mái vòm ống khói, cần cẩu xoay khổng lồ, sàn sắt trên kênh dung nham, băng tải than, tháp lò cao 140 m, đèn lò rèn trắng-xanh.
- **City districts:** Central Plaza (Anvil Square), Residential District (Smiths' Row), Commercial District (Iron Market), Industrial District (Great Foundries), Administrative District (Forge Syndicate Hall), Temple District (Shrine of the Forge), Gate District (Iron Gate).
- **Main landmark:** **The Obsidian Anvil** — đe rèn obsidian khổng lồ cao 100 m giữa xưởng trung tâm, mỗi nhịp búa làm rung chuyển thành phố.
- **Terrain:** Cao nguyên bazan, kênh dung nham nhân tạo, mỏ obsidian, đồi xỉ, hồ kim loại nóng chảy.
- **Climate:** Nóng khô, bụi sắt, tiếng búa vang liên tục, gió từ lò cao.
- **Lighting:** Ánh trắng-xanh từ kim loại nóng chảy, đỏ cam từ lò rèn, tia lửa bắn dày đặc; bóng công nghiệp sắc nét.
- **Color palette:** Đen obsidian `#18161E`, bạc thép `#A8B0B8`, trắng kim loại `#F0F4F8`, cam lò `#F07A2A`, xanh lò cao `#4AC8D8`.
- **Civilization:** Phường hội thợ rèn Obsidian Forge và các kỹ sư máy móc địa ngục; điều hành bởi Forge Syndicate.
- **Culture:** Lễ Great Hammer, thi rèn vũ khí, truyền nghề thợ cả, khắc tên thợ lên mỗi thanh kiếm.
- **Wildlife:** Forge Golem, Iron Beetle, Slag Hound, Ember Falcon, Magma Crab.
- **Wilderness areas:** **Slag Hills** (đồi xỉ); **Obsidian Quarry** (mỏ obsidian); **Foundry Canal** (kênh xưởng).
- **Optional villages:** **Anvilrest** (`inst_f074_village_anvilrest_01`, làng thợ rèn); **Slagtown** (`inst_f074_village_slagtown_01`, làng thu gom xỉ).
- **Dungeon concept:** **The Forge Depths** — xưởng ngầm dưới Obsidian Anvil, băng tải sắt, búa trời đập theo chu kỳ, bể kim loại nóng chảy và phòng Forge Titan.
- **Dungeon instance:** `mapId: f074_obsidian_forge_dungeon`; `instanceKey: inst_f074_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f074_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Forge Titan Kaldor** — người máy khổng lồ cao 6 m bằng obsidian và sắt đen, tay phải là búa tạ khổng lồ.
- **Boss design:** Cao 6 m, giáp obsidian viền kim loại nóng; Phase 1 đập búa tạo chấn động; Phase 2 triệu hồi 2 Forge Golem; Phase 3 kích hoạt búa trời đập 3 vùng có vòng telegraph.
- **Main quest theme:** Dừng dây chuyền vũ khí của Kaldor, giải phóng Obsidian Anvil, phá hủy đội quân bất tử và tìm đường tới Ember Cathedral.
- **Exploration mechanics:** Né búa trời theo nhịp; kích hoạt cần cẩu mở cầu; làm nguội bể kim loại bằng van; đi băng tải vượt kênh.
- **Level progression range:** Lv 366–370.
- **Instance connections:** `inst_f074_city_01` ↔ `inst_f074_outskirts_01` ↔ `inst_f074_dungeon_{runId}` → `inst_f074_boss_{runId}`; `inst_f074_village_anvilrest_01`, `inst_f074_village_slagtown_01`, `inst_f074_secret_obsidian_anvil_core_01`.
- **Secret content:** **Obsidian Anvil Core** (`inst_f074_secret_obsidian_anvil_core_01`) dưới Obsidian Anvil — lõi rèn nguyên thủy và bản đồ dẫn tới Ember Cathedral.
- **Visual uniqueness rules:** Xưởng rèn obsidian + cần cẩu + kênh kim loại nóng chảy là bộ nhận diện; cấm kiến trúc dân cư yên bình hay đền thờ trắng.

### 075 — Ember Cathedral

- **Floor ID / Floor Name / Region ID:** `floor_75` · **Ember Cathedral** · `region_08_infernal`
- **World identity:** Thành phố đền lửa với thánh đường đá đen mái vòm cao, cửa kính màu phát sáng đỏ cam và những bàn thờ lửa cháy vĩnh viễn.
- **Lore summary:** Ember Cathedral là trung tâm tôn giáo của Infernal Realm, nơi các tư tế lửa thờ Ngọn Lửa Đầu Tiên đã rèn nên thế giới. Hồng Y Lửa Seraphon đã bẻ cong giáo lý, biến ngọn lửa thanh tẩy thành lửa hủy diệt để hiến tế cả vùng đất.
- **Central city:** **Ember Cathedral** — thành phố thánh đường quy mô massive với thánh đường trung tâm cao 150 m và các tu viện lửa bao quanh quảng trường.
- **City architecture:** Đá đen gothic, mái vòm nhọn bay bổng, cửa kính màu đỏ-cam phát sáng, bàn thờ lửa, cột đá khắc ấn lửa, cầu vòm qua kênh than, đèn lồng lửa đỏ.
- **City districts:** Central Plaza (Pyre Square), Royal District (Palace of the Flame Cardinal), Residential District (Acolyte Ward), Commercial District (Candle Market), Industrial District (Incense & Oil Works), Administrative District (Synod Hall), Temple District (Great Ember Cathedral), Gate District (Flamegate).
- **Main landmark:** **The Great Ember Rose** — cửa kính màu hoa hồng khổng lồ đường kính 60 m trên thánh đường, phát sáng đỏ cam như mặt trời lửa.
- **Terrain:** Đồi đá đen, kênh than, vườn tro, hang lửa thiêng, vách đá bazan.
- **Climate:** Nóng khô, không khí thơm mùi nhang và than, gió ấm nhẹ, đêm đỏ mờ.
- **Lighting:** Ánh đỏ-cam xuyên qua kính màu, nến lửa hàng nghìn ngọn, đèn lồng đỏ; bóng thánh đường cao kịch tính.
- **Color palette:** Đen đá `#1A161C`, đỏ kính màu `#C82A3A`, cam lửa `#F08A3A`, vàng nến `#F0C86A`, tím khói `#5A3A6A`.
- **Civilization:** Giáo hội Ngọn Lửa Đầu Tiên, các tư tế lửa và tu sĩ đền; điều hành bởi Synod Hall.
- **Culture:** Lễ Ember Vespers, hát thánh ca lửa, rước đuốc qua kênh than, thi vẽ kính màu.
- **Wildlife:** Ember Seraph, Cinder Dove, Flame Hound, Pyre Moth, Ash Cat.
- **Wilderness areas:** **Cinder Hills** (đồi than); **Pilgrim Road** (đường hành hương lửa); **Sacred Ash Garden** (vườn tro thiêng).
- **Optional villages:** **Vesperlight** (`inst_f075_village_vesperlight_01`, làng đèn chiều); **Candlewick** (`inst_f075_village_candlewick_01`, làng làm nến).
- **Dungeon concept:** **The Cathedral Crypt** — hầm thánh đường dưới Great Ember Rose, hành lang kính màu, bẫy lửa thiêng và phòng Pyre Cardinal.
- **Dungeon instance:** `mapId: f075_ember_cathedral_dungeon`; `instanceKey: inst_f075_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f075_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Pyre Cardinal Seraphon** — hồng y lửa cao 3,8 m trong áo lễ đen-đỏ, cầm gậy thánh giá lửa.
- **Boss design:** Cao 3,8 m, áo lễ đen-đỏ cháy mép; Phase 1 phóng cầu lửa và quét gậy; Phase 2 gọi 3 cột lửa thiêng có vòng telegraph; Phase 3 mở vòng kính màu quanh sân, luân phiên lửa và bóng tối.
- **Main quest theme:** Lật đổ giáo lý sai lệch của Seraphon, cứu các tu sĩ lửa, khôi phục Ngọn Lửa Đầu Tiên và mở đường tới Searing March.
- **Exploration mechanics:** Thắp nến đỏ theo thứ tự mở cửa kính màu; đi qua cầu vòm tránh kênh than; phản chiếu ánh lửa bằng gương thánh đường; trốn vùng lửa thiêng.
- **Level progression range:** Lv 371–375.
- **Instance connections:** `inst_f075_city_01` ↔ `inst_f075_outskirts_01` ↔ `inst_f075_dungeon_{runId}` → `inst_f075_boss_{runId}`; `inst_f075_village_vesperlight_01`, `inst_f075_village_candlewick_01`, `inst_f075_secret_sacred_flame_vault_01`.
- **Secret content:** **Sacred Flame Vault** (`inst_f075_secret_sacred_flame_vault_01`) dưới bàn thờ chính — ngọn lửa nguyên thủy và bản đồ dẫn tới Searing March.
- **Visual uniqueness rules:** Thánh đường đá đen + cửa kính hoa hồng lửa + bàn thờ lửa là bộ nhận diện; cấm xưởng máy móc hay tháp obsidian trần trụi.

### 076 — Searing March

- **Floor ID / Floor Name / Region ID:** `floor_76` · **Searing March** · `region_08_infernal`
- **World identity:** Thành phố tiền tuyến trên vùng đất cháy với hàng rào xương, lều da chiến binh và những cột khói lửa dựng giữa bình nguyên nứt nẻ.
- **Lore summary:** Searing March là vùng đất cháy khô nơi quân đoàn địa ngục tập trung trước khi tiến lên Magma Crown. Searing Warlord Raghnar đang tập hợp chiến binh từ mọi tầng Infernal Realm để mở chiến dịch chinh phục, biến cả vùng đất thành chiến trường vĩnh cửu.
- **Central city:** **Searing March** — thành phố trại quân quy mô lớn trên bình nguyên cháy, các lều da và tháp gỗ-sắt bao quanh quảng trường chiến tranh.
- **City architecture:** Lều da thú lớn, tháp gỗ đen bọc sắt, hàng rào xương và cọc nhọn, cầu gỗ qua khe nứt, lò lửa dã chiến, cổng chiến tranh chạm sọ quỷ, đèn lồng da đỏ.
- **City districts:** Central Plaza (War Drum Square), Residential District (Camp Ward), Commercial District (Spoils Market), Industrial District (War Forge), Administrative District (Warlord's Hall), Temple District (Shrine of Victory), Gate District (Marchgate).
- **Main landmark:** **The Searing Standard** — cột cờ chiến tranh khổng lồ cao 100 m với ngọn lửa cháy trên đỉnh, nhìn thấy từ khắp bình nguyên.
- **Terrain:** Bình nguyên nứt nẻ, đất cháy, khe lửa, rừng cháy trụi, đồi đá đỏ.
- **Climate:** Cực nóng, gió khô rát, bão cát tro, đêm đỏ rực.
- **Lighting:** Ánh đỏ cam từ đất nứt và lửa trại, khói mù mịt, đèn lồng da đỏ; bóng chiến tranh kịch tính.
- **Color palette:** Đỏ đất cháy `#8A2A22`, cam lửa `#F07A2A`, đen khói `#1E1A18`, vàng cát `#D8B060`, nâu da `#6A4A32`.
- **Civilization:** Các bộ lạc chiến binh địa ngục và quân đoàn Warlord; luật chiến trường của Warlord's Hall.
- **Culture:** Lễ War Drum, thi đấu chiến binh, kể chiến công, khắc sẹo chiến trận lên giáp.
- **Wildlife:** Ember Steed, War Hyena, Searing Vulture, Magma Scorpion, Ash Boar.
- **Wilderness areas:** **Cracked Badlands** (đất nứt); **Charred Woods** (rừng cháy); **Scorch Dunes** (đồi cát tro).
- **Optional villages:** **Scorchpost** (`inst_f076_village_scorchpost_01`, làng tiền trạm); **Bonewatch** (`inst_f076_village_bonewatch_01`, làng canh xương).
- **Dungeon concept:** **The Burning Trenches** — chiến hào ngầm dưới bình nguyên, hầm trú quân, bẫy lửa địa lôi và phòng Searing Warlord.
- **Dungeon instance:** `mapId: f076_searing_march_dungeon`; `instanceKey: inst_f076_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f076_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Searing Warlord Raghnar** — chiến binh quỷ khổng lồ cưỡi chiến mã lửa, cầm đại đao rực lửa.
- **Boss design:** Cao 4 m trên chiến mã lửa; Phase 1 lao đao và chém quét; Phase 2 gọi 2 War Hyena và phóng lao lửa; Phase 3 xuống ngựa dậm đất tạo 3 vòng lửa lan.
- **Main quest theme:** Đánh tan chiến dịch của Raghnar, phá hủy Searing Standard, giải phóng tù binh và mở đường tới Hellbound Reach.
- **Exploration mechanics:** Tránh bãi lửa địa hình có khói; cưỡi dây qua khe nứt; đánh trống chiến mở cổng trại; dập lửa bằng bình nước khoáng.
- **Level progression range:** Lv 376–380.
- **Instance connections:** `inst_f076_city_01` ↔ `inst_f076_outskirts_01` ↔ `inst_f076_dungeon_{runId}` → `inst_f076_boss_{runId}`; `inst_f076_village_scorchpost_01`, `inst_f076_village_bonewatch_01`, `inst_f076_secret_war_banner_crypt_01`.
- **Secret content:** **War Banner Crypt** (`inst_f076_secret_war_banner_crypt_01`) dưới Searing Standard — mộ chiến binh cổ và bản đồ dẫn tới Hellbound Reach.
- **Visual uniqueness rules:** Bình nguyên cháy nứt + lều da + cột cờ lửa khổng lồ là bộ nhận diện; cấm thành phố đá cao tầng hay đền kính màu.

### 077 — Hellbound Reach

- **Floor ID / Floor Name / Region ID:** `floor_77` · **Hellbound Reach** · `region_08_infernal`
- **World identity:** Pháo đài quỷ với tường thành đen gai nhọn, hào lửa, cổng sừng khổng lồ và những nhà tù giam linh hồn treo bằng xích.
- **Lore summary:** Hellbound Reach là pháo đài giam giữ linh hồn và ác quỷ phản loạn của Infernal Realm. Demon Prince Belzagar — quản ngục tối cao — đã mở khóa các phòng giam sâu nhất để giải phóng quân đoàn quỷ bị phong ấn, đe dọa nhấn chìm cả vùng lửa.
- **Central city:** **Hellbound Reach** — pháo đài-thành phố quy mô massive với tường đen gai, tháp giam giữ và cầu xích treo lơ lửng trên hào lửa.
- **City architecture:** Tường obsidian đen gai nhọn cao 80 m, tháp giam nhiều tầng, cổng sừng quỷ, cầu xích treo, lồng sắt treo, hào lửa, đèn lồng đỏ máu, sàn sắt có gai.
- **City districts:** Central Plaza (Chain Square), Royal District (Belzagar's Keep), Residential District (Warden Ward), Commercial District (Soul Market), Industrial District (Chain Foundry), Administrative District (Prison Council), Temple District (Altar of Chains), Gate District (Hellgate).
- **Main landmark:** **The Hellbound Gate** — cổng thành hình đầu quỷ có sừng khổng lồ cao 120 m, miệng cổng là hào lửa cháy đỏ.
- **Terrain:** Đồng đá đen, hào lửa, vực xích, rừng gai sắt, hang giam ngầm.
- **Climate:** Nóng ngột ngạt, không khí lưu huỳnh, sấm đỏ trên trời, gió rít qua song sắt.
- **Lighting:** Ánh đỏ máu từ hào lửa, đèn lồng treo dọc tường, tia chớp đỏ; bóng giam giữ u tối.
- **Color palette:** Đen sắt `#141218`, đỏ máu `#A81E2A`, cam hào lửa `#E85A2A`, xám xích `#6A6A72`, tím quỷ `#4A1E6A`.
- **Civilization:** Quỷ ngục và các gia tộc cai ngục Hellbound; luật sắt của Prison Council, phân cấp theo chuỗi xích gắn vai.
- **Culture:** Lễ Breaking of Chains, thi đấu cai ngục, kể chuyện các linh hồn bị giam, khắc tên tù nhân lên xích.
- **Wildlife:** Chain Hound, Hell Raven, Prison Wraith, Barbed Imp, Lava Rat.
- **Wilderness areas:** **Chained Wastes** (đồng xích); **Hellfire Moat** (hào lửa); **Iron Briar Forest** (rừng gai sắt).
- **Optional villages:** **Chainhold** (`inst_f077_village_chainhold_01`, làng giữ xích); **Grimwatch** (`inst_f077_village_grimwatch_01`, làng canh cổng).
- **Dungeon concept:** **The Hellbound Cells** — nhà tù ngầm dưới Hellbound Gate, hành lang song sắt, bẫy xích quét và phòng Demon Prince.
- **Dungeon instance:** `mapId: f077_hellbound_reach_dungeon`; `instanceKey: inst_f077_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f077_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Demon Prince Belzagar** — quỷ vương cao 4,8 m với sừng đen khổng lồ, giáp xích đỏ và song kiếm gai.
- **Boss design:** Cao 4,8 m, giáp xích đỏ-đen; Phase 1 song kiếm chém nhanh; Phase 2 gọi 3 Prison Wraith và phóng xích kéo; Phase 3 mở vòng hào lửa thu hẹp và dịch chuyển tức thời.
- **Main quest theme:** Đóng lại các phòng giam sâu, đánh bại Demon Prince Belzagar, giải phóng linh hồn vô tội và tiến tới Magma Crown.
- **Exploration mechanics:** Mở khóa lồng bằng chìa thu từ cai ngục; đi cầu xích tránh vùng đứt; kéo cần gạt hạ cầu; né xích quét ngang hành lang.
- **Level progression range:** Lv 381–385.
- **Instance connections:** `inst_f077_city_01` ↔ `inst_f077_outskirts_01` ↔ `inst_f077_dungeon_{runId}` → `inst_f077_boss_{runId}`; `inst_f077_village_chainhold_01`, `inst_f077_village_grimwatch_01`, `inst_f077_secret_prison_vault_01`.
- **Secret content:** **Prison Vault** (`inst_f077_secret_prison_vault_01`) dưới Belzagar's Keep — phòng giam cổ nhất và bản đồ dẫn tới Magma Crown.
- **Visual uniqueness rules:** Tường gai đen + cổng đầu quỷ có sừng + cầu xích trên hào lửa là độc quyền; cấm kiến trúc mở hay quảng trường rộng.

### 078 — Magma Crown

- **Floor ID / Floor Name / Region ID:** `floor_78` · **Magma Crown** · `region_08_infernal`
- **World identity:** Đô thị trên đỉnh núi lửa với những thác dung nham đổ xuống bốn phía, cầu bazan đen và vòng đá lửa khổng lồ bao quanh miệng núi lửa.
- **Lore summary:** Magma Crown được xây quanh miệng núi lửa cao nhất Infernal Realm, nơi dung nham chảy thành bốn thác lửa xuống các tầng thấp hơn. Rồng núi lửa Ignarok đã chiếm vòng đá trung tâm, làm dòng magma dâng lên và biến các cầu bazan thành bẫy lửa.
- **Central city:** **Magma Crown** — đô thị núi lửa quy mô massive với các tháp bazan đen bao quanh miệng núi lửa và cầu đá bắc qua dòng magma.
- **City architecture:** Bazan đen nhiều lớp, mái đá chống nhiệt, cầu vòm bazan, ống dẫn magma, tháp quan sát phủ tro, đèn lồng dung nham, tường chắn nhiệt khắc hình rồng lửa.
- **City districts:** Central Plaza (Crown Ring), Royal District (Caldera Palace), Residential District (Magma Ward), Commercial District (Obsidian Market), Industrial District (Lava Mills), Administrative District (Caldera Council), Temple District (Shrine of the Dragon Flame), Gate District (Crown Gate).
- **Main landmark:** **The Magma Crown** — vòng đá bazan khổng lồ đường kính 300 m bao quanh miệng núi lửa, chảy dung nham vàng đỏ như vương miện.
- **Terrain:** Đỉnh núi lửa, miệng caldera, thác dung nham bốn phía, cầu bazan, hang nhiệt.
- **Climate:** Cực nóng, gió lửa khô, tro mịn, đêm đỏ chói.
- **Lighting:** Ánh vàng-đỏ rực từ miệng caldera, phản chiếu trên bazan đen, đèn dung nham; tương phản cực mạnh.
- **Color palette:** Đen bazan `#161214`, vàng magma `#F8B83A`, đỏ lửa `#E8422A`, cam cháy `#F87A2A`, xám tro `#7A6E66`.
- **Civilization:** Người Magma Crown — thợ lửa, tu sĩ rồng lửa và thương nhân obsidian; điều hành bởi Caldera Council.
- **Culture:** Lễ Crown Eruption, thi chạy cầu bazan, múa rồng lửa, kể chuyện Ignarok.
- **Wildlife:** Magma Drake, Lava Salamander, Caldera Phoenix, Ash Hound, Ember Lizard.
- **Wilderness areas:** **Caldera Rim** (vành caldera); **Lava Falls** (thác dung nham); **Basalt Bridges** (cầu bazan).
- **Optional villages:** **Lavafall** (`inst_f078_village_lavafall_01`, làng dưới thác lửa); **Basalt** (`inst_f078_village_basalt_01`, làng khai thác bazan).
- **Dungeon concept:** **The Caldera Vault** — đường hầm trong lòng núi lửa, cầu bazan sụp theo nhịp, dòng magma dâng và phòng Pyroclast Dragon.
- **Dungeon instance:** `mapId: f078_magma_crown_dungeon`; `instanceKey: inst_f078_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f078_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Pyroclast Dragon Ignarok** — rồng dung nham khổng lồ sải cánh 16 m với vảy đen nứt ánh vàng đỏ.
- **Boss design:** Sải cánh 16 m, vảy bazan nứt magma; Phase 1 lao cắn và quét đuôi; Phase 2 bay lên phun 3 luồng magma từ miệng; Phase 3 đáp xuống tạo vòng dung nham lan từ tâm.
- **Main quest theme:** Trấn áp Pyroclast Dragon Ignarok, ổn định dòng magma, cứu các quận dưới chân núi và mở đường tới Pyre Citadel.
- **Exploration mechanics:** Đi cầu bazan tránh nhịp magma dâng; kích hoạt van xả làm nguội lối đi; dùng khiên nhiệt vượt thác lửa; trèo vách bazan.
- **Level progression range:** Lv 386–390.
- **Instance connections:** `inst_f078_city_01` ↔ `inst_f078_outskirts_01` ↔ `inst_f078_dungeon_{runId}` → `inst_f078_boss_{runId}`; `inst_f078_village_lavafall_01`, `inst_f078_village_basalt_01`, `inst_f078_secret_magma_core_01`.
- **Secret content:** **Magma Core** (`inst_f078_secret_magma_core_01`) dưới miệng caldera — lõi nhiệt nguyên thủy và bản đồ dẫn tới Pyre Citadel.
- **Visual uniqueness rules:** Vòng bazan quanh miệng núi lửa + bốn thác dung nham là độc quyền; cấm thành phố đồng bằng hay kiến trúc gỗ.

### 079 — Pyre Citadel

- **Floor ID / Floor Name / Region ID:** `floor_79` · **Pyre Citadel** · `region_08_infernal`
- **World identity:** Cố đô địa ngục cổ đại với các ziggurat obsidian đổ nát, tượng quỷ khổng lồ và những giàn thiêu vĩnh cửu cháy giữa đồng tro.
- **Lore summary:** Pyre Citadel là thủ đô đầu tiên của Infernal Realm trước khi Inferna được dựng lên; nơi đây chôn giữ tro cốt các Ác Thần đời đầu. Pyre Archon Vorath — vị tổng lãnh cổ đại — đã thức tỉnh từ giàn thiêu trung tâm, tuyên bố sẽ thiêu rụi cả thế giới để tái sinh địa ngục.
- **Central city:** **Pyre Citadel** — thành phố cổ quy mô massive với các ziggurat obsidian, tượng quỷ khổng lồ và giàn thiêu trung tâm cao 100 m.
- **City architecture:** Ziggurat obsidian đổ nát, tượng quỷ đá đen khổng lồ, cột đá khắc ấn cổ, giàn thiêu sắt khổng lồ, cầu đá rêu lửa, đèn lửa cổ, tường thành nứt vỡ.
- **City districts:** Central Plaza (Pyre Square), Royal District (Archon's Ziggurat), Residential District (Ash Dwellers' Ward), Commercial District (Relic Market), Industrial District (Ancient Kilns), Administrative District (Elder Synod), Temple District (Temple of the Old Flame), Gate District (Old Gate).
- **Main landmark:** **The Eternal Pyre** — giàn thiêu khổng lồ cao 100 m cháy xanh-đỏ không bao giờ tắt, chứa tro cốt Ác Thần cổ đại.
- **Terrain:** Đồng tro cổ, ziggurat đổ nát, hố thiêu, cột bazan, hang mộ lửa.
- **Climate:** Nóng khô cổ xưa, tro mù mịt, gió than, bầu trời đỏ sẫm.
- **Lighting:** Ánh xanh-đỏ kỳ lạ từ Eternal Pyre, lửa thiêu vàng cam, bóng ziggurat khổng lồ; không khí cổ xưa uy nghi.
- **Color palette:** Đen cổ `#18161C`, đỏ sẫm `#8A2028`, xanh lửa `#3AB8B0`, vàng tro `#C8A050`, cam thiêu `#E87A3A`.
- **Civilization:** Hậu duệ cư dân địa ngục cổ và các tu sĩ giữ tro; điều hành bởi Elder Synod, ghi chép lịch sử trên bia đá.
- **Culture:** Lễ Old Flame Rite, thi khắc bia đá, kể sử thi Ác Thần, đốt đuốc xanh tưởng niệm.
- **Wildlife:** Pyre Wraith, Ash Mummy, Old Flame Serpent, Cinder Scarab, Ember Vulture.
- **Wilderness areas:** **Ash Dunes** (đồi tro cổ); **Ziggurat Ruins** (phế tích ziggurat); **Old Pyre Field** (cánh đồng giàn thiêu).
- **Optional villages:** **Pyrehold** (`inst_f079_village_pyrehold_01`, làng giữ lửa cổ); **Ashrest** (`inst_f079_village_ashrest_01`, làng nghỉ trên đồng tro).
- **Dungeon concept:** **The Ancient Pyre Tomb** — mộ ngầm dưới Archon's Ziggurat, hành lang bia đá, bẫy lửa xanh cổ và phòng Pyre Archon.
- **Dungeon instance:** `mapId: f079_pyre_citadel_dungeon`; `instanceKey: inst_f079_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f079_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Pyre Archon Vorath** — ác thần cổ đại cao 4,5 m bằng tro và obsidian, thân cháy lửa xanh-đỏ.
- **Boss design:** Cao 4,5 m, giáp obsidian nứt lửa xanh; Phase 1 quét trượng tro và phóng cầu lửa xanh; Phase 2 triệu hồi 2 Pyre Wraith; Phase 3 mở vòng lửa xanh-đỏ luân phiên trên sàn.
- **Main quest theme:** Chặn nghi lễ tái sinh địa ngục của Vorath, dập Eternal Pyre, đọc bia đá về nguồn gốc 100 tầng và mở đường tới Infernal Throne.
- **Exploration mechanics:** Đọc bia đá mở cửa ziggurat; tránh bẫy lửa xanh phun theo chu kỳ; dùng bình tro làm nguội lối đi; đi cầu đá qua hố thiêu.
- **Level progression range:** Lv 391–395.
- **Instance connections:** `inst_f079_city_01` ↔ `inst_f079_outskirts_01` ↔ `inst_f079_dungeon_{runId}` → `inst_f079_boss_{runId}`; `inst_f079_village_pyrehold_01`, `inst_f079_village_ashrest_01`, `inst_f079_secret_eternal_pyre_01`.
- **Secret content:** **Eternal Pyre Chamber** (`inst_f079_secret_eternal_pyre_01`) dưới Eternal Pyre — kho tro cốt Ác Thần và bản đồ dẫn tới Infernal Throne.
- **Visual uniqueness rules:** Ziggurat obsidian + tượng quỷ khổng lồ + giàn thiêu xanh-đỏ là độc quyền; cấm thành phố hiện đại hay kiến trúc gothic thánh đường.

### 080 — Infernal Throne

- **Floor ID / Floor Name / Region ID:** `floor_80` · **Infernal Throne** · `region_08_infernal`
- **World identity:** Thủ đô tối cao của Infernal Realm với ngai sắt đen khổng lồ trên biển dung nham, cung điện đen cao vút và những cổng lửa chặn lối lên Elysian Sanctuary.
- **Lore summary:** Infernal Throne là đỉnh cao của Infernal Realm, nơi Demon King Malgareth ngự trên ngai sắt đen giữ Ember Sigil và phong ấn cổng lửa dẫn lên Elysian Sanctuary. Khi bị đánh bại, hắn tiết lộ rằng ngọn lửa địa ngục chính là nhiên liệu của World Engine cổ đại — và The Unmaking đang rút cạn nó từ bên trong.
- **Central city:** **Infernal Throne** — thủ đô cung điện đen quy mô massive xây trên biển dung nham, các tháp sắt đen bao quanh ngai trung tâm.
- **City architecture:** Sắt đen và obsidian khổng lồ, cung điện nhiều tầng, tháp nhọn 200 m, cầu sắt qua biển dung nham, cổng lửa chạm ấn Ember, đèn lồng lửa đỏ-vàng, sàn đá khắc hình ngọn lửa vươn lên.
- **City districts:** Central Plaza (Throne Ring), Royal District (Palace of the Demon King), Residential District (Crown Ward), Commercial District (Infernal Bazaar), Industrial District (Royal Forge), Administrative District (Demon Court), Temple District (Shrine of the First Flame), Gate District (Thronegate).
- **Main landmark:** **The Infernal Throne** — ngai sắt đen khổng lồ cao 150 m giữa cung điện, phía sau là cổng lửa dẫn lên Elysian Sanctuary.
- **Terrain:** Biển dung nham, tháp sắt đen, cầu đá nóng, vực lửa, đảo obsidian.
- **Climate:** Cực nóng, không khí rung chuyển vì nhiệt, tro lửa bay, bầu trời đỏ sẫm.
- **Lighting:** Ánh đỏ-vàng từ biển dung nham, lửa xanh của Ấn Lửa, đèn lồng đen đỏ; tương phản ánh sáng và bóng tối cực đại.
- **Color palette:** Đen sắt `#121016`, đỏ địa ngục `#C82A2A`, vàng lửa `#F8B83A`, cam magma `#F06A2A`, tím hắc ám `#3A1A4A`.
- **Civilization:** Triều đình Infernal Realm, Demon King Malgareth và các Demon Lords; nơi hội tụ đại diện mọi vùng Region 8.
- **Culture:** Lễ Infernal Coronation, duyệt binh lửa, kể sử thi "Ngọn Lửa Và Hư Không", nghi lễ đổi gác ngai.
- **Wildlife:** Infernal Dragon Whelp, Hell Lion, Magma Serpent, Ember Phoenix, Throne Hound.
- **Wilderness areas:** **Molten Sea** (biển dung nham); **Black Iron Cliffs** (vách sắt đen); **Throne Caldera** (caldera ngai).
- **Optional villages:** **Throneguard** (`inst_f080_village_throneguard_01`, làng canh ngai); **Last Ember** (`inst_f080_village_last_ember_01`, làng than hồng cuối).
- **Dungeon concept:** **The Throne Vault** — cung điện ngầm dưới Infernal Throne, hành lang sắt đen, cầu magma dâng và phòng Demon King.
- **Dungeon instance:** `mapId: f080_infernal_throne_dungeon`; `instanceKey: inst_f080_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f080_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f080_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Infernal Monarch, Demon King Malgareth** — ma vương cao 5 m với sừng đen khổng lồ, giáp sắt đen nứt magma và đại kiếm lửa.
- **Boss design:** Cao 5 m, giáp sắt đen nứt đỏ; Phase 1 chém kiếm lửa và lao tới; Phase 2 mở 3 vòng magma xoáy và triệu hồi 2 Demon Lords; Phase 3 dựng cột lửa đen giữa sân, buộc người chơi di chuyển theo vành ngoài.
- **Main quest theme:** Đánh bại Demon King Malgareth, ổn định Ember Sigil, mở cổng lửa lên Elysian Sanctuary và mang theo sự thật về nhiên liệu của World Engine.
- **Exploration mechanics:** Đi cầu sắt qua biển dung nham; kích hoạt cổng lửa bằng Ấn Lửa; dùng khiên nhiệt vượt vùng magma; xoay trụ lửa mở cổng cung điện.
- **Level progression range:** Lv 396–400.
- **Instance connections:** `inst_f080_city_01` ↔ `inst_f080_outskirts_01` ↔ `inst_f080_dungeon_{runId}` → `inst_f080_boss_{runId}` → `inst_f080_raid_{runId}`; `inst_f080_village_throneguard_01`, `inst_f080_village_last_ember_01`, `inst_f080_secret_infernal_core_01`; **Ember Ascent** → `inst_f081_city_01` (Floor 081 — Elysia).
- **Secret content:** **Infernal Core Vault** (`inst_f080_secret_infernal_core_01`) dưới Infernal Throne — lõi Ember Sigil, bản đồ 100 Floor và lời cảnh báo về The Unmaking.
- **Visual uniqueness rules:** Ngai sắt đen khổng lồ + biển dung nham + cung điện đen đỏ là độc quyền; cấm mọi sắc trắng-thanh của Elysian Sanctuary hay băng tuyết.

---

## REGION 09 — ELYSIAN SANCTUARY (Floors 081–090)

### 081 — Elysia

- **Floor ID / Floor Name / Region ID:** `floor_81` · **Elysia** · `region_09_elysian`
- **World identity:** Thủ đô thánh địa trên mặt đất với các đền đài cẩm thạch trắng, vườn bậc thang xanh thẳm, kênh sen và vòm hào quang vàng bao quanh quảng trường trung tâm.
- **Lore summary:** Elysia là thủ đô của Elysian Sanctuary, nơi Elysian Sigil — Ấn Quang nguyên thủy — được gìn giữ trong vườn thánh trung tâm. Sau khi cổng lửa Infernal Realm mở, ánh sáng thanh tẩy của Elysia bắt đầu suy yếu vì một vết nứt vô hình đang rút cạn năng lượng của Ấn; Seraph Guardian Elara đang thử thách mọi kẻ bước vào.
- **Central city:** **Elysia** — thủ đô cẩm thạch trắng quy mô massive với các đền đài, vườn bậc thang, kênh sen và quảng trường hào quang.
- **City architecture:** Cẩm thạch trắng ốp vàng nhạt, mái vòm thanh thoát, hành lang cột tròn, vòm hào quang vàng, cầu đá trắng qua kênh sen, đài phun nước thánh, đèn lồng pha lê vàng, vườn treo mặt đất.
- **City districts:** Central Plaza (Halo Plaza), Royal District (Sanctum of Light), Residential District (Lotus Ward), Commercial District (Pilgrim Bazaar), Industrial District (Gardeners' Quarter), Administrative District (Sanctuary Council), Temple District (Great Temple of Dawn), Gate District (Elysian Gate).
- **Main landmark:** **The Elysian Halo** — vòng hào quang vàng khổng lồ đường kính 200 m lơ lửng trên Great Temple of Dawn, chiếu sáng toàn bộ thung lũng.
- **Terrain:** Đồng cỏ xanh thẳm, vườn bậc thang, kênh sen, đồi cẩm thạch, rừng sáng.
- **Climate:** Ôn hòa vĩnh cửu, nắng vàng dịu, gió nhẹ mang hương hoa, sương mai buổi sáng.
- **Lighting:** Nắng vàng ấm trong trẻo, ánh hào quang vàng từ Elysian Halo, phản chiếu trên kênh sen; bóng mềm thanh thoát.
- **Color palette:** Trắng cẩm thạch `#FAF8F2`, vàng hào quang `#F4D87A`, xanh lục thẳm `#4A9A6A`, hồng sen `#F0A8B8`, xanh trời nhạt `#A8D4F0`.
- **Civilization:** Người Elysian — tu sĩ ánh sáng, nghệ nhân vườn thánh và hiệp sĩ hộ vệ; điều hành bởi Sanctuary Council.
- **Culture:** Lễ Halo Blessing, hát thánh ca bình minh, thi cắm hoa sen, kể chuyện "Ánh Sáng Đầu Tiên".
- **Wildlife:** Golden Dove, Seraph Fawn, Lotus Koi, Halo Butterfly, Dawn Sparrow.
- **Wilderness areas:** **Lotus Canals** (kênh sen); **Sunlit Terraces** (vườn bậc thang); **Whispering Grove** (rừng sáng).
- **Optional villages:** **Halcyon** (`inst_f081_village_halcyon_01`, làng bình yên ven kênh); **Luminae** (`inst_f081_village_luminae_01`, làng thắp đèn hào quang).
- **Dungeon concept:** **The Sanctuary Vault** — hầm đền dưới Great Temple of Dawn, hành lang cột trắng, bẫy tia hào quang và phòng Seraph Guardian.
- **Dungeon instance:** `mapId: f081_elysia_dungeon`; `instanceKey: inst_f081_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f081_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Seraph Guardian Elara** — thiên thần hộ vệ cánh trắng-vàng, cầm thương ánh sáng và khiên hào quang.
- **Boss design:** Cao 3,8 m, giáp trắng-vàng, hai cánh lớn; Phase 1 đâm thương và quét cánh; Phase 2 tạo 3 cột sáng vàng có vòng telegraph; Phase 3 mở vòng hào quang xoay quanh đấu trường.
- **Main quest theme:** Vượt thử thách của Seraph Guardian Elara, ổn định Elysian Sigil, tìm nguyên nhân suy yếu của ánh sáng và tiến vào Verdant Halo.
- **Exploration mechanics:** Đi cầu đá qua kênh sen; thắp đèn hào quang theo thứ tự mở cửa đền; dùng gương trắng bẻ tia sáng; bước qua vùng sương mai làm lộ bậc đá ẩn.
- **Level progression range:** Lv 401–405.
- **Instance connections:** `inst_f081_city_01` ↔ `inst_f081_outskirts_01` ↔ `inst_f081_dungeon_{runId}` → `inst_f081_boss_{runId}`; `inst_f081_village_halcyon_01`, `inst_f081_village_luminae_01`, `inst_f081_secret_elysian_sigil_core_01`; quay lại `inst_f080_city_01` qua Ember Ascent.
- **Secret content:** **Elysian Sigil Core** (`inst_f081_secret_elysian_sigil_core_01`) dưới Sanctum of Light — lõi Elysian Sigil và bản đồ Elysian Sanctuary.
- **Visual uniqueness rules:** Cẩm thạch trắng + vườn bậc thang mặt đất + vòng hào quang vàng là bộ nhận diện; cấm đảo nổi trên mây kiểu Celestia hay lâu đài ngói đỏ kiểu Aethelgard.

### 082 — Verdant Halo

- **Floor ID / Floor Name / Region ID:** `floor_82` · **Verdant Halo** · `region_09_elysian`
- **World identity:** Thành phố xanh vĩnh cửu mọc hòa vào những cây cổ thụ khổng lồ, các đài cẩm thạch quấn dây leo và vòng hào quang lục quang bao quanh tán cây trung tâm.
- **Lore summary:** Verdant Halo là thành phố của sự sống, nơi rễ của Cây Thế Giới thứ hai vươn khắp lòng đất. Khi The Unmaking rỉ vào lòng đất, rễ cây hóa đen và Verdant Treant Sylvanor — người canh giữ rừng nguyên thủy — trở nên cuồng nộ, tấn công mọi kẻ lại gần.
- **Central city:** **Verdant Halo** — thành phố cây xanh quy mô massive, các đài cẩm thạch nằm trên cành và thân các cây cổ thụ nối nhau bằng cầu dây leo.
- **City architecture:** Thân cây cổ thụ khổng lồ đường kính 40 m, đài cẩm thạch trắng quấn dây leo, cầu dây leo đan, thang xoắn quanh thân cây, mái vòm lá, đèn lồng hoa phát sáng, vòm hào quang lục quang.
- **City districts:** Central Plaza (Green Ring), Residential District (Canopy Homes), Commercial District (Herb & Fruit Market), Industrial District (Botanists' Quarter), Administrative District (Verdant Council), Temple District (Shrine of the Worldroot), Gate District (Rootgate).
- **Main landmark:** **The Verdant Ring** — vòm cây khổng lồ uốn thành vòng tròn đường kính 250 m trên tán rừng, phát sáng lục quang dịu.
- **Terrain:** Rừng nguyên sinh, đồi xanh, thung lũng hoa, rễ cây khổng lồ, suối mạch ngầm.
- **Climate:** Ấm áp vĩnh cửu, ẩm nhẹ, nắng lọc qua tán lá, mưa bụi thường xuyên.
- **Lighting:** Ánh nắng xanh lọc qua tán lá, đèn hoa phát sáng, hào quang lục quang; bóng mát dịu.
- **Color palette:** Xanh lá thẳm `#2E7A4A`, lục non `#7AD88A`, trắng cẩm thạch `#F2F6EE`, vàng nắng `#E8D87A`, nâu gỗ `#5A4030`.
- **Civilization:** Người Verdant — thợ làm vườn, dược sư và hiệp sĩ rừng; điều hành bởi Verdant Council và các Đại Druid.
- **Culture:** Lễ Worldroot Bloom, thi ươm cây, hát ca dao rừng, khắc lời cảm tạ lên rễ cây.
- **Wildlife:** Verdant Stag, Moss Owl, Canopy Squirrel, Bloom Moth, Forest Unicorn.
- **Wilderness areas:** **Worldroot Forest** (rừng rễ thế giới); **Blossom Hills** (đồi hoa); **Green Spring** (suối xanh).
- **Optional villages:** **Greenhollow** (`inst_f082_village_greenhollow_01`, làng trong hốc cây); **Vinecrest** (`inst_f082_village_vinecrest_01`, làng dây leo).
- **Dungeon concept:** **The Root Vault** — hang rễ ngầm dưới cây trung tâm, hành lang rễ đan, bẫy gai leo và phòng Verdant Treant.
- **Dungeon instance:** `mapId: f082_verdant_halo_dungeon`; `instanceKey: inst_f082_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f082_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Verdant Treant Sylvanor** — thần cây khổng lồ cao 7 m với thân gỗ cổ, cành tay như gậy và rễ sống biết di chuyển.
- **Boss design:** Cao 7 m, thân gỗ phủ hoa và rêu; Phase 1 quét cành tay và giẫm chân; Phase 2 gọi 3 dây leo gai trồi lên có vòng telegraph; Phase 3 bẻ gãy rễ tạo vòng gai lan từ tâm.
- **Main quest theme:** Làm dịu cơn cuồng nộ của Sylvanor, thanh tẩy rễ cây nhiễm Unmaking, cứu rừng Verdant Halo và tiến tới Dawnveil.
- **Exploration mechanics:** Leo thân cây bằng thang xoắn; đi cầu dây leo; kích hoạt hoa phát sáng mở đường; né gai leo phun theo nhịp.
- **Level progression range:** Lv 406–410.
- **Instance connections:** `inst_f082_city_01` ↔ `inst_f082_outskirts_01` ↔ `inst_f082_dungeon_{runId}` → `inst_f082_boss_{runId}`; `inst_f082_village_greenhollow_01`, `inst_f082_village_vinecrest_01`, `inst_f082_secret_worldroot_sanctum_01`.
- **Secret content:** **Worldroot Sanctum** (`inst_f082_secret_worldroot_sanctum_01`) dưới lõi rễ — kho hạt giống cổ và bản đồ dẫn tới Dawnveil.
- **Visual uniqueness rules:** Thành phố trong tán cây cổ thụ + cầu dây leo + vòm hào quang lục quang là độc quyền; cấm nhà đá khô hay pha lê băng.

### 083 — Dawnveil

- **Floor ID / Floor Name / Region ID:** `floor_83` · **Dawnveil** · `region_09_elysian`
- **World identity:** Thành phố bình minh vàng trên sườn đồi phía đông với cổng mặt trời khổng lồ, gương thu ánh bình minh và các thềm đá vàng đón tia nắng đầu tiên.
- **Lore summary:** Dawnveil được xây trên ngọn đồi đầu tiên hứng ánh mặt trời của Elysian Sanctuary, nơi mỗi sáng người dân làm lễ đón bình minh. Một con griffin vàng khổng lồ tên Dawnveil Griffin Auriel đã chiếm cổng mặt trời, nuốt ánh sáng bình minh khiến cả thung lũng chìm trong hoàng hôn kéo dài.
- **Central city:** **Dawnveil** — thành phố bậc thang vàng quy mô massive trên sườn đồi đông, các đền đài trắng-vàng hướng về cổng mặt trời.
- **City architecture:** Đá vàng nhạt, cẩm thạch trắng, mái vòm vàng phản chiếu, cổng mặt trời hình tia, gương đồng khổng lồ trên mái, cầu thang rộng dẫn lên đồi, đèn lồng vàng, tháp chuông bình minh.
- **City districts:** Central Plaza (Sunrise Plaza), Royal District (Palace of Dawn), Residential District (Gold Terrace), Commercial District (Sunrise Market), Industrial District (Mirror Guild), Administrative District (Dawn Council), Temple District (Temple of First Light), Gate District (Sun Gate).
- **Main landmark:** **The Dawn Gate** — cổng mặt trời khổng lồ cao 110 m hướng về phía đông, mặt cổng phủ gương vàng thu trọn tia bình minh.
- **Terrain:** Đồi vàng, đồng lúa vàng, thềm đá, rừng cây ánh vàng, sông nhỏ phản chiếu nắng.
- **Climate:** Ôn hòa, nắng bình minh rực rỡ, gió đông ấm, chiều dịu mát.
- **Lighting:** Ánh vàng bình minh chói lọi phản chiếu qua gương, đèn lồng vàng ấm, bóng dài buổi sáng; ánh sáng phương đông đặc trưng.
- **Color palette:** Vàng bình minh `#F6C85A`, cam đào `#F4A86A`, trắng ngà `#FCF8EE`, xanh trời `#9AD0F0`, vàng đồng `#C89A4A`.
- **Civilization:** Người Dawnveil — tu sĩ bình minh, thợ gương và nông dân đồng vàng; điều hành bởi Dawn Council.
- **Culture:** Lễ First Ray, thi làm gương thu sáng, hát ca bình minh, thi bánh mì vàng.
- **Wildlife:** Dawn Griffin, Golden Swallow, Sun Hound, Morning Fawn, Ray Moth.
- **Wilderness areas:** **Golden Slope** (sườn đồi vàng); **Mirror Terraces** (thềm gương); **Sunrise River** (sông bình minh).
- **Optional villages:** **Sunhollow** (`inst_f083_village_sunhollow_01`, làng trong thung lũng nắng); **Sunrest** (`inst_f083_village_sunrest_01`, làng nghỉ ven đồi vàng).
- **Dungeon concept:** **The Sunmirror Crypt** — hầm đền dưới Dawn Gate, hành lang gương, bẫy tia sáng hội tụ và phòng Dawn Griffin.
- **Dungeon instance:** `mapId: f083_dawnveil_dungeon`; `instanceKey: inst_f083_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f083_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Dawnveil Griffin Auriel** — griffin vàng khổng lồ sải cánh 12 m với lông vàng phát sáng.
- **Boss design:** Sải cánh 12 m, đầu đại bàng vàng, thân sư tử trắng; Phase 1 lao móng vuốt và quạt cánh; Phase 2 bay cao phóng 3 tia nắng hội tụ; Phase 3 gọi vòng lửa mặt trời xoay quanh đấu trường.
- **Main quest theme:** Giải phóng cổng mặt trời khỏi Auriel, trả lại bình minh cho thung lũng, đánh bại griffin và tiến tới Golden Meadow.
- **Exploration mechanics:** Xoay gương đồng hướng tia sáng mở cửa; đi thềm đá lúc bình minh; né tia sáng hội tụ theo chu kỳ; leo bậc thang gió.
- **Level progression range:** Lv 411–415.
- **Instance connections:** `inst_f083_city_01` ↔ `inst_f083_outskirts_01` ↔ `inst_f083_dungeon_{runId}` → `inst_f083_boss_{runId}`; `inst_f083_village_sunhollow_01`, `inst_f083_village_sunrest_01`, `inst_f083_secret_sunmirror_vault_01`.
- **Secret content:** **Sunmirror Vault** (`inst_f083_secret_sunmirror_vault_01`) dưới Dawn Gate — gương mặt trời nguyên thủy và bản đồ dẫn tới Golden Meadow.
- **Visual uniqueness rules:** Cổng mặt trời vàng + gương đồng thu sáng + thềm đồi đông là độc quyền; cấm hoa sen hồng kiểu Lotus Heaven hay băng tuyết.

### 084 — Golden Meadow

- **Floor ID / Floor Name / Region ID:** `floor_84` · **Golden Meadow** · `region_09_elysian`
- **World identity:** Thành phố đồng cỏ thiêng rộng lớn với những đình cẩm thạch trắng rải trên biển cỏ vàng, chuông gió khổng lồ và đường mòn đá dẫn qua đồng hoa.
- **Lore summary:** Golden Meadow là vùng đồng cỏ thiêng nơi người Elysian chăn thả những đàn hươu vàng và thu hoạch lúa mì thánh. Golden Stag Sovereign Solari — chúa tể đàn hươu vàng — đã bị một luồng bóng tối từ The Unmaking nhiễm vào sừng, trở nên hung dữ và dẫn đàn thú tấn công các đình làng.
- **Central city:** **Golden Meadow** — thành phố-đồng cỏ quy mô massive với các đình cẩm thạch trắng, cối xay gió vàng và quảng trường cỏ thiêng.
- **City architecture:** Đình cẩm thạch trắng mái vòm mở, cột tròn mảnh, sàn đá lát vòng tròn, chuông gió vàng khổng lồ, hàng rào đá thấp, cầu gỗ qua suối, đèn lồng cỏ phát sáng, cối xay gió vải vàng.
- **City districts:** Central Plaza (Meadow Ring), Royal District (Pavilion of the Stag), Residential District (Grass Homes), Commercial District (Harvest Market), Industrial District (Golden Mill Quarter), Administrative District (Meadow Council), Temple District (Shrine of the Golden Field), Gate District (Fieldgate).
- **Main landmark:** **The Golden Sanctuary Pavilion** — đình cẩm thạch trắng khổng lồ đường kính 120 m giữa đồng, mái vòm vàng phản chiếu nắng như mặt trời thứ hai.
- **Terrain:** Đồng cỏ vàng mênh mông, đồi thấp, suối nhỏ, rừng cây vàng, đồng hoa thánh.
- **Climate:** Ôn hòa, nắng ấm, gió nhẹ làm sóng cỏ, sáng có sương vàng.
- **Lighting:** Nắng vàng trải rộng, phản chiếu trên cỏ vàng, đèn lồng cỏ; bóng mềm trải dài.
- **Color palette:** Vàng cỏ `#E8C860`, xanh vàng `#B8C86A`, trắng cẩm thạch `#FAF8F0`, nâu rơm `#B09050`, xanh trời `#A0D0F0`.
- **Civilization:** Người Meadow — nông dân thánh, người chăn hươu và thợ làm chuông gió; điều hành bởi Meadow Council.
- **Culture:** Lễ Harvest of Light, thi làm chuông gió, đua hươu vàng, hát đồng dao mùa gặt.
- **Wildlife:** Golden Stag, Meadow Lark, Sun Rabbit, Wind Fox, Harvest Bee.
- **Wilderness areas:** **Golden Fields** (đồng vàng); **Windmill Hills** (đồi cối xay); **Stag Prairie** (đồng hươu).
- **Optional villages:** **Meadowgate** (`inst_f084_village_meadowgate_01`, làng cổng đồng); **Windchime** (`inst_f084_village_windchime_01`, làng chuông gió).
- **Dungeon concept:** **The Golden Barrow** — gò mộ cổ dưới đồng cỏ, hành lang đá trắng, bẫy lúa vàng gai và phòng Golden Stag Sovereign.
- **Dungeon instance:** `mapId: f084_golden_meadow_dungeon`; `instanceKey: inst_f084_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f084_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Golden Stag Sovereign Solari** — hươu vàng khổng lồ cao 4,5 m với cặp sừng vàng phát sáng và vệt bóng tối trên sừng.
- **Boss design:** Cao 4,5 m, bộ lông vàng óng; Phase 1 húc sừng và đá hậu; Phase 2 gọi 3 luồng sáng vàng từ sừng quét theo đường thẳng; Phase 3 gọi 2 bóng hươu ảo ảnh cùng lao.
- **Main quest theme:** Thanh tẩy sừng của Solari, bảo vệ mùa gặt thiêng, đánh bại chúa hươu và tiến tới Seraph's Rest.
- **Exploration mechanics:** Đi đường mòn đá qua đồng cỏ; kéo dây chuông gió mở cổng đình; tránh vùng cỏ vàng gai phun; cưỡi luồng gió qua suối.
- **Level progression range:** Lv 416–420.
- **Instance connections:** `inst_f084_city_01` ↔ `inst_f084_outskirts_01` ↔ `inst_f084_dungeon_{runId}` → `inst_f084_boss_{runId}`; `inst_f084_village_meadowgate_01`, `inst_f084_village_windchime_01`, `inst_f084_secret_goldenseed_vault_01`.
- **Secret content:** **Golden Seed Vault** (`inst_f084_secret_goldenseed_vault_01`) dưới Golden Sanctuary Pavilion — hạt giống vàng nguyên thủy và bản đồ dẫn tới Seraph's Rest.
- **Visual uniqueness rules:** Đồng cỏ vàng mênh mông + đình cẩm thạch trắng + chuông gió khổng lồ là độc quyền; cấm thành phố đông đặc hay núi cao.

### 085 — Seraph's Rest

- **Floor ID / Floor Name / Region ID:** `floor_85` · **Seraph's Rest** · `region_09_elysian`
- **World identity:** Thánh địa trên cao nguyên cẩm thạch trắng với các đền thờ cánh thiên thần, hồ nước chữa lành và những tháp hợp xướng vang vọng khắp thung lũng.
- **Lore summary:** Seraph's Rest là nơi các Seraph hộ vệ nghỉ ngơi và truyền dạy ánh sáng cho người Elysian. Khi The Unmaking chạm tới đây, Seraph Azrael — người giữ Thử Thách Ánh Sáng — bắt đầu thanh lọc nhầm cả người vô tội, biến thánh địa thành phòng thử thách khắc nghiệt.
- **Central city:** **Seraph's Rest** — thành phố đền đài quy mô massive trên cao nguyên trắng, các tháp hợp xướng và đền cánh bao quanh hồ chữa lành.
- **City architecture:** Cẩm thạch trắng tinh, đền mái vòm cánh thiên thần, tháp hợp xướng cao 140 m có cửa âm thanh, hành lang cột đôi, hồ chữa lành viền vàng, cầu thang trắng rộng, đèn lồng pha lê trắng.
- **City districts:** Central Plaza (Choir Plaza), Royal District (Hall of Wings), Residential District (Seraph Ward), Commercial District (Pilgrim Market), Industrial District (Candle & Choir Bell Works), Administrative District (Seraph Synod), Temple District (Great Hall of Wings), Gate District (Ascend Gate).
- **Main landmark:** **The Hall of Wings** — đền thờ khổng lồ với 12 đôi cánh đá trắng cao 100 m vươn lên trời, phát sáng vàng dịu.
- **Terrain:** Cao nguyên trắng, hồ chữa lành, vườn thánh, vách đá trắng, rừng cây ánh sáng.
- **Climate:** Mát trong, nắng vàng nhẹ, gió thanh, tiếng chuông và hợp xướng vang xa.
- **Lighting:** Ánh trắng-vàng dịu từ đền và hồ, tia sáng xiên qua cửa kính cánh, đèn pha lê trắng; bóng thanh khiết.
- **Color palette:** Trắng tinh `#FFFFFF`, vàng nhạt `#F4E0A0`, xanh hồ `#8AD4E8`, hồng phấn `#F4D0D8`, bạc `#D0D8E4`.
- **Civilization:** Tu sĩ Seraph, ca đoàn ánh sáng và hiệp sĩ thánh; điều hành bởi Seraph Synod.
- **Culture:** Lễ Choir of Wings, thi hợp xướng, kể chuyện các Seraph, nghi thức thanh tẩy bằng nước hồ.
- **Wildlife:** Seraph Dove, Winged Lamb, Halo Crane, White Peacock, Choir Sparrow.
- **Wilderness areas:** **Healing Pools** (hồ chữa lành); **White Plateau** (cao nguyên trắng); **Choir Woods** (rừng hợp xướng).
- **Optional villages:** **Wingrest** (`inst_f085_village_wingrest_01`, làng nghỉ cánh); **Choirholm** (`inst_f085_village_choirholm_01`, làng ca đoàn).
- **Dungeon concept:** **The Hall of Trials** — đền thử thách ngầm dưới Hall of Wings, hành lang cánh đá, bẫy vòng sáng và phòng Seraph Azrael.
- **Dungeon instance:** `mapId: f085_seraphs_rest_dungeon`; `instanceKey: inst_f085_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f085_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Seraph Azrael, the Trial Keeper** — thiên thần sáu cánh cao 4,2 m với giáp trắng-vàng và kiếm thử thách.
- **Boss design:** Cao 4,2 m, sáu cánh trắng phát sáng; Phase 1 chém kiếm và quét cánh; Phase 2 tạo 3 vòng sáng thu hẹp có vòng telegraph; Phase 3 tách thành 4 ảnh cánh bay quanh sân.
- **Main quest theme:** Chứng minh ánh sáng chân chính trước Seraph Azrael, giải thoát các tu sĩ bị giam trong thử thách, khôi phục hồ chữa lành và tiến tới Aurora Vale.
- **Exploration mechanics:** Đi qua hồ chữa lành hồi phục; đánh chuông hợp xướng đúng cao độ mở cửa; dùng gương cánh bẻ tia sáng; né vòng sáng thu hẹp.
- **Level progression range:** Lv 421–425.
- **Instance connections:** `inst_f085_city_01` ↔ `inst_f085_outskirts_01` ↔ `inst_f085_dungeon_{runId}` → `inst_f085_boss_{runId}`; `inst_f085_village_wingrest_01`, `inst_f085_village_choirholm_01`, `inst_f085_secret_seraph_archive_01`.
- **Secret content:** **Seraph Archive** (`inst_f085_secret_seraph_archive_01`) dưới Hall of Wings — thư viện ghi chép về First Architects và bản đồ dẫn tới Aurora Vale.
- **Visual uniqueness rules:** Đền cánh trắng trên cao nguyên + tháp hợp xướng + hồ chữa lành là độc quyền; cấm đảo bay trên mây hay kiến trúc gỗ.

### 086 — Aurora Vale

- **Floor ID / Floor Name / Region ID:** `floor_86` · **Aurora Vale** · `region_09_elysian`
- **World identity:** Thành phố thung lũng xanh với những dải cực quang vàng-lục nhẹ nhàng bay trên đồng hoa, hồ phản chiếu và các thềm đá trắng chạy dọc sườn núi.
- **Lore summary:** Aurora Vale là thung lũng nơi ánh bình minh hòa cùng hơi nước tạo ra những dải cực quang vàng-lục hiếm thấy. Kỳ lân ánh sáng Aurora Kirin Lumira — linh thú canh giữ thung lũng — đã bị mất trí nhớ vì vết nứt vô hình, khiến cực quang biến thành những dải sáng cắt ngang làm cháy cỏ cây.
- **Central city:** **Aurora Vale** — thành phố thung lũng quy mô massive với các thềm đá trắng, nhà mái xanh ngọc và cầu vòm qua hồ phản chiếu.
- **City architecture:** Đá trắng xanh nhạt, mái ngói xanh ngọc, đài quan sát mở, cầu vòm đá trắng, tháp gió treo ruy băng lụa, đèn lồng vàng-lục, vườn hoa thung lũng.
- **City districts:** Central Plaza (Vale Ring), Royal District (Pavilion of the Kirin), Residential District (Terrace Ward), Commercial District (Aurora Market), Industrial District (Ribbon Weavers' Quarter), Administrative District (Vale Council), Temple District (Shrine of the Dawn Wind), Gate District (Valegate).
- **Main landmark:** **The Aurora Vale Cascade** — thác nước nhiều tầng đổ xuống hồ trung tâm, hơi nước bốc lên tạo dải cực quang vàng-lục cao 150 m.
- **Terrain:** Thung lũng xanh, hồ phản chiếu, thềm đá trắng, đồi hoa, thác nước nhiều tầng.
- **Climate:** Ôn hòa ẩm, sáng sớm có cực quang vàng-lục, gió nhẹ, mưa bụi chiều.
- **Lighting:** Cực quang vàng-lục dịu, nắng sáng phản chiếu hồ, đèn lụa vàng; bóng mềm nhiều màu.
- **Color palette:** Vàng cực quang `#F0E08A`, lục nhạt `#9AD8A8`, xanh hồ `#6AC0D8`, trắng đá `#F2F8F8`, hồng hoa `#F0B0C8`.
- **Civilization:** Người Aurora Vale — thợ dệt ruy băng, người trồng hoa và hiệp sĩ thung lũng; điều hành bởi Vale Council.
- **Culture:** Lễ Ribbon of Dawn, thi dệt lụa cực quang, kể chuyện kỳ lân Lumira, thả đèn lụa lên hồ.
- **Wildlife:** Aurora Kirin, Vale Swan, Dawn Fox, Ribbon Butterfly, Silver Trout.
- **Wilderness areas:** **Aurora Lake** (hồ cực quang); **Flower Terraces** (thềm hoa); **Dawnwind Ridge** (sống gió bình minh).
- **Optional villages:** **Valegate** (`inst_f086_village_valegate_01`, làng cửa thung lũng); **Dawnglade** (`inst_f086_village_dawnglade_01`, làng bãi bình minh).
- **Dungeon concept:** **The Valley Vault** — hang đá sau thác nước, hành lang thủy tinh, bẫy dải sáng cắt ngang và phòng Aurora Kirin.
- **Dungeon instance:** `mapId: f086_aurora_vale_dungeon`; `instanceKey: inst_f086_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f086_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Aurora Kirin Lumira** — kỳ lân ánh sáng cao 3,8 m với sừng pha lê vàng-lục và bờm cực quang.
- **Boss design:** Cao 3,8 m, thân trắng ánh vàng-lục; Phase 1 húc sừng và lao nhanh; Phase 2 gọi 3 dải cực quang quét ngang sàn có telegraph; Phase 3 tạo vòng sáng vàng-lục xoay quanh đấu trường.
- **Main quest theme:** Khôi phục ký ức cho Lumira, ổn định cực quang thung lũng, chữa lành đồng hoa và tiến tới Lotus Heaven.
- **Exploration mechanics:** Đi cầu vòm qua hồ; né dải cực quang cháy theo nhịp; thả đèn lụa mở lối qua sương; trượt theo thềm thác nước.
- **Level progression range:** Lv 426–430.
- **Instance connections:** `inst_f086_city_01` ↔ `inst_f086_outskirts_01` ↔ `inst_f086_dungeon_{runId}` → `inst_f086_boss_{runId}`; `inst_f086_village_valegate_01`, `inst_f086_village_dawnglade_01`, `inst_f086_secret_valley_prism_core_01`.
- **Secret content:** **Valley Prism Core** (`inst_f086_secret_valley_prism_core_01`) sau Aurora Vale Cascade — lõi lăng kính thung lũng và bản đồ dẫn tới Lotus Heaven.
- **Visual uniqueness rules:** Thung lũng xanh + cực quang vàng-lục + thác nước nhiều tầng là bộ nhận diện; cấm băng tuyết hay mái vòm kính thành phố.

### 087 — Lotus Heaven

- **Floor ID / Floor Name / Region ID:** `floor_87` · **Lotus Heaven** · `region_09_elysian`
- **World identity:** Đô thị vườn sen với hàng nghìn đầm sen khổng lồ, đình hồng-trắng nổi trên mặt nước và những cầu gỗ cong nối các đảo hoa.
- **Lore summary:** Lotus Heaven là thành phố đầm sen thiêng nơi hoa sen nở vĩnh viễn và nước hồ mang hương chữa lành. Lotus Empress Padma — nữ hoàng sen — đã bị một bóng tối ký sinh từ The Unmaking làm cho hoa sen hóa độc, khiến hương sen trở thành mê dược giam giữ linh hồn người dân trong mộng cảnh.
- **Central city:** **Lotus Heaven** — đô thị đầm sen quy mô massive với các đảo hoa nối bằng cầu gỗ cong, đình hồng-trắng và tháp sen trung tâm.
- **City architecture:** Đình cẩm thạch hồng-trắng mái cong, cột gỗ trắng chạm cánh sen, cầu gỗ cong qua đầm, nhà sàn trên mặt nước, đèn lồng hoa sen phát sáng, tháp sen 8 tầng, vườn sen treo trên giàn gỗ.
- **City districts:** Central Plaza (Lotus Plaza), Royal District (Palace of the Lotus Empress), Residential District (Water Pavilion Ward), Commercial District (Petal Market), Industrial District (Silk & Incense Quarter), Administrative District (Lotus Council), Temple District (Temple of the Thousand Petals), Gate District (Lotusgate).
- **Main landmark:** **The Thousand Lotus Lake** — đầm sen khổng lồ đường kính 600 m với bông sen trung tâm cao 60 m phát sáng hồng trắng.
- **Terrain:** Đầm sen, đảo hoa, hồ nước trong, kênh nước, đồi thấp bao quanh.
- **Climate:** Ấm ẩm, sương hương sen buổi sáng, nắng dịu, gió nhẹ đưa hương.
- **Lighting:** Ánh hồng-trắng dịu từ hoa sen, nắng phản chiếu mặt nước, đèn lồng hoa; bóng mềm mơ màng.
- **Color palette:** Hồng sen `#F0A0B8`, trắng sen `#FFF8FA`, xanh lá sen `#5AA87A`, xanh nước `#8AD0D8`, vàng nhị `#F4D870`.
- **Civilization:** Người Lotus — thợ dệt lụa sen, thợ làm nhang và tu sĩ hoa; điều hành bởi Lotus Council.
- **Culture:** Lễ Thousand Petals, thi trà sen, múa lụa sen, kể chuyện nàng Padma, thả hoa đăng.
- **Wildlife:** Lotus Koi, Petal Crane, Pink Heron, Silk Moth, Water Butterfly.
- **Wilderness areas:** **Lotus Marshes** (đầm sen hoang); **Petal Isles** (đảo hoa); **Silk Waterways** (kênh lụa).
- **Optional villages:** **Lotusport** (`inst_f087_village_lotusport_01`, làng bến sen); **Padmavale** (`inst_f087_village_padmavale_01`, làng trồng sen).
- **Dungeon concept:** **The Lotus Depths** — đầm sen ngầm dưới Thousand Lotus Lake, hành lang rễ sen, bẫy phấn độc và phòng Lotus Empress.
- **Dungeon instance:** `mapId: f087_lotus_heaven_dungeon`; `instanceKey: inst_f087_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f087_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Lotus Empress Padma** — nữ hoàng sen cao 4 m với áo lụa hồng-trắng, vòng hoa sen phát sáng và roi dây sen.
- **Boss design:** Cao 4 m, thân người kết từ cánh sen; Phase 1 quét roi sen và phóng phấn độc; Phase 2 gọi 3 đầm sen độc trồi lên có vòng telegraph; Phase 3 nở vòng cánh sen khổng lồ bao quanh sân.
- **Main quest theme:** Phá bóng tối ký sinh trên Padma, giải thoát người dân khỏi mộng sen, thanh tẩy đầm hoa và tiến tới Mirrorglade.
- **Exploration mechanics:** Đi cầu gỗ cong qua đầm; thắp hoa đăng theo thứ tự mở cửa đình; tránh vùng phấn độc màu tím; đi lá sen khổng lồ làm bè.
- **Level progression range:** Lv 431–435.
- **Instance connections:** `inst_f087_city_01` ↔ `inst_f087_outskirts_01` ↔ `inst_f087_dungeon_{runId}` → `inst_f087_boss_{runId}`; `inst_f087_village_lotusport_01`, `inst_f087_village_padmavale_01`, `inst_f087_secret_lotus_heart_01`.
- **Secret content:** **Lotus Heart Chamber** (`inst_f087_secret_lotus_heart_01`) dưới bông sen trung tâm — hạt sen nguyên thủy và bản đồ dẫn tới Mirrorglade.
- **Visual uniqueness rules:** Đầm sen khổng lồ + đình hồng-trắng trên nước + cầu gỗ cong là độc quyền; cấm đồng cỏ vàng hay thánh đường đá trắng khô.

### 088 — Mirrorglade

- **Floor ID / Floor Name / Region ID:** `floor_88` · **Mirrorglade** · `region_09_elysian`
- **World identity:** Thành phố pha lê phản chiếu quanh một hồ gương phẳng như thủy tinh, các tháp pha lê trắng trong suốt và cầu kính lộn ngược bóng cảnh vật.
- **Lore summary:** Mirrorglade được xây quanh Hồ Gương — mặt nước phản chiếu không chỉ cảnh vật mà cả ký ức và linh hồn. Khi The Unmaking chạm vào hồ, hình phản chiếu của các Seraph bước ra khỏi gương với ý chí hủy diệt, do Mirror Seraph Specula dẫn đầu.
- **Central city:** **Mirrorglade** — thành phố pha lê quy mô massive quanh hồ gương trung tâm, các tháp trắng trong suốt và cầu kính nối các đảo nhỏ.
- **City architecture:** Pha lê trắng trong suốt, cột gương đa diện, mái vòm phản chiếu, cầu kính trong, sàn đá trắng bóng như gương, đèn lăng kính trắng, hành lang gương hai mặt.
- **City districts:** Central Plaza (Mirror Plaza), Royal District (Palace of Reflections), Residential District (Glass Ward), Commercial District (Mirror Market), Industrial District (Crystal Polishers' Quarter), Administrative District (Mirror Council), Temple District (Temple of Clear Sight), Gate District (Mirrorgate).
- **Main landmark:** **The Mirror Glade** — hồ gương tròn đường kính 500 m phẳng như thủy tinh, phản chiếu hoàn hảo bầu trời và thành phố.
- **Terrain:** Hồ gương, đồng pha lê, rừng cây trắng phản chiếu, hang tinh thể, đồi thấp.
- **Climate:** Mát trong, trời quang, gió lặng trên mặt hồ, sương sớm tan nhanh.
- **Lighting:** Ánh trắng-bạc phản chiếu đa chiều, tia khúc xạ nhẹ, đèn lăng kính trắng; bóng đối xứng qua hồ.
- **Color palette:** Trắng pha lê `#F8FAFF`, bạc `#C8D4E0`, xanh trời nhạt `#A8D0E8`, tím oải hương `#C8B8E0`, hồng nhạt `#F0D0E0`.
- **Civilization:** Người Mirrorglade — thợ đánh bóng pha lê, nghệ nhân gương và hiệp sĩ phản chiếu; điều hành bởi Mirror Council.
- **Culture:** Lễ Clear Sight, thi làm gương, kể chuyện hình phản chiếu, thiền bên Hồ Gương.
- **Wildlife:** Mirror Swan, Glasswing Crane, Reflection Fox, Clear Koi, Silver Moth.
- **Wilderness areas:** **Glass Meadows** (đồng pha lê); **Reflection Woods** (rừng phản chiếu); **Shard Shore** (bờ mảnh gương).
- **Optional villages:** **Glintmere** (`inst_f088_village_glintmere_01`, làng bên hồ gương); **Reflecta** (`inst_f088_village_reflecta_01`, làng đánh bóng gương).
- **Dungeon concept:** **The Mirror Vault** — hồ gương ngầm dưới Mirror Glade, hành lang gương hai mặt, bẫy tia phản chiếu và phòng Mirror Seraph.
- **Dungeon instance:** `mapId: f088_mirrorglade_dungeon`; `instanceKey: inst_f088_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f088_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Mirror Seraph Specula** — thiên thần gương cao 4 m với giáp pha lê trắng và gương kiếm phản chiếu.
- **Boss design:** Cao 4 m, giáp pha lê trắng gương; Phase 1 chém gương kiếm và phóng mảnh gương; Phase 2 tạo 3 ảnh phản chiếu bắn tia song song; Phase 3 đổi chỗ với ảnh trong gương quanh sân.
- **Main quest theme:** Đóng cánh cổng gương, đánh bại Mirror Seraph Specula, giải thoát linh hồn bị giam trong phản chiếu và tiến tới Eternal Spring.
- **Exploration mechanics:** Đi cầu kính qua hồ; xoay cột gương đổi hướng tia sáng; tránh vùng phản chiếu gây mù; phá gương giả để lộ cửa.
- **Level progression range:** Lv 436–440.
- **Instance connections:** `inst_f088_city_01` ↔ `inst_f088_outskirts_01` ↔ `inst_f088_dungeon_{runId}` → `inst_f088_boss_{runId}`; `inst_f088_village_glintmere_01`, `inst_f088_village_reflecta_01`, `inst_f088_secret_mirror_core_01`.
- **Secret content:** **Mirror Core** (`inst_f088_secret_mirror_core_01`) dưới đáy Hồ Gương — lõi gương nguyên thủy và bản đồ dẫn tới Eternal Spring.
- **Visual uniqueness rules:** Hồ gương phẳng khổng lồ + tháp pha lê trắng + bóng phản chiếu là độc quyền; cấm hồ sen hồng hay rừng cây xanh rậm.

### 089 — Eternal Spring

- **Floor ID / Floor Name / Region ID:** `floor_89` · **Eternal Spring** · `region_09_elysian`
- **World identity:** Thành phố vườn mùa xuân vĩnh cửu với bốn khu vườn theo mùa, đài phun nước khổng lồ, giàn hoa vòm và suối hoa chảy khắp các quảng trường.
- **Lore summary:** Eternal Spring là khu vườn vĩnh cửu của Elysian Sanctuary, nơi bốn mùa được giữ cân bằng trong bốn khu vườn riêng. Khi cân bằng vỡ, Spring Guardian Floriel — nữ hoàng tiên mùa xuân — mất kiểm soát, biến hoa xuân thành dây leo khổng lồ siết chặt thành phố và đóng băng các khu vườn khác.
- **Central city:** **Eternal Spring** — thành phố vườn quy mô massive với bốn khu vườn mùa, đài phun nước trung tâm và các giàn hoa vòm nối các quảng trường.
- **City architecture:** Cẩm thạch trắng viền hoa, giàn hoa vòm, đình mở mái kính, cầu đá qua suối hoa, nhà mùa xuân mái ngói xanh non, tháp đồng hồ bốn mùa, đèn lồng hoa, đài phun nước nhiều tầng.
- **City districts:** Central Plaza (Spring Plaza), Royal District (Palace of Seasons), Residential District (Blossom Ward), Commercial District (Flower Market), Industrial District (Perfume & Silk Quarter), Administrative District (Seasons Council), Temple District (Shrine of the Four Seasons), Gate District (Springgate).
- **Main landmark:** **The Fountain of Eternity** — đài phun nước khổng lồ cao 80 m với bốn tầng nước phun theo bốn mùa, đỉnh là bông hoa pha lê phát sáng.
- **Terrain:** Đồi vườn, đồng hoa, suối hoa, thung lũng cây ăn quả, khu vườn bốn mùa.
- **Climate:** Ôn hòa vĩnh cửu, nắng dịu, gió mang hương hoa, mưa phùn mát.
- **Lighting:** Nắng xuân trong trẻo, đèn lồng hoa nhiều màu, phản chiếu trên mặt nước; bóng mềm tươi sáng.
- **Color palette:** Xanh non `#8AD870`, hồng đào `#F4B0C0`, trắng hoa `#FFF8F4`, vàng nắng `#F4DC80`, tím hoa `#B89AD8`.
- **Civilization:** Người Eternal Spring — nghệ nhân vườn, thợ làm nước hoa và hiệp sĩ bốn mùa; điều hành bởi Seasons Council.
- **Culture:** Lễ Four Seasons Cycle, thi hoa, múa vòng bốn mùa, kể chuyện Floriel, làm nước hoa thánh.
- **Wildlife:** Spring Hare, Blossom Deer, Four-Season Butterfly, Perfume Bird, Garden Koi.
- **Wilderness areas:** **Four-Season Gardens** (vườn bốn mùa); **Blossom Valley** (thung lũng hoa); **Springbrook** (suối xuân).
- **Optional villages:** **Springgate** (`inst_f089_village_springgate_01`, làng cổng xuân); **Blossomholm** (`inst_f089_village_blossomholm_01`, làng hoa).
- **Dungeon concept:** **The Spring Vault** — vườn ngầm dưới Fountain of Eternity, hành lang giàn hoa, bẫy gai leo và phòng Spring Guardian.
- **Dungeon instance:** `mapId: f089_eternal_spring_dungeon`; `instanceKey: inst_f089_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f089_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Spring Guardian Floriel** — tiên nữ mùa xuân cao 4 m với áo hoa, cung gỗ sống và dây leo hoa.
- **Boss design:** Cao 4 m, thân người phủ hoa; Phase 1 bắn tên hoa và quét dây leo; Phase 2 gọi 3 vùng gai leo trồi lên có vòng telegraph; Phase 3 đổi khu vườn theo mùa, thay đổi loại bẫy trên sàn.
- **Main quest theme:** Cân bằng lại bốn mùa, đánh bại Floriel, giải phóng thành phố khỏi dây leo và tiến tới Elysian Crown.
- **Exploration mechanics:** Kích hoạt đài phun theo mùa mở cổng khu vườn; đi cầu đá qua suối hoa; đốt hương xua gai leo; né vùng băng mùa đông thu nhỏ.
- **Level progression range:** Lv 441–445.
- **Instance connections:** `inst_f089_city_01` ↔ `inst_f089_outskirts_01` ↔ `inst_f089_dungeon_{runId}` → `inst_f089_boss_{runId}`; `inst_f089_village_springgate_01`, `inst_f089_village_blossomholm_01`, `inst_f089_secret_fountain_core_01`.
- **Secret content:** **Fountain Core** (`inst_f089_secret_fountain_core_01`) dưới Fountain of Eternity — lõi mùa xuân nguyên thủy và bản đồ dẫn tới Elysian Crown.
- **Visual uniqueness rules:** Bốn khu vườn theo mùa + đài phun nước bốn tầng khổng lồ là độc quyền; cấm đầm sen đơn thuần hay hồ gương pha lê.

### 090 — Elysian Crown

- **Floor ID / Floor Name / Region ID:** `floor_90` · **Elysian Crown** · `region_09_elysian`
- **World identity:** Thủ đô tối cao trên đồi trắng với vương miện ánh sáng khổng lồ bao quanh đền thánh trung tâm, vườn thánh bốn mùa và cổng ánh sáng dẫn tới Origin of Infinity.
- **Lore summary:** Elysian Crown là đỉnh cao của Elysian Sanctuary, nơi Elysian Sovereign Elyon ngự trên ngai ánh sáng giữ Ấn Quang và phong ấn cổng lên Origin of Infinity. Khi bị đánh bại, Elyon tiết lộ rằng Elysian Sanctuary là "nhà kính" bảo tồn tia sáng nguyên thủy đầu tiên — và The Unmaking đang xóa dần cả ánh sáng lẫn ký ức của thế giới.
- **Central city:** **Elysian Crown** — thủ đô đền thánh quy mô massive trên đồi trắng, các tháp cẩm thạch vàng-trắng vươn cao 200 m quanh vương miện trung tâm.
- **City architecture:** Cẩm thạch trắng ốp vàng ròng, mái vòm thiên thần, tháp nhọn trắng-vàng cao 200 m, cầu hào quang, sảnh cột đôi, đèn lồng pha lê vàng, cổng ánh sáng chạm hình bình minh vĩnh cửu.
- **City districts:** Central Plaza (Crown Ring), Royal District (Palace of the Elysian Sovereign), Residential District (Crown Ward), Commercial District (Golden Bazaar), Industrial District (Light Artisans' Quarter), Administrative District (Elysian High Council), Temple District (Grand Sanctum of Light), Gate District (Lightgate).
- **Main landmark:** **The Elysian Crown** — vương miện ánh sáng khổng lồ đường kính 180 m lơ lửng trên Grand Sanctum of Light, phát sáng vàng-trắng khắp vùng trời.
- **Terrain:** Đồi trắng, vườn thánh bốn mùa, thềm mây thấp, rừng ánh sáng, hồ phản chiếu vàng.
- **Climate:** Ôn hòa thanh khiết, nắng vàng vĩnh cửu, gió nhẹ mang hương hoa và nhang thánh.
- **Lighting:** Nắng vàng-trắng rực rỡ, ánh hào quang từ vương miện, đèn pha lê vàng; bóng mềm nhưng tương phản rõ với vết nứt tối trên trời.
- **Color palette:** Vàng ánh sáng `#F6DC8A`, trắng tinh `#FFFDF8`, xanh trời `#8AC8F0`, hồng phấn `#F4C0D0`, bạc `#D8E0E8`.
- **Civilization:** Triều đình Elysian, Elysian Sovereign và các Seraph tối cao; nơi hội tụ đại diện mọi vùng Region 9.
- **Culture:** Lễ Elysian Crown, đại hợp xướng ánh sáng, thi vườn thánh, kể sử thi "Tia Sáng Đầu Tiên", nghi lễ đổi gác ngai.
- **Wildlife:** Elysian Dragon Whelp, Seraph Lion, Golden Phoenix, Light Stag, Crown Dove.
- **Wilderness areas:** **Crown Hill** (đồi vương miện); **Golden Cloud Terrace** (thềm mây vàng); **Sanctum Gardens** (vườn thánh).
- **Optional villages:** **Crownrest** (`inst_f090_village_crownrest_01`, làng nghỉ chân dưới đồi); **Lightgate** (`inst_f090_village_lightgate_01`, làng cổng sáng).
- **Dungeon concept:** **The Crown Vault** — cung điện ngầm dưới Grand Sanctum, sảnh gương vàng, cầu hào quang, bẫy tia sáng thuần khiết và phòng Elysian Sovereign.
- **Dungeon instance:** `mapId: f090_elysian_crown_dungeon`; `instanceKey: inst_f090_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f090_boss_{runId}` (BOSS_ARENA, cap 5); Raid `inst_f090_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Elysian Sovereign, Archangel Elyon** — đại thiên thần cao 5 m với giáp trắng-vàng, sáu cánh ánh sáng và đại kiếm bình minh.
- **Boss design:** Cao 5 m, giáp trắng-vàng, sáu cánh sáng; Phase 1 chém kiếm bình minh và quét cánh; Phase 2 tạo 3 cột sáng vàng thuần khiết có vòng telegraph và gọi 2 Seraph hộ vệ; Phase 3 mở vòng vương miện ánh sáng xoay quanh sân, luân phiên sáng-tối.
- **Main quest theme:** Đánh bại Elysian Sovereign Elyon, ổn định Elysian Sigil, mở cổng ánh sáng lên Origin of Infinity và mang theo sự thật về nhà kính ánh sáng nguyên thủy.
- **Exploration mechanics:** Đi cầu hào quang giữa các tháp; xoay vòng vương miện mở cổng thánh; dùng gương vàng bẻ tia sáng; nâng bệ sáng qua thềm mây.
- **Level progression range:** Lv 446–450.
- **Instance connections:** `inst_f090_city_01` ↔ `inst_f090_outskirts_01` ↔ `inst_f090_dungeon_{runId}` → `inst_f090_boss_{runId}` → `inst_f090_raid_{runId}`; `inst_f090_village_crownrest_01`, `inst_f090_village_lightgate_01`, `inst_f090_secret_elysian_core_01`; **Light Ascent** → `inst_f091_city_01` (Floor 091 — Origin).
- **Secret content:** **Elysian Core** (`inst_f090_secret_elysian_core_01`) dưới Grand Sanctum — lõi Elysian Sigil, bản đồ 100 Floor và lời cảnh báo về The Unmaking.
- **Visual uniqueness rules:** Vương miện ánh sáng khổng lồ trên đồi trắng + tháp cẩm thạch vàng-trắng mặt đất là độc quyền; cấm đảo bay kiểu Empyrean Crown hay sắc đỏ địa ngục.

---

## REGION 10 — ORIGIN OF INFINITY (Floors 091–100)

### 091 — Origin

- **Floor ID / Floor Name / Region ID:** `floor_91` · **Origin** · `region_10_origin`
- **World identity:** Thành phố nguyên thủy cổ đại với những khối monolith đen-vàng lơ lửng, đài quan sát thiên văn cổ và các đại lộ lát đá khắc bản đồ 10 Sigil.
- **Lore summary:** Origin là thành phố đầu tiên mà các First Architects dựng nên trước khi chia thế giới thành 100 tầng. Nơi đây lưu giữ Origin Sigil — Ấn Nguyên Thủy — và những bia đá ghi lại ngày thế giới được khởi tạo. Origin Sentinel, người canh giữ đầu tiên, đã tỉnh dậy sau hàng nghìn năm để thử thách những kẻ dám bước vào cội nguồn.
- **Central city:** **Origin** — thành phố cổ quy mô massive gồm các khối monolith đen-vàng xếp vòng quanh đài nguyên thủy, những đại lộ đá thẳng tắp hướng về trung tâm.
- **City architecture:** Monolith đá đen viền vàng, đền hình học cổ, mái bằng khổng lồ, cột đá khắc chữ cổ, cầu đá lơ lửng nhờ trường lực, đèn tinh thể vàng-lục, tháp quan sát thiên văn cổ.
- **City districts:** Central Plaza (Genesis Plaza), Royal District (Hall of the First Architects), Residential District (Elder Ward), Commercial District (Relic Bazaar), Industrial District (Monolith Quarry), Administrative District (Origin Council), Temple District (Sanctum of Genesis), Gate District (Origingate).
- **Main landmark:** **The Origin Monolith** — khối monolith đen-vàng khổng lồ cao 220 m lơ lửng trên Genesis Plaza, khắc 10 Sigil phát sáng.
- **Terrain:** Cao nguyên đá đen, đồng trống cổ, thềm đá xếp lớp, hồ tinh thể vàng, bầu trời không sao.
- **Climate:** Mát khô cổ xưa, không khí tĩnh lặng, gió nhẹ mang bụi thời gian, ánh sáng vàng dịu.
- **Lighting:** Ánh vàng-lục từ các ký tự Sigil, nắng cổ nhợt nhạt, bóng monolith dài sắc nét; cảm giác cổ xưa, uy nghi.
- **Color palette:** Đen đá `#1A1E24`, vàng Sigil `#E8C86A`, lục ngọc `#4AC8B8`, trắng ngà `#F4F0E0`, tím cổ `#5A4A8A`.
- **Civilization:** Hậu duệ của những người giữ đền nguyên thủy và các học giả khảo cổ vũ trụ; điều hành bởi Origin Council.
- **Culture:** Lễ Genesis Remembrance, thi đọc chữ cổ, kể chuyện First Architects, nghi lễ thắp Sigil.
- **Wildlife:** Origin Golem, Monolith Owl, Gold Scarab, Rune Serpent, Ancient Crane.
- **Wilderness areas:** **Monolith Fields** (đồng monolith); **Golden Crystal Lake** (hồ tinh thể vàng); **Elder Steppes** (thảo nguyên cổ).
- **Optional villages:** **Monolithgate** (`inst_f091_village_monolithgate_01`, làng cổng monolith); **Dawnroot** (`inst_f091_village_dawnroot_01`, làng gốc bình minh).
- **Dungeon concept:** **The Origin Vault** — hầm đá dưới Origin Monolith, hành lang chữ cổ, bẫy trường lực và phòng Origin Sentinel.
- **Dungeon instance:** `mapId: f091_origin_dungeon`; `instanceKey: inst_f091_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f091_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Origin Sentinel, the First Warden** — người khổng lồ đá đen viền vàng cao 5 m, thân khắc đầy ký tự Sigil.
- **Boss design:** Cao 5 m, giáp monolith đen-vàng; Phase 1 đấm đất và quét tay đá; Phase 2 kích hoạt 3 vòng trường lực xoay có telegraph; Phase 3 tách lõi vàng phóng tia Sigil quét quanh sân.
- **Main quest theme:** Chứng minh bản lĩnh trước Origin Sentinel, đọc bia đá nguyên thủy, kích hoạt Origin Sigil và mở đường tới Fractured Hour.
- **Exploration mechanics:** Đi cầu đá lơ lửng; kích hoạt ký tự Sigil đúng thứ tự mở cổng; xoay monolith nhỏ hướng trường lực; dùng đá nam châm hút bệ đá.
- **Level progression range:** Lv 451–455.
- **Instance connections:** `inst_f091_city_01` ↔ `inst_f091_outskirts_01` ↔ `inst_f091_dungeon_{runId}` → `inst_f091_boss_{runId}`; `inst_f091_village_monolithgate_01`, `inst_f091_village_dawnroot_01`, `inst_f091_secret_origin_sigil_core_01`; quay lại `inst_f090_city_01` qua Light Ascent.
- **Secret content:** **Origin Sigil Core** (`inst_f091_secret_origin_sigil_core_01`) dưới Origin Monolith — lõi Origin Sigil và bản đồ 100 Floor.
- **Visual uniqueness rules:** Monolith đen-vàng khổng lồ lơ lửng + chữ Sigil phát sáng là độc quyền; cấm cẩm thạch trắng kiểu Elysia hay đảo nổi kiểu Celestia.

### 092 — Fractured Hour

- **Floor ID / Floor Name / Region ID:** `floor_92` · **Fractured Hour** · `region_10_origin`
- **World identity:** Thành phố thời gian vỡ vụn với những tòa tháp đồng hồ treo lơ lửng, bánh răng khổng lồ lệch nhịp và các khu phố lặp lại trong vòng thời gian vô tận.
- **Lore summary:** Fractured Hour được dựng quanh cỗ máy thời gian cổ của các First Architects, nơi từng giây được đo bằng bánh răng và cát. Khi The Unmaking làm vỡ mặt đồng hồ trung tâm, Time Warden Chronis bị kẹt giữa các dòng thời gian, liên tục tua lại cùng một khoảnh khắc và đóng băng mọi kẻ xâm nhập.
- **Central city:** **Fractured Hour** — thành phố đồng hồ quy mô massive với các tháp đồng hồ lệch nhau, cầu bánh răng và quảng trường có những vòng thời gian lặp lại.
- **City architecture:** Đá xám tím, tháp đồng hồ mặt số khổng lồ, bánh răng đồng xoay lộ thiên, cầu bánh răng, sàn kính cát chảy, cổng vòm thời gian, đèn lồng đồng, tháp chuông treo lơ lửng.
- **City districts:** Central Plaza (Hourglass Plaza), Royal District (Tower of the Time Warden), Residential District (Loop Ward), Commercial District (Clockwork Market), Industrial District (Gear Foundry), Administrative District (Chronology Council), Temple District (Shrine of the First Hour), Gate District (Tickgate).
- **Main landmark:** **The Fractured Clock** — mặt đồng hồ khổng lồ đường kính 200 m treo lơ lửng trên thành phố, nứt vỡ và các kim quay ngược.
- **Terrain:** Cao nguyên đá tím, vùng thời gian lặp, thềm đồng hồ, hồ cát thời gian, tháp lệch trọng lực.
- **Climate:** Mát lạnh bất thường, gió đổi chiều theo nhịp đồng hồ, sương tím, ngày đêm nhảy loạn.
- **Lighting:** Ánh tím-bạc từ bánh răng và mặt đồng hồ, cát vàng phát sáng, đèn đồng ấm; bóng đổ lặp lại như bóng ma.
- **Color palette:** Tím thời gian `#3A2A5A`, đồng cổ `#D8A860`, trắng sáng `#F8F4FF`, xanh cát `#6AD0E8`, đỏ tím `#8A3A6A`.
- **Civilization:** Người Fractured Hour — thợ đồng hồ, nhà chiêm tinh thời gian và tu sĩ canh giờ; điều hành bởi Chronology Council.
- **Culture:** Lễ Frozen Second, thi chỉnh đồng hồ, kể chuyện Chronis, đếm nhịp chuông.
- **Wildlife:** Clockwork Owl, Hourglass Moth, Gear Beetle, Loop Hare, Tick Serpent.
- **Wilderness areas:** **Loop Fields** (đồng lặp thời gian); **Sand of Hours** (cồn cát thời gian); **Gear Valley** (thung lũng bánh răng).
- **Optional villages:** **Ticktock** (`inst_f092_village_ticktock_01`, làng đồng hồ nhỏ); **Hourglass** (`inst_f092_village_hourglass_01`, làng cát giờ).
- **Dungeon concept:** **The Broken Hourglass** — tháp đồng hồ ngầm, hành lang bánh răng xoay, bẫy tua ngược thời gian và phòng Time Warden.
- **Dungeon instance:** `mapId: f092_fractured_hour_dungeon`; `instanceKey: inst_f092_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f092_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Time Warden Chronis** — người gác thời gian cao 4 m với thân đồng hồ cát, giáp đồng và hai lưỡi kim đồng hồ khổng lồ.
- **Boss design:** Cao 4 m, thân trong suốt chứa cát vàng; Phase 1 chém kim đồng hồ; Phase 2 tạo 3 vùng thời gian chậm có vòng telegraph; Phase 3 tua ngược vị trí bản thân và phóng cát thời gian.
- **Main quest theme:** Sửa nhịp Fractured Clock, giải thoát Chronis khỏi vòng lặp, ổn định dòng thời gian và tiến tới Memory Sea.
- **Exploration mechanics:** Canh nhịp bánh răng để vượt bẫy; kích hoạt mặt đồng hồ nhỏ đảo chiều cầu; tránh vùng lặp thời gian; thu thập cát giờ mở cổng.
- **Level progression range:** Lv 456–460.
- **Instance connections:** `inst_f092_city_01` ↔ `inst_f092_outskirts_01` ↔ `inst_f092_dungeon_{runId}` → `inst_f092_boss_{runId}`; `inst_f092_village_ticktock_01`, `inst_f092_village_hourglass_01`, `inst_f092_secret_fractured_clockwork_01`.
- **Secret content:** **Fractured Clockwork** (`inst_f092_secret_fractured_clockwork_01`) sau Fractured Clock — bánh răng thời gian nguyên thủy và bản đồ dẫn tới Memory Sea.
- **Visual uniqueness rules:** Mặt đồng hồ vỡ khổng lồ + bánh răng treo + vùng thời gian lặp là độc quyền; cấm thành phố tĩnh hay kiến trúc tự nhiên.

### 093 — Memory Sea

- **Floor ID / Floor Name / Region ID:** `floor_93` · **Memory Sea** · `region_10_origin`
- **World identity:** Thế giới đại dương ký ức với mặt nước phát sáng xanh bạc, các thành phố đảo nổi trên sóng ký ức và những con tàu chở ký ức của cả 100 tầng.
- **Lore summary:** Memory Sea là đại dương lưu giữ toàn bộ ký ức của thế giới từ ngày khởi tạo; mỗi con sóng là một ký ức, mỗi giọt nước là một khoảnh khắc. Memory Leviathan Mnemos — sinh vật canh giữ đáy biển ký ức — đã bị The Unmaking làm mất đi ký ức của chính mình, nổi giận nuốt chửng các đảo ký ức và xóa sổ lịch sử.
- **Central city:** **Memory Sea** — thành phố đảo quy mô massive trên mặt biển ký ức, các tòa nhà pha lê xanh bạc nối bằng cầu ánh sáng và bến tàu ký ức.
- **City architecture:** Pha lê xanh bạc, mái vòm trong suốt phản chiếu ký ức, cầu ánh sáng nổi trên mặt nước, bến tàu thuyền ký ức, tháp hải đăng phát sóng bạc, đèn nước phát sáng, sàn kính nhìn xuống đại dương ký ức.
- **City districts:** Central Plaza (Echo Plaza), Royal District (Palace of Memories), Residential District (Wave Ward), Commercial District (Recollection Market), Industrial District (Lens & Ink Quarter), Administrative District (Memory Council), Temple District (Shrine of the First Memory), Gate District (Memorygate).
- **Main landmark:** **The Memory Lighthouse** — hải đăng khổng lồ cao 160 m phát luồng sáng bạc quét khắp biển ký ức, giữ cho các ký ức không tan biến.
- **Terrain:** Đại dương ký ức phát sáng, đảo pha lê, xoáy ký ức, bãi cát ký ức, vực nước sâu.
- **Climate:** Mát ẩm, gió biển nhẹ, sương bạc buổi sớm, sóng phát sáng về đêm.
- **Lighting:** Ánh xanh bạc từ mặt nước ký ức, chùm sáng từ hải đăng, đèn nước lung linh; bóng phản chiếu sâu thẳm.
- **Color palette:** Xanh biển sâu `#1A3A5A`, xanh ký ức `#6AD8E8`, trắng bạc `#E8F8FF`, tím ký ức `#C8B8F0`, xanh đậm `#2A5A8A`.
- **Civilization:** Người Memory Sea — người chép ký ức, thủy thủ ký ức và tu sĩ ghi nhớ; điều hành bởi Memory Council.
- **Culture:** Lễ Recollection Tide, thi kể ký ức, thả đèn nước, khắc ký ức vào vỏ sò pha lê.
- **Wildlife:** Memory Leviathan, Echo Dolphin, Silver Jelly, Recollection Ray, Wave Serpent.
- **Wilderness areas:** **Echo Shallows** (vùng nước nông vọng âm); **Memory Reef** (rạn ký ức); **Deep Recollection** (vực ký ức sâu).
- **Optional villages:** **Memoryport** (`inst_f093_village_memoryport_01`, làng bến ký ức); **Echohaven** (`inst_f093_village_echohaven_01`, làng vọng âm).
- **Dungeon concept:** **The Memory Trench** — rãnh biển ký ức ngầm, hành lang bong bóng ký ức, bẫy sóng xóa trí nhớ và phòng Memory Leviathan.
- **Dungeon instance:** `mapId: f093_memory_sea_dungeon`; `instanceKey: inst_f093_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f093_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Memory Leviathan Mnemos** — thủy quái khổng lồ dài 18 m với thân pha lê xanh bạc và những vòng ký ức xoay quanh thân.
- **Boss design:** Dài 18 m, thân trong suốt chứa ký ức phát sáng; Phase 1 lao cắn và quật đuôi; Phase 2 gọi 3 xoáy nước ký ức có vòng telegraph; Phase 3 mở vòng ký ức xoay quanh sân, hiển thị ký ức gây choáng.
- **Main quest theme:** Khôi phục ký ức cho Mnemos, bảo vệ Memory Lighthouse, cứu các đảo ký ức và tiến tới Null Cathedral.
- **Exploration mechanics:** Đi thuyền ký ức qua vùng nước phát sáng; kích hoạt hải đăng soi đường; né vùng sóng xóa ký ức; đi cầu ánh sáng nổi trên mặt nước.
- **Level progression range:** Lv 461–465.
- **Instance connections:** `inst_f093_city_01` ↔ `inst_f093_outskirts_01` ↔ `inst_f093_dungeon_{runId}` → `inst_f093_boss_{runId}`; `inst_f093_village_memoryport_01`, `inst_f093_village_echohaven_01`, `inst_f093_secret_memory_core_01`.
- **Secret content:** **Memory Core** (`inst_f093_secret_memory_core_01`) dưới Memory Lighthouse — lõi ký ức nguyên thủy và bản đồ dẫn tới Null Cathedral.
- **Visual uniqueness rules:** Đại dương ký ức phát sáng xanh bạc + hải đăng ký ức + tàu ký ức là độc quyền; cấm thành phố đất liền hay sa mạc.

### 094 — Null Cathedral

- **Floor ID / Floor Name / Region ID:** `floor_94` · **Null Cathedral** · `region_10_origin`
- **World identity:** Thành phố thánh đường hư vô đơn sắc với các vòm đen-trắng lộn ngược, mảnh kiến trúc lơ lửng trong tĩnh lặng tuyệt đối và những cửa sổ nhìn vào khoảng không.
- **Lore summary:** Null Cathedral được dựng nơi hư không rò rỉ vào thế giới, nơi các First Architects cố phong ấn "Khoảng Trống" đầu tiên. The Unmaking đã biến nơi phong ấn thành thánh đường của hư vô; Null Cardinal đang cử hành nghi lễ xóa bỏ sự tồn tại, biến mọi thứ thành khoảng trắng im lặng.
- **Central city:** **Null Cathedral** — thành phố thánh đường đơn sắc quy mô massive với các tháp đen-trắng lộn ngược và quảng trường trắng trống rỗng.
- **City architecture:** Đá đen và trắng tương phản tuyệt đối, vòm nhọn lộn ngược, cột trụ treo từ trần, cửa sổ mở vào hư không, cầu bậc thang lơ lửng, đèn pha lê trắng lạnh, sàn gương đen phản chiếu khoảng trống.
- **City districts:** Central Plaza (Null Plaza), Royal District (Sanctum of Silence), Residential District (Void Ward), Commercial District (Monochrome Market), Industrial District (Null Stone Quarry), Administrative District (Silence Council), Temple District (Grand Null Cathedral), Gate District (Nullgate).
- **Main landmark:** **The Grand Null Cathedral** — thánh đường khổng lồ cao 180 m với cửa sổ hoa hồng là một khối hư không tuyệt đối không phản chiếu ánh sáng.
- **Terrain:** Đồng đá đen-trắng, mảnh đất lơ lửng, hồ phản chiếu đen, bậc thang hư vô, khoảng trống không trọng lực.
- **Climate:** Lạnh, tĩnh lặng tuyệt đối, không gió, không mùi, ánh sáng như bị hút cạn.
- **Lighting:** Tương phản đen-trắng gắt, ánh trắng lạnh không bóng, vùng hư không hút sáng; cảm giác cô lập siêu thực.
- **Color palette:** Đen hư vô `#08080C`, trắng lạnh `#E8E8F0`, xám tro `#5A5A6A`, tím nhạt `#8A8AA8`, đen xanh `#2A2A3A`.
- **Civilization:** Những người giữ im lặng và tu sĩ hư vô; xã hội im lặng, giao tiếp bằng ký hiệu, điều hành bởi Silence Council.
- **Culture:** Lễ Great Silence, thi thiền trong hư không, kể chuyện bằng cử chỉ, khắc ký hiệu lên đá trắng.
- **Wildlife:** Null Wraith, Void Moth, Silent Crow, White Shadow, Empty Hound.
- **Wilderness areas:** **Null Plains** (đồng hư vô); **Floating Fragments** (mảnh kiến trúc lơ lửng); **Mirror Void** (hồ phản chiếu đen).
- **Optional villages:** **Silence** (`inst_f094_village_silence_01`, làng im lặng); **Nullhaven** (`inst_f094_village_nullhaven_01`, làng bên rìa hư không).
- **Dungeon concept:** **The Null Crypt** — hầm thánh đường dưới Grand Null Cathedral, hành lang đơn sắc, bẫy khoảng trống xóa sàn và phòng Null Cardinal.
- **Dungeon instance:** `mapId: f094_null_cathedral_dungeon`; `instanceKey: inst_f094_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f094_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Null Cardinal** — hồng y hư vô cao 4,2 m với áo choàng đen-trắng lơ lửng, mặt nạ trắng không nét và gậy hư không.
- **Boss design:** Cao 4,2 m, thân bị cắt rời bởi các mảnh hư không; Phase 1 phóng lưỡi hư không và dịch chuyển; Phase 2 tạo 3 vùng sàn biến mất có vòng telegraph; Phase 3 mở vòng trắng-đen đảo ngược trọng lực quanh sân.
- **Main quest theme:** Đóng nghi lễ hư vô của Null Cardinal, bịt vết rò rỉ The Unmaking, giải phóng các linh hồn bị xóa và tiến tới Paradox City.
- **Exploration mechanics:** Đi bậc thang lơ lửng; tránh vùng sàn biến mất; kích hoạt cột trắng đảo trọng lực; giữ im lặng trước bẫy vọng âm.
- **Level progression range:** Lv 466–470.
- **Instance connections:** `inst_f094_city_01` ↔ `inst_f094_outskirts_01` ↔ `inst_f094_dungeon_{runId}` → `inst_f094_boss_{runId}`; `inst_f094_village_silence_01`, `inst_f094_village_nullhaven_01`, `inst_f094_secret_null_core_01`.
- **Secret content:** **Null Core** (`inst_f094_secret_null_core_01`) dưới cửa sổ hoa hồng hư không — lõi hư không đầu tiên và bản đồ dẫn tới Paradox City.
- **Visual uniqueness rules:** Thánh đường đen-trắng lộn ngược + cửa sổ hư không tuyệt đối là độc quyền; cấm màu sắc rực rỡ hay kiến trúc tự nhiên.

### 095 — Paradox City

- **Floor ID / Floor Name / Region ID:** `floor_95` · **Paradox City** · `region_10_origin`
- **World identity:** Đô thị nghịch lý với các tòa tháp đồng thời hiện diện ở hai trạng thái, đường phố đổi hướng trọng lực, cầu thang dẫn về chính mình và những quảng trường nằm cả trong lẫn ngoài.
- **Lore summary:** Paradox City được các First Architects tạo ra như một thư viện sống của những quy luật bất khả thi, nơi vật lý được viết lại để bảo vệ bí mật của thế giới. Khi The Unmaking xâm nhập, mọi nghịch lý mất kiểm soát; Paradox Sphinx Ouro — người giữ cánh cổng logic — bắt đầu đặt những câu đố không thể trả lời để xóa sổ kẻ xâm nhập.
- **Central city:** **Paradox City** — đô thị nghịch lý quy mô massive với các tháp đối xứng kép, cầu thang vô tận, đường phố uốn cong theo trọng lực và quảng trường phản chiếu hai mặt.
- **City architecture:** Kiến trúc hình học bất khả thi, tháp kép phản chiếu, cầu thang Escher, cổng vòm nối hai mặt phẳng, sàn trong suốt nhìn thấy thành phố lộn ngược, đèn neon ma thuật hồng-lục, cột đá xoắn vô cực.
- **City districts:** Central Plaza (Ouro Plaza), Royal District (Palace of Two Truths), Residential District (Folded Ward), Commercial District (Impossible Market), Industrial District (Logic Foundry), Administrative District (Paradox Council), Temple District (Temple of the Sphinx), Gate District (Paradoxgate).
- **Main landmark:** **The Paradox Spire** — tòa tháp khổng lồ cao 210 m vừa đứng thẳng vừa lộn ngược đồng thời, đỉnh tháp nối với chân tháp qua cầu cong.
- **Terrain:** Cao nguyên chia hai lớp, đường phố lộn ngược, cầu thang vô tận, hồ phản chiếu kép, vùng trọng lực đảo chiều.
- **Climate:** Mát lạ, không khí rung nhẹ, mưa rơi ngược lên trời, bóng đổ không khớp vật thể.
- **Lighting:** Ánh hồng-lục neon ma thuật, phản chiếu hai chiều, đèn pha lê tím; hình ảnh rung chuyển như ảo ảnh.
- **Color palette:** Tím nền `#2A1A3A`, hồng nghịch lý `#E84A8A`, lục lam `#4AE8D8`, vàng logic `#F4D86A`, trắng sáng `#F8F8FF`.
- **Civilization:** Người Paradox — nhà toán học ma thuật, kiến trúc sư phi lý và hiệp sĩ logic; điều hành bởi Paradox Council.
- **Culture:** Lễ Two Truths, thi câu đố Sphinx, triển lãm hình học bất khả thi, kể chuyện Ouro.
- **Wildlife:** Paradox Sphinx, Two-Faced Owl, Folded Fox, Mirror Stag, Mobius Serpent.
- **Wilderness areas:** **Impossible Terraces** (thềm bất khả thi); **Inverted Fields** (đồng lộn ngược); **Mobius Path** (con đường Mobius).
- **Optional villages:** **Twinstep** (`inst_f095_village_twinstep_01`, làng hai bước); **Mirrorcross** (`inst_f095_village_mirrorcross_01`, làng giao lộ gương).
- **Dungeon concept:** **The Paradox Labyrinth** — mê cung ngầm dưới Paradox Spire, hành lang đổi trọng lực, cầu thang vô tận và phòng Paradox Sphinx.
- **Dungeon instance:** `mapId: f095_paradox_city_dungeon`; `instanceKey: inst_f095_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f095_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Paradox Sphinx Ouro** — nhân sư khổng lồ cao 5 m với hai khuôn mặt đối xứng, thân pha lê tím-hồng và cánh logic phát sáng.
- **Boss design:** Cao 5 m, hai mặt nhìn hai chiều; Phase 1 cào vuốt và phóng câu đố ánh sáng; Phase 2 đảo trọng lực chia sân thành hai mặt phẳng; Phase 3 tách thành hai bản thể đối xứng cùng tấn công.
- **Main quest theme:** Giải câu đố của Ouro, ổn định lại các quy luật nghịch lý, đóng cổng logic bị hỏng và tiến tới Infinite Garden.
- **Exploration mechanics:** Đi cầu thang vô tận bằng cách đổi mặt phẳng; kích hoạt nút đảo trọng lực; đi đường Mobius để tới đảo ẩn; giải câu đố khóa cổng.
- **Level progression range:** Lv 471–475.
- **Instance connections:** `inst_f095_city_01` ↔ `inst_f095_outskirts_01` ↔ `inst_f095_dungeon_{runId}` → `inst_f095_boss_{runId}`; `inst_f095_village_twinstep_01`, `inst_f095_village_mirrorcross_01`, `inst_f095_secret_paradox_core_01`.
- **Secret content:** **Paradox Core** (`inst_f095_secret_paradox_core_01`) dưới Paradox Spire — lõi logic nguyên thủy và bản đồ dẫn tới Infinite Garden.
- **Visual uniqueness rules:** Kiến trúc bất khả thi + tháp vừa đứng vừa lộn ngược + ánh neon hồng-lục là độc quyền; cấm thành phố có hình học bình thường.

### 096 — Infinite Garden

- **Floor ID / Floor Name / Region ID:** `floor_96` · **Infinite Garden** · `region_10_origin`
- **World identity:** Thế giới vườn vô tận với những hàng rào cây cao vút uốn thành mê cung vô cực, hoa pha lê vũ trụ nở giữa không trung và hạt giống ánh sáng trôi như đom đóm.
- **Lore summary:** Infinite Garden là khu vườn nguyên thủy nơi các First Architects ươm những hạt giống của sự sống trước khi gieo xuống 100 tầng. Khi The Unmaking xâm nhập, khu vườn bắt đầu mọc vô hạn, nuốt chửng mọi lối đi; Infinite Gardener Yggra — người trồng vườn vĩnh cửu — đã mất kiểm soát, biến mê cung cây thành nhà tù không lối thoát.
- **Central city:** **Infinite Garden** — thành phố vườn vũ trụ quy mô massive với các đài hoa pha lê, nhà kính vòm trời và những cây cổ thụ vươn tới mây.
- **City architecture:** Cây cổ thụ pha lê vũ trụ, đài hoa nở làm mái, nhà kính vòm trong suốt, cầu rễ đan, hàng rào cây uốn hình học, đèn hạt giống phát sáng, đài phun phấn hoa sao.
- **City districts:** Central Plaza (Bloom Plaza), Royal District (Pavilion of the Infinite Gardener), Residential District (Seedling Ward), Commercial District (Seed Market), Industrial District (Astral Flora Works), Administrative District (Garden Council), Temple District (Temple of the Endless Bloom), Gate District (Gardengate).
- **Main landmark:** **The Endless Bloom** — bông hoa vũ trụ khổng lồ đường kính 150 m lơ lửng trên thành phố, mỗi cánh hoa là một tinh vân thu nhỏ.
- **Terrain:** Vườn vô tận, mê cung hàng rào cây, đồng hoa pha lê, hồ phấn hoa sao, rừng cây khổng lồ.
- **Climate:** Ấm áp, không khí thơm hương hoa vũ trụ, gió nhẹ mang hạt sáng, sương lấp lánh.
- **Lighting:** Ánh lục-vàng dịu từ cây và hoa pha lê, đom đóm hạt giống, ánh tím từ cánh hoa tinh vân; lung linh huyền ảo.
- **Color palette:** Lục vũ trụ `#1A3A2A`, xanh lá phát sáng `#7AE88A`, vàng hạt giống `#F4D87A`, tím tinh vân `#B87AE8`, trắng hoa `#E8F8E8`.
- **Civilization:** Người Infinite Garden — thợ làm vườn vũ trụ, người giữ hạt giống và hiệp sĩ hoa; điều hành bởi Garden Council.
- **Culture:** Lễ Endless Bloom, thi trồng cây ánh sáng, kể chuyện Yggra, thả hạt giống sao.
- **Wildlife:** Astral Stag, Nebula Butterfly, Seed Sprite, Crystal Vine, Star Finch.
- **Wilderness areas:** **Endless Hedge** (mê cung hàng rào); **Astral Flora Fields** (đồng hoa vũ trụ); **Seedling Grove** (rừng mầm).
- **Optional villages:** **Seedhaven** (`inst_f096_village_seedhaven_01`, làng giữ hạt); **Bloomwatch** (`inst_f096_village_bloomwatch_01`, làng canh hoa).
- **Dungeon concept:** **The Root Maze** — mê cung rễ ngầm dưới Endless Bloom, hành lang rễ sống đổi hướng, bẫy gai ánh sáng và phòng Infinite Gardener.
- **Dungeon instance:** `mapId: f096_infinite_garden_dungeon`; `instanceKey: inst_f096_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f096_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Infinite Gardener Yggra** — tiên nữ vườn khổng lồ cao 4,5 m với thân gỗ pha lê, tay cành hoa và lưỡi liềm ánh sáng.
- **Boss design:** Cao 4,5 m, thân cây pha lê nở hoa vũ trụ; Phase 1 quét liềm và bắn hạt sáng; Phase 2 gọi 3 dây leo pha lê trồi lên có vòng telegraph; Phase 3 mở mê cung rễ thu hẹp lối đi quanh sân.
- **Main quest theme:** Cắt tỉa lại Infinite Garden, đánh bại Yggra, thu hồi hạt giống sự sống cuối cùng và tiến tới Starless Gate.
- **Exploration mechanics:** Đi mê cung hàng rào bằng dấu hạt sáng; kích hoạt hoa pha lê mở rễ cầu; tránh gai ánh sáng phun; đi cầu rễ đan.
- **Level progression range:** Lv 476–480.
- **Instance connections:** `inst_f096_city_01` ↔ `inst_f096_outskirts_01` ↔ `inst_f096_dungeon_{runId}` → `inst_f096_boss_{runId}`; `inst_f096_village_seedhaven_01`, `inst_f096_village_bloomwatch_01`, `inst_f096_secret_worldseed_01`.
- **Secret content:** **Worldseed Chamber** (`inst_f096_secret_worldseed_01`) dưới Endless Bloom — hạt giống thế giới nguyên thủy và bản đồ dẫn tới Starless Gate.
- **Visual uniqueness rules:** Mê cung hàng rào vô tận + hoa pha lê tinh vân + hạt giống phát sáng là độc quyền; cấm vườn hoa thông thường kiểu Eternal Spring hay Lotus Heaven.

### 097 — Starless Gate

- **Floor ID / Floor Name / Region ID:** `floor_97` · **Starless Gate** · `region_10_origin`
- **World identity:** Pháo đài vũ trụ tối với các tháp đen lơ lửng giữa hư không không sao, cổng đá khổng lồ dẫn vào bóng tối vô tận và những dải tinh vân tím đỏ cuộn quanh tường thành.
- **Lore summary:** Starless Gate là tiền đồn cuối cùng trước World Engine, dựng giữa vùng hư không không có một ngôi sao nào. Starless Warden Nox — kỵ sĩ bóng tối đầu tiên — canh giữ cánh cổng ngăn hư không nuốt chửng phần còn lại của thế giới, nhưng giờ ông ta tin rằng chỉ có bóng tối tuyệt đối mới chấm dứt được The Unmaking.
- **Central city:** **Starless Gate** — pháo đài vũ trụ quy mô massive nổi giữa hư không đen, các tháp đen bao quanh cổng đá khổng lồ và cầu ánh sáng tím.
- **City architecture:** Obsidian vũ trụ đen ánh tím, tháp đen lơ lửng không trọng lực, cổng đá khổng lồ chạm hình bầu trời không sao, cầu ánh sáng tím, tường thành khắc tinh vân, đèn pha lê đen, sàn đá hấp thụ ánh sáng.
- **City districts:** Central Plaza (Starless Plaza), Royal District (Citadel of the Starless Warden), Residential District (Void Ward), Commercial District (Nebula Market), Industrial District (Darkforge), Administrative District (Night Council), Temple District (Shrine of the Empty Sky), Gate District (Starlessgate).
- **Main landmark:** **The Starless Gate** — cánh cổng đá khổng lồ cao 200 m giữa hư không, mặt cổng là một màn đen tuyệt đối không phản chiếu bất kỳ ánh sáng nào.
- **Terrain:** Hư không vũ trụ, đảo đá đen lơ lửng, dải tinh vân tím đỏ, cầu ánh sáng, vực không trọng lực.
- **Climate:** Lạnh tuyệt đối, không khí loãng, gió vũ trụ rít nhẹ, tĩnh lặng bao trùm.
- **Lighting:** Ánh tím đỏ từ tinh vân, ánh pha lê đen, đèn tím lạnh; không có ánh sao tự nhiên.
- **Color palette:** Đen vũ trụ `#0A0A12`, tím tinh vân `#2A1A4A`, tím sáng `#6A2A8A`, đỏ tinh vân `#C84A6A`, bạc lạnh `#D8D8E8`.
- **Civilization:** Người Starless — kỵ sĩ bóng tối, thợ rèn tinh vân và nhà quan sát hư không; điều hành bởi Night Council.
- **Culture:** Lễ Night Vigil, thi rèn vũ khí bóng tối, kể chuyện Nox, quan sát tinh vân trong im lặng.
- **Wildlife:** Starless Dragon Whelp, Void Panther, Nebula Owl, Shadow Phoenix, Dark Stag.
- **Wilderness areas:** **Starless Void** (hư không không sao); **Nebula Drift** (dải tinh vân trôi); **Dark Islands** (đảo đen lơ lửng).
- **Optional villages:** **Voidwatch** (`inst_f097_village_voidwatch_01`, làng canh hư không); **Darkgate** (`inst_f097_village_darkgate_01`, làng cổng tối).
- **Dungeon concept:** **The Starless Keep** — pháo đài ngầm sau Starless Gate, hành lang không trọng lực, bẫy tinh vân ăn mòn và phòng Starless Warden.
- **Dungeon instance:** `mapId: f097_starless_gate_dungeon`; `instanceKey: inst_f097_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f097_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Starless Warden Nox** — kỵ sĩ hư không cao 4,5 m với giáp đen tím, áo choàng tinh vân và đại kiếm bóng tối.
- **Boss design:** Cao 4,5 m, giáp đen ánh tím; Phase 1 chém kiếm bóng tối và lướt bóng; Phase 2 tạo 3 vùng hư không ăn mòn có vòng telegraph; Phase 3 phủ bóng tối che tầm nhìn, chỉ lộ điểm sáng yếu trên giáp.
- **Main quest theme:** Thuyết phục hoặc đánh bại Starless Warden Nox, mở Starless Gate, ngăn hư không nuốt thế giới và tiến tới World Engine.
- **Exploration mechanics:** Đi cầu ánh sáng tím giữa hư không; bật đèn pha lê đen soi đường; né vùng tinh vân ăn mòn; điều chỉnh trọng lực để nhảy đảo.
- **Level progression range:** Lv 481–485.
- **Instance connections:** `inst_f097_city_01` ↔ `inst_f097_outskirts_01` ↔ `inst_f097_dungeon_{runId}` → `inst_f097_boss_{runId}`; `inst_f097_village_voidwatch_01`, `inst_f097_village_darkgate_01`, `inst_f097_secret_starless_vault_01`.
- **Secret content:** **Starless Vault** (`inst_f097_secret_starless_vault_01`) sau Starless Gate — kho bí mật của hư không và bản đồ dẫn tới World Engine.
- **Visual uniqueness rules:** Pháo đài đen giữa hư không không sao + cổng đen tuyệt đối + tinh vân tím đỏ là độc quyền; cấm bầu trời sao sáng hay màu sắc tươi sáng.

### 098 — World Engine

- **Floor ID / Floor Name / Region ID:** `floor_98` · **World Engine** · `region_10_origin`
- **World identity:** Thành phố cỗ máy thế giới khổng lồ với những vòng bánh răng hành tinh xoay quanh lõi năng lượng, cầu thép khổng lồ và các lò phản ứng Sigil cấp năng lượng cho 100 tầng.
- **Lore summary:** World Engine là cỗ máy nguyên thủy mà các First Architects chế tạo để duy trì 100 tầng và 10 Sigil, lấy nhiên liệu từ ánh sáng, bóng tối, băng, lửa, ký ức và thời gian. Khi người chơi tới đây, họ phát hiện The Unmaking chính là sản phẩm phụ của cỗ máy — sự mài mòn tích tụ qua hàng nghìn năm vận hành, và World Engine Custodian Prime đang cố duy trì vận hành bằng mọi giá, kể cả hy sinh toàn bộ thế giới.
- **Central city:** **World Engine** — thành phố cỗ máy quy mô massive bao quanh lõi động cơ thế giới, các vành đai thép xoay và lò phản ứng Sigil phát sáng.
- **City architecture:** Kim loại đồng-thép khổng lồ, vành đai bánh răng hành tinh, cầu trục thép, lò phản ứng Sigil phát sáng đa màu, tháp tản nhiệt, ống dẫn năng lượng, đèn công nghiệp xanh-trắng, sàn thép có khe quan sát lõi.
- **City districts:** Central Plaza (Engine Ring), Royal District (Custodian Spire), Residential District (Mechanists' Ward), Commercial District (Alloy Market), Industrial District (Planetary Gears), Administrative District (Engine Directorate), Temple District (Hall of the Sigils), Gate District (Enginegate).
- **Main landmark:** **The World Engine** — cỗ máy hành tinh khổng lồ đường kính 1 km với mười vòng Sigil phát sáng xoay quanh lõi năng lượng trung tâm.
- **Terrain:** Sân thép khổng lồ, khe năng lượng, vành đai bánh răng, vực lõi, hành lang ống dẫn, đồng kim loại cổ.
- **Climate:** Nóng khô do máy tỏa nhiệt, không khí rung theo nhịp máy, gió từ lò phản ứng, tiếng ầm vang liên tục.
- **Lighting:** Ánh đa sắc từ mười vòng Sigil, đèn công nghiệp xanh-trắng, tia lửa điện; tương phản kim loại mạnh.
- **Color palette:** Đồng cơ `#2A2018`, đồng thau `#C88A4A`, thép xám `#A8B8C8`, xanh năng lượng `#4A8AD8`, vàng Sigil `#F0D890`.
- **Civilization:** Người Mechanists — kỹ sư cỗ máy, thợ rèn Sigil và giám sát viên năng lượng; điều hành bởi Engine Directorate.
- **Culture:** Lễ Engine Cycle, thi sửa chữa máy, kể chuyện First Architects, đọc thông số Sigil.
- **Wildlife:** Engine Golem, Gear Wasp, Alloy Hound, Plasma Serpent, Cog Raven.
- **Wilderness areas:** **Gear Wastes** (đồng bánh răng); **Conduit Fields** (cánh đồng ống dẫn); **Core Chasm** (vực lõi).
- **Optional villages:** **Gearrest** (`inst_f098_village_gearrest_01`, làng nghỉ thợ máy); **Coghaven** (`inst_f098_village_coghaven_01`, làng bánh răng).
- **Dungeon concept:** **The Engine Depths** — lòng cỗ máy ngầm, hành lang bánh răng xoay, bẫy năng lượng phun và phòng World Engine Custodian.
- **Dungeon instance:** `mapId: f098_world_engine_dungeon`; `instanceKey: inst_f098_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f098_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **World Engine Custodian Prime** — người máy khổng lồ cao 7 m với thân lõi Sigil đa sắc và tay càng năng lượng.
- **Boss design:** Cao 7 m, giáp đồng-thép, lõi Sigil xoay; Phase 1 đập tay càng và phóng tia năng lượng; Phase 2 kích hoạt 3 vòng bánh răng xoay có vòng telegraph; Phase 3 mở lõi Sigil phóng chùm tia đổi màu theo chu kỳ.
- **Main quest theme:** Làm chậm World Engine, đánh bại Custodian Prime, tiếp cận lõi để hiểu bản chất The Unmaking và mở đường tới First Light.
- **Exploration mechanics:** Né bánh răng xoay theo nhịp; kích hoạt cần gạt ngắt ống dẫn; đi cầu trục vượt khe năng lượng; căn chỉnh Sigil mở cổng.
- **Level progression range:** Lv 486–490.
- **Instance connections:** `inst_f098_city_01` ↔ `inst_f098_outskirts_01` ↔ `inst_f098_dungeon_{runId}` → `inst_f098_boss_{runId}`; `inst_f098_village_gearrest_01`, `inst_f098_village_coghaven_01`, `inst_f098_secret_engine_core_01`.
- **Secret content:** **Engine Core** (`inst_f098_secret_engine_core_01`) dưới lõi World Engine — lõi năng lượng nguyên thủy và bản đồ dẫn tới First Light.
- **Visual uniqueness rules:** Cỗ máy hành tinh với mười vòng Sigil xoay quanh lõi là độc quyền; cấm thành phố đá hay vườn cây.

### 099 — First Light

- **Floor ID / Floor Name / Region ID:** `floor_99` · **First Light** · `region_10_origin`
- **World identity:** Thành phố ánh sáng nguyên thủy với những tháp pha lê vàng-trắng phát sáng thuần khiết, đại lộ ánh sáng và vòm trời chưa từng có bóng tối.
- **Lore summary:** First Light là nền văn minh ánh sáng đầu tiên của thế giới, nơi tia sáng khởi nguyên được thắp lên trước khi thời gian bắt đầu. Keeper of First Light Solen — người giữ Tia Sáng Đầu Tiên — đã thấy trước sự tàn lụi của vũ trụ và tin rằng chỉ có thể cứu thế giới bằng cách tắt đi ánh sáng để ngăn The Unmaking lan rộng, khiến First Light chìm dần vào hoàng hôn.
- **Central city:** **First Light** — thành phố ánh sáng quy mô massive với các tháp pha lê vàng-trắng, đại lộ ánh sáng và quảng trường khởi nguyên.
- **City architecture:** Pha lê vàng-trắng phát sáng từ bên trong, tháp nhọn cao 220 m, vòm ánh sáng, đại lộ kính phát quang, đài phun sáng, cầu ánh sáng, đèn tinh thể vàng hồng, sàn đá trắng phản chiếu ánh vàng.
- **City districts:** Central Plaza (First Dawn Plaza), Royal District (Sanctum of the First Spark), Residential District (Light Ward), Commercial District (Prism Market), Industrial District (Light Crystal Works), Administrative District (First Light Council), Temple District (Grand Temple of First Light), Gate District (Firstgate).
- **Main landmark:** **The First Spark** — khối pha lê ánh sáng nguyên thủy cao 150 m giữa thành phố, tỏa ánh sáng vàng-trắng như mặt trời đầu tiên.
- **Terrain:** Cao nguyên sáng, đồng pha lê vàng, hồ ánh sáng, thềm mây sáng, vòm trời trong vắt.
- **Climate:** Ấm áp thanh khiết, nắng vàng-trắng dịu, gió nhẹ mang hương tinh thể, không có bóng tối tự nhiên.
- **Lighting:** Ánh vàng-trắng thuần khiết phát ra từ mọi công trình, tia sáng mềm, đèn pha lê hồng-vàng; bóng nhạt gần như biến mất.
- **Color palette:** Trắng ánh sáng `#FFF8E8`, vàng nguyên thủy `#F8D870`, hồng ánh sáng `#F8B8C8`, xanh trời `#A8E0F8`, tím nhạt `#E8C8F8`.
- **Civilization:** Người First Light — dân tộc ánh sáng nguyên thủy, tu sĩ khởi nguyên và nghệ nhân pha lê; điều hành bởi First Light Council.
- **Culture:** Lễ First Spark, thi khởi tạo ánh sáng, kể chuyện khởi nguyên vũ trụ, dâng đèn pha lê.
- **Wildlife:** First Light Phoenix, Dawn Lion, Prism Dove, Light Stag, Golden Swan.
- **Wilderness areas:** **Light Fields** (đồng ánh sáng); **Crystal Dawn** (bình minh pha lê); **Cloud of Genesis** (mây khởi nguyên).
- **Optional villages:** **Sparkrest** (`inst_f099_village_sparkrest_01`, làng nghỉ ánh sáng); **Lightwell** (`inst_f099_village_lightwell_01`, làng giếng sáng).
- **Dungeon concept:** **The First Vault** — hầm pha lê dưới First Spark, hành lang gương sáng, bẫy tia thuần khiết và phòng Keeper of First Light.
- **Dungeon instance:** `mapId: f099_first_light_dungeon`; `instanceKey: inst_f099_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f099_boss_{runId}` (BOSS_ARENA, cap 5).
- **Floor Boss identity:** **Keeper of First Light Solen** — thiên thần ánh sáng nguyên thủy cao 4,8 m với giáp pha lê vàng-trắng và thương ánh sáng khởi nguyên.
- **Boss design:** Cao 4,8 m, giáp pha lê phát sáng vàng-trắng; Phase 1 đâm thương và quét cánh sáng; Phase 2 tạo 3 cột sáng khởi nguyên có vòng telegraph; Phase 3 mở vòng hào quang vàng-trắng xoay và làm tối dần sân theo chu kỳ.
- **Main quest theme:** Thuyết phục hoặc đánh bại Solen, giữ lại Tia Sáng Đầu Tiên, chuẩn bị cho cuộc đối đầu cuối cùng tại Infinity Nexus và hiểu trọn vẹn chuỗi nhân quả từ Floor 1.
- **Exploration mechanics:** Đi cầu ánh sáng; xoay lăng kính pha lê mở cổng; hấp thụ tia sáng vào đèn pha lê để mở đường; né vùng sáng quá tải.
- **Level progression range:** Lv 491–495.
- **Instance connections:** `inst_f099_city_01` ↔ `inst_f099_outskirts_01` ↔ `inst_f099_dungeon_{runId}` → `inst_f099_boss_{runId}`; `inst_f099_village_sparkrest_01`, `inst_f099_village_lightwell_01`, `inst_f099_secret_first_spark_01`.
- **Secret content:** **First Spark Chamber** (`inst_f099_secret_first_spark_01`) dưới The First Spark — tia sáng khởi nguyên và bản đồ dẫn tới Infinity Nexus.
- **Visual uniqueness rules:** Pha lê vàng-trắng phát sáng thuần khiết + The First Spark khổng lồ là độc quyền; cấm bóng tối, lửa đỏ hay kiến trúc gothic.

### 100 — Infinity Nexus

- **Floor ID / Floor Name / Region ID:** `floor_100` · **Infinity Nexus** · `region_10_origin`
- **World identity:** Thủ đô cuối cùng của toàn bộ 100 tầng — thành phố vòng tròn khổng lồ hội tụ mười phong cách của mười đại khu vực quanh một cổng vô cực mười cánh ở trung tâm.
- **Lore summary:** Infinity Nexus là đỉnh cao và cũng là khởi nguồn của 100 tầng — nơi mười Sigil hội tụ và World Engine được điều khiển. Tại đây, Infinity Sovereign — First Architect cuối cùng đã hòa mình với The Unmaking — chờ đợi người chơi. Mọi bí ẩn từ Dawn Sigil, Eclipse Covenant, Sunblade, Glass Sun, Tideheart, Sky Dome, Frost Sigil, Ember Sigil, Elysian Sigil và Origin Sigil đều được giải đáp: 100 tầng là con tàu bảo tồn thế giới trước sự tàn lụi tất yếu, và The Unmaking là cái giá của việc cố giữ vĩnh cửu. Kết thúc trận chiến, người chơi đứng trước lựa chọn mở lại chu kỳ cho thế giới tiến hóa hay giữ vĩnh cửu trong bất biến — khép lại hành trình 100 Floor.
- **Central city:** **Infinity Nexus** — thủ đô vòng tròn quy mô massive với mười vành đai kiến trúc đại diện mười Region quanh cổng vô cực trung tâm cao 300 m.
- **City architecture:** Mười vành đai kết hợp cẩm thạch trắng, pha lê băng, obsidian đỏ, đá trời vàng, san hô biển sâu, ngói lục bảo, gỗ anh đào, đá sa mạc, đá đen-vàng và pha lê ánh sáng; cầu vô cực nối các vành đai; cổng mười cánh Sigil phát sáng đa sắc; đèn tinh thể hỗn hợp.
- **City districts:** Central Plaza (Infinity Ring), Royal District (Nexus Citadel), Residential District (All-Floors Ward), Commercial District (Grand Nexus Bazaar), Industrial District (Sigil Forgeworks), Administrative District (Nexus Council), Temple District (Sanctum of Ten Sigils), Gate District (Final Gate).
- **Main landmark:** **The Infinity Nexus** — cổng vòng khổng lồ đường kính 260 m với mười cánh Sigil phát sáng đa sắc, mỗi cánh là một vùng đất thu nhỏ của từng Region.
- **Terrain:** Đảo vòng tròn khổng lồ, biển mây bao quanh, mười vùng địa hình thu nhỏ trong các vành đai, cầu vô cực, vực sao bên dưới.
- **Climate:** Hỗn hợp theo từng vành đai — nắng vàng, tuyết nhẹ, gió biển, hơi ấm lò rèn, hương hoa — nhưng cân bằng hài hòa quanh trung tâm.
- **Lighting:** Ánh đa sắc cân bằng từ mười Sigil, bầu trời chuyển sắc theo nhịp thở của Nexus, đèn tinh thể hỗn hợp; khoảnh khắc bình minh và sao đêm cùng tồn tại.
- **Color palette:** Nền vũ trụ `#0E1020`, vàng Sigil `#F8D870`, xanh vô cực `#4AD8E8`, hồng ánh sáng `#E84A8A`, lục sự sống `#7AE88A`, trắng nguyên thủy `#FFF8E8`.
- **Civilization:** Hội tụ đại diện mọi nền văn minh của 100 tầng — người giữ Sigil, học giả, kỹ sư, tu sĩ và hiệp sĩ; điều hành bởi Nexus Council, chờ người chơi viết lại luật chơi cuối cùng.
- **Culture:** Lễ Convergence of Ten Sigils, đại hội kể chuyện 100 tầng, nghi lễ thắp lại mười Sigil, khắc tên những người đi xa nhất lên tường Nexus.
- **Wildlife:** Infinity Dragon Whelp, Prism Lion, All-Floor Phoenix, Astral Stag, Sigil Owl.
- **Wilderness areas:** **Ten-Ring Terraces** (mười vành đai); **Nexus Cloud Sea** (biển mây vô cực); **Starfall Expanse** (vùng sao rơi).
- **Optional villages:** **Nexusgate** (`inst_f100_village_nexusgate_01`, làng cổng vô cực); **Finalwatch** (`inst_f100_village_finalwatch_01`, làng canh cuối).
- **Dungeon concept:** **The Nexus Vault** — cung điện ngầm dưới Infinity Nexus, mười hành lang Sigil, cầu vô cực và phòng Infinity Sovereign.
- **Dungeon instance:** `mapId: f100_infinity_nexus_dungeon`; `instanceKey: inst_f100_dungeon_{runId}` (DUNGEON, private, cap 5); Boss Arena `inst_f100_boss_{runId}` (BOSS_ARENA, cap 5); Final Raid `inst_f100_raid_{runId}` (RAID, cap 20).
- **Floor Boss identity:** **Infinity Sovereign, the Unmade Architect** — First Architect cuối cùng cao 6 m, thân giáp đen-vàng nứt ánh mười màu Sigil, tay cầm quyền trượng kiến tạo.
- **Boss design:** Cao 6 m, giáp đen-vàng với mười khe Sigil phát sáng; Phase 1 chém trượng và phóng tia Sigil; Phase 2 kích hoạt bốn trong mười vòng Sigil tương ứng băng, lửa, ánh sáng và hư không, tạo vùng nguy hiểm có telegraph; Phase 3 mở toàn bộ mười vòng Sigil quanh sân, buộc người chơi vừa né vừa phá các Sigil theo thứ tự câu chuyện; khi hết HP, kích hoạt giai đoạn cuối "Unmaking Collapse" thu hẹp vòng an toàn trong 45 giây trước khi gục ngã và mở Architects' Archive.
- **Main quest theme:** Hội tụ mười Sigil, đối mặt Infinity Sovereign, phá vỡ vòng lặp The Unmaking, giải mã toàn bộ bí ẩn từ Floor 1 và lựa chọn tương lai cho 100 tầng.
- **Exploration mechanics:** Kích hoạt mười cánh Sigil để mở cổng vô cực; đi cầu vô cực xuyên các vành đai; dùng phản chiếu ánh sáng từ mọi Region để mở khóa hành lang ẩn; căn chỉnh Sigil đúng thứ tự Region.
- **Level progression range:** Lv 496–500 (trần cấp độ hiện tại; không có tầng kế tiếp).
- **Instance connections:** `inst_f100_city_01` ↔ `inst_f100_outskirts_01` ↔ `inst_f100_dungeon_{runId}` → `inst_f100_boss_{runId}` → `inst_f100_raid_{runId}`; `inst_f100_village_nexusgate_01`, `inst_f100_village_finalwatch_01`, `inst_f100_secret_architects_archive_01`; không có cổng lên Region kế tiếp (đây là Floor cuối cùng); cổng hồi tưởng cho phép quay lại bất kỳ Region nào.
- **Secret content:** **Architects' Archive** (`inst_f100_secret_architects_archive_01`) sau phòng Boss cuối — lưu trữ toàn bộ lịch sử 100 Floor, bản thiết kế World Engine, danh sách First Architects, chân tướng The Unmaking và kết thúc của mọi bí ẩn xuyên suốt (Dawn Oath, Eclipse Covenant, Sunblade, Glass Sun, Tideheart, Sky Dome, Winterheart, Infernal Core, Elysian Core, Origin Sigil).
- **Visual uniqueness rules:** Thành phố mười vành đai hội tụ đủ mười phong cách Region quanh cổng vô cực mười cánh Sigil là độc quyền tuyệt đối; chỉ Floor 100 được phép pha trộn tất cả palette và motif của các Region khác, nhưng mỗi vành đai phải giữ đúng ngôn ngữ kiến trúc gốc của Region đó.

---

*Ghi chú: Tài liệu này chỉ là thiết kế nền tảng (Task 019-D-PRE). Không có Floor nào ngoài Floor 1 hiện tồn tại trong runtime; mọi Floor ID, mapId, instanceKey, NPC, Boss và nhiệm vụ ở đây là quy hoạch tương lai, không thay đổi `WorldConfig`, `MapConfig`, `ZoneConfig`, `WorldRegistry` hay gameplay hiện tại.*
