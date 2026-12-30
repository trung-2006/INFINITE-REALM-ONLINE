import {
  Color3,
  Mesh,
  MeshBuilder,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import type {
  ServerBossTelegraphEventDTO,
  ServerSkillCastEventDTO,
} from "@infinite-realm/shared";
import { AETHELGARD_DUNGEON_CONFIG } from "../dungeon/config/DungeonConfig";
import { ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG } from "../dungeon/config/BossConfig";
import type { DungeonHUDState } from "../dungeon/types/Dungeon.types";
import { EnemyHealthBar } from "../enemy/EnemyHealth";
import {
  createEnemyMaterialPalette,
  createEnemyModel,
  type EnemyMaterialPalette,
} from "../enemy/models/EnemyModelFactory";
import type {
  EnemyAIState,
  EnemyConfig,
  EnemyTargetSnapshot,
  EnemyVisualPreset,
  IEnemyModel,
} from "../enemy/types/Enemy.types";
import type { ItemDatabase } from "../inventory/ItemDatabase";
import {
  createLootMaterialPalette,
  LootDropEntity,
  type LootMaterialPalette,
} from "../inventory/LootDropEntity";
import type { NearbyLootInfo } from "../inventory/types/Item.types";
import type { GroundPhysics } from "../physics/GroundPhysics";
import type { SkillEffectFactory } from "../skills/SkillEffectFactory";
import type { AssetLoader } from "../assets/AssetLoader";
import { GltfEnemyModel } from "../assets/adapters/GltfEntityModel";
import { ENEMY_PRESET_ASSET_IDS } from "../assets/config/AssetManifest";
import {
  CharacterShadowBudgetManager,
  type ShadowBudgetCandidate,
} from "./CharacterShadowBudgetManager";
import {
  DEFAULT_REMOTE_LOD_CONFIG,
  evaluateRemoteLODTier,
  getPolicyForRemoteLODTier,
  isRemoteCharacterInFrustum,
  type RemoteCharacterLODTier,
} from "./RemoteCharacterLOD";
import { RemotePlayerManager, type RemotePlayerSnapshot } from "./RemotePlayerManager";
import type {
  AuthoritativeDungeonSnapshot,
  AuthoritativeEnemySnapshot,
  AuthoritativeLootSnapshot,
  AuthoritativeWorldSnapshot,
} from "./WorldStateAdapter";

interface RenderedServerEnemy {
  readonly id: string;
  readonly preset: string;
  readonly name: string;
  readonly isBoss: boolean;
  readonly rootNode: TransformNode;
  model: IEnemyModel;
  loadedAssetId: string | null;
  lodTier: RemoteCharacterLODTier;
  readonly healthBar: EnemyHealthBar;
  targetPos: Vector3;
  targetRotY: number;
  hp: number;
  maxHp: number;
  aiState: EnemyAIState;
  bossPhase: 1 | 2 | 3;
  hitFlashTimer: number;
  deathFadeTimer: number;
  stateTimer: number;
  disposed: boolean;
  bossShadowsRegistered: boolean;
}

export interface ServerEnemyAssetDiagnosticsEntry {
  readonly id: string;
  readonly name: string;
  readonly preset: string;
  readonly isBoss: boolean;
  readonly modelType: "procedural" | "gltf";
  readonly assetId: string | null;
  readonly lodTier: RemoteCharacterLODTier;
  readonly hp: number;
  readonly maxHp: number;
  readonly aiState: EnemyAIState;
  readonly bossPhase: 1 | 2 | 3;
  readonly activeAnimState: string | null;
  readonly activeClip: string | null;
  readonly auraKind: "none" | "elite" | "boss";
  readonly auraVisible: boolean;
  readonly skeletonCount: number;
  readonly visible: boolean;
}

interface RenderedServerLoot {
  readonly dropId: string;
  readonly entity: LootDropEntity;
  readonly ownerCharacterId: string;
  readonly expiresAt: number;
}

interface RenderedBossTelegraph {
  readonly meshes: Mesh[];
  readonly mat: StandardMaterial;
  remainingSeconds: number;
  readonly totalSeconds: number;
}

interface RenderedVisualProjectile {
  readonly mesh: Mesh;
  readonly dirX: number;
  readonly dirZ: number;
  readonly speed: number;
  remainingDistance: number;
}

const VALID_PRESETS = new Set<EnemyVisualPreset>([
  "forest_wolf",
  "dungeon_wolf",
  "skeleton_guard",
  "ancient_guardian_elite",
  "ancient_ruin_guardian_boss",
]);

function buildRenderConfigForServerEnemy(snap: AuthoritativeEnemySnapshot): EnemyConfig {
  const preset: EnemyVisualPreset = VALID_PRESETS.has(snap.preset as EnemyVisualPreset)
    ? (snap.preset as EnemyVisualPreset)
    : "forest_wolf";

  const heightMap: Record<EnemyVisualPreset, number> = {
    forest_wolf: 1.65,
    dungeon_wolf: 1.7,
    skeleton_guard: 2.2,
    ancient_guardian_elite: 2.75,
    ancient_ruin_guardian_boss: 4.1,
  };
  const scaleMap: Record<EnemyVisualPreset, number> = {
    forest_wolf: 1.0,
    dungeon_wolf: 1.05,
    skeleton_guard: 1.0,
    ancient_guardian_elite: 1.15,
    ancient_ruin_guardian_boss: 1.32,
  };

  return {
    id: snap.id,
    mapId: snap.mapId,
    zoneId: snap.dungeonInstanceId ? "DUNGEON_CORRIDOR" : "OUTSKIRTS",
    name: snap.name,
    type: preset === "skeleton_guard" ? "UNDEAD" : preset.includes("guardian") ? "CONSTRUCT" : "BEAST",
    spawnPosition: { x: snap.x, y: snap.y, z: snap.z },
    rotationY: snap.rotY,
    maxHp: snap.maxHp,
    damage: 0,
    expReward: 0,
    walkSpeed: 2.5,
    runSpeed: 4.5,
    detectionRange: 0,
    attackRange: 0,
    attackCooldown: 1,
    returnDistance: 0,
    patrolRadius: 0,
    respawnSeconds: 0,
    colliderRadius: snap.isBoss ? 1.35 : 0.65,
    territoryBounds: { minX: -64, maxX: 64, minZ: -32, maxZ: 124 },
    visual: {
      preset,
      scale: scaleMap[preset],
      healthBarHeight: heightMap[preset],
    },
    useExternalAI: true,
    disableRespawn: true,
    isBoss: snap.isBoss,
  };
}

/**
 * Authoritative WorldState Renderer for Babylon.js (Task 015-A).
 *
 * When ONLINE, this class is the SOLE renderer for:
 * - Remote Players (RemotePlayerManager)
 * - Server Enemies & Boss (interpolation, 7-state animation, 3D HP bars, Boss Phase tint)
 * - Server Loot Drops (3D models, quantity, expiry, E-key pickup lookup — never mutates Inventory)
 * - Server Dungeon Gates, Boss Telegraphs (from BOSS_TELEGRAPH), Exit Portal & DungeonHUDState
 * - Server Skill Cast VFX (from SKILL_CAST)
 *
 * Designed for 0 mesh/material leaks across disconnect/reconnect cycles.
 */
export class WorldStateRenderer {
  private readonly scene: Scene;
  private readonly physics: GroundPhysics;
  private readonly itemDb: ItemDatabase;
  private readonly skillEffects: SkillEffectFactory;
  private readonly assetLoader?: AssetLoader;
  private shadowGenerator?: ShadowGenerator;
  private readonly monsterShadowBudget: CharacterShadowBudgetManager;

  private readonly enemyPalette: EnemyMaterialPalette;
  private readonly lootPalette: LootMaterialPalette;
  public readonly remotePlayers: RemotePlayerManager;

  private readonly enemies = new Map<string, RenderedServerEnemy>();
  private readonly lootDrops = new Map<string, RenderedServerLoot>();
  private readonly sealGates = new Map<string, { readonly mesh: Mesh; readonly mat: StandardMaterial }>();
  private readonly telegraphs: RenderedBossTelegraph[] = [];
  private readonly visualProjectiles: RenderedVisualProjectile[] = [];
  private exitPortalMeshes: Mesh[] = [];
  private exitPortalMats: StandardMaterial[] = [];

  private activeDungeonInstanceId = "";
  private lastDungeonSnapshot: AuthoritativeDungeonSnapshot | null = null;
  private lastBossPhaseNotified: 1 | 2 | 3 = 1;
  private bossPhaseBanner: { readonly phase: 1 | 2 | 3; readonly title: string; readonly subtitle: string; readonly accentColor: string; readonly timestamp: number } | null = null;
  private disposed = false;

  constructor(
    scene: Scene,
    physics: GroundPhysics,
    itemDb: ItemDatabase,
    skillEffects: SkillEffectFactory,
    shadowGenerator?: ShadowGenerator,
    assetLoader?: AssetLoader,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.itemDb = itemDb;
    this.skillEffects = skillEffects;
    this.assetLoader = assetLoader;
    this.shadowGenerator = shadowGenerator;
    this.enemyPalette = createEnemyMaterialPalette(scene);
    this.lootPalette = createLootMaterialPalette(scene);
    this.remotePlayers = new RemotePlayerManager(scene, assetLoader, shadowGenerator);
    this.monsterShadowBudget = new CharacterShadowBudgetManager(shadowGenerator, {
      maxRemoteShadowCasters: 4,
      maxShadowDistanceMeters: 20,
      hysteresisMeters: 1.5,
      rebalanceIntervalSec: 0.25,
    });
  }

  public setShadowGenerator(shadowGenerator?: ShadowGenerator): void {
    this.shadowGenerator = shadowGenerator;
    this.remotePlayers.setShadowGenerator(shadowGenerator);
    this.monsterShadowBudget.setShadowGenerator(shadowGenerator);
    if (shadowGenerator) {
      for (const e of this.enemies.values()) {
        if (e.isBoss && !e.disposed && e.aiState !== "DEAD" && e.hp > 0) {
          for (const m of e.model.getShadowCasterMeshes()) {
            shadowGenerator.addShadowCaster(m);
          }
          e.bossShadowsRegistered = true;
        } else if (e.isBoss) {
          e.bossShadowsRegistered = false;
        }
      }
    }
  }

  public triggerRemotePlayerAction(sessionId: string, action: "ATTACK" | "SKILL" | "HURT"): void {
    if (this.disposed) return;
    this.remotePlayers.triggerRemoteAction(sessionId, action);
  }

  /**
   * Synchronizes Babylon.js scene entities strictly to the latest Colyseus WorldState snapshot.
   * Never recreates existing entities; cleanly disposes removed or out-of-instance entities.
   */
  public syncFromWorldState(
    snapshot: AuthoritativeWorldSnapshot,
    localSessionId: string | null,
    localDungeonInstanceId: string,
  ): void {
    if (this.disposed) return;

    // 1. Remote Players (filtered to same instance)
    const remoteList: RemotePlayerSnapshot[] = [];
    for (const p of snapshot.players.values()) {
      remoteList.push({
        id: p.id,
        name: p.name,
        level: p.level,
        mapId: p.mapId,
        dungeonInstanceId: p.dungeonInstanceId,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        animState: p.animState,
        hp: p.hp,
        maxHp: p.maxHp,
        isDead: p.isDead,
        equippedSlots: p.equippedSlots,
      });
    }
    this.remotePlayers.syncPlayers(remoteList, localSessionId, localDungeonInstanceId);

    // 2. Server Enemies & Boss (stable ID map, zero duplicates)
    const visibleEnemyIds = new Set<string>();
    for (const enemySnap of snapshot.enemies.values()) {
      if (enemySnap.dungeonInstanceId !== localDungeonInstanceId) continue;
      visibleEnemyIds.add(enemySnap.id);

      let rendered = this.enemies.get(enemySnap.id);
      if (!rendered) {
        rendered = this.createRenderedEnemy(enemySnap);
        this.enemies.set(enemySnap.id, rendered);
      } else {
        const prevHp = rendered.hp;
        const prevState = rendered.aiState;
        const prevPhase = rendered.bossPhase;

        rendered.targetPos.set(enemySnap.x, enemySnap.y, enemySnap.z);
        rendered.targetRotY = enemySnap.rotY;
        rendered.hp = enemySnap.hp;
        rendered.maxHp = enemySnap.maxHp;
        rendered.aiState = enemySnap.aiState;
        rendered.bossPhase = enemySnap.bossPhase;

        if (enemySnap.hp < prevHp) {
          rendered.hitFlashTimer = 0.16;
          rendered.model.setHitFlash(true);
        }
        if (prevState !== enemySnap.aiState) {
          rendered.stateTimer = 0;
          if (enemySnap.aiState === "DEAD") {
            rendered.deathFadeTimer = 0;
          } else if (prevState === "DEAD") {
            // Respawned by server: restore visibility & Boss shadow casters immediately
            rendered.deathFadeTimer = 0;
            rendered.rootNode.position.set(enemySnap.x, enemySnap.y, enemySnap.z);
            rendered.model.setVisible(true);
            if (rendered.isBoss && this.shadowGenerator && !rendered.bossShadowsRegistered) {
              for (const m of rendered.model.getShadowCasterMeshes()) {
                this.shadowGenerator.addShadowCaster(m);
              }
              rendered.bossShadowsRegistered = true;
            }
          }
        }
        if (rendered.isBoss && enemySnap.bossPhase !== prevPhase) {
          rendered.model.setPhaseTint?.(enemySnap.bossPhase);
          this.onBossPhaseTransition(enemySnap.bossPhase);
        }
      }
    }

    for (const [id, entry] of this.enemies.entries()) {
      if (!visibleEnemyIds.has(id)) {
        this.disposeRenderedEnemy(entry);
        this.enemies.delete(id);
      }
    }

    // 3. Server Loot Drops (stable dropId map, zero duplicates)
    const visibleLootIds = new Set<string>();
    const now = Date.now();
    for (const lootSnap of snapshot.lootDrops.values()) {
      if (lootSnap.dungeonInstanceId !== localDungeonInstanceId) continue;
      visibleLootIds.add(lootSnap.dropId);

      if (!this.lootDrops.has(lootSnap.dropId)) {
        const created = this.createRenderedLoot(lootSnap, now);
        if (created) {
          this.lootDrops.set(lootSnap.dropId, created);
        }
      }
    }

    for (const [dropId, entry] of this.lootDrops.entries()) {
      if (!visibleLootIds.has(dropId)) {
        entry.entity.dispose();
        this.lootDrops.delete(dropId);
      }
    }

    // 4. Server Dungeon Instance (Seal Gates + Exit Portal + HUD Snapshot)
    const dungeonSnap = localDungeonInstanceId
      ? snapshot.dungeons.get(localDungeonInstanceId) ?? null
      : null;
    this.syncDungeonVisuals(dungeonSnap, localDungeonInstanceId);
  }

  public update(dt: number, elapsedSeconds: number, localPlayerPos: Vector3): void {
    if (this.disposed) return;

    this.remotePlayers.update(dt, localPlayerPos, this.scene.activeCamera);

    const interp = Math.min(1, 14.0 * dt);
    const camera = this.scene.activeCamera;
    const monsterShadowCandidates: ShadowBudgetCandidate[] = [];

    for (const e of this.enemies.values()) {
      const cur = e.rootNode.position;
      const dx = e.targetPos.x - cur.x;
      const dy = e.targetPos.y - cur.y;
      const dz = e.targetPos.z - cur.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 6.0) {
        cur.copyFrom(e.targetPos);
      } else {
        cur.x += dx * interp;
        cur.y += dy * interp;
        cur.z += dz * interp;
      }

      const curRot = e.model.visualRoot.rotation.y;
      let dRot = e.targetRotY - curRot;
      while (dRot > Math.PI) dRot -= Math.PI * 2;
      while (dRot < -Math.PI) dRot += Math.PI * 2;
      e.model.visualRoot.rotation.y = curRot + dRot * interp;

      const pDist = Math.hypot(cur.x - localPlayerPos.x, cur.z - localPlayerPos.z);

      // Apply Task 019-C LOD & shadow budget to standard monsters; keep Boss full-quality!
      if (!e.isBoss) {
        const inFrustum = isRemoteCharacterInFrustum(
          camera,
          cur,
          DEFAULT_REMOTE_LOD_CONFIG.frustumRadiusMeters,
        );
        const nextTier = evaluateRemoteLODTier(e.lodTier, pDist, inFrustum, DEFAULT_REMOTE_LOD_CONFIG);
        if (nextTier !== e.lodTier) {
          e.lodTier = nextTier;
          const policy = getPolicyForRemoteLODTier(nextTier, DEFAULT_REMOTE_LOD_CONFIG);
          e.model.setLodVisible?.(policy.visible);
          e.model.setLodAnimationConfig?.(policy.animPaused, policy.animStepIntervalSec);
          this.monsterShadowBudget.markDirty();
        }
        const policy = getPolicyForRemoteLODTier(e.lodTier, DEFAULT_REMOTE_LOD_CONFIG);
        monsterShadowCandidates.push({
          id: e.id,
          distanceMeters: pDist,
          eligible: policy.shadowEligible && policy.visible && e.aiState !== "DEAD" && e.hp > 0,
          getMeshes: () => e.model.getShadowCasterMeshes(),
        });
      }

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) {
          e.model.setHitFlash(false);
        }
      }

      e.stateTimer += dt;
      const animSpeed = e.aiState === "CHASE" ? 4.5 : e.aiState === "PATROL" || e.aiState === "RETURN" ? 2.5 : 0;
      e.model.updateAnimation(e.aiState, dt, elapsedSeconds, animSpeed, e.stateTimer);

      const isDead = e.aiState === "DEAD" || e.hp <= 0;
      if (isDead) {
        e.deathFadeTimer += dt;
        const hideThreshold = e.isBoss ? 2.2 : 1.4;
        if (e.deathFadeTimer >= hideThreshold) {
          e.model.setVisible(false);
          if (e.isBoss && e.bossShadowsRegistered && this.shadowGenerator) {
            for (const m of e.model.getShadowCasterMeshes()) {
              this.shadowGenerator.removeShadowCaster(m);
            }
            e.bossShadowsRegistered = false;
          }
        }
      } else {
        e.model.setVisible(true);
      }

      if (e.isBoss) {
        // Boss uses top-center BossHPBar HUD
        e.healthBar.update(e.hp, e.maxHp, false);
      } else {
        const showBar =
          !isDead &&
          pDist <= 22 &&
          e.lodTier !== "CULLED" &&
          this.physics.hasLineOfSightXZ(localPlayerPos.x, localPlayerPos.z, cur.x, cur.z);
        e.healthBar.update(e.hp, e.maxHp, showBar);
      }
    }

    this.monsterShadowBudget.update(dt, monsterShadowCandidates);

    for (const loot of this.lootDrops.values()) {
      loot.entity.update(dt, elapsedSeconds);
    }

    // Tick Boss Telegraph AoE warning rings
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i]!;
      t.remainingSeconds -= dt;
      const ratio = Math.max(0, t.remainingSeconds / Math.max(0.1, t.totalSeconds));
      const pulse = 0.72 + Math.sin(elapsedSeconds * 16) * 0.24;
      t.mat.alpha = Math.min(0.88, (0.38 + (1 - ratio) * 0.45) * pulse);
      if (t.remainingSeconds <= 0) {
        for (const m of t.meshes) m.dispose();
        t.mat.dispose();
        this.telegraphs.splice(i, 1);
      }
    }

    // Tick server-confirmed visual Arcane Bolt projectiles
    for (let i = this.visualProjectiles.length - 1; i >= 0; i--) {
      const p = this.visualProjectiles[i]!;
      const step = p.speed * dt;
      p.mesh.position.x += p.dirX * step;
      p.mesh.position.z += p.dirZ * step;
      p.remainingDistance -= step;
      if (p.remainingDistance <= 0) {
        this.skillEffects.spawnArcaneBoltImpact(p.mesh.position);
        p.mesh.dispose();
        this.visualProjectiles.splice(i, 1);
      }
    }
  }

  public triggerServerSkillVfx(ev: ServerSkillCastEventDTO): void {
    if (this.disposed) return;
    const origin = new Vector3(ev.originX, Math.max(0, ev.originY - 1.1), ev.originZ);
    const yaw = Math.atan2(ev.dirX, ev.dirZ);

    if (ev.skillId === "skill_crescent_slash") {
      this.skillEffects.spawnCrescentSlash(origin, yaw, 3.5);
    } else if (ev.skillId === "skill_whirlwind") {
      this.skillEffects.spawnWhirlwind(origin, 4.0);
    } else if (ev.skillId === "skill_arcane_bolt") {
      const orb = this.skillEffects.createArcaneBoltMesh(new Vector3(ev.originX, ev.originY, ev.originZ));
      if (orb) {
        const dist =
          ev.targetX !== undefined && ev.targetZ !== undefined
            ? Math.max(1.0, Math.hypot(ev.targetX - ev.originX, ev.targetZ - ev.originZ))
            : 12.0;
        this.visualProjectiles.push({
          mesh: orb,
          dirX: ev.dirX,
          dirZ: ev.dirZ,
          speed: 18.0,
          remainingDistance: dist,
        });
      }
    }
  }

  public spawnServerBossTelegraph(ev: ServerBossTelegraphEventDTO): void {
    if (this.disposed) return;
    const mat = new StandardMaterial(`srvBossTeleMat_${ev.eventId}`, this.scene);
    const isEruption = ev.skillId === "skill_ancient_energy_eruption";
    const col = isEruption ? new Color3(0.95, 0.18, 0.48) : new Color3(1.0, 0.52, 0.14);
    mat.diffuseColor = col;
    mat.emissiveColor = col;
    mat.alpha = 0.52;
    mat.backFaceCulling = false;

    const meshes: Mesh[] = [];
    for (let i = 0; i < ev.zones.length; i++) {
      const z = ev.zones[i]!;
      const disc = MeshBuilder.CreateDisc(
        `srvBossTeleDisc_${ev.eventId}_${i}`,
        { radius: ev.radius, tessellation: 28 },
        this.scene,
      );
      disc.position = new Vector3(z.x, 0.08, z.z);
      disc.rotation.x = Math.PI / 2;
      disc.material = mat;
      disc.isPickable = false;
      meshes.push(disc);
    }

    this.telegraphs.push({
      meshes,
      mat,
      remainingSeconds: Math.max(0.25, ev.telegraphSeconds),
      totalSeconds: Math.max(0.25, ev.telegraphSeconds),
    });

    for (const e of this.enemies.values()) {
      if (e.isBoss && !e.disposed) {
        e.model.triggerActionAnimation?.(isEruption ? "SKILL" : "HEAVY_ATTACK");
      }
    }
  }

  public triggerEnemyHitFlash(enemyId: string): void {
    const e = this.enemies.get(enemyId);
    if (!e) return;
    e.hitFlashTimer = 0.16;
    e.model.setHitFlash(true);
  }

  public findNearestLoot(playerX: number, playerZ: number): NearbyLootInfo | null {
    let best: { readonly drop: RenderedServerLoot; readonly dist: number } | null = null;
    for (const drop of this.lootDrops.values()) {
      const pos = drop.entity.getPosition();
      const d = Math.hypot(pos.x - playerX, pos.z - playerZ);
      if (d <= 4.0 && (!best || d < best.dist)) {
        best = { drop, dist: d };
      }
    }
    return best ? best.drop.entity.toNearbyInfo(best.dist) : null;
  }

  public findNearestTargetEnemy(playerPos: Vector3): EnemyTargetSnapshot | null {
    let best: { readonly enemy: RenderedServerEnemy; readonly dist: number } | null = null;
    for (const e of this.enemies.values()) {
      if (e.aiState === "DEAD" || e.hp <= 0) continue;
      const d = Math.hypot(e.rootNode.position.x - playerPos.x, e.rootNode.position.z - playerPos.z);
      if (d <= 18 && (!best || d < best.dist)) {
        best = { enemy: e, dist: d };
      }
    }
    if (!best) return null;
    const e = best.enemy;
    return {
      id: e.id,
      name: e.name,
      type: e.preset === "skeleton_guard" ? "UNDEAD" : e.preset.includes("guardian") ? "CONSTRUCT" : "BEAST",
      currentHp: e.hp,
      maxHp: e.maxHp,
      aiState: e.aiState,
      distance: best.dist,
      position: {
        x: e.rootNode.position.x,
        y: e.rootNode.position.y,
        z: e.rootNode.position.z,
      },
    };
  }

  public getRenderedEnemyCount(): number {
    return this.enemies.size;
  }

  public getRenderedLootCount(): number {
    return this.lootDrops.size;
  }

  public getRenderedEnemyIds(): string[] {
    return [...this.enemies.keys()];
  }

  public getRenderedLootIds(): string[] {
    return [...this.lootDrops.keys()];
  }

  public getEnemyAssetDiagnostics(): readonly ServerEnemyAssetDiagnosticsEntry[] {
    const out: ServerEnemyAssetDiagnosticsEntry[] = [];
    for (const e of this.enemies.values()) {
      if (e.disposed) continue;
      const gltf = e.model instanceof GltfEnemyModel ? e.model : null;
      out.push({
        id: e.id,
        name: e.name,
        preset: e.preset,
        isBoss: e.isBoss,
        modelType: e.model.modelType,
        assetId: e.loadedAssetId,
        lodTier: e.lodTier,
        hp: e.hp,
        maxHp: e.maxHp,
        aiState: e.aiState,
        bossPhase: e.bossPhase,
        activeAnimState: gltf?.getActiveAnimState() ?? null,
        activeClip: gltf?.getActiveClipName() ?? null,
        auraKind: gltf?.getAuraKind() ?? "none",
        auraVisible: gltf?.isAuraVisible() ?? false,
        skeletonCount: gltf?.getSkeletonCount() ?? 0,
        visible: gltf ? gltf.isModelVisible() : e.aiState !== "DEAD",
      });
    }
    return out;
  }

  public isNearExitPortal(playerPos: Vector3): boolean {
    if (!this.lastDungeonSnapshot?.bossDefeated) return false;
    const p = AETHELGARD_DUNGEON_CONFIG.exitPortalPosition;
    return Math.hypot(playerPos.x - p.x, playerPos.z - p.z) <= AETHELGARD_DUNGEON_CONFIG.exitPortalRadius;
  }

  public buildAuthoritativeDungeonHUDState(
    playerPos: Vector3,
    modals: {
      readonly entryPanelOpen: boolean;
      readonly exitConfirmOpen: boolean;
      readonly resultModalOpen: boolean;
    },
  ): DungeonHUDState {
    const snap = this.lastDungeonSnapshot;
    const cfg = AETHELGARD_DUNGEON_CONFIG;
    const isInDungeon = Boolean(snap && this.activeDungeonInstanceId);

    const bossEntry = [...this.enemies.values()].find((e) => e.isBoss);
    const waveEnemies = [...this.enemies.values()].filter((e) => !e.isBoss);
    const aliveWave = waveEnemies.filter((e) => e.aiState !== "DEAD" && e.hp > 0).length;

    const unlockedGateIds: string[] = [];
    if (snap?.gateSanctuaryOpen) unlockedGateIds.push("dungeon_gate_sanctuary");
    if (snap?.gateBossOpen) unlockedGateIds.push("dungeon_gate_boss");

    const bossPhaseCfg =
      ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.phases.find((p) => p.phase === (snap?.bossPhase ?? 1)) ??
      ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.phases[0]!;

    const area =
      cfg.areas.find((a) => playerPos.z >= a.minZ && playerPos.z <= a.maxZ) ?? cfg.areas[0]!;

    return {
      isInDungeon,
      instanceId: snap?.instanceId ?? null,
      dungeonId: cfg.id,
      dungeonName: cfg.name,
      dungeonSubtitle: cfg.subtitle,
      recommendedLevel: cfg.recommendedLevel,
      state: !isInDungeon
        ? "IDLE"
        : snap?.state === "COMPLETED"
          ? "COMPLETED"
          : snap?.state === "FAILED"
            ? "FAILED"
            : "ACTIVE",
      currentAreaName: isInDungeon ? area.name : "Sanctuary Plaza",
      currentAreaIndex: isInDungeon ? area.areaIndex : 0,
      elapsedSeconds: 0,
      timeLimitSeconds: cfg.timeLimitSeconds,
      remainingSeconds: cfg.timeLimitSeconds,
      objectives: isInDungeon
        ? [
            {
              id: "srv_obj_waves",
              label: `Tiêu diệt 3 đợt quái canh gác (Server)`,
              current: snap?.wavesCleared ?? 0,
              target: snap?.totalWaves ?? 3,
              completed: (snap?.wavesCleared ?? 0) >= (snap?.totalWaves ?? 3),
              active: (snap?.wavesCleared ?? 0) < (snap?.totalWaves ?? 3),
            },
            {
              id: "srv_obj_boss",
              label: "Đánh bại ANCIENT RUIN GUARDIAN",
              current: snap?.bossDefeated ? 1 : 0,
              target: 1,
              completed: Boolean(snap?.bossDefeated),
              active: (snap?.wavesCleared ?? 0) >= (snap?.totalWaves ?? 3) && !snap?.bossDefeated,
            },
          ]
        : [],
      wave: {
        currentWave: snap?.currentWave ?? 0,
        totalWaves: snap?.totalWaves ?? 3,
        waveTitle: isInDungeon ? `Đợt ${snap?.currentWave ?? 1}/${snap?.totalWaves ?? 3} (Server)` : "",
        enemiesRemaining: aliveWave,
        enemiesTotal: Math.max(aliveWave, waveEnemies.length),
        allWavesCleared: Boolean(snap && snap.wavesCleared >= snap.totalWaves),
        unlockedGateIds,
      },
      boss:
        isInDungeon && (bossEntry || (snap && snap.bossHp > 0))
          ? {
              id: bossEntry?.id ?? ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.id,
              name: ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.name,
              title: ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.title,
              level: ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.level,
              currentHp: snap?.bossHp ?? bossEntry?.hp ?? 0,
              maxHp: snap?.bossMaxHp ?? bossEntry?.maxHp ?? 600,
              hpRatio: (snap?.bossHp ?? 0) / Math.max(1, snap?.bossMaxHp ?? 600),
              phase: snap?.bossPhase ?? 1,
              phaseTitle: bossPhaseCfg.title,
              phaseAccentColor: bossPhaseCfg.accentColor,
              fsmState: snap?.bossDefeated
                ? "DEAD"
                : this.telegraphs.length > 0
                  ? "TELEGRAPHING"
                  : bossEntry?.aiState === "ATTACK"
                    ? "MELEE_ATTACK"
                    : bossEntry?.aiState === "CHASE"
                      ? "CHASE"
                      : "IDLE",
              isDead: Boolean(snap?.bossDefeated),
              activeSkillCast: this.telegraphs[0]
                ? {
                    skillName: "Boss Skill Telegraph!",
                    progressRatio: Math.max(
                      0,
                      Math.min(
                        1,
                        1 -
                          this.telegraphs[0].remainingSeconds /
                            Math.max(0.1, this.telegraphs[0].totalSeconds),
                      ),
                    ),
                    remainingSeconds: Math.max(0, this.telegraphs[0].remainingSeconds),
                  }
                : null,
            }
          : null,
      bossPhaseNotification:
        this.bossPhaseBanner && Date.now() - this.bossPhaseBanner.timestamp < 4200
          ? this.bossPhaseBanner
          : null,
      rewards: snap?.bossDefeated
        ? {
            exp: cfg.rewards.exp,
            gold: cfg.rewards.gold,
            items: cfg.rewards.items.map((it) => {
              const def = this.itemDb.getItem(it.itemId);
              return {
                itemId: it.itemId,
                name: def?.name ?? it.itemId,
                icon: def?.icon ?? "✦",
                rarity: def?.rarity ?? "RARE",
                quantity: it.quantity,
              };
            }),
            claimed: Boolean(snap.rewardClaimed),
            claimError: null,
          }
        : null,
      entryPanelOpen: modals.entryPanelOpen,
      exitConfirmOpen: modals.exitConfirmOpen,
      resultModalOpen: modals.resultModalOpen,
      exitPortalActive: Boolean(snap?.bossDefeated),
      nearExitPortal: this.isNearExitPortal(playerPos),
      failReason: null,
      feedbackMessage: null,
      feedbackIsError: false,
    };
  }

  /**
   * Disposes 100% of dynamic server-rendered entities (enemies, loot, remote players,
   * dungeon gates, telegraphs, exit portal, visual projectiles) while preserving shared
   * palettes so repeated disconnect/reconnect cycles leak 0 meshes and 0 materials.
   */
  public clearAllDynamicEntities(): void {
    this.remotePlayers.clearPlayers();
    this.monsterShadowBudget.revokeAll();
    for (const e of this.enemies.values()) {
      this.disposeRenderedEnemy(e);
    }
    this.enemies.clear();

    for (const l of this.lootDrops.values()) {
      l.entity.dispose();
    }
    this.lootDrops.clear();

    this.clearDungeonVisuals();
    for (const p of this.visualProjectiles) {
      p.mesh.dispose();
    }
    this.visualProjectiles.length = 0;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearAllDynamicEntities();
    this.enemyPalette.dispose();
    this.lootPalette.dispose();
  }

  private createRenderedEnemy(snap: AuthoritativeEnemySnapshot): RenderedServerEnemy {
    const cfg = buildRenderConfigForServerEnemy(snap);
    const rootNode = new TransformNode(`srvEnemyRoot_${snap.id}`, this.scene);
    rootNode.position = new Vector3(snap.x, snap.y, snap.z);

    const model = createEnemyModel(this.scene, cfg, rootNode, this.enemyPalette);
    model.visualRoot.rotation.y = snap.rotY;
    if (snap.isBoss) {
      model.setPhaseTint?.(snap.bossPhase);
    }
    if (snap.aiState === "DEAD" || snap.hp <= 0) {
      model.setVisible(false);
    }
    let bossShadowsRegistered = false;
    if (snap.isBoss && this.shadowGenerator && snap.aiState !== "DEAD" && snap.hp > 0) {
      for (const m of model.getShadowCasterMeshes()) {
        this.shadowGenerator.addShadowCaster(m);
      }
      bossShadowsRegistered = true;
    }

    const healthBar = new EnemyHealthBar(
      this.scene,
      `srv_${snap.id}`,
      snap.name,
      cfg.visual.healthBarHeight,
      rootNode,
    );

    const entry: RenderedServerEnemy = {
      id: snap.id,
      preset: snap.preset,
      name: snap.name,
      isBoss: snap.isBoss,
      rootNode,
      model,
      loadedAssetId: null,
      lodTier: "NEAR",
      healthBar,
      targetPos: new Vector3(snap.x, snap.y, snap.z),
      targetRotY: snap.rotY,
      hp: snap.hp,
      maxHp: snap.maxHp,
      aiState: snap.aiState as EnemyAIState,
      bossPhase: snap.bossPhase,
      hitFlashTimer: 0,
      deathFadeTimer: snap.aiState === "DEAD" ? 3.0 : 0,
      stateTimer: 0,
      disposed: false,
      bossShadowsRegistered,
    };

    this.upgradeRenderedEnemyToGltfAsync(entry);
    this.monsterShadowBudget.markDirty();
    return entry;
  }

  private upgradeRenderedEnemyToGltfAsync(entry: RenderedServerEnemy): void {
    if (!this.assetLoader) return;
    const assetId = ENEMY_PRESET_ASSET_IDS[entry.preset];
    if (!assetId || !this.assetLoader.registry.has(assetId)) return;

    const auraKind =
      entry.isBoss || entry.preset === "ancient_ruin_guardian_boss"
        ? "boss"
        : entry.preset === "ancient_guardian_elite"
          ? "elite"
          : "none";
    const variantTint =
      entry.preset === "dungeon_wolf"
        ? { r: 0.28, g: 0.14, b: 0.42, alpha: 0.2 }
        : undefined;

    void GltfEnemyModel.create(this.assetLoader, {
      assetId,
      auraKind,
      variantTint,
    })
      .then((gltfModel) => {
        if (this.disposed || entry.disposed || this.enemies.get(entry.id) !== entry) {
          gltfModel.dispose();
          return;
        }
        if (gltfModel.handle.isFallback) {
          gltfModel.dispose();
          return;
        }

        const prevYaw = entry.model.visualRoot.rotation.y;
        const isDead = entry.aiState === "DEAD" || entry.hp <= 0;
        const hideCorpse = isDead && entry.deathFadeTimer >= (entry.isBoss ? 2.2 : 1.4);

        if (entry.isBoss && this.shadowGenerator) {
          for (const m of entry.model.getShadowCasterMeshes()) {
            this.shadowGenerator.removeShadowCaster(m);
          }
        }
        entry.model.dispose();

        entry.model = gltfModel;
        entry.loadedAssetId = assetId;
        gltfModel.visualRoot.parent = entry.rootNode;
        gltfModel.visualRoot.rotation.y = prevYaw;

        if (entry.isBoss) {
          gltfModel.setPhaseTint(entry.bossPhase);
          if (this.shadowGenerator && !isDead) {
            for (const m of gltfModel.getShadowCasterMeshes()) {
              this.shadowGenerator.addShadowCaster(m);
            }
            entry.bossShadowsRegistered = true;
          } else {
            entry.bossShadowsRegistered = false;
          }
        } else {
          const policy = getPolicyForRemoteLODTier(entry.lodTier, DEFAULT_REMOTE_LOD_CONFIG);
          gltfModel.setLodVisible(policy.visible);
          gltfModel.setLodAnimationConfig(policy.animPaused, policy.animStepIntervalSec);
          this.monsterShadowBudget.refreshPlayerMeshes(entry.id, gltfModel.getShadowCasterMeshes());
          this.monsterShadowBudget.markDirty();
        }

        if (entry.hitFlashTimer > 0) {
          gltfModel.setHitFlash(true);
        }
        gltfModel.setVisible(!hideCorpse);
        gltfModel.updateAnimation(entry.aiState, 0, 0, 0, entry.stateTimer);
      })
      .catch((err) => {
        console.warn(`[worldStateRenderer] GLB upgrade failed for "${entry.id}", keeping fallback:`, err);
      });
  }

  private disposeRenderedEnemy(e: RenderedServerEnemy): void {
    if (e.disposed) return;
    e.disposed = true;
    this.monsterShadowBudget.removePlayer(e.id);
    if (e.isBoss && this.shadowGenerator) {
      for (const m of e.model.getShadowCasterMeshes()) {
        this.shadowGenerator.removeShadowCaster(m);
      }
    }
    e.healthBar.dispose();
    e.model.dispose();
    e.rootNode.dispose();
  }

  private createRenderedLoot(snap: AuthoritativeLootSnapshot, nowMs: number): RenderedServerLoot | null {
    const itemDef = this.itemDb.getItem(snap.itemId) ?? {
      id: snap.itemId,
      name: snap.itemName,
      description: "Vật phẩm rơi từ máy chủ.",
      type: "MATERIAL" as const,
      rarity: "COMMON" as const,
      icon: "✦",
      stackable: true,
      maxStack: 99,
      sellValue: 1,
    };
    const remainSec = Math.max(5, Math.ceil((snap.expiresAt - nowMs) / 1000));
    const groundY = this.physics.getSurfaceHeightForCamera(snap.x, snap.z);
    const entity = new LootDropEntity(
      this.scene,
      snap.dropId,
      itemDef,
      snap.quantity,
      new Vector3(snap.x, groundY, snap.z),
      this.lootPalette,
      remainSec,
    );
    return {
      dropId: snap.dropId,
      entity,
      ownerCharacterId: snap.ownerCharacterId,
      expiresAt: snap.expiresAt,
    };
  }

  private syncDungeonVisuals(
    snap: AuthoritativeDungeonSnapshot | null,
    dungeonInstanceId: string,
  ): void {
    this.lastDungeonSnapshot = snap;
    if (!dungeonInstanceId || !snap) {
      if (this.activeDungeonInstanceId) {
        this.clearDungeonVisuals();
      }
      return;
    }

    if (this.activeDungeonInstanceId !== dungeonInstanceId) {
      this.clearDungeonVisuals();
      this.activeDungeonInstanceId = dungeonInstanceId;
      this.lastBossPhaseNotified = 1;
      for (const gateCfg of AETHELGARD_DUNGEON_CONFIG.gates) {
        const open =
          (gateCfg.id === "dungeon_gate_sanctuary" && snap.gateSanctuaryOpen) ||
          (gateCfg.id === "dungeon_gate_boss" && snap.gateBossOpen);
        if (!open) {
          this.spawnSealGate(gateCfg.id, gateCfg.z, gateCfg.halfWidth, gateCfg.height, gateCfg.accentRgb);
        }
      }
    }

    if (snap.gateSanctuaryOpen && this.sealGates.has("dungeon_gate_sanctuary")) {
      this.removeSealGate("dungeon_gate_sanctuary");
    }
    if (snap.gateBossOpen && this.sealGates.has("dungeon_gate_boss")) {
      this.removeSealGate("dungeon_gate_boss");
    }
    if (snap.bossDefeated && this.exitPortalMeshes.length === 0) {
      this.spawnExitPortal();
    }
  }

  private spawnSealGate(
    id: string,
    z: number,
    halfWidth: number,
    height: number,
    rgb: readonly [number, number, number],
  ): void {
    if (this.sealGates.has(id)) return;
    const mat = new StandardMaterial(`srvGateMat_${id}`, this.scene);
    mat.diffuseColor = new Color3(rgb[0], rgb[1], rgb[2]);
    mat.emissiveColor = new Color3(rgb[0] * 0.85, rgb[1] * 0.85, rgb[2] * 0.85);
    mat.alpha = 0.42;
    mat.backFaceCulling = false;

    const mesh = MeshBuilder.CreateBox(
      `srvGateMesh_${id}`,
      { width: halfWidth * 2, height, depth: 0.6 },
      this.scene,
    );
    mesh.position = new Vector3(0, height / 2, z);
    mesh.material = mat;
    mesh.isPickable = false;

    this.physics.addBoxCollider({
      id,
      minX: -halfWidth,
      maxX: halfWidth,
      minZ: z - 0.7,
      maxZ: z + 0.7,
      maxY: height + 0.5,
    });
    this.sealGates.set(id, { mesh, mat });
  }

  private removeSealGate(id: string): void {
    const entry = this.sealGates.get(id);
    if (!entry) return;
    entry.mesh.dispose();
    entry.mat.dispose();
    this.sealGates.delete(id);
    this.physics.removeBoxCollider(id);
  }

  private spawnExitPortal(): void {
    const pos = AETHELGARD_DUNGEON_CONFIG.exitPortalPosition;
    const mat = new StandardMaterial("srvDungeonExitPortalMat", this.scene);
    mat.diffuseColor = new Color3(0.25, 0.9, 1.0);
    mat.emissiveColor = new Color3(0.2, 0.85, 1.0);
    mat.alpha = 0.78;
    mat.backFaceCulling = false;

    const ring = MeshBuilder.CreateTorus(
      "srvDungeonExitPortalRing",
      { diameter: 4.8, thickness: 0.25, tessellation: 32 },
      this.scene,
    );
    ring.position = new Vector3(pos.x, 2.5, pos.z);
    ring.rotation.x = Math.PI / 2;
    ring.material = mat;
    ring.isPickable = false;

    this.exitPortalMeshes.push(ring);
    this.exitPortalMats.push(mat);
  }

  private clearDungeonVisuals(): void {
    for (const id of [...this.sealGates.keys()]) {
      this.removeSealGate(id);
    }
    for (const t of this.telegraphs) {
      for (const m of t.meshes) m.dispose();
      t.mat.dispose();
    }
    this.telegraphs.length = 0;
    for (const m of this.exitPortalMeshes) m.dispose();
    for (const mat of this.exitPortalMats) mat.dispose();
    this.exitPortalMeshes = [];
    this.exitPortalMats = [];
    this.activeDungeonInstanceId = "";
    this.lastDungeonSnapshot = null;
    this.bossPhaseBanner = null;
  }

  private onBossPhaseTransition(phase: 1 | 2 | 3): void {
    if (phase <= this.lastBossPhaseNotified) return;
    this.lastBossPhaseNotified = phase;
    const cfg = ANCIENT_RUIN_GUARDIAN_BOSS_CONFIG.phases.find((p) => p.phase === phase);
    if (!cfg) return;
    this.bossPhaseBanner = {
      phase,
      title: cfg.title,
      subtitle: cfg.subtitle,
      accentColor: cfg.accentColor,
      timestamp: Date.now(),
    };
  }
}
