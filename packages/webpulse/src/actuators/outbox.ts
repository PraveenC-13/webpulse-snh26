export interface OutboxItem<TPayload = unknown> {
  idempotencyKey: string;
  endpoint: string;
  payload: TPayload;
  createdAt: number;
  attempts: number;
}

const DB_NAME = 'webpulse-outbox-v1';
const STORE_NAME = 'outbox';

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openOutboxDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'idempotencyKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export class OfflineOutbox<TPayload = unknown, TResult = unknown> {
  private items = new Map<string, OutboxItem<TPayload>>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private hydrated = false;
  private flushing = false;
  private readonly sender: (item: OutboxItem<TPayload>) => Promise<TResult>;

  constructor(sender: (item: OutboxItem<TPayload>) => Promise<TResult>) {
    this.sender = sender;
  }

  private getDb(): Promise<IDBDatabase | null> {
    if (!this.dbPromise) {
      this.dbPromise = openOutboxDb();
    }
    return this.dbPromise;
  }

  async hydrate(): Promise<void> {
    if (this.hydrated) return;
    this.hydrated = true;
    const db = await this.getDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const rows = (req.result as Array<OutboxItem<TPayload>>) ?? [];
          for (const row of rows) {
            this.items.set(row.idempotencyKey, row);
          }
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async persistPut(item: OutboxItem<TPayload>): Promise<void> {
    this.items.set(item.idempotencyKey, item);
    const db = await this.getDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async persistDelete(key: string): Promise<void> {
    this.items.delete(key);
    const db = await this.getDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async enqueueAndTrySend(
    endpoint: string,
    payload: TPayload,
    preferQueueOnly = false,
  ): Promise<{ delivered: boolean; queued: boolean; idempotencyKey: string; result?: TResult }> {
    await this.hydrate();
    const idempotencyKey = generateUuid();
    const item: OutboxItem<TPayload> = {
      idempotencyKey,
      endpoint,
      payload,
      createdAt: Date.now(),
      attempts: 0,
    };

    await this.persistPut(item);

    if (preferQueueOnly) {
      await this.registerBackgroundSync();
      return { delivered: false, queued: true, idempotencyKey };
    }

    try {
      item.attempts += 1;
      const result = await this.sender(item);
      await this.persistDelete(idempotencyKey);
      return { delivered: true, queued: false, idempotencyKey, result };
    } catch {
      await this.persistPut(item);
      await this.registerBackgroundSync();
      return { delivered: false, queued: true, idempotencyKey };
    }
  }

  async flush(): Promise<{
    flushed: Array<{ idempotencyKey: string; result: TResult }>;
    remaining: number;
  }> {
    await this.hydrate();
    if (this.flushing) {
      return { flushed: [], remaining: this.items.size };
    }
    this.flushing = true;
    const flushed: Array<{ idempotencyKey: string; result: TResult }> = [];

    try {
      const ordered = Array.from(this.items.values()).sort((a, b) => a.createdAt - b.createdAt);
      for (const item of ordered) {
        try {
          item.attempts += 1;
          const result = await this.sender(item);
          await this.persistDelete(item.idempotencyKey);
          flushed.push({ idempotencyKey: item.idempotencyKey, result });
        } catch {
          await this.persistPut(item);
          break;
        }
      }
    } finally {
      this.flushing = false;
    }

    return { flushed, remaining: this.items.size };
  }

  listPending(): OutboxItem<TPayload>[] {
    return Array.from(this.items.values()).sort((a, b) => a.createdAt - b.createdAt);
  }

  pendingCount(): number {
    return this.items.size;
  }

  private async registerBackgroundSync(): Promise<void> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      };
      if (reg.sync) {
        await reg.sync.register('webpulse-outbox');
      }
    } catch {
      // Background Sync unsupported or blocked; monitor/online listener handles replay
    }
  }
}
