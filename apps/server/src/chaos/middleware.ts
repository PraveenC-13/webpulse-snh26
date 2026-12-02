import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ChaosCondition } from './profiles.js';
import type { ChaosEngine } from './engine.js';

declare module 'fastify' {
  interface FastifyRequest {
    chaosCondition?: ChaosCondition;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractChaosSessionId(req: FastifyRequest): string {
  const headerVal = req.headers['x-chaos-session'];
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }
  const query = req.query as Record<string, unknown> | undefined;
  if (query && typeof query.chaosSession === 'string' && query.chaosSession.trim()) {
    return query.chaosSession.trim();
  }
  return 'default';
}

function shouldApplyChaos(url: string): boolean {
  if (url.startsWith('/api/chaos')) return false;
  return url.startsWith('/api/') || url.startsWith('/media/');
}

export function registerChaosMiddleware(app: FastifyInstance, chaos: ChaosEngine): void {
  app.addHook('onRequest', async (req, reply) => {
    if (!shouldApplyChaos(req.url)) return;

    const sessionId = extractChaosSessionId(req);
    const { condition, shouldDrop, delayMs } = chaos.sampleRequestDecision(sessionId);
    req.chaosCondition = condition;

    reply.header('X-Chaos-Profile', condition.profileId);
    reply.header('X-Chaos-Phase', condition.phase);
    reply.header('X-Chaos-Rtt', String(condition.rttMs));

    if (delayMs > 0) {
      await sleep(delayMs);
    }

    if (shouldDrop) {
      return reply.code(503).send({
        error: 'Simulated network degradation drop',
        chaosProfile: condition.profileId,
        chaosPhase: condition.phase,
        outage: condition.outage,
      });
    }
  });

  app.addHook('onSend', async (req, reply, payload) => {
    const cond = req.chaosCondition;
    if (!cond || cond.bandwidthKbps <= 0 || cond.bandwidthKbps >= 20000) {
      return payload;
    }

    if (reply.statusCode >= 500) {
      return payload;
    }

    let byteLength = 0;
    if (typeof payload === 'string') {
      byteLength = Buffer.byteLength(payload, 'utf8');
    } else if (Buffer.isBuffer(payload)) {
      byteLength = payload.byteLength;
    }

    if (byteLength > 0) {
      const transferMs = Math.min(
        4500,
        Math.round(((byteLength * 8) / (cond.bandwidthKbps * 1000)) * 1000),
      );
      if (transferMs > 5) {
        await sleep(transferMs);
      }
    }

    return payload;
  });
}
