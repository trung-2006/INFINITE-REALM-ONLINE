import { EQUIPMENT_SLOT_LABELS } from "../game/equipment/config/EquipmentConfig";
import { DEFAULT_EQUIPMENT_DATABASE } from "../game/equipment/EquipmentDatabase";
import { compareEquipStats } from "../game/equipment/EquipmentStatsCalculator";
import { EQUIPMENT_SLOT_ORDER } from "../game/equipment/types/Equipment.types";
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
  const setEquipmentPanelOpen = useGameStore((state) => state.setEquipmentPanelOpen);
  const inventory = useGameStore((state) => state.inventory);
  const equipment = useGameStore((state) => state.equipment);
  const progression = useGameStore((state) => state.progression);
  const selectedSlotIndex = useGameStore((state) => state.selectedInventorySlot);
  const setSelectedSlot = useGameStore((state) => state.setSelectedInventorySlot);
  const requestUseSlot = useGameStore((state) => state.requestUseInventorySlot);
  const requestDropSlot = useGameStore((state) => state.requestDropInventorySlot);
  const requestEquipFromInventorySlot = useGameStore(
    (state) => state.requestEquipFromInventorySlot,
  );
  const requestUnequipSlot = useGameStore((state) => state.requestUnequipSlot);
  const playerHealth = useGameStore((state) => state.combat.playerHealth);

  if (!isOpen || activeDialogue) {
    return null;
  }

  const selectedSlot =
    selectedSlotIndex !== null ? (inventory.slots[selectedSlotIndex] ?? null) : null;
  const selectedItem = selectedSlot?.item ?? null;
  const selectedEquipDef = selectedItem
    ? DEFAULT_EQUIPMENT_DATABASE.getEquipment(selectedItem.id)
    : null;
  const equipComparison = selectedEquipDef
    ? compareEquipStats(progression.attributes, equipment.equipped, selectedEquipDef)
    : null;
  const levelRequirementMet = selectedEquipDef
    ? progression.level >= selectedEquipDef.requiredLevel
    : true;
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
            data-testid="inventory-open-gear-btn"
            onClick={() => setEquipmentPanelOpen(true)}
          >
            <span>Trang Bị</span>
            <kbd className="dialogue-esc-kbd">V</kbd>
          </button>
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
                {selectedEquipDef ? (
                  <>
                    <span>Vị trí</span>
                    <code>{EQUIPMENT_SLOT_LABELS[selectedEquipDef.slot]}</code>
                    <span>Yêu cầu Level</span>
                    <code className={levelRequirementMet ? "equip-req-ok" : "equip-req-fail"}>
                      Lv.{selectedEquipDef.requiredLevel}
                      {!levelRequirementMet ? " (Chưa đủ)" : ""}
                    </code>
                  </>
                ) : null}
              </div>

              {selectedEquipDef && equipComparison ? (
                <div className="inventory-compare-box" data-testid="inventory-equip-compare">
                  <span className="inventory-compare-title">So sánh khi trang bị:</span>
                  {equipComparison.delta.attackDamage !== 0 ? (
                    <span className={equipComparison.delta.attackDamage > 0 ? "cmp-pos" : "cmp-neg"}>
                      ATK: {equipComparison.before.attackDamage} → {equipComparison.after.attackDamage}{" "}
                      ({equipComparison.delta.attackDamage > 0 ? "+" : ""}
                      {equipComparison.delta.attackDamage})
                    </span>
                  ) : null}
                  {equipComparison.delta.maxHp !== 0 ? (
                    <span className={equipComparison.delta.maxHp > 0 ? "cmp-pos" : "cmp-neg"}>
                      Max HP: {equipComparison.before.maxHp} → {equipComparison.after.maxHp} (
                      {equipComparison.delta.maxHp > 0 ? "+" : ""}
                      {equipComparison.delta.maxHp})
                    </span>
                  ) : null}
                  {equipComparison.delta.defense !== 0 ? (
                    <span className={equipComparison.delta.defense > 0 ? "cmp-pos" : "cmp-neg"}>
                      DEF: {equipComparison.before.defense} → {equipComparison.after.defense} (
                      {equipComparison.delta.defense > 0 ? "+" : ""}
                      {equipComparison.delta.defense})
                    </span>
                  ) : null}
                  {equipComparison.delta.attackCooldown !== 0 ? (
                    <span className={equipComparison.delta.attackCooldown < 0 ? "cmp-pos" : "cmp-neg"}>
                      CD: {equipComparison.before.attackCooldown.toFixed(3)}s →{" "}
                      {equipComparison.after.attackCooldown.toFixed(3)}s
                    </span>
                  ) : null}
                  {equipComparison.delta.critChance !== 0 ? (
                    <span className={equipComparison.delta.critChance > 0 ? "cmp-pos" : "cmp-neg"}>
                      Crit: {(equipComparison.before.critChance * 100).toFixed(1)}% →{" "}
                      {(equipComparison.after.critChance * 100).toFixed(1)}%
                    </span>
                  ) : null}
                </div>
              ) : null}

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
                {selectedItem.type === "EQUIPMENT" && selectedEquipDef ? (
                  <button
                    type="button"
                    className="inventory-action-btn inventory-btn-equip"
                    data-testid="inventory-equip-btn"
                    onClick={() => requestEquipFromInventorySlot(selectedSlot.slotIndex)}
                    disabled={playerHealth.isDead}
                  >
                    Trang bị (Equip)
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

      {/* Currently Equipped Strip with Quick Unequip */}
      {equipment.equippedCount > 0 ? (
        <div className="inventory-equipped-strip" data-testid="inventory-equipped-strip">
          <span className="inventory-equipped-strip-label">Đang trang bị ({equipment.equippedCount}/6):</span>
          <div className="inventory-equipped-pills">
            {EQUIPMENT_SLOT_ORDER.map((slot) => {
              const eq = equipment.equipped[slot];
              if (!eq) return null;
              return (
                <div key={slot} className="inventory-equipped-pill">
                  <span style={{ color: RARITY_COLORS[eq.rarity] }}>
                    {eq.icon} {eq.name}
                  </span>
                  <button
                    type="button"
                    className="inventory-mini-unequip"
                    data-testid={`inventory-unequip-${slot}`}
                    disabled={playerHealth.isDead}
                    onClick={() => requestUnequipSlot(slot)}
                  >
                    Unequip
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
