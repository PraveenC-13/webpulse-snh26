export interface LocalVehicleInput {
  id: string;
  routeId: string;
  speedKmh?: number;
  occupancyPct?: number;
  delaySec: number;
  status: string;
}

export interface LocalRouteInput {
  id: string;
  name: string;
}

export interface LocalAnalyticsOutput {
  computedAt: number;
  computedBy: 'local-worker';
  totalVehicles: number;
  onTimePct: number;
  avgDelaySec: number;
  avgOccupancyPct: number;
  corridors: Array<{
    routeId: string;
    name: string;
    activeVehicles: number;
    avgSpeedKmh: number;
    avgDelaySec: number;
  }>;
}

export function computeAnalyticsLocally(
  vehicles: LocalVehicleInput[],
  routes: LocalRouteInput[],
): LocalAnalyticsOutput {
  const total = vehicles.length;
  const onTimeCount = vehicles.filter((v) => v.status === 'ON_TIME').length;
  const avgDelaySec = Math.round(
    vehicles.reduce((acc, v) => acc + (v.delaySec ?? 0), 0) / Math.max(1, total),
  );
  const avgOccupancyPct = Math.round(
    vehicles.reduce((acc, v) => acc + (v.occupancyPct ?? 50), 0) / Math.max(1, total),
  );

  const corridors = routes.map((route) => {
    const rv = vehicles.filter((v) => v.routeId === route.id);
    return {
      routeId: route.id,
      name: route.name,
      activeVehicles: rv.length,
      avgSpeedKmh: Math.round(
        rv.reduce((a, v) => a + (v.speedKmh ?? 36), 0) / Math.max(1, rv.length),
      ),
      avgDelaySec: Math.round(
        rv.reduce((a, v) => a + (v.delaySec ?? 0), 0) / Math.max(1, rv.length),
      ),
    };
  });

  return {
    computedAt: Date.now(),
    computedBy: 'local-worker',
    totalVehicles: total,
    onTimePct: Math.round((onTimeCount / Math.max(1, total)) * 100),
    avgDelaySec,
    avgOccupancyPct,
    corridors,
  };
}

export class ComputeBridge {
  private worker: Worker | null = null;
  private reqCounter = 0;

  constructor() {
    if (
      typeof Worker !== 'undefined' &&
      typeof Blob !== 'undefined' &&
      typeof URL !== 'undefined'
    ) {
      try {
        // Self-contained inline worker so compute runs off-main-thread in both Vite dev & prod bundles
        const workerSrc = `
          self.onmessage = function(e) {
            const { id, vehicles, routes } = e.data;
            const total = vehicles.length;
            const onTimeCount = vehicles.filter(v => v.status === 'ON_TIME').length;
            const avgDelaySec = Math.round(vehicles.reduce((a, v) => a + (v.delaySec || 0), 0) / Math.max(1, total));
            const avgOccupancyPct = Math.round(vehicles.reduce((a, v) => a + (v.occupancyPct ?? 50), 0) / Math.max(1, total));
            const corridors = routes.map(route => {
              const rv = vehicles.filter(v => v.routeId === route.id);
              return {
                routeId: route.id,
                name: route.name,
                activeVehicles: rv.length,
                avgSpeedKmh: Math.round(rv.reduce((a, v) => a + (v.speedKmh ?? 36), 0) / Math.max(1, rv.length)),
                avgDelaySec: Math.round(rv.reduce((a, v) => a + (v.delaySec || 0), 0) / Math.max(1, rv.length))
              };
            });
            self.postMessage({
              id,
              result: {
                computedAt: Date.now(),
                computedBy: 'local-worker',
                totalVehicles: total,
                onTimePct: Math.round((onTimeCount / Math.max(1, total)) * 100),
                avgDelaySec,
                avgOccupancyPct,
                corridors
              }
            });
          };
        `;
        const blob = new Blob([workerSrc], { type: 'application/javascript' });
        this.worker = new Worker(URL.createObjectURL(blob));
      } catch {
        this.worker = null;
      }
    }
  }

  async computeAnalytics(
    vehicles: LocalVehicleInput[],
    routes: LocalRouteInput[],
  ): Promise<LocalAnalyticsOutput> {
    if (!this.worker) {
      return computeAnalyticsLocally(vehicles, routes);
    }

    const id = ++this.reqCounter;
    return new Promise<LocalAnalyticsOutput>((resolve) => {
      const worker = this.worker!;
      const onMsg = (ev: MessageEvent<{ id: number; result: LocalAnalyticsOutput }>) => {
        if (ev.data?.id !== id) return;
        worker.removeEventListener('message', onMsg);
        resolve(ev.data.result);
      };
      worker.addEventListener('message', onMsg);
      worker.postMessage({ id, vehicles, routes });
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
  }
}
