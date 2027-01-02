import { Engine, Scene, Vector3 } from "@babylonjs/core";
import {
  FLOOR_01_TRANSITION_PORTALS,
  type AuthoritativeGameplayStateSnapshotDTO,
  type DungeonUnlockStatusDTO,
  type FullCharacterSnapshotDTO,
  type GuildChatMessageDTO,
  type GuildPresenceSyncDTO,
  type GuildRealtimeEventDTO,
  type PartyChatMessageDTO,
  type PartyInvitationDTO,
  type PartyInvitationResolvedDTO,
  type PartySnapshotDTO,
  type ServerCharacterProgressionSyncDTO,
  type ServerDungeonEntryResultDTO,
  type ServerFloorProgressionSyncDTO,
  type ServerLabyrinthStateSyncDTO,
  type ServerPartyTravelInviteDTO,
  type ServerPartyTravelResolvedDTO,
  type ServerPlayerLifeStateSyncDTO,
  type ServerPlayerResourceSyncDTO,
  type ServerRaidBossDefeatedDTO,
  type ServerRaidStateSyncDTO,
} from "@infinite-realm/shared";
import { playerApi } from "../../services/playerApi";
import type { GameplayTelemetry, OnlinePlayerEntry } from "../../stores/useGameStore";
import {
  AssetLoader,
  GltfCharacterModel,
  MAIN_PLAYER_CHARACTER_ASSET_ID,
} from "../assets";
import { ThirdPersonCamera } from "../camera/ThirdPersonCamera";
import { LabyrinthSceneBuilder } from "../world/LabyrinthSceneBuilder";
import { CharacterAnimator } from "../character/CharacterAnimator";
import {
  DEFAULT_CAMERA_CONFIG,
  DEFAULT_CHARACTER_CONFIG,
  type CharacterConfig,
  type ThirdPersonCameraConfig,
} from "../character/CharacterConfig";
import { CharacterController } from "../character/CharacterController";
import { PlayerCharacter } from "../character/PlayerCharacter";
import type { CombatHUDState } from "../combat/Combat.types";
import { CombatEffects } from "../combat/CombatEffects";
import { CombatManager } from "../combat/CombatManager";
import { PlayerHealth } from "../combat/PlayerHealth";
import { DungeonManager } from "../dungeon/DungeonManager";
import type { DungeonHUDState } from "../dungeon/types/Dungeon.types";
import { EnemyManager } from "../enemy/EnemyManager";
import { STARTER_EQUIPMENT_ITEMS } from "../equipment/config/EquipmentConfig";
import { EquipmentManager } from "../equipment/EquipmentManager";
import { EquipmentVisualManager } from "../equipment/EquipmentVisualManager";
import type { EquipmentHUDState, EquipmentSlotType } from "../equipment/types/Equipment.types";
import { InputManager } from "../input/InputManager";
import { STARTER_CONSUMABLES } from "../inventory/config/ItemConfig";
import { InventoryManager } from "../inventory/InventoryManager";
import { ItemUseManager } from "../inventory/ItemUseManager";
import { LootDropManager } from "../inventory/LootDropManager";
import type { InventoryHUDState, NearbyLootInfo } from "../inventory/types/Item.types";
import { NPCDialogueManager } from "../npc/NPCDialogueManager";
import { NPCInteractionManager } from "../npc/NPCInteractionManager";
import { NPCManager } from "../npc/NPCManager";
import type { ActiveDialogueSnapshot, NearbyNPCInfo } from "../npc/types/NPC.types";
import { GroundPhysics } from "../physics/GroundPhysics";
import { ProgressionManager } from "../progression/ProgressionManager";
import type { AttributeKey, ProgressionSnapshot } from "../progression/types/Progression.types";
import { QuestManager } from "../quest/QuestManager";
import type { QuestHUDState } from "../quest/types/Quest.types";
import { SkillManager } from "../skills/SkillManager";
import type { SkillHUDState, SkillSlotNumber } from "../skills/types/Skill.types";
import { DEFAULT_WORLD_CONFIG, type WorldConfig } from "../world/config/WorldConfig";
import type { ZoneId } from "../world/config/ZoneConfig";
import { WorldManager } from "../world/WorldManager";
import { PredictionReconciler } from "../network/PredictionReconciler";
import {
  RealtimeClient,
  type NetworkAuthorityMode,
  type NetworkStatusSnapshot,
} from "../network/RealtimeClient";
import { WorldStateRenderer } from "../network/WorldStateRenderer";
import {
  WorldInteractionService,
  type WorldInteractionHUDState,
} from "../interaction";
import {
  NavigationWaypoint3D,
  TutorialManager,
  type TutorialHUDState,
} from "../tutorial";

export interface GameEngineCallbacks {
  readonly onReady?: (
    meshCount: number,
    colliderCount: number,
    npcCount: number,
    enemyCount: number,
  ) => void;
  readonly onError?: (message: string) => void;
  readonly onNetworkStatusChange?: (status: NetworkStatusSnapshot) => void;
  readonly onTelemetry?: (telemetry: GameplayTelemetry) => void;
  readonly onCombatChange?: (combat: CombatHUDState) => void;
  readonly onProgressionChange?: (progression: ProgressionSnapshot) => void;
  readonly onSkillsChange?: (skills: SkillHUDState) => void;
  readonly onInventoryChange?: (inventory: InventoryHUDState) => void;
  readonly onEquipmentChange?: (equipment: EquipmentHUDState) => void;
  readonly onQuestChange?: (quest: QuestHUDState) => void;
  readonly onDungeonChange?: (dungeon: DungeonHUDState) => void;
  readonly onGameplayStateChange?: (state: AuthoritativeGameplayStateSnapshotDTO | null) => void;
  readonly onDungeonUnlockChange?: (status: DungeonUnlockStatusDTO | null) => void;
  readonly onTutorialChange?: (tutorial: TutorialHUDState) => void;
  readonly onSceneInfoChange?: (
    meshCount: number,
    colliderCount: number,
    npcCount: number,
    enemyCount: number,
  ) => void;
  readonly onToggleStatusPanel?: () => void;
  readonly onInventoryOpenChange?: (open: boolean) => void;
  readonly onEquipmentOpenChange?: (open: boolean) => void;
  readonly onQuestOpenChange?: (open: boolean) => void;
  readonly onGuildOpenChange?: (open: boolean) => void;
  readonly onNearbyNpcChange?: (nearbyNpc: NearbyNPCInfo | null) => void;
  readonly onNearbyLootChange?: (nearbyLoot: NearbyLootInfo | null) => void;
  readonly onWorldInteractionChange?: (state: WorldInteractionHUDState) => void;
  readonly onDialogueChange?: (dialogue: ActiveDialogueSnapshot | null) => void;
  readonly onPartyStateChange?: (party: PartySnapshotDTO | null) => void;
  readonly onPartyInvitationReceived?: (invitation: PartyInvitationDTO) => void;
  readonly onPartyInvitationResolved?: (resolved: PartyInvitationResolvedDTO) => void;
  readonly onPartyChatMessage?: (message: PartyChatMessageDTO) => void;
  readonly onOnlinePlayersChange?: (players: readonly OnlinePlayerEntry[]) => void;
  readonly onPartyTravelInvite?: (invite: ServerPartyTravelInviteDTO) => void;
  readonly onPartyTravelResolved?: (resolved: ServerPartyTravelResolvedDTO) => void;
  readonly onGuildPresenceSync?: (sync: GuildPresenceSyncDTO) => void;
  readonly onGuildChatMessage?: (message: GuildChatMessageDTO) => void;
  readonly onGuildEvent?: (event: GuildRealtimeEventDTO) => void;
  readonly onPlayerLifeStateChange?: (state: ServerPlayerLifeStateSyncDTO | null) => void;
  readonly onPlayerResourceSyncChange?: (sync: ServerPlayerResourceSyncDTO | null) => void;
  readonly onAttributeAllocatingChange?: (pending: boolean) => void;
  readonly onAttributeErrorChange?: (error: string | null) => void;
  readonly onConsumableUsePendingChange?: (pending: boolean) => void;
  readonly onLabyrinthStateChange?: (sync: ServerLabyrinthStateSyncDTO) => void;
  readonly onRaidStateChange?: (sync: ServerRaidStateSyncDTO | null) => void;
  readonly onRaidBossDefeated?: (ev: ServerRaidBossDefeatedDTO) => void;
  readonly onFloorProgressionChange?: (sync: ServerFloorProgressionSyncDTO) => void;
}

export interface GameEngineOptions {
  readonly worldConfig?: WorldConfig;
  readonly characterConfig?: CharacterConfig;
  readonly cameraConfig?: ThirdPersonCameraConfig;
  readonly callbacks?: GameEngineCallbacks;
  readonly initialMouseSensitivity?: number;
  readonly initialCharacter?: FullCharacterSnapshotDTO | null;
  readonly authToken?: string | null;
}

export class GameEngine {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly assetLoader: AssetLoader;
  private readonly input: InputManager;
  private readonly physics: GroundPhysics;
  private readonly worldManager: WorldManager;
  private readonly labyrinthSceneBuilder: LabyrinthSceneBuilder;
  private readonly npcManager: NPCManager;
  private readonly npcInteractionManager: NPCInteractionManager;
  private readonly npcDialogueManager: NPCDialogueManager;
  private readonly enemyManager: EnemyManager;
  private readonly progressionManager: ProgressionManager;
  private readonly playerHealth: PlayerHealth;
  private readonly combatEffects: CombatEffects;
  private readonly combatManager: CombatManager;
  private readonly skillManager: SkillManager;
  private readonly inventoryManager: InventoryManager;
  private readonly itemUseManager: ItemUseManager;
  private readonly lootDropManager: LootDropManager;
  private readonly equipmentVisualManager: EquipmentVisualManager;
  private readonly equipmentManager: EquipmentManager;
  private readonly questManager: QuestManager;
  private readonly dungeonManager: DungeonManager;
  private readonly character: PlayerCharacter;
  private readonly camera: ThirdPersonCamera;
  private readonly controller: CharacterController;
  private readonly realtimeClient: RealtimeClient;
  private readonly predictionReconciler: PredictionReconciler;
  private readonly worldStateRenderer: WorldStateRenderer;
  private readonly worldInteractionService: WorldInteractionService;
  private readonly tutorialManager: TutorialManager;
  private readonly navigationWaypoint3D: NavigationWaypoint3D;
  private readonly callbacks: GameEngineCallbacks;
  private readonly persistedCharacterId: string | null;
  private readonly authToken: string | null;
  private readonly onlineSessionExpected: boolean;

  private isDisposed = false;
  private debugFrozenSimulation = false;
  private debugCameraOverride = false;
  private savedDebugFogDensity: number | null = null;
  private autoSaveAccumulator = 0;
  private networkSendAccumulator = 0;
  private onlineDungeonEntryOpen = false;
  private onlineDungeonExitConfirmOpen = false;
  private onlineDungeonResultOpen = false;
  private currentServerDungeonInstanceId = "";
  private currentServerDungeonClaimId = "";
  private lastOnlinePlayersSignature = "";
  private lastNetworkMode: NetworkAuthorityMode = "OFFLINE";
  private lastSyncedWorldSnapshot: unknown = null;
  private lastSyncedDungeonId = "";
  private localSimTicksExecuted = 0;
  private serverSyncTicksExecuted = 0;
  private reconcileSnapCount = 0;
  private reconcileLerpCount = 0;
  private reconcileNoneCount = 0;
  private maxServerClientYError = 0;
  private maxServerClientXZError = 0;
  private authoritativeGameplayState: AuthoritativeGameplayStateSnapshotDTO | null = null;
  private authoritativeDungeonUnlock: DungeonUnlockStatusDTO | null = null;
  private lastDungeonEntryResult: ServerDungeonEntryResultDTO | null = null;
  private attributeAllocPending = false;
  private consumableUsePending = false;
  private maxServerTerrainYError = 0;
  private lastServerPosition: { readonly x: number; readonly y: number; readonly z: number } | null = null;
  private backendRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  private inventoryOpen = false;
  private equipmentOpen = false;
  private questOpen = false;
  private guildOpen = false;
  private elapsedSeconds = 0;
  private telemetryAccumulator = 0;
  private slowHudAccumulator = 0;
  private lastTelemetry: GameplayTelemetry | null = null;
  private lastNearbyNpcId: string | null = null;
  private lastNearbyLootKey: string | null = null;
  private lastNearbyNpc: NearbyNPCInfo | null = null;
  private lastNearbyLoot: NearbyLootInfo | null = null;
  private lastKnownInDungeon = false;
  private lastZoneId: string | null = null;
  private unsubscribeDialogue: (() => void) | null = null;
  private unsubscribeProgression: (() => void) | null = null;
  private unsubscribeInventory: (() => void) | null = null;
  private unsubscribeEquipment: (() => void) | null = null;
  private unsubscribeQuest: (() => void) | null = null;
  private unsubscribeDungeon: (() => void) | null = null;
  private unsubscribeMapLoaded: (() => void) | null = null;

  private readonly handleResize = (): void => {
    if (!this.isDisposed) {
      this.engine.resize();
    }
  };

  constructor(canvas: HTMLCanvasElement, options: GameEngineOptions = {}) {
    this.callbacks = options.callbacks ?? {};
    this.persistedCharacterId = options.initialCharacter?.id ?? null;
    this.authToken = options.authToken ?? null;
    this.onlineSessionExpected = Boolean(this.authToken && this.persistedCharacterId);
    const worldConfig = options.worldConfig ?? DEFAULT_WORLD_CONFIG;
    const baseCharConfig = options.characterConfig ?? DEFAULT_CHARACTER_CONFIG;
    const camConfig = options.cameraConfig ?? DEFAULT_CAMERA_CONFIG;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      antialias: true,
    });

    this.scene = new Scene(this.engine);
    // Gameplay uses InputManager + GroundPhysics, never pointer-move mesh raypicking
    this.scene.skipPointerMovePicking = true;
    this.assetLoader = new AssetLoader(this.scene);
    this.physics = new GroundPhysics(0);
    this.worldManager = new WorldManager(this.scene, this.physics, worldConfig);

    this.npcManager = new NPCManager(
      this.scene,
      this.physics,
      this.worldManager.getShadowGenerator(),
      this.assetLoader,
    );
    this.labyrinthSceneBuilder = new LabyrinthSceneBuilder(this.scene, this.physics);
    this.npcManager.loadNPCsForMap(worldConfig.defaultMapId);
    this.npcInteractionManager = new NPCInteractionManager(this.npcManager, this.physics);
    this.npcDialogueManager = new NPCDialogueManager();

    this.enemyManager = new EnemyManager(
      this.scene,
      this.physics,
      this.worldManager.getShadowGenerator(),
      undefined,
      this.assetLoader,
    );
    // Task 015-A: ONLY spawn local prototype enemies when running in explicit OFFLINE mode.
    // When authenticated ONLINE, WorldStateRenderer renders all enemies strictly from Colyseus WorldState!
    if (!this.onlineSessionExpected) {
      this.enemyManager.loadEnemiesForMap(worldConfig.defaultMapId);
    }
    this.progressionManager = new ProgressionManager();
    this.playerHealth = new PlayerHealth(this.progressionManager.getDerivedStats().maxHp);
    this.combatEffects = new CombatEffects(this.scene);

    const defaultSpawn = this.worldManager.getDefaultSpawn();
    const charConfig: CharacterConfig = {
      ...baseCharConfig,
      spawnPosition: defaultSpawn.position,
    };

    this.character = new PlayerCharacter(
      this.scene,
      charConfig,
      this.worldManager.getShadowGenerator(),
    );
    this.character.setRotationY(defaultSpawn.rotationY);

    this.camera = new ThirdPersonCamera(
      this.scene,
      canvas,
      this.physics,
      this.character.getPosition(),
      charConfig.cameraTargetOffsetY,
      camConfig,
    );

    if (options.initialMouseSensitivity !== undefined) {
      this.camera.setMouseSensitivity(options.initialMouseSensitivity);
    }

    this.input = new InputManager();
    this.input.attach(canvas);

    this.controller = new CharacterController(
      this.character,
      this.input,
      this.camera,
      this.physics,
      new CharacterAnimator(),
    );

    // Task 015-A — Authoritative Colyseus Realtime Client + Prediction Reconciler
    this.predictionReconciler = new PredictionReconciler();
    this.realtimeClient = new RealtimeClient({
      onStatusChange: (status) => {
        if (this.isDisposed) return;
        const prevMode = this.lastNetworkMode;
        this.lastNetworkMode = status.mode;
        this.callbacks.onNetworkStatusChange?.(status);
        if (status.mode === "ONLINE" && prevMode !== "ONLINE") {
          this.combatManager.pushSystemEvent(
            `Đã kết nối Server Authoritative (${status.onlinePlayers} người chơi · 20 Hz)`,
          );
        } else if (status.mode === "RECONNECTING" || status.mode === "DISCONNECTED") {
          this.worldStateRenderer.clearAllDynamicEntities();
          this.predictionReconciler.reset();
          this.lastSyncedWorldSnapshot = null;
          this.lastSyncedDungeonId = "";
        }
      },
      onWorldStateChange: (worldSnap) => {
        if (this.isDisposed || !this.onlineSessionExpected) return;
        const sid = this.realtimeClient.getSessionId();
        const local = sid ? worldSnap.players.get(sid) ?? null : null;
        const nextDungeonId = local?.dungeonInstanceId ?? "";
        this.lastSyncedWorldSnapshot = worldSnap;
        this.lastSyncedDungeonId = nextDungeonId;
        this.syncOnlineDungeonMapTransition(nextDungeonId);
        this.worldStateRenderer.syncFromWorldState(worldSnap, sid, nextDungeonId);
        if (local) {
          this.syncLocalPlayerFromServer(local);
        }
        // Publish compact online player directory for Party Invite UI
        const directory: OnlinePlayerEntry[] = [];
        worldSnap.players.forEach((p) => {
          if (p.characterId && p.characterId !== this.persistedCharacterId) {
            directory.push({
              characterId: p.characterId,
              name: p.name,
              level: p.level,
              zoneId: p.zoneId,
            });
          }
        });
        directory.sort((a, b) => a.name.localeCompare(b.name));
        const sig = directory.map((d) => `${d.characterId}:${d.level}:${d.zoneId}`).join("|");
        if (sig !== this.lastOnlinePlayersSignature) {
          this.lastOnlinePlayersSignature = sig;
          this.callbacks.onOnlinePlayersChange?.(directory);
        }
        this.emitSceneInfoSnapshot(false);
      },
      onCombatHit: (ev) => {
        if (this.isDisposed) return;
        const groundY = this.physics.getSurfaceHeightForCamera(ev.x, ev.z);
        const hitPos = new Vector3(ev.x, Math.max(groundY, ev.y - 1.0), ev.z);
        this.combatEffects.spawnHitBurst(hitPos, ev.isCritical);
        if (ev.targetType === "ENEMY") {
          this.worldStateRenderer.triggerEnemyHitFlash(ev.targetId);
        }
        if (ev.attackerType === "PLAYER" && ev.attackerId === this.realtimeClient.getSessionId()) {
          if (ev.isCritical) {
            this.combatManager.recordServerCritical(ev.damage);
          }
          this.combatManager.pushSystemEvent(
            `[Server] Gây ${ev.damage} sát thương${ev.isCritical ? " (CHÍ MẠNG!)" : ""} (${ev.remainingHp}/${ev.maxHp} HP)`,
          );
        } else if (ev.attackerType === "PLAYER" && ev.attackerId) {
          this.worldStateRenderer.triggerRemotePlayerAction(ev.attackerId, "ATTACK");
        }
        if (ev.targetType === "PLAYER" && ev.targetId === this.realtimeClient.getSessionId()) {
          this.controller.triggerHurtAnim();
          this.combatManager.pushSystemEvent(
            `[Server] Nhận ${ev.damage} sát thương (${ev.remainingHp}/${ev.maxHp} HP)`,
          );
        } else if (ev.targetType === "PLAYER" && ev.targetId) {
          this.worldStateRenderer.triggerRemotePlayerAction(ev.targetId, "HURT");
        }
      },
      onEnemyDied: (ev) => {
        if (this.isDisposed) return;
        const groundY = this.physics.getSurfaceHeightForCamera(ev.x, ev.z);
        this.combatEffects.spawnDeathBurst(new Vector3(ev.x, groundY, ev.z));
        if (ev.killerSessionId === this.realtimeClient.getSessionId()) {
          this.combatManager.pushSystemEvent(
            `[Server] Đã hạ gục ${ev.enemyName}! (+${ev.expReward} EXP)`,
          );
          this.scheduleAuthoritativeBackendRefresh();
        }
      },
      onSkillCast: (ev) => {
        if (this.isDisposed) return;
        this.worldStateRenderer.triggerServerSkillVfx(ev);
        if (ev.casterId === this.realtimeClient.getSessionId()) {
          this.controller.triggerSkillAnim();
        } else if (ev.casterId) {
          this.worldStateRenderer.triggerRemotePlayerAction(ev.casterId, "SKILL");
        }
      },
      onBossTelegraph: (ev) => {
        if (this.isDisposed) return;
        this.worldStateRenderer.spawnServerBossTelegraph(ev);
        this.combatManager.pushSystemEvent(`[Boss] ${ev.skillName} — Né khỏi vùng cảnh báo!`);
      },
      onLootClaimed: (ev) => {
        if (this.isDisposed) return;
        if (ev.claimerSessionId === this.realtimeClient.getSessionId()) {
          this.combatManager.pushSystemEvent(
            `[Server] Đã nhặt ${ev.itemName} ×${ev.quantity}`,
          );
          this.scheduleAuthoritativeBackendRefresh();
        }
      },
      onDungeonUpdate: (ev) => {
        if (this.isDisposed) return;
        if (ev.instanceId) {
          this.currentServerDungeonClaimId = ev.instanceId;
        }
        if (ev.type === "DUNGEON_WAVE_CLEARED") {
          this.combatManager.pushSystemEvent(
            `[Server] Đã hoàn thành Đợt ${ev.waveNumber}/3!`,
          );
        } else if (ev.type === "DUNGEON_COMPLETED") {
          this.onlineDungeonResultOpen = true;
          this.combatManager.pushSystemEvent(
            "[Server] CHIẾN THẮNG! Ancient Ruin Guardian đã bị hạ gục!",
          );
          this.scheduleAuthoritativeBackendRefresh();
        }
      },
      onServerReject: (ev) => {
        if (this.isDisposed) return;
        this.worldInteractionService?.handleServerReject(ev.code, ev.message);
        if (ev.code !== "STALE_OR_REPLAYED_INPUT_SEQ") {
          this.combatManager.pushSystemEvent(`[Server] ${ev.message}`);
        }
        if (this.attributeAllocPending) {
          this.attributeAllocPending = false;
          this.callbacks.onAttributeAllocatingChange?.(false);
          this.callbacks.onAttributeErrorChange?.(ev.message);
        }
        if (this.consumableUsePending) {
          this.consumableUsePending = false;
          this.callbacks.onConsumableUsePendingChange?.(false);
        }
      },
      onPartyStateChange: (party) => {
        if (this.isDisposed) return;
        this.callbacks.onPartyStateChange?.(party);
      },
      onPartyInvitationReceived: (invitation) => {
        if (this.isDisposed) return;
        this.callbacks.onPartyInvitationReceived?.(invitation);
        this.combatManager.pushSystemEvent(
          `[Party] ${invitation.inviterName} mời bạn gia nhập Party!`,
        );
      },
      onPartyInvitationResolved: (resolved) => {
        if (this.isDisposed) return;
        this.callbacks.onPartyInvitationResolved?.(resolved);
      },
      onPartyChatMessage: (message) => {
        if (this.isDisposed) return;
        this.callbacks.onPartyChatMessage?.(message);
      },
      onPartyNotification: (notification) => {
        if (this.isDisposed) return;
        this.combatManager.pushSystemEvent(`[Party] ${notification.message}`);
      },
      onGuildPresenceSync: (sync) => {
        if (this.isDisposed) return;
        this.callbacks.onGuildPresenceSync?.(sync);
      },
      onGuildChatMessage: (message) => {
        if (this.isDisposed) return;
        this.callbacks.onGuildChatMessage?.(message);
      },
      onGuildEvent: (event) => {
        if (this.isDisposed) return;
        this.callbacks.onGuildEvent?.(event);
        this.combatManager.pushSystemEvent(`[Guild] ${event.summary}`);
      },
      onMapTransferComplete: (ev) => {
        if (this.isDisposed) return;
        // Cleanly clear all previous room's dynamic entities (0 duplicate meshes & 0 leak!)
        this.worldStateRenderer.clearAllDynamicEntities();
        this.predictionReconciler.reset();
        this.controller.teleportTo(ev.position.x, ev.position.y, ev.position.z, ev.rotationY);
        this.camera.snapToTarget(this.character.getPosition());
        this.combatManager.pushSystemEvent(
          `[World] Đã chuyển sang ${ev.zoneKey} (${ev.instanceKey}) an toàn.`,
        );
        this.emitSceneInfoSnapshot(false);
      },
      onMapTransferFailed: (ev) => {
        if (this.isDisposed) return;
        this.combatManager.pushSystemEvent(`[World] ${ev.message}`);
      },
      onPartyTravelInvite: (invite) => {
        if (this.isDisposed) return;
        this.callbacks.onPartyTravelInvite?.(invite);
        this.combatManager.pushSystemEvent(
          `[Party] ${invite.leaderName} mời cả nhóm di chuyển tới ${invite.destinationZoneName}!`,
        );
      },
      onPartyTravelResolved: (resolved) => {
        if (this.isDisposed) return;
        this.callbacks.onPartyTravelResolved?.(resolved);
      },
      onWorldInteractStarted: (dto) => {
        if (this.isDisposed) return;
        this.worldInteractionService?.handleServerInteractStarted(dto);
      },
      onWorldInteractResult: (dto) => {
        if (this.isDisposed) return;
        this.worldInteractionService?.handleServerInteractResult(dto);
      },
      onWorldDiscoverySync: (progress) => {
        if (this.isDisposed) return;
        this.worldInteractionService?.handleServerDiscoverySync(progress);
      },
      onWorldInteractableState: (nodes) => {
        if (this.isDisposed) return;
        this.worldInteractionService?.handleServerNodeStates(nodes);
      },
      onQuestProgressSync: (sync) => {
        if (this.isDisposed) return;
        this.questManager.applyAuthoritativeSync(sync);
        this.callbacks.onQuestChange?.(this.questManager.getHUDState());
        this.syncTutorialHUD();
      },
      onGameplayStateSync: (sync) => {
        if (this.isDisposed) return;
        this.authoritativeGameplayState = sync.gameplayState;
        this.authoritativeDungeonUnlock = sync.gameplayState.dungeonUnlock;
        this.callbacks.onGameplayStateChange?.(this.authoritativeGameplayState);
        this.callbacks.onDungeonUnlockChange?.(this.authoritativeDungeonUnlock);
        this.syncTutorialHUD();
      },
      onDungeonUnlockStatus: (status) => {
        if (this.isDisposed) return;
        this.authoritativeDungeonUnlock = status;
        this.callbacks.onDungeonUnlockChange?.(this.authoritativeDungeonUnlock);
        this.syncTutorialHUD();
      },
      onDungeonEntryResult: (res) => {
        if (this.isDisposed) return;
        this.lastDungeonEntryResult = res;
        if (res.unlockStatus) {
          this.authoritativeDungeonUnlock = res.unlockStatus;
          this.callbacks.onDungeonUnlockChange?.(this.authoritativeDungeonUnlock);
        }
        if (res.gameplayState) {
          this.authoritativeGameplayState = res.gameplayState;
          this.callbacks.onGameplayStateChange?.(this.authoritativeGameplayState);
        }
        if (!res.ok) {
          this.combatManager.pushSystemEvent(`[Dungeon] ${res.message}`);
          this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
        }
        this.syncTutorialHUD();
      },
      onPlayerLifeStateSync: (sync) => {
        if (this.isDisposed) return;
        this.playerHealth.hydrate(sync.hp, sync.maxHp);
        this.skillManager.mp.setCurrentMp(sync.mp);
        this.controller.setDead(sync.isDead);
        if (sync.isDead) {
          this.input.resetAll();
          if (sync.reason === "PLAYER_DIED") {
            this.combatManager.pushSystemEvent(
              sync.dungeonFailed
                ? "[Dungeon] Bạn đã tử trận — lượt Dungeon thất bại. Đang hồi sinh tại Sanctuary Plaza sau 5 giây..."
                : "[Combat] Bạn đã tử trận! Đang hồi sinh tại Sanctuary Plaza sau 5 giây...",
            );
          }
        } else if (sync.reason === "PLAYER_RESPAWNED" || sync.reason === "RECONNECT_RESPAWNED") {
          this.predictionReconciler.reset();
          this.input.resetAll();
          this.controller.teleportTo(
            sync.position.x,
            sync.position.y,
            sync.position.z,
            sync.position.rotationY,
          );
          this.camera.snapToTarget(this.character.getPosition());
          this.combatManager.pushSystemEvent(
            `[Respawn] Đã hồi sinh tại ${sync.respawnZoneName} với đầy đủ HP và MP.`,
          );
        }
        this.callbacks.onPlayerLifeStateChange?.(sync);
        this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
        this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
      },
      onPlayerResourceSync: (sync) => {
        if (this.isDisposed) return;
        this.playerHealth.hydrate(sync.hp, sync.maxHp);
        this.skillManager.mp.setCurrentMp(sync.mp);
        if (this.consumableUsePending) {
          this.consumableUsePending = false;
          this.callbacks.onConsumableUsePendingChange?.(false);
        }
        if (sync.lastUsedItem) {
          const deltaLabel =
            sync.lastUsedItem.healedHp > 0
              ? `+${sync.lastUsedItem.healedHp} HP`
              : `+${sync.lastUsedItem.restoredMp} MP`;
          this.combatManager.pushSystemEvent(
            `[Vật phẩm] Đã dùng ${sync.lastUsedItem.itemName} (${deltaLabel}).`,
          );
        }
        this.callbacks.onPlayerResourceSyncChange?.(sync);
        this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
        this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
      },
      onCharacterProgressionSync: (sync) => {
        if (this.isDisposed) return;
        if (this.attributeAllocPending) {
          this.attributeAllocPending = false;
          this.callbacks.onAttributeAllocatingChange?.(false);
        }
        this.callbacks.onAttributeErrorChange?.(null);
        if (this.consumableUsePending) {
          this.consumableUsePending = false;
          this.callbacks.onConsumableUsePendingChange?.(false);
        }
        this.progressionManager.hydrate({
          level: sync.progression.level,
          exp: sync.progression.exp,
          attributePoints: sync.progression.attributePoints,
          totalKills: sync.progression.totalKills,
          attributes: {
            str: sync.baseStats.str,
            vit: sync.baseStats.vit,
            agi: sync.baseStats.agi,
            dex: sync.baseStats.dex,
          },
        });
        if (sync.inventory) {
          this.inventoryManager.hydrate(
            sync.inventory.items,
            sync.gold ?? this.inventoryManager.getInventorySnapshot().gold,
          );
        }
        if (sync.equipment) {
          this.equipmentManager.hydrate(sync.equipment);
        }
        this.playerHealth.hydrate(sync.baseStats.currentHp, sync.finalStats.maxHp);
        this.skillManager.mp.setCurrentMp(sync.baseStats.currentMp);
        this.callbacks.onProgressionChange?.(this.progressionManager.getSnapshot());
        this.emitEquipmentAndCombatSnapshots();
      },
      onLabyrinthStateSync: (sync) => {
        if (this.isDisposed) return;
        this.labyrinthSceneBuilder.setInteriorActive(sync.inLabyrinth);
        this.predictionReconciler.reset();
        this.controller.teleportTo(sync.position.x, sync.position.y, sync.position.z);
        this.camera.snapToTarget(this.character.getPosition());
        this.callbacks.onLabyrinthStateChange?.(sync);
        if (!sync.inLabyrinth) {
          this.callbacks.onRaidStateChange?.(null);
        }
      },
      onRaidStateSync: (sync) => {
        if (this.isDisposed) return;
        this.labyrinthSceneBuilder.updateRaidVisuals(sync);
        this.callbacks.onRaidStateChange?.(sync);
      },
      onRaidBossDefeated: (ev) => {
        if (this.isDisposed) return;
        this.combatManager.pushSystemEvent(
          `[Floor Boss Clear] ${ev.bossName} đã bị đánh bại! Tầng 2 đã mở khóa toàn máy chủ (+${ev.expGained} EXP, +${ev.goldGained} Gold).`,
        );
        this.callbacks.onRaidBossDefeated?.(ev);
      },
      onFloorProgressionSync: (sync) => {
        if (this.isDisposed) return;
        this.callbacks.onFloorProgressionChange?.(sync);
      },
    });

    this.inventoryManager = new InventoryManager();
    if (!options.initialCharacter) {
      for (const starter of STARTER_CONSUMABLES) {
        this.inventoryManager.addItem(starter.itemId, starter.quantity, true, false);
      }
      for (const equipId of STARTER_EQUIPMENT_ITEMS) {
        this.inventoryManager.addItem(equipId, 1, true, false);
      }
    }
    this.lootDropManager = new LootDropManager(this.scene, this.physics, this.inventoryManager);

    this.equipmentVisualManager = new EquipmentVisualManager(
      this.scene,
      this.character,
      this.worldManager.getShadowGenerator(),
      this.assetLoader,
    );
    this.equipmentManager = new EquipmentManager(this.inventoryManager, this.progressionManager, {
      onVisualSlotChanged: (slot, equipment) => {
        this.equipmentVisualManager.updateSlotVisual(slot, equipment);
      },
    });

    this.questManager = new QuestManager(this.progressionManager, this.inventoryManager, {
      equipment: this.equipmentManager,
      onLevelUpFromQuest: (newLevel, pointsGained) => {
        this.combatEffects.spawnLevelUpBurst(this.character.getPosition());
        this.combatManager.pushSystemEvent(
          `LÊN CẤP! Đạt Level ${newLevel} (+${pointsGained} điểm thuộc tính từ nhiệm vụ)`,
        );
      },
    });

    // Event-driven item collection -> only fires AFTER InventoryManager.addItem succeeds (added > 0)
    this.inventoryManager.setOnItemAddedListener((itemId, quantityAdded) => {
      this.questManager.eventBus.emit({
        type: "ITEM_COLLECTED",
        itemId,
        quantityAdded,
      });
    });

    this.combatManager = new CombatManager(this.enemyManager, this.playerHealth, this.physics, {
      progression: this.progressionManager,
      equipment: this.equipmentManager,
      effects: this.combatEffects,
      callbacks: {
        onPlayerAttackAnim: () => this.controller.triggerAttackAnim(),
        onPlayerHurtAnim: () => this.controller.triggerHurtAnim(),
        onPlayerDeath: () => {
          this.controller.setDead(true);
          if (this.npcDialogueManager.isDialogueOpen()) {
            this.npcDialogueManager.closeDialogue();
          }
          if (this.inventoryOpen) {
            this.setInventoryOpen(false);
          }
          if (this.equipmentOpen) {
            this.setEquipmentOpen(false);
          }
          if (this.questOpen) {
            this.setQuestOpen(false);
          }
          if (this.guildOpen) {
            this.setGuildOpen(false);
          }
          this.dungeonManager.onPlayerDied();
          this.input.resetAll();
        },
        onEnemyKilled: (enemy) => {
          this.questManager.eventBus.emit({
            type: "ENEMY_KILLED",
            enemyInstanceId: enemy.getId(),
            enemyPreset: enemy.config.visual.preset,
            enemyName: enemy.config.name,
            deathCycleId: enemy.getDeathCycleCount(),
          });
          this.dungeonManager.onEnemyKilled(enemy);
          // Task 014-A: Enemy kill EXP, loot grants, quest progress, and dungeon wave clears
          // are strictly SERVER_EVENT operations (never reported directly by client HTTP).
          // Persistent kill/loot sync will be driven by Colyseus authoritative combat in Task 015+.
          const drops = this.lootDropManager.spawnLootForEnemy(enemy);
          if (drops.length > 0) {
            const label = drops.map((d) => `${d.item.name} ×${d.getQuantity()}`).join(", ");
            this.combatManager.pushSystemEvent(`${enemy.config.name} rơi vật phẩm: ${label}`);
          }
        },
      },
    });

    this.skillManager = new SkillManager(
      this.scene,
      this.enemyManager,
      this.combatManager,
      this.progressionManager,
      this.playerHealth,
      this.physics,
      {
        onPlayerCastAnim: () => this.controller.triggerSkillAnim(),
      },
    );

    this.itemUseManager = new ItemUseManager(
      this.inventoryManager.itemDb,
      this.playerHealth,
      this.skillManager.mp,
    );
    this.inventoryManager.setItemUseManager(this.itemUseManager);

    this.worldStateRenderer = new WorldStateRenderer(
      this.scene,
      this.physics,
      this.inventoryManager.itemDb,
      this.skillManager.effects,
      this.worldManager.getShadowGenerator(),
      this.assetLoader,
    );

    this.worldInteractionService = new WorldInteractionService(
      this.scene,
      this.physics,
      {
        isOnline: () => this.onlineSessionExpected && this.realtimeClient.isOnline(),
        sendWorldInteractStart: (id, reqId) =>
          this.realtimeClient.sendWorldInteractStart(id, reqId),
        sendWorldInteractComplete: (id, reqId) =>
          this.realtimeClient.sendWorldInteractComplete(id, reqId),
        requestWorldDiscoverySync: (floorId) =>
          this.realtimeClient.requestWorldDiscoverySync(floorId),
      },
      {
        onGrantOfflineRewards: (res) => {
          if (res.expGained > 0) this.progressionManager.grantExp(res.expGained);
          if (res.goldGained > 0) this.inventoryManager.addGold(res.goldGained);
          for (const it of res.items) {
            this.inventoryManager.addItem(it.itemId, it.quantity, true, true);
          }
        },
        onOnlineRewardConfirmed: (res) => {
          const itemStr = res.items.map((i) => `${i.itemName} ×${i.quantity}`).join(", ");
          const summary = [
            res.expGained > 0 ? `+${res.expGained} EXP` : "",
            res.goldGained > 0 ? `+${res.goldGained} Gold` : "",
            itemStr,
          ]
            .filter(Boolean)
            .join(" · ");
          if (summary) {
            this.combatManager.pushSystemEvent(`[Khám phá] ${summary}`);
          }
          this.scheduleAuthoritativeBackendRefresh();
        },
      },
    );
    this.worldInteractionService.loadForMap(
      worldConfig.defaultMapId,
      this.worldManager.getTerrainBuilder()?.heightProvider,
    );
    this.unsubscribeMapLoaded = this.worldManager.onMapLoaded((runtime) => {
      this.worldInteractionService.loadForMap(
        runtime.config.id,
        runtime.terrain?.heightProvider,
      );
    });
    // Task 019-B: Asynchronously swap local PlayerCharacter to the production Anime 3D Swordsman GLB
    // while keeping ProceduralAnimeCharacterModel intact as instant zero-latency fallback.
    void this.upgradeLocalPlayerToAnimeGltf();
    if (this.onlineSessionExpected && this.authToken && this.persistedCharacterId) {
      void this.realtimeClient.connect(this.authToken, this.persistedCharacterId);
    } else {
      this.callbacks.onNetworkStatusChange?.(this.realtimeClient.getStatusSnapshot());
    }

    this.dungeonManager = new DungeonManager(
      this.scene,
      this.physics,
      this.enemyManager,
      this.combatManager,
      this.progressionManager,
      this.inventoryManager,
      {
        worldManager: this.worldManager,
        npcManager: this.npcManager,
        enemyManager: this.enemyManager,
        lootDropManager: this.lootDropManager,
        combatManager: this.combatManager,
        skillManager: this.skillManager,
        playerHealth: this.playerHealth,
        character: this.character,
        controller: this.controller,
        camera: this.camera,
        equipmentVisualManager: this.equipmentVisualManager,
      },
      {
        onLevelUpFromDungeon: (newLevel, pointsGained) => {
          this.combatEffects.spawnLevelUpBurst(this.character.getPosition());
          this.combatManager.pushSystemEvent(
            `LÊN CẤP! Đạt Level ${newLevel} (+${pointsGained} điểm thuộc tính từ Dungeon)`,
          );
        },
      },
    );

    this.unsubscribeInventory = this.inventoryManager.subscribe((snapshot) => {
      this.callbacks.onInventoryChange?.(snapshot);
    });

    this.unsubscribeEquipment = this.equipmentManager.subscribe((snapshot) => {
      this.playerHealth.setMaxHp(snapshot.finalStats.maxHp);
      this.callbacks.onEquipmentChange?.(snapshot);
      this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
    });

    this.unsubscribeQuest = this.questManager.subscribe((snapshot) => {
      this.callbacks.onQuestChange?.(snapshot);
    });

    this.unsubscribeDungeon = this.dungeonManager.subscribe((snapshot) => {
      if (snapshot.entryPanelOpen || snapshot.exitConfirmOpen || snapshot.resultModalOpen) {
        if (this.inventoryOpen) this.setInventoryOpen(false);
        if (this.equipmentOpen) this.setEquipmentOpen(false);
        if (this.questOpen) this.setQuestOpen(false);
        if (this.guildOpen) this.setGuildOpen(false);
      }
      this.syncModalControlLock();
      this.callbacks.onDungeonChange?.(snapshot);
    });

    // Hydrate all gameplay managers from authoritative backend character snapshot (Task 014)
    if (options.initialCharacter) {
      const c = options.initialCharacter;
      this.progressionManager.hydrate({
        level: c.progression.level,
        exp: c.progression.exp,
        attributePoints: c.progression.attributePoints,
        totalKills: c.progression.totalKills,
        attributes: {
          str: c.baseStats.str,
          vit: c.baseStats.vit,
          agi: c.baseStats.agi,
          dex: c.baseStats.dex,
        },
      });
      this.inventoryManager.hydrate(c.inventory.items, c.gold);
      this.equipmentManager.hydrate(c.equipment);
      this.playerHealth.hydrate(c.baseStats.currentHp, c.finalStats.maxHp);
      this.skillManager.mp.setCurrentMp(c.baseStats.currentMp);
      this.questManager.hydrate(c.quests);
      if (c.gameplayState) {
        this.authoritativeGameplayState = c.gameplayState;
      }
      if (c.dungeonUnlockStatus) {
        this.authoritativeDungeonUnlock = c.dungeonUnlockStatus;
      }
      this.controller.teleportTo(
        c.position.x,
        c.position.y,
        c.position.z,
        c.position.rotationY,
      );
      this.camera.snapToTarget(this.character.getPosition());
    }

    // Task 020-D: Guided HUD & Floor 1 Tutorial Engine (presentation layer over authoritative state)
    this.tutorialManager = new TutorialManager(playerApi);
    this.navigationWaypoint3D = new NavigationWaypoint3D(this.scene);
    this.tutorialManager.setOnStateChange((tutorialState) => {
      if (this.isDisposed) return;
      this.callbacks.onTutorialChange?.(tutorialState);
      const nav = tutorialState.navigation;
      if (nav && nav.showWorldMarker && !this.lastKnownInDungeon) {
        const groundY = this.physics.getTerrainHeightAt(nav.worldX, nav.worldZ);
        this.navigationWaypoint3D.setTarget({ x: nav.worldX, y: groundY, z: nav.worldZ });
      } else {
        this.navigationWaypoint3D.setTarget(null);
      }
    });
    this.tutorialManager.hydrateCharacter({
      authToken: this.authToken,
      characterId: this.persistedCharacterId,
      initialProgress: options.initialCharacter?.tutorialProgress ?? null,
    });
    if (this.authoritativeGameplayState) {
      this.callbacks.onGameplayStateChange?.(this.authoritativeGameplayState);
    }
    if (this.authoritativeDungeonUnlock) {
      this.callbacks.onDungeonUnlockChange?.(this.authoritativeDungeonUnlock);
    }

    this.unsubscribeProgression = this.progressionManager.subscribe((snapshot) => {
      const finalStats = this.equipmentManager.getFinalStats(snapshot.attributes);
      this.playerHealth.setMaxHp(finalStats.maxHp);
      this.callbacks.onProgressionChange?.(snapshot);
      this.callbacks.onEquipmentChange?.(this.equipmentManager.getEquipmentSnapshot());
      this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
      this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
    });

    this.unsubscribeDialogue = this.npcDialogueManager.subscribe((dialogue) => {
      const isOpen = dialogue !== null;
      if (isOpen && this.inventoryOpen) {
        this.setInventoryOpen(false);
      }
      if (isOpen && this.equipmentOpen) {
        this.setEquipmentOpen(false);
      }
      if (isOpen && this.questOpen) {
        this.setQuestOpen(false);
      }
      if (isOpen && this.guildOpen) {
        this.setGuildOpen(false);
      }
      const wasLocked = this.controller.isControlLocked();
      const shouldLock = isOpen || this.inventoryOpen || this.equipmentOpen || this.questOpen || this.guildOpen;
      this.controller.setControlLocked(shouldLock);
      if (wasLocked && !shouldLock) {
        // Reset held movement/action keys when leaving dialogue so no key can ever stick
        this.input.resetAll();
      }
      this.callbacks.onDialogueChange?.(dialogue);
    });

    window.addEventListener("resize", this.handleResize);

    // Single render loop driving controller, camera follow, world updates, and rendering
    this.engine.runRenderLoop(() => {
      if (this.isDisposed) {
        return;
      }

      const rawDt = this.engine.getDeltaTime() / 1000;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsedSeconds += dt;

      if (this.debugFrozenSimulation) {
        const pos = this.character.getPosition();
        if (!this.debugCameraOverride) {
          this.camera.update(pos, dt);
        }
        this.worldManager.update(pos.x, pos.z, this.elapsedSeconds);
        this.scene.render();
        return;
      }

      // 1. Handle Escape (Dialogue -> Dungeon modals -> Quest -> Equipment -> Inventory), KeyC/B/V/J
      if (this.input.consumeCancelPress()) {
        if (this.npcDialogueManager.isDialogueOpen()) {
          this.npcDialogueManager.closeDialogue();
        } else if (this.dungeonManager.isExitConfirmOpen()) {
          this.dungeonManager.cancelExitConfirmation();
        } else if (this.dungeonManager.isEntryPanelOpen()) {
          this.dungeonManager.closeEntryPanel();
        } else if (this.dungeonManager.isResultModalOpen()) {
          this.dungeonManager.setResultModalOpen(false);
        } else if (this.guildOpen) {
          this.setGuildOpen(false);
        } else if (this.questOpen) {
          this.setQuestOpen(false);
        } else if (this.equipmentOpen) {
          this.setEquipmentOpen(false);
        } else if (this.inventoryOpen) {
          this.setInventoryOpen(false);
        }
      }
      if (this.input.consumeStatusTogglePress()) {
        this.callbacks.onToggleStatusPanel?.();
      }
      if (this.input.consumeInventoryTogglePress()) {
        if (
          !this.npcDialogueManager.isDialogueOpen() &&
          !this.dungeonManager.isAnyDungeonModalOpen()
        ) {
          this.setInventoryOpen(!this.inventoryOpen);
        }
      }
      if (this.input.consumeEquipmentTogglePress()) {
        if (
          !this.npcDialogueManager.isDialogueOpen() &&
          !this.dungeonManager.isAnyDungeonModalOpen()
        ) {
          this.setEquipmentOpen(!this.equipmentOpen);
        }
      }
      if (this.input.consumeQuestTogglePress()) {
        if (
          !this.npcDialogueManager.isDialogueOpen() &&
          !this.dungeonManager.isAnyDungeonModalOpen()
        ) {
          this.setQuestOpen(!this.questOpen);
        }
      }
      if (this.input.consumeGuildTogglePress()) {
        if (
          !this.npcDialogueManager.isDialogueOpen() &&
          !this.dungeonManager.isAnyDungeonModalOpen()
        ) {
          this.setGuildOpen(!this.guildOpen);
        }
      }

      // 2. Update NPC idle animations, LOD, shadow budget, ground loot drops, and proximity detection
      this.npcManager.update(
        dt,
        this.elapsedSeconds,
        this.character.getPosition(),
        this.scene.activeCamera,
      );
      if (!this.onlineSessionExpected) {
        this.lootDropManager.update(dt, this.elapsedSeconds);
      }
      const preMovePos = this.character.getPosition();
      let nearbyNpc = this.npcInteractionManager.update(
        preMovePos.x,
        preMovePos.z,
        this.npcDialogueManager.getActiveNPCId(),
      );

      let combatStateDirty = false;
      let skillStateDirty = false;
      const isOnlineModalOpen =
        this.onlineDungeonEntryOpen ||
        this.onlineDungeonExitConfirmOpen ||
        this.onlineDungeonResultOpen;
      const anyModalPanelOpen =
        this.inventoryOpen ||
        this.equipmentOpen ||
        this.questOpen ||
        this.guildOpen ||
        (this.onlineSessionExpected
          ? isOnlineModalOpen
          : this.dungeonManager.isAnyDungeonModalOpen());
      const networkBlocksActions =
        this.onlineSessionExpected && !this.realtimeClient.isOnline();

      // 3. Handle E key with strict single-target priority:
      //    Priority 1: Open Dialogue -> continue/close dialogue
      //    Priority 2: Nearest valid NPC -> open NPC dialogue + send NPC_INTERACT
      //    Priority 3: Nearest valid Loot -> ONLINE sends LOOT_PICKUP intent; OFFLINE picks up locally
      //    Priority 4: Inside Dungeon near Exit Portal -> open Exit Confirmation
      //    Priority 5: Outside Dungeon near Dungeon Gate Portal -> open Dungeon Entry Panel
      if (this.input.consumeInteractPress()) {
        if (this.npcDialogueManager.isDialogueOpen()) {
          this.npcDialogueManager.continueWithKey();
          nearbyNpc = this.npcInteractionManager.update(
            preMovePos.x,
            preMovePos.z,
            this.npcDialogueManager.getActiveNPCId(),
          );
        } else if (!this.playerHealth.isDead() && !anyModalPanelOpen && !networkBlocksActions) {
          const nearestEntity = this.npcInteractionManager.getNearestInteractableEntity();
          if (nearestEntity) {
            if (this.npcDialogueManager.openDialogue(nearestEntity)) {
              if (this.onlineSessionExpected) {
                this.realtimeClient.sendNpcInteract(nearestEntity.config.id);
              } else {
                this.questManager.eventBus.emit({
                  type: "NPC_INTERACT",
                  npcId: nearestEntity.config.id,
                });
              }
            }
            nearbyNpc = this.npcInteractionManager.update(
              preMovePos.x,
              preMovePos.z,
              this.npcDialogueManager.getActiveNPCId(),
            );
          } else if (this.onlineSessionExpected) {
            const serverLoot = this.worldStateRenderer.findNearestLoot(preMovePos.x, preMovePos.z);
            if (serverLoot) {
              // Task 015-A: ONLINE sends LOOT_PICKUP intent only; NEVER locally mints items!
              this.realtimeClient.sendLootPickup(serverLoot.dropId);
            } else if (this.currentServerDungeonInstanceId) {
              if (this.worldStateRenderer.isNearExitPortal(preMovePos)) {
                this.onlineDungeonExitConfirmOpen = true;
              }
            } else if (this.lastTelemetry?.nearbyInteraction?.id === "dungeon_floor_01_portal") {
              this.onlineDungeonEntryOpen = true;
            } else if (!this.worldInteractionService.tryInteractNearest()) {
              const portal = this.findNearbyTransitionPortal();
              if (portal) {
                this.realtimeClient.sendMapTransitionRequest(portal.id);
              }
            }
          } else {
            const pickup = this.lootDropManager.tryPickupNearest(preMovePos.x, preMovePos.z);
            if (pickup.pickedUp || pickup.reason === "INVENTORY_FULL") {
              this.combatManager.pushSystemEvent(pickup.message);
              combatStateDirty = true;
            } else if (this.dungeonManager.isInDungeon()) {
              if (this.dungeonManager.getHUDState().nearExitPortal) {
                this.dungeonManager.openExitConfirmation();
              }
            } else if (this.lastTelemetry?.nearbyInteraction?.id === "dungeon_floor_01_portal") {
              this.dungeonManager.openEntryPanel();
            } else {
              this.worldInteractionService.tryInteractNearest();
            }
          }
        }
      }

      const nextNearbyId = nearbyNpc?.id ?? null;
      this.lastNearbyNpc = nearbyNpc;
      if (nextNearbyId !== this.lastNearbyNpcId) {
        this.lastNearbyNpcId = nextNearbyId;
        this.callbacks.onNearbyNpcChange?.(nearbyNpc);
      }

      // Suppress Loot prompt whenever Dialogue/Inventory/Equipment is open or an NPC has E priority
      const nearbyLoot =
        !this.npcDialogueManager.isDialogueOpen() && !anyModalPanelOpen && !nearbyNpc
          ? this.onlineSessionExpected
            ? this.worldStateRenderer.findNearestLoot(preMovePos.x, preMovePos.z)
            : this.lootDropManager.findNearestLoot(preMovePos.x, preMovePos.z)
          : null;
      const nextLootKey = nearbyLoot ? `${nearbyLoot.dropId}:${nearbyLoot.quantity}` : null;
      this.lastNearbyLoot = nearbyLoot;
      if (nextLootKey !== this.lastNearbyLootKey) {
        this.lastNearbyLootKey = nextLootKey;
        this.callbacks.onNearbyLootChange?.(nearbyLoot);
      }

      this.worldInteractionService.update(
        preMovePos.x,
        preMovePos.z,
        this.elapsedSeconds,
        this.npcDialogueManager.isDialogueOpen() || anyModalPanelOpen || Boolean(nearbyNpc) || Boolean(nearbyLoot),
      );

      // 4. Handle Player Normal Attack (Left Click / F) & Active Skills (1–4)
      const isActionBlocked =
        this.npcDialogueManager.isDialogueOpen() ||
        anyModalPanelOpen ||
        this.playerHealth.isDead() ||
        networkBlocksActions;

      if (this.onlineSessionExpected) {
        // ONLINE AUTHORITY CUTOVER: send intent ONLY; NEVER run local damage/MP/EXP/death simulation!
        if (this.input.consumeAttackPress() && !isActionBlocked) {
          const target = this.worldStateRenderer.findNearestTargetEnemy(preMovePos);
          this.controller.triggerAttackAnim();
          this.combatEffects.spawnPlayerSlash(preMovePos, this.character.getRotationY());
          this.realtimeClient.sendAttackIntent(this.character.getRotationY(), target?.id);
          combatStateDirty = true;
        }
        const skillSlot = this.input.consumeSkillSlotPress();
        if (skillSlot !== null && !isActionBlocked) {
          const target = this.worldStateRenderer.findNearestTargetEnemy(preMovePos);
          this.realtimeClient.sendSkillIntent(skillSlot, this.character.getRotationY(), target?.id);
          skillStateDirty = true;
        }
      } else {
        this.combatManager.update(dt);
        if (this.input.consumeAttackPress()) {
          const outcome = this.combatManager.tryPlayerAttack(
            preMovePos,
            this.character.getRotationY(),
            isActionBlocked,
          );
          if (outcome.performed) {
            combatStateDirty = true;
          }
        }
        const skillSlot = this.input.consumeSkillSlotPress();
        if (skillSlot !== null) {
          this.skillManager.tryUseSkillBySlot(
            skillSlot,
            preMovePos,
            this.character.getRotationY(),
            isActionBlocked,
          );
          skillStateDirty = true;
          combatStateDirty = true;
        }
      }

      // 5. Keep controller lock synced with dialogue, modals, life state & network reconnection
      this.controller.setControlLocked(
        this.npcDialogueManager.isDialogueOpen() || anyModalPanelOpen || networkBlocksActions,
      );
      const snapshot = this.controller.update(dt);
      const charPos = this.character.getPosition();

      // 6. Strict Authority Split: ONLINE (Server WorldStateRenderer) vs OFFLINE (Local Prototype)
      if (this.onlineSessionExpected) {
        if (this.realtimeClient.isOnline()) {
          this.serverSyncTicksExecuted += 1;
          this.networkSendAccumulator += dt;
          if (this.networkSendAccumulator >= 0.05) {
            this.networkSendAccumulator = 0;
            const camForward = this.camera.getHorizontalForward();
            const camRight = this.camera.getHorizontalRight();
            const mx =
              camForward.x * snapshot.input.forward + camRight.x * snapshot.input.right;
            const mz =
              camForward.z * snapshot.input.forward + camRight.z * snapshot.input.right;
            const len = Math.hypot(mx, mz);
            const sent = this.realtimeClient.sendMoveInput({
              moveX: len > 1e-4 ? mx / len : 0,
              moveZ: len > 1e-4 ? mz / len : 0,
              sprint: snapshot.input.isRunning,
              jump: snapshot.input.keys.jump,
              facingYaw: this.character.getRotationY(),
            });
            if (sent) {
              this.predictionReconciler.recordSentInput(sent);
            }
          }

          const worldSnap = this.realtimeClient.getLatestWorldSnapshot();
          const sid = this.realtimeClient.getSessionId();
          const srvLocal = worldSnap && sid ? worldSnap.players.get(sid) ?? null : null;
          if (worldSnap) {
            const nextDungeonId = srvLocal?.dungeonInstanceId ?? "";
            if (
              worldSnap !== this.lastSyncedWorldSnapshot ||
              nextDungeonId !== this.lastSyncedDungeonId
            ) {
              this.lastSyncedWorldSnapshot = worldSnap;
              this.lastSyncedDungeonId = nextDungeonId;
              this.syncOnlineDungeonMapTransition(nextDungeonId);
              this.worldStateRenderer.syncFromWorldState(worldSnap, sid, nextDungeonId);
            }
          }
          if (srvLocal) {
            this.syncLocalPlayerFromServer(srvLocal);
            const yErr = Math.abs(srvLocal.y - charPos.y);
            const xzErr = Math.hypot(srvLocal.x - charPos.x, srvLocal.z - charPos.z);
            const srvTerrainErr = Math.abs(
              srvLocal.y - this.physics.getGroundHeightAt(srvLocal.x, srvLocal.z, srvLocal.y),
            );
            if (yErr > this.maxServerClientYError) this.maxServerClientYError = yErr;
            if (xzErr > this.maxServerClientXZError) this.maxServerClientXZError = xzErr;
            if (srvTerrainErr > this.maxServerTerrainYError) {
              this.maxServerTerrainYError = srvTerrainErr;
            }
            this.lastServerPosition = { x: srvLocal.x, y: srvLocal.y, z: srvLocal.z };
            const rec = this.predictionReconciler.reconcile(
              charPos.x,
              charPos.y,
              charPos.z,
              srvLocal.x,
              srvLocal.y,
              srvLocal.z,
              srvLocal.lastProcessedSeq,
            );
            if (rec.action === "SNAP") {
              this.reconcileSnapCount += 1;
              this.character.setPosition(rec.targetX, rec.targetY, rec.targetZ);
            } else if (rec.action === "LERP") {
              this.reconcileLerpCount += 1;
              const blend = Math.min(1, 10 * dt);
              this.character.setPosition(
                charPos.x + (rec.targetX - charPos.x) * blend,
                charPos.y + (rec.targetY - charPos.y) * blend,
                charPos.z + (rec.targetZ - charPos.z) * blend,
              );
            } else {
              this.reconcileNoneCount += 1;
            }
          }
          this.worldStateRenderer.update(dt, this.elapsedSeconds, charPos);
        }
        // Only transient VFX update when online — ZERO local EnemyAI, Skill damage, or Dungeon AI!
        this.combatEffects.update(dt);
        this.skillManager.effects.update(dt, charPos);
      } else {
        this.localSimTicksExecuted += 1;
        if (this.skillManager.update(dt, charPos)) {
          combatStateDirty = true;
          skillStateDirty = true;
        }
        this.enemyManager.update(
          dt,
          this.elapsedSeconds,
          charPos,
          !this.playerHealth.isDead(),
          (enemy) => {
            const dealt = this.combatManager.applyEnemyAttackOnPlayer(enemy, charPos);
            if (dealt > 0) {
              combatStateDirty = true;
            }
          },
          (respawned) => {
            this.combatManager.notifyEnemyRespawned(respawned);
            combatStateDirty = true;
          },
        );
        this.combatEffects.update(dt);
        if (
          this.dungeonManager.update(
            dt,
            this.elapsedSeconds,
            charPos,
            !this.playerHealth.isDead(),
          )
        ) {
          combatStateDirty = true;
        }
      }

      const worldSnapshot = this.worldManager.update(charPos.x, charPos.z, this.elapsedSeconds);
      const currentZoneId = worldSnapshot.zone?.id ?? null;
      if (currentZoneId && currentZoneId !== this.lastZoneId) {
        this.lastZoneId = currentZoneId;
        if (!this.onlineSessionExpected) {
          this.questManager.eventBus.emit({ type: "ZONE_ENTERED", zoneId: currentZoneId });
        }
      }
      if (!this.debugCameraOverride) {
        this.camera.update(charPos, dt);
      }
      this.navigationWaypoint3D.update(dt);
      this.scene.render();

      const combatHudSnapshot = this.onlineSessionExpected
        ? this.combatManager.getHUDState(
            charPos,
            this.worldStateRenderer.findNearestTargetEnemy(charPos),
          )
        : this.combatManager.getHUDState(charPos);

      if (combatStateDirty) {
        this.callbacks.onCombatChange?.(combatHudSnapshot);
        this.tutorialManager.recordCombatEngagement();
      }
      if (skillStateDirty) {
        this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
        this.tutorialManager.recordCombatEngagement();
      }

      this.telemetryAccumulator += dt;
      this.slowHudAccumulator += dt;
      if (
        !this.onlineSessionExpected &&
        this.authToken &&
        this.persistedCharacterId &&
        !this.dungeonManager.isInDungeon()
      ) {
        this.autoSaveAccumulator += dt;
        if (this.autoSaveAccumulator >= 6.0) {
          this.autoSaveAccumulator = 0;
          this.syncPositionToServer();
        }
      }
      if (this.telemetryAccumulator >= 0.1) {
        this.telemetryAccumulator = 0;
        const activeZone = worldSnapshot.zone ?? worldSnapshot.map.zones[0];
        const telemetry: GameplayTelemetry = {
          fps: Math.round(this.engine.getFps()),
          mapId: worldSnapshot.map.id,
          mapName: worldSnapshot.map.name,
          zone: {
            id: activeZone?.id ?? "STARTING_CITY",
            name: activeZone?.name ?? "Sanctuary Plaza",
            subtitle: activeZone?.subtitle ?? "Thành Khởi Đầu",
            accentColor: activeZone?.accentColor ?? "#7ad3ff",
          },
          nearbyInteraction: worldSnapshot.nearbyInteraction
            ? {
                id: worldSnapshot.nearbyInteraction.id,
                label: worldSnapshot.nearbyInteraction.label,
                description: worldSnapshot.nearbyInteraction.description,
              }
            : null,
          position: snapshot.position,
          rotationYDeg: snapshot.rotationYDeg,
          horizontalSpeed: snapshot.horizontalSpeed,
          verticalVelocity: snapshot.verticalVelocity,
          isGrounded: snapshot.isGrounded,
          isRunning: snapshot.isRunning,
          animationState: snapshot.animationState,
          camera: this.camera.getSnapshot(),
          activeKeys: snapshot.input.keys,
        };
        this.lastTelemetry = telemetry;
        this.callbacks.onTelemetry?.(telemetry);
        this.callbacks.onCombatChange?.(combatHudSnapshot);
        this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
        this.callbacks.onWorldInteractionChange?.(this.worldInteractionService.getHUDState());
        if (this.slowHudAccumulator >= 0.5) {
          this.slowHudAccumulator = 0;
          this.callbacks.onInventoryChange?.(this.inventoryManager.getInventorySnapshot());
          this.callbacks.onEquipmentChange?.(this.equipmentManager.getEquipmentSnapshot());
          this.callbacks.onQuestChange?.(this.questManager.getHUDState());
          this.callbacks.onDungeonChange?.(
            this.onlineSessionExpected
              ? this.worldStateRenderer.buildAuthoritativeDungeonHUDState(charPos, {
                  entryPanelOpen: this.onlineDungeonEntryOpen,
                  exitConfirmOpen: this.onlineDungeonExitConfirmOpen,
                  resultModalOpen: this.onlineDungeonResultOpen,
                })
              : this.dungeonManager.getHUDState(),
          );
          const movedInput =
            snapshot.horizontalSpeed > 0.35 ||
            snapshot.input.keys.forward ||
            snapshot.input.keys.backward ||
            snapshot.input.keys.left ||
            snapshot.input.keys.right;
          this.tutorialManager.recordMovement({
            moved: movedInput,
            sprinted: snapshot.isRunning && movedInput,
            jumped: !snapshot.isGrounded || snapshot.input.keys.jump,
            zoneId: activeZone?.id ?? "STARTING_CITY",
          });
          this.syncTutorialHUD();
        }
      }
    });

    if (import.meta.env.DEV && typeof window !== "undefined") {
      (window as unknown as Record<string, unknown>).__IRO_ENGINE__ = this;
    }

    this.emitSceneInfoSnapshot(true);
    this.callbacks.onProgressionChange?.(this.progressionManager.getSnapshot());
    this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
    this.callbacks.onInventoryChange?.(this.inventoryManager.getInventorySnapshot());
    this.callbacks.onEquipmentChange?.(this.equipmentManager.getEquipmentSnapshot());
    this.callbacks.onQuestChange?.(this.questManager.getHUDState());
    this.callbacks.onDungeonChange?.(this.dungeonManager.getHUDState());
    this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
  }

  public setInventoryOpen(open: boolean): void {
    if (this.isDisposed) {
      return;
    }
    const nextOpen = open && !this.npcDialogueManager.isDialogueOpen();
    if (this.inventoryOpen === nextOpen) {
      return;
    }
    if (nextOpen && this.equipmentOpen) {
      this.equipmentOpen = false;
      this.callbacks.onEquipmentOpenChange?.(false);
    }
    if (nextOpen && this.questOpen) {
      this.questOpen = false;
      this.callbacks.onQuestOpenChange?.(false);
    }
    if (nextOpen && this.guildOpen) {
      this.guildOpen = false;
      this.callbacks.onGuildOpenChange?.(false);
    }
    this.inventoryOpen = nextOpen;
    this.syncModalControlLock();
    this.callbacks.onInventoryOpenChange?.(this.inventoryOpen);
    if (this.inventoryOpen) {
      this.tutorialManager.recordPanelOpened("INVENTORY");
    }
  }

  public setEquipmentOpen(open: boolean): void {
    if (this.isDisposed) {
      return;
    }
    const nextOpen = open && !this.npcDialogueManager.isDialogueOpen();
    if (this.equipmentOpen === nextOpen) {
      return;
    }
    if (nextOpen && this.inventoryOpen) {
      this.inventoryOpen = false;
      this.callbacks.onInventoryOpenChange?.(false);
    }
    if (nextOpen && this.questOpen) {
      this.questOpen = false;
      this.callbacks.onQuestOpenChange?.(false);
    }
    if (nextOpen && this.guildOpen) {
      this.guildOpen = false;
      this.callbacks.onGuildOpenChange?.(false);
    }
    this.equipmentOpen = nextOpen;
    this.syncModalControlLock();
    this.callbacks.onEquipmentOpenChange?.(this.equipmentOpen);
    if (this.equipmentOpen) {
      this.tutorialManager.recordPanelOpened("EQUIPMENT");
    }
  }

  public setQuestOpen(open: boolean): void {
    if (this.isDisposed) {
      return;
    }
    const nextOpen = open && !this.npcDialogueManager.isDialogueOpen();
    if (this.questOpen === nextOpen) {
      return;
    }
    if (nextOpen && this.inventoryOpen) {
      this.inventoryOpen = false;
      this.callbacks.onInventoryOpenChange?.(false);
    }
    if (nextOpen && this.equipmentOpen) {
      this.equipmentOpen = false;
      this.callbacks.onEquipmentOpenChange?.(false);
    }
    if (nextOpen && this.guildOpen) {
      this.guildOpen = false;
      this.callbacks.onGuildOpenChange?.(false);
    }
    this.questOpen = nextOpen;
    this.syncModalControlLock();
    this.callbacks.onQuestOpenChange?.(this.questOpen);
    if (this.questOpen) {
      this.tutorialManager.recordPanelOpened("QUEST");
    }
  }

  public setGuildOpen(open: boolean): void {
    if (this.isDisposed) {
      return;
    }
    const nextOpen = open && !this.npcDialogueManager.isDialogueOpen();
    if (this.guildOpen === nextOpen) {
      return;
    }
    if (nextOpen && this.inventoryOpen) {
      this.inventoryOpen = false;
      this.callbacks.onInventoryOpenChange?.(false);
    }
    if (nextOpen && this.equipmentOpen) {
      this.equipmentOpen = false;
      this.callbacks.onEquipmentOpenChange?.(false);
    }
    if (nextOpen && this.questOpen) {
      this.questOpen = false;
      this.callbacks.onQuestOpenChange?.(false);
    }
    this.guildOpen = nextOpen;
    this.syncModalControlLock();
    this.callbacks.onGuildOpenChange?.(this.guildOpen);
  }

  public getAuthoritativeGameplayState(): AuthoritativeGameplayStateSnapshotDTO | null {
    return this.authoritativeGameplayState;
  }

  public getDungeonUnlockStatus(): DungeonUnlockStatusDTO | null {
    return this.authoritativeDungeonUnlock;
  }

  public getTutorialHUDState(): TutorialHUDState {
    return this.tutorialManager.getHUDState();
  }

  public pauseTutorial(): TutorialHUDState {
    return this.tutorialManager.pause();
  }

  public resumeTutorial(): TutorialHUDState {
    return this.tutorialManager.resume();
  }

  public skipTutorial(): TutorialHUDState {
    return this.tutorialManager.skip();
  }

  public dismissTutorialHint(hintId: string): TutorialHUDState {
    return this.tutorialManager.dismissHint(hintId);
  }

  public dismissTutorialBanner(): TutorialHUDState {
    return this.tutorialManager.dismissCompletionBanner();
  }

  public dismissTutorialNotification(): void {
    this.tutorialManager.dismissNotification();
  }

  public async flushTutorialPersistence(): Promise<void> {
    await this.tutorialManager.flushPersistence();
  }

  private syncTutorialHUD(): void {
    if (this.isDisposed) return;
    const charPos = this.character.getPosition();
    const camSnap = this.camera.getSnapshot();
    const dungeonHud = this.onlineSessionExpected
      ? this.worldStateRenderer.buildAuthoritativeDungeonHUDState(charPos, {
          entryPanelOpen: this.onlineDungeonEntryOpen,
          exitConfirmOpen: this.onlineDungeonExitConfirmOpen,
          resultModalOpen: this.onlineDungeonResultOpen,
        })
      : this.dungeonManager.getHUDState();
    this.lastKnownInDungeon = dungeonHud.isInDungeon;
    const combatHud = this.onlineSessionExpected
      ? this.combatManager.getHUDState(
          charPos,
          this.worldStateRenderer.findNearestTargetEnemy(charPos),
        )
      : this.combatManager.getHUDState(charPos);

    this.tutorialManager.sync({
      questState: this.questManager.getHUDState(),
      dungeonState: dungeonHud,
      combatState: combatHud,
      gameplayState: this.authoritativeGameplayState,
      dungeonUnlock: this.authoritativeDungeonUnlock,
      nearbyNpc: this.lastNearbyNpc,
      nearbyLoot: this.lastNearbyLoot,
      worldInteraction: this.worldInteractionService.getHUDState(),
      totalKills: this.progressionManager.getSnapshot().totalKills,
      playerX: charPos.x,
      playerZ: charPos.z,
      cameraAlpha: camSnap.alpha,
      currentZoneId: this.lastTelemetry?.zone.id ?? "STARTING_CITY",
    });
  }

  public getLastDungeonEntryResult(): ServerDungeonEntryResultDTO | null {
    return this.lastDungeonEntryResult;
  }

  public acceptQuest(questId: string): boolean {
    if (this.isDisposed) {
      return false;
    }
    const result = this.questManager.acceptQuest(questId, this.playerHealth.isDead());
    if (result.ok) {
      this.combatManager.pushSystemEvent(result.message);
      this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
      if (this.authToken && this.persistedCharacterId) {
        void playerApi
          .acceptQuest(this.authToken, this.persistedCharacterId, questId)
          .then((res) => {
            if (this.isDisposed) return;
            if (res?.character) {
              this.hydrateFromAuthoritativeCharacter(res.character);
            }
            this.realtimeClient.requestCharacterStateSync("QUEST_ACCEPTED");
          })
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    this.callbacks.onQuestChange?.(this.questManager.getHUDState());
    return result.ok;
  }

  public claimQuestReward(questId: string): boolean {
    if (this.isDisposed) {
      return false;
    }
    const result = this.questManager.claimReward(questId, this.playerHealth.isDead());
    if (result.ok) {
      this.combatManager.pushSystemEvent(result.message);
      if (this.authToken && this.persistedCharacterId) {
        void playerApi
          .claimQuestReward(this.authToken, this.persistedCharacterId, questId)
          .then((res) => {
            if (this.isDisposed) return;
            if (res?.character) {
              this.hydrateFromAuthoritativeCharacter(res.character);
            }
            this.realtimeClient.requestCharacterStateSync("QUEST_CLAIMED");
          })
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    this.callbacks.onQuestChange?.(this.questManager.getHUDState());
    this.emitEquipmentAndCombatSnapshots();
    return result.ok;
  }

  public trackQuest(questId: string): void {
    if (this.isDisposed) {
      return;
    }
    this.questManager.setTrackedQuest(questId);
  }

  public openDungeonEntryPanel(dungeonId?: string): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      this.onlineDungeonEntryOpen = true;
      return true;
    }
    return this.dungeonManager.openEntryPanel(dungeonId);
  }

  public closeDungeonEntryPanel(): void {
    if (!this.isDisposed) {
      this.onlineDungeonEntryOpen = false;
      this.dungeonManager.closeEntryPanel();
    }
  }

  public enterDungeon(dungeonId?: string): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline()) return false;
      this.onlineDungeonEntryOpen = false;
      this.realtimeClient.sendDungeonEnter(dungeonId ?? "dungeon_aethelgard_ancient_ruins");
      return true;
    }
    const ok = this.dungeonManager.enterDungeon(dungeonId);
    if (ok) {
      this.emitSceneInfoSnapshot(false);
      this.emitEquipmentAndCombatSnapshots();
    }
    return ok;
  }

  public openDungeonExitConfirm(): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      this.onlineDungeonExitConfirmOpen = true;
      return true;
    }
    return this.dungeonManager.openExitConfirmation();
  }

  public cancelDungeonExitConfirm(): void {
    if (!this.isDisposed) {
      this.onlineDungeonExitConfirmOpen = false;
      this.dungeonManager.cancelExitConfirmation();
    }
  }

  public setDungeonResultModalOpen(open: boolean): void {
    if (!this.isDisposed) {
      this.onlineDungeonResultOpen = open;
      this.dungeonManager.setResultModalOpen(open);
    }
  }

  public claimDungeonRewards(): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      if (this.authToken && this.persistedCharacterId && (this.currentServerDungeonClaimId || this.currentServerDungeonInstanceId)) {
        const claimInstanceId = this.currentServerDungeonClaimId || this.currentServerDungeonInstanceId;
        void playerApi
          .claimDungeonReward(
            this.authToken,
            this.persistedCharacterId,
            claimInstanceId,
          )
          .then(({ character }) => {
            if (!this.isDisposed) {
              this.hydrateFromAuthoritativeCharacter(character);
              this.combatManager.pushSystemEvent("[Server] Đã nhận phần thưởng Dungeon thành công!");
            }
          })
          .catch((err) => {
            if (!this.isDisposed) {
              this.combatManager.pushSystemEvent(
                `[Server] ${err instanceof Error ? err.message : "Không thể nhận thưởng Dungeon."}`,
              );
            }
          });
        return true;
      }
      return false;
    }
    const res = this.dungeonManager.claimDungeonRewards(this.playerHealth.isDead());
    this.emitEquipmentAndCombatSnapshots();
    return res.ok;
  }

  public exitDungeon(): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      this.onlineDungeonExitConfirmOpen = false;
      this.onlineDungeonResultOpen = false;
      this.realtimeClient.sendDungeonExit();
      return true;
    }
    const ok = this.dungeonManager.exitDungeon();
    if (ok) {
      this.emitSceneInfoSnapshot(false);
      this.emitEquipmentAndCombatSnapshots();
    }
    return ok;
  }

  public async retryRealtimeReconnect(): Promise<boolean> {
    if (this.isDisposed || !this.onlineSessionExpected) return false;
    return this.realtimeClient.retryManualReconnect();
  }

  public createParty(): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyCreate();
    }
  }

  public inviteToParty(input: { readonly targetCharacterId?: string; readonly targetName?: string }): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyInvite(input);
    }
  }

  public acceptPartyInvite(invitationId: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyAccept(invitationId);
    }
  }

  public declinePartyInvite(invitationId: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyDecline(invitationId);
    }
  }

  public leaveParty(): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyLeave();
    }
  }

  public kickPartyMember(targetCharacterId: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyKick(targetCharacterId);
    }
  }

  public transferPartyLeader(targetCharacterId: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyTransferLeader(targetCharacterId);
    }
  }

  public disbandParty(): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyDisband();
    }
  }

  public sendPartyChat(content: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyChat(content);
    }
  }

  public startPartyDungeon(dungeonId = "dungeon_aethelgard_ancient_ruins"): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyDungeonStart(dungeonId);
    }
  }

  public joinPartyDungeon(instanceId: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyDungeonJoin(instanceId);
    }
  }

  public requestMapTransition(portalId: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendMapTransitionRequest(portalId);
    }
  }

  public requestPartyTravel(targetZoneKey?: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyTravelRequest(targetZoneKey);
    }
  }

  public respondPartyTravel(travelRequestId: string, accept: boolean): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendPartyTravelRespond(travelRequestId, accept);
    }
  }

  public sendGuildChat(content: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendGuildChat(content);
    }
  }

  public requestGuildSync(reason?: string): void {
    if (!this.isDisposed && this.onlineSessionExpected) {
      this.realtimeClient.sendGuildSyncRequest(reason);
    }
  }

  public findNearbyTransitionPortal(): { readonly id: string; readonly label: string } | null {
    const pos = this.character.getPosition();
    for (const portal of FLOOR_01_TRANSITION_PORTALS) {
      if (portal.isDungeonPortal) continue;
      const dist = Math.hypot(pos.x - portal.position.x, pos.z - portal.position.z);
      if (dist <= portal.interactRadius) {
        return { id: portal.id, label: portal.label };
      }
    }
    return null;
  }

  public getAuthorityDiagnostics() {
    return {
      onlineSessionExpected: this.onlineSessionExpected,
      mode: this.realtimeClient.getMode(),
      sessionId: this.realtimeClient.getSessionId(),
      instanceKey: this.realtimeClient.getActiveInstanceKey(),
      localEnemyCount: this.enemyManager.getEnemyCount(),
      renderedServerEnemyCount: this.worldStateRenderer.getRenderedEnemyCount(),
      renderedServerEnemyIds: this.worldStateRenderer.getRenderedEnemyIds(),
      renderedServerLootCount: this.worldStateRenderer.getRenderedLootCount(),
      renderedServerLootIds: this.worldStateRenderer.getRenderedLootIds(),
      remotePlayerCount: this.worldStateRenderer.remotePlayers.getRemoteCount(),
      remotePlayers: this.worldStateRenderer.remotePlayers.getDiagnostics(),
      localSimTicksExecuted: this.localSimTicksExecuted,
      serverSyncTicksExecuted: this.serverSyncTicksExecuted,
      sceneMeshCount: this.scene.meshes.length,
      sceneMaterialCount: this.scene.materials.length,
      sceneTextureCount: this.scene.textures.length,
      sceneSkeletonCount: this.scene.skeletons.length,
    };
  }

  public getPlayerCharacterDiagnostics() {
    const model = this.character.getModel();
    const isGltf = model instanceof GltfCharacterModel;
    return {
      modelType: model.modelType,
      assetId: isGltf ? model.assetId : "procedural_fallback",
      skeletonProfile: isGltf ? model.skeletonMap.profile : "NONE",
      mappedBones: isGltf ? model.skeletonMap.mappedCount : 0,
      boneAttachedSockets: isGltf ? model.boneAttachedSocketCount : 0,
      animationClips: isGltf ? model.animationManager.getAvailableClipNames() : [],
      mappedAnimationStates: isGltf ? model.animationManager.getMappedStateNames() : [],
      activeAnimationClip: this.controller.getActiveAnimationClip(),
      isCrossfading: isGltf ? model.animationManager.isCrossfading() : false,
      damageReactionActive: isGltf ? model.isDamageReactionActive() : false,
      attachedEquipmentSlots: this.equipmentVisualManager.getAttachedSlots(),
      attachedEquipmentMeshCount: this.equipmentVisualManager.getAttachedMeshCount(),
      assetLoader: this.assetLoader.getDiagnostics(),
    };
  }

  public getCharacterPerformanceDiagnostics() {
    const localModel = this.character.getModel();
    const sg = this.worldManager.getShadowGenerator();
    return {
      localPlayerShadowCasters: localModel.getShadowCasterMeshes().length,
      totalSceneShadowCasters: sg?.getShadowMap()?.renderList?.length ?? 0,
      containerOptimizations: this.assetLoader.cache.getOptimizationStats(),
      remote: this.worldStateRenderer.remotePlayers.getPerformanceDiagnostics(),
    };
  }

  public getEntityAssetDiagnostics() {
    const sg = this.worldManager.getShadowGenerator();
    return {
      npcs: this.npcManager.getAssetDiagnostics(),
      localEnemies: this.enemyManager.getAssetDiagnostics(),
      serverEnemies: this.worldStateRenderer.getEnemyAssetDiagnostics(),
      assetLoader: this.assetLoader.getDiagnostics(),
      totalSceneShadowCasters: sg?.getShadowMap()?.renderList?.length ?? 0,
      sceneMeshCount: this.scene.meshes.length,
      sceneMaterialCount: this.scene.materials.length,
      sceneTextureCount: this.scene.textures.length,
      sceneSkeletonCount: this.scene.skeletons.length,
      sceneAnimationGroupCount: this.scene.animationGroups.length,
    };
  }

  private async upgradeLocalPlayerToAnimeGltf(): Promise<void> {
    try {
      const gltfModel = await GltfCharacterModel.create(
        this.assetLoader,
        MAIN_PLAYER_CHARACTER_ASSET_ID,
      );
      if (this.isDisposed) {
        gltfModel.dispose();
        return;
      }
      if (gltfModel.isFallbackModel()) {
        gltfModel.dispose();
        return;
      }
      this.character.attachModel(gltfModel);
      this.equipmentVisualManager.reattachAllVisuals();
      this.emitSceneInfoSnapshot(false);
    } catch {
      // Preserve ProceduralAnimeCharacterModel fallback cleanly if GLB fails
    }
  }

  private syncOnlineDungeonMapTransition(nextDungeonId: string): void {
    if (nextDungeonId === this.currentServerDungeonInstanceId) return;
    this.currentServerDungeonInstanceId = nextDungeonId;
    const targetMapId = nextDungeonId ? "dungeon_aethelgard_ruins" : "floor_01_aethelgard";
    if (this.worldManager.getActiveMapConfig().id !== targetMapId) {
      this.worldManager.loadMap(targetMapId);
      const sg = this.worldManager.getShadowGenerator();
      this.character.setShadowGenerator(sg);
      this.worldStateRenderer.setShadowGenerator(sg);
      this.npcManager.setShadowGenerator(sg);
      this.enemyManager.setShadowGenerator(sg);
      if (targetMapId === "floor_01_aethelgard") {
        this.npcManager.loadNPCsForMap(targetMapId);
      } else {
        this.npcManager.clearNPCs();
      }
      this.emitSceneInfoSnapshot(false);
    }
  }

  private syncLocalPlayerFromServer(local: {
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly level: number;
    readonly exp: number;
    readonly attributePoints: number;
    readonly isDead: boolean;
  }): void {
    this.playerHealth.hydrate(local.hp, local.maxHp);
    this.skillManager.mp.setCurrentMp(local.mp);
    this.controller.setDead(local.isDead);
    const curProg = this.progressionManager.getSnapshot();
    if (
      curProg.level !== local.level ||
      curProg.exp !== local.exp ||
      curProg.attributePoints !== local.attributePoints
    ) {
      this.progressionManager.hydrate({
        level: local.level,
        exp: local.exp,
        attributePoints: local.attributePoints,
        totalKills: curProg.totalKills,
        attributes: curProg.attributes,
      });
    }
  }

  private scheduleAuthoritativeBackendRefresh(): void {
    if (!this.authToken || !this.persistedCharacterId || this.isDisposed) return;
    if (this.backendRefreshTimer) clearTimeout(this.backendRefreshTimer);
    this.backendRefreshTimer = setTimeout(() => {
      if (this.isDisposed || !this.authToken || !this.persistedCharacterId) return;
      void playerApi
        .loadCharacter(this.authToken, this.persistedCharacterId)
        .then(({ character }) => {
          if (!this.isDisposed) {
            this.hydrateFromAuthoritativeCharacter(character);
          }
        })
        .catch(() => {});
    }, 350);
  }

  private hydrateFromAuthoritativeCharacter(c: FullCharacterSnapshotDTO): void {
    this.progressionManager.hydrate({
      level: c.progression.level,
      exp: c.progression.exp,
      attributePoints: c.progression.attributePoints,
      totalKills: c.progression.totalKills,
      attributes: {
        str: c.baseStats.str,
        vit: c.baseStats.vit,
        agi: c.baseStats.agi,
        dex: c.baseStats.dex,
      },
    });
    this.inventoryManager.hydrate(c.inventory.items, c.gold);
    this.equipmentManager.hydrate(c.equipment);
    this.questManager.hydrate(c.quests);
    if (c.gameplayState) {
      this.authoritativeGameplayState = c.gameplayState;
      this.callbacks.onGameplayStateChange?.(this.authoritativeGameplayState);
    }
    if (c.dungeonUnlockStatus) {
      this.authoritativeDungeonUnlock = c.dungeonUnlockStatus;
      this.callbacks.onDungeonUnlockChange?.(this.authoritativeDungeonUnlock);
    }
    this.emitEquipmentAndCombatSnapshots();
    this.callbacks.onQuestChange?.(this.questManager.getHUDState());
    this.syncTutorialHUD();
  }

  private emitSceneInfoSnapshot(isInitialReady: boolean): void {
    const stats = this.physics.getStats();
    const totalColliders = stats.boxColliderCount + stats.cylinderColliderCount;
    const meshCount = this.scene.meshes.length;
    const npcCount = this.npcManager.getNPCCount();
    const enemyCount = this.onlineSessionExpected
      ? this.worldStateRenderer.getRenderedEnemyCount()
      : this.enemyManager.getEnemyCount();
    if (isInitialReady) {
      this.callbacks.onReady?.(meshCount, totalColliders, npcCount, enemyCount);
    } else {
      this.callbacks.onSceneInfoChange?.(meshCount, totalColliders, npcCount, enemyCount);
    }
  }

  private syncModalControlLock(): void {
    const shouldLock =
      this.npcDialogueManager.isDialogueOpen() ||
      this.inventoryOpen ||
      this.equipmentOpen ||
      this.questOpen ||
      this.guildOpen ||
      this.dungeonManager.isAnyDungeonModalOpen();
    this.controller.setControlLocked(shouldLock);
    this.input.resetAll();
  }

  public equipFromInventorySlot(slotIndex: number): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline() || this.playerHealth.isDead()) {
        return false;
      }
      const slotItem = this.inventoryManager.getInventorySnapshot().slots[slotIndex]?.item;
      if (!slotItem) {
        return false;
      }
      return this.realtimeClient.sendEquipItem(slotItem.id);
    }
    const result = this.equipmentManager.equipFromInventorySlot(
      slotIndex,
      this.playerHealth.isDead(),
    );
    if (result.ok) {
      this.combatManager.pushSystemEvent(result.message);
      if (this.authToken && this.persistedCharacterId && result.itemId) {
        void playerApi
          .equipItem(this.authToken, this.persistedCharacterId, result.itemId, result.slot ?? undefined)
          .then(() => {
            if (!this.isDisposed) {
              this.realtimeClient.sendEquipmentSyncRequest();
            }
          })
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    this.emitEquipmentAndCombatSnapshots();
    return result.ok;
  }

  public equipItemById(itemId: string, slot?: EquipmentSlotType): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline() || this.playerHealth.isDead()) {
        return false;
      }
      return this.realtimeClient.sendEquipItem(itemId, slot);
    }
    const result = this.equipmentManager.equipItem(itemId, slot, this.playerHealth.isDead());
    if (result.ok) {
      this.combatManager.pushSystemEvent(result.message);
      if (this.authToken && this.persistedCharacterId) {
        void playerApi
          .equipItem(this.authToken, this.persistedCharacterId, itemId, result.slot ?? slot)
          .then(() => {
            if (!this.isDisposed) {
              this.realtimeClient.sendEquipmentSyncRequest();
            }
          })
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    this.emitEquipmentAndCombatSnapshots();
    return result.ok;
  }

  public unequipSlot(slot: EquipmentSlotType): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline() || this.playerHealth.isDead()) {
        return false;
      }
      return this.realtimeClient.sendUnequipSlot(slot);
    }
    const result = this.equipmentManager.unequipItem(slot, this.playerHealth.isDead());
    if (result.ok) {
      this.combatManager.pushSystemEvent(result.message);
      if (this.authToken && this.persistedCharacterId) {
        void playerApi
          .unequipSlot(this.authToken, this.persistedCharacterId, slot)
          .then(() => {
            if (!this.isDisposed) {
              this.realtimeClient.sendEquipmentSyncRequest();
            }
          })
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    this.emitEquipmentAndCombatSnapshots();
    return result.ok;
  }

  private emitEquipmentAndCombatSnapshots(): void {
    const charPos = this.character.getPosition();
    this.callbacks.onEquipmentChange?.(this.equipmentManager.getEquipmentSnapshot());
    this.callbacks.onInventoryChange?.(this.inventoryManager.getInventorySnapshot());
    this.callbacks.onCombatChange?.(this.combatManager.getHUDState(charPos));
    this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
  }

  public useInventorySlot(slotIndex: number): boolean {
    if (this.isDisposed) {
      return false;
    }
    // Task 020-D-PRE: In ONLINE mode, strictly route consumables to authoritative WorldRoom
    // (ZERO optimistic local HP/MP/inventory mutation — prevents 1-frame overwrite & stale-PG 409!)
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline() || this.playerHealth.isDead() || this.consumableUsePending) {
        return false;
      }
      this.consumableUsePending = true;
      this.callbacks.onConsumableUsePendingChange?.(true);
      const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `pot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      const sent = this.realtimeClient.sendUseConsumable(slotIndex, requestId);
      if (!sent) {
        this.consumableUsePending = false;
        this.callbacks.onConsumableUsePendingChange?.(false);
      }
      return sent;
    }

    const result = this.inventoryManager.useItem(slotIndex);
    if (result.used) {
      this.combatManager.pushSystemEvent(result.message);
      if (this.authToken && this.persistedCharacterId) {
        void playerApi
          .useInventoryItem(this.authToken, this.persistedCharacterId, slotIndex)
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    const charPos = this.character.getPosition();
    this.callbacks.onInventoryChange?.(this.inventoryManager.getInventorySnapshot());
    this.callbacks.onCombatChange?.(this.combatManager.getHUDState(charPos));
    this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
    return result.used;
  }

  public dropInventorySlot(slotIndex: number, quantity = 1): boolean {
    if (this.isDisposed) {
      return false;
    }
    const result = this.inventoryManager.removeItemAtSlot(slotIndex, quantity);
    if (result.success) {
      this.combatManager.pushSystemEvent(result.message);
      this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
      if (this.authToken && this.persistedCharacterId) {
        void playerApi
          .removeInventoryItem(this.authToken, this.persistedCharacterId, slotIndex, quantity)
          .catch(() => {
            this.scheduleAuthoritativeBackendRefresh();
          });
      }
    }
    this.callbacks.onInventoryChange?.(this.inventoryManager.getInventorySnapshot());
    return result.success;
  }

  public castSkillBySlot(slot: SkillSlotNumber): boolean {
    if (this.isDisposed) {
      return false;
    }
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline() || this.playerHealth.isDead()) return false;
      const target = this.worldStateRenderer.findNearestTargetEnemy(this.character.getPosition());
      this.realtimeClient.sendSkillIntent(slot, this.character.getRotationY(), target?.id);
      return true;
    }
    const isActionBlocked =
      this.npcDialogueManager.isDialogueOpen() ||
      this.inventoryOpen ||
      this.equipmentOpen ||
      this.questOpen ||
      this.dungeonManager.isAnyDungeonModalOpen() ||
      this.playerHealth.isDead();
    const charPos = this.character.getPosition();
    const result = this.skillManager.tryUseSkillBySlot(
      slot,
      charPos,
      this.character.getRotationY(),
      isActionBlocked,
    );
    this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
    this.callbacks.onCombatChange?.(this.combatManager.getHUDState(charPos));
    return result.success;
  }

  public allocateAttribute(attribute: AttributeKey): boolean {
    if (this.isDisposed) {
      return false;
    }
    // Task 020-D-PRE: In ONLINE mode, strictly route attribute allocation to authoritative WorldRoom
    // (ZERO optimistic local mutation — eliminates infinite-allocation split-brain with Colyseus 20 Hz sync!)
    if (this.onlineSessionExpected) {
      if (!this.realtimeClient.isOnline() || this.playerHealth.isDead() || this.attributeAllocPending) {
        return false;
      }
      this.attributeAllocPending = true;
      this.callbacks.onAttributeAllocatingChange?.(true);
      this.callbacks.onAttributeErrorChange?.(null);
      const sent = this.realtimeClient.sendAllocateAttribute(attribute);
      if (!sent) {
        this.attributeAllocPending = false;
        this.callbacks.onAttributeAllocatingChange?.(false);
      }
      return sent;
    }

    const result = this.progressionManager.allocateAttribute(
      attribute,
      this.playerHealth.isDead(),
    );
    if (result.allocated && this.authToken && this.persistedCharacterId) {
      void playerApi
        .allocateAttribute(this.authToken, this.persistedCharacterId, attribute)
        .catch(() => {});
    }
    return result.allocated;
  }

  public syncPositionToServer(): void {
    if (
      this.isDisposed ||
      !this.authToken ||
      !this.persistedCharacterId ||
      this.onlineSessionExpected
    ) {
      return;
    }
    if (this.dungeonManager.isInDungeon()) {
      return;
    }
    const pos = this.character.getPosition();
    const zone = this.worldManager.zoneManager.getCurrentZone();
    void playerApi
      .savePositionAndVitals(this.authToken, this.persistedCharacterId, {
        mapId: this.worldManager.getActiveMapConfig().id,
        zoneId: zone?.id ?? "STARTING_CITY",
        posX: Number(pos.x.toFixed(3)),
        posY: Number(pos.y.toFixed(3)),
        posZ: Number(pos.z.toFixed(3)),
        rotationY: Number(this.character.getRotationY().toFixed(4)),
        currentHp: this.playerHealth.getCurrentHp(),
        currentMp: Math.floor(this.skillManager.mp.getCurrentMp()),
      })
      .catch(() => {});
  }

  public spawnAtZone(zoneId: ZoneId): void {
    if (this.isDisposed) {
      return;
    }
    if (this.npcDialogueManager.isDialogueOpen()) {
      this.npcDialogueManager.closeDialogue();
    }
    const spawn = this.worldManager.getSpawnForZone(zoneId);
    if (!spawn) {
      return;
    }
    this.controller.teleportTo(
      spawn.position.x,
      spawn.position.y,
      spawn.position.z,
      spawn.rotationY,
    );
    this.camera.snapToTarget(this.character.getPosition());
  }

  public selectDialogueChoice(choiceId: string): void {
    if (this.isDisposed) {
      return;
    }
    this.npcDialogueManager.selectChoice(choiceId);
  }

  public closeDialogue(): void {
    if (this.isDisposed) {
      return;
    }
    this.npcDialogueManager.closeDialogue();
  }

  public setMouseSensitivity(multiplier: number): void {
    if (!this.isDisposed) {
      this.camera.setMouseSensitivity(multiplier);
    }
  }

  public getLatestTelemetry(): GameplayTelemetry | null {
    return this.lastTelemetry;
  }

  public getTerrainDiagnostics(): Record<string, unknown> {
    const terrain = this.worldManager.getTerrainBuilder();
    const stats = terrain?.getStats() ?? null;
    const pos = this.character.getPosition();
    const zone = this.worldManager.zoneManager.getCurrentZone();
    const gl = (this.scene.getEngine() as unknown as { _gl?: WebGLRenderingContext })._gl;
    const debugInfoExt = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl && debugInfoExt
      ? String(gl.getParameter(debugInfoExt.UNMASKED_RENDERER_WEBGL))
      : gl
        ? String(gl.getParameter(gl.RENDERER))
        : "unknown";
    const vendor = gl && debugInfoExt
      ? String(gl.getParameter(debugInfoExt.UNMASKED_VENDOR_WEBGL))
      : gl
        ? String(gl.getParameter(gl.VENDOR))
        : "unknown";
    return {
      mapId: this.worldManager.getActiveMapConfig().id,
      zoneId: zone?.id ?? null,
      player: { x: pos.x, y: pos.y, z: pos.z },
      terrainStats: stats,
      terrainDebugMode: terrain?.getDebugMode() ?? "off",
      physicsStats: this.physics.getStats(),
      colliderIds: this.physics.getColliderIds(),
      sceneStats: {
        meshes: this.scene.meshes.length,
        activeMeshes: this.scene.getActiveMeshes().length,
        materials: this.scene.materials.length,
        textures: this.scene.textures.length,
        fps: this.engine.getFps(),
      },
      renderer,
      vendor,
    };
  }

  public getCityDiagnostics(): Record<string, unknown> {
    const city = this.worldManager.getCityBuilder();
    const stats = city?.getStats() ?? null;
    const pos = this.character.getPosition();
    const zone = this.worldManager.zoneManager.getCurrentZone();
    const gl = (this.scene.getEngine() as unknown as { _gl?: WebGLRenderingContext })._gl;
    const debugInfoExt = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl && debugInfoExt
      ? String(gl.getParameter(debugInfoExt.UNMASKED_RENDERER_WEBGL))
      : gl
        ? String(gl.getParameter(gl.RENDERER))
        : "unknown";
    const perf = performance as Performance & {
      memory?: { usedJSHeapSize: number; totalJSHeapSize: number };
    };
    return {
      mapId: this.worldManager.getActiveMapConfig().id,
      zoneId: zone?.id ?? null,
      player: { x: pos.x, y: pos.y, z: pos.z },
      cityStats: stats,
      physicsStats: this.physics.getStats(),
      sceneStats: {
        meshes: this.scene.meshes.length,
        activeMeshes: this.scene.getActiveMeshes().length,
        materials: this.scene.materials.length,
        textures: this.scene.textures.length,
        fps: this.engine.getFps(),
      },
      heapMB: perf.memory ? +(perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2) : null,
      renderer,
    };
  }

  public setDebugCameraLookAt(
    targetX: number,
    targetY: number,
    targetZ: number,
    alpha: number,
    beta: number,
    radius: number,
  ): void {
    const cam = this.camera.camera;
    this.debugFrozenSimulation = true;
    this.debugCameraOverride = true;
    if (this.savedDebugFogDensity === null) {
      this.savedDebugFogDensity = this.scene.fogDensity;
    }
    this.scene.fogDensity = radius > 150 ? 0.0009 : 0.0022;
    cam.maxZ = Math.max(cam.maxZ, 2000);
    cam.upperRadiusLimit = Math.max(cam.upperRadiusLimit ?? radius, radius + 10);
    cam.lowerBetaLimit = 0.05;
    cam.upperBetaLimit = Math.PI * 0.49;
    cam.target.set(targetX, targetY, targetZ);
    cam.alpha = alpha;
    cam.beta = beta;
    cam.radius = radius;
    cam.getViewMatrix(true);
    const city = this.worldManager.getCityBuilder();
    city?.update(this.elapsedSeconds, cam.position.x, cam.position.z);
    const foliage = this.worldManager.getTerrainBuilder()?.getFoliageBuilder();
    foliage?.update(cam.position.x, cam.position.z);
    const atm = this.worldManager.getAtmosphereBuilder();
    atm?.update(targetX, targetY, targetZ, this.elapsedSeconds);
  }

  public getAtmosphereDiagnostics(): Record<string, unknown> {
    const atm = this.worldManager.getAtmosphereBuilder();
    const base = this.getFoliageDiagnostics();
    return {
      ...base,
      atmosphereStats: atm?.getStats() ?? null,
    };
  }

  public setAtmosphereTimeOfDay(hours: number): void {
    this.worldManager.getAtmosphereBuilder()?.setTimeOfDay(hours);
  }

  public setAtmosphereWeather(
    weather: "CLEAR" | "CLOUDY" | "LIGHT_RAIN" | "HEAVY_RAIN" | "FOG" | "WIND",
  ): string | null {
    return this.worldManager.getAtmosphereBuilder()?.setWeather(weather) ?? null;
  }

  public setAtmosphereIndoorOverride(isIndoor: boolean): boolean {
    return this.worldManager.setAtmosphereIndoorOverride(isIndoor);
  }

  public isAtmosphereIndoorOverride(): boolean {
    return this.worldManager.isAtmosphereIndoorOverride();
  }

  public getWorldInteractionDiagnostics(): Record<string, unknown> {
    return this.worldInteractionService.getDiagnostics();
  }

  public triggerNearestWorldInteract(): boolean {
    return this.worldInteractionService.tryInteractNearest();
  }

  public closeWorldLoreModal(): void {
    this.worldInteractionService.closeLoreModal();
  }

  public setAtmosphereAudioVolume(volume: number): void {
    this.worldManager.getAtmosphereBuilder()?.setAudioVolume(volume);
  }

  public setAtmosphereAudioMuted(muted: boolean): void {
    this.worldManager.getAtmosphereBuilder()?.setAudioMuted(muted);
  }

  public getFoliageDiagnostics(): Record<string, unknown> {
    const terrain = this.worldManager.getTerrainBuilder();
    const foliage = terrain?.getFoliageBuilder() ?? null;
    const base = this.getCityDiagnostics();
    return {
      ...base,
      foliageStats: foliage?.getStats() ?? null,
    };
  }

  public setFoliageDebugMode(mode: "off" | "lod"): void {
    this.worldManager.getTerrainBuilder()?.getFoliageBuilder()?.setDebugMode(mode);
  }

  public setTerrainDebugMode(mode: "off" | "height" | "material" | "lod"): void {
    this.worldManager.getTerrainBuilder()?.setDebugMode(mode);
  }

  public teleportDebug(x: number, z: number, rotationY?: number): void {
    const terrain = this.worldManager.getTerrainBuilder();
    const y = terrain?.heightProvider.getHeightAt(x, z) ?? 0;
    this.controller.teleportTo(x, y, z, rotationY);
    this.camera.snapToTarget(this.character.getPosition());
  }

  public setDebugCameraPose(alpha?: number, beta?: number, radius?: number): void {
    const cam = this.camera.camera;
    if (alpha !== undefined) cam.alpha = alpha;
    if (beta !== undefined) {
      const lowerBeta = cam.lowerBetaLimit ?? 0.01;
      const upperBeta = cam.upperBetaLimit ?? Math.PI - 0.01;
      cam.beta = Math.min(upperBeta, Math.max(lowerBeta, beta));
    }
    if (radius !== undefined) {
      const upperRadius = cam.upperRadiusLimit ?? radius;
      cam.upperRadiusLimit = Math.max(upperRadius, radius);
      cam.radius = radius;
    }
    this.camera.snapToTarget(this.character.getPosition());
  }

  public setDebugFrozenSimulation(frozen: boolean): void {
    this.debugFrozenSimulation = frozen;
    if (!frozen) {
      this.debugCameraOverride = false;
      if (this.savedDebugFogDensity !== null) {
        this.scene.fogDensity = this.savedDebugFogDensity;
        this.savedDebugFogDensity = null;
      }
    }
  }

  public getReconciliationDiagnostics(): Record<string, unknown> {
    const pos = this.character.getPosition();
    return {
      snapCount: this.reconcileSnapCount,
      lerpCount: this.reconcileLerpCount,
      noneCount: this.reconcileNoneCount,
      maxYError: this.maxServerClientYError,
      maxXZError: this.maxServerClientXZError,
      maxServerTerrainYError: this.maxServerTerrainYError,
      lastServerPosition: this.lastServerPosition,
      localPosition: { x: pos.x, y: pos.y, z: pos.z },
    };
  }

  public resetReconciliationDiagnostics(): void {
    this.reconcileSnapCount = 0;
    this.reconcileLerpCount = 0;
    this.reconcileNoneCount = 0;
    this.maxServerClientYError = 0;
    this.maxServerClientXZError = 0;
    this.maxServerTerrainYError = 0;
  }

  public sendLabyrinthEnter(): boolean {
    return this.realtimeClient.sendLabyrinthEnter();
  }

  public sendLabyrinthExit(): boolean {
    return this.realtimeClient.sendLabyrinthExit();
  }

  public sendRaidJoin(): boolean {
    return this.realtimeClient.sendRaidJoin();
  }

  public sendRaidStart(): boolean {
    return this.realtimeClient.sendRaidStart();
  }

  public sendRaidLeave(): boolean {
    return this.realtimeClient.sendRaidLeave();
  }

  public sendRaidSpectate(): boolean {
    return this.realtimeClient.sendRaidSpectate();
  }

  public sendRaidParry(telegraphId?: string): boolean {
    return this.realtimeClient.sendRaidParry(telegraphId);
  }

  public sendRaidAttackBoss(skillId?: string): boolean {
    return this.realtimeClient.sendRaidAttackBoss(skillId);
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.syncPositionToServer();
    this.isDisposed = true;

    window.removeEventListener("resize", this.handleResize);
    this.engine.stopRenderLoop();
    this.unsubscribeDialogue?.();
    this.unsubscribeDialogue = null;
    this.unsubscribeProgression?.();
    this.unsubscribeProgression = null;
    this.unsubscribeInventory?.();
    this.unsubscribeInventory = null;
    this.unsubscribeEquipment?.();
    this.unsubscribeEquipment = null;
    this.unsubscribeQuest?.();
    this.unsubscribeQuest = null;
    this.unsubscribeDungeon?.();
    this.unsubscribeDungeon = null;
    this.unsubscribeMapLoaded?.();
    this.unsubscribeMapLoaded = null;
    this.worldInteractionService.dispose();
    this.tutorialManager.dispose();
    this.navigationWaypoint3D.dispose();
    if (this.backendRefreshTimer) {
      clearTimeout(this.backendRefreshTimer);
      this.backendRefreshTimer = null;
    }
    if (import.meta.env.DEV && typeof window !== "undefined") {
      delete (window as unknown as Record<string, unknown>).__IRO_ENGINE__;
    }
    this.dungeonManager.dispose();
    this.worldStateRenderer.dispose();
    this.realtimeClient.dispose();
    this.predictionReconciler.reset();
    this.questManager.dispose();
    this.equipmentManager.dispose();
    this.equipmentVisualManager.dispose();
    this.lootDropManager.dispose();
    this.inventoryManager.dispose();
    this.progressionManager.dispose();
    this.npcDialogueManager.dispose();
    this.npcInteractionManager.reset();
    this.npcManager.dispose();
    this.skillManager.dispose();
    this.combatEffects.dispose();
    this.enemyManager.dispose();
    this.input.dispose();
    this.camera.dispose();
    this.character.dispose();
    this.assetLoader.dispose();
    this.labyrinthSceneBuilder.dispose();
    this.worldManager.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
