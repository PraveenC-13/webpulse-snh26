export interface RunSample {
  scenarioId: string;
  mode: 'baseline' | 'webpulse';
  runIndex: number;
  seed: number;
  timeToUsableMs: number;
  failedRequests: number;
  totalRequests: number;
  bytesTransferred: number;
  lostActions: number;
  p95LatencyMs: number;
  uiStallMs: number;
  precision: number | null;
  recall: number | null;
  meanLeadTimeSec: number | null;
}

export interface AggregatedMetric {
  mean: number;
  p95: number;
}

export interface ScenarioModeSummary {
  scenarioId: string;
  mode: 'baseline' | 'webpulse';
  runs: number;
  timeToUsableMs: AggregatedMetric;
  failedRequests: AggregatedMetric;
  bytesTransferred: AggregatedMetric;
  lostActions: AggregatedMetric;
  p95LatencyMs: AggregatedMetric;
  uiStallMs: AggregatedMetric;
  precision: number | null;
  recall: number | null;
  meanLeadTimeSec: number | null;
}

export interface BenchmarkReport {
  generatedAt: string;
  runsPerMode: number;
  timeScale: number;
  summaries: ScenarioModeSummary[];
  rawRuns: RunSample[];
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
}

export function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

export function summarizeRuns(rawRuns: RunSample[]): ScenarioModeSummary[] {
  const groups = new Map<string, RunSample[]>();
  for (const run of rawRuns) {
    const key = `${run.scenarioId}::${run.mode}`;
    const list = groups.get(key) ?? [];
    list.push(run);
    groups.set(key, list);
  }

  const summaries: ScenarioModeSummary[] = [];
  for (const runs of groups.values()) {
    const first = runs[0]!;
    const precisions = runs.map((r) => r.precision).filter((v): v is number => v !== null);
    const recalls = runs.map((r) => r.recall).filter((v): v is number => v !== null);
    const leads = runs.map((r) => r.meanLeadTimeSec).filter((v): v is number => v !== null);

    summaries.push({
      scenarioId: first.scenarioId,
      mode: first.mode,
      runs: runs.length,
      timeToUsableMs: {
        mean: mean(runs.map((r) => r.timeToUsableMs)),
        p95: p95(runs.map((r) => r.timeToUsableMs)),
      },
      failedRequests: {
        mean: mean(runs.map((r) => r.failedRequests)),
        p95: p95(runs.map((r) => r.failedRequests)),
      },
      bytesTransferred: {
        mean: mean(runs.map((r) => r.bytesTransferred)),
        p95: p95(runs.map((r) => r.bytesTransferred)),
      },
      lostActions: {
        mean: mean(runs.map((r) => r.lostActions)),
        p95: p95(runs.map((r) => r.lostActions)),
      },
      p95LatencyMs: {
        mean: mean(runs.map((r) => r.p95LatencyMs)),
        p95: p95(runs.map((r) => r.p95LatencyMs)),
      },
      uiStallMs: {
        mean: mean(runs.map((r) => r.uiStallMs)),
        p95: p95(runs.map((r) => r.uiStallMs)),
      },
      precision: precisions.length > 0 ? mean(precisions) : null,
      recall: recalls.length > 0 ? mean(recalls) : null,
      meanLeadTimeSec: leads.length > 0 ? mean(leads) : null,
    });
  }
  return summaries;
}

export function renderMarkdownReport(report: BenchmarkReport): string {
  const lines: string[] = [
    '# WebPulse Benchmark Results (Baseline vs. WebPulse)',
    '',
    `- Generated: \`${report.generatedAt}\``,
    `- Runs per scenario & mode: \`N = ${report.runsPerMode}\``,
    `- Chaos timeScale: \`${report.timeScale}x\``,
    '',
    '| Scenario | Mode | Failed Reqs (mean / p95) | Bytes (KB mean / p95) | Lost Actions (mean) | p95 Latency (ms mean) | UI Stall (ms mean) | Time-to-Usable (ms mean) | Predictor Precision / Recall / Lead (s) |',
    '| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];

  for (const s of report.summaries) {
    const kbMean = (s.bytesTransferred.mean / 1024).toFixed(1);
    const kbP95 = (s.bytesTransferred.p95 / 1024).toFixed(1);
    const pred =
      s.precision !== null
        ? `${(s.precision * 100).toFixed(0)}% / ${((s.recall ?? 0) * 100).toFixed(0)}% / ${(s.meanLeadTimeSec ?? 0).toFixed(1)}s`
        : '—';
    lines.push(
      `| \`${s.scenarioId}\` | **${s.mode}** | ${s.failedRequests.mean} / ${s.failedRequests.p95} | ${kbMean} / ${kbP95} | ${s.lostActions.mean} | ${s.p95LatencyMs.mean} | ${s.uiStallMs.mean} | ${s.timeToUsableMs.mean} | ${pred} |`,
    );
  }

  lines.push('');
  return lines.join('\n');
}
