/**
 * Tracks all foliage-owned Babylon.js resources and guarantees deterministic,
 * idempotent disposal (zero leaks across repeated Floor 1 <-> Dungeon cycles).
 */
export class FoliageDisposalManager {
  private readonly callbacks: Array<() => void> = [];
  private disposed = false;

  public register(callback: () => void): void {
    if (this.disposed) {
      callback();
      return;
    }
    this.callbacks.push(callback);
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getPendingCount(): number {
    return this.callbacks.length;
  }

  public disposeAll(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = this.callbacks.length - 1; i >= 0; i--) {
      try {
        this.callbacks[i]!();
      } catch {
        // Continue releasing remaining resources cleanly
      }
    }
    this.callbacks.length = 0;
  }
}
