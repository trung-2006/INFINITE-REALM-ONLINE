import { useEffect, useState } from "react";
import { GAME_NAME, PLAYER_RECOVERY_CONFIG } from "@infinite-realm/shared";
import { playerApi } from "../services/playerApi";
import type { ZoneId } from "../game/world/config/ZoneConfig";
import { useGameStore } from "../stores/useGameStore";
import { CharacterStatusPanel } from "./CharacterStatusPanel";
import { DialogueBox } from "./DialogueBox";
import { BossHPBar, BossPhaseNotification, DungeonObjectiveHUD } from "./DungeonHUD";
import {
  DungeonCompletePanel,
  DungeonEntryPanel,
  DungeonFailedPanel,
  ExitDungeonConfirmation,
} from "./DungeonModals";
import { EquipmentPanel } from "./EquipmentPanel";
import { GuildPanel } from "./GuildPanel";
import { InventoryPanel } from "./InventoryPanel";
import { LabyrinthRaidPanel } from "./LabyrinthRaidPanel";
import { PartyChatBox } from "./PartyChatBox";
import { PartyHUD } from "./PartyHUD";
import { QuestJournalPanel } from "./QuestJournalPanel";
import { QuestNotification } from "./QuestNotification";
import { QuestTrackerHUD } from "./QuestTrackerHUD";
import { SkillHotbar } from "./SkillHotbar";
import { RARITY_COLORS } from "../game/inventory/config/ItemConfig";

interface GameHUDProps {
  readonly onOpenMultiplayerTest: () => void;
}

const ZONE_QUICK_SPAWNS: readonly { id: ZoneId; shortLabel: string }[] = [
  { id: "STARTING_CITY", shortLabel: "City" },
  { id: "OUTSKIRTS", shortLabel: "Outskirts" },
  { id: "MYSTIC_FOREST", shortLabel: "Forest" },
  { id: "DUNGEON_GATE", shortLabel: "Dungeon" },
];

export function GameHUD({ onOpenMultiplayerTest }: GameHUDProps) {
  const engineStatus = useGameStore((state) => state.engineStatus);
  const engineError = useGameStore((state) => state.engineError);
  const meshCount = useGameStore((state) => state.sceneInfo.meshCount);
  const colliderCount = useGameStore((state) => state.sceneInfo.colliderCount ?? 0);
  const npcCount = useGameStore((state) => state.sceneInfo.npcCount ?? 0);
  const enemyCount = useGameStore((state) => state.sceneInfo.enemyCount ?? 0);
  const debugEnabled = useGameStore((state) => state.debugEnabled);
  const toggleDebug = useGameStore((state) => state.toggleDebug);
  const statusPanelOpen = useGameStore((state) => state.statusPanelOpen);
  const toggleStatusPanel = useGameStore((state) => state.toggleStatusPanel);
  const inventoryPanelOpen = useGameStore((state) => state.inventoryPanelOpen);
  const toggleInventoryPanel = useGameStore((state) => state.toggleInventoryPanel);
  const equipmentPanelOpen = useGameStore((state) => state.equipmentPanelOpen);
  const toggleEquipmentPanel = useGameStore((state) => state.toggleEquipmentPanel);
  const questPanelOpen = useGameStore((state) => state.questPanelOpen);
  const toggleQuestPanel = useGameStore((state) => state.toggleQuestPanel);
  const guildPanelOpen = useGameStore((state) => state.guildPanelOpen);
  const toggleGuildPanel = useGameStore((state) => state.toggleGuildPanel);
  const mouseSensitivity = useGameStore((state) => state.mouseSensitivity);
  const setMouseSensitivity = useGameStore((state) => state.setMouseSensitivity);
  const requestSpawnAtZone = useGameStore((state) => state.requestSpawnAtZone);
  const telemetry = useGameStore((state) => state.telemetry);
  const combat = useGameStore((state) => state.combat);
  const progression = useGameStore((state) => state.progression);
  const skills = useGameStore((state) => state.skills);
  const inventory = useGameStore((state) => state.inventory);
  const equipment = useGameStore((state) => state.equipment);
  const quest = useGameStore((state) => state.quest);
  const dungeon = useGameStore((state) => state.dungeon);
  const playerLifeState = useGameStore((state) => state.playerLifeState);
  const playerResourceSync = useGameStore((state) => state.playerResourceSync);
  const controlsReminderCollapsed = useGameStore((state) => state.controlsReminderCollapsed);
  const toggleControlsReminderCollapsed = useGameStore(
    (state) => state.toggleControlsReminderCollapsed,
  );
  const loadedCharacter = useGameStore((state) => state.loadedCharacter);
  const authToken = useGameStore((state) => state.authToken);
  const networkStatus = useGameStore((state) => state.networkStatus);
  const requestManualReconnect = useGameStore((state) => state.requestManualReconnect);
  const returnToCharacterSelect = useGameStore((state) => state.returnToCharacterSelect);
  const clearAuthSession = useGameStore((state) => state.clearAuthSession);
  const nearbyNpc = useGameStore((state) => state.nearbyNpc);
  const nearbyLoot = useGameStore((state) => state.nearbyLoot);
  const worldInteraction = useGameStore((state) => state.worldInteraction);
  const activeDialogue = useGameStore((state) => state.activeDialogue);

  const [respawnCountdownSec, setRespawnCountdownSec] = useState<number>(
    PLAYER_RECOVERY_CONFIG.RESPAWN_COUNTDOWN_SECONDS,
  );

  useEffect(() => {
    if (!combat.playerHealth.isDead) {
      setRespawnCountdownSec(0);
      return undefined;
    }
    const updateCountdown = () => {
      if (playerLifeState?.respawnAt) {
        const rem = Math.max(0, (playerLifeState.respawnAt - Date.now()) / 1000);
        setRespawnCountdownSec(rem);
      } else {
        setRespawnCountdownSec(
          playerLifeState?.countdownSecondsRemaining ??
            PLAYER_RECOVERY_CONFIG.RESPAWN_COUNTDOWN_SECONDS,
        );
      }
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 100);
    return () => window.clearInterval(timer);
  }, [combat.playerHealth.isDead, playerLifeState?.respawnAt, playerLifeState?.countdownSecondsRemaining]);

  const keys = telemetry.activeKeys;
  const playerHpPct = Math.max(
    0,
    Math.min(100, (combat.playerHealth.currentHp / Math.max(1, combat.playerHealth.maxHp)) * 100),
  );
  const playerMpPct = Math.max(0, Math.min(100, skills.mp.ratio * 100));
  const expPct = Math.max(0, Math.min(100, progression.expProgressRatio * 100));
  const showLevelUpBanner =
    progression.lastLevelUpTimestamp !== null &&
    Date.now() - progression.lastLevelUpTimestamp < 4200;
  const targetEnemy = combat.targetEnemy;
  const enemyHpPct = targetEnemy
    ? Math.max(0, Math.min(100, (targetEnemy.currentHp / Math.max(1, targetEnemy.maxHp)) * 100))
    : 0;
  const anyDungeonModalOpen =
    dungeon.entryPanelOpen || dungeon.exitConfirmOpen || dungeon.resultModalOpen;
  const showStandardTargetEnemy =
    Boolean(targetEnemy) && !(dungeon.isInDungeon && dungeon.boss && targetEnemy?.id === dungeon.boss.id);

  return (
    <div className="hud-layer" aria-label="Game HUD">
      {networkStatus.mode === "RECONNECTING" || networkStatus.mode === "DISCONNECTED" ? (
        <div
          data-testid="network-disconnect-banner"
          style={{
            position: "fixed",
            top: 66,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 60,
            padding: "10px 18px",
            borderRadius: 12,
            background: "rgba(22, 12, 26, 0.94)",
            border: "1px solid rgba(251, 191, 36, 0.72)",
            color: "#fef3c7",
            display: "flex",
            alignItems: "center",
            gap: 12,
            pointerEvents: "auto",
            boxShadow: "0 8px 28px rgba(0, 0, 0, 0.55)",
          }}
        >
          <span>{networkStatus.statusMessage ?? "Đang kết nối lại máy chủ..."}</span>
          {networkStatus.mode === "DISCONNECTED" ? (
            <button
              type="button"
              className="dungeon-mini-btn"
              data-testid="btn-manual-reconnect"
              onClick={requestManualReconnect}
            >
              Thử kết nối lại
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Top-Left: Anime Fantasy Game Crest, Current Zone Name, Coordinates & Player HP Bar */}
      <div className="hud-top-left">
        <header className="hud-crest">
          <div
            className="crest-accent"
            style={{ background: `linear-gradient(180deg, #ffd782, ${telemetry.zone.accentColor})` }}
            aria-hidden="true"
          />
          <div className="crest-body">
            <div className="crest-top-row">
              <span className="crest-eyebrow" data-testid="hud-map-name">
                {telemetry.mapName}
              </span>
              <span className="crest-zone-tag" data-testid="hud-zone-id">
                {telemetry.zone.id}
              </span>
              <span
                className="crest-zone-tag"
                data-testid="hud-authority-mode"
                style={{
                  borderColor:
                    networkStatus.mode === "ONLINE"
                      ? "rgba(52, 211, 153, 0.75)"
                      : networkStatus.mode === "RECONNECTING" || networkStatus.mode === "CONNECTING"
                        ? "rgba(251, 191, 36, 0.8)"
                        : "rgba(248, 113, 113, 0.8)",
                  color:
                    networkStatus.mode === "ONLINE"
                      ? "#6ee7b7"
                      : networkStatus.mode === "RECONNECTING" || networkStatus.mode === "CONNECTING"
                        ? "#fde68a"
                        : "#fca5a5",
                }}
              >
                {networkStatus.mode === "ONLINE"
                  ? `ONLINE · ${networkStatus.onlinePlayers}P${networkStatus.latencyMs > 0 ? ` · ${networkStatus.latencyMs}ms` : ""}`
                  : networkStatus.mode === "RECONNECTING"
                    ? `RECONNECTING (${networkStatus.reconnectAttempt}/${networkStatus.maxReconnectAttempts})`
                    : networkStatus.mode === "DISCONNECTED"
                      ? "DISCONNECTED"
                      : networkStatus.mode === "CONNECTING"
                        ? "CONNECTING..."
                        : "OFFLINE Prototype"}
              </span>
            </div>
            <h1 className="crest-title">
              {GAME_NAME}
              {loadedCharacter ? (
                <span className="crest-char-name" data-testid="hud-character-name">
                  {" "}
                  · {loadedCharacter.name}
                </span>
              ) : null}
            </h1>
            <div className="crest-zone-row">
              <strong className="crest-zone-name" data-testid="hud-zone-name">
                {telemetry.zone.name}
              </strong>
              <span className="crest-zone-sub">{telemetry.zone.subtitle}</span>
            </div>
            <div className="crest-coords" data-testid="hud-coords">
              <span>
                X <code>{telemetry.position.x.toFixed(1)}</code>
              </span>
              <span>
                Y <code>{telemetry.position.y.toFixed(1)}</code>
              </span>
              <span>
                Z <code>{telemetry.position.z.toFixed(1)}</code>
              </span>
            </div>
          </div>
        </header>

        {/* Player HP Bar */}
        <div
          className={`hud-player-hp ${combat.playerHealth.isDead ? "hud-player-hp-dead" : ""}`}
          data-testid="player-hp-bar"
          aria-label="Player Health"
        >
          <div className="hud-hp-header">
            <span className="hud-hp-label">
              PLAYER HP
              {playerResourceSync?.isRegeneratingHp && !combat.playerHealth.isDead ? (
                <span className="hud-hp-regen-badge" data-testid="hp-regen-indicator">
                  ✦ +{playerResourceSync.regenRatePerSecond.toFixed(1)}/s
                </span>
              ) : null}
            </span>
            <span className="hud-hp-values">
              <code data-testid="player-hp-text">
                {combat.playerHealth.currentHp} / {combat.playerHealth.maxHp}
              </code>
              <span
                className={`hud-life-badge ${combat.playerHealth.isDead ? "hud-life-dead" : "hud-life-alive"}`}
                data-testid="player-life-state"
              >
                {combat.playerHealth.lifeState}
              </span>
            </span>
          </div>
          <div className="hud-hp-track">
            <div className="hud-hp-fill hud-hp-fill-player" style={{ width: `${playerHpPct}%` }} />
          </div>
          <div className="hud-mp-row" data-testid="player-mp-bar" aria-label="Player Mana">
            <span className="hud-mp-label">MP</span>
            <div className="hud-hp-track hud-mp-track">
              <div className="hud-hp-fill hud-mp-fill" style={{ width: `${playerMpPct}%` }} />
            </div>
            <code className="hud-mp-text" data-testid="player-mp-text">
              {skills.mp.currentMp}/{skills.mp.maxMp}
            </code>
          </div>
          <div className="hud-exp-row">
            <span className="hud-lv-pill" data-testid="hud-player-level">
              LV {progression.level}
            </span>
            <div className="hud-hp-track hud-exp-track">
              <div className="hud-hp-fill status-exp-fill" style={{ width: `${expPct}%` }} />
            </div>
            <code className="hud-exp-text" data-testid="hud-exp-text">
              {progression.exp}/{progression.expRequired}
            </code>
          </div>
        </div>

        {/* Left-Side Party HUD & Invitations (max 5 members) */}
        <PartyHUD />
      </div>

      {/* Character Status Panel (Left-Side Non-Blocking Drawer) */}
      <CharacterStatusPanel />

      {/* Left-Side Unified Guided HUD & Quest Tracker (Overworld + Dungeon Wave/Boss Guide) */}
      <QuestTrackerHUD />

      {/* Left-Side Dungeon Objective & Wave Progress HUD */}
      <DungeonObjectiveHUD />

      {/* Top-Center Boss HP Bar & Phase Notification */}
      <BossHPBar />
      <BossPhaseNotification />

      {/* Dungeon Modals (Entry, Complete + Reward, Failed, Exit Confirmation) */}
      <DungeonEntryPanel />
      <DungeonCompletePanel />
      <DungeonFailedPanel />
      <ExitDungeonConfirmation />

      {/* Center Inventory Panel (30 Slots + Gold + Item Inspector) */}
      <InventoryPanel />

      {/* Center Equipment Panel (6 Gear Slots + Character Preview + Final Stats) */}
      <EquipmentPanel />

      {/* Center Quest Journal Panel (KeyJ) */}
      <QuestJournalPanel />

      {/* Center Persistent Guild Community Panel (KeyG) */}
      <GuildPanel />

      {/* Top-Center Quest Notification Toast */}
      <QuestNotification />

      {/* Critical Hit Pop Notification */}
      {combat.lastCriticalText ? (
        <div className="hud-crit-toast" data-testid="hud-crit-toast" role="status">
          ⚡ {combat.lastCriticalText}
        </div>
      ) : null}

      {/* Level Up Banner */}
      {showLevelUpBanner ? (
        <div className="hud-levelup-banner" data-testid="hud-levelup-banner" role="status">
          <strong>LEVEL UP! — CẤP {progression.level}</strong>
          <span>
            Nhận +5 điểm thuộc tính (hiện có {progression.attributePoints} điểm · nhấn C để cộng)
          </span>
        </div>
      ) : null}

      {/* Top-Center: Enemy Target Frame (hidden when BossHPBar already displays the Boss) */}
      {showStandardTargetEnemy && targetEnemy ? (
        <div className="hud-enemy-target" data-testid="enemy-target-hud" aria-label="Enemy Target">
          <div className="hud-enemy-target-top">
            <div className="hud-enemy-name-group">
              <strong data-testid="enemy-target-name">{targetEnemy.name}</strong>
              <span className="hud-enemy-type">{targetEnemy.type}</span>
            </div>
            <span
              className={`hud-enemy-ai hud-enemy-ai-${targetEnemy.aiState.toLowerCase()}`}
              data-testid="enemy-target-state"
            >
              {targetEnemy.aiState}
            </span>
          </div>
          <div className="hud-hp-track hud-hp-track-enemy">
            <div className="hud-hp-fill hud-hp-fill-enemy" style={{ width: `${enemyHpPct}%` }} />
          </div>
          <div className="hud-enemy-target-meta">
            <code data-testid="enemy-target-hp">
              {targetEnemy.currentHp} / {targetEnemy.maxHp} HP
            </code>
            <span>{targetEnemy.distance.toFixed(1)}m</span>
          </div>
        </div>
      ) : null}

      {/* Center Death & Authoritative Respawn Overlay (Task 020-D-PRE) */}
      {combat.playerHealth.isDead ? (
        <div className="hud-dead-banner" data-testid="player-dead-banner" role="alert">
          <strong>BẠN ĐÃ TỬ TRẬN</strong>
          {playerLifeState?.dungeonFailed ? (
            <span className="hud-dead-dungeon-note" data-testid="dead-dungeon-failed-note">
              Lượt Dungeon đã thất bại — không nhận phần thưởng hoàn thành.
            </span>
          ) : null}
          {playerLifeState?.killerName ? (
            <span className="hud-dead-killer">Bị hạ gục bởi {playerLifeState.killerName}</span>
          ) : null}
          <span className="hud-dead-countdown" data-testid="respawn-countdown">
            Hồi sinh tại {playerLifeState?.respawnZoneName ?? "Sanctuary Plaza"} sau{" "}
            <strong>{respawnCountdownSec.toFixed(1)}s</strong>
          </span>
          <div className="hud-dead-progress-track">
            <div
              className="hud-dead-progress-fill"
              style={{ width: `${Math.max(0, Math.min(100, (respawnCountdownSec / 5) * 100))}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Bottom-Center: Nearby NPC Interaction Prompt (Priority over Loot) */}
      {!activeDialogue && !inventoryPanelOpen && !equipmentPanelOpen && !questPanelOpen && !guildPanelOpen && nearbyNpc ? (
        <div
          className="hud-npc-prompt"
          data-testid="npc-interaction-prompt"
          style={{ borderColor: nearbyNpc.accentColor }}
        >
          <span
            className="hud-npc-prompt-icon"
            style={{ color: nearbyNpc.accentColor, borderColor: nearbyNpc.accentColor }}
            aria-hidden="true"
          >
            {nearbyNpc.icon}
          </span>
          <div className="hud-npc-prompt-info">
            <div className="hud-npc-prompt-title-row">
              <strong data-testid="npc-prompt-name">{nearbyNpc.name}</strong>
              <span className="hud-npc-prompt-role">{nearbyNpc.title}</span>
            </div>
            <div className="hud-npc-prompt-action" data-testid="npc-prompt-action">
              <span>{nearbyNpc.promptText}</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* Bottom-Center: Nearby Ground Loot Pickup Prompt */}
      {!activeDialogue &&
      !inventoryPanelOpen &&
      !equipmentPanelOpen &&
      !questPanelOpen &&
      !guildPanelOpen &&
      !nearbyNpc &&
      nearbyLoot ? (
        <div
          className="hud-npc-prompt hud-loot-prompt"
          data-testid="loot-interaction-prompt"
          style={{ borderColor: RARITY_COLORS[nearbyLoot.rarity] }}
        >
          <span
            className="hud-npc-prompt-icon"
            style={{
              color: RARITY_COLORS[nearbyLoot.rarity],
              borderColor: RARITY_COLORS[nearbyLoot.rarity],
            }}
            aria-hidden="true"
          >
            {nearbyLoot.icon}
          </span>
          <div className="hud-npc-prompt-info">
            <div className="hud-npc-prompt-title-row">
              <strong
                data-testid="loot-prompt-name"
                style={{ color: RARITY_COLORS[nearbyLoot.rarity] }}
              >
                {nearbyLoot.itemName}
                {nearbyLoot.quantity > 1 ? ` ×${nearbyLoot.quantity}` : ""}
              </strong>
              <span className="hud-npc-prompt-role">{nearbyLoot.distance.toFixed(1)}m</span>
            </div>
            <div className="hud-npc-prompt-action" data-testid="loot-prompt-action">
              <span>[E] Nhặt vật phẩm</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Inventory / Loot Toast when modal panels are closed */}
      {!activeDialogue &&
      !inventoryPanelOpen &&
      !equipmentPanelOpen &&
      !questPanelOpen &&
      !guildPanelOpen &&
      inventory.feedbackMessage ? (
        <div
          className={`hud-loot-toast ${
            inventory.feedbackIsError ? "skill-feedback-error" : "skill-feedback-ok"
          }`}
          data-testid="hud-inventory-toast"
          role="status"
        >
          {inventory.feedbackMessage}
        </div>
      ) : null}

      {/* Bottom-Center: Dungeon Exit Portal Prompt (inside Dungeon after Boss defeat) */}
      {!activeDialogue &&
      !inventoryPanelOpen &&
      !equipmentPanelOpen &&
      !questPanelOpen &&
      !guildPanelOpen &&
      !anyDungeonModalOpen &&
      !nearbyNpc &&
      !nearbyLoot &&
      dungeon.isInDungeon &&
      dungeon.nearExitPortal ? (
        <div className="hud-interaction-banner" data-testid="dungeon-exit-portal-prompt">
          <strong>Cổng Thoát Hầm Ngục — Aethelgard Ancient Ruins</strong>
          <span>Nhấn [E] để thoát khỏi Dungeon và trở về Aethelgard.</span>
        </div>
      ) : null}

      {/* Bottom-Center: Contextual Landmark / Dungeon Gate Interaction Prompt */}
      {!activeDialogue &&
      !inventoryPanelOpen &&
      !equipmentPanelOpen &&
      !questPanelOpen &&
      !guildPanelOpen &&
      !anyDungeonModalOpen &&
      !nearbyNpc &&
      !nearbyLoot &&
      !dungeon.isInDungeon &&
      telemetry.nearbyInteraction ? (
        <div className="hud-interaction-banner" data-testid="hud-interaction-prompt">
          <strong>{telemetry.nearbyInteraction.label}</strong>
          <span>{telemetry.nearbyInteraction.description}</span>
        </div>
      ) : null}

      {/* Top-Right: Live FPS, Animation State, Debug Toggle & Optional Internal MP Test */}
      <div className="hud-top-right">
        <div className="hud-toolbar">
          <span className="hud-pill hud-fps" data-testid="hud-fps">
            {telemetry.fps} FPS
          </span>
          <span
            className={`hud-pill hud-state hud-state-${telemetry.animationState.toLowerCase()}`}
            data-testid="hud-anim-state"
          >
            {telemetry.animationState}
          </span>
          <button
            type="button"
            className={`hud-btn ${guildPanelOpen ? "hud-btn-active" : ""}`}
            data-testid="toggle-guild-btn"
            onClick={toggleGuildPanel}
          >
            Guild [G]
          </button>
          <button
            type="button"
            className={`hud-btn ${questPanelOpen ? "hud-btn-active" : ""}`}
            data-testid="toggle-quest-btn"
            onClick={toggleQuestPanel}
          >
            Quest [J]
            <span className="hud-btn-count" data-testid="hud-quest-count">
              {quest.activeQuests.length + quest.completedQuests.length}
            </span>
          </button>
          <button
            type="button"
            className={`hud-btn ${equipmentPanelOpen ? "hud-btn-active" : ""}`}
            data-testid="toggle-equipment-btn"
            onClick={toggleEquipmentPanel}
          >
            Gear [V]
            <span className="hud-btn-count" data-testid="hud-gear-count">
              {equipment.equippedCount}/6
            </span>
          </button>
          <button
            type="button"
            className={`hud-btn ${inventoryPanelOpen ? "hud-btn-active" : ""}`}
            data-testid="toggle-inventory-btn"
            onClick={toggleInventoryPanel}
          >
            Bag [B]
            <span className="hud-btn-count" data-testid="hud-bag-count">
              {inventory.usedSlots}/{inventory.capacity}
            </span>
          </button>
          <button
            type="button"
            className={`hud-btn ${statusPanelOpen ? "hud-btn-active" : ""}`}
            data-testid="toggle-status-btn"
            onClick={toggleStatusPanel}
          >
            Status [C]
            {progression.attributePoints > 0 ? (
              <span className="hud-btn-badge" data-testid="hud-status-badge">
                +{progression.attributePoints}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className={`hud-btn ${debugEnabled ? "hud-btn-active" : ""}`}
            data-testid="toggle-debug-btn"
            onClick={toggleDebug}
          >
            Debug: {debugEnabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            className="hud-btn"
            data-testid="open-mp-test-btn"
            onClick={onOpenMultiplayerTest}
          >
            MP Test
          </button>
          {loadedCharacter ? (
            <button
              type="button"
              className="hud-btn"
              data-testid="hud-switch-char-btn"
              onClick={returnToCharacterSelect}
            >
              Đổi NV
            </button>
          ) : null}
          {authToken ? (
            <button
              type="button"
              className="hud-btn"
              data-testid="hud-logout-btn"
              onClick={() => {
                void playerApi.logout(authToken).catch(() => {});
                clearAuthSession();
              }}
            >
              Đăng xuất
            </button>
          ) : null}
        </div>

        {engineError ? (
          <div className="hud-error" role="alert">
            Engine Error: {engineError}
          </div>
        ) : null}

        {debugEnabled ? (
          <aside className="hud-debug" data-testid="debug-panel" aria-label="Debug Telemetry">
            <div className="debug-header">
              <span>World &amp; Character Telemetry</span>
              <span
                className={`debug-dot debug-dot-${engineStatus}`}
                data-testid="debug-engine-status"
              >
                {engineStatus.toUpperCase()}
              </span>
            </div>

            <div className="debug-grid">
              <span>Zone</span>
              <code data-testid="debug-zone">{telemetry.zone.id}</code>

              <span>Instance</span>
              <code data-testid="debug-instance">{networkStatus.instanceKey ?? "floor_01_shared"}</code>

              <span>Position</span>
              <code data-testid="debug-position">
                {telemetry.position.x.toFixed(2)}, {telemetry.position.y.toFixed(2)},{" "}
                {telemetry.position.z.toFixed(2)}
              </code>

              <span>Facing Yaw</span>
              <code data-testid="debug-yaw">{telemetry.rotationYDeg.toFixed(1)}°</code>

              <span>Speed (XZ)</span>
              <code data-testid="debug-speed">{telemetry.horizontalSpeed.toFixed(2)} m/s</code>

              <span>Velocity (Y)</span>
              <code data-testid="debug-vy">{telemetry.verticalVelocity.toFixed(2)} m/s</code>

              <span>Grounded</span>
              <code data-testid="debug-grounded">{telemetry.isGrounded ? "YES" : "NO"}</code>

              <span>Sprint</span>
              <code data-testid="debug-sprint">{telemetry.isRunning ? "RUN" : "WALK"}</code>

              <span>Animation</span>
              <code data-testid="debug-animation">{telemetry.animationState}</code>

              <span>Camera</span>
              <code data-testid="debug-camera">
                α:{telemetry.camera.alpha.toFixed(2)} β:{telemetry.camera.beta.toFixed(2)} r:
                {telemetry.camera.radius.toFixed(1)}
              </code>

              <span>Meshes / Col</span>
              <code data-testid="debug-meshes">
                {meshCount} / {colliderCount}
              </code>

              <span>Active NPCs</span>
              <code data-testid="debug-npcs">{npcCount}</code>

              <span>Enemies</span>
              <code data-testid="debug-enemies">{enemyCount}</code>

              <span>Player HP</span>
              <code data-testid="debug-player-hp">
                {combat.playerHealth.currentHp}/{combat.playerHealth.maxHp}
              </code>
            </div>

            {!dungeon.isInDungeon ? (
              <div className="debug-zones">
                <span className="debug-zones-label">Zone Spawn Points</span>
                <div className="debug-zone-buttons">
                  {ZONE_QUICK_SPAWNS.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      data-testid={`spawn-zone-${z.id}`}
                      className={`debug-zone-btn ${telemetry.zone.id === z.id ? "debug-zone-btn-active" : ""}`}
                      onClick={() => requestSpawnAtZone(z.id)}
                    >
                      {z.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <label className="debug-slider" htmlFor="mouse-sensitivity">
              <span>
                Mouse Sensitivity: <strong>{mouseSensitivity.toFixed(1)}x</strong>
              </span>
              <input
                id="mouse-sensitivity"
                data-testid="mouse-sensitivity-slider"
                type="range"
                min="0.4"
                max="2.5"
                step="0.1"
                value={mouseSensitivity}
                onChange={(event) => setMouseSensitivity(Number(event.target.value))}
              />
            </label>
          </aside>
        ) : null}
      </div>

      {/* Bottom-Right: Compact Combat Feedback Feed (hidden during NPC dialogue) */}
      {!activeDialogue && combat.recentEvents.length > 0 ? (
        <aside
          className="hud-combat-log"
          data-testid="combat-feedback-log"
          aria-label="Combat Feedback"
        >
          {combat.recentEvents.slice(0, 4).map((ev) => (
            <div key={ev.id} className={`combat-log-item combat-log-${ev.source}`}>
              {ev.text}
            </div>
          ))}
        </aside>
      ) : null}

      {/* Task 019-I: World Exploration Completion Pill */}
      {worldInteraction && worldInteraction.discovery.totalInteractables > 0 && !dungeon.isInDungeon ? (
        <div
          data-testid="world-exploration-badge"
          style={{
            position: "fixed",
            top: 64,
            right: 16,
            zIndex: 25,
            padding: "6px 12px",
            borderRadius: 10,
            background: "rgba(15, 23, 42, 0.82)",
            border: "1px solid rgba(56, 189, 248, 0.35)",
            color: "#e2e8f0",
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            gap: 8,
            pointerEvents: "none",
          }}
        >
          <span style={{ color: "#38bdf8", fontWeight: 700 }}>Khám phá Tầng 1</span>
          <span>
            {worldInteraction.discovery.discoveredCount}/{worldInteraction.discovery.totalInteractables} (
            {worldInteraction.discovery.completionPercent}%)
          </span>
        </div>
      ) : null}

      {/* Task 019-I: Nearby World Interactable Prompt */}
      {worldInteraction?.nearby &&
      !worldInteraction.gathering &&
      !worldInteraction.activeLore &&
      !nearbyNpc &&
      !nearbyLoot &&
      !activeDialogue ? (
        <div
          data-testid="world-interact-prompt"
          style={{
            position: "fixed",
            bottom: 148,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 35,
            padding: "10px 18px",
            borderRadius: 12,
            background: "rgba(12, 18, 34, 0.92)",
            border: `1px solid ${worldInteraction.nearby.canInteract ? "rgba(250, 204, 21, 0.72)" : "rgba(148, 163, 184, 0.45)"}`,
            color: "#f8fafc",
            textAlign: "center",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
            pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 700, color: "#fef08a" }}>
            {worldInteraction.nearby.name}
          </div>
          <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>
            {worldInteraction.nearby.subtitle}
          </div>
          <div style={{ fontSize: 12, fontWeight: 600, color: worldInteraction.nearby.canInteract ? "#4ade80" : "#cbd5e1" }}>
            {worldInteraction.nearby.promptText}
          </div>
        </div>
      ) : null}

      {/* Task 019-I: Gathering Progress Bar */}
      {worldInteraction?.gathering ? (
        <div
          data-testid="world-gather-bar"
          style={{
            position: "fixed",
            bottom: 156,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 40,
            width: 260,
            padding: "10px 14px",
            borderRadius: 12,
            background: "rgba(12, 18, 34, 0.94)",
            border: "1px solid rgba(56, 189, 248, 0.7)",
            color: "#f8fafc",
            pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            {worldInteraction.gathering.promptAction}: {worldInteraction.gathering.name}
          </div>
          <div style={{ height: 8, borderRadius: 6, background: "rgba(148, 163, 184, 0.25)", overflow: "hidden" }}>
            <div
              style={{
                width: `${Math.round(worldInteraction.gathering.progress * 100)}%`,
                height: "100%",
                background: "linear-gradient(90deg, #38bdf8, #4ade80)",
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Task 019-I: Reward / Discovery Toast */}
      {worldInteraction?.toast ? (
        <div
          data-testid="world-interact-toast"
          style={{
            position: "fixed",
            top: 112,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 45,
            padding: "10px 18px",
            borderRadius: 12,
            background: "rgba(15, 23, 42, 0.94)",
            border:
              worldInteraction.toast.tone === "warning"
                ? "1px solid rgba(251, 191, 36, 0.75)"
                : "1px solid rgba(74, 222, 128, 0.75)",
            color: "#f8fafc",
            textAlign: "center",
            boxShadow: "0 10px 28px rgba(0,0,0,0.5)",
            pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: worldInteraction.toast.tone === "warning" ? "#fde047" : "#86efac" }}>
            {worldInteraction.toast.title}
          </div>
          <div style={{ fontSize: 12, color: "#e2e8f0" }}>{worldInteraction.toast.detail}</div>
        </div>
      ) : null}

      {/* Task 019-I: Exploration Lore Modal */}
      {worldInteraction?.activeLore ? (
        <div
          data-testid="world-lore-modal"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 55,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(2, 6, 23, 0.62)",
            pointerEvents: "auto",
          }}
        >
          <div
            style={{
              maxWidth: 460,
              width: "90%",
              padding: "20px 24px",
              borderRadius: 16,
              background: "rgba(15, 23, 42, 0.97)",
              border: "1px solid rgba(56, 189, 248, 0.65)",
              color: "#f8fafc",
              boxShadow: "0 16px 48px rgba(0,0,0,0.65)",
            }}
          >
            <div style={{ fontSize: 11, color: "#38bdf8", textTransform: "uppercase", letterSpacing: 1 }}>
              {worldInteraction.activeLore.subtitle}
            </div>
            <h3 style={{ margin: "6px 0 10px", fontSize: 18, color: "#fef08a" }}>
              {worldInteraction.activeLore.title}
            </h3>
            <p style={{ margin: "0 0 14px", fontSize: 14, lineHeight: 1.6, color: "#cbd5e1" }}>
              {worldInteraction.activeLore.body}
            </p>
            <div style={{ fontSize: 12, color: "#86efac", marginBottom: 14 }}>
              +{worldInteraction.activeLore.expGained} EXP · +{worldInteraction.activeLore.goldGained} Gold
            </div>
            <button
              type="button"
              data-testid="world-lore-close"
              className="btn btn-primary"
              onClick={() => {
                (window as unknown as { __IRO_ENGINE__?: { closeWorldLoreModal?: () => void } }).__IRO_ENGINE__?.closeWorldLoreModal?.();
              }}
            >
              Đóng
            </button>
          </div>
        </div>
      ) : null}

      {/* Bottom-Center: 4-Slot Skill Hotbar & Active Buff / Feedback */}
      <SkillHotbar />

      {/* Bottom-Center: MMORPG NPC Dialogue Overlay */}
      <DialogueBox />

      {/* Bottom-Left: Private Party Chat Dock (visible only inside a Party) */}
      <PartyChatBox />

      {/* Bottom-Left: Collapsible Fantasy Keybind Guide with live input highlights */}
      {!activeDialogue ? (
        <footer
          className={`hud-controls ${controlsReminderCollapsed ? "hud-controls-collapsed" : ""}`}
          data-testid="hud-controls-reminder"
          aria-label="Controls Guide"
        >
          <button
            type="button"
            className="guided-mini-btn"
            data-testid="toggle-controls-reminder-btn"
            onClick={toggleControlsReminderCollapsed}
            title={controlsReminderCollapsed ? "Hiện bảng phím tắt" : "Thu gọn bảng phím tắt"}
          >
            {controlsReminderCollapsed ? "Phím tắt [+]" : "Phím [−]"}
          </button>
          {!controlsReminderCollapsed ? (
            <>
              <div className="control-group">
                <div className="keycap-cluster">
                  <kbd className={`keycap ${keys.forward ? "keycap-active" : ""}`}>W</kbd>
                  <kbd className={`keycap ${keys.left ? "keycap-active" : ""}`}>A</kbd>
                  <kbd className={`keycap ${keys.backward ? "keycap-active" : ""}`}>S</kbd>
                  <kbd className={`keycap ${keys.right ? "keycap-active" : ""}`}>D</kbd>
                </div>
                <span>Di chuyển</span>
              </div>
              <div className="control-group">
                <kbd className={`keycap keycap-wide ${keys.run ? "keycap-active" : ""}`}>Shift</kbd>
                <span>Chạy nhanh</span>
              </div>
              <div className="control-group">
                <kbd className={`keycap keycap-wide ${keys.jump ? "keycap-active" : ""}`}>Space</kbd>
                <span>Nhảy</span>
              </div>
              <div className="control-group">
                <kbd className={`keycap ${keys.interact ? "keycap-active" : ""}`}>E</kbd>
                <span>Tương tác</span>
              </div>
              <div className="control-group">
                <kbd
                  className={`keycap keycap-wide ${combat.attackCooldownRemaining > 0 ? "keycap-active" : ""}`}
                >
                  LMB / F
                </kbd>
                <span>Đánh</span>
              </div>
              <div className="control-group">
                <kbd className="keycap keycap-wide">1–4</kbd>
                <span>Kỹ năng</span>
              </div>
              <div className="control-group">
                <kbd className="keycap">C</kbd>
                <span>Chỉ số</span>
              </div>
              <div className="control-group">
                <kbd className="keycap">B</kbd>
                <span>Túi</span>
              </div>
              <div className="control-group">
                <kbd className="keycap">V</kbd>
                <span>Trang bị</span>
              </div>
              <div className="control-group">
                <kbd className="keycap">J</kbd>
                <span>Nhiệm vụ</span>
              </div>
              <div className="control-group">
                <kbd className="keycap">G</kbd>
                <span>Guild</span>
              </div>
              <div className="control-group">
                <kbd className="keycap keycap-wide">Mouse</kbd>
                <span>Camera</span>
              </div>
            </>
          ) : null}
        </footer>
      ) : null}
      <LabyrinthRaidPanel />
    </div>
  );
}
