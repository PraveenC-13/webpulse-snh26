import type {
  EvaluatorMetrics,
  NetworkSample,
  PolicyDecision,
  PolicyState,
  Prediction,
} from '@webpulse/core';
import { Brain, Cpu, Database, Gauge, ShieldAlert, Zap } from 'lucide-react';

export interface RttChartPoint {
  ts: number;
  actualRttMs: number;
  expectedRttMs: number;
  pDegradation15s: number;
}

export interface PolicyActionLogEntry {
  id: string;
  ts: number;
  state: PolicyState;
  message: string;
}

interface InspectorPanelProps {
  sample: NetworkSample | null;
  prediction: Prediction | null;
  decision: PolicyDecision | null;
  policyState: PolicyState;
  evaluator: EvaluatorMetrics | null;
  history: RttChartPoint[];
  actionLog: PolicyActionLogEntry[];
}

export function InspectorPanel({
  sample,
  prediction,
  decision,
  policyState,
  evaluator,
  history,
  actionLog,
}: InspectorPanelProps) {
  const p = prediction?.pDegradation15s ?? 0;
  const healthScore = Math.max(0, Math.min(100, Math.round((1 - p) * 100)));

  const stateBadge =
    policyState === 'OFFLINE'
      ? 'border-rose-300 bg-rose-50 text-rose-700'
      : policyState === 'DEGRADED'
        ? 'border-orange-300 bg-orange-50 text-orange-700'
        : policyState === 'WARNING'
          ? 'border-amber-300 bg-amber-50 text-amber-800'
          : 'border-emerald-300 bg-emerald-50 text-emerald-700';

  const maxRtt = Math.max(500, ...history.map((h) => Math.max(h.actualRttMs, h.expectedRttMs)));
  const w = 320;
  const h = 110;
  const padX = 8;
  const padY = 10;

  const toCoords = (getter: (pt: RttChartPoint) => number) =>
    history.map((pt, i) => {
      const x = history.length === 1 ? w / 2 : padX + (i / (history.length - 1)) * (w - padX * 2);
      const y = h - padY - (Math.min(maxRtt, getter(pt)) / maxRtt) * (h - padY * 2);
      return { x, y };
    });

  const actualCoords = toCoords((pt) => pt.actualRttMs);
  const expectedCoords = toCoords((pt) => pt.expectedRttMs);

  const toPoints = (coords: Array<{ x: number; y: number }>) =>
    coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  const areaPoints =
    actualCoords.length > 1
      ? `${actualCoords[0]!.x.toFixed(1)},${h - padY} ${toPoints(actualCoords)} ${actualCoords[actualCoords.length - 1]!.x.toFixed(1)},${h - padY}`
      : '';

  const thresholdY = h - padY - (Math.min(maxRtt, 420) / maxRtt) * (h - padY * 2);

  return (
    <aside className="glass-card flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Brain className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold tracking-wide text-emerald-950 uppercase">
              WebPulse Inspector
            </h2>
            <p className="text-[11px] text-slate-600">
              15s Horizon Predictor &amp; Active Actuators
            </p>
          </div>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${stateBadge}`}
        >
          {policyState}
        </span>
      </div>

      {/* Health Gauge + Risk */}
      <div className="glass-subtle grid grid-cols-3 gap-2 rounded-xl p-2.5">
        <div>
          <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500">
            <Gauge className="h-3 w-3 text-emerald-600" /> Health
          </div>
          <div className="font-mono text-lg font-bold text-emerald-950 tabular-nums">
            {healthScore}
            <span className="text-xs font-normal text-slate-400">/100</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium text-slate-500">P(Degrade 15s)</div>
          <div
            className={`font-mono text-lg font-bold tabular-nums ${
              p >= 0.55 ? 'text-amber-600' : 'text-emerald-700'
            }`}
          >
            {Math.round(p * 100)}%
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium text-slate-500">Confidence</div>
          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
            {prediction ? `${Math.round(prediction.confidence * 100)}%` : '—'}
          </div>
        </div>
      </div>

      {/* Active Policy Actuators Matrix */}
      {decision && (
        <div className="glass-subtle grid grid-cols-2 gap-1.5 rounded-xl p-2.5 font-mono text-[10px]">
          <div className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5">
            <span className="text-slate-500">Sync</span>
            <span className="font-semibold text-emerald-800">
              {decision.syncMode} (
              {decision.syncIntervalMs > 0 ? `${decision.syncIntervalMs}ms` : 'paused'})
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5">
            <span className="text-slate-500">Media</span>
            <span className="font-semibold text-amber-700 uppercase">{decision.mediaQuality}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5">
            <span className="flex items-center gap-1 text-slate-500">
              <Database className="h-2.5 w-2.5 text-emerald-600" /> Cache
            </span>
            <span className="font-semibold text-emerald-700">{decision.cacheStrategy}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5">
            <span className="flex items-center gap-1 text-slate-500">
              <Cpu className="h-2.5 w-2.5 text-teal-600" /> Compute
            </span>
            <span className="font-semibold text-teal-700">{decision.computeLocation}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5">
            <span className="text-slate-500">Payload</span>
            <span className="font-semibold text-slate-800">{decision.payloadMode}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5">
            <span className="text-slate-500">BG Defer</span>
            <span
              className={`font-semibold ${
                decision.deferBackground ? 'text-amber-700' : 'text-slate-500'
              }`}
            >
              {decision.deferBackground ? 'ACTIVE' : 'OFF'}
            </span>
          </div>
        </div>
      )}

      {/* Predicted vs Actual RTT Chart */}
      <div className="rounded-xl border border-emerald-200/80 bg-white/85 p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[10px]">
          <span className="font-display font-bold text-emerald-950">Predicted vs Actual RTT</span>
          <div className="flex items-center gap-2.5 font-mono text-slate-600">
            <span className="flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-emerald-600" /> Actual (
              {sample?.rttMs ?? 0}ms)
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-amber-500" />{' '}
              Pred ({prediction?.expectedRttMs ?? 0}ms)
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full">
          <defs>
            <linearGradient id="rttArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line
            x1={padX}
            y1={thresholdY}
            x2={w - padX}
            y2={thresholdY}
            stroke="#e11d48"
            strokeOpacity="0.45"
            strokeDasharray="3 3"
          />
          <text
            x={w - padX - 2}
            y={Math.max(10, thresholdY - 3)}
            textAnchor="end"
            fill="#e11d48"
            fontSize="8"
            fontWeight="600"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            420ms SLO
          </text>
          {history.length > 1 && (
            <>
              <polygon fill="url(#rttArea)" points={areaPoints} />
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.75"
                strokeDasharray="4 3"
                points={toPoints(expectedCoords)}
              />
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={toPoints(actualCoords)}
              />
            </>
          )}
        </svg>
      </div>

      {/* Explainable "Why" */}
      <div className="glass-subtle rounded-xl p-2.5">
        <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-emerald-950 uppercase">
          <ShieldAlert className="h-3 w-3 text-amber-600" />
          Why Predictor Fired
        </div>
        <ul className="space-y-1 text-[11px] text-slate-700">
          {(prediction?.reasons ?? ['Collecting initial samples...']).map((reason) => (
            <li key={reason} className="flex items-start gap-1.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Predictor Evaluator Accuracy */}
      {evaluator && (
        <div className="glass-subtle grid grid-cols-3 gap-2 rounded-xl p-2 text-center font-mono text-[10px]">
          <div>
            <div className="text-slate-500">Precision</div>
            <div className="text-xs font-bold text-emerald-950 tabular-nums">
              {Math.round(evaluator.precision * 100)}%
            </div>
          </div>
          <div>
            <div className="text-slate-500">Recall</div>
            <div className="text-xs font-bold text-emerald-950 tabular-nums">
              {Math.round(evaluator.recall * 100)}%
            </div>
          </div>
          <div>
            <div className="text-slate-500">Lead Time</div>
            <div className="text-xs font-bold text-emerald-700 tabular-nums">
              {evaluator.meanLeadTimeSec.toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* Policy Action Log */}
      <div className="glass-subtle rounded-xl p-2.5">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold text-emerald-950 uppercase">
          <Zap className="h-3 w-3 text-emerald-600" />
          Policy &amp; Actuator Log
        </div>
        <div className="max-h-32 space-y-1 overflow-y-auto pr-1 font-mono text-[10px]">
          {actionLog.length === 0 ? (
            <div className="text-slate-500">Monitoring link stability...</div>
          ) : (
            actionLog.slice(0, 12).map((entry) => (
              <div key={entry.id} className="flex items-start gap-1.5 text-slate-700">
                <span className="shrink-0 text-slate-400 tabular-nums">
                  {new Date(entry.ts).toLocaleTimeString()}
                </span>
                <span className="shrink-0 font-bold text-emerald-700">[{entry.state}]</span>
                <span className="truncate">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
