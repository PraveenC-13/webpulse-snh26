import type { FastifyInstance } from 'fastify';

export function registerHealthRoutes(app: FastifyInstance): void {
  app.get('/api/ping', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { ok: true, serverTs: Date.now() };
  });

  app.get<{ Querystring: { bytes?: string } }>('/api/probe', async (req, reply) => {
    const requested = Number(req.query.bytes ?? 16384);
    const size = Math.min(262_144, Math.max(512, Number.isFinite(requested) ? requested : 16384));
    reply.header('Cache-Control', 'no-store');
    reply.header('Content-Type', 'application/octet-stream');
    return Buffer.alloc(size, 0x57);
  });
}
