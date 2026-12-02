export interface BenchScenarioSpec {
  id: 'train-tunnel' | 'congested-wifi' | 'slow-3g-cliff' | 'flapping' | 'rural-fade';
  name: string;
  seedBase: number;
  durationSec: number;
}

export const BENCH_SCENARIOS: BenchScenarioSpec[] = [
  { id: 'train-tunnel', name: 'Train Tunnel', seedBase: 1000, durationSec: 36 },
  { id: 'congested-wifi', name: 'Congested Wi-Fi', seedBase: 2000, durationSec: 32 },
  { id: 'slow-3g-cliff', name: 'Slow 3G Cliff', seedBase: 3000, durationSec: 32 },
  { id: 'flapping', name: 'Flapping Connection', seedBase: 4000, durationSec: 32 },
  { id: 'rural-fade', name: 'Rural Fade-Out', seedBase: 5000, durationSec: 34 },
];
