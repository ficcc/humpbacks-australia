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

const DEPTHS = ['size', 'breath', 'lunch', 'tails', 'song', 'up'];
const toDepth = async (page: Page, id: string) => {
  await page.evaluate((id) => { const s = document.getElementById(id)!; scrollTo({ top: s.getBoundingClientRect().top + scrollY + s.offsetHeight * (id === 'up' ? 0.55 : 0.2), behavior: 'instant' }); }, id);
  // Words fade in.
  await page.waitForTimeout(500);
};

test('a whole visit asks no other site for anything, and stores nothing', async ({ page, context, baseURL }) => {
  const outside: string[] = [];
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(`${baseURL}/`) && !r.url().startsWith('data:')) outside.push(r.url()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !(m.text().includes('404') && m.location().url.includes('/data/'))) problems.push(`${m.text()} ${m.location().url}`); });
  const stored = () => page.evaluate(() => localStorage.length + sessionStorage.length);
  await page.goto('/index.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await walk(page);
  await toDepth(page, 'song');
  await page.locator('#sing').click();
  await page.waitForTimeout(500);
  expect(await stored()).toBe(0);
  await openMap(page);
  await page.locator('#show-tracks').click();
  await page.locator('#show-areas').click();
  await expect.poll(() => marks(page, 'areas')).toBe(27);
  expect(await stored()).toBe(0);
  for (const path of ['/whales.html', '/research.html']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await walk(page);
    expect(await stored()).toBe(0);
  }
  await page.goto('/whale.html#id=46009');
  await expect(page.locator('#profile')).toHaveAttribute('data-ready', 'true');
  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await stored()).toBe(0);
});

test('no serious accessibility problems in the opening, or at any depth', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(500);
  // The checker cannot see a drawn sea. dive.spec.ts measures its real pixels behind every word instead.
  const drawn = async () => (await serious(page)).filter((v) => !v.startsWith('color-contrast'));
  expect(await drawn()).toEqual([]);
  for (const id of DEPTHS) { await toDepth(page, id); expect(await drawn(), id).toEqual([]); }
});

test('no serious accessibility problems, contrast included, with less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  for (const summary of await page.locator('.why summary').all()) await summary.click();
  expect(await serious(page)).toEqual([]);
});

for (const path of ['/whales.html', '/research.html']) {
  test(`no serious accessibility problems on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(await serious(page)).toEqual([]);
  });
}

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
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await page.keyboard.press('Tab');
  await expect(page.locator('#skip').getByRole('link').first()).toBeFocused();
  await page.locator('#doors').getByRole('link', { name: 'Live map' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map')).toHaveAttribute('data-ready', 'true');
  const visited: string[] = [];
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent || ''));
  }
  for (const id of ['The dive', 'Meet the whales', 'Research', 'show-tracks', 'show-areas', 'show-list', 'zoom-in', 'day', 'play', 'year']) expect(visited).toContain(id);
  await page.locator('#menu').getByRole('link', { name: 'Meet the whales' }).focus();
  await page.keyboard.press('Enter');
  await page.locator('a[href="whale.html#id=46009"]').first().focus();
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
  await expect(page.locator('#path')).toHaveAttribute('data-story', 'ready', { timeout: 10_000 });
  const seconds = (performance.now() - start) / 1000;
  console.log(`opening ready in ${seconds.toFixed(2)} s`);
  expect(seconds).toBeLessThan(3);
  expect(asked.filter((p) => /\/data\/|areas-|tracks-|\.mp3/.test(p))).toEqual([]);
  expect(asked.some((p) => p.includes('opening-track'))).toBe(true);
});
