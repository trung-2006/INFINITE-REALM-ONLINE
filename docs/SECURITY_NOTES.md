# SECURITY NOTES — INFINITE REALM ONLINE (TASK 014, 014-A, 015 & 015-A)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Phạm vi:** Account System, Authentication, Authorization, REST Authority Boundary (`READ` / `PLAYER_ACTION` / `SERVER_EVENT`), Colyseus Server-Authoritative Multiplayer (`20 Hz`), Client Authority Cutover (`ONLINE` / `RECONNECTING` / `DISCONNECTED`), Concurrency Locking & PostgreSQL/Prisma
- **Ngày cập nhật:** 2026-12-29 (cập nhật sau Task 015-A)

---

## 1. Bảng Kiểm soát Bảo mật Đã Triển khai

| # | Hạng mục Bảo mật | Cơ chế Triển khai Thực tế | Trạng thái |
| :---: | --- | --- | :---: |
| 1 | **Password Hashing** | Sử dụng `bcryptjs` (salt tự động mỗi người dùng, `BCRYPT_ROUNDS = 10` cấu hình qua env). **Tuyệt đối không lưu plaintext password**; đã kiểm chứng trực tiếp trong bảng `accounts` (`password_hash` bắt đầu bằng `$2b$10$`). | **VERIFIED** |
| 2 | **Authentication** | Xác thực thật ở backend (`apps/api`) bằng **JWT (`HS256`) kết hợp bảng `player_sessions` trong PostgreSQL**. Mỗi yêu cầu bảo vệ đều kiểm tra chữ ký JWT, hạn dùng `exp` và đối chiếu `SHA-256(token)` với `player_sessions.token_hash` (`revoked_at IS NULL AND expires_at > NOW()`). | **VERIFIED** |
| 3 | **Session Revocation & Token Expiration** | Token JWT có hạn dùng tường minh (`JWT_EXPIRES_IN_SECONDS`, mặc định 7 ngày). Khi gọi `POST /api/auth/logout`, backend đóng dấu `revoked_at = NOW()` trong PostgreSQL; mọi request dùng lại token cũ bị từ chối ngay với `401 SESSION_INVALID`. | **VERIFIED** |
| 4 | **Authorization & Ownership Validation** | Mọi endpoint `/api/characters/:id*` đều bắt buộc đi qua `requireAuth` và kiểm tra `character.userId === req.auth.userId`. Mọi truy cập chéo tài khoản (`GET / PATCH / DELETE / equip / quest / dungeon`) đều bị chặn bằng `403 FORBIDDEN`. | **VERIFIED** |
| 5 | **Input Validation** | Toàn bộ body & params được xác thực bằng **Zod** trước khi chạm tới service/database (UUID format, độ dài tên/email/username/password, regex chống ký tự lạ, số lượng nguyên dương, giới hạn biên tọa độ). | **VERIFIED** |
| 6 | **Strict Anti-Tampering (Gold / EXP / Level / Rewards)** | `PATCH /api/characters/:id` dùng `z.object(...).strict()` — **từ chối ngay (`400 VALIDATION_ERROR`)** nếu client gửi `gold`, `level`, `exp`, `str`, `vit`, `agi`, `dex`, `attributePoints`. Toàn bộ phần thưởng Quest, Dungeon và EXP giết quái được tra cứu từ **`apps/api/src/config/gameCatalog.ts`** phía server, không lấy số liệu từ request client. | **VERIFIED** |
| 7 | **Anti-Cheat Dungeon & Duplicate Reward Protection** | Dungeon chỉ được hoàn thành khi có `instanceId` do server cấp (`POST /dungeon/start`), thuộc đúng `characterId`, đã ghi nhận lần lượt đủ `3/3` đợt quái (`1 -> 2 -> 3`). Nhận thưởng Quest và Dungeon đều dùng câu lệnh cập nhật có điều kiện nguyên tử (`updateMany` where `claimedAt = null` / `rewardClaimed = false`) bên trong `prisma.$transaction(...)` → không thể nhận 2 lần kể cả khi gửi song song. | **VERIFIED** |
| 8 | **Rate Limiting & HTTP Security Headers** | Dùng `helmet()` bảo vệ HTTP headers và `express-rate-limit` riêng cho nhóm `/api/auth/register`, `/api/auth/login` (`authRateLimiter`) và toàn bộ `/api` (`apiRateLimiter`). Giới hạn JSON payload tối đa `128kb`. | **VERIFIED** |
| 9 | **SQL Injection Protection** | 100% truy vấn dữ liệu đi qua Prisma ORM (parameterized prepared statements); không nối chuỗi SQL từ input người dùng. | **VERIFIED** |
| 10 | **Secret Management** | `.env` chứa `DATABASE_URL` và `JWT_SECRET` (96 ký tự hex ngẫu nhiên) nằm trong `.gitignore` và **không bao giờ được commit vào Git**. `apps/api/src/config/env.ts` từ chối khởi động nếu `JWT_SECRET` rỗng hoặc `< 16` ký tự. | **VERIFIED** |
| 11 | **No Password Hash Exposure** | `AuthService` ánh xạ tường minh qua `toAuthUserDTO(...)` chỉ trả `id`, `email`, `username`, `status`, `createdAt`, `lastLoginAt` — không bao giờ trả `passwordHash` hay bảng `Account` thô. | **VERIFIED** |
| 12 | **No Database URL / Stack Exposure** | Global error handler trong `apps/api/src/app.ts` chỉ trả mã lỗi & thông báo chuẩn hóa (`ApiErrorResponse`), không lộ `DATABASE_URL`, stack trace hay lỗi SQL thô ra client. | **VERIFIED** |
| 13 | **Endpoint Authority Classification (Task 014-A)** | Toàn bộ backend được phân loại tường minh thành `READ`, `PLAYER_ACTION`, `SERVER_EVENT` tại `apps/api/src/authority/EndpointClassification.ts`. 5 endpoint `SERVER_EVENT` cũ (`/inventory/add`, `/progression/enemy-kill`, `/quests/:questId/progress`, `/dungeon/wave-clear`, `/dungeon/complete`) bị **khóa cứng bằng `403 SERVER_AUTHORITY_REQUIRED`** và xóa toàn bộ đường dẫn gọi từ client. | **VERIFIED** |
| 14 | **Unforgeable `TrustedServerContext` (Task 014-A)** | `ServerGameplayAuthorityService` (`IAuthoritativeGameplaySink`) bắt buộc ngữ cảnh `TrustedServerContext` gắn private `unique symbol` (`TRUSTED_SERVER_BRAND`). Tuyệt đối **không nhúng secret tĩnh trong `apps/web`** để giả lập trusted server. | **VERIFIED** |
| 15 | **Concurrency & Row-Level Locking (Task 014-A)** | Mọi mutation nhân vật đều thực thi trong `prisma.$transaction(...)` kèm `SELECT id FROM characters WHERE id = $1::uuid AND deleted_at IS NULL FOR UPDATE` + `updateMany` có điều kiện nguyên tử. Đã kiểm chứng thực tế với 10 request song song nhận thưởng Quest, 10 request song song nhận thưởng Dungeon, 19 request song song cộng điểm thuộc tính và 5 request song song dùng Potion: **0 double-claim, 0 số âm, 0 race exploit**. | **VERIFIED** |
| 16 | **HP Self-Heal Prevention (Task 014-A)** | `PATCH /api/characters/:id` chỉ cho phép đồng bộ giảm `currentHp` (`<= persisted currentHp`), chặn triệt để client tự hồi đầy HP miễn phí không qua Health Potion. | **VERIFIED** |
| 17 | **Realtime WebSocket Auth & Ownership (Task 015)** | `WorldRoom.onJoin` xác thực JWT + `PlayerSession` chưa thu hồi trên PostgreSQL + đối chiếu `character.userId === jwt.sub`. Mọi nỗ lực join bằng `characterId` của tài khoản khác bị từ chối ngay (`FORBIDDEN`). | **VERIFIED** |
| 18 | **Input-Only Strict Realtime Protocol & Anti-Replay (Task 015)** | Toàn bộ message client dùng Zod `.strict()` + chặn trường cấm (`x/y/z/damage/enemyHp/enemyDead/exp/gold/itemId/quest/dungeon`) + wildcard `"*"` chặn message lạ + `seq` tăng đơn điệu chống replay + `MessageRateLimiter` trượt. | **VERIFIED** |
| 19 | **Server Combat/Skill/Loot/Dungeon Authority & Idempotent Async DB Queue (Task 015)** | Sát thương, tầm đánh, góc hướng, LOS xuyên tường, MP, cooldown, Enemy AI, Loot owner-lock (15s) + claim nguyên tử, Dungeon 3 waves & 3-Phase Boss đều do máy chủ quyết định và ghi PostgreSQL qua `PersistenceQueue` (retry + idempotent `eventId` + `FOR UPDATE`). | **VERIFIED** |
| 20 | **Client Authority Cutover & Anti-Offline-Downgrade (Task 015-A)** | Khi đã xác thực Online (`onlineSessionExpected = true`), client cắt đứt hoàn toàn local EnemyAI/Combat/Loot/Dungeon (`localEnemies = 0`, `localSimTicks = 0`); mất kết nối luôn khóa mutation & hiển thị `RECONNECTING`/`DISCONNECTED`, tuyệt đối không âm thầm hạ cấp về chế độ Offline hay gửi ghi dữ liệu giả. Thoát Dungeon chủ động ghi `FAILED` vào PostgreSQL (`DUNGEON_EXITED`). | **VERIFIED** |

---

## 2. Khuyến nghị & Giới hạn Trung thực (Sau Task 015-A)

1. **HTTPS / WSS & HttpOnly Secure Cookie:** Khi triển khai lên Internet, dùng `HTTPS`/`WSS` và chuyển lưu token từ `sessionStorage` sang `HttpOnly + Secure + SameSite=Strict` cookie kết hợp Refresh Token xoay vòng.
2. **Redis-backed Rate Limiting & Distributed State:** Khi mở rộng nhiều node API/Realtime, chuyển store rate limit và trạng thái phòng sang Redis.
3. **Database Least-Privilege Role:** Tạo riêng PostgreSQL role không phải superuser (`iro_app`) chỉ có quyền `SELECT/INSERT/UPDATE/DELETE` trên schema `public` cho môi trường production.
