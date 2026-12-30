# TASK 019-D-PRE — 100-FLOOR WORLD DESIGN FOUNDATION REPORT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Nhánh:** `main`
- **Ngày hoàn thành:** 2026-12-30
- **Baseline Commit:** `30565c0841d31768d2f163a28a985ea1c31705b8` (`fix(assets): complete npc monster boss regression validation`)
- **Trạng thái:** Bản thiết kế nền tảng — **Chờ Game Director nghiệm thu** (không tự đánh dấu Accepted)
- **Phạm vi:** **CHỈ TÀI LIỆU** — không sửa source code, không tạo map 3D, không thay đổi gameplay, không cài package mới, không xóa/tạo asset, không sửa runtime Task 017, không triển khai Task 019-E.
- **Commit message:** `docs(world): establish 100-floor world design foundation`

---

## 1. Tổng Số Tài Liệu

Tổng cộng **10 tệp tài liệu** thuộc phạm vi Task 019-D-PRE: **8 tệp tạo mới** (7 tài liệu thiết kế trong `docs/world/` + báo cáo này) và **2 tệp cập nhật** (`README.md`, `docs/DEVELOPMENT_STATUS.md`).

| # | Tài liệu | Loại | Nội dung chính |
| :---: | --- | --- | --- |
| 1 | [docs/world/WORLD_BIBLE.md](world/WORLD_BIBLE.md) | Mới | Kinh thánh thế giới 100 tầng: cosmology First Architects, 10 Sigil, The Unmaking, 10 Region, vai trò Floor Boss, quan hệ văn minh, 10 bí ẩn xuyên suốt, dòng thời gian, canon rules, glossary |
| 2 | [docs/world/FLOOR_REGISTRY.md](world/FLOOR_REGISTRY.md) | Mới | Danh mục đầy đủ **100 Floor** (10 Region × 10 Floor), mỗi Floor có **28 trường bắt buộc**, quy ước ID và level range Lv 1–500 |
| 3 | [docs/world/CITY_DESIGN_STANDARD.md](world/CITY_DESIGN_STANDARD.md) | Mới | Tiêu chuẩn thành phố **MASSIVE**: định nghĩa, thang đo, 12 hệ thống thiết kế, 8 hình thái thành phố, chuẩn tham chiếu Sanctuary Capital, ngân sách hiệu năng & checklist |
| 4 | [docs/world/INSTANCE_WORLD_ARCHITECTURE.md](world/INSTANCE_WORLD_ARCHITECTURE.md) | Mới | Kiến trúc thế giới **INSTANCE**: 14 trường dữ liệu, 8 loại instance, quy ước định danh, tích hợp Task 017, Safe Room Transfer, Party Travel, Dungeon, Disconnect, Boss Arena isolation, release, rủi ro |
| 5 | [docs/world/FLOOR_001_AETHELGARD_DESIGN.md](world/FLOOR_001_AETHELGARD_DESIGN.md) | Mới | Bản thiết kế chi tiết Floor 1 (vertical slice A–E), giữ nguyên runtime Task 017: 5 zone, 9 spawn, 7 portal, 3 NPC, 3 Forest Wolf, 4 quest, dungeon 3 wave, Boss 3 Phase, exit portal; bí mật & mở rộng tương lai tách biệt rõ |
| 6 | [docs/world/REGION_PROGRESSION.md](world/REGION_PROGRESSION.md) | Mới | Tiến trình 10 Region, 10 Arc, 10 cột mốc, quan hệ văn minh, nguồn gốc 100 tầng, cơ chế mở khóa, 10 bí ẩn, 5 hồi cốt truyện và payoff Floor 100 |
| 7 | [docs/world/WORLD_ART_DIRECTION.md](world/WORLD_ART_DIRECTION.md) | Mới | Art direction **Anime Fantasy + Dark Fantasy + SAO-inspired cấu trúc nguyên bản**, bảng màu 10 Region, quy tắc nhân vật/quái/Boss, VFX, giới hạn hiệu năng Babylon.js 9 / WebGL, streaming và nguyên tắc đo lường (không giả định FPS) |
| 8 | [docs/TASK_019D_PRE_REPORT.md](TASK_019D_PRE_REPORT.md) | Mới | Báo cáo tổng kết, bảng validation, danh sách 100 Floor, điểm còn thiếu và trạng thái chờ nghiệm thu |
| 9 | [README.md](../README.md) | Cập nhật | Đồng bộ trạng thái Task 019-C / Task 019-C-HF / Task 019-D-PRE, cây thư mục `docs/world/`, liên kết tài liệu & evidence gallery |
| 10 | [docs/DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) | Cập nhật | Thêm dòng Task 019-D-PRE (**Chờ nghiệm thu**) và cập nhật bước tiếp theo (chờ nghiệm thu 019-D-PRE, chưa triển khai 019-E) |

> **Kiểm soát phạm vi:** Không có thay đổi nào trong `apps/`, `packages/`, `scripts/`, `prisma/` hoặc asset/GLB/map. Floor 1 runtime, `WorldConfig`, `MapConfig`, `ZoneConfig`, `WorldManager`, `MapManager`, `ZoneManager`, NPC, Enemy, Boss, `GameEngine`, `WorldStateRenderer` và Task 017 được giữ nguyên tuyệt đối.

---

## 2. Danh Sách 100 Floor

Danh mục đầy đủ 100 Floor theo 10 Region (mỗi Region 10 Floor, mỗi Floor 5 cấp độ; Floor mốc 010, 020, …, 100 có Raid 20 người và Secret Vault). Chi tiết 28 trường bản sắc của từng Floor nằm trong [FLOOR_REGISTRY.md](world/FLOOR_REGISTRY.md).

### Region 01 — KINGDOM OF AETHELGARD (Floors 001–010 · Lv 1–50)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 001 | `floor_01` | Aethelgard | Lv 1–5 |
| 002 | `floor_02` | Windmere | Lv 6–10 |
| 003 | `floor_03` | Ironhollow | Lv 11–15 |
| 004 | `floor_04` | Luminara | Lv 16–20 |
| 005 | `floor_05` | Thornveil | Lv 21–25 |
| 006 | `floor_06` | Frostgate | Lv 26–30 |
| 007 | `floor_07` | Duskwatch | Lv 31–35 |
| 008 | `floor_08` | Emberfall | Lv 36–40 |
| 009 | `floor_09` | Silverkeep | Lv 41–45 |
| 010 | `floor_10` | Crown of Dawn | Lv 46–50 |

### Region 02 — NOCTIS EMPIRE (Floors 011–020 · Lv 51–100)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 011 | `floor_11` | Noctis | Lv 51–55 |
| 012 | `floor_12` | Ravenport | Lv 56–60 |
| 013 | `floor_13` | Blackglass | Lv 61–65 |
| 014 | `floor_14` | Veilspire | Lv 66–70 |
| 015 | `floor_15` | Mourningfen | Lv 71–75 |
| 016 | `floor_16` | Ashen Court | Lv 76–80 |
| 017 | `floor_17` | Bloodmoon Bastion | Lv 81–85 |
| 018 | `floor_18` | Hollow Cathedral | Lv 86–90 |
| 019 | `floor_19` | Obsidian Reach | Lv 91–95 |
| 020 | `floor_20` | Eclipse Throne | Lv 96–100 |

### Region 03 — SAKURA DOMINION (Floors 021–030 · Lv 101–150)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 021 | `floor_21` | Hanamori | Lv 101–105 |
| 022 | `floor_22` | Kisaragi | Lv 106–110 |
| 023 | `floor_23` | Tsukihana | Lv 111–115 |
| 024 | `floor_24` | Momiji | Lv 116–120 |
| 025 | `floor_25` | Mizukage | Lv 121–125 |
| 026 | `floor_26` | Yukitsuru | Lv 126–130 |
| 027 | `floor_27` | Raikyo | Lv 131–135 |
| 028 | `floor_28` | Kurotake | Lv 136–140 |
| 029 | `floor_29` | Amateru | Lv 141–145 |
| 030 | `floor_30` | Thousand Petals | Lv 146–150 |

### Region 04 — SOLARIA DESERT (Floors 031–040 · Lv 151–200)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 031 | `floor_31` | Solaria | Lv 151–155 |
| 032 | `floor_32` | Sunspire | Lv 156–160 |
| 033 | `floor_33` | Qamar Oasis | Lv 161–165 |
| 034 | `floor_34` | Glass Dunes | Lv 166–170 |
| 035 | `floor_35` | Saffron Gate | Lv 171–175 |
| 036 | `floor_36` | Mirage Court | Lv 176–180 |
| 037 | `floor_37` | Copperwind | Lv 181–185 |
| 038 | `floor_38` | Starwell | Lv 186–190 |
| 039 | `floor_39` | Obsidian Sun | Lv 191–195 |
| 040 | `floor_40` | Zenith Palace | Lv 196–200 |

### Region 05 — ABYSSAL KINGDOM (Floors 041–050 · Lv 201–250)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 041 | `floor_41` | Nereid | Lv 201–205 |
| 042 | `floor_42` | Coral Crown | Lv 206–210 |
| 043 | `floor_43` | Pearl Abyss | Lv 211–215 |
| 044 | `floor_44` | Tidemourn | Lv 216–220 |
| 045 | `floor_45` | Leviathan's Rest | Lv 221–225 |
| 046 | `floor_46` | Saltspire | Lv 226–230 |
| 047 | `floor_47` | Trenchlight | Lv 231–235 |
| 048 | `floor_48` | Siren's Veil | Lv 236–240 |
| 049 | `floor_49` | Drowned Archive | Lv 241–245 |
| 050 | `floor_50` | Abyssal Throne | Lv 246–250 |

### Region 06 — CELESTIA (Floors 051–060 · Lv 251–300)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 051 | `floor_51` | Auralis | Lv 251–255 |
| 052 | `floor_52` | Cloudrest | Lv 256–260 |
| 053 | `floor_53` | Skyforge | Lv 261–265 |
| 054 | `floor_54` | Starfall | Lv 266–270 |
| 055 | `floor_55` | Astral Library | Lv 271–275 |
| 056 | `floor_56` | Halo Basilica | Lv 276–280 |
| 057 | `floor_57` | Nimbus Gardens | Lv 281–285 |
| 058 | `floor_58` | Dawnbridge | Lv 286–290 |
| 059 | `floor_59` | Celestial Observatory | Lv 291–295 |
| 060 | `floor_60` | Empyrean Crown | Lv 296–300 |

### Region 07 — FROZEN DOMINION (Floors 061–070 · Lv 301–350)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 061 | `floor_61` | Glaciera | Lv 301–305 |
| 062 | `floor_62` | Frostholm | Lv 306–310 |
| 063 | `floor_63` | Whitefang | Lv 311–315 |
| 064 | `floor_64` | Borealis | Lv 316–320 |
| 065 | `floor_65` | Iceglass | Lv 321–325 |
| 066 | `floor_66` | Snowgrave | Lv 326–330 |
| 067 | `floor_67` | Stormpeak | Lv 331–335 |
| 068 | `floor_68` | Winterhold | Lv 336–340 |
| 069 | `floor_69` | Everfrost | Lv 341–345 |
| 070 | `floor_70` | Frozen Throne | Lv 346–350 |

### Region 08 — INFERNAL REALM (Floors 071–080 · Lv 351–400)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 071 | `floor_71` | Inferna | Lv 351–355 |
| 072 | `floor_72` | Cinderfall | Lv 356–360 |
| 073 | `floor_73` | Ashen Maw | Lv 361–365 |
| 074 | `floor_74` | Obsidian Forge | Lv 366–370 |
| 075 | `floor_75` | Ember Cathedral | Lv 371–375 |
| 076 | `floor_76` | Searing March | Lv 376–380 |
| 077 | `floor_77` | Hellbound Reach | Lv 381–385 |
| 078 | `floor_78` | Magma Crown | Lv 386–390 |
| 079 | `floor_79` | Pyre Citadel | Lv 391–395 |
| 080 | `floor_80` | Infernal Throne | Lv 396–400 |

### Region 09 — ELYSIAN SANCTUARY (Floors 081–090 · Lv 401–450)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 081 | `floor_81` | Elysia | Lv 401–405 |
| 082 | `floor_82` | Verdant Halo | Lv 406–410 |
| 083 | `floor_83` | Dawnveil | Lv 411–415 |
| 084 | `floor_84` | Golden Meadow | Lv 416–420 |
| 085 | `floor_85` | Seraph's Rest | Lv 421–425 |
| 086 | `floor_86` | Aurora Vale | Lv 426–430 |
| 087 | `floor_87` | Lotus Heaven | Lv 431–435 |
| 088 | `floor_88` | Mirrorglade | Lv 436–440 |
| 089 | `floor_89` | Eternal Spring | Lv 441–445 |
| 090 | `floor_90` | Elysian Crown | Lv 446–450 |

### Region 10 — ORIGIN OF INFINITY (Floors 091–100 · Lv 451–500)

| Floor | Floor ID | Tên Floor | Cấp độ |
| :---: | --- | --- | :---: |
| 091 | `floor_91` | Origin | Lv 451–455 |
| 092 | `floor_92` | Fractured Hour | Lv 456–460 |
| 093 | `floor_93` | Memory Sea | Lv 461–465 |
| 094 | `floor_94` | Null Cathedral | Lv 466–470 |
| 095 | `floor_95` | Paradox City | Lv 471–475 |
| 096 | `floor_96` | Infinite Garden | Lv 476–480 |
| 097 | `floor_97` | Starless Gate | Lv 481–485 |
| 098 | `floor_98` | World Engine | Lv 486–490 |
| 099 | `floor_99` | First Light | Lv 491–495 |
| 100 | `floor_100` | Infinity Nexus | Lv 496–500 |

---

## 3. 10 Đại Khu Vực

| # | Region ID | Tên Region | Floors | Cấp độ | Milestone Floor | Milestone Boss | Raid | Cổng chuyển Region | Secret Vault |
| :---: | --- | --- | :---: | :---: | --- | --- | --- | --- | --- |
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

**Bản sắc cốt lõi từng Region:** Aethelgard (Classic Anime Fantasy Kingdom), Noctis (Dark Gothic Fantasy), Sakura (Eastern Anime Fantasy), Solaria (Desert Fantasy Civilization), Abyssal (Oceanic Fantasy), Celestia (Celestial Anime Fantasy), Frozen (Ice Fantasy), Infernal (Infernal Dark Fantasy), Elysian (Sacred High Fantasy), Origin of Infinity (Cosmic Fantasy / Ancient Mystery). Mỗi Region có 10 Floor với identity, kiến trúc, terrain, climate, lighting, palette, culture, civilization, landmark, wilderness, dungeon theme, Boss, story và gameplay identity riêng — không tái sử dụng bản đồ bằng cách đổi màu/skybox/texture.

---

## 4. Thiết Kế City (MASSIVE)

Theo [CITY_DESIGN_STANDARD.md](world/CITY_DESIGN_STANDARD.md):

- **Định nghĩa MASSIVE:** Thành phố là trung tâm MMORPG thực sự, có cấu trúc đa quận, landmark độc nhất, hệ thống cổng thành và luồng dịch vụ gameplay; không phải vài tòa nhà đặt quanh spawn. Thang đo tham chiếu thiết kế (không phải số đo runtime): Central Plaza đường kính ~80–120 m, thành phố nhiều quận trải rộng hàng trăm mét, chiều cao công trình phân tầng từ nhà ở đến landmark 70–120 m, ưu tiên chunking/LOD/instance hóa thay vì tải toàn bộ cùng lúc.
- **12 hệ thống bắt buộc:** (1) City District System, (2) Landmark System, (3) Street & Road System, (4) Building Classification, (5) Public Spaces, (6) NPC Population Zones, (7) Commercial Zones, (8) Service Zones, (9) Restricted Areas, (10) City Gates, (11) Vertical Architecture, (12) Navigation & Wayfinding.
- **Nhóm quận tối thiểu:** Central Plaza, Residential District, Commercial District, Industrial District (hoặc tương đương theo bản sắc), Administrative District, Gate District, Landmark & khu dịch vụ gameplay; cấu trúc được điều chỉnh theo 8 hình thái thành phố (fortress-capital, harbor, mountain-forge, forest-canopy, desert-oasis, sky-island, underwater-dome, cosmic-reality-bending).
- **Chuẩn tham chiếu Floor 1 — Sanctuary Capital:** 8 nhóm quận (Central Plaza, Royal District, Residential, Commercial, Guild, Crafting, Cathedral/Temple, Administrative, Gate/Main Gate), landmark chính **Grand Castle** cùng Cathedral of Dawn, Main Gate, Sun Fountain, Dawn Obelisk. Các vị trí hiện có của Aeliana, Blacksmith, Scholar, spawn và portal được giữ nguyên; các quận ngoài bounds hiện tại là quy hoạch tương lai.
- **Hiệu năng & LOD:** Thành phố dùng module/chunk theo quận, LOD công trình theo khoảng cách, chỉ stream quận/khu vực lân cận người chơi, không dựng toàn bộ thành phố hay toàn bộ 100 Floor cùng lúc; không đặt con số FPS giả định.

---

## 5. Instance Architecture

Theo [INSTANCE_WORLD_ARCHITECTURE.md](world/INSTANCE_WORLD_ARCHITECTURE.md):

- **Nguyên tắc:** Mỗi bản đồ là một instance độc lập; không dùng một bản đồ seamless cho toàn bộ 100 Floor. Tái sử dụng kiến trúc Task 017 (`MapInstanceManager`, `MapTransitionManager`, World Registry, `RealtimeNodeCoordinator`), không viết lại hệ thống multiplayer.
- **Mô hình dữ liệu:** 14 trường bắt buộc gồm `instanceId`, `instanceType`, `floorId`, `regionId`, `mapId`, `zoneKey`, `ownerType`, `ownerId`, `capacity`, `policy`, `shardIndex`, `status`, `createdAt`, `parentInstanceId` (cùng metadata mở rộng như seed/reset policy).
- **8 loại Instance:** `CITY`, `VILLAGE`, `WILDERNESS`, `FOREST`, `DUNGEON`, `RAID`, `BOSS_ARENA`, `SECRET_AREA`.
- **Quy ước định danh:** `inst_f{NNN}_{type}_{slug}_{NN}` cho instance công cộng; `inst_f{NNN}_dungeon_{runId}`, `inst_f{NNN}_boss_{runId}`, `inst_f{NNN}_raid_{runId}` cho instance riêng tư; Floor 1 giữ alias legacy `inst_f1_*` và runtime `dng_srv_*` / `dng_pty_*`.
- **Các luồng vận hành:** Safe Room Transfer giữa các map/zone; Party Travel cùng instance/shard khi hợp lệ; Dungeon Instance tạo theo `runId`/party và dọn sạch khi hết người; Disconnect giữ slot theo policy và cleanup khi hết hạn; Boss Arena cô lập khỏi dungeon/wilderness, khóa theo run và cleanup sau khi thắng/thoát; Release instance khi không còn người dùng hoặc hết TTL.
- **Tương thích Task 017:** Floor 1 giữ nguyên 5 zone canonical (`SANCTUARY_PLAZA`, `EMERALD_OUTSKIRTS`, `LUMINA_MYSTIC_FOREST`, `AETHELGARD_DUNGEON_GATE`, `AETHELGARD_ANCIENT_RUINS`), 9 spawn, 7 portal, capacity, dungeon 600s / cap 5, Boss Arena bounds và exit portal. Các instance `inst_f001_*` mới là alias/quy hoạch mở rộng tương lai, không thay thế runtime hiện tại trong Task 019-D-PRE.
- **Rủi ro & kiểm soát:** Rò rỉ instance, race khi chuyển map, party tách shard, Boss Arena bị xâm nhập, disconnect giữ instance — đều có biện pháp kiểm soát mô tả trong tài liệu; chưa triển khai code trong task này.

---

## 6. Floor 1 Design (Aethelgard — Vertical Slice)

Theo [FLOOR_001_AETHELGARD_DESIGN.md](world/FLOOR_001_AETHELGARD_DESIGN.md):

- **5 khu vực A–E:** A. Sanctuary Capital (thành phố trung tâm, 8 nhóm quận + Grand Castle/Cathedral of Dawn/Main Gate), B. Emerald Outskirts (đồng cỏ, sông, hồ, trang trại, quái cấp thấp), C. Lumina Mystic Forest (rừng cổ, cây khổng lồ, đền thờ, crystal formations, khu bí mật), D. Ancient Ruins & Dungeon Gate (phế tích, hầm ngầm, cổng dungeon), E. Aethelgard Ancient Ruins Dungeon (Entrance → Corridor → Sanctuary → Boss Chamber, 2 Seal Gates, Boss Arena).
- **Giữ nguyên runtime Task 017 100%:**
  - **Zone/map:** `floor_01_aethelgard` và `dungeon_aethelgard_ruins`; bounds, capacity và policy giữ nguyên.
  - **9 spawn:** `(0,0,-7)`, `(0,0,26)`, `(0,0,39)`, `(0,0,63)`, `(0,0,75)`, `(0,0,99)`, `(0,0,111)`, `(0,0,113.5)`, `(0,0,-28)`.
  - **7 portal:** city↔outskirts (`z=32/36`), outskirts↔forest (`z=68/72`), forest↔gate (`z=104/108`), gate→dungeon (`z=118.5`, `dungeonId=dungeon_aethelgard_ancient_ruins`).
  - **3 NPC:** Aeliana `npc_aethelgard_guide_001` `(3.4,0,-4.2)`, Blacksmith `npc_blacksmith` `(13.4,0,-10.8)`, Scholar `npc_scholar` `(-17.4,0,3.4)`.
  - **3 Forest Wolf:** `enemy_forest_wolf_001..003` tại `EMERALD_OUTSKIRTS`.
  - **4 Quest:** `quest_welcome_aethelgard` (50 EXP/20 Gold), `quest_first_hunt` (3 Forest Wolf; 100/40), `quest_wolf_hunter` (3 Wolf Fang; 150/60), `quest_new_beginning` (hoàn thành 3 quest + gặp Aeliana; 200/100 + `equip_wolf_fang_necklace`).
  - **Dungeon:** cap 5, 600s, 4 khu vực Z −34…−14 / −14…24 / 24…62 / 62…106; Seal Gate 1 tại `z=23.5` (mở sau Wave 2), Seal Gate 2 tại `z=61.5` (mở sau Wave 3); 3 wave (Forest Wolves → Skeleton Guards → Elite); Boss **Ancient Ruin Guardian** Lv 5, 600 HP, 14 dmg, spawn `(0,0,86)`, arena X −20.5…20.5 / Z 64.5…101.5; Phase 2 ≤70% (`Ruin Shockwave`, 26 dmg, bán kính 5.5, telegraph 1.4s, CD 6.5s), Phase 3 ≤30% (`Ancient Energy Eruption`, 32 dmg, bán kính 3.4, telegraph 1.3s, CD 5.5s, 3 vùng); thưởng 350 EXP/150 Gold + 1 core, 3 fragments, 1 armor fragment; exit portal `z=98` bán kính 3.8 về `(0,0,113.5)`.
- **Thiết kế mở rộng tương lai (tách biệt, không thuộc runtime):** 2 optional village (Hearthford, Sylvan Rest), 2 secret area (Hidden Crypt of the Dawn Vault, Lumina Crystal Cave), mở rộng quận ngoài bounds hiện tại, quest/narrative mở rộng — ghi rõ là thiết kế tương lai, chưa triển khai.
- **Art & hiệu năng Floor 1:** giữ bảng màu đồng cỏ lục bảo + đá vôi trắng + đĩa mặt trời vàng; dùng LOD/shadow budget/chunking theo quận; không cam kết FPS đo được trong tài liệu.

---

## 7. Narrative Progression

Theo [REGION_PROGRESSION.md](world/REGION_PROGRESSION.md) và [WORLD_BIBLE.md](world/WORLD_BIBLE.md):

- **10 Arc Region:** Mỗi Region có chủ đề, mở đầu, phát triển, cao trào (Milestone Floor + Raid 20 người), Secret Vault và cổng chuyển tiếp — từ Lời Thề Bình Minh (Aethelgard) → Hiệp Ước Nhật Thực (Noctis) → Lưỡi Kiếm Bốn Mùa (Sakura) → Mặt Trời Thủy Tinh (Solaria) → Ký Ức Đại Thủy Triều (Abyssal) → Vòm Trời Nứt Vỡ (Celestia) → Ngọn Lửa Dưới Băng (Frozen) → Nhiên Liệu Của Cỗ Máy (Infernal) → Nhà Kính Ánh Sáng (Elysian) → Khởi Nguyên & Vô Cực (Origin of Infinity).
- **10 Bí ẩn xuyên suốt:** Dawn Oath & Dawn Sigil suy yếu; Eclipse Covenant; Sunblade bị bẻ đôi; Glass Sun vỡ; Tideheart & Đại Hồng Thủy đầu tiên; Sky Dome nứt vỡ; Ngọn lửa dưới băng (Winterheart); Ember Sigil & nhiên liệu cỗ máy; Nhà kính Elysian; The Unmaking & lựa chọn cuối. Mỗi bí ẩn có nơi gieo mầm (Milestone Floor 010–090), nơi phát triển và nơi giải đáp (Floor 098–100).
- **5 Hồi cốt truyện:** Hồi I (R01–R02, Lv 1–100) Khởi đầu & Bóng tối; Hồi II (R03–R05, Lv 101–250) Kỷ luật, Ánh sáng & Chiều sâu; Hồi III (R06–R07, Lv 251–350) Mái trời & Phong ấn; Hồi IV (R08–R09, Lv 351–450) Lửa & Ánh sáng; Hồi V (R10, Lv 451–500) Khởi nguyên & Vô cực.
- **Payoff Floor 100 — Infinity Nexus:** 10 Sigil hội tụ, Raid 20 người đối đầu **Infinity Sovereign, the Unmade Architect**, Secret **Architects' Archive** giải đáp toàn bộ 10 bí ẩn và mở lựa chọn cuối (mở lại chu kỳ hoặc giữ vĩnh cửu) — là nền tảng narrative, chưa triển khai gameplay ending.
- **Không viết lại Quest hiện tại:** 4 quest Floor 1 được giữ nguyên; toàn bộ narrative mở rộng là nền tảng thiết kế cho các task sau.

---

## 8. Validation Results

**Công cụ:** Script kiểm tra tự động (chạy ngoài repo, không commit) đọc trực tiếp `docs/world/FLOOR_REGISTRY.md`, đối chiếu cấu trúc 100 Floor/10 Region và kiểm tra uniqueness; kết quả cuối cùng: `Floors: 100`, `Regions: 10`, `Issues: 0`. Đồng thời đối chiếu thủ công với `packages/shared/src/worldRegistry.ts`, `QuestConfig.ts`, cấu hình dungeon/Boss hiện tại và `docs/TASK_017_REPORT.md`; đối chiếu chéo tên Floor trong `REGION_PROGRESSION.md` với `FLOOR_REGISTRY.md` (đã sửa 3 danh sách Floor trong Arc 01/02/03 cho khớp registry).

| # | Tiêu chí validation (Mục XIII) | Kết quả | Bằng chứng |
| :---: | --- | :---: | --- |
| 1 | Đủ 100 Floor | **PASS** | `Floors: 100` — đủ `floor_01`…`floor_100`, 10 heading Region, mỗi Region đúng 10 Floor |
| 2 | Không trùng Floor ID | **PASS** | 100 Floor ID duy nhất (`floor_01`…`floor_100`); không có `floor_001` |
| 3 | Không trùng identity một cách vô nghĩa | **PASS** | 100 tên Floor, central city, landmark, Boss, secret instance key và tên village đều duy nhất; validator `Issues: 0` |
| 4 | Đủ 10 đại khu vực | **PASS** | 10 Region `region_01_aethelgard` … `region_10_origin` |
| 5 | Mỗi khu vực đúng 10 tầng | **PASS** | Mỗi Region 10/10 Floor; tổng 100 |
| 6 | 100 Floor đều có bản sắc riêng | **PASS** | Mỗi Floor đủ 28 trường bắt buộc, palette ≥4 mã hex, có `Visual uniqueness rules`; không trùng lặp vô nghĩa |
| 7 | Tất cả thành phố đều có concept rõ | **PASS** | Mỗi Floor có `Central city`, `City architecture`, `City districts`, `Main landmark`; 8 hình thái thành phố MASSIVE |
| 8 | Có hệ thống Instance thống nhất | **PASS** | 14 trường dữ liệu, 8 loại instance, quy ước định danh, luồng vận hành và tích hợp Task 017 |
| 9 | Floor 1 đủ chi tiết | **PASS** | Thiết kế A–E, bảng runtime Task 017, Boss 3 Phase, 4 quest, 7 portal, 9 spawn, 3 NPC, 3 Forest Wolf, instance mapping, hiệu năng & art notes |
| 10 | Có narrative progression đến Floor 100 | **PASS** | 10 Arc, 10 Milestone, 10 bí ẩn, 5 hồi, payoff Floor 100 và cổng chuyển Region |
| 11 | Không mâu thuẫn với Task 017 | **PASS** | Floor 1 giữ nguyên zone key/alias, spawn, portal, capacity, dungeon bounds/gates/waves/Boss/reward/exit; không sửa runtime |
| 12 | Không mâu thuẫn với hệ thống game hiện tại | **PASS** | Không thay đổi source/config/asset; 4 quest và 3 NPC/3 Forest Wolf/Boss hiện tại giữ nguyên |
| 13 | Không tự đánh dấu Game Director Accepted | **PASS** | Trạng thái tài liệu: **Chờ nghiệm thu**; không có mốc Accepted cho Task 019-D-PRE |
| 14 | Phạm vi chỉ tài liệu | **PASS** | `git status` chỉ có `README.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/world/*`, `docs/TASK_019D_PRE_REPORT.md`; không có file source/asset/map nào thay đổi |

---

## 9. Các Điểm Còn Thiếu & Giới Hạn

1. **Floor 2–100 là thiết kế tài liệu:** chưa có map 3D, instance runtime, terrain, thành phố, dungeon, Boss, NPC, quest hay asset GLB cho bất kỳ Floor nào ngoài Floor 1 hiện tại.
2. **Floor 1 runtime vẫn là Task 017:** các hạng mục mở rộng như quận mới ngoài bounds hiện tại, 2 optional village (Hearthford, Sylvan Rest), 2 secret area (Hidden Crypt of the Dawn Vault, Lumina Crystal Cave), quest/narrative mở rộng và Boss Arena tách riêng chỉ là quy hoạch tương lai; chưa triển khai.
3. **Instance system mới:** mô hình 14 trường, 8 loại instance, Safe Room Transfer mở rộng, Party Travel, disconnect policy, Boss Arena isolation và release policy mới chỉ là đặc tả kiến trúc; chưa có code/thay đổi runtime.
4. **Asset & Art:** chưa tạo model/GLB/texture/UI mới; bảng màu, kiến trúc và ngân sách tài nguyên chỉ là định hướng thiết kế. Không có số đo FPS thực tế mới trong task tài liệu này và không đặt FPS giả định; mọi giới hạn hiệu năng là ngân sách định hướng cho phần cứng mục tiêu RTX 3050 6GB / RAM 16GB / laptop thermal constraints.
5. **Narrative/Quest runtime:** chưa triển khai 10 Arc, Milestone Raid 20 người, Secret Vault hay lựa chọn cuối Floor 100; hệ thống Quest hiện tại không bị thay đổi.
6. **Task 019-E chưa triển khai:** theo đúng yêu cầu, không bắt đầu Task 019-E; chờ Game Director nghiệm thu Task 019-D-PRE trước.

---

## 10. Git Commit

- **Commit message:** `docs(world): establish 100-floor world design foundation`
- **Phạm vi commit:** chỉ tài liệu — `README.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/world/*` (7 tài liệu), `docs/TASK_019D_PRE_REPORT.md`.
- **Git commit SHA:** xem `git log -1 --format=%H` sau khi tạo commit (không thể nhúng SHA của chính commit vào nội dung commit; SHA thực tế được ghi trong báo cáo bàn giao cuối).

---

## Kết Luận

Task 019-D-PRE đã hoàn thành đầy đủ tài liệu thiết kế nền tảng 100 Floor theo yêu cầu: **100 Floor / 10 Region / 28 trường mỗi Floor**, chuẩn thành phố MASSIVE, kiến trúc INSTANCE thống nhất tương thích Task 017, Floor 1 vertical slice giữ nguyên runtime hiện tại, narrative progression tới Floor 100 và art direction nguyên bản. Tất cả tiêu chí validation đạt **PASS** với `Issues: 0`.

**Trạng thái cuối:** Bản thiết kế nền tảng — **Chờ Game Director nghiệm thu**. Chưa triển khai Task 019-E.
