# WebPulse — Predictive Network-Aware Web Platform (`SNH-WD-04`)

> **SpectoV National Hackathon 2026 (SNH'26) — Web Development Track**
>
> **LiveRoute Ops**: A transit operations command center powered by **@webpulse/core**, predicting connectivity degradation up to 15 seconds ahead and proactively adapting sync, media, caching, payloads, and compute location before failures hit.

---

## Problem Statement

Conventional web apps are **reactive**: they wait until requests stall or drop before showing spinners or error banners. Under transient mobility conditions (train tunnels, congested Wi-Fi, 3G cliffs, flapping links), reactive apps suffer failed requests, wasted bandwidth, frozen UIs, and lost user actions.

## Solution

**WebPulse** pairs a multi-signal client monitor and explainable short-horizon predictor with a deterministic policy engine that drives seven proactive actuators:

1. **Service Worker Prefetching** — Warms critical API & poster assets as soon as degradation is predicted (`WARNING`).
2. **Priority Request Queue** — Separates `CRITICAL` actions from `BACKGROUND` traffic with dedupe and exponential backoff.
3. **Adaptive Sync** — Steps down SSE/polling cadence and switches full snapshots to delta-sync (`sinceSeq`).
4. **Media Quality Ladder** — Automatically scales corridor camera feeds (`high` -> `medium` -> `low` -> `poster`).
5. **Compression & Payload Minimization** — Uses Brotli/Gzip + compact field-stripped responses ahead of bandwidth cliffs.
6. **Stale-While-Revalidate & Offline-First Cache** — IndexedDB + SW Cache seamless transition on `DEGRADED`/`OFFLINE`.
7. **Adaptive Compute Location** — Shifts corridor filtering and analytics to a local Web Worker when remote RTT degrades.
8. **Zero-Loss Offline Outbox** — Queues incident dispatches in IndexedDB with `idempotencyKey`s and replays reliably on reconnect.

---

## Architecture Overview

```text
packages/webpulse   @webpulse/core (Monitor -> Predictor v1 -> Policy Engine & 7 Actuators + Worker)
apps/server         Node + Fastify (TransitWorld sim, SSE feed, Media ladder, Seeded Chaos Simulator)
apps/web            Vite + React + TS (LiveRoute Ops Dashboard, Inspector, A/B Split-Screen, /benchmark)
apps/bench          Playwright automated benchmark harness (Baseline vs WebPulse, N>=10 per scenario)
```

---

## Quick Start (One Command)

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend (Fastify): `http://localhost:3001`

### Verification Commands

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

---

## Daily Build Progress

- [x] **Day 1 (Dec 1):** Monorepo scaffold, ESLint/Prettier/Vitest/Playwright, GitHub Actions CI, Fastify `TransitWorld` API + SSE + media variants, LiveRoute Ops baseline UI (`day-1`)
- [x] **Day 2 (Dec 2):** `@webpulse/core` Monitor + Seeded Chaos Simulator + Playwright benchmark skeleton (`day-2`)
- [x] **Day 3 (Dec 3):** Predictor v1 + live predicted-vs-actual RTT chart + WebPulse Inspector panel (`day-3`)
- [ ] **Day 4 (Dec 4):** Policy engine + all 7 actuators + Service Worker + Web Worker + offline outbox (`day-4`)
- [ ] **Day 5 (Dec 5):** A/B split-screen mode, full `N>=10` benchmarks, `/benchmark` page, single-host deployment, README metrics & demo script (`day-5`)
- [ ] **Day 6 (Dec 6):** Buffer, live production verification & final submission checks (`day-6`)

---

## Benchmark Results (Baseline vs. WebPulse)

_Pending Day 5 automated Playwright runs (`npm run bench`). Will be auto-generated into [docs/benchmark-results.md](docs/benchmark-results.md)._

---

## Honest Limitations

- `navigator.connection` (Network Information API) is Chromium-only and non-standard; WebPulse treats it strictly as an optional hint alongside active RTT/throughput probes and passive `PerformanceObserver` timing.
- Short-horizon degradation predictions (`15s`) are probabilistic and rely on observable leading indicators (rising RTT slope, jitter expansion, throughput decay); instantaneous hard link cuts without a ramp trigger reactive `OFFLINE` failover rather than advance `WARNING` prefetch.
