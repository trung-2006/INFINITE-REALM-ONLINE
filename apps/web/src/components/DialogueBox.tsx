import { useGameStore } from "../stores/useGameStore";

/**
 * MMORPG bottom-screen Dialogue UI panel.
 * Renders data-driven NPC dialogue nodes and interactive choices synced with the HUD theme.
 */
export function DialogueBox() {
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const questState = useGameStore((state) => state.quest);
  const requestSelectDialogueChoice = useGameStore((state) => state.requestSelectDialogueChoice);
  const requestCloseDialogue = useGameStore((state) => state.requestCloseDialogue);
  const requestAcceptQuest = useGameStore((state) => state.requestAcceptQuest);
  const requestClaimQuestReward = useGameStore((state) => state.requestClaimQuestReward);

  if (!activeDialogue) {
    return null;
  }

  const npcQuests = questState.quests.filter((q) => q.giverNpcId === activeDialogue.npcId);
  const claimableQuests = npcQuests.filter((q) => q.status === "COMPLETED");
  const availableQuests = npcQuests.filter((q) => q.status === "AVAILABLE");
  const activeQuests = npcQuests.filter((q) => q.status === "ACTIVE");
  const claimedQuests = npcQuests.filter((q) => q.status === "CLAIMED");
  const allClaimedForNpc = npcQuests.length > 0 && claimedQuests.length === npcQuests.length;

  return (
    <section
      className="dialogue-box"
      data-testid="npc-dialogue-box"
      role="dialog"
      aria-label={`Hội thoại với ${activeDialogue.speaker}`}
    >
      <div
        className="dialogue-top-accent"
        style={{
          background: `linear-gradient(90deg, ${activeDialogue.accentColor}, #ffd782, transparent)`,
        }}
        aria-hidden="true"
      />

      <header className="dialogue-header">
        <div className="dialogue-speaker">
          <span
            className="dialogue-icon"
            style={{
              borderColor: activeDialogue.accentColor,
              color: activeDialogue.accentColor,
            }}
            aria-hidden="true"
          >
            {activeDialogue.npcIcon}
          </span>
          <div className="dialogue-speaker-meta">
            <h2 className="dialogue-npc-name" data-testid="dialogue-npc-name">
              {activeDialogue.speaker}
            </h2>
            <span className="dialogue-npc-title" data-testid="dialogue-npc-title">
              {activeDialogue.npcTitle}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="dialogue-close-btn"
          data-testid="dialogue-close-btn"
          onClick={() => requestCloseDialogue()}
          aria-label="Đóng hội thoại"
        >
          <span>Đóng</span>
          <kbd className="dialogue-esc-kbd">Esc</kbd>
        </button>
      </header>

      <p key={activeDialogue.nodeId} className="dialogue-text" data-testid="dialogue-text">
        {activeDialogue.text}
      </p>

      {/* Extensible NPC Quest Integration Block (Aeliana & any future quest-giving NPC) */}
      {npcQuests.length > 0 && activeDialogue.isRootNode ? (
        <div className="dialogue-quests" data-testid="dialogue-quest-section">
          {claimableQuests.map((q) => (
            <div key={q.id} className="dialogue-quest-row dialogue-quest-claimable">
              <div className="dialogue-quest-info">
                <strong>★ {q.name} — Đã hoàn thành!</strong>
                <span>
                  Thưởng: +{q.rewards.exp} EXP · +{q.rewards.gold} Gold
                  {q.rewards.items.length > 0 ? " · +Trang bị" : ""}
                </span>
              </div>
              <button
                type="button"
                className="dialogue-quest-btn dialogue-quest-btn-claim"
                data-testid={`npc-quest-claim-${q.id}`}
                onClick={(event) => {
                  event.currentTarget.blur();
                  requestClaimQuestReward(q.id);
                }}
              >
                Nhận thưởng
              </button>
            </div>
          ))}

          {availableQuests.map((q) => (
            <div key={q.id} className="dialogue-quest-row dialogue-quest-available">
              <div className="dialogue-quest-info">
                <strong>! {q.name}</strong>
                <span>
                  {q.objectives[0]?.description} · +{q.rewards.exp} EXP · +{q.rewards.gold}G
                </span>
              </div>
              <button
                type="button"
                className="dialogue-quest-btn dialogue-quest-btn-accept"
                data-testid={`npc-quest-accept-${q.id}`}
                onClick={(event) => {
                  event.currentTarget.blur();
                  requestAcceptQuest(q.id);
                }}
              >
                Nhận nhiệm vụ
              </button>
            </div>
          ))}

          {activeQuests.map((q) => (
            <div key={q.id} className="dialogue-quest-row dialogue-quest-active">
              <div className="dialogue-quest-info">
                <strong>◆ {q.name} (Đang thực hiện)</strong>
                <span>
                  {q.objectives
                    .map((o) => `${o.description}: ${o.currentCount}/${o.requiredCount}`)
                    .join(" · ")}
                </span>
              </div>
              <span className="dialogue-quest-progress-tag">IN PROGRESS</span>
            </div>
          ))}

          {allClaimedForNpc ? (
            <div className="dialogue-quest-row dialogue-quest-claimed" data-testid="npc-all-quests-claimed">
              <div className="dialogue-quest-info">
                <strong>✓ Tất cả nhiệm vụ của {activeDialogue.speaker} đã hoàn thành!</strong>
                <span>Ngươi đã sẵn sàng chinh phục những thử thách lớn hơn tại Aethelgard.</span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="dialogue-choices" role="group" aria-label="Lựa chọn hội thoại">
        {activeDialogue.choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className={`dialogue-choice-btn ${
              choice.action === "END_DIALOGUE"
                ? "dialogue-choice-end"
                : choice.action === "RETURN_ROOT"
                  ? "dialogue-choice-back"
                  : ""
            }`}
            data-testid={`dialogue-choice-${choice.id}`}
            onClick={(event) => {
              event.currentTarget.blur();
              requestSelectDialogueChoice(choice.id);
            }}
          >
            <span className="dialogue-choice-bullet" aria-hidden="true">
              {choice.action === "END_DIALOGUE"
                ? "✕"
                : choice.action === "RETURN_ROOT"
                  ? "↩"
                  : "▸"}
            </span>
            <span className="dialogue-choice-label">{choice.label}</span>
            {activeDialogue.canContinueWithKey ? (
              <kbd className="dialogue-continue-kbd">E</kbd>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
}
