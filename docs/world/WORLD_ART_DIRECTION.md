# INFINITE REALM ONLINE — WORLD ART DIRECTION & PERFORMANCE BOUNDARIES

- **Tài liệu:** Định hướng nghệ thuật thế giới (Anime Fantasy + Dark Fantasy + SAO-inspired original) và giới hạn hiệu năng cho 100 Floor.
- **Thuộc task:** Task 019-D-PRE — 100-Floor World Design Foundation.
- **Trạng thái:** Bản thiết kế nền tảng — **chờ Game Director nghiệm thu**; không tạo asset, không sửa shader/model/material, không đặt FPS giả định.
- **Tham chiếu:** [WORLD_BIBLE.md](WORLD_BIBLE.md) · [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md) · [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md) · [INSTANCE_WORLD_ARCHITECTURE.md](INSTANCE_WORLD_ARCHITECTURE.md) · [FLOOR_001_AETHELGARD_DESIGN.md](FLOOR_001_AETHELGARD_DESIGN.md)

---

## 1. Định Hướng Nghệ Thuật Tổng Thể

**Công thức thị giác:** **Anime Fantasy** (hình khối rõ ràng, màu sắc tươi sáng có chiều sâu, nhân vật biểu cảm, hiệu ứng ánh sáng rực rỡ) + **Dark Fantasy** (kiến trúc gothic, di tích cổ, bóng tối có chiều sâu, cảm giác nguy hiểm và huyền bí) + **cấu trúc nhiều tầng lấy cảm hứng từ SAO** (100 Floor, mỗi tầng một thế giới riêng, Floor Boss canh cổng, tháp/tầng tiến trình rõ ràng) — nhưng **100% nguyên bản**, không sao chép nhân vật, địa danh, cốt truyện, biểu tượng hay asset của bất kỳ tác phẩm có bản quyền nào.

### 1.1. Năm Trụ Cột Thị Giác

1. **Silhouette đọc được từ xa:** mỗi Floor có một Main Landmark (tháp, vương miện, cây, thác, cổng, cỗ máy…) với đường nét đặc trưng nhìn thấy từ Central Plaza và cổng thành.
2. **Palette kể chuyện:** mỗi Region có một bảng màu chủ đạo + 1–2 màu nhấn; mỗi Floor trong Region xoay vòng sắc độ và vật liệu để khác biệt rõ nhưng vẫn thuộc cùng "họ" màu.
3. **Vật liệu có cảm giác:** đá vôi trắng, pha lê băng, obsidian, đồng thau, gỗ sẫm, cẩm thạch, san hô, thép, gốm, vải, cỏ — mỗi Region có 2–3 vật liệu đặc trưng để người chơi nhận ra ngay.
4. **Ánh sáng dẫn cảm xúc:** mỗi Floor có lighting profile riêng (hướng nắng, màu sương, màu đèn, cường độ tương phản) — từ bình minh vàng Aethelgard đến cực quang xanh tím Glaciera, đỏ than Cinderfall, trắng-vàng Elysia, đa sắc Infinity Nexus.
5. **Gameplay đọc được (readability first):** màu sắc và VFX phải phục vụ chiến đấu/khám phá: telegraph Boss rõ ràng, quái tách khỏi nền, NPC dịch vụ nổi bật, lối đi không bị chi tiết rối che khuất.

### 1.2. Nguyên Tắc Nguyên Bản & Bản Quyền

- Không sử dụng tên, ngoại hình, trang phục, vũ khí, địa danh, biểu tượng hay cốt truyện cụ thể của bất kỳ tác phẩm anime/game nào khác.
- Từ "SAO-inspired" chỉ áp dụng ở mức **cấu trúc khái niệm** (100 Floor, mỗi tầng một thế giới, Boss canh tầng, tiến trình leo tầng) — không áp dụng cho thiết kế nhân vật, trang phục, logo, tên gọi hay cốt truyện.
- Mọi asset GLB/texture/âm thanh phải có giấy phép ghi rõ trong [../ASSET_LICENSES.md](../ASSET_LICENSES.md) khi triển khai; tài liệu này không tạo asset mới.

---

## 2. Bảng Màu & Ngôn Ngữ Thị Giác 10 Region

| Region | Palette chủ đạo (hex) | Ánh sáng & khí hậu | Vật liệu / motif kiến trúc | VFX nhấn |
| --- | --- | --- | --- | --- |
| **R01 Aethelgard** | Trắng ngà `#F4F1E6`, xanh hoàng gia `#1E4FA3`, vàng mặt trời `#E8B923`, ngói đỏ `#B5482A`, lục bảo `#4A9A5A` | Bình minh vàng dịu, trời xanh nhạt, sương mớm mỏng | Đá vôi trắng, ngói đỏ-vàng, cờ xanh, biểu tượng mặt trời mọc, tháp canh vuông | Hạt sáng vàng, lá bay, vòng rune mặt trời |
| **R02 Noctis** | Đen khói `#1A1A24`, tím đêm `#3A2A5A`, đỏ máu `#A81E2A`, bạc trăng `#C8D0E0`, xanh độc `#4A8A6A` | Đêm trường, nhật thực đỏ-vàng, sương tím | Đá đen gothic, tháp nhọn, cửa kính nhật thực, cầu treo sắt, mái vòm đen | Khói tím, lông quạ, vệt nhật thực |
| **R03 Sakura** | Hồng anh đào `#F4A8C0`, trắng giấy `#FAF8F4`, đỏ torii `#C83A3A`, lục tre `#4A8A5A`, vàng nghệ `#E8C85A` | Ôn hòa bốn mùa, nắng dịu, hoa anh đào bay | Gỗ đỏ sẫm, mái ngói cong, chùa nhiều tầng, torii, cầu gỗ, đèn lồng giấy | Cánh hoa, lửa giấy, vệt kiếm mùa |
| **R04 Solaria** | Vàng cát `#E8C060`, cam đất `#D88A4A`, xanh ốc đảo `#3A9A8A`, trắng son `#F8F0DC`, đỏ thổ `#B5482A` | Nắng gắt, khô nóng, hoàng hôn đỏ cam | Đá son, mái vòm sa mạc, tháp nước, gạch men, lều vải, cầu đá | Hạt cát, ảo ảnh nhiệt, tia thủy tinh |
| **R05 Abyssal** | Xanh biển sâu `#123A5A`, xanh ngọc `#2A9A9A`, san hô hồng `#E87A8A`, ngọc trai `#F0F4F8`, tím mực `#3A2A6A` | Dưới nước, ánh sáng lọc qua mặt nước, phát quang sinh học | Mái vòm áp suất, tháp san hô, đá ngọc trai, rong biển, cầu vòm chịu áp | Bong bóng, cá phát sáng, gợn sóng |
| **R06 Celestia** | Vàng trời `#F2D06A`, trắng mây `#F8FAFC`, xanh trời `#4A9AD8`, tím oải hương `#A89AD8`, bạc `#C8D4E0` | Trên cao, mây dưới chân, nắng trong | Đảo nổi, cẩm thạch trắng-vàng, cầu ánh sáng, mái vòm thiên thể, tháp mảnh | Mây cuộn, lông vũ, vệt sao |
| **R07 Frozen** | Xanh băng `#7AD4F0`, trắng tuyết `#F2F8FC`, xanh đêm `#163A5A`, lam pha lê `#4AB8E8`, tím cực quang `#8A6AD8` | Cực lạnh khô, cực quang đêm, sương tinh thể | Pha lê băng, cung điện băng, kênh băng, tháp pha lê, hang băng, cầu băng | Tuyết mịn, tinh thể khúc xạ, cực quang |
| **R08 Infernal** | Đen obsidian `#16141A`, đỏ lửa `#D83A2A`, cam dung nham `#F07A2A`, vàng lưu huỳnh `#E8B84A`, tím địa ngục `#6A2A8A` | Cực nóng, tro lửa, sương khói đỏ | Obsidian, sắt đen gai, tháp sừng, brazier khổng lồ, cầu xích, lò nung | Tàn lửa, khói, vệt magma, chấn động đất |
| **R09 Elysian** | Trắng cẩm thạch `#FAF8F2`, vàng hào quang `#F4D87A`, lục thẳm `#4A9A6A`, hồng sen `#F0A8B8`, xanh trời nhạt `#A8D4F0` | Ôn hòa vĩnh cửu, nắng vàng dịu, sương mai | Cẩm thạch trắng, đền cột tròn, vòm hào quang, vườn bậc thang, đình hồ, đầm sen | Cánh hoa, hạt sáng vàng, lông vũ trắng |
| **R10 Origin** | Nền vũ trụ `#0E1020`, vàng Sigil `#F8D870`, xanh vô cực `#4AD8E8`, hồng nghịch lý `#E84A8A`, lục sự sống `#7AE88A` | Đa sắc theo vành đai, bầu trời chuyển sắc, tĩnh lặng cổ xưa | Monolith đen-vàng, đồng hồ khổng lồ, pha lê ký ức, kiến trúc nghịch lý, cỗ máy hành tinh, mười vành đai | Tia Sigil, hạt ký ức, xoáy thời gian, ánh sáng khởi nguyên |

### 2.1. Quy Tắc Khác Biệt Trong Cùng Region

Mỗi Floor trong một Region phải có ít nhất **3 khác biệt rõ** so với các Floor còn lại (ví dụ: vật liệu chính, hình thái landmark, ánh sáng, địa hình, màu nhấn, cơ chế VFX). Không chấp nhận "cùng một thành phố đổi màu" hoặc "cùng một dungeon đổi texture".

**Các cặp dễ trùng cần kiểm soát đặc biệt:**

- `006 Frostgate` (pháo đài đá granite đen + lò than) ≠ `061–070 Frozen Dominion` (cung điện pha lê băng + kênh băng + cực quang).
- `026 Yukitsuru` (chùa gỗ đỏ + hạc giấy tuyết) ≠ `061–070 Frozen Dominion`.
- `008 Emberfall` (biên viễn núi lửa đỏ + ống khói đồng) và `039 Obsidian Sun` (sa mạc obsidian đen + mặt trời đen) ≠ `071–080 Infernal Realm` (tháp sừng obsidian + biển dung nham + thánh đường lửa + pháo đài quỷ).
- `051–060 Celestia` (đảo nổi trên mây + cầu ánh sáng) ≠ `081–090 Elysian Sanctuary` (cẩm thạch trắng + vườn mặt đất + đầm sen + hào quang vàng).
- `001 Aethelgard` (lâu đài trắng ngói đỏ + đồng cỏ) ≠ `081 Elysia` (cẩm thạch trắng + vườn bậc thang + vòm hào quang) ≠ `090 Elysian Crown` (vương miện ánh sáng trên đồi trắng).

---

## 3. Nhân Vật, Sinh Vật & Boss

### 3.1. Nhân Vật Người Chơi

- Phong cách **Anime 3D** hiện có (Task 019-B / 019-B-P): tỷ lệ thân hình anime, khuôn mặt biểu cảm, trang phục có điểm nhấn màu theo lớp nhân vật/trang bị.
- Không thay đổi thiết kế nhân vật, chất lượng nhân vật local, hay hệ thống trang bị hiện có trong Task 019-D-PRE.
- Trang bị của người chơi phải hòa hợp với palette Region khi đi qua các Floor mà không phá vỡ nhận diện nhân vật.

### 3.2. NPC

- **NPC cốt lõi** (Aeliana, Blacksmith, Scholar và NPC dịch vụ tương lai): GLB chất lượng Anime Fantasy, trang phục phản ánh nghề nghiệp và bản sắc Region, silhouette rõ ràng, có biểu tượng nhiệm vụ/dịch vụ phía trên.
- **NPC trang trí:** dùng kit nhẹ hơn (mesh đơn giản, ít animation, tắt khi xa) nhưng vẫn giữ palette và trang phục đúng Region.
- **Kích thước:** người chơi/NPC cao ~1.7–1.9 m; NPC lãnh đạo/quý tộc có thể cao hơn nhẹ hoặc đeo phụ kiện lớn (mũ, áo choàng) để nổi bật.

### 3.3. Quái Thường & Elite

- Quái thường (Forest Wolf, Skeleton Guard, Dungeon Wolf…): đọc được loài từ silhouette; màu lông/vảy/giáp phân biệt với nền; kích thước 0.8–2.2 m.
- Quái Elite: lớn hơn 1.2–1.5× quái thường, có điểm nhấn phát sáng nhẹ (mắt, vũ khí, giáp) và vòng chân chỉ báo Elite khi áp dụng.
- Mỗi Region có bộ sinh vật riêng (theo cột `Wildlife` trong [FLOOR_REGISTRY.md](FLOOR_REGISTRY.md)) — không tái sử dụng một model rồi đổi màu để giả làm quái vùng khác.

### 3.4. Floor Boss

- Kích thước 3.6–7 m, silhouette độc bản, có điểm nhấn phát sáng đổi màu theo Phase (accent color).
- **Quy tắc telegraph:** mọi đòn AoE/nguy hiểm có vòng tròn hoặc hình quạt cảnh báo trên sàn với màu đỏ/cam/tím đặc trưng, thời gian telegraph đủ để né; màu cảnh báo không trùng với màu nền sàn của Floor.
- **Phase transition:** có hiệu ứng chuyển phase rõ ràng (thay đổi accent color, tiếng gầm, vòng sáng) — kế thừa chuẩn Ancient Ruin Guardian (`#38bdf8` → `#f59e0b` → `#fb7185`).
- **VFX không che gameplay:** hiệu ứng Boss không được che khuất vòng telegraph hoặc người chơi; ưu tiên trong suốt/viền sáng thay vì khối đặc.

---

## 4. Kiến Trúc, Đô Thị & Môi Trường

- **Thành phố:** tuân thủ [CITY_DESIGN_STANDARD.md](CITY_DESIGN_STANDARD.md); mỗi Region có bộ modular kit công trình dân sự riêng (mái, cửa, vật liệu, biển hiệu) để giảm chi phí sản xuất nhưng vẫn giữ bản sắc Floor.
- **Terrain:** mỗi Floor có ít nhất 2–3 dạng địa hình chính (ví dụ Floor 1: đồng cỏ + đồi + rừng + phế tích) với chất liệu mặt đất khác biệt rõ; tránh terrain phẳng một màu.
- **Bầu trời & khí quyển:** skybox, sương mù, hạt môi trường (tuyết, tro, phấn hoa, bong bóng, cát, tinh thể) là phần chính của bản sắc; phải có ngân sách hạt theo cấu hình máy.
- **Dungeon:** kiến trúc lặp module nhưng có điểm nhấn riêng cho từng khu vực (Entrance/Corridor/Sanctuary/Boss Chamber); ánh sáng đuốc/pha lê/runes dẫn đường; không để góc tối mù mịt không đọc được địa hình.
- **Di tích & Secret Area:** cấu trúc cổ có ký tự Sigil, bia đá, rương, cửa ẩn; màu sắc khác biệt nhẹ với khu vực chính để báo hiệu "đây là nơi đặc biệt".

---

## 5. VFX, UI Thế Giới & Khả Năng Đọc

- **Màu cảnh báo chuẩn:** đỏ `#E84A4A` (nguy hiểm trực tiếp), cam `#F59E0B` (Phase 2/AoE), tím-hồng `#FB7185` (Phase 3/nguy hiểm cực độ), xanh lá `#4ADE80` (hồi phục/lối an toàn), vàng `#F8D870` (mục tiêu/quest/Sigil).
- **Nameplate & thanh máu:** giữ phong cách hiện có; NPC dịch vụ/quest có icon rõ; Boss có thanh máu lớn + tên + chỉ báo Phase.
- **Hiệu ứng kỹ năng:** gọn, có viền sáng, thời gian tồn tại ngắn; tránh nhiều lớp particle chồng nhau khi 5+ người chơi/remote player cùng đánh (đặc biệt trong dungeon/raid 20 người).
- **Tương phản nền:** quái và người chơi phải có viền/ánh sáng nhẹ hoặc màu sắc tách khỏi nền ở mọi Region, kể cả các Floor tối (Noctis, Null Cathedral, Starless Gate) và các Floor quá sáng (Elysia, First Light).
- **UI tối giản:** không che khuất vùng chiến đấu; thông báo nhiệm vụ/chuyển map dùng cùng ngôn ngữ thị giác với UI hiện tại.

---

## 6. Giới Hạn Hiệu Năng & Kỹ Thuật (Babylon.js 9 / React 19 / WebGL)

### 6.1. Phần Cứng Mục Tiêu

- **OS:** Windows 11.
- **GPU:** NVIDIA RTX 3050 6GB (laptop/mobile hoặc desktop tương đương).
- **RAM:** 16GB.
- **Ràng buộc nhiệt:** laptop thermal constraints — tránh tải GPU liên tục ở mức tối đa; ưu tiên thiết kế vừa sức, có khoảng nghỉ khi ở thành phố/dungeon.
- **Không đặt con số FPS giả định** trong tài liệu thiết kế; mọi tối ưu phải được đo thực tế ở task triển khai trên phần cứng mục tiêu.

### 6.2. Ngân Sách Tài Nguyên Định Hướng (Design Budget, Không Phải Số Đo)

| Hạng mục | Định hướng thiết kế | Ghi chú |
| --- | --- | --- |
| Asset format | GLB/GLTF tối ưu (mesh gộp, không node rỗng, không animation thừa) | Tái sử dụng manifest/cache hiện có |
| Texture | Nén phù hợp WebGL; atlas theo Region/Floor; chi tiết nhỏ 256–512, chính 1024, landmark 2048 | Hạn chế texture riêng lẻ cho từng vật thể nhỏ |
| Material | Tái sử dụng material instance; hạn chế shader riêng lẻ | Không nhân bản material cho từng instance |
| LOD | Bắt buộc cho landmark, công trình lớn, cây cổ thụ, quái/Boss tầm xa | LOD0/LOD1/LOD2 + impostor/billboard khi phù hợp |
| Instancing | Cây, cỏ, đá, đèn, nhà ở modular, quầy hàng, thùng gỗ | Dùng thin instance/instanced mesh |
| Shadow | Chỉ landmark, nhân vật chính, NPC dịch vụ gần, Boss | Tắt shadow cho vật thể trang trí xa |
| Particles | Ngân sách hạt theo cấu hình; ưu tiên sprite/billboard | Tắt khi ở xa hoặc trong UI |
| Physics/Collision | Box/capsule/convex hull đơn giản | Không dùng mesh chi tiết làm collider |
| Draw calls | Nhóm mesh theo chunk/quận; tránh nhiều mesh rời nhỏ | Frustum culling theo chunk |
| Memory | Chỉ giữ instance hiện tại + chunk lân cận; giải phóng khi rời | Không giữ 100 Floor trong RAM/VRAM |

### 6.3. Tải Instance & Streaming (Không Bao Giờ Tải Cả 100 Floor)

1. **Chỉ tải Floor/Instance hiện tại:** client không bao giờ tải đồng thời nhiều Floor; khi chuyển Floor, dọn dynamic entities (`clearAllDynamicEntities()`) và giải phóng asset không còn tham chiếu.
2. **Instance loading theo loại:**
   - `CITY`: chia 6–16 chunk theo quận; tải chunk theo bán kính người chơi; landmark và khu dịch vụ trung tâm ưu tiên tải trước.
   - `WILDERNESS`/`FOREST`: terrain chunking theo ô 32–64 m; cây/đá/cỏ dùng instancing + LOD; tắt chi tiết xa bằng sương mù.
   - `DUNGEON`/`BOSS_ARENA`/`RAID`/`SECRET_AREA`: tải trọn gói instance (diện tích nhỏ), giải phóng ngay khi rời.
3. **Frustum culling:** mọi mesh lớn/chunk phải có bounding box đúng; tránh một mesh khổng lồ chứa cả thành phố; tường/đồi đóng vai trò che khuất tự nhiên.
4. **Asset streaming:** tài nguyên được nạp theo nhu cầu (vào instance/chunk), có cache giới hạn theo ref-count (tương thích các kiểm tra cache của Task 019-B/019-B-HF/019-B-P/019-C-HF); không rò rỉ container khi đổi Floor.
5. **Texture streaming/LOD:** dùng mipmap + LOD texture khi hỗ trợ; không nạp texture 2K/4K cho vật thể ở xa.
6. **React 19:** UI overlay tách khỏi render loop Babylon; hạn chế re-render khi state game thay đổi nhanh; dùng cập nhật theo sự kiện thay vì render mỗi frame.
7. **Thermal:** giảm tần suất cập nhật animation/hiệu ứng cho đối tượng xa (kế thừa Remote Player LOD của Task 019-B-P); tắt hiệu ứng môi trường nặng khi không cần; tránh loop tính toán nặng trên main thread.

### 6.4. Đo Lường & Nghiệm Thu

- Không tuyên bố FPS nếu chưa đo trên phần cứng mục tiêu.
- Khi triển khai runtime cho Floor mới, phải có benchmark riêng (1 client, 2 client, 5 remote players, sau cleanup) theo quy trình đã dùng cho Task 019-B-HF/019-B-P/019-C-HF, ghi rõ thiết bị đo thực tế.
- Kiểm tra rò rỉ bộ nhớ/asset container sau khi chuyển instance/Floor.

---

## 7. Checklist Nghệ Thuật Cho Mỗi Floor Mới (Khi Triển Khai Sau)

- [ ] Có Main Landmark độc bản, silhouette nhìn thấy từ Central Plaza.
- [ ] Palette đúng Region nhưng khác biệt rõ với các Floor khác trong cùng Region.
- [ ] Có ít nhất 2–3 vật liệu đặc trưng và 1–2 hiệu ứng môi trường nhận diện.
- [ ] Thành phố đủ 8 nhóm quận, kiến trúc khác biệt với mọi thành phố khác.
- [ ] Quái/Boss có silhouette riêng, không tái sử dụng model đổi màu.
- [ ] Telegraph Boss rõ ràng, màu cảnh báo không trùng nền.
- [ ] Có LOD, instancing, chunking, frustum culling theo ngân sách.
- [ ] Không tải toàn bộ Floor khác cùng lúc; có cơ chế giải phóng khi rời instance.
- [ ] Asset có giấy phép ghi trong `docs/ASSET_LICENSES.md`.
- [ ] Không sao chép yếu tố có bản quyền từ bất kỳ tác phẩm nào khác.
