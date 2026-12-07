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

---

## Day 2 — Dec 2, 2026: Multi-Signal Monitor, Seeded Chaos Simulator & Benchmark Skeleton

### What Was Built

- **Seeded Chaos Simulator (`@webpulse/server`):** Implemented Mulberry32 deterministic PRNG (`prng.ts`), 5 scripted network degradation profiles (`train-tunnel`, `congested-wifi`, `slow-3g-cliff`, `flapping`, `rural-fade`) in `profiles.ts`, per-session `ChaosEngine` (`engine.ts`), Fastify `onRequest` / `onSend` latency, jitter, packet-drop, and bandwidth-throttling middleware (`middleware.ts`), SSE drop handling (`routes/stream.ts`), and `/api/chaos/*` control endpoints (`routes/chaos.ts`).
- **Multi-Signal Network Monitor (`@webpulse/core`):** Implemented `runPingProbe` & `runThroughputProbe` (`monitor/probes.ts`), `PassiveSignalCollector` using `PerformanceObserver`, `online`/`offline` listeners, and optional Chromium-only `navigator.connection` hint (`monitor/passive.ts`), plus the 1Hz `NetworkMonitor` orchestrator (`monitor/index.ts`) emitting rolling `{ rttMs, throughputKbps, jitterMs, lossRate, online, source }`.
- **Chaos Controls & Live Monitor HUD (`@webpulse/web`):** Added `ChaosControls.tsx` for interactive scenario playback (seed, loop, live phase progress bar, simulated RTT/jitter/cap/drop telemetry) and wired `NetworkMonitor` live metrics into the command center header.
- **Benchmark Harness Skeleton (`@webpulse/bench`):** Added `scenarios.ts`, `report.ts` (mean/p95 & Markdown report generator), `run-bench.ts` Playwright runner, and `test/smoke.spec.ts`.

### Key Decisions

- **Session-Scoped Chaos Isolation:** Keyed chaos sessions by `X-Chaos-Session` / `?chaosSession=` so A/B split-screen frames and concurrent users share/isolate deterministic conditions without cross-talk.
- **Bandwidth Throttling in `onSend`:** Measured response payload byte length and injected proportional transfer delay under active caps so throughput probes and camera frames exhibit genuine bandwidth degradation.

### Problems Hit & Resolved

- **Version Constant Test:** Bumping `WEBPULSE_VERSION` to `0.2.0` surfaced a rigid assertion in `smoke.test.ts`; updated to a semver check.
- **Playwright Bench DOM Types:** Added `"DOM"` to `apps/bench/tsconfig.json` `lib` for `page.evaluate` browser globals.

### What's Next (Day 3 — Dec 3)

- Build **Predictor v1** (`features.ts`, `score.ts`, `evaluator.ts`) with EWMA, OLS RTT slope, jitter ratio, throughput decay, explainable `reasons[]`, and rolling precision/recall/lead-time tracking.
- Add live Predicted-vs-Actual RTT SVG chart and the **WebPulse Inspector** side panel.

---

## Day 3 — Dec 3, 2026: Predictor v1, Ground-Truth Evaluator & WebPulse Inspector

### What Was Built

- **Explainable Predictor v1 (`@webpulse/core/predictor`):**
  - Feature extraction (`features.ts`): EWMA RTT, OLS linear RTT trend slope (`ms/s`), jitter expansion ratio against baseline, throughput decay ratio, and recent packet loss rate.
  - Logistic degradation scorer (`score.ts`): Outputs 15-second degradation probability `pDegradation15s`, confidence, forward-projected `expectedRttMs`, and human-readable `reasons[]` (`"RTT rising +X ms/s"`, `"Jitter Yx baseline"`, `"Throughput down Z%"`).
  - Rolling Evaluator (`evaluator.ts`): Scores predictions against actual degradation onset within `(t, t + 15s]` to compute live `precision`, `recall`, `F1`, and episode `meanLeadTimeSec`.
- **WebPulse Inspector Panel (`@webpulse/web`):** Added `InspectorPanel.tsx` displaying live health gauge (`0-100`), `P(Degrade 15s)` & confidence, live SVG Predicted-vs-Actual RTT dual-line chart with `420ms` SLO threshold, explainable `"Why Predictor Fired"` list, rolling precision/recall/lead-time bar, and timestamped policy log.

### Key Decisions

- **Explainable Logistic Scorer over Black-Box Weights:** Kept Predictor v1 transparent and deterministic so operators (and judges) immediately see _which_ physical signal drove each `WARNING` transition.
- **Non-Degraded Pending Window in Evaluator:** Evaluated predictions starting only from non-degraded timestamps so recall and lead time measure genuine advance forecasting rather than trivial mid-outage alerts.

### Verification Metrics

- **Predictor Unit Tests (`packages/webpulse/test/predictor.test.ts`):** Verified nominal link stays `< 0.25` risk, warning ramp triggers `>= 0.55` before outage onset, and synthetic tunnel run achieves positive lead time (`>= 2s`) and high precision.
- **Total Unit Tests:** 5 files, 10 tests passing.

### What's Next (Day 4 — Dec 4)

- Implement the **Policy Engine** with hysteresis and all **7 Actuators** (Service Worker prefetch, Priority request queue, Adaptive sync + delta payloads, Media quality ladder, Compression/compact payloads, IndexedDB SWR/offline-first cache, Local Web Worker compute offload) plus the zero-loss **Offline Outbox**.

---

## Day 4 — Dec 4, 2026: Policy Engine, All 7 Actuators, Service Worker & Offline Outbox

### What Was Built

- **Policy Engine (`@webpulse/core/actuators/policy-engine.ts`):** Hysteresis-protected state machine mapping `GOOD / WARNING / DEGRADED / OFFLINE` to unified actuator directives (immediate escalation on degradation, 3-tick cooldown on step-down recovery).
- **All 7 Proactive Actuators (`@webpulse/core/actuators` & `/sw.js`):**
  1. **Service Worker Prefetch (`sw-bridge.ts` + `public/sw.js`):** Prefetches `/api/routes`, `/api/vehicles?compact=1`, and poster frames on `WARNING` transition; isolates caching strictly to `X-WebPulse-SW: 1` requests so Baseline mode stays uncached.
  2. **Priority Request Queue (`priority-queue.ts`):** Deduplicates in-flight GETs, defers `background` tasks during degradation, and retries `critical` tasks with exponential backoff.
  3. **Adaptive Sync (`adaptive-sync.ts`):** Steps sync cadence (`1s -> 2.5s -> 5s -> paused offline`) and switches full snapshots to `sinceSeq` delta payloads.
  4. **Media Quality Ladder (`media-ladder.ts`):** Automatically steps corridor camera feed across `high / medium / low / poster` with conservative upgrade hysteresis.
  5. **Compression & Payload Minimization:** Fastify `@fastify/compress` (br/gzip) paired with `compact=1` minimal field projection under `DEGRADED`/`OFFLINE`.
  6. **IndexedDB + SW Cache (`cache-store.ts`):** Stale-while-revalidate during `WARNING` and automatic `cache-first` offline fallback on `DEGRADED`/`OFFLINE`.
  7. **Local Compute Offload (`compute-bridge.ts`):** Shifts corridor KPI and delay aggregation off-main-thread to a Web Worker over cached fleet snapshots (`computedBy: 'local-worker'`).
- **Zero-Loss Offline Outbox (`outbox.ts` + `IncidentForm.tsx` + `apps/bench/test/offline-outbox.spec.ts`):** Persists failed/offline incident dispatches in IndexedDB with UUID `idempotencyKey`s and flushes automatically on recovery.

### Verification Metrics

- **Unit Tests (`policy-engine.test.ts`):** Verified hysteresis cooldown, background deferral/flush, media ladder stepping, delta merging, local analytics computation, and outbox replay.
- **Total Unit Tests:** 6 files, 15 tests passing.

### What's Next (Day 5 — Dec 5)

- Build the **A/B Split-Screen Hero View** (`/ab`) and **/benchmark** visualization page.
- Execute full `N >= 10` Playwright benchmarks across all 5 chaos profiles and E2E specs.
- Complete architecture & demo-script docs, verify single-host production serving, and submit.

---

## Day 5 — Dec 5, 2026: A/B Split-Screen Hero Mode, Full N=10 Benchmarks & Release Docs

### What Was Built

- **A/B Split-Screen Hero View (`/ab` — `ABSplitPage.tsx`):** Side-by-side comparison running Baseline (`WebPulse OFF`) on the left and WebPulse (`WebPulse ON`) on the right under the exact same seeded `chaosSessionId` and shared `ChaosControls`.
- **Benchmark Visualization Page (`/benchmark` — `BenchmarkPage.tsx`):** Loads `benchmark-results.json` and renders summary KPI cards, per-scenario Failed Requests & Bytes Transferred comparison charts, and the full mean/p95 metrics table.
- **Single-Host Production Packaging:** Added `render.yaml` and `Dockerfile` for one-click single-host deployment (`npm ci && npm run build && npm start`).
- **Complete Documentation:** Wrote `docs/architecture.md`, `docs/demo-script.md`, updated `README.md` with full results, screenshots, architecture, and limitations.

### Real N=10 Playwright Benchmark Results (5 Scenarios × 2 Modes × 10 Runs = 100 Runs, `timeScale=4x`)

- **`train-tunnel`:** Failed Requests `11.4 -> 2.1` (-81.6%), Bytes `68.1 -> 55.6 KB` (-18.4%), Lost Actions `1.0 -> 0`, Predictor `100%` precision / `1.5s` lead time (`~6.0s` at `1x`).
- **`congested-wifi`:** Failed Requests `3.0 -> 1.0` (-66.7%), Bytes `93.1 -> 61.1 KB` (-34.4%), Lost Actions `0.3 -> 0`, p95 Latency `838.8 -> 619.7 ms`, Predictor `100%` precision / `1.5s` lead time.
- **`slow-3g-cliff`:** Failed Requests `2.2 -> 0.9` (-59.1%), Bytes `97.2 -> 62.5 KB` (-35.7%), Lost Actions `0.1 -> 0`, p95 Latency `1517.7 -> 920.2 ms`, Predictor `100%` precision / `1.2s` lead time.
- **`flapping`:** Failed Requests `11.2 -> 5.8` (-48.2%), Bytes `65.8 -> 49.9 KB` (-24.2%), Lost Actions `0.3 -> 0`, Predictor `100%` precision / `1.6s` lead time.
- **`rural-fade`:** Failed Requests `5.4 -> 3.6` (-33.3%), Bytes `85.4 -> 68.2 KB` (-20.1%), p95 Latency `959.7 -> 625.5 ms`, Predictor `100%` precision / `1.5s` lead time.

### Verification

- **Unit Tests:** 6 files, 15 tests passing (`vitest run`).
- **Playwright E2E:** 2 specs (`smoke.spec.ts`, `offline-outbox.spec.ts`) passing (`9.7s`).
- **Production Verification:** Verified `/`, `/ab`, and `/benchmark` live on single-host Fastify (`http://127.0.0.1:3001`) with zero page errors.

---

## Day 6 — Dec 6, 2026: Typography System & Light Mint-White Glassmorphism Foundation

### What Was Built

- **Multi-Font Typography (`apps/web/index.html`, `index.css`):** Integrated `Space Grotesk` (geometric display headings), `Plus Jakarta Sans` (clean UI copy), and `JetBrains Mono` (telemetry counters, badges, and logs).
- **Light-Green & White Glassmorphism Theme (`index.css`):** Replaced the dark palette with a luminous white-to-mint atmospheric radial mesh background paired with `.glass-card`, `.glass-subtle`, and `.glass-nav` frosted translucent surfaces (`backdrop-filter: blur(20px) saturate(165%)`).
- **Core Component & Media Redesign:** Updated `apps/server/src/routes/media.ts` SVG camera frames, `TransitMap.tsx`, `MediaFeed.tsx`, `MetricsBar.tsx`, and `ChaosControls.tsx` for cohesive light-emerald contrast.

---

## Day 7 — Dec 7, 2026: Glassmorphic Inspector, A/B & Benchmark Polish and Verification

### What Was Built

- **Inspector, Feeds & Hero Views:** Upgraded `InspectorPanel.tsx` (adding an emerald area-gradient fill to the Predicted-vs-Actual RTT SVG chart), `AlertsFeed.tsx`, `IncidentForm.tsx`, `ABSplitPage.tsx`, `BenchmarkPage.tsx`, and `App.tsx` (adding the live 4-stage Predictive Control Loop pipeline banner).
- **Refreshed Screenshots & Verification:** Re-verified `lint`, `format:check`, `typecheck`, `15` Vitest unit tests, production build (`312.60 kB` / `92.06 kB` gzip), `2` Playwright E2E tests (`10.3s`), and updated `docs/screenshots/{dashboard,ab-split,benchmark}.png`.
