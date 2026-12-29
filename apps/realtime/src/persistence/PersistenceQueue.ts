import { PermanentPersistenceError } from "./AuthoritativeGameplaySink.js";

export interface PersistenceQueueMetrics {
  readonly enqueued: number;
  readonly succeeded: number;
  readonly retried: number;
  readonly failed: number;
  readonly pending: number;
}

interface QueuedJob {
  readonly eventId: string;
  readonly label: string;
  readonly execute: () => Promise<void>;
  readonly onPermanentError?: (err: Error) => void;
}

/**
 * Non-blocking per-character asynchronous persistence queue with exponential backoff retry
 * and idempotent event keys. Ensures PostgreSQL writes NEVER block the 20 Hz simulation tick
 * and transient failures are retried without duplicating rewards.
 */
export class PersistenceQueue {
  private readonly chains = new Map<string, Promise<void>>();
  private enqueued = 0;
  private succeeded = 0;
  private retried = 0;
  private failed = 0;
  private pending = 0;
  private readonly maxRetries = 3;

  public enqueue(partitionKey: string, job: QueuedJob): void {
    this.enqueued += 1;
    this.pending += 1;

    const prev = this.chains.get(partitionKey) ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(() => this.runWithRetry(job))
      .finally(() => {
        this.pending = Math.max(0, this.pending - 1);
      });

    this.chains.set(partitionKey, next);
  }

  private async runWithRetry(job: QueuedJob): Promise<void> {
    let attempt = 0;
    while (attempt <= this.maxRetries) {
      try {
        await job.execute();
        this.succeeded += 1;
        return;
      } catch (err) {
        if (err instanceof PermanentPersistenceError) {
          this.failed += 1;
          console.warn(
            `[realtime:persistence] Permanent failure (${job.label}, eventId=${job.eventId}): ${err.code} — ${err.message}`,
          );
          job.onPermanentError?.(err);
          return;
        }

        attempt += 1;
        if (attempt > this.maxRetries) {
          this.failed += 1;
          console.error(
            `[realtime:persistence] DEAD-LETTER after ${this.maxRetries} retries (${job.label}, eventId=${job.eventId}):`,
            err instanceof Error ? err.message : err,
          );
          return;
        }

        this.retried += 1;
        const delayMs = 150 * Math.pow(2, attempt - 1);
        console.warn(
          `[realtime:persistence] Retry ${attempt}/${this.maxRetries} for ${job.label} (${job.eventId}) in ${delayMs}ms`,
        );
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  public async flushAll(): Promise<void> {
    await Promise.allSettled([...this.chains.values()]);
    this.chains.clear();
  }

  public getMetrics(): PersistenceQueueMetrics {
    return {
      enqueued: this.enqueued,
      succeeded: this.succeeded,
      retried: this.retried,
      failed: this.failed,
      pending: this.pending,
    };
  }
}
