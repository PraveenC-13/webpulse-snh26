import { hashStringSeed, SeededRng } from './prng.js';
import {
  CHAOS_PROFILES,
  type ChaosCondition,
  type ChaosProfileId,
} from './profiles.js';

export interface ManualChaosOverride {
  rttMs: number;
  jitterMs: number;
  bandwidthKbps: number;
  lossRate: number;
  outage: boolean;
}

interface ChaosSession {
  sessionId: string;
  profileId: ChaosProfileId | 'manual' | null;
  seed: number;
  startedAt: number;
  timeScale: number;
  loop: boolean;
  rng: SeededRng;
  manualOverride?: ManualChaosOverride;
}

export interface ChaosSessionStatus {
  sessionId: string;
  active: boolean;
  profileId: ChaosProfileId | 'healthy' | 'manual';
  seed: number;
  timeScale: number;
  loop: boolean;
  condition: ChaosCondition;
}

const HEALTHY_BASELINE: ChaosCondition = {
  profileId: 'healthy',
  phase: 'healthy',
  elapsedSec: 0,
  durationSec: 0,
  rttMs: 32,
  jitterMs: 5,
  bandwidthKbps: 25000,
  lossRate: 0,
  outage: false,
};

export class ChaosEngine {
  private sessions = new Map<string, ChaosSession>();

  private getOrCreate(sessionId: string): ChaosSession {
    const clean = sessionId.trim() || 'default';
    let session = this.sessions.get(clean);
    if (!session) {
      session = {
        sessionId: clean,
        profileId: null,
        seed: 1337,
        startedAt: Date.now(),
        timeScale: 1,
        loop: false,
        rng: new SeededRng(1337 ^ hashStringSeed(clean)),
      };
      this.sessions.set(clean, session);
    }
    return session;
  }

  startProfile(
    sessionId: string,
    profileId: ChaosProfileId,
    opts?: { seed?: number; timeScale?: number; loop?: boolean; nowMs?: number },
  ): ChaosSessionStatus {
    const clean = sessionId.trim() || 'default';
    const seed = opts?.seed ?? 1337;
    const timeScale = Math.min(10, Math.max(0.25, opts?.timeScale ?? 1));
    const loop = opts?.loop ?? false;
    const nowMs = opts?.nowMs ?? Date.now();

    const session: ChaosSession = {
      sessionId: clean,
      profileId,
      seed,
      startedAt: nowMs,
      timeScale,
      loop,
      rng: new SeededRng(seed),
    };
    this.sessions.set(clean, session);
    return this.getStatus(clean, nowMs);
  }

  setManualOverride(
    sessionId: string,
    override: ManualChaosOverride,
    seed = 1337,
  ): ChaosSessionStatus {
    const clean = sessionId.trim() || 'default';
    const session: ChaosSession = {
      sessionId: clean,
      profileId: 'manual',
      seed,
      startedAt: Date.now(),
      timeScale: 1,
      loop: false,
      rng: new SeededRng(seed),
      manualOverride: override,
    };
    this.sessions.set(clean, session);
    return this.getStatus(clean);
  }

  stop(sessionId: string): ChaosSessionStatus {
    const clean = sessionId.trim() || 'default';
    this.sessions.delete(clean);
    return this.getStatus(clean);
  }

  evaluateCondition(sessionId: string, nowMs = Date.now()): ChaosCondition {
    const session = this.sessions.get(sessionId.trim() || 'default');
    if (!session || !session.profileId) {
      return { ...HEALTHY_BASELINE };
    }

    if (session.profileId === 'manual' && session.manualOverride) {
      return {
        profileId: 'manual',
        phase: session.manualOverride.outage ? 'manual-outage' : 'manual-override',
        elapsedSec: Math.round(((nowMs - session.startedAt) / 1000) * 10) / 10,
        durationSec: 0,
        ...session.manualOverride,
      };
    }

    const profile = CHAOS_PROFILES[session.profileId as ChaosProfileId];
    if (!profile) {
      return { ...HEALTHY_BASELINE };
    }

    const rawElapsed = Math.max(0, ((nowMs - session.startedAt) / 1000) * session.timeScale);
    if (!session.loop && rawElapsed >= profile.durationSec) {
      session.profileId = null;
      return { ...HEALTHY_BASELINE };
    }

    const elapsedSec = session.loop ? rawElapsed % profile.durationSec : rawElapsed;
    const evaluated = profile.evaluate(elapsedSec);
    return {
      profileId: profile.id,
      elapsedSec: Math.round(elapsedSec * 10) / 10,
      durationSec: profile.durationSec,
      ...evaluated,
    };
  }

  sampleRequestDecision(
    sessionId: string,
    nowMs = Date.now(),
  ): { condition: ChaosCondition; shouldDrop: boolean; delayMs: number } {
    const session = this.getOrCreate(sessionId);
    const condition = this.evaluateCondition(sessionId, nowMs);

    if (condition.outage) {
      return { condition, shouldDrop: true, delayMs: 90 };
    }

    const dropRoll = session.rng.next();
    if (condition.lossRate > 0 && dropRoll < condition.lossRate) {
      return { condition, shouldDrop: true, delayMs: 80 };
    }

    const jitterDelta = Math.round(session.rng.nextSignedTriangular() * condition.jitterMs);
    // Subtract ~2ms loopback overhead guard; keep delay non-negative
    const delayMs = Math.max(0, condition.rttMs + jitterDelta);
    return { condition, shouldDrop: false, delayMs };
  }

  getStatus(sessionId: string, nowMs = Date.now()): ChaosSessionStatus {
    const clean = sessionId.trim() || 'default';
    const session = this.sessions.get(clean);
    const condition = this.evaluateCondition(clean, nowMs);
    return {
      sessionId: clean,
      active: condition.profileId !== 'healthy',
      profileId: condition.profileId,
      seed: session?.seed ?? 1337,
      timeScale: session?.timeScale ?? 1,
      loop: session?.loop ?? false,
      condition,
    };
  }
}
