# WebPulse — Predictive Network-Aware Web Platform (`SNH-WD-04`)

[![CI](https://github.com/PraveenC-13/webpulse-snh26/actions/workflows/ci.yml/badge.svg)](https://github.com/PraveenC-13/webpulse-snh26/actions/workflows/ci.yml)

> **SpectoV National Hackathon 2026 (SNH'26) — Web Development Track**
>
> **LiveRoute Ops**: A live transit-operations command center powered by **`@webpulse/core`**, predicting connectivity degradation up to 15 seconds ahead and proactively adapting sync, media, caching, compression, and compute location _before_ requests fail.

---

## Problem Statement

Modern web apps are **reactive**: they keep firing full payloads, HD media, and remote analytics calls until TCP connections stall or drop, resulting in failed requests, wasted bandwidth, UI freezes, and lost operator actions.

## Solution

**WebPulse** embeds a client-first predictive control loop directly inside the browser (`packages/webpulse`) and demonstrates it inside **LiveRoute Ops** (`apps/web`) against a deterministic server-side **Chaos Simulator** (`apps/server`):

1. **Multi-Signal Monitor:** Blends active RTT pings (`/api/ping`) and 4 KB throughput probes (`/api/probe`) with passive `PerformanceObserver` resource timings, request error outcomes, `online`/`offline` events, and optional Chromium-only `navigator.connection` hints.
2. **Explainable 15s Horizon Predictor:** Computes rolling EWMA RTT, OLS RTT trend slope (`ms/s`), jitter expansion ratio, throughput decay, and packet loss into `{ pDegradation15s, confidence, expectedRttMs, horizonSec: 15, reasons[] }`, alongside a rolling ground-truth evaluator (`precision`, `recall`, `meanLeadTimeSec`).
3. **Hysteresis Policy Engine & 7 Proactive Actuators:**
   - **Service Worker Prefetch (`public/sw.js`):** Warms `/api/routes`, `/api/vehicles?compact=1`, and poster frames on `WARNING`.
   - **Priority Request Queue:** Deduplicates in-flight GETs, defers `background` requests during degradation, and retries `critical` tasks with exponential backoff.
   - **Adaptive Sync:** Steps cadence (`1s -> 2.5s -> 5s -> paused offline`) and switches full snapshots to `sinceSeq` compact deltas.
   - **Media Quality Ladder:** Steps corridor camera frames across `high -> medium -> low -> poster` with conservative upgrade hysteresis.
   - **Compression & Payload Minimization:** Fastify Brotli/Gzip (`@fastify/compress`) + `compact=1` field-stripped JSON.
   - **IndexedDB + SW Cache:** Stale-while-revalidate on `WARNING`, automatic `cache-first` offline fallback on `DEGRADED`/`OFFLINE`.
   - **Local Compute Offload:** Moves corridor KPI & delay aggregation to a Web Worker (`computedBy: 'local-worker'`) over cached fleet snapshots.
   - **Zero-Loss Offline Outbox:** Persists offline incident dispatches in IndexedDB with UUID `idempotencyKey`s and replays reliably on reconnect.

---

## Architecture Diagram

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                         BROWSER (LiveRoute Ops)                           │
│                                                                           │
│  [Multi-Signal Monitor] ──▶ [Predictor v1 (15s)] ──▶ [Policy Engine FSM]  │
│    • RTT & BW Probes          • EWMA + OLS Slope       GOOD               │
│    • PerformanceObserver      • Jitter Ratio           WARNING (Prefetch) │
│    • Error / Offline Events   • Explainable reasons[]  DEGRADED (Cache)   │
│                                                        OFFLINE (Outbox)   │
│         │                                                    │            │
│         ▼                                                    ▼            │
│  [Web Worker Compute]  ◀── [7 Proactive Actuators + IndexedDB + SW /sw.js]│
└───────────────────────────────────────┬───────────────────────────────────┘
                                        │ X-Chaos-Session / X-WebPulse-SW
                                        ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                    FASTIFY SERVER (Single-Host Origin)                    │
│                                                                           │
│  [Seeded Chaos Middleware] ──▶ [TransitWorld API / SSE / Media / Outbox]  │
│   • train-tunnel, congested-wifi, slow-3g-cliff, flapping, rural-fade     │
│   • Brotli/Gzip compression + idempotencyKey deduplication + SPA static   │
└───────────────────────────────────────────────────────────────────────────┘
```

See [docs/architecture.md](docs/architecture.md) and [docs/demo-script.md](docs/demo-script.md) for deep dives.

---

## Screenshots

### Command Center & WebPulse Inspector (`/`)

![LiveRoute Ops Command Center & Inspector](docs/screenshots/dashboard.png)

### Hero A/B Split-Screen Demo (`/ab`)

![A/B Split-Screen Demo under Train Tunnel Chaos](docs/screenshots/ab-split.png)

### Automated Playwright Benchmark View (`/benchmark`)

![Automated Playwright Benchmark Dashboard](docs/screenshots/benchmark.png)

---

## How Prediction Works

Every second, `NetworkMonitor` outputs a `NetworkSample` (`{ rttMs, throughputKbps, jitterMs, lossRate, online }`). `predictDegradation()` extracts five normalized features over the trailing window:

- **RTT Trend Slope (`ms/s`):** Ordinary least-squares regression over the last 10 samples (catches rising latency ramps _before_ crossing SLO thresholds).
- **EWMA RTT Elevation:** Exponentially weighted latency above baseline (`75ms`).
- **Jitter Ratio:** Rolling RTT standard deviation relative to nominal baseline jitter.
- **Throughput Decay:** Recent 3-sample bandwidth drop relative to earlier window peak.
- **Loss Rate & Link State:** Sliding 6s request failure/timeout ratio + probe reachability.

A weighted logistic score produces `pDegradation15s` (`0..1`) and human-readable `reasons[]`. When `pDegradation15s >= 0.55`, the policy engine enters `WARNING` and fires prefetching, delta-sync, media step-down, and local worker compute _before_ the cliff hits.

---

## Benchmark Results (Baseline vs. WebPulse)

Generated automatically by Playwright (`npm run bench`, `N = 10` runs per scenario & mode across all 5 deterministic chaos profiles at `timeScale = 4x`). Full report: [docs/benchmark-results.md](docs/benchmark-results.md).

| Scenario         | Mode         | Failed Reqs (mean / p95) |  Bytes (KB mean / p95)   | Lost Actions (mean) | p95 Latency (ms mean) | Predictor Precision / Recall / Lead (s) |
| :--------------- | :----------- | :----------------------: | :----------------------: | :-----------------: | :-------------------: | :-------------------------------------: |
| `train-tunnel`   | **baseline** |        11.4 / 13         |       68.1 / 76.1        |          1          |         322.3         |                    —                    |
| `train-tunnel`   | **webpulse** |   **2.1 / 3** (-81.6%)   | **55.6 / 66.9** (-18.4%) |        **0**        |         428.8         |            100% / 39% / 1.5s            |
| `congested-wifi` | **baseline** |          3 / 5           |       93.1 / 111.6       |         0.3         |         838.8         |                    —                    |
| `congested-wifi` | **webpulse** |    **1 / 3** (-66.7%)    | **61.1 / 79.7** (-34.4%) |        **0**        |       **619.7**       |            100% / 53% / 1.5s            |
| `slow-3g-cliff`  | **baseline** |         2.2 / 4          |       97.2 / 112.7       |         0.1         |        1517.7         |                    —                    |
| `slow-3g-cliff`  | **webpulse** |   **0.9 / 3** (-59.1%)   | **62.5 / 84.8** (-35.7%) |        **0**        |       **920.2**       |            100% / 27% / 1.2s            |
| `flapping`       | **baseline** |        11.2 / 14         |       65.8 / 73.7        |         0.3         |         362.6         |                    —                    |
| `flapping`       | **webpulse** |  **5.8 / 13** (-48.2%)   | **49.9 / 58.6** (-24.2%) |        **0**        |         530.4         |            100% / 52% / 1.6s            |
| `rural-fade`     | **baseline** |         5.4 / 7          |       85.4 / 95.8        |          0          |         959.7         |                    —                    |
| `rural-fade`     | **webpulse** |   **3.6 / 9** (-33.3%)   | **68.2 / 81.8** (-20.1%) |        **0**        |       **625.5**       |            100% / 28% / 1.5s            |

> Note: Benchmark runs execute at `timeScale = 4x`, so a `1.2s–1.6s` measured lead time corresponds to `4.8s–6.4s` on the `1x` chaos profile timeline.

---

## Quick Start & Commands

```bash
npm install
npm run dev          # Starts Fastify (:3001) + Vite (:5173) concurrently
```

### Production Single-Host Run & Deployment

```bash
npm run build        # Builds @webpulse/core, @webpulse/server, and @webpulse/web
npm start            # Fastify serves SPA + API + Media + Chaos Simulator on $PORT (default 3001)
```

Includes [render.yaml](render.yaml) and [Dockerfile](Dockerfile) for one-click cloud deployment.

### Verification & Benchmarks

```bash
npm run lint         # ESLint across all workspaces
npm run format:check # Prettier verification
npm run typecheck    # TypeScript strict check across all workspaces
npm test             # Vitest unit tests (15 tests across 6 suites)
npm run test:e2e     # Playwright E2E specs (smoke + offline outbox replay)
npm run bench        # Reproduces N=10 benchmark suite -> docs/benchmark-results.md
```

---

## Daily Build Progress

- [x] **Day 1 (Dec 1):** Monorepo scaffold, ESLint/Prettier/Vitest/Playwright, GitHub Actions CI, Fastify `TransitWorld` API + SSE + media variants, LiveRoute Ops baseline UI (`day-1`)
- [x] **Day 2 (Dec 2):** `@webpulse/core` Monitor + Seeded Chaos Simulator + Playwright benchmark skeleton (`day-2`)
- [x] **Day 3 (Dec 3):** Predictor v1 + live predicted-vs-actual RTT chart + WebPulse Inspector panel (`day-3`)
- [x] **Day 4 (Dec 4):** Policy engine + all 7 actuators + Service Worker + Web Worker + offline outbox (`day-4`)
- [x] **Day 5 (Dec 5):** A/B split-screen mode, full `N=10` benchmarks, `/benchmark` page, single-host packaging, screenshots & demo script (`day-5`)
- [x] **Day 6 (Dec 6):** Multi-font typography (`Space Grotesk` / `Plus Jakarta Sans` / `JetBrains Mono`) & light-green/white glassmorphism foundation (`day-6`)
- [x] **Day 7 (Dec 7):** Glassmorphic Inspector, A/B, & Benchmark UI polish, live pipeline HUD, E2E verification & refreshed screenshots (`day-7`)

---

## Honest Limitations

- **`navigator.connection` Browser Support:** The Network Information API is Chromium-only and non-standard; WebPulse treats it strictly as an optional hint alongside cross-browser active probes and `PerformanceObserver` timing.
- **Probabilistic Forecasting:** Predictions rely on observable leading indicators (RTT slope, jitter growth, throughput drop). Instantaneous physical link cuts with zero ramp trigger reactive `OFFLINE` failover rather than advance `WARNING` prefetch.
- **Service Worker Scope:** Service Worker caching uses explicit `X-WebPulse-SW: 1` opt-in headers so A/B Baseline comparisons stay isolated; in standalone production apps without A/B testing, standard route matching can be used directly.

## Future Work

- **Online Logistic Regression (Predictor v2):** Incremental SGD weight updates in browser IndexedDB tuned to each user's network environment.
- **WebRTC / WebTransport Telemetry:** Incorporating transport-layer packet pacing & QUIC congestion signals when available.
