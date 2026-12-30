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
  1. Bổ sung rule độc lập `equipment_sync_request: { maxRequests: 10, windowMs: 5000 }` vào `DEFAULT_MESSAGE_RATE_LIMITS` (giữ nguyên hoàn toàn `guild_sync_request: { maxRequests: 6, windowMs: 5000 }`).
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

---

## 5. Kiểm toán bổ sung Task 019-B-HF-A — Đối soát `HF00` & Cổng cô lập Fail-Fast

- **Baseline đối soát:** `50b5ef592944c6ade577a4e3040eefb0aa7f87bb`
- **Vấn đề phát hiện:**
  - Tại commit `50b5ef592944c6ade577a4e3040eefb0aa7f87bb`, tệp `docs/evidence/task019b-hf/task019b-hf-results.json` ghi nhận `total: 13, passed: 12, failed: 1` với `HF00: pass = false (globalPlayers=1, instances=1)`, trong khi `docs/TASK_019B_HF_REPORT.md` lại ghi `HF00: PASS` (do ghép kết quả từ lượt kiểm tra trước đó).
  - Nguyên nhân kỹ thuật trong `scripts/verify-task019b-hf.mjs`: bước `HF00` trước đây chỉ ghi nhận trạng thái `pass: false` mà **không dừng kịch bản ngay lập tức**, khiến `HF01`–`HF12` vẫn chạy tiếp và xuất ra JSON không nhất quán với yêu cầu môi trường cô lập.
- **Khắc phục trong Task 019-B-HF-A:**
  1. Bổ sung cổng **fail-fast nghiêm ngặt** tại `HF00` trong [`scripts/verify-task019b-hf.mjs`](../scripts/verify-task019b-hf.mjs): kiểm tra `GET http://localhost:2567/metrics` phải có `globalPlayers === 0` **trước khi** tạo bất kỳ tài khoản/nhân vật kiểm thử nào hoặc mở bất kỳ phiên trình duyệt nào.
  2. Nếu `globalPlayers !== 0`, script ghi log trạng thái phòng đang hoạt động, xuất JSON hủy (`abortedAtGate: "HF00"`, `passed: 0, failed: 1`), đóng kết nối Prisma, đặt `process.exitCode = 1` và dừng ngay lập tức.
  3. Ghi trực tiếp `runTimestamp` (ISO-8601 UTC) và `baselineCommit` (`git rev-parse HEAD`) vào cả đầu ra console (`task019b-hf-run.log`) lẫn `task019b-hf-results.json` để đảm bảo báo cáo đối khớp 1:1 với một lần chạy duy nhất.
  4. Thực hiện cô lập an toàn (tắt tiến trình realtime đủ thời gian để mọi kết nối ngoài hết retry, khởi động lại sạch, tuyệt đối không kill Chrome của người dùng và không xóa dữ liệu người dùng thật), chạy lại một lần duy nhất đạt **13/13 PASS (`HF00`–`HF12`)**, tiếp nối bởi `verify-task015a-worldstate.mjs` sạch đạt **9/9 PASS** + **20/20 reconnect 0 leak**.
