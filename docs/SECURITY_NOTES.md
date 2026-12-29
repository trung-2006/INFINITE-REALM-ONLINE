# SECURITY NOTES — INFINITE REALM ONLINE (TASK 014)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Phạm vi:** Account System, Authentication, Authorization, Player Persistence API & PostgreSQL/Prisma
- **Ngày cập nhật:** 2026-12-29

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

---

## 2. Khuyến nghị Tăng cường cho Giai đoạn Production (Sau Task 014)

1. **HTTPS & HttpOnly Secure Cookie:** Khi triển khai lên môi trường Internet, chuyển lưu token từ `sessionStorage` sang `HttpOnly + Secure + SameSite=Strict` cookie kết hợp cơ chế Refresh Token xoay vòng.
2. **Redis-backed Rate Limiting & Session Cache:** Khi mở rộng nhiều node API/Realtime, chuyển store của `express-rate-limit` sang Redis để đồng bộ giới hạn toàn cụm.
3. **Server-Authoritative Combat & Movement (Colyseus):** Ở Task 014, combat vẫn chạy ở client prototype trước khi tích hợp đồng bộ phòng chơi server-authoritative ở các task multiplayer tiếp theo; khi triển khai server-side combat, chuyển quyền gọi `recordEnemyKill` & `recordWaveClear` từ REST client sang nội bộ máy chủ Colyseus.
4. **Database Least-Privilege Role:** Tạo riêng PostgreSQL role không phải superuser (`iro_app`) chỉ có quyền `SELECT/INSERT/UPDATE/DELETE` trên schema `public` cho môi trường production.
