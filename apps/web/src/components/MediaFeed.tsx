import { Camera } from 'lucide-react';

interface MediaFeedProps {
  routeId: string;
  frameSvg: string | null;
  frameBytes: number;
  qualityLabel: string;
}

export function MediaFeed({ routeId, frameSvg, frameBytes, qualityLabel }: MediaFeedProps) {
  const activeRoute = routeId === 'all' ? 'blue-express' : routeId;

  return (
    <section className="glass-card rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <Camera className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold tracking-wide text-emerald-950 uppercase">
              Corridor Camera Feed
            </h2>
            <p className="text-xs text-slate-600">Station feed · {activeRoute}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 uppercase">
            {qualityLabel}
          </span>
          <span className="rounded-lg border border-slate-200 bg-white/80 px-2.5 py-0.5 font-semibold text-slate-700 tabular-nums">
            {(frameBytes / 1024).toFixed(1)} KB
          </span>
        </div>
      </div>

      <div className="aspect-[2/1] w-full overflow-hidden rounded-xl border border-emerald-200/80 bg-emerald-50/50 shadow-inner">
        {frameSvg ? (
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(frameSvg)}`}
            alt={`Live corridor feed for ${activeRoute}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            Waiting for camera frame...
          </div>
        )}
      </div>
    </section>
  );
}
