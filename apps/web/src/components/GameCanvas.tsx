import { useEffect, useRef } from "react";
import { GameEngine } from "../game/engine/GameEngine";
import { useGameStore } from "../stores/useGameStore";

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const setEngineStatus = useGameStore((state) => state.setEngineStatus);
  const setNetworkStatus = useGameStore((state) => state.setNetworkStatus);
  const pendingManualReconnectSeq = useGameStore((state) => state.pendingManualReconnectSeq);
  const setPartyState = useGameStore((state) => state.setPartyState);
  const addPartyInvitation = useGameStore((state) => state.addPartyInvitation);
  const removePartyInvitation = useGameStore((state) => state.removePartyInvitation);
  const addPartyTravelInvite = useGameStore((state) => state.addPartyTravelInvite);
  const removePartyTravelInvite = useGameStore((state) => state.removePartyTravelInvite);
  const appendPartyChatMessage = useGameStore((state) => state.appendPartyChatMessage);
  const setOnlinePlayers = useGameStore((state) => state.setOnlinePlayers);
  const pendingPartyCommand = useGameStore((state) => state.pendingPartyCommand);
  const clearPendingPartyCommand = useGameStore((state) => state.clearPendingPartyCommand);
  const setSceneInfo = useGameStore((state) => state.setSceneInfo);
  const setTelemetry = useGameStore((state) => state.setTelemetry);
  const setCombat = useGameStore((state) => state.setCombat);
  const setProgression = useGameStore((state) => state.setProgression);
  const setSkills = useGameStore((state) => state.setSkills);
  const setInventory = useGameStore((state) => state.setInventory);
  const setEquipment = useGameStore((state) => state.setEquipment);
  const setQuest = useGameStore((state) => state.setQuest);
  const setDungeon = useGameStore((state) => state.setDungeon);
  const setPlayerLifeState = useGameStore((state) => state.setPlayerLifeState);
  const setPlayerResourceSync = useGameStore((state) => state.setPlayerResourceSync);
  const setAttributeAllocating = useGameStore((state) => state.setAttributeAllocating);
  const setAttributeError = useGameStore((state) => state.setAttributeError);
  const setConsumableUsePending = useGameStore((state) => state.setConsumableUsePending);
  const setAuthoritativeGameplayState = useGameStore(
    (state) => state.setAuthoritativeGameplayState,
  );
  const setDungeonUnlockStatus = useGameStore((state) => state.setDungeonUnlockStatus);
  const setTutorial = useGameStore((state) => state.setTutorial);
  const pendingTutorialCommand = useGameStore((state) => state.pendingTutorialCommand);
  const clearPendingTutorialCommand = useGameStore((state) => state.clearPendingTutorialCommand);
  const loadedCharacter = useGameStore((state) => state.loadedCharacter);
  const authToken = useGameStore((state) => state.authToken);
  const toggleStatusPanel = useGameStore((state) => state.toggleStatusPanel);
  const inventoryPanelOpen = useGameStore((state) => state.inventoryPanelOpen);
  const setInventoryPanelOpen = useGameStore((state) => state.setInventoryPanelOpen);
  const equipmentPanelOpen = useGameStore((state) => state.equipmentPanelOpen);
  const setEquipmentPanelOpen = useGameStore((state) => state.setEquipmentPanelOpen);
  const questPanelOpen = useGameStore((state) => state.questPanelOpen);
  const setQuestPanelOpen = useGameStore((state) => state.setQuestPanelOpen);
  const guildPanelOpen = useGameStore((state) => state.guildPanelOpen);
  const setGuildPanelOpen = useGameStore((state) => state.setGuildPanelOpen);
  const appendGuildChatMessage = useGameStore((state) => state.appendGuildChatMessage);
  const applyGuildPresenceSync = useGameStore((state) => state.applyGuildPresenceSync);
  const bumpGuildEventSeq = useGameStore((state) => state.bumpGuildEventSeq);
  const pendingGuildCommand = useGameStore((state) => state.pendingGuildCommand);
  const clearPendingGuildCommand = useGameStore((state) => state.clearPendingGuildCommand);
  const setNearbyNpc = useGameStore((state) => state.setNearbyNpc);
  const setNearbyLoot = useGameStore((state) => state.setNearbyLoot);
  const setWorldInteraction = useGameStore((state) => state.setWorldInteraction);
  const setActiveDialogue = useGameStore((state) => state.setActiveDialogue);
  const mouseSensitivity = useGameStore((state) => state.mouseSensitivity);
  const pendingZoneSpawn = useGameStore((state) => state.pendingZoneSpawn);
  const clearPendingZoneSpawn = useGameStore((state) => state.clearPendingZoneSpawn);
  const pendingDialogueChoice = useGameStore((state) => state.pendingDialogueChoice);
  const clearPendingDialogueChoice = useGameStore((state) => state.clearPendingDialogueChoice);
  const pendingDialogueCloseSeq = useGameStore((state) => state.pendingDialogueCloseSeq);
  const pendingAttributeAllocation = useGameStore((state) => state.pendingAttributeAllocation);
  const clearPendingAttributeAllocation = useGameStore(
    (state) => state.clearPendingAttributeAllocation,
  );
  const pendingSkillCast = useGameStore((state) => state.pendingSkillCast);
  const clearPendingSkillCast = useGameStore((state) => state.clearPendingSkillCast);
  const pendingInventoryUse = useGameStore((state) => state.pendingInventoryUse);
  const clearPendingInventoryUse = useGameStore((state) => state.clearPendingInventoryUse);
  const pendingInventoryDrop = useGameStore((state) => state.pendingInventoryDrop);
  const clearPendingInventoryDrop = useGameStore((state) => state.clearPendingInventoryDrop);
  const pendingEquipFromInventory = useGameStore((state) => state.pendingEquipFromInventory);
  const clearPendingEquipFromInventory = useGameStore(
    (state) => state.clearPendingEquipFromInventory,
  );
  const pendingEquipById = useGameStore((state) => state.pendingEquipById);
  const clearPendingEquipById = useGameStore((state) => state.clearPendingEquipById);
  const pendingUnequipSlot = useGameStore((state) => state.pendingUnequipSlot);
  const clearPendingUnequipSlot = useGameStore((state) => state.clearPendingUnequipSlot);
  const pendingQuestAccept = useGameStore((state) => state.pendingQuestAccept);
  const clearPendingQuestAccept = useGameStore((state) => state.clearPendingQuestAccept);
  const pendingQuestClaim = useGameStore((state) => state.pendingQuestClaim);
  const clearPendingQuestClaim = useGameStore((state) => state.clearPendingQuestClaim);
  const pendingQuestTrack = useGameStore((state) => state.pendingQuestTrack);
  const clearPendingQuestTrack = useGameStore((state) => state.clearPendingQuestTrack);
  const pendingDungeonCommand = useGameStore((state) => state.pendingDungeonCommand);
  const clearPendingDungeonCommand = useGameStore((state) => state.clearPendingDungeonCommand);
  const setLabyrinthState = useGameStore((state) => state.setLabyrinthState);
  const setRaidState = useGameStore((state) => state.setRaidState);
  const setFloorProgression = useGameStore((state) => state.setFloorProgression);
  const setRaidBossDefeated = useGameStore((state) => state.setRaidBossDefeated);
  const pendingRaidCommand = useGameStore((state) => state.pendingRaidCommand);
  const clearPendingRaidCommand = useGameStore((state) => state.clearPendingRaidCommand);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    let instance: GameEngine | null = null;
    try {
      const initialSensitivity = useGameStore.getState().mouseSensitivity;
      instance = new GameEngine(canvas, {
        initialMouseSensitivity: initialSensitivity,
        initialCharacter: loadedCharacter,
        authToken,
        callbacks: {
          onReady: (meshCount, colliderCount, npcCount, enemyCount) => {
            setSceneInfo({ meshCount, colliderCount, npcCount, enemyCount });
            setEngineStatus("ready");
          },
          onError: (message) => {
            setEngineStatus("error", message);
          },
          onNetworkStatusChange: (status) => {
            setNetworkStatus(status);
          },
          onTelemetry: (telemetry) => {
            setTelemetry(telemetry);
          },
          onCombatChange: (combat) => {
            setCombat(combat);
          },
          onProgressionChange: (progression) => {
            setProgression(progression);
          },
          onSkillsChange: (skills) => {
            setSkills(skills);
          },
          onInventoryChange: (inventory) => {
            setInventory(inventory);
          },
          onEquipmentChange: (equipment) => {
            setEquipment(equipment);
          },
          onQuestChange: (quest) => {
            setQuest(quest);
          },
          onDungeonChange: (dungeon) => {
            setDungeon(dungeon);
          },
          onPlayerLifeStateChange: (lifeState) => {
            setPlayerLifeState(lifeState);
          },
          onPlayerResourceSyncChange: (resourceSync) => {
            setPlayerResourceSync(resourceSync);
          },
          onAttributeAllocatingChange: (pending) => {
            setAttributeAllocating(pending);
          },
          onAttributeErrorChange: (error) => {
            setAttributeError(error);
          },
          onConsumableUsePendingChange: (pending) => {
            setConsumableUsePending(pending);
          },
          onGameplayStateChange: (gameplayState) => {
            setAuthoritativeGameplayState(gameplayState);
          },
          onDungeonUnlockChange: (unlockStatus) => {
            setDungeonUnlockStatus(unlockStatus);
          },
          onTutorialChange: (tutorial) => {
            setTutorial(tutorial);
          },
          onSceneInfoChange: (meshCount, colliderCount, npcCount, enemyCount) => {
            setSceneInfo({ meshCount, colliderCount, npcCount, enemyCount });
          },
          onToggleStatusPanel: () => {
            toggleStatusPanel();
          },
          onInventoryOpenChange: (open) => {
            setInventoryPanelOpen(open);
            if (!open && document.activeElement instanceof HTMLButtonElement) {
              document.activeElement.blur();
            }
          },
          onEquipmentOpenChange: (open) => {
            setEquipmentPanelOpen(open);
            if (!open && document.activeElement instanceof HTMLButtonElement) {
              document.activeElement.blur();
            }
          },
          onQuestOpenChange: (open) => {
            setQuestPanelOpen(open);
            if (!open && document.activeElement instanceof HTMLButtonElement) {
              document.activeElement.blur();
            }
          },
          onGuildOpenChange: (open) => {
            setGuildPanelOpen(open);
            if (!open && document.activeElement instanceof HTMLButtonElement) {
              document.activeElement.blur();
            }
          },
          onNearbyNpcChange: (nearbyNpc) => {
            setNearbyNpc(nearbyNpc);
          },
          onNearbyLootChange: (nearbyLoot) => {
            setNearbyLoot(nearbyLoot);
          },
          onWorldInteractionChange: (state) => {
            setWorldInteraction(state);
          },
          onDialogueChange: (dialogue) => {
            setActiveDialogue(dialogue);
            if (!dialogue && document.activeElement instanceof HTMLButtonElement) {
              document.activeElement.blur();
            }
          },
          onPartyStateChange: (party) => {
            setPartyState(party);
          },
          onPartyInvitationReceived: (invitation) => {
            addPartyInvitation(invitation);
          },
          onPartyInvitationResolved: (resolved) => {
            removePartyInvitation(resolved.invitationId);
          },
          onPartyChatMessage: (message) => {
            appendPartyChatMessage(message);
          },
          onOnlinePlayersChange: (players) => {
            setOnlinePlayers(players);
          },
          onPartyTravelInvite: (invite) => {
            addPartyTravelInvite(invite);
          },
          onPartyTravelResolved: (resolved) => {
            removePartyTravelInvite(resolved.travelRequestId);
          },
          onGuildPresenceSync: (sync) => {
            applyGuildPresenceSync(sync);
          },
          onGuildChatMessage: (message) => {
            appendGuildChatMessage(message);
          },
          onGuildEvent: () => {
            bumpGuildEventSeq();
          },
          onLabyrinthStateChange: (sync) => {
            setLabyrinthState(sync);
          },
          onRaidStateChange: (sync) => {
            setRaidState(sync);
          },
          onRaidBossDefeated: (ev) => {
            setRaidBossDefeated(ev);
          },
          onFloorProgressionChange: (sync) => {
            setFloorProgression(sync);
          },
        },
      });
      engineRef.current = instance;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown Babylon.js error";
      console.error("[web] Failed to initialize GameEngine:", error);
      setEngineStatus("error", message);
      instance?.dispose();
      engineRef.current = null;
      return undefined;
    }

    return () => {
      setNearbyNpc(null);
      setNearbyLoot(null);
      setActiveDialogue(null);
      setPartyState(null);
      setOnlinePlayers([]);
      setInventoryPanelOpen(false);
      setEquipmentPanelOpen(false);
      setQuestPanelOpen(false);
      setGuildPanelOpen(false);
      setAuthoritativeGameplayState(null);
      setDungeonUnlockStatus(null);
      setTutorial(null);
      instance?.dispose();
      if (engineRef.current === instance) {
        engineRef.current = null;
      }
    };
  }, [
    setEngineStatus,
    setSceneInfo,
    setTelemetry,
    setCombat,
    setProgression,
    setSkills,
    setInventory,
    setEquipment,
    setQuest,
    setDungeon,
    setAuthoritativeGameplayState,
    setDungeonUnlockStatus,
    setTutorial,
    loadedCharacter,
    authToken,
    toggleStatusPanel,
    setInventoryPanelOpen,
    setEquipmentPanelOpen,
    setQuestPanelOpen,
    setGuildPanelOpen,
    appendGuildChatMessage,
    applyGuildPresenceSync,
    bumpGuildEventSeq,
    setNearbyNpc,
    setNearbyLoot,
    setActiveDialogue,
    setPartyState,
    addPartyInvitation,
    removePartyInvitation,
    appendPartyChatMessage,
    setOnlinePlayers,
    addPartyTravelInvite,
    removePartyTravelInvite,
  ]);

  useEffect(() => {
    engineRef.current?.setInventoryOpen(inventoryPanelOpen);
  }, [inventoryPanelOpen]);

  useEffect(() => {
    engineRef.current?.setEquipmentOpen(equipmentPanelOpen);
  }, [equipmentPanelOpen]);

  useEffect(() => {
    engineRef.current?.setQuestOpen(questPanelOpen);
  }, [questPanelOpen]);

  useEffect(() => {
    engineRef.current?.setGuildOpen(guildPanelOpen);
  }, [guildPanelOpen]);

  useEffect(() => {
    engineRef.current?.setMouseSensitivity(mouseSensitivity);
  }, [mouseSensitivity]);

  useEffect(() => {
    if (!pendingZoneSpawn) {
      return;
    }
    engineRef.current?.spawnAtZone(pendingZoneSpawn);
    clearPendingZoneSpawn();
  }, [pendingZoneSpawn, clearPendingZoneSpawn]);

  useEffect(() => {
    if (!pendingDialogueChoice) {
      return;
    }
    engineRef.current?.selectDialogueChoice(pendingDialogueChoice.choiceId);
    clearPendingDialogueChoice();
  }, [pendingDialogueChoice, clearPendingDialogueChoice]);

  useEffect(() => {
    if (pendingDialogueCloseSeq === 0) {
      return;
    }
    engineRef.current?.closeDialogue();
  }, [pendingDialogueCloseSeq]);

  useEffect(() => {
    if (!pendingAttributeAllocation) {
      return;
    }
    engineRef.current?.allocateAttribute(pendingAttributeAllocation.attribute);
    clearPendingAttributeAllocation();
  }, [pendingAttributeAllocation, clearPendingAttributeAllocation]);

  useEffect(() => {
    if (!pendingSkillCast) {
      return;
    }
    engineRef.current?.castSkillBySlot(pendingSkillCast.slot);
    clearPendingSkillCast();
  }, [pendingSkillCast, clearPendingSkillCast]);

  useEffect(() => {
    if (!pendingInventoryUse) {
      return;
    }
    engineRef.current?.useInventorySlot(pendingInventoryUse.slotIndex);
    clearPendingInventoryUse();
  }, [pendingInventoryUse, clearPendingInventoryUse]);

  useEffect(() => {
    if (!pendingInventoryDrop) {
      return;
    }
    engineRef.current?.dropInventorySlot(
      pendingInventoryDrop.slotIndex,
      pendingInventoryDrop.quantity,
    );
    clearPendingInventoryDrop();
  }, [pendingInventoryDrop, clearPendingInventoryDrop]);

  useEffect(() => {
    if (!pendingEquipFromInventory) {
      return;
    }
    engineRef.current?.equipFromInventorySlot(pendingEquipFromInventory.slotIndex);
    clearPendingEquipFromInventory();
  }, [pendingEquipFromInventory, clearPendingEquipFromInventory]);

  useEffect(() => {
    if (!pendingEquipById) {
      return;
    }
    engineRef.current?.equipItemById(pendingEquipById.itemId, pendingEquipById.slot);
    clearPendingEquipById();
  }, [pendingEquipById, clearPendingEquipById]);

  useEffect(() => {
    if (!pendingUnequipSlot) {
      return;
    }
    engineRef.current?.unequipSlot(pendingUnequipSlot.slot);
    clearPendingUnequipSlot();
  }, [pendingUnequipSlot, clearPendingUnequipSlot]);

  useEffect(() => {
    if (!pendingQuestAccept) {
      return;
    }
    engineRef.current?.acceptQuest(pendingQuestAccept.questId);
    clearPendingQuestAccept();
  }, [pendingQuestAccept, clearPendingQuestAccept]);

  useEffect(() => {
    if (!pendingQuestClaim) {
      return;
    }
    engineRef.current?.claimQuestReward(pendingQuestClaim.questId);
    clearPendingQuestClaim();
  }, [pendingQuestClaim, clearPendingQuestClaim]);

  useEffect(() => {
    if (!pendingQuestTrack) {
      return;
    }
    engineRef.current?.trackQuest(pendingQuestTrack.questId);
    clearPendingQuestTrack();
  }, [pendingQuestTrack, clearPendingQuestTrack]);

  useEffect(() => {
    if (!pendingDungeonCommand) {
      return;
    }
    const eng = engineRef.current;
    if (eng) {
      switch (pendingDungeonCommand.kind) {
        case "OPEN_ENTRY":
          eng.openDungeonEntryPanel(pendingDungeonCommand.dungeonId);
          break;
        case "CLOSE_ENTRY":
          eng.closeDungeonEntryPanel();
          break;
        case "ENTER":
          eng.enterDungeon(pendingDungeonCommand.dungeonId);
          break;
        case "OPEN_EXIT_CONFIRM":
          eng.openDungeonExitConfirm();
          break;
        case "CANCEL_EXIT_CONFIRM":
          eng.cancelDungeonExitConfirm();
          break;
        case "CONFIRM_EXIT":
          eng.exitDungeon();
          break;
        case "CLAIM_REWARD":
          eng.claimDungeonRewards();
          break;
        case "OPEN_RESULT_MODAL":
          eng.setDungeonResultModalOpen(true);
          break;
        case "CLOSE_RESULT_MODAL":
          eng.setDungeonResultModalOpen(false);
          break;
      }
    }
    clearPendingDungeonCommand();
  }, [pendingDungeonCommand, clearPendingDungeonCommand]);

  useEffect(() => {
    if (!pendingRaidCommand) {
      return;
    }
    const eng = engineRef.current;
    if (eng) {
      switch (pendingRaidCommand.kind) {
        case "LABYRINTH_ENTER":
          eng.sendLabyrinthEnter();
          break;
        case "LABYRINTH_EXIT":
          eng.sendLabyrinthExit();
          break;
        case "RAID_JOIN":
          eng.sendRaidJoin();
          break;
        case "RAID_START":
          eng.sendRaidStart();
          break;
        case "RAID_LEAVE":
          eng.sendRaidLeave();
          break;
        case "RAID_SPECTATE":
          eng.sendRaidSpectate();
          break;
        case "RAID_PARRY":
          eng.sendRaidParry(pendingRaidCommand.telegraphId);
          break;
        case "RAID_ATTACK_BOSS":
          eng.sendRaidAttackBoss(pendingRaidCommand.skillId);
          break;
      }
    }
    clearPendingRaidCommand();
  }, [pendingRaidCommand, clearPendingRaidCommand]);

  useEffect(() => {
    if (pendingManualReconnectSeq > 0) {
      void engineRef.current?.retryRealtimeReconnect();
    }
  }, [pendingManualReconnectSeq]);

  useEffect(() => {
    if (!pendingPartyCommand) {
      return;
    }
    const eng = engineRef.current;
    if (eng) {
      switch (pendingPartyCommand.kind) {
        case "CREATE":
          eng.createParty();
          break;
        case "INVITE":
          eng.inviteToParty({
            targetCharacterId: pendingPartyCommand.targetCharacterId,
            targetName: pendingPartyCommand.targetName,
          });
          break;
        case "ACCEPT":
          if (pendingPartyCommand.invitationId) {
            eng.acceptPartyInvite(pendingPartyCommand.invitationId);
          }
          break;
        case "DECLINE":
          if (pendingPartyCommand.invitationId) {
            eng.declinePartyInvite(pendingPartyCommand.invitationId);
          }
          break;
        case "LEAVE":
          eng.leaveParty();
          break;
        case "KICK":
          if (pendingPartyCommand.targetCharacterId) {
            eng.kickPartyMember(pendingPartyCommand.targetCharacterId);
          }
          break;
        case "TRANSFER_LEADER":
          if (pendingPartyCommand.targetCharacterId) {
            eng.transferPartyLeader(pendingPartyCommand.targetCharacterId);
          }
          break;
        case "DISBAND":
          eng.disbandParty();
          break;
        case "CHAT":
          if (pendingPartyCommand.content) {
            eng.sendPartyChat(pendingPartyCommand.content);
          }
          break;
        case "DUNGEON_START":
          eng.startPartyDungeon(pendingPartyCommand.dungeonId);
          break;
        case "DUNGEON_JOIN":
          if (pendingPartyCommand.instanceId) {
            eng.joinPartyDungeon(pendingPartyCommand.instanceId);
          }
          break;
        case "TRAVEL_REQUEST":
          eng.requestPartyTravel(pendingPartyCommand.targetZoneKey);
          break;
        case "TRAVEL_RESPOND":
          if (pendingPartyCommand.travelRequestId) {
            eng.respondPartyTravel(
              pendingPartyCommand.travelRequestId,
              Boolean(pendingPartyCommand.accept),
            );
          }
          break;
        case "MAP_TRANSITION":
          if (pendingPartyCommand.portalId) {
            eng.requestMapTransition(pendingPartyCommand.portalId);
          }
          break;
      }
    }
    clearPendingPartyCommand();
  }, [pendingPartyCommand, clearPendingPartyCommand]);

  useEffect(() => {
    if (!pendingGuildCommand) {
      return;
    }
    const eng = engineRef.current;
    if (eng) {
      if (pendingGuildCommand.kind === "CHAT" && pendingGuildCommand.content) {
        eng.sendGuildChat(pendingGuildCommand.content);
      } else if (pendingGuildCommand.kind === "SYNC") {
        eng.requestGuildSync(pendingGuildCommand.reason);
      }
    }
    clearPendingGuildCommand();
  }, [pendingGuildCommand, clearPendingGuildCommand]);

  useEffect(() => {
    if (!pendingTutorialCommand) {
      return;
    }
    const eng = engineRef.current;
    if (eng) {
      switch (pendingTutorialCommand.kind) {
        case "PAUSE":
          eng.pauseTutorial();
          break;
        case "RESUME":
          eng.resumeTutorial();
          break;
        case "SKIP":
          eng.skipTutorial();
          break;
        case "DISMISS_HINT":
          if (pendingTutorialCommand.hintId) {
            eng.dismissTutorialHint(pendingTutorialCommand.hintId);
          }
          break;
        case "DISMISS_BANNER":
          eng.dismissTutorialBanner();
          break;
        case "DISMISS_NOTIFICATION":
          eng.dismissTutorialNotification();
          break;
      }
    }
    clearPendingTutorialCommand();
  }, [pendingTutorialCommand, clearPendingTutorialCommand]);

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      aria-label="INFINITE REALM ONLINE 3D World"
      tabIndex={0}
    />
  );
}
