import {
  PassiveSignalCollector,
  readNavigatorConnectionHint,
  type RequestOutcome,
} from './passive.js';
import { runPingProbe, runThroughputProbe, type FetchLike } from './probes.js';
import type { NetworkSample } from '../types.js';

export interface MonitorOptions {
  pingUrl?: string;
  probeUrl?: string;
  sampleIntervalMs?: number;
  pingEveryTicks?: number;
  throughputEveryTicks?: number;
  maxSamples?: number;
  fetchFn?: FetchLike;
  getHeaders?: () => Record<string, string>;
}

type SampleListener = (sample: NetworkSample) => void;

function computeStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.round(Math.sqrt(variance));
}

export class NetworkMonitor {
  private readonly pingUrl: string;
  private readonly probeUrl: string;
  private readonly sampleIntervalMs: number;
  private readonly pingEveryTicks: number;
  private readonly throughputEveryTicks: number;
  private readonly maxSamples: number;
  private readonly fetchFn?: FetchLike;
  private readonly getHeaders?: () => Record<string, string>;
  private readonly passive = new PassiveSignalCollector();

  private samples: NetworkSample[] = [];
  private listeners = new Set<SampleListener>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private tickCount = 0;
  private lastActiveRttMs = 35;
  private lastThroughputKbps = 15000;
  private activeProbeFailureStreak = 0;

  constructor(options?: MonitorOptions) {
    this.pingUrl = options?.pingUrl ?? '/api/ping';
    this.probeUrl = options?.probeUrl ?? '/api/probe?bytes=4096';
    this.sampleIntervalMs = options?.sampleIntervalMs ?? 1000;
    this.pingEveryTicks = options?.pingEveryTicks ?? 2;
    this.throughputEveryTicks = options?.throughputEveryTicks ?? 8;
    this.maxSamples = options?.maxSamples ?? 120;
    this.fetchFn = options?.fetchFn;
    this.getHeaders = options?.getHeaders;
  }

  start(): void {
    if (this.timer) return;
    this.passive.start();
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.sampleIntervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.passive.stop();
  }

  onSample(listener: SampleListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  recordRequestOutcome(outcome: RequestOutcome): void {
    this.passive.recordOutcome(outcome);
  }

  getSamples(): NetworkSample[] {
    return [...this.samples];
  }

  getLatestSample(): NetworkSample | null {
    return this.samples[this.samples.length - 1] ?? null;
  }

  async tick(): Promise<NetworkSample> {
    const tickIdx = this.tickCount;
    this.tickCount += 1;
    const headers = this.getHeaders?.();

    let ranActivePing = false;
    let ranPassiveObserved = false;

    if (tickIdx % this.pingEveryTicks === 0 || this.activeProbeFailureStreak > 0) {
      ranActivePing = true;
      const ping = await runPingProbe(this.pingUrl, {
        fetchFn: this.fetchFn,
        headers,
      });
      this.passive.recordOutcome({
        ts: ping.ts,
        ok: ping.ok,
        rttMs: ping.rttMs,
      });
      if (ping.ok) {
        this.lastActiveRttMs = ping.rttMs;
        this.activeProbeFailureStreak = 0;
      } else {
        this.activeProbeFailureStreak += 1;
        this.lastActiveRttMs = Math.max(this.lastActiveRttMs, ping.rttMs);
      }
    }

    if (tickIdx % this.throughputEveryTicks === 0 && this.activeProbeFailureStreak === 0) {
      const probe = await runThroughputProbe(this.probeUrl, {
        fetchFn: this.fetchFn,
        headers,
      });
      if (probe.ok && probe.throughputKbps > 0) {
        this.lastThroughputKbps = probe.throughputKbps;
      } else if (!probe.ok) {
        this.lastThroughputKbps = Math.round(this.lastThroughputKbps * 0.4);
      }
    }

    const now = Date.now();
    const outcomes = this.passive.getRecentOutcomes(now);
    const passiveRecent = outcomes.filter((o) => now - o.ts <= 5000);
    if (passiveRecent.length > 0) {
      ranPassiveObserved = true;
    }

    const rttValues = outcomes.map((o) => o.rttMs);
    const blendedRtt =
      passiveRecent.length > 0
        ? Math.round(
            0.55 * this.lastActiveRttMs +
              0.45 * (passiveRecent.reduce((acc, o) => acc + o.rttMs, 0) / passiveRecent.length),
          )
        : this.lastActiveRttMs;

    const jitterMs = computeStdDev(rttValues.slice(-10));
    const failedCount = outcomes.filter((o) => !o.ok).length;
    const lossRate =
      outcomes.length > 0 ? Math.round((failedCount / outcomes.length) * 1000) / 1000 : 0;

    const hint = readNavigatorConnectionHint();
    const browserOnline = this.passive.isOnline();
    const effectiveOnline = browserOnline && this.activeProbeFailureStreak < 3;

    const throughputKbps =
      this.lastThroughputKbps > 0
        ? this.lastThroughputKbps
        : hint?.downlinkMbps
          ? Math.round(hint.downlinkMbps * 1000)
          : 0;

    const source: NetworkSample['source'] =
      ranActivePing && ranPassiveObserved ? 'combined' : ranActivePing ? 'active' : 'passive';

    const sample: NetworkSample = {
      ts: now,
      rttMs: blendedRtt,
      throughputKbps,
      jitterMs,
      lossRate,
      online: effectiveOnline,
      source,
      connectionHint: hint,
    };

    this.pushSample(sample);
    return sample;
  }

  pushSample(sample: NetworkSample): void {
    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
    for (const listener of this.listeners) {
      listener(sample);
    }
  }
}

export { readNavigatorConnectionHint } from './passive.js';
export { runPingProbe, runThroughputProbe } from './probes.js';
