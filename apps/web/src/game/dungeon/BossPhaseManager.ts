import type {
  BossConfig,
  BossPhaseConfig,
  BossPhaseNotificationState,
  BossPhaseNumber,
} from "./types/Boss.types";

/**
 * Evaluates Boss HP percentage and enforces strictly one-way phase transitions:
 * - Phase 1 (AWAKENING): HP > 70%
 * - Phase 2 (RAMPAGE): 70% >= HP > 30%
 * - Phase 3 (ANCIENT FURY): HP <= 30%
 */
export class BossPhaseManager {
  private readonly config: BossConfig;
  private currentPhase: BossPhaseNumber = 1;
  private lastNotification: BossPhaseNotificationState | null = null;

  constructor(config: BossConfig) {
    this.config = config;
  }

  public reset(): void {
    this.currentPhase = 1;
    this.lastNotification = null;
  }

  public getCurrentPhase(): BossPhaseNumber {
    return this.currentPhase;
  }

  public getCurrentPhaseConfig(): BossPhaseConfig {
    return this.config.phases[this.currentPhase - 1] ?? this.config.phases[0];
  }

  /**
   * Evaluates current HP ratio and advances phase if threshold is crossed.
   * Returns the newly entered BossPhaseConfig when a transition occurs, or null otherwise.
   */
  public evaluateHealthRatio(hpRatio: number): BossPhaseConfig | null {
    if (hpRatio <= 0) {
      return null;
    }

    let targetPhase: BossPhaseNumber = this.currentPhase;
    if (hpRatio <= this.config.phases[2].hpThresholdRatio) {
      targetPhase = 3;
    } else if (hpRatio <= this.config.phases[1].hpThresholdRatio) {
      targetPhase = Math.max(this.currentPhase, 2) as BossPhaseNumber;
    }

    if (targetPhase > this.currentPhase) {
      this.currentPhase = targetPhase;
      const nextCfg = this.getCurrentPhaseConfig();
      this.lastNotification = {
        phase: nextCfg.phase,
        title: nextCfg.title,
        subtitle: nextCfg.subtitle,
        accentColor: nextCfg.accentColor,
        timestamp: Date.now(),
      };
      return nextCfg;
    }

    return null;
  }

  public getActiveNotification(maxAgeMs = 3800): BossPhaseNotificationState | null {
    if (!this.lastNotification) {
      return null;
    }
    if (Date.now() - this.lastNotification.timestamp > maxAgeMs) {
      return null;
    }
    return this.lastNotification;
  }
}
