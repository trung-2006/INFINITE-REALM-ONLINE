# TASK 019-B-HF / 019-B-HF-A REPORT — MULTIPLAYER EQUIPMENT, REGRESSION & ISOLATED EVIDENCE

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thành:** 2026-12-30
- **Baseline Task 019-B-HF:** `93a0e881686283506a3e6a38fd3c8ba5481c4896` (Task 019-B)
- **Baseline Task 019-B-HF-A:** `50b5ef592944c6ade577a4e3040eefb0aa7f87bb` (Task 019-B-HF)
- **Thời điểm chạy bằng chứng cuối (Single Run):**
  - `verify-task019b-hf.mjs`: **`2026-12-30T01:49:39.947Z`** (khớp chính xác `docs/evidence/task019b-hf/task019b-hf-results.json` & `task019b-hf-run.log`)
  - `verify-task015a-worldstate.mjs`: **`2026-12-30T01:51:48.785Z`** (`Pre-015A globalPlayers=0`, khớp `docs/evidence/task019b-hf/task015a-regression-run.log`)
- **Trạng thái kiểm thử (Đối khớp 100% JSON & Log):**
  - **`verify-task019b-hf.mjs`:** **`13/13 PASS`** (`HF00` PASS + `HF01`–`HF12` PASS, `failed: 0`)
  - **`verify-task015a-worldstate.mjs`:** **`9/9 PASS`** (gồm **`20/20` reconnect 0 leak**, `failed: 0`)
  - **Build & Typecheck:** **`5/5 PASS`** (0 lỗi)
  - **Console / Page Errors:** **`0` console errors, `0` page errors**

---

## 1. Danh sách file đã sửa (Tôn trọng 100% Section E)

| File | Mục đích thay đổi |
| --- | --- |
| [`apps/realtime/src/validation/RateLimiter.ts`](../apps/realtime/src/validation/RateLimiter.ts) | Thêm bucket độc lập `equipment_sync_request: { maxRequests: 10, windowMs: 5000 }`, giữ nguyên hoàn toàn `guild_sync_request: { maxRequests: 6, windowMs: 5000 }`. |
| [`apps/realtime/src/rooms/WorldRoom.ts`](../apps/realtime/src/rooms/WorldRoom.ts) | Chuyển handler `EQUIPMENT_SYNC_REQUEST` sang dùng bucket `CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST`, trả `RATE_LIMITED` khi spam, giữ đọc duy nhất từ PostgreSQL, thay `.catch(() => {})` bằng log có kiểm soát (không chứa JWT/password/PII) và trả `EQUIPMENT_SYNC_ERROR` không crash `WorldRoom`. |
| [`apps/web/src/game/network/RealtimeClient.ts`](../apps/web/src/game/network/RealtimeClient.ts) | Coalesce burst `sendEquipmentSyncRequest()` trong cửa sổ `50ms` (dọn timer khi `dispose()`) để thao tác mặc liên tiếp 6 món chỉ gửi 1 truy vấn đồng bộ PostgreSQL thay vì 6 truy vấn thừa. |
| [`scripts/verify-task019b-hf.mjs`](../scripts/verify-task019b-hf.mjs) | Suite kiểm thử tự động Phần A (Rate Limiter & Payload Forgery), Phần B (6/6 Equipment Multiplayer + Disconnect/Reconnect), Phần D (Benchmark 1 / 2 / 5 Remote Players). **Task 019-B-HF-A:** bổ sung cổng `HF00` fail-fast (dừng ngay nếu `globalPlayers !== 0` trước khi tạo test player hay mở browser) và ghi `runTimestamp` + `baselineCommit` trực tiếp vào JSON & log. |
| [`docs/TASK_019B_HF_AUDIT.md`](./TASK_019B_HF_AUDIT.md), [`docs/TASK_019B_HF_REPORT.md`](./TASK_019B_HF_REPORT.md), [`docs/DEVELOPMENT_STATUS.md`](./DEVELOPMENT_STATUS.md) | Tài liệu kiểm toán (gồm đối soát `HF00`), báo cáo đối khớp 100% JSON và cập nhật trạng thái phát triển. |

**Xác nhận không sửa (Section E):** `anime_swordsman_player.glb`, `SkeletonMapping.ts`, `CharacterController.ts`, `GroundPhysics.ts`, `ThirdPersonCamera.ts`, `CombatManager.ts`, `SkillManager.ts`, `PlayerHealth.ts`, `CharacterAnimator.ts`, `GameSimulation.ts`, Prisma Database Schema, `docs/ASSET_LICENSES.md` (giữ nguyên).

---

## 2. Nguyên nhân lỗi & Cách sửa (Trước / Sau)

| Hạng mục | Trước Hotfix (`93a0e88` / `50b5ef5`) | Sau Hotfix (Task 019-B-HF & 019-B-HF-A) |
| --- | --- | --- |
| Rate Limiter `EQUIPMENT_SYNC_REQUEST` | Dùng nhầm bucket `GUILD_SYNC_REQUEST`, không có rule riêng, `return;` im lặng khi vượt ngưỡng. | Bucket riêng `equipment_sync_request` (`10 req / 5s`), trả `SERVER_REJECT (RATE_LIMITED)`; `guild_sync_request` (`6 req / 5s`) hoàn toàn độc lập. |
| Xử lý lỗi DB `prisma.equipment.findMany` | `.catch(() => {})` nuốt lỗi âm thầm. | Log gọn có kiểm soát (`room`, 8 ký tự đầu `characterId`, `code`) + trả `EQUIPMENT_SYNC_ERROR`, không lộ thông tin nhạy cảm, không crash room. |
| Burst trang bị nhiều món | Mặc 6 món cùng lúc gửi 6 gói `EQUIPMENT_SYNC_REQUEST` liên tiếp. | Client coalesce `50ms` thành 1 gói đồng bộ + server giữ ngưỡng `10 / 5s` chống spam trực tiếp. |
| Kiểm thử 6/6 Equipment Multiplayer | Chưa test `ACCESSORY` (Lv.2), chưa test tháo→mặc lại & disconnect→reconnect. | Xác minh thực tế đủ **6/6 slot** (`WEAPON`, `HELMET`, `CHEST`, `GLOVES`, `BOOTS`, `ACCESSORY`) trên `attachedVisualSlots` của Babylon.js + đủ 13 bước vòng đời. |
| Cổng cô lập `HF00` & Đối soát JSON (019-B-HF-A) | Commit `50b5ef5` có JSON `12/13 PASS` (`HF00 = FAIL`, `globalPlayers=1`) nhưng báo cáo ghi `HF00 PASS` do script không dừng ngay khi `HF00` fail. | `HF00` kiểm tra `globalPlayers === 0` và **dừng ngay lập tức** nếu fail (không tạo player, không mở browser); chạy lại cô lập hoàn toàn thu được **`13/13 PASS`** duy nhất trong JSON, log và báo cáo. |
| Regression Task 015-A `#14` | Từng bị nhiễu bởi tab trình duyệt người dùng kết nối sẵn `ws://localhost:2567`. | Cô lập môi trường sạch (`Pre-015A globalPlayers=0`, không kill Chrome của người dùng, không sửa assertion) → **9/9 PASS** và **20/20 reconnect 0 leak**. |

---

## 3. Kết quả kiểm thử chi tiết (Khớp nguyên văn JSON `2026-12-30T01:49:39.947Z`)

### A. Cổng cô lập, Rate Limiter, Guild Isolation & Authority (`HF00`–`HF03`)

| ID | Bài kiểm thử | Kết quả | Bằng chứng thực tế từ `task019b-hf-results.json` |
| --- | --- | :---: | --- |
| **HF00** | Xác nhận môi trường cô lập (cổng fail-fast trước khi tạo player/browser) | **PASS** | `globalPlayers=0, instances=0` |
| **HF01** | Chống giả mạo payload trang bị từ client (chỉ tin PostgreSQL) | **PASS** | `equippedSlotsAfterForgedPayload=""` |
| **HF02** | Spam `EQUIPMENT_SYNC_REQUEST` bị chặn đúng bucket (`10 / 5s`) | **PASS** | `totalSent=14, rateLimitedRejects=4` |
| **HF03** | Cô lập hoàn toàn bucket `GUILD_SYNC_REQUEST` khi Equipment cạn quota | **PASS** | `guildFirst6RateLimited=0, guild7thRateLimited=1` |

### B. Full 6/6 Multiplayer Equipment Lifecycle trên Babylon.js (`HF04`–`HF12`)

| ID | Kịch bản kiểm thử | Kết quả | Bằng chứng thực tế từ `task019b-hf-results.json` |
| --- | --- | :---: | --- |
| **HF04** | Client A trang bị đủ **6/6** slot (gồm `ACCESSORY` Lv.2) → Client B thấy đủ 6/6 trên `attachedVisualSlots` | **PASS** | `slots=WEAPON,HELMET,CHEST,GLOVES,BOOTS,ACCESSORY` (`meshes=813`) |
| **HF05** | Client A tháo `WEAPON` → Client B gỡ `WEAPON` & hủy mesh | **PASS** | `remaining=HELMET,CHEST,GLOVES,BOOTS,ACCESSORY, meshes=813->808` |
| **HF06** | Client A mặc lại `WEAPON` → Client B phục hồi `WEAPON` | **PASS** | `slots=WEAPON,HELMET,CHEST,GLOVES,BOOTS,ACCESSORY, meshes=808->813` |
| **HF07** | Client A tháo `ACCESSORY` → Client B gỡ `ACCESSORY` & hủy mesh | **PASS** | `remaining=WEAPON,HELMET,CHEST,GLOVES,BOOTS, meshes=813->811` |
| **HF08** | Client A mặc lại `ACCESSORY` → Client B phục hồi `ACCESSORY` | **PASS** | `slots=WEAPON,HELMET,CHEST,GLOVES,BOOTS,ACCESSORY, meshes=811->813` |
| **HF09** | Client A disconnect → Client B dọn sạch nhân vật Anime + 6 slot gear | **PASS** | `remoteCount=0, meshes=657->657, skel=3->3, anims=11->11` (**0 LEAK**) |
| **HF10** | Client A reconnect → Client B phục hồi đủ 6/6 slot từ PostgreSQL | **PASS** | `remoteCount=1, slots=WEAPON,HELMET,CHEST,GLOVES,BOOTS,ACCESSORY, meshes=813->813, animGroups=22->22` (**0 duplicate**) |
| **HF11** | 5 Remote Anime Players dùng chung 1 `AssetContainer` & cleanup 100% | **PASS** | `5Remote(fps=10,containers=2,tex=39,meshes=1367,skel=18,anims=66) -> cleanup(fps=73,meshes=657/657,mats=119/119,tex=19/19,skel=3/3,anims=11/11)` |
| **HF12** | 0 Console / Page errors trên toàn bộ phiên | **PASS** | `consoleErrors=0, pageErrors=0` |

**Tổng hợp `task019b-hf-results.json`:** `total = 13`, `passed = 13`, `failed = 0`.

### C. Regression Task 015-A trong môi trường cô lập (`2026-12-30T01:51:48.785Z`)

- **Pre-check:** `Pre-015A globalPlayers=0` (log lưu nguyên văn tại [`docs/evidence/task019b-hf/task015a-regression-run.log`](./evidence/task019b-hf/task015a-regression-run.log)).
- **Kết quả:** **`9/9 PASSED (0 FAILED)`** — giữ nguyên 100% script `scripts/verify-task015a-worldstate.mjs`:
  - `#01` Enemy Sync (3 unique wolves, 0 duplicates): **PASS**
  - `#02` Live Combat HP Sync (`100 -> 75`, `COMBAT_HIT`): **PASS**
  - `#03` Enemy Death + Loot Sync + Anti-Double-Pickup (`LOOT_UNAVAILABLE`): **PASS**
  - `#08` Dungeon Waves + Seal Gates + Boss HP/Phase Sync (`dng_srv_0cf0cd`, `liveHit(85->60)`): **PASS**
  - `#12` Live Reconnect WorldState Sync (`2 players + 3 server enemies`): **PASS**
  - `#14` Browser E2E Authority: `badge="ONLINE · 2P" fps=5 localEnemies=0 localSimTicks=0 srvEnemies=3 remotePlayers=1 meshes=580 mats=120` — **PASS**
  - `#16` **20/20 Reconnect Leak Check:** `20/20 reconnects OK: meshes 790->790 (delta=0), materials 116->116 (delta=0)` — **PASS**
  - `#19` `WorldStateAdapter` diff (`add=1, repeatAdd=0, update=1, remove=1`): **PASS**
  - `#18` Console/Page Errors: `consoleErrors=0, pageErrors=0` — **PASS**

### D. Build & Typecheck 5/5 Workspaces

- `npm run build` (`@infinite-realm/shared`, `@infinite-realm/database`, `@infinite-realm/api`, `@infinite-realm/realtime`, `@infinite-realm/web` — Vite build `9.31s`): **5/5 PASS**.
- `npm run typecheck --workspaces --if-present`: **5/5 PASS (0 lỗi)**.

---

## 4. Resource & Performance Benchmark (Số liệu thực tế nguyên văn từ `task019b-hf-results.json`)

> *Lưu ý minh bạch:* Toàn bộ bảng dưới đây lấy **nguyên văn** từ một lần chạy duy nhất lúc `2026-12-30T01:49:39.947Z` trên Chrome Headless GPU (`--use-gl=angle --use-angle=d3d11`), tuyệt đối không ghép số liệu từ các lượt chạy khác và không che giấu FPS thấp.

| Kịch bản đo thực tế (Floor 1 Sanctuary Plaza) | FPS (JSON) | Remote Players | Cached Containers | Active Instances | Meshes | Materials | Textures | Skeletons | AnimGroups | JS Heap (MB) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1 Client** (`oneClient` — ngay sau nạp lần đầu / cold shader warmup) | **`6 FPS`**\* | `0` | `1` | `1` | `657` | `115` | `19` | `3` | `11` | `268.65` |
| **2 Clients** (`twoClients6Gear` — + Remote Anime 6/6 Gear, 2 Chrome song song) | **`14 FPS`**\*\* | `1` | `2` | `3` | `813` | `130` | `23` | `6` | `22` | `358.33` |
| **5 Remote Players** (`fiveRemotePlayers` — 6 Anime Swordsmen + 5 Kiếm + 5 Giáp) | **`10 FPS`** | `5` | **`2`** | `11` | `1367` | `144` | `39`\*\*\* | `18` | `66` | `608.91` |
| **Sau cleanup 5 Remote Players** (`afterFiveRemoteCleanup` — 1 client ổn định sau warmup) | **`73 FPS`** | `0` | `2` | `1` | **`657`** (`Δ=0`) | **`119`** (`115+4` container kiếm, `Δ=0`) | **`19`** (`Δ=0`) | **`3`** (`Δ=0`) | **`11`** (`Δ=0`) | `625.08` |

- \* `oneClient` được lấy mẫu ngay sau khoảnh khắc `WORLD_READY` đầu tiên của phiên Chrome mới khi WebGL2 vừa hoàn tất biên dịch shader PBR + tải GLB (`6 FPS`); khi cảnh ổn định với cùng 1 client (`afterFiveRemoteCleanup`), tốc độ khung hình thực tế đạt **`73 FPS`**.
- \*\* `twoClients6Gear` ghi nhận **`14 FPS`** tại khoảnh khắc ngay sau đồng bộ trang bị 6/6 khi 2 tiến trình Chrome WebGL2 cùng chạy song song; trong các ảnh chụp cùng lượt chạy sau khi khung hình ổn định (`02` và `03`), HUD ghi nhận **`25–27 FPS`**.
- \*\*\* Trong lúc 5 Remote Players đang online, 17 texture GLB của nhân vật được **dùng chung hoàn toàn** trong `ModelCache` (0 nhân đôi); `+20` texture tạm (`19 → 39`) gồm `+5` `DynamicTexture` nameplate 3D và `+15` texture ma trận xương nội bộ (`3` skin/skeleton × `5` remote players) của Babylon.js — toàn bộ **20/20** được giải phóng về đúng `19` ngay khi disconnect.

---

## 5. Bằng chứng lưu trữ (`docs/evidence/task019b-hf/`)

Toàn bộ JSON, log và 4 ảnh chụp đều sinh ra từ lượt chạy cuối duy nhất (`2026-12-30T01:49:39.947Z` & `2026-12-30T01:51:48.785Z`):

1. [`docs/evidence/task019b-hf/task019b-hf-results.json`](./evidence/task019b-hf/task019b-hf-results.json) — Kết quả JSON máy đọc (`13/13 PASS`, `failed: 0`).
2. [`docs/evidence/task019b-hf/task019b-hf-run.log`](./evidence/task019b-hf/task019b-hf-run.log) — Log nguyên văn chạy `verify-task019b-hf.mjs`.
3. [`docs/evidence/task019b-hf/task015a-regression-run.log`](./evidence/task019b-hf/task015a-regression-run.log) — Log nguyên văn chạy `verify-task015a-worldstate.mjs` (`9/9 PASS`, `20/20 reconnect`).
4. [`docs/evidence/task019b-hf/01-multiplayer-6of6-gear-synced.png`](./evidence/task019b-hf/01-multiplayer-6of6-gear-synced.png) — Client B (`HF_eqB_6726`) nhìn thấy Client A (`Lv.2 HF_eqA_7247`) mặc đủ 6/6 slot trang bị (`ONLINE · 2P · 18ms`, `13 FPS`, `Meshes 813`).
5. [`docs/evidence/task019b-hf/02-multiplayer-weapon-accessory-reequipped.png`](./evidence/task019b-hf/02-multiplayer-weapon-accessory-reequipped.png) — Sau chuỗi tháo & mặc lại `WEAPON` và `ACCESSORY` thành công (`ONLINE · 2P · 22ms`, `27 FPS`, `Meshes 813`).
6. [`docs/evidence/task019b-hf/03-multiplayer-after-reconnect-6of6.png`](./evidence/task019b-hf/03-multiplayer-after-reconnect-6of6.png) — Sau khi Client A disconnect và reconnect, Client B khôi phục nguyên vẹn 6/6 slot từ PostgreSQL (`ONLINE · 2P · 1ms`, `25 FPS`, `Meshes 813`).
7. [`docs/evidence/task019b-hf/04-benchmark-5-remote-anime-players.png`](./evidence/task019b-hf/04-benchmark-5-remote-anime-players.png) — 6 nhân vật Anime 3D Swordsmen (`HF_eqB_6726` + `HF_bot1_f850`–`HF_bot5_w843`, `ONLINE · 6P · 28ms`, `10 FPS`, `Meshes 1367`, `cachedContainers=2`) tại Sanctuary Plaza.

---

## 6. Giới hạn còn tồn tại (Báo cáo trung thực)

- Với **6 nhân vật Anime đồng thời** (1 local + 5 remote = `149,148` tam giác skinned + `18` skeletons + `66` animationGroups + shadow casting 2048px cho tất cả remote players), FPS trên phiên đo thực tế giảm xuống **`10 FPS`** (so với **`73 FPS`** khi chỉ có 1 client ổn định sau cleanup). Nguyên nhân chính là cấu trúc VRoid tách 3 `skins` (Face/Body/Hair) mỗi nhân vật, cập nhật 66 animation groups mỗi frame và shadow casting thời gian thực cho toàn bộ remote players. Chưa tối ưu model hoặc kiến trúc trong task này theo đúng giới hạn phạm vi; hướng tối ưu sẽ được xử lý ở giai đoạn tối ưu hiệu năng riêng khi Game Director phê duyệt.
- **Dừng tại đây** — không triển khai **Task 019-C** và chờ **Game Director** kiểm tra commit & nghiệm thu.
