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
    <section className="glass-card rounded-2xl p-4 transition-all">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wide text-emerald-950 uppercase">
            Live Fleet Topology
          </h2>
          <p className="text-xs text-slate-600">
            Real-time vehicle positions across 4 active transit corridors
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSelectRoute('all')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              selectedRouteId === 'all'
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                : 'glass-subtle text-slate-700 hover:bg-emerald-50'
            }`}
          >
            All ({vehicles.length})
          </button>
          {routes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRoute(r.id)}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                selectedRouteId === r.id
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'glass-subtle text-slate-700 hover:bg-emerald-50'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: r.color }}
              />
              {r.name.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-emerald-200/80 bg-gradient-to-br from-white via-emerald-50/60 to-teal-50/70 shadow-inner">
        <svg viewBox="0 0 800 440" className="h-full w-full" aria-label="Live transit map">
          <defs>
            <pattern id="ops-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#d1fae5" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="800" height="440" fill="url(#ops-grid)" />

          {routes.map((route) => {
            const dimmed = selectedRouteId !== 'all' && selectedRouteId !== route.id;
            const d = route.path
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
              .join(' ');
            return (
              <g key={route.id} opacity={dimmed ? 0.22 : 1}>
                <path
                  d={d}
                  fill="none"
                  stroke={route.color}
                  strokeWidth="8"
                  strokeOpacity="0.22"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={route.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {route.stations.map((st) => (
                  <g key={st.id}>
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r="5.5"
                      fill="#ffffff"
                      stroke={route.color}
                      strokeWidth="2.5"
                    />
                    <text
                      x={st.x}
                      y={st.y - 10}
                      textAnchor="middle"
                      fill="#065f46"
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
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
              v.status === 'HOLD' ? '#e11d48' : v.status === 'DELAYED' ? '#d97706' : '#059669';
            return (
              <g
                key={v.id}
                transform={`translate(${v.x}, ${v.y})`}
                style={{ transition: 'transform 450ms linear' }}
              >
                <circle r="11" fill={statusColor} fillOpacity="0.18" />
                <circle r="6" fill={statusColor} stroke="#ffffff" strokeWidth="2" />
                <rect
                  x="9"
                  y="-10"
                  width="44"
                  height="17"
                  rx="5"
                  fill="#ffffff"
                  fillOpacity="0.94"
                  stroke="#a7f3d0"
                  strokeWidth="1"
                />
                <text
                  x="31"
                  y="1.5"
                  textAnchor="middle"
                  fill="#064e3b"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, ui-monospace, monospace"
                >
                  {v.callsign}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-700 backdrop-blur-md">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> On Time
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-600" /> Delayed
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-600" /> Hold
          </span>
        </div>
      </div>
    </section>
  );
}
