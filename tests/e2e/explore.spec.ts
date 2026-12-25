import { expect, test, type Page } from '@playwright/test';
import { clickMap, goToDay, marks, onDay, openMap } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

test('one report shows when, where, from whom and under what licence', async ({ page }) => {
  await openMap(page);
  await goToDay(page, '2026-12-01');
  await clickMap(page, 148.3, -41.87);
  const card = page.locator('#card');
  await expect(card).toContainText('1 December 2026');
  await expect(card).toContainText('near Bicheno');
  await expect(card.getByRole('link', { name: 'See it on iNaturalist' })).toHaveAttribute('href', /inaturalist\.org\/observations\/\d+/);
  await expect(card.getByRole('link', { name: 'CC BY-NC 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc/4.0/');
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
});

test('a spot with hundreds of reports opens a list, not one report', async ({ page }) => {
  await openMap(page);
  await goToDay(page, '2026-07-20');
  await clickMap(page, 153.1, -25);
  await expect(page.locator('#card')).toContainText('300 reports here');
  const list = page.locator('#card .reports');
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
});

test('a recognised whale leads to its profile', async ({ page }) => {
  await openMap(page);
  await goToDay(page, '2026-09-01');
  await clickMap(page, 115.6, -32);
  await expect(page.locator('#card').getByRole('link', { name: /Whale 46009/ }).first()).toHaveAttribute('href', 'whale.html#id=46009');
});

test('the same reports can be read as a table', async ({ page }) => {
  await openMap(page);
  await goToDay(page, '2026-07-20');
  await page.locator('#show-list').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('342 reports from the three weeks to 20 July 2026. Showing the latest 200.');
  await expect(dialog.locator('tbody tr')).toHaveCount(200);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('past tracks are labelled as past, and the view widens to Antarctica', async ({ page }) => {
  await openMap(page);
  const before = JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number };
  await page.locator('#show-tracks').click();
  await expect(page.locator('#show-tracks')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => marks(page, 'tracks')).toBe(14);
  await expect(page.locator('#legend')).toContainText('Past journeys, not live positions');
  await expect(page.locator('#legend')).toContainText('2008–09');
  await expect(page.locator('#legend')).toContainText('2010–11');
  const after = JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number };
  expect(after.scale).toBeLessThan(before.scale);
});

test('important areas say when they were mapped', async ({ page }) => {
  await openMap(page);
  await page.locator('#show-areas').click();
  await expect.poll(() => marks(page, 'areas')).toBe(27);
  await expect(page.locator('#legend')).toContainText('Mapped in 2012–2013');
});

test('the first view fits the panels, even when the lettering loads late', async ({ page }) => {
  await page.route('**/*.woff2', async (route) => { await new Promise((done) => { setTimeout(done, 1200); }); await route.continue(); });
  await openMap(page);
  const scale = async () => (JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number }).scale;
  const first = await scale();
  await page.getByRole('button', { name: 'Reset the map' }).click();
  expect(first).toBeCloseTo(await scale());
});

/** Holds the coastline back until it is let go. */
async function holdCoast(page: Page): Promise<() => void> {
  let letGo = () => {};
  const held = new Promise<void>((done) => { letGo = done; });
  await page.route('**/land-*.json', async (route) => { await held; await route.continue(); });
  return letGo;
}

test('the first view fits the panels, even when the coastline loads late', async ({ page }) => {
  await holdCoast(page);
  await openMap(page);
  const scale = async () => (JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number }).scale;
  const first = await scale();
  await page.getByRole('button', { name: 'Reset the map' }).click();
  expect(first).toBeCloseTo(await scale());
});

test('a zoom made before the coastline arrives is kept', async ({ page }) => {
  const letGo = await holdCoast(page);
  await openMap(page);
  const camera = () => page.locator('#map').getAttribute('data-camera');
  const picture = () => page.locator('#map').evaluate((map: HTMLCanvasElement) => map.toDataURL());
  const first = await picture();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(picture).not.toBe(first);
  const [mine, bare] = [await camera(), await picture()];
  letGo();
  // Now the coastline is on the map.
  await expect.poll(picture).not.toBe(bare);
  expect(await camera()).toBe(mine);
});

test('zoom buttons and arrow keys work without a mouse', async ({ page }) => {
  await openMap(page);
  const camera = async () => JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number; x: number };
  const start = await camera();
  await page.getByRole('button', { name: 'Zoom in' }).focus();
  await page.keyboard.press('Enter');
  expect((await camera()).scale).toBeGreaterThan(start.scale);
  await page.locator('#map').focus();
  const x = (await camera()).x;
  await page.keyboard.press('ArrowRight');
  expect((await camera()).x).toBeLessThan(x);
  await page.getByRole('button', { name: 'Reset the map' }).click();
  await expect.poll(async () => Math.abs((await camera()).scale - start.scale)).toBeLessThan(0.05);
});

test('a plain wheel scrolls the page; Ctrl and wheel zooms the map', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no wheel on a phone');
  await openMap(page);
  const scale = async () => (JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number }).scale;
  const start = await scale();
  await page.mouse.move(800, 300);
  await page.mouse.wheel(0, 40);
  expect(await scale()).toBeCloseTo(start);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -200);
  await page.keyboard.up('Control');
  await expect.poll(scale).toBeGreaterThan(start);
});

test('one finger scrolls the page and two fingers zoom the map', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await openMap(page);
  const scale = async () => (JSON.parse((await page.locator('#map').getAttribute('data-camera'))!) as { scale: number }).scale;
  const box = (await page.locator('#map').boundingBox())!;
  const [x, y] = [box.x + 150, box.y + 400];
  const touch = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });

  const [start, scrolled] = [await scale(), await page.evaluate(() => scrollY)];
  await send('touchStart', [{ x: x - 30, y }, { x: x + 30, y }]);
  for (let gap = 40; gap <= 90; gap += 10) await send('touchMove', [{ x: x - gap, y }, { x: x + gap, y }]);
  await send('touchEnd', []);
  expect(await scale()).toBeCloseTo(start * 3, 0);
  expect(await page.evaluate(() => scrollY)).toBe(scrolled);

  const zoomed = await scale();
  await page.evaluate(() => { document.body.style.paddingBottom = '100vh'; });
  await send('touchStart', [{ x, y }]);
  for (let dy = 20; dy <= 200; dy += 20) await send('touchMove', [{ x, y: y - dy }]);
  await send('touchEnd', []);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrolled + 50);
  expect(await scale()).toBe(zoomed);
});

test('the view refits when the legend grows, until the visitor moves the map', async ({ page }) => {
  await openMap(page);
  const fits = () => page.evaluate(() => {
    const c = JSON.parse(document.querySelector<HTMLElement>('#map')!.dataset.camera!) as { lat: number; scale: number; y: number };
    const south = c.y + (c.lat + 66) * c.scale;
    const limit = document.querySelector(innerWidth <= 760 ? '#legend' : '#time')!.getBoundingClientRect().top - document.querySelector('#stage')!.getBoundingClientRect().top;
    return south <= limit;
  });
  await page.locator('#show-tracks').click();
  await expect.poll(() => marks(page, 'tracks')).toBe(14);
  await page.locator('#show-areas').click();
  await expect.poll(() => marks(page, 'areas')).toBe(27);
  expect(await fits()).toBe(true);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const moved = await page.locator('#map').getAttribute('data-camera');
  await page.locator('#show-areas').click();
  expect(await page.locator('#map').getAttribute('data-camera')).toBe(moved);
});

test('when sightings cannot be loaded the page says so and the rest still works', async ({ page }) => {
  await page.route('**/data/**', (route) => route.abort());
  await page.goto('/map.html');
  await expect(page.locator('#problem')).toContainText('Sightings could not be loaded');
  await expect(page.locator('#now-heading')).toContainText('swimming south');
  await page.locator('#show-tracks').click();
  await expect.poll(() => marks(page, 'tracks')).toBe(14);
});

test('a layer that fails says so and can be tried again', async ({ page }) => {
  await openMap(page);
  await page.route('**/areas*.json', (route) => route.abort());
  await page.locator('#show-areas').click();
  await expect(page.locator('#legend')).toContainText('could not be loaded');
  await expect(page.locator('#show-areas')).toHaveAttribute('aria-pressed', 'false');
  await page.unroute('**/areas*.json');
  await page.locator('#show-areas').click();
  await expect.poll(() => marks(page, 'areas')).toBe(27);
});

test('a tap on many vague reports lists them all, not just the one exact report among them', async ({ page }) => {
  await openMap(page);
  await goToDay(page, '2026-11-10');
  await clickMap(page, 153.1, -25);
  await expect(page.locator('#card')).toContainText('31 reports here');
  await expect(page.locator('#card .report')).toHaveCount(31);
});

test('when only the sightings fail to load, the page never claims there were none', async ({ page }) => {
  await page.route('**/data/sightings/*.json', (route) => route.abort());
  await openMap(page);
  await expect(page.locator('#problem')).toContainText('Sightings could not be loaded');
  await expect(page.locator('#counts')).toBeHidden();
  await page.locator('#show-list').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Sightings could not be loaded, so there is no list to show.');
  await expect(dialog).not.toContainText('There are no reports');
});

test('the first days of a range count the three weeks before them too', async ({ page }) => {
  await onDay(page, '2026-07-01');
  await openMap(page);
  await goToDay(page, '2025-07-02');
  await expect(page.locator('#counts')).toHaveText('In the three weeks before: 21 iNaturalist reports and 21 Happywhale reports.');
});

test('the list leads to each recognised whale', async ({ page }) => {
  await openMap(page);
  await goToDay(page, '2026-09-01');
  await page.locator('#show-list').click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Whale 46009' }).first()).toHaveAttribute('href', 'whale.html#id=46009');
});
