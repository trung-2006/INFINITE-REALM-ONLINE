# TASK 019-B-P — CHARACTER RENDERING PERFORMANCE OPTIMIZATION DESIGN

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** `ca0bfee129761ae5437bb6dc23f11cd31dd8c538`
- **Kiến trúc mục tiêu:** Tối ưu hóa 100% ở phía **Client Rendering Layer** — giữ nguyên tuyệt đối **Server Authority**, **Colyseus WorldState Protocol**, **PostgreSQL Persistence**, **ModelCache**, **SkeletonMapping**, **anime_swordsman_player.glb** và chất lượng **Local Player**.

---

## 1. Tổng quan kiến trúc mô-đun

```text
AssetLoader.preloadAsset()
  └─> ModelCache.put()
        └─> ContainerMeshOptimizer.optimizeContainer()  [Chạy 1 lần / AssetContainer]
              ├── 1. Deduplicate identical Skeletons (3x91 -> 1x91 bones)
              ├── 2. Merge same-(parent, skeleton, material) non-morph meshes (131 -> 14 meshes)
              └── 3. Enable skeleton.doNotSyncBoundingInfo = true

GameEngine (Render Loop)
  ├── Local Player (FULL QUALITY — KHÔNG ÁP DỤNG LOD)
  │     ├── GltfCharacterModel (14 merged meshes, 1 skeleton, full 60+ Hz anim)
  │     └── Shadow Casters: silhouette meshes (Body/Cloth/Hair/Face + Weapon, skip tiny eye decals)
  │
  └── WorldStateRenderer (sync chỉ khi snapshot thay đổi)
        └── RemotePlayerManager
              ├── RemoteCharacterLOD (NEAR 0-15m | MID 15-35m | FAR 35-70m | CULLED >70m/Frustum)
              │     ├── NEAR   : full anim (0s interval), nameplate ON, full gear, shadow-eligible
              │     ├── MID    : throttled anim (~24 Hz) + skipped non-step skeleton prepare, nameplate ON, shadow OFF
              │     ├── FAR    : throttled anim (~10 Hz) + skipped non-step skeleton prepare, nameplate OFF, shadow OFF
              │     └── CULLED : rootNode.setEnabled(false), anim paused (0 evals, 0 draws), cached model kept
              │
              └── CharacterShadowBudgetManager
                    ├── Tracks active remote shadow casters cleanly (0 stale casters)
                    └── Grants shadow casting to <= maxRemoteShadowCasters (default 2) closest NEAR remotes
```

---

## 2. Thiết kế chi tiết từng thành phần

### 2.1. `apps/web/src/game/assets/ContainerMeshOptimizer.ts`
- **Nguyên tắc an toàn:**
  - Không thay đổi tệp `.glb` trên đĩa; tối ưu trực tiếp trên `AssetContainer` sau khi `LoadAssetContainerAsync` hoàn tất và **trước** khi `ModelCache` nhân bản ra các entity.
  - **Bước 1 — Skeleton Deduplication:** So sánh từng cặp `Skeleton` trong `container.skeletons`: chỉ hợp nhất khi có cùng số lượng bone, tên bone khớp theo thứ tự, `parent` index khớp, cùng `linkedTransformNode` và sai số tối đa phần tử của `inverseBindMatrices` `< 1e-5`. Khi khớp, trỏ toàn bộ mesh đang dùng skeleton trùng về `canonicalSkeleton`, xóa skeleton thừa khỏi `container.skeletons` và `dispose()`.
  - **Bước 2 — Same-Material Mesh Merging:** Nhóm các `Mesh` trong `container.meshes` có cùng `(parent, skeleton, material)`, `getTotalVertices() > 0`, `!morphTargetManager`, cùng thuộc tính vertex (vị trí, normal, uv, matricesIndices/Weights) và `group.length >= 2`. Gọi `Mesh.MergeMeshes(group, true, true, undefined, false, false)`, gán lại `merged.parent`, `merged.skeleton`, `merged.material`, `merged.isPickable = false`, và cập nhật `container.meshes`.
  - **Bước 3 — Skeleton Runtime Flag:** Đặt `skeleton.doNotSyncBoundingInfo = true` trên mọi skeleton để tránh CPU quét lại 24,858 đỉnh tính bounding box mỗi frame.
  - Trả về `ContainerOptimizationStats` (`meshesBefore`, `meshesAfter`, `skeletonsBefore`, `skeletonsAfter`, `mergedGroups`) để chẩn đoán minh bạch.

### 2.2. `apps/web/src/game/network/RemoteCharacterLOD.ts`
- **Cấu hình có thể điều chỉnh (`RemoteCharacterLODConfig`):**
  ```ts
  export interface RemoteCharacterLODConfig {
    readonly nearMaxDistance: number;       // default: 15m
    readonly midMaxDistance: number;        // default: 35m
    readonly farMaxDistance: number;        // default: 70m
    readonly hysteresisMeters: number;      // default: 1.5m
    readonly midAnimIntervalSec: number;    // default: 1 / 24 (~24 Hz)
    readonly farAnimIntervalSec: number;    // default: 1 / 10 (~10 Hz)
    readonly showNameplateInFar: boolean;   // default: false
    readonly useFrustumCulling: boolean;    // default: true
    readonly frustumRadiusMeters: number;   // default: 2.2m
  }
  ```
- **Chống nhấp nháy ranh giới (Hysteresis):**
  - Khi hạ bậc (`NEAR -> MID` ở `15m`, `MID -> FAR` ở `35m`, `FAR -> CULLED` ở `70m`), chỉ tăng bậc trở lại khi tiến gần hơn ngưỡng một khoảng `hysteresisMeters` (`13.5m`, `33.5m`, `68.5m`).
  - Kiểm tra frustum dùng `BoundingSphere(center, frustumRadiusMeters)` với `scene.activeCamera.isInFrustum(sphere)` — có đệm `2.2m` để không cắt nhầm nhân vật khi đang ở sát rìa khung hình hoặc đang vung kiếm.
- **Bảo toàn trạng thái khi chuyển LOD:**
  - Khi chuyển vào `CULLED`: lưu nguyên `targetPos`, `targetRotY`, `animState`, `isDead`, `equippedSlots`; KHÔNG dispose model hay trang bị.
  - Khi thoát khỏi `CULLED`: bật lại `rootNode.setEnabled(true)`, đặt ngay vị trí/góc quay theo `targetPos`/`targetRotY` (không trượt từ vị trí cũ hàng chục mét), khôi phục đúng `AnimationState` hiện hành.

### 2.3. Tối ưu Animation & Skeleton Throttling (`AnimationAssetManager.ts`, `GltfCharacterModel.ts`)
- **`AnimationAssetManager` mở rộng:**
  - `setLodPaused(paused: boolean)`: tạm dừng (`pause()`) các `AnimationGroup` đang chạy khi `CULLED` mà **không** gọi `stop()` hay làm mất `activeState`. Khi `playState()` được gọi trong lúc `lodPaused === true`, chỉ cập nhật `pendingState` — không tự đánh thức animation; khi rời `CULLED`, chuyển ngay sang `pendingState` đúng trạng thái mới nhất từ server!
  - `setStepInterval(intervalSec: number)`:
    - `<= 0` (Local Player & `NEAR`): chạy liên tục chuẩn Babylon (`isPlaying = true`, 0 thay đổi so với trước).
    - `> 0` (`MID` `1/24s`, `FAR` `1/10s`): tạm dừng tự chạy từng frame của Babylon và chỉ bước khung hình animation mỗi `intervalSec` giây thông qua `goToFrame(frame)` (có cộng dồn `stepAccum` nên tốc độ chuyển động thực tế giữ nguyên 100%, không bị chậm hay nhanh sai tốc độ!). Khi `state` thay đổi đột ngột (`IDLE -> ATTACK`, `HURT`, `DEAD`...), lập tức bước ngay lập tức trong frame đó để phản hồi combat/death chính xác!
  - Trả về `didStep: boolean` từ `update(dt)` để `GltfCharacterModel` biết frame nào cần `skeleton.prepare()` và frame nào có thể giữ nguyên ma trận xương trên GPU (chỉ bỏ qua sau khi skeleton đã `prepare` ít nhất 1 lần).
- **Bảo vệ chống reset animation khi `WorldState` cập nhật liên tục:**
  - `playState(state, speedRatio, fadeDuration)` giữ nguyên kiểm tra `this.activeState === state` (kể cả khi đang ở chế độ stepped/paused), tuyệt đối không gọi `reset()` khi server gửi lại cùng `animState`.

### 2.4. `apps/web/src/game/network/CharacterShadowBudgetManager.ts`
- **Cấu hình (`ShadowBudgetConfig`):**
  ```ts
  export interface ShadowBudgetConfig {
    readonly maxRemoteShadowCasters: number;  // default: 2
    readonly maxShadowDistanceMeters: number; // default: 15m
    readonly hysteresisMeters: number;        // default: 1.5m
    readonly rebalanceIntervalSec: number;    // default: 0.2s
  }
  ```
- **Cơ chế hoạt động:**
  - Local Player đăng ký trực tiếp vào `ShadowGenerator` (qua `GltfCharacterModel.getShadowCasterMeshes()`, chỉ lọc bỏ các decal siêu nhỏ của mắt/lông mi không tạo bóng hình khối — giữ bóng thân/áo/tóc/vũ khí sắc nét 100%).
  - Remote Players **KHÔNG** tự động gọi `shadowGenerator.addShadowCaster()` trong `PlayerCharacter` hay `EquipmentVisualManager`; toàn bộ quyền bật/tắt shadow caster của Remote Players đi qua `CharacterShadowBudgetManager`.
  - Mỗi `0.2s` (hoặc khi số lượng/model remote thay đổi), `CharacterShadowBudgetManager` xếp hạng các remote player đang ở `NEAR` (không `CULLED`, khoảng cách `≤ maxShadowDistanceMeters` có hysteresis), chọn tối đa `maxRemoteShadowCasters` người gần nhất và cấp shadow cho `silhouette meshes + weapon`; mọi remote player còn lại được gỡ khỏi `shadowGenerator.removeShadowCaster(...)` sạch sẽ.
  - Khi remote player disconnect hoặc chuyển map (`setShadowGenerator`), manager gỡ toàn bộ caster đã cấp — đảm bảo **0 shadow caster leak**.

### 2.5. Tối ưu Material & Render Loop (`EquipmentVisualManager.ts`, `GameEngine.ts`)
- **`EquipmentVisualManager`:** Khi được khởi tạo kèm `AssetLoader`, gọi `this.assetLoader.materialManager.getOrCreatePbrMaterial(...)` thay vì tạo `PBRMetallicRoughnessMaterial` mới cho từng remote player → giảm tăng trưởng material theo số lượng người chơi về **0** (mọi remote mặc cùng món đồ dùng chung đúng 1 PBR material trên GPU!). Giữ nguyên cleanup cục bộ nếu không có `assetLoader`.
- **`GameEngine.ts`:**
  - Đặt `preserveDrawingBuffer: false` trong `new Engine(...)`.
  - Đặt `this.scene.skipPointerMovePicking = true`.
  - Deduplicate `worldStateRenderer.syncFromWorldState(...)` trong render loop bằng `lastSyncedWorldSnapshot` + `lastSyncedDungeonId` để chỉ chạy diff khi Colyseus thực sự phát snapshot mới.
  - Bổ sung phương thức đọc chẩn đoán `getCharacterPerformanceDiagnostics()` (chỉ đọc, không đổi gameplay) phục vụ benchmark và QA tự động (thống kê số remote theo từng mức `NEAR`/`MID`/`FAR`/`CULLED`, số remote đang đổ bóng, `shadowBudgetMax`, số animation step/s, và kết quả `ContainerMeshOptimizer`).

---

## 3. Rủi ro & Kế hoạch kiểm soát

1. **Rủi ro hiển thị khi gộp mesh có skinning (`Mesh.MergeMeshes`):**
   - *Kiểm soát:* Chỉ gộp các mesh có cùng `(parent, skeleton, material)` và `0` morph targets; kiểm tra thực tế bằng ảnh chụp cận cảnh mặt/tóc/trang bị của cả `#player-showcase` lẫn in-game multiplayer (`019b` + `019b-hf`).
2. **Rủi ro lệch socket trang bị sau khi hợp nhất 3 skeleton thành 1:**
   - *Kiểm soát:* Chỉ hợp nhất khi danh sách bone names, thứ tự, `linkedTransformNode` và `inverseBindMatrices` trùng khớp hoàn toàn; xác minh `mappedBones = 18`, `boneAttachedSockets = 8/8` và tất cả 6/6 slot trang bị trên Client A & Client B.
3. **Rủi ro animation bị đứng hình hoặc mất đồng bộ khi chuyển `CULLED -> NEAR`:**
   - *Kiểm soát:* Viết test tự động chuyển vị trí remote qua cả 4 mức `NEAR -> MID -> FAR -> CULLED -> NEAR` + kích hoạt `RUN`/`ATTACK`/`DEAD`, xác nhận phục hồi đúng vị trí, góc quay, animation state và 0 resource leak.
4. **Rủi ro rò rỉ tài nguyên trên 20× reconnect và 20× load/unload:**
   - *Kiểm soát:* Chạy nguyên bản toàn bộ bộ test Task 019-B (`14/14`), Task 019-B-HF (`13/13`), Task 015-A (`9/9` + `20/20` reconnect) mà không sửa bất kỳ assertion nào.
