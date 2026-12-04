import type {
  AlertSeverity,
  ClientMetrics,
  CorridorAnalytics,
  IncidentReport,
  TransitAlert,
  TransitRoute,
  Vehicle,
} from './types';

export interface ChaosProfileInfo {
  id: string;
  name: string;
  description: string;
  durationSec: number;
}

export interface ChaosStatus {
  sessionId: string;
  active: boolean;
  profileId: string;
  seed: number;
  timeScale: number;
  loop: boolean;
  condition: {
    profileId: string;
    phase: string;
    elapsedSec: number;
    durationSec: number;
    rttMs: number;
    jitterMs: number;
    bandwidthKbps: number;
    lossRate: number;
    outage: boolean;
  };
}

export class BaselineApiClient {
  private metrics: ClientMetrics = {
    totalRequests: 0,
    failedRequests: 0,
    bytesTransferred: 0,
    lostActions: 0,
    queuedActions: 0,
    lastRttMs: null,
  };
  private chaosSessionId: string;
  private latenciesMs: number[] = [];

  constructor(chaosSessionId = 'default') {
    this.chaosSessionId = chaosSessionId;
  }

  getBenchStats(): {
    totalRequests: number;
    failedRequests: number;
    bytesTransferred: number;
    lostActions: number;
    p95LatencyMs: number;
  } {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    return {
      totalRequests: this.metrics.totalRequests,
      failedRequests: this.metrics.failedRequests,
      bytesTransferred: this.metrics.bytesTransferred,
      lostActions: this.metrics.lostActions,
      p95LatencyMs: sorted.length > 0 ? (sorted[idx] ?? 0) : 0,
    };
  }

  getChaosSessionId(): string {
    return this.chaosSessionId;
  }

  setChaosSessionId(id: string): void {
    this.chaosSessionId = id;
  }

  getMetrics(): ClientMetrics {
    return { ...this.metrics };
  }

  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      failedRequests: 0,
      bytesTransferred: 0,
      lostActions: 0,
      queuedActions: 0,
      lastRttMs: null,
    };
  }

  private async requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    this.metrics.totalRequests += 1;
    const t0 = performance.now();
    try {
      const headers = new Headers(init?.headers);
      headers.set('X-Chaos-Session', this.chaosSessionId);
      const res = await fetch(url, { ...init, headers });
      const rtt = Math.round(performance.now() - t0);
      this.metrics.lastRttMs = rtt;
      this.latenciesMs.push(rtt);

      if (!res.ok) {
        this.metrics.failedRequests += 1;
        throw new Error(`HTTP ${res.status}`);
      }

      const text = await res.text();
      this.metrics.bytesTransferred += new TextEncoder().encode(text).byteLength;
      return JSON.parse(text) as T;
    } catch (err) {
      if (!(err instanceof Error && err.message.startsWith('HTTP '))) {
        this.metrics.failedRequests += 1;
      }
      throw err;
    }
  }

  async fetchRoutes(): Promise<TransitRoute[]> {
    const data = await this.requestJson<{ routes: TransitRoute[] }>('/api/routes');
    return data.routes;
  }

  async fetchVehicles(): Promise<{ seq: number; vehicles: Vehicle[] }> {
    return this.requestJson<{ seq: number; vehicles: Vehicle[] }>('/api/vehicles');
  }

  async fetchAlerts(): Promise<{ seq: number; alerts: TransitAlert[] }> {
    return this.requestJson<{ seq: number; alerts: TransitAlert[] }>('/api/alerts');
  }

  async fetchAnalytics(): Promise<CorridorAnalytics> {
    return this.requestJson<CorridorAnalytics>('/api/analytics');
  }

  async fetchIncidents(): Promise<IncidentReport[]> {
    const data = await this.requestJson<{ incidents: IncidentReport[] }>('/api/incidents');
    return data.incidents;
  }

  async fetchCameraFrame(routeId: string): Promise<{ svg: string; bytes: number }> {
    this.metrics.totalRequests += 1;
    const t0 = performance.now();
    try {
      const res = await fetch(`/media/cam/${encodeURIComponent(routeId)}/high?t=${Date.now()}`, {
        headers: { 'X-Chaos-Session': this.chaosSessionId },
      });
      const rtt = Math.round(performance.now() - t0);
      this.metrics.lastRttMs = rtt;
      this.latenciesMs.push(rtt);
      if (!res.ok) {
        this.metrics.failedRequests += 1;
        throw new Error(`HTTP ${res.status}`);
      }
      const svg = await res.text();
      const bytes = new TextEncoder().encode(svg).byteLength;
      this.metrics.bytesTransferred += bytes;
      return { svg, bytes };
    } catch (err) {
      if (!(err instanceof Error && err.message.startsWith('HTTP '))) {
        this.metrics.failedRequests += 1;
      }
      throw err;
    }
  }

  async submitIncident(input: {
    title: string;
    routeId: string;
    severity: AlertSeverity;
    description: string;
  }): Promise<IncidentReport> {
    try {
      const data = await this.requestJson<{ incident: IncidentReport }>('/api/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      return data.incident;
    } catch (err) {
      this.metrics.lostActions += 1;
      throw err;
    }
  }
}
