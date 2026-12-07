import { AlertTriangle, Info, OctagonAlert } from 'lucide-react';
import type { CorridorAnalytics, TransitAlert } from '../lib/types';

interface AlertsFeedProps {
  alerts: TransitAlert[];
  analytics: CorridorAnalytics | null;
  selectedRouteId: string;
}

export function AlertsFeed({ alerts, analytics, selectedRouteId }: AlertsFeedProps) {
  const filtered =
    selectedRouteId === 'all' ? alerts : alerts.filter((a) => a.routeId === selectedRouteId);

  return (
    <section className="glass-card flex flex-col rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wide text-emerald-950 uppercase">
            Live Operations Feed
          </h2>
          <p className="text-xs text-slate-600">Dispatch advisories &amp; corridor KPIs</p>
        </div>
        {analytics && (
          <span
            className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              analytics.computedBy === 'local-worker'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-white/80 text-slate-700'
            }`}
          >
            compute: {analytics.computedBy}
          </span>
        )}
      </div>

      {analytics && (
        <div className="glass-subtle mb-3 grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center">
          <div>
            <div className="text-[11px] font-medium text-slate-500">On-Time</div>
            <div className="font-mono text-base font-bold text-emerald-700 tabular-nums">
              {analytics.onTimePct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Avg Delay</div>
            <div className="font-mono text-base font-bold text-amber-600 tabular-nums">
              {analytics.avgDelaySec}s
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Load</div>
            <div className="font-mono text-base font-bold text-teal-700 tabular-nums">
              {analytics.avgOccupancyPct}%
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1" style={{ maxHeight: '280px' }}>
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-emerald-200 p-6 text-center text-xs text-slate-500">
            No active alerts for selected corridor.
          </div>
        ) : (
          filtered.map((al) => {
            const Icon =
              al.severity === 'critical'
                ? OctagonAlert
                : al.severity === 'warning'
                  ? AlertTriangle
                  : Info;
            const badgeStyle =
              al.severity === 'critical'
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : al.severity === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700';

            return (
              <div key={al.id} className="glass-subtle rounded-xl p-2.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${badgeStyle}`}
                  >
                    <Icon className="h-3 w-3" />
                    {al.severity}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {new Date(al.ts).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-900">{al.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-600">{al.message}</div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
