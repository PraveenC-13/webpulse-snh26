import type { NetworkSample, PolicyDecision, PolicyState, Prediction } from '../types.js';

export interface PolicyEngineOptions {
  warnThreshold?: number;
  degradeThreshold?: number;
  rttDegradeMs?: number;
  lossDegradeRate?: number;
  recoveryCooldownTicks?: number;
}

const STATE_RANK: Record<PolicyState, number> = {
  GOOD: 0,
  WARNING: 1,
  DEGRADED: 2,
  OFFLINE: 3,
};

export function mapStateToDecision(state: PolicyState): PolicyDecision {
  switch (state) {
    case 'GOOD':
      return {
        state,
        syncIntervalMs: 1000,
        syncMode: 'sse',
        mediaQuality: 'high',
        payloadMode: 'full',
        cacheStrategy: 'network-first',
        computeLocation: 'remote',
        prefetchCritical: false,
        deferBackground: false,
      };
    case 'WARNING':
      return {
        state,
        syncIntervalMs: 2500,
        syncMode: 'poll-delta',
        mediaQuality: 'medium',
        payloadMode: 'delta',
        cacheStrategy: 'swr',
        computeLocation: 'local-worker',
        prefetchCritical: true,
        deferBackground: true,
      };
    case 'DEGRADED':
      return {
        state,
        syncIntervalMs: 5000,
        syncMode: 'poll-delta',
        mediaQuality: 'low',
        payloadMode: 'compact',
        cacheStrategy: 'cache-first',
        computeLocation: 'local-worker',
        prefetchCritical: false,
        deferBackground: true,
      };
    case 'OFFLINE':
      return {
        state,
        syncIntervalMs: 0,
        syncMode: 'offline-cache',
        mediaQuality: 'poster',
        payloadMode: 'compact',
        cacheStrategy: 'cache-first',
        computeLocation: 'local-worker',
        prefetchCritical: false,
        deferBackground: true,
      };
  }
}

export class PolicyEngine {
  private currentState: PolicyState = 'GOOD';
  private recoveryStreak = 0;
  private readonly warnThreshold: number;
  private readonly degradeThreshold: number;
  private readonly rttDegradeMs: number;
  private readonly lossDegradeRate: number;
  private readonly recoveryCooldownTicks: number;

  constructor(options?: PolicyEngineOptions) {
    this.warnThreshold = options?.warnThreshold ?? 0.55;
    this.degradeThreshold = options?.degradeThreshold ?? 0.85;
    this.rttDegradeMs = options?.rttDegradeMs ?? 420;
    this.lossDegradeRate = options?.lossDegradeRate ?? 0.15;
    this.recoveryCooldownTicks = options?.recoveryCooldownTicks ?? 3;
  }

  getState(): PolicyState {
    return this.currentState;
  }

  evaluate(
    sample: NetworkSample,
    prediction: Prediction,
  ): {
    decision: PolicyDecision;
    transitioned: boolean;
    previousState: PolicyState;
  } {
    const rawTarget = this.classifyRawTarget(sample, prediction);
    const previousState = this.currentState;

    if (STATE_RANK[rawTarget] > STATE_RANK[this.currentState]) {
      // Escalate immediately so proactive actuators engage without delay
      this.currentState = rawTarget;
      this.recoveryStreak = 0;
    } else if (STATE_RANK[rawTarget] < STATE_RANK[this.currentState]) {
      // Hysteresis: require consecutive healthy/improved ticks before stepping down
      this.recoveryStreak += 1;
      if (this.recoveryStreak >= this.recoveryCooldownTicks) {
        const currentRank = STATE_RANK[this.currentState];
        const stepDownOrder: PolicyState[] = ['GOOD', 'WARNING', 'DEGRADED', 'OFFLINE'];
        const nextRank = Math.max(STATE_RANK[rawTarget], currentRank - 1);
        this.currentState = stepDownOrder[nextRank] ?? rawTarget;
        this.recoveryStreak = 0;
      }
    } else {
      this.recoveryStreak = 0;
    }

    return {
      decision: mapStateToDecision(this.currentState),
      transitioned: this.currentState !== previousState,
      previousState,
    };
  }

  private classifyRawTarget(sample: NetworkSample, prediction: Prediction): PolicyState {
    if (!sample.online || sample.lossRate >= 0.85) {
      return 'OFFLINE';
    }
    if (
      sample.rttMs >= this.rttDegradeMs ||
      sample.lossRate >= this.lossDegradeRate ||
      prediction.pDegradation15s >= this.degradeThreshold
    ) {
      return 'DEGRADED';
    }
    if (prediction.pDegradation15s >= this.warnThreshold) {
      return 'WARNING';
    }
    return 'GOOD';
  }
}
