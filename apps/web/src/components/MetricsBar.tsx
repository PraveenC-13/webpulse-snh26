import type { ClientMetrics } from '../lib/types';

interface MetricsBarProps {
  metrics: ClientMetrics;
  modeLabel: string;
}

export function MetricsBar({ metrics, modeLabel }: MetricsBarProps) {
  const failureRate =
    metrics.totalRequests > 0
      ? ((metrics.failedRequests / metrics.totalRequests) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="text-[11px] text-slate-400">Mode</div>
        <div className="font-mono text-sm font-semibold text-slate-100">{modeLabel}</div>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="text-[11px] text-slate-400">Requests</div>
        <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
          {metrics.totalRequests}
        </div>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="text-[11px] text-slate-400">Failed Reqs</div>
        <div
          className={`font-mono text-sm font-semibold tabular-nums ${
            metrics.failedRequests > 0 ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {metrics.failedRequests} ({failureRate}%)
        </div>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="text-[11px] text-slate-400">Data Transferred</div>
        <div className="font-mono text-sm font-semibold text-sky-300 tabular-nums">
          {(metrics.bytesTransferred / 1024).toFixed(1)} KB
        </div>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="text-[11px] text-slate-400">Last RTT</div>
        <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
          {metrics.lastRttMs !== null ? `${metrics.lastRttMs} ms` : '—'}
        </div>
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2">
        <div className="text-[11px] text-slate-400">Lost Actions</div>
        <div
          className={`font-mono text-sm font-semibold tabular-nums ${
            metrics.lostActions > 0 ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {metrics.lostActions}
        </div>
      </div>
    </div>
  );
}
