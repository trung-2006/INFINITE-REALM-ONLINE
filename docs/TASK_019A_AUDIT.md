# TASK 019-A AUDIT — HIỆN TRẠNG HỆ THỐNG ASSET 3D

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày kiểm toán:** 2026-12-29
- **Baseline:** Task 001 → Task 018 (commit `991d25828085765c63e7ab6c309932d78d48bc04`)
- **Engine hiện tại:** Babylon.js `9.40.0` (`@babylonjs/core`) + React `19.3.1` + TypeScript + Vite `8.4.6`
- **Phạm vi kiểm toán:** Chỉ kiểm tra hệ thống 3D hiện có — **không thay đổi gameplay, server authority hay database**.

---

## 1. Tổng hợp hiện trạng các hệ thống 3D

| Module / File | Cơ chế render hiện tại | Khả năng thay bằng GLB/GLTF | Ghi chú kiểm toán |
| --- | --- | :---: | --- |
| `PlayerCharacter.ts` | 100% Procedural Mesh (`ProceduralAnimeCharacterModel`, ~25 primitive meshes) | **Cao — Đã có `ICharacterModel` & `attachModel()`** | Đã tách `rootNode` khỏi `model.visualRoot`; sẵn 8 `EquipmentAttachmentPoints`; sẵn thuộc tính optional `animationGroups?: Map<string, AnimationGroup>` |
| `CharacterAnimator.ts` | Procedural joint damping (`ProceduralCharacterRig`) + stub `updateAnimationGroups()` | **Cao — Cần mở rộng cho combat overlays & cross-fade** | Stub hiện tại chỉ map trực tiếp 5 trạng thái (`IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`), chưa hỗ trợ alias tên animation khác nhau giữa các file GLB và chưa hỗ trợ animation `ATTACK`, `HURT`, `DEAD` trên GLB |
| `CharacterController.ts` | Điều khiển vật lý, hướng di chuyển theo camera, nhảy, tốc độ, animation state | **Không sửa** | Chỉ gọi `character.getPosition()`, `character.setRotationY()`, `character.getModel()` và `animator.update()` — hoàn toàn độc lập khỏi loại mesh |
| `ThirdPersonCamera.ts` | `ArcRotateCamera` bám theo `characterPosition + targetOffsetY` + ground clearance | **Không sửa** | Không phụ thuộc mesh bên trong `PlayerCharacter` |
| `EquipmentVisualManager.ts` | Procedural Mesh (`WEAPON`, `HELMET`, `CHEST`, `GLOVES`, `BOOTS`, `ACCESSORY`) gắn vào 8 `TransformNode` sockets | **Cao** | Đã đọc `character.getModel().attachmentPoints`, có `materialCache` nội bộ và cleanup sạch trên swap/unequip. Cần hỗ trợ gắn GLB theo `assetId` mà không làm rò rỉ mesh/material |
| `NPCManager.ts` / `NPCModelFactory.ts` | 100% Procedural Mesh (`aeliana_guide`, `blacksmith`, `scholar`) với `NPCMaterialPalette` dùng chung | **Cao — Đã có `INPCModel` & `gltfAssetPath?: string`** | Có `NPCEntity` bọc `INPCModel` + `NPCNameplate` 3D billboard + cylinder collider |
| `EnemyManager.ts` / `EnemyModelFactory.ts` | 100% Procedural Mesh (`forest_wolf`, `dungeon_wolf`, `skeleton_guard`, `ancient_guardian_elite`, `ancient_ruin_guardian_boss`) | **Cao — Đã có `IEnemyModel` & `gltfAssetPath?: string`** | Hỗ trợ 7 trạng thái `EnemyAIState`, `setHitFlash`, `setVisible`, `setPhaseTint(1\|2\|3)` cho Boss |
| `BossManager.ts` | Điều phối `BossAI`, `BossPhaseManager`, `BossSkillManager`, spawn Boss qua `EnemyManager` | **Không sửa AI** | Boss dùng chính `EnemyEntity` + `IEnemyModel`; chỉ cần giữ nguyên interface `IEnemyModel` và `setPhaseTint` |
| `WorldStateRenderer.ts` | Render authoritative từ Colyseus `WorldState`: `RemotePlayerManager`, server Enemies/Boss, server LootDrops, Dungeon Gates, Telegraphs | **Cao — Cần đồng bộ asset qua `ModelCache`** | Đang tạo riêng `EnemyMaterialPalette` + `LootMaterialPalette` mỗi instance; khi chuyển sang GLB bắt buộc dùng chung `ModelCache` / `AssetContainer.instantiateModelsToScene` để không load trùng |
| `WorldManager.ts` / `MapManager.ts` / `ZoneManager.ts` | Procedural builders (`TerrainBuilder`, `StartingCityBuilder`, `OutdoorZoneBuilder`, `DungeonGateBuilder`, `DungeonMapBuilder`) + `WorldMaterialPalette` | **Trung bình → Cao (theo Zone streaming)** | Hiện `MapManager.loadMap()` dựng toàn bộ 4 Zone của Floor 1 cùng lúc (~580 mesh, ~108 collider, 2 đèn cố định + `ShadowGenerator`). Chưa có cơ chế Zone-based GLB streaming |
| `WorldScene.ts` | Legacy scene prototype Task 004 (hiện không được `GameEngine` dùng trực tiếp, giữ lại cho tham chiếu) | **Giữ nguyên** | Dùng `StandardMaterial` + `DynamicTexture` cục bộ |
| `GameEngine.ts` | Single Babylon `Engine` + `Scene` + render loop + lifecycle disposal | **Giữ nguyên kiến trúc** | Quản lý toàn bộ vòng đời và giải phóng tài nguyên trong `dispose()` |

---

## 2. Phát hiện quan trọng & Hạn chế hiện tại

1. **Thiếu bộ nạp GLTF/GLB chính thức (`@babylonjs/loaders`):**
   - `apps/web/package.json` mới cài `@babylonjs/core: ^9.40.0`, **chưa cài `@babylonjs/loaders`**.
   - Cần cài đúng phiên bản `@babylonjs/loaders` đồng bộ với `@babylonjs/core` (9.40.0) và đăng ký side-effect loader (`@babylonjs/loaders/glTF`).
2. **Chưa có thư mục lưu trữ asset tĩnh (`apps/web/public/assets/`):**
   - Thư mục `apps/web/public/` chưa tồn tại. Toàn bộ hình ảnh/mô hình hiện sinh bằng `MeshBuilder` và `DynamicTexture`.
3. **Quản lý Material & Texture còn phân tán:**
   - Mỗi subsystem tự tạo palette `StandardMaterial` riêng (`WorldMaterialPalette`, `NPCMaterialPalette`, `EnemyMaterialPalette`, `LootMaterialPalette`, `EquipmentVisualManager.materialCache`, `PlayerCharacter` tạo `StandardMaterial` mới theo từng instance).
   - Chưa có hệ thống **PBRMaterial (`PBRMetallicRoughnessMaterial` / `PBRMaterial`)** dùng chung hay cache `Texture` toàn cục để tránh nhân bản texture khi nhiều entity cùng dùng chung 1 asset GLB.
4. **Chưa có Centralized Skeleton & Bone Mapping:**
   - Hiện chưa có bản đồ chuẩn hóa tên xương (Humanoid Mixamo / Khronos / Rigify / Blender / VRM → canonical bone roles: `ROOT`, `HIPS`, `SPINE`, `CHEST`, `HEAD`, `LEFT_HAND`, `RIGHT_HAND`, `LEFT_FOOT`, `RIGHT_FOOT`) và ánh xạ tự động sang 8 socket trang bị (`EquipmentAttachmentPoints`).
5. **Chưa có Asset Loading Lifecycle & Zone Streaming:**
   - Chưa có `AssetRegistry`, `AssetManifest`, `AssetLoader` (async, dedupe in-flight promises, retry with backoff, progress tracking, fallback model), `ModelCache` (dựa trên `AssetContainer`), `AnimationAssetManager`, `AssetDisposalManager` và `ZoneAssetStreamer`.
6. **Công cụ trên máy phát triển:**
   - Đã có Node.js `v24.22.1`, Python `3.13.17`, Chrome GPU (ANGLE D3D11 WebGL2).
   - **Blender chưa được cài đặt** trên máy Windows hiện tại; do đó ưu tiên nguồn asset miễn phí có giấy phép mở xác minh được (`KhronosGroup/glTF-Sample-Assets` CC0/CC-BY-4.0, Kenney CC0, Poly Haven CC0) và/hoặc công cụ đóng gói GLB 2.0 chuẩn xác cho các placeholder thử nghiệm nếu cần, ghi nhận trung thực 100% nguồn & giấy phép trong `docs/ASSET_LICENSES.md`.

---

## 3. Các phụ thuộc Gameplay TUYỆT ĐỐI KHÔNG ĐƯỢC PHÁ VỠ

1. `CharacterController` + `GroundPhysics` + `InputManager` (`WASD`, `Shift`, `Space`, `E`, `F/LMB`, `1-4`, `C/B/V/J/G`).
2. `ThirdPersonCamera` (orbit, zoom, ground clearance).
3. `CombatManager`, `SkillManager`, `EquipmentManager` (6 slots + Final Stats), `InventoryManager`, `QuestManager`, `DungeonManager`, `BossManager`.
4. `WorldStateRenderer` + `RealtimeClient` (Colyseus 20 Hz Server-Authoritative cutover — 0 local simulation khi ONLINE).
5. `PartyHUD` / `PartyManager`, `GuildPanel` / `GuildService` / `GuildRealtimeCoordinator`, `MapTransitionManager`.
6. `PlayerCharacter` chính thức trong thế giới game **vẫn giữ nguyên procedural prototype trong Task 019-A** (chưa thay thế model chính thức cho đến Task 019-B).
