import { describe, expect, it } from 'vitest';
import { TransitWorld } from '../src/sim/transit-world.js';

describe('TransitWorld', () => {
  it('advances vehicle positions and deduplicates incidents by idempotencyKey', () => {
    const world = new TransitWorld();
    const initial = world.getSnapshot(0, false);
    expect(initial.vehicles.length).toBe(12);

    world.step();
    const delta = world.getSnapshot(initial.seq, true);
    expect(delta.mode).toBe('delta');
    expect(delta.vehicles.length).toBe(12);

    const first = world.submitIncident({
      idempotencyKey: 'key-123',
      title: 'Signal outage',
      routeId: 'blue-express',
      severity: 'critical',
      description: 'Eastbound track circuit fault',
    });
    const duplicate = world.submitIncident({
      idempotencyKey: 'key-123',
      title: 'Signal outage',
      routeId: 'blue-express',
      severity: 'critical',
      description: 'Eastbound track circuit fault',
    });

    expect(first.created).toBe(true);
    expect(duplicate.created).toBe(false);
    expect(duplicate.incident.id).toBe(first.incident.id);
  });
});
