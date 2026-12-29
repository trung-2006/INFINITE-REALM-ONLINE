import { useGameStore } from "../stores/useGameStore";

/**
 * Anime Fantasy MMORPG 4-Slot Active Skill Hotbar.
 * Strictly reads snapshots from useGameStore and sends cast commands to GameEngine.
 */
export function SkillHotbar() {
  const skills = useGameStore((state) => state.skills);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const requestCastSkill = useGameStore((state) => state.requestCastSkill);

  // Hide cleanly while NPC dialogue occupies bottom-center
  if (activeDialogue) {
    return null;
  }

  return (
    <section className="skill-hotbar-wrap" aria-label="Skill Hotbar">
      {skills.activeBuff ? (
        <div className="skill-buff-pill" data-testid="active-buff-indicator" role="status">
          <span>⚔ {skills.activeBuff.name}</span>
          <strong>+{skills.activeBuff.damageBonusPercent}% DMG</strong>
          <code data-testid="active-buff-timer">
            {skills.activeBuff.remainingSeconds.toFixed(1)}s
          </code>
        </div>
      ) : null}

      {skills.feedbackMessage ? (
        <div
          className={`skill-feedback-toast ${
            skills.feedbackIsError ? "skill-feedback-error" : "skill-feedback-ok"
          }`}
          data-testid="skill-feedback-toast"
          role="status"
        >
          {skills.feedbackMessage}
        </div>
      ) : null}

      <div className="skill-hotbar" data-testid="skill-hotbar">
        {skills.slots.map((slot) => {
          const cdPct =
            slot.cooldownTotal > 0
              ? Math.max(0, Math.min(100, (slot.cooldownRemaining / slot.cooldownTotal) * 100))
              : 0;

          const stateClass = !slot.isUnlocked
            ? "skill-slot-locked"
            : slot.isBuffActive
              ? "skill-slot-buffed"
              : slot.isOnCooldown
                ? "skill-slot-cooldown"
                : !slot.hasEnoughMp
                  ? "skill-slot-nomp"
                  : "skill-slot-ready";

          return (
            <button
              key={slot.id}
              type="button"
              className={`skill-slot ${stateClass}`}
              data-testid={`skill-slot-${slot.slot}`}
              style={{ borderColor: slot.isBuffActive ? "#fde047" : undefined }}
              onClick={(event) => {
                event.currentTarget.blur();
                requestCastSkill(slot.slot);
              }}
              title={`${slot.name} (${slot.mpCost} MP · CD ${slot.cooldownTotal}s · Unlock Lv.${slot.unlockLevel})`}
            >
              <kbd className="skill-keycap">{slot.keyLabel}</kbd>
              <span
                className="skill-icon"
                style={{ color: slot.isUnlocked ? slot.accentColor : "#64748b" }}
                aria-hidden="true"
              >
                {slot.icon}
              </span>
              <span className="skill-name">{slot.shortName}</span>
              <span className="skill-mp-cost" data-testid={`skill-mp-${slot.slot}`}>
                {slot.mpCost} MP
              </span>

              {!slot.isUnlocked ? (
                <div className="skill-overlay skill-overlay-lock" data-testid={`skill-lock-${slot.slot}`}>
                  <span>Lv.{slot.unlockLevel}</span>
                </div>
              ) : slot.isOnCooldown ? (
                <div className="skill-overlay skill-overlay-cd" data-testid={`skill-cd-${slot.slot}`}>
                  <div className="skill-cd-curtain" style={{ height: `${cdPct}%` }} />
                  <span className="skill-cd-text">{slot.cooldownRemaining.toFixed(1)}s</span>
                </div>
              ) : null}

              {slot.isBuffActive ? (
                <span className="skill-buff-badge" data-testid="skill-slot-buff-timer">
                  {slot.buffRemaining.toFixed(1)}s
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
