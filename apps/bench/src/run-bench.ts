import { spawn, type ChildProcess } from 'node:child_process';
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
import { BENCH_SCENARIOS, type BenchScenarioSpec } from './scenarios.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArg(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (!hit) return fallback;
  const val = Number(hit.slice(prefix.length));
  return Number.isFinite(val) && val > 0 ? val : fallback;
}

async function isServerAlive(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/api/ping`);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServerRunning(baseUrl: string): Promise<ChildProcess | null> {
  if (await isServerAlive(baseUrl)) {
    return null;
  }

  const serverEntry = path.resolve(__dirname, '../../server/dist/index.js');
  if (!fs.existsSync(serverEntry)) {
    throw new Error('Server build missing. Run `npm run build` before `npm run bench`.');
  }

  const child = spawn(process.execPath, [serverEntry], {
    stdio: 'ignore',
    env: { ...process.env, PORT: '3001' },
  });

  for (let attempt = 0; attempt < 30; attempt++) {
    if (await isServerAlive(baseUrl)) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  child.kill();
  throw new Error('Timed out waiting for local server to start on port 3001');
}

async function runScenarioWorker(
  browser: import('@playwright/test').Browser,
  baseUrl: string,
  scenario: BenchScenarioSpec,
  runsPerMode: number,
  timeScale: number,
): Promise<RunSample[]> {
  const results: RunSample[] = [];

  for (const mode of ['baseline', 'webpulse'] as const) {
    for (let i = 0; i < runsPerMode; i++) {
      const seed = scenario.seedBase + i;
      const sessionId = `bench-${scenario.id}-${mode}-${i}-${Date.now()}`;
      const context = await browser.newContext();
      const page = await context.newPage();

      const tStart = Date.now();
      await page.goto(`${baseUrl}/?mode=${mode}&chaosSession=${sessionId}&bench=1`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('[data-testid="transit-map"]', { timeout: 15_000 });
      const timeToUsableMs = Date.now() - tStart;

      // Allow initial nominal samples before degradation starts
      await page.waitForTimeout(1400);

      await page.request.post(`${baseUrl}/api/chaos/start`, {
        data: {
          profileId: scenario.id,
          seed,
          timeScale,
          loop: false,
          sessionId,
        },
      });

      // Wait until ~50% through the scenario (mid-degradation / outage)
      const midWaitMs = Math.round((scenario.durationSec / timeScale) * 1000 * 0.48);
      await page.waitForTimeout(Math.max(1500, midWaitMs));

      // Submit an incident report during peak degradation
      await page.fill('#inc-title', `Bench ${scenario.id} ${mode} #${i}`);
      await page.click('button[type="submit"]');

      // Wait remainder of chaos curve + recovery window
      const remWaitMs = Math.round((scenario.durationSec / timeScale) * 1000 * 0.55) + 1200;
      await page.waitForTimeout(Math.max(1800, remWaitMs));

      await page.request.post(`${baseUrl}/api/chaos/stop`, { data: { sessionId } });
      await page.waitForTimeout(1200);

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

      results.push({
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

  return results;
}

async function main() {
  const isSmoke = process.argv.includes('--smoke');
  const runsPerMode = isSmoke ? 1 : parseArg('runs', 10);
  const timeScale = parseArg('timeScale', 4);
  const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3001';

  const spawnedServer = await ensureServerRunning(baseUrl);
  const browser = await chromium.launch({ headless: true });

  try {
    const scenarios = isSmoke ? BENCH_SCENARIOS.slice(0, 1) : BENCH_SCENARIOS;
    console.log(
      `[bench] Running ${scenarios.length} scenario(s) x 2 modes x ${runsPerMode} run(s) at timeScale=${timeScale}x...`,
    );

    const batches = await Promise.all(
      scenarios.map((sc) => runScenarioWorker(browser, baseUrl, sc, runsPerMode, timeScale)),
    );
    const rawRuns = batches.flat();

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
      `[bench] Completed ${rawRuns.length} runs. Report written to docs/benchmark-results.md`,
    );
  } finally {
    await browser.close();
    spawnedServer?.kill();
  }
}

void main();
