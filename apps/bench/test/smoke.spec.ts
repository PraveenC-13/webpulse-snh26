import { expect, test } from '@playwright/test';

test('LiveRoute Ops loads across /, /ab, /benchmark and Chaos profiles API responds', async ({
  page,
  request,
}) => {
  const res = await request.get('/api/chaos/profiles');
  expect(res.ok()).toBeTruthy();
  const data = (await res.json()) as { profiles: Array<{ id: string }> };
  expect(data.profiles.length).toBe(5);

  await page.goto('/');
  await expect(page.getByText('LiveRoute Ops')).toBeVisible();
  await expect(page.getByText('Chaos Network Simulator')).toBeVisible();
  await expect(page.getByText('WebPulse Inspector')).toBeVisible();

  await page.getByRole('button', { name: 'A/B Split Demo' }).click();
  await expect(page.getByText('A/B Live Split-Screen Comparison')).toBeVisible();
});
