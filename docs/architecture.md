# WebPulse Architecture (`@webpulse/core` + LiveRoute Ops)

## 1. System Overview

WebPulse shifts web applications from **reactive failure handling** to **proactive, prediction-driven adaptation** across a unified 4-stage pipeline:

```text
[ Multi-Signal Monitor ] ---> [ 15s Horizon Predictor ] ---> [ Policy Engine ] ---> [ 7 Proactive Actuators ]
  • Active RTT/BW probes        • EWMA RTT                   • Hysteresis FSM       1. SW Critical Prefetch
  • PerformanceObserver         • OLS Slope (ms/s)             GOOD                 2. Priority Request Queue
  • Request failure rate        • Jitter ratio                 WARNING              3. Adaptive Delta Sync
  • online/offline events       • Throughput decay             DEGRADED             4. Media Quality Ladder
  • Optional NetworkInfo        • Explainable reasons[]        OFFLINE              5. Brotli/Gzip + Compact
                                                                                    6. IndexedDB SWR / Offline
                                                                                    7. Local Web Worker Compute
```

---

## 2. Package & App Responsibilities

- **`packages/webpulse` (`@webpulse/core`):** Zero-bloat TypeScript library usable in any browser app.
  - `monitor/`: Runs 1Hz signal aggregation blending active probes (`/api/ping`, `/api/probe`) with passive `PerformanceObserver` resource timing, request error outcomes, and optional Chromium-only `navigator.connection` hints.
  - `predictor/`: Computes rolling EWMA, OLS RTT slope (`ms/s`), jitter expansion ratio, and throughput decay to output `{ pDegradation15s, confidence, expectedRttMs, horizonSec: 15, reasons[] }`. Includes `PredictionEvaluator` to score precision, recall, and lead time against actual degradation onset.
  - `actuators/`: `PolicyEngine` (escalates immediately, requires 3 consecutive healthy ticks per step-down to prevent flapping) driving `PriorityRequestQueue`, `AdaptiveSyncController`, `MediaLadder`, `CacheStore` (IndexedDB), `OfflineOutbox` (UUID idempotency keys + replay), `ComputeBridge` (Web Worker), and `ServiceWorkerBridge`.
- **`apps/server` (`@webpulse/server`):** Node + Fastify API, live `TransitWorld` fleet simulation (12 vehicles across 4 corridors), SSE feed, quality-variant media generator, and the **Session-Isolated Chaos Simulator** (seeded Mulberry32 PRNG across 5 scripted degradation profiles).
- **`apps/web` (`@webpulse/web`):** LiveRoute Ops dashboard featuring single-view Command Center (`/`), A/B Split-Screen Hero Mode (`/ab`), and Benchmark Results (`/benchmark`).
- **`apps/bench` (`@webpulse/bench`):** Automated Playwright runner executing `N >= 10` runs per scenario in Baseline vs. WebPulse modes and emitting `docs/benchmark-results.md` + JSON.

---

## 3. Policy State Transitions

| State        | Trigger                                        | Sync              | Media    | Payload   | Cache               | Compute        | Outbox                 |
| :----------- | :--------------------------------------------- | :---------------- | :------- | :-------- | :------------------ | :------------- | :--------------------- |
| **GOOD**     | `p < 0.55` & healthy                           | `1000ms` SSE/poll | `high`   | `full`    | `network-first`     | `remote`       | Immediate              |
| **WARNING**  | `p >= 0.55`                                    | `2500ms` delta    | `medium` | `delta`   | `swr` + SW prefetch | `local-worker` | Try + queue fallback   |
| **DEGRADED** | `RTT >= 420ms` or `loss >= 15%` or `p >= 0.85` | `5000ms` delta    | `low`    | `compact` | `cache-first`       | `local-worker` | Try + queue fallback   |
| **OFFLINE**  | `!online` or `loss >= 85%`                     | `paused` (cached) | `poster` | `compact` | `cache-first`       | `local-worker` | Queue locally & replay |

---

## 4. A/B & Multi-User Isolation

Both sides of `/ab` (and concurrent judge sessions in production) pass `X-Chaos-Session`. The Fastify chaos engine evaluates a deterministic curve per session ID, while WebPulse Service Worker interception is strictly opt-in (`X-WebPulse-SW: 1`), guaranteeing Baseline requests never benefit from WebPulse caching or prefetching.
