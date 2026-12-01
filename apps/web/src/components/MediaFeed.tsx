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
    <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-sky-400" />
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
              Corridor Camera Feed
            </h2>
            <p className="text-xs text-slate-400">Station feed · {activeRoute}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="rounded bg-slate-800 px-2 py-0.5 text-sky-300 uppercase">
            {qualityLabel}
          </span>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300 tabular-nums">
            {(frameBytes / 1024).toFixed(1)} KB
          </span>
        </div>
      </div>

      <div className="aspect-[2/1] w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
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
