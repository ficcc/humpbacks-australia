import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { goToDay, marks, onDay, openMap, openWhale } from './helpers.ts';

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
  await openWhale(page);
  await page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });
  await page.getByRole('button', { name: 'Next part' }).click();
  await walk(page);
  expect(await stored()).toBe(0);
  await page.goto('/journey.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await walk(page);
  await toDepth(page, 'song');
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

test('no serious accessibility problems in the opening, or at any depth', async ({ page }) => {
  await page.goto('/journey.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(500);
  // The checker cannot see a drawn sea. dive.spec.ts measures its real pixels behind every word instead.
  const drawn = async () => (await serious(page)).filter((v) => !v.startsWith('color-contrast'));
  expect(await drawn()).toEqual([]);
  for (const id of DEPTHS) { await toDepth(page, id); expect(await drawn(), id).toEqual([]); }
});

test('no serious accessibility problems, contrast included, with less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/journey.html');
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
  await page.locator('#game-cards a').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#size-title')).toBeInViewport();
  await page.locator('#all-games').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#games > h2')).toBeInViewport();
  await page.goto('/journey.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  await page.keyboard.press('Tab');
  await expect(page.locator('#all-games')).toBeFocused();
  await page.locator('#doors').getByRole('link', { name: 'Live map' }).focus();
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
