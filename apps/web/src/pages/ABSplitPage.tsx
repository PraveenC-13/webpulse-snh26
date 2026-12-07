import { useState } from 'react';
import { ShieldAlert, ShieldCheck, SplitSquareHorizontal } from 'lucide-react';
import { ChaosControls } from '../components/ChaosControls';
import { LiveRouteBoard } from '../components/LiveRouteBoard';

export function ABSplitPage() {
  const [abSessionId] = useState(() => `ab-hero-${Date.now()}`);

  return (
    <div className="space-y-4">
      <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <SplitSquareHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-emerald-950">
              A/B Live Split-Screen Comparison
            </h2>
            <p className="text-xs text-slate-600">
              Both apps share deterministic chaos session{' '}
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono font-semibold text-emerald-700">
                {abSessionId}
              </span>{' '}
              — inject any profile below and watch WebPulse adapt before the cliff hits.
            </p>
          </div>
        </div>
      </div>

      <ChaosControls sessionId={abSessionId} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="glass-card space-y-3 rounded-2xl border-rose-200/90 bg-rose-50/40 p-3.5">
          <div className="flex items-center justify-between border-b border-rose-200/70 pb-2.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" />
              <span className="font-display text-xs font-bold tracking-wide text-rose-800 uppercase">
                Left: Standard App (WebPulse OFF)
              </span>
            </div>
            <span className="rounded-lg border border-rose-200 bg-white/85 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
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

        <div className="glass-card space-y-3 rounded-2xl border-emerald-300/80 bg-emerald-50/45 p-3.5">
          <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span className="font-display text-xs font-bold tracking-wide text-emerald-900 uppercase">
                Right: WebPulse App (WebPulse ON)
              </span>
            </div>
            <span className="rounded-lg border border-emerald-200 bg-white/85 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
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
