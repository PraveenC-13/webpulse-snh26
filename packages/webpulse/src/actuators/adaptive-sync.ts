import type { PolicyDecision } from '../types.js';

export interface VehicleLike {
  id: string;
  routeId?: string;
  updatedSeq?: number;
}

export class AdaptiveSyncController<T extends VehicleLike = VehicleLike> {
  private lastSeq = 0;
  private vehicleMap = new Map<string, T>();

  getLastSeq(): number {
    return this.lastSeq;
  }

  reset(): void {
    this.lastSeq = 0;
    this.vehicleMap.clear();
  }

  buildVehiclesPath(decision: PolicyDecision): string {
    if (decision.payloadMode === 'full' || this.lastSeq === 0) {
      return '/api/vehicles';
    }
    const compact = decision.payloadMode === 'compact' ? '&compact=1' : '';
    return `/api/vehicles?sinceSeq=${this.lastSeq}${compact}`;
  }

  buildAlertsPath(decision: PolicyDecision): string {
    if (decision.payloadMode === 'full' || this.lastSeq === 0) {
      return '/api/alerts';
    }
    return `/api/alerts?sinceSeq=${this.lastSeq}`;
  }

  applyVehicleSnapshot(seq: number, incoming: Array<Partial<T> & { id: string }>): T[] {
    this.lastSeq = Math.max(this.lastSeq, seq);
    for (const item of incoming) {
      const prev = this.vehicleMap.get(item.id);
      this.vehicleMap.set(item.id, prev ? ({ ...prev, ...item } as T) : (item as T));
    }
    return Array.from(this.vehicleMap.values());
  }

  getCachedVehicles(): T[] {
    return Array.from(this.vehicleMap.values());
  }
}
