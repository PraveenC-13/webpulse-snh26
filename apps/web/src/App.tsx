import { useMemo, useState } from 'react';
import { Activity, ShieldCheck, ShieldOff } from 'lucide-react';
import { ChaosControls } from './components/ChaosControls';
import { LiveRouteBoard } from './components/LiveRouteBoard';

export function App() {
  const { initialMode, chaosSessionId, isBench } = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get('mode') === 'baseline' ? 'baseline' : 'webpulse';
    return {
      initialMode: m as 'baseline' | 'webpulse',
      chaosSessionId: params.get('chaosSession') ?? 'ops-default',
      isBench: params.get('bench') === '1',
    };
  }, []);

  const [mode, setMode] = useState<'baseline' | 'webpulse'>(initialMode);

  return (
    <div className="min-h-screen bg-[#060a13] text-slate-100">
      <header className="border-b border-slate-800/90 bg-slate-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 ring-1 ring-sky-500/40">
              <Activity className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">LiveRoute Ops</h1>
                <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-300">
                  WebPulse Adaptive Engine
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Predictive Network-Aware Transit Command Center
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'webpulse' ? 'baseline' : 'webpulse'))}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'webpulse'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              {mode === 'webpulse' ? (
                <>
                  <ShieldCheck className="h-4 w-4" /> WebPulse: ON
                </>
              ) : (
                <>
                  <ShieldOff className="h-4 w-4" /> WebPulse: OFF (Baseline)
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4">
        <ChaosControls sessionId={chaosSessionId} />
        <LiveRouteBoard
          key={`${mode}-${chaosSessionId}`}
          mode={mode}
          chaosSessionId={chaosSessionId}
          showInspector={mode === 'webpulse'}
          publishBenchGlobals={isBench || true}
        />
      </main>
    </div>
  );
}

export default App;
