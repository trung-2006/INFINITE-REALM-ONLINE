# TECHNICAL ARCHITECTURE — INFINITE REALM ONLINE

- **Phiên bản:** 0.3 (Cập nhật Task 015 — Server-Authoritative Multiplayer Foundation)
- **Trạng thái:** PostgreSQL 17.12 + Prisma 6 đang vận hành thực tế (`localhost:5432`); Express API (`:3001`) đã siết quyền `READ`/`PLAYER_ACTION`/`SERVER_EVENT`; Colyseus Realtime Server (`:2567`) chạy mô phỏng gameplay authoritative `20 Hz` (Movement, Combat, 4 Skills, 7-state Enemy AI, Loot, Dungeon 3 waves + 3-Phase Boss) ghi bất đồng bộ qua `PersistenceQueue` (retry + idempotent) vào PostgreSQL 17 và đồng bộ prediction/reconciliation + remote players với `apps/web`.

---

## 1. Tổng quan kiến trúc

INFINITE REALM ONLINE sử dụng kiến trúc **monorepo** tách biệt thành các ứng dụng độc lập nhưng dùng chung gói `packages/shared`:

```text
┌──────────────────────────────┐
│        Browser Client        │
│  apps/web (React + Vite)     │
│  Babylon.js 3D + Zustand     │
└───────┬──────────────┬───────┘
        │ HTTP/JSON    │ WebSocket (Colyseus)
        ▼              ▼
┌───────────────┐  ┌────────────────────┐
│  apps/api     │  │  apps/realtime     │
│ Express + TS  │  │  Colyseus + WS     │
│ Port 3001     │  │  Port 2567         │
└───┬───────┬───┘  └──────┬──────┬──────┘
    │       │             │      │
    ▼       ▼             ▼      ▼
┌────────┐ ┌────────┐  ┌──────────────┐
│Postgres│ │ Redis  │  │ Postgres /   │
│ 5432   │ │ 6379   │  │ Redis        │
└────────┘ └────────┘  └──────────────┘
```

- **`apps/web`** — giao diện người chơi, render 3D và quản lý state phía client.
- **`apps/api`** — REST API cho xác thực, quản lý tài khoản/nhân vật, dữ liệu game và các nghiệp vụ không realtime.
- **`apps/realtime`** — máy chủ multiplayer thời gian thực, quản lý phòng (rooms), đồng bộ trạng thái người chơi/thế giới.
- **`packages/shared`** — kiểu dữ liệu, DTO, hằng số giao thức dùng chung giữa web, api và realtime.
- **`infrastructure/`** — cấu hình Docker và database (dự kiến triển khai ở task sau).
- **`scripts/`** — script hỗ trợ phát triển, build, kiểm thử và vận hành.

---

## 2. Frontend (`apps/web`)

| Hạng mục | Chi tiết |
| --- | --- |
| Công nghệ | React + TypeScript + Vite |
| 3D Engine | Babylon.js |
| State Management | Zustand |
| Cổng mặc định | `5173` |
| Trạng thái | Chưa khởi tạo mã nguồn (mới có thư mục workspace) |

**Trách nhiệm dự kiến:**
- Khởi tạo và quản lý scene 3D bằng Babylon.js (camera, ánh sáng, nhân vật, môi trường, hiệu ứng).
- Quản lý state UI, kết nối mạng, trạng thái người chơi bằng Zustand.
- Gọi REST API (`VITE_API_URL`) cho đăng nhập, tải dữ liệu nhân vật, vật phẩm.
- Kết nối WebSocket/Colyseus (`VITE_REALTIME_URL`) để nhận cập nhật thế giới realtime.
- Sử dụng types/DTO từ `packages/shared`.

---

## 3. Backend (`apps/api`)

| Hạng mục | Chi tiết |
| --- | --- |
| Công nghệ | Node.js + TypeScript + Express |
| ORM / Database | Prisma + PostgreSQL |
| Cache | Redis |
| Cổng mặc định | `3001` |
| Trạng thái | Chưa khởi tạo mã nguồn (mới có thư mục workspace) |

**Trách nhiệm dự kiến:**
- Cung cấp REST API (JSON) cho xác thực (JWT), tài khoản, nhân vật, inventory, tiến trình.
- Truy cập PostgreSQL thông qua Prisma (schema, migration, seed).
- Sử dụng Redis cho cache, session/token blacklist hoặc rate limiting.
- Kiểm tra quyền, validate dữ liệu đầu vào và trả lỗi chuẩn hóa.
- Chia sẻ types/DTO với client và realtime qua `packages/shared`.

---

## 4. Multiplayer (`apps/realtime`)

| Hạng mục | Chi tiết |
| --- | --- |
| Công nghệ | Colyseus `0.18.12` + `@colyseus/schema` `5` + WebSocket + Prisma 6 |
| Cổng mặc định | `2567` (`/health`, `/metrics`) |
| Tick mô phỏng | Cố định **20 Hz** (`SimulationClock`, `50 ms/tick`) |
| Trạng thái | **Hoạt động (Task 015–017 — Multi-Zone / Multi-Instance + Safe Room Transfer)** |

**Trách nhiệm đã triển khai (Task 015):**
- `rooms/WorldRoom.ts`: lớp mạng mỏng quản lý kết nối, xác thực JWT + `PlayerSession` + Character ownership (`AuthVerifier`), giữ 15s grace window cho reconnect, rate limiting & input validation.
- `simulation/`: `GameSimulation`, `SimulationClock`, `ServerPhysicsWorld`, `MovementSimulation`, `CombatSimulation`, `SkillSimulation`, `EnemySimulation` (7 states), `DungeonSimulation` (3 waves + 2 gates + 3-Phase `ANCIENT RUIN GUARDIAN`).
- `validation/`: `InputValidator` (Zod `.strict()` chặn mọi trường giả), `MovementValidator` (sequence đơn điệu), `CombatValidator` (range/facing/LOS/MP/cooldown), `MessageRateLimiter`.
- `world/`: `RealtimeNodeCoordinator` (seam mở rộng đa node, chia sẻ `PartyManager` & chống duplicate player toàn cục), `MapInstanceManager` (capacity + overflow sharding `_01 → _02`), `MapTransitionManager` (Safe Room Transfer 8 bước, `transferId` idempotent, timeout, rollback, Party Travel Request).
- `party/` & `schema/PartyState.ts`: `PartyManager` server-authoritative (tối đa 5 thành viên, lời mời TTL `30s`, anti-spam, reconnect theo `characterId`, chuyển Leader tự động, Party Chat sanitize XSS gửi đích danh xuyên Room, tích hợp Party Dungeon chặn người ngoài & late join).
- `events/` & `persistence/`: `GameplayEventBus`, `AuthoritativeGameplaySink` (`TrustedServerContext` + `prisma.$transaction` + `FOR UPDATE`), `PersistenceQueue` (bất đồng bộ, retry exponential backoff, idempotent `eventId`).

---

## 5. Database & Cache

### PostgreSQL + Prisma
- **Cổng:** `5432` (`postgresql-x64-17`, PostgreSQL `17.12` Native Windows Service — **Đang hoạt động**).
- **ORM & Package:** Prisma `6.19.3` đặt tại workspace riêng `packages/database` (`@infinite-realm/database`), quản lý 13 thực thể (`User`, `Account`, `PlayerSession`, `Character`, `CharacterStats`, `CharacterProgression`, `Inventory`, `InventoryItem`, `Equipment`, `CharacterQuest`, `CharacterQuestObjective`, `DungeonProgress`, `DungeonCompletion`) và migration `20261229114232_init_player_persistence`.
- **Nguyên tắc dữ liệu:** Không lưu mesh/material/UI Babylon.js; chỉ lưu Base Stats (Final Stats luôn tính lại từ Base Stats + Equipment Bonus khi tải nhân vật); mọi cập nhật nhiều bảng dùng `prisma.$transaction(...)`.

### Redis
- **Cổng:** `6379`
- **Trạng thái môi trường:** Chưa cài đặt.
- **Mục đích dự kiến:** cache dữ liệu nóng, session/token, rate limiting, pub/sub giữa các instance realtime.

---

## 6. Giao tiếp giữa các thành phần

| Luồng | Giao thức | Mô tả |
| --- | --- | --- |
| Web ↔ API | HTTP/JSON (REST) | Đăng ký/đăng nhập, lấy danh sách nhân vật, thao tác dữ liệu không realtime |
| Web ↔ Realtime | WebSocket (Colyseus) | Vào phòng, đồng bộ vị trí/hành động/trạng thái thế giới theo thời gian thực |
| API ↔ PostgreSQL | Prisma Client | Đọc/ghi dữ liệu bền vững |
| API ↔ Redis | TCP (Redis client) | Cache, session, rate limit |
| Realtime ↔ PostgreSQL | Prisma / truy vấn nội bộ | Tải/lưu trạng thái nhân vật và thế giới khi cần |
| Realtime ↔ Redis | TCP (Redis client) | Presence, pub/sub, đồng bộ giữa các node (dự kiến) |
| Web / API / Realtime ↔ Shared | Import TypeScript package | Dùng chung types, DTO, hằng số giao thức |

### Luồng xác thực dự kiến
1. Người chơi đăng nhập qua `apps/api` → nhận JWT.
2. Client lưu token và gửi kèm khi gọi REST API.
3. Khi kết nối `apps/realtime`, client gửi token để xác thực và vào phòng Colyseus tương ứng.
4. API và Realtime cùng dùng chung cấu hình `JWT_SECRET` từ biến môi trường.

---

## 7. Cấu hình & Môi trường

- Biến môi trường mẫu nằm tại `.env.example`; file `.env` thật **không được commit** (đã nằm trong `.gitignore`).
- Các cổng quy ước: `3001` (API), `5173` (Web), `2567` (Realtime), `5432` (PostgreSQL), `6379` (Redis).
- Quản lý package bằng **npm workspaces** khai báo trong `package.json` gốc (`apps/*`, `packages/*`).

---

## 8. Trạng thái triển khai hiện tại (Đến Task 017)

| Workspace | Package | Công nghệ đã cài | Điểm vào / Endpoint |
| --- | --- | --- | --- |
| `packages/shared` | `@infinite-realm/shared` | TypeScript | `src/index.ts` → `dist/` (World Hierarchy Registry, constants, Auth/Character/Persistence/Realtime/Party/Transition DTOs) |
| `packages/database` | `@infinite-realm/database` | Prisma `6.19.3`, `@prisma/client`, PostgreSQL `17.12` | `prisma/schema.prisma` (13 models), `migrations/`, `src/index.ts` |
| `apps/api` | `@infinite-realm/api` | Express 5, TypeScript, Zod, bcryptjs, jsonwebtoken, helmet, express-rate-limit | `src/index.ts` · `/api/health`, `/api/info`, `/api/auth/*`, `/api/characters/*` (`READ` / `PLAYER_ACTION`; khóa `SERVER_EVENT`) |
| `apps/realtime` | `@infinite-realm/realtime` | Colyseus 0.18, `@colyseus/schema`, `@colyseus/ws-transport`, Express 5, Zod | `src/index.ts` · Room `world` (`filterBy(["instanceKey"])`, 20 Hz Simulation + `MapInstanceManager` + `MapTransitionManager` + `PartyManager` + `PersistenceQueue`) · `GET /health`, `GET /metrics` |
| `apps/web` | `@infinite-realm/web` | React 19, Vite 8, Babylon.js 9, Zustand 5, `@colyseus/sdk` | `AuthScreen` → `CharacterSelectScreen` → `LoadingScreen` → `GameCanvas` + `GameHUD` (`WorldStateAdapter`, `WorldStateRenderer`, Safe Room Transfer, `PartyHUD`, `PartyChatBox`) |

- Root `tsconfig.json` cung cấp cấu hình TypeScript nền tảng; từng workspace có `tsconfig.json` riêng.
- `npm run build` build theo thứ tự `shared` → `database` → `api` → `realtime` → `web`.
### 6.8. Persistent Guild & Community Architecture (Task 018)

- **Source of Truth (PostgreSQL 17):** 4 bảng `guilds`, `guild_members` (`characterId @unique`), `guild_invitations` (TTL 5 phút), `guild_activity_logs` trong `packages/database/prisma/schema.prisma`. Mọi mutation chạy trong `prisma.$transaction` với thứ tự khóa dòng `FOR UPDATE` (`characters` trước `guilds`) chống deadlock và race condition.
- **Backend REST API (`apps/api`):** `GuildService` + `guilds.routes.ts` (`/api/guilds/*`) xác thực JWT + sở hữu nhân vật, kiểm tra phân quyền 4 cấp (`GUILD_LEADER > VICE_LEADER > OFFICER > MEMBER`) hoàn toàn ở server, khóa cứng `POST /api/guilds/exp` (`403 SERVER_AUTHORITY_REQUIRED`), và chỉ cho phép cấp Guild EXP qua `TrustedServerContext`.
- **Realtime Cross-Room Coordinator (`apps/realtime`):** `GuildRealtimeCoordinator` tách biệt hoàn toàn với `PartyManager`, thực hiện **0 truy vấn DB trên simulation tick**; nạp cache membership theo sự kiện `onJoin` / `guild_sync_request`, phát `GUILD_PRESENCE_SYNC` (Online/Zone/Instance) khi có thay đổi và định tuyến `GUILD_CHAT_MESSAGE` (đã sanitize XSS) xuyên mọi Colyseus Zone Room chỉ tới thành viên cùng `guildId`.
- **Client UI (`apps/web`):** `GuildPanel` (`KeyG`, 9 màn hình: Overview, Members, Invitations, Ranks, Announcement, Guild Chat, Activity Log, Create Guild, Public Search) kết hợp `guildApi.ts` và `RealtimeClient`.
### 6.9. 3D GLTF/GLB Asset Pipeline Foundation (Task 019-A)

- **Loader & Static Directory:** Sử dụng `@babylonjs/loaders@9.40.0` (`@babylonjs/loaders/glTF`) kết hợp cấu trúc 12 thư mục chuẩn dưới `apps/web/public/assets/` và `manifest.json`.
- **Core Pipeline (`apps/web/src/game/assets/`):** `AssetRegistry` → `AssetLoader` (async `LoadAssetContainerAsync`, in-flight deduplication, exponential backoff retry, progress, fallback proxy) → `ModelCache` (`AssetContainer` ref-counting, GPU-shared `instantiateModelsToScene`) → `MaterialManager` (shared PBR materials & textures) → `AnimationAssetManager` → `AssetDisposalManager`.
- **Centralized Skeleton & Adapters:** `SkeletonMapping.ts` chuẩn hóa xương Mixamo/Khronos/Rigify/VRM và gắn tự động 8 `EquipmentAttachmentPoints`; `GltfCharacterModel` (`ICharacterModel`), `GltfNpcModel` (`INPCModel`), `GltfEnemyModel` (`IEnemyModel`), và `EnvironmentAssetPipeline` (InstancedMesh, ThinInstances, LOD, Frustum Culling, Zone-based streaming) sẵn sàng thay thế procedural prototype ở Task 019-B+ mà không thay đổi gameplay hay server authority.
- **Visual Quality Gate:** Route `#asset-showcase` (`AssetShowcaseScene`) kiểm chứng trực quan 5 model GLB thật, PBR lighting, skeleton/animation/socket attachment và benchmark 20× Zone Load/Unload (`0` leak).
### 6.10. Main Player Anime 3D Character & Authoritative Visual Sync (Task 019-B)

- **Main Player Asset:** `apps/web/public/assets/characters/anime_swordsman_player.glb` (`CC0-1.0`, `6.32 MB`, `24,858` tris, 1K PBR textures, 11 real skeletal `AnimationGroup`s: `IDLE`, `WALK`, `RUN`, `JUMP`, `FALL`, `LAND`, `ATTACK`, `ATTACK_2`, `SKILL`, `HURT`, `DEAD`).
- **Pre-Flight Hardening:** `ModelCache.buildFallbackHandle` tracking/disposal, per-mesh `renderOverlay` damage reaction isolation (0 sửa shared material), atomic race-safe `attachEquipmentAsset`, và dọn dẹp `MorphTargetManager` trong `AssetDisposalManager`.
- **Skeleton, Crossfade & Equipment:** Profile `HUMANOID_ANIME_PLAYER` (18 xương, 8/8 bone-attached sockets), smoothstep weight crossfade theo vận tốc thật trong `AnimationAssetManager` / `CharacterAnimator`, gắn 6 slot Equipment (`WEAPON` GLB + 5 PBR gear sockets), giữ `ProceduralAnimeCharacterModel` làm fallback tức thì.
- **Multiplayer Visual Sync:** `PlayerState.equippedSlots` đọc trực tiếp từ bảng `equipments` PostgreSQL qua `WorldRoom` (`onJoin` & `EQUIPMENT_SYNC_REQUEST`, không tin payload client); `RemotePlayerManager` tái sử dụng chung 1 `AssetContainer` trong `ModelCache` cho toàn bộ người chơi.
- **Player Showcase:** Route `#player-showcase` (`PlayerCharacterShowcaseScene`) kiểm chứng Front/Back/Side/CloseUp/360°, Daylight & Dungeon PBR, 11 animation clips, 6 slot trang bị, 3 Pre-Flight fixes và 20× Load/Unload (`0` leak).
- Chưa triển khai Redis, Docker, Task 019-C (NPC/Enemy/Boss/Map GLB), Guild War, Trading hoặc Global Chat (ngoài phạm vi Task 019-B).
