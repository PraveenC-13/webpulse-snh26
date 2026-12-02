import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { ChaosEngine } from './chaos/engine.js';
import { registerChaosMiddleware } from './chaos/middleware.js';
import { registerChaosRoutes } from './routes/chaos.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerIncidentRoutes } from './routes/incidents.js';
import { registerMediaRoutes } from './routes/media.js';
import { registerStreamRoutes } from './routes/stream.js';
import { registerTransitRoutes } from './routes/transit.js';
import { TransitWorld } from './sim/transit-world.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function buildServer() {
  const app = Fastify({ logger: false });
  const world = new TransitWorld();
  const chaos = new ChaosEngine();

  await app.register(cors, {
    origin: true,
    exposedHeaders: [
      'X-Media-Quality',
      'X-Payload-Mode',
      'Content-Encoding',
      'X-Chaos-Profile',
      'X-Chaos-Phase',
      'X-Chaos-Rtt',
    ],
  });

  await app.register(compress, {
    global: true,
    threshold: 256,
  });

  registerChaosMiddleware(app, chaos);

  registerChaosRoutes(app, chaos);
  registerHealthRoutes(app);
  registerTransitRoutes(app, world);
  registerIncidentRoutes(app, world);
  registerStreamRoutes(app, world, chaos);
  registerMediaRoutes(app);

  const webDistDir = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistDir)) {
    await app.register(fastifyStatic, {
      root: webDistDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/media/')) {
        return reply.code(404).send({ error: 'Not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  world.start();

  app.addHook('onClose', async () => {
    world.stop();
  });

  return app;
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  const app = await buildServer();
  await app.listen({ port, host });
  console.log(`[server] LiveRoute Ops + WebPulse backend listening on http://${host}:${port}`);
}
