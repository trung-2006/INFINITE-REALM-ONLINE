import type { AttributeKey } from "../game/progression/types/Progression.types";
import { useGameStore } from "../stores/useGameStore";

const ATTRIBUTE_ROWS: readonly {
  readonly key: AttributeKey;
  readonly label: string;
  readonly hint: string;
}[] = [
  { key: "str", label: "STR", hint: "+1 Sát thương / điểm" },
  { key: "vit", label: "VIT", hint: "+10 HP tối đa / điểm" },
  { key: "agi", label: "AGI", hint: "-0.005s hồi chiêu (min 0.25s)" },
  { key: "dex", label: "DEX", hint: "+0.5% chí mạng (max 50%)" },
];

/**
 * Anime Fantasy MMORPG Character Status Panel.
 * Strictly reads snapshots from useGameStore and dispatches allocate commands to GameEngine.
 */
export function CharacterStatusPanel() {
  const isOpen = useGameStore((state) => state.statusPanelOpen);
  const setStatusPanelOpen = useGameStore((state) => state.setStatusPanelOpen);
  const progression = useGameStore((state) => state.progression);
  const equipment = useGameStore((state) => state.equipment);
  const playerHealth = useGameStore((state) => state.combat.playerHealth);
  const attributeAllocating = useGameStore((state) => state.attributeAllocating);
  const attributeError = useGameStore((state) => state.attributeError);
  const requestAllocateAttribute = useGameStore((state) => state.requestAllocateAttribute);

  if (!isOpen) {
    return null;
  }

  const expPct = Math.max(0, Math.min(100, progression.expProgressRatio * 100));
  const finalStats = equipment.finalStats;
  const critPct = (finalStats.critChance * 100).toFixed(1);

  return (
    <aside
      className="status-panel"
      data-testid="character-status-panel"
      role="dialog"
      aria-label="Character Status"
    >
      <header className="status-header">
        <div>
          <span className="status-eyebrow">ADVENTURER PROFILE</span>
          <h2 className="status-title">
            Character Status ·{" "}
            <span data-testid="status-level">Lv.{progression.level}</span>
          </h2>
        </div>
        <button
          type="button"
          className="dialogue-close-btn"
          data-testid="status-close-btn"
          onClick={() => setStatusPanelOpen(false)}
          aria-label="Đóng bảng thuộc tính"
        >
          <span>Đóng</span>
          <kbd className="dialogue-esc-kbd">C</kbd>
        </button>
      </header>

      {/* EXP Progress Section */}
      <div className="status-exp-box">
        <div className="status-row-between">
          <span>Kinh nghiệm (EXP)</span>
          <code data-testid="status-exp-text">
            {progression.exp} / {progression.expRequired}
          </code>
        </div>
        <div className="hud-hp-track status-exp-track">
          <div className="hud-hp-fill status-exp-fill" style={{ width: `${expPct}%` }} />
        </div>
      </div>

      {/* Unspent Attribute Points */}
      <div className="status-points-banner">
        <span>Điểm thuộc tính khả dụng</span>
        <strong
          className={progression.attributePoints > 0 ? "status-points-ready" : ""}
          data-testid="status-attr-points"
        >
          {progression.attributePoints}
        </strong>
      </div>

      {/* Base Attributes (STR / VIT / AGI / DEX) */}
      <div className="status-attr-list">
        {ATTRIBUTE_ROWS.map((row) => {
          const val = progression.attributes[row.key];
          const isMaxed = val >= progression.maxAttributeValue;
          const canAdd =
            progression.attributePoints > 0 &&
            !isMaxed &&
            !playerHealth.isDead &&
            !attributeAllocating;
          return (
            <div key={row.key} className="status-attr-row">
              <div className="status-attr-meta">
                <strong>{row.label}</strong>
                <span>{row.hint}</span>
              </div>
              <div className="status-attr-control">
                <code data-testid={`status-attr-${row.key}`}>
                  {val}
                  {equipment.bonus[row.key] > 0 ? (
                    <span className="equip-stat-plus"> (+{equipment.bonus[row.key]})</span>
                  ) : null}
                </code>
                <button
                  type="button"
                  className="status-plus-btn"
                  data-testid={`status-add-${row.key}`}
                  disabled={!canAdd}
                  onClick={() => requestAllocateAttribute(row.key)}
                  aria-label={`Tăng ${row.label}`}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Derived Combat & Survival Stats (Base + Equipment Bonus) */}
      <div className="status-derived-box">
        <span className="status-derived-heading">Chỉ số tổng hợp (Final Stats)</span>
        <div className="status-derived-grid">
          <span>HP hiện tại / tối đa</span>
          <code data-testid="status-derived-hp">
            {playerHealth.currentHp} / {finalStats.maxHp}
          </code>

          <span>Sát thương đánh thường</span>
          <code data-testid="status-derived-damage">{finalStats.attackDamage}</code>

          <span>Phòng thủ (Defense)</span>
          <code data-testid="status-derived-defense">{finalStats.defense}</code>

          <span>Thời gian hồi đòn (Cooldown)</span>
          <code data-testid="status-derived-cooldown">
            {finalStats.attackCooldown.toFixed(3)}s
          </code>

          <span>Tỷ lệ chí mạng (x{finalStats.critMultiplier})</span>
          <code data-testid="status-derived-crit">{critPct}%</code>
        </div>
      </div>

      {attributeError ? (
        <p className="status-dead-note" data-testid="status-attr-error" role="alert">
          {attributeError}
        </p>
      ) : null}

      {playerHealth.isDead ? (
        <p className="status-dead-note">Không thể cộng điểm thuộc tính khi nhân vật đang DEAD.</p>
      ) : null}
    </aside>
  );
}
