import type {
  AuthoritativeGameplayStateSnapshotDTO,
  DungeonUnlockStatusDTO,
} from "./gameplay/gameplayStateMachine.js";
import type { CharacterTutorialProgressDTO } from "./tutorial/floor1Tutorial.js";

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
  /** Task 017 — Target instance key (defaults to `floor_01_shared` for backward compatibility) */
  instanceKey?: string;
  /** Task 017 — Canonical zone key for sharded zone rooms (e.g. SANCTUARY_PLAZA, EMERALD_OUTSKIRTS) */
  zoneKey?: string;
  /** Task 017 — Server-issued Safe Room Transfer ticket ID */
  transferId?: string;
  /** Task 017 — Optional capacity override (bounded to zone max; used for sharding tests) */
  capacityOverride?: number;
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
  readonly diedAt?: string | null;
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
  readonly gameplayState?: AuthoritativeGameplayStateSnapshotDTO;
  readonly dungeonUnlockStatus?: DungeonUnlockStatusDTO;
  readonly tutorialProgress?: CharacterTutorialProgressDTO;
  readonly updatedAt: string;
}

// ==========================================
// Task 016 — Party & Social System DTOs
// ==========================================

export interface PartyMemberDTO {
  readonly memberId: string;
  readonly memberName: string;
  readonly level: number;
  readonly mapId: string;
  readonly zoneId: string;
  readonly instanceId: string;
  readonly dungeonInstanceId: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly mp: number;
  readonly maxMp: number;
  readonly isOnline: boolean;
  readonly isDead: boolean;
  readonly isLeader: boolean;
  readonly joinedAt: number;
}

export interface PartySnapshotDTO {
  readonly partyId: string;
  readonly leaderId: string;
  readonly maxMembers: number;
  readonly activeDungeonInstanceId: string;
  readonly activeDungeonId: string;
  readonly dungeonJoinLocked: boolean;
  readonly members: readonly PartyMemberDTO[];
  readonly updatedAt: number;
}

export interface PartyInvitationDTO {
  readonly invitationId: string;
  readonly partyId: string;
  readonly inviterCharacterId: string;
  readonly inviterName: string;
  readonly targetCharacterId: string;
  readonly targetName: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface PartyInvitationResolvedDTO {
  readonly invitationId: string;
  readonly status: "ACCEPTED" | "DECLINED" | "EXPIRED" | "CANCELLED";
  readonly reason?: string;
}

export interface PartyChatMessageDTO {
  readonly messageId: string;
  readonly partyId: string;
  readonly senderCharacterId: string;
  readonly senderName: string;
  readonly content: string;
  readonly timestamp: number;
}

export interface PartyNotificationDTO {
  readonly kind: "INFO" | "SUCCESS" | "WARN";
  readonly message: string;
  readonly timestamp: number;
}

export interface ClientPartyInvitePayload {
  readonly targetCharacterId?: string;
  readonly targetName?: string;
}

export interface ClientPartyInvitationActionPayload {
  readonly invitationId: string;
}

export interface ClientPartyTargetMemberPayload {
  readonly targetCharacterId: string;
}

export interface ClientPartyChatSendPayload {
  readonly content: string;
}

export interface ClientPartyDungeonStartPayload {
  readonly dungeonId: string;
}

export interface ClientPartyDungeonJoinPayload {
  readonly instanceId: string;
}

// ==========================================
// Task 017 — World Map Instance & Safe Zone Transition DTOs
// ==========================================

export interface ClientMapTransitionRequestPayload {
  readonly portalId: string;
  readonly clientRequestId?: string;
}

export interface ClientMapTransferAckPayload {
  readonly transferId: string;
}

export interface ClientPartyTravelRequestPayload {
  readonly portalId?: string;
  readonly targetZoneKey?: string;
}

export interface ClientPartyTravelRespondPayload {
  readonly travelRequestId: string;
  readonly accept: boolean;
}

export interface ServerMapTransferReadyDTO {
  readonly transferId: string;
  readonly sourceInstanceKey: string;
  readonly destinationRoomId: string;
  readonly destinationInstanceKey: string;
  readonly destinationMapId: string;
  readonly destinationZoneKey: string;
  readonly destinationLegacyZoneId: string;
  readonly destinationSpawnPointId: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationY: number;
  readonly expiresAt: number;
}

export interface ServerMapTransferCompleteDTO {
  readonly transferId: string;
  readonly instanceKey: string;
  readonly mapId: string;
  readonly zoneKey: string;
  readonly legacyZoneId: string;
  readonly spawnPointId: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly rotationY: number;
  readonly timestamp: number;
}

export interface ServerMapTransferFailedDTO {
  readonly transferId: string;
  readonly code: string;
  readonly message: string;
  readonly rolledBack: boolean;
  readonly timestamp: number;
}

export interface ServerPartyTravelInviteDTO {
  readonly travelRequestId: string;
  readonly partyId: string;
  readonly leaderCharacterId: string;
  readonly leaderName: string;
  readonly destinationZoneKey: string;
  readonly destinationZoneName: string;
  readonly destinationInstanceKey: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface ServerPartyTravelResolvedDTO {
  readonly travelRequestId: string;
  readonly status: "ACCEPTED" | "DECLINED" | "EXPIRED" | "CANCELLED";
  readonly reason?: string;
}

export interface WorldInstanceSummaryDTO {
  readonly instanceKey: string;
  readonly roomId: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly zoneKey: string;
  readonly legacyZoneId: string;
  readonly playerCount: number;
  readonly reservedCount: number;
  readonly capacity: number;
  readonly instancePolicy: string;
}

// ==========================================
// Task 018 — Persistent Guild & Community DTOs
// ==========================================

export type GuildRankDTO = "GUILD_LEADER" | "VICE_LEADER" | "OFFICER" | "MEMBER";

export type GuildInvitationStatusDTO =
  | "PENDING"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export interface GuildMemberPresenceDTO {
  readonly characterId: string;
  readonly characterName: string;
  readonly level: number;
  readonly rank: GuildRankDTO;
  readonly isOnline: boolean;
  readonly mapId: string;
  readonly zoneId: string;
  readonly instanceId: string;
  readonly joinedAt: string;
}

export interface GuildInvitationDTO {
  readonly invitationId: string;
  readonly guildId: string;
  readonly guildName: string;
  readonly guildLevel: number;
  readonly guildEmblem: string;
  readonly inviterCharacterId: string;
  readonly inviterName: string;
  readonly targetCharacterId: string;
  readonly targetName: string;
  readonly status: GuildInvitationStatusDTO;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface GuildActivityLogDTO {
  readonly id: string;
  readonly guildId: string;
  readonly actorCharacterId: string | null;
  readonly actorName: string | null;
  readonly actionType: string;
  readonly summary: string;
  readonly createdAt: string;
}

export interface GuildPublicSummaryDTO {
  readonly guildId: string;
  readonly name: string;
  readonly description: string;
  readonly emblem: string;
  readonly leaderId: string;
  readonly leaderName: string;
  readonly level: number;
  readonly memberCount: number;
  readonly maxMembers: number;
  readonly createdAt: string;
}

export interface GuildDetailDTO {
  readonly guildId: string;
  readonly name: string;
  readonly normalizedName: string;
  readonly description: string;
  readonly announcement: string;
  readonly emblem: string;
  readonly leaderId: string;
  readonly leaderName: string;
  readonly level: number;
  readonly experience: number;
  readonly expRequired: number;
  readonly memberCount: number;
  readonly maxMembers: number;
  readonly myRank: GuildRankDTO;
  readonly members: readonly GuildMemberPresenceDTO[];
  readonly pendingInvitations: readonly GuildInvitationDTO[];
  readonly activityLogs: readonly GuildActivityLogDTO[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface GuildChatMessageDTO {
  readonly messageId: string;
  readonly guildId: string;
  readonly senderCharacterId: string;
  readonly senderName: string;
  readonly senderRank: GuildRankDTO;
  readonly content: string;
  readonly timestamp: number;
}

export interface GuildPresenceSyncDTO {
  readonly guildId: string;
  readonly members: readonly {
    readonly characterId: string;
    readonly isOnline: boolean;
    readonly mapId: string;
    readonly zoneId: string;
    readonly instanceId: string;
    readonly level: number;
  }[];
  readonly updatedAt: number;
}

export interface GuildRealtimeEventDTO {
  readonly guildId: string;
  readonly eventType:
    | "GUILD_UPDATED"
    | "GUILD_LEVEL_UP"
    | "MEMBER_JOINED"
    | "MEMBER_LEFT"
    | "MEMBER_KICKED"
    | "RANK_CHANGED"
    | "ANNOUNCEMENT_UPDATED"
    | "GUILD_DISBANDED";
  readonly summary: string;
  readonly level?: number;
  readonly experience?: number;
  readonly timestamp: number;
}

export interface ClientGuildChatSendPayload {
  readonly content: string;
}

export interface ClientGuildSyncRequestPayload {
  readonly reason?: string;
}

// ==========================================
// Task 019-I — World Interaction & Exploration DTOs
// ==========================================

export interface ClientWorldInteractStartPayload {
  readonly interactableId: string;
  readonly requestId: string;
}

export interface ClientWorldInteractCompletePayload {
  readonly interactableId: string;
  readonly requestId: string;
}

export interface ClientWorldDiscoverySyncRequestPayload {
  readonly floorId?: string;
}

export interface ServerWorldInteractStartedDTO {
  readonly interactableId: string;
  readonly requestId: string;
  readonly gatherDurationMs: number;
  readonly startedAt: number;
}

export interface WorldInteractionRewardItemDTO {
  readonly itemId: string;
  readonly itemName: string;
  readonly quantity: number;
}

export interface ServerWorldInteractResultDTO {
  readonly eventId: string;
  readonly interactableId: string;
  readonly requestId: string;
  readonly kind: string;
  readonly state: string;
  readonly firstDiscovery: boolean;
  readonly expGained: number;
  readonly goldGained: number;
  readonly items: readonly WorldInteractionRewardItemDTO[];
  readonly loreTitle?: string;
  readonly loreBody?: string;
  readonly respawnAt?: number;
  readonly timestamp: number;
}

export interface WorldInteractableRuntimeSnapshotDTO {
  readonly interactableId: string;
  readonly state: "AVAILABLE" | "GATHERING" | "DEPLETED";
  readonly respawnAt: number;
  readonly gathererSessionId: string | null;
}

export interface WorldDiscoveryEntryDTO {
  readonly interactableId: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly zoneId: string;
  readonly kind: string;
  readonly count: number;
  readonly firstClaimedAt: string;
}

export interface WorldDiscoveryProgressDTO {
  readonly floorId: string;
  readonly discoveredIds: readonly string[];
  readonly openedChestIds: readonly string[];
  readonly gatheredResourceCounts: Readonly<Record<string, number>>;
  readonly entries: readonly WorldDiscoveryEntryDTO[];
  readonly totalInteractables: number;
  readonly discoveredCount: number;
  readonly completionPercent: number;
}

// ==========================================
// Task 020-B — Authoritative Realtime Quest Progress Sync DTOs
// ==========================================

export type CharacterStateSyncReasonDTO =
  | "QUEST_ACCEPTED"
  | "QUEST_CLAIMED"
  | "MANUAL_REFRESH"
  | "RECONNECT";

export interface ClientCharacterStateSyncRequestPayload {
  readonly reason?: CharacterStateSyncReasonDTO;
}

export type QuestProgressSyncReasonDTO =
  | "ENEMY_KILLED"
  | "BOSS_DEFEATED"
  | "LOOT_CLAIMED"
  | "NPC_INTERACT"
  | "WORLD_INTERACT"
  | "DUNGEON_COMPLETED"
  | "CHARACTER_STATE_SYNC"
  | "RECONNECT_HYDRATE";

export interface ServerQuestProgressSyncDTO {
  readonly characterId: string;
  readonly quests: readonly PersistedQuestDTO[];
  readonly updatedQuestIds: readonly string[];
  readonly completedQuestIds: readonly string[];
  readonly sourceEventId?: string;
  readonly reason: QuestProgressSyncReasonDTO;
  readonly timestamp: number;
}

// ==========================================
// Task 020-C — Authoritative Gameplay State & Dungeon Entry Result DTOs
// ==========================================

export type GameplayStateSyncReasonDTO =
  | "INITIAL_JOIN"
  | "RECONNECT_HYDRATE"
  | "CHARACTER_STATE_SYNC"
  | "QUEST_PROGRESS"
  | "DUNGEON_ENTERED"
  | "DUNGEON_EXITED"
  | "DUNGEON_COMPLETED"
  | "BOSS_DEFEATED";

export interface ServerGameplayStateSyncDTO {
  readonly gameplayState: AuthoritativeGameplayStateSnapshotDTO;
  readonly reason: GameplayStateSyncReasonDTO;
  readonly timestamp: number;
}

export interface ServerDungeonEntryResultDTO {
  readonly ok: boolean;
  readonly dungeonId: string;
  readonly instanceId?: string;
  readonly code: string;
  readonly message: string;
  readonly unlockStatus?: DungeonUnlockStatusDTO;
  readonly gameplayState?: AuthoritativeGameplayStateSnapshotDTO;
  readonly timestamp: number;
}

// ==========================================
// Task 020-D-PRE — Core Gameplay Recovery, Potions & Attribute Allocation DTOs
// ==========================================

export type AllocatableAttributeKeyDTO = "str" | "vit" | "agi" | "dex";

export interface ClientUseConsumablePayload {
  readonly slotIndex: number;
  readonly requestId: string;
}

export interface ClientAllocateAttributePayload {
  readonly attribute: AllocatableAttributeKeyDTO;
}

export type PlayerLifeStateSyncReasonDTO =
  | "INITIAL_JOIN"
  | "PLAYER_DIED"
  | "PLAYER_RESPAWNED"
  | "RECONNECT_DEAD"
  | "RECONNECT_RESPAWNED";

export interface ServerPlayerLifeStateSyncDTO {
  readonly characterId: string;
  readonly lifeState: "ALIVE" | "DEAD";
  readonly isDead: boolean;
  readonly diedAt: number | null;
  readonly respawnAt: number | null;
  readonly countdownSecondsRemaining: number;
  readonly respawnZoneKey: string;
  readonly respawnZoneName: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number; readonly rotationY: number };
  readonly hp: number;
  readonly maxHp: number;
  readonly mp: number;
  readonly maxMp: number;
  readonly killerName?: string;
  readonly dungeonFailed?: boolean;
  readonly reason: PlayerLifeStateSyncReasonDTO;
  readonly timestamp: number;
}

export type PlayerResourceSyncReasonDTO =
  | "INITIAL_JOIN"
  | "COMBAT_DAMAGE"
  | "OOC_HP_REGEN"
  | "MP_REGEN"
  | "CONSUMABLE_USED"
  | "RESPAWN"
  | "ATTRIBUTE_ALLOCATED"
  | "EQUIPMENT_CHANGED"
  | "CHARACTER_STATE_SYNC";

export interface ServerPlayerResourceSyncDTO {
  readonly characterId: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly mp: number;
  readonly maxMp: number;
  readonly isDead: boolean;
  readonly isRegeneratingHp: boolean;
  readonly inCombat: boolean;
  readonly oocSecondsRemaining: number;
  readonly regenRatePerSecond: number;
  readonly lastUsedItem?: {
    readonly slotIndex: number;
    readonly itemId: string;
    readonly itemName: string;
    readonly healedHp: number;
    readonly restoredMp: number;
    readonly requestId?: string;
    readonly replayed?: boolean;
  };
  readonly reason: PlayerResourceSyncReasonDTO;
  readonly timestamp: number;
}

export type CharacterProgressionSyncReasonDTO =
  | "INITIAL_JOIN"
  | "ATTRIBUTE_ALLOCATED"
  | "CONSUMABLE_USED"
  | "EQUIPMENT_CHANGED"
  | "LEVEL_UP"
  | "CHARACTER_STATE_SYNC";

export interface ServerCharacterProgressionSyncDTO {
  readonly characterId: string;
  readonly baseStats: PersistedBaseStatsDTO;
  readonly finalStats: ComputedFinalStatsDTO;
  readonly progression: PersistedProgressionDTO;
  readonly inventory?: PersistedInventoryDTO;
  readonly equipment?: readonly PersistedEquipmentEntryDTO[];
  readonly gold?: number;
  readonly allocatedAttribute?: AllocatableAttributeKeyDTO;
  readonly reason: CharacterProgressionSyncReasonDTO;
  readonly timestamp: number;
}

export interface ClientEquipItemPayload {
  readonly itemId: string;
  readonly slot?: EquipmentSlotDTO;
}

export interface ClientUnequipSlotPayload {
  readonly slot: EquipmentSlotDTO;
}

// ==========================================
// Task 020-E-HF2 — Live Tower Labyrinth & Floor Boss Raid DTOs
// (Strictly NO hidden difficulty / effective stat debuff fields exposed)
// ==========================================

export interface ClientRaidParryPayload {
  readonly raidId: string;
}

export interface ClientRaidAttackBossPayload {
  readonly raidId: string;
  readonly skillSlot?: 1 | 2 | 3 | 4;
}

export interface RaidParticipantSummaryDTO {
  readonly characterId: string;
  readonly name: string;
  readonly level: number;
  readonly role: "PARTICIPANT" | "SPECTATOR";
  readonly isDead: boolean;
}

export interface RaidTelegraphSnapshotDTO {
  readonly id: string;
  readonly skillId: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly remainingSeconds: number;
  readonly parryable: boolean;
  readonly parryWindowOpen: boolean;
}

export interface ServerRaidStateSyncDTO {
  readonly raidId: string;
  readonly bossId: string;
  readonly bossName: string;
  readonly state: "LOBBY" | "ACTIVE" | "DEFEATED" | "FAILED";
  readonly rosterLocked: boolean;
  readonly bossHp: number;
  readonly bossMaxHp: number;
  readonly bossPhase: 1 | 2 | 3;
  readonly enraged: boolean;
  readonly bossPosition: { readonly x: number; readonly z: number };
  readonly bossAiState: "IDLE" | "CHASE" | "COMBAT" | "ENRAGE_TRANSITION";
  readonly staggerCount: number;
  readonly staggerThreshold: number;
  readonly weakPointActive: boolean;
  readonly activeTelegraphs: readonly RaidTelegraphSnapshotDTO[];
  readonly participants: readonly RaidParticipantSummaryDTO[];
  readonly timestamp: number;
}

export interface ServerLabyrinthStateSyncDTO {
  readonly inLabyrinth: boolean;
  readonly mapId: string;
  readonly zoneId: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly raidId: string | null;
  readonly timestamp: number;
}

export interface ServerFloorProgressionSyncDTO {
  readonly floorId: string;
  readonly cleared: boolean;
  readonly floor2Unlocked: boolean;
  readonly clearedAt: string | null;
  readonly clearedByCharacterId: string | null;
  readonly raidInstanceId: string | null;
}

export interface ServerRaidBossDefeatedDTO {
  readonly raidId: string;
  readonly floorId: string;
  readonly bossId: string;
  readonly bossName: string;
  readonly expGained: number;
  readonly goldGained: number;
  readonly floor2Unlocked: boolean;
  readonly timestamp: number;
}
