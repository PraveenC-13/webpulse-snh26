import { describe, expect, it } from 'vitest';
import { ChaosEngine } from '../src/chaos/engine.js';
import { CHAOS_PROFILE_LIST } from '../src/chaos/profiles.js';

describe('ChaosEngine', () => {
  it('exposes all 5 scripted network degradation profiles', () => {
    const ids = CHAOS_PROFILE_LIST.map((p) => p.id);
    expect(ids).toEqual([
      'train-tunnel',
      'congested-wifi',
      'slow-3g-cliff',
      'flapping',
      'rural-fade',
    ]);
  });

  it('produces identical seeded decisions across runs with the same seed and timestamps', () => {
    const engineA = new ChaosEngine();
    const engineB = new ChaosEngine();
    const t0 = 1_700_000_000_000;

    engineA.startProfile('s1', 'congested-wifi', { seed: 42, nowMs: t0 });
    engineB.startProfile('s2', 'congested-wifi', { seed: 42, nowMs: t0 });

    const seqA = [0, 5000, 12000, 18000, 28000].map((dt) =>
      engineA.sampleRequestDecision('s1', t0 + dt),
    );
    const seqB = [0, 5000, 12000, 18000, 28000].map((dt) =>
      engineB.sampleRequestDecision('s2', t0 + dt),
    );

    expect(seqA).toEqual(seqB);
  });

  it('models train-tunnel warning ramp before sudden outage and recovery', () => {
    const engine = new ChaosEngine();
    const t0 = 1_700_000_000_000;
    engine.startProfile('tunnel-test', 'train-tunnel', { seed: 99, nowMs: t0 });

    const normal = engine.evaluateCondition('tunnel-test', t0 + 2_000);
    const warning = engine.evaluateCondition('tunnel-test', t0 + 9_000);
    const outage = engine.evaluateCondition('tunnel-test', t0 + 15_000);
    const recovered = engine.evaluateCondition('tunnel-test', t0 + 35_000);

    expect(normal.outage).toBe(false);
    expect(normal.rttMs).toBeLessThan(60);

    expect(warning.phase).toBe('approach-warning');
    expect(warning.rttMs).toBeGreaterThan(200);
    expect(warning.outage).toBe(false);

    expect(outage.outage).toBe(true);
    expect(outage.lossRate).toBe(1);

    expect(recovered.outage).toBe(false);
    expect(recovered.rttMs).toBeLessThan(120);
  });
});
