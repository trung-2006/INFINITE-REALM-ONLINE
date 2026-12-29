# TASK 019-B AUDIT — MAIN PLAYER ANIME 3D CHARACTER

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày thực hiện:** 2026-12-29
- **Baseline:** Task 001 → Task 019-A (commit `6eab2d09f750b5ff85261336581c75038f8e75fe`)

---

## 1. Kết quả kiểm tra Pre-Flight Bugs (Section II)

| # | Vị trí mã nguồn | Hiện trạng đã xác nhận | Tác động lỗi | Hướng khắc phục |
| --- | --- | --- | --- | --- |
| 1 | `ModelCache.buildFallbackHandle` (`apps/web/src/game/assets/ModelCache.ts`) | Đã thêm `handle` vào `activeInstances`, tuy nhiên thiếu kiểm tra an toàn khi `proxy` đã bị dispose cùng parent hoặc khi `AssetLoader.dispose()` gọi giải phóng hàng loạt; thiếu getter/đếm riêng cho fallback instance để regression test xác minh trực tiếp. | Nguy cơ sót reference hoặc lỗi dispose lặp nếu parent node bị hủy trước `AssetLoader.dispose()`. | Đảm bảo đăng ký rõ ràng trong `activeInstances`, set `alwaysSelectAsActiveMesh = false`, bảo vệ idempotent disposal (`!isDisposed()`), đảm bảo `AssetLoader.dispose()` giải phóng 100% fallback mesh/node/material (`0` leak). |
| 2 | `GltfCharacterModel.setDamageReaction` (`apps/web/src/game/assets/adapters/GltfCharacterModel.ts:101-107`) | **LỖI XÁC NHẬN:** Gán trực tiếp `mesh.material.emissiveColor = active ? new Color3(...) : Color3.Black()` trên `PBRMaterial` dùng chung từ `ModelCache`. | 1) Khi Player A bị đánh, **tất cả Remote Players dùng chung material đều nhấp nháy đỏ theo**.<br>2) Khi tắt flash, đặt lại `Color3.Black()` làm **mất màu phát sáng gốc** (Aether accents). | Thay bằng cơ chế per-mesh `renderOverlay` / `overlayColor` / `overlayAlpha` của Babylon.js kèm lưu/khôi phục trạng thái trước đó của từng mesh. **Không bao giờ sửa shared Material**, 0 clone material/texture, khôi phục chính xác 100%. |
| 3 | `GltfCharacterModel.attachEquipmentAsset` (`apps/web/src/game/assets/adapters/GltfCharacterModel.ts:81-91`) | **LỖI XÁC NHẬN:** Gọi `this.detachEquipmentAsset(slot)` **trước** `await loader.loadAndInstantiate(...)` và không có request token chống race condition. | 1) Hai lệnh equip đồng thời trên cùng 1 slot gây **leak mesh/handle** của lệnh trước.<br>2) Nếu asset mới lỗi/fallback, trang bị cũ đã bị tháo mất (không atomic).<br>3) Nếu `detach`/`dispose` xảy ra khi đang `await`, asset mới vẫn gắn vào socket đã hủy và leak. | Bổ sung `slotRequestSeq` tăng đơn điệu cho từng slot. Tải và xác thực asset mới **trước** (`parent = null`), hủy ngay nếu bị vượt mặt/disposed/fallback (khi `atomicSwap`), chỉ dispose trang bị cũ và gán parent socket khi asset mới hợp lệ 100%. |

---

## 2. Kiểm tra kiến trúc Player, Equipment & Multiplayer

1. **`PlayerCharacter` (`apps/web/src/game/character/PlayerCharacter.ts`)**:
   - Đã tách biệt `rootNode` (world position do `CharacterController` & `GroundPhysics` điều khiển) và `model.visualRoot` (yaw & visual hierarchy).
   - `attachModel(nextModel: ICharacterModel)` cho phép hoán đổi `ProceduralAnimeCharacterModel` → `GltfCharacterModel` ngay trong runtime mà không sửa `CharacterController`, `InputManager`, `GroundPhysics`, `ThirdPersonCamera`, `CombatManager`, `SkillManager`, `PlayerHealth`.
   - Giữ nguyên `ProceduralAnimeCharacterModel` làm fallback hợp lệ (không xóa).

2. **`CharacterAnimator` & `AnimationAssetManager`**:
   - Hiện tại `CharacterAnimator.updateAnimationGroups()` chuyển clip cứng (`stop()` → `start()`), chưa có **crossfade** mượt (`enableBlending` / `blendingSpeed` hoặc weight blending) và chưa hỗ trợ đầy đủ 11 trạng thái (`LAND`, `ATTACK_2`, `SKILL`), cũng như tốc độ animation chưa scale theo tốc độ di chuyển thật.
   - Cần nâng cấp `AnimationAssetManager` hỗ trợ **smooth crossfade**, scale tốc độ `WALK`/`RUN` theo `horizontalSpeed`, ngăn tạo trùng `AnimationGroup`, và hỗ trợ đầy đủ 11 clip: `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`, `LAND`, `ATTACK`, `ATTACK_2`, `SKILL`, `HURT`, `DEAD`.

3. **`EquipmentVisualManager` (`apps/web/src/game/equipment/EquipmentVisualManager.ts`)**:
   - Đang gắn 6 slot (`WEAPON`, `HELMET`, `CHEST`, `GLOVES`, `BOOTS`, `ACCESSORY`) lên `character.getModel().attachmentPoints`.
   - Cần hỗ trợ **tái gắn toàn bộ trang bị đang mặc** khi `PlayerCharacter` hoàn tất nạp bất đồng bộ `GltfCharacterModel` (`refreshAllAttachedVisuals()`), ưu tiên gắn GLB vũ khí thực (`aether_broadsword.glb`) cho slot `WEAPON` khi có `AssetLoader` (kèm PBR calibration chính xác với 6 socket trên xương `HUMANOID_ANIME_PLAYER`), giữ stats & server authority hoàn toàn ở `EquipmentManager` và Backend.

4. **Multiplayer (`PlayerState.ts`, `WorldRoom.ts`, `WorldStateAdapter.ts`, `WorldStateRenderer.ts`, `RemotePlayerManager.ts`)**:
   - `RemotePlayerManager` hiện chỉ khởi tạo `PlayerCharacter` (procedural) và chưa nâng cấp lên shared cached `GltfCharacterModel` (dùng chung `AssetContainer` trong `ModelCache` để không tải lại `.glb`).
   - `RemotePlayerManager` chưa nhận overlay `ATTACK`, `SKILL`, `HURT`, `DEAD` và chưa hiển thị trang bị 6 slot của người chơi khác.
   - `AuthVerifier.verifyCharacterJoin` đã nạp sẵn `record.equipments` từ PostgreSQL; `PlayerState` có thể đồng bộ chuỗi read-only `equippedSlots` (chỉ server đọc từ PostgreSQL — không tin itemId từ client, không sửa DB schema, không sửa Combat Authority) để Client B thấy chính xác trang bị, nhân vật Anime, hướng quay, animation di chuyển/đánh/skill/chết của Client A.

---

## 3. Khảo sát & Tuyển chọn Asset 3D Anime Nam Chính (Section III–IV)

Đã kiểm tra thực tế các nguồn mở miễn phí, đọc trực tiếp binary glTF 2.0 header và ảnh render thumbnail:
- **Loại bỏ** `Darkness_Shibu.vrm` & `Sendagaya_Shibu.vrm` (CC0 nhưng là nhân vật nữ).
- **Loại bỏ** `AvatarSample_C.vrm` (nhân vật nam nhưng dùng giấy phép riêng "Other", không phải CC0 thuần).
- **Lựa chọn chính thức:** **`HairSample_Male.vrm`** (Pixiv VRoid Studio Official Sample — **CC0-1.0 Public Domain**, `commercialUssageName: "Allow"`, `allowedUserName: "Everyone"`):
  - Nhân vật **nam trẻ trưởng thành phong cách Anime**, mắt xanh Aether, tóc lớp nhọn đặc trưng Anime, `24,858` tam giác, đầy đủ bộ xương chuẩn Humanoid `J_Bip_*` với bind-pose identity `R=[0,0,0,1]`.
  - Nguồn gốc minh bạch, cần xử lý chuyển đổi sang **`.glb` chuẩn PBR 1K** (`anime_swordsman_player.glb`), thiết kế lại texture trang phục thành **Dark Navy / Silver / White / Aether Blue Anime Fantasy Swordsman**, cắt bỏ thumbnail & matcap thừa (giảm từ `18.0 MB` xuống `~3–4 MB`), và đóng gói đầy đủ **11 skeletal `AnimationGroup` thực tế** vào file `.glb`.
