import type { NetworkSample, Prediction } from '../types.js';

export interface EvaluatorMetrics {
  precision: number;
  recall: number;
  f1: number;
  meanLeadTimeSec: number;
  totalResolved: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

interface PendingPrediction {
  ts: number;
  warned: boolean;
  resolved: boolean;
  hitDegradedAtTs: number | null;
}

export function isSampleDegraded(sample: NetworkSample): boolean {
  return !sample.online || sample.rttMs >= 420 || sample.lossRate >= 0.15;
}

/**
 * Evaluates short-horizon predictions against observed ground truth within (t, t + horizonMs].
 * Also tracks episode warning lead time (seconds between first warning and degradation onset).
 */
export class PredictionEvaluator {
  private readonly horizonMs: number;
  private pending: PendingPrediction[] = [];
  private tp = 0;
  private fp = 0;
  private fn = 0;
  private tn = 0;

  private activeEpisodeWarningTs: number | null = null;
  private activeEpisodeDegraded = false;
  private leadTimesSec: number[] = [];

  constructor(horizonSec = 15) {
    this.horizonMs = horizonSec * 1000;
  }

  record(sample: NetworkSample, prediction: Prediction, warnThreshold = 0.55): void {
    const degradedNow = isSampleDegraded(sample);
    const warnedNow = prediction.pDegradation15s >= warnThreshold;

    // Episode lead-time tracking
    if (warnedNow && !degradedNow && this.activeEpisodeWarningTs === null) {
      this.activeEpisodeWarningTs = sample.ts;
    }
    if (degradedNow && !this.activeEpisodeDegraded) {
      this.activeEpisodeDegraded = true;
      if (this.activeEpisodeWarningTs !== null) {
        const leadSec = Math.max(0, (sample.ts - this.activeEpisodeWarningTs) / 1000);
        this.leadTimesSec.push(Math.round(leadSec * 10) / 10);
      } else {
        this.leadTimesSec.push(0);
      }
      this.activeEpisodeWarningTs = null;
    } else if (!degradedNow && !warnedNow) {
      this.activeEpisodeDegraded = false;
      this.activeEpisodeWarningTs = null;
    }

    // Update pending predictions within horizon
    for (const p of this.pending) {
      if (p.resolved) continue;
      if (sample.ts > p.ts && sample.ts <= p.ts + this.horizonMs && degradedNow) {
        p.hitDegradedAtTs = p.hitDegradedAtTs ?? sample.ts;
        if (p.warned) {
          this.tp += 1;
        } else {
          this.fn += 1;
        }
        p.resolved = true;
      } else if (sample.ts > p.ts + this.horizonMs) {
        if (p.warned) {
          this.fp += 1;
        } else {
          this.tn += 1;
        }
        p.resolved = true;
      }
    }

    this.pending = this.pending.filter((p) => !p.resolved);
    // Only evaluate non-degraded timestamps so we measure genuine advance forecasting
    if (!degradedNow) {
      this.pending.push({
        ts: sample.ts,
        warned: warnedNow,
        resolved: false,
        hitDegradedAtTs: null,
      });
    }
  }

  getMetrics(): EvaluatorMetrics {
    const precision = this.tp + this.fp > 0 ? this.tp / (this.tp + this.fp) : 1;
    const recall = this.tp + this.fn > 0 ? this.tp / (this.tp + this.fn) : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const meanLeadTimeSec =
      this.leadTimesSec.length > 0
        ? this.leadTimesSec.reduce((a, b) => a + b, 0) / this.leadTimesSec.length
        : 0;

    return {
      precision: Math.round(precision * 1000) / 1000,
      recall: Math.round(recall * 1000) / 1000,
      f1: Math.round(f1 * 1000) / 1000,
      meanLeadTimeSec: Math.round(meanLeadTimeSec * 10) / 10,
      totalResolved: this.tp + this.fp + this.fn + this.tn,
      tp: this.tp,
      fp: this.fp,
      fn: this.fn,
      tn: this.tn,
    };
  }
}
