# TASK 014-A — SECURITY & GAMEPLAY AUTHORITY AUDIT

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Base Commit được kiểm toán:** `acedd97ef6db776d5be095dde4d7a71cd7572615` (Task 014)
- **Ngày kiểm toán & vá lỗi:** 2026-12-29
- **Phạm vi:** Toàn bộ REST mutation endpoints (`apps/api`), Save/Load Services, Repositories, Authority Boundary & Frontend client calls (`apps/web`).

---

## 1. Các Lỗ hổng Authority Được Phát hiện trên Base Commit (`acedd97`)

| ID | Mức độ | Endpoint / Thành phần | Phân tích Lỗ hổng (Trước Task 014-A) | Giải pháp Khắc phục (Task 014-A) |
| :---: | :---: | --- | --- | --- |
| **VULN-01** | **CRITICAL** | `POST /api/characters/:id/inventory/add` | Client có thể gọi HTTP trực tiếp kèm `itemId` & `quantity` bất kỳ (tối đa 99/lần) để tự tạo vô hạn trang bị, nguyên liệu, thuốc. | **Khóa cứng bằng `403 SERVER_AUTHORITY_REQUIRED`** và **xóa hoàn toàn `addInventoryItem`** khỏi `PlayerSaveService` & `playerApi.ts`. Vật phẩm mới chỉ được sinh ra trong transaction backend từ 4 nguồn hợp lệ: starter kit, server loot (`rollServerLootForEnemy`), quest reward, dungeon reward. |
| **VULN-02** | **CRITICAL** | `POST /api/characters/:id/progression/enemy-kill` | Client có thể gửi liên tục `enemyPreset: "ancient_ruin_guardian_boss"` qua HTTP để tự cày EXP lên Level 100 và farm vô hạn điểm thuộc tính mà không cần chiến đấu. | **Khóa cứng bằng `403 SERVER_AUTHORITY_REQUIRED`**, xóa khỏi `PlayerSaveService`, `playerApi.ts` và `GameEngine.ts`. Chuyển quyền ghi nhận kill sang **`ServerGameplayAuthorityService.recordVerifiedEnemyKill(ctx, input)`** (`IAuthoritativeGameplaySink` sẵn sàng nối Colyseus). |
| **VULN-03** | **CRITICAL** | `POST /api/characters/:id/quests/:questId/progress` | Client có thể tự gửi `{ objectiveId, delta: 3 }` để hoàn thành bất kỳ nhiệm vụ ACTIVE nào và lập tức nhận EXP/Gold/Trang bị. | **Khóa cứng bằng `403 SERVER_AUTHORITY_REQUIRED`**, xóa `incrementObjective` nhận delta tùy ý. Tiến độ Quest chỉ tăng thông qua `QuestRepository.applyVerifiedGameplayEvent(...)` được kích hoạt từ `SERVER_EVENT` đã xác minh (`KILL_ENEMY`, `COLLECT_ITEM` từ loot thật, `TALK_TO_NPC`). |
| **VULN-04** | **CRITICAL** | `POST /api/characters/:id/dungeon/wave-clear` | Client có thể tự gửi lần lượt `waveNumber: 1, 2, 3` qua HTTP mà không tiêu diệt bất kỳ quái vật nào trong hầm ngục. | **Khóa cứng bằng `403 SERVER_AUTHORITY_REQUIRED`**. Bổ sung `ServerDungeonStateRegistry` theo dõi danh sách quái còn lại từng wave trên server; `recordVerifiedDungeonWaveClear` từ chối (`409 WAVE_NOT_VERIFIED_CLEARED`) nếu số quái thực tế của đợt chưa về 0. |
| **VULN-05** | **CRITICAL** | `POST /api/characters/:id/dungeon/complete` | Client có thể tự gọi `/dungeon/complete` để khai báo Boss đã chết và mở khóa phần thưởng Dungeon (`350 EXP`, `150 Gold`, `3` vật phẩm cổ). | **Khóa cứng bằng `403 SERVER_AUTHORITY_REQUIRED`**. `completeVerifiedDungeonRun` chỉ có thể gọi từ `TrustedServerContext` và bắt buộc `wavesVerifiedCount === 3` + `bossDefeated === true` từ kill event thật trên server. |
| **VULN-06** | **HIGH** | `PATCH /api/characters/:id` (`currentHp`) | Client có thể gửi `PATCH { currentHp: 99999 }` để hồi đầy HP miễn phí mà không tiêu tốn Health Potion. | Siết `updateCharacterSafeFields`: `PATCH` chỉ cho phép đồng bộ giảm HP (`<= persisted currentHp`), **không bao giờ tăng HP vượt giá trị đang lưu**. Hồi HP chỉ hợp lệ qua `POST /inventory/use` hoặc `SERVER_EVENT`. |
| **VULN-07** | **MEDIUM** | Concurrency Race Conditions (`allocateAttribute`, `useInventoryItem`, `equip`, `claim`) | Nhiều HTTP request đồng thời trên cùng nhân vật có thể gây race condition ở bước đọc-trước-ghi-sau nếu thiếu khóa hàng PostgreSQL. | Bổ sung `CharacterRepository.lockCharacterRow(characterId, tx)` dùng **`SELECT id FROM characters WHERE id = $1::uuid AND deleted_at IS NULL FOR UPDATE`** trong mọi mutation transaction + pre-check sức chứa túi đồ trước khi ghi DB + điều kiện nguyên tử `updateMany`. |

---

## 2. Phân loại Toàn bộ Endpoint Backend (`READ` / `PLAYER_ACTION` / `SERVER_EVENT`)

Đăng ký tập trung tại [`apps/api/src/authority/EndpointClassification.ts`](../apps/api/src/authority/EndpointClassification.ts):

### A. Nhóm `READ` (Client được phép đọc — xác thực chủ sở hữu với dữ liệu nhân vật)
| Method | Path | Ghi chú |
| --- | --- | --- |
| `GET` | `/` | Thông tin dịch vụ gốc |
| `GET` | `/api/health` | Healthcheck API |
| `GET` | `/api/info` | Metadata phiên bản & protocol |
| `GET` | `/api/auth/me` | Hồ sơ user hiện tại (JWT + active `PlayerSession`) |
| `GET` | `/api/characters` | Danh sách nhân vật đang hoạt động của user |
| `GET` | `/api/characters/:id` | Snapshot đầy đủ nhân vật kèm `FinalStats` tính lại trên server |

### B. Nhóm `PLAYER_ACTION` (Hành động hợp lệ từ Client — có Auth, Ownership, Zod, Row Lock & Transaction)
| Method | Path | Kiểm soát Server |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Rate limit, Zod, `bcryptjs`, tạo `PlayerSession` |
| `POST` | `/api/auth/login` | Rate limit, `bcrypt.compare`, tạo JWT + `PlayerSession` |
| `POST` | `/api/auth/logout` | Thu hồi `PlayerSession` (`revoked_at = NOW()`) |
| `POST` | `/api/characters` | Tối đa 4 NV, chống trùng tên (case-insensitive), starter kit từ server catalog |
| `PATCH` | `/api/characters/:id` | `.strict()` chặn mọi field nhạy cảm (`gold/exp/level/stats`), chặn tự tăng `currentHp`, optimistic `version` |
| `DELETE` | `/api/characters/:id` | Soft-delete an toàn nhân vật thuộc sở hữu |
| `POST` | `/api/characters/:id/attributes/allocate` | `FOR UPDATE` + `attributePoints > 0` nguyên tử, không âm, kiểm tra trần thuộc tính |
| `POST` | `/api/characters/:id/inventory/remove` | `FOR UPDATE`, chỉ bỏ vật phẩm đang sở hữu trong ô hợp lệ |
| `POST` | `/api/characters/:id/inventory/use` | `FOR UPDATE`, xác minh CONSUMABLE, kiểm tra DEAD/Full HP-MP, trừ 1 món nguyên tử |
| `POST` | `/api/characters/:id/equipment/equip` | `FOR UPDATE`, xác minh sở hữu trong túi, đúng loại, đúng slot, đủ level, swap nguyên tử |
| `POST` | `/api/characters/:id/equipment/unequip` | `FOR UPDATE`, từ chối `409 INVENTORY_FULL` nếu túi đầy, không mất đồ |
| `POST` | `/api/characters/:id/quests/:questId/accept` | `FOR UPDATE`, xác minh trạng thái `AVAILABLE` và đủ nhiệm vụ tiền đề |
| `POST` | `/api/characters/:id/quests/:questId/claim` | `FOR UPDATE` + `updateMany(COMPLETED & claimedAt IS NULL)`, rollback toàn bộ nếu túi đầy |
| `POST` | `/api/characters/:id/dungeon/start` | `FOR UPDATE`, cấp `instanceId = dng_srv_*`, khởi tạo wave roster trên server |
| `POST` | `/api/characters/:id/dungeon/claim` | `FOR UPDATE` + `updateMany(COMPLETED & rewardClaimed = false)`, rollback toàn bộ nếu túi đầy |

### C. Nhóm `SERVER_EVENT` (Khóa cứng đối với Client HTTP — Chỉ gọi từ `TrustedServerContext`)
| Thành phần Server (`IAuthoritativeGameplaySink`) | Đường dẫn HTTP cũ | Trạng thái Client HTTP |
| --- | --- | --- |
| `ServerGameplayAuthorityService.grantVerifiedLoot` | `POST /api/characters/:id/inventory/add` | **LOCKED (`403 SERVER_AUTHORITY_REQUIRED`)** |
| `ServerGameplayAuthorityService.recordVerifiedEnemyKill` | `POST /api/characters/:id/progression/enemy-kill` | **LOCKED (`403 SERVER_AUTHORITY_REQUIRED`)** |
| `ServerGameplayAuthorityService.recordVerifiedNpcInteraction` | `POST /api/characters/:id/quests/:questId/progress` | **LOCKED (`403 SERVER_AUTHORITY_REQUIRED`)** |
| `ServerGameplayAuthorityService.recordVerifiedDungeonWaveClear` | `POST /api/characters/:id/dungeon/wave-clear` | **LOCKED (`403 SERVER_AUTHORITY_REQUIRED`)** |
| `ServerGameplayAuthorityService.completeVerifiedDungeonRun` | `POST /api/characters/:id/dungeon/complete` | **LOCKED (`403 SERVER_AUTHORITY_REQUIRED`)** |

---

## 3. Cơ chế Bảo vệ `TrustedServerContext` (Không dùng Secret tĩnh trong Frontend)

- [`apps/api/src/authority/TrustedServerContext.ts`](../apps/api/src/authority/TrustedServerContext.ts) sử dụng **private `unique symbol` brand (`TRUSTED_SERVER_BRAND`)** chỉ tồn tại trong bộ nhớ runtime phía server.
- Mọi payload JSON từ HTTP hoặc object giả mạo không thể mang `Symbol` này và bị chặn ngay bởi `assertTrustedServerContext(ctx)` với lỗi `403 UNTRUSTED_SERVER_CONTEXT`.
- Đã quét tự động toàn bộ `apps/web/src/**`: **0 lời gọi** tới 5 đường dẫn `SERVER_EVENT`, **0 secret tĩnh** hay header giả lập trusted server trong mã nguồn frontend.

---

## 4. Tuyên bố Trung thực về Giới hạn Hiện tại (Trước khi có Server Combat Colyseus)

1. **Chưa có Authoritative Combat phía Server:** Trong Task 014-A, máy chủ Colyseus (`apps/realtime`) chưa chạy vòng lặp chiến đấu, hitbox, sát thương và AI quái vật phía server (thuộc phạm vi các task Multiplayer tiếp theo). Vì vậy:
   - **Không tuyên bố Dungeon hoặc Combat đã chống gian lận hoàn chỉnh end-to-end.**
   - Thay vào đó, toàn bộ bề mặt gian lận qua REST HTTP đã bị đóng hoàn toàn (`403 SERVER_AUTHORITY_REQUIRED`), và giao diện **`IAuthoritativeGameplaySink`** (`ServerGameplayAuthorityService`) + **`ServerDungeonStateRegistry`** đã sẵn sàng để Colyseus đẩy các sự kiện tiêu diệt quái / loot / hoàn thành wave / hạ Boss thật vào PostgreSQL.
2. **Đồng bộ vị trí & `currentMp` trong `PATCH /api/characters/:id`:** Tọa độ `(posX, posY, posZ, zoneId)` và `currentMp` vẫn được client gửi định kỳ trong phạm vi giới hạn an toàn vì chưa có server movement/MP tick; cần chuyển sang Colyseus authority khi triển khai Server Combat & Movement.
3. **Trạng thái Wave trong Bộ nhớ Tiến trình API:** `ServerDungeonStateRegistry` hiện lưu trạng thái đợt quái active trong RAM tiến trình API; khi mở rộng nhiều instance API/Colyseus sẽ chuyển sang Redis / bảng trạng thái phiên Dungeon.
