# TASK 016 AUDIT — PARTY & SOCIAL SYSTEM

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** Task 001 → Task 015-A (Commit `e9a361eab85ca231aa01bf9427123acd36321032`)
- **Ngày kiểm toán:** 2026-12-29

---

## 1. Kiểm toán Các Thành phần Hiện có

| Thành phần | Đường dẫn | Thực trạng Hiện tại | Điểm Tích hợp cho Task 016 |
| --- | --- | --- | --- |
| **WorldRoom** | `apps/realtime/src/rooms/WorldRoom.ts` | Lớp networking mỏng Colyseus 0.18 (`20 Hz`), quản lý `characterToSession`, JWT + `PlayerSession` + Ownership (`AuthVerifier`), `InputValidator`, `MessageRateLimiter`, `PersistenceQueue`. | Gắn `PartyManager` vào `WorldRoom` (tách biệt hoàn toàn logic Party khỏi networking); đăng ký handler `party_*`; đồng bộ `PARTY_STATE` và `PARTY_CHAT_MESSAGE` **chỉ tới socket thành viên cùng Party**. |
| **WorldState & PlayerState** | `apps/realtime/src/schema/WorldState.ts`, `PlayerState.ts` | Đồng bộ `players`, `enemies`, `lootDrops`, `dungeons` qua `@colyseus/schema` tới toàn room. | **Không nhồi dữ liệu Party nhạy cảm vào broadcast toàn server.** Tạo `PartyState.ts` (`PartyMemberState`, `PartyState`) quản lý theo từng Party và gửi riêng cho đúng các client thuộc Party đó. |
| **GameSimulation & DungeonSimulation** | `apps/realtime/src/simulation/GameSimulation.ts`, `DungeonSimulation.ts`, `SimEntities.ts` | `SimDungeonInstance` đã có `participantSessionIds: Set<string>`, nhưng `startInstance`, `onEnemyKilled`, `exitInstance` hiện chỉ gắn 1 `ownerCharacterId` đơn lẻ. | Mở rộng `SimDungeonInstance` hỗ trợ `partyId`, `allowedCharacterIds`, `participantCharacterIds`, `participantCompletionIds`, `joinLocked` (chặn late join sau khi vào giao tranh) và phân phối `DUNGEON_COMPLETED` cho từng thành viên đủ điều kiện. |
| **Authentication & Validation** | `apps/realtime/src/persistence/AuthVerifier.ts`, `validation/InputValidator.ts`, `RateLimiter.ts` | Mọi client xác thực đều ánh xạ `sessionId → SimPlayer` có `authenticated: true`, `userId`, `characterId` lấy từ PostgreSQL; `InputValidator` dùng Zod `.strict()` + chặn trường giả. | Mọi thao tác Party/Chat/Party Dungeon xác minh danh tính 100% từ `sessionId → SimPlayer.characterId` trên server (từ chối mọi giả mạo `memberId` / `leaderId` / `senderId` / guest chưa xác thực). Thêm rate limit riêng cho `party_invite` và `party_chat_send`. |
| **Database Prisma Schema** | `packages/database/prisma/schema.prisma` | 13 bảng trên PostgreSQL `17.12`. **Phát hiện quan trọng:** `DungeonCompletion.instanceId` có ràng buộc `@unique @db.VarChar(96)`. | Giữ nguyên 13 bảng hiện có (không tạo bảng thừa, không ghi DB mỗi tick). Với Party Dungeon, mỗi thành viên tham gia dùng khóa `instanceId` tất định `${sharedInstanceId}:${charId.slice(0,8)}` (≤ 36 ký tự) → mỗi thành viên có bản ghi `DungeonCompletion` độc lập và bảo vệ chống nhận thưởng 2 lần nguyên tử (`rewardClaimed`). |
| **RealtimeClient & WorldStateAdapter** | `apps/web/src/game/network/RealtimeClient.ts`, `WorldStateAdapter.ts`, `WorldStateRenderer.ts` | `RealtimeClient` quản lý kết nối Colyseus, `NetworkAuthorityMode`, gửi intent và nhận sự kiện; `WorldStateRenderer` render toàn bộ entity từ `WorldState`. | Bổ sung phương thức gửi intent Party (`createParty`, `inviteToParty`, `acceptPartyInvite`, `declinePartyInvite`, `leaveParty`, `kickPartyMember`, `transferPartyLeader`, `disbandParty`, `sendPartyChat`, `startPartyDungeon`, `joinPartyDungeon`) và callback nhận `PARTY_STATE`, `PARTY_INVITATION_RECEIVED`, `PARTY_CHAT_MESSAGE`, `PARTY_NOTIFICATION`. |
| **GameHUD & useGameStore** | `apps/web/src/components/GameHUD.tsx`, `apps/web/src/stores/useGameStore.ts` | Zustand quản lý state HUD (Combat, Progression, Skills, Inventory, Equipment, Quest, Dungeon, Network); `GameHUD` hiển thị phong cách Dark Anime MMORPG. | Thêm slice `party` (`partyState`, `pendingInvitations`, `chatMessages`, `onlinePlayerDirectory`) vào `useGameStore` và gắn `PartyHUD.tsx` + `PartyChatBox.tsx` vào `GameHUD.tsx` không làm chồng lấn panel hiện có. |

---

## 2. Đánh giá Chiến lược Database & Vòng đời Party (Mục VIII)

| Hạng mục | Quyết định Kiến trúc | Lý do Kỹ thuật |
| --- | --- | --- |
| **Active Party & Member Status** | **Server Memory (`PartyManager` trong `WorldRoom`)** | Kiến trúc hiện tại là 1 node Colyseus authoritative (`20 Hz`). Lưu active party trên RAM đảm bảo **0 DB query/tick**, không ảnh hưởng benchmark `0.05–0.08 ms/tick`, và loại bỏ hoàn toàn race condition nhờ thực thi đồng bộ đơn luồng. |
| **Party Invitations** | **Server Memory có TTL (`30s`) + auto-prune** | Không bao giờ lưu lời mời hết hạn vào PostgreSQL; tự động dọn sạch trong `PartyManager.tick()`. |
| **Reconnect Thành viên / Leader** | **Định danh theo `characterId` + Grace Window** | Thành viên mất kết nối được đánh dấu `isOnline = false` nhưng giữ chỗ trong Party (`60s`). Khi reconnect với cùng `characterId` đã xác thực JWT, `WorldRoom.onJoin` tự động gắn lại vào Party và gửi ngay `PARTY_STATE`. Nếu Leader mất kết nối quá `15s` (hoặc chủ động rời), quyền Leader tự động chuyển sang thành viên online kế tiếp lâu năm nhất. |
| **Server Restart** | **Ephemeral Party Reset + Durable Dungeon Rewards** | Khi máy chủ khởi động lại, phiên Party tạm thời được dọn sạch (không để lại trạng thái khóa mồ côi trong DB); toàn bộ tiến độ & phần thưởng Party Dungeon đã hoàn thành vẫn được lưu bền vững trong bảng `dungeon_completions` & `dungeon_progresses` trên PostgreSQL 17. |
