import {
  AdaptiveSyncController,
  CacheStore,
  ComputeBridge,
  MediaLadder,
  NetworkMonitor,
  OfflineOutbox,
  PolicyEngine,
  PredictionEvaluator,
  PriorityRequestQueue,
  ServiceWorkerBridge,
  predictDegradation,
  type EvaluatorMetrics,
  type NetworkSample,
  type PolicyDecision,
  type PolicyState,
  type Prediction,
} from '@webpulse/core';
import type {
  AlertSeverity,
  ClientMetrics,
  CorridorAnalytics,
  IncidentReport,
  TransitAlert,
  TransitRoute,
  Vehicle,
} from './types';

export interface WebPulseTelemetrySnapshot {
  sample: NetworkSample | null;
  prediction: Prediction | null;
  decision: PolicyDecision;
  evaluator: EvaluatorMetrics;
  metrics: ClientMetrics;
  actionEvent?: { state: PolicyState; message: string };
}

export class WebPulseApiClient {
  private readonly chaosSessionId: string;
  private readonly monitor: NetworkMonitor;
  private readonly policy = new PolicyEngine({ recoveryCooldownTicks: 3 });
  private readonly evaluator = new PredictionEvaluator(15);
  private readonly queue = new PriorityRequestQueue();
  private readonly sync = new AdaptiveSyncController<Vehicle>();
  private readonly ladder = new MediaLadder();
  private readonly cache: CacheStore;
  private readonly compute = new ComputeBridge();
  private readonly sw = new ServiceWorkerBridge();
  private readonly outbox: OfflineOutbox<
    { title: string; routeId: string; severity: AlertSeverity; description: string },
    IncidentReport
  >;

  private cachedRoutes: TransitRoute[] = [];
  private latestSample: NetworkSample | null = null;
  private latestPrediction: Prediction | null = null;
  private latestDecision: PolicyDecision;
  private prefetchedWarning = false;
  private latenciesMs: number[] = [];

  private metrics: ClientMetrics = {
    totalRequests: 0,
    failedRequests: 0,
    bytesTransferred: 0,
    lostActions: 0,
    queuedActions: 0,
    lastRttMs: null,
  };

  constructor(chaosSessionId = 'default', options?: { sampleIntervalMs?: number }) {
    this.chaosSessionId = chaosSessionId;
    this.cache = new CacheStore(`wp-${chaosSessionId}`);
    const sampleIntervalMs = options?.sampleIntervalMs ?? 1000;
    this.latestDecision = this.policy.evaluate(
      {
        ts: Date.now(),
        rttMs: 35,
        throughputKbps: 18000,
        jitterMs: 6,
        lossRate: 0,
        online: true,
        source: 'active',
        connectionHint: null,
      },
      {
        ts: Date.now(),
        pDegradation15s: 0.1,
        confidence: 0.5,
        expectedRttMs: 35,
        horizonSec: 15,
        reasons: ['Initializing'],
      },
    ).decision;

    this.outbox = new OfflineOutbox(async (item) => {
      const data = await this.rawFetchJson<{ incident: IncidentReport }>(item.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...item.payload,
          idempotencyKey: item.idempotencyKey,
        }),
      });
      return data.incident;
    });

    this.monitor = new NetworkMonitor({
      sampleIntervalMs,
      pingEveryTicks: sampleIntervalMs < 800 ? 1 : 2,
      throughputEveryTicks: sampleIntervalMs < 800 ? 6 : 8,
      getHeaders: () => ({ 'X-Chaos-Session': this.chaosSessionId }),
    });
  }

  start(onTick: (snap: WebPulseTelemetrySnapshot) => void): () => void {
    void this.sw.register('/sw.js');
    void this.outbox.hydrate().then(() => {
      this.metrics.queuedActions = this.outbox.pendingCount();
    });

    const onOnline = () => {
      void this.flushOutbox();
    };
    window.addEventListener('online', onOnline);

    const unsub = this.monitor.onSample((sample) => {
      const samples = this.monitor.getSamples();
      const prediction = predictDegradation(samples);
      this.evaluator.record(sample, prediction);
      const { decision, transitioned, previousState } = this.policy.evaluate(sample, prediction);

      this.latestSample = sample;
      this.latestPrediction = prediction;
      this.latestDecision = decision;

      this.queue.setDeferBackground(decision.deferBackground);
      this.ladder.selectQuality(decision, sample);

      if (decision.prefetchCritical && !this.prefetchedWarning) {
        this.prefetchedWarning = true;
        void this.sw.prefetchCritical(
          [
            '/api/routes',
            '/api/vehicles?compact=1',
            '/media/cam/blue-express/poster',
            '/media/cam/red-corridor/poster',
          ],
          this.chaosSessionId,
        );
      } else if (decision.state === 'GOOD') {
        this.prefetchedWarning = false;
      }

      if (
        (decision.state === 'GOOD' || decision.state === 'WARNING' || sample.online) &&
        this.outbox.pendingCount() > 0
      ) {
        void this.flushOutbox();
      }

      this.metrics.queuedActions = this.outbox.pendingCount();

      let actionEvent: { state: PolicyState; message: string } | undefined;
      if (transitioned) {
        actionEvent = {
          state: decision.state,
          message:
            decision.state === 'WARNING'
              ? `Prefetch + delta-sync + worker compute (${previousState} -> WARNING)`
              : decision.state === 'DEGRADED'
                ? `Cache-first + compact payload + low media (${previousState} -> DEGRADED)`
                : decision.state === 'OFFLINE'
                  ? `Offline cache + poster media + outbox guard`
                  : `Recovered -> SSE + remote compute`,
        };
      }

      onTick({
        sample,
        prediction,
        decision,
        evaluator: this.evaluator.getMetrics(),
        metrics: this.getMetrics(),
        actionEvent,
      });
    });

    this.monitor.start();

    return () => {
      window.removeEventListener('online', onOnline);
      unsub();
      this.monitor.stop();
      this.compute.dispose();
    };
  }

  getDecision(): PolicyDecision {
    return this.latestDecision;
  }

  getMetrics(): ClientMetrics {
    return { ...this.metrics };
  }

  getBenchStats(): {
    totalRequests: number;
    failedRequests: number;
    bytesTransferred: number;
    lostActions: number;
    p95LatencyMs: number;
    precision: number;
    recall: number;
    meanLeadTimeSec: number;
  } {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    const ev = this.evaluator.getMetrics();
    return {
      totalRequests: this.metrics.totalRequests,
      failedRequests: this.metrics.failedRequests,
      bytesTransferred: this.metrics.bytesTransferred,
      lostActions: this.metrics.lostActions,
      p95LatencyMs: sorted.length > 0 ? (sorted[idx] ?? 0) : 0,
      precision: ev.precision,
      recall: ev.recall,
      meanLeadTimeSec: ev.meanLeadTimeSec,
    };
  }

  private async rawFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
    this.metrics.totalRequests += 1;
    const t0 = performance.now();
    try {
      const headers = new Headers(init?.headers);
      headers.set('X-Chaos-Session', this.chaosSessionId);
      headers.set('X-WebPulse-SW', '1');
      headers.set('X-WebPulse-Cache', this.latestDecision.cacheStrategy);
      const res = await fetch(url, { ...init, headers });
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      this.metrics.lastRttMs = rtt;
      this.latenciesMs.push(rtt);
      this.monitor.recordRequestOutcome({ ts: Date.now(), ok: res.ok, rttMs: rtt });

      if (!res.ok) {
        this.metrics.failedRequests += 1;
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      this.metrics.bytesTransferred += new TextEncoder().encode(text).byteLength;
      return JSON.parse(text) as T;
    } catch (err) {
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      this.latenciesMs.push(rtt);
      this.monitor.recordRequestOutcome({ ts: Date.now(), ok: false, rttMs: rtt });
      if (!(err instanceof Error && err.message.startsWith('HTTP '))) {
        this.metrics.failedRequests += 1;
      }
      throw err;
    }
  }

  async fetchRoutes(): Promise<TransitRoute[]> {
    const cached = await this.cache.get<TransitRoute[]>('routes');
    if (cached && this.latestDecision.cacheStrategy === 'cache-first') {
      this.cachedRoutes = cached.value;
      return cached.value;
    }

    try {
      const data = await this.queue.enqueue(
        'critical',
        () => this.rawFetchJson<{ routes: TransitRoute[] }>('/api/routes'),
        { dedupeKey: 'routes', retries: 2 },
      );
      this.cachedRoutes = data.routes;
      await this.cache.set('routes', data.routes);
      return data.routes;
    } catch (err) {
      if (cached) {
        this.cachedRoutes = cached.value;
        return cached.value;
      }
      throw err;
    }
  }

  async fetchVehicles(): Promise<{ seq: number; vehicles: Vehicle[] }> {
    const cached = await this.cache.get<{ seq: number; vehicles: Vehicle[] }>('vehicles');
    if (this.latestDecision.syncMode === 'offline-cache' && cached) {
      return cached.value;
    }

    const path = this.sync.buildVehiclesPath(this.latestDecision);
    try {
      const data = await this.queue.enqueue(
        'normal',
        () =>
          this.rawFetchJson<{
            seq: number;
            vehicles: Array<Partial<Vehicle> & { id: string }>;
          }>(path),
        { dedupeKey: path, retries: 0 },
      );
      const merged = this.sync.applyVehicleSnapshot(data.seq, data.vehicles);
      const snapshot = { seq: data.seq, vehicles: merged };
      await this.cache.set('vehicles', snapshot);
      return snapshot;
    } catch (err) {
      if (cached) return cached.value;
      throw err;
    }
  }

  async fetchAlerts(): Promise<{ seq: number; alerts: TransitAlert[] }> {
    const cached = await this.cache.get<{ seq: number; alerts: TransitAlert[] }>('alerts');
    if (this.latestDecision.syncMode === 'offline-cache' && cached) {
      return cached.value;
    }

    const path = this.sync.buildAlertsPath(this.latestDecision);
    try {
      const data = await this.queue.enqueue(
        'normal',
        () => this.rawFetchJson<{ seq: number; alerts: TransitAlert[] }>(path),
        { dedupeKey: path, retries: 0 },
      );
      if (path.includes('sinceSeq=') && cached) {
        const merged = [...data.alerts, ...cached.value.alerts].slice(0, 30);
        const deduped = Array.from(new Map(merged.map((a) => [a.id, a])).values());
        const next = { seq: data.seq, alerts: deduped };
        await this.cache.set('alerts', next);
        return next;
      }
      await this.cache.set('alerts', data);
      return data;
    } catch (err) {
      if (cached) return cached.value;
      throw err;
    }
  }

  async fetchAnalytics(): Promise<CorridorAnalytics> {
    if (this.latestDecision.computeLocation === 'local-worker') {
      const vehicles = this.sync.getCachedVehicles();
      if (vehicles.length > 0 && this.cachedRoutes.length > 0) {
        return this.compute.computeAnalytics(vehicles, this.cachedRoutes);
      }
    }

    const cached = await this.cache.get<CorridorAnalytics>('analytics');
    try {
      const data = await this.queue.enqueue(
        'normal',
        () => this.rawFetchJson<CorridorAnalytics>('/api/analytics'),
        { dedupeKey: 'analytics', retries: 0 },
      );
      await this.cache.set('analytics', data);
      return data;
    } catch (err) {
      const vehicles = this.sync.getCachedVehicles();
      if (vehicles.length > 0 && this.cachedRoutes.length > 0) {
        return this.compute.computeAnalytics(vehicles, this.cachedRoutes);
      }
      if (cached) return cached.value;
      throw err;
    }
  }

  async fetchIncidents(): Promise<IncidentReport[]> {
    const cached = await this.cache.get<IncidentReport[]>('incidents');
    if (this.latestDecision.syncMode === 'offline-cache' && cached) {
      return cached.value;
    }
    try {
      const data = await this.rawFetchJson<{ incidents: IncidentReport[] }>('/api/incidents');
      await this.cache.set('incidents', data.incidents);
      return data.incidents;
    } catch (err) {
      if (cached) return cached.value;
      throw err;
    }
  }

  async fetchCameraFrame(
    routeId: string,
  ): Promise<{ svg: string; bytes: number; quality: string }> {
    const quality = this.ladder.selectQuality(this.latestDecision, this.latestSample);
    const cacheKey = `media:${routeId}:${quality}`;
    const fallbackPosterKey = `media:${routeId}:poster`;

    if (this.latestDecision.cacheStrategy === 'cache-first') {
      const cached =
        (await this.cache.get<{ svg: string; bytes: number }>(cacheKey)) ??
        (await this.cache.get<{ svg: string; bytes: number }>(fallbackPosterKey));
      if (cached) {
        return { ...cached.value, quality: `${quality} (cached)` };
      }
    }

    this.metrics.totalRequests += 1;
    const t0 = performance.now();
    try {
      const res = await fetch(
        `/media/cam/${encodeURIComponent(routeId)}/${quality}?t=${Date.now()}`,
        {
          headers: {
            'X-Chaos-Session': this.chaosSessionId,
            'X-WebPulse-SW': '1',
            'X-WebPulse-Cache': this.latestDecision.cacheStrategy,
          },
        },
      );
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      this.metrics.lastRttMs = rtt;
      this.latenciesMs.push(rtt);
      this.monitor.recordRequestOutcome({ ts: Date.now(), ok: res.ok, rttMs: rtt });

      if (!res.ok) {
        this.metrics.failedRequests += 1;
        throw new Error(`HTTP ${res.status}`);
      }
      const svg = await res.text();
      const bytes = new TextEncoder().encode(svg).byteLength;
      this.metrics.bytesTransferred += bytes;
      await this.cache.set(cacheKey, { svg, bytes });
      return { svg, bytes, quality };
    } catch (err) {
      this.monitor.recordRequestOutcome({
        ts: Date.now(),
        ok: false,
        rttMs: Math.max(1, Math.round(performance.now() - t0)),
      });
      const cached =
        (await this.cache.get<{ svg: string; bytes: number }>(cacheKey)) ??
        (await this.cache.get<{ svg: string; bytes: number }>(fallbackPosterKey));
      if (cached) {
        return { ...cached.value, quality: `${quality} (cached)` };
      }
      throw err;
    }
  }

  async submitIncident(input: {
    title: string;
    routeId: string;
    severity: AlertSeverity;
    description: string;
  }): Promise<{ incident: IncidentReport; queued: boolean }> {
    const preferQueue = this.latestDecision.state === 'OFFLINE';
    const res = await this.outbox.enqueueAndTrySend('/api/incidents', input, preferQueue);
    this.metrics.queuedActions = this.outbox.pendingCount();

    if (res.delivered && res.result) {
      return { incident: res.result, queued: false };
    }

    const optimistic: IncidentReport = {
      id: `queued-${res.idempotencyKey.slice(0, 8)}`,
      idempotencyKey: res.idempotencyKey,
      title: input.title,
      routeId: input.routeId,
      severity: input.severity,
      description: input.description,
      ts: Date.now(),
      status: 'QUEUED_OUTBOX',
    };
    return { incident: optimistic, queued: true };
  }

  async flushOutbox(): Promise<IncidentReport[]> {
    const res = await this.outbox.flush();
    this.metrics.queuedActions = res.remaining;
    return res.flushed.map((f) => f.result);
  }
}
