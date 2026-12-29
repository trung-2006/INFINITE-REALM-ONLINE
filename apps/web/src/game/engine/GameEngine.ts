import { Engine, Scene } from "@babylonjs/core";
import type { GameplayTelemetry } from "../../stores/useGameStore";
import { ThirdPersonCamera } from "../camera/ThirdPersonCamera";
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
import { EnemyManager } from "../enemy/EnemyManager";
import { InputManager } from "../input/InputManager";
import { NPCDialogueManager } from "../npc/NPCDialogueManager";
import { NPCInteractionManager } from "../npc/NPCInteractionManager";
import { NPCManager } from "../npc/NPCManager";
import type { ActiveDialogueSnapshot, NearbyNPCInfo } from "../npc/types/NPC.types";
import { GroundPhysics } from "../physics/GroundPhysics";
import { ProgressionManager } from "../progression/ProgressionManager";
import type { AttributeKey, ProgressionSnapshot } from "../progression/types/Progression.types";
import { SkillManager } from "../skills/SkillManager";
import type { SkillHUDState, SkillSlotNumber } from "../skills/types/Skill.types";
import { DEFAULT_WORLD_CONFIG, type WorldConfig } from "../world/config/WorldConfig";
import type { ZoneId } from "../world/config/ZoneConfig";
import { WorldManager } from "../world/WorldManager";

export interface GameEngineCallbacks {
  readonly onReady?: (
    meshCount: number,
    colliderCount: number,
    npcCount: number,
    enemyCount: number,
  ) => void;
  readonly onError?: (message: string) => void;
  readonly onTelemetry?: (telemetry: GameplayTelemetry) => void;
  readonly onCombatChange?: (combat: CombatHUDState) => void;
  readonly onProgressionChange?: (progression: ProgressionSnapshot) => void;
  readonly onSkillsChange?: (skills: SkillHUDState) => void;
  readonly onToggleStatusPanel?: () => void;
  readonly onNearbyNpcChange?: (nearbyNpc: NearbyNPCInfo | null) => void;
  readonly onDialogueChange?: (dialogue: ActiveDialogueSnapshot | null) => void;
}

export interface GameEngineOptions {
  readonly worldConfig?: WorldConfig;
  readonly characterConfig?: CharacterConfig;
  readonly cameraConfig?: ThirdPersonCameraConfig;
  readonly callbacks?: GameEngineCallbacks;
  readonly initialMouseSensitivity?: number;
}

export class GameEngine {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly input: InputManager;
  private readonly physics: GroundPhysics;
  private readonly worldManager: WorldManager;
  private readonly npcManager: NPCManager;
  private readonly npcInteractionManager: NPCInteractionManager;
  private readonly npcDialogueManager: NPCDialogueManager;
  private readonly enemyManager: EnemyManager;
  private readonly progressionManager: ProgressionManager;
  private readonly playerHealth: PlayerHealth;
  private readonly combatEffects: CombatEffects;
  private readonly combatManager: CombatManager;
  private readonly skillManager: SkillManager;
  private readonly character: PlayerCharacter;
  private readonly camera: ThirdPersonCamera;
  private readonly controller: CharacterController;
  private readonly callbacks: GameEngineCallbacks;

  private isDisposed = false;
  private elapsedSeconds = 0;
  private telemetryAccumulator = 0;
  private lastTelemetry: GameplayTelemetry | null = null;
  private lastNearbyNpcId: string | null = null;
  private unsubscribeDialogue: (() => void) | null = null;
  private unsubscribeProgression: (() => void) | null = null;

  private readonly handleResize = (): void => {
    if (!this.isDisposed) {
      this.engine.resize();
    }
  };

  constructor(canvas: HTMLCanvasElement, options: GameEngineOptions = {}) {
    this.callbacks = options.callbacks ?? {};
    const worldConfig = options.worldConfig ?? DEFAULT_WORLD_CONFIG;
    const baseCharConfig = options.characterConfig ?? DEFAULT_CHARACTER_CONFIG;
    const camConfig = options.cameraConfig ?? DEFAULT_CAMERA_CONFIG;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
    });

    this.scene = new Scene(this.engine);
    this.physics = new GroundPhysics(0);
    this.worldManager = new WorldManager(this.scene, this.physics, worldConfig);

    this.npcManager = new NPCManager(
      this.scene,
      this.physics,
      this.worldManager.getShadowGenerator(),
    );
    this.npcManager.loadNPCsForMap(worldConfig.defaultMapId);
    this.npcInteractionManager = new NPCInteractionManager(this.npcManager, this.physics);
    this.npcDialogueManager = new NPCDialogueManager();

    this.enemyManager = new EnemyManager(
      this.scene,
      this.physics,
      this.worldManager.getShadowGenerator(),
    );
    this.enemyManager.loadEnemiesForMap(worldConfig.defaultMapId);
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

    this.combatManager = new CombatManager(this.enemyManager, this.playerHealth, this.physics, {
      progression: this.progressionManager,
      effects: this.combatEffects,
      callbacks: {
        onPlayerAttackAnim: () => this.controller.triggerAttackAnim(),
        onPlayerHurtAnim: () => this.controller.triggerHurtAnim(),
        onPlayerDeath: () => {
          this.controller.setDead(true);
          if (this.npcDialogueManager.isDialogueOpen()) {
            this.npcDialogueManager.closeDialogue();
          }
          this.input.resetAll();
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
        onPlayerCastAnim: () => this.controller.triggerAttackAnim(),
      },
    );

    this.unsubscribeProgression = this.progressionManager.subscribe((snapshot) => {
      this.playerHealth.setMaxHp(snapshot.derivedStats.maxHp);
      this.callbacks.onProgressionChange?.(snapshot);
      this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
      this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
    });

    this.unsubscribeDialogue = this.npcDialogueManager.subscribe((dialogue) => {
      const isOpen = dialogue !== null;
      const wasLocked = this.controller.isControlLocked();
      this.controller.setControlLocked(isOpen);
      if (wasLocked && !isOpen) {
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

      // 1. Handle Escape (close dialogue) and KeyC (toggle Character Status panel)
      if (this.input.consumeCancelPress() && this.npcDialogueManager.isDialogueOpen()) {
        this.npcDialogueManager.closeDialogue();
      }
      if (this.input.consumeStatusTogglePress()) {
        this.callbacks.onToggleStatusPanel?.();
      }

      // 2. Update NPC idle animations and proximity detection
      this.npcManager.update(dt, this.elapsedSeconds);
      const preMovePos = this.character.getPosition();
      let nearbyNpc = this.npcInteractionManager.update(
        preMovePos.x,
        preMovePos.z,
        this.npcDialogueManager.getActiveNPCId(),
      );

      // 3. Handle E key (edge-triggered, non-repeating): open nearest NPC dialogue or advance single-choice node
      if (this.input.consumeInteractPress()) {
        if (!this.playerHealth.isDead()) {
          if (!this.npcDialogueManager.isDialogueOpen()) {
            const nearestEntity = this.npcInteractionManager.getNearestInteractableEntity();
            if (nearestEntity) {
              this.npcDialogueManager.openDialogue(nearestEntity);
              nearbyNpc = this.npcInteractionManager.update(
                preMovePos.x,
                preMovePos.z,
                this.npcDialogueManager.getActiveNPCId(),
              );
            }
          } else {
            this.npcDialogueManager.continueWithKey();
            nearbyNpc = this.npcInteractionManager.update(
              preMovePos.x,
              preMovePos.z,
              this.npcDialogueManager.getActiveNPCId(),
            );
          }
        }
      }

      const nextNearbyId = nearbyNpc?.id ?? null;
      if (nextNearbyId !== this.lastNearbyNpcId) {
        this.lastNearbyNpcId = nextNearbyId;
        this.callbacks.onNearbyNpcChange?.(nearbyNpc);
      }

      // 4. Handle Player Normal Attack (Left Click / J) & Active Skills (1–4)
      this.combatManager.update(dt);
      const isActionBlocked =
        this.npcDialogueManager.isDialogueOpen() || this.playerHealth.isDead();
      let combatStateDirty = false;
      let skillStateDirty = false;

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

      // 5. Keep controller lock synced with dialogue & life state, then step player, enemies, skills, VFX & world
      this.controller.setControlLocked(this.npcDialogueManager.isDialogueOpen());
      const snapshot = this.controller.update(dt);
      const charPos = this.character.getPosition();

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

      const worldSnapshot = this.worldManager.update(charPos.x, charPos.z, this.elapsedSeconds);
      this.camera.update(charPos, dt);
      this.scene.render();

      if (combatStateDirty) {
        this.callbacks.onCombatChange?.(this.combatManager.getHUDState(charPos));
      }
      if (skillStateDirty) {
        this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
      }

      this.telemetryAccumulator += dt;
      if (this.telemetryAccumulator >= 0.05) {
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
        this.callbacks.onCombatChange?.(this.combatManager.getHUDState(charPos));
        this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
      }
    });

    const stats = this.physics.getStats();
    const totalColliders = stats.boxColliderCount + stats.cylinderColliderCount;
    this.callbacks.onReady?.(
      this.scene.meshes.length,
      totalColliders,
      this.npcManager.getNPCCount(),
      this.enemyManager.getEnemyCount(),
    );
    this.callbacks.onProgressionChange?.(this.progressionManager.getSnapshot());
    this.callbacks.onSkillsChange?.(this.skillManager.getHUDState());
    this.callbacks.onCombatChange?.(this.combatManager.getHUDState(this.character.getPosition()));
  }

  public castSkillBySlot(slot: SkillSlotNumber): boolean {
    if (this.isDisposed) {
      return false;
    }
    const isActionBlocked =
      this.npcDialogueManager.isDialogueOpen() || this.playerHealth.isDead();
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
    const result = this.progressionManager.allocateAttribute(
      attribute,
      this.playerHealth.isDead(),
    );
    return result.allocated;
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

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;

    window.removeEventListener("resize", this.handleResize);
    this.engine.stopRenderLoop();
    this.unsubscribeDialogue?.();
    this.unsubscribeDialogue = null;
    this.unsubscribeProgression?.();
    this.unsubscribeProgression = null;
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
    this.worldManager.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
