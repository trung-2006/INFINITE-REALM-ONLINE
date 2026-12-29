# TASK 018 DESIGN — PERSISTENT GUILD & COMMUNITY SYSTEM

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Mục tiêu:** Thiết kế đầy đủ Database Schema (PostgreSQL 17 + Prisma 6), Guild Service & REST API (Express 5), Guild Realtime Chat & Online Presence (Colyseus 0.18), Server-Authoritative Guild EXP và Dark Anime MMORPG Guild UI (`KeyG`).

---

## 1. Database Schema (`packages/database/prisma/schema.prisma`)

Thêm 2 Enum & 4 Model bền vững (migration thật qua Prisma):
- `enum GuildRank { GUILD_LEADER, VICE_LEADER, OFFICER, MEMBER }`
- `enum GuildInvitationStatus { PENDING, ACCEPTED, DECLINED, EXPIRED, CANCELLED }`
- **`model Guild` (`guilds`):**
  - `id` (UUID PK), `name` (VarChar 32), `normalizedName` (`@unique`, VarChar 32, lowercase trimmed), `description` (VarChar 240), `announcement` (VarChar 300), `emblem` (VarChar 32), `leaderId` (UUID, FK → `characters.id`), `level` (Int, default `1`), `experience` (Int, default `0`), `maxMembers` (Int, default `50`), `memberCount` (Int, default `1`), `createdAt`, `updatedAt`.
  - Index: `@@index([level])`, `@@index([leaderId])`.
- **`model GuildMember` (`guild_members`):**
  - `id` (UUID PK), `guildId` (UUID FK → `guilds.id` `onDelete: Cascade`), `characterId` (`@unique`, UUID FK → `characters.id` `onDelete: Cascade`), `rank` (`GuildRank`), `joinedAt`, `updatedAt`.
  - Index: `@@index([guildId, rank])`.
- **`model GuildInvitation` (`guild_invitations`):**
  - `id` (UUID PK), `guildId` (UUID FK → `guilds.id` `onDelete: Cascade`), `inviterCharacterId` (UUID FK → `characters.id` `onDelete: Cascade`), `targetCharacterId` (UUID FK → `characters.id` `onDelete: Cascade`), `status` (`GuildInvitationStatus`, default `PENDING`), `createdAt`, `expiresAt`, `resolvedAt`.
  - Index: `@@index([targetCharacterId, status, expiresAt])`, `@@index([guildId, targetCharacterId, status])`.
- **`model GuildActivityLog` (`guild_activity_logs`):**
  - `id` (UUID PK), `guildId` (UUID FK → `guilds.id` `onDelete: Cascade`), `actorCharacterId` (UUID?), `actorName` (VarChar 32?), `actionType` (VarChar 40), `summary` (VarChar 240), `createdAt`.
  - Index: `@@index([guildId, createdAt])`.

---

## 2. Phân quyền Guild (Server-Side Matrix)

| Hành động | `GUILD_LEADER` | `VICE_LEADER` | `OFFICER` | `MEMBER` |
| --- | :---: | :---: | :---: | :---: |
| Xem Guild / Thành viên / Nhật ký / Guild Chat / Rời Guild* | Có* | Có | Có | Có |
| Mời thành viên / Hủy lời mời | Có | Có | Có | Không |
| Kick `MEMBER` | Có | Có | Có | Không |
| Kick `OFFICER` | Có | Có | Không | Không |
| Kick `VICE_LEADER` | Có | Không | Không | Không |
| Kick `GUILD_LEADER` hoặc tự kick | **Cấm** | **Cấm** | **Cấm** | **Cấm** |
| Sửa Announcement | Có | Có | Không | Không |
| Thăng/Hạ quyền (`VICE_LEADER`/`OFFICER`/`MEMBER`) | Có | `OFFICER`/`MEMBER` | Không | Không |
| Chuyển quyền Leader (`transfer-leader`) | Có | Không | Không | Không |
| Giải tán Guild (`disband`) | Có | Không | Không | Không |

*\*Leader chỉ được rời Guild khi đã chuyển quyền Leader cho người khác hoặc là thành viên cuối cùng (tự giải tán Guild), đảm bảo mọi Guild luôn có đúng 1 Leader.*

---

## 3. Server-Authoritative Guild EXP

- Công thức ngưỡng cấp: `GUILD_EXP_REQUIRED(level) = 200 * level`, `MAX_GUILD_LEVEL = 20`.
- Hàm `GuildService.grantGuildExpFromServer(ctx: TrustedServerContext, input)` bắt buộc `assertTrustedServerContext(ctx)` — **tuyệt đối không mở cho client HTTP** (`POST /api/guilds/exp` khóa cứng trả `403 SERVER_AUTHORITY_REQUIRED`).
- Tích hợp thật vào `PlayerSaveService.claimQuestReward`: khi thành viên Guild hoàn thành và nhận thưởng nhiệm vụ, server tự động cộng `+50 Guild EXP` trong transaction, tự xử lý lên nhiều cấp nếu đủ EXP và ghi log `GUILD_LEVEL_UP`.

---

## 4. Realtime Guild Chat & Presence (`apps/realtime/src/guild/GuildRealtimeCoordinator.ts`)

- **Presence thật 100% từ Server:** `GuildRealtimeCoordinator` ánh xạ `characterId → guildId` từ PostgreSQL khi `WorldRoom.onJoin` (hoặc khi nhận lệnh đồng bộ `GUILD_SYNC_REQUEST`), kết hợp `sharedNodeCoordinator.collectAllAuthenticatedPlayers()` để xây dựng danh sách online presence (`isOnline`, `mapId`, `zoneId`, `instanceId`) của từng thành viên.
- **Cross-Room Guild Chat (`GUILD_CHAT_SEND` → `GUILD_CHAT_MESSAGE`):**
  - Validate bằng Zod `.strict()` (chặn trường giả `senderId`, `guildId`, `rank`, `memberId`), giới hạn `1..200` ký tự, sanitize HTML/XSS, rate limit `5 tin / 4s`.
  - Server tự xác minh `guildId` thật của người gửi (qua cache đã đối chiếu DB / fallback DB), gửi đích danh **chỉ tới thành viên online cùng `guildId` trên mọi Colyseus Zone Room**. Người ngoài hoặc thành viên Guild khác nhận **0 tin nhắn**.
- **Không ghi DB mỗi tick:** Toàn bộ presence & chat chạy trên RAM + đẩy event khi trạng thái thay đổi; chỉ dữ liệu cộng đồng bền vững mới ghi PostgreSQL qua giao dịch REST API / TrustedServerContext.

---

## 5. Dark Anime MMORPG Guild UI (`KeyG`)

- `InputManager.ts`: thêm `KeyG` (`consumeGuildTogglePress()`), giữ nguyên `B, C, J, V`.
- `GuildPanel.tsx` (modal trung tâm phong cách Dark Anime Fantasy giống Inventory/Quest/Equipment):
  - Khi chưa có Guild: 3 tab **Tạo Guild**, **Tìm kiếm Guild**, **Lời mời đến**.
  - Khi đã thuộc Guild: 6 tab **Tổng quan (Overview + Announcement)**, **Thành viên & Cấp bậc**, **Lời mời**, **Guild Chat**, **Nhật ký hoạt động**, **Tìm kiếm Guild**.
