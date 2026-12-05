export type ChaosProfileId =
  'train-tunnel' | 'congested-wifi' | 'slow-3g-cliff' | 'flapping' | 'rural-fade';

export interface ChaosCondition {
  profileId: ChaosProfileId | 'healthy' | 'manual';
  phase: string;
  elapsedSec: number;
  durationSec: number;
  rttMs: number;
  jitterMs: number;
  bandwidthKbps: number;
  lossRate: number;
  outage: boolean;
}

export interface ChaosProfileMeta {
  id: ChaosProfileId;
  name: string;
  description: string;
  durationSec: number;
  evaluate: (
    elapsedSec: number,
  ) => Omit<ChaosCondition, 'profileId' | 'elapsedSec' | 'durationSec'>;
}

function lerp(a: number, b: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return a + (b - a) * clamped;
}

export const CHAOS_PROFILES: Record<ChaosProfileId, ChaosProfileMeta> = {
  'train-tunnel': {
    id: 'train-tunnel',
    name: 'Train Tunnel',
    description: 'Normal WAN -> 5s rising RTT/jitter ramp -> 18s full tunnel outage -> recovery',
    durationSec: 36,
    evaluate: (t) => {
      if (t < 5) {
        return {
          phase: 'normal',
          rttMs: 35,
          jitterMs: 6,
          bandwidthKbps: 25000,
          lossRate: 0,
          outage: false,
        };
      }
      if (t < 11) {
        const k = (t - 5) / 6;
        return {
          phase: 'approach-warning',
          rttMs: Math.round(lerp(45, 420, k)),
          jitterMs: Math.round(lerp(12, 160, k)),
          bandwidthKbps: Math.round(lerp(15000, 350, k)),
          lossRate: lerp(0, 0.14, k),
          outage: false,
        };
      }
      if (t < 29) {
        return {
          phase: 'tunnel-outage',
          rttMs: 2500,
          jitterMs: 400,
          bandwidthKbps: 0,
          lossRate: 1,
          outage: true,
        };
      }
      const rec = (t - 29) / 7;
      return {
        phase: 'tunnel-exit-recovery',
        rttMs: Math.round(lerp(320, 40, rec)),
        jitterMs: Math.round(lerp(90, 8, rec)),
        bandwidthKbps: Math.round(lerp(600, 22000, rec)),
        lossRate: lerp(0.08, 0, rec),
        outage: false,
      };
    },
  },

  'congested-wifi': {
    id: 'congested-wifi',
    name: 'Congested Wi-Fi',
    description: 'Rising jitter and bursty packet drops from channel contention',
    durationSec: 32,
    evaluate: (t) => {
      if (t < 4) {
        return {
          phase: 'normal',
          rttMs: 38,
          jitterMs: 8,
          bandwidthKbps: 20000,
          lossRate: 0,
          outage: false,
        };
      }
      if (t < 11) {
        const k = (t - 4) / 7;
        return {
          phase: 'contention-rising',
          rttMs: Math.round(lerp(45, 340, k)),
          jitterMs: Math.round(lerp(15, 280, k)),
          bandwidthKbps: Math.round(lerp(12000, 900, k)),
          lossRate: lerp(0.01, 0.12, k),
          outage: false,
        };
      }
      if (t < 26) {
        const wave = 0.5 + 0.5 * Math.sin((t - 11) * 1.4);
        return {
          phase: 'heavy-congestion',
          rttMs: Math.round(360 + wave * 340),
          jitterMs: Math.round(240 + wave * 260),
          bandwidthKbps: Math.round(650 - wave * 350),
          lossRate: 0.16 + wave * 0.14,
          outage: false,
        };
      }
      const rec = (t - 26) / 6;
      return {
        phase: 'recovery',
        rttMs: Math.round(lerp(240, 42, rec)),
        jitterMs: Math.round(lerp(110, 10, rec)),
        bandwidthKbps: Math.round(lerp(2000, 20000, rec)),
        lossRate: lerp(0.06, 0, rec),
        outage: false,
      };
    },
  },

  'slow-3g-cliff': {
    id: 'slow-3g-cliff',
    name: 'Slow 3G Cliff',
    description: 'Sharp bandwidth throttling down to 90 Kbps with elevated RTT',
    durationSec: 32,
    evaluate: (t) => {
      if (t < 4) {
        return {
          phase: '4g-baseline',
          rttMs: 42,
          jitterMs: 7,
          bandwidthKbps: 18000,
          lossRate: 0,
          outage: false,
        };
      }
      if (t < 10) {
        const k = (t - 4) / 6;
        return {
          phase: 'handover-warning',
          rttMs: Math.round(lerp(55, 480, k)),
          jitterMs: Math.round(lerp(14, 140, k)),
          bandwidthKbps: Math.round(lerp(8000, 220, k)),
          lossRate: lerp(0, 0.06, k),
          outage: false,
        };
      }
      if (t < 26) {
        return {
          phase: 'slow-3g-plateau',
          rttMs: 720,
          jitterMs: 180,
          bandwidthKbps: 90,
          lossRate: 0.12,
          outage: false,
        };
      }
      const rec = (t - 26) / 6;
      return {
        phase: '4g-reattach',
        rttMs: Math.round(lerp(420, 45, rec)),
        jitterMs: Math.round(lerp(80, 9, rec)),
        bandwidthKbps: Math.round(lerp(800, 18000, rec)),
        lossRate: lerp(0.04, 0, rec),
        outage: false,
      };
    },
  },

  flapping: {
    id: 'flapping',
    name: 'Flapping Connection',
    description: 'Alternating 4s outages and 4s partial recoveries testing hysteresis',
    durationSec: 32,
    evaluate: (t) => {
      if (t < 4) {
        return {
          phase: 'stable-init',
          rttMs: 36,
          jitterMs: 6,
          bandwidthKbps: 22000,
          lossRate: 0,
          outage: false,
        };
      }
      if (t < 8) {
        const k = (t - 4) / 4;
        return {
          phase: 'pre-flap-jitter',
          rttMs: Math.round(lerp(50, 380, k)),
          jitterMs: Math.round(lerp(20, 210, k)),
          bandwidthKbps: Math.round(lerp(12000, 450, k)),
          lossRate: lerp(0.02, 0.18, k),
          outage: false,
        };
      }
      const cyclePos = (t - 8) % 8;
      if (cyclePos < 4) {
        return {
          phase: 'flap-drop',
          rttMs: 1800,
          jitterMs: 350,
          bandwidthKbps: 0,
          lossRate: 1,
          outage: true,
        };
      }
      return {
        phase: 'flap-partial-up',
        rttMs: 280,
        jitterMs: 120,
        bandwidthKbps: 650,
        lossRate: 0.14,
        outage: false,
      };
    },
  },

  'rural-fade': {
    id: 'rural-fade',
    name: 'Rural Fade-Out',
    description: 'Smooth continuous decay in throughput with climbing RTT and loss',
    durationSec: 34,
    evaluate: (t) => {
      if (t < 4) {
        return {
          phase: 'tower-near',
          rttMs: 40,
          jitterMs: 6,
          bandwidthKbps: 20000,
          lossRate: 0,
          outage: false,
        };
      }
      if (t < 22) {
        const k = (t - 4) / 18;
        const curve = k * k;
        return {
          phase: 'signal-fading',
          rttMs: Math.round(lerp(45, 920, curve)),
          jitterMs: Math.round(lerp(10, 240, curve)),
          bandwidthKbps: Math.round(lerp(15000, 75, Math.sqrt(k))),
          lossRate: lerp(0, 0.35, curve),
          outage: false,
        };
      }
      if (t < 29) {
        return {
          phase: 'dead-zone',
          rttMs: 2400,
          jitterMs: 400,
          bandwidthKbps: 0,
          lossRate: 1,
          outage: true,
        };
      }
      const rec = (t - 29) / 5;
      return {
        phase: 'next-cell-handover',
        rttMs: Math.round(lerp(360, 45, rec)),
        jitterMs: Math.round(lerp(75, 8, rec)),
        bandwidthKbps: Math.round(lerp(1200, 20000, rec)),
        lossRate: lerp(0.05, 0, rec),
        outage: false,
      };
    },
  },
};

export const CHAOS_PROFILE_LIST = Object.values(CHAOS_PROFILES).map(
  ({ id, name, description, durationSec }) => ({
    id,
    name,
    description,
    durationSec,
  }),
);
