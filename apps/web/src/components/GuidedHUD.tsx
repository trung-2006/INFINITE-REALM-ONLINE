import { useGameStore } from "../stores/useGameStore";

/**
 * Unified Guided HUD & Floor 1 Tutorial Overlay (Task 020-D).
 *
 * Replaces duplicate objective trackers by integrating:
 * 1. Main Objective Panel (active Quest + Tutorial Step, keeps `quest-tracker-hud` testids)
 * 2. Live Navigation Guide (Shared Catalog target, distance, zone, directional arrow)
 * 3. Server-Authoritative Dungeon Unlock Pill (strictly from `DUNGEON_UNLOCK_STATUS`)
 * 4. Contextual Guide Hint (single highest-priority hint, dismissible, never stacks)
 * 5. Live Dungeon Wave / Seal Gate / 3-Phase Boss Guide (non-blocking side card)
 * 6. Tutorial Completion Banner & Single-Slot Step Notification Toast
 */
export function GuidedHUD() {
  const statusPanelOpen = useGameStore((state) => state.statusPanelOpen);
  const activeDialogue = useGameStore((state) => state.activeDialogue);
  const dungeonIsIn = useGameStore((state) => state.dungeon.isInDungeon);
  const questState = useGameStore((state) => state.quest);
  const tutorial = useGameStore((state) => state.tutorial);
  const dungeonUnlockStatus = useGameStore((state) => state.dungeonUnlockStatus);
  const guidedPanelCollapsed = useGameStore((state) => state.guidedPanelCollapsed);
  const toggleGuidedPanelCollapsed = useGameStore((state) => state.toggleGuidedPanelCollapsed);
  const setQuestPanelOpen = useGameStore((state) => state.setQuestPanelOpen);
  const requestTutorialCommand = useGameStore((state) => state.requestTutorialCommand);

  const hasPartyHud = useGameStore((state) => state.partyState !== null);

  if (statusPanelOpen || activeDialogue) {
    return null;
  }

  const trackedQuest =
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

  const effectiveUnlock = tutorial?.dungeonUnlock ?? dungeonUnlockStatus;
  const objective = tutorial?.objective ?? null;
  const navigation = tutorial?.navigation ?? null;
  const contextual = tutorial?.contextualGuide ?? null;
  const dungeonGuide = tutorial?.dungeonGuide ?? null;
  const notification = tutorial?.notification ?? null;

  // Inside Dungeon: render compact non-blocking Wave & Boss guide below DungeonObjectiveHUD
  if (dungeonIsIn) {
    return (
      <>
        {notification ? (
          <div
            className={`guided-toast guided-toast-${notification.tone}`}
            data-testid="tutorial-notification-toast"
            role="status"
          >
            <div className="guided-toast-body">
              <strong>{notification.title}</strong>
              <span>{notification.message}</span>
            </div>
            <button
              type="button"
              className="guided-icon-btn"
              aria-label="Đóng thông báo"
              onClick={() => requestTutorialCommand({ kind: "DISMISS_NOTIFICATION" })}
            >
              ×
            </button>
          </div>
        ) : null}

        {dungeonGuide && !tutorial?.skipped ? (
          <aside
            className={`guided-dungeon-card ${dungeonGuide.isBossStage ? "guided-dungeon-boss" : ""}`}
            data-testid="guided-dungeon-guide"
            aria-label="Dungeon Combat Guide"
          >
            <div className="guided-head">
              <span className="guided-phase-pill" data-testid="guided-dungeon-stage">
                {dungeonGuide.stageLabel}
              </span>
              <button
                type="button"
                className="guided-icon-btn"
                data-testid="guided-collapse-btn"
                onClick={toggleGuidedPanelCollapsed}
                title={guidedPanelCollapsed ? "Mở rộng hướng dẫn" : "Thu gọn hướng dẫn"}
              >
                {guidedPanelCollapsed ? "+" : "−"}
              </button>
            </div>
            {!guidedPanelCollapsed ? (
              <>
                <strong className="guided-title">{dungeonGuide.title}</strong>
                <ul className="guided-tip-list">
                  {dungeonGuide.tips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </aside>
        ) : null}
      </>
    );
  }

  const showPanel = Boolean(trackedQuest || tutorial?.showTutorialCard || objective);

  return (
    <>
      {/* Single-Slot Tutorial Step Notification Toast (top-center, never overlaps combat center) */}
      {notification ? (
        <div
          className={`guided-toast guided-toast-${notification.tone}`}
          data-testid="tutorial-notification-toast"
          role="status"
        >
          <div className="guided-toast-body">
            <strong>{notification.title}</strong>
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            className="guided-icon-btn"
            aria-label="Đóng thông báo"
            onClick={() => requestTutorialCommand({ kind: "DISMISS_NOTIFICATION" })}
          >
            ×
          </button>
        </div>
      ) : null}

      {/* Phase 9 Completion Banner (non-blocking, keeps gameplay completely open) */}
      {tutorial?.showCompletionBanner ? (
        <div
          className="guided-complete-banner"
          data-testid="tutorial-complete-banner"
          role="status"
        >
          <div className="guided-complete-content">
            <span className="guided-phase-pill guided-phase-done">★ HOÀN TẤT HƯỚNG DẪN TẦNG 1</span>
            <strong>Chinh Phục Aethelgard — Bước Khởi Đầu Hoàn Hảo!</strong>
            <p>
              Bạn đã vượt qua Ancient Ruins và nắm vững hệ thống chiến đấu, nhiệm vụ &amp; trang bị.
              Hãy tiếp tục khám phá 16 điểm bí mật, Party và Guild tại Vương Quốc Aethelgard!
            </p>
          </div>
          <button
            type="button"
            className="guided-action-btn"
            data-testid="tutorial-complete-dismiss-btn"
            onClick={() => requestTutorialCommand({ kind: "DISMISS_BANNER" })}
          >
            Tiếp tục phiêu lưu
          </button>
        </div>
      ) : null}

      {/* Unified Left-Side Guided Objective & Tutorial Panel (never duplicates QuestTrackerHUD) */}
      {showPanel ? (
        <aside
          className={`quest-tracker-hud guided-hud-panel ${
            trackedQuest?.status === "COMPLETED" ? "quest-tracker-ready" : ""
          } ${hasPartyHud ? "guided-hud-with-party" : ""}`}
          data-testid="quest-tracker-hud"
          aria-label="Guided Objective and Tutorial Panel"
        >
          <div className="guided-head" data-testid="guided-hud-panel">
            <span className="quest-tracker-eyebrow" data-testid="guided-phase-label">
              {tutorial?.showTutorialCard
                ? tutorial.paused
                  ? `⏸ ${tutorial.currentStep.phaseLabel}`
                  : `✦ ${tutorial.currentStep.phaseLabel}`
                : trackedQuest?.status === "COMPLETED"
                  ? "★ HOÀN THÀNH NHIỆM VỤ"
                  : "◆ ĐANG THEO DÕI"}
            </span>
            <div className="guided-head-actions">
              {tutorial?.showTutorialCard ? (
                <>
                  <button
                    type="button"
                    className="guided-mini-btn"
                    data-testid="tutorial-pause-resume-btn"
                    onClick={() =>
                      requestTutorialCommand({ kind: tutorial.paused ? "RESUME" : "PAUSE" })
                    }
                    title={tutorial.paused ? "Tiếp tục hướng dẫn" : "Tạm dừng hướng dẫn"}
                  >
                    {tutorial.paused ? "Tiếp" : "Tạm dừng"}
                  </button>
                  <button
                    type="button"
                    className="guided-mini-btn guided-mini-btn-muted"
                    data-testid="tutorial-skip-btn"
                    onClick={() => requestTutorialCommand({ kind: "SKIP" })}
                    title="Bỏ qua hướng dẫn Tầng 1"
                  >
                    Bỏ qua
                  </button>
                </>
              ) : tutorial?.skipped && !tutorial.completed ? (
                <button
                  type="button"
                  className="guided-mini-btn"
                  data-testid="tutorial-resume-skipped-btn"
                  onClick={() => requestTutorialCommand({ kind: "RESUME" })}
                  title="Bật lại hướng dẫn Tầng 1"
                >
                  Hướng dẫn
                </button>
              ) : null}
              <button
                type="button"
                className="quest-tracker-open"
                data-testid="guided-open-journal-btn"
                onClick={() => setQuestPanelOpen(true)}
                title="Mở Nhật Ký Nhiệm Vụ [J]"
              >
                [J]
              </button>
              <button
                type="button"
                className="guided-icon-btn"
                data-testid="guided-collapse-btn"
                onClick={toggleGuidedPanelCollapsed}
                title={guidedPanelCollapsed ? "Mở rộng" : "Thu gọn"}
              >
                {guidedPanelCollapsed ? "+" : "−"}
              </button>
            </div>
          </div>

          {!guidedPanelCollapsed ? (
            <>
              {/* Tutorial Progress Bar when Tutorial is active */}
              {tutorial?.showTutorialCard ? (
                <div className="guided-progress-wrap" data-testid="tutorial-step-header">
                  <div className="guided-progress-meta">
                    <span data-testid="tutorial-step-id" data-step-id={tutorial.currentStepId}>
                      {tutorial.currentStep.title}
                    </span>
                    <code data-testid="tutorial-progress-count">
                      {tutorial.completedCount}/{tutorial.totalPhases}
                    </code>
                  </div>
                  <div className="guided-progress-track">
                    <div
                      className="guided-progress-fill"
                      style={{ width: `${tutorial.progressPercent}%` }}
                    />
                  </div>
                </div>
              ) : null}

              {/* Main Objective Section (Quest-first when tracked, preserves Task 012/020B/020C testids) */}
              {trackedQuest ? (
                <div className="guided-objective-block" data-testid="guided-main-objective">
                  <strong className="quest-tracker-title" data-testid="quest-tracker-title">
                    {trackedQuest.name}
                  </strong>
                  <div className="quest-tracker-objectives">
                    {trackedQuest.objectives.map((obj) => (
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
                  {trackedQuest.status === "COMPLETED" ? (
                    <div className="quest-tracker-claim-hint">
                      Gặp Aeliana hoặc mở [J] để nhận thưởng!
                    </div>
                  ) : null}
                </div>
              ) : objective ? (
                <div className="guided-objective-block" data-testid="guided-main-objective">
                  <strong className="quest-tracker-title" data-testid="quest-tracker-title">
                    {objective.title}
                  </strong>
                  <div className="guided-zone-sub">Khu vực: {objective.zoneName}</div>
                </div>
              ) : null}

              {/* Tutorial Instructions (compact, non-blocking) */}
              {tutorial?.showTutorialCard && !tutorial.paused ? (
                <ul className="guided-tip-list" data-testid="tutorial-instructions">
                  {tutorial.currentStep.instructions.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              ) : null}

              {/* Navigation Guide (100% Shared Catalog coords, distance + direction) */}
              {navigation ? (
                <div className="guided-nav-strip" data-testid="guided-navigation-strip">
                  <span className="guided-nav-arrow" aria-hidden="true">
                    {navigation.arrowGlyph}
                  </span>
                  <div className="guided-nav-meta">
                    <strong data-testid="guided-nav-target">{navigation.targetName}</strong>
                    <span>
                      {navigation.viaPortalLabel
                        ? `Qua ${navigation.viaPortalLabel}`
                        : navigation.targetZoneName}
                    </span>
                  </div>
                  <code className="guided-nav-dist" data-testid="guided-nav-distance">
                    {navigation.distanceMeters.toFixed(1)}m
                  </code>
                </div>
              ) : null}

              {/* Authoritative Dungeon Unlock Status Pill (strictly from server DUNGEON_UNLOCK_STATUS) */}
              {effectiveUnlock ? (
                <div
                  className={`guided-dungeon-pill ${
                    effectiveUnlock.unlocked ? "guided-dungeon-unlocked" : "guided-dungeon-locked"
                  }`}
                  data-testid="guided-dungeon-status"
                  data-unlocked={effectiveUnlock.unlocked ? "true" : "false"}
                >
                  <div className="guided-dungeon-pill-head">
                    <span>
                      {effectiveUnlock.unlocked
                        ? "✦ Ancient Ruins: ĐÃ MỞ KHÓA"
                        : "🔒 Ancient Ruins: Chưa mở khóa"}
                    </span>
                  </div>
                  {!effectiveUnlock.unlocked && effectiveUnlock.missingRequirements.length > 0 ? (
                    <div className="guided-dungeon-missing">
                      Cần: {effectiveUnlock.missingRequirements.join(" · ")}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Contextual Guide Card (single non-repeating hint, dismissible) */}
              {contextual ? (
                <div
                  className="guided-contextual-card"
                  data-testid="guided-contextual-hint"
                  style={{ borderColor: contextual.accentColor }}
                >
                  <div className="guided-contextual-head">
                    <kbd className="guided-key-badge" style={{ borderColor: contextual.accentColor }}>
                      {contextual.keyHint}
                    </kbd>
                    <strong>{contextual.title}</strong>
                    <button
                      type="button"
                      className="guided-icon-btn"
                      aria-label="Ẩn gợi ý này"
                      onClick={() =>
                        requestTutorialCommand({ kind: "DISMISS_HINT", hintId: contextual.id })
                      }
                    >
                      ×
                    </button>
                  </div>
                  <p className="guided-contextual-detail">{contextual.detail}</p>
                </div>
              ) : null}
            </>
          ) : null}
        </aside>
      ) : null}
    </>
  );
}
