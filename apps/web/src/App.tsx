import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  LayoutDashboard,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  SplitSquareHorizontal,
} from 'lucide-react';
import { ChaosControls } from './components/ChaosControls';
import { LiveRouteBoard } from './components/LiveRouteBoard';
import { ABSplitPage } from './pages/ABSplitPage';
import { BenchmarkPage } from './pages/BenchmarkPage';

type RoutePath = '/' | '/ab' | '/benchmark';

function parseRoutePath(pathname: string): RoutePath {
  if (pathname.startsWith('/ab')) return '/ab';
  if (pathname.startsWith('/benchmark')) return '/benchmark';
  return '/';
}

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

  const [route, setRoute] = useState<RoutePath>(() => parseRoutePath(window.location.pathname));
  const [mode, setMode] = useState<'baseline' | 'webpulse'>(initialMode);

  useEffect(() => {
    const onPop = () => setRoute(parseRoutePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: RoutePath) => {
    if (next === route) return;
    window.history.pushState({}, '', next);
    setRoute(next);
  };

  return (
    <div className="min-h-screen text-slate-900">
      <header className="glass-nav sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-600/25">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-emerald-950">
                  LiveRoute Ops
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                  <Sparkles className="h-2.5 w-2.5" />
                  WebPulse SNH-WD-04
                </span>
              </div>
              <p className="text-xs font-medium text-slate-600">
                Predictive Network-Aware Transit Command Center
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Primary navigation">
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                route === '/'
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                  : 'glass-subtle text-slate-700 hover:bg-emerald-50'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Command Center
            </button>
            <button
              type="button"
              onClick={() => navigate('/ab')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                route === '/ab'
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                  : 'glass-subtle text-slate-700 hover:bg-emerald-50'
              }`}
            >
              <SplitSquareHorizontal className="h-3.5 w-3.5" />
              A/B Split Demo
            </button>
            <button
              type="button"
              onClick={() => navigate('/benchmark')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                route === '/benchmark'
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                  : 'glass-subtle text-slate-700 hover:bg-emerald-50'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Benchmarks
            </button>

            {route === '/' && (
              <button
                type="button"
                onClick={() => setMode((m) => (m === 'webpulse' ? 'baseline' : 'webpulse'))}
                className={`ml-2 inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                  mode === 'webpulse'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 shadow-sm hover:bg-emerald-100'
                    : 'border-rose-300 bg-rose-50 text-rose-700 shadow-sm hover:bg-rose-100'
                }`}
              >
                {mode === 'webpulse' ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-600" /> WebPulse: ON
                  </>
                ) : (
                  <>
                    <ShieldOff className="h-4 w-4 text-rose-600" /> WebPulse: OFF
                  </>
                )}
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-5">
        {route === '/' && (
          <>
            <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold">
                <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-emerald-800">
                  1. Multi-Signal Monitor
                </span>
                <span className="text-emerald-400">→</span>
                <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-emerald-800">
                  2. 15s Horizon Predictor
                </span>
                <span className="text-emerald-400">→</span>
                <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-emerald-800">
                  3. Policy FSM
                </span>
                <span className="text-emerald-400">→</span>
                <span className="rounded-lg bg-teal-100 px-2 py-0.5 text-teal-800">
                  4. 7 Proactive Actuators + Outbox
                </span>
              </div>
              <span className="text-[11px] font-medium text-slate-600">
                {mode === 'webpulse'
                  ? 'Adaptive protection active'
                  : 'Baseline mode — reactive only'}
              </span>
            </div>

            <ChaosControls sessionId={chaosSessionId} />
            <LiveRouteBoard
              key={`${mode}-${chaosSessionId}`}
              mode={mode}
              chaosSessionId={chaosSessionId}
              showInspector={mode === 'webpulse'}
              publishBenchGlobals
              fastMonitor={isBench}
            />
          </>
        )}
        {route === '/ab' && <ABSplitPage />}
        {route === '/benchmark' && <BenchmarkPage />}
      </main>
    </div>
  );
}

export default App;
