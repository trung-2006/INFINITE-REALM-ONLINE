export class TerrainDisposalManager {
  private readonly callbacks: Array<() => void> = [];
  private disposed = false;

  public register(callback: () => void): void {
    if (this.disposed) {
      callback();
      return;
    }
    this.callbacks.push(callback);
  }

  public getPendingCount(): number {
    return this.callbacks.length;
  }

  public disposeAll(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = this.callbacks.length - 1; i >= 0; i--) {
      try {
        this.callbacks[i]?.();
      } catch {
        // Dispose must continue even if one resource is already released.
      }
    }
    this.callbacks.length = 0;
  }
}
