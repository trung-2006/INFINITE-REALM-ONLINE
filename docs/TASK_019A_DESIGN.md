# TASK 019-A DESIGN — 3D ASSET PIPELINE FOUNDATION

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Mục tiêu:** Xây dựng nền tảng quản lý, tải, cache, gán xương/socket, animation, PBR material, giải phóng tài nguyên và streaming theo Zone cho toàn bộ tài nguyên 3D GLB/GLTF trong Babylon.js 9 — sẵn sàng thay thế dần procedural mesh ở Task 019-B+ mà **không sửa gameplay hay server authority**.

---

## 1. Cấu trúc thư mục Asset tĩnh (`apps/web/public/assets/`)

```text
apps/web/public/assets/
├── manifest.json          # AssetManifest tĩnh đồng bộ với AssetRegistry
├── characters/            # Humanoid player / archetype GLB models
├── npcs/                  # NPC GLB models
├── monsters/              # Regular & elite monster GLB models
├── bosses/                # Boss GLB models
├── weapons/               # Sword, staff, axe, bow GLB models
├── armor/                 # Helmet, chest, gloves, boots, accessory GLB models
├── environments/          # Environment props, architecture, portals, bridges
├── vegetation/            # Trees, grass, bushes, foliage
├── buildings/             # City houses, clock tower, walls, gates
├── effects/               # Mesh VFX assets
├── textures/              # Shared PBR albedo/normal/metallicRoughness/emissive maps
└── ui/                    # 2D/3D UI icons & badges
```

---

## 2. Kiến trúc Module Asset Pipeline (`apps/web/src/game/assets/`)

```text
apps/web/src/game/assets/
├── types/
│   └── Asset.types.ts              # AssetCategory, AssetManifestEntry, SkeletonRole, LoadProgress, Diagnostics
├── config/
│   ├── AssetManifest.ts            # Typed manifest định nghĩa toàn bộ asset chuẩn + metadata + license ref
│   └── SkeletonMapping.ts          # Centralized bone name mapping (Mixamo/Khronos/Rigify/VRM -> Canonical roles & 8 Equipment sockets)
├── AssetRegistry.ts                # Đăng ký, tra cứu theo assetId / category / zoneId; validate duplicate IDs
├── MaterialManager.ts              # Shared PBRMaterial & Texture cache (ref-counted, không clone texture thừa)
├── AssetDisposalManager.ts         # Quản lý & giải phóng triệt để AssetContainer, InstancedEntries, Meshes, Skeletons, AnimationGroups, Materials, Textures
├── ModelCache.ts                   # Lưu trữ AssetContainer theo assetId, ref-counting, instantiateModelsToScene / createInstance / thin instances
├── AssetLoader.ts                  # Async GLB/GLTF loader (@babylonjs/loaders/glTF), in-flight dedupe, retry backoff, progress callback, fallback model
├── AnimationAssetManager.ts        # Ánh xạ AnimationGroup linh hoạt (canonical states -> GLB clip aliases), smooth weight blending, loop/once control
├── adapters/
│   ├── GltfCharacterModel.ts       # Triển khai ICharacterModel cho Player GLB (giữ 100% hợp đồng CharacterController & EquipmentVisualManager)
│   ├── GltfEntityModel.ts          # Interface & adapter chung cho NPC (INPCModel), Enemy & Boss (IEnemyModel) theo assetId
│   └── EnvironmentAssetPipeline.ts # InstancedMesh, ThinInstance, LOD, frustum culling, shared PBR materials & Zone-based streaming
├── showcase/
│   └── AssetShowcaseScene.ts       # Visual Quality Gate: trưng bày Humanoid GLB + Monster GLB + Environment GLB + Weapon GLB + PBR Material Test + 20x Zone Load/Unload Bench
└── index.ts
```

---

## 3. Cơ chế kỹ thuật cốt lõi

### A. Chống load trùng & Cache bằng `AssetContainer` (`AssetLoader` + `ModelCache`)
1. Khi nhiều entity yêu cầu cùng 1 `assetId` đồng thời, `AssetLoader` tái sử dụng **1 Promise đang bay (`inFlightLoads`)** duy nhất — không bao giờ phát sinh 2 request HTTP song song cho cùng 1 file `.glb`.
2. Sau khi tải xong qua `LoadAssetContainerAsync`, dữ liệu gốc nằm trong `ModelCache` (không thêm trực tiếp vào scene).
3. Mỗi entity mới gọi `ModelCache.instantiate(assetId)` → `container.instantiateModelsToScene(nameFn, false, { doNotInstantiate: false })` giúp **dùng chung Geometry Buffer, Material và Texture** trên GPU.
4. Khi tải thất bại: thử lại tối đa `maxRetries` (mặc định 2 lần, exponential backoff), sau đó tự động trả về **Fallback Model** có đánh dấu `isFallback: true` để game không bao giờ crash.

### B. Centralized Skeleton & Equipment Socket Mapping (`SkeletonMapping.ts`)
- Định nghĩa tập vai trò xương chuẩn (`CanonicalBoneRole`): `ROOT`, `HIPS`, `SPINE`, `CHEST`, `NECK`, `HEAD`, `LEFT_UPPER_ARM`, `LEFT_FOREARM`, `LEFT_HAND`, `RIGHT_UPPER_ARM`, `RIGHT_FOREARM`, `RIGHT_HAND`, `LEFT_THIGH`, `LEFT_SHIN`, `LEFT_FOOT`, `RIGHT_THIGH`, `RIGHT_SHIN`, `RIGHT_FOOT`.
- Hỗ trợ tự động nhận dạng tên xương phổ biến (Khronos `CesiumMan`/`RiggedFigure`, Mixamo `mixamorig:*`, Rigify/Blender `DEF-*`, VRM/Unity Humanoid) bằng bảng chuẩn hóa tập trung — **tuyệt đối không hardcode tên bone rải rác**.
- Tự động tạo 8 `TransformNode` khớp đúng interface `EquipmentAttachmentPoints` (`weaponSocket`, `helmetSocket`, `chestSocket`, `leftGloveSocket`, `rightGloveSocket`, `leftBootSocket`, `rightBootSocket`, `accessorySocket`) và gắn `attachToBone(bone, skinnedMesh)` hoặc fallback vào `visualRoot` offset chuẩn tỷ lệ chiều cao.

### C. Tích hợp không phá vỡ Gameplay (Sections V, VI, VII)
- **Player (`GltfCharacterModel` implements `ICharacterModel`):** Hỗ trợ đầy đủ vị trí, xoay, di chuyển, animation (`IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`, `ATTACK`, `HURT`, `DEAD`), gắn vũ khí/giáp vào 8 socket, phản ứng trúng đòn (`setHitFlash`), trạng thái chết. `CharacterController`, `ThirdPersonCamera`, `CombatManager`, `EquipmentVisualManager` **không cần sửa logic**.
- **NPC / Enemy / Boss (`GltfNpcModel` implements `INPCModel`, `GltfEnemyModel` implements `IEnemyModel`):** Tải theo `assetId`, áp dụng `SkeletonMapping`, `AnimationAssetManager`, `scale`, material tint (bao gồm Boss Phase 1/2/3 emissive shift & hit flash) và `dispose()` sạch 100%.
- **Environment Pipeline (`EnvironmentAssetPipeline`):** Hỗ trợ `Mesh.createInstance()`, `ThinInstance` (`thinInstanceSetBuffer` cho cây/đá/cỏ dày đặc), `addLODLevel`, `alwaysSelectAsActiveMesh = false` (frustum culling mặc định), shared PBR materials và **Zone Streaming** (`loadZone(zoneId)` / `unloadZone(zoneId)`) chỉ giữ tài nguyên của Zone đang hoạt động.

### D. Visual Quality Gate — Asset Showcase Scene (`#asset-showcase`)
- Mở qua URL `http://localhost:5173/#asset-showcase` hoặc nút `Assets` trên thanh công cụ (chế độ kiểm tra độc lập, không ảnh hưởng màn hình Auth/Game World).
- Hiển thị đồng thời trong studio ánh sáng PBR chất lượng cao (Hemispheric + Key Directional Shadow + Rim Fill + Reflective Pedestals + Reference 1m Grid):
  1. **Humanoid GLB** (có Skeleton + Animation + gắn Weapon GLB vào `weaponSocket` theo thời gian thực!).
  2. **Monster GLB** (có Skeleton + đa animation `Survey` / `Walk` / `Run`).
  3. **Environment GLB** (PBR prop với Normal/Roughness/Metallic/Emissive maps + Instanced cloning).
  4. **Weapon GLB** (kiếm PBR xoay trưng bày + gắn thử vào tay Humanoid).
  5. **PBR Material Calibration Test** (nhiều mức Metallic × Roughness thật để kiểm chuẩn ánh sáng).
- Bảng điều khiển trực quan cho phép: chuyển Animation clip, bật/tắt Weapon Attachment, chạy **20 chu kỳ Load/Unload Zone Stress Test** ngay trên trình duyệt, và đọc live telemetry (FPS, load time ms, mesh/material/texture/skeleton count, JS heap MB, cache hits).
