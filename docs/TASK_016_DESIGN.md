# TASK 016 DESIGN — PARTY & SOCIAL SYSTEM

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Mục tiêu:** Thiết kế chi tiết kiến trúc Party Core, Invitation, Private Party State Sync, Party Chat, Party Dungeon và Party HUD tương thích 100% với Colyseus 0.18 + PostgreSQL 17 hiện có.

---

## 1. Giao thức Shared (`packages/shared`)

### 1.1. Client → Server Messages (`CLIENT_MESSAGE_TYPES`)
- `party_create`: `{}`
- `party_invite`: `{ targetCharacterId?: string; targetName?: string }` (chỉ Leader; server tự xác minh `targetCharacterId` đang online)
- `party_accept`: `{ invitationId: string }`
- `party_decline`: `{ invitationId: string }`
- `party_leave`: `{}`
- `party_kick`: `{ targetCharacterId: string }` (chỉ Leader; không được tự kick chính mình)
- `party_transfer_leader`: `{ targetCharacterId: string }` (chỉ Leader; target phải thuộc Party và đang online)
- `party_disband`: `{}` (chỉ Leader)
- `party_chat_send`: `{ content: string }` (`1..200` ký tự sau trim; server sanitize + rate limit)
- `party_dungeon_start`: `{ dungeonId: string }` (chỉ Leader)
- `party_dungeon_join`: `{ instanceId: string }` (chỉ thành viên cùng Party khi `joinLocked === false`)

### 1.2. Server → Client Targeted Events (`SERVER_EVENT_TYPES`)
Mọi sự kiện Party đều gửi **đích danh (`client.send`)**, tuyệt đối **không broadcast toàn phòng**:
- `party_state`: `PartySnapshotDTO | null` (chỉ gửi cho thành viên thuộc Party hoặc `null` khi rời/bị kick/giải tán)
- `party_invitation_received`: `PartyInvitationDTO` (chỉ gửi cho người được mời)
- `party_invitation_resolved`: `{ invitationId: string; status: "ACCEPTED" | "DECLINED" | "EXPIRED" | "CANCELLED"; reason?: string }`
- `party_chat_message`: `PartyChatMessageDTO` (chỉ gửi cho thành viên online cùng Party)
- `party_notification`: `{ kind: "INFO" | "SUCCESS" | "WARN"; message: string; timestamp: number }`

---

## 2. Server Architecture (`apps/realtime`)

### 2.1. `apps/realtime/src/schema/PartyState.ts`
Định nghĩa Colyseus `@colyseus/schema` (`PartyMemberState`, `PartyState`) phản ánh đầy đủ các trường bắt buộc:
- `partyId`, `leaderId`, `activeDungeonInstanceId`, `activeDungeonId`, `dungeonJoinLocked`, `updatedAt`
- `members`: `MapSchema<PartyMemberState>` với `memberId`, `memberName`, `level`, `mapId`, `dungeonInstanceId`, `hp`, `maxHp`, `mp`, `maxMp`, `isOnline`, `isDead`, `isLeader`, `joinedAt`
- Hàm `serializePartyState(partyState)` xuất `PartySnapshotDTO` để truyền riêng cho đúng các socket thành viên cùng Party (bảo đảm **0 rò rỉ thông tin Party sang người ngoài** và **0 phình snapshot toàn server**).

### 2.2. `apps/realtime/src/party/PartyManager.ts`
- **Hằng số & giới hạn:**
  - `MAX_PARTY_MEMBERS = 5`
  - `INVITATION_TTL_MS = 30_000` (tự động hết hạn & dọn sạch)
  - `INVITE_COOLDOWN_MS = 2_500` (anti-spam cho từng Leader)
  - `CHAT_MAX_LENGTH = 200`
  - `OFFLINE_REMOVE_GRACE_MS = 60_000`, `LEADER_TRANSFER_GRACE_MS = 15_000`
- **Bảo vệ Race Condition & Bảo mật:**
  - `characterToPartyId: Map<string, string>` đảm bảo bất biến: **1 người chơi tối đa 1 Party**.
  - `pendingPairIndex: Map<string, string>` (`${partyId}:${targetCharacterId}`) chặn **duplicate invitation** tuyệt đối.
  - Khi `acceptInvitation` chạy đồng bộ: kiểm tra hết hạn → kiểm tra còn tồn tại → xóa invitation ngay lập tức (idempotent, không thể accept 2 lần) → kiểm tra `target` chưa thuộc Party khác → kiểm tra `members.size < 5` → thêm thành viên.
  - Mọi yêu cầu chỉ dùng `actor.characterId` từ `SimPlayer` đã xác thực JWT; `InputValidator` dùng `.strict()` chặn mọi trường giả mạo (`leaderId`, `memberId`, `senderId`, `partyId` giả, v.v.).
- **Đồng bộ Trạng thái HP/MP/Map/Dead (`syncFromSimulation`):**
  - Chạy ở nhịp tick server (`20 Hz`), chỉ đánh dấu `dirty` và gửi `PARTY_STATE` khi bất kỳ thành viên nào thay đổi `hp`, `maxHp`, `mp`, `maxMp`, `level`, `mapId`, `dungeonInstanceId`, `isOnline`, `isDead`, `leaderId`.

### 2.3. Party Dungeon Integration (`DungeonSimulation.ts` + `GameSimulation.ts` + `WorldRoom.ts`)
1. **Khởi tạo (`PARTY_DUNGEON_START`):**
   - Chỉ Leader (đang sống, chưa ở trong dungeon khác) được gọi.
   - Tạo `SimDungeonInstance` gắn `partyId`, `allowedCharacterIds = new Set(partyMemberIds)`, `joinLocked = false`, `participantCompletionIds` chứa khóa DB riêng `${instanceId}:${charId.slice(0,8)}` cho Leader.
   - Đưa Leader vào khu vực Entrance Hall (`(0, 0, -28)`) và thông báo các thành viên cùng Party có thể tham gia (`PARTY_DUNGEON_JOIN`).
2. **Tham gia (`PARTY_DUNGEON_JOIN`):**
   - Xác minh người gửi thuộc đúng `partyId` (`allowedCharacterIds.has(characterId)`). Người ngoài Party bị từ chối ngay (`DUNGEON_NOT_IN_PARTY`).
   - Xác minh `instance.joinLocked === false` (ngay khi quái trong Dungeon nhận sát thương đầu tiên hoặc Wave 1 đã clear → `joinLocked = true`, mọi yêu cầu vào muộn bị từ chối `DUNGEON_LATE_JOIN_FORBIDDEN`).
   - Cấp khóa DB `${instanceId}:${charId.slice(0,8)}` và phát `DUNGEON_STARTED` cho thành viên này để ghi nhận `DungeonCompletion` riêng trong PostgreSQL.
3. **Giao tranh, Thành viên Chết, Disconnect & Leader Disconnect:**
   - Mọi thành viên trong cùng `instanceId` cùng chiến đấu với 1 bộ quái/Wave/Boss chung; `EnemySimulation` và `BossAI` nhắm mục tiêu vào bất kỳ thành viên còn sống & online nào trong instance.
   - Thành viên chết giữ `isDead = true` trong instance (không làm sập instance của đồng đội) hoặc hồi sinh về thành.
   - Thành viên / Leader disconnect: `PartyManager` cập nhật `isOnline = false` và chuyển quyền Leader nếu cần; instance chỉ bị đóng khi **không còn thành viên nào** ở trong instance.
4. **Hoàn thành & Phần thưởng Authoritative:**
   - Khi `ANCIENT RUIN GUARDIAN` chết (`hp <= 0`), server xác định danh sách thành viên đủ điều kiện (các `characterId` đã tham gia instance và chưa rời/thoát trước khi Boss chết), phát `DUNGEON_WAVE_CLEARED` / `DUNGEON_COMPLETED` cho từng `dbInstanceId` tương ứng vào `PersistenceQueue`.
   - Mỗi thành viên nhận thưởng độc lập qua `POST /api/characters/:id/dungeon/claim` (chống double-claim bằng `FOR UPDATE` + `rewardClaimed = false -> true`).

---

## 3. Frontend UI (`apps/web`)

1. **`PartyHUD.tsx`:**
   - Nằm bên trái dưới thanh HP/MP nhân vật (tối đa 5 thẻ thành viên, Dark Anime Fantasy).
   - Mỗi thẻ hiển thị: Avatar chữ cái/class, Tên, Level, vương miện Leader, chấm trạng thái Online/Offline, nhãn `DEAD`, thanh HP & MP đồng bộ realtime, vị trí map/dungeon.
   - Click thành viên → mở menu thao tác (Leader: Chuyển Leader, Kick; tự rời: Rời Party; Leader: Giải tán Party, Mời người chơi, Tạo Party Dungeon).
   - Hiện popup lời mời đến (`PartyInvitationBanner`) với tên người mời, bộ đếm ngược giây hết hạn, nút **Chấp nhận / Từ chối**.
   - Nếu đồng đội vừa tạo Party Dungeon và `dungeonJoinLocked === false`, hiện nút **"Vào Party Dungeon"** ngay trên Party HUD.
2. **`PartyChatBox.tsx`:**
   - Chỉ hiển thị khi đang trong Party (góc dưới-trái trên thanh hướng dẫn phím).
   - Khóa phím điều khiển game (`setChatInputFocused(true)`) khi đang gõ để không bị nhảy/chạy nhầm; hiển thị `[HH:MM:SS] Tên: nội dung` đã escape an toàn, giới hạn 200 ký tự.
