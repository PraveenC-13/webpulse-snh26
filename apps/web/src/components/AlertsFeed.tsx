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
    <section className="flex h-full flex-col rounded-xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Live Operations Feed
          </h2>
          <p className="text-xs text-slate-400">Dispatch advisories &amp; corridor KPIs</p>
        </div>
        {analytics && (
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            compute: {analytics.computedBy}
          </span>
        )}
      </div>

      {analytics && (
        <div className="mb-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-center">
          <div>
            <div className="text-[11px] text-slate-400">On-Time</div>
            <div className="font-mono text-base font-semibold text-emerald-400 tabular-nums">
              {analytics.onTimePct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Avg Delay</div>
            <div className="font-mono text-base font-semibold text-amber-400 tabular-nums">
              {analytics.avgDelaySec}s
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Load</div>
            <div className="font-mono text-base font-semibold text-sky-400 tabular-nums">
              {analytics.avgOccupancyPct}%
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1" style={{ maxHeight: '280px' }}>
        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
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
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                : al.severity === 'warning'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-sky-500/30 bg-sky-500/10 text-sky-300';

            return (
              <div key={al.id} className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${badgeStyle}`}
                  >
                    <Icon className="h-3 w-3" />
                    {al.severity}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {new Date(al.ts).toLocaleTimeString()}
                  </span>
                </div>
                <div className="text-xs font-medium text-slate-100">{al.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{al.message}</div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
