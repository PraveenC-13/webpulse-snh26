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

  const isWebPulse = modeLabel.startsWith('WEBPULSE');

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <div className="glass-card rounded-xl px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-500">Mode</div>
        <div
          className={`font-mono text-sm font-bold ${
            isWebPulse ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {modeLabel}
        </div>
      </div>
      <div className="glass-card rounded-xl px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-500">Requests</div>
        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
          {metrics.totalRequests}
        </div>
      </div>
      <div className="glass-card rounded-xl px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-500">Failed Reqs</div>
        <div
          className={`font-mono text-sm font-bold tabular-nums ${
            metrics.failedRequests > 0 ? 'text-rose-600' : 'text-emerald-700'
          }`}
        >
          {metrics.failedRequests} ({failureRate}%)
        </div>
      </div>
      <div className="glass-card rounded-xl px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-500">Data Transferred</div>
        <div className="font-mono text-sm font-bold text-teal-700 tabular-nums">
          {(metrics.bytesTransferred / 1024).toFixed(1)} KB
        </div>
      </div>
      <div className="glass-card rounded-xl px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-500">Last RTT</div>
        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
          {metrics.lastRttMs !== null ? `${metrics.lastRttMs} ms` : '—'}
        </div>
      </div>
      <div className="glass-card rounded-xl px-3.5 py-2.5">
        <div className="text-[11px] font-medium text-slate-500">Lost Actions</div>
        <div
          className={`font-mono text-sm font-bold tabular-nums ${
            metrics.lostActions > 0 ? 'text-rose-600' : 'text-emerald-700'
          }`}
        >
          {metrics.lostActions}
        </div>
      </div>
    </div>
  );
}
