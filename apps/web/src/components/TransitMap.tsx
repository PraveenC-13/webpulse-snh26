import type { TransitRoute, Vehicle } from '../lib/types';

interface TransitMapProps {
  routes: TransitRoute[];
  vehicles: Vehicle[];
  selectedRouteId: string;
  onSelectRoute: (routeId: string) => void;
}

export function TransitMap({ routes, vehicles, selectedRouteId, onSelectRoute }: TransitMapProps) {
  const visibleVehicles =
    selectedRouteId === 'all' ? vehicles : vehicles.filter((v) => v.routeId === selectedRouteId);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Live Fleet Topology
          </h2>
          <p className="text-xs text-slate-400">
            Real-time vehicle positions across 4 active transit corridors
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSelectRoute('all')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              selectedRouteId === 'all'
                ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/50'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            All ({vehicles.length})
          </button>
          {routes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRoute(r.id)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                selectedRouteId === r.id
                  ? 'bg-slate-800 text-white ring-1 ring-slate-500'
                  : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: r.color }} />
              {r.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-slate-800/90 bg-slate-950">
        <svg viewBox="0 0 800 440" className="h-full w-full" aria-label="Live transit map">
          <defs>
            <pattern id="ops-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#0f172a" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="800" height="440" fill="url(#ops-grid)" />

          {routes.map((route) => {
            const dimmed = selectedRouteId !== 'all' && selectedRouteId !== route.id;
            const d = route.path
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
              .join(' ');
            return (
              <g key={route.id} opacity={dimmed ? 0.2 : 1}>
                <path
                  d={d}
                  fill="none"
                  stroke={route.color}
                  strokeWidth="6"
                  strokeOpacity="0.22"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={route.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {route.stations.map((st) => (
                  <g key={st.id}>
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r="5"
                      fill="#020617"
                      stroke={route.color}
                      strokeWidth="2"
                    />
                    <text
                      x={st.x}
                      y={st.y - 10}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="ui-monospace, monospace"
                    >
                      {st.name}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}

          {visibleVehicles.map((v) => {
            const statusColor =
              v.status === 'HOLD' ? '#ef4444' : v.status === 'DELAYED' ? '#f59e0b' : '#10b981';
            return (
              <g
                key={v.id}
                transform={`translate(${v.x}, ${v.y})`}
                style={{ transition: 'transform 450ms linear' }}
              >
                <circle r="11" fill={statusColor} fillOpacity="0.22" />
                <circle r="6" fill={statusColor} stroke="#020617" strokeWidth="1.5" />
                <rect
                  x="9"
                  y="-10"
                  width="42"
                  height="16"
                  rx="4"
                  fill="#0f172a"
                  fillOpacity="0.92"
                  stroke="#334155"
                  strokeWidth="1"
                />
                <text
                  x="30"
                  y="1"
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="ui-monospace, monospace"
                >
                  {v.callsign}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-3 rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> On Time
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Delayed
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Hold
          </span>
        </div>
      </div>
    </section>
  );
}
