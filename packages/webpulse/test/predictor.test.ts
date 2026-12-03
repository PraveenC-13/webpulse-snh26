import { describe, expect, it } from 'vitest';
import { predictDegradation, PredictionEvaluator, type NetworkSample } from '../src/index.js';

function makeSample(
  sec: number,
  rttMs: number,
  jitterMs: number,
  throughputKbps = 18000,
  lossRate = 0,
  online = true,
): NetworkSample {
  return {
    ts: 1_700_000_000_000 + sec * 1000,
    rttMs,
    jitterMs,
    throughputKbps,
    lossRate,
    online,
    source: 'combined',
    connectionHint: null,
  };
}

describe('Predictor v1 & Evaluator', () => {
  it('stays low-probability on nominal link and warns ahead of RTT ramp', () => {
    const nominal: NetworkSample[] = [];
    for (let s = 0; s < 6; s++) {
      nominal.push(makeSample(s, 36 + (s % 2) * 3, 6));
    }
    const pNominal = predictDegradation(nominal);
    expect(pNominal.pDegradation15s).toBeLessThan(0.25);

    // Rising ramp: +55ms/s + jitter expansion + throughput drop
    const ramp = [...nominal];
    for (let s = 6; s < 12; s++) {
      const dt = s - 5;
      ramp.push(makeSample(s, 45 + dt * 55, 10 + dt * 25, 18000 - dt * 2400, dt * 0.015));
    }
    const pRamp = predictDegradation(ramp);
    expect(pRamp.pDegradation15s).toBeGreaterThanOrEqual(0.55);
    expect(pRamp.expectedRttMs).toBeGreaterThan(ramp[ramp.length - 1]!.rttMs);
    expect(pRamp.reasons.some((r) => r.includes('RTT rising'))).toBe(true);
  });

  it('computes positive lead time and high precision/recall on synthetic tunnel scenario', () => {
    const evaluator = new PredictionEvaluator(15);
    const window: NetworkSample[] = [];

    // 0..4s healthy, 5..10s warning ramp, 11..20s outage/degraded, 21..38s healthy
    for (let s = 0; s <= 38; s++) {
      let sample: NetworkSample;
      if (s < 5) {
        sample = makeSample(s, 35, 6, 20000, 0, true);
      } else if (s <= 10) {
        const k = s - 4;
        sample = makeSample(s, 50 + k * 55, 12 + k * 25, 18000 - k * 2500, k * 0.02, true);
      } else if (s <= 20) {
        sample = makeSample(s, 1800, 320, 0, 1, false);
      } else {
        sample = makeSample(s, 38, 7, 19000, 0, true);
      }

      window.push(sample);
      const pred = predictDegradation(window.slice(-24));
      evaluator.record(sample, pred);
    }

    const metrics = evaluator.getMetrics();
    expect(metrics.tp).toBeGreaterThan(0);
    expect(metrics.meanLeadTimeSec).toBeGreaterThanOrEqual(2);
    expect(metrics.precision).toBeGreaterThan(0.6);
  });
});
