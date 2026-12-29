# TASK 019-B DESIGN — MAIN PLAYER ANIME 3D CHARACTER

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thiện:** 2026-12-29
- **Baseline:** Task 001 → Task 019-A (commit `6eab2d09f750b5ff85261336581c75038f8e75fe`)

---

## 1. Thiết kế 3 Bản vá Pre-Flight (Section II)

1. **`ModelCache.buildFallbackHandle` (`apps/web/src/game/assets/ModelCache.ts`)**:
   - Đăng ký rõ `handle` fallback vào `this.activeInstances`, đặt `alwaysSelectAsActiveMesh = false`, thêm bộ đếm `fallbackInstances` trong `getStats()` và `AssetLoader.getDiagnostics()`.
   - Bảo vệ giải phóng idempotent: tách `proxy.parent = null; proxy.material = null` trước khi gọi `disposal.disposeInstantiatedEntries(null, rootNode, [proxy])`, đảm bảo `AssetLoader.dispose()` đưa `activeInstances = 0`, `fallbackInstances = 0`, `cachedContainers = 0`, `Δmesh = 0`, `Δmat = 0`.
2. **`GltfCharacterModel.setDamageReaction` (`apps/web/src/game/assets/adapters/GltfCharacterModel.ts`)**:
   - Bỏ hoàn toàn việc sửa `PBRMaterial.emissiveColor` trên material dùng chung.
   - Lưu trạng thái overlay riêng của từng `AbstractMesh` (`savedOverlayStates`), kích hoạt `mesh.renderOverlay = true; mesh.overlayColor = (0.92, 0.16, 0.18); mesh.overlayAlpha = 0.42`, và khôi phục chính xác trạng thái gốc khi tắt hoặc `dispose()`. Đảm bảo 0 ảnh hưởng tới thực thể khác dùng chung GPU material và 0 clone texture/material.
3. **`GltfCharacterModel.attachEquipmentAsset` (`apps/web/src/game/assets/adapters/GltfCharacterModel.ts`)**:
   - Dùng `slotRequestSeq` tăng đơn điệu cho mỗi socket (`attach`, `detach`, `dispose` đều tăng token).
   - Tải asset mới với `parent = null` trước khi chạm vào trang bị đang gắn; nếu bị superseded/disposed hoặc `atomicSwap && nextHandle.isFallback` thì hủy ngay `nextHandle.dispose()` và giữ nguyên trang bị cũ hợp lệ. Chỉ khi hợp lệ 100% mới hoán đổi nguyên tử.
4. **Bổ sung chống rò rỉ GPU `MorphTargetManager` (`AssetDisposalManager.ts`)**:
   - Chủ động gọi `mesh.morphTargetManager.dispose()` trên mọi mesh được instantiate trước khi hủy node.

---

## 2. Quy trình tạo Asset 3D Anime Fantasy Swordsman (`anime_swordsman_player.glb`)

- **Nguồn gốc hợp pháp:** `HairSample_Male.vrm` — mẫu nhân vật nam chính thức của Pixiv VRoid Studio dưới giấy phép **CC0-1.0 Public Domain** (`commercialUssageName: Allow`, `allowedUserName: Everyone`).
- **Chuỗi xử lý tái lập được** ([`scripts/build-anime-player-glb.mjs`](../scripts/build-anime-player-glb.mjs) + [`scripts/process-anime-player-textures.ps1`](../scripts/process-anime-player-textures.ps1)):
  1. **Tối ưu 1K Textures:** Hạ mọi ảnh 2048×2048 (`Body_00`, `Body_00_nml`, `Tops_01`) xuống 1024×1024 (`maxTextureDim = 1024 px`).
  2. **Thiết kế lại trang phục Anime Fantasy Swordsman:** Bảo toàn nguyên vẹn khuôn mặt Anime nam, đôi mắt xanh Aether, mái tóc lớp nhọn và các nếp gấp vải; phối lại áo khoác, quần thắt lưng khóa bạc và ủng sang bảng màu **Dark Navy (`#172542`) / Silver-White (`#dce6f5`) / Aether Blue (`#38bdf8`)** với huy hiệu kim cương Aether trước ngực.
  3. **Nâng cấp PBR chuẩn:** Bỏ `KHR_materials_unlit`, tinh chỉnh `metallicFactor`, `roughnessFactor`, `emissiveFactor` nhẹ giữ nét Anime rõ ràng trong cả ánh sáng ban ngày Sanctuary Plaza và ánh đuốc Dungeon.
  4. **Loại bỏ bloat VRM:** Cắt bỏ Thumbnail 2.6 MB, Matcap thừa, Shader_None dummy và mảng morph-target chưa dùng → giảm kích thước từ `18.0 MB` xuống **`6.32 MB`** (`24,858` tam giác, `3` meshes, `14` PBR materials, `17` ảnh `<= 1024px`).
  5. **Đóng gói 11 Skeletal `AnimationClip` thực tế** gắn trực tiếp vào bộ xương `J_Bip_*` (0 root horizontal drift): `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`, `LAND`, `ATTACK`, `ATTACK_2`, `SKILL`, `HURT`, `DEAD`.

---

## 3. Tích hợp Gameplay, Equipment 6 Slot & Multiplayer 2-Client

- **Skeleton Profile tập trung:** `HUMANOID_ANIME_PLAYER` trong [`SkeletonMapping.ts`](../apps/web/src/game/assets/config/SkeletonMapping.ts) ánh xạ đủ **18 xương chuẩn** và tạo **8/8 bone-attached sockets** (`WEAPON`, `HELMET`, `CHEST`, `GLOVES_L/R`, `BOOTS_L/R`, `ACCESSORY`).
- **Crossfade Animator:** [`AnimationAssetManager.ts`](../apps/web/src/game/assets/AnimationAssetManager.ts) dùng smoothstep weight crossfade (`0.08–0.15s`), scale tốc độ `WALK`/`RUN` theo vận tốc thực, hỗ trợ `LAND`, `ATTACK` ↔ `ATTACK_2` combo và `SKILL`.
- **Player Integration:** [`GameEngine.ts`](../apps/web/src/game/engine/GameEngine.ts) giữ `ProceduralAnimeCharacterModel` làm fallback tức thì không trễ khởi động, nạp bất đồng bộ `char_anime_swordsman_player` qua 1 `AssetLoader` dùng chung, hoán đổi qua `PlayerCharacter.attachModel()` và gọi `equipmentVisualManager.reattachAllVisuals()`. Không sửa `CharacterController` physics, `GroundPhysics`, `ThirdPersonCamera`, `CombatManager`, hay Server Combat Authority.
- **Equipment 6 Slot:** `WEAPON` gắn thực tế `weapon_aether_broadsword.glb` vào `J_Bip_R_Hand`; 5 slot giáp/phụ kiện (`HELMET` Anime Knight Circlet, `CHEST` Pauldrons + Breastplate, `GLOVES` Forearm Gauntlets, `BOOTS` Shin Greaves, `ACCESSORY` Wolf Fang Necklace) dùng `PBRMetallicRoughnessMaterial` căn chỉnh khớp tỷ lệ Anime và hủy sạch khi tháo.
- **Multiplayer Sync (0 sửa DB, 0 sửa Combat Authority):**
  - Thêm chuỗi read-only `equippedSlots` trên `PlayerState` (Colyseus) khởi tạo từ PostgreSQL khi `onJoin` và cập nhật qua `CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST` (server tự truy vấn lại bảng `equipments` từ PostgreSQL, không tin payload client).
  - [`RemotePlayerManager.ts`](../apps/web/src/game/network/RemotePlayerManager.ts) nâng cấp mọi remote player dùng chung `AssetContainer` Anime Swordsman từ `ModelCache` (0 tải trùng `.glb`), đồng bộ 6 slot trang bị, di chuyển, hướng quay, `ATTACK`/`SKILL`/`HURT`/`DEAD`.
- **Player Character Showcase:** Route `/#player-showcase` ([`PlayerCharacterShowcaseScene.ts`](../apps/web/src/game/assets/showcase/PlayerCharacterShowcaseScene.ts) & [`PlayerCharacterShowcaseView.tsx`](../apps/web/src/components/PlayerCharacterShowcaseView.tsx)).
