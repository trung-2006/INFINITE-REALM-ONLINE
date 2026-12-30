# TASK 019-C-HF — AUDIT BỔ SUNG & PHÂN TÍCH INVARIANT

- **Ngày thực hiện:** 2026-12-30
- **Dự án:** INFINITE REALM ONLINE (`C:\Projects\INFINITE-REALM-ONLINE`)
- **Baseline:** `75b9a01` (`feat(assets): integrate anime npc monster and boss models`)

---

## 1. Audit Chính Xác 3 Assertion Lỗi Thời Trong Bộ Regression Cũ

Sau khi Task 019-C tích hợp thêm 7 GLB production lên Floor 1 & Dungeon (`npc_aeliana_guide`, `npc_blacksmith`, `npc_scholar`, `monster_forest_wolf`, `monster_skeleton_warrior`, `monster_elite_skeleton`, `boss_ancient_ruin_guardian`), 3 test từ Task 019-B / 019-B-HF / 019-B-P bị fail chỉ vì các assertion cũ giả định toàn map Floor 1 chỉ có đúng **2** `AssetContainer` (`char_anime_swordsman_player` + `weapon_aether_broadsword`):

| Test ID | File | Assertion cũ (`<= 2` / `=== 2`) | Giá trị thực đo sau Task 019-C | Nguyên nhân gốc rễ |
| --- | --- | --- | --- | --- |
| **B12** | `scripts/verify-task019b-character.mjs:557` | `cachedContainers <= 2 && activeInstances >= 2` | `cachedContainers = 6`, `activeInstances = 9` | Client đứng tại Starting City đồng thời tải 1 Player + 1 Weapon + 3 NPC (`npc_aeliana_guide`, `npc_blacksmith`, `npc_scholar`) + 1 Wolf container (`monster_forest_wolf` dùng chung cho 3 sói) = **6 container hợp lệ**. Chức năng sync trang bị, vị trí, anim của Client A vẫn PASS 100%. |
| **HF11** | `scripts/verify-task019b-hf.mjs:638` | `bench5Remote.cachedContainers === 2` | `containers = 6`, cleanup `445/445` meshes | Tương tự B12: 5 Remote Players + Local Player vẫn chia sẻ **duy nhất 1** `char_anime_swordsman_player` container và cleanup 0 leak, nhưng tổng container của scene là `6` do Floor 1 đã có thêm NPC & Wolf GLBs. |
| **LP03** | `scripts/verify-task019bp-lod.mjs:335` | `cacheAfterRecover.cachedContainers === 2` | `cachedContainers = 6`, `recovered=NEAR`, `slots=WEAPON,CHEST` | Remote Player từ `CULLED` phục hồi về `NEAR` dùng lại nguyên vẹn container đã cache (không reload, không dispose nhầm), nhưng kiểm tra cứng `=== 2` bị lệch vì 4 GLB Floor 1 mới. |

### Khoảng trống cần bổ sung ở `ModelCache.ts` & `AssetLoader.ts`
- `ModelCache.getStats()` hiện chỉ trả về tổng số nguyên (`cachedContainers`, `activeInstances`), **chưa xuất danh sách chi tiết từng container (`assetId`, `refCount`, `isFallback`, `containerPresent`)**, chưa đếm `duplicatePutBlockedCount` và chưa có phép thử chứng minh `releaseContainer(assetId)` từ chối hủy container khi `refCount > 0`.

---

## 2. Audit Lifecycle & Vận Hành Thực Tế (NPC, Monster, Elite, Boss 3-Phase, Multiplayer)

1. **NPC Gameplay & Animation (`NPCManager.ts`, `NPCEntity.ts`, `GltfEntityModel.ts`):**
   - `NPCInteractionManager.ts` chuyển đúng 3 trạng thái `IDLE <-> PLAYER_IN_RANGE <-> TALKING` theo khoảng cách & mở/đóng hộp thoại.
   - `GltfNpcModel` đã phát `GESTURE` khi vào tầm tương tác (`IDLE -> PLAYER_IN_RANGE`), `TALK` khi mở hội thoại (`TALKING`), và trở về `IDLE` sau khi đóng hộp thoại.
   - **Thiếu sót nhỏ cần bổ sung:** `NPCEntity` và `NPCManager.getAssetDiagnostics()` cần xuất thêm `activeClip`, `interactionState`, `shadowCasterCount`, `skeletonCount`, và `NPCManager.setShadowGenerator()` cần truyền `ShadowGenerator` mới xuống các entity đang hoạt động nếu map thay đổi.

2. **Monster, Elite Skeleton & Boss 3-Phase (`WorldStateRenderer.ts`, `EnemyManager.ts`, `DungeonSimulation.ts`):**
   - **Non-reset animation khi nhận snapshot 20Hz:** `GltfEnemyModel.updateAnimation()` kiểm tra `state !== this.lastAiState`, đảm bảo snapshot lặp từ Colyseus không làm reset frame animation.
   - **Phân biệt hình học & socket:**
     - `monster_forest_wolf`: Rig 4 chân 51 xương (`monster_forest_wolf.glb`), `dungeon_wolf` dùng biến thể `variantTint` tím sẫm mà không nhân đôi container.
     - `monster_skeleton_warrior`: Rig `HUMANOID_KAYKIT`, `Skeleton_Blade` tại `handslot.r`, `Skeleton_Shield_Large_A` tại `handslot.l`.
     - `monster_elite_skeleton`: Model `Skeleton_Mage` + `Skeleton_Staff` tại `handslot.r` + vòng hào quang `entityAuraRing` (`auraKind: "elite"`) — hoàn toàn tách biệt với `Skeleton Warrior`.
     - `boss_ancient_ruin_guardian`: `600 HP`, 3 Phase trên server (`>70%` P1, `<=70%` P2 mở `Ruin Shockwave`, `<=30%` P3 mở `Ancient Energy Eruption`), `setPhaseTint(1|2|3)` đổi màu `entityAuraRing` + overlay + kích hoạt clip `PHASE_2` / `PHASE_3`.
   - **Điểm cần vá trong `WorldStateRenderer.ts`:**
     - Khi Boss/Quái chết (`isDead`) và vượt ngưỡng ẩn xác (`hideThreshold`), cần gọi `unregisterShadowCasters` cho Boss (hoặc để `monsterShadowBudget` thu hồi) để shadow caster không còn nằm trong `shadowMap.renderList` của xác ẩn; khi respawn thì đăng ký lại sạch sẽ.
     - Mở rộng `WorldStateRenderer.getEnemyAssetDiagnostics()` xuất đầy đủ `hp`, `maxHp`, `aiState`, `bossPhase`, `activeClip`, `auraKind`, `skeletonCount`, `shadowCasterCount` phục vụ kiểm thử E2E thật.
     - Đảm bảo `GameEngine.setShadowGenerator` cập nhật cả `EnemyEntity.setShadowGenerator` và `NPCEntity.setShadowGenerator`.

3. **Task 012 (Quest) & Task 013 (Dungeon/Boss) Regression Coverage:**
   - Trong `scripts/` chưa có script tự động riêng mang tên `verify-task012` và `verify-task013` (trước đây chạy bằng script tạm ngoài repo). Task 019-C-HF sẽ tích hợp kiểm thử E2E thật cho cả Quest Floor 1 (Aeliana `quest_welcome_aethelgard` + `quest_first_hunt` / `quest_wolf_hunter` + event isolation) lẫn Dungeon 3 Waves + Elite + Boss 3-Phase + Reward 1 lần + Exit sạch sẽ trong bộ kiểm thử chính thức của repo.
