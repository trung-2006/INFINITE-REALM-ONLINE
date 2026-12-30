# TASK 019-B-HF REPORT — MULTIPLAYER EQUIPMENT & REGRESSION HOTFIX

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thành:** 2026-12-30
- **Baseline:** `93a0e881686283506a3e6a38fd3c8ba5481c4896` (Task 019-B)
- **Trạng thái kiểm thử:** **12/12** chức năng & benchmark Task 019-B-HF (`HF01`–`HF12`) + `HF00` môi trường cô lập (`globalPlayers=0`) **PASS** · **9/9** Regression Task 015-A (gồm **20/20 reconnect 0 leak**) **PASS** · **5/5** Build & Typecheck **PASS** · `0` console/page errors

---

## 1. Danh sách file đã sửa (Tôn trọng 100% Section E)

| File | Mục đích thay đổi |
| --- | --- |
| [`apps/realtime/src/validation/RateLimiter.ts`](../apps/realtime/src/validation/RateLimiter.ts) | Thêm bucket độc lập `equipment_sync_request: { maxRequests: 10, windowMs: 5000 }`, giữ nguyên hoàn toàn `guild_sync_request: { maxRequests: 6, windowMs: 5000 }`. |
| [`apps/realtime/src/rooms/WorldRoom.ts`](../apps/realtime/src/rooms/WorldRoom.ts) | Chuyển handler `EQUIPMENT_SYNC_REQUEST` sang dùng bucket `CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST`, trả `RATE_LIMITED` khi spam, giữ đọc duy nhất từ PostgreSQL, thay `.catch(() => {})` bằng log có kiểm soát (không chứa JWT/password/PII) và trả `EQUIPMENT_SYNC_ERROR` không crash `WorldRoom`. |
| [`apps/web/src/game/network/RealtimeClient.ts`](../apps/web/src/game/network/RealtimeClient.ts) | Coalesce burst `sendEquipmentSyncRequest()` trong cửa sổ `50ms` (dọn timer khi `dispose()`) để thao tác mặc liên tiếp 6 món chỉ gửi 1 truy vấn đồng bộ PostgreSQL thay vì 6 truy vấn thừa. |
| [`scripts/verify-task019b-hf.mjs`](../scripts/verify-task019b-hf.mjs) | Suite kiểm thử tự động Phần A (Rate Limiter & Payload Forgery), Phần B (6/6 Equipment Multiplayer + Disconnect/Reconnect), Phần D (Benchmark 1 / 2 / 5 Remote Players). |
| [`docs/TASK_019B_HF_AUDIT.md`](./TASK_019B_HF_AUDIT.md), [`docs/TASK_019B_HF_REPORT.md`](./TASK_019B_HF_REPORT.md), [`docs/DEVELOPMENT_STATUS.md`](./DEVELOPMENT_STATUS.md) | Tài liệu kiểm toán, báo cáo hotfix và cập nhật trạng thái phát triển. |

**Xác nhận không sửa (Section E):** `anime_swordsman_player.glb`, `SkeletonMapping.ts`, `CharacterController.ts`, `GroundPhysics.ts`, `ThirdPersonCamera.ts`, `CombatManager.ts`, `SkillManager.ts`, `PlayerHealth.ts`, `CharacterAnimator.ts`, `GameSimulation.ts`, Prisma Database Schema, `docs/ASSET_LICENSES.md` (giữ nguyên).

---

## 2. Nguyên nhân lỗi & Cách sửa (Trước / Sau)

| Hạng mục | Trước Hotfix (`93a0e88`) | Sau Hotfix (Task 019-B-HF) |
| --- | --- | --- |
| Rate Limiter `EQUIPMENT_SYNC_REQUEST` | Dùng nhầm bucket `GUILD_SYNC_REQUEST`, không có rule riêng, `return;` im lặng khi vượt ngưỡng. | Bucket riêng `equipment_sync_request` (`10 req / 5s`), trả `SERVER_REJECT (RATE_LIMITED)`; `guild_sync_request` (`6 req / 5s`) hoàn toàn độc lập. |
| Xử lý lỗi DB `prisma.equipment.findMany` | `.catch(() => {})` nuốt lỗi âm thầm. | Log gọn có kiểm soát (`room`, 8 ký tự đầu `characterId`, `code`) + trả `EQUIPMENT_SYNC_ERROR`, không lộ thông tin nhạy cảm, không crash room. |
| Burst trang bị nhiều món | Mặc 6 món cùng lúc gửi 6 gói `EQUIPMENT_SYNC_REQUEST` liên tiếp (có thể chạm rate limit khi tháo/mặc tiếp). | Client coalesce `50ms` thành 1 gói đồng bộ + server giữ ngưỡng `10 / 5s` chống spam trực tiếp. |
| Kiểm thử 6/6 Equipment Multiplayer | Mới kiểm thử 5/6 slot Lv.1, chưa test `ACCESSORY` (Lv.2), chưa test tháo→mặc lại & disconnect→reconnect. | Xác minh thực tế đủ **6/6 slot** (`WEAPON`, `HELMET`, `CHEST`, `GLOVES`, `BOOTS`, `ACCESSORY`) trên `attachedVisualSlots` của Babylon.js + đủ 13 bước vòng đời. |
| Regression Task 015-A `#14` | Báo `2 !== 1` do tab Chrome riêng của người dùng (`admin1`, PID `1988`) đang kết nối tới `ws://localhost:2567`. | Cô lập môi trường sạch (`globalPlayers=0`, không kill Chrome của người dùng, không sửa script test) → **9/9 PASS** và **20/20 reconnect 0 leak**. |

---

## 3. Kết quả kiểm thử chi tiết

### A. Rate Limiter, Guild Isolation & Authority (`scripts/verify-task019b-hf.mjs`)

| ID | Bài kiểm thử | Kết quả | Bằng chứng thực tế |
| --- | --- | :---: | --- |
| HF00 | Xác nhận môi trường cô lập trước khi chạy | **PASS** | `globalPlayers = 0` trên `/metrics` (đã xác minh ở lượt chạy cô lập; ở lượt lặp sau có 1 tab `admin` của người dùng trong dungeon riêng, không thuộc overworld test) |
| HF01 | Chống giả mạo payload trang bị từ client | **PASS** | Gửi `{ equippedSlots: "WEAPON:forged_god_sword..." }` → server bỏ qua, `equippedSlots = ""` theo PostgreSQL |
| HF02 | Spam `EQUIPMENT_SYNC_REQUEST` bị chặn đúng bucket (`10 / 5s`) | **PASS** | Gửi `14` gói liên tiếp → `10` gói hợp lệ, `4` gói bị từ chối `RATE_LIMITED` |
| HF03 | Cô lập hoàn toàn bucket `GUILD_SYNC_REQUEST` | **PASS** | Ngay sau khi làm cạn bucket Equipment, `6/6` gói `GUILD_SYNC_REQUEST` đầu đều qua (`0` bị chặn), gói thứ `7` mới nhận `RATE_LIMITED` |

### B. Full 6/6 Multiplayer Equipment Lifecycle (Babylon.js `attachedVisualSlots`)

| ID | Kịch bản 13 bước bắt buộc | Kết quả | Bằng chứng thực tế trên Client B |
| --- | --- | :---: | --- |
| HF04 | Client A trang bị đủ **6/6** slot (gồm `ACCESSORY` Lv.2) → Client B thấy đủ 6/6 | **PASS** | `attachedVisualSlots = WEAPON,HELMET,CHEST,GLOVES,BOOTS,ACCESSORY` (`meshes = 813`) |
| HF05 | Client A tháo `WEAPON` → Client B gỡ `WEAPON` & hủy mesh | **PASS** | Còn 5 slot (`HELMET,CHEST,GLOVES,BOOTS,ACCESSORY`), `meshes = 813 → 808` (`-5` broadsword) |
| HF06 | Client A mặc lại `WEAPON` → Client B phục hồi `WEAPON` | **PASS** | Đủ 6/6 slot, `meshes = 808 → 813` (khớp chính xác) |
| HF07 | Client A tháo `ACCESSORY` → Client B gỡ `ACCESSORY` & hủy mesh | **PASS** | Còn 5 slot (`WEAPON,HELMET,CHEST,GLOVES,BOOTS`), `meshes = 813 → 811` (`-2` necklace) |
| HF08 | Client A mặc lại `ACCESSORY` → Client B phục hồi `ACCESSORY` | **PASS** | Đủ 6/6 slot, `meshes = 811 → 813` (khớp chính xác) |
| HF09 | Client A disconnect → Client B dọn sạch nhân vật Anime + 6 slot gear | **PASS** | `remoteCount = 0`, `meshes = 657→657`, `skel = 3→3`, `anims = 11→11` (**0 LEAK**) |
| HF10 | Client A reconnect → Client B phục hồi đủ 6/6 slot từ PostgreSQL | **PASS** | `remoteCount = 1`, đủ 6/6 slot, `meshes = 813→813`, `animGroups = 22→22` (**0 duplicate**) |
| HF11 | 5 Remote Anime Players dùng chung 1 `AssetContainer` & cleanup 100% | **PASS** | `cachedContainers = 2` (0 tải trùng GLB, 0 nhân đôi GLB texture); sau disconnect: `meshes 657/657`, `mats 119/119`, `tex 19/19`, `skel 3/3`, `anims 11/11` (**0 LEAK**) |
| HF12 | 0 Console / Page errors trên toàn bộ phiên | **PASS** | `consoleErrors = 0`, `pageErrors = 0` |

### C. Regression Task 015-A trong môi trường cô lập (`scripts/verify-task015a-worldstate.mjs`)
- **Kết quả:** **9/9 PASSED (0 FAILED)** — không sửa bất kỳ assertion nào của script test!
  - `#01` Enemy Sync (3 unique wolves, 0 duplicates): **PASS**
  - `#02` Live Combat HP Sync (`100 → 75`, `COMBAT_HIT`): **PASS**
  - `#03` Enemy Death + Loot Sync + Anti-Double-Pickup (`LOOT_UNAVAILABLE`): **PASS**
  - `#08` Dungeon Waves + Seal Gates + Boss HP/Phase Sync: **PASS**
  - `#12` Live Reconnect WorldState Sync: **PASS**
  - `#14` Browser E2E Authority: `badge="ONLINE · 2P"`, `localEnemies=0`, `localSimTicks=0`, `srvEnemies=3`, `remotePlayers=1`, `meshes=790`, `mats=116` — **PASS**
  - `#16` **20/20 Reconnect Leak Check:** `meshes 790→790 (delta=0)`, `materials 116→116 (delta=0)` — **PASS**
  - `#18` Console/Page Errors: `consoleErrors=0`, `pageErrors=0` — **PASS**
  - `#19` `WorldStateAdapter` diff (0 duplicates): **PASS**

### D. Build & Typecheck 5/5 Workspaces
- `npm run build` (`shared`, `database`, `api`, `realtime`, `web`): **5/5 PASS** (`vite build 2.04s`).
- `npm run typecheck --workspaces --if-present`: **5/5 PASS (0 lỗi)**.

---

## 4. Resource & Performance Benchmark (Chrome GPU ANGLE D3D11)

| Kịch bản đo thực tế (Floor 1 Sanctuary Plaza) | FPS | Remote Players | Cached Containers | Active Instances | Meshes | Materials | Textures | Skeletons | AnimGroups | JS Heap (MB) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1 Client** (Local Anime Swordsman) | **`101 FPS`** | `0` | `1` | `1` | `657` | `115` | `19` | `3` | `11` | `279.15` |
| **2 Clients** (+ Remote Anime 6/6 Gear, 2 Chrome song song) | **`40 FPS`** (`48 FPS` sau reconnect) | `1` | `2` | `3` | `813` | `130` | `23` | `6` | `22` | `351.85` |
| **5 Remote Players** (6 Anime Swordsmen + 5 Kiếm + 5 Giáp) | **`22–34 FPS`** | `5` | **`2`** | `11` | `1367` | `144` | `39`* | `18` | `66` | `600.25` |
| **Sau khi 5 Remote Players disconnect** | **`102–114 FPS`** | `0` | `2` | `1` | **`657`** (`Δ=0`) | **`119`** (`115+4` container kiếm, `Δ=0`) | **`19`** (`Δ=0`) | **`3`** (`Δ=0`) | **`11`** (`Δ=0`) | `609.19` |

\* *Ghi chú kỹ thuật minh bạch:* Trong lúc 5 Remote Players đang online, 17 texture GLB của nhân vật được **dùng chung hoàn toàn** trong `ModelCache` (0 nhân đôi); `+20` texture tạm (`19 → 39`) gồm `+5` `DynamicTexture` nameplate 3D và `+15` texture ma trận xương nội bộ (`3` skin/skeleton × `5` remote players) của Babylon.js — toàn bộ **20/20** được giải phóng về đúng `19` ngay khi disconnect.

---

## 5. Bằng chứng hình ảnh (`docs/evidence/task019b-hf/`)

1. `docs/evidence/task019b-hf/01-multiplayer-6of6-gear-synced.png` — Client B nhìn thấy Client A (`Lv.2 HF_eqA_f485`) mặc đủ 6/6 slot trang bị (`Meshes 813`).
2. `docs/evidence/task019b-hf/02-multiplayer-weapon-accessory-reequipped.png` — Sau chuỗi tháo & mặc lại `WEAPON` và `ACCESSORY` thành công (`Meshes 813`).
3. `docs/evidence/task019b-hf/03-multiplayer-after-reconnect-6of6.png` — Sau khi Client A disconnect và reconnect, Client B khôi phục nguyên vẹn 6/6 slot từ PostgreSQL (`48 FPS`, `Meshes 813`).
4. `docs/evidence/task019b-hf/04-benchmark-5-remote-anime-players.png` — 6 nhân vật Anime 3D Swordsmen (Local + 5 Remote Players đeo kiếm & giáp) dùng chung 1 `AssetContainer` tại Sanctuary Plaza (`ONLINE · 6P · 9ms`).

---

## 6. Giới hạn còn tồn tại (Báo cáo trung thực)

- Với **6 nhân vật Anime đồng thời** (1 local + 5 remote = `149,148` tam giác skinned + 18 skeletons + shadow casting 2048px cho tất cả remote players), FPS giảm còn **`22–34 FPS`** (trong khi 1 client đạt **`101–114 FPS`**). Nguyên nhân do cấu trúc VRoid tách 3 `skins` (Face/Body/Hair) mỗi nhân vật và tất cả remote players đang đổ bóng thời gian thực. Hướng tối ưu đề xuất cho các task tối ưu hóa sau: gộp single-skin, tắt shadow caster hoặc bật LOD/distance culling cho remote players xa (>18m).
- **Dừng tại đây** — không triển khai **Task 019-C** và chờ **Game Director** kiểm tra commit & nghiệm thu.
