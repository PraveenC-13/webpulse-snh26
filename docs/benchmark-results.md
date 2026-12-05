# WebPulse Benchmark Results (Baseline vs. WebPulse)

- Generated: `2026-12-05T17:47:50.586Z`
- Runs per scenario & mode: `N = 10`
- Chaos timeScale: `4x`

| Scenario         | Mode         | Failed Reqs (mean / p95) | Bytes (KB mean / p95) | Lost Actions (mean) | p95 Latency (ms mean) | UI Stall (ms mean) | Time-to-Usable (ms mean) | Predictor Precision / Recall / Lead (s) |
| :--------------- | :----------- | :----------------------: | :-------------------: | :-----------------: | :-------------------: | :----------------: | :----------------------: | :-------------------------------------: |
| `train-tunnel`   | **baseline** |        11.4 / 13         |      68.1 / 76.1      |          1          |         322.3         |        11.7        |          283.5           |                    —                    |
| `train-tunnel`   | **webpulse** |         2.1 / 3          |      55.6 / 66.9      |          0          |         428.8         |       219.3        |          852.9           |            100% / 39% / 1.5s            |
| `congested-wifi` | **baseline** |          3 / 5           |     93.1 / 111.6      |         0.3         |         838.8         |        13.6        |          381.4           |                    —                    |
| `congested-wifi` | **webpulse** |          1 / 3           |      61.1 / 79.7      |          0          |         619.7         |       201.9        |          1379.1          |            100% / 53% / 1.5s            |
| `slow-3g-cliff`  | **baseline** |         2.2 / 4          |     97.2 / 112.7      |         0.1         |        1517.7         |        43.6        |          396.3           |                    —                    |
| `slow-3g-cliff`  | **webpulse** |         0.9 / 3          |      62.5 / 84.8      |          0          |         920.2         |       261.7        |          1239.6          |            100% / 27% / 1.2s            |
| `flapping`       | **baseline** |        11.2 / 14         |      65.8 / 73.7      |         0.3         |         362.6         |        34.2        |          332.1           |                    —                    |
| `flapping`       | **webpulse** |         5.8 / 13         |      49.9 / 58.6      |          0          |         530.4         |       363.4        |          1039.8          |            100% / 52% / 1.6s            |
| `rural-fade`     | **baseline** |         5.4 / 7          |      85.4 / 95.8      |          0          |         959.7         |        6.7         |          273.6           |                    —                    |
| `rural-fade`     | **webpulse** |         3.6 / 9          |      68.2 / 81.8      |          0          |         625.5         |       220.6        |          1213.6          |            100% / 28% / 1.5s            |
