export interface CacheEntry<T> {
  key: string;
  value: T;
  ts: number;
}

const DB_NAME = 'webpulse-cache-v1';
const STORE_NAME = 'snapshots';

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export class CacheStore {
  private memory = new Map<string, CacheEntry<unknown>>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly namespace: string;

  constructor(namespace = 'default') {
    this.namespace = namespace;
  }

  private fullKey(key: string): string {
    return `${this.namespace}::${key}`;
  }

  private getDb(): Promise<IDBDatabase | null> {
    if (!this.dbPromise) {
      this.dbPromise = openCacheDb();
    }
    return this.dbPromise;
  }

  async get<T>(key: string): Promise<CacheEntry<T> | null> {
    const k = this.fullKey(key);
    const mem = this.memory.get(k) as CacheEntry<T> | undefined;
    if (mem) return mem;

    const db = await this.getDb();
    if (!db) return null;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(k);
        req.onsuccess = () => {
          const entry = (req.result as CacheEntry<T> | undefined) ?? null;
          if (entry) this.memory.set(k, entry);
          resolve(entry);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async set<T>(key: string, value: T): Promise<void> {
    const k = this.fullKey(key);
    const entry: CacheEntry<T> = { key: k, value, ts: Date.now() };
    this.memory.set(k, entry);

    const db = await this.getDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}
