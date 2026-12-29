# TASK 014 — ARCHITECTURE & DATABASE DESIGN
## PLAYER PERSISTENCE & DATABASE FOUNDATION

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Database Engine:** PostgreSQL 17 (Native Windows, Port `5432`) + Prisma ORM
- **Mục tiêu:** Chuyển toàn bộ dữ liệu người chơi từ lưu trữ RAM sang nền tảng PostgreSQL bền vững, server-authoritative, bảo mật và tương thích 100% với gameplay Task 001–013.

---

## 1. Kiến trúc Monorepo mở rộng

```text
INFINITE-REALM-ONLINE/
├── packages/
│   ├── shared/                      # @infinite-realm/shared (DTOs Auth, Character, Save/Load, API Routes)
│   └── database/                    # @infinite-realm/database (Prisma schema, migrations, PrismaClient singleton)
│       ├── prisma/
│       │   ├── schema.prisma
│       │   └── migrations/
│       ├── src/index.ts
│       ├── package.json
│       └── tsconfig.json
├── apps/
│   ├── api/                         # @infinite-realm/api (Express 5 + Auth + Character + Persistence APIs)
│   │   └── src/
│   │       ├── config/              # env validation, authoritative game catalog (items/equipment/quests/dungeon/stats)
│   │       ├── middleware/          # authMiddleware, rateLimiter, errorHandler
│   │       ├── repositories/        # CharacterRepository, InventoryRepository, EquipmentRepository, QuestRepository, DungeonRepository
│   │       ├── services/            # AuthService, CharacterService, PlayerLoadService, PlayerSaveService, StatsCalculatorService
│   │       ├── routes/              # auth.routes.ts, characters.routes.ts, player.routes.ts
│   │       └── app.ts / index.ts
│   ├── realtime/                    # @infinite-realm/realtime (giữ nguyên Colyseus Room "world")
│   └── web/                         # @infinite-realm/web (Login, Register, Character Select/Create, Loading -> Game World)
└── docs/
    ├── TASK_014_AUDIT.md
    ├── TASK_014_DESIGN.md
    ├── SECURITY_NOTES.md
    └── TASK_014_REPORT.md
```

---

## 2. Thiết kế Cơ sở Dữ liệu PostgreSQL + Prisma (13 Thực thể)

Không lưu bất kỳ dữ liệu đồ họa nào (mesh, material, camera, UI state Babylon.js). Toàn bộ các bảng sử dụng `UUID` khóa chính, khóa ngoại tường minh, `UNIQUE` chống trùng lặp, `INDEX` cho truy vấn nóng và `onDelete: Cascade` hợp lý.

| # | Model Prisma | Bảng PostgreSQL | Quan hệ & Ràng buộc chính |
| :---: | --- | --- | --- |
| 1 | `User` | `users` | `id (UUID PK)`, `email (UNIQUE)`, `username (UNIQUE)`, `createdAt`, `updatedAt`; 1-1 `Account`, 1-N `Character`, 1-N `PlayerSession` |
| 2 | `Account` | `accounts` | `id (UUID PK)`, `userId (UNIQUE FK -> User)`, `passwordHash` (Argon2id/scrypt — không bao giờ trả client), `status (ACTIVE\|SUSPENDED)`, `lastLoginAt` |
| 3 | `PlayerSession` | `player_sessions` | `id (UUID PK)`, `userId (FK -> User)`, `tokenHash (UNIQUE)`, `expiresAt`, `revokedAt`, `userAgent`, `ipAddress` |
| 4 | `Character` | `characters` | `id (UUID PK)`, `userId (FK -> User)`, `name (UNIQUE)`, `className`, `mapId`, `zoneId`, `posX`, `posY`, `posZ`, `rotationY`, `gold (Int >= 0)`, `version (Int optimistic lock)`, `deletedAt (soft delete)` |
| 5 | `CharacterStats` | `character_stats` | `id (UUID PK)`, `characterId (UNIQUE FK -> Character)`, `str`, `vit`, `agi`, `dex`, `currentHp`, `currentMp` (**Base Stats only**; Final Stats được backend tính lại từ Base + Equipment Bonus!) |
| 6 | `CharacterProgression` | `character_progressions` | `id (UUID PK)`, `characterId (UNIQUE FK -> Character)`, `level`, `exp`, `attributePoints`, `totalKills`, `unlockedSkillIds (String[])` |
| 7 | `Inventory` | `inventories` | `id (UUID PK)`, `characterId (UNIQUE FK -> Character)`, `capacity (default 30)` |
| 8 | `InventoryItem` | `inventory_items` | `id (UUID PK)`, `inventoryId (FK -> Inventory)`, `slotIndex (0..29)`, `itemId`, `quantity (> 0)`, `metadata (Json?)`, `UNIQUE(inventoryId, slotIndex)` |
| 9 | `Equipment` | `equipments` | `id (UUID PK)`, `characterId (FK -> Character)`, `slot (WEAPON\|HELMET\|CHEST\|GLOVES\|BOOTS\|ACCESSORY)`, `itemId`, `equippedAt`, `UNIQUE(characterId, slot)` |
| 10 | `CharacterQuest` | `character_quests` | `id (UUID PK)`, `characterId (FK -> Character)`, `questId`, `state (LOCKED\|AVAILABLE\|ACTIVE\|COMPLETED\|CLAIMED)`, `acceptedAt`, `completedAt`, `claimedAt`, `UNIQUE(characterId, questId)` |
| 11 | `CharacterQuestObjective` | `character_quest_objectives` | `id (UUID PK)`, `characterQuestId (FK -> CharacterQuest)`, `objectiveId`, `currentCount`, `requiredCount`, `completed`, `UNIQUE(characterQuestId, objectiveId)` |
| 12 | `DungeonProgress` | `dungeon_progresses` | `id (UUID PK)`, `characterId (FK -> Character)`, `dungeonId`, `completionCount`, `bestTimeSeconds`, `lastCompletedAt`, `UNIQUE(characterId, dungeonId)` |
| 13 | `DungeonCompletion` | `dungeon_completions` | `id (UUID PK)`, `dungeonProgressId (FK -> DungeonProgress)`, `characterId (FK -> Character)`, `instanceId (UNIQUE)`, `dungeonId`, `state (ACTIVE\|COMPLETED\|FAILED)`, `completionTimeSeconds`, `rewardClaimed`, `rewardClaimedAt`, `startedAt`, `completedAt` |

### Quy tắc Chống Gian lận & Toàn vẹn Dữ liệu
1. **Không lưu Final Stats dư thừa trong DB:** `CharacterStats` lưu `str/vit/agi/dex` gốc và `currentHp/currentMp`; khi `PlayerLoadService` tải nhân vật, `StatsCalculatorService` luôn tính lại `FinalStats = BaseStats + EquipmentBonus` (Max HP, Max MP, Attack, Defense, Attack Cooldown, Critical Chance) và clamp `currentHp <= finalMaxHp`, `currentMp <= maxMp`.
2. **Không tin tưởng Gold / EXP / Level / Reward từ client:**
   - Client **không có endpoint nào** cho phép gửi `gold = 999999`, `level = 99`, `exp = 99999` hay `dungeonCompleted = true`.
   - Mọi thao tác cộng điểm (`allocate-attribute`), trang bị/tháo đồ (`equip/unequip`), dùng vật phẩm (`use-item`), nhận/trả thưởng Quest (`accept/claim`), bắt đầu & hoàn thành Dungeon (`dungeon/start`, `dungeon/wave-clear`, `dungeon/boss-defeat`, `dungeon/claim-reward`) đều được **backend xác thực quyền sở hữu, xác thực quy tắc game, kiểm tra `instanceId` do server cấp và thực thi trong `prisma.$transaction(...)`** kèm kiểm soát cập nhật đồng thời (`version` optimistic concurrency check + unique constraints).
3. **Bảo vệ nhận thưởng 2 lần:**
   - Quest reward kiểm tra `state === "COMPLETED"` và `claimedAt === null` trong transaction bằng câu cập nhật điều kiện (`updateMany` where `state = COMPLETED`), nếu count = 0 thì rollback/từ chối `409 Conflict`.
   - Dungeon reward kiểm tra `DungeonCompletion` thuộc `characterId`, `state === "COMPLETED"` và `rewardClaimed === false` trong transaction, cập nhật `rewardClaimed = true` nguyên tử rồi mới cộng `350 EXP`, `150 Gold`, `Ancient Guardian Core ×1`, `Ancient Fragment ×3`, `Guardian Armor Fragment ×1`.

---

## 3. Thiết kế REST API (`apps/api`, Port `3001`)

### A. Account & Authentication
- `POST /api/auth/register` — Validate email/username/password, hash mật khẩu bằng **bcrypt** (12 rounds) hoặc **Argon2id**, tạo `User + Account` trong transaction, tạo `PlayerSession` + JWT có hạn (`7d`). Không trả `passwordHash`.
- `POST /api/auth/login` — Kiểm tra credentials (rate-limited), từ chối lỗi mơ hồ `Invalid email or password`, tạo `PlayerSession` + JWT.
- `POST /api/auth/logout` — Thu hồi `PlayerSession` hiện tại (`revokedAt = now()`).
- `GET /api/auth/me` — Xác thực Bearer JWT + kiểm tra session chưa bị revoke/hết hạn, trả thông tin `User` (không có `passwordHash`).

### B. Character Management (Tối đa 4 nhân vật/tài khoản, kiểm tra quyền sở hữu tuyệt đối)
- `POST /api/characters` — Tạo nhân vật mới (kiểm tra trùng tên case-insensitive, giới hạn 4 nhân vật, khởi tạo đồng bộ `CharacterStats`, `CharacterProgression`, `Inventory` 30 slot + starter items, 4 `CharacterQuest` Floor 1 trong 1 transaction).
- `GET /api/characters` — Danh sách nhân vật active (`deletedAt = null`) của chính `req.user.id`.
- `GET /api/characters/:id` — Tải full snapshot nhân vật (`PlayerLoadService`) kèm `FinalStats` đã tính lại (từ chối `403/404` nếu không thuộc `req.user.id`).
- `PATCH /api/characters/:id` — Cập nhật an toàn vị trí/zone (`mapId`, `zoneId`, `posX/Y/Z`, `rotationY`) và tên nhân vật nếu hợp lệ (từ chối mọi trường nhạy cảm như `gold`, `level`, `exp`, `str`, `vit`, `agi`, `dex`).
- `DELETE /api/characters/:id` — Xóa an toàn bằng soft-delete (`deletedAt = now()`) kèm đổi suffix giải phóng tên nếu cần, chỉ chủ sở hữu được phép.

### C. Authoritative Player Persistence Endpoints (`/api/characters/:id/...`)
- `POST /api/characters/:id/save-position` — Lưu vị trí, hướng, map/zone và HP/MP đã clamp theo server Max HP/MP (`PlayerSaveService`).
- `POST /api/characters/:id/attributes/allocate` — Cộng 1 điểm `str|vit|agi|dex` khi `attributePoints > 0` và chưa chạm cap `200`.
- `POST /api/characters/:id/inventory/add` & `/remove` & `/use` — Thao tác kho đồ có kiểm tra `ItemDatabase`, maxStack, capacity 30, quantity > 0, rollback khi túi đầy.
- `POST /api/characters/:id/equipment/equip` & `/unequip` — Kiểm tra item tồn tại trong inventory, đúng slot, đủ `requiredLevel`, hoán đổi atomic trong transaction.
- `POST /api/characters/:id/quests/:questId/accept`, `/progress`, `/claim` — Lưu tiến độ & nhận thưởng Quest atomic (chống nhận 2 lần).
- `POST /api/characters/:id/dungeon/start`, `/complete`, `/claim` — Backend cấp `instanceId`, xác thực trình tự hoàn thành và chống nhận thưởng Dungeon 2 lần.

---

## 4. Tích hợp Frontend (`apps/web`)

1. **Mở rộng trực tiếp `useGameStore.ts`** (không tạo store thứ hai) thêm slice: `authStatus`, `user`, `token`, `characters`, `selectedCharacterId`, `loadedCharacterData`, `screenStage` (`"AUTH" | "CHARACTER_SELECT" | "LOADING_WORLD" | "IN_GAME"`), `authError`.
2. **Các màn hình mới phong cách Anime Fantasy Dark UI:**
   - `LoginScreen` & `RegisterScreen`
   - `CharacterSelectScreen` & `CharacterCreateModal`
   - `WorldLoadingScreen`
   - `AuthErrorToast`
3. **Cổng bảo vệ Game World:** `App.tsx` **không mount `<GameCanvas />` / `<GameHUD />`** cho tới khi `screenStage === "IN_GAME"` và `loadedCharacterData` đã được tải đầy đủ từ backend!
4. **Hydration vào `GameEngine`:** Khi `GameEngine` khởi tạo với `initialCharacterData`, các manager (`ProgressionManager`, `PlayerHealth`, `InventoryManager`, `EquipmentManager`, `QuestManager`, `DungeonManager`, `CharacterController`) được nạp trực tiếp từ snapshot backend, đồng bộ ngược vị trí/trạng thái về API mà không phá vỡ bất kỳ chức năng Task 001–013 nào.
