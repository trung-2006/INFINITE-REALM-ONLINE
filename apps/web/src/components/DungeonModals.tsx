import { AETHELGARD_DUNGEON_CONFIG } from "../game/dungeon/config/DungeonConfig";
import { RARITY_COLORS } from "../game/inventory/config/ItemConfig";
import type { ItemRarity } from "../game/inventory/types/Item.types";
import { useGameStore } from "../stores/useGameStore";

/**
 * 5. DungeonEntryPanel — Shown at Dungeon Gate when player presses [E]
 */
export function DungeonEntryPanel() {
  const dungeon = useGameStore((state) => state.dungeon);
  const progression = useGameStore((state) => state.progression);
  const requestDungeonCommand = useGameStore((state) => state.requestDungeonCommand);

  if (!dungeon.entryPanelOpen || dungeon.isInDungeon) {
    return null;
  }

  const def = AETHELGARD_DUNGEON_CONFIG;

  return (
    <div className="dungeon-modal-backdrop" data-testid="dungeon-entry-panel" role="dialog">
      <div className="dungeon-modal-card dungeon-modal-entry">
        <div className="dungeon-modal-header">
          <div>
            <span className="dungeon-modal-eyebrow">FLOOR {def.floorNumber} · DUNGEON GATE</span>
            <h2>{def.name}</h2>
          </div>
          <button
            type="button"
            className="status-close-btn"
            data-testid="dungeon-entry-close-btn"
            onClick={() => requestDungeonCommand("CLOSE_ENTRY")}
          >
            ✕
          </button>
        </div>

        <p className="dungeon-modal-desc">{def.description}</p>

        <div className="dungeon-meta-grid">
          <div className="dungeon-meta-pill">
            <span>Cấp đề xuất</span>
            <strong>
              Lv.{def.recommendedLevel}+ (Bạn: Lv.{progression.level})
            </strong>
          </div>
          <div className="dungeon-meta-pill">
            <span>Khu vực &amp; Boss</span>
            <strong>4 Khu · Ancient Ruin Guardian (Lv.5)</strong>
          </div>
          <div className="dungeon-meta-pill">
            <span>Giới hạn thời gian</span>
            <strong>{Math.round(def.timeLimitSeconds / 60)} phút</strong>
          </div>
          <div className="dungeon-meta-pill">
            <span>Phần thưởng hoàn thành</span>
            <strong>
              +{def.rewards.exp} EXP · +{def.rewards.gold} Gold · 3 Vật phẩm cổ
            </strong>
          </div>
        </div>

        <div className="dungeon-modal-actions">
          <button
            type="button"
            className="dungeon-btn-secondary"
            data-testid="dungeon-entry-cancel-btn"
            onClick={() => requestDungeonCommand("CLOSE_ENTRY")}
          >
            Hủy [ESC]
          </button>
          <button
            type="button"
            className="dungeon-btn-primary"
            data-testid="dungeon-enter-btn"
            onClick={() => requestDungeonCommand("ENTER", def.id)}
          >
            ⚔ Tiến vào Dungeon
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 6. DungeonRewardPanel — Detailed Reward List + Atomic Claim Action
 */
export function DungeonRewardPanel() {
  const dungeon = useGameStore((state) => state.dungeon);
  const requestDungeonCommand = useGameStore((state) => state.requestDungeonCommand);
  const rewards = dungeon.rewards;

  if (!rewards) {
    return null;
  }

  return (
    <div className="dungeon-reward-panel" data-testid="dungeon-reward-panel">
      <div className="dungeon-reward-summary">
        <div className="dungeon-reward-chip dungeon-reward-exp">+{rewards.exp} EXP</div>
        <div className="dungeon-reward-chip dungeon-reward-gold">+{rewards.gold} Gold</div>
      </div>

      <div className="dungeon-reward-items">
        {rewards.items.map((item) => {
          const color = RARITY_COLORS[item.rarity as ItemRarity] ?? "#cbd5e1";
          return (
            <div
              key={item.itemId}
              className="dungeon-reward-item"
              style={{ borderColor: color }}
              data-testid={`dungeon-reward-item-${item.itemId}`}
            >
              <span className="dungeon-reward-icon" aria-hidden="true">
                {item.icon}
              </span>
              <div className="dungeon-reward-info">
                <strong style={{ color }}>{item.name}</strong>
                <span>Số lượng: ×{item.quantity}</span>
              </div>
            </div>
          );
        })}
      </div>

      {rewards.claimError ? (
        <div className="dungeon-reward-error" data-testid="dungeon-reward-error" role="alert">
          {rewards.claimError}
        </div>
      ) : null}

      <button
        type="button"
        className={`dungeon-btn-gold ${rewards.claimed ? "dungeon-btn-claimed" : ""}`}
        data-testid="dungeon-claim-reward-btn"
        disabled={rewards.claimed}
        onClick={() => requestDungeonCommand("CLAIM_REWARD")}
      >
        {rewards.claimed ? "✓ Đã nhận phần thưởng Dungeon" : "🎁 Nhận toàn bộ phần thưởng"}
      </button>
    </div>
  );
}

/**
 * 7. DungeonCompletePanel — Shown upon defeating Ancient Ruin Guardian
 */
export function DungeonCompletePanel() {
  const dungeon = useGameStore((state) => state.dungeon);
  const requestDungeonCommand = useGameStore((state) => state.requestDungeonCommand);

  if (!dungeon.isInDungeon || dungeon.state !== "COMPLETED" || !dungeon.resultModalOpen) {
    return null;
  }

  return (
    <div className="dungeon-modal-backdrop" data-testid="dungeon-complete-panel" role="dialog">
      <div className="dungeon-modal-card dungeon-modal-complete">
        <div className="dungeon-modal-header">
          <div>
            <span className="dungeon-modal-eyebrow dungeon-eyebrow-gold">
              DUNGEON COMPLETED · FLOOR 1
            </span>
            <h2>CHINH PHỤC THÀNH CÔNG!</h2>
          </div>
          <button
            type="button"
            className="status-close-btn"
            data-testid="dungeon-complete-minimize-btn"
            onClick={() => requestDungeonCommand("CLOSE_RESULT_MODAL")}
          >
            ✕
          </button>
        </div>

        <p className="dungeon-modal-desc">
          Bạn đã đánh bại <strong>Ancient Ruin Guardian</strong> tại{" "}
          <strong>{dungeon.dungeonName}</strong> trong{" "}
          <code>{Math.round(dungeon.elapsedSeconds)}s</code>. Cổng thoát đã mở phía cuối đấu trường!
        </p>

        <DungeonRewardPanel />

        <div className="dungeon-modal-actions">
          <button
            type="button"
            className="dungeon-btn-secondary"
            data-testid="dungeon-explore-loot-btn"
            onClick={() => requestDungeonCommand("CLOSE_RESULT_MODAL")}
          >
            Nhặt vật phẩm / Khám phá
          </button>
          <button
            type="button"
            className="dungeon-btn-primary"
            data-testid="dungeon-complete-exit-btn"
            onClick={() => requestDungeonCommand("CONFIRM_EXIT")}
          >
            Thoát về Aethelgard
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 8. DungeonFailedPanel — Shown when player dies or timer expires inside Dungeon
 */
export function DungeonFailedPanel() {
  const dungeon = useGameStore((state) => state.dungeon);
  const requestDungeonCommand = useGameStore((state) => state.requestDungeonCommand);

  if (!dungeon.isInDungeon || dungeon.state !== "FAILED" || !dungeon.resultModalOpen) {
    return null;
  }

  return (
    <div className="dungeon-modal-backdrop" data-testid="dungeon-failed-panel" role="dialog">
      <div className="dungeon-modal-card dungeon-modal-failed">
        <div className="dungeon-modal-header">
          <div>
            <span className="dungeon-modal-eyebrow dungeon-eyebrow-danger">DUNGEON FAILED</span>
            <h2>CHINH PHỤC THẤT BẠI</h2>
          </div>
        </div>

        <p className="dungeon-modal-desc">
          {dungeon.failReason ?? "Bạn đã bị hạ gục trong Aethelgard Ancient Ruins."}
          <br />
          Khi trở về Cổng Hầm Ngục, HP nhân vật sẽ được hồi phục đầy đủ để thử sức lại.
        </p>

        <div className="dungeon-modal-actions">
          <button
            type="button"
            className="dungeon-btn-danger"
            data-testid="dungeon-failed-exit-btn"
            onClick={() => requestDungeonCommand("CONFIRM_EXIT")}
          >
            Trở về Cổng Hầm Ngục Aethelgard
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 9. ExitDungeonConfirmation — Confirm leaving active or completed Dungeon
 */
export function ExitDungeonConfirmation() {
  const dungeon = useGameStore((state) => state.dungeon);
  const requestDungeonCommand = useGameStore((state) => state.requestDungeonCommand);

  if (!dungeon.isInDungeon || !dungeon.exitConfirmOpen) {
    return null;
  }

  const unclaimedCompleted = dungeon.state === "COMPLETED" && !dungeon.rewards?.claimed;

  return (
    <div
      className="dungeon-modal-backdrop"
      data-testid="exit-dungeon-confirmation"
      role="dialog"
    >
      <div className="dungeon-modal-card dungeon-modal-exit">
        <div className="dungeon-modal-header">
          <div>
            <span className="dungeon-modal-eyebrow">EXIT INSTANCE</span>
            <h2>Thoát khỏi Dungeon?</h2>
          </div>
        </div>

        <p className="dungeon-modal-desc">
          {unclaimedCompleted
            ? "Bạn vẫn chưa nhận phần thưởng hoàn thành Dungeon! Bạn có muốn quay lại nhận thưởng hoặc thoát ngay?"
            : "Tiến độ hiện tại trong instance sẽ được dọn sạch và bạn sẽ quay lại trước Cổng Hầm Ngục Tầng 1."}
        </p>

        <div className="dungeon-modal-actions">
          <button
            type="button"
            className="dungeon-btn-secondary"
            data-testid="exit-dungeon-cancel-btn"
            onClick={() => requestDungeonCommand("CANCEL_EXIT_CONFIRM")}
          >
            Ở lại Dungeon
          </button>
          <button
            type="button"
            className="dungeon-btn-danger"
            data-testid="exit-dungeon-confirm-btn"
            onClick={() => requestDungeonCommand("CONFIRM_EXIT")}
          >
            Xác nhận Thoát
          </button>
        </div>
      </div>
    </div>
  );
}
