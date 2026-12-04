export type RequestPriority = 'critical' | 'normal' | 'background';

interface DeferredItem<T> {
  key?: string;
  task: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (err: unknown) => void;
}

export class PriorityRequestQueue {
  private inFlight = new Map<string, Promise<unknown>>();
  private deferred: Array<DeferredItem<unknown>> = [];
  private deferBackground = false;
  private maxDeferred = 25;

  setDeferBackground(defer: boolean): void {
    const wasDeferred = this.deferBackground;
    this.deferBackground = defer;
    if (wasDeferred && !defer) {
      void this.flushDeferred();
    }
  }

  getDeferredCount(): number {
    return this.deferred.length;
  }

  async enqueue<T>(
    priority: RequestPriority,
    task: () => Promise<T>,
    options?: { dedupeKey?: string; retries?: number; baseDelayMs?: number },
  ): Promise<T> {
    const key = options?.dedupeKey;
    if (key) {
      const existing = this.inFlight.get(key) as Promise<T> | undefined;
      if (existing) return existing;
    }

    if (priority === 'background' && this.deferBackground) {
      return new Promise<T>((resolve, reject) => {
        if (this.deferred.length >= this.maxDeferred) {
          const dropped = this.deferred.shift();
          dropped?.reject(new Error('Deferred background queue overflow'));
        }
        this.deferred.push({
          key,
          task,
          resolve: resolve as (v: unknown) => void,
          reject,
        });
      });
    }

    const retries = options?.retries ?? (priority === 'critical' ? 3 : 0);
    const baseDelayMs = options?.baseDelayMs ?? 180;

    const runPromise = this.executeWithRetry(task, retries, baseDelayMs).finally(() => {
      if (key) this.inFlight.delete(key);
    });

    if (key) {
      this.inFlight.set(key, runPromise);
    }

    return runPromise;
  }

  async flushDeferred(): Promise<void> {
    if (this.deferBackground) return;
    const batch = this.deferred.splice(0, this.deferred.length);
    for (const item of batch) {
      try {
        const res = await item.task();
        item.resolve(res);
      } catch (err) {
        item.reject(err);
      }
    }
  }

  private async executeWithRetry<T>(
    task: () => Promise<T>,
    retries: number,
    baseDelayMs: number,
  ): Promise<T> {
    let attempt = 0;
    while (true) {
      try {
        return await task();
      } catch (err) {
        if (attempt >= retries) {
          throw err;
        }
        const jitter = Math.floor(Math.random() * 60);
        const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
        attempt += 1;
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
}
