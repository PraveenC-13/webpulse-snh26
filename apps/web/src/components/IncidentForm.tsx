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
    <section className="glass-card rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wide text-emerald-950 uppercase">
            Incident Dispatch Form
          </h2>
          <p className="text-xs text-slate-600">
            Critical operator actions — must survive network degradation
          </p>
        </div>
        {queuedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
            <Clock className="h-3 w-3" />
            {queuedCount} queued
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="inc-title" className="mb-1 block text-xs font-medium text-slate-700">
            Incident Summary
          </label>
          <input
            id="inc-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Track switch timeout at Tech Park"
            className="w-full rounded-xl border border-emerald-200 bg-white/85 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="inc-route" className="mb-1 block text-xs font-medium text-slate-700">
              Corridor
            </label>
            <select
              id="inc-route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full rounded-xl border border-emerald-200 bg-white/85 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inc-sev" className="mb-1 block text-xs font-medium text-slate-700">
              Severity
            </label>
            <select
              id="inc-sev"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as AlertSeverity)}
              className="w-full rounded-xl border border-emerald-200 bg-white/85 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="inc-desc" className="mb-1 block text-xs font-medium text-slate-700">
            Operator Notes
          </label>
          <textarea
            id="inc-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional field notes or dispatch instructions..."
            className="w-full rounded-xl border border-emerald-200 bg-white/85 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {submitting ? 'Dispatching...' : 'Submit Incident Report'}
        </button>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : feedback.kind === 'queued'
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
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
        <div className="mt-4 border-t border-emerald-100 pt-3">
          <div className="mb-2 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
            Recent Dispatches ({incidents.length})
          </div>
          <div className="space-y-1.5">
            {incidents.slice(0, 3).map((inc) => (
              <div
                key={inc.id}
                className="glass-subtle flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs"
              >
                <span className="truncate font-semibold text-slate-800">{inc.title}</span>
                <span
                  className={`ml-2 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    inc.status === 'QUEUED_OUTBOX'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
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
