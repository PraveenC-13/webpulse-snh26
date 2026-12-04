import type { MediaQuality, NetworkSample, PolicyDecision } from '../types.js';

const QUALITY_ORDER: MediaQuality[] = ['poster', 'low', 'medium', 'high'];

export class MediaLadder {
  private current: MediaQuality = 'high';
  private upgradeStreak = 0;

  getQuality(): MediaQuality {
    return this.current;
  }

  selectQuality(decision: PolicyDecision, sample: NetworkSample | null): MediaQuality {
    let target: MediaQuality = decision.mediaQuality;

    if (sample && decision.state === 'GOOD') {
      if (sample.throughputKbps < 350) target = 'low';
      else if (sample.throughputKbps < 1200) target = 'medium';
    }

    const curIdx = QUALITY_ORDER.indexOf(this.current);
    const tgtIdx = QUALITY_ORDER.indexOf(target);

    if (tgtIdx < curIdx) {
      // Step down immediately on degradation
      this.current = target;
      this.upgradeStreak = 0;
    } else if (tgtIdx > curIdx) {
      // Require 2 consecutive healthy evaluations before stepping quality back up
      this.upgradeStreak += 1;
      if (this.upgradeStreak >= 2) {
        this.current = QUALITY_ORDER[Math.min(tgtIdx, curIdx + 1)] ?? target;
        this.upgradeStreak = 0;
      }
    } else {
      this.upgradeStreak = 0;
    }

    return this.current;
  }
}
