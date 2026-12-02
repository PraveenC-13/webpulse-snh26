import { describe, expect, it } from 'vitest';
import {
  NetworkMonitor,
  readNavigatorConnectionHint,
  runPingProbe,
  runThroughputProbe,
} from '../src/index.js';

describe('NetworkMonitor multi-signal aggregation', () => {
  it('gracefully falls back when navigator.connection is absent', () => {
    const hint = readNavigatorConnectionHint();
    expect(hint).toBeNull();
  });

  it('collects active RTT, throughput, jitter, and lossRate from probes and passive outcomes', async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = async (input) => {
      callCount += 1;
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/probe')) {
        const bytes = new Uint8Array(16384);
        return new Response(bytes, { status: 200 });
      }
      if (callCount >= 4) {
        return new Response('drop', { status: 503 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const monitor = new NetworkMonitor({
      fetchFn: mockFetch,
      pingEveryTicks: 1,
      throughputEveryTicks: 1,
      maxSamples: 5,
    });

    const s1 = await monitor.tick();
    expect(s1.lossRate).toBe(0);
    expect(s1.throughputKbps).toBeGreaterThan(0);

    monitor.recordRequestOutcome({ ts: Date.now(), ok: true, rttMs: 120 });
    monitor.recordRequestOutcome({ ts: Date.now(), ok: true, rttMs: 360 });
    const s2 = await monitor.tick();
    expect(s2.jitterMs).toBeGreaterThan(0);

    // Next ticks fail -> lossRate > 0
    const s3 = await monitor.tick();
    expect(s3.lossRate).toBeGreaterThan(0);
    expect(monitor.getSamples().length).toBeLessThanOrEqual(5);
  });

  it('handles probe network exceptions cleanly', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error('ECONNREFUSED');
    };
    const ping = await runPingProbe('/api/ping', { fetchFn: failingFetch });
    const probe = await runThroughputProbe('/api/probe', { fetchFn: failingFetch });

    expect(ping.ok).toBe(false);
    expect(probe.ok).toBe(false);
    expect(probe.throughputKbps).toBe(0);
  });
});
