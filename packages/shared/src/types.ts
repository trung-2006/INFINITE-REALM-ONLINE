export interface HealthResponse {
  status: "ok";
  service: string;
  timestamp: string;
}

export interface InfoResponse {
  name: string;
  service: string;
  version: string;
  environment: string;
  protocolVersion: string;
  timestamp: string;
  endpoints: {
    health: string;
    info: string;
  };
}

export interface PlayerStateDTO {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  joinedAt: number;
}

export interface WorldRoomOptions {
  name?: string;
  token?: string;
  characterId?: string;
}

// ==========================================
// Task 015 — Authoritative Multiplayer Protocol DTOs
// ==========================================

export type MovementAnimState = "IDLE" | "WALK" | "RUN" | "JUMP" | "FALL";

export type EnemyAIStateDTO =
  | "IDLE"
  | "PATROL"
  | "CHASE"
  | "ATTACK"
  | "HURT"
  | "DEAD"
  | "RETURN";

export interface ClientMoveInputPayload {
  readonly seq: number;
  readonly timestamp: number;
  /** Desired world-space normalized horizontal move direction X (-1..1). */
  readonly moveX: number;
  /** Desired world-space normalized horizontal move direction Z (-1..1). */
  readonly moveZ: number;
  readonly sprint: boolean;
  readonly jump: boolean;
  /** Facing yaw in radians (used for attack/skill direction when standing still). */
  readonly facingYaw?: number;
}

export interface ClientAttackIntentPayload {
  readonly seq: number;
  readonly timestamp: number;
  readonly facingYaw: number;
  readonly targetEnemyId?: string;
}

export interface ClientSkillIntentPayload {
  readonly seq: number;
  readonly timestamp: number;
  readonly slot: 1 | 2 | 3 | 4;
  readonly facingYaw: number;
  readonly targetEnemyId?: string;
}

export interface ClientLootPickupPayload {
  readonly dropId: string;
}

export interface ClientNpcInteractPayload {
  readonly npcId: string;
}

export interface ClientDungeonEnterPayload {
  readonly dungeonId: string;
}

export interface ServerCombatHitEventDTO {
  readonly eventId: string;
  readonly attackerId: string;
  readonly attackerType: "PLAYER" | "ENEMY" | "BOSS";
  readonly targetId: string;
  readonly targetType: "PLAYER" | "ENEMY";
  readonly damage: number;
  readonly isCritical: boolean;
  readonly remainingHp: number;
  readonly maxHp: number;
  readonly skillId?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly timestamp: number;
}

export interface ServerSkillCastEventDTO {
  readonly eventId: string;
  readonly casterId: string;
  readonly skillId: string;
  readonly slot: 1 | 2 | 3 | 4;
  readonly originX: number;
  readonly originY: number;
  readonly originZ: number;
  readonly dirX: number;
  readonly dirZ: number;
  readonly targetX?: number;
  readonly targetZ?: number;
  readonly timestamp: number;
}

export interface ServerBossTelegraphEventDTO {
  readonly eventId: string;
  readonly dungeonInstanceId: string;
  readonly bossId: string;
  readonly skillId: string;
  readonly skillName: string;
  readonly radius: number;
  readonly telegraphSeconds: number;
  readonly zones: readonly { readonly x: number; readonly z: number }[];
  readonly timestamp: number;
}

export interface ServerRejectEventDTO {
  readonly code: string;
  readonly message: string;
  readonly seq?: number;
  readonly timestamp: number;
}

export interface RealtimeStatusResponse {
  status: "ok";
  service: string;
  room: string;
  rooms: number;
  clients: number;
  timestamp: string;
}

export interface ApiErrorResponse {
  error: string;
  message: string;
  timestamp: string;
}


// ==========================================
// Task 014 — Account, Character & Persistence DTOs
// ==========================================

export type EquipmentSlotDTO =
  | "WEAPON"
  | "HELMET"
  | "CHEST"
  | "GLOVES"
  | "BOOTS"
  | "ACCESSORY";

export type QuestStateDTO = "LOCKED" | "AVAILABLE" | "ACTIVE" | "COMPLETED" | "CLAIMED";

export interface AuthUserDTO {
  readonly id: string;
  readonly email: string;
  readonly username: string;
  readonly status: "ACTIVE" | "SUSPENDED" | "BANNED";
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
}

export interface AuthSessionResponse {
  readonly token: string;
  readonly expiresAt: string;
  readonly user: AuthUserDTO;
}

export interface CharacterSummaryDTO {
  readonly id: string;
  readonly name: string;
  readonly className: string;
  readonly level: number;
  readonly zoneId: string;
  readonly mapId: string;
  readonly gold: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PersistedBaseStatsDTO {
  readonly str: number;
  readonly vit: number;
  readonly agi: number;
  readonly dex: number;
  readonly currentHp: number;
  readonly currentMp: number;
}

export interface ComputedFinalStatsDTO {
  readonly totalStr: number;
  readonly totalVit: number;
  readonly totalAgi: number;
  readonly totalDex: number;
  readonly maxHp: number;
  readonly maxMp: number;
  readonly attackDamage: number;
  readonly defense: number;
  readonly attackCooldown: number;
  readonly critChance: number;
  readonly critMultiplier: number;
}

export interface PersistedProgressionDTO {
  readonly level: number;
  readonly exp: number;
  readonly expRequired: number;
  readonly attributePoints: number;
  readonly totalKills: number;
  readonly unlockedSkillIds: readonly string[];
}

export interface PersistedInventoryItemDTO {
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
  readonly metadata?: Record<string, unknown> | null;
}

export interface PersistedInventoryDTO {
  readonly capacity: number;
  readonly items: readonly PersistedInventoryItemDTO[];
}

export interface PersistedEquipmentEntryDTO {
  readonly slot: EquipmentSlotDTO;
  readonly itemId: string;
  readonly equippedAt: string;
}

export interface PersistedQuestObjectiveDTO {
  readonly objectiveId: string;
  readonly currentCount: number;
  readonly requiredCount: number;
  readonly completed: boolean;
}

export interface PersistedQuestDTO {
  readonly questId: string;
  readonly state: QuestStateDTO;
  readonly acceptedAt: string | null;
  readonly completedAt: string | null;
  readonly claimedAt: string | null;
  readonly objectives: readonly PersistedQuestObjectiveDTO[];
}

export interface PersistedDungeonProgressDTO {
  readonly dungeonId: string;
  readonly completionCount: number;
  readonly bestTimeSeconds: number | null;
  readonly lastCompletedAt: string | null;
}

export interface FullCharacterSnapshotDTO {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly className: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly position: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rotationY: number;
  };
  readonly gold: number;
  readonly version: number;
  readonly baseStats: PersistedBaseStatsDTO;
  readonly finalStats: ComputedFinalStatsDTO;
  readonly progression: PersistedProgressionDTO;
  readonly inventory: PersistedInventoryDTO;
  readonly equipment: readonly PersistedEquipmentEntryDTO[];
  readonly quests: readonly PersistedQuestDTO[];
  readonly dungeonProgress: readonly PersistedDungeonProgressDTO[];
  readonly updatedAt: string;
}
