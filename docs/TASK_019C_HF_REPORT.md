# TASK 019-C-HF — NPC / MONSTER / BOSS FINAL REGRESSION & GAMEPLAY HOTFIX REPORT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thành:** 2026-12-30
- **Baseline Commit:** `75b9a01` (`feat(assets): integrate anime npc monster and boss models`)
- **Commit Hotfix:** `fix(assets): complete npc monster boss regression validation`
- **Phạm vi:** Hoàn thiện Task 019-C — sửa 3 legacy regression assertion (`B12`, `HF11`, `LP03`), vá lỗi frustum culling skinned mesh ngoài gốc tọa độ, gia cố diagnostics/lifecycle/shadow cleanup, chạy lại toàn bộ E2E NPC/Monster/Elite/Boss 3-Phase, Multiplayer lifecycle, stress 20 reconnect + 20 dungeon enter/exit, benchmark 6 kịch bản và toàn bộ regression (019-C, 019-A, 019-B, 019-B-HF, 019-B-P, 015-A, 013, 012).
- **Không thay đổi:** Không tạo model mới, không đổi thiết kế nhân vật, không làm lại bản đồ, không thay đổi HP/Damage/EXP/Loot/AI balance, không triển khai Task 019-D.

---

## 1. Tổng Kết Nghiệm Thu

| Hạng mục | Kết quả |
| --- | :---: |
| Task 019-C-HF Suite (`HF01–HF09`) | **9/9 PASS** |
| B12 (`verify-task019b-character.mjs`) | **PASS** |
| HF11 (`verify-task019b-hf.mjs`) | **PASS** |
| LP03 (`verify-task019bp-lod.mjs`) | **PASS** |
| Regression 019-C | **13/13 PASS** |
| Regression 019-A | **11/11 PASS** |
| Regression 019-B | **14/14 PASS** |
| Regression 019-B-HF | **13/13 PASS** |
| Regression 019-B-P | **6/6 PASS** |
| Regression 015-A (gồm 20/20 reconnect) | **9/9 PASS** |
| Regression 012 Quest + 013 Dungeon/Boss | **6/6 PASS** |
| Workspace Typecheck + Build | **5/5 PASS** |
| Console errors / Page errors | **0 / 0** |
| Resource leak sau cleanup | **0 trên mọi thông số** |

---

## 2. Các Thay Đổi Đã Thực Hiện

### 2.1. Sửa lỗi hiển thị & gia cố hệ thống asset/gameplay

| File | Thay đổi chính |
| --- | --- |
| [ContainerMeshOptimizer.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/ContainerMeshOptimizer.ts) | Đổi `skinnedMesh.doNotSyncBoundingInfo = false` (trước là `true`) để Babylon cập nhật world-space AABB theo root transform, khắc phục lỗi Forest Wolf/Dungeon Wolf bị frustum culling khi đứng ngoài gốc `[0,0,0]`. |
| [ModelCache.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/ModelCache.ts) | Đổi `doNotSyncBoundingInfo = false` cho instance skinned mesh; bổ sung `duplicatePutBlockedCount`, `disposedContainers`, `getContainerDetails()`. |
| [AssetLoader.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/AssetLoader.ts), [Asset.types.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/types/Asset.types.ts) | Xuất `containers`, `duplicatePutBlockedCount`, `disposedContainers`, `fallbackLoads` trong diagnostics; thêm type `CachedContainerDiagnostic`. |
| [GltfEntityModel.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/adapters/GltfEntityModel.ts) | Thêm `getActiveClipName()`, `getActiveAnimState()`, `getSkeletonCount()`, `isModelVisible()`, `getAuraKind()`, `getCurrentPhase()`, `isAuraVisible()`. |
| [EntityShowcaseScene.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/assets/showcase/EntityShowcaseScene.ts) | Thêm kịch bản `5_ELITE_SKELETONS`; thêm `prewarmAllEntities()` (preload 7 GLB + warm shared PBR material trước baseline) và `releaseAllCachedContainers()` (đo full-release leak). |
| [NPCEntity.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/npc/NPCEntity.ts), [NPCManager.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/npc/NPCManager.ts) | Thêm `setShadowGenerator()`, `getModel()`; diagnostics xuất `position`, `interactionState`, `activeAnimState`, `activeClip`, `skeletonCount`, `nameplateVisible`. |
| [EnemyEntity.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/enemy/EnemyEntity.ts), [EnemyManager.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/enemy/EnemyManager.ts) | Thêm `setShadowGenerator()` và truyền xuống các entity hiện có. |
| [WorldStateRenderer.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/network/WorldStateRenderer.ts) | Đăng ký/gỡ shadow casters của Boss khi chết/respawn/nâng cấp GLB (`bossShadowsRegistered`); diagnostics xuất `hp`, `maxHp`, `aiState`, `bossPhase`, `activeAnimState`, `activeClip`, `auraKind`, `auraVisible`, `skeletonCount`, `visible`. |
| [RealtimeClient.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/network/RealtimeClient.ts) | Thêm `connectGen` + macrotask yield trong `connect()` chống duplicate join do React 19 StrictMode dev double-mount; cache `latestPartyState` + `getLatestPartyState()`, xóa khi `dispose()`. |
| [GameEngine.ts](file:///C:/Projects/INFINITE-REALM-ONLINE/apps/web/src/game/engine/GameEngine.ts) | `getEntityAssetDiagnostics()` xuất thêm `totalSceneShadowCasters`. |

### 2.2. Scripts kiểm thử & Regression

| File | Thay đổi chính |
| --- | --- |
| [scripts/verify-task019b-character.mjs](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/verify-task019b-character.mjs) | **B12:** thay `cachedContainers <= 2` bằng cache invariant thật (player container `refCount >= 2`, weapon container tồn tại, `releaseAsset` bị chặn khi còn dùng, `duplicatePutBlockedCount === 0`, `cacheHits >= 1`, mọi container healthy, `activeInstances >= 2`). |
| [scripts/verify-task019b-hf.mjs](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/verify-task019b-hf.mjs) | **HF11:** thay `cachedContainers === 2` bằng invariant `refCount 1 -> 6 -> 1`, `cacheHits` tăng, `releaseAsset(..., false) === false` khi đang dùng, chu kỳ load/dispose/release `effect_pbr_calibration_bottle` (`disposedContainers +1`, container bị xóa khỏi cache), không orphan container, cleanup scene delta `0`. |
| [scripts/verify-task019bp-lod.mjs](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/verify-task019bp-lod.mjs) | **LP03:** thay `cachedContainers === 2` bằng invariant `cachedContainers` trước/sau bằng nhau (`6 -> 6`), `playerRef` không đổi (`6`), `weaponRef >= 5`, `disposedDelta === 0`, `duplicatePutBlockedCount === 0`, không orphan container. |
| [scripts/verify-task019c-hf.mjs](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/verify-task019c-hf.mjs) | Script E2E mới cho Task 019-C-HF (`HF01–HF09`) với Chrome GPU thật, 2 client, 6 benchmark, stress reconnect/dungeon, lưu JSON + screenshot. |
| [scripts/verify-task012-013-regression.mjs](file:///C:/Projects/INFINITE-REALM-ONLINE/scripts/verify-task012-013-regression.mjs) | Script regression chính thức cho Task 012 Quest (4 quest + event isolation) và Task 013 Dungeon/Boss 3-Phase + reward/exit cleanup. |

### 2.3. Tài liệu

- [docs/TASK_019C_HF_AUDIT.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/TASK_019C_HF_AUDIT.md)
- [docs/TASK_019C_HF_DESIGN.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/TASK_019C_HF_DESIGN.md)
- [docs/TASK_019C_HF_REPORT.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/TASK_019C_HF_REPORT.md)
- [docs/DEVELOPMENT_STATUS.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/DEVELOPMENT_STATUS.md)

---

## 3. Kết Quả Sửa 3 Legacy Regression Assertion

| Test ID | Assertion cũ | Invariant mới | Kết quả thực đo | Trạng thái |
| --- | --- | --- | --- | :---: |
| **B12** | `cachedContainers <= 2` | Player container tồn tại & `refCount >= 2`; weapon container tồn tại; release bị chặn khi `refCount > 0`; `duplicatePutBlockedCount === 0`; `cacheHits >= 1`; mọi container healthy | `remoteName=Kaito1930, model=gltf, gear=WEAPON,HELMET,CHEST,GLOVES,BOOTS, pos=(2.133,-1.1), playerRef=2, weaponRef=1, hits=1, dupBlocked=0, containers=6, activeInstances=9` | **PASS** |
| **HF11** | `cachedContainers === 2` | `refCount 1 -> 6 -> 1`; `cacheHits` tăng; release bị chặn khi `refCount > 0`; release thành công khi `refCount === 0` (`disposedContainers +1`, container bị xóa); cleanup scene delta `0` | `5Remote(fps=87, containers=6, playerRef=1->6->1, hits=6->16, protected=true, zeroRelease=true, tex=35, meshes=570) -> cleanup(meshes=445/445, mats=139/139, tex=25/25, skel=7/7, anims=44/44)` | **PASS** |
| **LP03** | `cachedContainers === 2` | `cachedContainers` trước/sau bằng nhau; `playerRef` không đổi (`6`); `weaponRef >= 5`; `disposedDelta === 0`; `dupBlocked === 0`; không orphan container | `recovered=NEAR, dist=13m, slots=WEAPON,CHEST, cachedContainers=6->6, playerRef=6, disposedDelta=0` | **PASS** |

> **Giải thích thay đổi assertion:** Floor 1 sau Task 019-C có thêm 3 GLB NPC (`npc_aeliana_guide`, `npc_blacksmith`, `npc_scholar`) và 1 GLB Wolf (`monster_forest_wolf`) chia sẻ cache cùng Player + Weapon, nên tổng container hợp lệ là `6` thay vì `2`. Các assertion mới không nới lỏng hay bỏ qua kiểm tra — chúng kiểm tra chặt hơn các invariant thật: không duplicate load, refCount tăng/giảm đúng, cache hit, chặn dispose khi còn reference, dispose sạch khi hết reference và không có orphan/disposed container.

---

## 4. Kết Quả Task 019-C-HF Suite (`HF01–HF09`)

Nguồn: [verify-task019c-hf.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/verify-task019c-hf.log), [task019c-hf-results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/task019c-hf-results.json).

| ID | Nội dung kiểm thử | Kết quả thực đo | Trạng thái |
| --- | --- | --- | :---: |
| **HF01** | WebGL GPU thật + 6 Benchmark chuẩn + full container release 0-leak | GPU `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`; `mixedAvgFPS=123.4`, `eliteAvgFPS=142.6`, toàn bộ cleanupDelta = 0, `fullReleaseClean=true` | **PASS** |
| **HF02** | NPC Gameplay E2E (Aeliana GLB/Quest/TALK/GESTURE/IDLE, Blacksmith & Scholar GLB/Nameplate/Interaction) | `aeliana=(near=IDLE, talk=TALK, after=GESTURE, away=IDLE, quest=true), blacksmith=true, scholar=true` | **PASS** |
| **HF03** | Forest Wolf GLB E2E + 2-Client Sync + Snapshot Non-Reset + Death & Respawn | `nonResetClips=[monster_forest_wolf_inst_6_ATTACK], hitHP=12/100, deadStateB=DEAD(clip=monster_forest_wolf_inst_6_DEATH), respawnedHP=100(vis=true)` | **PASS** |
| **HF04** | Dungeon Wave 1–3 & Elite Skeleton (GLB riêng + `auraKind=elite`) đồng bộ 2 client | `wave1=3/3 GLB, elite=monster_elite_skeleton(aura=elite, vis=true), warrior=monster_skeleton_warrior` | **PASS** |
| **HF05** | Boss 3-Phase E2E (`600 HP`, P1 → P2 + Ruin Shockwave → P3 + Ancient Energy Eruption ×3 → DEAD → Reward 1 lần → Clean Exit) | `P1(600/600, aura=boss) -> P2(hp=360, tele=Ruin Shockwave) -> P3(hp=105, tele=Ancient Energy Eruptionx3) -> DEAD(boss_ancient_ruin_guardian_inst_22_DEATH), claim1=200, claim2=409, exitedNPCs=3` | **PASS** |
| **HF06** | Stale async GLB callback khi entity despawn giữa lúc đang tải | `meshDelta=0, matDelta=0, skelDelta=0, animDelta=0, instDelta=0, shadowDelta=0` | **PASS** |
| **HF07** | 20x Reconnect lifecycle trên Chrome GPU | `passes=20/20`, `delta={meshes:0, mats:0, tex:0, skels:0, anims:0, shadows:0}` | **PASS** |
| **HF08** | 20x Dungeon Instance Enter/Exit lifecycle | `cycles=20/20`, `delta={meshes:0, mats:0, tex:0, skels:0, anims:0, shadows:0}` | **PASS** |
| **HF09** | Zero console errors & zero uncaught page errors toàn suite | `consoleErrors=0, pageErrors=0` | **PASS** |

---

## 5. Benchmark Hiệu Năng & Resource Cleanup

- **GPU renderer thực tế:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)` — **không phải RTX 3050**; toàn bộ số liệu bên dưới được đo trên GPU Intel UHD này.
- Nguồn: [task019c-hf-results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/task019c-hf-results.json), [verify-task019c-hf.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/verify-task019c-hf.log).

| Kịch bản | Entities | Load Time | Avg FPS | Min FPS | Draw Calls | Meshes | Materials | Textures | Skeletons | AnimGroups | JS Heap | Cleanup Delta (Mesh/Mat/Tex/Skel/Anim) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **3 NPC** | 3 | 31 ms | **133.4** | 29.3 | 61 | 37 | 27 | 12 | 3 | 15 | 137.36 MB | **0 / 0 / 0 / 0 / 0** |
| **10 Forest Wolves** | 10 | 38 ms | **142.9** | 120.0 | 58 | 52 | 27 | 19 | 10 | 60 | 161.30 MB | **0 / 0 / 0 / 0 / 0** |
| **10 Skeleton Warriors** | 10 | 48 ms | **139.8** | 100.5 | 134 | 132 | 27 | 19 | 10 | 60 | 152.86 MB | **0 / 0 / 0 / 0 / 0** |
| **5 Elite Skeletons** | 5 | 25 ms | **142.6** | 116.5 | 83 | 62 | 32 | 14 | 5 | 30 | 161.38 MB | **0 / 0 / 0 / 0 / 0** |
| **1 Boss** | 1 | 7 ms | **143.4** | 130.8 | 24 | 15 | 28 | 10 | 1 | 10 | 165.97 MB | **0 / 0 / 0 / 0 / 0** |
| **Mixed Arena** | 14 | 130 ms | **123.4** | 48.6 | 162 | 146 | 30 | 23 | 14 | 85 | 199.51 MB | **0 / 0 / 0 / 0 / 0** |

- **Nhận xét trung thực:** Avg FPS đạt `123.4 – 143.4` trên Intel UHD, nhưng Min FPS có lúc thấp (`29.3` ở 3 NPC do frame đầu sau preload/capture, `48.6` ở Mixed Arena 14 thực thể) — được ghi nhận đầy đủ, không che giấu. Toàn bộ 6 kịch bản có `cleanupDelta = 0` và bước `releaseAllCachedContainers()` sau benchmark xác nhận full release `0` leak.

---

## 6. Regression Matrix

| Bộ kiểm thử | Kết quả | Chi tiết chính | Log |
| --- | :---: | --- | --- |
| **Task 019-C** (`verify-task019c-entities.mjs`) | **13/13 PASS** | TC01–TC08 GLB Showcase + hit-flash isolation; 5 GPU benchmarks (0 leak, Mixed `130.5 FPS`); TC10–TC12 NPC/Wolf/Dungeon GLBs in-game; TC13 `0` console/page errors | [regress_task019c.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019c.log) |
| **Task 019-A** (`verify-task019a-assets.mjs`) | **11/11 PASS** | A01–A11: 12 asset dirs, 13 GLB khớp manifest, 20x streaming 0 leak, show case `0` errors, in-game ONLINE regression | [regress_task019a.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019a.log) |
| **Task 019-B** (`verify-task019b-character.mjs`) | **14/14 PASS** | B01–B14, **B12 PASS** với cache invariant mới (`playerRef=2, weaponRef=1, hits=1, dupBlocked=0, containers=6, activeInstances=9`) | [regress_task019b.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019b.log) |
| **Task 019-B-HF** (`verify-task019b-hf.mjs`) | **13/13 PASS** | HF00–HF12, **HF11 PASS** (`playerRef=1->6->1`, `hits=6->16`, `protected=true`, `zeroRelease=true`, cleanup `445/445` meshes, `139/139` mats, `25/25` tex, `7/7` skel, `44/44` anims) | [regress_task019b_hf.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019b_hf.log) |
| **Task 019-B-P** (`verify-task019bp-lod.mjs`) | **6/6 PASS** | LP01–LP06, **LP03 PASS** (`recovered=NEAR`, `cachedContainers=6->6`, `playerRef=6`, `disposedDelta=0`); Shadow Budget `2/2`; Shared Equipment Pool 0 leak | [regress_task019bp.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019bp.log) |
| **Task 015-A** (`verify-task015a-worldstate.mjs`) | **9/9 PASS** | Server Authority 100%, Dungeon/Boss sync; **#16 20/20 reconnects** `meshes 461->461 (delta=0), materials 136->136 (delta=0)`; `0` console/page errors | [regress_task015a.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task015a.log) |
| **Task 012 Quest + Task 013 Dungeon/Boss** (`verify-task012-013-regression.mjs`) | **6/6 PASS** | Q12-01–Q12-04: 4 quest Floor 1, dedupe death cycle, Task 012-A event isolation, atomic reward, no double-claim; D13-01–D13-02: Waves 1–3 + Elite, Boss `600 HP`, P1→P2 `Ruin Shockwave`→P3 `Ancient Energy Eruption` ×3 → DEAD → exit cleanup `leftover=0` | [regress_task012_013.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task012_013.log) |
| **Workspace Typecheck & Build** | **5/5 PASS** | `@infinite-realm/shared`, `database`, `api`, `realtime`, `web` — `tsc --noEmit` + `vite build` đều exit code `0` | [typecheck_all.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/typecheck_all.log), [build_all.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/build_all.log) |

---

## 7. Bằng Chứng (`docs/evidence/task019c-hf/`)

### Logs & JSON
- [verify-task019c-hf.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/verify-task019c-hf.log)
- [task019c-hf-results.json](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/task019c-hf-results.json) (kết quả 9/9, GPU info, 6 benchmark, cleanup delta)
- [typecheck_all.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/typecheck_all.log), [build_all.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/build_all.log)
- [regress_task019c.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019c.log), [regress_task019a.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019a.log), [regress_task019b.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019b.log), [regress_task019b_hf.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019b_hf.log), [regress_task019bp.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task019bp.log), [regress_task015a.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task015a.log), [regress_task012_013.log](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/regress_task012_013.log)

### Ảnh chụp Gameplay (Chrome GPU thật, ONLINE Server-Authoritative, 2 Clients)
- NPC Gameplay:
  - [01_npc_aeliana_talk_quest.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/01_npc_aeliana_talk_quest.png) — Aeliana GLB, hội thoại & quest
  - [02_npc_blacksmith_interact.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/02_npc_blacksmith_interact.png) — Blacksmith GLB, nameplate & tương tác
  - [03_npc_scholar_interact.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/03_npc_scholar_interact.png) — Scholar GLB, nameplate & tương tác
- Monster & Elite:
  - [04_mp_forest_wolves_combat.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/04_mp_forest_wolves_combat.png) — Forest Wolves GLB combat + 2-client sync
  - [05_mp_dungeon_wave1_skeleton_wolf.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/05_mp_dungeon_wave1_skeleton_wolf.png) — Dungeon Wave 1: Dungeon Wolf + Skeleton Warrior GLB
  - [06_mp_dungeon_elite_skeleton.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/06_mp_dungeon_elite_skeleton.png) — Elite Skeleton GLB riêng + `auraKind=elite`
- Boss 3-Phase & Reward:
  - [07_boss_phase1_mp.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/07_boss_phase1_mp.png) — Boss Phase 1 (600/600 HP)
  - [08_boss_phase2_shockwave.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/08_boss_phase2_shockwave.png) — Boss Phase 2 + `Ruin Shockwave`
  - [09_boss_phase3_eruption.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/09_boss_phase3_eruption.png) — Boss Phase 3 + `Ancient Energy Eruption`
  - [10_boss_death_reward.png](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/evidence/task019c-hf/10_boss_death_reward.png) — Boss DEAD + nhận reward 1 lần

---

## 8. Acceptance Checklist

- [x] B12 PASS.
- [x] HF11 PASS.
- [x] LP03 PASS.
- [x] 3 NPC gameplay PASS (Aeliana, Blacksmith, Scholar).
- [x] Forest Wolf gameplay PASS (IDLE/WALK/RUN/CHASE/ATTACK/HURT/DEAD/Respawn + 2-client sync).
- [x] Dungeon Wolf gameplay PASS (GLB + variant tint + combat + death cleanup).
- [x] Skeleton Warrior gameplay PASS (Wave spawn + blade/shield socket + AI/Attack/Hurt/Death).
- [x] Elite Skeleton gameplay PASS (GLB riêng + staff socket + aura + AI + death/reward).
- [x] Boss Phase 1 PASS.
- [x] Boss Phase 2 PASS (Ruin Shockwave + aura + animation).
- [x] Boss Phase 3 PASS (Ancient Energy Eruption + aura + animation).
- [x] Boss death/reward PASS (AI dừng, reward 1 lần, claim lần 2 `409`, exit sạch).
- [x] Multiplayer synchronization PASS (2 clients: NPC, Wolf, Skeleton, Elite, Boss, phase, non-reset animation).
- [x] 20 reconnect cycles PASS (0 leak mọi thông số).
- [x] 20 instance lifecycle cycles PASS (Dungeon enter/exit, 0 leak mọi thông số).
- [x] Zero resource leak (meshes/materials/textures/skeletons/animationGroups/shadows = 0 delta).
- [x] 100% regression PASS (019-C 13/13, 019-A 11/11, 019-B 14/14, 019-B-HF 13/13, 019-B-P 6/6, 015-A 9/9, 012/013 6/6).
- [x] 5/5 build/typecheck PASS.
- [x] Zero console/page errors.

---

## 9. Ghi Chú & Giới Hạn

1. **Không tạo model mới / không đổi thiết kế / không đổi bản đồ / không đổi cân bằng gameplay:** Toàn bộ thay đổi chỉ nằm ở hạ tầng render asset, diagnostics, lifecycle cleanup và test/evidence.
2. **Môi trường benchmark:** Kết quả đo trên **Intel UHD Graphics (D3D11)** qua Chrome GPU thật; không ghi nhận nhầm sang RTX 3050. Min FPS thấp ở một số kịch bản (3 NPC `29.3`, Mixed Arena `48.6`) được báo cáo trung thực.
3. **Rate limit Dungeon:** Stress 20 chu kỳ Dungeon enter/exit giãn cách ≥ `1350ms` để tuân thủ giới hạn server `4 req / 5s`; đây là hành vi đúng của server, không phải né test.
4. **Git:** Commit local `fix(assets): complete npc monster boss regression validation` trên nhánh `main`; **không push** theo yêu cầu người dùng.
5. **Task 019-D:** Không triển khai; chờ Game Director nghiệm thu Task 019-C và Task 019-C-HF.
