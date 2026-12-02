import { expect, test } from '@playwright/test';

test('LiveRoute Ops loads and Chaos profiles API responds', async ({ page, request }) => {
  const res = await request.get('http://127.0.0.1:3001/api/chaos/profiles');
  expect(res.ok()).toBeTruthy();
  const data = (await res.json()) as { profiles: Array<{ id: string }> };
  expect(data.profiles.length).toBe(5);

  await page.goto('/');
  await expect(page.getByText('LiveRoute Ops')).toBeVisible();
  await expect(page.getByText('Chaos Network Simulator')).toBeVisible();
});
