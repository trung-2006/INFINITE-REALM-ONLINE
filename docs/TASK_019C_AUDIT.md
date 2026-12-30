# TASK 019-C — PRE-FLIGHT AUDIT (NPC, MONSTER & BOSS 3D ASSET INTEGRATION)

- **Ngày thực hiện:** 2026-12-30
- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline Commit:** `a234e8ccbf7291086136901a6ef5462b0e109035` (`perf(character): optimize remote anime player rendering`)
- **Phạm vi Audit:** Kiểm tra toàn bộ hiện trạng model procedural, adapter GLB/GLTF, animation states, AI FSM, Multiplayer Server Authority, Asset Pipeline, LOD/Shadow Budget và test suite trước khi viết code.

---

## 1. Hiện trạng NPC Procedural Models (`apps/web/src/game/npc/`)

| NPC ID | Name / Title | Type | Zone | Vị trí (`x, y, z`) | Hiện trạng Visual (`NPCModelFactory.ts`) |
| --- | --- | --- | --- | --- | --- |
| `npc_aethelgard_guide_001` | **Aeliana** — *Người Dẫn Đường Aethelgard* | `GUIDE` | `STARTING_CITY` | `(-4.8, 0, -5.2)` | Procedural mesh (`aeliana_guide`: hộp/hình trụ/hình cầu + trượng phát sáng) |
| `npc_blacksmith` | **Blacksmith** — *Thợ Rèn Lò Lửa Aethelgard* | `BLACKSMITH` | `STARTING_CITY` | `(11.8, 0, -9.8)` | Procedural mesh (`blacksmith`: thân trụ + tạp dề + búa rèn) |
| `npc_scholar` | **Scholar** — *Học Giả Thư Viện Ma Thuật* | `SCHOLAR` | `STARTING_CITY` | `(-12.2, 0, -10.8)` | Procedural mesh (`scholar`: áo choàng hình nón + mũ nhọn + sách nổi) |

- **Cơ chế gắn model hiện có:** `NPCEntity` đã có sẵn `attachModel(nextModel: INPCModel)` và interface `INPCModel` (`modelType: "procedural" | "gltf"`).
- **Thiếu sót cần bổ sung khi swap GLB:**
  - `NPCManager` chưa nhận `AssetLoader` từ `GameEngine`.
  - `NPCEntity.attachModel()` chưa gỡ `shadowCasterMeshes` của model procedural cũ khỏi `ShadowGenerator` trước khi gọi `dispose()`, dễ để lại mesh đã dispose trong `shadowMap.renderList`.
  - `NPCEntity` chưa tích hợp LOD khoảng cách (NEAR/MID/FAR/CULLED) hay animation theo trạng thái `IDLE / TALK / GESTURE / INTERACT`.

---

## 2. Hiện trạng Enemy Procedural Models (`apps/web/src/game/enemy/`)

| Preset (`EnemyVisualPreset`) | Vai trò / Khu vực | Server & Local Specs | Hiện trạng Visual (`EnemyModelFactory.ts`) |
| --- | --- | --- | --- |
| `forest_wolf` | **Forest Wolf** (Overworld `OUTSKIRTS`, 3 con) | HP 100, DMG 10, EXP 25, collider `0.62m` | Procedural primitive wolf (`Box/Sphere/Cylinder/Cone`). **Lưu ý:** `beast_fox.glb` trong `public/assets/monsters/` chỉ là pipeline showcase Task 019-A, **KHÔNG** dùng làm Forest Wolf chính thức. |
| `dungeon_wolf` | **Dungeon Wolf** (Dungeon Wave 1–2) | HP 85, DMG 11, EXP 30, collider `0.72m` | Procedural wolf biến thể sẫm màu (sẽ dùng chung rig Wolf chuẩn hóa hoặc preset Wolf riêng). |
| `skeleton_guard` | **Skeleton Warrior / Guard** (Dungeon Wave 1–3) | HP 110, DMG 13, EXP 35, collider `0.65m` | Procedural skeleton primitives (hộp sọ cầu + xương sườn trụ + khiên/kiếm hộp). |
| `ancient_guardian_elite` | **Elite Skeleton / Ancient Guardian Elite** (Dungeon Wave 3) | HP 190, DMG 16, EXP 65, collider `0.90m` | Procedural construct primitives. **Yêu cầu Task 019-C:** Phải dùng model **Elite Skeleton** có hình học, giáp/áo choàng, vũ khí và aura hoàn toàn tách biệt với Skeleton Warrior (không chỉ scale lớn lên). |

- **Thiếu sót cần bổ sung:**
  - `EnemyEntity` chưa có `attachModel(nextModel: IEnemyModel)` để hot-swap từ procedural fallback sang `GltfEnemyModel`.
  - `EnemyManager` chưa nhận `AssetLoader` từ `GameEngine`.

---

## 3. Hiện trạng Boss Procedural Model (`apps/web/src/game/dungeon/`)

| Boss ID | Preset | Khu vực | Thông số Gameplay (KHÔNG ĐƯỢC THAY ĐỔI) | Hiện trạng Visual |
| --- | --- | --- | --- | --- |
| `boss_ancient_ruin_guardian` | `ancient_ruin_guardian_boss` | `DUNGEON_BOSS_CHAMBER` (`z = 86`) | **600 HP**, **3 Phases** (100% / 70% / 30%), `Ruin Shockwave` (Phase 2+), `Ancient Energy Eruption` (Phase 3), EXP 150, collider `1.35m` | Procedural stone giant primitives trong `EnemyModelFactory.ts` (đổi emissive theo phase). |

---

## 4. Adapter tái sử dụng & 2 Lỗi Nghiêm Trọng Phát Hiện Trong `GltfEntityModel.ts`

Kiểm tra trực tiếp `apps/web/src/game/assets/adapters/GltfEntityModel.ts` phát hiện **2 bug tồn đọng từ khung Task 019-A** bắt buộc phải sửa trước khi gắn model production:

1. **[CRITICAL BUG #1 — Shared Material Mutation]**
   - `GltfEnemyModel.setHitFlash()` (dòng 147–156) và `setPhaseTint()` (dòng 158–172) sửa trực tiếp `mesh.material.emissiveColor` trên material dùng chung từ `ModelCache`!
   - **Hậu quả:** Khi có 10 Forest Wolves hoặc 10 Skeleton Warriors chia sẻ `AssetContainer`, đánh trúng 1 con sẽ làm **tất cả 10 con** nhấp nháy đỏ cùng lúc.
   - **Hướng sửa:** Chuyển `setHitFlash()` sang cơ chế per-mesh `mesh.renderOverlay` / `overlayColor` / `overlayAlpha` (lưu và khôi phục trạng thái gốc khi tắt hoặc `dispose()`, tương tự bản vá đã kiểm chứng trên `GltfCharacterModel.ts` ở Task 019-B). Đối với Boss `setPhaseTint(1|2|3)`, dùng per-mesh `renderOverlay` tinh tế kết hợp aura ring/core VFX theo từng phase (an toàn 100% không chạm shared material và không leak).

2. **[CRITICAL BUG #2 — AnimationAssetManager Never Ticked]**
   - `GltfNpcModel.updateIdle()` và `GltfEnemyModel.updateAnimation()` **không gọi `this.animationManager.update(dt)`** trong mỗi frame!
   - **Hậu quả:** Crossfade weight blending giữa các clip (ví dụ `WALK -> RUN -> ATTACK -> HURT -> DEAD`) bị đứng ở frame đầu tiên và cơ chế stepped LOD animation (`MID`/`FAR`) sẽ không tiến frame.
   - **Hướng sửa:** Gọi `this.animationManager.update(dt)` mỗi tick cập nhật, hỗ trợ đầy đủ `setLodAnimationConfig(paused, stepIntervalSec)` và tránh reset clip khi server gửi lặp cùng `aiState`.

---

## 5. Animation States hiện có vs Yêu cầu Task 019-C

- `CanonicalAnimationState` (`apps/web/src/game/assets/types/Asset.types.ts`) hiện có 14 state:
  `IDLE, WALK, RUN, JUMP, FALL, LAND, ATTACK, ATTACK_2, SKILL, HURT, DEAD, PATROL, CHASE, RETURN`.
- **Cần mở rộng có kiểm soát (backward-compatible):**
  - NPC: `TALK`, `GESTURE`, `INTERACT` (chỉ map vào clip thực sự tồn tại trong GLB; không khai báo clip không tồn tại).
  - Boss / Combat: `HEAVY_ATTACK`, `PHASE_2`, `PHASE_3`, và bổ sung alias `"death"` cho `DEAD` (hỗ trợ chuẩn cả tên `DEAD` lẫn `DEATH`).

---

## 6. AI State Machine hiện có (KHÔNG ĐƯỢC PHÁ VỠ)

- **Local Enemy AI (`EnemyAIController.ts`):** 7-state FSM (`IDLE`, `PATROL`, `CHASE`, `ATTACK`, `RETURN`, `HURT`, `DEAD`) + leash distance + GroundPhysics collision.
- **Local Boss AI (`BossAI.ts`):** 8-state FSM (`INTRO`, `IDLE`, `CHASE`, `MELEE_ATTACK`, `TELEGRAPHING`, `SKILL_EXECUTE`, `PHASE_TRANSITION`, `DEAD`) + `BossPhaseManager` (Phase 1/2/3) + `BossSkillManager` (telegraph + AoE detonation).
- **Server Authoritative AI (`apps/realtime/src/simulation/GameSimulation.ts`, `DungeonSimulation.ts`):** 20 Hz tick đồng bộ `x, y, z, rotY, hp, maxHp, aiState, bossPhase` qua Colyseus `WorldState`.

---

## 7. Multiplayer Authority (`apps/web/src/game/network/WorldStateRenderer.ts`)

- `WorldStateRenderer` là nguồn render **duy nhất** cho Enemies, Boss, Loot, Remote Players và Dungeon Gates khi ONLINE.
- Constructor `WorldStateRenderer` đã nhận `assetLoader?: AssetLoader` nhưng hiện chỉ truyền xuống `RemotePlayerManager`, chưa lưu `this.assetLoader` để nâng cấp `RenderedServerEnemy`.
- **Kế hoạch tích hợp an toàn:**
  - `createRenderedEnemy()` khởi tạo ngay procedural fallback nhẹ (để hitbox/visual sẵn sàng tức thì không block snapshot), sau đó bất đồng bộ tải `GltfEnemyModel` từ `AssetLoader` (có generation/disposed guard chống race condition khi entity despawn hoặc disconnect giữa chừng).
  - Khi GLB sẵn sàng, gỡ shadow caster procedural cũ, thay thế `entry.model`, áp dụng đúng `rotY`, `aiState`, `bossPhase`, `hitFlash`, `visibility` và LOD tier hiện tại.
  - Khi entity despawn / đổi instance / disconnect / reconnect 20 lần: thu hồi shadow budget, gọi `dispose()` sạch 100%, **0 mesh/material/skeleton leak**.

---

## 8. Asset Loading & Caching (`apps/web/src/game/assets/`)

- `AssetRegistry`, `AssetLoader`, `ModelCache`, `ContainerMeshOptimizer`, `MaterialManager`, `AssetDisposalManager` đã vận hành ổn định qua Task 019-A, 019-B, 019-B-HF và 019-B-P.
- Mỗi file `.glb` chỉ parse/upload 1 `AssetContainer` duy nhất trong `ModelCache`; 10 Forest Wolves hoặc 10 Skeleton Warriors chia sẻ chung geometry/textures/materials qua `instantiateModelsToScene(..., { cloneMaterials: false })`, đảm bảo 0 duplicate container loads.
- `AssetManifest.ts` và `apps/web/public/assets/manifest.json` hiện chứa 6 asset (1 production Player + 1 Lantern + 4 showcase/test); cần đăng ký thêm **7 production GLB assets mới** (3 NPC, 3 Monster, 1 Boss).

---

## 9. LOD & Shadow Budget (`RemoteCharacterLOD.ts`, `CharacterShadowBudgetManager.ts`)

- Task 019-B-P đã xây dựng hoàn chỉnh `evaluateRemoteLODTier()` (NEAR 0–15m / MID 15–35m / FAR 35–70m / CULLED >70m hoặc ngoài frustum, kèm hysteresis) và `CharacterShadowBudgetManager`.
- Hiện mới áp dụng cho `RemotePlayerManager`.
- **Kế hoạch Task 019-C:**
  - Áp dụng LOD khoảng cách + frustum + shadow budget riêng cho **NPCs** (`maxShadowCasters: 2`, NEAR full anim, MID 24 Hz, FAR 10 Hz, CULLED paused) và **Monsters** (`maxShadowCasters: 4`, NEAR full anim, MID 24 Hz, FAR 10 Hz, CULLED paused).
  - **Boss (`isBoss === true`):** Giữ chất lượng animation đầy đủ và ưu tiên shadow caster ổn định trong toàn bộ Boss Arena (`DUNGEON_BOSS_CHAMBER`), không để Boss bị giảm chất lượng gây khó đọc telegraph/phase.

---

## 10. Regression Suites hiện có (Cần vượt qua 100% không sửa assertion)

- `scripts/verify-task019a-assets.mjs` (Asset Pipeline & Fallback)
- `scripts/verify-task019b-character.mjs` (Main Anime Player 14/14)
- `scripts/verify-task019b-hf.mjs` (Multiplayer 6 Equipment Slots + Rate Limit 13/13)
- `scripts/verify-task019bp-lod.mjs` (Remote Player LOD & Shadow Budget 6/6)
- `scripts/verify-task015a-worldstate.mjs` (Server-Authoritative WorldState 9/9 + 20/20 Reconnect)
- Workspace build & typecheck (`5/5` workspaces: `shared`, `database`, `api`, `realtime`, `web`)
- Kiểm thử gameplay bổ sung: NPC Dialogue/Quest (Task 006/012), Enemy AI/Combat (Task 007), Dungeon 3 Waves & 3-Phase Boss (Task 013).
