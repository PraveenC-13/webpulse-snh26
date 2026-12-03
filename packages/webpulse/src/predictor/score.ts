import type { NetworkSample, Prediction } from '../types.js';
import { extractFeatures, type PredictorFeatures } from './features.js';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function scoreFeatures(
  features: PredictorFeatures,
  ts = Date.now(),
  horizonSec = 15,
): Prediction {
  if (!features.online) {
    return {
      ts,
      pDegradation15s: 0.99,
      confidence: 0.96,
      expectedRttMs: 2500,
      horizonSec,
      reasons: ['Link offline or consecutive probe timeouts'],
    };
  }

  const rttElev = clamp01((features.rttEwmaMs - 75) / 360);
  const rttSlope = clamp01(features.rttSlopeMsPerSec / 55);
  const jitter = clamp01((features.jitterRatio - 1.4) / 4.2);
  const bwDrop = clamp01(features.throughputDropRatio / 0.75);
  const loss = clamp01(features.lossRate / 0.18);

  const weightedSum = 0.26 * rttElev + 0.34 * rttSlope + 0.2 * jitter + 0.12 * bwDrop + 0.3 * loss;

  const p = clamp01(sigmoid(-2.25 + 5.6 * weightedSum));
  const pRounded = Math.round(p * 1000) / 1000;

  const expectedRttMs = Math.round(
    Math.max(15, Math.min(3500, features.rttEwmaMs + Math.max(0, features.rttSlopeMsPerSec) * 8)),
  );

  const confidence =
    Math.round(Math.min(0.98, 0.45 + Math.min(1, features.sampleCount / 10) * 0.48) * 100) / 100;

  const reasons: string[] = [];
  if (features.rttSlopeMsPerSec >= 15) {
    reasons.push(`RTT rising +${Math.round(features.rttSlopeMsPerSec)} ms/s`);
  }
  if (features.jitterRatio >= 2.0) {
    reasons.push(`Jitter ${features.jitterRatio.toFixed(1)}x baseline`);
  }
  if (features.lossRate >= 0.05) {
    reasons.push(`Packet loss ${Math.round(features.lossRate * 100)}%`);
  }
  if (features.throughputDropRatio >= 0.35) {
    reasons.push(`Throughput down ${Math.round(features.throughputDropRatio * 100)}%`);
  }
  if (features.rttEwmaMs >= 160) {
    reasons.push(`Elevated EWMA RTT ${Math.round(features.rttEwmaMs)}ms`);
  }
  if (reasons.length === 0) {
    reasons.push('Link nominal across RTT, jitter, and throughput probes');
  }

  return {
    ts,
    pDegradation15s: pRounded,
    confidence,
    expectedRttMs,
    horizonSec,
    reasons,
  };
}

export function predictDegradation(samples: NetworkSample[]): Prediction {
  const ts = samples[samples.length - 1]?.ts ?? Date.now();
  const features = extractFeatures(samples);
  return scoreFeatures(features, ts, 15);
}
