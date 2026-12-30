# TASK 019-C — TECHNICAL DESIGN (NPC, MONSTER & BOSS 3D ASSET INTEGRATION)

- **Ngày thiết kế:** 2026-12-30
- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline Commit:** `a234e8ccbf7291086136901a6ef5462b0e109035`
- **Tham chiếu Audit:** [TASK_019C_AUDIT.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/TASK_019C_AUDIT.md)

---

## 1. Bảy Model 3D Production (100% CC0 1.0 Public Domain, 7 Silhouette Độc Lập)

Không sử dụng chung một model đổi màu, không dùng primitive proxy, không dùng Fox placeholder của Task 019-A. Mỗi asset được đóng gói tái lặp bằng `scripts/build-task019c-entity-glbs.mjs`:

| # | Entity | Manifest ID | File Path (`apps/web/public/`) | Nguồn CC0 1.0 đã xác minh | Tối ưu & Tùy biến | Animation Clips Thực Tế |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Aeliana** (Guide NPC) | `npc_aeliana_guide` | `assets/npcs/npc_aeliana_guide.glb` | Pixiv VRoid Sample `HairSample_Female.vrm` (`meta.licenseName = "CC0"`) | Strip morph bloat, downscale 1K PBR, tạo trang phục Hướng Dẫn Viên Emerald/Ivory/Gold + tóc anime | `IDLE`, `WALK`, `TALK`, `GESTURE`, `INTERACT` (5 clips skeletal bake trên `J_Bip_*`) |
| 2 | **Blacksmith** (NPC) | `npc_blacksmith` | `assets/npcs/npc_blacksmith.glb` | KayKit Character Pack: Adventurers 1.0 (`Barbarian.glb`, `CC0 1.0`) | Gỡ trùng lặp prop tay (`1H_Axe_Offhand`, `Shield`, `2H_Axe`, `Mug`, `Hat`), giữ búa/rìu rèn tay phải + tạo bảng màu Thợ Rèn Lò Lửa (nâu da/than/đồng), tỉa từ 76 → 5 clips | `IDLE` (`Idle`), `WALK` (`Walking_A`), `TALK` (`Use_Item`), `GESTURE` (`Cheer`), `INTERACT` (`Interact`) |
| 3 | **Scholar** (NPC) | `npc_scholar` | `assets/npcs/npc_scholar.glb` | KayKit Character Pack: Adventurers 1.0 (`Mage.glb`, `CC0 1.0`) | Gỡ trùng lặp prop (`Spellbook` đóng, `1H_Wand`), giữ **`Spellbook_open`** tay trái + **`2H_Staff`** tay phải + mũ/áo choàng Học Giả, tỉa từ 76 → 5 clips | `IDLE` (`Idle`), `WALK` (`Walking_A`), `TALK` (`Spellcasting`), `GESTURE` (`Cheer`), `INTERACT` (`Interact`) |
| 4 | **Forest Wolf** (Monster A) | `monster_forest_wolf` | `assets/monsters/monster_forest_wolf.glb` | Quaternius Ultimate Animated Animals (`Wolf.glb`, `CC0 1.0`) | Rig chó sói 4 chân 51 xương (KHÔNG phải Fox!), chuẩn hóa scale/facing, tỉa giữ 6 clips thực chiến | `IDLE` (`AnimalArmature|Idle`), `WALK` (`AnimalArmature|Walk`), `RUN` (`AnimalArmature|Gallop`), `ATTACK` (`AnimalArmature|Attack`), `HURT` (`AnimalArmature|Idle_HitReact_Left`), `DEAD` (`AnimalArmature|Death`) |
| 5 | **Skeleton Warrior** (Monster B) | `monster_skeleton_warrior` | `assets/monsters/monster_skeleton_warrior.glb` | KayKit Character Pack: Skeletons 1.0 (`Skeleton_Warrior.glb` + `Skeleton_Blade.gltf` + `Skeleton_Shield_Large_A.gltf`, `CC0 1.0`) | Gắn trực tiếp kiếm xương vào `handslot.r` và khiên lớn vào `handslot.l`, tỉa từ 95 → 6 clips | `IDLE` (`Idle_Combat`), `WALK` (`Walking_D_Skeletons`), `RUN` (`Running_A`), `ATTACK` (`1H_Melee_Attack_Slice_Diagonal`), `HURT` (`Hit_A`), `DEAD` (`Death_A`) |
| 6 | **Elite Skeleton** (Monster C) | `monster_elite_skeleton` | `assets/monsters/monster_elite_skeleton.glb` | KayKit Character Pack: Skeletons 1.0 (`Skeleton_Mage.glb` + `Skeleton_Staff.gltf`, `CC0 1.0`) | Model hình học hoàn toàn khác `Skeleton_Warrior` (mũ chóp, đầu lâu, áo choàng cốt pháp sư), gắn quyền trượng `Skeleton_Staff` vào `handslot.r`, phối màu Đỏ Tím Cổ Đại + vòng hào quang Elite | `IDLE` (`Idle_Combat`), `WALK` (`Walking_B`), `RUN` (`Running_B`), `ATTACK` (`Spellcast_Shoot`), `HURT` (`Hit_B`), `DEAD` (`Death_B`) |
| 7 | **Ancient Ruin Guardian** (Boss) | `boss_ancient_ruin_guardian` | `assets/bosses/boss_ancient_ruin_guardian.glb` | KayKit Character Pack: Adventurers 1.0 (`Knight.glb`, `CC0 1.0`) | Gỡ 5 prop chồng lấn, giữ **`2H_Sword`** (đại kiếm) + **`Spike_Shield`** + **`Knight_Helmet`** + **`Knight_Cape`**, restyle texture 1K thành Đá Cổ/Đồng Xanh/Hào Quang Cổ Ngữ + lõi năng lượng Boss, scale khổng lồ (~3.4m), tỉa từ 76 → 9 clips | `IDLE` (`2H_Melee_Idle`), `WALK` (`Walking_C`), `RUN` (`Running_A`), `ATTACK` (`2H_Melee_Attack_Slice`), `HEAVY_ATTACK` (`2H_Melee_Attack_Chop`), `SKILL` (`2H_Melee_Attack_Spin`), `HURT` (`Hit_A`), `DEAD` (`Death_B`), `PHASE_2` (`Spellcast_Raise`), `PHASE_3` (`Cheer`) |

### Mapping Preset Gameplay -> Asset ID (Giữ nguyên 100% ID & Cân Bằng Server/Quest/Dungeon)
- NPC:
  - `aeliana_guide` (`npc_aethelgard_guide_001`) -> `npc_aeliana_guide`
  - `blacksmith` (`npc_blacksmith`) -> `npc_blacksmith`
  - `scholar` (`npc_scholar`) -> `npc_scholar`
- Enemy & Boss (`EnemyVisualPreset`):
  - `forest_wolf`, `dungeon_wolf` -> `monster_forest_wolf` (biến thể `dungeon_wolf` dùng scale 1.08 + subtle dark-violet overlay phân biệt mà không tạo duplicate container)
  - `skeleton_guard`, `skeleton_warrior` -> `monster_skeleton_warrior`
  - `ancient_guardian_elite`, `elite_skeleton` -> `monster_elite_skeleton` (kèm vòng hào quang Elite VFX)
  - `ancient_ruin_guardian_boss` -> `boss_ancient_ruin_guardian` (kèm Boss Phase Aura Core đổi màu theo Phase 1 / 2 / 3)

---

## 2. Sửa Lỗi `GltfEntityModel.ts` & Mở Rộng `AnimationAssetManager`

1. **`CanonicalAnimationState` & `AnimationAssetManager.ts`:**
   - Thêm các state tùy chọn: `TALK`, `GESTURE`, `INTERACT`, `HEAVY_ATTACK`, `PHASE_2`, `PHASE_3`.
   - Bổ sung alias `"death"` cho `DEAD`, giữ tương thích ngược 100% với Task 019-A & 019-B.
2. **`GltfEntityVisualBase`, `GltfNpcModel`, `GltfEnemyModel` (`GltfEntityModel.ts`):**
   - **Sửa Shared Material Mutation Bug:** `setHitFlash()` dùng per-mesh `mesh.renderOverlay`, `mesh.overlayColor`, `mesh.overlayAlpha` (lưu trạng thái gốc, khôi phục khi tắt/dispose). Tuyệt đối không sửa `mat.emissiveColor` của shared material!
   - **Boss Phase Visual (`setPhaseTint(1|2|3)`):** Dùng per-mesh `renderOverlay` nhẹ kết hợp một vòng/lõi năng lượng cục bộ (`bossPhaseAuraMesh`) gắn trên `visualRoot`, đổi màu Cyan (Phase 1) -> Amber/Orange (Phase 2) -> Crimson/Violet (Phase 3), phát clip `PHASE_2` / `PHASE_3` khi chuyển giai đoạn và dispose sạch khi hủy.
   - **Tick `animationManager.update(dt)`:** Cả `GltfNpcModel.updateIdle()` và `GltfEnemyModel.updateAnimation()` đều gọi `this.animationManager.update(dt)` mỗi frame để crossfade và stepped LOD hoạt động chính xác.
   - **LOD hooks:** Bổ sung `setLodAnimationConfig(paused: boolean, stepIntervalSec: number)` và `setLodVisible(visible: boolean)` dùng chung với `RemoteCharacterLOD`.
   - **Chống reset animation khi nhận snapshot trùng:** Không gọi `playState` lại khi `state === this.lastAiState` (chỉ cập nhật speed nếu cần).

---

## 3. Tích Hợp Gameplay, Multiplayer Authority, LOD & Shadow Budget

1. **NPC System (`NPCManager.ts` & `NPCEntity.ts`):**
   - `NPCManager` nhận `assetLoader?: AssetLoader` và khởi tạo `CharacterShadowBudgetManager` riêng cho NPC (`maxRemoteShadowCasters: 2`, `maxShadowDistanceMeters: 18`).
   - `NPCEntity.attachModel()` gỡ shadow casters của model procedural cũ trước khi `dispose()` và gắn `GltfNpcModel` khi tải xong (có `disposed` guard).
   - `NPCManager.update()` đánh giá LOD (`evaluateRemoteLODTier`) theo khoảng cách đến Player + camera frustum: NEAR full anim, MID 24 Hz, FAR 10 Hz, CULLED pause anim & ẩn nameplate.
   - Khi Player mở hội thoại (`TALKING`): NPC quay mặt tự nhiên và chuyển sang animation `TALK` / `GESTURE` (trở lại `IDLE` khi đóng hội thoại).
2. **Offline Enemy & Boss (`EnemyManager.ts` & `EnemyEntity.ts`):**
   - Bổ sung `EnemyEntity.attachModel(nextModel: IEnemyModel)` có cleanup shadow caster cũ.
   - `EnemyManager` nhận `assetLoader?: AssetLoader`, tự động nâng cấp async từ procedural fallback sang `GltfEnemyModel` cho Overworld & Dungeon offline.
3. **Multiplayer Server-Authoritative Renderer (`WorldStateRenderer.ts`):**
   - Lưu `this.assetLoader = assetLoader`, tạo `monsterShadowBudget = new CharacterShadowBudgetManager(shadowGenerator, { maxRemoteShadowCasters: 4, maxShadowDistanceMeters: 20 })`.
   - `createRenderedEnemy()` tạo ngay procedural fallback (0 frame trễ), gọi async `GltfEnemyModel.create()` với `disposed` + `modelGeneration` guard; khi xong swap sạch sẽ không tạo duplicate entity.
   - `update()` áp dụng LOD (`evaluateRemoteLODTier`) cho quái thường (`!e.isBoss`); **riêng Boss (`e.isBoss`) luôn giữ full animation & shadow caster ưu tiên** trong Boss Arena.
   - Hỗ trợ trigger clip `SKILL` / `HEAVY_ATTACK` khi nhận `BOSS_TELEGRAPH` và `PHASE_2` / `PHASE_3` khi `bossPhase` đổi.
   - Khi entity despawn / đổi instance / disconnect / reconnect 20 lần: thu hồi shadow budget, dispose hoàn toàn 0 leak.

---

## 4. `/#entity-showcase` Interactive Viewer

- Route hash mới `#entity-showcase` trong `App.tsx` (bên cạnh `#asset-showcase` và `#character-showcase`).
- Component `apps/web/src/components/EntityShowcaseView.tsx` + Babylon scene `apps/web/src/game/assets/showcase/EntityShowcaseScene.ts`:
  - Danh sách chọn tất cả **7 Entity** (3 NPC, 3 Monster, 1 Boss).
  - Camera `ArcRotateCamera` 360° + preset Front/Back/Side/Turntable.
  - Bộ chọn tất cả **Animation Clips thực tế** có trong GLB đang xem.
  - Bật/tắt **Wireframe**, **Skeleton Visualization (`SkeletonViewer`)**, **Bounding Box**, **Daylight / Dungeon PBR Lighting**, và **Boss Phase 1/2/3 + Hit Flash**.
  - Bảng thông số thực tế trực tiếp từ Babylon Scene: Polygon (Triangles), Bone count, Clip list, Material/Texture summary, License & Source.
  - Nút benchmark nhanh (hoặc hook `window.__entityShowcase`) hỗ trợ chạy tự động kịch bản benchmark 5 cảnh của Task 019-C.
