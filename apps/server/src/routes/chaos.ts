import type { FastifyInstance } from 'fastify';
import type { ChaosEngine, ManualChaosOverride } from '../chaos/engine.js';
import { extractChaosSessionId } from '../chaos/middleware.js';
import {
  CHAOS_PROFILES,
  CHAOS_PROFILE_LIST,
  type ChaosProfileId,
} from '../chaos/profiles.js';

interface StartChaosBody {
  profileId?: string;
  seed?: number;
  timeScale?: number;
  loop?: boolean;
  sessionId?: string;
}

interface OverrideChaosBody extends Partial<ManualChaosOverride> {
  sessionId?: string;
  seed?: number;
}

export function registerChaosRoutes(app: FastifyInstance, chaos: ChaosEngine): void {
  app.get('/api/chaos/profiles', async () => {
    return { profiles: CHAOS_PROFILE_LIST };
  });

  app.get('/api/chaos/status', async (req) => {
    const sessionId = extractChaosSessionId(req);
    return chaos.getStatus(sessionId);
  });

  app.post<{ Body: StartChaosBody }>('/api/chaos/start', async (req, reply) => {
    const body = req.body ?? {};
    const profileId = body.profileId as ChaosProfileId | undefined;
    if (!profileId || !(profileId in CHAOS_PROFILES)) {
      return reply.code(400).send({
        error: `Invalid profileId. Expected one of: ${Object.keys(CHAOS_PROFILES).join(', ')}`,
      });
    }

    const sessionId = body.sessionId?.trim() || extractChaosSessionId(req);
    const status = chaos.startProfile(sessionId, profileId, {
      seed: typeof body.seed === 'number' ? body.seed : undefined,
      timeScale: typeof body.timeScale === 'number' ? body.timeScale : undefined,
      loop: typeof body.loop === 'boolean' ? body.loop : false,
    });
    return status;
  });

  app.post<{ Body: { sessionId?: string } }>('/api/chaos/stop', async (req) => {
    const sessionId = req.body?.sessionId?.trim() || extractChaosSessionId(req);
    return chaos.stop(sessionId);
  });

  app.post<{ Body: OverrideChaosBody }>('/api/chaos/override', async (req) => {
    const body = req.body ?? {};
    const sessionId = body.sessionId?.trim() || extractChaosSessionId(req);
    return chaos.setManualOverride(
      sessionId,
      {
        rttMs: Math.max(0, Number(body.rttMs ?? 40)),
        jitterMs: Math.max(0, Number(body.jitterMs ?? 10)),
        bandwidthKbps: Math.max(0, Number(body.bandwidthKbps ?? 10000)),
        lossRate: Math.min(1, Math.max(0, Number(body.lossRate ?? 0))),
        outage: Boolean(body.outage),
      },
      typeof body.seed === 'number' ? body.seed : 1337,
    );
  });
}
