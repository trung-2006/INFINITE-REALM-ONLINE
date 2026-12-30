# TASK 019-C — NPC, MONSTER & BOSS 3D ASSET INTEGRATION REPORT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thành:** 2026-12-30
- **Baseline Commit:** `a234e8ccbf7291086136901a6ef5462b0e109035` (`perf(character): optimize remote anime player rendering`)
- **Phạm vi:** Thay thế toàn bộ 3 NPC, 3 nhóm Quái vật và 1 Dungeon Boss từ procedural mesh sang **7 model 3D GLB/GLTF độc lập, hợp pháp (100% CC0 1.0)** có skeleton & skeletal animation thực tế, tích hợp đầy đủ vào Gameplay, Multiplayer Server Authority (`WorldStateRenderer`), LOD, Shadow Budget và `/#entity-showcase`.

---

## 1. Danh sách 7 Model 3D Production đã tích hợp (100% CC0 1.0)

Tất cả 7 file `.glb` được build tái lặp bằng [scripts/build-task019c-entity-glbs.mjs](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/build-task019c-entity-glbs.mjs) & [scripts/process-task019c-textures.ps1](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/process-task019c-textures.ps1) và đăng ký đồng bộ trong [AssetManifest.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/config/AssetManifest.ts) + [manifest.json](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/public/assets/manifest.json) (version `1.2.0`).

| # | Entity | Asset ID | File Path | Kích thước | Triangles | Bones | Animation Clips Thực Tế | Giấy phép |
| --- | --- | --- | --- | :---: | :---: | :---: | --- | :---: |
| 1 | **Aeliana** (Guide NPC) | `npc_aeliana_guide` | `assets/npcs/npc_aeliana_guide.glb` | `6,102.3 KB` | `27,068` | `119` | `IDLE`, `WALK`, `TALK`, `GESTURE`, `INTERACT` | **CC0 1.0** |
| 2 | **Blacksmith** (NPC) | `npc_blacksmith` | `assets/npcs/npc_blacksmith.glb` | `488.6 KB` | `4,397` | `41` | `IDLE`, `WALK`, `TALK`, `GESTURE`, `INTERACT` | **CC0 1.0** |
| 3 | **Scholar** (NPC) | `npc_scholar` | `assets/npcs/npc_scholar.glb` | `481.4 KB` | `5,241` | `41` | `IDLE`, `WALK`, `TALK`, `GESTURE`, `INTERACT` | **CC0 1.0** |
| 4 | **Forest Wolf** (Monster A) | `monster_forest_wolf` | `assets/monsters/monster_forest_wolf.glb` | `371.2 KB` | `1,962` | `51` (`52` Babylon) | `IDLE`, `WALK`, `RUN`, `ATTACK`, `HURT`, `DEATH` | **CC0 1.0** |
| 5 | **Skeleton Warrior** (Monster B) | `monster_skeleton_warrior` | `assets/monsters/monster_skeleton_warrior.glb` | `692.8 KB` | `7,017` | `41` | `IDLE`, `WALK`, `RUN`, `ATTACK`, `HURT`, `DEATH` | **CC0 1.0** |
| 6 | **Elite Skeleton** (Monster C) | `monster_elite_skeleton` | `assets/monsters/monster_elite_skeleton.glb` | `670.0 KB` | `6,107` | `41` | `IDLE`, `WALK`, `RUN`, `ATTACK`, `HURT`, `DEATH` | **CC0 1.0** |
| 7 | **Ancient Ruin Guardian** (Boss) | `boss_ancient_ruin_guardian` | `assets/bosses/boss_ancient_ruin_guardian.glb` | `810.4 KB` | `5,544` | `41` | `IDLE`, `WALK`, `RUN`, `ATTACK`, `HEAVY_ATTACK`, `SKILL`, `HURT`, `DEATH`, `PHASE_2`, `PHASE_3` | **CC0 1.0** |

> Chi tiết URL gốc, tác giả, attribution và lịch sử chỉnh sửa cho toàn bộ 13 file `.glb` nằm trong [docs/ASSET_LICENSES.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/ASSET_LICENSES.md).

---

## 2. Kiến trúc kỹ thuật & Các lỗi quan trọng đã phát hiện và xử lý

1. **Sửa 2 bug cốt lõi trong [GltfEntityModel.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/adapters/GltfEntityModel.ts):**
   - **Shared Material Isolation (`TC08 PASS`):** Thay thế việc sửa trực tiếp `mat.emissiveColor` (làm mọi quái cùng `ModelCache` nhấp nháy đỏ theo nhau) bằng cơ chế per-mesh `mesh.renderOverlay` / `overlayColor` / `overlayAlpha` có lưu & khôi phục trạng thái gốc khi tắt/dispose.
   - **Animation & LOD Ticking:** Gọi `this.animationManager.update(dt)` mỗi frame trên cả `GltfNpcModel` và `GltfEnemyModel`, bổ sung `setLodAnimationConfig(paused, stepIntervalSec)`, `setLodVisible(visible)` và `triggerActionAnimation("HEAVY_ATTACK" | "SKILL" | "PHASE_2" | "PHASE_3")`.
   - **Elite & Boss Aura VFX:** Gắn vòng hào quang Elite (`auraKind: "elite"`) cho Elite Skeleton và vòng năng lượng + tinh thể cổ ngữ lơ lửng trên mũ trụ (`auraKind: "boss"`) đổi màu Cyan → Amber → Crimson theo 3 Phase của Boss (dispose sạch 0 leak).
2. **Sửa lỗi skinning `FBX2glTF v0.9.7` trên Quaternius Wolf:**
   - Khi kiểm tra trực quan ảnh chụp showcase lần đầu, phát hiện 2 gai polygon từ khớp chân IK do `skins[0].skeleton` bị gán nhầm vào `node 2 (Body)` thay vì nút cha chung `node 1 (AnimalArmature, scale 100)`. Chỉnh `skins[0].skeleton = 1` trong `build-task019c-entity-glbs.mjs` đã loại bỏ 100% lỗi skinning (đã xác nhận qua ảnh `04_showcase_forest_wolf.png`).
3. **Tỉa Animation Clips & Gắn vũ khí chuẩn vào Hand Sockets:**
   - Cắt giảm `76–95` clips dư thừa của KayKit xuống `5–10` clips thực chiến mỗi model → dung lượng mỗi file chỉ `~480–810 KB`, tránh tạo hàng trăm `AnimationGroup` rác khi spawn 10+ quái.
   - Gắn trực tiếp `Skeleton_Blade` + `Skeleton_Shield_Large_A` vào `handslot.r/l` của Skeleton Warrior và `Skeleton_Staff` vào `handslot.r` của Elite Skeleton (dùng chung material atlas `skeleton`, 0 extra texture).
4. **Tích hợp Gameplay, Multiplayer Authority, LOD & Shadow Budget:**
   - **NPC (`NPCManager.ts`, `NPCEntity.ts`):** Giữ nguyên toàn bộ ID, vị trí, hội thoại & nhiệm vụ (Aeliana, Blacksmith, Scholar); nâng cấp async từ procedural fallback sang `GltfNpcModel` với LOD 4 bậc (`NEAR`/`MID`/`FAR`/`CULLED`) + `CharacterShadowBudgetManager` (`maxRemoteShadowCasters: 2`).
   - **Enemy & Boss Offline + Online (`EnemyManager.ts`, `EnemyEntity.ts`, `WorldStateRenderer.ts`, `BossAI.ts`, `GameEngine.ts`):** Khi ONLINE, `WorldStateRenderer` giữ nguyên Server Authority 100%, nâng cấp async từng entity sang `GltfEnemyModel` (có guard chống race condition khi despawn/disconnect), áp dụng LOD + Shadow Budget (`maxRemoteShadowCasters: 4`) cho quái thường và **giữ chất lượng animation + shadow ưu tiên đầy đủ cho Boss**.
   - **Procedural fallback được bảo toàn:** Không xóa `NPCModelFactory` hay `EnemyModelFactory` — hệ thống vẫn hiển thị an toàn nếu tải GLB thất bại.
5. **Trang `/#entity-showcase` ([EntityShowcaseScene.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/showcase/EntityShowcaseScene.ts), [EntityShowcaseView.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/components/EntityShowcaseView.tsx), [App.tsx](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/App.tsx)):**
   - Xem đầy đủ 7 thực thể, camera xoay 360° + preset Front/Back/Left/Right/Turntable, chọn tất cả Animation Clips thực tế, bật/tắt Wireframe, `SkeletonViewer`, Bounding Box, Daylight/Dungeon PBR, Hit Flash, Boss Phase 1/2/3 và bảng thông số sống (Triangles, Bones, Materials, Textures, Draw Calls, License).

---

## 3. Kết quả Benchmark Hiệu năng (Chrome GPU D3D11 — RTX 3050)

Nguồn dữ liệu thực đo: [docs/evidence/task019c/benchmark-task019c.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/benchmark-task019c.json) (lần chạy `verify-task019c-entities.mjs` 13/13 PASS).

| Kịch bản Benchmark | Thực thể | Load Time | Avg FPS | Min FPS | Draw Calls | Meshes | Materials | Textures | Skeletons | AnimGroups | JS Heap | Cleanup Delta (Mesh/Mat/Tex/Skel/Anim) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. 3 NPC** (`Aeliana + Blacksmith + Scholar`) | `3` | `37 ms` | **`128.9`** | `76.4` | `61` | `37` | `27` | `12` | `3` | `15` | `228.58 MB` | **`0 / 0 / 0 / 0 / 0`** |
| **2. 10 Forest Wolves** | `10` | `42 ms` | **`143.1`** | `120.1` | `58` | `52` | `27` | `19` | `10` | `60` | `249.10 MB` | **`0 / 0 / 0 / 0 / 0`** |
| **3. 10 Skeleton Warriors** | `10` | `65 ms` | **`122.7`** | `87.9` | `134` | `132` | `27` | `19` | `10` | `60` | `253.17 MB` | **`0 / 0 / 0 / 0 / 0`** |
| **4. 1 Boss** (`Ancient Ruin Guardian`) | `1` | `9 ms` | **`129.1`** | `114.4` | `24` | `15` | `28` | `10` | `1` | `10` | `263.39 MB` | **`0 / 0 / 0 / 0 / 0`** |
| **5. Mixed Arena** (`3 NPC + 10 Monsters + 1 Boss`) | `14` | `85 ms` | **`114.9`** | `65.1` | `162` | `146` | `30` | `23` | `14` | `85` | `274.89 MB` | **`0 / 0 / 0 / 0 / 0`** |

- **Đánh giá:** Toàn bộ 5 kịch bản đạt **114.9 – 143.1 FPS** (tối thiểu `65.1 FPS` ở cảnh hỗn hợp 14 thực thể có skeleton animation), thời gian load `9 – 85 ms`, **0 resource leak** sau dọn dẹp trên cả 5 thông số.

---

## 4. Kết quả Kiểm thử & Regression (Trung thực, Không sửa Assertion cũ)

| Bộ kiểm thử | Kết quả | Chi tiết & Ghi chú trung thực | Log bằng chứng |
| --- | :---: | --- | --- |
| **Task 019-C Entities & Benchmarks (`verify-task019c-entities.mjs`)** | **13/13 PASS** | 7/7 GLB Showcase, Hit-Flash isolation PASS, 5/5 GPU Benchmark (0 leak), Starting City 3 GLB NPCs + Aeliana Dialogue/Quest PASS, Outskirts 3 Server Forest Wolf GLBs PASS, Dungeon Wave 1 Skeleton Warrior + Dungeon Wolf GLBs PASS, `0` console/page errors | [verify-task019c.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/verify-task019c.log), [task019c-results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/task019c-results.json) |
| **5/5 Workspace Typecheck & Production Build** | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` đều `EXIT=0` (`tsc --noEmit` + `vite build` 2.18s) | [typecheck_all.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/typecheck_all.log), [build_all.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/build_all.log) |
| **Task 019-A Asset Pipeline (`verify-task019a-assets.mjs`)** | **11/11 PASS** | 12/12 asset dirs, 13/13 GLB files match `manifest.json`, 20x streaming benchmark `0` leaks, `0` console/page errors | [regress_task019a.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/regress_task019a.log) |
| **Task 015-A WorldState & 20x Reconnect (`verify-task015a-worldstate.mjs`)** | **9/9 PASS** | Server Authority 100%, Dungeon/Boss sync PASS, **`20/20` reconnects `meshes 461->461 (delta=0), materials 136->136 (delta=0)`**, `0` console/page errors | [regress_task015a.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/regress_task015a.log) |
| **Task 019-B Main Player (`verify-task019b-character.mjs`)** | **13/14 PASS** *(1 legacy constant)* | **B01–B11, B13–B14 PASS**. Riêng **B12** kiểm tra chức năng Multiplayer 100% đạt (`model=gltf`, `gear=5 slots`, `pos=(1.893,-1.1)`, `0` lỗi), nhưng assertion cũ từ Task 019-B cứng `cachedContainers <= 2` (lúc chưa có 4 GLB NPC/Wolf mới trên Floor 1) nay nhận `cachedContainers = 6` (gồm Player + Weapon + Aeliana + Blacksmith + Scholar + Forest Wolf dùng chung cho 9 instance). **Giữ nguyên assertion cũ không sửa.** | [regress_task019b.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/regress_task019b.log) |
| **Task 019-B-HF Multiplayer Equipment (`verify-task019b-hf.mjs`)** | **12/13 PASS** *(1 legacy constant)* | **HF00–HF10, HF12 PASS** (`globalPlayers=0`, rate limit tách bucket, 6/6 gear sync + reconnect PG, `0` errors). Riêng **HF11** đạt **87 FPS** với 5 Remote Players + 3 NPC + 3 Wolves và **0 leak** (`445/445` meshes, `139/139` mats, `25/25` tex, `7/7` skel, `44/44` anims), chỉ vượt đúng hằng số cũ `containers <= 2` (nay `= 6` container hợp lệ trên Floor 1). **Giữ nguyên assertion cũ không sửa.** | [regress_task019bhf.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/regress_task019bhf.log) |
| **Task 019-B-P LOD & Shadow Budget (`verify-task019bp-lod.mjs`)** | **5/6 PASS** *(1 legacy constant)* | **LP01–LP02, LP04–LP06 PASS** (ContainerMeshOptimizer `132→15`, 4 bậc LOD, Shadow Budget `2/2`, Shared Equipment Pool `0` leaks, `0` errors). Riêng **LP03** khôi phục `CULLED -> NEAR` & trang bị thành công 100%, chỉ vượt đúng hằng số cũ `cachedContainers <= 2` (nay `= 6`). **Giữ nguyên assertion cũ không sửa.** | [regress_task019bp.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/regress_task019bp.log) |

---

## 5. Bằng chứng Hình ảnh (`docs/evidence/task019c/`)

- **7 Model trong `/#entity-showcase`:**
  - [01_showcase_aeliana.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/01_showcase_aeliana.png) — Aeliana (VRoid Anime Female, 1K PBR, `GESTURE` wave, `144 FPS`)
  - [02_showcase_blacksmith.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/02_showcase_blacksmith.png) — Blacksmith (Forge craftsman + axe, `144 FPS`)
  - [03_showcase_scholar.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/03_showcase_scholar.png) — Scholar (Open spellbook + arcane staff + wizard hat, `144 FPS`)
  - [04_showcase_forest_wolf.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/04_showcase_forest_wolf.png) — Forest Wolf (51-bone quadruped canine rig, `RUN` gallop sau khi vá skeleton bug, `127 FPS`)
  - [05_showcase_skeleton_warrior.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/05_showcase_skeleton_warrior.png) — Skeleton Warrior (Horned helm, cyan eyes, blade + large shield, `103 FPS`)
  - [06_showcase_elite_skeleton.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/06_showcase_elite_skeleton.png) — Elite Skeleton (Distinct skull-mage silhouette, ivory skull, abyssal violet robes, bone staff + elite aura ring, `117 FPS`)
  - [07_showcase_boss_guardian.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/07_showcase_boss_guardian.png) — Ancient Ruin Guardian Boss (Weathered stone/bronze armor, 2H greatsword + spiked shield + floating crown core, `123 FPS`)
  - [08_showcase_boss_phase3_skeleton.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/08_showcase_boss_phase3_skeleton.png) — Boss Phase 3 Crimson + Babylon `SkeletonViewer` + Dungeon PBR Lighting
  - [08b_benchmark_mixed_arena.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/08b_benchmark_mixed_arena.png) — Mixed Arena 14 thực thể (3 NPC + 4 Wolves + 4 Skeleton Warriors + 2 Elite Skeletons + 1 Boss)
- **Gameplay Thực Tế Floor 1 & Dungeon (ONLINE Server-Authoritative):**
  - [09_ingame_starting_city_npcs.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/09_ingame_starting_city_npcs.png) — Player đối diện Aeliana GLB tại Sanctuary Plaza (`[E] Tương tác`)
  - [10_ingame_aeliana_dialogue.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/10_ingame_aeliana_dialogue.png) — Aeliana chuyển animation `TALK` khi mở hội thoại & 3 nhiệm vụ Floor 1 (`95 FPS`)
  - [12_ingame_dungeon_wave1_glbs.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c/12_ingame_dungeon_wave1_glbs.png) — Aethelgard Ancient Ruins Wave 1: 2 Dungeon Wolves GLB + 1 Skeleton Warrior GLB đồng bộ từ Colyseus (`107 FPS`)

---

## 6. Giới hạn trung thực & Đề xuất cho Task tiếp theo

1. **Khác biệt tỷ lệ nghệ thuật giữa VRoid và KayKit:** Aeliana (VRoid Anime proportions giống Main Player) có tỷ lệ anime thanh mảnh, trong khi Blacksmith, Scholar, Skeleton và Boss sử dụng bộ KayKit CC0 stylized chibi-knight (tỷ lệ đầu to, rõ nét silhouette ở góc nhìn MMORPG từ xa). Nếu Game Director muốn thống nhất 100% tỷ lệ anime tall-body cho Blacksmith/Scholar/Boss ở phase Art Polish sau này, toàn bộ adapter `GltfNpcModel` / `GltfEnemyModel` và `AssetManifest` đã sẵn sàng hot-swap file `.glb` mà không cần sửa code gameplay.
2. **Legacy regression threshold `cachedContainers <= 2`:** Ba bài test cũ (`B12`, `HF11`, `LP03`) được viết khi Floor 1 chỉ có 2 GLB (Player + Weapon). Nếu Game Director cho phép ở bản bảo trì test sau, có thể nâng các assertion này sang kiểm tra `cacheHits >= expected` hoặc per-asset `refCount` thay vì đếm tổng container toàn bản đồ.
3. **Chưa thay kiến trúc & môi trường Floor 1:** Đúng phạm vi Task 019-C, bản đồ thành phố/cây cối/hầm ngục giữ nguyên; sẵn sàng cho **Task 019-D (Environment & World Visual Upgrade)** sau khi Game Director nghiệm thu Task 019-C.
