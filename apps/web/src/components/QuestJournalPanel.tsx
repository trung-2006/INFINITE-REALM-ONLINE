import { DEFAULT_ITEM_DATABASE } from "../game/inventory/ItemDatabase";
import type { QuestRuntimeSnapshot, QuestStatus } from "../game/quest/types/Quest.types";
import { useGameStore } from "../stores/useGameStore";

const STATUS_LABELS: Readonly<Record<QuestStatus, string>> = {
  LOCKED: "Chưa mở khóa",
  AVAILABLE: "Có thể nhận",
  ACTIVE: "Đang thực hiện",
  COMPLETED: "Chờ nhận thưởng",
  CLAIMED: "Đã hoàn thành",
};

/**
 * Anime Fantasy MMORPG Quest Journal Panel (KeyJ).
 * Strictly reads Quest snapshots from useGameStore and dispatches Accept/Claim/Track commands.
 */
export function QuestJournalPanel() {
  const isOpen = useGameStore((state) => state.questPanelOpen);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const setQuestPanelOpen = useGameStore((state) => state.setQuestPanelOpen);
  const questState = useGameStore((state) => state.quest);
  const selectedQuestId = useGameStore((state) => state.selectedQuestId);
  const setSelectedQuestId = useGameStore((state) => state.setSelectedQuestId);
  const requestClaimQuestReward = useGameStore((state) => state.requestClaimQuestReward);
  const requestTrackQuest = useGameStore((state) => state.requestTrackQuest);
  const playerHealth = useGameStore((state) => state.combat.playerHealth);

  if (!isOpen || activeDialogue) {
    return null;
  }

  const allQuests = questState.quests;
  const fallbackSelected =
    questState.completedQuests[0] ??
    questState.activeQuests[0] ??
    questState.availableQuests[0] ??
    allQuests[0] ??
    null;

  const selectedQuest: QuestRuntimeSnapshot | null =
    (selectedQuestId ? allQuests.find((q) => q.id === selectedQuestId) : null) ?? fallbackSelected;

  return (
    <section
      className="quest-journal-panel"
      data-testid="quest-journal-panel"
      role="dialog"
      aria-label="Quest Journal"
    >
      <header className="inventory-header">
        <div className="inventory-title-group">
          <span className="status-eyebrow">ADVENTURER CHRONICLE</span>
          <h2 className="status-title">
            Nhật Ký Nhiệm Vụ ·{" "}
            <span data-testid="quest-summary-count">
              {questState.activeQuests.length + questState.completedQuests.length} Đang làm ·{" "}
              {questState.claimedQuests.length}/{allQuests.length} Xong
            </span>
          </h2>
        </div>

        <button
          type="button"
          className="dialogue-close-btn"
          data-testid="quest-close-btn"
          onClick={() => setQuestPanelOpen(false)}
          aria-label="Đóng nhật ký nhiệm vụ"
        >
          <span>Đóng</span>
          <kbd className="dialogue-esc-kbd">J</kbd>
        </button>
      </header>

      <div className="quest-journal-body">
        {/* Left: Quest List */}
        <div className="quest-list" data-testid="quest-journal-list">
          {allQuests.map((q) => {
            const isSelected = selectedQuest?.id === q.id;
            const isTracked = questState.trackedQuestId === q.id;
            return (
              <button
                key={q.id}
                type="button"
                className={`quest-list-item quest-status-${q.status.toLowerCase()} ${
                  isSelected ? "inventory-slot-selected" : ""
                }`}
                data-testid={`quest-item-${q.id}`}
                data-quest-status={q.status}
                onClick={() => setSelectedQuestId(q.id)}
              >
                <div className="quest-list-top">
                  <strong>{q.name}</strong>
                  {isTracked ? <span className="quest-track-pin">★</span> : null}
                </div>
                <div className="quest-list-meta">
                  <span className={`quest-status-pill quest-pill-${q.status.toLowerCase()}`}>
                    {STATUS_LABELS[q.status]}
                  </span>
                  <span className="quest-list-reward-hint">
                    +{q.rewards.exp} EXP · +{q.rewards.gold}G
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Selected Quest Details */}
        <aside className="quest-detail" data-testid="quest-detail">
          {selectedQuest ? (
            <>
              <div className="quest-detail-head">
                <h3 data-testid="quest-detail-title">{selectedQuest.name}</h3>
                <span
                  className={`quest-status-pill quest-pill-${selectedQuest.status.toLowerCase()}`}
                  data-testid="quest-detail-status"
                >
                  {STATUS_LABELS[selectedQuest.status]}
                </span>
              </div>

              <p className="quest-detail-desc">{selectedQuest.description}</p>

              <div className="quest-detail-section">
                <span className="equipment-section-title">Mục tiêu (Objectives)</span>
                <div className="quest-objectives-list">
                  {selectedQuest.objectives.map((obj) => (
                    <div
                      key={obj.id}
                      className={`quest-obj-row ${obj.isCompleted ? "quest-obj-done" : ""}`}
                      data-testid={`quest-obj-${obj.id}`}
                    >
                      <span>
                        {obj.isCompleted ? "✓" : "○"} {obj.description}
                      </span>
                      <code>
                        {obj.currentCount}/{obj.requiredCount}
                      </code>
                    </div>
                  ))}
                </div>
              </div>

              <div className="quest-detail-section">
                <span className="equipment-section-title">Phần thưởng (Rewards)</span>
                <div className="equip-bonus-pills">
                  {selectedQuest.rewards.exp > 0 ? (
                    <span className="equip-bonus-pill">+{selectedQuest.rewards.exp} EXP</span>
                  ) : null}
                  {selectedQuest.rewards.gold > 0 ? (
                    <span className="quest-gold-pill">🪙 +{selectedQuest.rewards.gold} Gold</span>
                  ) : null}
                  {selectedQuest.rewards.items.map((item) => {
                    const def = DEFAULT_ITEM_DATABASE.getItem(item.itemId);
                    return (
                      <span key={item.itemId} className="quest-item-reward-pill">
                        {def?.icon ?? "🎁"} {def?.name ?? item.itemId} ×{item.quantity}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="quest-detail-actions">
                {selectedQuest.status === "COMPLETED" ? (
                  <button
                    type="button"
                    className="inventory-action-btn inventory-btn-use"
                    data-testid={`quest-journal-claim-${selectedQuest.id}`}
                    disabled={playerHealth.isDead}
                    onClick={() => requestClaimQuestReward(selectedQuest.id)}
                  >
                    Nhận thưởng (Claim Reward)
                  </button>
                ) : null}

                {selectedQuest.status === "ACTIVE" || selectedQuest.status === "COMPLETED" ? (
                  <button
                    type="button"
                    className="inventory-action-btn inventory-btn-equip"
                    data-testid="quest-track-btn"
                    onClick={() => requestTrackQuest(selectedQuest.id)}
                  >
                    {questState.trackedQuestId === selectedQuest.id
                      ? "Đang theo dõi trên HUD ★"
                      : "Theo dõi trên HUD"}
                  </button>
                ) : null}

                {selectedQuest.status === "AVAILABLE" ? (
                  <p className="quest-hint-note">
                    Hãy gặp <strong>Aeliana</strong> tại Sanctuary Plaza và nhấn <kbd>E</kbd> để nhận
                    nhiệm vụ này.
                  </p>
                ) : null}

                {selectedQuest.status === "LOCKED" ? (
                  <p className="quest-hint-note">
                    Cần hoàn thành cả 3 nhiệm vụ: Welcome to Aethelgard, First Hunt và Wolf Hunter để
                    mở khóa.
                  </p>
                ) : null}
              </div>
            </>
          ) : (
            <p className="equipment-empty-note">Chưa có nhiệm vụ nào được chọn.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
