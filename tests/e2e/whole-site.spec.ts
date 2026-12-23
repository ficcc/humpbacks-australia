import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goToDay, marks, onDay, openMap, openStory, openWhale, toPart } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });
const serious = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations
  .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
const walk = async (page: Page) => {
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 700) { await page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), y); await page.waitForTimeout(20); }
};

/** Every part of the story, and where in each to stop. */
const STOPS = [['tag', 0.2], ['tag', 0.8], ['size', 0.3], ['south', 0.1], ['south', 0.5], ['south', 0.9], ['breath', 0.3], ['eden', 0.2], ['eden', 0.8], ['lunch', 0.3], ['ocean', 0.2], ['ocean', 0.8], ['race', 0.3], ['ice', 0.2], ['ice', 0.8], ['song', 0.3], ['silence', 0.2], ['silence', 0.5], ['silence', 0.9], ['back', 0.2], ['back', 0.8], ['tails', 0.3], ['up', 0.9]] as const;

test('a whole visit asks no other site for anything, and stores nothing', async ({ page, context, baseURL }) => {
  const outside: string[] = [];
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(`${baseURL}/`) && !r.url().startsWith('data:')) outside.push(r.url()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !(m.text().includes('404') && m.location().url.includes('/data/'))) problems.push(`${m.text()} ${m.location().url}`); });
  const stored = () => page.evaluate(() => localStorage.length + sessionStorage.length);
  await openWhale(page);
  await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
  await page.getByRole('button', { name: 'Next part' }).click();
  await walk(page);
  expect(await stored()).toBe(0);
  // The whole story untouched, from the front page to the forecast.
  await page.getByRole('button', { name: 'Whole whale' }).click();
  await page.getByRole('link', { name: 'Follow the whale' }).click();
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  for (const [id, p] of STOPS) await toPart(page, id, p);
  await expect(page.getByRole('link', { name: 'Make a guess' })).toBeInViewport({ ratio: 1 });
  await toPart(page, 'race', 0.3);
  await page.locator('#off').click();
  await page.waitForTimeout(500);
  await toPart(page, 'song', 0.3);
  await page.locator('#sing').click();
  await page.waitForTimeout(500);
  expect(await stored()).toBe(0);
  await page.goto('/song.html');
  await page.locator('#places button').first().click();
  await expect(page.locator('.bit.now')).toHaveCount(1);
  await page.waitForTimeout(300);
  expect(await stored()).toBe(0);
  await page.goto('/forecast.html');
  await page.getByRole('button', { name: 'Show what happened' }).click();
  await page.getByRole('button', { name: /^2027/ }).click();
  await page.getByRole('button', { name: 'Show our forecast' }).click();
  await page.getByRole('button', { name: 'Keep my guess' }).click();
  await expect(page).toHaveURL(/#guess=2027/);
  await walk(page);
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

test('no serious accessibility problems on the front page, with any part open', async ({ page }) => {
  test.slow();
  await openWhale(page);
  // The checker cannot see a drawn whale. front.spec.ts measures its real pixels behind the words instead.
  const drawn = async () => (await serious(page)).filter((v) => !v.startsWith('color-contrast'));
  expect(await drawn()).toEqual([]);
  await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
  for (let i = 0; i < 8; i++) {
    const card = page.locator('#parts li.on');
    await card.locator('summary').click();
    await page.waitForTimeout(350);
    expect(await drawn(), (await card.locator('h2').textContent())!).toEqual([]);
    await page.getByRole('button', { name: 'Next part' }).click();
  }
});

for (const [name, stops] of [['chapters 1 to 4', STOPS.slice(0, 13)], ['chapters 5 to 7', STOPS.slice(13)]] as const) {
  test(`no serious accessibility problems in ${name} of the story, or in their games`, async ({ page }) => {
    test.slow();
    await openStory(page);
    // The checker cannot see a drawn sea or map. dive.spec.ts and story.spec.ts measure the real colours behind every word instead.
    const drawn = async () => (await serious(page)).filter((v) => !v.startsWith('color-contrast'));
    for (const [id, p] of stops) { await toPart(page, id, p); expect(await drawn(), `${id} at ${p}`).toEqual([]); }
  });
}

test('no serious accessibility problems, contrast included, with less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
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

test('no serious accessibility problems on the forecast, before and after an answer, and for the coming season', async ({ page }) => {
  await page.goto('/forecast.html');
  await expect(page.locator('#game')).toHaveAttribute('data-ready', 'true');
  for (const summary of await page.locator('.why summary').all()) await summary.click();
  expect(await serious(page)).toEqual([]);
  await page.getByRole('button', { name: 'Show what happened' }).click();
  await expect(page.getByRole('button', { name: 'Next place' })).toBeEnabled();
  await page.waitForTimeout(500);
  expect(await serious(page)).toEqual([]);
  await page.getByRole('button', { name: /^2027/ }).click();
  await page.getByRole('button', { name: 'Show our forecast' }).click();
  await expect(page.getByRole('button', { name: 'Next place' })).toBeEnabled();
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
  await openWhale(page);
  await page.locator('#dots button').nth(2).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#parts li.on h2')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#act')).toBeFocused();
  await page.keyboard.press('Escape');
  await page.locator('#chapter-cards').getByRole('link', { name: 'Measure a whale' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#size-title')).toBeInViewport();
  await page.getByRole('link', { name: 'All chapters' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#games > h2').first()).toBeInViewport();
  await page.getByRole('link', { name: '4. Only sea' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#now-at')).toHaveText('Chapter 4: Only sea');
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await page.locator('#ways').getByRole('link', { name: 'Live map' }).focus();
  await expect(page.locator('#ways').getByRole('link', { name: 'Live map' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#map')).toHaveAttribute('data-ready', 'true');
  const visited: string[] = [];
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent || ''));
  }
  for (const id of ['Games', 'Meet the whales', 'Research', 'show-tracks', 'show-areas', 'show-list', 'zoom-in', 'day', 'play', 'year']) expect(visited).toContain(id);
  await page.locator('#menu').getByRole('link', { name: 'Meet the whales' }).focus();
  await page.keyboard.press('Enter');
  await page.locator('a[href="whale.html#id=46009"]').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Whale 46009');
});
