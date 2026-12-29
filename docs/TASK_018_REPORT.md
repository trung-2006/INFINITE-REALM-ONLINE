# TASK 018 REPORT — GUILD SYSTEM (PERSISTENT MMORPG GUILD & COMMUNITY)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày hoàn thành:** 2026-12-29
- **Baseline:** Task 001 → Task 017 (commit `61e452f29bf01075eae3f8f5f31dfc7afb230dd8`)
- **Stack thực thi:** React 19 + TypeScript + Vite 8 + Babylon.js 9 + Zustand 5 + Node.js `v24.22.1` + Express 5 + Colyseus 0.18 + PostgreSQL `17.12` + Prisma `6.19.3`
- **Trạng thái kiểm thử:** **35/35** bài kiểm thử Task 018 **PASS**, **96/96** bài kiểm thử regression (Task 014-A → Task 017) **PASS**, **5/5** workspaces `typecheck` + `build` **PASS**, Chrome GPU E2E **98 FPS** (`0` console errors, `0` page errors)

---

## 1. Tóm tắt triển khai

Task 018 hoàn thiện hệ thống **Persistent MMORPG Guild & Community** lưu trữ bền vững trên **PostgreSQL 17**, tách biệt hoàn toàn với `PartyManager`, không ghi DB mỗi simulation tick, hoạt động xuyên Room Colyseus và tuân thủ tuyệt đối nguyên tắc **Server Authority**.

### A. Database Persistence (`packages/database`)
- Mở rộng [`packages/database/prisma/schema.prisma`](../packages/database/prisma/schema.prisma) với 2 enum (`GuildRank`, `GuildInvitationStatus`) và 4 bảng mới:
  - `guilds` (`Guild`): `id`, `name`, `normalizedName @unique`, `description`, `announcement`, `emblem`, `leaderId @unique`, `level`, `experience`, `memberCount`, `maxMembers` (50), timestamps.
  - `guild_members` (`GuildMember`): `characterId @unique` (bắt buộc mỗi nhân vật chỉ thuộc tối đa 1 Guild), `guildId`, `rank`, `joinedAt`, index `(guildId, rank)`.
  - `guild_invitations` (`GuildInvitation`): `guildId`, `inviterCharacterId`, `targetCharacterId`, `status`, `expiresAt` (TTL 5 phút), index chống duplicate pending & query incoming nhanh.
  - `guild_activity_logs` (`GuildActivityLog`): lưu lịch sử `GUILD_CREATED`, `MEMBER_INVITED`, `MEMBER_JOINED`, `MEMBER_LEFT`, `MEMBER_KICKED`, `RANK_CHANGED`, `LEADERSHIP_TRANSFERRED`, `ANNOUNCEMENT_UPDATED`, `GUILD_EXP_GAINED`, `GUILD_LEVEL_UP`.
- Migration thực tế đã áp dụng lên PostgreSQL 17 `infinite_realm`:
  - `packages/database/prisma/migrations/20261229152348_add_persistent_guild_system/migration.sql` (tổng cộng **17 bảng** trên `infinite_realm`).

### B. Backend Guild Service & Authoritative REST API (`apps/api`)
- [`apps/api/src/services/GuildService.ts`](../apps/api/src/services/GuildService.ts):
  - Toàn bộ thao tác ghi nằm trong `prisma.$transaction` kết hợp khóa dòng `SELECT ... FOR UPDATE` theo thứ tự cố định (`characters` trước `guilds`) chống deadlock và race condition.
  - Phân quyền 4 cấp (`GUILD_LEADER > VICE_LEADER > OFFICER > MEMBER`) kiểm tra hoàn toàn trên server: chặn kick Leader, chặn tự nâng quyền, chặn nâng vượt cấp, chặn hạ quyền Leader trái phép, chặn Leader rời Guild khi còn thành viên khác (`409 LEADER_MUST_TRANSFER_OR_DISBAND`).
  - `grantGuildExpFromServer(ctx, ...)`: chỉ chấp nhận `TrustedServerContext` đã xác minh (`assertTrustedServerContext`), xử lý lên nhiều cấp liên tiếp và ghi `GUILD_LEVEL_UP` log. Tích hợp vào `PlayerSaveService.claimQuestReward` (`+50` Guild EXP).
- [`apps/api/src/routes/guilds.routes.ts`](../apps/api/src/routes/guilds.routes.ts):
  - `GET /api/guilds/search` (công khai — chỉ trả `GuildPublicSummaryDTO`, tuyệt đối không lộ `announcement`, `members`, `activityLogs`, `pendingInvitations` hay chat).
  - `POST /api/guilds/exp` khóa cứng `403 SERVER_AUTHORITY_REQUIRED`.
  - Toàn bộ schema đầu vào dùng Zod `.strict()` từ chối các trường giả mạo (`guildId`, `rank`, `leaderId`, `level`, `experience`).
  - Cập nhật bảng phân loại tại [`apps/api/src/authority/EndpointClassification.ts`](../apps/api/src/authority/EndpointClassification.ts).

### C. Realtime Cross-Room Guild Chat & Online Presence (`apps/realtime`)
- [`apps/realtime/src/guild/GuildRealtimeCoordinator.ts`](../apps/realtime/src/guild/GuildRealtimeCoordinator.ts):
  - **0 DB read/write mỗi simulation tick**: tải `GuildMember` theo sự kiện `WorldRoom.onJoin` và `GUILD_SYNC_REQUEST`, định kỳ 500ms chỉ so sánh presence trong RAM từ `sharedNodeCoordinator.collectAllAuthenticatedPlayers()` và chỉ phát `GUILD_PRESENCE_SYNC` khi trạng thái Online/Zone/Instance/Level thực sự thay đổi.
  - **Cross-Room Guild Chat (`GUILD_CHAT_SEND` → `GUILD_CHAT_MESSAGE`)**: xác minh nhân vật qua phiên xác thực Colyseus + kiểm tra membership mới nhất từ PostgreSQL (đảm bảo người vừa bị kick không gửi/nhận được tin), sanitize XSS (`<`, `>`, `&`, `"`, `'`), giới hạn `200` ký tự, phát riêng cho các thành viên online cùng `guildId` xuyên mọi Colyseus Zone Room.
- Cập nhật [`apps/realtime/src/validation/InputValidator.ts`](../apps/realtime/src/validation/InputValidator.ts) (cấm client gửi `guildId`, `senderRank`, `rank`), [`apps/realtime/src/validation/RateLimiter.ts`](../apps/realtime/src/validation/RateLimiter.ts) (`guild_chat_send: 5/4s`, `guild_sync_request: 6/5s`), [`apps/realtime/src/rooms/WorldRoom.ts`](../apps/realtime/src/rooms/WorldRoom.ts), và [`apps/realtime/src/index.ts`](../apps/realtime/src/index.ts) (bổ sung `guildMetrics` vào `/metrics`).

### D. Dark Anime MMORPG Guild UI (`apps/web`)
- [`apps/web/src/services/guildApi.ts`](../apps/web/src/services/guildApi.ts): REST client kết nối trọn bộ `/api/guilds/*`.
- [`apps/web/src/components/GuildPanel.tsx`](../apps/web/src/components/GuildPanel.tsx): Modal Dark Anime MMORPG bật/tắt bằng phím **`G`** (giữ nguyên `B, C, J, V`), hỗ trợ đủ **9 màn hình**:
  1. Guild Overview (Emblem, Level, EXP bar, Thành viên Online/Tổng, Thông báo, Rời/Giải tán Guild).
  2. Member List (Trạng thái Online/Offline live từ server, Zone/Instance, Level, Cấp bậc).
  3. Invitations (Gửi lời mời theo tên hoặc click người đang online, Hủy lời mời đang chờ, Chấp nhận/Từ chối lời mời đến).
  4. Rank Management (Thăng/hạ chức `VICE_LEADER`/`OFFICER`/`MEMBER`, Chuyển Bang Chủ, Trục xuất).
  5. Announcement (Chỉnh sửa thông báo Bang Hội — Leader & Vice Leader).
  6. Guild Chat (Chat realtime xuyên Room, badge cấp bậc, timestamp, tự cuộn).
  7. Activity Log (Lịch sử hoạt động PostgreSQL).
  8. Create Guild (Tên duy nhất, chọn 1 trong 6 Emblem, mô tả).
  9. Search Guild (Thư mục công khai chỉ hiển thị thông tin công khai).
- Tích hợp vào `InputManager.ts` (`KeyG`), `RealtimeClient.ts`, `GameEngine.ts`, `useGameStore.ts`, `GameCanvas.tsx`, `GameHUD.tsx` (nút `Guild [G]` + keycap `G Guild`).

---

## 2. Kết quả kiểm thử 35 bài kiểm thử bắt buộc (Section XIII)

Script xác minh thực tế: [`scripts/verify-task018-guild.mjs`](../scripts/verify-task018-guild.mjs)  
Lượt chạy cuối: `g18_vsxds` — **35/35 PASSED (0 FAILED)**.

| ID | Hạng mục kiểm thử | Kết quả | Bằng chứng thực tế |
| --- | --- | :---: | --- |
| T01 | Create Guild (PostgreSQL persistent) | **PASS** | `201`, `memberCount=1`, `level=1`, `exp=0`, `myRank=GUILD_LEADER`, latency `39.6ms` |
| T02 | Duplicate Guild Name rejected | **PASS** | `409 GUILD_NAME_TAKEN` (case/space normalized) |
| T03 | Create Guild while already in Guild | **PASS** | `409 ALREADY_IN_GUILD` |
| T04 | Invite Player to Guild | **PASS** | `201`, `status=PENDING` kèm TTL |
| T05 | Invite Player already in Guild | **PASS** | `409 TARGET_ALREADY_IN_GUILD` |
| T06 | Accept Guild Invitation | **PASS** | `200`, `memberCount=2`, `rank=MEMBER` |
| T07 | Decline Guild Invitation | **PASS** | `decline=200`, accept lại sau khi từ chối `409 INVITATION_ALREADY_RESOLVED` |
| T08 | Expired Guild Invitation | **PASS** | `410 INVITATION_EXPIRED` |
| T09 | Cancel Guild Invitation | **PASS** | `DELETE 200`, accept sau khi hủy `409` |
| T10 | Promote Member → Officer → Vice Leader | **PASS** | `200`, `rank=VICE_LEADER` |
| T11 | Demote Officer → Member | **PASS** | `200`, `rank=MEMBER` |
| T12 | Transfer Leadership (1 Leader invariant) | **PASS** | `leaderCount=1`, chuyển sang Vice và hoàn nguyên chính xác |
| T13 | Kick Member | **PASS** | `DELETE 200`, `memberCount=2`, `kickedGuild=null` |
| T14 | Chặn kick Leader, tự nâng quyền & vượt cấp | **PASS** | `kickLeader=403`, `selfPromote=400`, `vicePromoteVice=403`, `memberKick=403` |
| T15 | Leave Guild | **PASS** | Leader bị chặn khi còn thành viên (`409 LEADER_MUST_TRANSFER_OR_DISBAND`), Member rời `200` |
| T16 | Disband Guild | **PASS** | Non-Leader `403`, Leader `DELETE 200`, cascade xóa sạch bản ghi PG (`dbRowAfter=null`) |
| T17 | Guild persistence sau Client Disconnect | **PASS** | Sau khi ngắt kết nối Colyseus, `GET /api/guilds/my` giữ nguyên `level=2`, `members=4` |
| T18 | Guild persistence sau **API Server Restart thật** | **PASS** | Dừng & khởi động lại `apps/api/dist/index.js` (`:3098`) → giữ nguyên `Aether Order LV2` & Announcement |
| T19 | Guild persistence sau **Realtime Server Restart thật** | **PASS** | Dừng & khởi động lại `apps/realtime/dist/index.js` (`:2598`) → Guild Chat xuyên Room hoạt động ngay từ PG |
| T20 | Guild Chat gửi tới cùng Guild | **PASS** | Đúng `senderName` & `senderRank=GUILD_LEADER` xác minh bởi server |
| T21 | Cô lập Guild Chat (người ngoài / Guild khác) | **PASS** | `outsiderReceived=0`, `guild2Received=0` |
| T22 | Cross-Room Guild Chat | **PASS** | `Sanctuary Plaza` (`K_LTQvXI5`) ↔ `Emerald Outskirts` (`8KQPI5Rbb`), latency `6.36ms` |
| T23 | XSS Sanitize + Chặn giả mạo `guildId` + Rate Limit | **PASS** | `&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;`, `FORBIDDEN_CLIENT_FIELD`, `RATE_LIMITED` |
| T24 | Đồng bộ Online/Offline Presence & Zone/Instance | **PASS** | Phát hiện online tại `inst_f1_emerald_outskirts_01` và cập nhật `isOnline=false` ngay khi disconnect |
| T25 | Guild Announcement permissions & persistence | **PASS** | Vice Leader `200`, Member bị chặn `403` |
| T26 | Guild EXP & Level Up (Server-Authoritative only) | **PASS** | `POST /api/guilds/exp` bị chặn `403`, Quest claim `+50 EXP`, Boss grant `+210 EXP` → **LV2 (60/400 EXP)** |
| T27 | Guild Activity Log persistence | **PASS** | 23 bản ghi audit đầy đủ 10 loại sự kiện lưu trên PostgreSQL |
| T28 | Concurrent Invitation Race (5 request song song) | **PASS** | Đúng `1/5` thành công, `dbPendingRows=1` |
| T29 | Concurrent Membership Race (chấp nhận 2 Guild cùng lúc) | **PASS** | `[200, 409]`, `dbMemberships=1` |
| T30 | Transaction Rollback (0 orphan rows) | **PASS** | `409`, `deltas=(Guild:0, Member:0, Log:0)` |
| T31 | Party & Guild độc lập, không rò kênh chat | **PASS** | Party `2/5`, `partyChatLeakToGuildmate=0`, `guildChatLeakToPartymate=0` |
| T32 | World Zone Transition giữ nguyên Guild & Chat | **PASS** | `portal_outskirts_to_city` → `inst_f1_sanctuary_plaza_01`, `postTransitionChat=true` |
| T33 | Public Guild Search không rò dữ liệu riêng tư | **PASS** | `found=true`, `leakedKeys=[]` |
| T34 | 0 duplicate events & bộ nhớ ổn định dưới tải | **PASS** | `duplicateEvents=0`, `heapDelta=+1.46 MB`, `leakedPlayers=0` |
| T35 | Chrome GPU E2E (`KeyG`, 9 màn hình, Chat xuyên Room) | **PASS** | `chatSyncedInUi=true`, **98 FPS**, 6 ảnh chụp, `5/5` dist artifacts, `0` console/page errors |

---

## 3. Kết quả Regression toàn hệ thống & Build 5/5 Workspaces

| Bộ kiểm thử | Kết quả | Chi tiết chính |
| --- | :---: | --- |
| `npm run typecheck` (5/5 workspaces) | **PASS** | `shared`, `database`, `api`, `realtime`, `web` — `0` lỗi TypeScript |
| `npm run build` (5/5 workspaces) | **PASS** | Prisma Client generated + `tsc` + Vite production build (`1.48s`) |
| `scripts/verify-task018-guild.mjs` | **35/35 PASS** | 100% chức năng Guild, Restart API/Realtime, Race, Benchmark & Chrome GPU (`98 FPS`) |
| `scripts/verify-task017-world.mjs` | **23/23 PASS** | Multi-Zone / Multi-Instance, Safe Room Transfer, Chrome GPU (`120 FPS`) |
| `scripts/verify-task016-party.mjs` | **25/25 PASS** | Party 5 người, Party Chat, Party Dungeon, Chrome GPU (`108 FPS`) |
| `scripts/verify-task015a-worldstate.mjs` | **9/9 PASS** | Full Colyseus `WorldState` → Babylon.js, `0` local simulation |
| `scripts/verify-task015-multiplayer.mjs` | **25/25 PASS** | Server-Authoritative 20 Hz Movement, Combat, Skills, Boss, PersistenceQueue |
| `scripts/verify-task014a-security.mjs` | **14/14 PASS** | Chặn mọi exploit HTTP, row-lock transaction concurrency |
| **Tổng cộng** | **131/131 PASS** | **0 FAILED · 0 REGRESSION** |

---

## 4. Kết quả Performance Benchmark (Section XIV)

Đo trực tiếp trên PostgreSQL 17.12 + Express 5 (`:3001`) + Colyseus 0.18 (`:2567`) với **3 Guild đang hoạt động đồng thời** xuyên 2 Zone Rooms (`inst_f1_sanctuary_plaza_01` & `inst_f1_emerald_outskirts_01`):

| Số Client | Guild hoạt động | DB Query Avg / P95 (ms) | Guild Chat Avg / P95 (ms) | Server Tick Avg / Max (ms) | Realtime RSS / Heap (MB) | Msg Rate (msg/s) | Snapshot Size (Bytes) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **2 clients** | 2 Guilds | `3.96 / 5.83 ms` | `2.06 / 2.32 ms` | `0.03 / 0.07 ms` | `93.12 / 27.49 MB` | `3.84` | `641 B` |
| **5 clients** | 3 Guilds | `3.42 / 7.13 ms` | `2.35 / 4.15 ms` | `0.03 / 0.07 ms` | `94.96 / 28.36 MB` | `6.83` | `1,520 B` |
| **10 clients** | 3 Guilds | `3.84 / 10.77 ms` | `2.80 / 9.41 ms` | `0.08 / 0.47 ms` | `96.58 / 27.82 MB` | `6.67` | `2,398 B` |

- Ngân sách tick 20 Hz là `50.00 ms`: server thực tế tiêu tốn tối đa **`0.47 ms`** (< 1% ngân sách), chứng minh hoàn toàn không bị nghẽn DB trên tick loop.
- Bộ nhớ ổn định sau toàn bộ chu kỳ stress (`heapDelta = +1.46 MB`, `globalPlayers = 0` sau khi ngắt kết nối).

---

## 5. Bằng chứng hình ảnh Chrome GPU E2E (`docs/evidence/task018/`)

1. `docs/evidence/task018/01-guild-overview.png` — Tổng quan Guild (`Aether Order · LV.2`, `60/400 EXP`, `5/50` thành viên, `2 Online`, Thông báo Bang Hội, nút Giải tán Guild, `101 FPS`).
2. `docs/evidence/task018/02-guild-members-presence.png` — Danh sách thành viên với trạng thái **ONLINE/OFFLINE** thời gian thực & Zone đồng bộ từ server.
3. `docs/evidence/task018/03-guild-chat-crossroom.png` — **Guild Chat xuyên Room** giữa Bang Chủ (`Sanctuary Plaza`) và Phó Bang (`Emerald Outskirts`) với huy hiệu cấp bậc và timestamp.
4. `docs/evidence/task018/04-guild-rank-management.png` — Màn hình Quản lý Cấp Bậc, Chuyển Bang Chủ & Trục xuất (xác minh quyền trên server).
5. `docs/evidence/task018/05-guild-activity-log.png` — Nhật ký hoạt động lưu trên PostgreSQL (`GUILD_LEVEL_UP`, `GUILD_EXP_GAINED`, `ANNOUNCEMENT_UPDATED`, `MEMBER_JOINED`, ...).
6. `docs/evidence/task018/06-guild-public-search.png` — Tìm kiếm Guild công khai (`Aether Order`, `Crimson Fang`, `Astral Vanguard` — không rò dữ liệu nội bộ).

---

## 6. Giới hạn & Không nằm trong phạm vi Task 018

- Không triển khai Guild War, Guild Territory, Trading, Auction House, Global Chat hoặc Redis (đúng giới hạn chỉ đạo).
- Hiện tại `GuildRealtimeCoordinator` vận hành in-process cho single-node Colyseus (tương thích sẵn để mở rộng multi-node Pub/Sub khi có Redis trong tương lai).
- Dừng triển khai tại đây và **chờ Game Director nghiệm thu Task 018** trước khi thực hiện Task 019.
