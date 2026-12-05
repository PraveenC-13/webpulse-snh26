import { useState } from 'react';
import { ShieldAlert, ShieldCheck, SplitSquareHorizontal } from 'lucide-react';
import { ChaosControls } from '../components/ChaosControls';
import { LiveRouteBoard } from '../components/LiveRouteBoard';

export function ABSplitPage() {
  const [abSessionId] = useState(() => `ab-hero-${Date.now()}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-950/20 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <SplitSquareHorizontal className="h-5 w-5 text-sky-400" />
          <div>
            <h2 className="text-sm font-bold text-white">A/B Live Split-Screen Comparison</h2>
            <p className="text-xs text-slate-300">
              Both apps share deterministic chaos session{' '}
              <span className="font-mono text-sky-300">{abSessionId}</span> — inject any profile
              below and watch how WebPulse adapts before the cliff hits.
            </p>
          </div>
        </div>
      </div>

      <ChaosControls sessionId={abSessionId} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-950/10 p-3">
          <div className="flex items-center justify-between border-b border-rose-500/20 pb-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <span className="text-xs font-bold tracking-wide text-rose-300 uppercase">
                Left: Standard App (WebPulse OFF)
              </span>
            </div>
            <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-300">
              Reactive · Fixed HD · No Outbox
            </span>
          </div>
          <LiveRouteBoard
            mode="baseline"
            chaosSessionId={abSessionId}
            compact
            showInspector={false}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-3">
          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-bold tracking-wide text-emerald-300 uppercase">
                Right: WebPulse App (WebPulse ON)
              </span>
            </div>
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              Predictive · 7 Actuators · Zero-Loss Outbox
            </span>
          </div>
          <LiveRouteBoard
            mode="webpulse"
            chaosSessionId={abSessionId}
            compact
            showInspector={false}
          />
        </div>
      </div>
    </div>
  );
}
