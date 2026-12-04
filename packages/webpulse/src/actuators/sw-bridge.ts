export interface SwPrefetchPayload {
  type: 'PREFETCH_CRITICAL';
  urls: string[];
  chaosSessionId?: string;
}

export class ServiceWorkerBridge {
  private registered = false;

  async register(swUrl = '/sw.js'): Promise<boolean> {
    if (this.registered) return true;
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return false;
    }
    try {
      await navigator.serviceWorker.register(swUrl, { scope: '/' });
      this.registered = true;
      return true;
    } catch {
      return false;
    }
  }

  async prefetchCritical(urls: string[], chaosSessionId?: string): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const target = reg.active ?? navigator.serviceWorker.controller;
      if (!target) return false;
      const msg: SwPrefetchPayload = {
        type: 'PREFETCH_CRITICAL',
        urls,
        chaosSessionId,
      };
      target.postMessage(msg);
      return true;
    } catch {
      return false;
    }
  }
}
