# INFINITE REALM ONLINE — REGION PROGRESSION & NARRATIVE

- **Tài liệu:** Tiến trình 10 đại khu vực, 10 cột mốc, quan hệ văn minh và mạch truyện từ Floor 1 đến Floor 100.
- **Thuộc task:** Task 019-D-PRE — 100-Floor World Design Foundation.
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**; **không viết lại hệ thống Quest hiện tại**, chỉ xây dựng nền tảng narrative.
- **Tham chiếu:** [WORLD_BIBLE.md](WORLD_BIBLE.md) · [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) · [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) · [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md) · [../TASK_017_REPORT.md](../TASK_017_REPORT.md)

---

## 1. Khung Tiến Trình 10 Region × 10 Floor

Mỗi Region gồm đúng 10 Floor, mỗi Floor chiếm 5 cấp độ; Floor mốc cuối Region (010, 020, …, 100) là **Milestone Floor** có Raid 20 người, Secret Vault chứa bản đồ 100 Floor + lời cảnh báo The Unmaking và cổng chuyển sang Region kế tiếp (trừ Floor 100).

| # | Region ID | Tên Region | Floors | Cấp độ | Milestone | Milestone Boss | Raid | Cổng chuyển Region | Secret Vault |
| :---: | --- | --- | :---: | :---: | --- | --- | :---: | --- | --- |
| 1 | `region_01_aethelgard` | Kingdom of Aethelgard | 001–010 | Lv 1–50 | 010 Crown of Dawn | Aurelion, the Dawn Sovereign | `inst_f010_raid_{runId}` | **Great Ascent** → 011 Noctis | Dawn Core Vault (`inst_f010_secret_dawn_core_01`) |
| 2 | `region_02_noctis` | Noctis Empire | 011–020 | Lv 51–100 | 020 Eclipse Throne | Eclipse Regent, the Fallen Sovereign | `inst_f020_raid_{runId}` | **Crimson Ascent** → 021 Hanamori | Covenant Origin Vault (`inst_f020_secret_covenant_origin_01`) |
| 3 | `region_03_sakura` | Sakura Dominion | 021–030 | Lv 101–150 | 030 Thousand Petals | Shogun Hana, the Thousand Petal Blade | `inst_f030_raid_{runId}` | **Dune Ascent** → 031 Solaria | Sunblade Forge (`inst_f030_secret_sunblade_forge_01`) |
| 4 | `region_04_solaria` | Solaria Desert | 031–040 | Lv 151–200 | 040 Zenith Palace | Zenith, the Sun Sovereign | `inst_f040_raid_{runId}` | **Tide Descent** → 041 Nereid | Sun Memory Vault (`inst_f040_secret_sun_memory_01`) |
| 5 | `region_05_abyssal` | Abyssal Kingdom | 041–050 | Lv 201–250 | 050 Abyssal Throne | Abyssal Sovereign, the Tide Monarch | `inst_f050_raid_{runId}` | **Tide Ascension** → 051 Auralis | Tide Memory Vault (`inst_f050_secret_tide_memory_01`) |
| 6 | `region_06_celestia` | Celestia | 051–060 | Lv 251–300 | 060 Empyrean Crown | Empyrean Sovereign, the Sky Monarch | `inst_f060_raid_{runId}` | **Frost Descent** → 061 Glaciera | Sky Dome Core (`inst_f060_secret_sky_dome_core_01`) |
| 7 | `region_07_frozen` | Frozen Dominion | 061–070 | Lv 301–350 | 070 Frozen Throne | Frost Monarch, King Aldric the Unthawed | `inst_f070_raid_{runId}` | **Frost Ascent** → 071 Inferna | Winterheart Core (`inst_f070_secret_winterheart_core_01`) |
| 8 | `region_08_infernal` | Infernal Realm | 071–080 | Lv 351–400 | 080 Infernal Throne | Infernal Monarch, Demon King Malgareth | `inst_f080_raid_{runId}` | **Ember Ascent** → 081 Elysia | Infernal Core Vault (`inst_f080_secret_infernal_core_01`) |
| 9 | `region_09_elysian` | Elysian Sanctuary | 081–090 | Lv 401–450 | 090 Elysian Crown | Elysian Sovereign, Archangel Elyon | `inst_f090_raid_{runId}` | **Light Ascent** → 091 Origin | Elysian Core (`inst_f090_secret_elysian_core_01`) |
| 10 | `region_10_origin` | Origin of Infinity | 091–100 | Lv 451–500 | 100 Infinity Nexus | Infinity Sovereign, the Unmade Architect | `inst_f100_raid_{runId}` | Không có (cổng hồi tưởng về mọi Region) | Architects' Archive (`inst_f100_secret_architects_archive_01`) |

---

## 2. Mười Arc Đại Khu Vực

### Arc 01 — Kingdom of Aethelgard (Floors 001–010 · Lv 1–50) — Lời Thề Bình Minh

- **Chủ đề:** Khởi đầu, lòng dũng cảm, lời thề và sự suy yếu của Dawn Sigil.
- **Mở đầu (001–003):** Người chơi tỉnh dậy tại Sanctuary Capital (Aethelgard), gặp Aeliana, làm quen chiến đấu với Forest Wolf ở Emerald Outskirts, khám phá Lumina Mystic Forest, rèn trang bị cùng Blacksmith và nghe Scholar kể về Dawn Sigil; hành trình tiếp tục qua Windmere và Ironhollow.
- **Phát triển (004–009):** Hành trình qua thánh địa ánh sáng (Luminara), rừng gai (Thornveil), pháo đài băng đen (Frostgate), thành phố sương tối (Duskwatch), biên viễn núi lửa (Emberfall), pháo đài bạc (Silverkeep). Mỗi Floor hé lộ thêm một mảnh lịch sử Aethelgard và dấu hiệu suy yếu của Sigil.
- **Cao trào (010 — Crown of Dawn):** Hội tụ 10 Dawn Sigil, vượt Solar Sanctum, Raid 20 người đánh bại **Aurelion, the Dawn Sovereign**. Mở **Great Ascent** lên Noctis; Secret **Dawn Core Vault** tiết lộ bản đồ 100 Floor, lời cảnh báo về **The Unmaking** và sự thật rằng Eclipse Covenant của Noctis đã thất bại từ lâu.
- **Chuyển tiếp:** Từ lời thề ánh sáng bước vào bóng tối phản bội của Noctis.

### Arc 02 — Noctis Empire (Floors 011–020 · Lv 51–100) — Hiệp Ước Nhật Thực

- **Chủ đề:** Bóng tối, trí tuệ, quyền lực và vết thương phản bội.
- **Mở đầu (011–013):** Thủ đô Noctis, cảng quạ Ravenport, pha lê đen Blackglass — một đế chế thống trị bằng tình báo, khế ước máu và lời nguyền nhật thực.
- **Phát triển (014–019):** Veilspire, Mourningfen, Ashen Court, Bloodmoon Bastion, Hollow Cathedral, Obsidian Reach — người chơi truy tìm dấu vết của Eclipse Covenant, đối mặt những kẻ gác bí mật và giải mã vì sao mặt trời không mọc trên Noctis.
- **Cao trào (020 — Eclipse Throne):** Raid đánh bại **Eclipse Regent, the Fallen Sovereign**. Secret **Covenant Origin Vault** hé lộ: Noctis từng là đồng minh của Aethelgard trong việc xây World Anchor nhưng bị lừa phản bội; bản gốc Eclipse Covenant và lời cảnh báo The Unmaking xuất hiện.
- **Chuyển tiếp:** **Crimson Ascent** dẫn sang Sakura Dominion — nơi danh dự và bổn phận chữa lành vết thương phản bội.

### Arc 03 — Sakura Dominion (Floors 021–030 · Lv 101–150) — Lưỡi Kiếm Bốn Mùa

- **Chủ đề:** Danh dự, kỷ luật, chu kỳ bốn mùa và thanh Sunblade bị bẻ đôi.
- **Mở đầu (021–023):** Hanamori (thủ đô hoa anh đào), Kisaragi, Tsukihana — phong cách kiến trúc Nhật cổ, lễ hội hoa, đền thờ và kiếm đạo.
- **Phát triển (024–029):** Momiji (rừng thu), Mizukage (thác nước), Yukitsuru (pháo đài tuyết phía đông), Raikyo (núi sét), Kurotake (rừng tre), Amateru (đền mặt trời). Người chơi tìm hiểu vì sao bốn mùa mất cân bằng và hai nửa thanh Sunblade nằm ở đâu.
- **Cao trào (030 — Thousand Petals):** Raid đánh bại **Shogun Hana, the Thousand Petal Blade** với 4 bản thể theo mùa. Secret **Sunblade Forge** cho phép rèn lại thanh kiếm và tiết lộ thanh kiếm gãy là chìa khóa mở cổng xuống Solaria Desert.
- **Chuyển tiếp:** **Dune Ascent** mở đường xuống sa mạc ánh sáng.

### Arc 04 — Solaria Desert (Floors 031–040 · Lv 151–200) — Mặt Trời Thủy Tinh

- **Chủ đề:** Ánh sáng, sự bền bỉ nơi sa mạc, thương mại và ký ức về The Unmaking.
- **Mở đầu (031–034):** Solaria (thủ đô sa mạc vàng), Sunspire (thành phố đá son cao), Qamar Oasis (ốc đảo mặt trăng), Glass Dunes (đô thị thủy tinh).
- **Phát triển (035–039):** Saffron Gate (thương cảng sa mạc), Mirage Court (cung điện ảo ảnh), Copperwind (hẻm núi gió), Starwell (đài thiên văn sa mạc), Obsidian Sun (thành phố núi lửa obsidian). Người chơi thu thập các mảnh Glass Sun và nhận ra Solaria từng lưu giữ ký ức về một thảm họa cổ đại.
- **Cao trào (040 — Zenith Palace):** Raid đánh bại **Zenith, the Sun Sovereign**, hoàn thiện Glass Sun — tấm gương phản chiếu ánh sáng của cả 100 Floor. Secret **Sun Memory Vault** chỉ đường xuống đáy biển và nhắc lại cảnh báo The Unmaking.
- **Chuyển tiếp:** **Tide Descent** dẫn xuống Abyssal Kingdom.

### Arc 05 — Abyssal Kingdom (Floors 041–050 · Lv 201–250) — Ký Ức Đại Thủy Triều

- **Chủ đề:** Đại dương, chiều sâu, sự sống thích nghi và trận Đại Hồng Thủy đầu tiên.
- **Mở đầu (041–044):** Nereid (thủ đô dưới nước), Coral Crown (cung điện san hô), Pearl Abyss (thành phố ngọc trai), Tidemourn (cảng chìm).
- **Phát triển (045–049):** Leviathan's Rest (phế tích thủy quái khổng lồ), Saltspire (pháo đài muối), Trenchlight (rãnh sâu), Siren's Veil (bờ phát quang sinh học), Drowned Archive (thư viện chìm). Người chơi thu thập mảnh Tideheart và dựng lại ký ức về trận Đại Lụt đã nhấn chìm thế giới một lần.
- **Cao trào (050 — Abyssal Throne):** Raid đánh bại **Abyssal Sovereign, the Tide Monarch**; biển cả cân bằng trở lại; Secret **Tide Memory Vault** xác nhận Abyssal Kingdom đã chôn giữ ký ức về The Unmaking.
- **Chuyển tiếp:** **Tide Ascension** đưa người chơi lên Celestia.

### Arc 06 — Celestia (Floors 051–060 · Lv 251–300) — Vòm Trời Nứt Vỡ

- **Chủ đề:** Bầu trời, gió, ánh sao và mái vòm bảo vệ thế giới.
- **Mở đầu (051–054):** Auralis (thủ đô nổi), Cloudrest (thành phố mây), Skyforge (thành phố công nghiệp trên không), Starfall (hố thiên thạch).
- **Phát triển (055–059):** Astral Library (thư viện vũ trụ), Halo Basilica (thánh đường trời), Nimbus Gardens (vườn treo), Dawnbridge (cầu trời khổng lồ), Celestial Observatory (đài thiên văn trời). Người chơi khôi phục các mảnh Sky Dome và phát hiện mái vòm đang nứt dần trước hư không.
- **Cao trào (060 — Empyrean Crown):** Raid đánh bại **Empyrean Sovereign, the Sky Monarch**; sửa Sky Dome; Secret **Sky Dome Core** cho biết bầu trời từng là mái vòm bảo vệ thế giới khỏi hư không.
- **Chuyển tiếp:** **Frost Descent** dẫn xuống Frozen Dominion.

### Arc 07 — Frozen Dominion (Floors 061–070 · Lv 301–350) — Ngọn Lửa Dưới Băng

- **Chủ đề:** Băng giá, phong ấn, bảo tồn và bí mật bị đóng băng.
- **Mở đầu (061–064):** Glaciera (thủ đô băng tinh thể), Frostholm (cảng băng), Whitefang (pháo đài núi nanh), Borealis (thành phố cực quang).
- **Phát triển (065–069):** Iceglass (đô thị pha lê), Snowgrave (thành phố cổ chôn vùi), Stormpeak (thành phố núi bão), Winterhold (pháo đài đế chế băng), Everfrost (thành phố trong sông băng). Người chơi phát hiện hàn khí của Frozen Dominion chỉ là lớp phong ấn cho ngọn lửa nguyên thủy bên dưới.
- **Cao trào (070 — Frozen Throne):** Raid đánh bại **Frost Monarch, King Aldric the Unthawed**; ổn định Frost Sigil; Secret **Winterheart Core** tiết lộ ngọn lửa dưới băng và lời cảnh báo The Unmaking đã chạm tới cả trái tim băng.
- **Chuyển tiếp:** **Frost Ascent** mở cổng xuống Infernal Realm.

### Arc 08 — Infernal Realm (Floors 071–080 · Lv 351–400) — Nhiên Liệu Của Cỗ Máy

- **Chủ đề:** Lửa, tôi luyện, hủy diệt & tái sinh, và sự thật về nhiên liệu của World Engine.
- **Mở đầu (071–074):** Inferna (thủ đô địa ngục), Cinderfall (thành phố tro), Ashen Maw (thành phố quanh miệng vực), Obsidian Forge (thành trì công nghiệp obsidian).
- **Phát triển (075–079):** Ember Cathedral (thành phố đền lửa), Searing March (chiến trường cháy), Hellbound Reach (pháo đài giam giữ quỷ), Magma Crown (đô thị núi lửa), Pyre Citadel (cố đô địa ngục cổ). Người chơi đọc bia đá cổ và nhận ra ngọn lửa địa ngục không chỉ là hình phạt mà còn là nguồn năng lượng bị rút cạn dần.
- **Cao trào (080 — Infernal Throne):** Raid đánh bại **Infernal Monarch, Demon King Malgareth**; hắn tiết lộ ngọn lửa địa ngục là nhiên liệu của World Engine cổ đại và The Unmaking đang rút cạn nó từ bên trong. Secret **Infernal Core Vault** lưu lời cảnh báo.
- **Chuyển tiếp:** **Ember Ascent** mở cổng lên Elysian Sanctuary.

### Arc 09 — Elysian Sanctuary (Floors 081–090 · Lv 401–450) — Nhà Kính Ánh Sáng

- **Chủ đề:** Ánh sáng thuần khiết, chữa lành, hy vọng và cái giá của việc bảo tồn hoàn hảo.
- **Mở đầu (081–084):** Elysia (thủ đô thánh địa), Verdant Halo (thành phố cây xanh), Dawnveil (thành phố bình minh), Golden Meadow (thành phố đồng cỏ thiêng).
- **Phát triển (085–089):** Seraph's Rest (thánh địa thiên thần), Aurora Vale (thung lũng cực quang), Lotus Heaven (đô thị đầm sen), Mirrorglade (thành phố gương pha lê), Eternal Spring (thành phố vườn bốn mùa). Người chơi nhận ra ngay cả thiên đường cũng đang bị The Unmaking gặm mòn và Elysian Sanctuary thực chất là "nhà kính" bảo tồn tia sáng nguyên thủy cùng ký ức tốt đẹp của thế giới.
- **Cao trào (090 — Elysian Crown):** Raid đánh bại **Elysian Sovereign, Archangel Elyon**; Secret **Elysian Core** xác nhận sự thật về nhà kính ánh sáng và mở **Light Ascent**.
- **Chuyển tiếp:** **Light Ascent** dẫn lên Origin of Infinity — nơi có câu trả lời cuối cùng.

### Arc 10 — Origin of Infinity (Floors 091–100 · Lv 451–500) — Khởi Nguyên & Vô Cực

- **Chủ đề:** Nguồn gốc, thời gian, ký ức, hư không, cỗ máy thế giới, ánh sáng đầu tiên và lựa chọn cuối cùng.
- **Mở đầu (091–094):** Origin (thành phố nguyên thủy), Fractured Hour (thành phố thời gian vỡ vụn), Memory Sea (đại dương ký ức), Null Cathedral (thánh đường hư vô).
- **Phát triển (095–099):** Paradox City (đô thị nghịch lý), Infinite Garden (vườn vô tận), Starless Gate (pháo đài vũ trụ tối), World Engine (thành phố cỗ máy thế giới), First Light (nền văn minh ánh sáng đầu tiên). Người chơi ráp nối toàn bộ chuỗi nhân quả: First Architects → 10 Sigil → 100 Floor → World Engine → The Unmaking.
- **Cao trào (100 — Infinity Nexus):** Hội tụ mười Sigil tại **Infinity Nexus**, Raid 20 người đánh bại **Infinity Sovereign, the Unmade Architect** — First Architect cuối cùng đã hòa mình với The Unmaking. Secret **Architects' Archive** giải đáp toàn bộ 10 bí ẩn và mở ra lựa chọn cuối cùng.

---

## 3. Nguồn Gốc 100 Tầng (Origin Canon)

1. **Khởi tạo:** First Architects thắp **First Spark** tại Floor 099 — First Light, tạo ra vật chất, thời gian và ký ức.
2. **Mười Sigil:** Để thế giới không tàn lụi, họ tạo 10 Sigil (Dawn, Eclipse, Sunblade, Glass Sun, Tideheart, Sky Dome, Frost, Ember, Elysian, Origin) và neo vào 10 Region.
3. **World Engine:** Cỗ máy hành tinh tại Floor 098 vận hành bằng năng lượng 10 Sigil, được điều khiển qua Origin Sigil và First Spark. Nó duy trì 100 Floor như một con tàu bảo tồn sự sống.
4. **Chia tầng:** Thế giới được chia thành 100 Floor để mỗi nền văn minh phát triển độc lập và cùng đóng góp năng lượng/ký ức cho cỗ máy. Mỗi Floor có một Sigil Shard và một Floor Boss canh giữ.
5. **The Unmaking:** Càng vận hành lâu, cỗ máy càng sinh ra sự mài mòn và nghịch lý — The Unmaking. Nó bắt đầu xóa ký ức, bẻ cong quy luật và gặm mòn Sigil.
6. **Các lớp bảo vệ:**
   - **Celestia** dựng Sky Dome che chắn hư không (Floor 060).
   - **Frozen Dominion** phong ấn ngọn lửa nguyên thủy dưới băng (Floor 070).
   - **Infernal Realm** trở thành lò nhiên liệu và nhà tù của ngọn lửa (Floor 080).
   - **Elysian Sanctuary** trở thành nhà kính bảo tồn tia sáng và ký ức (Floor 090).
   - **Solaria** giữ Glass Sun phản chiếu ánh sáng 100 Floor (Floor 040).
   - **Abyssal Kingdom** giữ ký ức trận Đại Hồng Thủy đầu tiên (Floor 050).
   - **Sakura Dominion** giữ Sunblade bị bẻ đôi như chìa khóa phong ấn (Floor 030).
   - **Noctis** giữ Eclipse Covenant — vết thương phản bội và bí mật chính trị (Floor 020).
   - **Aethelgard** giữ Dawn Oath — lời thề khởi đầu (Floor 010).
7. **Hiện tại:** The Unmaking đã lan tới mọi Region; các Secret Vault lần lượt phát tín hiệu cảnh báo; người chơi là người thứ 100 bước vào vòng lặp và có cơ hội phá vỡ nó tại Infinity Nexus.

---

## 4. Vai Trò Floor Boss & Cơ Chế Mở Khóa Tầng

### 4.1. Vai Trò Floor Boss

- Canh giữ **Sigil Shard** và cổng chuyển tầng của Floor.
- Là "bài kiểm tra" xác nhận người chơi/party đủ sức bước vào Floor kế tiếp.
- Mỗi Floor Boss có tối thiểu **3 Phase** với cơ chế riêng (kế thừa chuẩn Ancient Ruin Guardian: 600 HP, Phase 2 ở 70%, Phase 3 ở 30%).
- Ở Floor mốc, Floor Boss là mục tiêu **Raid 20 người** và mở cổng chuyển Region.

### 4.2. Cơ Chế Mở Khóa Tầng Kế Tiếp

1. **Mở khóa từng Floor:** Đánh bại Floor Boss lần đầu → đánh dấu `floorBossDefeated` cho nhân vật → cổng chuyển lên Floor kế tiếp mở (kèm yêu cầu cấp độ tối thiểu của Floor kế tiếp).
2. **Mở khóa Region:** Đánh bại Floor Boss mốc cuối Region (010, 020, …, 090) trong Raid 20 người + hoàn thành main quest arc của Region → kích hoạt cổng chuyển Region (Great Ascent, Crimson Ascent, Dune Ascent, Tide Descent, Tide Ascension, Frost Descent, Frost Ascent, Ember Ascent, Light Ascent).
3. **Mở khóa Floor 100:** Hội tụ đủ 10 Sigil (hoàn thành 10 Region arc) + đánh bại Floor Boss mốc 090 → **Light Ascent** → 091 Origin → 100 Infinity Nexus.
4. **Cổng hồi tưởng (Floor 100):** Sau khi hoàn thành Floor 100, người chơi có thể quay lại bất kỳ Region nào qua cổng hồi tưởng tại Infinity Nexus (không phải dịch chuyển tức thời; dùng Safe Room Transfer).
5. **Không khóa vĩnh viễn:** Người chơi có thể quay lại các Floor cũ để khám phá secret, làng, dungeon và hoàn thành bộ sưu tập; Floor Boss đã bị đánh bại không cản trở việc quay lại.

---

## 5. Quan Hệ Giữa Các Nền Văn Minh

```mermaid
flowchart LR
  R1["Aethelgard\nDawn Oath"] ---|"Đồng minh truyền thống"| R3["Sakura Dominion\nDanh dự & 4 mùa"]
  R1 ---|"Hàn gắn sau bí mật"| R2["Noctis\nEclipse Covenant"]
  R1 ---|"Hỗ trợ ánh sáng"| R6["Celestia\nSky Dome"]
  R1 ---|"Hỗ trợ chữa lành"| R9["Elysian\nNhà kính ánh sáng"]
  R2 -.->|"Phản bội trong quá khứ"| R1
  R3 ---|"Chia sẻ kỷ luật & phong ấn"| R4["Solaria\nGlass Sun"]
  R4 ---|"Ký ức mặt trời & thủy triều"| R5["Abyssal\nTideheart"]
  R5 ---|"Cân bằng nước & trời"| R6
  R6 ---|"Phối hợp Sky Dome"| R7["Frozen Dominion\nFrost Sigil"]
  R7 ---|"Phong ấn / cửa ngõ"| R8["Infernal Realm\nEmber Sigil"]
  R8 ---|"Đối đầu lửa vs ánh sáng"| R9
  R9 ---|"Lưu giữ ánh sáng nguyên thủy"| R10["Origin of Infinity\nOrigin Sigil"]
  R10 ---|"Nguồn gốc & cỗ máy"| R1
```

- **Aethelgard ↔ Sakura Dominion:** đồng minh danh dự truyền thống; trao đổi văn hóa, vũ khí và kỹ thuật rèn.
- **Aethelgard ↔ Noctis:** căng thẳng lịch sử do Eclipse Covenant, nhưng sự thật tại Floor 020 cho thấy Noctis cũng là nạn nhân bị lừa; hành trình hàn gắn bắt đầu từ đó.
- **Solaria ↔ Abyssal Kingdom:** trao đổi ký ức về ánh sáng và thủy triều; cùng lưu giữ bằng chứng về The Unmaking.
- **Celestia ↔ Frozen Dominion:** phối hợp bảo trì Sky Dome và phong ấn hư không; Celestia cảnh giác ngọn lửa dưới băng.
- **Frozen Dominion ↔ Infernal Realm:** quan hệ gác cổng/nhà tù; Frozen phong ấn ngọn lửa, Infernal chịu đựng nhiệt và bị rút cạn năng lượng.
- **Elysian Sanctuary ↔ Infernal Realm:** đối đầu về triết lý ánh sáng và hủy diệt, nhưng cả hai đều là hai mặt của cùng một cỗ máy.
- **Origin of Infinity:** trung lập tuyệt đối, lưu giữ sự thật và chờ người chơi đưa ra quyết định cuối cùng.

---

## 6. Mười Bí Ẩn Xuyên Suốt — Nơi Gieo & Nơi Giải Đáp

| # | Bí ẩn | Gieo mầm | Phát triển | Giải đáp / Payoff |
| :---: | --- | --- | --- | --- |
| 1 | **Dawn Oath & Dawn Sigil suy yếu** | Floor 001–010 (Aeliana, Scholar, Dawn Core Vault) | Các Floor 011–060 gián tiếp nhắc tới lời thề và Sigil | Floor 098–100: World Engine & First Architects |
| 2 | **Eclipse Covenant** | Floor 010 (gợi ý) → Floor 020 (Covenant Origin Vault) | Floor 021–090 qua quan hệ Noctis | Floor 099–100: vai trò của sự phản bội trong lịch sử First Architects |
| 3 | **Sunblade bị bẻ đôi** | Floor 030 (Shogun Hana, Sunblade Forge) | Floor 031–079 nhắc tới phong ấn | Floor 095–100: Sunblade là chìa khóa phong ấn luật lệ |
| 4 | **Glass Sun vỡ & ký ức mặt trời** | Floor 040 (Sun Memory Vault) | Floor 041–079 (nhiệt, lửa, ánh sáng) | Floor 078–080, 098–100: nhiên liệu & năng lượng cỗ máy |
| 5 | **Tideheart & Đại Hồng Thủy đầu tiên** | Floor 050 (Tide Memory Vault) | Floor 051–092 (nước, ký ức) | Floor 093–100: ký ức thế giới và sự tàn lụi |
| 6 | **Sky Dome nứt vỡ** | Floor 060 (Sky Dome Core) | Floor 061–096 (hư không, băng, vườn) | Floor 097–100: hư không & The Unmaking |
| 7 | **Ngọn lửa dưới băng (Winterheart)** | Floor 070 (Winterheart Core) | Floor 071–079 (Infernal Realm) | Floor 080, 098: nhiên liệu World Engine |
| 8 | **Ember Sigil & nhiên liệu cỗ máy** | Floor 080 (Infernal Core Vault) | Floor 081–097 | Floor 098–100: bản chất The Unmaking |
| 9 | **Nhà kính Elysian** | Floor 090 (Elysian Core) | Floor 091–098 | Floor 099–100: First Spark & First Light |
| 10 | **The Unmaking & lựa chọn cuối** | Lời cảnh báo ở mọi Secret Vault Floor mốc 010–090 | Toàn bộ Floor 091–099 | Floor 100: Infinity Nexus & Architects' Archive |

---

## 7. Trục Cốt Truyện Floor 1 → Floor 100 (Năm Hồi)

| Hồi | Region | Cấp độ | Câu hỏi trung tâm | Kết quả cuối hồi |
| --- | --- | :---: | --- | --- |
| **Hồi I — Khởi Đầu & Bóng Tối** | R01 Aethelgard, R02 Noctis | Lv 1–100 | Vì sao Dawn Sigil suy yếu? Eclipse Covenant là gì? | Great Ascent mở; Noctis được giải phóng; sự thật phản bội đầu tiên lộ diện |
| **Hồi II — Kỷ Luật, Ánh Sáng & Chiều Sâu** | R03 Sakura, R04 Solaria, R05 Abyssal | Lv 101–250 | Các nền văn minh đã bảo tồn điều gì trước The Unmaking? | Sunblade rèn lại, Glass Sun hoàn thiện, Tideheart cân bằng; xác nhận thế giới từng bị Đại Lụt |
| **Hồi III — Mái Trời & Phong Ấn** | R06 Celestia, R07 Frozen | Lv 251–350 | Thế giới đang được bảo vệ khỏi cái gì? | Sky Dome được sửa, Frost Sigil ổn định; phát hiện ngọn lửa dưới băng |
| **Hồi IV — Lửa & Ánh Sáng** | R08 Infernal, R09 Elysian | Lv 351–450 | Đâu là cái giá của việc giữ thế giới vĩnh cửu? | Infernal Realm và Elysian Sanctuary lộ diện là hai nửa của cỗ máy; Light Ascent mở |
| **Hồi V — Khởi Nguyên & Vô Cực** | R10 Origin of Infinity | Lv 451–500 | Ai tạo ra 100 Floor? The Unmaking là gì? Ta chọn gì? | First Architects, World Engine, First Spark, The Unmaking được giải mã; người chơi quyết định tương lai tại Infinity Nexus |

---

## 8. Payoff Floor 100 — Infinity Nexus

1. **Hội tụ:** Mười Sigil từ 10 Region hội tụ tại cổng vô cực mười cánh; mỗi vành đai thành phố là một Region thu nhỏ.
2. **Đối đầu:** Raid 20 người đánh bại **Infinity Sovereign, the Unmade Architect** — First Architect cuối cùng đã hòa mình với The Unmaking để giữ cỗ máy chạy mãi mãi. Phase 2 và Phase 3 của trận đấu tái hiện sức mạnh của các Sigil (băng, lửa, ánh sáng, hư không…) và kết thúc bằng giai đoạn `Unmaking Collapse` thu hẹp vòng an toàn.
3. **Giải mã:** Secret **Architects' Archive** (`inst_f100_secret_architects_archive_01`) lưu giữ:
   - Toàn bộ lịch sử 100 Floor và bản đồ 10 Region.
   - Danh sách First Architects và bản thiết kế World Engine.
   - Chân tướng The Unmaking: sản phẩm phụ của việc cố giữ vĩnh cửu, không phải ác thần.
   - Kết thúc của 10 bí ẩn xuyên suốt.
4. **Lựa chọn cuối cùng (narrative foundation, chưa triển khai gameplay):**
   - **Mở lại chu kỳ:** để 100 Floor tiến hóa, chấp nhận thế giới có thể thay đổi và tàn lụi tự nhiên; The Unmaking ngừng tích tụ.
   - **Giữ vĩnh cửu:** tiếp tục vận hành World Engine, chấp nhận The Unmaking tiếp tục tồn tại nhưng được kiểm soát bởi người chơi và các Sigil.
   - Cả hai lựa chọn đều khép lại hành trình 100 Floor và mở cổng hồi tưởng để người chơi tiếp tục khám phá thế giới.
5. **Không thay thế hệ thống Quest hiện tại:** toàn bộ narrative trên là nền tảng thiết kế; việc triển khai quest/ending runtime thuộc task riêng sau nghiệm thu.

---

## 9. Ràng Buộc Canon & Tương Thích

- Không thay đổi hệ thống Quest hiện tại của Floor 1 (4 quest: Welcome to Aethelgard, First Hunt, Wolf Hunter, A New Beginning).
- Không mâu thuẫn với Task 017: mọi chuyển Region/Floor dùng `TransitionPortal` + Safe Room Transfer; Floor 1 giữ nguyên zone key, spawn, portal, capacity.
- Không tự đánh dấu Game Director Accepted; trạng thái tài liệu là **Chờ nghiệm thu**.
- Không triển khai Task 019-E trong Task 019-D-PRE.
