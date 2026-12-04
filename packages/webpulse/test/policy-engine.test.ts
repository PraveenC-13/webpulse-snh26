import { describe, expect, it } from 'vitest';
import {
  AdaptiveSyncController,
  MediaLadder,
  OfflineOutbox,
  PolicyEngine,
  PriorityRequestQueue,
  computeAnalyticsLocally,
  type NetworkSample,
  type Prediction,
} from '../src/index.js';

function sample(rttMs: number, lossRate = 0, online = true, throughputKbps = 15000): NetworkSample {
  return {
    ts: Date.now(),
    rttMs,
    throughputKbps,
    jitterMs: 10,
    lossRate,
    online,
    source: 'combined',
    connectionHint: null,
  };
}

function pred(p: number): Prediction {
  return {
    ts: Date.now(),
    pDegradation15s: p,
    confidence: 0.9,
    expectedRttMs: 200,
    horizonSec: 15,
    reasons: [],
  };
}

describe('PolicyEngine & Actuators', () => {
  it('escalates immediately and uses hysteresis when recovering', () => {
    const engine = new PolicyEngine({ recoveryCooldownTicks: 3 });
    expect(engine.getState()).toBe('GOOD');

    const warn = engine.evaluate(sample(140), pred(0.65));
    expect(warn.decision.state).toBe('WARNING');
    expect(warn.decision.prefetchCritical).toBe(true);
    expect(warn.decision.computeLocation).toBe('local-worker');

    const off = engine.evaluate(sample(2000, 1, false), pred(0.99));
    expect(off.decision.state).toBe('OFFLINE');
    expect(off.decision.mediaQuality).toBe('poster');

    // Requires 3 consecutive healthy ticks per step-down
    engine.evaluate(sample(35), pred(0.1));
    expect(engine.getState()).toBe('OFFLINE');
    engine.evaluate(sample(35), pred(0.1));
    expect(engine.getState()).toBe('OFFLINE');
    engine.evaluate(sample(35), pred(0.1));
    expect(engine.getState()).toBe('DEGRADED');
  });

  it('defers background requests when degraded and flushes on recovery', async () => {
    const queue = new PriorityRequestQueue();
    queue.setDeferBackground(true);

    let bgRan = false;
    const bgPromise = queue.enqueue('background', async () => {
      bgRan = true;
      return 'done';
    });

    expect(bgRan).toBe(false);
    expect(queue.getDeferredCount()).toBe(1);

    queue.setDeferBackground(false);
    await expect(bgPromise).resolves.toBe('done');
    expect(bgRan).toBe(true);
  });

  it('steps down media quality immediately and steps up conservatively', () => {
    const ladder = new MediaLadder();
    const engine = new PolicyEngine();
    const degraded = engine.evaluate(sample(600, 0.2), pred(0.9)).decision;
    expect(ladder.selectQuality(degraded, sample(600, 0.2))).toBe('low');

    const goodEngine = new PolicyEngine();
    const good = goodEngine.evaluate(sample(35, 0), pred(0.05)).decision;
    expect(ladder.selectQuality(good, sample(35, 0))).toBe('low');
    expect(ladder.selectQuality(good, sample(35, 0))).toBe('medium');
  });

  it('merges delta vehicle snapshots and computes analytics locally', () => {
    const sync = new AdaptiveSyncController();
    sync.applyVehicleSnapshot(10, [
      { id: 'v1', routeId: 'blue', status: 'ON_TIME', delaySec: 5, speedKmh: 45 },
      { id: 'v2', routeId: 'blue', status: 'DELAYED', delaySec: 70, speedKmh: 20 },
    ]);
    const merged = sync.applyVehicleSnapshot(12, [{ id: 'v2', status: 'ON_TIME', delaySec: 15 }]);
    expect(merged.find((v) => v.id === 'v2')?.status).toBe('ON_TIME');

    const analytics = computeAnalyticsLocally(merged as never, [{ id: 'blue', name: 'Blue' }]);
    expect(analytics.computedBy).toBe('local-worker');
    expect(analytics.onTimePct).toBe(100);
  });

  it('queues offline incidents with idempotency keys and replays on reconnect', async () => {
    let online = false;
    const sentKeys: string[] = [];

    const outbox = new OfflineOutbox<{ title: string }, { ok: boolean }>(async (item) => {
      if (!online) throw new Error('offline');
      sentKeys.push(item.idempotencyKey);
      return { ok: true };
    });

    const first = await outbox.enqueueAndTrySend('/api/incidents', { title: 'Outage test' });
    expect(first.delivered).toBe(false);
    expect(first.queued).toBe(true);
    expect(outbox.pendingCount()).toBe(1);

    online = true;
    const flushed = await outbox.flush();
    expect(flushed.flushed.length).toBe(1);
    expect(flushed.remaining).toBe(0);
    expect(sentKeys).toEqual([first.idempotencyKey]);
  });
});
