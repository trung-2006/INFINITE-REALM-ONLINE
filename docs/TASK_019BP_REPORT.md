# TASK 019-B-P REPORT — CHARACTER RENDERING PERFORMANCE OPTIMIZATION

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thành:** 2026-12-30
- **Baseline Commit:** `ca0bfee129761ae5437bb6dc23f11cd31dd8c538` (Task 019-B-HF-A)
- **Môi trường Benchmark:** Windows 11, Chrome GPU (`--headless=new --use-gl=angle --use-angle=d3d11 --enable-webgl`, `1366×768`), **30s warmup + 30s đo ổn định** trên cùng kịch bản (`scripts/benchmark-task019bp.mjs`):
  - **BEFORE Run Timestamp:** `2026-12-30T02:24:28.622Z` ([`benchmark-before.json`](./evidence/task019bp/benchmark-before.json))
  - **AFTER Run Timestamp:** `2026-12-30T04:01:48.361Z` ([`benchmark-after.json`](./evidence/task019bp/benchmark-after.json))
- **Trạng thái kiểm thử:**
  - **Task 019-B-P LOD / Shadow Budget / Optimizer Suite:** **`6/6 PASS`**
  - **Task 019-B Character Suite:** **`14/14 PASS`** (`B09` 20× Load/Unload `0 leak`, `B10` Showcase `83 FPS`, `B11` In-Game `100 FPS`)
  - **Task 019-B-HF Multiplayer 6/6 Gear Suite:** **`13/13 PASS`** (`HF00`–`HF12`, `HF11`: `84 FPS` w/ 5 remote → `110 FPS` cleanup, `0 leak`)
  - **Task 015-A Regression Suite:** **`9/9 PASS`** + **`20/20` reconnect `0 leak`**
  - **Build & Typecheck:** **`5/5 PASS`** (`vite build 2.02s`, `0` lỗi)
  - **Console / Page Errors:** **`0` / `0`**

---

## 1. Benchmark Trước & Sau Tối Ưu (30s Warmup + 30s Steady-State, Khớp Nguyên Văn JSON)

### 1.1. Tốc độ khung hình (FPS & Frame Time)

| Kịch bản (`30s` warmup + `30s` đo ổn định) | Mục tiêu | BEFORE Avg FPS | **AFTER Avg FPS** | Chênh lệch | BEFORE 1% Low | **AFTER 1% Low** | BEFORE Frame (ms) | **AFTER Frame (ms)** | Đạt mục tiêu |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1 Player** (`1_local_player`) | **`≥ 60 FPS`** | `32.1` | **`111.1`** | **`+246.1%` (3.46×)** | `18.6` | **`50.0`** | `31.13` | **`9.00`** | **PASS** |
| **2 Players** (`1L + 1R NEAR 6/6`) | **`≥ 50 FPS`** | `25.2` | **`79.3`** | **`+214.7%` (3.15×)** | `16.7` | **`45.0`** | `39.68` | **`12.61`** | **PASS** |
| **6 Players** (`1L + 5R NEAR`) | **`≥ 30 FPS`** | `12.8` | **`76.7`** | **`+499.2%` (5.99×)** | `7.9` | **`37.7`** | `78.39` | **`13.04`** | **PASS** |
| **11 Players** (`1L + 5N/3M/2F`) | *Đo trung thực* | `7.2` | **`77.7`** | **`+979.2%` (10.79×)** | `4.3` | **`49.3`** | `139.30` | **`12.87`** | **MEASURED** |

### 1.2. Tài nguyên đồ họa & Draw Calls (Hardware WebGL2 Counters)

| Kịch bản | Draw Calls / Frame (Before → After) | Meshes (Before → After) | Shadow Casters (Before → After) | Skeletons (Before → After) | Playing AnimGroups (Before → After) | Textures (Before → After) | JS Heap MB (Before → After) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1 Player** | `658.9 → 424.9` (**`-35.5%`**) | `666 → 549` (`-17.6%`) | `314 → 197` (**`-37.3%`**) | `3 → 1` (**`-66.7%`**) | `1.0 → 1.0` | `19 → 15` (`-21.1%`) | `272.59 → 202.75` (`-25.6%`) |
| **2 Players** | `960.9 → 492.9` (**`-48.7%`**) | `822 → 588` (`-28.5%`) | `469 → 235` (**`-49.9%`**) | `6 → 2` (**`-66.7%`**) | `2.0 → 2.0` | `23 → 17` (`-26.1%`) | `328.34 → 160.10` (`-51.2%`) |
| **6 Players** | `2,057.0 → 602.0` (**`-70.7%`**) | `1,390 → 688` (`-50.5%`) | `1,033 → 259` (**`-74.9%`**) | `18 → 6` (**`-66.7%`**) | `6.0 → 6.0` | `39 → 25` (`-35.9%`) | `619.22 → 170.87` (**`-72.4%`**) |
| **11 Players** | `3,433.7 → 715.0` (**`-79.2%`**) | `2,100 → 813` (`-61.3%`) | `1,738 → 259` (**`-85.1%`**) | `33 → 11` (**`-66.7%`**) | `10.1 → 6.0` (**`-40.6%`**) | `59 → 35` (`-40.7%`) | `940.87 → 184.60` (**`-80.4%`**) |

### 1.3. Cleanup & Reconnect Stability (Scenario 5 & 6)

- **Scenario 5 — Disconnect toàn bộ 10 Remote Players:** `meshesDelta: 0`, `materialsDelta: 0`, `texturesDelta: 0`, `skeletonsDelta: 0`, `animationGroupsDelta: 0`, `shadowCastersDelta: 0`, `jsHeap: 202.75 MB → 197.15 MB` (**0 LEAK**).
- **Scenario 6 — 20× Consecutive Reconnects:** `20/20 succeeded`, `meshesDelta: 0`, `materialsDelta: 0`, `texturesDelta: 0`, `skeletonsDelta: 0`, `animationGroupsDelta: 0` (`zeroLeak: true`).

---

## 2. Các thay đổi kiến trúc & Danh sách file đã tạo / sửa

| File | Vai trò & Thay đổi |
| --- | --- |
| [`apps/web/src/game/assets/ContainerMeshOptimizer.ts`](../apps/web/src/game/assets/ContainerMeshOptimizer.ts) *(Mới)* | Chạy **1 lần duy nhất** trong `ModelCache.put()` mà không sửa file `.glb` gốc: (1) hợp nhất 3 skeleton 91-bone trùng khớp IBM về 1 canonical full-`Root` skeleton (căn chỉnh gốc node `Face` về cùng không gian `Root`), giảm `3 → 1` skeleton; (2) gộp các primitive dùng chung vertex buffer & material bằng **nối index buffer** (`Hair001` `114 → 1` mesh giữ nguyên 7,775 đỉnh, `Body` `7 → 4`, `Face` `10 → 9`, tổng `132 → 15` meshes, `0` nhân đôi đỉnh, pixel-identical); (3) bật `mesh.doNotSyncBoundingInfo = true` cho skinned mesh. |
| [`apps/web/src/game/network/RemoteCharacterLOD.ts`](../apps/web/src/game/network/RemoteCharacterLOD.ts) *(Mới)* | Hệ thống **Remote Character LOD 4 bậc có cấu hình**: `NEAR` (`0–15m`), `MID` (`15–35m`, anim ~24 Hz), `FAR` (`35–70m`, anim ~10 Hz, ẩn nameplate), `CULLED` (`>70m` hoặc ngoài frustum camera, tắt render & pause animation, giữ nguyên model trong cache), có hysteresis `1.5m` chống nhấp nháy ranh giới. Tuyệt đối không tác động Local Player hay hitbox. |
| [`apps/web/src/game/network/CharacterShadowBudgetManager.ts`](../apps/web/src/game/network/CharacterShadowBudgetManager.ts) *(Mới)* | Quản lý ngân sách bóng đổ cho Remote Players (`maxRemoteShadowCasters = 2`, ưu tiên NEAR gần nhất trong tầm `15m` có hysteresis `1.5m`, chỉ bóng hình khối + vũ khí), theo dõi & thu hồi caster xác định (0 stale caster). Local Player luôn giữ chất lượng bóng đầy đủ ngoài ngân sách này. |
| [`apps/web/src/game/assets/ModelCache.ts`](../apps/web/src/game/assets/ModelCache.ts) | Gọi `optimizeLoadedAssetContainer()` khi cache container, gắn `doNotSyncBoundingInfo = true` cho instance mới, xuất `getOptimizationStats()`. |
| [`apps/web/src/game/assets/AnimationAssetManager.ts`](../apps/web/src/game/assets/AnimationAssetManager.ts) | Hỗ trợ `setLodPaused(paused)` cho `CULLED` (chốt trạng thái server chờ mà không reset clip) và `setStepInterval(intervalSec)` cho `MID`/`FAR` (bước khung hình theo chu kỳ giữ nguyên tốc độ thực, không reset khi `WorldState` lặp lại cùng trạng thái). Local Player & `NEAR` chạy liên tục nguyên bản. |
| [`apps/web/src/game/assets/adapters/GltfCharacterModel.ts`](../apps/web/src/game/assets/adapters/GltfCharacterModel.ts) | Lọc bỏ 8 decal mắt/lông mi siêu nhỏ khỏi `getShadowCasterMeshes()` (giảm shadow caster nhân vật xuống 7 mesh hình khối sắc nét), thêm `setLodAnimationConfig()` & bỏ qua `skeleton.prepare()` ở các frame không step đối với `MID`/`FAR`. |
| [`apps/web/src/game/equipment/EquipmentVisualManager.ts`](../apps/web/src/game/equipment/EquipmentVisualManager.ts) | Dùng **Reference-Counted Shared PBR Material Pool** theo `Scene` — mọi người chơi mặc cùng trang bị dùng chung 1 `PBRMetallicRoughnessMaterial` trên GPU và tự giải phóng khi `refCount = 0` (`0` nhân đôi, `0` leak); bổ sung `getShadowCasterMeshes(weaponOnly)`. |
| [`apps/web/src/game/character/PlayerCharacter.ts`](../apps/web/src/game/character/PlayerCharacter.ts) | Gỡ sạch shadow caster cũ trước khi `dispose()` khi swap procedural → GLB hoặc khi hủy nhân vật (ngăn 26 mesh procedural cũ tồn dư trong `shadowMap.renderList`). |
| [`apps/web/src/game/network/RemotePlayerManager.ts`](../apps/web/src/game/network/RemotePlayerManager.ts) | Tích hợp `RemoteCharacterLOD` + `CharacterShadowBudgetManager` + `clearPlayers()` an toàn qua reconnect (không làm mất `shadowGenerator`), xuất chẩn đoán LOD/Shadow. |
| [`apps/web/src/game/network/WorldStateRenderer.ts`](../apps/web/src/game/network/WorldStateRenderer.ts) | Truyền `localPlayerPos` & `activeCamera` vào `remotePlayers.update(...)`; gọi `remotePlayers.clearPlayers()` trong `clearAllDynamicEntities()`. |
| [`apps/web/src/game/engine/GameEngine.ts`](../apps/web/src/game/engine/GameEngine.ts) | Đặt `preserveDrawingBuffer: false`, `scene.skipPointerMovePicking = true`, deduplicate `syncFromWorldState()` khi snapshot trùng tham chiếu, giảm đồng bộ thừa các HUD tĩnh (`Inventory`/`Equipment`/`Quest`/`Dungeon`) từ 20 Hz xuống 2 Hz (vẫn cập nhật tức thì khi có thao tác), thêm `getCharacterPerformanceDiagnostics()`. |
| [`scripts/benchmark-task019bp.mjs`](../scripts/benchmark-task019bp.mjs), [`scripts/verify-task019bp-lod.mjs`](../scripts/verify-task019bp-lod.mjs) *(Mới)* | Script benchmark 30s+30s BEFORE/AFTER chuẩn hóa và bộ kiểm thử 6 hạng mục LOD/Shadow Budget/Optimizer/Material Pool. |

**Xác nhận tuân thủ 100% PHẦN J (không sửa):** `anime_swordsman_player.glb` (nguyên vẹn từng byte), `SkeletonMapping.ts`, `CharacterController.ts`, `CombatManager.ts`, `MapManager.ts` (ánh sáng môi trường giữ nguyên), `apps/realtime` (server authority giữ nguyên), Prisma Database Schema, `EquipmentManager.ts`, NPC/Monster/Boss.

---

## 3. Kết quả Regression toàn hệ thống (Không sửa bất kỳ assertion cũ nào)

| Bộ kiểm thử | Kết quả | Chi tiết bằng chứng & Log |
| --- | :---: | --- |
| **Task 019-B-P LOD & Optimizer** (`verify-task019bp-lod.mjs`) | **`6/6 PASS`** | `LP01`: `132→15` meshes, `3→1` skel, `18` bones, `8/8` sockets · `LP02`: NEAR/MID/FAR/CULLED(dist+frustum) · `LP03`: CULLED→NEAR phục hồi đủ GLB & gear · `LP04`: Shadow Budget `2/2` · `LP05`: Shared PBR Material `0` leak · `LP06`: `0` errors ([log](./evidence/task019bp/task019bp-lod-run.log)) |
| **Task 019-B Main Anime Player** (`verify-task019b-character.mjs`) | **`14/14 PASS`** | `B03`: load `450.9ms`, `80 FPS` · `B09`: 20× Load/Unload `34.35ms`, `0` leak (`23→23` meshes, `22→22` mats, `5→5` tex, `1→1` skel, `11→11` anims) · `B10`: Showcase `83 FPS` · `B11`: In-Game `100 FPS` · `B12–B14`: 2-Client sync + unequip + reconnect, `0` errors ([log](./evidence/task019bp/regression-task019b.log)) |
| **Task 019-B-HF 6/6 Gear Multiplayer** (`verify-task019b-hf.mjs`) | **`13/13 PASS`** | `HF00`: `globalPlayers=0` · `HF01–HF03`: Rate limit & forgery · `HF04–HF10`: 6/6 gear equip/unequip/re-equip/disconnect/reconnect · `HF11`: **5 Remote Players `84 FPS` → cleanup `110 FPS`**, `0` leak (`540/540`, `119/119`, `15/15`, `1/1`, `11/11`) · `HF12`: `0` errors ([log](./evidence/task019bp/regression-task019bhf.log)) |
| **Task 015-A WorldState Regression** (`verify-task015a-worldstate.mjs`) | **`9/9 PASS`** | `#01/#02/#03/#08/#12/#14/#19/#18` PASS + **`#16` 20/20 Reconnect:** `meshes 556→556 (delta=0)`, `materials 116→116 (delta=0)`, `0` console/page errors ([log](./evidence/task019bp/regression-task015a.log)) |
| **Monorepo Build & Typecheck** | **`5/5 PASS`** | `npm run build` (`shared`, `database`, `api`, `realtime`, `web` — Vite `2.02s`) + `npm run typecheck --workspaces --if-present`: `0` lỗi |

---

## 4. Bằng chứng hình ảnh (`docs/evidence/task019bp/`)

1. [`before-01-1player.png`](./evidence/task019bp/before-01-1player.png) vs [`after-01-1player.png`](./evidence/task019bp/after-01-1player.png) — 1 Local Player: chất lượng hình ảnh & bóng đổ giống hệt nguyên bản, số mesh giảm `666 → 549`, shadow caster `314 → 197`, FPS trung bình `32.1 → 111.1 FPS`.
2. [`before-02-2players.png`](./evidence/task019bp/before-02-2players.png) vs [`after-02-2players.png`](./evidence/task019bp/after-02-2players.png) — 2 Players (Remote 6/6 Gear): đồng bộ đủ 6/6 slot, draw calls giảm `960.9 → 492.9`, FPS `25.2 → 79.3 FPS`.
3. [`before-03-6players.png`](./evidence/task019bp/before-03-6players.png) vs [`after-03-6players.png`](./evidence/task019bp/after-03-6players.png) — 6 Players (5 Remote NEAR tại Plaza): draw calls giảm `2,057 → 602 (-70.7%)`, shadow casters `1,033 → 259 (-74.9%)`, FPS `12.8 → 76.7 FPS`.
4. [`before-04-11players.png`](./evidence/task019bp/before-04-11players.png) vs [`after-04-11players.png`](./evidence/task019bp/after-04-11players.png) — 11 Players (5 NEAR + 3 MID + 2 FAR): thấy rõ HUD **`ONLINE · 11P · 12ms · 77 FPS`**, `Meshes 813` (so với `2,100` trước tối ưu), draw calls `3,433.7 → 715 (-79.2%)`, JS Heap `940.87 → 184.60 MB (-80.4%)`.

---

## 5. Rủi ro & Giới hạn còn tồn tại (Báo cáo trung thực)

- **Biến động xung nhịp iGPU trên laptop chạy tải kéo dài:** Kiểm tra `WEBGL_debug_renderer_info` xác nhận Chrome headless trên Windows Optimus chạy trên **Intel(R) UHD Graphics** (không tự dùng RTX 3050). Khi laptop bị giới hạn nhiệt/pin kéo dài, tốc độ khung hình trên iGPU có thể giảm xuống khoảng `22–36 FPS` (trong khi khi chạy xung ổn định đạt `76.7–111.1 FPS`). Tuy nhiên mọi chỉ số phần cứng bất biến (`DrawCalls -70.7% đến -79.2%`, `ShadowCasters -74.9% đến -85.1%`, `Skeletons -66.7%`, `JS Heap -72% đến -80%`) đều giảm cố định ở mọi trạng thái nguồn.
- **Chi phí môi trường tĩnh Floor 1 còn `~183` shadow casters & `~380` draw calls:** Nằm ngoài phạm vi nhân vật của Task 019-B-P (không sửa `MapManager`/world builders để bảo toàn ánh sáng và thế giới đã nghiệm thu). Trong tương lai có thể tối ưu tiếp ở một task môi trường riêng (gộp/freeze world matrix cho công trình tĩnh, baked shadow/lightmap).
- **Quá tải đám đông lớn (>25–50 người chơi trong 1 plaza):** Hiện mới đo đến 11 người chơi (đạt `77.7 FPS`). Với 30–50+ người chơi trong cùng quảng trường ở giai đoạn MMO scale-up, đề xuất bổ sung **proxy/impostor LOD mesh** ở mức `FAR` và **GPU VAT (Vertex Animation Texture)** cho đám đông lớn.
- **Dừng tại đây** — không triển khai **Task 019-C** và chờ **Game Director** kiểm tra commit & nghiệm thu.
