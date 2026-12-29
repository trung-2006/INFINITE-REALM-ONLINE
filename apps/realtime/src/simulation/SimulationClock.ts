export interface SimulationClockMetrics {
  readonly tickHz: number;
  readonly fixedDtSeconds: number;
  readonly totalTicks: number;
  readonly lastTickMs: number;
  readonly avgTickMs: number;
  readonly maxTickMs: number;
  readonly p95TickMs: number;
}

/**
 * Fixed-timestep server simulation clock (default 20 Hz / 50ms) with bounded catch-up
 * and rolling latency metrics (avg / max / p95 tick duration).
 */
export class SimulationClock {
  public readonly tickHz: number;
  public readonly fixedDtSeconds: number;
  public readonly fixedDtMs: number;

  private tickCount = 0;
  private accumulatorMs = 0;
  private lastTickMs = 0;
  private maxTickMs = 0;
  private readonly sampleWindow: number[] = [];
  private readonly maxSamples = 200;

  constructor(tickHz = 20) {
    this.tickHz = Math.max(10, Math.min(60, tickHz));
    this.fixedDtSeconds = 1 / this.tickHz;
    this.fixedDtMs = 1000 / this.tickHz;
  }

  public advance(deltaMs: number, onFixedStep: (dtSeconds: number, tickNumber: number) => void): number {
    // Cap incoming delta to prevent spiral of death on transient OS pauses
    const clampedDelta = Math.min(Math.max(0, deltaMs), this.fixedDtMs * 5);
    this.accumulatorMs += clampedDelta;

    let stepsExecuted = 0;
    const maxStepsPerFrame = 4;

    while (this.accumulatorMs >= this.fixedDtMs - 0.5 && stepsExecuted < maxStepsPerFrame) {
      this.accumulatorMs -= this.fixedDtMs;
      this.tickCount += 1;
      stepsExecuted += 1;

      const t0 = performance.now();
      onFixedStep(this.fixedDtSeconds, this.tickCount);
      const elapsed = performance.now() - t0;

      this.lastTickMs = elapsed;
      if (elapsed > this.maxTickMs) {
        this.maxTickMs = elapsed;
      }
      this.sampleWindow.push(elapsed);
      if (this.sampleWindow.length > this.maxSamples) {
        this.sampleWindow.shift();
      }
    }

    return stepsExecuted;
  }

  public getTickCount(): number {
    return this.tickCount;
  }

  public getMetrics(): SimulationClockMetrics {
    const count = this.sampleWindow.length;
    if (count === 0) {
      return {
        tickHz: this.tickHz,
        fixedDtSeconds: this.fixedDtSeconds,
        totalTicks: this.tickCount,
        lastTickMs: 0,
        avgTickMs: 0,
        maxTickMs: 0,
        p95TickMs: 0,
      };
    }

    let sum = 0;
    for (let i = 0; i < count; i++) {
      sum += this.sampleWindow[i]!;
    }
    const sorted = [...this.sampleWindow].sort((a, b) => a - b);
    const p95Idx = Math.min(count - 1, Math.floor(count * 0.95));

    return {
      tickHz: this.tickHz,
      fixedDtSeconds: this.fixedDtSeconds,
      totalTicks: this.tickCount,
      lastTickMs: Number(this.lastTickMs.toFixed(3)),
      avgTickMs: Number((sum / count).toFixed(3)),
      maxTickMs: Number(this.maxTickMs.toFixed(3)),
      p95TickMs: Number((sorted[p95Idx] ?? 0).toFixed(3)),
    };
  }
}
