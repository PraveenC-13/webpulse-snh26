import type { FastifyInstance } from 'fastify';
import type { AlertSeverity, TransitWorld } from '../sim/transit-world.js';

interface IncidentBody {
  idempotencyKey?: string;
  title?: string;
  routeId?: string;
  severity?: AlertSeverity;
  description?: string;
}

export function registerIncidentRoutes(app: FastifyInstance, world: TransitWorld): void {
  app.get('/api/incidents', async () => {
    return { incidents: world.listIncidents() };
  });

  app.post<{ Body: IncidentBody }>('/api/incidents', async (req, reply) => {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const routeId = typeof body.routeId === 'string' ? body.routeId.trim() : 'blue-express';
    const severity: AlertSeverity =
      body.severity === 'critical' || body.severity === 'warning' || body.severity === 'info'
        ? body.severity
        : 'warning';
    const description = typeof body.description === 'string' ? body.description.trim() : '';

    if (!title) {
      return reply.code(400).send({ error: 'Incident title is required' });
    }

    const result = world.submitIncident({
      idempotencyKey: body.idempotencyKey,
      title,
      routeId,
      severity,
      description,
    });

    return reply.code(result.created ? 201 : 200).send(result);
  });
}
