import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, RefreshCw } from 'lucide-react';

interface AggregatedMetric {
  mean: number;
  p95: number;
}

interface ScenarioModeSummary {
  scenarioId: string;
  mode: 'baseline' | 'webpulse';
  runs: number;
  timeToUsableMs: AggregatedMetric;
  failedRequests: AggregatedMetric;
  bytesTransferred: AggregatedMetric;
  lostActions: AggregatedMetric;
  p95LatencyMs: AggregatedMetric;
  uiStallMs: AggregatedMetric;
  precision: number | null;
  recall: number | null;
  meanLeadTimeSec: number | null;
}

interface BenchmarkReport {
  generatedAt: string;
  runsPerMode: number;
  timeScale: number;
  summaries: ScenarioModeSummary[];
}

export function BenchmarkPage() {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetch(`/benchmark-results.json?t=${Date.now()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BenchmarkReport>;
      })
      .then((data) => setReport(data))
      .catch(() =>
        setError(
          'Benchmark report not generated yet. Run `npm run bench` to populate automated Playwright metrics.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    fetch(`/benchmark-results.json?t=${Date.now()}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BenchmarkReport>;
      })
      .then((data) => {
        if (active) setReport(data);
      })
      .catch(() => {
        if (active) {
          setError(
            'Benchmark report not generated yet. Run `npm run bench` to populate automated Playwright metrics.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-8 text-center text-sm text-slate-400">
        Loading benchmark report...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-6 text-center">
        <p className="text-sm text-amber-200">{error}</p>
      </div>
    );
  }

  const scenarioIds = Array.from(new Set(report.summaries.map((s) => s.scenarioId)));
  const pairs = scenarioIds.map((id) => ({
    id,
    baseline: report.summaries.find((s) => s.scenarioId === id && s.mode === 'baseline'),
    webpulse: report.summaries.find((s) => s.scenarioId === id && s.mode === 'webpulse'),
  }));

  const wpRows = report.summaries.filter((s) => s.mode === 'webpulse');
  const baseRows = report.summaries.filter((s) => s.mode === 'baseline');

  const avgFailedBase =
    baseRows.reduce((a, r) => a + r.failedRequests.mean, 0) / Math.max(1, baseRows.length);
  const avgFailedWp =
    wpRows.reduce((a, r) => a + r.failedRequests.mean, 0) / Math.max(1, wpRows.length);
  const avgBytesBase =
    baseRows.reduce((a, r) => a + r.bytesTransferred.mean, 0) / Math.max(1, baseRows.length);
  const avgBytesWp =
    wpRows.reduce((a, r) => a + r.bytesTransferred.mean, 0) / Math.max(1, wpRows.length);
  const totalLostWp = wpRows.reduce((a, r) => a + r.lostActions.mean, 0);
  const avgLead =
    wpRows.reduce((a, r) => a + (r.meanLeadTimeSec ?? 0), 0) / Math.max(1, wpRows.length);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center gap-2.5">
          <BarChart3 className="h-5 w-5 text-sky-400" />
          <div>
            <h2 className="text-sm font-bold text-white uppercase">
              Automated Playwright Benchmark Results
            </h2>
            <p className="text-xs text-slate-400">
              {report.runsPerMode} runs per scenario &amp; mode · Generated{' '}
              {new Date(report.generatedAt).toLocaleString()}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="text-xs text-slate-400">Failed Requests (Mean)</div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400 tabular-nums">
            {avgFailedWp.toFixed(1)}{' '}
            <span className="text-xs font-normal text-slate-400">
              vs {avgFailedBase.toFixed(1)} baseline
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="text-xs text-slate-400">Payload Transferred (Mean)</div>
          <div className="mt-1 font-mono text-xl font-bold text-sky-400 tabular-nums">
            {(avgBytesWp / 1024).toFixed(1)} KB{' '}
            <span className="text-xs font-normal text-slate-400">
              vs {(avgBytesBase / 1024).toFixed(1)} KB
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="text-xs text-slate-400">Lost User Actions (WebPulse)</div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-xl font-bold text-emerald-400 tabular-nums">
            <CheckCircle2 className="h-5 w-5" />
            {totalLostWp.toFixed(1)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <div className="text-xs text-slate-400">Mean Predictor Lead Time</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-400 tabular-nums">
            {avgLead.toFixed(1)}s
          </div>
        </div>
      </div>

      {/* Visual Comparison Bars */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-200 uppercase">
            Failed Requests per Scenario (Lower is Better)
          </h3>
          <div className="space-y-3">
            {pairs.map(({ id, baseline, webpulse }) => {
              const maxFail = Math.max(
                1,
                baseline?.failedRequests.mean ?? 0,
                webpulse?.failedRequests.mean ?? 0,
              );
              return (
                <div key={id} className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono text-[11px] text-slate-300">
                    <span>{id}</span>
                    <span>
                      Base {baseline?.failedRequests.mean ?? 0} vs WP{' '}
                      {webpulse?.failedRequests.mean ?? 0}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full rounded bg-slate-800">
                      <div
                        className="h-2 rounded bg-rose-500"
                        style={{
                          width: `${((baseline?.failedRequests.mean ?? 0) / maxFail) * 100}%`,
                        }}
                      />
                    </div>
                    <div className="h-2 w-full rounded bg-slate-800">
                      <div
                        className="h-2 rounded bg-emerald-500"
                        style={{
                          width: `${((webpulse?.failedRequests.mean ?? 0) / maxFail) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
          <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-200 uppercase">
            Bytes Transferred KB (Lower is Better)
          </h3>
          <div className="space-y-3">
            {pairs.map(({ id, baseline, webpulse }) => {
              const maxB = Math.max(
                1,
                baseline?.bytesTransferred.mean ?? 0,
                webpulse?.bytesTransferred.mean ?? 0,
              );
              return (
                <div key={id} className="space-y-1 text-xs">
                  <div className="flex justify-between font-mono text-[11px] text-slate-300">
                    <span>{id}</span>
                    <span>
                      Base {((baseline?.bytesTransferred.mean ?? 0) / 1024).toFixed(1)}KB vs WP{' '}
                      {((webpulse?.bytesTransferred.mean ?? 0) / 1024).toFixed(1)}KB
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full rounded bg-slate-800">
                      <div
                        className="h-2 rounded bg-rose-500"
                        style={{
                          width: `${((baseline?.bytesTransferred.mean ?? 0) / maxB) * 100}%`,
                        }}
                      />
                    </div>
                    <div className="h-2 w-full rounded bg-slate-800">
                      <div
                        className="h-2 rounded bg-sky-500"
                        style={{
                          width: `${((webpulse?.bytesTransferred.mean ?? 0) / maxB) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Full Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/75 p-4">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] text-slate-400 uppercase">
              <th className="py-2 pr-3">Scenario</th>
              <th className="py-2 pr-3">Mode</th>
              <th className="py-2 pr-3">Failed (mean/p95)</th>
              <th className="py-2 pr-3">KB (mean/p95)</th>
              <th className="py-2 pr-3">Lost Actions</th>
              <th className="py-2 pr-3">p95 Latency</th>
              <th className="py-2 pr-3">UI Stall</th>
              <th className="py-2 pr-3">Predictor P / R / Lead</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {report.summaries.map((s) => (
              <tr key={`${s.scenarioId}-${s.mode}`} className="text-slate-200">
                <td className="py-2 pr-3">{s.scenarioId}</td>
                <td
                  className={`py-2 pr-3 font-bold ${
                    s.mode === 'webpulse' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {s.mode}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {s.failedRequests.mean} / {s.failedRequests.p95}
                </td>
                <td className="py-2 pr-3 tabular-nums">
                  {(s.bytesTransferred.mean / 1024).toFixed(1)} /{' '}
                  {(s.bytesTransferred.p95 / 1024).toFixed(1)}
                </td>
                <td className="py-2 pr-3 tabular-nums">{s.lostActions.mean}</td>
                <td className="py-2 pr-3 tabular-nums">{s.p95LatencyMs.mean}ms</td>
                <td className="py-2 pr-3 tabular-nums">{s.uiStallMs.mean}ms</td>
                <td className="py-2 pr-3 tabular-nums">
                  {s.precision !== null
                    ? `${Math.round(s.precision * 100)}% / ${Math.round((s.recall ?? 0) * 100)}% / ${(s.meanLeadTimeSec ?? 0).toFixed(1)}s`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
