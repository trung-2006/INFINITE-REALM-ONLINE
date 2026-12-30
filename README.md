# INFINITE REALM ONLINE

Dự án MMORPG 3D Anime Fantasy chạy trực tiếp trên trình duyệt, xây dựng theo kiến trúc monorepo với frontend 3D (Babylon.js 9), backend API (Express 5), máy chủ realtime (Colyseus 0.18) và định hướng hạ tầng dữ liệu (PostgreSQL + Prisma, Redis).

> **Trạng thái hiện tại:** Đã hoàn thành **Task 001 → Task 019-C-HF** (Monorepo 5 workspaces, Third-Person Character Controller, World Environment Floor 1, NPC **Aeliana**, Enemy & Combat, Progression, Active Skills `1–4`, Inventory `[B]`, Equipment `[V]`, Quest `[J]`, Dungeon **AETHELGARD ANCIENT RUINS** + Boss 3 Phase **ANCIENT RUIN GUARDIAN**, **Task 014 / 014-A — Player Persistence & Security Hardening** trên **PostgreSQL 17.12 + Prisma 6**, **Task 015 / 015-A — Server-Authoritative Multiplayer & Full WorldState Cutover**, **Task 016 — Party & Social System**, **Task 017 — World Multiplayer Expansion**, **Task 018 — Persistent MMORPG Guild & Community System** `[G]`, **Task 019-A — 3D GLTF/GLB Asset Pipeline Foundation** `#asset-showcase`, và **Task 019-B — Main Player Anime 3D Character** tích hợp nhân vật chính `anime_swordsman_player.glb` CC0-1.0 `24,858` tris · 1K PBR · 11 real skeletal animations + crossfade · 6 slot Equipment · 2-Client Multiplayer shared-cache sync & `#player-showcase` — **14/14** Task 019-B PASS, **3/3** Pre-Flight Fixes PASS, **20× Load/Unload 0 leak**, Showcase `81 FPS`, In-Game `76–78 FPS`), **Task 019-B-HF / 019-B-HF-A — Multiplayer Equipment, Regression Hotfix & Isolated Evidence** (**13/13** PASS + **9/9** 015-A + **20/20** reconnect + **5/5** build/typecheck), **Task 019-B-P — Character Rendering Performance Optimization** (Remote Character LOD, Animation Stepping, Shadow Budget), **Task 019-C — NPC, Monster & Boss 3D Asset Integration** (**7 GLB CC0 1.0** cho 3 NPC, 3 nhóm quái, 1 Boss — **13/13** PASS), **Task 019-C-HF — NPC / Monster / Boss Final Regression & Gameplay Hotfix** (cache invariant, frustum culling, shadow cleanup — **9/9** PASS, **0 leak**), và **Task 019-D-PRE — 100-Floor World Design Foundation** (tài liệu thiết kế 100 Floor — **chờ nghiệm thu**, chỉ tài liệu, không sửa code/map/asset).

---

## 1. Giới thiệu dự án

**INFINITE REALM ONLINE** là tựa game MMORPG 3D phong cách Anime Fantasy vận hành trên nền tảng web, lấy cảm hứng từ cấu trúc thế giới nhiều tầng (mục tiêu mở rộng 100 tầng). Người chơi truy cập trực tiếp qua trình duyệt để khám phá thành phố khởi đầu, ngoại ô thảo nguyên, rừng huyền bí và cổng hầm ngục.

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | React 19 + TypeScript + Vite 8 |
| 3D Engine | Babylon.js 9 |
| State Management | Zustand 5 |
| Backend API | Node.js + TypeScript + Express 5 |
| Multiplayer | Colyseus 0.18 + `@colyseus/sdk` + WebSocket |
| Database (dự kiến) | PostgreSQL + Prisma |
| Cache / Pub-Sub (dự kiến) | Redis |
| Package Manager | npm (npm workspaces) |
| Version Control | Git |

## 3. Cấu trúc thư mục

```text
INFINITE-REALM-ONLINE/
├── apps/
│   ├── web/                  # Frontend React + Vite + Babylon.js + Zustand (Character & World System)
│   ├── api/                  # Backend REST API (Express + TypeScript)
│   └── realtime/             # Multiplayer server (Colyseus + WebSocket, Room "world")
├── packages/
│   ├── shared/               # Types, DTOs, hằng số dùng chung (@infinite-realm/shared)
│   └── database/             # Prisma 6 schema (17 models), migrations & PrismaClient (@infinite-realm/database)
├── infrastructure/
│   ├── docker/               # Cấu hình Docker (dự kiến)
│   └── database/             # Schema, migration, seed (dự kiến)
├── docs/
│   ├── PROJECT_AUDIT.md
│   ├── GAME_DESIGN_DOCUMENT.md
│   ├── TECHNICAL_ARCHITECTURE.md
│   ├── DEVELOPMENT_STATUS.md
│   ├── TASK_003_REPORT.md
│   ├── TASK_004_REPORT.md
│   ├── TASK_005_REPORT.md
│   ├── TASK_005A_VALIDATION_REPORT.md
│   ├── TASK_005B_REPORT.md
│   ├── TASK_006_REPORT.md
│   ├── TASK_007_REPORT.md
│   ├── TASK_008_REPORT.md
│   ├── TASK_009_REPORT.md
│   ├── TASK_010_REPORT.md
│   ├── TASK_011_REPORT.md
│   ├── TASK_012_REPORT.md
│   ├── TASK_012A_BUGFIX_REPORT.md
│   ├── TASK_013_DESIGN.md
│   ├── TASK_013_REPORT.md
│   ├── TASK_014_AUDIT.md
│   ├── TASK_014_DESIGN.md
│   ├── SECURITY_NOTES.md
│   ├── TASK_014_REPORT.md
│   ├── TASK_014A_SECURITY_AUDIT.md
│   ├── TASK_014A_REPORT.md
│   ├── TASK_015_AUDIT.md
│   ├── TASK_015_DESIGN.md
│   ├── TASK_015_REPORT.md
│   ├── TASK_015A_AUDIT.md
│   ├── TASK_015A_DESIGN.md
│   ├── TASK_015A_REPORT.md
│   ├── TASK_016_AUDIT.md
│   ├── TASK_016_DESIGN.md
│   ├── TASK_016_REPORT.md
│   ├── TASK_017_AUDIT.md
│   ├── TASK_017_DESIGN.md
│   ├── TASK_017_REPORT.md
│   ├── TASK_018_AUDIT.md
│   ├── TASK_018_DESIGN.md
│   ├── TASK_018_REPORT.md
│   ├── TASK_019A_AUDIT.md
│   ├── TASK_019A_DESIGN.md
│   ├── TASK_019A_REPORT.md
│   ├── TASK_019B_AUDIT.md
│   ├── TASK_019B_DESIGN.md
│   ├── TASK_019B_REPORT.md
│   ├── TASK_019B_HF_AUDIT.md
│   ├── TASK_019B_HF_REPORT.md
│   ├── TASK_019BP_AUDIT.md
│   ├── TASK_019BP_DESIGN.md
│   ├── TASK_019BP_REPORT.md
│   ├── TASK_019C_AUDIT.md
│   ├── TASK_019C_DESIGN.md
│   ├── TASK_019C_REPORT.md
│   ├── TASK_019C_HF_AUDIT.md
│   ├── TASK_019C_HF_DESIGN.md
│   ├── TASK_019C_HF_REPORT.md
│   ├── TASK_019D_PRE_REPORT.md
│   ├── world/                # Task 019-D-PRE: 100-Floor World Design Foundation (7 tài liệu thiết kế)
│   ├── ASSET_LICENSES.md
│   └── evidence/             # Toàn bộ ảnh chụp từng lượt chạy & kiểm thử (Task 002 -> 019-C-HF)
├── scripts/
├── .gitignore
├── .env.example
├── package.json              # Root package.json (npm workspaces)
├── tsconfig.json             # TypeScript base config dùng chung
└── README.md
```

## 4. Hướng dẫn chạy local

### Yêu cầu môi trường
- Node.js >= 20 (đã kiểm thử trên `v24.22.1`)
- npm >= 10 (đã kiểm thử trên `11.19.1`)
- Git

### Cài đặt & khởi chạy
```bash
npm install
cp .env.example .env
```

Chạy từng dịch vụ ở các terminal riêng:
```bash
npm run dev:api        # http://localhost:3001
npm run dev:realtime   # ws://localhost:2567
npm run dev:web        # http://localhost:5173
```

Kiểm tra build & typecheck toàn bộ 4 workspaces:
```bash
npm run typecheck
npm run build
```

### Điều khiển trong game (`http://localhost:5173`)
- `W / A / S / D`: Di chuyển theo hướng camera
- `Shift`: Chạy nhanh
- `Space`: Nhảy
- `E`: Tương tác mở hội thoại với NPC, nhặt vật phẩm rơi trên mặt đất, mở bảng vào Dungeon tại Cổng Hầm Ngục hoặc thoát Dungeon tại Cổng Thoát (ưu tiên Dialogue → NPC → Loot → Exit Portal → Dungeon Gate)
- `Escape`: Đóng hộp thoại NPC, bảng Dungeon, Nhật Ký Nhiệm Vụ, Trang Bị hoặc Túi Đồ
- `Chuột trái (LMB)` hoặc `F`: Đánh thường cận chiến (có cooldown, kiểm tra tầm & hướng đánh)
- `1 / 2 / 3 / 4`: Sử dụng kỹ năng chủ động (`Crescent Slash` Lv.1, `Arcane Bolt` Lv.2, `Whirlwind` Lv.3, `Battle Focus` Lv.5)
- `C`: Mở/đóng bảng Character Status (Level, EXP, cộng điểm STR/VIT/AGI/DEX & Derived Stats)
- `B`: Mở/đóng Túi Đồ Inventory (30 ô, Gold, xem chi tiết, dùng vật phẩm tiêu hao, trang bị / bỏ vật phẩm)
- `V`: Mở/đóng bảng Trang Bị Equipment (6 vị trí: Vũ khí, Mũ, Giáp thân, Găng tay, Giày, Phụ kiện & Final Stats)
- `J`: Mở/đóng Nhật Ký Nhiệm Vụ Quest Journal (theo dõi tiến độ, xem phần thưởng, nhận thưởng)
- `G`: Mở/đóng Bảng Bang Hội Persistent Guild (Tổng quan, Thành viên Online/Zone, Lời mời, Cấp bậc, Thông báo, Guild Chat xuyên Room, Nhật ký, Lập Guild & Tìm Guild)
- `Mouse Drag` / `Scroll`: Xoay camera / thu phóng
- Nút `Debug: ON/OFF`: Bật/tắt bảng telemetry & điểm spawn nhanh 4 zone
- Nút `MP Test` (`/#mp-test`): Trang kiểm thử kết nối 2 client Colyseus vào room `world`
- Route `/#asset-showcase`: Trang Visual Quality Gate kiểm tra model GLB thật, PBR lighting, Skeleton/Socket Attachment & 20× Zone Load/Unload Benchmark
- Route `/#player-showcase`: Trang Player Character Showcase kiểm tra nhân vật Anime 3D Swordsman (Front/Back/Side/Face/360°, Daylight & Dungeon PBR, 11 animation clips + crossfade, 6 slot trang bị, 3 Pre-Flight fixes & 20× Load/Unload Benchmark)
- Route `/#entity-showcase`: Trang Entity Showcase kiểm tra 7 GLB production cho NPC (`Aeliana`, `Blacksmith`, `Scholar`), quái (`Forest Wolf`, `Skeleton Warrior`, `Elite Skeleton`) và Boss (`Ancient Ruin Guardian`) cùng LOD & Shadow Budget (Task 019-C / 019-C-HF)

---

## 5. Gallery ảnh chụp từng lượt chạy (Task 002 → Task 013)

Toàn bộ ảnh gốc (84 file PNG) được lưu trong thư mục [`docs/evidence/`](docs/evidence/).

### Task 002 — Khởi tạo cấu trúc Monorepo
![VS Code Project Structure](docs/evidence/task002-vscode-structure.png)

### Task 003 / 003-A — Nền tảng Web, API, Realtime & Kiểm thử 2 Client
| Babylon.js 3D Scene khởi đầu | Kiểm thử Multiplayer 2 Client (Room `world`) |
| :---: | :---: |
| ![Frontend 3D Scene](docs/evidence/frontend-3d-scene.png) | ![Multiplayer 2 Clients](docs/evidence/multiplayer-two-clients.png) |

### Task 004 — Third-Person Character Controller & 5 Animation States
| Nhân vật góc 3/4 (`IDLE`) | Chạy nhanh (`RUN` — 8.60 m/s) | Nhảy trên không (`JUMP`) |
| :---: | :---: | :---: |
| ![Character 3/4](docs/evidence/task004-character-3quarter.png) | ![Character Running](docs/evidence/task004-running.png) | ![Character Jumping](docs/evidence/task004-jumping.png) |

### Task 005 — World Environment & Map System (Floor 1: 4 Khu vực)
| Starting City (`STARTING_CITY`) | Emerald Outskirts (`OUTSKIRTS`) |
| :---: | :---: |
| ![Starting City](docs/evidence/task005-starting-city.png) | ![Emerald Outskirts](docs/evidence/task005-outskirts.png) |
| Lumina Mystic Forest (`MYSTIC_FOREST`) | Aethelgard Dungeon Gate (`DUNGEON_GATE`) |
| ![Mystic Forest](docs/evidence/task005-mystic-forest.png) | ![Dungeon Gate](docs/evidence/task005-dungeon-gate.png) |

### Task 005-A — Kiểm thử Validation & Hiệu năng Chrome GPU (`144 FPS`)
| Va chạm Guild Hall (`132 FPS`) | Va chạm Tháp Đồng Hồ (`139 FPS`) | Biên bản đồ Bắc (`maxZ`) |
| :---: | :---: | :---: |
| ![Collision Guild Hall](docs/evidence/task005a/collision-guild-hall.png) | ![Collision Clock Tower](docs/evidence/task005a/collision-clock-tower.png) | ![Bounds North](docs/evidence/task005a/bounds-north.png) |

### Task 005-B — Bugfix & Polish (WalkablePlatform, Dungeon Gate, Zone Coverage, Pond Pier)
| Bậc quan sát `y = 1.35m` (`145 FPS`) | Cầu gỗ ven hồ — góc gameplay (`144 FPS`) |
| :---: | :---: |
| ![Observation Deck](docs/evidence/task005b/task005b-overlook-deck.png) | ![Pond Pier Gameplay](docs/evidence/task005b/task005b-pier-gameplay.png) |
| Cầu gỗ ven hồ — góc nhìn trên cao (`β = 0.28`) | Tiếp xúc ngưỡng Portal Dungeon (`z = 122.75`) |
| ![Pond Pier Overhead](docs/evidence/task005b/task005b-pier-overhead.png) | ![Dungeon Portal Contact](docs/evidence/task005b/task005b-dungeon-portal-contact.png) |

### Task 006 — NPC & Interaction Framework (Aeliana + 3D Nameplate + Hội thoại MMORPG — 31/31 PASS)
| Aeliana + 3D Nameplate + Prompt `[E] Tương tác` | Giao diện hội thoại — Aeliana |
| :---: | :---: |
| ![Aeliana Prompt](docs/evidence/task006/02_aeliana_prompt.png) | ![Aeliana Dialogue Root](docs/evidence/task006/03_aeliana_dialogue_root.png) |
| Phản hồi lựa chọn 1 (`Đây là nơi nào?`) | Blacksmith + 3D Nameplate (`144 FPS`) |
| ![Aeliana Choice 1](docs/evidence/task006/04_aeliana_choice_where.png) | ![Blacksmith Nameplate](docs/evidence/task006/07_blacksmith_nameplate.png) |

### Task 007 — Enemy & Combat Framework (3 Forest Wolf + AI 7 Trạng Thái + Combat — 32/32 PASS)
| Forest Wolf phát hiện & truy đuổi (`CHASE` — `145 FPS`) | Đánh thường (`LMB`) -> Quái `HURT` (`25/100 HP`) |
| :---: | :---: |
| ![Outskirts Wolf Spotted](docs/evidence/task007/01_outskirts_wolf_spotted.png) | ![Player Attack Wolf](docs/evidence/task007/03_player_attack_wolf_hp_drop.png) |
| Quái vật tử vong (`DEAD` — `0/100 HP` + VFX) | Người chơi `DEAD` (`0/100 HP`) & Quái `RETURN` |
| ![Wolf Defeated](docs/evidence/task007/04_wolf_defeated.png) | ![Player Dead State](docs/evidence/task007/06_player_dead_state.png) |

### Task 008 — Character Stats & Progression System (Level/EXP + STR/VIT/AGI/DEX + Critical Hit — 33/33 PASS)
| Bảng Character Status khởi tạo (`Lv.1`) | Lên cấp `Level 2` (+5 Điểm thuộc tính + VFX vàng) |
| :---: | :---: |
| ![Character Status Initial](docs/evidence/task008/01_character_status_initial.png) | ![Level Up Banner](docs/evidence/task008/03_level_up_banner.png) |
| Sau khi cộng 5 điểm (`STR 12, VIT 11, AGI 11, DEX 11`) | Kiểm chứng Max HP `110` từ VIT (`0/110 DEAD` — `146 FPS`) |
| ![Status After Allocation](docs/evidence/task008/05_status_after_allocation.png) | ![Combat Upgraded Stats](docs/evidence/task008/06_combat_upgraded_stats.png) |

### Task 009 — Skill System & Active Abilities (MP `100/100` + 4 Kỹ năng phím `1–4` + Hotbar UI — 34/34 PASS)
| HUD khởi tạo (`MP 100/100` + 4 ô Hotbar) | Crescent Slash (`1` — `-45 HP`, `-20 MP`, CD `4.8s`) |
| :---: | :---: |
| ![Skill Hotbar Initial](docs/evidence/task009/01_skill_hotbar_initial.png) | ![Crescent Slash VFX](docs/evidence/task009/03_crescent_slash_vfx_and_cd.png) |
| Lên `Level 2` mở khóa `Arcane Bolt` (`2`) | Arcane Bolt trúng Forest Wolf (`-35 HP`, CD `3.8s`) |
| ![Level 2 Arcane Bolt Unlocked](docs/evidence/task009/04_level2_arcane_bolt_unlocked.png) | ![Arcane Bolt Cast](docs/evidence/task009/05_arcane_bolt_cast.png) |

### Task 010 — Inventory & Loot System (30 Slots + Gold + 3D Ground Loot + Potions — 34/34 PASS)
| Mở Túi Đồ (`B` — 30 ô, `0 Gold`, chi tiết vật phẩm) | Rơi `Wolf Fang ×2` + Prompt `[E] Nhặt vật phẩm` (`127 FPS`) |
| :---: | :---: |
| ![Inventory Item Detail](docs/evidence/task010/02_inventory_item_detail.png) | ![Wolf Loot Drop Prompt](docs/evidence/task010/03_wolf_loot_drop_prompt.png) |
| Sau khi nhặt bằng `E` (`Bag 3/30`, `138 FPS`) | Character Status (`C`) + Inventory (`B`) + Skill Hotbar (Không chồng lấn) |
| ![Loot Picked Up Toast](docs/evidence/task010/04_loot_picked_up_toast.png) | ![Inventory Status Hotbar Layout](docs/evidence/task010/06_inventory_status_hotbar_layout.png) |

### Task 011 — Equipment & Character Gear System (6 Slots + Final Stats + Defense + 3D Visual Gear — 35/35 PASS)
| So sánh chỉ số trong Túi Đồ (`ATK 25 → 33 (+8)`) | Bảng Trang Bị (`V`) + Character Status (`C`) đồng bộ `5/6` món |
| :---: | :---: |
| ![Inventory Equip Compare](docs/evidence/task011/02_inventory_equip_compare.png) | ![Equipment Equipped and Status](docs/evidence/task011/04_equipment_equipped_and_status.png) |
| Nhân vật 3D đeo Kiếm, Mũ, Giáp, Găng tay, Giày | Chiến đấu thực tế (`-33 HP` & Defense giảm đòn `-8 HP` — `135 FPS`) |
| ![Character 3D Visual Gear](docs/evidence/task011/05_character_3d_visual_gear.png) | ![Combat With Equipped Gear](docs/evidence/task011/06_combat_with_equipped_gear.png) |

### Task 012 — Quest & Mission System (4 Floor 1 Quests + EventBus + Tracker HUD + Atomic Rewards — 34/34 PASS)
| Hội thoại Aeliana giao & nhận thưởng nhiệm vụ | Săn Forest Wolf cập nhật Quest Tracker HUD (`1/3`) |
| :---: | :---: |
| ![Aeliana Quest 1 Claimable](docs/evidence/task012/03_aeliana_quest1_claimable.png) | ![Quest Tracker Live Progress](docs/evidence/task012/04_quest_tracker_live_progress.png) |
| Nhật Ký Nhiệm Vụ (`J` — `1/4 Xong`, `First Hunt 1/3 ★`) | Character Status (`C`) + Quest Journal (`J` — không chồng lấn) |
| ![Quest Journal Active Progress](docs/evidence/task012/05_quest_journal_active_progress.png) | ![Quest Journal and Status](docs/evidence/task012/06_quest_journal_and_status.png) |

### Task 013 — Dungeon Gameplay & Boss System (`AETHELGARD ANCIENT RUINS` + Boss 3 Phase — 30/30 PASS)
| Bảng vào Dungeon tại Cổng Hầm Ngục (`[E]`) | Area 2 — Hành Lang Đổ Nát (Wave 1 + Crescent Slash) |
| :---: | :---: |
| ![Dungeon Entry Panel](docs/evidence/task013/01_dungeon_entry_panel.png) | ![Corridor Wave 1 Combat](docs/evidence/task013/02_dungeon_corridor_wave1_combat.png) |
| Area 4 — Đấu trường Boss (`ANCIENT RUIN GUARDIAN` Lv.5 Phase 1) | Boss Phase 2 Rampage + Telegraph `Ruin Shockwave` (`105 FPS`) |
| ![Boss Chamber Phase 1](docs/evidence/task013/04_boss_chamber_phase1_hpbar.png) | ![Boss Phase 2 Telegraph](docs/evidence/task013/05_boss_phase2_telegraph_combat.png) |
| Hoàn thành Dungeon & Nhận thưởng nguyên tử (`52s`) | Trở về Overworld `DUNGEON_GATE` (`134 FPS`, `LV 4`, `0` leak) |
| ![Dungeon Complete Reward](docs/evidence/task013/06_dungeon_complete_reward_panel.png) | ![Return To Overworld](docs/evidence/task013/07_return_to_overworld_clean.png) |

### Task 014 — Player Persistence & Database Foundation (PostgreSQL 17.12 + Prisma 6 — 31/31 PASS)
| Đăng ký / Đăng nhập (Chặn 3D World trước Auth) | Chọn & Tạo Nhân vật (Tối đa 4 NV / tài khoản) |
| :---: | :---: |
| ![Register Screen](docs/evidence/task014/01_register_screen.png) | ![Character Select Create](docs/evidence/task014/02_character_select_create.png) |
| Vào Thế giới 3D từ PostgreSQL & Đeo Kiếm (`125 FPS`) | Sau Reload Trình duyệt — Giữ nguyên `Gear 1/6` (`127 FPS`) |
| ![Game World Hydrated](docs/evidence/task014/03_game_world_hydrated_from_pg.png) | ![Reload Persistence Verified](docs/evidence/task014/04_reload_persistence_verified.png) |

### Task 015-A — Client WorldState Rendering & Authority Cutover (Colyseus `WorldState` → Babylon.js — 9/9 + 25/25 + 14/14 PASS)
| Sanctuary Plaza (`ONLINE · 2P`, Remote Player `Aria_6tkw`, `127 FPS`, `0` local sim) | Emerald Outskirts (2 Server Forest Wolves + Target `CHASE · 100/100 HP`, `135 FPS`) |
| :---: | :---: |
| ![Online Authoritative WorldState Synced](docs/evidence/task015a/01_online_authoritative_worldstate_synced.png) | ![Outskirts Server Wolves Rendered](docs/evidence/task015a/02_outskirts_server_wolves_rendered.png) |

### Task 016 — Party & Social System (Max 5 Members, Private Sync, Party Chat & Party Dungeon — 25/25 PASS)
| Popup Lời mời Party (`Aria` mời, đếm ngược `32s`) | Party HUD `3/5` (Leader, HP thật `11/100`, `DEAD`, Menu Kick/Transfer, Party Chat) |
| :---: | :---: |
| ![Party Invitation Popup](docs/evidence/task016/01_party_invitation_popup.png) | ![Party HUD Leader and Chat Live](docs/evidence/task016/02_party_hud_leader_chat_live.png) |

### Task 017 — World Multiplayer Expansion: Map Instance & Zone Transition System (96/96 PASS)
| Triệu tập Di chuyển Party (`floor_01_shared`, `120 FPS`, `584` meshes) | Sau Safe Room Transfer vào `inst_f1_emerald_outskirts_01` (`127 FPS`, `Δmesh=0`, `Gear 1/6`) |
| :---: | :---: |
| ![Cross-Zone Party and Travel Invite](docs/evidence/task017/01_cross_zone_party_and_travel_invite.png) | ![Transferred to Outskirts Instance Live](docs/evidence/task017/02_transferred_to_outskirts_instance_live.png) |

### Task 018 — Persistent MMORPG Guild & Community System (`KeyG`, 35/35 + 96/96 PASS, 98–101 FPS)
| Tổng Quan Guild (`Aether Order · LV.2`, `60/400 EXP`, `101 FPS`) | Danh Sách Thành Viên & Trạng Thái Online/Zone Live từ Server |
| :---: | :---: |
| ![Guild Overview](docs/evidence/task018/01-guild-overview.png) | ![Guild Members Online Presence](docs/evidence/task018/02-guild-members-presence.png) |
| Guild Chat Xuyên Room (`Sanctuary Plaza` ↔ `Emerald Outskirts`) | Quản Lý Cấp Bậc, Chuyển Bang Chủ & Trục Xuất (Server RBAC) |
| ![Guild Cross-Room Chat](docs/evidence/task018/03-guild-chat-crossroom.png) | ![Guild Rank Management](docs/evidence/task018/04-guild-rank-management.png) |
| Nhật Ký Hoạt Động PostgreSQL Audit Log | Tìm Kiếm Guild Công Khai (Không Rò Dữ Liệu Riêng Tư) |
| ![Guild Activity Log](docs/evidence/task018/05-guild-activity-log.png) | ![Guild Public Search](docs/evidence/task018/06-guild-public-search.png) |

### Task 019-A — 3D GLTF/GLB Asset Pipeline Foundation (`/#asset-showcase`, 11/11 PASS, 20× Zone Streaming 0 Leak)
| Asset Showcase Studio (5 GLB thật + PBR Matrix + Sword Socket, `84 FPS`) | Fox Monster `Walk` + Hit Flash / Damage Reaction |
| :---: | :---: |
| ![Asset Showcase Overview](docs/evidence/task019a/01-asset-showcase-overview.png) | ![Showcase Walk and Hit Flash](docs/evidence/task019a/02-showcase-fox-walk-hitflash.png) |
| Benchmark 20× Zone Load/Unload (`avg 1.23ms`, `Zero Leak: PASS`) | Regression Thế Giới Game Floor 1 (`ONLINE`, `123 FPS`, nguyên vẹn 100%) |
| ![Showcase 20x Zone Benchmark](docs/evidence/task019a/04-showcase-20x-zone-benchmark.png) | ![Regression Game World Intact](docs/evidence/task019a/05-regression-game-world-intact.png) |

### Task 019-B — Main Player Anime 3D Character (`/#player-showcase`, `anime_swordsman_player.glb` CC0-1.0, 14/14 PASS)
| Front View — Daylight PBR + Aether Broadsword (`81 FPS`) | Close-Up Anime Face, Aether Eyes & Layered Hair |
| :---: | :---: |
| ![Showcase Front Daylight](docs/evidence/task019b/01-showcase-front-daylight.png) | ![Showcase Close-up Face](docs/evidence/task019b/02-showcase-closeup-face.png) |
| Side View — Đủ 6 Slot Trang Bị + Động Tác Chém `ATTACK` | Dungeon Torchlit PBR + `Pre-Flight 3/3` + `20× 0-Leak PASS` |
| ![Showcase Side 6 Gear Attack](docs/evidence/task019b/04-showcase-side-6gear-attack.png) | ![Showcase Dungeon PBR Bench](docs/evidence/task019b/05-showcase-dungeon-pbr-bench.png) |
| In-Game Floor 1 Sanctuary Plaza (`ONLINE`, `Gear 5/6`, `78 FPS`) | 2-Client Multiplayer: Client B thấy Client A Anime GLB + Trang Bị PG |
| ![In-Game Anime Player Floor 1](docs/evidence/task019b/06-ingame-anime-player-floor1.png) | ![Multiplayer 2 Clients Anime Gear](docs/evidence/task019b/07-multiplayer-2clients-anime-gear.png) |

### Task 019-B-HF / 019-B-HF-A — Multiplayer Equipment, Regression Hotfix & Isolated Evidence (13/13 PASS)
| Multiplayer 6/6 Gear Synced | Reconnect 6/6 Gear Synced |
| :---: | :---: |
| ![Multiplayer 6of6 Gear Synced](docs/evidence/task019b-hf/01-multiplayer-6of6-gear-synced.png) | ![Multiplayer After Reconnect 6of6](docs/evidence/task019b-hf/03-multiplayer-after-reconnect-6of6.png) |

### Task 019-B-P — Character Rendering Performance Optimization
| After — 1 Player | After — 11 Players (Remote LOD + Shadow Budget) |
| :---: | :---: |
| ![After 1 Player](docs/evidence/task019bp/after-01-1player.png) | ![After 11 Players](docs/evidence/task019bp/after-04-11players.png) |

### Task 019-C — NPC, Monster & Boss 3D Asset Integration (7 GLB CC0 1.0 — 13/13 PASS)
| Entity Showcase — Aeliana GLB | Boss — Ancient Ruin Guardian GLB |
| :---: | :---: |
| ![Showcase Aeliana](docs/evidence/task019c/01_showcase_aeliana.png) | ![Showcase Boss Guardian](docs/evidence/task019c/07_showcase_boss_guardian.png) |
| In-Game — Starting City NPCs | In-Game — Outskirts Forest Wolves |
| ![In-Game Starting City NPCs](docs/evidence/task019c/09_ingame_starting_city_npcs.png) | ![In-Game Outskirts Wolves](docs/evidence/task019c/11_ingame_outskirts_wolves.png) |

### Task 019-C-HF — NPC / Monster / Boss Final Regression & Gameplay Hotfix (9/9 PASS, 0 Leak)
| NPC Aeliana — Talk & Quest | Boss Phase 2 — Ruin Shockwave (Multiplayer) |
| :---: | :---: |
| ![NPC Aeliana Talk Quest](docs/evidence/task019c-hf/01_npc_aeliana_talk_quest.png) | ![Boss Phase 2 Shockwave](docs/evidence/task019c-hf/08_boss_phase2_shockwave.png) |
| Boss Phase 3 — Ancient Energy Eruption | Boss Death & Reward |
| ![Boss Phase 3 Eruption](docs/evidence/task019c-hf/09_boss_phase3_eruption.png) | ![Boss Death Reward](docs/evidence/task019c-hf/10_boss_death_reward.png) |

---

## 6. Tài liệu & Báo cáo dự án

- [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) — Task 001: Kiểm tra project & môi trường
- [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md) — Kiến trúc kỹ thuật
- [docs/GAME_DESIGN_DOCUMENT.md](docs/GAME_DESIGN_DOCUMENT.md) — Khung tài liệu thiết kế game
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) — Trạng thái phát triển tổng thể
- [docs/TASK_003_REPORT.md](docs/TASK_003_REPORT.md) — Task 003 / 003-A: Nghiệm thu nền tảng kỹ thuật
- [docs/TASK_004_REPORT.md](docs/TASK_004_REPORT.md) — Task 004: Third-Person Character Controller
- [docs/TASK_005_REPORT.md](docs/TASK_005_REPORT.md) — Task 005: World Environment & Map System
- [docs/TASK_005A_VALIDATION_REPORT.md](docs/TASK_005A_VALIDATION_REPORT.md) — Task 005-A: Kiểm thử bổ sung World System
- [docs/TASK_005B_REPORT.md](docs/TASK_005B_REPORT.md) — Task 005-B: World System Bugfix & Polish
- [docs/TASK_006_REPORT.md](docs/TASK_006_REPORT.md) — Task 006: NPC & Interaction Framework
- [docs/TASK_007_REPORT.md](docs/TASK_007_REPORT.md) — Task 007: Enemy & Combat Framework
- [docs/TASK_008_REPORT.md](docs/TASK_008_REPORT.md) — Task 008: Character Stats & Progression System
- [docs/TASK_009_REPORT.md](docs/TASK_009_REPORT.md) — Task 009: Skill System & Active Abilities
- [docs/TASK_010_REPORT.md](docs/TASK_010_REPORT.md) — Task 010: Inventory & Loot System
- [docs/TASK_011_REPORT.md](docs/TASK_011_REPORT.md) — Task 011: Equipment & Character Gear System
- [docs/TASK_012_REPORT.md](docs/TASK_012_REPORT.md) — Task 012: Quest & Mission System
- [docs/TASK_012A_BUGFIX_REPORT.md](docs/TASK_012A_BUGFIX_REPORT.md) — Task 012-A: Quest Reward Event Isolation (Bugfix)
- [docs/TASK_013_DESIGN.md](docs/TASK_013_DESIGN.md) — Task 013: Tài liệu thiết kế Dungeon & Boss System
- [docs/TASK_013_REPORT.md](docs/TASK_013_REPORT.md) — Task 013: Dungeon Gameplay & Boss System (`AETHELGARD ANCIENT RUINS`)
- [docs/TASK_014_AUDIT.md](docs/TASK_014_AUDIT.md) — Task 014: Audit & Trạng thái PostgreSQL 17.12
- [docs/TASK_014_DESIGN.md](docs/TASK_014_DESIGN.md) — Task 014: Thiết kế Database & Persistence Architecture
- [docs/SECURITY_NOTES.md](docs/SECURITY_NOTES.md) — Task 014: Ghi chú Bảo mật & Chống gian lận
- [docs/TASK_014_REPORT.md](docs/TASK_014_REPORT.md) — Task 014: Player Persistence & Database Foundation (31/31 PASS)
- [docs/TASK_014A_SECURITY_AUDIT.md](docs/TASK_014A_SECURITY_AUDIT.md) — Task 014-A: Kiểm toán bảo mật & phân loại Endpoint Authority
- [docs/TASK_014A_REPORT.md](docs/TASK_014A_REPORT.md) — Task 014-A: Security & Gameplay Authority Hardening (14/14 PASS)
- [docs/TASK_015_AUDIT.md](docs/TASK_015_AUDIT.md) — Task 015: Audit nền tảng Multiplayer & Authority
- [docs/TASK_015_DESIGN.md](docs/TASK_015_DESIGN.md) — Task 015: Kiến trúc Server-Authoritative Multiplayer (20 Hz)
- [docs/TASK_015_REPORT.md](docs/TASK_015_REPORT.md) — Task 015: Server-Authoritative Multiplayer Foundation (25/25 PASS)
- [docs/TASK_015A_AUDIT.md](docs/TASK_015A_AUDIT.md) — Task 015-A: Kiểm toán WorldState Rendering & Local Simulation
- [docs/TASK_015A_DESIGN.md](docs/TASK_015A_DESIGN.md) — Task 015-A: Thiết kế `WorldStateAdapter`, `WorldStateRenderer` & 0-Leak Reconnect
- [docs/TASK_015A_REPORT.md](docs/TASK_015A_REPORT.md) — Task 015-A: Client WorldState Rendering & Authority Cutover (9/9 + 25/25 + 14/14 PASS)
- [docs/TASK_016_AUDIT.md](docs/TASK_016_AUDIT.md) — Task 016: Kiểm toán Multiplayer, Database & UI cho Party System
- [docs/TASK_016_DESIGN.md](docs/TASK_016_DESIGN.md) — Task 016: Thiết kế Party Core, Private Sync, Party Chat & Party Dungeon
- [docs/TASK_016_REPORT.md](docs/TASK_016_REPORT.md) — Task 016: Party & Social System (25/25 + 9/9 + 25/25 + 14/14 PASS)
- [docs/TASK_017_AUDIT.md](docs/TASK_017_AUDIT.md) — Task 017: Kiểm toán World, Zone, Room & Nguy cơ Chuyển vùng
- [docs/TASK_017_DESIGN.md](docs/TASK_017_DESIGN.md) — Task 017: Thiết kế World Hierarchy, MapInstanceManager & Safe Room Transfer 8 Bước
- [docs/TASK_017_REPORT.md](docs/TASK_017_REPORT.md) — Task 017: World Multiplayer Expansion (23/23 + 73/73 regression PASS)
- [docs/TASK_018_AUDIT.md](docs/TASK_018_AUDIT.md) — Task 018: Kiểm toán Persistence, Auth, Cross-Room & Nguy cơ Disconnect cho Guild
- [docs/TASK_018_DESIGN.md](docs/TASK_018_DESIGN.md) — Task 018: Thiết kế Prisma Guild Schema, 4-Tier RBAC, Realtime Cross-Room Chat & 9 Màn hình UI
- [docs/TASK_018_REPORT.md](docs/TASK_018_REPORT.md) — Task 018: Persistent MMORPG Guild & Community System (35/35 + 96/96 regression PASS)
- [docs/TASK_019A_AUDIT.md](docs/TASK_019A_AUDIT.md) — Task 019-A: Kiểm toán hiện trạng hệ thống 3D Asset & Procedural Meshes
- [docs/TASK_019A_DESIGN.md](docs/TASK_019A_DESIGN.md) — Task 019-A: Kiến trúc 3D GLTF/GLB Asset Pipeline, Skeleton Mapping & Zone Streaming
- [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md) — Task 019-A: Danh sách Asset 3D thực tế, Giấy phép CC0/CC-BY-4.0 & Danh mục còn thiếu
- [docs/TASK_019A_REPORT.md](docs/TASK_019A_REPORT.md) — Task 019-A: 3D Asset Pipeline Foundation (11/11 + 20× Zone 0-Leak + Regression PASS)
- [docs/TASK_019B_AUDIT.md](docs/TASK_019B_AUDIT.md) — Task 019-B: Kiểm toán 3 lỗi Pre-Flight, Skeleton, Equipment & Tuyển chọn Asset CC0
- [docs/TASK_019B_DESIGN.md](docs/TASK_019B_DESIGN.md) — Task 019-B: Thiết kế `anime_swordsman_player.glb`, 11 Skeletal Clips, 6 Equipment Slots & Multiplayer Visual Sync
- [docs/TASK_019B_REPORT.md](docs/TASK_019B_REPORT.md) — Task 019-B: Main Player Anime 3D Character (14/14 + 3/3 Pre-Flight + 20× 0-Leak + 2-Client Multiplayer PASS)
- [docs/TASK_019B_HF_AUDIT.md](docs/TASK_019B_HF_AUDIT.md) — Task 019-B-HF: Audit Multiplayer Equipment Sync & Test Isolation
- [docs/TASK_019B_HF_REPORT.md](docs/TASK_019B_HF_REPORT.md) — Task 019-B-HF / 019-B-HF-A: Multiplayer Equipment & Isolated Evidence (13/13 PASS)
- [docs/TASK_019BP_AUDIT.md](docs/TASK_019BP_AUDIT.md) — Task 019-B-P: Performance Audit nhân vật Anime 3D
- [docs/TASK_019BP_DESIGN.md](docs/TASK_019BP_DESIGN.md) — Task 019-B-P: Thiết kế Remote Player LOD, Animation Stepping & Shadow Budget
- [docs/TASK_019BP_REPORT.md](docs/TASK_019BP_REPORT.md) — Task 019-B-P: Character Rendering Performance Optimization
- [docs/TASK_019C_AUDIT.md](docs/TASK_019C_AUDIT.md) — Task 019-C: Audit NPC/Monster/Boss procedural & asset hiện có
- [docs/TASK_019C_DESIGN.md](docs/TASK_019C_DESIGN.md) — Task 019-C: Thiết kế tích hợp 7 GLB Anime Fantasy cho NPC, Quái & Boss
- [docs/TASK_019C_REPORT.md](docs/TASK_019C_REPORT.md) — Task 019-C: NPC, Monster & Boss 3D Asset Integration (13/13 PASS)
- [docs/TASK_019C_HF_AUDIT.md](docs/TASK_019C_HF_AUDIT.md) — Task 019-C-HF: Audit legacy cache assertions & gameplay regression
- [docs/TASK_019C_HF_DESIGN.md](docs/TASK_019C_HF_DESIGN.md) — Task 019-C-HF: Thiết kế cache invariant, frustum culling & shadow cleanup
- [docs/TASK_019C_HF_REPORT.md](docs/TASK_019C_HF_REPORT.md) — Task 019-C-HF: NPC / Monster / Boss Final Regression & Gameplay Hotfix (9/9 PASS)
- [docs/TASK_019D_PRE_REPORT.md](docs/TASK_019D_PRE_REPORT.md) — Task 019-D-PRE: 100-Floor World Design Foundation (chờ nghiệm thu)
- [docs/world/WORLD_BIBLE.md](docs/world/WORLD_BIBLE.md) — World Bible 100 Floor (10 Region, 10 Sigil, First Architects, The Unmaking)
- [docs/world/FLOOR_REGISTRY.md](docs/world/FLOOR_REGISTRY.md) — Danh mục 100 Floor × 28 trường bản sắc
- [docs/world/CITY_DESIGN_STANDARD.md](docs/world/CITY_DESIGN_STANDARD.md) — Tiêu chuẩn thành phố MASSIVE (12 hệ thống)
- [docs/world/INSTANCE_WORLD_ARCHITECTURE.md](docs/world/INSTANCE_WORLD_ARCHITECTURE.md) — Kiến trúc thế giới INSTANCE & tích hợp Task 017
- [docs/world/FLOOR_001_AETHELGARD_DESIGN.md](docs/world/FLOOR_001_AETHELGARD_DESIGN.md) — Bản thiết kế chi tiết Floor 1 (vertical slice)
- [docs/world/REGION_PROGRESSION.md](docs/world/REGION_PROGRESSION.md) — 10 Region arc, 10 cột mốc & mạch truyện tới Floor 100
- [docs/world/WORLD_ART_DIRECTION.md](docs/world/WORLD_ART_DIRECTION.md) — Art direction Anime Fantasy + Dark Fantasy + SAO-inspired & giới hạn hiệu năng
