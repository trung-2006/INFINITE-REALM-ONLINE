# TASK 016 REPORT — PARTY & SOCIAL SYSTEM

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Repository:** `https://github.com/trung-2006/INFINITE-REALM-ONLINE` (nhánh `main`)
- **Base Commit (Task 015-A):** `e9a361eab85ca231aa01bf9427123acd36321032`
- **Ngày hoàn thành:** 2026-12-29
- **Môi trường kiểm thử thực tế:** Windows 11 · Node.js `v24.22.1` · npm `11.19.1` · PostgreSQL `17.12` (`postgresql-x64-17`) · Colyseus `0.18.12` (20 Hz) · Babylon.js `9` · React `19` · Vite `8.4.6` · Google Chrome GPU (`ANGLE D3D11`)

---

## 1. Tóm tắt Kiến trúc Đã Triển khai

1. **Shared Protocol (`packages/shared`):**
   - Thêm 11 loại message client (`party_create`, `party_invite`, `party_accept`, `party_decline`, `party_leave`, `party_kick`, `party_transfer_leader`, `party_disband`, `party_chat_send`, `party_dungeon_start`, `party_dungeon_join`), 5 loại sự kiện server gửi đích danh (`party_state`, `party_invitation_received`, `party_invitation_resolved`, `party_chat_message`, `party_notification`), hằng số `PARTY_CONSTANTS` và đầy đủ DTOs.
2. **Party Core & Private State Sync (`apps/realtime/src/schema/PartyState.ts`, `apps/realtime/src/party/PartyManager.ts`, `WorldRoom.ts`):**
   - `PartyManager` server-authoritative: tối đa **5 thành viên**, 1 người chỉ thuộc 1 Party, 1 Leader duy nhất, mã Party duy nhất (`pty_*`), định danh thành viên theo `characterId` bền vững.
   - Đầy đủ 10 tính năng cốt lõi: Create, Invite, Accept (atomic idempotent), Decline, Leave, Kick, Transfer Leadership, Disband, Reconnect tự động khôi phục Party (`isOnline: false → true`), và xử lý Leader Disconnect (chuyển quyền tự động sau grace window / ngay khi rời).
   - **Đảm bảo riêng tư tuyệt đối:** `PartyState` (`PartyMemberState` + `PartyState`) và `PARTY_CHAT_MESSAGE` chỉ gửi đích danh tới socket thành viên thuộc Party đó — **0 rò rỉ dữ liệu sang người ngoài** và **0 phình broadcast toàn phòng**.
   - Đồng bộ realtime `hp/maxHp`, `mp/maxMp`, `level`, `mapId`, `dungeonInstanceId`, `isOnline`, `isDead` chỉ khi có thay đổi (dirty-check).
3. **Party Invitation, Party Chat & Security (`InputValidator.ts`, `RateLimiter.ts`, `PartyManager.ts`):**
   - Lời mời hiển thị `inviterName` + `expiresAt` (`30s` TTL tự động dọn sạch trong `tick()`), chặn duplicate pending (`INVITATION_ALREADY_PENDING`), per-target cooldown (`INVITE_COOLDOWN`) và sliding-window rate limiter (`RATE_LIMITED`).
   - Party Chat chỉ truyền trong Party, giới hạn `200` ký tự, sanitize HTML/XSS (`&lt; &gt; &amp; &quot; &#39;`), có timestamp & tên người gửi, rate limit `5 tin / 4s`. Không triển khai Global Chat.
   - Zod `.strict()` chặn toàn bộ trường giả mạo (`leaderId`, `memberId`, `senderId`, `senderCharacterId`, `inviterCharacterId`, `partyId`); xác minh danh tính 100% từ session đã xác thực JWT.
4. **Party Dungeon Integration (`DungeonSimulation.ts`, `GameSimulation.ts`, `WorldRoom.ts`):**
   - Leader khởi tạo `dng_pty_*` (`PARTY_DUNGEON_START`), thành viên cùng Party tham gia (`PARTY_DUNGEON_JOIN`).
   - Người ngoài Party bị chặn ngay (`DUNGEON_NOT_IN_PARTY`); thành viên vào sau khi giao tranh bắt đầu bị chặn (`DUNGEON_LATE_JOIN_FORBIDDEN`).
   - Mỗi thành viên đủ điều kiện có bản ghi `DungeonCompletion` riêng trong PostgreSQL (`${instanceId}:${charId.slice(0,8)}`), cập nhật từng Wave & khi Boss `ANCIENT RUIN GUARDIAN` chết, tự nhận thưởng qua `POST /api/characters/:id/dungeon/claim` với khóa nguyên tử chống nhận 2 lần (`409`).
5. **Dark Anime MMORPG UI (`PartyHUD.tsx`, `PartyChatBox.tsx`, `GameHUD.tsx`, `useGameStore.ts`):**
   - `PartyHUD`: tối đa 5 thẻ thành viên (avatar chữ cái + chấm Online/Offline, tên, Level, vương miện Leader, nhãn `DEAD`, thanh HP & MP realtime), click thành viên mở menu thông tin + nút Leader (**Chuyển Leader / Kick**), nút **Tạo / Mời / Rời / Giải tán Party**, nút **Mở / Tham gia Party Dungeon**, và popup **Lời mời Party** kèm đồng hồ đếm ngược.
   - `PartyChatBox`: khung chat riêng góc dưới-trái (chỉ hiển thị khi đang trong Party), tự động khóa điều khiển nhân vật khi đang gõ input.

---

## 2. Kết quả Toàn bộ 25 Bài Kiểm thử Bắt buộc (Mục X)

Suite thực thi:
- `node scripts/verify-task016-party.mjs` → **25/25 PASS (0 FAIL)**
- `node scripts/verify-task015a-worldstate.mjs` → **9/9 PASS (0 FAIL)** (regression)
- `node scripts/verify-task015-multiplayer.mjs` → **25/25 PASS (0 FAIL)** (regression)
- `node scripts/verify-task014a-security.mjs` → **14/14 PASS (0 FAIL)** (regression)
- `npm run typecheck && npm run build` → **5/5 Workspaces PASS (0 errors)**

| # | Yêu cầu Kiểm thử (Mục X) | Loại Test | Kết quả Thực đo | Trạng thái |
| :---: | --- | --- | --- | :---: |
| 1 | Tạo Party thành công | Live Colyseus E2E | `partyId=pty_*`, `leaderId=charA`, `members=1/5`, outsider không nhận state | **PASS** |
| 2 | Mời thành viên thành công | Live Colyseus E2E | Target B nhận `PARTY_INVITATION_RECEIVED` đúng `inviterName` & `ttl=30000ms` | **PASS** |
| 3 | Accept invitation | Live Colyseus E2E | B vào Party (`2/5`); accept lại cùng `invitationId` lần 2 bị chặn `INVITATION_NOT_FOUND` | **PASS** |
| 4 | Decline invitation | Live Colyseus E2E | C từ chối (`status=DECLINED`), không vào Party, lời mời bị xóa sạch | **PASS** |
| 5 | Invitation hết hạn | Unit / Clock TTL | Accept sau TTL bị chặn `INVITATION_EXPIRED`; `tick()` tự dọn `1→0` | **PASS** |
| 6 | Không vượt quá 5 thành viên | Live 6-Client E2E | Đủ 5/5 `[A,B,C,D,E]`; mời người thứ 6 `F` bị từ chối `PARTY_FULL` | **PASS** |
| 7 | Không gia nhập hai Party | Live Multi-Client E2E | B tạo mới bị `ALREADY_IN_PARTY`; F từ Party 2 mời B bị `TARGET_ALREADY_IN_PARTY` | **PASS** |
| 8 | Không kick Leader trái phép | Live Security E2E | Non-leader kick bị `NOT_PARTY_LEADER`; Leader tự kick bị `CANNOT_KICK_SELF`; giả `leaderId` bị `FORBIDDEN_CLIENT_FIELD` | **PASS** |
| 9 | Transfer leadership | Live Multi-Client E2E | Chuyển quyền `A → B` thành công; `leaderId` đồng bộ cả Party | **PASS** |
| 10 | Leader rời Party | Live Multi-Client E2E | B gọi `PARTY_LEAVE` → B nhận `null`, quyền Leader tự động chuyển cho thành viên kế tiếp (`4/5`) | **PASS** |
| 11 | Disband Party | Live Multi-Client E2E | Leader giải tán → toàn bộ 4 thành viên còn lại nhận `PARTY_STATE = null` | **PASS** |
| 12 | Reconnect thành viên | Live Colyseus E2E | E ngắt kết nối (`isOnline=false`) → reconnect tự khôi phục đúng Party `5/5`, `isOnline=true` | **PASS** |
| 13 | Đồng bộ HP giữa 2 clients | Live Combat E2E | A cast skill & bị Forest Wolf đánh thật (`HP 90/100`) → B nhận ngay HP/MP mới từ server | **PASS** |
| 14 | Đồng bộ HP giữa 5 clients | Live 5-Client E2E | Cả 5 client `[Kael, Aria, Sora, Ren, Yuki]` đồng bộ chính xác `HP_A = 90` | **PASS** |
| 15 | Party Chat hoạt động | Live 5-Client E2E | Gửi `<script>alert(1)</script> Xin chào...` → 5/5 thành viên nhận bản đã sanitize `&lt;script&gt;` + timestamp | **PASS** |
| 16 | Người ngoài không đọc được Party Chat | Live Privacy E2E | Outsider O nhận `0` tin nhắn, `0` `PARTY_STATE`; cố gửi chat bị `NOT_IN_PARTY` | **PASS** |
| 17 | Chống spam invitation | Live Security E2E | Mời lại nhanh bị `INVITE_COOLDOWN`; spam 6 lần liên tiếp bị `RATE_LIMITED` | **PASS** |
| 18 | Chống duplicate invitation | Live Security E2E | Mời trùng target đang pending bị chặn `INVITATION_ALREADY_PENDING` | **PASS** |
| 19 | Party Dungeon hoạt động | Live 4-Player Dungeon E2E | Leader mở `dng_pty_*`, 4 thành viên cùng đánh qua 3 Waves + hạ Boss; Outsider bị `DUNGEON_NOT_IN_PARTY`; Late-join bị `DUNGEON_LATE_JOIN_FORBIDDEN` | **PASS** |
| 20 | Dungeon reward không bị nhân đôi | Live Concurrency PG E2E | 5 request song song mỗi người: B `1×200 / 4×409`, D `1×200 / 4×409`; người không tham gia E bị `403` | **PASS** |
| 21 | Disconnect không crash Room | Live Reliability E2E | Leader ngắt kết nối không ảnh hưởng đồng đội; `/health = ok` | **PASS** |
| 22 | Không tạo duplicate member | Live Integrity E2E | Sau reconnect & sync: 5 `memberId` duy nhất (`0` bản sao trùng) | **PASS** |
| 23 | Không memory leak | Lifecycle + E2E Check | 20 chu kỳ Create/Invite/Accept/Chat/Disband → `parties = 0`, `pendingInvitations = 0`; kết hợp 20× Chrome reconnect `Δmesh = 0, Δmat = 0` | **PASS** |
| 24 | Không console error | Live Chrome GPU E2E | `PartyHUD (3/5)`, popup lời mời, `PartyChatBox`, menu Leader hoạt động thật → **`consoleErrors = 0`, `pageErrors = 0`** | **PASS** |
| 25 | Build/typecheck toàn bộ workspace | Build / Typecheck | **5/5 workspaces PASS** (`shared`, `database`, `api`, `realtime`, `web` — Vite `3340 modules` trong `1.49s`) | **PASS** |

---

## 3. Kết quả Hiệu năng Thực đo (Mục XI)

### 3.1. Benchmark Multi-Party Live (`verify-task016-party.mjs`, 20 Hz, Movement + Party Chat + Ping)

| Kịch bản | Clients | Active Parties | Avg Tick (ms) | P95 Tick (ms) | Max Tick (ms) | RSS (MB) | Heap Used (MB) | Snapshot (~Bytes) | Avg RTT (ms) | Msg / giây |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 2 clients (1 Party) | **2** | **1** | `0.027 ms` | `0.060 ms` | `0.174 ms` | `101.40 MB` | `30.60 MB` | `~1022 B` | `0.67 ms` | `37.4 msg/s` |
| 5 clients (1 full Party) | **5** | **1** | `0.024 ms` | `0.046 ms` | `0.174 ms` | `101.52 MB` | `30.96 MB` | `~2104 B` | `0.53 ms` | `93.0 msg/s` |
| 10 clients (2 active Parties) | **10** | **2** | `0.029 ms` | `0.045 ms` | `0.520 ms` | `102.28 MB` | `32.28 MB` | `~2598 B` | `1.10 ms` | `188.3 msg/s` |

### 3.2. So sánh Regression Hiệu năng với Task 015 (`verify-task015-multiplayer.mjs` chạy sau Task 016)
- 2 clients: `avgTick = 0.044 ms`, `p95 = 0.089 ms`, `RSS = 106.92 MB`, `RTT = 0.88 ms`
- 5 clients: `avgTick = 0.056 ms`, `p95 = 0.107 ms`, `RSS = 107.11 MB`, `RTT = 0.80 ms`
- 10 clients: `avgTick = 0.073 ms`, `p95 = 0.268 ms`, `RSS = 107.40 MB`, `RTT = 0.88 ms`
- **Kết luận:** Không hề suy giảm hiệu năng so với Task 015 (`avgTick` vẫn dưới `0.08 ms`, dư hơn `99.8%` ngân sách `50 ms/tick` ở `20 Hz`).

---

## 4. Bằng chứng Ảnh chụp Thực tế (`docs/evidence/task016/`)

| Popup Lời mời Party (`Aria_tmxxj` mời, đếm ngược `32s`, Chấp nhận / Từ chối) | Party HUD `3/5` (Leader Crown, `DEAD`, HP `11/100`, Menu Kick/Transfer, Party Chat) |
| :---: | :---: |
| ![Party Invitation Popup](evidence/task016/01_party_invitation_popup.png) | ![Party HUD Leader and Chat Live](evidence/task016/02_party_hud_leader_chat_live.png) |

---

## 5. Giới hạn & Phạm vi Trung thực

1. **In-memory Active Parties:** Phù hợp hoàn hảo cho kiến trúc 1 node Colyseus hiện tại (`0` DB writes/tick); khi mở rộng đa node trong tương lai có thể chuyển trạng thái Party sang Redis pub/sub.
2. **Ngoài phạm vi Task 016:** Chưa triển khai Guild, Trading, Friend List hay Global Chat theo đúng quy tắc Game Director.
