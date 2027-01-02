import { create } from "zustand";
import type {
  AuthoritativeGameplayStateSnapshotDTO,
  AuthUserDTO,
  CharacterSummaryDTO,
  DungeonUnlockStatusDTO,
  FullCharacterSnapshotDTO,
  GuildChatMessageDTO,
  GuildPresenceSyncDTO,
  PartyChatMessageDTO,
  PartyInvitationDTO,
  PartySnapshotDTO,
  ServerFloorProgressionSyncDTO,
  ServerLabyrinthStateSyncDTO,
  ServerPartyTravelInviteDTO,
  ServerPlayerLifeStateSyncDTO,
  ServerPlayerResourceSyncDTO,
  ServerRaidBossDefeatedDTO,
  ServerRaidStateSyncDTO,
} from "@infinite-realm/shared";
import type { CombatHUDState } from "../game/combat/Combat.types";
import type { DungeonHUDState } from "../game/dungeon/types/Dungeon.types";
import { ZERO_EQUIPMENT_BONUS } from "../game/equipment/config/EquipmentConfig";
import { calculateFinalCharacterStats } from "../game/equipment/EquipmentStatsCalculator";
import type { EquipmentHUDState, EquipmentSlotType } from "../game/equipment/types/Equipment.types";
import type { WorldInteractionHUDState } from "../game/interaction";
import { INVENTORY_CAPACITY } from "../game/inventory/config/ItemConfig";
import type { InventoryHUDState, NearbyLootInfo } from "../game/inventory/types/Item.types";
import type { ActiveDialogueSnapshot, NearbyNPCInfo } from "../game/npc/types/NPC.types";
import { DEFAULT_PROGRESSION_CONFIG } from "../game/progression/config/ProgressionConfig";
import { calculateDerivedStats } from "../game/progression/DerivedStatsCalculator";
import type { AttributeKey, ProgressionSnapshot } from "../game/progression/types/Progression.types";
import type { QuestHUDState } from "../game/quest/types/Quest.types";
import { PLAYER_MP_CONFIG, SKILL_CONFIGS } from "../game/skills/config/SkillConfig";
import type { SkillHUDState, SkillSlotNumber } from "../game/skills/types/Skill.types";
import type { TutorialHUDState } from "../game/tutorial/TutorialTypes";
import type { NetworkStatusSnapshot } from "../game/network/RealtimeClient";
import type { ZoneId } from "../game/world/config/ZoneConfig";

export type EngineStatus = "idle" | "ready" | "error";

export type AppScreenStage = "AUTH" | "CHARACTER_SELECT" | "LOADING_WORLD" | "IN_GAME";

export type CharacterAnimationState = "IDLE" | "WALK" | "RUN" | "JUMP" | "FALL";

export interface SceneInfo {
  meshCount: number;
  colliderCount?: number;
  npcCount?: number;
  enemyCount?: number;
}

export interface Vector3Snapshot {
  x: number;
  y: number;
  z: number;
}

export interface CameraSnapshot {
  alpha: number;
  beta: number;
  radius: number;
}

export interface ActiveKeysSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  jump: boolean;
  interact: boolean;
}

export interface ZoneSnapshot {
  id: ZoneId;
  name: string;
  subtitle: string;
  accentColor: string;
}

export interface InteractionPromptSnapshot {
  id: string;
  label: string;
  description: string;
}

export interface GameplayTelemetry {
  fps: number;
  mapId: string;
  mapName: string;
  zone: ZoneSnapshot;
  nearbyInteraction: InteractionPromptSnapshot | null;
  position: Vector3Snapshot;
  rotationYDeg: number;
  horizontalSpeed: number;
  verticalVelocity: number;
  isGrounded: boolean;
  isRunning: boolean;
  animationState: CharacterAnimationState;
  camera: CameraSnapshot;
  activeKeys: ActiveKeysSnapshot;
}

const DEFAULT_TELEMETRY: GameplayTelemetry = {
  fps: 0,
  mapId: "floor_01_aethelgard",
  mapName: "Aethelgard — Floor 1",
  zone: {
    id: "STARTING_CITY",
    name: "Sanctuary Plaza",
    subtitle: "Thành Khởi Đầu · Tầng 1",
    accentColor: "#7ad3ff",
  },
  nearbyInteraction: null,
  position: { x: 0, y: 0, z: -7 },
  rotationYDeg: 0,
  horizontalSpeed: 0,
  verticalVelocity: 0,
  isGrounded: true,
  isRunning: false,
  animationState: "IDLE",
  camera: { alpha: -Math.PI / 2, beta: 1.15, radius: 7.2 },
  activeKeys: {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false,
    jump: false,
    interact: false,
  },
};

const DEFAULT_COMBAT_STATE: CombatHUDState = {
  playerHealth: {
    currentHp: 100,
    maxHp: 100,
    isDead: false,
    lifeState: "ALIVE",
  },
  targetEnemy: null,
  attackCooldownRemaining: 0,
  attackCooldownTotal: 0.55,
  recentEvents: [],
  lastCriticalText: null,
  lastCriticalTimestamp: null,
};

const DEFAULT_PROGRESSION_STATE: ProgressionSnapshot = {
  level: DEFAULT_PROGRESSION_CONFIG.initialLevel,
  maxLevel: DEFAULT_PROGRESSION_CONFIG.maxLevel,
  exp: DEFAULT_PROGRESSION_CONFIG.initialExp,
  expRequired: DEFAULT_PROGRESSION_CONFIG.expBasePerLevel * DEFAULT_PROGRESSION_CONFIG.initialLevel,
  expProgressRatio: 0,
  attributePoints: DEFAULT_PROGRESSION_CONFIG.initialAttributePoints,
  attributes: { ...DEFAULT_PROGRESSION_CONFIG.initialAttributes },
  maxAttributeValue: DEFAULT_PROGRESSION_CONFIG.maxAttributeValue,
  derivedStats: calculateDerivedStats(
    DEFAULT_PROGRESSION_CONFIG.initialAttributes,
    DEFAULT_PROGRESSION_CONFIG,
  ),
  totalKills: 0,
  lastLevelUpTimestamp: null,
};

const DEFAULT_SKILLS_STATE: SkillHUDState = {
  mp: {
    currentMp: PLAYER_MP_CONFIG.initialMp,
    maxMp: PLAYER_MP_CONFIG.maxMp,
    regenPerSecond: PLAYER_MP_CONFIG.regenPerSecond,
    ratio: 1,
  },
  slots: SKILL_CONFIGS.map((skill) => ({
    id: skill.id,
    slot: skill.slot,
    keyLabel: skill.keyLabel,
    name: skill.name,
    shortName: skill.shortName,
    icon: skill.icon,
    accentColor: skill.accentColor,
    unlockLevel: skill.unlockLevel,
    isUnlocked: DEFAULT_PROGRESSION_CONFIG.initialLevel >= skill.unlockLevel,
    mpCost: skill.mpCost,
    hasEnoughMp: PLAYER_MP_CONFIG.initialMp >= skill.mpCost,
    cooldownRemaining: 0,
    cooldownTotal: skill.cooldownSeconds,
    isOnCooldown: false,
    isBuffActive: false,
    buffRemaining: 0,
  })),
  activeBuff: null,
  lastSkillEvent: null,
  feedbackMessage: null,
  feedbackIsError: false,
  feedbackTimestamp: null,
};

const DEFAULT_INVENTORY_STATE: InventoryHUDState = {
  capacity: INVENTORY_CAPACITY,
  usedSlots: 0,
  isFull: false,
  gold: 0,
  slots: Array.from({ length: INVENTORY_CAPACITY }, (_, slotIndex) => ({
    slotIndex,
    itemId: null,
    quantity: 0,
    item: null,
  })),
  feedbackMessage: null,
  feedbackIsError: false,
  feedbackTimestamp: null,
  activeDropCount: 0,
};

const DEFAULT_EQUIPMENT_STATE: EquipmentHUDState = {
  equipped: {
    WEAPON: null,
    HELMET: null,
    CHEST: null,
    GLOVES: null,
    BOOTS: null,
    ACCESSORY: null,
  },
  bonus: { ...ZERO_EQUIPMENT_BONUS },
  finalStats: calculateFinalCharacterStats(
    DEFAULT_PROGRESSION_CONFIG.initialAttributes,
    ZERO_EQUIPMENT_BONUS,
    DEFAULT_PROGRESSION_CONFIG,
  ),
  equippedCount: 0,
  feedbackMessage: null,
  feedbackIsError: false,
  feedbackTimestamp: null,
};

const DEFAULT_QUEST_STATE: QuestHUDState = {
  quests: [],
  activeQuests: [],
  completedQuests: [],
  claimedQuests: [],
  availableQuests: [],
  trackedQuestId: null,
  notification: null,
};

const DEFAULT_DUNGEON_STATE: DungeonHUDState = {
  isInDungeon: false,
  instanceId: null,
  dungeonId: "dungeon_aethelgard_ancient_ruins",
  dungeonName: "AETHELGARD ANCIENT RUINS",
  dungeonSubtitle: "Hầm Ngục Tầng 1 · Di Tích Cổ Đại",
  recommendedLevel: 2,
  state: "IDLE",
  currentAreaName: "Sanctuary Plaza",
  currentAreaIndex: 0,
  elapsedSeconds: 0,
  timeLimitSeconds: 600,
  remainingSeconds: 600,
  objectives: [],
  wave: {
    currentWave: 0,
    totalWaves: 3,
    waveTitle: "",
    enemiesRemaining: 0,
    enemiesTotal: 0,
    allWavesCleared: false,
    unlockedGateIds: [],
  },
  boss: null,
  bossPhaseNotification: null,
  rewards: null,
  entryPanelOpen: false,
  exitConfirmOpen: false,
  resultModalOpen: false,
  exitPortalActive: false,
  nearExitPortal: false,
  failReason: null,
  feedbackMessage: null,
  feedbackIsError: false,
};

export interface PendingDialogueChoice {
  readonly choiceId: string;
  readonly seq: number;
}

export interface PendingAttributeAllocation {
  readonly attribute: AttributeKey;
  readonly seq: number;
}

export interface PendingSkillCast {
  readonly slot: SkillSlotNumber;
  readonly seq: number;
}

export interface PendingInventoryUse {
  readonly slotIndex: number;
  readonly seq: number;
}

export interface PendingInventoryDrop {
  readonly slotIndex: number;
  readonly quantity: number;
  readonly seq: number;
}

export interface PendingEquipFromInventory {
  readonly slotIndex: number;
  readonly seq: number;
}

export interface PendingEquipById {
  readonly itemId: string;
  readonly slot?: EquipmentSlotType;
  readonly seq: number;
}

export interface PendingUnequipSlot {
  readonly slot: EquipmentSlotType;
  readonly seq: number;
}

export interface PendingQuestAction {
  readonly questId: string;
  readonly seq: number;
}

export interface PendingDungeonCommand {
  readonly kind:
    | "OPEN_ENTRY"
    | "CLOSE_ENTRY"
    | "ENTER"
    | "OPEN_EXIT_CONFIRM"
    | "CANCEL_EXIT_CONFIRM"
    | "CONFIRM_EXIT"
    | "CLAIM_REWARD"
    | "OPEN_RESULT_MODAL"
    | "CLOSE_RESULT_MODAL";
  readonly dungeonId?: string;
  readonly seq: number;
}

export interface OnlinePlayerEntry {
  readonly characterId: string;
  readonly name: string;
  readonly level: number;
  readonly zoneId: string;
}

export interface PendingPartyCommand {
  readonly kind:
    | "CREATE"
    | "INVITE"
    | "ACCEPT"
    | "DECLINE"
    | "LEAVE"
    | "KICK"
    | "TRANSFER_LEADER"
    | "DISBAND"
    | "CHAT"
    | "DUNGEON_START"
    | "DUNGEON_JOIN"
    | "TRAVEL_REQUEST"
    | "TRAVEL_RESPOND"
    | "MAP_TRANSITION";
  readonly targetCharacterId?: string;
  readonly targetName?: string;
  readonly invitationId?: string;
  readonly content?: string;
  readonly dungeonId?: string;
  readonly instanceId?: string;
  readonly targetZoneKey?: string;
  readonly travelRequestId?: string;
  readonly accept?: boolean;
  readonly portalId?: string;
  readonly seq: number;
}

export interface PendingGuildCommand {
  readonly kind: "CHAT" | "SYNC";
  readonly content?: string;
  readonly reason?: string;
  readonly seq: number;
}

export interface PendingTutorialCommand {
  readonly kind:
    | "PAUSE"
    | "RESUME"
    | "SKIP"
    | "DISMISS_HINT"
    | "DISMISS_BANNER"
    | "DISMISS_NOTIFICATION";
  readonly hintId?: string;
  readonly seq: number;
}

export interface GuildMemberLivePresence {
  readonly isOnline: boolean;
  readonly mapId: string;
  readonly zoneId: string;
  readonly instanceId: string;
  readonly level: number;
}

interface GameStore {
  screenStage: AppScreenStage;
  authUser: AuthUserDTO | null;
  authToken: string | null;
  authLoading: boolean;
  authError: string | null;
  characters: CharacterSummaryDTO[];
  loadedCharacter: FullCharacterSnapshotDTO | null;
  engineStatus: EngineStatus;
  engineError: string | null;
  networkStatus: NetworkStatusSnapshot;
  pendingManualReconnectSeq: number;
  partyState: PartySnapshotDTO | null;
  pendingPartyInvitations: PartyInvitationDTO[];
  pendingPartyTravelInvites: ServerPartyTravelInviteDTO[];
  partyChatMessages: PartyChatMessageDTO[];
  onlinePlayers: OnlinePlayerEntry[];
  pendingPartyCommand: PendingPartyCommand | null;
  guildPanelOpen: boolean;
  guildChatMessages: GuildChatMessageDTO[];
  guildPresenceByCharId: Record<string, GuildMemberLivePresence>;
  guildEventSeq: number;
  pendingGuildCommand: PendingGuildCommand | null;
  sceneInfo: SceneInfo;
  debugEnabled: boolean;
  statusPanelOpen: boolean;
  inventoryPanelOpen: boolean;
  equipmentPanelOpen: boolean;
  questPanelOpen: boolean;
  selectedInventorySlot: number | null;
  selectedEquipmentSlot: EquipmentSlotType | null;
  selectedQuestId: string | null;
  mouseSensitivity: number;
  telemetry: GameplayTelemetry;
  combat: CombatHUDState;
  progression: ProgressionSnapshot;
  skills: SkillHUDState;
  inventory: InventoryHUDState;
  equipment: EquipmentHUDState;
  quest: QuestHUDState;
  dungeon: DungeonHUDState;
  authoritativeGameplayState: AuthoritativeGameplayStateSnapshotDTO | null;
  dungeonUnlockStatus: DungeonUnlockStatusDTO | null;
  tutorial: TutorialHUDState | null;
  guidedPanelCollapsed: boolean;
  controlsReminderCollapsed: boolean;
  pendingTutorialCommand: PendingTutorialCommand | null;
  nearbyNpc: NearbyNPCInfo | null;
  nearbyLoot: NearbyLootInfo | null;
  worldInteraction: WorldInteractionHUDState | null;
  activeDialogue: ActiveDialogueSnapshot | null;
  pendingZoneSpawn: ZoneId | null;
  pendingDialogueChoice: PendingDialogueChoice | null;
  pendingDialogueCloseSeq: number;
  pendingAttributeAllocation: PendingAttributeAllocation | null;
  pendingSkillCast: PendingSkillCast | null;
  pendingInventoryUse: PendingInventoryUse | null;
  pendingInventoryDrop: PendingInventoryDrop | null;
  pendingEquipFromInventory: PendingEquipFromInventory | null;
  pendingEquipById: PendingEquipById | null;
  pendingUnequipSlot: PendingUnequipSlot | null;
  pendingQuestAccept: PendingQuestAction | null;
  pendingQuestClaim: PendingQuestAction | null;
  pendingQuestTrack: PendingQuestAction | null;
  pendingDungeonCommand: PendingDungeonCommand | null;
  labyrinthState: ServerLabyrinthStateSyncDTO | null;
  raidState: ServerRaidStateSyncDTO | null;
  floorProgression: ServerFloorProgressionSyncDTO | null;
  raidBossDefeated: ServerRaidBossDefeatedDTO | null;
  pendingRaidCommand: {
    readonly kind:
      | "LABYRINTH_ENTER"
      | "LABYRINTH_EXIT"
      | "RAID_JOIN"
      | "RAID_START"
      | "RAID_LEAVE"
      | "RAID_SPECTATE"
      | "RAID_PARRY"
      | "RAID_ATTACK_BOSS";
    readonly skillId?: string;
    readonly telegraphId?: string;
    readonly seq: number;
  } | null;
  setEngineStatus: (status: EngineStatus, error?: string) => void;
  setNetworkStatus: (status: NetworkStatusSnapshot) => void;
  requestManualReconnect: () => void;
  setPartyState: (party: PartySnapshotDTO | null) => void;
  addPartyInvitation: (invitation: PartyInvitationDTO) => void;
  removePartyInvitation: (invitationId: string) => void;
  addPartyTravelInvite: (invite: ServerPartyTravelInviteDTO) => void;
  removePartyTravelInvite: (travelRequestId: string) => void;
  appendPartyChatMessage: (message: PartyChatMessageDTO) => void;
  clearPartyChat: () => void;
  setOnlinePlayers: (players: readonly OnlinePlayerEntry[]) => void;
  requestPartyCommand: (cmd: Omit<PendingPartyCommand, "seq">) => void;
  clearPendingPartyCommand: () => void;
  toggleGuildPanel: () => void;
  setGuildPanelOpen: (open: boolean) => void;
  appendGuildChatMessage: (message: GuildChatMessageDTO) => void;
  clearGuildChat: () => void;
  applyGuildPresenceSync: (sync: GuildPresenceSyncDTO) => void;
  bumpGuildEventSeq: () => void;
  requestGuildCommand: (cmd: Omit<PendingGuildCommand, "seq">) => void;
  clearPendingGuildCommand: () => void;
  setSceneInfo: (info: SceneInfo) => void;
  toggleDebug: () => void;
  setDebugEnabled: (enabled: boolean) => void;
  toggleStatusPanel: () => void;
  setStatusPanelOpen: (open: boolean) => void;
  toggleInventoryPanel: () => void;
  setInventoryPanelOpen: (open: boolean) => void;
  toggleEquipmentPanel: () => void;
  setEquipmentPanelOpen: (open: boolean) => void;
  toggleQuestPanel: () => void;
  setQuestPanelOpen: (open: boolean) => void;
  setSelectedInventorySlot: (slotIndex: number | null) => void;
  setSelectedEquipmentSlot: (slot: EquipmentSlotType | null) => void;
  setSelectedQuestId: (questId: string | null) => void;
  setMouseSensitivity: (sensitivity: number) => void;
  setTelemetry: (telemetry: GameplayTelemetry) => void;
  setCombat: (combat: CombatHUDState) => void;
  setProgression: (progression: ProgressionSnapshot) => void;
  setSkills: (skills: SkillHUDState) => void;
  setInventory: (inventory: InventoryHUDState) => void;
  setEquipment: (equipment: EquipmentHUDState) => void;
  setQuest: (quest: QuestHUDState) => void;
  setDungeon: (dungeon: DungeonHUDState) => void;
  playerLifeState: ServerPlayerLifeStateSyncDTO | null;
  playerResourceSync: ServerPlayerResourceSyncDTO | null;
  attributeAllocating: boolean;
  attributeError: string | null;
  consumableUsePending: boolean;
  setPlayerLifeState: (state: ServerPlayerLifeStateSyncDTO | null) => void;
  setPlayerResourceSync: (state: ServerPlayerResourceSyncDTO | null) => void;
  setAttributeAllocating: (pending: boolean) => void;
  setAttributeError: (error: string | null) => void;
  setConsumableUsePending: (pending: boolean) => void;
  setAuthoritativeGameplayState: (state: AuthoritativeGameplayStateSnapshotDTO | null) => void;
  setDungeonUnlockStatus: (status: DungeonUnlockStatusDTO | null) => void;
  setTutorial: (tutorial: TutorialHUDState | null) => void;
  toggleGuidedPanelCollapsed: () => void;
  setGuidedPanelCollapsed: (collapsed: boolean) => void;
  toggleControlsReminderCollapsed: () => void;
  requestTutorialCommand: (cmd: Omit<PendingTutorialCommand, "seq">) => void;
  clearPendingTutorialCommand: () => void;
  setNearbyNpc: (nearbyNpc: NearbyNPCInfo | null) => void;
  setNearbyLoot: (nearbyLoot: NearbyLootInfo | null) => void;
  setWorldInteraction: (state: WorldInteractionHUDState | null) => void;
  setActiveDialogue: (dialogue: ActiveDialogueSnapshot | null) => void;
  requestSpawnAtZone: (zoneId: ZoneId) => void;
  clearPendingZoneSpawn: () => void;
  requestSelectDialogueChoice: (choiceId: string) => void;
  clearPendingDialogueChoice: () => void;
  requestCloseDialogue: () => void;
  requestAllocateAttribute: (attribute: AttributeKey) => void;
  clearPendingAttributeAllocation: () => void;
  requestCastSkill: (slot: SkillSlotNumber) => void;
  clearPendingSkillCast: () => void;
  requestUseInventorySlot: (slotIndex: number) => void;
  clearPendingInventoryUse: () => void;
  requestDropInventorySlot: (slotIndex: number, quantity?: number) => void;
  clearPendingInventoryDrop: () => void;
  requestEquipFromInventorySlot: (slotIndex: number) => void;
  clearPendingEquipFromInventory: () => void;
  requestEquipById: (itemId: string, slot?: EquipmentSlotType) => void;
  clearPendingEquipById: () => void;
  requestUnequipSlot: (slot: EquipmentSlotType) => void;
  clearPendingUnequipSlot: () => void;
  requestAcceptQuest: (questId: string) => void;
  clearPendingQuestAccept: () => void;
  requestClaimQuestReward: (questId: string) => void;
  clearPendingQuestClaim: () => void;
  requestTrackQuest: (questId: string) => void;
  clearPendingQuestTrack: () => void;
  requestDungeonCommand: (kind: PendingDungeonCommand["kind"], dungeonId?: string) => void;
  clearPendingDungeonCommand: () => void;
  setLabyrinthState: (state: ServerLabyrinthStateSyncDTO | null) => void;
  setRaidState: (state: ServerRaidStateSyncDTO | null) => void;
  setFloorProgression: (state: ServerFloorProgressionSyncDTO | null) => void;
  setRaidBossDefeated: (ev: ServerRaidBossDefeatedDTO | null) => void;
  requestRaidCommand: (
    kind: NonNullable<GameStore["pendingRaidCommand"]>["kind"],
    arg?: string,
  ) => void;
  clearPendingRaidCommand: () => void;
  setScreenStage: (stage: AppScreenStage) => void;
  setAuthSession: (user: AuthUserDTO, token: string) => void;
  clearAuthSession: () => void;
  setAuthLoading: (loading: boolean) => void;
  setAuthError: (error: string | null) => void;
  setCharacters: (characters: CharacterSummaryDTO[]) => void;
  setLoadedCharacter: (character: FullCharacterSnapshotDTO | null) => void;
  returnToCharacterSelect: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  screenStage: "AUTH",
  authUser: null,
  authToken: null,
  authLoading: false,
  authError: null,
  characters: [],
  loadedCharacter: null,
  engineStatus: "idle",
  engineError: null,
  networkStatus: {
    mode: "OFFLINE",
    sessionId: null,
    onlinePlayers: 0,
    latencyMs: 0,
    reconnectAttempt: 0,
    maxReconnectAttempts: 3,
    statusMessage: null,
  },
  pendingManualReconnectSeq: 0,
  partyState: null,
  pendingPartyInvitations: [],
  pendingPartyTravelInvites: [],
  partyChatMessages: [],
  onlinePlayers: [],
  pendingPartyCommand: null,
  guildPanelOpen: false,
  guildChatMessages: [],
  guildPresenceByCharId: {},
  guildEventSeq: 0,
  pendingGuildCommand: null,
  sceneInfo: { meshCount: 0, colliderCount: 0, npcCount: 0, enemyCount: 0 },
  debugEnabled: true,
  statusPanelOpen: false,
  inventoryPanelOpen: false,
  equipmentPanelOpen: false,
  questPanelOpen: false,
  selectedInventorySlot: null,
  selectedEquipmentSlot: "WEAPON",
  selectedQuestId: null,
  mouseSensitivity: 1.0,
  telemetry: DEFAULT_TELEMETRY,
  combat: DEFAULT_COMBAT_STATE,
  progression: DEFAULT_PROGRESSION_STATE,
  skills: DEFAULT_SKILLS_STATE,
  inventory: DEFAULT_INVENTORY_STATE,
  equipment: DEFAULT_EQUIPMENT_STATE,
  quest: DEFAULT_QUEST_STATE,
  dungeon: DEFAULT_DUNGEON_STATE,
  playerLifeState: null,
  playerResourceSync: null,
  attributeAllocating: false,
  attributeError: null,
  consumableUsePending: false,
  authoritativeGameplayState: null,
  dungeonUnlockStatus: null,
  tutorial: null,
  guidedPanelCollapsed: false,
  controlsReminderCollapsed: false,
  pendingTutorialCommand: null,
  nearbyNpc: null,
  nearbyLoot: null,
  worldInteraction: null,
  activeDialogue: null,
  pendingZoneSpawn: null,
  pendingDialogueChoice: null,
  pendingDialogueCloseSeq: 0,
  pendingAttributeAllocation: null,
  pendingSkillCast: null,
  pendingInventoryUse: null,
  pendingInventoryDrop: null,
  pendingEquipFromInventory: null,
  pendingEquipById: null,
  pendingUnequipSlot: null,
  pendingQuestAccept: null,
  pendingQuestClaim: null,
  pendingQuestTrack: null,
  pendingDungeonCommand: null,
  labyrinthState: null,
  raidState: null,
  floorProgression: null,
  raidBossDefeated: null,
  pendingRaidCommand: null,
  setEngineStatus: (status, error) =>
    set({
      engineStatus: status,
      engineError: error ?? null,
    }),
  setNetworkStatus: (networkStatus) => set({ networkStatus }),
  requestManualReconnect: () =>
    set((state) => ({ pendingManualReconnectSeq: state.pendingManualReconnectSeq + 1 })),
  setPartyState: (partyState) =>
    set((state) => ({
      partyState,
      // Clear party chat when leaving/disbanding or switching to a different partyId
      partyChatMessages:
        !partyState || (state.partyState && state.partyState.partyId !== partyState.partyId)
          ? []
          : state.partyChatMessages,
    })),
  addPartyInvitation: (invitation) =>
    set((state) => ({
      pendingPartyInvitations: [
        ...state.pendingPartyInvitations.filter((i) => i.invitationId !== invitation.invitationId),
        invitation,
      ],
    })),
  removePartyInvitation: (invitationId) =>
    set((state) => ({
      pendingPartyInvitations: state.pendingPartyInvitations.filter(
        (i) => i.invitationId !== invitationId,
      ),
    })),
  addPartyTravelInvite: (invite) =>
    set((state) => ({
      pendingPartyTravelInvites: [
        ...state.pendingPartyTravelInvites.filter(
          (t) => t.travelRequestId !== invite.travelRequestId,
        ),
        invite,
      ],
    })),
  removePartyTravelInvite: (travelRequestId) =>
    set((state) => ({
      pendingPartyTravelInvites: state.pendingPartyTravelInvites.filter(
        (t) => t.travelRequestId !== travelRequestId,
      ),
    })),
  appendPartyChatMessage: (message) =>
    set((state) => {
      if (state.partyChatMessages.some((m) => m.messageId === message.messageId)) {
        return state;
      }
      const next = [...state.partyChatMessages, message];
      return { partyChatMessages: next.length > 60 ? next.slice(-60) : next };
    }),
  clearPartyChat: () => set({ partyChatMessages: [] }),
  setOnlinePlayers: (players) => set({ onlinePlayers: [...players] }),
  requestPartyCommand: (cmd) =>
    set((state) => ({
      pendingPartyCommand: {
        ...cmd,
        seq: (state.pendingPartyCommand?.seq ?? 0) + 1,
      },
    })),
  clearPendingPartyCommand: () => set({ pendingPartyCommand: null }),
  toggleGuildPanel: () =>
    set((state) => {
      if (state.activeDialogue) {
        return { guildPanelOpen: false };
      }
      const next = !state.guildPanelOpen;
      return {
        guildPanelOpen: next,
        inventoryPanelOpen: next ? false : state.inventoryPanelOpen,
        equipmentPanelOpen: next ? false : state.equipmentPanelOpen,
        questPanelOpen: next ? false : state.questPanelOpen,
      };
    }),
  setGuildPanelOpen: (open) =>
    set((state) => ({
      guildPanelOpen: open,
      inventoryPanelOpen: open ? false : state.inventoryPanelOpen,
      equipmentPanelOpen: open ? false : state.equipmentPanelOpen,
      questPanelOpen: open ? false : state.questPanelOpen,
    })),
  appendGuildChatMessage: (message) =>
    set((state) => {
      if (state.guildChatMessages.some((m) => m.messageId === message.messageId)) {
        return state;
      }
      const next = [...state.guildChatMessages, message];
      return { guildChatMessages: next.length > 80 ? next.slice(-80) : next };
    }),
  clearGuildChat: () => set({ guildChatMessages: [] }),
  applyGuildPresenceSync: (sync) =>
    set(() => {
      const next: Record<string, GuildMemberLivePresence> = {};
      for (const m of sync.members) {
        next[m.characterId] = {
          isOnline: m.isOnline,
          mapId: m.mapId,
          zoneId: m.zoneId,
          instanceId: m.instanceId,
          level: m.level,
        };
      }
      return { guildPresenceByCharId: next };
    }),
  bumpGuildEventSeq: () => set((state) => ({ guildEventSeq: state.guildEventSeq + 1 })),
  requestGuildCommand: (cmd) =>
    set((state) => ({
      pendingGuildCommand: {
        ...cmd,
        seq: (state.pendingGuildCommand?.seq ?? 0) + 1,
      },
    })),
  clearPendingGuildCommand: () => set({ pendingGuildCommand: null }),
  setSceneInfo: (info) => set({ sceneInfo: info }),
  toggleDebug: () => set((state) => ({ debugEnabled: !state.debugEnabled })),
  setDebugEnabled: (enabled) => set({ debugEnabled: enabled }),
  toggleStatusPanel: () => set((state) => ({ statusPanelOpen: !state.statusPanelOpen })),
  setStatusPanelOpen: (open) => set({ statusPanelOpen: open }),
  toggleInventoryPanel: () =>
    set((state) => {
      if (state.activeDialogue) {
        return { inventoryPanelOpen: false };
      }
      const next = !state.inventoryPanelOpen;
      return {
        inventoryPanelOpen: next,
        equipmentPanelOpen: next ? false : state.equipmentPanelOpen,
        questPanelOpen: next ? false : state.questPanelOpen,
        guildPanelOpen: next ? false : state.guildPanelOpen,
      };
    }),
  setInventoryPanelOpen: (open) =>
    set((state) => ({
      inventoryPanelOpen: open,
      equipmentPanelOpen: open ? false : state.equipmentPanelOpen,
      questPanelOpen: open ? false : state.questPanelOpen,
      guildPanelOpen: open ? false : state.guildPanelOpen,
    })),
  toggleEquipmentPanel: () =>
    set((state) => {
      if (state.activeDialogue) {
        return { equipmentPanelOpen: false };
      }
      const next = !state.equipmentPanelOpen;
      return {
        equipmentPanelOpen: next,
        inventoryPanelOpen: next ? false : state.inventoryPanelOpen,
        questPanelOpen: next ? false : state.questPanelOpen,
        guildPanelOpen: next ? false : state.guildPanelOpen,
      };
    }),
  setEquipmentPanelOpen: (open) =>
    set((state) => ({
      equipmentPanelOpen: open,
      inventoryPanelOpen: open ? false : state.inventoryPanelOpen,
      questPanelOpen: open ? false : state.questPanelOpen,
      guildPanelOpen: open ? false : state.guildPanelOpen,
    })),
  toggleQuestPanel: () =>
    set((state) => {
      if (state.activeDialogue) {
        return { questPanelOpen: false };
      }
      const next = !state.questPanelOpen;
      return {
        questPanelOpen: next,
        inventoryPanelOpen: next ? false : state.inventoryPanelOpen,
        equipmentPanelOpen: next ? false : state.equipmentPanelOpen,
        guildPanelOpen: next ? false : state.guildPanelOpen,
      };
    }),
  setQuestPanelOpen: (open) =>
    set((state) => ({
      questPanelOpen: open,
      inventoryPanelOpen: open ? false : state.inventoryPanelOpen,
      equipmentPanelOpen: open ? false : state.equipmentPanelOpen,
      guildPanelOpen: open ? false : state.guildPanelOpen,
    })),
  setSelectedInventorySlot: (slotIndex) => set({ selectedInventorySlot: slotIndex }),
  setSelectedEquipmentSlot: (slot) => set({ selectedEquipmentSlot: slot }),
  setSelectedQuestId: (questId) => set({ selectedQuestId: questId }),
  setMouseSensitivity: (sensitivity) =>
    set({ mouseSensitivity: Math.min(2.5, Math.max(0.4, sensitivity)) }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setCombat: (combat) => set({ combat }),
  setProgression: (progression) => set({ progression }),
  setSkills: (skills) => set({ skills }),
  setInventory: (inventory) => set({ inventory }),
  setEquipment: (equipment) => set({ equipment }),
  setQuest: (quest) => set({ quest }),
  setDungeon: (dungeon) => set({ dungeon }),
  setPlayerLifeState: (playerLifeState) => set({ playerLifeState }),
  setPlayerResourceSync: (playerResourceSync) => set({ playerResourceSync }),
  setAttributeAllocating: (attributeAllocating) => set({ attributeAllocating }),
  setAttributeError: (attributeError) => set({ attributeError }),
  setConsumableUsePending: (consumableUsePending) => set({ consumableUsePending }),
  setAuthoritativeGameplayState: (authoritativeGameplayState) =>
    set({ authoritativeGameplayState }),
  setDungeonUnlockStatus: (dungeonUnlockStatus) => set({ dungeonUnlockStatus }),
  setTutorial: (tutorial) => set({ tutorial }),
  toggleGuidedPanelCollapsed: () =>
    set((state) => ({ guidedPanelCollapsed: !state.guidedPanelCollapsed })),
  setGuidedPanelCollapsed: (guidedPanelCollapsed) => set({ guidedPanelCollapsed }),
  toggleControlsReminderCollapsed: () =>
    set((state) => ({ controlsReminderCollapsed: !state.controlsReminderCollapsed })),
  requestTutorialCommand: (cmd) =>
    set((state) => ({
      pendingTutorialCommand: {
        ...cmd,
        seq: (state.pendingTutorialCommand?.seq ?? 0) + 1,
      },
    })),
  clearPendingTutorialCommand: () => set({ pendingTutorialCommand: null }),
  setNearbyNpc: (nearbyNpc) => set({ nearbyNpc }),
  setNearbyLoot: (nearbyLoot) => set({ nearbyLoot }),
  setWorldInteraction: (worldInteraction) => set({ worldInteraction }),
  setActiveDialogue: (activeDialogue) => set({ activeDialogue }),
  requestSpawnAtZone: (zoneId) => set({ pendingZoneSpawn: zoneId }),
  clearPendingZoneSpawn: () => set({ pendingZoneSpawn: null }),
  requestSelectDialogueChoice: (choiceId) =>
    set((state) => ({
      pendingDialogueChoice: {
        choiceId,
        seq: (state.pendingDialogueChoice?.seq ?? 0) + 1,
      },
    })),
  clearPendingDialogueChoice: () => set({ pendingDialogueChoice: null }),
  requestCloseDialogue: () =>
    set((state) => ({
      pendingDialogueCloseSeq: state.pendingDialogueCloseSeq + 1,
    })),
  requestAllocateAttribute: (attribute) =>
    set((state) => ({
      pendingAttributeAllocation: {
        attribute,
        seq: (state.pendingAttributeAllocation?.seq ?? 0) + 1,
      },
    })),
  clearPendingAttributeAllocation: () => set({ pendingAttributeAllocation: null }),
  requestCastSkill: (slot) =>
    set((state) => ({
      pendingSkillCast: {
        slot,
        seq: (state.pendingSkillCast?.seq ?? 0) + 1,
      },
    })),
  clearPendingSkillCast: () => set({ pendingSkillCast: null }),
  requestUseInventorySlot: (slotIndex) =>
    set((state) => ({
      pendingInventoryUse: {
        slotIndex,
        seq: (state.pendingInventoryUse?.seq ?? 0) + 1,
      },
    })),
  clearPendingInventoryUse: () => set({ pendingInventoryUse: null }),
  requestDropInventorySlot: (slotIndex, quantity = 1) =>
    set((state) => ({
      pendingInventoryDrop: {
        slotIndex,
        quantity,
        seq: (state.pendingInventoryDrop?.seq ?? 0) + 1,
      },
    })),
  clearPendingInventoryDrop: () => set({ pendingInventoryDrop: null }),
  requestEquipFromInventorySlot: (slotIndex) =>
    set((state) => ({
      pendingEquipFromInventory: {
        slotIndex,
        seq: (state.pendingEquipFromInventory?.seq ?? 0) + 1,
      },
    })),
  clearPendingEquipFromInventory: () => set({ pendingEquipFromInventory: null }),
  requestEquipById: (itemId, slot) =>
    set((state) => ({
      pendingEquipById: {
        itemId,
        slot,
        seq: (state.pendingEquipById?.seq ?? 0) + 1,
      },
    })),
  clearPendingEquipById: () => set({ pendingEquipById: null }),
  requestUnequipSlot: (slot) =>
    set((state) => ({
      pendingUnequipSlot: {
        slot,
        seq: (state.pendingUnequipSlot?.seq ?? 0) + 1,
      },
    })),
  clearPendingUnequipSlot: () => set({ pendingUnequipSlot: null }),
  requestAcceptQuest: (questId) =>
    set((state) => ({
      pendingQuestAccept: {
        questId,
        seq: (state.pendingQuestAccept?.seq ?? 0) + 1,
      },
    })),
  clearPendingQuestAccept: () => set({ pendingQuestAccept: null }),
  requestClaimQuestReward: (questId) =>
    set((state) => ({
      pendingQuestClaim: {
        questId,
        seq: (state.pendingQuestClaim?.seq ?? 0) + 1,
      },
    })),
  clearPendingQuestClaim: () => set({ pendingQuestClaim: null }),
  requestTrackQuest: (questId) =>
    set((state) => ({
      pendingQuestTrack: {
        questId,
        seq: (state.pendingQuestTrack?.seq ?? 0) + 1,
      },
    })),
  clearPendingQuestTrack: () => set({ pendingQuestTrack: null }),
  requestDungeonCommand: (kind, dungeonId) =>
    set((state) => ({
      pendingDungeonCommand: {
        kind,
        dungeonId,
        seq: (state.pendingDungeonCommand?.seq ?? 0) + 1,
      },
    })),
  clearPendingDungeonCommand: () => set({ pendingDungeonCommand: null }),
  setLabyrinthState: (labyrinthState) => set({ labyrinthState }),
  setRaidState: (raidState) => set({ raidState }),
  setFloorProgression: (floorProgression) => set({ floorProgression }),
  setRaidBossDefeated: (raidBossDefeated) => set({ raidBossDefeated }),
  requestRaidCommand: (kind, arg) =>
    set((state) => ({
      pendingRaidCommand: {
        kind,
        skillId: kind === "RAID_ATTACK_BOSS" ? arg : undefined,
        telegraphId: kind === "RAID_PARRY" ? arg : undefined,
        seq: (state.pendingRaidCommand?.seq ?? 0) + 1,
      },
    })),
  clearPendingRaidCommand: () => set({ pendingRaidCommand: null }),
  setScreenStage: (screenStage) => set({ screenStage }),
  setAuthSession: (authUser, authToken) => {
    try {
      sessionStorage.setItem("iro_auth_token", authToken);
    } catch {
      // Ignore storage access errors in restricted contexts
    }
    set({ authUser, authToken, authError: null });
  },
  clearAuthSession: () => {
    try {
      sessionStorage.removeItem("iro_auth_token");
    } catch {
      // Ignore storage access errors
    }
    set({
      screenStage: "AUTH",
      authUser: null,
      authToken: null,
      characters: [],
      loadedCharacter: null,
      authError: null,
      engineStatus: "idle",
    });
  },
  setAuthLoading: (authLoading) => set({ authLoading }),
  setAuthError: (authError) => set({ authError }),
  setCharacters: (characters) => set({ characters }),
  setLoadedCharacter: (loadedCharacter) => set({ loadedCharacter }),
  returnToCharacterSelect: () =>
    set({
      screenStage: "CHARACTER_SELECT",
      loadedCharacter: null,
      engineStatus: "idle",
    }),
}));

if (import.meta.env.DEV && typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>).__IRO_STORE__ = useGameStore;
}
