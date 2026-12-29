import { useGameStore } from "../stores/useGameStore";

/**
 * MMORPG bottom-screen Dialogue UI panel.
 * Renders data-driven NPC dialogue nodes and interactive choices synced with the HUD theme.
 */
export function DialogueBox() {
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const requestSelectDialogueChoice = useGameStore((state) => state.requestSelectDialogueChoice);
  const requestCloseDialogue = useGameStore((state) => state.requestCloseDialogue);

  if (!activeDialogue) {
    return null;
  }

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
