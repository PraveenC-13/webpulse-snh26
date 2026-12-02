import type { ConnectionHint } from '../types.js';

interface NetworkInformationLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

export interface RequestOutcome {
  ts: number;
  ok: boolean;
  rttMs: number;
  bytes?: number;
}

/**
 * Reads Chromium's optional Network Information API (`navigator.connection`).
 * Returns null gracefully on browsers/runtimes where it is unavailable.
 */
export function readNavigatorConnectionHint(): ConnectionHint | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  const conn = nav.connection;
  if (!conn) return null;

  return {
    effectiveType: typeof conn.effectiveType === 'string' ? conn.effectiveType : undefined,
    downlinkMbps: typeof conn.downlink === 'number' ? conn.downlink : undefined,
    rttMs: typeof conn.rtt === 'number' ? conn.rtt : undefined,
    saveData: typeof conn.saveData === 'boolean' ? conn.saveData : undefined,
  };
}

export function isNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
    return true;
  }
  return navigator.onLine;
}

export class PassiveSignalCollector {
  private outcomes: RequestOutcome[] = [];
  private perfObserver: PerformanceObserver | null = null;
  private online = isNavigatorOnline();
  private onOnlineHandler: (() => void) | null = null;
  private onOfflineHandler: (() => void) | null = null;
  private readonly windowMs: number;
  private readonly urlFilter: (url: string) => boolean;

  constructor(options?: { windowMs?: number; urlFilter?: (url: string) => boolean }) {
    this.windowMs = options?.windowMs ?? 12_000;
    this.urlFilter =
      options?.urlFilter ??
      ((url: string) =>
        (url.includes('/api/') || url.includes('/media/')) && !url.includes('/api/chaos/'));
  }

  start(): void {
    if (typeof window !== 'undefined') {
      this.online = isNavigatorOnline();
      this.onOnlineHandler = () => {
        this.online = true;
      };
      this.onOfflineHandler = () => {
        this.online = false;
      };
      window.addEventListener('online', this.onOnlineHandler);
      window.addEventListener('offline', this.onOfflineHandler);
    }

    if (typeof PerformanceObserver !== 'undefined') {
      try {
        this.perfObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const resEntry = entry as PerformanceResourceTiming;
            if (!this.urlFilter(resEntry.name)) continue;
            const duration = Math.round(resEntry.duration);
            if (duration > 0) {
              this.recordOutcome({
                ts: Date.now(),
                ok: true,
                rttMs: duration,
                bytes: resEntry.transferSize || resEntry.encodedBodySize || undefined,
              });
            }
          }
        });
        this.perfObserver.observe({ type: 'resource', buffered: false });
      } catch {
        this.perfObserver = null;
      }
    }
  }

  stop(): void {
    if (typeof window !== 'undefined') {
      if (this.onOnlineHandler) window.removeEventListener('online', this.onOnlineHandler);
      if (this.onOfflineHandler) window.removeEventListener('offline', this.onOfflineHandler);
    }
    this.onOnlineHandler = null;
    this.onOfflineHandler = null;
    if (this.perfObserver) {
      this.perfObserver.disconnect();
      this.perfObserver = null;
    }
  }

  isOnline(): boolean {
    return this.online;
  }

  recordOutcome(outcome: RequestOutcome): void {
    this.outcomes.push(outcome);
    this.prune(outcome.ts);
  }

  getRecentOutcomes(now = Date.now()): RequestOutcome[] {
    this.prune(now);
    return [...this.outcomes];
  }

  private prune(now: number): void {
    const cutoff = now - this.windowMs;
    while (this.outcomes.length > 0 && this.outcomes[0]!.ts < cutoff) {
      this.outcomes.shift();
    }
    if (this.outcomes.length > 200) {
      this.outcomes.splice(0, this.outcomes.length - 200);
    }
  }
}
