# TASK 018 AUDIT — PERSISTENT GUILD & COMMUNITY SYSTEM

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** Task 001 → Task 017 (Commit `61e452f29bf01075eae3f8f5f31dfc7afb230dd8`)
- **Ngày kiểm toán:** 2026-12-29

---

## 1. Phân tích Kiến trúc Hiện tại

| Hạng mục Kiểm toán | Hiện trạng Hệ thống | Ảnh hưởng & Thiết kế cho Task 018 |
| --- | --- | --- |
| **Quan hệ Character / User** | `User 1..N Character` (`packages/database/prisma/schema.prisma`, tối đa 4 nhân vật/tài khoản, soft-delete `deletedAt`). `Character.id` là UUID bất biến định danh nhân vật trong cả REST API & Colyseus. | Guild membership gắn trực tiếp vào **`Character.id`** (`GuildMember.characterId @unique`), đảm bảo ràng buộc cứng **1 nhân vật tối đa 1 Guild** ngay ở mức database. |
| **Xác thực Nhân vật** | REST API (`apps/api`) xác thực `Authorization: Bearer <JWT>` qua `requireAuth` (đối chiếu chữ ký + `PlayerSession` chưa thu hồi) và kiểm tra `character.userId === req.auth.userId`. Colyseus (`apps/realtime`) dùng `AuthVerifier.verifyCharacterJoin(token, characterId)`. | Mọi API Guild yêu cầu `requireAuth` + xác minh quyền sở hữu `characterId` thuộc `req.auth.userId`, rồi truy vấn `GuildMember` thật từ PostgreSQL để xác minh cấp bậc (`GUILD_LEADER`, `VICE_LEADER`, `OFFICER`, `MEMBER`). Không bao giờ tin `guildId`/`memberId`/`rank` client tự gửi. |
| **Đồng bộ Party xuyên Room** | `RealtimeNodeCoordinator` giữ 1 `PartyManager` in-memory cấp node và bảng `characterPresence` toàn cục (`characterId → { roomId, instanceKey, sessionId, mapId, zoneId }`). | **Party & Guild độc lập 100%:** Giữ nguyên `PartyManager`. Bổ sung `GuildRealtimeCoordinator` bám vào `RealtimeNodeCoordinator` để suy ra **Online Presence** thật của thành viên Guild (`isOnline`, `mapId`, `zoneId`, `instanceId`), định tuyến **Guild Chat xuyên Room** và thông báo sự kiện Guild tức thì — **0 ghi DB mỗi tick**. |
| **Giao dịch Database & Chống Race** | `PlayerSaveService` dùng `prisma.$transaction(...)` kết hợp khóa dòng PostgreSQL `SELECT ... FOR UPDATE`. | Mọi thao tác Guild trọng yếu (`createGuild`, `acceptInvitation`, `transferLeadership`, `kickMember`, `leaveGuild`, `disbandGuild`, `grantGuildExp`) chạy trong `prisma.$transaction` + `FOR UPDATE` trên bảng `guilds` / `characters` để triệt tiêu race condition mời trùng, nhận lời mời song song vượt 50 thành viên, hoặc gia nhập 2 Guild cùng lúc. |
| **Nguy cơ khi Disconnect / Restart** | Party lưu trên RAM nên reset khi restart server. | Guild là dữ liệu cộng đồng lâu dài nên **100% lưu bền vững trong PostgreSQL 17** (`guilds`, `guild_members`, `guild_invitations`, `guild_activity_logs`). Khi client disconnect, Room restart, Realtime restart hoặc API restart: Guild, thành viên, cấp bậc, thông báo, nhật ký hoạt động, cấp độ & EXP vẫn còn nguyên vẹn; chỉ trạng thái `isOnline` tự động cập nhật lại từ `RealtimeNodeCoordinator` khi nhân vật kết nối lại. |
| **UI & Phím tắt hiện tại** | `InputManager` đã gán `W/A/S/D`, `Shift`, `Space`, `E`, `F`, `1–4`, `C` (Status), `B` (Inventory), `V` (Equipment), `J` (Quest), `Escape`. | Bổ sung phím **`G`** (`guildToggleQueued`) mở/đóng `GuildPanel` — giữ nguyên 100% các phím `B, C, J, V` hiện tại. |
