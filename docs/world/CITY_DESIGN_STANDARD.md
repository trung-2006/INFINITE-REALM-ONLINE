# INFINITE REALM ONLINE — MASSIVE CITY DESIGN STANDARD

- **Tài liệu:** Tiêu chuẩn thiết kế thành phố quy mô MASSIVE cho 100 Floor.
- **Thuộc task:** Task 019-D-PRE — 100-Floor World Design Foundation.
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**; không thay đổi map, asset hay runtime hiện tại.
- **Tham chiếu:** [WORLD_BIBLE.md](WORLD_BIBLE.md) · [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) · [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) · [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md) · [WORLD_ART_DIRECTION.md](WORLD_ART_DIRECTION.md)

---

## 1. Mục Tiêu & Định Nghĩa "MASSIVE"

**CITY SCALE: MASSIVE** là quyết định thiết kế bị khóa (locked decision) của Task 019-D-PRE. Thành phố trung tâm của mỗi Floor không phải vài tòa nhà đặt quanh điểm spawn, mà là một **đô thị MMORPG thực sự** đủ quy mô để:

- Trở thành trung tâm sinh hoạt của người chơi trong nhiều giờ: giao nhiệm vụ, giao thương, chế tạo, rèn luyện, xã hội, khám phá, sưu tầm.
- Có bản sắc riêng biệt tới mức chỉ cần nhìn silhouette, palette hoặc landmark là nhận ra Floor nào.
- Hỗ trợ mở rộng nội dung lâu dài (event, NPC mới, cửa hàng mới, khu vực mới) mà không phá vỡ bố cục.
- Chạy ổn định trong giới hạn kỹ thuật Babylon.js 9 / WebGL / RTX 3050 6GB / RAM 16GB bằng phân vùng tải (streaming theo zone/chunk), LOD và culling.

### 1.1. Nguyên tắc nền tảng

1. **Không quy định mọi thành phố có cùng bố cục.** Mỗi Region/Floor dùng một **hình thái đô thị (city morphology)** phù hợp địa hình và bản sắc.
2. **Luôn có đủ 8 nhóm quận chức năng cốt lõi** (trong đó có thể gộp/tách theo bản sắc): Central Plaza, Royal/Government, Residential, Commercial, Industrial (hoặc tương đương), Administrative, Temple/Culture, Gate District.
3. **Landmark khổng lồ là trung tâm thị giác và điều hướng** — mọi thành phố có ít nhất một Main Landmark nổi bật, cao hoặc rộng 80–260 m, nhìn thấy từ nhiều quận.
4. **Bảo tồn an toàn (Safe Hub):** thành phố là khu vực an toàn (không PvP, không quái tấn công); dịch vụ cốt lõi (hồi máu, NPC quest, kho, cửa hàng, crafting) đặt trong bán kính đi bộ hợp lý quanh Central Plaza.
5. **Định danh tương thích Task 017:** mỗi thành phố là một instance `CITY` (shard `_01`, overflow `_02` khi đầy) với `spawnPoint`, `entryPoints`, `exitPoints`, `capacity`, `environmentProfile`, `lightingProfile`, `musicProfile` theo [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md).

### 1.2. Thang đo thiết kế tham chiếu

| Hạng mục | Chuẩn thiết kế | Ghi chú |
| --- | --- | --- |
| Diện tích vùng thành phố | 600 m × 600 m đến 1.200 m × 1.200 m | Tính cả vành đai tường/cổng và vùng đệm; không tính wilderness |
| Số quận chính | 8 quận (6–10 tùy morphology) | Luôn có Central Plaza, Residential, Commercial, Gate |
| Main Landmark | Cao/rộng 80–260 m | Cao nhất vùng; là điểm neo thị giác và navigation beacon |
| Secondary Landmarks | 3–6 công trình phụ | Cổng, đền, tháp chuông, cầu, quảng trường, xưởng lớn |
| Chiều rộng đại lộ chính | 14–24 m | Nối Central Plaza ↔ Main Gate ↔ cảng/cầu/cổng chuyển tầng |
| Phố thương mại | 6–10 m | Hai bên có mái hiên, biển hiệu, quầy hàng |
| Ngõ dân cư | 3–5 m | Kết nối cụm nhà ở, tạo cảm giác mật độ đô thị |
| Central Plaza | Đường kính 80–160 m | Quảng trường trung tâm + landmark hoặc tượng + đài phun/điểm spawn |
| Số NPC dịch vụ cốt lõi | 12–30 NPC/thành phố | Quest, thương nhân, rèn, kho, guild, dịch vụ chuyển map |
| Số NPC trang trí | 20–60 (dạng đơn giản/LOD) | Không chạy logic nặng; chỉ idle/wander gần |
| Số cổng thành | 2–6 | Tối thiểu 1 Main Gate + các cổng tới wilderness/village/dungeon |
| Số điểm tải chunk | 6–16 vùng tải | Chia theo quận + đường nối; không load cả thành phố 1 lần nếu vượt ngân sách |

> Các con số trên là **ngân sách thiết kế**, không phải FPS đo được. Không đặt mục tiêu FPS giả định.

---

## 2. Mười Hai Hệ Thống Thiết Kế Thành Phố

### 2.1. City District System — Hệ thống Quận

Mỗi thành phố chia thành các quận có chức năng rõ ràng, ranh giới bằng đường phố, tường, kênh, cầu hoặc địa hình tự nhiên:

| Nhóm quận | Chức năng | Thành phần bắt buộc | Ví dụ Floor 001 | Ví dụ Floor khác |
| --- | --- | --- | --- | --- |
| **Central Plaza** | Trung tâm giao tiếp, spawn, event, biển chỉ dẫn | Quảng trường, điểm spawn an toàn, bảng nhiệm vụ, đài quan sát hướng | Quảng trường Mặt Trời | Aurora Plaza (061), Ember Ring (071), Halo Plaza (081), Infinity Ring (100) |
| **Royal / Government** | Quyền lực, main quest, cung điện | Cung điện/lâu đài, phòng họp, NPC lãnh đạo | Grand Castle | Palace of Frost (061), Palace of Cinders (071), Nexus Citadel (100) |
| **Residential** | Nhà ở, sinh hoạt, lore đời thường | Cụm nhà ở, giếng/quảng trường nhỏ, ngõ hẹp, NPC dân | Khu dân cư mái đỏ | Snowglass Ward (061), Soot Row (072), Lotus Ward (081) |
| **Commercial** | Chợ, cửa hàng, đổi chác, quầy thương nhân | Chợ trung tâm, dãy phố buôn, biển hiệu, kho nhỏ | Chợ Thương Nhân | Frostlight Bazaar (061), Brimstone Bazaar (071), Petal Market (087) |
| **Industrial / Crafting** | Rèn, chế tạo, khai thác, xưởng | Lò rèn, xưởng chế tạo, kho vật liệu, NPC thợ | Khu Thợ Rèn / Crafting | Cryo Forge Quarter (061), Great Foundries (074), Planetary Gears (098) |
| **Administrative** | Hành chính, hội đồng, thư viện, luật lệ | Tòa hội đồng, văn khố, bảng tin, NPC quan chức | Tòa Thị Chính | Winter Council Hall (061), Forge Syndicate Hall (074), Engine Directorate (098) |
| **Temple / Culture** | Tôn giáo, di sản, thánh đường, quảng trường văn hóa | Đền/thánh đường, tượng đài, khu nghi lễ | Cathedral | Frozen Basilica (061), Great Ember Cathedral (075), Grand Sanctum of Light (090) |
| **Gate District** | Kết nối ra ngoài, kiểm soát ra vào | Cổng thành, trạm gác, bến xe/thuyền/cầu, biển chỉ đường | Main Gate | Glaciera South Gate (061), Hellgate (077), Final Gate (100) |

**Quy tắc bổ sung:**

- Mỗi Floor có thể thêm **Guild District**, **Harbor/Dock**, **Academy**, **Sky Dock**, **Canal District**… tùy bản sắc (ví dụ Floor 001 có Guild District; Floor 051 có Sky Docks; Floor 077 có Prison Council).
- Quận **Crafting/Industrial** và **Residential** phải tách biệt tiếng ồn/nhiệt/khói bằng khoảng đệm (kênh, tường, quảng trường nhỏ) nhưng vẫn nối bằng đường chính.
- Mỗi quận có **1 điểm nhận diện** (màu mái, vật liệu, biển hiệu, cây/đèn đặc trưng) để người chơi định hướng bằng mắt.

### 2.2. Landmark System — Hệ thống Công Trình Biểu Tượng

- **Main Landmark:** một công trình hoặc cấu trúc độc bản (tháp, vương miện, cây, tàu, đài, cổng, hồ, thác, monolith…) là linh hồn của thành phố. Phải có **hình dáng khác biệt** so với mọi landmark khác trong 100 Floor (kiểm tra trùng ở bảng validation).
- **Secondary Landmarks:** 3–6 công trình phụ giúp định hướng trong từng quận (tháp chuông, cầu đá, cối xay, lò nung, đài phun…).
- **Chức năng gameplay của landmark:** thường là nơi đặt Boss dungeon gate, Secret Vault, main quest hub hoặc cơ chế khám phá (xoay gương, thắp lửa, kích hoạt Sigil…).
- **Tầm nhìn:** Main Landmark phải nhìn thấy từ Central Plaza và từ ít nhất một cổng thành; được dùng làm beacon điều hướng thị giác.
- **Ngân sách render:** landmark là asset riêng có LOD0/LOD1/LOD2 + impostor/billboard ở khoảng xa; không gộp vào một mesh khổng lồ không thể cull.

### 2.3. Street and Road System — Hệ thống Đường Phố

Phân cấp mạng lưới giao thông:

1. **Đại lộ chính (Grand Avenue):** nối Main Gate → Central Plaza → Landmark; rộng 14–24 m, có vỉa hè, đèn, biển chỉ dẫn, điểm dừng/teleport nhẹ nếu cần.
2. **Đường quận (District Road):** nối Central Plaza với từng quận; rộng 8–14 m; có thể là cầu, kênh, cáp treo, đường hầm, bậc thang.
3. **Phố thương mại / ngõ dân cư:** rộng 3–10 m; tạo không khí đô thị, dẫn tới cửa hàng, nhà ở, sân sau.
4. **Đường đặc thù theo morphology:** kênh băng (061), kênh dung nham + cầu xích (071–073), thuyền ký ức (093), cầu vô cực (100), cáp treo núi (063, 067), đường hang băng (069), thang máy (051–060, 063).

**Quy tắc:**

- Mọi tuyến đường phải có **điểm nối rõ ràng** với ít nhất một cổng thành hoặc portal chuyển map; không có ngõ cụt không mục đích.
- Đường chính không bị chặn bởi NPC đứng tĩnh hay vật thể không thể vượt.
- Có ít nhất **2 lộ trình** từ Central Plaza tới mỗi cổng thành chính để tránh kẹt và tăng khám phá.
- Đường đi phải tính tới **di chuyển nhân vật** hiện tại của game (đi bộ, chạy, nhảy, không có mount bay tự do trong phạm vi thành phố trừ khi task sau phê duyệt).

### 2.4. Building Classification — Phân Loại Công Trình

| Loại | Chức năng | Đặc điểm kiến trúc | Mức tương tác |
| --- | --- | --- | --- |
| **A — Landmark** | Biểu tượng thành phố | Độc bản, quy mô lớn, có LOD riêng | Cao (quest, cơ chế, Boss gate) |
| **B — Civic/Administrative** | Hội đồng, cung điện, thư viện, doanh trại | Khối lớn, cửa chính rộng, sân trước | Trung bình–cao |
| **C — Commercial** | Cửa hàng, chợ, quán trọ, quầy đổi | Mặt tiền mở, mái hiên, biển hiệu | Cao (NPC dịch vụ) |
| **D — Residential** | Nhà ở, căn hộ, lều, nhà sàn, hốc cây | Lặp module theo palette quận, biến thể 3–5 kiểu | Thấp (trang trí, vài NPC) |
| **E — Industrial/Crafting** | Xưởng, lò rèn, kho, cối xay, lò nung | Khung lớn, ống khói/bánh răng, sân vật liệu | Cao (crafting, NPC thợ) |
| **F — Religious/Cultural** | Đền, thánh đường, tượng đài, đài tưởng niệm | Cao, trục đối xứng, cửa kính/chạm khắc | Trung bình–cao |
| **G — Infrastructure** | Tường, cổng, cầu, tháp canh, cống, thang máy | Chức năng kết nối/bảo vệ | Thấp–trung bình |
| **H — Ruin/Decor** | Phế tích, nhà bỏ hoang, xe hàng, thuyền | Trang trí kể chuyện | Thấp |

**Quy tắc tài nguyên:** loại D và G dùng **modular kit** dùng chung theo Region/Floor; loại A/B/E/F có asset riêng nhưng vẫn phải có LOD và collision đơn giản (box/capsule/convex hull).

### 2.5. Public Spaces — Không Gian Công Cộng

- **Central Plaza:** quảng trường chính, điểm spawn an toàn, bảng nhiệm vụ, biển chỉ dẫn 4–8 hướng, khu vực biểu diễn/event.
- **Quảng trường quận:** 1–3 quảng trường nhỏ (bán kính 15–30 m) ở Residential/Commercial/Temple để tạo nhịp nghỉ và điểm gặp gỡ.
- **Vườn / công viên / kênh đào:** không gian xanh hoặc không gian đặc thù (vườn sen, sân tuyết, sân dung nham an toàn có lan can).
- **Khu vực nghỉ (Rest Area):** ghế đá, mái che, đèn, đôi khi có NPC hồi phục hoặc điểm lưu (tương thích Safe Room hiện có).
- **Không gian quan sát:** đài ngắm cảnh, cầu treo, thềm cao nhìn ra wilderness — tạo verticality và phần thưởng khám phá.

### 2.6. NPC Population Zones — Phân Vùng NPC

| Nhóm NPC | Khu vực | Hành vi | Ghi chú hiệu năng |
| --- | --- | --- | --- |
| **Quest NPC** | Central Plaza, Royal District, Gate | Đứng cố định, icon nhiệm vụ, hội thoại | Luôn active khi ở gần (LOD logic 15–25 m) |
| **Service NPC** | Commercial, Crafting, Temple, Gate | Thương nhân, thợ rèn, kho, chữa lành, chuyển map | Active trong bán kính tương tác |
| **Ambient NPC** | Residential, phố chợ, quảng trường | Idle/wander ngắn, 1–3 câu thoại | LOD animation thấp; tắt khi quá xa |
| **Guard NPC** | Cổng, tường, Royal | Đứng gác, tuần tra ngắn | LOD trung bình |
| **Crowd/Background** | Chợ, quảng trường lớn | Cụm dân trang trí, không va chạm logic | Billboard/sprite hoặc mesh đơn giản khi đông |
| **Boss/Lore NPC** | Temple, Secret Vault, ngoại thành | Đặc biệt theo Floor | Chỉ load khi tới gần |

**Quy tắc:** NPC cốt lõi (quest, dịch vụ) không đặt quá xa Central Plaza (mục tiêu < 120 m đường đi cho nhóm dịch vụ chính); NPC trang trí không dùng chung `DynamicTexture`/animation phức tạp với NPC cốt lõi.

### 2.7. Commercial Zones — Khu Thương Mại

- **Chợ trung tâm:** cụm 6–14 sạp/quầy quanh quảng trường thương mại; có biển hiệu theo màu quận.
- **Phố thương mại:** dãy cửa hàng 2 bên đường chính nối Central Plaza ↔ Commercial.
- **Loại hàng hóa xoay quanh bản sắc Region:** vũ khí/giáp, dược phẩm, nguyên liệu địa phương (băng tinh, obsidian, sen, pha lê, hạt giống ánh sáng…), vật phẩm lưu niệm/lore.
- **Chợ đen / hàng hiếm:** có thể đặt ở khu vực khuất (ngõ ngách, dưới cầu, khu cảng) để khuyến khích khám phá; không bắt buộc mọi Floor.
- **Tương thích kinh tế hiện tại:** không tự đặt giá hay tạo currency mới trong Task 019-D-PRE; mọi giao dịch runtime theo hệ thống hiện có khi triển khai sau.

### 2.8. Service Zones — Khu Dịch Vụ

Nhóm dịch vụ cốt lõi mọi thành phố cần có (đặt gần Central Plaza/Commercial):

1. **Spawn / Hồi sinh** — Central Plaza (an toàn).
2. **Nhận & trả nhiệm vụ** — Quest NPC / bảng nhiệm vụ.
3. **Thương nhân / Cửa hàng** — Commercial District.
4. **Rèn & Chế tạo** — Crafting/Industrial District.
5. **Kho / Ngân hàng** — Commercial hoặc Administrative.
6. **Chữa lành / Buff** — Temple District hoặc khu nghỉ.
7. **Guild / Party / Bảng tin** — Guild District hoặc Central Plaza.
8. **Chuyển map** — Gate District / Portal tới wilderness, village, dungeon, cổng chuyển tầng.
9. **Cổng vào Dungeon / Raid** — thường ở Gate District hoặc ngoại thành gần dungeon; không đặt giữa Central Plaza gây rối luồng.

**Quy tắc:** mỗi dịch vụ có biển hiệu/icon rõ ràng và đường dẫn trực tiếp từ Central Plaza; không bắt người chơi đi qua vùng nguy hiểm để tới dịch vụ cơ bản.

### 2.9. Restricted Areas — Khu Vực Hạn Chế

- **Cung điện / Phòng hội đồng / Kho bí mật:** mở khóa theo tiến trình quest hoặc cấp độ; có rào chắn/NPC gác thông báo lý do.
- **Phòng thí nghiệm / Xưởng tối mật / Thư viện cấm:** gắn với Secret Content hoặc lore First Architects.
- **Khu vực nguy hiểm trong thành phố (nếu có):** chỉ tồn tại ở các Floor có bản sắc đặc biệt (ví dụ hố thiêu, vực dung nham, cổng hư không) và phải có lan can, dấu cảnh báo, không rơi vô cớ.
- **Cổng Dungeon/Raid/Boss Arena:** không phải "restricted" theo nghĩa khóa vĩnh viễn mà là **cổng instance riêng** (private), tách biệt khỏi luồng đi dạo của thành phố.
- **Nguyên tắc:** không dùng tường vô hình cản trở vô lý; mọi giới hạn phải có lý do trong thế giới (tường thành, cổng khóa, sương mù, trường lực, NPC gác).

### 2.10. City Gates — Cổng Thành

- **Main Gate:** cổng lớn nhất, nối đại lộ chính ra ngoại thành/wilderness đầu tiên; có tên riêng, kiến trúc đặc trưng, NPC gác và biển chỉ dẫn.
- **Secondary Gates:** 1–4 cổng phụ tới các wilderness/village khác hoặc cổng chuyển tầng (ascent gate).
- **Chức năng kỹ thuật:** mỗi cổng là một `exitPoint`/portal trong World Registry với tọa độ, bán kính tương tác, level requirement, cooldown; chuyển map qua quy trình Safe Room Transfer của Task 017 (không teleport tức thời không kiểm tra).
- **Quy tắc thị giác:** từ trong thành phố nhìn qua Main Gate phải thấy được đặc trưng địa hình wilderness kế tiếp (đồng cỏ, tuyết, cát, rừng…) để tạo cảm giác liền mạch thế giới dù là instance riêng.

### 2.11. Vertical Architecture — Kiến Trúc Chiều Cao

- **Thành phố mặt đất (mặc định):** 1–4 tầng cao độ; Central Plaza ngang, các quận bậc thang hoặc tường thành cao 20–60 m; Landmark cao 80–260 m.
- **Thành phố núi:** nhiều thềm sườn núi, cầu treo, thang máy cơ khí, hầm mỏ (ví dụ 063 Whitefang, 067 Stormpeak).
- **Thành phố biển sâu:** mái vòm áp suất, tháp san hô, đường thủy, khu vực ánh sáng sinh học (ví dụ 041 Nereid, 042 Coral Crown).
- **Thành phố thiên không:** đảo nổi, cầu ánh sáng, thang nâng ma thuật, district phân tầng theo độ cao (ví dụ 051–060 Celestia).
- **Thành phố vòng/cực:** xây quanh miệng vực/núi lửa/caldera với nhà treo bằng xích (073 Ashen Maw, 078 Magma Crown).
- **Thành phố hang/khe:** trong lòng sông băng, hang núi, hẻm núi (065 Iceglass, 069 Everfrost, 097 Starless Gate).
- **Thành phố vô cực:** mười vành đai đồng tâm quanh cổng trung tâm (100 Infinity Nexus).

**Quy tắc kỹ thuật:** độ cao phải đi kèm đường di chuyển hợp lệ (bậc thang, cầu, thang máy, luồng gió); collision đơn giản; không tạo khoảng trống rơi không thể thoát.

### 2.12. Navigation & Wayfinding — Điều Hướng & Chỉ Đường

- **Hệ thống 3 lớp:** (1) **Landmark beacon** nhìn thấy từ xa; (2) **Biển chỉ dẫn vật lý** tại Central Plaza, cổng, ngã ba lớn; (3) **UI/World marker** (khi triển khai runtime) theo task riêng.
- **Quy tắc đặt tên:** mọi quận, đường chính, cổng, landmark đều có tên riêng trong thiết kế (đã có trong [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) cho từng Floor).
- **Màu sắc dẫn đường:** mỗi nhóm quận có accent màu hoặc vật liệu đặc trưng (ví dụ mái xanh cho Residential, đèn đỏ cho Commercial, khói xám cho Industrial) để người chơi học nhanh bố cục.
- **Điểm neo tâm lý:** Central Plaza luôn là "home base"; từ bất kỳ quận nào cũng có đường nhìn hoặc đường đi ngắn nhất về Central Plaza.
- **Không lạc đường chết:** không có khu vực người chơi bị kẹt không lối ra; mọi khu hạn chế đều có lối thoát hoặc portal trở về.

---

## 3. Các Hình Thái Thành Phố (City Morphology Archetypes)

Không quy định mọi thành phố cùng bố cục. Mỗi Floor chọn một hình thái chủ đạo (có thể kết hợp 2 hình thái):

| Hình thái | Đặc điểm bố cục | Floor tiêu biểu |
| --- | --- | --- |
| **Đồng bằng cổ điển** | Quận tỏa vòng quanh Central Plaza, tường thành bao ngoài, cổng chính 1 phía | 001 Aethelgard, 010 Crown of Dawn, 090 Elysian Crown |
| **Thành phố núi / thềm núi** | Quận xếp tầng theo sườn núi, cầu treo, thang máy cơ khí, hầm mỏ | 063 Whitefang, 067 Stormpeak, 068 Winterhold |
| **Thành phố biển sâu / đảo** | Mái vòm áp suất, tháp san hô, đường thủy, khu sáng sinh học | 041 Nereid, 042 Coral Crown, 043 Pearl Abyss |
| **Thành phố thiên không** | Đảo nổi, cầu ánh sáng, thang nâng ma thuật, quận phân tầng độ cao | 051 Auralis, 058 Dawnbridge, 060 Empyrean Crown |
| **Thành phố băng / hang băng** | Cung điện pha lê, kênh băng, hang băng nhiều tầng | 061 Glaciera, 065 Iceglass, 069 Everfrost |
| **Thành phố vòng / quanh vực** | Quận treo quanh miệng vực/caldera, cầu xích, tời dọc vách | 073 Ashen Maw, 078 Magma Crown, 100 Infinity Nexus |
| **Thành phố công nghiệp / cỗ máy** | Xưởng bậc thang, cần cẩu, kênh năng lượng, vành đai bánh răng | 074 Obsidian Forge, 098 World Engine |
| **Thành phố trong cây / rừng** | Đài trên thân cây, cầu dây leo, thang xoắn, tán lá làm mái | 082 Verdant Halo |
| **Thành phố đầm / kênh nước** | Đảo hoa, cầu cong, nhà sàn, đình trên mặt nước | 087 Lotus Heaven, 093 Memory Sea (đảo biển ký ức) |
| **Thành phố gương / pha lê** | Mặt bằng phản chiếu, tháp pha lê trong suốt, cầu kính | 065 Iceglass, 088 Mirrorglade, 099 First Light |
| **Thành phố nghịch lý / hư không** | Hình học bất khả thi, trọng lực đảo, kiến trúc lộn ngược | 094 Null Cathedral, 095 Paradox City |
| **Thành phố sa mạc / hẻm núi** | Mái vòm, bậc thang đá vàng, kênh nước ngầm, cầu đá | 031 Solaria, 035 Saffron Gate, 037 Copperwind |
| **Thành phố cảng / bến tàu** | Bến tàu, kho, hải đăng, khu chợ cá | 062 Frostholm, 012 Ravenport, 044 Tidemourn |

---

## 4. Chuẩn Tham Chiếu — Sanctuary Capital (Floor 001)

Floor 001 là **vertical slice** chuẩn cho mọi thành phố khác (chi tiết tại [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md)):

- **Tám nhóm quận:** Central Plaza, Royal District (Grand Castle), Residential District, Commercial District, Industrial/Crafting District, Guild District, Administrative/Temple (Cathedral), Gate District (Main Gate).
- **Main Landmark:** Grand Castle + Sun Disc / Cathedral spire; **Secondary:** Cathedral, Main Gate, tháp quan sát, cầu đá.
- **Dịch vụ:** Aeliana (quest), Blacksmith (rèn), Scholar (tri thức/lore), bảng nhiệm vụ, chợ, khu nghỉ.
- **Cổng:** Main Gate tới Emerald Outskirts; cổng phụ/khu cảng tương lai tới Hearthford; tuyến đường tới Lumina Mystic Forest và Ancient Ruins qua wilderness.
- **Tương thích Task 017:** giữ nguyên `SANCTUARY_PLAZA` (legacy `STARTING_CITY`), `spawn_starting_city`, `portal_city_to_outskirts` (0,0,32 → spawn_outskirts 0,0,39), instance `inst_f1_sanctuary_plaza_01`.

---

## 5. Hiệu Năng & Tải Thành Phố (Babylon.js 9 / WebGL)

Thiết kế thành phố phải tuân thủ giới hạn hiệu năng cho **Windows 11, RTX 3050 6GB, RAM 16GB, laptop thermal constraints**:

1. **Không tải toàn bộ thành phố trong một lần nếu vượt ngân sách:** chia thành phố thành 6–16 **city chunks / district zones**; chỉ tải chunk theo bán kính người chơi và dự đoán hướng di chuyển (streaming).
2. **LOD bắt buộc:** mỗi loại công trình A/B/E/F có LOD0 (gần), LOD1 (trung), LOD2/impostor (xa); loại D/G dùng modular kit + LOD đơn giản; landmark có LOD riêng và không load chi tiết nhỏ khi ở xa.
3. **Frustum culling & occlusion:** nhóm mesh theo quận/chunk để frustum culling hiệu quả; tường thành, đồi, nhà lớn đóng vai trò che khuất quận phía sau; tránh một mesh khổng lồ bao trùm cả thành phố.
4. **Texture & material:** dùng atlas theo quận/Region, texture nén phù hợp WebGL, giới hạn kích thước texture chi tiết (ưu tiên 512–1024 cho chi tiết nhỏ, 2048 cho landmark chính); tái sử dụng material instance; không tạo DynamicTexture riêng cho từng biển hiệu/NPC trang trí.
5. **Instancing:** nhà ở, cây, đèn, quầy hàng, ghế, thùng hàng dùng `InstancedMesh`/thin instance; không nhân bản mesh + material riêng lẻ.
6. **NPC & animation:** NPC trang trí dùng LOD animation (tần suất thấp khi xa, tắt khi ngoài chunk); không gắn skeleton/shadow đầy đủ cho hàng chục NPC cùng lúc.
7. **Shadow budget:** chỉ landmark, công trình chính và NPC dịch vụ gần mới đổ bóng; nhà ở/trang trí xa tắt shadow; shadow map theo cấu hình ngân sách hiện có của game.
8. **Collision & physics:** collision đơn giản hóa (box/capsule/convex hull) cho công trình; không dùng mesh chi tiết làm collider; NPC ambient không cần physics phức tạp.
9. **Chuyển cảnh & bộ nhớ:** khi rời thành phố qua portal, client gọi dọn dẹp dynamic entities/asset theo cơ chế hiện có (tương thích `clearAllDynamicEntities()` của Task 017) và giải phóng chunk không còn dùng; không giữ 100 Floor trong RAM/VRAM.
10. **Đo lường:** mọi tối ưu sau này phải đo thực tế trên phần cứng mục tiêu; tài liệu này **không đặt con số FPS giả định**.

---

## 6. Checklist Nghiệm Thu Thành Phố (Dùng Cho Task Triển Khai Sau)

- [ ] Có đủ 8 nhóm quận chức năng (hoặc tương đương hợp lý theo bản sắc).
- [ ] Có Main Landmark độc bản, nhìn thấy từ Central Plaza và Main Gate.
- [ ] Có mạng đường phân cấp rõ ràng, ít nhất 2 lộ trình tới mỗi cổng chính.
- [ ] Có đủ dịch vụ cốt lõi gần Central Plaza (spawn, quest, shop, craft, kho, heal, guild, chuyển map).
- [ ] Có NPC population zones và không chặn đường.
- [ ] Có Restricted Areas hợp lý, không tường vô hình vô lý.
- [ ] Có Main Gate + cổng phụ với `exitPoint`/portal theo chuẩn Task 017.
- [ ] Có Vertical Architecture phù hợp morphology và đường di chuyển hợp lệ.
- [ ] Có Navigation & Wayfinding (landmark beacon + biển chỉ dẫn + màu quận).
- [ ] Có chunking/LOD/instancing/culling theo ngân sách hiệu năng.
- [ ] Không trùng bản sắc với bất kỳ thành phố nào khác trong [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md).
- [ ] Không thay đổi runtime/asset hiện tại khi chưa có task riêng được duyệt.
