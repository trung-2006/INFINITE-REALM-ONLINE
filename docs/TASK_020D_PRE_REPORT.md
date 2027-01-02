# TASK 020-D-PRE — CORE GAMEPLAY RECOVERY & RESOURCE HARDENING REPORT

- **Project:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`, branch `main`)
- **Accepted Baseline (020-C-HF3):** `f96720d52606d2b8b1f6bbf4bca6a390e3e850b2`
- **Previous Branch HEAD (020-D):** `6a247319ca31071712ffd327843dc9930bcb3ec5`
- **Status:** Chờ Game Director nghiệm thu (không tự đánh dấu Accepted)

---

## 1. Root Cause Analysis

1. **Infinite Attribute Allocation Bug (`GameEngine.ts` + `WorldRoom`):**
   - `GameEngine.allocateAttribute()` optimistically mutated local `progressionManager` (`STR +1, attributePoints -1`) and fired REST `POST /api/characters/:id/attributes/allocate`, while `SimPlayer` in Colyseus `WorldRoom` RAM was never updated.
   - On the next 50 ms Colyseus `WorldState` tick, `GameEngine` detected `curProg.attributePoints !== local.attributePoints` and reset local `attributePoints` back to the old server value (`5`) while keeping incremented local `STR`, enabling infinite clicking.
2. **Broken Potions in ONLINE Mode (`GameEngine.ts` + `PlayerSaveService.ts`):**
   - `GameEngine.useInventorySlot()` mutated local HP/MP/inventory optimistically and called REST `/inventory/use` without notifying Colyseus `WorldRoom`.
   - Because `PLAYER_CHECKPOINT` flushes every 8s, PostgreSQL frequently held stale `currentHp = maxHp` (causing false `409 HP_ALREADY_FULL`). Even when REST succeeded, `SimPlayer.hp/mp` in Realtime RAM was never updated, so 50 ms later Colyseus `WorldState` overwrote client HP/MP back to the damaged value and 8s later `PLAYER_CHECKPOINT` overwrote PostgreSQL back to damaged HP/MP.
3. **Missing Death/Respawn Countdown, UI, Dungeon Failure & Death Persistence:**
   - `GameHUD.tsx` still rendered the Task 007 stub banner (`Hệ thống hồi sinh nhân vật chưa mở ở Task 007`).
   - `CombatSimulation` set `isDead = true` without `diedAt`/`respawnAt`, without immediate PostgreSQL persistence (allowing disconnect-reconnect alive), without automatic 5s server respawn, and without Solo/Party Dungeon `FAILED` transitions.
   - `WorldRoom` `PLAYER_RESPAWN` allowed instant client-triggered respawn at hardcoded `(0, 0, -7)` instead of `getDefaultSpawnForZone("SANCTUARY_PLAZA")`.
4. **Missing Out-of-Combat HP Regeneration:**
   - `SkillSimulation.tickPlayerResources()` only regenerated MP (`5 MP/s`); `SimPlayer` had no `lastCombatAt` or `hpRegenCarry` and no OOC HP regeneration.

---

## 2. Implemented Changes

- **Shared (`packages/shared`):**
  - `packages/shared/src/constants.ts`: added `PLAYER_RECOVERY_CONFIG` (`RESPAWN_COUNTDOWN_SECONDS: 5`, `HP_REGEN_OOC_DELAY_SECONDS: 8`, `HP_REGEN_PERCENT_PER_SECOND: 0.02`, `RESPAWN_ZONE_KEY: "SANCTUARY_PLAZA"`), `CLIENT_MESSAGE_TYPES.USE_CONSUMABLE` / `ALLOCATE_ATTRIBUTE`, and private `SERVER_EVENT_TYPES` (`PLAYER_LIFE_STATE_SYNC`, `PLAYER_RESOURCE_SYNC`, `CHARACTER_PROGRESSION_SYNC`).
  - `packages/shared/src/types.ts`: added `diedAt?: string | null` on `PersistedBaseStatsDTO`, plus `ClientUseConsumablePayload`, `ClientAllocateAttributePayload`, `ServerPlayerLifeStateSyncDTO`, `ServerPlayerResourceSyncDTO`, `ServerCharacterProgressionSyncDTO`.
- **Database (`packages/database`):**
  - `packages/database/prisma/schema.prisma` & `migrations/20270101180000_add_player_death_timestamp/migration.sql`: added nullable `died_at` (`TIMESTAMP(3)`) on `character_stats`. Applied cleanly via `prisma migrate deploy` (6 migrations total).
- **API Hardening (`apps/api`):**
  - `apps/api/src/routes/characters.routes.ts`: added `.strict()` to `allocateAttrSchema`, `removeItemSchema`, `useItemSchema` so forged extra fields (`amount`, `attributePoints`, `itemId`, `healAmount`) return `400`.
  - `apps/api/src/services/PlayerLoadService.ts`: maps `diedAt` onto `PersistedBaseStatsDTO`.
  - `apps/api/src/services/PlayerSaveService.ts`: blocks potion use when `currentHp <= 0 || diedAt !== null` (`409 PLAYER_DEAD`).
- **Realtime Server Authority (`apps/realtime`):**
  - `SimEntities.ts`, `GameplayEvent.ts`, `AuthVerifier.ts`, `InputValidator.ts`, `RateLimiter.ts`: added death/respawn timestamps, OOC combat timer & `hpRegenCarry`, strict Zod validators & rate limits (`use_consumable: 8/3s`, `allocate_attribute: 15/5s`, `player_respawn: 3/5s`).
  - `CombatSimulation.ts`: updates `lastCombatAt` on BOTH damage dealt and damage taken; sets `diedAt`/`respawnAt = now + 5000`; invokes Dungeon failure callback on fatal hit.
  - `SkillSimulation.ts`: `dt`-independent OOC HP regen (`2% Max HP / s` after `8s`), disabled when `DEAD` or at `maxHp`.
  - `DungeonSimulation.ts`: `failParticipantOnDeath()` marks Solo Dungeon `FAILED` + cleans up instance, or marks Party Dungeon dead participant `FAILED` while allowing living teammates to continue (marking whole session `FAILED` if 0 active participants remain).
  - `GameSimulation.ts`: `applyMoveInput` rejects `DEAD` movement; `addAuthenticatedPlayer` hydrates `diedAt` (preserving remaining countdown or auto-respawning to `getDefaultSpawnForZone("SANCTUARY_PLAZA")` if ≥5s elapsed); `step()` executes automatic 5s respawn, throttled private `PLAYER_RESOURCE_CHANGED`, and milestone checkpointing; `handlePlayerRespawn()` rejects early/duplicate respawn.
  - `AuthoritativeGameplaySink.ts` & `WorldRoom.ts`: added atomic PostgreSQL `FOR UPDATE` transactions `persistPlayerDeath()`, `persistPlayerRespawn()`, `useConsumableInTx()`, `allocateAttributeInTx()`, `loadCharacterLiveStatsAndInventory()`; wired private point-to-point `PLAYER_LIFE_STATE_SYNC`, `PLAYER_RESOURCE_SYNC`, and `CHARACTER_PROGRESSION_SYNC` (zero room broadcast of private stats).
- **Web Client & HUD (`apps/web`):**
  - `RealtimeClient.ts`, `useGameStore.ts`, `GameEngine.ts`, `GameCanvas.tsx`: in `ONLINE` mode, `allocateAttribute()` and `useInventorySlot()` route strictly through `WorldRoom` without optimistic local mutation; `PLAYER_LIFE_STATE_SYNC` locks/unlocks `CharacterController` and teleports/snaps camera on respawn; `CHARACTER_PROGRESSION_SYNC` and `PLAYER_RESOURCE_SYNC` hydrate exact server values.
  - `GameHUD.tsx`, `CharacterStatusPanel.tsx`, `index.css`: replaced Task 007 stub with real Dark Fantasy **Death & Respawn Overlay** (live 5s countdown, killer name, Dungeon failure notice, Sanctuary Plaza destination), added OOC HP Regen indicator (`✦ +X.X/s`) on Player HP bar, and added `attributeAllocating` anti-spam lock on `+` buttons.

---

## 3. Verification Results

### 3.1. Build & Typecheck (5/5 Workspaces)
- `npm run typecheck` (all 5 workspaces): **PASS (0 errors)**
- `npm run build` (all 5 workspaces): **PASS**

### 3.2. Task 020-D-PRE Unit, PostgreSQL & Live Colyseus Suite (`scripts/verify-task020d-pre-unit.mjs`)
- **12 / 12 PASS (0 FAILED)**:
  - `#1` Overworld fatal hit → `DEAD`, 5s countdown, move/attack/skill blocked, 0 EXP/Gold penalty.
  - `#2` Forged/early `PLAYER_RESPAWN` rejected; auto-respawn at 5s moves to Sanctuary Plaza `(0, 0, -7)`, HP=MaxHP, MP=MaxMP, duplicate respawn rejected.
  - `#3` Disconnect/reconnect death persistence: mid-countdown stays `DEAD` (`3.0s` left), post-countdown respawns `ALIVE` at `(0, 0, -7)`.
  - `#4` Solo Dungeon death marks PostgreSQL `DungeonCompletion` `FAILED` (`rewardClaimed=false`, `0` orphan `ACTIVE`), sets/clears `died_at`, respawns at `(0, 0, -7)`.
  - `#5` Party Dungeon death: Player A dies → `FAILED` while B continues `ACTIVE`; when B also dies → `PartyDungeonSession` becomes `FAILED` (`ALL_PARTICIPANTS_DEFEATED`), `0` orphan `ACTIVE`.
  - `#6` 8s OOC HP regen delay enforced; both taking damage and dealing damage reset timer.
  - `#7` `dt`-independent `2%/s` regen (`20Hz === 4Hz`, `+20 HP/10s` at MaxHP=100; `+4 HP/s` at MaxHP=200), clamps to `maxHp`, `0` regen when `DEAD`.
  - `#8` Health (`+50 HP`) & Mana (`+40 MP`) potions: `40→90→100`, `30→70→100`, `HP_ALREADY_FULL`/`MP_ALREADY_FULL`/`PLAYER_DEAD` rejected with `0` quantity lost.
  - `#9` Forged WS/HTTP potion payloads rejected; 5 concurrent uses on `qty=2` → strictly `2/5` succeed, `0` negative.
  - `#10` `Lv1→Lv2` grants `+5` pts, `Lv1→Lv3` grants `+10` pts, `healOnLevelUp=false` preserved.
  - `#11` 10 concurrent + 100 rapid spam attribute allocations on 5 pts → strictly `5/10` and `5/100` succeed, PG `attribute_points=0`, `STR=15`, `VIT=15`, forged `400`, cross-account `403`.
  - `#12` Live Colyseus 2-Client: 7 rapid `ALLOCATE_ATTRIBUTE` on 5 pts → `5` succeed, `attributePoints` stays `0` after 10+ ticks; Health/Mana potions sync live RAM + PG; `0` private sync leaked to Client B.

### 3.3. Chrome GPU 2-Client Browser E2E (`scripts/verify-task020d-pre-browser.mjs`)
- **GPU:** `ANGLE (Intel, Intel(R) UHD Graphics (0x0000468B) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- **Console / Page Errors:** `0 / 0`
- **5 / 5 PASS**:
  - `E2E01` Attribute Allocation (`5 → 0`, `STR 10 → 15`, `DMG 25 → 30`, `+` disabled, PG `pts=0 STR=15`).
  - `E2E02` Health & Mana Potions in `ONLINE` mode (`HP 61→100`, `MP 76→100`, qty `3→2`, PG synced, 0 revert).
  - `E2E03` OOC HP Regeneration (`HP 64→73/100`, `isRegen=true`, `rate=2/s`, HUD badge `✦ +2.0/s`).
  - `E2E04` Real Forest Wolf fatal hit → Death UI + countdown (`Hồi sinh tại Sanctuary Plaza sau 2.4s`), WASD locked (`0.00m`), auto-respawn `(0.0, -7.0)` `HP=100/100`, post-respawn WASD `4.37m`.
  - `E2E05` Full reload persistence (`pts=0`, `STR=15`, `pots=2/2`) + 2-Client isolation (`Client B` untouched at `STR=10`).
- **Evidence:** `docs/evidence/task020d-pre/` (`01_attributes_before.png` – `07_two_client_isolation.png`, `unit_results.json`, `browser_results.json`).

### 3.4. Regression & Graphify
- `verify-task012-013-regression.mjs`: **6/6 PASS**
- `verify-task014a-security.mjs`: **14/14 PASS**
- `verify-task015a-worldstate.mjs`: **PASS**
- `verify-task017-world.mjs`: **23/23 PASS**
- `verify-task018-guild.mjs`: **35/35 PASS**
- `verify-task019i-hf-unit.mjs`: **15/15 PASS**
- `verify-task020b-unit-db-realtime.mjs`: **19/19 PASS**
- `verify-task020c-unit-db-realtime.mjs`: **21/21 PASS**
- `verify-task020c-hf.mjs`: **13/13 PASS**
- `verify-task020c-hf2.mjs`: **5/5 PASS**
- `verify-task020c-hf3.mjs`: **5/5 PASS**
- `verify-task020d-tutorial.mjs`: **20/20 PASS**
- `verify-task020d-browser.mjs`: **8/8 PASS** (Intel UHD Graphics, 0 console/page errors)
- Note on `verify-task016-party.mjs`: Legacy `#19/#20` (Party Dungeon start without Q1+Q6 unlock) fail by design since Task 020-C enforced PostgreSQL Q1+Q6 Dungeon Unlock authority; all core Party tests passed (`#1–#18`, `#21–#23`, `#25`).
- **Graphify (`--update --code-only --no-viz`):** `5,831` nodes, `15,428` edges, `226` communities.

---

## 4. Known Limitations

- Party Dungeon death currently marks the dead participant `FAILED` and returns them to Sanctuary Plaza after 5s while living teammates continue; if all living teammates later die or exit, the `PartyDungeonSession` transitions to `FAILED` (`ALL_PARTICIPANTS_DEFEATED`). Spectator mode inside the Boss Chamber is not part of Task 020-D-PRE.
- OOC HP regeneration persists to PostgreSQL on throttled 4s milestones and upon reaching `maxHp` (as well as disconnect/zone transfer) rather than issuing SQL writes every 20 Hz tick.


---

## 5. Task 020-D-PRE-HF1 — Resource Transaction Consistency & Request Idempotency

### 5.1. Root Causes Fixed in HF1
1. **Potion vs Combat/Skill/Regen Race (`WorldRoom.ts`):** `useConsumableInTx()` awaited PostgreSQL while `SimPlayer` continued ticking at 20 Hz, then unconditionally overwrote `live.hp = res.hp` and `live.mp = res.mp` — erasing incoming damage, refunding skill MP, or reviving a player who died mid-transaction. Fixed with monotonic `SimPlayer.resourceRevision` + delta-based merge (`live.hp + res.healedHp`, `live.mp + res.restoredMp`) and post-race PostgreSQL checkpoint sync when concurrent mutations occurred.
2. **REST vs Realtime Split-Brain (`PlayerSaveService.ts`, `WorldRoom.ts`):** REST endpoints (`/attributes/allocate`, `/inventory/use`, `/inventory/remove`, `/equipment/equip`, `/equipment/unequip`) could mutate PostgreSQL while the character was active in Colyseus `WorldRoom`. Added PostgreSQL online lease (`characters.online_room_id`, `characters.online_lease_expires_at`, 30s TTL renewed every 10s, released on clean leave) — REST mutations now reject with `409 CHARACTER_ONLINE_REALTIME_REQUIRED` while online and remain functional when offline.
3. **Potion Replay Vulnerability (`AuthoritativeGameplaySink.ts`, `InputValidator.ts`, `RealtimeClient.ts`):** Added client-generated `requestId` (`8–64` chars, strictly validated) backed by PostgreSQL table `consumable_use_requests` (`UNIQUE(character_id, request_id)`, 24h TTL pruned on commit). Replaying the same `requestId` (even 10x or after Realtime `SIGKILL` restart) returns the committed result without consuming another potion or healing again; failed TXs (`HP_ALREADY_FULL`, `PLAYER_DEAD`) never burn the `requestId`.

### 5.2. HF1 Verification Results (`scripts/verify-task020d-pre-hf1.mjs`)
- **7 / 7 PASS (`docs/evidence/task020d-pre/hf1_results.json`, `hf1_perf_60s.json`):**
  - `7.A-1` Health Potion (+50 HP) vs Forest Wolf damage during 450ms PG TX → `dmgTaken=10`, `finalHP=80 === PG=80` (damage preserved).
  - `7.A-2` Mana Potion (+40 MP) vs Skill 1 (-15 MP) during 450ms PG TX → `potSync.mp=63`, `PG.mp=63` (15 MP cost NOT refunded).
  - `7.A-3` Health Potion (+50 HP) vs active OOC HP Regen during 450ms PG TX → `pre=32 -> post=84`.
  - `7.B` ONLINE REST allocate/potion → `409 CHARACTER_ONLINE_REALTIME_REQUIRED`; OFFLINE REST allocate → `200`, reconnect syncs `attributePoints=3`.
  - `7.C` Same `requestId` 2x, 10x, and after `SIGKILL` server restart → strictly 1 potion consumed (`qty=2`); 2nd distinct `requestId` consumes 2nd potion (`qty=1`); failed `HP_ALREADY_FULL` does NOT burn `requestId`.
  - `7.E` Real Forest Wolf fatal hit → immediate disconnect → PG `currentHp=0`, `died_at` persisted → reconnect mid-countdown stays `DEAD` (`4.5s` left) → auto-respawn `(0, 0, -7)` `HP=100`, `died_at=null`.
  - `8.PERF` 30s Warm-Up + 60s continuous Chrome GPU sampling (`ANGLE Intel UHD Graphics D3D11`, `0` console/page errors):
    - **1-Client (59s):** `avg = 37.2 FPS`, `min = 28 FPS`, `p10 = 31 FPS`, `p50 = 36 FPS`, `heap = 294.9 MB`
    - **2-Client (58s):** `avg = 22.9 FPS`, `min = 11 FPS`, `p10 = 19 FPS`, `p50 = 26 FPS`, `heap = 224.3 MB`
- **Post-HF1 Regression & 020-D-PRE Suites:**
  - `verify-task020d-pre-unit.mjs`: **12/12 PASS**
  - `verify-task020d-pre-browser.mjs`: **5/5 PASS**
  - Full Regression (`012/013`, `014-A`, `015-A`, `019-I-HF`, `020-B`, `020-C`, `020-C-HF`, `020-D Unit/Browser`): **100% PASS**
  - `npm run typecheck` & `npm run build` (`5/5` workspaces): **PASS**


---

## 6. Task 020-D-PRE-HF2 — Close Remaining REST Authority & Persistence Gaps

### 6.1. Root Causes Fixed in HF2
1. **REST PATCH Bypass & MP Self-Restore (`PlayerSaveService.ts`, `GameEngine.ts`):**
   - `updateCharacterSafeFields()` lacked `assertNotOnlineInRealtime()` and did not clamp `currentMp` against persisted `current.stats.currentMp`. Added `assertNotOnlineInRealtime()` (returning `409 CHARACTER_ONLINE_REALTIME_REQUIRED` when online) and clamped `currentMp` (`<= current.stats.currentMp`) for offline `PATCH`.
   - Updated `GameEngine.syncPositionToServer()` to skip REST `PATCH` when `onlineSessionExpected` is `true` (since `WorldRoom` owns checkpoints while online).
2. **Offline REST Potion Idempotency (`characters.routes.ts`, `PlayerSaveService.ts`, `playerApi.ts`):**
   - Made `requestId` (`8–64` chars) strictly required in `useItemSchema` and passed it through `PlayerSaveService.useInventoryItem()`.
   - `useInventoryItem()` checks `consumable_use_requests` (`UNIQUE(character_id, request_id)`) before mutating stats/inventory, persists the idempotency record inside the same PostgreSQL `$transaction`, and never records failed attempts (`HP_ALREADY_FULL`, `MP_ALREADY_FULL`, `PLAYER_DEAD`).
3. **Online Lease Release Order (`PersistenceQueue.ts`, `AuthoritativeGameplaySink.ts`, `WorldRoom.ts`):**
   - In `WorldRoom.onLeave()`, `DISCONNECT_CHECKPOINT` now runs via `persistenceQueue.enqueueAndWait()`, `drainPartition(characterId)` completes first, and `releaseOnlineLease()` is ONLY called after the checkpoint commits AND only if no newer session (`SESSION_REPLACED` or `MAP_TRANSFER`) has bound the character. If the checkpoint fails, the lease is retained safely rather than opening REST to stale state.

### 6.2. HF2 Verification & Regression Results
- **HF2 Suite (`scripts/verify-task020d-pre-hf2.mjs` — `docs/evidence/task020d-pre/hf2_results.json`):** **4 / 4 PASS**:
  - `HF2-1` ONLINE `PATCH` (`currentMp=100`, `currentHp`, `posX/posZ`) → `409 CHARACTER_ONLINE_REALTIME_REQUIRED`; OFFLINE valid `PATCH` → `200`, `currentHp`/`currentMp` clamped (`50/40`).
  - `HF2-2` REST Potion without `requestId` → `400`; same `requestId` 10x + after API/Realtime `SIGKILL` restart → strictly 1 potion consumed (`qty 3->2, HP 10->60`); distinct `requestId` → 2nd potion (`qty 2->1, HP 60->100`); failed `HP_ALREADY_FULL` not burned.
  - `HF2-3` Delayed PG checkpoint (`IRO_TEST_DELAY_CHECKPOINT_MS=1200`) on disconnect: at `+250ms` REST stays `409` (locked); at `+1600ms` PG has committed `posX=1.17` & REST unlocks (`200`).
  - `HF2-4` Session replacement (`SESSION_REPLACED`) and Zone transfer (`SANCTUARY_PLAZA → EMERALD_OUTSKIRTS`) preserve active online lease (`409` & `onlineRoomId === destRoom.roomId`).
- **HF1 Suite (`verify-task020d-pre-hf1.mjs`):** **7/7 PASS** (`8.PERF`: `1C avg=48.3 FPS`, `2C avg=29.7 FPS` on Intel UHD D3D11, `0` errors).
- **Task 020-D-PRE Unit & Browser E2E:** `verify-task020d-pre-unit.mjs` **12/12 PASS**, `verify-task020d-pre-browser.mjs` **5/5 PASS** (`0` console/page errors).
- **Guided HUD E2E (`verify-task020d-browser.mjs`):** **8/8 PASS** (`avg=61.7 FPS`, `0` console/page errors).
- **Task 014-A Security (`verify-task014a-security.mjs`):** **12/14 PASS** — legacy `#06` and `#13` fail with `400` because Task 014-A sent `{ slotIndex: 0 }` without the now-required `requestId` on `/inventory/use`; all authority, concurrency, rollback, and anti-self-heal checks pass.
- **Build & Typecheck (`5/5` workspaces):** **PASS**.

---

## 9. Task 020-D-PRE-HF3 — Online Equipment Authority Fix

- **Baseline:** `9af4afdf375a5e6a62a5af97c32c5cf1f9342abc`
- **Mục tiêu:** Khóa REST `equipItem` / `unequipSlot` khi nhân vật đang ONLINE (`409 CHARACTER_ONLINE_REALTIME_REQUIRED`), định tuyến toàn bộ thao tác trang bị/tháo trang bị ONLINE qua Colyseus `WorldRoom` (`EQUIP_ITEM` / `UNEQUIP_SLOT`) đồng bộ PostgreSQL + `SimPlayer` RAM + private sync, và hoàn thiện Task 014-A `14/14 PASS`.

### Các thay đổi chính

1. **REST Authority Guard (`apps/api/src/services/PlayerSaveService.ts`):**
   - Bổ sung `await this.assertNotOnlineInRealtime(characterId, tx)` trong cả `equipItem()` và `unequipSlot()` sau khi khóa `Character` row (`FOR UPDATE`).
   - Khi nhân vật ONLINE: trả `409 CHARACTER_ONLINE_REALTIME_REQUIRED`, giữ nguyên DB Equipment/Inventory/Stats.
   - Khi nhân vật OFFLINE: REST `equip` / `unequip` hoạt động bình thường với đầy đủ kiểm tra ownership, level, slot và inventory.
2. **Authoritative Colyseus Equipment (`packages/shared`, `apps/realtime`):**
   - `packages/shared/src/constants.ts`, `types.ts`: bổ sung `CLIENT_MESSAGE_TYPES.EQUIP_ITEM` / `UNEQUIP_SLOT`, `ClientEquipItemPayload`, `ClientUnequipSlotPayload`, `equipment` trên `ServerCharacterProgressionSyncDTO` và reason `EQUIPMENT_CHANGED`.
   - `apps/realtime/src/validation/InputValidator.ts`, `RateLimiter.ts`: validate schema strict (chặn field giả như `characterId`), giới hạn 10 req / 5s.
   - `apps/realtime/src/persistence/AuthoritativeGameplaySink.ts`: bổ sung `equipItemInTx()` và `unequipSlotInTx()` dùng `lockCharacter` (`FOR UPDATE`), `SHARED_ITEM_BY_ID`, kiểm tra level/slot/inventory, swap đồ cũ atomically qua `planMultiItemInventoryPlacement`, tính lại `finalStats`.
   - `apps/realtime/src/rooms/WorldRoom.ts`: xử lý `EQUIP_ITEM` và `UNEQUIP_SLOT` qua `persistenceQueue.enqueueAndWait`, cập nhật `SimPlayer` (`equippedItemIds`, `equippedSlots`, `baseStats`, `finalStats`, clamp `hp`/`mp`), broadcast `WorldState` (3D gear visual), và gửi private `CHARACTER_PROGRESSION_SYNC` + `PLAYER_RESOURCE_SYNC` chỉ cho client sở hữu.
3. **Web Client Routing (`apps/web/src/game/network/RealtimeClient.ts`, `GameEngine.ts`):**
   - `equipFromInventorySlot`, `equipItemById`, `unequipSlot` khi `onlineSessionExpected` gửi trực tiếp qua `RealtimeClient.sendEquipItem()` / `sendUnequipSlot()` (0 REST `/equipment/` calls khi ONLINE).
   - `onCharacterProgressionSync` hydrate `equipmentManager` từ `sync.equipment`.
4. **Task 014-A Regression (`scripts/verify-task014a-security.mjs`):**
   - Bổ sung `requestId` hợp lệ cho `#06` và `#13`, không nới lỏng validation.

### Kết quả kiểm thử HF3 & Regression

- **HF3 Verification (`scripts/verify-task020d-pre-hf3.mjs`):** **8/8 PASS** (`HF3-1`..`HF3-8`: ONLINE REST 409, Colyseus equip/unequip DB+RAM sync `attackDamage 25->33->25`, OFFLINE REST 200, forged item/slot/field/cross-owner rejected, 2-client private isolation, 10 concurrent ops item count=1, reconnect + SIGKILL restart, và HF4 Chrome GPU E2E thao tác UI thật bằng phím `B`/`V` + click nút Equip/Unequip + Reload: `25 -> 33 -> 25`, `0` console/page errors, `0` REST `/equipment` calls; `docs/evidence/task020d-pre/hf3_online_equipment_equipped.png`, `hf3_online_equipment_unequipped.png`).
- **Task 014-A Security (`scripts/verify-task014a-security.mjs`):** **14/14 PASS**.
- **Task 020-D-PRE Unit (`scripts/verify-task020d-pre-unit.mjs`):** **12/12 PASS**.
- **Task 020-D-PRE-HF1 (`scripts/verify-task020d-pre-hf1.mjs`):** **7/7 PASS** (`50.0 FPS` 1C / `27.1 FPS` 2C 60s Intel UHD).
- **Task 020-D-PRE-HF2 (`scripts/verify-task020d-pre-hf2.mjs`):** **4/4 PASS**.
- **Task 020-D-PRE Browser E2E (`scripts/verify-task020d-pre-browser.mjs`):** **5/5 PASS**.
- **Task 020-D Guided HUD Browser E2E (`scripts/verify-task020d-browser.mjs`):** **8/8 PASS** (`50.2 FPS` Intel UHD, 0 errors).
- **Build & Typecheck (`5/5` workspaces):** **PASS**.
