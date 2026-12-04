import { expect, test } from '@playwright/test';

test('WebPulse offline outbox queues incident during outage and replays on reconnect', async ({
  page,
  request,
}) => {
  const sessionId = `e2e-outbox-${Date.now()}`;
  const title = `Outbox E2E ${Date.now()}`;

  await page.goto(`/?mode=webpulse&chaosSession=${sessionId}`);
  await expect(page.getByText('LiveRoute Ops')).toBeVisible();

  // Force full outage via manual override
  const overrideRes = await request.post('http://127.0.0.1:3001/api/chaos/override', {
    data: {
      sessionId,
      rttMs: 1200,
      jitterMs: 50,
      bandwidthKbps: 0,
      lossRate: 1,
      outage: true,
    },
  });
  expect(overrideRes.ok()).toBeTruthy();

  // Wait for WebPulse monitor + policy to register outage
  await page.waitForTimeout(2500);

  await page.fill('#inc-title', title);
  await page.click('button[type="submit"]');

  await expect(page.getByText(/Offline Outbox/i)).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('QUEUED_OUTBOX')).toBeVisible();

  // Restore connectivity
  await request.post('http://127.0.0.1:3001/api/chaos/stop', {
    data: { sessionId },
  });

  // Wait for automatic outbox flush on recovery
  await expect
    .poll(
      async () => {
        const res = await request.get('http://127.0.0.1:3001/api/incidents');
        const body = (await res.json()) as { incidents: Array<{ title: string }> };
        return body.incidents.some((i) => i.title === title);
      },
      { timeout: 12_000, intervals: [1000] },
    )
    .toBe(true);
});
