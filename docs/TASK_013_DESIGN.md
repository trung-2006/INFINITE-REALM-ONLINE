# TASK 013 — DESIGN DOCUMENT
## DUNGEON GAMEPLAY & BOSS SYSTEM (`AETHELGARD ANCIENT RUINS`)

- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Phạm vi:** Floor 1 — Aethelgard · Client-side Prototype Dungeon Instance & 3-Phase Boss Fight
- **Ngày thiết kế:** 2026-12-29

---

## 1. Mục tiêu & Nguyên tắc Kiến trúc

Biến khu vực **Dungeon Gate (`DUNGEON_GATE`, `z = 118.5`)** thành một dungeon 3D chơi được hoàn chỉnh, tái sử dụng tối đa hệ thống đã nghiệm thu ở Task 004 → Task 012-A:

- **Tái sử dụng 100% hệ thống hiện có:** `CharacterController`, `ThirdPersonCamera`, `GroundPhysics`, `WorldManager` / `MapManager`, `EnemyManager` / `EnemyEntity`, `CombatManager`, `DamageCalculator`, `SkillManager`, `InventoryManager`, `LootDropManager`, `EquipmentManager`, `ProgressionManager`, `QuestEventBus`.
- **Không tạo logic combat riêng cho Dungeon:** Quái vật trong dungeon và Boss đều là `EnemyEntity` được quản lý trong `EnemyManager`, nhận sát thương trực tiếp qua `CombatManager` (`LMB / F`) và `SkillManager` (`1–4`), áp dụng `STR/VIT/AGI/DEX`, `Defense`, `Crit x2`, `Battle Focus`.
- **Bảo toàn thế giới Aethelgard & 4 Quest Floor 1:** Không sửa dữ liệu 4 nhiệm vụ Floor 1 hiện có; toàn bộ quái/vật thể/cổng chắn của dungeon bị cô lập trong `DungeonInstance` và `dispose()` sạch khi thoát.
- **Phạm vi mạng:** Chạy `client-prototype` trong phiên hiện tại; thiết kế seam `IDungeonSyncAdapter` cho server-authoritative Colyseus instance trong tương lai.

---

## 2. Cấu trúc Module (`apps/web/src/game/dungeon/`)

```text
apps/web/src/game/dungeon/
├── types/
│   ├── Dungeon.types.ts            # DungeonDefinition, AreaConfig, WaveConfig, HUD snapshots
│   ├── DungeonInstance.types.ts    # DungeonInstanceState (LOADING|ACTIVE|COMPLETED|FAILED|EXITED)
│   └── Boss.types.ts               # BossConfig, BossPhase (1|2|3), BossFSMState, TelegraphConfig
├── config/
│   ├── DungeonConfig.ts            # AETHELGARD ANCIENT RUINS (4 areas, 3 waves, gates, rewards)
│   └── BossConfig.ts               # ANCIENT RUIN GUARDIAN (Lv.5, 600 HP, 3 phases, skills)
├── DungeonDatabase.ts              # Read-only registry các dungeon
├── DungeonMapBuilder.ts            # Builder Babylon.js 3D 4 khu vực + 2 cổng chắn động + cổng thoát
├── DungeonInstanceManager.ts       # Quản lý 1 instance duy nhất, ID riêng, chống tạo trùng, timer
├── DungeonTransitionManager.ts     # Lưu điểm quay về, chuyển map Overworld ↔ Dungeon, dọn sạch
├── DungeonSpawnManager.ts          # Quản lý đợt quái (Wave 1, 2, 3) & mở cổng khi đạt điều kiện
├── DungeonObjectiveManager.ts      # 5 mục tiêu dungeon & theo dõi khu vực hiện tại
├── DungeonRewardManager.ts         # Giao dịch thưởng nguyên tử (EXP, Gold, 3 vật phẩm, emitCollectEvent=false)
├── BossPhaseManager.ts             # Phase 1 (>70%), Phase 2 (<=70%), Phase 3 (<=30%)
├── BossSkillManager.ts             # Cooldown kỹ năng Boss, vùng cảnh báo Telegraph 3D & kiểm tra trúng đòn
├── BossAI.ts                       # Finite State Machine 8 trạng thái cho Boss
├── BossManager.ts                  # Vòng đời Boss entity, chuyển phase VFX, dọn sạch khi chết/thoát
├── DungeonManager.ts               # Bộ điều phối trung tâm, phát DungeonHUDState cho Zustand
└── index.ts                        # Public exports
```

---

## 3. Thiết kế Bản đồ `AETHELGARD ANCIENT RUINS` (4 Khu vực)

Tọa độ bản đồ trải dọc trục `Z` từ `-34` đến `+106` (bề rộng tối đa `X ∈ [-24, 24]`), bầu không khí Dark Fantasy đá cổ với đúng **2 nguồn sáng** (`HemisphericLight` + `DirectionalLight`) để giữ FPS cao:

| Khu vực | Tọa độ | Đặc điểm hình học & Gameplay |
| --- | --- | --- |
| **AREA 1 — Entrance Hall** | `Z ∈ [-34, -14]`, `X ∈ [-14, 14]` | Điểm spawn `(0, 0, -28)`, cổng cổ phía sau, 4 cột đá khắc rune xanh lam, bia hướng dẫn |
| **AREA 2 — Ruined Corridor** | `Z ∈ [-14, 24]`, `X ∈ [-10, 10]` | Hành lang cổ có cột gãy và chướng ngại vật (collider thật). **Wave 1** (2 Dungeon Wolf + 1 Skeleton Guard) → **Wave 2** (2 Skeleton Guard + 1 Dungeon Wolf). Cổng năng lượng tím tại `z = 23.5` mở khi xong Wave 2 |
| **AREA 3 — Ancient Sanctuary** | `Z ∈ [24, 62]`, `X ∈ [-18, 18]` | Không gian rộng có bệ cổ đại, 4 obelisk và tinh thể. **Wave 3** (1 Ancient Guardian Elite + 2 Skeleton Guard). Cổng phong ấn đỏ-vàng tại `z = 61.5` mở khi xong Wave 3 |
| **AREA 4 — Boss Chamber** | `Z ∈ [62, 106]`, `X ∈ [-24, 24]` | Đấu trường rộng `48m × 44m` đủ chỗ né đòn AoE, vòng pháp trận phát sáng & 8 cột đá cổ. Boss **Ancient Ruin Guardian** spawn tại `(0, 0, 86)`. Cổng thoát xuất hiện tại `(0, 0, 98)` sau khi diệt Boss |

---

## 4. Hệ thống Quái vật, Wave & Boss 3 Phase

### A. Enemy Presets mới trong `EnemyModelFactory.ts`
- `dungeon_wolf` (85 HP, 11 dmg, 30 EXP)
- `skeleton_guard` (110 HP, 13 dmg, 35 EXP)
- `ancient_guardian_elite` (190 HP, 16 dmg, 65 EXP)
- `ancient_ruin_guardian_boss` (`ANCIENT RUIN GUARDIAN`, Lv.5, `600 HP`, `useExternalAI: true`)

### B. Boss FSM & 3 Phases (`BossPhaseManager` + `BossSkillManager` + `BossAI`)
- **FSM States:** `INTRO` → `IDLE` → `CHASE` → `MELEE_ATTACK` → `TELEGRAPHING` → `SKILL_EXECUTE` → `PHASE_TRANSITION` → `DEAD`.
- **Phase 1 — AWAKENING (`HP > 70%`):** Di chuyển `2.4 m/s`, đánh cận chiến `14` dmg (tầm `3.0m`, CD `2.4s`).
- **Phase 2 — RAMPAGE (`70% >= HP > 30%`):** Tốc độ `3.2 m/s`, cận chiến `18` dmg (CD `1.8s`), mở kỹ năng **Ruin Shockwave** (vòng cảnh báo đỏ-cam bán kính `5.5m` trong `1.4s`, gây `26` dmg chỉ trong vùng cảnh báo, CD `6.5s`).
- **Phase 3 — ANCIENT FURY (`HP <= 30%`):** Tốc độ `3.8 m/s`, cận chiến `22` dmg (CD `1.4s`), mở kỹ năng **Ancient Energy Eruption** (3 vùng nguy hiểm tím-đỏ bán kính `3.4m` cảnh báo `1.3s`, gây `32` dmg chỉ trong vùng cảnh báo, CD `5.5s`) + hiệu ứng chuyển phase đặc biệt.

---

## 5. Phần thưởng, Giao dịch Nguyên tử & Vòng đời Cleanup

- **Phần thưởng trực tiếp (Atomic Claim — `emitCollectEvent = false`):**
  - `350 EXP`, `150 Gold`
  - `Ancient Guardian Core ×1` (`item_ancient_guardian_core`, `RARE`)
  - `Ancient Fragment ×3` (`item_ancient_fragment`, `UNCOMMON`)
  - `Guardian Armor Fragment ×1` (`item_guardian_armor_fragment`, `RARE`)
- **Loot rơi trên mặt đất tại xác Boss:** `Ancient Fragment ×1` (khi nhặt bằng `E` phát `ITEM_COLLECTED` đúng 1 lần theo chuẩn `LootDropManager`).
- **Bảo đảm Cleanup (kiểm chứng 10 vòng vào/thoát liên tiếp):**
  - Hủy toàn bộ mesh cổng chắn, telegraph, hiệu ứng Boss, enemy dungeon, loot dungeon và map runtime trước khi nạp lại `floor_01_aethelgard`.
  - Số lượng mesh và material của scene sau khi thoát dungeon trở về chính xác trạng thái ban đầu (`0` mesh/material rò rỉ, `0` Boss AI chạy ngầm).
