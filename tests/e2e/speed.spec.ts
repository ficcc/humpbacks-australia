import { expect, test, type Page } from '@playwright/test';
import { onDay } from './helpers.ts';

/* Timed one at a time, after every other test, so nothing else is using the computer. */
test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

/** A cheap phone on a slow connection. Returns what was asked for, and a clock that starts now. */
async function slowPhone(page: Page): Promise<{ asked: string[]; seconds: () => number }> {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  const phone = await page.context().newCDPSession(page);
  await phone.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (0.75 * 1024 * 1024) / 8 });
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const start = performance.now();
  return { asked, seconds: () => (performance.now() - start) / 1000 };
}
const HEAVY = /\/data\/|areas-|tracks-|\.mp3/;

test('the front page can be read and used within three seconds, and the whale is in 3D within eight', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/index.html', { waitUntil: 'commit' });
  await expect(page.locator('#chips button').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => page.locator('#whale-still img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { intervals: [50] }).toBe(true);
  const usable = seconds();
  await expect(page.locator('#meet')).toHaveAttribute('data-whale', 'ready', { timeout: 15_000 });
  const whole = seconds();
  console.log(`front page usable in ${usable.toFixed(2)} s, whale in 3D in ${whole.toFixed(2)} s`);
  expect(usable).toBeLessThan(3);
  expect(whole).toBeLessThan(8);
  expect(asked.filter((p) => HEAVY.test(p))).toEqual([]);
});

test('the opening of the journey is ready within three seconds and loads only what it needs', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/journey.html', { waitUntil: 'commit' });
  await expect(page.locator('#path')).toHaveAttribute('data-story', 'ready', { timeout: 10_000 });
  const ready = seconds();
  console.log(`opening ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
  expect(asked.filter((p) => HEAVY.test(p))).toEqual([]);
  expect(asked.some((p) => p.includes('opening-track'))).toBe(true);
});

test('the forecast page is ready within three seconds, and never loads the reports themselves', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/forecast.html', { waitUntil: 'commit' });
  await expect(page.locator('#game')).toHaveAttribute('data-ready', 'true', { timeout: 10_000 });
  const ready = seconds();
  console.log(`forecast page ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
  expect(asked.filter((p) => /\/(sightings|whales)\/|areas-|tracks-|land-|\.mp3/.test(p))).toEqual([]);
});

test('the song page is ready within three seconds, and asks for no sound', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/song.html', { waitUntil: 'commit' });
  await expect(page.locator('#places button').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.step.on .song button.bit').first()).toBeVisible();
  const ready = seconds();
  console.log(`song page ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
  expect(asked.filter((p) => HEAVY.test(p))).toEqual([]);
});
