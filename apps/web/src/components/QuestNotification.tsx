import { useGameStore } from "../stores/useGameStore";

/**
 * Non-blocking Anime Fantasy Quest Notification Banner (Accept / Progress / Complete / Claim / Error).
 */
export function QuestNotification() {
  const notification = useGameStore((state) => state.quest.notification);
  const modalOpen = useGameStore(
    (state) => state.questPanelOpen || state.inventoryPanelOpen || state.equipmentPanelOpen,
  );

  if (!notification) {
    return null;
  }

  return (
    <div
      key={notification.id}
      className={`quest-notif-banner quest-notif-${notification.kind.toLowerCase()} ${
        modalOpen ? "quest-notif-top-compact" : ""
      }`}
      data-testid="quest-notification"
      role="status"
    >
      <strong className="quest-notif-title">{notification.title}</strong>
      <span className="quest-notif-msg">{notification.message}</span>
    </div>
  );
}
