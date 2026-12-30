# INFINITE REALM ONLINE — WORLD BIBLE

- **Tài liệu:** Kinh thánh thế giới (World Bible) của **INFINITE REALM ONLINE** — nền tảng thiết kế 100 Floor.
- **Thuộc task:** Task 019-D-PRE — 100-Floor World Design Foundation.
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**; **chưa phải cấu hình runtime**.
- **Phạm vi:** Tài liệu thuần thiết kế. Không thay đổi source code, `WorldConfig`, `MapConfig`, `ZoneConfig`, `WorldManager`, `MapManager`, `ZoneManager`, NPC/Enemy/Boss, `GameEngine`, `WorldStateRenderer`, map 3D hay asset hiện có.
- **Tham chiếu:** [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) · [REGION_PROGRESSION.md](REGION_PROGRESSION.md) · [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md) · [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) · [WORLD_ART_DIRECTION.md](WORLD_ART_DIRECTION.md) · [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md)

---

## 1. Tổng Quan Vũ Trụ

**INFINITE REALM ONLINE** diễn ra trong một thế giới gồm **100 Floor (tầng thế giới)** được chia thành **10 đại khu vực (Region)** × **10 tầng**. Mỗi Floor là một thế giới rộng lớn với bầu trời, khí hậu, nền văn minh, thành phố trung tâm quy mô massive, vùng hoang dã, dungeon, Floor Boss và bí mật riêng — **không phải 100 phiên bản đổi màu của cùng một bản đồ**.

Hành trình người chơi bắt đầu tại **Floor 1 — Aethelgard** (Lv 1–5) và leo qua 10 Region để tới **Floor 100 — Infinity Nexus** (Lv 496–500). Mỗi Floor chiếm 5 cấp độ; trần cấp độ hiện tại là **Lv 500**.

Về mặt kỹ thuật, mỗi Floor được chia thành nhiều **instance độc lập** (thành phố, ngoại thành, rừng, làng, dungeon, raid, đấu trường Boss, khu bí mật) thay vì một bản đồ liền mạch duy nhất cho 100 tầng. Mô hình này kế thừa trực tiếp hệ thống **World Registry + MapInstanceManager + MapTransitionManager** đã xây dựng từ Task 017 (xem [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md)).

### 1.1. Nguyên tắc bất biến của thế giới

1. **10 Region × 10 Floor = 100 Floor**; mỗi Region có một bản sắc riêng và một arc truyện riêng.
2. **Mỗi Floor UNIQUE** — bản sắc riêng về thành phố, kiến trúc, địa hình, khí hậu, ánh sáng, palette, văn hóa, nền văn minh, landmark, hoang dã, dungeon, Boss, cốt truyện và lối chơi.
3. **Mỗi thành phố MASSIVE** — đủ quy mô để phát triển thành trung tâm MMORPG thực sự theo chuẩn tại [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md).
4. **Thế giới kết nối bằng INSTANCE** — mỗi Floor/Map/Zone là instance riêng; không tải toàn bộ 100 Floor cùng lúc.
5. **Floor 1 là vertical slice chuẩn** — mọi chuẩn về thành phố, instance, Boss 3 phase, khám phá, bí mật đều lấy Floor 1 làm tham chiếu (xem [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md)).
6. **Tài liệu chỉ là thiết kế nền tảng** — mọi thay đổi runtime sau này phải qua task riêng và nghiệm thu của Game Director.

---

## 2. Nguồn Gốc Thế Giới — Cosmology

### 2.1. Thời Kỳ Khởi Nguyên — First Architects

Từ thuở đầu, khi vũ trụ chỉ là một khoảng hư không không ánh sáng, các **First Architects (Kiến Trúc Sư Đầu Tiên)** đã thắp lên **First Spark — Tia Sáng Đầu Tiên** tại nơi về sau gọi là **First Light (Floor 099)**. Từ tia sáng đó, họ tạo ra vật chất, thời gian, ký ức và sự sống.

Để một thế giới không bị tàn lụi theo thời gian, các First Architects xây dựng **World Engine (Cỗ Máy Thế Giới)** tại **Floor 098** — cỗ máy hành tinh vận hành bằng năng lượng của **10 Sigil** (mười Ấn nguyên thủy). Mỗi Sigil cai quản một quy luật của thế giới và được neo vào một Region:

- **Dawn Sigil** (Ấn Bình Minh) — sự sống, lời thề, khởi đầu.
- **Eclipse Sigil** (Ấn Nhật Thực) — bóng tối, trí tuệ, bí mật và sự phản bội.
- **Sunblade Sigil** (Ấn Thái Dương Kiếm) — mùa vụ, kỷ luật, danh dự và chiến đấu.
- **Glass Sun Sigil** (Ấn Mặt Trời Thủy Tinh) — ánh sáng, nhiệt, ký ức mặt trời.
- **Tideheart Sigil** (Ấn Thủy Triều) — nước, chiều sâu, sống và chết.
- **Sky Dome Sigil** (Ấn Vòm Trời) — không gian, gió, ánh sao và mái che bảo vệ thế giới.
- **Frost Sigil** (Ấn Băng) — bảo tồn, tĩnh lặng, giới hạn và phong ấn.
- **Ember Sigil** (Ấn Lửa) — năng lượng, tôi luyện, hủy diệt và tái sinh.
- **Elysian Sigil** (Ấn Quang) — sự sống thuần khiết, chữa lành, hy vọng.
- **Origin Sigil** (Ấn Nguyên Thủy) — khởi tạo, luật lệ, logic và nguồn gốc của mọi thứ.

### 2.2. Cấu Trúc 100 Tầng

Các First Architects không tạo ra một lục địa duy nhất mà chia thế giới thành **100 Floor** — mỗi Floor là một lớp thế giới riêng, có chu kỳ ngày/đêm, thời tiết và nền văn minh phát triển độc lập theo thời gian. Mười Floor đầu tiên trở thành **Region 1**, tiếp theo là **Region 2**, cho tới **Region 10**. Mỗi Floor được neo bằng một **mảnh Sigil (Sigil Shard)** và bảo vệ bởi một **Floor Boss**.

Lý do các Floor tồn tại không được kể trọn vẹn cho cư dân: đó là con tàu bảo tồn sự sống trước sự tàn lụi tất yếu của vũ trụ. Các First Architects tin rằng chỉ cần World Engine còn quay, thế giới còn tồn tại. Nhưng họ không lường hết được cái giá của nó.

### 2.3. The Unmaking — Sự Hủy Tạo

**The Unmaking** (Sự Hủy Tạo) là sản phẩm phụ của World Engine: sự mài mòn, nghịch lý và entropy tích tụ qua hàng nghìn năm vận hành. Nó không phải một ác thần mà là **cái giá của việc cố giữ vĩnh cửu** — nó xóa dần ký ức, bẻ cong quy luật và gặm mòn từng Sigil.

Dấu vết The Unmaking xuất hiện rải rác từ rất sớm: những bia đá cảnh báo trong các **Secret Vault** của các Floor mốc (010, 020, …, 090), sự suy yếu của Dawn Sigil, vết nứt trên Sky Dome, bóng tối ký sinh trong Elysian Sanctuary và hư không rò rỉ tại Null Cathedral (Floor 094). Chỉ tới **Floor 098 — World Engine**, **Floor 099 — First Light** và **Floor 100 — Infinity Nexus**, người chơi mới hiểu đầy đủ chuỗi nhân quả này.

### 2.4. Lời Thề, Phản Bội và Bảo Tồn

Lịch sử 100 tầng là chuỗi phản ứng giữa mười nền văn minh trước cùng một câu hỏi: *giữ thế giới vĩnh cửu hay để nó tiến hóa?*

- **Aethelgard** chọn lời thề (Dawn Oath) và sự hy sinh.
- **Noctis** chọn bí mật và quyền lực, dẫn tới **Eclipse Covenant** — hiệp ước phản bội giữa các First Architects.
- **Sakura Dominion** chọn danh dự, bổn phận và chu kỳ bốn mùa; Sunblade bị bẻ làm hai để phong ấn mối bất hòa.
- **Solaria** chọn bảo tồn ánh sáng và ký ức mặt trời trong Glass Sun.
- **Abyssal Kingdom** chọn sự sống thích nghi và giữ ký ức trận Đại Hồng Thủy đầu tiên trong Tideheart.
- **Celestia** chọn bảo vệ bầu trời, dựng Sky Dome và Empyrean Crown để che chắn thế giới.
- **Frozen Dominion** chọn phong ấn ngọn lửa nguyên thủy dưới băng để ngăn thảm họa nhiệt hủy diệt.
- **Infernal Realm** chịu đựng ngọn lửa đó, trở thành lò nhiên liệu và nhà tù của chính mình.
- **Elysian Sanctuary** trở thành "nhà kính" bảo tồn tia sáng nguyên thủy và ký ức tốt đẹp của thế giới.
- **Origin of Infinity** là nơi các First Architects để lại cỗ máy, luật lệ và lời giải cuối cùng.

---

## 3. Bản Đồ 10 Đại Khu Vực

| # | Region ID | Tên | Floors | Cấp độ | Sigil / Neo | Milestone (Floor mốc) | Chủ đề cốt lõi |
| --- | --- | --- | :---: | :---: | --- | --- | --- |
| 1 | `region_01_aethelgard` | Kingdom of Aethelgard | 001–010 | Lv 1–50 | Dawn Sigil | 010 — Crown of Dawn | Khởi đầu, lời thề, lòng dũng cảm |
| 2 | `region_02_noctis` | Noctis Empire | 011–020 | Lv 51–100 | Eclipse Sigil | 020 — Eclipse Throne | Bóng tối, trí tuệ, phản bội |
| 3 | `region_03_sakura` | Sakura Dominion | 021–030 | Lv 101–150 | Sunblade Sigil | 030 — Thousand Petals | Danh dự, bốn mùa, kỷ luật |
| 4 | `region_04_solaria` | Solaria Desert | 031–040 | Lv 151–200 | Glass Sun Sigil | 040 — Zenith Palace | Ánh sáng, sa mạc, ký ức mặt trời |
| 5 | `region_05_abyssal` | Abyssal Kingdom | 041–050 | Lv 201–250 | Tideheart Sigil | 050 — Abyssal Throne | Đại dương, chiều sâu, thủy triều |
| 6 | `region_06_celestia` | Celestia | 051–060 | Lv 251–300 | Sky Dome Sigil | 060 — Empyrean Crown | Bầu trời, gió, ánh sao |
| 7 | `region_07_frozen` | Frozen Dominion | 061–070 | Lv 301–350 | Frost Sigil | 070 — Frozen Throne | Băng giá, phong ấn, bảo tồn |
| 8 | `region_08_infernal` | Infernal Realm | 071–080 | Lv 351–400 | Ember Sigil | 080 — Infernal Throne | Lửa, tôi luyện, hủy diệt & tái sinh |
| 9 | `region_09_elysian` | Elysian Sanctuary | 081–090 | Lv 401–450 | Elysian Sigil | 090 — Elysian Crown | Ánh sáng thuần khiết, chữa lành, hy vọng |
| 10 | `region_10_origin` | Origin of Infinity | 091–100 | Lv 451–500 | Origin Sigil | 100 — Infinity Nexus | Nguồn gốc, thời gian, ký ức, hư không, cỗ máy, câu trả lời |

Danh sách đầy đủ 100 Floor (tên, thành phố, landmark, Boss, dungeon, bí mật, palette…) nằm tại [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md). Mạch truyện từng Region nằm tại [REGION_PROGRESSION.md](REGION_PROGRESSION.md).

### 3.1. Chuyển Tiếp Giữa Các Region

Sau khi đánh bại Floor Boss của Floor mốc cuối Region, cổng chuyển tầng liên Region mở ra:

| Từ | Cổng chuyển | Tới |
| --- | --- | --- |
| 010 Crown of Dawn | Great Ascent | 011 Noctis |
| 020 Eclipse Throne | Crimson Ascent | 021 Hanamori |
| 030 Thousand Petals | Dune Ascent | 031 Solaria |
| 040 Zenith Palace | Tide Descent | 041 Nereid |
| 050 Abyssal Throne | Tide Ascension | 051 Auralis |
| 060 Empyrean Crown | Frost Descent | 061 Glaciera |
| 070 Frozen Throne | Frost Ascent | 071 Inferna |
| 080 Infernal Throne | Ember Ascent | 081 Elysia |
| 090 Elysian Crown | Light Ascent | 091 Origin |
| 100 Infinity Nexus | Không có tầng kế tiếp (cổng hồi tưởng về mọi Region) | — |

---

## 4. Vai Trò Của Floor Boss

Mỗi Floor có một **Floor Boss** canh giữ Sigil Shard và cổng chuyển tầng. Floor Boss không chỉ là thử thách chiến đấu mà còn là **người gác giới hạn của tầng**:

1. **Khóa tiến trình:** Cổng lên tầng kế tiếp (hoặc cổng chuyển Region) chỉ mở sau khi Floor Boss bị đánh bại lần đầu; tiến trình mở khóa được lưu theo nhân vật (tương thích mô hình quest/persistence hiện có).
2. **Người canh giữ Sigil Shard:** Khi bị đánh bại, mảnh Sigil của tầng được ổn định và hội tụ dần về Sigil của Region; các Floor mốc (010, 020, …, 100) yêu cầu **Raid 20 người** để mở khóa khu vực kế tiếp.
3. **Thiết kế 3 Phase:** Mọi Floor Boss phải có tối thiểu 3 Phase với cơ chế khác biệt, telegraph rõ ràng, không phụ thuộc vào animation duy nhất và có giai đoạn kết thúc rõ ràng (kế thừa chuẩn của Boss hiện tại **Ancient Ruin Guardian** — 600 HP, Phase 2 `Ruin Shockwave` ở ≤70%, Phase 3 `Ancient Energy Eruption` ở ≤30%).
4. **Cơ chế mở khóa liên Region:** Đánh bại Floor Boss mốc cuối Region + hoàn thành điều kiện Sigil của Region (mở secret vault/hoàn tất main quest arc) sẽ kích hoạt cổng chuyển Region tương ứng (ví dụ Frost Ascent 070 → 071).
5. **Floor 100:** Infinity Sovereign không khóa tầng nào; trận đấu cuối là để phá vòng lặp The Unmaking và mở **Architects' Archive**, khép lại toàn bộ 100 Floor.

---

## 5. Các Nền Văn Minh & Quan Hệ

| Nền văn minh | Region | Đặc điểm | Quan hệ chính |
| --- | --- | --- | --- |
| Người Aethelgard & Hiệp sĩ Dawn Oath | R01 | Vương quốc hiệp sĩ, trung thành, bảo vệ sự sống | Hỗ trợ Celestia và Elysian; nghi ngờ Noctis |
| Đế chế Noctis | R02 | Bí mật, tình báo, thống trị bằng tri thức | Phản bội First Architects (Eclipse Covenant); chi phối các tuyến buôn lậu |
| Sakura Dominion | R03 | Danh dự, kỷ luật, chu kỳ bốn mùa | Đồng minh truyền thống Aethelgard; trung lập với Solaria |
| Solaria Desert | R04 | Thương nhân, thiên văn, thợ thủy tinh | Trung lập giao thương với mọi Region; giữ ký ức Glass Sun |
| Abyssal Kingdom | R05 | Thích nghi, giữ ký ức Đại Hồng Thủy | Tách biệt; hợp tác Celestia về thủy triều và Sky Dome |
| Celestia | R06 | Bảo vệ bầu trời, kiến trúc sư Sky Dome | Hỗ trợ Aethelgard; cảnh giác Infernal |
| Frozen Dominion | R07 | Bảo tồn, phong ấn, kỷ luật quân sự | Canh giữ cửa ngõ Infernal; phối hợp Celestia về Sky Dome |
| Infernal Realm | R08 | Tôi luyện, sức mạnh, hủy diệt & tái sinh | Đối đầu Elysian; cung cấp nhiên liệu vô thức cho World Engine |
| Elysian Sanctuary | R09 | Chữa lành, hy vọng, bảo tồn ánh sáng | Hỗ trợ Aethelgard và Celestia; đối đầu Infernal |
| Origin of Infinity | R10 | Tri thức cổ, luật lệ, di sản First Architects | Trung lập tuyệt đối; giữ sự thật cuối cùng |

**Các tổ chức trung lập:** Adventurers' Guild (hiệp hội mạo hiểm giả xuyên tầng), Merchants' Concord (tuyến thương mại giữa các thành phố), Order of Scholars (nghiên cứu Sigil và di tích First Architects), Frost Wardens / Pit Wardens / Seraph Synod (lực lượng bảo vệ địa phương từng Region).

**Xung đột xuyên suốt:** Nhu cầu bảo tồn (Frozen, Elysian, Celestia) đối lập với nhu cầu thay đổi (Infernal, Noctis, Origin). Lời giải cuối cùng không phải phe nào thắng mà là người chơi đưa ra lựa chọn tại Floor 100.

---

## 6. Mười Bí Ẩn Xuyên Suốt (Mysteries)

1. **Dawn Oath & sự suy yếu của Dawn Sigil** — vì sao lời thề nguyên thủy mất dần sức mạnh? (Giải đáp dần tại 010, 060, 098–100).
2. **Eclipse Covenant** — hiệp ước phản bội nào đã chia rẽ các First Architects? (020, 099–100).
3. **Sunblade bị bẻ làm hai** — ai đã bẻ và vì sao? (030, 095–100).
4. **Glass Sun vỡ thành nhiều mảnh** — ánh sáng mặt trời được giấu ở đâu? (040, 078–080).
5. **Tideheart & ký ức Đại Hồng Thủy đầu tiên** — thế giới từng bị nhấn chìm ra sao? (050, 093–100).
6. **Sky Dome nứt vỡ** — mái che thế giới chống lại cái gì? (060, 090, 097–100).
7. **Winterheart — ngọn lửa dưới băng** — vì sao Frozen Dominion phong ấn Infernal Realm? (070, 080, 098).
8. **Ember Sigil & nhiên liệu World Engine** — Infernal Realm thực chất đang nuôi cái gì? (080, 098–100).
9. **"Nhà kính" Elysian** — Elysian Sanctuary bảo tồn điều gì và che giấu điều gì? (090, 099–100).
10. **The Unmaking & lựa chọn cuối cùng** — sự hủy tạo là kẻ thù hay là một phần của sự sống? (tất cả các Floor mốc, đặc biệt 094–100).

---

## 7. Dòng Thời Gian Tóm Tắt

| Kỷ nguyên | Sự kiện chính |
| --- | --- |
| **Kỷ Khởi Nguyên** | First Architects thắp First Spark (099), tạo vật chất, thời gian, ký ức; xây World Engine (098) và 10 Sigil. |
| **Kỷ Phân Tầng** | Thế giới được chia thành 100 Floor và 10 Region; mỗi Floor có Floor Boss và Sigil Shard; các nền văn minh phát triển độc lập. |
| **Kỷ Thề Nguyện** | Dawn Oath được lập tại Aethelgard; Eclipse Covenant phản bội tại Noctis; Sunblade bị bẻ đôi; Sky Dome được dựng lên. |
| **Kỷ Đại Hồng Thủy** | Thế giới bị nhấn chìm một lần; Tideheart giữ ký ức; Abyssal Kingdom hình thành dưới đáy biển. |
| **Kỷ Phong Ấn** | Frozen Dominion phong ấn ngọn lửa nguyên thủy; Infernal Realm bị đẩy xuống thành nhà tù năng lượng; Elysian Sanctuary được lập làm nhà kính ánh sáng. |
| **Kỷ Nứt Vỡ** | The Unmaking tích tụ đủ lớn: Sky Dome nứt, Dawn Sigil mờ, các Secret Vault phát tín hiệu cảnh báo. |
| **Hiện Tại (Gameplay)** | Người chơi bắt đầu tại Floor 1 — Aethelgard (Lv 1–5), gặp Aeliana, Blacksmith, Scholar; 3 Forest Wolves; 4 quest hiện có; đối đầu **Ancient Ruin Guardian** trong Aethelgard Ancient Ruins. |
| **Tương Lai (thiết kế)** | Hành trình 100 Floor qua 10 Region, phá vỡ vòng lặp The Unmaking tại Infinity Nexus. |

---

## 8. Canon Rules Cho Mọi Nội Dung Tương Lai

1. **Không trùng lặp vô nghĩa:** mỗi Floor mới/sửa đổi phải giữ đủ 28 trường bản sắc theo [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) và khác biệt rõ với mọi Floor khác (đặc biệt các cặp dễ trùng: 006 Frostgate vs 061–070 Frozen; 008 Emberfall / 039 Obsidian Sun vs 071–080 Infernal; 051–060 Celestia vs 081–090 Elysian; 001 Aethelgard vs 081 Elysia / 090 Elysian Crown).
2. **Không phá vỡ canon Sigil:** 10 Sigil và 10 Region là khung cố định; mọi bí mật mới phải nối vào một trong mười bí ẩn hoặc The Unmaking.
3. **Không mâu thuẫn Task 017:** mọi thiết kế instance phải dùng mô hình World → Floor → Map → Zone → SpawnPoint/TransitionPortal, `MapInstanceManager`, `MapTransitionManager`, `RealtimeNodeCoordinator`; giữ nguyên zone key/alias/portal/instance key hiện có của Floor 1.
4. **Không mâu thuẫn gameplay hiện tại:** Floor 1 giữ nguyên NPC (Aeliana, Blacksmith, Scholar), 3 Forest Wolves, 4 quest, Boss Ancient Ruin Guardian (600 HP, 3 phase) và single reward claim.
5. **Không bịa số liệu hiệu năng:** mọi ngân sách hiệu năng là mục tiêu thiết kế cho Windows 11 / RTX 3050 6GB / 16GB RAM, không phải FPS đo được.
6. **Không tải cả 100 Floor cùng lúc:** mỗi thời điểm client chỉ giữ instance hiện tại và tài nguyên cần thiết; xem [WORLD_ART_DIRECTION.md](WORLD_ART_DIRECTION.md).
7. **Tài liệu trước, code sau:** mọi thay đổi runtime phải có task riêng (ví dụ Task 019-E) và được Game Director nghiệm thu trước.

---

## 9. Thuật Ngữ (Glossary)

| Thuật ngữ | Định nghĩa |
| --- | --- |
| **Floor** | Một tầng thế giới (001–100), gồm nhiều instance; định danh `floor_01` … `floor_100`. |
| **Region** | Đại khu vực gồm 10 Floor liền kề; định danh `region_01_aethelgard` … `region_10_origin`. |
| **Sigil** | Ấn nguyên thủy của một Region, neo quy luật vào World Engine. |
| **Sigil Shard** | Mảnh Sigil gắn với từng Floor, được Floor Boss canh giữ. |
| **Floor Boss** | Người canh giữ tầng, khóa cổng chuyển tầng; thiết kế tối thiểu 3 Phase. |
| **Milestone Floor** | Floor mốc cuối Region (010, 020, …, 100), có Raid 20 người và cổng chuyển Region. |
| **First Architects** | Nền văn minh khởi tạo thế giới, First Spark và World Engine. |
| **The Unmaking** | Sự hủy tạo — entropy/sản phẩm phụ của World Engine. |
| **Instance** | Một bản đồ/không gian chạy độc lập (CITY, VILLAGE, WILDERNESS, FOREST, DUNGEON, RAID, BOSS_ARENA, SECRET_AREA). |
| **Safe Room Transfer** | Quy trình chuyển map 8 bước của Task 017, đảm bảo không mất dữ liệu và không nhân bản nhân vật. |
| **Secret Vault** | Khu bí mật của Floor, lưu bản đồ/ký ức/cảnh báo The Unmaking. |

---

## 10. Sơ Đồ Tài Liệu

- [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) — 100 Floor, 28 trường/Floor, nguồn dữ liệu thiết kế gốc.
- [REGION_PROGRESSION.md](REGION_PROGRESSION.md) — 10 Region arc, 10 cột mốc, quan hệ văn minh, cơ chế mở khóa, mạch truyện tới Floor 100.
- [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md) — chuẩn thành phố MASSIVE và 12 hệ thống thiết kế đô thị.
- [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) — mô hình dữ liệu instance và tích hợp Task 017.
- [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md) — vertical slice Floor 1.
- [WORLD_ART_DIRECTION.md](WORLD_ART_DIRECTION.md) — art direction Anime Fantasy + Dark Fantasy + SAO-inspired và giới hạn hiệu năng.
- [../TASK_019D_PRE_REPORT.md](../TASK_019D_PRE_REPORT.md) — báo cáo tổng kết Task 019-D-PRE.
