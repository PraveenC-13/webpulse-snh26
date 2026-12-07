import { useEffect, useState } from 'react';
import { Flame, Play, Square, WifiOff } from 'lucide-react';
import type { ChaosProfileInfo, ChaosStatus } from '../lib/baseline-client';

interface ChaosControlsProps {
  sessionId: string;
  onStatusChange?: (status: ChaosStatus) => void;
}

export function ChaosControls({ sessionId, onStatusChange }: ChaosControlsProps) {
  const [profiles, setProfiles] = useState<ChaosProfileInfo[]>([]);
  const [selectedProfile, setSelectedProfile] = useState('train-tunnel');
  const [seed, setSeed] = useState(1337);
  const [loop, setLoop] = useState(false);
  const [status, setStatus] = useState<ChaosStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/chaos/profiles')
      .then((r) => r.json())
      .then((data: { profiles: ChaosProfileInfo[] }) => {
        setProfiles(data.profiles);
        if (data.profiles[0]) setSelectedProfile(data.profiles[0].id);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    const poll = () => {
      fetch(`/api/chaos/status?chaosSession=${encodeURIComponent(sessionId)}`)
        .then((r) => r.json())
        .then((s: ChaosStatus) => {
          if (!active) return;
          setStatus(s);
          onStatusChange?.(s);
        })
        .catch(() => undefined);
    };
    poll();
    const timer = setInterval(poll, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [sessionId, onStatusChange]);

  const startChaos = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/chaos/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: selectedProfile,
          seed,
          loop,
          sessionId,
        }),
      });
      const next = (await res.json()) as ChaosStatus;
      setStatus(next);
      onStatusChange?.(next);
    } finally {
      setBusy(false);
    }
  };

  const stopChaos = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/chaos/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      const next = (await res.json()) as ChaosStatus;
      setStatus(next);
      onStatusChange?.(next);
    } finally {
      setBusy(false);
    }
  };

  const cond = status?.condition;
  const pct =
    cond && cond.durationSec > 0
      ? Math.min(100, Math.round((cond.elapsedSec / cond.durationSec) * 100))
      : 0;

  return (
    <section className="glass-card rounded-2xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Flame className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold tracking-wide text-emerald-950 uppercase">
              Chaos Network Simulator
            </h2>
            <p className="text-xs text-slate-600">
              Seeded server-side latency, jitter, bandwidth throttle &amp; packet drops
            </p>
          </div>
        </div>
        {cond && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-mono text-[11px] font-semibold ${
              cond.outage
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : status?.active
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-700'
            }`}
          >
            {cond.outage && <WifiOff className="h-3 w-3" />}
            {cond.phase}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <label
            htmlFor="chaos-profile"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Scenario Profile
          </label>
          <select
            id="chaos-profile"
            value={selectedProfile}
            onChange={(e) => setSelectedProfile(e.target.value)}
            className="w-full rounded-xl border border-emerald-200 bg-white/85 px-3 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.durationSec}s)
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="chaos-seed" className="mb-1 block text-[11px] font-medium text-slate-600">
            Seed
          </label>
          <input
            id="chaos-seed"
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 1337)}
            className="w-full rounded-xl border border-emerald-200 bg-white/85 px-3 py-2 font-mono text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex items-end pb-1.5 sm:col-span-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => setLoop(e.target.checked)}
              className="rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
            />
            Loop
          </label>
        </div>

        <div className="flex items-end gap-2 sm:col-span-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void startChaos()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Inject
          </button>
          <button
            type="button"
            disabled={busy || !status?.active}
            onClick={() => void stopChaos()}
            className="glass-subtle inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" />
            Stop
          </button>
        </div>
      </div>

      {cond && (
        <div className="mt-3 space-y-2">
          <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                cond.outage ? 'bg-rose-500' : status?.active ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${status?.active ? Math.max(4, pct) : 0}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-center font-mono text-[11px] sm:grid-cols-4">
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <span className="text-slate-500">Sim RTT </span>
              <span className="font-semibold text-emerald-950 tabular-nums">{cond.rttMs}ms</span>
            </div>
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <span className="text-slate-500">Jitter </span>
              <span className="font-semibold text-emerald-950 tabular-nums">
                ±{cond.jitterMs}ms
              </span>
            </div>
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <span className="text-slate-500">Cap </span>
              <span className="font-semibold text-emerald-950 tabular-nums">
                {cond.bandwidthKbps >= 1000
                  ? `${(cond.bandwidthKbps / 1000).toFixed(1)}Mbps`
                  : `${cond.bandwidthKbps}Kbps`}
              </span>
            </div>
            <div className="glass-subtle rounded-lg px-2 py-1.5">
              <span className="text-slate-500">Drop </span>
              <span className="font-semibold text-emerald-950 tabular-nums">
                {Math.round(cond.lossRate * 100)}%
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
