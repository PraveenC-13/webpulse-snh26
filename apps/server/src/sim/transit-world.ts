export interface Point {
  x: number;
  y: number;
}

export interface Station {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface TransitRoute {
  id: string;
  name: string;
  color: string;
  stations: Station[];
  path: Point[];
}

export type VehicleStatus = 'ON_TIME' | 'DELAYED' | 'HOLD';

export interface Vehicle {
  id: string;
  callsign: string;
  routeId: string;
  x: number;
  y: number;
  progress: number;
  direction: 1 | -1;
  speedKmh: number;
  occupancyPct: number;
  delaySec: number;
  status: VehicleStatus;
  nextStation: string;
  updatedSeq: number;
}

export type AlertSeverity = 'info' | 'warning' | 'critical';

export interface TransitAlert {
  id: string;
  seq: number;
  routeId: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  ts: number;
}

export interface IncidentReport {
  id: string;
  idempotencyKey: string;
  title: string;
  routeId: string;
  severity: AlertSeverity;
  description: string;
  ts: number;
  status: 'ACKNOWLEDGED' | 'DISPATCHED';
}

export interface CorridorAnalytics {
  computedAt: number;
  computedBy: 'server' | 'local-worker';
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

export const TRANSIT_ROUTES: TransitRoute[] = [
  {
    id: 'blue-express',
    name: 'Blue Line Express',
    color: '#38bdf8',
    stations: [
      { id: 'b1', name: 'North Terminal', x: 90, y: 75 },
      { id: 'b2', name: 'Tech Park', x: 245, y: 120 },
      { id: 'b3', name: 'Central Hub', x: 400, y: 215 },
      { id: 'b4', name: 'Harbor Gate', x: 585, y: 310 },
      { id: 'b5', name: 'South Pier', x: 725, y: 365 },
    ],
    path: [
      { x: 90, y: 75 },
      { x: 245, y: 120 },
      { x: 400, y: 215 },
      { x: 585, y: 310 },
      { x: 725, y: 365 },
    ],
  },
  {
    id: 'red-corridor',
    name: 'Red Corridor',
    color: '#f87171',
    stations: [
      { id: 'r1', name: 'West Yard', x: 70, y: 335 },
      { id: 'r2', name: 'Civic Plaza', x: 240, y: 270 },
      { id: 'r3', name: 'Central Hub', x: 400, y: 215 },
      { id: 'r4', name: 'University', x: 560, y: 145 },
      { id: 'r5', name: 'East Depot', x: 730, y: 90 },
    ],
    path: [
      { x: 70, y: 335 },
      { x: 240, y: 270 },
      { x: 400, y: 215 },
      { x: 560, y: 145 },
      { x: 730, y: 90 },
    ],
  },
  {
    id: 'amber-loop',
    name: 'Amber Inner Loop',
    color: '#fbbf24',
    stations: [
      { id: 'a1', name: 'Market Sq', x: 250, y: 120 },
      { id: 'a2', name: 'Midtown', x: 540, y: 120 },
      { id: 'a3', name: 'Riverfront', x: 575, y: 310 },
      { id: 'a4', name: 'Old Town', x: 235, y: 310 },
    ],
    path: [
      { x: 250, y: 120 },
      { x: 540, y: 120 },
      { x: 575, y: 310 },
      { x: 235, y: 310 },
      { x: 250, y: 120 },
    ],
  },
  {
    id: 'green-cross',
    name: 'Green Crosstown',
    color: '#34d399',
    stations: [
      { id: 'g1', name: 'Airport North', x: 400, y: 45 },
      { id: 'g2', name: 'Central Hub', x: 400, y: 215 },
      { id: 'g3', name: 'Stadium', x: 400, y: 395 },
    ],
    path: [
      { x: 400, y: 45 },
      { x: 400, y: 215 },
      { x: 400, y: 395 },
    ],
  },
];

function interpolatePath(path: Point[], t: number): Point {
  const clamped = Math.max(0, Math.min(1, t));
  const segments = path.length - 1;
  if (segments <= 0) return path[0] ?? { x: 0, y: 0 };
  const scaled = clamped * segments;
  const idx = Math.min(segments - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const p0 = path[idx]!;
  const p1 = path[idx + 1]!;
  return {
    x: Math.round((p0.x + (p1.x - p0.x) * localT) * 10) / 10,
    y: Math.round((p0.y + (p1.y - p0.y) * localT) * 10) / 10,
  };
}

export class TransitWorld {
  private seq = 1;
  private tickCount = 0;
  private vehicles: Vehicle[] = [];
  private alerts: TransitAlert[] = [];
  private incidents = new Map<string, IncidentReport>();
  private timer: NodeJS.Timeout | null = null;

  constructor() {
    this.seedInitialState();
  }

  private seedInitialState(): void {
    const fleetSpec: Array<{ id: string; callsign: string; routeId: string; progress: number; dir: 1 | -1 }> = [
      { id: 'v-101', callsign: 'BL-01', routeId: 'blue-express', progress: 0.15, dir: 1 },
      { id: 'v-102', callsign: 'BL-02', routeId: 'blue-express', progress: 0.55, dir: -1 },
      { id: 'v-103', callsign: 'BL-03', routeId: 'blue-express', progress: 0.85, dir: -1 },
      { id: 'v-201', callsign: 'RD-01', routeId: 'red-corridor', progress: 0.2, dir: 1 },
      { id: 'v-202', callsign: 'RD-02', routeId: 'red-corridor', progress: 0.68, dir: -1 },
      { id: 'v-203', callsign: 'RD-03', routeId: 'red-corridor', progress: 0.9, dir: -1 },
      { id: 'v-301', callsign: 'AM-01', routeId: 'amber-loop', progress: 0.12, dir: 1 },
      { id: 'v-302', callsign: 'AM-02', routeId: 'amber-loop', progress: 0.48, dir: 1 },
      { id: 'v-303', callsign: 'AM-03', routeId: 'amber-loop', progress: 0.77, dir: -1 },
      { id: 'v-401', callsign: 'GR-01', routeId: 'green-cross', progress: 0.25, dir: 1 },
      { id: 'v-402', callsign: 'GR-02', routeId: 'green-cross', progress: 0.65, dir: -1 },
      { id: 'v-403', callsign: 'GR-03', routeId: 'green-cross', progress: 0.88, dir: -1 },
    ];

    this.vehicles = fleetSpec.map((spec, idx) => {
      const route = TRANSIT_ROUTES.find((r) => r.id === spec.routeId)!;
      const pos = interpolatePath(route.path, spec.progress);
      const stationIdx = Math.min(
        route.stations.length - 1,
        Math.floor(spec.progress * route.stations.length),
      );
      return {
        id: spec.id,
        callsign: spec.callsign,
        routeId: spec.routeId,
        x: pos.x,
        y: pos.y,
        progress: spec.progress,
        direction: spec.dir,
        speedKmh: 42 + (idx % 4) * 5,
        occupancyPct: 35 + ((idx * 13) % 50),
        delaySec: idx % 5 === 0 ? 95 : 10,
        status: idx % 5 === 0 ? 'DELAYED' : 'ON_TIME',
        nextStation: route.stations[stationIdx]?.name ?? 'Central Hub',
        updatedSeq: this.seq,
      };
    });

    const now = Date.now();
    this.alerts = [
      {
        id: 'al-1',
        seq: this.seq,
        routeId: 'blue-express',
        severity: 'warning',
        title: 'Signal congestion near Tech Park',
        message: 'BL-01 experiencing 95s headway delay approaching Central Hub.',
        ts: now - 45_000,
      },
      {
        id: 'al-2',
        seq: this.seq,
        routeId: 'amber-loop',
        severity: 'info',
        title: 'Peak transfer wave active',
        message: 'Midtown platform occupancy at 78%; dispatch monitoring dwell times.',
        ts: now - 20_000,
      },
      {
        id: 'al-3',
        seq: this.seq,
        routeId: 'red-corridor',
        severity: 'info',
        title: 'Express priority cleared',
        message: 'Red Corridor signals synced for East Depot departure window.',
        ts: now - 8_000,
      },
    ];
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.step(), 1000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  step(): void {
    this.tickCount += 1;
    this.seq += 1;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i]!;
      const route = TRANSIT_ROUTES.find((r) => r.id === v.routeId)!;
      const stepSize = 0.018 + ((i % 3) * 0.004);
      let nextProgress = v.progress + v.direction * stepSize;
      let nextDir = v.direction;

      if (nextProgress >= 1) {
        nextProgress = 1;
        nextDir = -1;
      } else if (nextProgress <= 0) {
        nextProgress = 0;
        nextDir = 1;
      }

      const pos = interpolatePath(route.path, nextProgress);
      const wave = Math.sin((this.tickCount + i * 3) / 6);
      const delaySec = Math.max(0, Math.round(25 + wave * 45 + (i % 4 === 0 ? 55 : 0)));
      const status: VehicleStatus =
        delaySec > 90 ? 'HOLD' : delaySec > 50 ? 'DELAYED' : 'ON_TIME';

      const stationIdx = Math.min(
        route.stations.length - 1,
        Math.max(0, Math.round(nextProgress * (route.stations.length - 1))),
      );

      v.progress = nextProgress;
      v.direction = nextDir;
      v.x = pos.x;
      v.y = pos.y;
      v.speedKmh = status === 'HOLD' ? 8 : Math.round(38 + wave * 12);
      v.occupancyPct = Math.min(98, Math.max(18, Math.round(52 + wave * 24)));
      v.delaySec = delaySec;
      v.status = status;
      v.nextStation = route.stations[stationIdx]?.name ?? 'Central Hub';
      v.updatedSeq = this.seq;
    }

    if (this.tickCount % 12 === 0) {
      const route = TRANSIT_ROUTES[this.tickCount % TRANSIT_ROUTES.length]!;
      const severity: AlertSeverity =
        this.tickCount % 24 === 0 ? 'critical' : 'warning';
      this.alerts.unshift({
        id: `al-${this.seq}`,
        seq: this.seq,
        routeId: route.id,
        severity,
        title:
          severity === 'critical'
            ? `Headway threshold alert on ${route.name}`
            : `Dwell time advisory on ${route.name}`,
        message:
          severity === 'critical'
            ? `Automated headway monitor flagged bunching near ${route.stations[1]?.name ?? 'Central Hub'}.`
            : `Minor platform congestion detected; adaptive pacing active.`,
        ts: Date.now(),
      });
      if (this.alerts.length > 40) {
        this.alerts.length = 40;
      }
    }
  }

  getSeq(): number {
    return this.seq;
  }

  getSnapshot(sinceSeq = 0, compact = false): {
    seq: number;
    mode: 'full' | 'delta';
    vehicles: Array<Partial<Vehicle> & { id: string }>;
  } {
    const mode = sinceSeq > 0 ? 'delta' : 'full';
    const filtered =
      sinceSeq > 0
        ? this.vehicles.filter((v) => v.updatedSeq > sinceSeq)
        : this.vehicles;

    const vehicles = compact
      ? filtered.map((v) => ({
          id: v.id,
          routeId: v.routeId,
          x: v.x,
          y: v.y,
          status: v.status,
          delaySec: v.delaySec,
          updatedSeq: v.updatedSeq,
        }))
      : filtered.map((v) => ({ ...v }));

    return { seq: this.seq, mode, vehicles };
  }

  getAlerts(sinceSeq = 0): { seq: number; alerts: TransitAlert[] } {
    const alerts =
      sinceSeq > 0
        ? this.alerts.filter((a) => a.seq > sinceSeq)
        : this.alerts.slice(0, 20);
    return { seq: this.seq, alerts };
  }

  getAnalytics(): CorridorAnalytics {
    const total = this.vehicles.length;
    const onTimeCount = this.vehicles.filter((v) => v.status === 'ON_TIME').length;
    const avgDelaySec = Math.round(
      this.vehicles.reduce((acc, v) => acc + v.delaySec, 0) / Math.max(1, total),
    );
    const avgOccupancyPct = Math.round(
      this.vehicles.reduce((acc, v) => acc + v.occupancyPct, 0) / Math.max(1, total),
    );

    const corridors = TRANSIT_ROUTES.map((route) => {
      const rv = this.vehicles.filter((v) => v.routeId === route.id);
      return {
        routeId: route.id,
        name: route.name,
        activeVehicles: rv.length,
        avgSpeedKmh: Math.round(
          rv.reduce((a, v) => a + v.speedKmh, 0) / Math.max(1, rv.length),
        ),
        avgDelaySec: Math.round(
          rv.reduce((a, v) => a + v.delaySec, 0) / Math.max(1, rv.length),
        ),
      };
    });

    return {
      computedAt: Date.now(),
      computedBy: 'server',
      totalVehicles: total,
      onTimePct: Math.round((onTimeCount / Math.max(1, total)) * 100),
      avgDelaySec,
      avgOccupancyPct,
      corridors,
    };
  }

  submitIncident(input: {
    idempotencyKey?: string;
    title: string;
    routeId: string;
    severity: AlertSeverity;
    description: string;
  }): { created: boolean; incident: IncidentReport } {
    const key =
      input.idempotencyKey?.trim() ||
      `srv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const existing = this.incidents.get(key);
    if (existing) {
      return { created: false, incident: existing };
    }

    this.seq += 1;
    const incident: IncidentReport = {
      id: `inc-${this.seq}`,
      idempotencyKey: key,
      title: input.title,
      routeId: input.routeId,
      severity: input.severity,
      description: input.description,
      ts: Date.now(),
      status: 'DISPATCHED',
    };
    this.incidents.set(key, incident);

    this.alerts.unshift({
      id: `al-inc-${this.seq}`,
      seq: this.seq,
      routeId: input.routeId,
      severity: input.severity,
      title: `Incident Dispatched: ${input.title}`,
      message: input.description || 'Field report logged by transit ops.',
      ts: incident.ts,
    });

    return { created: true, incident };
  }

  listIncidents(): IncidentReport[] {
    return Array.from(this.incidents.values()).sort((a, b) => b.ts - a.ts);
  }
}
