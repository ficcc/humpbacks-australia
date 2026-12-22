import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goToDay, marks, onDay, openMap } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations
  .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
const walk = async (page: Page) => {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 700) { await page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), y); await page.waitForTimeout(20); }
};

test('a whole visit asks no other site for anything, and stores nothing', async ({ page, context }) => {
  const outside: string[] = [];
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:4173/') && !r.url().startsWith('data:')) outside.push(r.url()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) problems.push(m.text()); });
  await page.goto('/index.html');
  await walk(page);
  await openMap(page);
  await page.locator('#show-tracks').click();
  await page.locator('#show-areas').click();
  await expect.poll(() => marks(page, 'areas')).toBe(27);
  await page.goto('/whale.html#id=46009');
  await expect(page.locator('#profile')).toHaveAttribute('data-ready', 'true');
  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('no serious accessibility problems in the pale opening', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#story')).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test('no serious accessibility problems on the map, its card and its list', async ({ page }) => {
  await openMap(page);
  await page.locator('#show-areas').click();
  await expect.poll(() => marks(page, 'areas')).toBe(27);
  expect(await serious(page)).toEqual([]);
  await goToDay(page, '2026-07-20');
  await page.locator('#show-list').click();
  expect(await serious(page)).toEqual([]);
});

for (const hash of ['#id=46009', '#tag=98129', '#id=1']) {
  test(`no serious accessibility problems on a whale's page (${hash})`, async ({ page }) => {
    await page.goto(`/whale.html${hash}`);
    await expect(page.locator('#profile')).toHaveAttribute('data-ready', 'true');
    expect(await serious(page)).toEqual([]);
  });
}

test('the whole visit works from the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await page.goto('/index.html');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Skip to the map' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map')).toBeFocused();
  await expect(page.locator('#live')).toBeVisible();
  const visited: string[] = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent || ''));
  }
  for (const id of ['show-tracks', 'show-areas', 'show-list', 'zoom-in', 'day', 'play', 'year']) expect(visited).toContain(id);
  await page.locator('#whales a[href="whale.html#id=46009"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Whale 46009');
});

test('on a slow phone the opening is ready within three seconds and loads only what it needs', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'measured on the phone size');
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  const phone = await page.context().newCDPSession(page);
  await phone.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (0.75 * 1024 * 1024) / 8 });
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const start = performance.now();
  await page.goto('/index.html', { waitUntil: 'commit' });
  await expect(page.locator('#map')).toHaveAttribute('data-story', 'ready', { timeout: 10_000 });
  const seconds = (performance.now() - start) / 1000;
  console.log(`opening ready in ${seconds.toFixed(2)} s`);
  expect(seconds).toBeLessThan(3);
  expect(asked.filter((p) => /areas-|sightings\/(2019|2020)/.test(p))).toEqual([]);
});
