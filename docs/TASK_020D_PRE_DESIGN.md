# TASK 020-D-PRE — AUDIT & IMPLEMENTATION PLAN

**Project:** INFINITE REALM ONLINE  
**Baseline Commit (Accepted 020-C-HF3):** `f96720d52606d2b8b1f6bbf4bca6a390e3e850b2`  
**Current Branch HEAD (includes Task 020-D Guided HUD):** `6a247319ca31071712ffd327843dc9930bcb3ec5`  
**Architecture Principle:** 100% Server-Authoritative (`apps/realtime` + `apps/api` + PostgreSQL 17, zero split-brain)

---

## 1. Root Cause Analysis (Code Audit)

| # | Bug / Gap | Exact Code Location | Root Cause |
|---|---|---|---|
| 1 | **Infinite Attribute Allocation** | `apps/web/src/game/engine/GameEngine.ts` (`allocateAttribute`, `onWorldSnapshot`) | Client optimistically mutated local `progressionManager` (`STR +1, attributePoints -1`) and fired REST `POST /api/characters/:id/attributes/allocate` with `.catch(() => {})`, while `SimPlayer` in Colyseus RAM was NEVER updated. On the next 50 ms Colyseus tick, `WorldState` still had `attributePoints = 5`, causing `GameEngine` to reset local `attributePoints` back to `5` while keeping local incremented `STR` — allowing infinite clicks. |
| 2 | **Potions Broken / Overwritten in Online Mode** | `apps/web/src/game/engine/GameEngine.ts` (`useInventorySlot`), `apps/api/src/services/PlayerSaveService.ts` (`useInventoryItem`) | Client called REST `/inventory/use` directly without notifying Colyseus `WorldRoom`. Because `PLAYER_CHECKPOINT` only flushes every 8s, PostgreSQL often held stale `currentHp = maxHp` (causing false `409 HP_ALREADY_FULL`). Even when API succeeded, `SimPlayer.hp/mp` in RAM was never updated, so 50 ms later Colyseus overwrote client HP/MP back to the damaged value and 8s later overwrote PostgreSQL back to damaged HP/MP. |
| 3 | **Incomplete Player Death & Respawn** | `apps/web/src/components/GameHUD.tsx`, `apps/realtime/src/simulation/CombatSimulation.ts`, `GameSimulation.ts`, `WorldRoom.ts` | `GameHUD.tsx` still displayed the Task 007 stub banner (`Hệ thống hồi sinh nhân vật chưa mở ở Task 007`). `CombatSimulation` set `isDead = true` with no `diedAt`/`respawnAt` timestamp, no immediate PostgreSQL persistence (allowing disconnect-reconnect alive exploit), no automatic 5s server respawn countdown, no Solo/Party Dungeon `FAILED` transition on death, and `WorldRoom` `PLAYER_RESPAWN` allowed instant client respawn with hardcoded `(0, 0, -7)`. |
| 4 | **No Out-of-Combat HP Regeneration** | `apps/realtime/src/simulation/SkillSimulation.ts` (`tickPlayerResources`) | Only MP regeneration (`5/s`) existed. `SimPlayer` lacked `lastCombatAt` and `hpRegenCarry`, and had no out-of-combat HP regeneration loop (`2% Max HP / s` after `8s` with no damage taken/dealt). |

---

## 2. State Ownership Matrix

| Domain | Authoritative Runtime Owner | Authoritative Persistence | Client Sync Channel (Private Only) |
|---|---|---|---|
| Death / Respawn (`isDead`, `diedAt`, `respawnAt`) | `GameSimulation` (`SimPlayer`) | PostgreSQL `character_stats.current_hp`, `character_stats.died_at` | `PLAYER_LIFE_STATE_SYNC` |
| Dungeon Failure on Death | `DungeonSimulation` + `GameSimulation` | PostgreSQL `dungeon_completions.state = 'FAILED'`, `party_dungeon_participants.status = 'FAILED'`, `party_dungeon_sessions.state = 'FAILED'` | `PLAYER_LIFE_STATE_SYNC`, `GAMEPLAY_STATE_SYNC` |
| HP / MP / OOC HP Regen | `SkillSimulation` + `CombatSimulation` (`SimPlayer`) | PostgreSQL `character_stats.current_hp`, `current_mp` (checkpoint + regen milestone + disconnect) | `PLAYER_RESOURCE_SYNC` |
| Consumables (Health / Mana Potion) | `WorldRoom` `USE_CONSUMABLE` → `AuthoritativeGameplaySink.useConsumableInTx()` (and hardened REST fallback) | PostgreSQL `inventory_items` + `character_stats` (`FOR UPDATE` tx) | `PLAYER_RESOURCE_SYNC` + `CHARACTER_PROGRESSION_SYNC` (with inventory) |
| Attribute Allocation (`STR/VIT/AGI/DEX`) | `WorldRoom` `ALLOCATE_ATTRIBUTE` → `AuthoritativeGameplaySink.allocateAttributeInTx()` (and hardened REST `.strict()`) | PostgreSQL `character_progressions` + `character_stats` (`FOR UPDATE` tx) | `CHARACTER_PROGRESSION_SYNC` + `PLAYER_RESOURCE_SYNC` |

---

## 3. Planned File Changes

1. **Shared Contracts (`packages/shared`):**
   - `packages/shared/src/constants.ts`: add `PLAYER_RECOVERY_CONFIG`, `CLIENT_MESSAGE_TYPES.USE_CONSUMABLE`, `CLIENT_MESSAGE_TYPES.ALLOCATE_ATTRIBUTE`, `SERVER_EVENT_TYPES.PLAYER_LIFE_STATE_SYNC`, `PLAYER_RESOURCE_SYNC`, `CHARACTER_PROGRESSION_SYNC`.
   - `packages/shared/src/types.ts`: add `diedAt?: string | null` on `PersistedBaseStatsDTO`; add `ClientUseConsumablePayload`, `ClientAllocateAttributePayload`, `ServerPlayerLifeStateSyncDTO`, `ServerPlayerResourceSyncDTO`, `ServerCharacterProgressionSyncDTO`.
2. **Database (`packages/database`):**
   - `packages/database/prisma/schema.prisma`: add nullable `diedAt DateTime? @map("died_at")` on `CharacterStats`.
   - `packages/database/prisma/migrations/20270101180000_add_player_death_timestamp/migration.sql`.
3. **API Hardening (`apps/api`):**
   - `apps/api/src/routes/characters.routes.ts`: `.strict()` on `allocateAttrSchema` & `useItemSchema` to reject forged extra fields (`amount`, `attributePoints`, `itemId`, `healAmount`).
   - `apps/api/src/services/PlayerLoadService.ts`: expose `diedAt` on `PersistedBaseStatsDTO`.
   - `apps/api/src/services/PlayerSaveService.ts`: reject potion usage when dead (`currentHp <= 0 || diedAt != null`) with `409 PLAYER_DEAD`, preserve `FOR UPDATE` locking and `healOnLevelUp = false`.
4. **Realtime Authoritative Simulation & Persistence (`apps/realtime`):**
   - `apps/realtime/src/simulation/SimEntities.ts`: add `diedAt`, `respawnAt`, `dungeonFailedOnDeath`, `lastCombatAt`, `hpRegenCarry`, `isRegeneratingHp`, `regenPersistTimer`, `lastSyncedHp`, `lastSyncedMp`, `lastSyncedRegen`, `lastResourceSyncAt`.
   - `apps/realtime/src/events/GameplayEvent.ts`: enrich `PLAYER_DIED`, add `PLAYER_RESPAWNED` and `PLAYER_RESOURCE_CHANGED`.
   - `apps/realtime/src/persistence/AuthVerifier.ts`: select & map `diedAt` from `CharacterStats`.
   - `apps/realtime/src/validation/InputValidator.ts` & `RateLimiter.ts`: strict schemas + rate limit buckets for `use_consumable`, `allocate_attribute`, `player_respawn`.
   - `apps/realtime/src/simulation/CombatSimulation.ts`: track `lastCombatAt` on damage dealt AND damage taken; set `diedAt`/`respawnAt` on fatal hit; emit enriched `PLAYER_DIED`.
   - `apps/realtime/src/simulation/SkillSimulation.ts`: implement `dt`-independent OOC HP regen (`2% Max HP / s` after `8s`), stopped when dead or full.
   - `apps/realtime/src/simulation/DungeonSimulation.ts`: add `handlePlayerDeathInInstance()` for Solo & Party Dungeon failure semantics.
   - `apps/realtime/src/simulation/GameSimulation.ts`: canonical `SANCTUARY_PLAZA` respawn via `getDefaultSpawnForZone()`, 5s countdown auto-respawn in `step()`, death persistence hydration on `addAuthenticatedPlayer()`, hardened `handlePlayerRespawn()`, throttled resource sync & regen checkpointing.
   - `apps/realtime/src/persistence/AuthoritativeGameplaySink.ts`: add `persistPlayerDeath()`, `persistPlayerRespawn()`, `useConsumableInTx()`, `allocateAttributeInTx()`, `loadCharacterLiveStatsAndInventory()`.
   - `apps/realtime/src/rooms/WorldRoom.ts`: wire `USE_CONSUMABLE`, `ALLOCATE_ATTRIBUTE`, hardened `PLAYER_RESPAWN`, `PLAYER_DIED`/`PLAYER_RESPAWNED`/`PLAYER_RESOURCE_CHANGED` handlers, and private-only sync messages.
5. **Web Client Sync & UI (`apps/web`):**
   - `apps/web/src/game/network/RealtimeClient.ts`: add message senders & private sync listeners.
   - `apps/web/src/stores/useGameStore.ts`: add `lifeState`, `resourceSync`, `attributeAllocating`, `consumableUsePending`.
   - `apps/web/src/game/engine/GameEngine.ts` & `apps/web/src/components/GameCanvas.tsx`: remove online optimistic mutation for potions & attributes; wire `PLAYER_LIFE_STATE_SYNC`, `PLAYER_RESOURCE_SYNC`, `CHARACTER_PROGRESSION_SYNC`; lock/unlock controls strictly on server `DEAD`/`ALIVE`.
   - `apps/web/src/components/GameHUD.tsx`, `apps/web/src/components/CharacterStatusPanel.tsx`, `apps/web/src/App.css`: real 5s Death/Respawn overlay (Sanctuary Plaza), OOC HP Regen indicator on HP bar, anti-spam `+` button lock on CharacterStatusPanel.
6. **Tests & Evidence:**
   - `scripts/verify-task020d-pre-unit.mjs`
   - `scripts/verify-task020d-pre-browser.mjs`
   - `docs/TASK_020D_PRE_REPORT.md` & `docs/evidence/task020d-pre/`
