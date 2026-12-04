import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Clock, Send } from 'lucide-react';
import type { AlertSeverity, IncidentReport, TransitRoute } from '../lib/types';

interface IncidentFormProps {
  routes: TransitRoute[];
  incidents: IncidentReport[];
  queuedCount?: number;
  onSubmit: (input: {
    title: string;
    routeId: string;
    severity: AlertSeverity;
    description: string;
  }) => Promise<{ queued?: boolean } | void>;
}

export function IncidentForm({ routes, incidents, queuedCount = 0, onSubmit }: IncidentFormProps) {
  const [title, setTitle] = useState('');
  const [routeId, setRouteId] = useState('blue-express');
  const [severity, setSeverity] = useState<AlertSeverity>('warning');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'queued' | 'err';
    text: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await onSubmit({
        title: title.trim(),
        routeId,
        severity,
        description: description.trim(),
      });
      setTitle('');
      setDescription('');
      if (res && res.queued) {
        setFeedback({
          kind: 'queued',
          text: 'Saved locally in Offline Outbox — will replay automatically on reconnect.',
        });
      } else {
        setFeedback({ kind: 'ok', text: 'Incident dispatched to operations center.' });
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: `Delivery failed (${err instanceof Error ? err.message : 'network error'}). Action lost in baseline mode!`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Incident Dispatch Form
          </h2>
          <p className="text-xs text-slate-400">
            Critical operator actions — must survive network degradation
          </p>
        </div>
        {queuedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
            <Clock className="h-3 w-3" />
            {queuedCount} queued
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="inc-title" className="mb-1 block text-xs text-slate-300">
            Incident Summary
          </label>
          <input
            id="inc-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Track switch timeout at Tech Park"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="inc-route" className="mb-1 block text-xs text-slate-300">
              Corridor
            </label>
            <select
              id="inc-route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inc-sev" className="mb-1 block text-xs text-slate-300">
              Severity
            </label>
            <select
              id="inc-sev"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="inc-desc" className="mb-1 block text-xs text-slate-300">
            Operator Notes
          </label>
          <textarea
            id="inc-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional field notes or dispatch instructions..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {submitting ? 'Dispatching...' : 'Submit Incident Report'}
        </button>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
              feedback.kind === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : feedback.kind === 'queued'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.kind === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : feedback.kind === 'queued' ? (
              <Clock className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </form>

      {incidents.length > 0 && (
        <div className="mt-4 border-t border-slate-800 pt-3">
          <div className="mb-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
            Recent Dispatches ({incidents.length})
          </div>
          <div className="space-y-1.5">
            {incidents.slice(0, 3).map((inc) => (
              <div
                key={inc.id}
                className="flex items-center justify-between rounded border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs"
              >
                <span className="truncate font-medium text-slate-200">{inc.title}</span>
                <span
                  className={`ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    inc.status === 'QUEUED_OUTBOX'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {inc.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
