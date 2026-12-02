import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  renderMarkdownReport,
  summarizeRuns,
  type BenchmarkReport,
  type RunSample,
} from './report.js';
import { BENCH_SCENARIOS } from './scenarios.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (!hit) return fallback;
  const val = Number(hit.slice(prefix.length));
  return Number.isFinite(val) && val > 0 ? val : fallback;
}

async function main() {
  const isSmoke = process.argv.includes('--smoke');
  const runsPerMode = isSmoke ? 1 : parseArg('runs', 10);
  const timeScale = parseArg('timeScale', 4);
  const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3001';

  const browser = await chromium.launch({ headless: true });
  const rawRuns: RunSample[] = [];

  try {
    const scenarios = isSmoke ? BENCH_SCENARIOS.slice(0, 1) : BENCH_SCENARIOS;

    for (const scenario of scenarios) {
      for (const mode of ['baseline', 'webpulse'] as const) {
        for (let i = 0; i < runsPerMode; i++) {
          const seed = scenario.seedBase + i;
          const sessionId = `bench-${scenario.id}-${mode}-${i}`;
          const context = await browser.newContext();
          const page = await context.newPage();

          const tStart = Date.now();
          await page.goto(`${baseUrl}/?mode=${mode}&chaosSession=${sessionId}&bench=1`, {
            waitUntil: 'domcontentloaded',
          });
          await page.waitForSelector('[data-testid="transit-map"]', { timeout: 10_000 });
          const timeToUsableMs = Date.now() - tStart;

          // Trigger chaos profile for this isolated session
          await page.request.post(`${baseUrl}/api/chaos/start`, {
            data: {
              profileId: scenario.id,
              seed,
              timeScale,
              loop: false,
              sessionId,
            },
          });

          const waitMs = Math.round((scenario.durationSec / timeScale) * 1000 * 0.65);
          await page.waitForTimeout(Math.max(1500, Math.min(waitMs, 6000)));

          // Submit an incident report during degradation
          await page.fill('#inc-title', `Bench Incident ${scenario.id} #${i}`);
          await page.click('button[type="submit"]');
          await page.waitForTimeout(1500);

          // Stop chaos and wait briefly for recovery flush
          await page.request.post(`${baseUrl}/api/chaos/stop`, { data: { sessionId } });
          await page.waitForTimeout(1500);

          const extracted = await page.evaluate(() => {
            const w = window as unknown as {
              __WEBPULSE_BENCH__?: {
                totalRequests: number;
                failedRequests: number;
                bytesTransferred: number;
                lostActions: number;
                p95LatencyMs: number;
                uiStallMs: number;
                precision: number | null;
                recall: number | null;
                meanLeadTimeSec: number | null;
              };
            };
            return w.__WEBPULSE_BENCH__ ?? null;
          });

          rawRuns.push({
            scenarioId: scenario.id,
            mode,
            runIndex: i,
            seed,
            timeToUsableMs,
            failedRequests: extracted?.failedRequests ?? 0,
            totalRequests: extracted?.totalRequests ?? 0,
            bytesTransferred: extracted?.bytesTransferred ?? 0,
            lostActions: extracted?.lostActions ?? 0,
            p95LatencyMs: extracted?.p95LatencyMs ?? 0,
            uiStallMs: extracted?.uiStallMs ?? 0,
            precision: extracted?.precision ?? null,
            recall: extracted?.recall ?? null,
            meanLeadTimeSec: extracted?.meanLeadTimeSec ?? null,
          });

          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }

  const report: BenchmarkReport = {
    generatedAt: new Date().toISOString(),
    runsPerMode,
    timeScale,
    summaries: summarizeRuns(rawRuns),
    rawRuns,
  };

  const docsDir = path.resolve(__dirname, '../../../docs');
  const webPublicDir = path.resolve(__dirname, '../../web/public');
  fs.mkdirSync(docsDir, { recursive: true });
  fs.mkdirSync(webPublicDir, { recursive: true });

  fs.writeFileSync(path.join(docsDir, 'benchmark-results.md'), renderMarkdownReport(report));
  fs.writeFileSync(path.join(docsDir, 'benchmark-results.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(
    path.join(webPublicDir, 'benchmark-results.json'),
    JSON.stringify(report, null, 2),
  );

  console.log(
    `[bench] Completed ${rawRuns.length} runs (${runsPerMode} per mode). Report written to docs/benchmark-results.md`,
  );
}

void main();
