export type PolicyState = 'GOOD' | 'WARNING' | 'DEGRADED' | 'OFFLINE';

export interface NetworkSample {
  ts: number;
  rttMs: number;
  throughputKbps: number;
  jitterMs: number;
  lossRate: number;
  source: 'active' | 'passive' | 'combined';
}

export interface Prediction {
  ts: number;
  pDegradation15s: number;
  confidence: number;
  expectedRttMs: number;
  horizonSec: number;
  reasons: string[];
}

export type MediaQuality = 'high' | 'medium' | 'low' | 'poster';
export type SyncMode = 'sse' | 'poll-delta' | 'offline-cache';
export type ComputeLocation = 'remote' | 'local-worker';

export interface PolicyDecision {
  state: PolicyState;
  syncIntervalMs: number;
  syncMode: SyncMode;
  mediaQuality: MediaQuality;
  payloadMode: 'full' | 'delta' | 'compact';
  cacheStrategy: 'network-first' | 'swr' | 'cache-first';
  computeLocation: ComputeLocation;
  prefetchCritical: boolean;
  deferBackground: boolean;
}
