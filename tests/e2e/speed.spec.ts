import { expect, test, type Page } from '@playwright/test';
import { onDay, openStory, toPart } from './helpers.ts';

/* Timed one at a time, after every other test, so nothing else is using the computer. */
/** The pretend date replaces the browser's clock, which halves how often it can draw. So the tests that count pictures go without. */
const COUNTS = /pictures a second/;
test.beforeEach(async ({ page }, { title }) => { if (!COUNTS.test(title)) await onDay(page, '2026-12-31'); });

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

test('the story is ready within three seconds and loads only what it needs', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/journey.html', { waitUntil: 'commit' });
  await expect(page.locator('#path')).toHaveAttribute('data-story', 'ready', { timeout: 10_000 });
  const ready = seconds();
  console.log(`story ready in ${ready.toFixed(2)} s`);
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

/** Pictures shown in a second, on a phone four times slower than this computer. */
async function smoothness(page: Page, scrollFrom: [string, number], scrollTo_: [string, number] | null): Promise<number> {
  const phone = await page.context().newCDPSession(page);
  await toPart(page, ...scrollFrom);
  const from = await page.evaluate(() => scrollY);
  let to = from;
  if (scrollTo_) { await toPart(page, ...scrollTo_); to = await page.evaluate(() => scrollY); await toPart(page, ...scrollFrom); }
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return page.evaluate(([from, to]) => new Promise<number>((done) => {
    const start = performance.now();
    let frames = 0;
    const next = (at: number): void => {
      const t = (at - start) / 4000;
      if (t >= 1) { done(frames / 4); return; }
      frames++;
      if (from !== to) scrollTo({ top: from + (to - from) * Math.max(0, t), behavior: 'instant' });
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }), [from, to] as const);
}
for (const [name, from, to] of [['scrolling along the coast', ['south', 0], ['south', 1]], ['scrolling over the open sea', ['ocean', 0], ['ocean', 1]], ['scrolling into and out of a game', ['south', 1], ['eden', 0.2]], ['the song in the dark', ['song', 0.3], null], ['the race', ['race', 0.3], null]] as const) {
  test(`${name} shows at least 30 pictures a second on a slow phone`, async ({ page }) => {
    await openStory(page);
    if (name === 'the race') { await toPart(page, 'race', 0.3); await page.locator('#off').click(); }
    if (name === 'the song in the dark') { await toPart(page, 'song', 0.3); await page.locator('#sing').click(); }
    const speed = await smoothness(page, [...from], to ? [...to] : null);
    console.log(`${name}: ${speed.toFixed(0)} pictures a second`);
    expect(speed).toBeGreaterThanOrEqual(30);
  });
}
