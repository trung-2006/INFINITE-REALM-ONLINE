# TASK 019-C-HF — TECHNICAL DESIGN & VALIDATION PLAN

- **Ngày thiết kế:** 2026-12-30
- **Baseline:** `75b9a01` (`feat(assets): integrate anime npc monster and boss models`)
- **Tham chiếu Audit:** [TASK_019C_HF_AUDIT.md](file:///C:/Projects/INFINITE-REALM-ONLINE/docs/TASK_019C_HF_AUDIT.md)

---

## 1. Chuẩn Hóa Chẩn Đoán Cache Invariant (`ModelCache`, `AssetLoader`, `Asset.types`)

1. **`ModelCache.ts` & `Asset.types.ts`:**
   - Theo dõi `duplicatePutBlockedCount` (số lần `put()` ngăn ghi đè/nhân đôi container cho cùng `assetId`).
   - Bổ sung `getContainerDetails()` trả về `Record<string, CachedContainerDiagnostic>` gồm `{ assetId, refCount, isFallback, containerPresent, loadDurationMs }` cho mỗi container đang được cache.
   - Bổ sung `disposedContainers` (đếm số container đã dispose thực tế trong `releaseContainer` / `clear`) để xác minh cleanup & release khi `refCount === 0`.
   - `AssetLoader.getDiagnostics()` xuất thêm `containers`, `duplicatePutBlockedCount`, `disposedContainers`, `fallbackLoads`.
2. **Thay Thế 3 Assertion Lỗi Thời (`B12`, `HF11`, `LP03`) Bằng Invariant Thật:**
   - **`B12` (`scripts/verify-task019b-character.mjs`):** Bỏ hằng số `cachedContainers <= 2`. Probe cache bằng `loader.preloadAsset("char_anime_swordsman_player")` (chứng minh cache hit) rồi kiểm tra:
     - `containers["char_anime_swordsman_player"].containerPresent === true`, `!isFallback`, `refCount >= 2` (Local + Remote Player dùng chung đúng 1 container).
     - `containers["weapon_aether_broadsword"].containerPresent === true`, `refCount >= 1`.
     - `loader.releaseAsset("char_anime_swordsman_player", false) === false` (container KHÔNG bị dispose khi vẫn còn entity sử dụng).
     - `duplicatePutBlockedCount === 0`, `cacheHits >= 1`, `activeInstances >= 2`.
     - Mọi container trong cache đều hợp lệ (`containerPresent && !isFallback && refCount >= 1`) — không có orphan hay disposed container còn dùng.
   - **`HF11` (`scripts/verify-task019b-hf.mjs`):** Trong lúc 5 Remote Players + 1 Local Player hoạt động đồng thời:
     - `refCount` của `char_anime_swordsman_player` tăng đúng `+5` (`1 -> 6`) và giảm đúng `-5` (`6 -> 1`) sau khi 5 bot disconnect.
     - `duplicatePutBlockedCount === 0`, `cacheHits` tăng so với trước khi spawn 5 bot.
     - `releaseAsset("char_anime_swordsman_player", false) === false` khi `refCount > 0` (chứng minh bảo vệ container đang dùng).
     - Chu kỳ load → dispose → release trên asset phụ `effect_pbr_calibration_bottle`: `refCount` lúc dùng `=== 1`, `releaseAsset(..., false) === true` khi `refCount === 0`, container biến mất khỏi cache, `disposedContainers` tăng đúng `+1`.
     - Không có orphan container; `meshes / materials / textures / skeletons / animationGroups` sau cleanup bằng đúng baseline (`0` leak).
   - **`LP03` (`scripts/verify-task019bp-lod.mjs`):** Khi remote player hồi phục `CULLED -> NEAR`:
     - `cachedContainers` trước và sau hồi phục bằng nhau (`6 -> 6`, 0 tải lại container).
     - `containers["char_anime_swordsman_player"].refCount` không đổi (`6` = 1 Local + 5 Remote), `containers["weapon_aether_broadsword"].refCount >= 5`, `containerPresent === true`.
     - `disposedContainers` delta `0`, `duplicatePutBlockedCount === 0`, mọi container đều healthy (`containerPresent && !isFallback && refCount >= 1`).

---

## 2. Sửa Lỗi Frustum Culling Của Skinned Mesh Ngoài Gốc Tọa Độ

- **Nguyên nhân:** `ContainerMeshOptimizer.ts` và `ModelCache.ts` đặt `skinnedMesh.doNotSyncBoundingInfo = true` cho mọi mesh có skeleton. Babylon.js không cập nhật world-space AABB khi entity di chuyển ra xa gốc tọa độ `[0,0,0]`, khiến Forest Wolf ở `OUTSKIRTS` bị frustum culling dù `isVisible === true`.
- **Giải pháp:** Đặt `doNotSyncBoundingInfo = false` cho skinned mesh trong cả `ContainerMeshOptimizer.ts` (container gốc) và `ModelCache.ts` (instance). Babylon cập nhật AABB theo root transform ở chi phí O(1), không bật CPU vertex skinning, và giữ entity trong frustum đúng vị trí.
- **Kiểm chứng:** HF03/HF04 xác nhận Forest Wolf, Dungeon Wolf, Skeleton Warrior và Elite Skeleton đều hiển thị đúng trên 2 client; ảnh `04_mp_forest_wolves_combat.png` … `06_mp_dungeon_elite_skeleton.png`.

---

## 3. Gia Cố Lifecycle, Animation, Shadow Cleanup & Chẩn Đoán

1. **`NPCEntity.ts`, `NPCManager.ts`, `EnemyEntity.ts`, `EnemyManager.ts`:**
   - Thêm `setShadowGenerator(sg)` để cập nhật tham chiếu và chuyển shadow casters sạch sẽ khi `shadowGenerator` thay đổi; `EnemyManager`/`NPCManager` truyền xuống toàn bộ entity đang hoạt động.
   - `NPCEntity.getModel()` cho phép đọc chẩn đoán; `NPCManager.getAssetDiagnostics()` xuất thêm `position`, `interactionState`, `activeAnimState`, `activeClip`, `skeletonCount`, `nameplateVisible`.
2. **`WorldStateRenderer.ts` & `GltfEntityModel.ts`:**
   - Khi Boss chết và ẩn xác (`deathFadeTimer >= hideThreshold`), gỡ shadow casters khỏi `ShadowGenerator`; khi Boss respawn từ `DEAD` hoặc nâng cấp GLB, đăng ký lại sạch sẽ (`bossShadowsRegistered`).
   - `GltfEntityVisualBase` / `GltfEnemyModel` xuất thêm `getActiveClipName()`, `getActiveAnimState()`, `getSkeletonCount()`, `isModelVisible()`, `getAuraKind()`, `getCurrentPhase()`, `isAuraVisible()`.
   - `WorldStateRenderer.getEnemyAssetDiagnostics()` xuất đầy đủ `hp`, `maxHp`, `aiState`, `bossPhase`, `activeAnimState`, `activeClip`, `auraKind`, `auraVisible`, `skeletonCount`, `visible`.
   - `GameEngine.getEntityAssetDiagnostics()` xuất thêm `totalSceneShadowCasters`.
3. **`RealtimeClient.ts`:**
   - Thêm `connectGen` + yield 1 macrotask (`setTimeout 0`) trong `connect()` để hủy mount cũ của React 19 StrictMode trước khi mở WebSocket, tránh duplicate join khi chạy dev.
   - Cache `latestPartyState` + `getLatestPartyState()`, cập nhật trong handler `PARTY_STATE` và xóa khi `dispose()`.
4. **`EntityShowcaseScene.ts`:**
   - Bổ sung `5_ELITE_SKELETONS` vào benchmark scenario.
   - `prewarmAllEntities()` preload 7 GLB và instantiate+dispose 1 instance tạm mỗi asset để đăng ký shared PBR materials vào scene trước khi chụp baseline benchmark.
   - `releaseAllCachedContainers()` release toàn bộ container đã cache và đo `releaseDelta` so với baseline (xác minh full release 0 leak).

---

## 4. Ma Trận Kiểm Thử E2E & Benchmark (`scripts/verify-task019c-hf.mjs`)

1. **HF01 — GPU WebGL & 6 Benchmark Chuẩn:**
   - Ghi nhận GPU thực tế qua `WEBGL_debug_renderer_info` (máy chạy: `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`).
   - Chạy 6 kịch bản: `3_NPC`, `10_FOREST_WOLVES`, `10_SKELETON_WARRIORS`, `5_ELITE_SKELETONS`, `1_BOSS`, `MIXED_ARENA`; mỗi kịch bản ghi FPS, Min FPS, Draw Calls, Meshes, Materials, Textures, Skeletons, AnimationGroups, JS Heap, Load Time, Cleanup Delta. Sau đó gọi `releaseAllCachedContainers()` và xác minh full release 0 leak.
2. **HF02 — NPC Gameplay E2E (Floor 1, ONLINE):**
   - **Aeliana:** GLB thật, ID/vị trí không đổi, nameplate, tương tác `E`, dialogue, quest, animation `IDLE -> TALK -> GESTURE` (khi player còn gần) `-> IDLE` (khi rời xa).
   - **Blacksmith & Scholar:** GLB thật, vị trí chính xác, nameplate, interaction, không lỗi animation.
3. **HF03 — Forest Wolf Gameplay E2E (ONLINE Server-Authoritative, 2 Clients):**
   - Server spawn 3 Forest Wolf GLB; kiểm tra `IDLE/WALK/RUN/CHASE/ATTACK/HURT/DEAD/Respawn`, đồng bộ 2 client, snapshot lặp không reset animation (`nonResetClips`), death fade & respawn.
4. **HF04 — Dungeon Wave 1–3 & Elite Skeleton (2 Clients):**
   - Wave 1: Dungeon Wolf (`monster_forest_wolf` + variant tint) + Skeleton Warrior (`monster_skeleton_warrior`, blade + shield đúng socket).
   - Wave 3: Elite Skeleton (`monster_elite_skeleton`, model riêng `Skeleton_Mage` + staff, `auraKind: "elite"`, không phải Skeleton Warrior phóng to), đồng bộ 2 client.
5. **HF05 — Boss 3-Phase E2E (2 Clients, ONLINE):**
   - Boss `ANCIENT RUIN GUARDIAN` (`600 HP`): Phase 1 → giảm HP xuống Phase 2 (`<=70%`, `bossPhase === 2`, animation `PHASE_2`, aura đổi màu, telegraph `Ruin Shockwave`) → Phase 3 (`<=30%`, `bossPhase === 3`, animation `PHASE_3`, aura Crimson, telegraph `Ancient Energy Eruption` ×3 zones) → `DEAD` (AI dừng, clip `DEATH`) → nhận reward đúng 1 lần (`claim1=200`, `claim2=409 ALREADY_CLAIMED`) → thoát Dungeon sạch (NPCs Floor 1 = 3).
6. **HF06 — Stale Async GLB Callback:**
   - Despawn entity ngay khi GLB đang tải; xác minh `meshDelta/matDelta/skelDelta/animDelta/instDelta/shadowDelta` đều bằng `0`.
7. **HF07 — 20x Reconnect Lifecycle (Chrome GPU):**
   - 20 chu kỳ disconnect/reconnect; xác minh `20/20` thành công và delta `meshes/mats/tex/skels/anims/shadows` đều bằng `0`.
8. **HF08 — 20x Dungeon Instance Enter/Exit:**
   - 20 chu kỳ vào/ra Dungeon (giãn cách ≥ 1350ms để không chạm rate limit `dungeon_enter/exit 4 req / 5s`); xác minh `20/20` thành công và delta `meshes/mats/tex/skels/anims/shadows` đều bằng `0`.
9. **HF09 — Zero Console/Page Errors:**
   - Toàn bộ suite E2E & stress: `consoleErrors = 0`, `pageErrors = 0`.

---

## 5. Regression & Build Gate

- Chạy lại toàn bộ: Task 019-C, 019-A, 019-B, 019-B-HF, 019-B-P, 015-A, 013 Dungeon/Boss, 012 Quest.
- 5/5 workspace `typecheck` + `build` (`@infinite-realm/shared`, `database`, `api`, `realtime`, `web`).
- Tất cả log lưu tại `docs/evidence/task019c-hf/`; không ghép kết quả từ các lần chạy khác nhau thành báo cáo PASS giả.
