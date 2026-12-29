import { RARITY_COLORS, RARITY_LABELS } from "../game/inventory/config/ItemConfig";
import { useGameStore } from "../stores/useGameStore";

/**
 * Anime Fantasy MMORPG Inventory Panel (30 slots, Gold wallet, Rarity coloring,
 * Item Detail Inspector, Use Consumable & Drop actions).
 * Strictly reads snapshots from useGameStore and dispatches commands to GameEngine.
 */
export function InventoryPanel() {
  const isOpen = useGameStore((state) => state.inventoryPanelOpen);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const setInventoryPanelOpen = useGameStore((state) => state.setInventoryPanelOpen);
  const inventory = useGameStore((state) => state.inventory);
  const selectedSlotIndex = useGameStore((state) => state.selectedInventorySlot);
  const setSelectedSlot = useGameStore((state) => state.setSelectedInventorySlot);
  const requestUseSlot = useGameStore((state) => state.requestUseInventorySlot);
  const requestDropSlot = useGameStore((state) => state.requestDropInventorySlot);
  const playerHealth = useGameStore((state) => state.combat.playerHealth);

  if (!isOpen || activeDialogue) {
    return null;
  }

  const selectedSlot =
    selectedSlotIndex !== null ? (inventory.slots[selectedSlotIndex] ?? null) : null;
  const selectedItem = selectedSlot?.item ?? null;
  const rarityColor = selectedItem ? RARITY_COLORS[selectedItem.rarity] : "#cbd5e1";

  return (
    <section
      className="inventory-panel"
      data-testid="inventory-panel"
      role="dialog"
      aria-label="Inventory"
    >
      <header className="inventory-header">
        <div className="inventory-title-group">
          <span className="status-eyebrow">ADVENTURER SATCHEL</span>
          <h2 className="status-title">
            Túi Đồ ·{" "}
            <span data-testid="inventory-slot-usage">
              {inventory.usedSlots} / {inventory.capacity}
            </span>
          </h2>
        </div>

        <div className="inventory-header-right">
          <div className="inventory-gold-pill" data-testid="inventory-gold">
            <span aria-hidden="true">🪙</span>
            <strong>{inventory.gold}</strong>
            <span>Gold</span>
          </div>
          <button
            type="button"
            className="dialogue-close-btn"
            data-testid="inventory-close-btn"
            onClick={() => setInventoryPanelOpen(false)}
            aria-label="Đóng túi đồ"
          >
            <span>Đóng</span>
            <kbd className="dialogue-esc-kbd">B</kbd>
          </button>
        </div>
      </header>

      {/* Bag Full Warning or Action Feedback Banner */}
      {inventory.isFull ? (
        <div className="inventory-banner inventory-banner-error" data-testid="inventory-full-banner">
          Túi đồ đã đầy ({inventory.usedSlots}/{inventory.capacity}) — hãy dùng hoặc bỏ vật phẩm trước khi nhặt thêm.
        </div>
      ) : null}

      {inventory.feedbackMessage ? (
        <div
          className={`inventory-banner ${
            inventory.feedbackIsError ? "inventory-banner-error" : "inventory-banner-ok"
          }`}
          data-testid="inventory-feedback"
          role="status"
        >
          {inventory.feedbackMessage}
        </div>
      ) : null}

      <div className="inventory-body">
        {/* 30-Slot Grid (6 × 5) */}
        <div className="inventory-grid" data-testid="inventory-grid">
          {inventory.slots.map((slot) => {
            const item = slot.item;
            const isSelected = selectedSlotIndex === slot.slotIndex;
            const borderColor = item ? RARITY_COLORS[item.rarity] : undefined;

            return (
              <button
                key={slot.slotIndex}
                type="button"
                className={`inventory-slot ${item ? "inventory-slot-filled" : "inventory-slot-empty"} ${
                  isSelected ? "inventory-slot-selected" : ""
                } ${item ? `rarity-${item.rarity.toLowerCase()}` : ""}`}
                data-testid={`inventory-slot-${slot.slotIndex}`}
                data-item-id={slot.itemId ?? ""}
                style={borderColor ? { borderColor } : undefined}
                onClick={() => setSelectedSlot(slot.slotIndex)}
                title={item ? `${item.name} ×${slot.quantity}` : `Ô trống #${slot.slotIndex + 1}`}
              >
                {item ? (
                  <>
                    <span className="inventory-slot-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="inventory-slot-name">{item.name}</span>
                    <span
                      className="inventory-slot-qty"
                      data-testid={`inventory-slot-qty-${slot.slotIndex}`}
                    >
                      ×{slot.quantity}
                    </span>
                  </>
                ) : (
                  <span className="inventory-slot-index">{slot.slotIndex + 1}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Item Detail Inspector */}
        <aside className="inventory-detail" data-testid="inventory-detail">
          {selectedSlot && selectedItem ? (
            <>
              <div className="inventory-detail-head">
                <span
                  className="inventory-detail-icon"
                  style={{ borderColor: rarityColor }}
                  aria-hidden="true"
                >
                  {selectedItem.icon}
                </span>
                <div>
                  <h3
                    className="inventory-detail-name"
                    data-testid="inventory-detail-name"
                    style={{ color: rarityColor }}
                  >
                    {selectedItem.name}
                  </h3>
                  <div className="inventory-detail-tags">
                    <span
                      className="inventory-rarity-tag"
                      style={{ color: rarityColor, borderColor: rarityColor }}
                    >
                      {RARITY_LABELS[selectedItem.rarity]}
                    </span>
                    <span className="inventory-type-tag">{selectedItem.type}</span>
                  </div>
                </div>
              </div>

              <p className="inventory-detail-desc" data-testid="inventory-detail-desc">
                {selectedItem.description}
              </p>

              <div className="inventory-detail-meta">
                <span>Số lượng</span>
                <code data-testid="inventory-detail-qty">
                  {selectedSlot.quantity} / {selectedItem.maxStack}
                </code>
                <span>Giá bán dự kiến</span>
                <code data-testid="inventory-detail-sell">{selectedItem.sellValue} Gold</code>
                {selectedItem.useEffect ? (
                  <>
                    <span>Hiệu ứng</span>
                    <code className="inventory-effect-code">
                      {selectedItem.useEffect.kind === "HEAL_HP"
                        ? `+${selectedItem.useEffect.amount} HP`
                        : `+${selectedItem.useEffect.amount} MP`}
                    </code>
                  </>
                ) : null}
              </div>

              <div className="inventory-detail-actions">
                {selectedItem.type === "CONSUMABLE" ? (
                  <button
                    type="button"
                    className="inventory-action-btn inventory-btn-use"
                    data-testid="inventory-use-btn"
                    onClick={() => requestUseSlot(selectedSlot.slotIndex)}
                    disabled={playerHealth.isDead}
                  >
                    Sử dụng (Use)
                  </button>
                ) : null}
                <button
                  type="button"
                  className="inventory-action-btn inventory-btn-drop"
                  data-testid="inventory-drop-btn"
                  onClick={() => requestDropSlot(selectedSlot.slotIndex, 1)}
                >
                  Bỏ vật phẩm (Drop 1)
                </button>
              </div>
            </>
          ) : (
            <div className="inventory-detail-empty">
              <span aria-hidden="true">🎒</span>
              <strong>Chọn một vật phẩm</strong>
              <p>
                Nhấn vào bất kỳ ô nào bên trái để xem mô tả, độ hiếm, giá trị bán hoặc sử dụng / bỏ
                vật phẩm.
              </p>
              <span className="inventory-lock-hint">
                Di chuyển &amp; chiến đấu tạm khóa khi mở Túi Đồ. Nhấn <kbd>B</kbd> để đóng.
              </span>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
