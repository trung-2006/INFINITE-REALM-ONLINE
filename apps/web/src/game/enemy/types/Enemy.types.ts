import type { AbstractMesh, AnimationGroup, TransformNode } from "@babylonjs/core";
import type { ZoneBounds, ZoneId } from "../../world/config/ZoneConfig";

export type EnemyType = "BEAST" | "UNDEAD" | "CONSTRUCT" | "SPIRIT";

export type EnemyAIState =
  | "IDLE"
  | "PATROL"
  | "CHASE"
  | "ATTACK"
  | "HURT"
  | "DEAD"
  | "RETURN";

export type EnemyVisualPreset =
  | "forest_wolf"
  | "dungeon_wolf"
  | "skeleton_guard"
  | "ancient_guardian_elite"
  | "ancient_ruin_guardian_boss";

export interface EnemyVisualConfig {
  readonly preset: EnemyVisualPreset;
  readonly scale: number;
  readonly healthBarHeight: number;
  /** Optional future GLB/GLTF asset path when production models replace procedural meshes. */
  readonly gltfAssetPath?: string;
}

export interface EnemyConfig {
  readonly id: string;
  readonly mapId: string;
  readonly zoneId: ZoneId;
  readonly name: string;
  readonly type: EnemyType;
  readonly spawnPosition: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly rotationY: number;
  readonly maxHp: number;
  readonly damage: number;
  readonly expReward: number;
  readonly walkSpeed: number;
  readonly runSpeed: number;
  readonly detectionRange: number;
  readonly attackRange: number;
  readonly attackCooldown: number;
  readonly returnDistance: number;
  readonly patrolRadius: number;
  readonly respawnSeconds: number;
  readonly colliderRadius: number;
  /** Restricts enemy movement inside valid outdoor bounds so enemies never enter safe city walls. */
  readonly territoryBounds: ZoneBounds;
  readonly visual: EnemyVisualConfig;
  /** When true, external controller (e.g. BossAI) drives position, rotation, and attacks. */
  readonly useExternalAI?: boolean;
  /** When true (dungeon instances), slain enemies do not auto-respawn via EnemySpawner. */
  readonly disableRespawn?: boolean;
  /** Marks a dungeon boss entity (displays dedicated Boss HP Bar instead of standard target bar). */
  readonly isBoss?: boolean;
}

/**
 * Visual abstraction for Enemy 3D models.
 * Allows swapping procedural geometry for rigged GLB/GLTF models without touching EnemyManager or AI.
 */
export interface IEnemyModel {
  readonly modelType: "procedural" | "gltf";
  readonly visualRoot: TransformNode;
  readonly animationGroups?: Map<string, AnimationGroup>;
  updateAnimation(
    state: EnemyAIState,
    dt: number,
    elapsedSeconds: number,
    moveSpeed: number,
    stateTimer: number,
  ): void;
  setHitFlash(active: boolean): void;
  setVisible(visible: boolean): void;
  /** Optional Boss phase glow shift (Phase 1 blue-cyan, Phase 2 amber-orange, Phase 3 crimson-violet). */
  setPhaseTint?(phase: 1 | 2 | 3): void;
  /** Optional one-shot combat/boss action clip (HEAVY_ATTACK, SKILL, PHASE_2, PHASE_3). */
  triggerActionAnimation?(action: "HEAVY_ATTACK" | "SKILL" | "PHASE_2" | "PHASE_3"): void;
  /** Optional LOD animation throttling/pause hook (Task 019-C). */
  setLodAnimationConfig?(paused: boolean, stepIntervalSec: number): void;
  /** Optional LOD visibility toggle hook (Task 019-C). */
  setLodVisible?(visible: boolean): void;
  getShadowCasterMeshes(): AbstractMesh[];
  dispose(): void;
}

export interface EnemyTargetSnapshot {
  readonly id: string;
  readonly name: string;
  readonly type: EnemyType;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly aiState: EnemyAIState;
  readonly distance: number;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
}

/**
 * Client-side seam ready for future server-authoritative Colyseus enemy synchronization.
 * In Task 007 enemies execute strictly client-side.
 */
export interface IEnemyNetworkSyncAdapter {
  readonly mode: "client-prototype" | "server-authoritative";
  onEnemyDamaged?(enemyId: string, damage: number, remainingHp: number): void;
  onEnemyDied?(enemyId: string): void;
  onEnemyRespawned?(enemyId: string): void;
}
