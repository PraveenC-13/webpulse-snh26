# WebPulse 2.5-Minute Live Demo Script (`SNH-WD-04`)

## 0:00 – 0:25 | The Hook (Why Reactive Web Fails)

- _"Every web app today is reactive: when a commuter enters a train tunnel or hits congested Wi-Fi, the app keeps firing heavy requests, loading HD media, and dropping user actions until spinners time out."_
- _"Meet **WebPulse** — a predictive network-awareness engine that forecasts degradation up to 15 seconds BEFORE the outage hits, and proactively rewires sync, media, caching, compression, and compute location."_

## 0:25 – 1:15 | Live Demo — Hero A/B Split-Screen (`/ab`)

- Open **`/ab`** (Baseline LiveRoute Ops on Left, WebPulse-enabled LiveRoute Ops on Right, both sharing the exact same seeded Chaos Simulator session).
- Select **`Train Tunnel (36s)`** and click **Inject Synced Chaos**.
- Narrate in real time as the warning ramp begins (`5s..11s`):
  1. **Prediction Fires Early:** In the WebPulse Inspector, `RTT Slope` climbs -> `P(Degrade 15s)` crosses `55%` -> state shifts to **`WARNING`** _before_ the tunnel outage begins.
  2. **Proactive Actuators Engage:**
     - Service Worker prefetches critical routes & poster frames.
     - Camera feed automatically steps down `high -> medium -> low -> poster` (saving bandwidth).
     - Sync switches from full snapshots to `sinceSeq` compact deltas.
     - Corridor analytics shift from remote server to **`local-worker`** (Web Worker).
  3. **Tunnel Outage Hits (`11s..29s`):**
     - **Left (Baseline):** Failed requests spike, camera feed fails, submitting an incident report fails (**Lost Actions: 1**).
     - **Right (WebPulse):** Serves smoothly from IndexedDB/SW cache (`poster` fallback, local Web Worker analytics), and submitting an incident report saves immediately into the **Offline Outbox** (`QUEUED_OUTBOX`).
  4. **Exit Tunnel (`29s+`):** Outbox automatically replays with its `idempotencyKey` -> **0 lost actions**!

## 1:15 – 2:00 | Under the Hood — Single Ops View (`/`) & Inspector

- Switch to **`/`** to show the full **WebPulse Inspector**:
  - Predicted vs. Actual RTT dual-line chart (`420ms SLO` threshold).
  - Explainable `"Why Predictor Fired"` reasons (`"RTT rising +45 ms/s"`, `"Jitter 3.2x baseline"`).
  - Rolling Precision, Recall, and Mean Warning Lead Time.

## 2:00 – 2:30 | Measurable Proof (`/benchmark`) & Closing

- Open **`/benchmark`** showing `N = 10` Playwright runs across all 5 scripted chaos profiles (`Train Tunnel`, `Congested Wi-Fi`, `Slow 3G Cliff`, `Flapping`, `Rural Fade-Out`).
- Highlight the measured improvements: dramatically lower failed requests and bytes transferred, **0 lost user actions**, lower p95 latency, and positive advance warning lead time.
