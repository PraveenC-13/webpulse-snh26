import type { NetworkSample } from '../types.js';

export interface PredictorFeatures {
  rttEwmaMs: number;
  rttSlopeMsPerSec: number;
  jitterRatio: number;
  throughputDropRatio: number;
  lossRate: number;
  online: boolean;
  sampleCount: number;
}

export function computeEwma(values: number[], alpha = 0.35): number {
  if (values.length === 0) return 0;
  let ewma = values[0]!;
  for (let i = 1; i < values.length; i++) {
    ewma = alpha * values[i]! + (1 - alpha) * ewma;
  }
  return ewma;
}

export function computeLinearSlopeMsPerSec(samples: NetworkSample[]): number {
  if (samples.length < 3) return 0;
  const window = samples.slice(-10);
  const t0 = window[0]!.ts;
  const xs = window.map((s) => (s.ts - t0) / 1000);
  const ys = window.map((s) => s.rttMs);

  const n = window.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - meanX;
    num += dx * (ys[i]! - meanY);
    den += dx * dx;
  }

  if (den <= 1e-6) return 0;
  return num / den;
}

export function extractFeatures(
  samples: NetworkSample[],
  options?: { baselineRttMs?: number; baselineJitterMs?: number },
): PredictorFeatures {
  if (samples.length === 0) {
    return {
      rttEwmaMs: options?.baselineRttMs ?? 35,
      rttSlopeMsPerSec: 0,
      jitterRatio: 1,
      throughputDropRatio: 0,
      lossRate: 0,
      online: true,
      sampleCount: 0,
    };
  }

  const latest = samples[samples.length - 1]!;
  const recent = samples.slice(-10);
  const rttEwmaMs = computeEwma(recent.map((s) => s.rttMs));
  const rttSlopeMsPerSec = computeLinearSlopeMsPerSec(recent);

  const baselineJitter = Math.max(6, options?.baselineJitterMs ?? 10);
  const jitterRatio = latest.jitterMs / baselineJitter;

  // Compare latest 3 samples throughput vs earlier baseline in window
  const earlier = samples.slice(-24, -4);
  const peakBaseline =
    earlier.length > 0
      ? Math.max(...earlier.map((s) => s.throughputKbps), 1000)
      : Math.max(latest.throughputKbps, 5000);
  const recentBw =
    samples.slice(-3).reduce((acc, s) => acc + s.throughputKbps, 0) / Math.min(3, samples.length);
  const throughputDropRatio =
    peakBaseline > 0 ? Math.max(0, Math.min(1, (peakBaseline - recentBw) / peakBaseline)) : 0;

  return {
    rttEwmaMs: Math.round(rttEwmaMs * 10) / 10,
    rttSlopeMsPerSec: Math.round(rttSlopeMsPerSec * 10) / 10,
    jitterRatio: Math.round(jitterRatio * 100) / 100,
    throughputDropRatio: Math.round(throughputDropRatio * 1000) / 1000,
    lossRate: latest.lossRate,
    online: latest.online,
    sampleCount: samples.length,
  };
}
