import type { FastifyInstance } from 'fastify';
import { TRANSIT_ROUTES, type TransitWorld } from '../sim/transit-world.js';

export function registerTransitRoutes(app: FastifyInstance, world: TransitWorld): void {
  app.get('/api/routes', async () => {
    return { routes: TRANSIT_ROUTES };
  });

  app.get<{ Querystring: { sinceSeq?: string; compact?: string } }>(
    '/api/vehicles',
    async (req) => {
      const sinceSeq = Number(req.query.sinceSeq ?? 0);
      const compact = req.query.compact === '1' || req.query.compact === 'true';
      return world.getSnapshot(Number.isFinite(sinceSeq) ? sinceSeq : 0, compact);
    },
  );

  app.get<{ Querystring: { sinceSeq?: string } }>('/api/alerts', async (req) => {
    const sinceSeq = Number(req.query.sinceSeq ?? 0);
    return world.getAlerts(Number.isFinite(sinceSeq) ? sinceSeq : 0);
  });

  app.get('/api/analytics', async () => {
    return world.getAnalytics();
  });
}
