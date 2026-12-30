# TASK 019-B-HF AUDIT — MULTIPLAYER EQUIPMENT & REGRESSION HOTFIX

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Ngày kiểm toán:** 2026-12-30
- **Baseline:** `93a0e881686283506a3e6a38fd3c8ba5481c4896` (Task 019-B)

---

## 1. Phân tích lỗi Rate Limiter & Error Handling (`EQUIPMENT_SYNC_REQUEST`)

- **Vị trí:** [`apps/realtime/src/rooms/WorldRoom.ts`](../apps/realtime/src/rooms/WorldRoom.ts) (dòng 1309–1332) & [`apps/realtime/src/validation/RateLimiter.ts`](../apps/realtime/src/validation/RateLimiter.ts).
- **Lỗi 1 — Dùng nhầm bucket rate limit của Guild:**
  - Handler `CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST` đang gọi `this.rateLimiter.allow(client.sessionId, CLIENT_MESSAGE_TYPES.GUILD_SYNC_REQUEST)`.
  - Hậu quả: Thao tác đổi trang bị nhiều lần tiêu thụ quota của `guild_sync_request` (và ngược lại), gây xung đột giữa hai hệ thống độc lập; đồng thời `RateLimiter.ts` chưa định nghĩa quy tắc riêng `equipment_sync_request`.
  - Khi vượt ngưỡng rate limit, handler đang `return;` im lặng thay vì trả `SERVER_REJECT (RATE_LIMITED)`.
- **Lỗi 2 — Nuốt lỗi cơ sở dữ liệu âm thầm:**
  - Lệnh truy vấn `prisma.equipment.findMany(...)` đang kết thúc bằng `.catch(() => {})`, làm ẩn lỗi PostgreSQL trong log vận hành.
- **Giải pháp chuẩn:**
  1. Bổ sung rule độc lập `equipment_sync_request: { maxRequests: 8, windowMs: 5000 }` vào `DEFAULT_MESSAGE_RATE_LIMITS` (giữ nguyên hoàn toàn `guild_sync_request: { maxRequests: 6, windowMs: 5000 }`).
  2. Chuyển handler sang kiểm tra `CLIENT_MESSAGE_TYPES.EQUIPMENT_SYNC_REQUEST` và trả `RATE_LIMITED` khi spam.
  3. Giữ nguyên nguyên tắc bỏ qua mọi payload từ client — chỉ đọc trang bị hợp lệ từ bảng `equipments` trong PostgreSQL.
  4. Thay `.catch(() => {})` bằng log có kiểm soát (chỉ ghi `roomId`, 8 ký tự đầu `characterId`, mã lỗi `code` — tuyệt đối không ghi JWT, mật khẩu hay dữ liệu nhạy cảm) và gửi `EQUIPMENT_SYNC_ERROR` an toàn mà không crash `WorldRoom`.

---

## 2. Khoảng trống kiểm thử Multiplayer 6/6 Slot Equipment

- Trong Task 019-B, bài kiểm thử `verify-task019b-character.mjs` mới trang bị 5 slot Level 1 (`WEAPON`, `HELMET`, `CHEST`, `GLOVES`, `BOOTS`) mà chưa bao gồm slot thứ 6 **`ACCESSORY`** (`equip_wolf_fang_necklace`, yêu cầu Level 2), chưa kiểm tra vòng đời **Tháo → Trang bị lại** của cả `WEAPON` và `ACCESSORY`, và chưa xác minh lại **Client A disconnect → reconnect → Client B vẫn thấy đúng đủ 6 slot từ PostgreSQL** trên `attachedVisualSlots` thực tế của Babylon.js.
- Kiểm tra toàn chuỗi đồng bộ:
  `PostgreSQL (equipments)` → `WorldRoom (onJoin / EQUIPMENT_SYNC_REQUEST)` → `PlayerState.equippedSlots` → `WorldStateAdapter` → `WorldStateRenderer` → `RemotePlayerManager` → `EquipmentVisualManager.attachedVisualSlots`.

---

## 3. Nguyên nhân Regression Task 015-A `#14` (`2 !== 1`)

- Kiểm tra thực tế trước khi sửa qua `GET http://localhost:2567/metrics` và `netstat -ano | Select-String ":2567"`:
  - `globalPlayers = 1` tồn tại sẵn trong `floor_01_shared` trước khi script test chạy.
  - Tiến trình giữ kết nối TCP `[::1]:61063 -> [::1]:2567` là PID `1988` (`chrome.exe`, `ParentProcessId: 9228`) — tab trình duyệt Chrome riêng của người dùng đang mở sẵn game với tài khoản `admin1`, tự động kết nối lại khi realtime vừa khởi động lại ngay lập tức.
  - Không có tiến trình test `iro-*` mồ côi nào khác.
- **Cách cô lập an toàn (không kill trình duyệt của người dùng, không xóa dữ liệu người dùng thật, không sửa assertion của `verify-task015a-worldstate.mjs`):**
  - Tắt tiến trình `apps/realtime` trong thời gian build lại (>15 giây) để `RealtimeClient` trên tab trình duyệt ngoài tự hết 5 lần retry (`0.8+1.6+2.4+3.2+4.0 = 12s`) và chuyển sang trạng thái chờ thủ công `DISCONNECTED`.
  - Khởi động lại `apps/realtime`, xác nhận `globalPlayers === 0` tại `/metrics`, rồi chạy nguyên bản `node scripts/verify-task015a-worldstate.mjs` đạt **9/9 PASS** và **20/20 reconnect**.

---

## 4. Phạm vi bất biến (Section E)

Xác nhận **không chỉnh sửa**: `anime_swordsman_player.glb`, `SkeletonMapping.ts`, `CharacterController.ts`, `GroundPhysics.ts`, `ThirdPersonCamera.ts`, `CombatManager.ts`, `SkillManager.ts`, `PlayerHealth.ts`, `CharacterAnimator.ts`, `GameSimulation.ts`, và Prisma Database Schema.
