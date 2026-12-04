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
      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
      : policyState === 'DEGRADED'
        ? 'border-orange-500/40 bg-orange-500/15 text-orange-300'
        : policyState === 'WARNING'
          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
          : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';

  const maxRtt = Math.max(500, ...history.map((h) => Math.max(h.actualRttMs, h.expectedRttMs)));
  const w = 320;
  const h = 110;
  const padX = 8;
  const padY = 10;

  const toPoints = (getter: (pt: RttChartPoint) => number) => {
    if (history.length === 0) return '';
    return history
      .map((pt, i) => {
        const x = history.length === 1 ? w / 2 : padX + (i / (history.length - 1)) * (w - padX * 2);
        const y = h - padY - (Math.min(maxRtt, getter(pt)) / maxRtt) * (h - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const thresholdY = h - padY - (Math.min(maxRtt, 420) / maxRtt) * (h - padY * 2);

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-sky-400" />
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
              WebPulse Inspector
            </h2>
            <p className="text-[11px] text-slate-400">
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
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
        <div>
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <Gauge className="h-3 w-3 text-sky-400" /> Health
          </div>
          <div className="font-mono text-lg font-bold text-slate-100 tabular-nums">
            {healthScore}
            <span className="text-xs font-normal text-slate-500">/100</span>
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400">P(Degrade 15s)</div>
          <div
            className={`font-mono text-lg font-bold tabular-nums ${
              p >= 0.55 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {Math.round(p * 100)}%
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400">Confidence</div>
          <div className="font-mono text-lg font-bold text-slate-200 tabular-nums">
            {prediction ? `${Math.round(prediction.confidence * 100)}%` : '—'}
          </div>
        </div>
      </div>

      {/* Active Policy Actuators Matrix */}
      {decision && (
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-slate-950/75 p-2.5 font-mono text-[10px]">
          <div className="flex items-center justify-between rounded bg-slate-900/90 px-2 py-1">
            <span className="text-slate-400">Sync</span>
            <span className="text-sky-300">
              {decision.syncMode} (
              {decision.syncIntervalMs > 0 ? `${decision.syncIntervalMs}ms` : 'paused'})
            </span>
          </div>
          <div className="flex items-center justify-between rounded bg-slate-900/90 px-2 py-1">
            <span className="text-slate-400">Media</span>
            <span className="text-amber-300 uppercase">{decision.mediaQuality}</span>
          </div>
          <div className="flex items-center justify-between rounded bg-slate-900/90 px-2 py-1">
            <span className="flex items-center gap-1 text-slate-400">
              <Database className="h-2.5 w-2.5" /> Cache
            </span>
            <span className="text-emerald-300">{decision.cacheStrategy}</span>
          </div>
          <div className="flex items-center justify-between rounded bg-slate-900/90 px-2 py-1">
            <span className="flex items-center gap-1 text-slate-400">
              <Cpu className="h-2.5 w-2.5" /> Compute
            </span>
            <span className="text-purple-300">{decision.computeLocation}</span>
          </div>
          <div className="flex items-center justify-between rounded bg-slate-900/90 px-2 py-1">
            <span className="text-slate-400">Payload</span>
            <span className="text-slate-200">{decision.payloadMode}</span>
          </div>
          <div className="flex items-center justify-between rounded bg-slate-900/90 px-2 py-1">
            <span className="text-slate-400">BG Defer</span>
            <span className={decision.deferBackground ? 'text-amber-300' : 'text-slate-400'}>
              {decision.deferBackground ? 'ACTIVE' : 'OFF'}
            </span>
          </div>
        </div>
      )}

      {/* Predicted vs Actual RTT Chart */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[10px]">
          <span className="font-semibold text-slate-300">Predicted vs Actual RTT</span>
          <div className="flex items-center gap-2.5 font-mono text-slate-400">
            <span className="flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-sky-400" /> Actual ({sample?.rttMs ?? 0}ms)
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 border-t border-dashed border-amber-400" />{' '}
              Pred ({prediction?.expectedRttMs ?? 0}ms)
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full">
          <line
            x1={padX}
            y1={thresholdY}
            x2={w - padX}
            y2={thresholdY}
            stroke="#ef4444"
            strokeOpacity="0.35"
            strokeDasharray="3 3"
          />
          <text
            x={w - padX - 2}
            y={Math.max(10, thresholdY - 3)}
            textAnchor="end"
            fill="#f87171"
            fontSize="8"
            fontFamily="ui-monospace, monospace"
          >
            420ms SLO
          </text>
          {history.length > 1 && (
            <>
              <polyline
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.75"
                strokeDasharray="4 3"
                points={toPoints((pt) => pt.expectedRttMs)}
              />
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                points={toPoints((pt) => pt.actualRttMs)}
              />
            </>
          )}
        </svg>
      </div>

      {/* Explainable "Why" */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-slate-300 uppercase">
          <ShieldAlert className="h-3 w-3 text-amber-400" />
          Why Predictor Fired
        </div>
        <ul className="space-y-1 text-[11px] text-slate-300">
          {(prediction?.reasons ?? ['Collecting initial samples...']).map((reason) => (
            <li key={reason} className="flex items-start gap-1.5">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-400" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Predictor Evaluator Accuracy */}
      {evaluator && (
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/75 p-2 text-center font-mono text-[10px]">
          <div>
            <div className="text-slate-500">Precision</div>
            <div className="text-xs font-semibold text-slate-200 tabular-nums">
              {Math.round(evaluator.precision * 100)}%
            </div>
          </div>
          <div>
            <div className="text-slate-500">Recall</div>
            <div className="text-xs font-semibold text-slate-200 tabular-nums">
              {Math.round(evaluator.recall * 100)}%
            </div>
          </div>
          <div>
            <div className="text-slate-500">Lead Time</div>
            <div className="text-xs font-semibold text-emerald-400 tabular-nums">
              {evaluator.meanLeadTimeSec.toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* Policy Action Log */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold text-slate-300 uppercase">
          <Zap className="h-3 w-3 text-emerald-400" />
          Policy &amp; Actuator Log
        </div>
        <div className="max-h-32 space-y-1 overflow-y-auto pr-1 font-mono text-[10px]">
          {actionLog.length === 0 ? (
            <div className="text-slate-500">Monitoring link stability...</div>
          ) : (
            actionLog.slice(0, 12).map((entry) => (
              <div key={entry.id} className="flex items-start gap-1.5 text-slate-300">
                <span className="shrink-0 text-slate-500 tabular-nums">
                  {new Date(entry.ts).toLocaleTimeString()}
                </span>
                <span className="shrink-0 font-semibold text-sky-400">[{entry.state}]</span>
                <span className="truncate">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
