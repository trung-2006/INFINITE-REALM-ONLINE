import type {
  ComputedFinalStatsDTO,
  EnemyAIStateDTO,
  MovementAnimState,
  PersistedBaseStatsDTO,
} from "@infinite-realm/shared";
import type { SimEnemySpec } from "../config/WorldSimulationConfig.js";
import type { NormalizedMoveInput } from "../validation/MovementValidator.js";
import type { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";

export interface SimPlayer {
  readonly sessionId: string;
  readonly userId: string;
  readonly characterId: string;
  readonly authenticated: boolean;
  name: string;
  mapId: string;
  zoneId: string;
  instanceKey: string;
  dungeonInstanceId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  grounded: boolean;
  animState: MovementAnimState;
  baseStats: PersistedBaseStatsDTO;
  equippedItemIds: string[];
  equippedSlots: string;
  finalStats: ComputedFinalStatsDTO;
  hp: number;
  mp: number;
  level: number;
  exp: number;
  attributePoints: number;
  gold: number;
  isDead: boolean;
  /** Task 020-D-PRE: Authoritative death & respawn countdown timestamps (ms). */
  diedAt: number | null;
  respawnAt: number | null;
  dungeonFailedOnDeath: boolean;
  /** Task 020-D-PRE: Timestamp (ms) of last damage dealt OR taken for 8s OOC HP regen timer. */
  lastCombatAt: number;
  /** Fractional HP regen accumulator for dt-independent 2% Max HP / s ticks. */
  hpRegenCarry: number;
  isRegeneratingHp: boolean;
  regenPersistTimer: number;
  lastSyncedHp: number;
  lastSyncedMp: number;
  lastSyncedRegen: boolean;
  lastResourceSyncAt: number;
  /** Task 020-D-PRE-HF1: Monotonic counter incremented on every authoritative HP/MP mutation. */
  resourceRevision: number;
  attackCooldownRemaining: number;
  skillCooldowns: Record<1 | 2 | 3 | 4, number>;
  unlockedSkillIds: string[];
  battleFocusRemaining: number;
  /** Task 020-E-HF1: Hidden Floor Boss Raid effective stat multiplier (1.0 outside Raid / at 10 players). */
  effectiveStatMultiplier: number;
  isSpectator?: boolean;
  lastRaidActiveAt?: number;
  lastProcessedSeq: number;
  pendingInput: NormalizedMoveInput | null;
  jumpQueued: boolean;
  checkpointTimer: number;
  joinedAt: number;
  disconnected: boolean;
}

export interface SimEnemy {
  readonly id: string;
  readonly spec: SimEnemySpec;
  readonly dungeonInstanceId: string;
  readonly waveNumber: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  aiState: EnemyAIStateDTO;
  targetSessionId: string | null;
  attackCooldownRemaining: number;
  hurtTimer: number;
  respawnTimer: number;
  patrolTimer: number;
  patrolTargetX: number;
  patrolTargetZ: number;
  deathCycle: number;
  bossPhase: 1 | 2 | 3;
  bossSkillCooldowns: Record<string, number>;
  activeSkillId: string;
  /** Task 020-E-HF1: Monster telegraph windup & counter-attack vulnerability window. */
  telegraphWindupRemaining?: number;
  telegraphCooldownRemaining?: number;
  vulnerableRemaining?: number;
}

export interface SimLootDrop {
  readonly dropId: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly quantity: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ownerCharacterId: string;
  readonly dungeonInstanceId: string;
  readonly createdAt: number;
  readonly ownerLockUntil: number;
  readonly expiresAt: number;
  claimed: boolean;
}

export interface SimProjectile {
  readonly id: string;
  readonly casterSessionId: string;
  readonly skillId: string;
  readonly dungeonInstanceId: string;
  x: number;
  y: number;
  z: number;
  readonly dirX: number;
  readonly dirZ: number;
  readonly speed: number;
  readonly maxRange: number;
  traveled: number;
  readonly damageMultiplier: number;
  readonly targetEnemyId?: string;
}

export interface SimBossTelegraph {
  readonly id: string;
  readonly dungeonInstanceId: string;
  readonly bossId: string;
  readonly skillId: string;
  readonly skillName: string;
  readonly damage: number;
  readonly radius: number;
  readonly zones: readonly { readonly x: number; readonly z: number }[];
  remainingSeconds: number;
}

export interface SimDungeonInstance {
  readonly instanceId: string;
  readonly dungeonId: string;
  readonly partyId: string | null;
  readonly ownerCharacterId: string;
  readonly ownerSessionId: string;
  readonly ownerAuthenticated: boolean;
  /** Allowed party characterIds (null for solo runs); non-party players cannot join */
  readonly allowedCharacterIds: Set<string>;
  readonly participantSessionIds: Set<string>;
  readonly participantCharacterIds: Set<string>;
  /**
   * Maps each authenticated participant characterId -> unique PostgreSQL DungeonCompletion.instanceId.
   * For solo runs this equals `instanceId`; for party runs `${instanceId}:${charId.slice(0,8)}`
   * so every eligible party member gets an independent, double-claim-protected DB completion row!
   */
  readonly participantCompletionIds: Map<string, string>;
  readonly physics: ServerPhysicsWorld;
  state: "ACTIVE" | "COMPLETED" | "FAILED";
  joinLocked: boolean;
  currentWave: number;
  wavesCleared: number;
  readonly totalWaves: number;
  gateSanctuaryOpen: boolean;
  gateBossOpen: boolean;
  bossSpawned: boolean;
  bossDefeated: boolean;
  bossPhaseHistory?: number[];
  rewardClaimed: boolean;
  readonly startedAt: number;
}
