import type { FastifyInstance } from 'fastify';
import type { ChaosEngine } from '../chaos/engine.js';
import { extractChaosSessionId } from '../chaos/middleware.js';
import type { TransitWorld } from '../sim/transit-world.js';

export function registerStreamRoutes(
  app: FastifyInstance,
  world: TransitWorld,
  chaos: ChaosEngine,
): void {
  app.get<{ Querystring: { intervalMs?: string; compact?: string } }>(
    '/api/stream',
    async (req, reply) => {
      const rawInterval = Number(req.query.intervalMs ?? 1000);
      const intervalMs = Math.min(
        10_000,
        Math.max(500, Number.isFinite(rawInterval) ? rawInterval : 1000),
      );
      const compact = req.query.compact === '1' || req.query.compact === 'true';
      const sessionId = extractChaosSessionId(req);

      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      let lastSeq = 0;

      const push = () => {
        const decision = chaos.sampleRequestDecision(sessionId);
        if (decision.shouldDrop) {
          if (decision.condition.outage) {
            // Drop SSE connection on simulated hard outage so client must handle reconnect/backoff
            clearInterval(timer);
            reply.raw.end();
          }
          return;
        }

        const snapshot = world.getSnapshot(lastSeq, compact);
        const alerts = world.getAlerts(lastSeq);
        lastSeq = snapshot.seq;
        const payload = JSON.stringify({
          seq: snapshot.seq,
          mode: snapshot.mode,
          vehicles: snapshot.vehicles,
          alerts: alerts.alerts,
          ts: Date.now(),
        });
        reply.raw.write(`event: tick\ndata: ${payload}\n\n`);
      };

      push();
      const timer = setInterval(push, intervalMs);

      req.raw.on('close', () => {
        clearInterval(timer);
      });
    },
  );
}
