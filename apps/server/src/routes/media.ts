import type { FastifyInstance } from 'fastify';
import { TRANSIT_ROUTES } from '../sim/transit-world.js';

type Quality = 'high' | 'medium' | 'low' | 'poster';

function buildCameraSvg(routeId: string, quality: Quality): string {
  const route = TRANSIT_ROUTES.find((r) => r.id === routeId) ?? TRANSIT_ROUTES[0]!;
  const now = new Date().toISOString().slice(11, 19);

  if (quality === 'poster') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 240"><rect width="480" height="240" fill="#ecfdf5"/><rect x="16" y="16" width="448" height="208" rx="14" fill="#ffffff" fill-opacity="0.88" stroke="#10b981" stroke-width="2"/><text x="240" y="112" text-anchor="middle" fill="#064e3b" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="16">${route.name.toUpperCase()}</text><text x="240" y="138" text-anchor="middle" fill="#059669" font-family="monospace" font-size="12">OFFLINE POSTER CACHE</text></svg>`;
  }

  const gridLines =
    quality === 'high'
      ? Array.from({ length: 18 }, (_, i) => {
          const x = 24 + i * 24;
          return `<line x1="${x}" y1="36" x2="${x}" y2="210" stroke="#bbf7d0" stroke-width="1"/>`;
        }).join('')
      : '';

  const telemetryBars =
    quality === 'high' || quality === 'medium'
      ? Array.from({ length: quality === 'high' ? 40 : 12 }, (_, i) => {
          const h = 14 + ((i * 19 + routeId.length * 7) % 46);
          const x = 28 + i * (quality === 'high' ? 10 : 32);
          return `<rect x="${x}" y="${202 - h}" width="${quality === 'high' ? 6 : 18}" height="${h}" rx="3" fill="#10b981" fill-opacity="0.32"/>`;
        }).join('')
      : '';

  const scanOverlay =
    quality === 'high'
      ? `<g opacity="0.35">${Array.from({ length: 30 }, (_, i) => `<line x1="0" y1="${i * 8}" x2="480" y2="${i * 8}" stroke="#a7f3d0" stroke-width="0.6"/>`).join('')}</g>`
      : '';

  const bitrateLabel =
    quality === 'high'
      ? 'HD 1080p · 1.8 Mbps'
      : quality === 'medium'
        ? 'SD 480p · 420 Kbps'
        : 'LQ 240p · 85 Kbps';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 240">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#ecfdf5"/>
      <stop offset="100%" stop-color="#d1fae5"/>
    </linearGradient>
  </defs>
  <rect width="480" height="240" fill="url(#bg)"/>
  ${gridLines}
  ${scanOverlay}
  <path d="M 32 145 Q 150 95 260 135 T 448 110" fill="none" stroke="${route.color}" stroke-opacity="0.28" stroke-width="11" stroke-linecap="round"/>
  <path d="M 32 145 Q 150 95 260 135 T 448 110" fill="none" stroke="${route.color}" stroke-width="${quality === 'low' ? 3 : 4.5}" stroke-linecap="round"/>
  <circle cx="195" cy="119" r="7" fill="${route.color}" stroke="#ffffff" stroke-width="2"/>
  <circle cx="340" cy="126" r="7" fill="#ffffff" stroke="#059669" stroke-width="3"/>
  ${telemetryBars}
  <rect x="14" y="14" width="156" height="26" rx="8" fill="#ffffff" fill-opacity="0.88" stroke="#a7f3d0"/>
  <circle cx="28" cy="27" r="4" fill="#10b981"/>
  <text x="38" y="31" fill="#064e3b" font-family="monospace" font-weight="600" font-size="11">CAM · ${route.id.toUpperCase()}</text>
  <rect x="306" y="14" width="160" height="26" rx="8" fill="#ffffff" fill-opacity="0.88" stroke="#a7f3d0"/>
  <text x="316" y="31" fill="#047857" font-family="monospace" font-weight="600" font-size="11">${bitrateLabel}</text>
  <text x="16" y="228" fill="#059669" font-family="monospace" font-size="10">UTC ${now} · QUALITY=${quality.toUpperCase()}</text>
</svg>`;
}

export function registerMediaRoutes(app: FastifyInstance): void {
  app.get<{ Params: { routeId: string; quality: string } }>(
    '/media/cam/:routeId/:quality',
    async (req, reply) => {
      const q = req.params.quality;
      const quality: Quality =
        q === 'high' || q === 'medium' || q === 'low' || q === 'poster' ? q : 'high';
      const svg = buildCameraSvg(req.params.routeId, quality);

      reply.header('Content-Type', 'image/svg+xml; charset=utf-8');
      reply.header('Cache-Control', 'public, max-age=10');
      reply.header('X-Media-Quality', quality);
      return svg;
    },
  );
}
