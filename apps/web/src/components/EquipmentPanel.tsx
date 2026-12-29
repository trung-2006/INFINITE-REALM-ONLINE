import {
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_SLOT_PLACEHOLDER_ICONS,
} from "../game/equipment/config/EquipmentConfig";
import { DEFAULT_EQUIPMENT_DATABASE } from "../game/equipment/EquipmentDatabase";
import { compareEquipStats } from "../game/equipment/EquipmentStatsCalculator";
import { EQUIPMENT_SLOT_ORDER, type EquipmentDefinition } from "../game/equipment/types/Equipment.types";
import { RARITY_COLORS, RARITY_LABELS } from "../game/inventory/config/ItemConfig";
import { useGameStore } from "../stores/useGameStore";

function formatEquipmentBonusList(eq: EquipmentDefinition): string[] {
  const lines: string[] = [];
  if (eq.stats.str > 0) lines.push(`STR +${eq.stats.str}`);
  if (eq.stats.vit > 0) lines.push(`VIT +${eq.stats.vit}`);
  if (eq.stats.agi > 0) lines.push(`AGI +${eq.stats.agi}`);
  if (eq.stats.dex > 0) lines.push(`DEX +${eq.stats.dex}`);
  if (eq.stats.attackBonus > 0) lines.push(`ATK +${eq.stats.attackBonus}`);
  if (eq.stats.defenseBonus > 0) lines.push(`DEF +${eq.stats.defenseBonus}`);
  if (eq.stats.hpBonus > 0) lines.push(`HP +${eq.stats.hpBonus}`);
  if (eq.stats.critBonus > 0) lines.push(`CRIT +${(eq.stats.critBonus * 100).toFixed(1)}%`);
  return lines;
}

/**
 * Anime Fantasy MMORPG Equipment Panel (6 Gear Slots, Character Preview,
 * Base + Bonus = Final Stats, Equip/Unequip actions).
 * Strictly reads snapshots from useGameStore and dispatches commands to GameEngine.
 */
export function EquipmentPanel() {
  const isOpen = useGameStore((state) => state.equipmentPanelOpen);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const setEquipmentPanelOpen = useGameStore((state) => state.setEquipmentPanelOpen);
  const setInventoryPanelOpen = useGameStore((state) => state.setInventoryPanelOpen);
  const equipment = useGameStore((state) => state.equipment);
  const inventory = useGameStore((state) => state.inventory);
  const progression = useGameStore((state) => state.progression);
  const playerHealth = useGameStore((state) => state.combat.playerHealth);
  const selectedSlot = useGameStore((state) => state.selectedEquipmentSlot) ?? "WEAPON";
  const setSelectedSlot = useGameStore((state) => state.setSelectedEquipmentSlot);
  const requestEquipFromInventorySlot = useGameStore(
    (state) => state.requestEquipFromInventorySlot,
  );
  const requestUnequipSlot = useGameStore((state) => state.requestUnequipSlot);

  if (!isOpen || activeDialogue) {
    return null;
  }

  const equippedInSelected = equipment.equipped[selectedSlot];
  const { bonus, finalStats } = equipment;

  // Find inventory items matching the currently selected equipment slot for quick equip
  const matchingInventoryGear = inventory.slots
    .map((slot) => {
      if (!slot.itemId) return null;
      const def = DEFAULT_EQUIPMENT_DATABASE.getEquipment(slot.itemId);
      if (!def || def.slot !== selectedSlot) return null;
      return { invSlotIndex: slot.slotIndex, def };
    })
    .filter((entry): entry is { invSlotIndex: number; def: EquipmentDefinition } => entry !== null);

  return (
    <section
      className="equipment-panel"
      data-testid="equipment-panel"
      role="dialog"
      aria-label="Character Equipment"
    >
      <header className="inventory-header">
        <div className="inventory-title-group">
          <span className="status-eyebrow">CHARACTER GEAR</span>
          <h2 className="status-title">
            Trang Bị ·{" "}
            <span data-testid="equipment-count">{equipment.equippedCount} / 6</span>
          </h2>
        </div>

        <div className="inventory-header-right">
          <button
            type="button"
            className="dialogue-close-btn"
            data-testid="equipment-open-bag-btn"
            onClick={() => setInventoryPanelOpen(true)}
          >
            <span>Túi Đồ</span>
            <kbd className="dialogue-esc-kbd">B</kbd>
          </button>
          <button
            type="button"
            className="dialogue-close-btn"
            data-testid="equipment-close-btn"
            onClick={() => setEquipmentPanelOpen(false)}
            aria-label="Đóng bảng trang bị"
          >
            <span>Đóng</span>
            <kbd className="dialogue-esc-kbd">V</kbd>
          </button>
        </div>
      </header>

      {equipment.feedbackMessage ? (
        <div
          className={`inventory-banner ${
            equipment.feedbackIsError ? "inventory-banner-error" : "inventory-banner-ok"
          }`}
          data-testid="equipment-feedback"
          role="status"
        >
          {equipment.feedbackMessage}
        </div>
      ) : null}

      <div className="equipment-layout">
        {/* Left: Character Preview Card + 6 Gear Slots */}
        <div className="equipment-left-col">
          <div className="equipment-preview-card" data-testid="equipment-char-preview">
            <div className="equipment-preview-avatar" aria-hidden="true">
              <span className="preview-helm">{equipment.equipped.HELMET?.icon ?? "·"}</span>
              <div className="preview-mid-row">
                <span className="preview-hand">{equipment.equipped.GLOVES?.icon ?? "·"}</span>
                <span className="preview-body">{equipment.equipped.CHEST?.icon ?? "🧍"}</span>
                <span className="preview-weapon">{equipment.equipped.WEAPON?.icon ?? "·"}</span>
              </div>
              <div className="preview-bot-row">
                <span className="preview-acc">{equipment.equipped.ACCESSORY?.icon ?? "·"}</span>
                <span className="preview-boots">{equipment.equipped.BOOTS?.icon ?? "·"}</span>
              </div>
            </div>
            <div className="equipment-preview-meta">
              <strong>Aethelgard Adventurer</strong>
              <span>
                Level {progression.level} · HP {playerHealth.currentHp}/{finalStats.maxHp}
              </span>
              <span className="equipment-preview-note">
                Mô hình 3D tự cập nhật khi thay đổi trang bị
              </span>
            </div>
          </div>

          <div className="equipment-slots-grid" data-testid="equipment-slots-grid">
            {EQUIPMENT_SLOT_ORDER.map((slot) => {
              const eq = equipment.equipped[slot];
              const isSelected = selectedSlot === slot;
              const borderColor = eq ? RARITY_COLORS[eq.rarity] : undefined;
              return (
                <button
                  key={slot}
                  type="button"
                  className={`equip-slot-card ${eq ? "equip-slot-equipped" : "equip-slot-empty"} ${
                    isSelected ? "inventory-slot-selected" : ""
                  }`}
                  data-testid={`equip-slot-${slot}`}
                  data-equipped-id={eq?.id ?? ""}
                  style={borderColor ? { borderColor } : undefined}
                  onClick={() => setSelectedSlot(slot)}
                >
                  <span className="equip-slot-icon" aria-hidden="true">
                    {eq ? eq.icon : EQUIPMENT_SLOT_PLACEHOLDER_ICONS[slot]}
                  </span>
                  <div className="equip-slot-info">
                    <span className="equip-slot-label">{EQUIPMENT_SLOT_LABELS[slot]}</span>
                    <strong
                      className="equip-slot-name"
                      style={eq ? { color: RARITY_COLORS[eq.rarity] } : undefined}
                    >
                      {eq ? eq.name : "Trống"}
                    </strong>
                  </div>
                  {eq ? <span className="equip-badge-on">ON</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Selected Slot Inspector + Final Character Stats */}
        <div className="equipment-right-col">
          <div className="equipment-inspector" data-testid="equipment-inspector">
            <div className="equipment-section-title">
              Ô đang chọn: <strong>{EQUIPMENT_SLOT_LABELS[selectedSlot]}</strong>
            </div>

            {equippedInSelected ? (
              <div className="equipment-equipped-detail">
                <div className="inventory-detail-head">
                  <span
                    className="inventory-detail-icon"
                    style={{ borderColor: RARITY_COLORS[equippedInSelected.rarity] }}
                  >
                    {equippedInSelected.icon}
                  </span>
                  <div>
                    <h3
                      className="inventory-detail-name"
                      data-testid="equipment-selected-name"
                      style={{ color: RARITY_COLORS[equippedInSelected.rarity] }}
                    >
                      {equippedInSelected.name}
                    </h3>
                    <div className="inventory-detail-tags">
                      <span
                        className="inventory-rarity-tag"
                        style={{
                          color: RARITY_COLORS[equippedInSelected.rarity],
                          borderColor: RARITY_COLORS[equippedInSelected.rarity],
                        }}
                      >
                        {RARITY_LABELS[equippedInSelected.rarity]}
                      </span>
                      <span className="equip-badge-on">EQUIPPED</span>
                      <span className="inventory-type-tag">Lv.{equippedInSelected.requiredLevel}</span>
                    </div>
                  </div>
                </div>

                <div className="equip-bonus-pills">
                  {formatEquipmentBonusList(equippedInSelected).map((b) => (
                    <span key={b} className="equip-bonus-pill">
                      {b}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className="inventory-action-btn inventory-btn-drop"
                  data-testid="equipment-unequip-btn"
                  disabled={playerHealth.isDead}
                  onClick={() => requestUnequipSlot(selectedSlot)}
                >
                  Tháo trang bị (Unequip)
                </button>
              </div>
            ) : (
              <p className="equipment-empty-note">
                Chưa gắn trang bị cho ô {EQUIPMENT_SLOT_LABELS[selectedSlot]}.
              </p>
            )}

            {/* Quick-Equip matching gear directly from Inventory */}
            {matchingInventoryGear.length > 0 ? (
              <div className="equipment-candidates">
                <span className="equipment-section-title">Trong túi đồ (cùng vị trí):</span>
                {matchingInventoryGear.map(({ invSlotIndex, def }) => {
                  const cmp = compareEquipStats(
                    progression.attributes,
                    equipment.equipped,
                    def,
                  );
                  const levelMet = progression.level >= def.requiredLevel;
                  return (
                    <div key={`${invSlotIndex}-${def.id}`} className="equip-candidate-row">
                      <div className="equip-candidate-meta">
                        <strong style={{ color: RARITY_COLORS[def.rarity] }}>
                          {def.icon} {def.name}
                        </strong>
                        <span className={levelMet ? "equip-req-ok" : "equip-req-fail"}>
                          Req Lv.{def.requiredLevel}
                          {cmp.delta.attackDamage !== 0
                            ? ` · ATK ${cmp.delta.attackDamage > 0 ? "+" : ""}${cmp.delta.attackDamage}`
                            : ""}
                          {cmp.delta.maxHp !== 0
                            ? ` · HP ${cmp.delta.maxHp > 0 ? "+" : ""}${cmp.delta.maxHp}`
                            : ""}
                          {cmp.delta.defense !== 0
                            ? ` · DEF ${cmp.delta.defense > 0 ? "+" : ""}${cmp.delta.defense}`
                            : ""}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="equip-mini-btn"
                        data-testid={`equipment-quick-equip-${def.id}`}
                        disabled={playerHealth.isDead}
                        onClick={() => requestEquipFromInventorySlot(invSlotIndex)}
                      >
                        Equip
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Final Stats = Base + Equipment Bonus */}
          <div className="equipment-stats-box" data-testid="equipment-final-stats">
            <div className="equipment-section-title">
              Chỉ số tổng hợp (Base + Trang bị)
            </div>
            <div className="equipment-stats-grid">
              <span>STR</span>
              <code data-testid="equip-stat-str">
                {finalStats.finalAttributes.str}
                {bonus.str > 0 ? <em className="equip-stat-plus"> (+{bonus.str})</em> : null}
              </code>

              <span>VIT</span>
              <code data-testid="equip-stat-vit">
                {finalStats.finalAttributes.vit}
                {bonus.vit > 0 ? <em className="equip-stat-plus"> (+{bonus.vit})</em> : null}
              </code>

              <span>AGI</span>
              <code data-testid="equip-stat-agi">
                {finalStats.finalAttributes.agi}
                {bonus.agi > 0 ? <em className="equip-stat-plus"> (+{bonus.agi})</em> : null}
              </code>

              <span>DEX</span>
              <code data-testid="equip-stat-dex">
                {finalStats.finalAttributes.dex}
                {bonus.dex > 0 ? <em className="equip-stat-plus"> (+{bonus.dex})</em> : null}
              </code>

              <span>Max HP</span>
              <code data-testid="equip-stat-maxhp">{finalStats.maxHp}</code>

              <span>Attack Damage</span>
              <code data-testid="equip-stat-atk">{finalStats.attackDamage}</code>

              <span>Defense</span>
              <code data-testid="equip-stat-def">{finalStats.defense}</code>

              <span>Attack Cooldown</span>
              <code data-testid="equip-stat-cd">{finalStats.attackCooldown.toFixed(3)}s</code>

              <span>Critical Chance</span>
              <code data-testid="equip-stat-crit">{(finalStats.critChance * 100).toFixed(1)}%</code>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
