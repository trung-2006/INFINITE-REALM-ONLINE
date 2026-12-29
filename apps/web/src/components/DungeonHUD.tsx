import { useGameStore } from "../stores/useGameStore";

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * 1. DungeonObjectiveHUD — Left-side compact Dungeon progress & timer panel
 */
export function DungeonObjectiveHUD() {
  const dungeon = useGameStore((state) => state.dungeon);
  const statusPanelOpen = useGameStore((state) => state.statusPanelOpen);
  const requestDungeonCommand = useGameStore((state) => state.requestDungeonCommand);

  if (!dungeon.isInDungeon || statusPanelOpen) {
    return null;
  }

  return (
    <aside
      className="dungeon-objective-hud"
      data-testid="dungeon-objective-hud"
      aria-label="Dungeon Objectives"
    >
      <div className="dungeon-obj-header">
        <div className="dungeon-obj-title-wrap">
          <span className="dungeon-eyebrow">DUNGEON · AREA {dungeon.currentAreaIndex}/4</span>
          <strong className="dungeon-obj-title" data-testid="dungeon-area-name">
            {dungeon.currentAreaName}
          </strong>
        </div>
        <span className="dungeon-timer-pill" data-testid="dungeon-timer">
          ⏱ {formatTimer(dungeon.remainingSeconds)}
        </span>
      </div>

      <WaveProgressUI />

      <ul className="dungeon-obj-list">
        {dungeon.objectives.map((obj) => (
          <li
            key={obj.id}
            className={`dungeon-obj-item ${
              obj.completed
                ? "dungeon-obj-done"
                : obj.active
                  ? "dungeon-obj-active"
                  : "dungeon-obj-pending"
            }`}
            data-testid={`dungeon-obj-${obj.id}`}
          >
            <span className="dungeon-obj-bullet" aria-hidden="true">
              {obj.completed ? "✓" : obj.active ? "◆" : "○"}
            </span>
            <span className="dungeon-obj-text">{obj.label}</span>
            <code className="dungeon-obj-count">
              {obj.current}/{obj.target}
            </code>
          </li>
        ))}
      </ul>

      <div className="dungeon-obj-footer">
        {dungeon.state === "COMPLETED" && !dungeon.resultModalOpen ? (
          <button
            type="button"
            className="dungeon-mini-btn dungeon-mini-btn-gold"
            data-testid="dungeon-reopen-reward-btn"
            onClick={() => requestDungeonCommand("OPEN_RESULT_MODAL")}
          >
            🎁 Mở bảng thưởng
          </button>
        ) : null}
        <button
          type="button"
          className="dungeon-mini-btn dungeon-mini-btn-danger"
          data-testid="dungeon-exit-trigger-btn"
          onClick={() => requestDungeonCommand("OPEN_EXIT_CONFIRM")}
        >
          Thoát Dungeon
        </button>
      </div>
    </aside>
  );
}

/**
 * 2. WaveProgressUI — Live wave counter & remaining monsters bar
 */
export function WaveProgressUI() {
  const wave = useGameStore((state) => state.dungeon.wave);

  if (wave.totalWaves <= 0) {
    return null;
  }

  const killed = Math.max(0, wave.enemiesTotal - wave.enemiesRemaining);
  const ratio =
    wave.allWavesCleared || wave.enemiesTotal <= 0
      ? 100
      : Math.round((killed / wave.enemiesTotal) * 100);

  return (
    <div className="dungeon-wave-box" data-testid="wave-progress-ui">
      <div className="dungeon-wave-top">
        <strong data-testid="wave-progress-label">
          {wave.allWavesCleared
            ? "Tất cả Đợt đã hoàn tất"
            : `WAVE ${wave.currentWave}/${wave.totalWaves}`}
        </strong>
        <code data-testid="wave-enemies-remaining">
          {wave.allWavesCleared ? "BOSS READY" : `Còn ${wave.enemiesRemaining}/${wave.enemiesTotal}`}
        </code>
      </div>
      <div className="dungeon-wave-sub">{wave.waveTitle}</div>
      <div className="dungeon-wave-track">
        <div className="dungeon-wave-fill" style={{ width: `${ratio}%` }} />
      </div>
    </div>
  );
}

/**
 * 3. BossHPBar — Prominent Top-Center Boss Health Bar with 70%/30% Phase Markers & Telegraph Cast Bar
 */
export function BossHPBar() {
  const dungeon = useGameStore((state) => state.dungeon);
  const boss = dungeon.boss;

  if (!dungeon.isInDungeon || !boss || boss.isDead) {
    return null;
  }

  const hpPct = Math.max(0, Math.min(100, boss.hpRatio * 100));

  return (
    <section className="boss-hp-bar" data-testid="boss-hp-bar" aria-label="Boss Health">
      <div className="boss-hp-header">
        <div className="boss-hp-identity">
          <span className="boss-level-badge">LV.{boss.level} BOSS</span>
          <strong className="boss-name" data-testid="boss-hp-name">
            {boss.name}
          </strong>
          <span className="boss-subtitle">{boss.title}</span>
        </div>
        <div className="boss-phase-badge" style={{ borderColor: boss.phaseAccentColor, color: boss.phaseAccentColor }} data-testid="boss-phase-badge">
          {boss.phaseTitle}
        </div>
      </div>

      <div className="boss-hp-track">
        <div
          className="boss-hp-fill"
          style={{
            width: `${hpPct}%`,
            background: `linear-gradient(90deg, ${boss.phaseAccentColor}, #ef4444)`,
          }}
        />
        <span className="boss-phase-tick" style={{ left: "70%" }} title="Phase 2 (70%)" />
        <span className="boss-phase-tick" style={{ left: "30%" }} title="Phase 3 (30%)" />
      </div>

      <div className="boss-hp-meta">
        <code data-testid="boss-hp-text">
          {boss.currentHp} / {boss.maxHp} HP ({Math.ceil(hpPct)}%)
        </code>
        <span className="boss-fsm-pill" data-testid="boss-fsm-state">
          {boss.fsmState}
        </span>
      </div>

      {boss.activeSkillCast ? (
        <div className="boss-cast-bar" data-testid="boss-cast-bar" role="alert">
          <div className="boss-cast-top">
            <span>⚠ ĐANG THI TRIỂN: {boss.activeSkillCast.skillName}</span>
            <code>{boss.activeSkillCast.remainingSeconds.toFixed(1)}s</code>
          </div>
          <div className="boss-cast-track">
            <div
              className="boss-cast-fill"
              style={{ width: `${Math.round(boss.activeSkillCast.progressRatio * 100)}%` }}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * 4. BossPhaseNotification — Dramatic Center-Top Phase Shift Alert Banner
 */
export function BossPhaseNotification() {
  const dungeon = useGameStore((state) => state.dungeon);
  const notif = dungeon.bossPhaseNotification;

  if (!dungeon.isInDungeon || !notif) {
    return null;
  }

  return (
    <div
      className="boss-phase-notification"
      data-testid="boss-phase-notification"
      style={{ borderColor: notif.accentColor }}
      role="alert"
    >
      <strong style={{ color: notif.accentColor }}>⚡ {notif.title}</strong>
      <span>{notif.subtitle}</span>
    </div>
  );
}
