# WebPulse Engineering Devlog

---

## Day 1 — Dec 1, 2026: Monorepo Scaffold, Tooling, CI & LiveRoute Ops Baseline

### What Was Built

- **Monorepo & Tooling:** Initialized a TypeScript npm workspaces monorepo (`packages/webpulse`, `apps/server`, `apps/web`, `apps/bench`) with ESLint (flat config + React hooks/refresh rules), Prettier, Vitest, Playwright configuration, and GitHub Actions CI (`.github/workflows/ci.yml`).
- **Backend (`@webpulse/server`):** Built a Fastify server with `@fastify/compress` (gzip/brotli ready), `@fastify/cors`, `@fastify/static` SPA fallback, and a live `TransitWorld` simulation modeling 12 vehicles across 4 corridors (`blue-express`, `red-corridor`, `amber-loop`, `green-cross`). Implemented endpoints:
  - `GET /api/ping` and `GET /api/probe?bytes=...`
  - `GET /api/routes`, `GET /api/vehicles` (supports `sinceSeq` and `compact`), `GET /api/alerts`, `GET /api/analytics`
  - `GET / POST /api/incidents` (server-side `idempotencyKey` deduplication)
  - `GET /api/stream` (SSE live tick feed)
  - `GET /media/cam/:routeId/:quality` (`high`, `medium`, `low`, `poster` SVG telemetry frames)
- **Baseline Demo App (`@webpulse/web` — LiveRoute Ops):** Built the non-adaptive baseline dashboard featuring:
  - Live SVG fleet topology map with route filtering and 12 animated vehicle callsigns
  - Live operations feed & server-computed corridor KPIs (`On-Time %`, `Avg Delay`, `Load`)
  - Corridor camera feed (fixed `high` quality in baseline mode, `~8.1 KB` per frame)
  - Incident dispatch form + live `MetricsBar` (`Requests`, `Failed Reqs`, `Data Transferred`, `Last RTT`, `Lost Actions`)
- **Core Library Skeleton (`@webpulse/core`):** Defined core TypeScript contracts (`NetworkSample`, `Prediction`, `PolicyDecision`, `PolicyState`).

### Key Decisions

- **Custom SVG Transit Map over Tile Servers:** Chose a self-contained SVG corridor topology rather than external map tiles so benchmark traffic reflects application payloads/media and works reliably offline.
- **Idempotency Keys Built Into Day 1 API:** Added `idempotencyKey` deduplication on `POST /api/incidents` upfront so the Day 4 offline outbox replays cleanly with zero duplicate dispatches.
- **Single-Host Readiness:** Configured Fastify to serve `apps/web/dist` automatically when built, allowing one-host deployment with identical API/media/chaos origin behavior.

### Problems Hit & Resolved

1. **React ESLint `react-hooks/refs` error:** Reading `clientRef.current.getMetrics()` inside `useState(...)` initializer triggered `react-hooks/refs`; resolved by passing a literal initial metrics object.
2. **Workspace TypeScript Node globals:** `@webpulse/bench` and `@webpulse/server` required `@types/node` and explicit `"types": ["node"]` in `apps/bench/tsconfig.json`, plus `apps/web/src/vite-env.d.ts` for CSS side-effect imports.
3. **UI Polish from Live Inspection:** Adjusted Amber Inner Loop station coordinates (`Market Sq`, `Riverfront`) to eliminate label overlap with `Tech Park` and `Harbor Gate`, and removed `h-full` from `AlertsFeed` so the right-hand column packs cleanly.

### Real Day 1 Measurements (Observed Locally)

- **Unit Tests:** 2 test files, 2 tests passing (`TransitWorld` simulation + `@webpulse/core` smoke test).
- **Web Production Bundle (`vite build`):** `index.html` `0.51 kB`, CSS `22.69 kB` (`4.99 kB` gzip), JS `244.28 kB` (`75.55 kB` gzip).
- **Live Baseline Browser Verification (`http://localhost:5173/`):**
  - `Requests: 19` -> `205`, `Failed Reqs: 0 (0.0%)`, `Last RTT: 8–22 ms`, `Data Transferred: 46.3 KB` (at 19 requests) -> `510.7 KB` (at 205 requests), `Lost Actions: 0`.
  - Incident submission (`Day 1 Smoke Check`) confirmed `DISPATCHED` end-to-end with zero console or network errors.

### What's Next (Day 2 — Dec 2)

- Implement `@webpulse/core` multi-signal `Monitor` (`probes.ts`, `passive.ts`, rolling time series).
- Build the server-side seeded **Chaos Simulator** (`train-tunnel`, `congested-wifi`, `slow-3g-cliff`, `flapping`, `rural-fade`) with per-session isolation and UI Chaos Controls.
- Build the `@webpulse/bench` Playwright benchmark harness skeleton.
