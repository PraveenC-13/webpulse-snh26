export type VehicleStatus = 'ON_TIME' | 'DELAYED' | 'HOLD';
export type AlertSeverity = 'info' | 'warning' | 'critical';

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
  path: Array<{ x: number; y: number }>;
}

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
  status: 'ACKNOWLEDGED' | 'DISPATCHED' | 'QUEUED_OUTBOX';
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

export interface ClientMetrics {
  totalRequests: number;
  failedRequests: number;
  bytesTransferred: number;
  lostActions: number;
  queuedActions: number;
  lastRttMs: number | null;
}
