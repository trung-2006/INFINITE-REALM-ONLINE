import { useGameStore } from "../stores/useGameStore";

/**
 * Compact on-screen Quest Tracker HUD positioned cleanly below the top-left HP/MP/EXP bar.
 * Automatically hides when CharacterStatusPanel or NPC Dialogue is open to prevent overlap.
 */
export function QuestTrackerHUD() {
  const statusPanelOpen = useGameStore((state) => state.statusPanelOpen);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const questState = useGameStore((state) => state.quest);
  const setQuestPanelOpen = useGameStore((state) => state.setQuestPanelOpen);

  if (statusPanelOpen || activeDialogue) {
    return null;
  }

  const tracked =
    (questState.trackedQuestId
      ? questState.quests.find(
          (q) =>
            q.id === questState.trackedQuestId &&
            (q.status === "ACTIVE" || q.status === "COMPLETED"),
        )
      : null) ??
    questState.completedQuests[0] ??
    questState.activeQuests[0] ??
    null;

  if (!tracked) {
    return null;
  }

  return (
    <aside
      className={`quest-tracker-hud ${tracked.status === "COMPLETED" ? "quest-tracker-ready" : ""}`}
      data-testid="quest-tracker-hud"
      aria-label="Active Quest Tracker"
    >
      <div className="quest-tracker-head">
        <span className="quest-tracker-eyebrow">
          {tracked.status === "COMPLETED" ? "★ HOÀN THÀNH NHIỆM VỤ" : "◆ ĐANG THEO DÕI"}
        </span>
        <button
          type="button"
          className="quest-tracker-open"
          onClick={() => setQuestPanelOpen(true)}
          title="Mở Nhật Ký Nhiệm Vụ [J]"
        >
          [J]
        </button>
      </div>

      <strong className="quest-tracker-title" data-testid="quest-tracker-title">
        {tracked.name}
      </strong>

      <div className="quest-tracker-objectives">
        {tracked.objectives.map((obj) => (
          <div
            key={obj.id}
            className={`quest-tracker-row ${obj.isCompleted ? "quest-obj-done" : ""}`}
          >
            <span>
              {obj.isCompleted ? "✓" : "•"} {obj.description}
            </span>
            <code data-testid={`tracker-obj-${obj.id}`}>
              {obj.currentCount}/{obj.requiredCount}
            </code>
          </div>
        ))}
      </div>

      {tracked.status === "COMPLETED" ? (
        <div className="quest-tracker-claim-hint">
          Gặp Aeliana hoặc mở [J] để nhận thưởng!
        </div>
      ) : null}
    </aside>
  );
}
