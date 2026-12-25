import { expect, test } from '@playwright/test';
import { onDay } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

for (const [hash, path] of [['#map', '/map.html'], ['#whales', '/whales.html'], ['#research', '/research.html'], ['#sources', '/research.html#sources'], ['#dive', '/journey.html#dive'], ['#song', '/journey.html#song'], ['#fact-andrews-goff-2023', '/research.html#fact-andrews-goff-2023']] as const) {
  test(`the old link ${hash} still works, and Back does not bounce`, async ({ page, baseURL }) => {
    await page.goto('/whale.html#id=46009');
    await page.evaluate((to) => { location.href = `index.html${to}`; }, hash);
    await expect(page).toHaveURL(baseURL + path);
    if (path.includes('#')) await expect(page.locator(hash)).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(/whale\.html#id=46009$/);
  });
}

test('every page has one main heading, its own title and the same menu', async ({ page }) => {
  const titles = new Set<string>();
  for (const path of ['index.html', 'map.html', 'whales.html', 'research.html', 'whale.html#id=46009']) {
    await page.goto(`/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Games', 'Live map', 'Meet the whales', 'Research']);
    await expect(page.locator('#menu [aria-current]')).toHaveCount(/^(index|whale)\.html/.test(path) ? 0 : 1);
    titles.add(await page.title());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  expect(titles.size).toBe(5);
});

test('Games, on any page, opens the front page at the games', async ({ page, baseURL }) => {
  for (const path of ['map.html', 'research.html', 'whale.html#id=46009']) {
    await page.goto(`/${path}`);
    await page.locator('#menu').getByRole('link', { name: 'Games' }).click();
    await expect(page).toHaveURL(`${baseURL}/index.html#games`);
    await expect(page.locator('#games h2').first()).toBeInViewport();
  }
});

test('the whole map, with its time slider, fits on the first screen', async ({ page }) => {
  await page.goto('/map.html');
  await expect(page.locator('#map')).toHaveAttribute('data-ready', 'true');
  const bottom = await page.locator('#time').evaluate((el) => el.getBoundingClientRect().bottom - innerHeight);
  expect(bottom).toBeLessThanOrEqual(1);
});

test('the licences of the lettering and the 3D library come with the pages', async ({ page }) => {
  const got = await page.request.get('/licences.txt');
  expect(got.status()).toBe(200);
  expect(got.headers()['content-type']).toContain('text/plain');
  const text = await got.text();
  for (const words of ['Source Serif 4', 'Source Sans 3', 'SIL OPEN FONT LICENSE', 'three.js']) expect(text).toContain(words);
});

test('links that leave the site are marked, and links inside it are not', async ({ page }) => {
  await page.goto('/research.html');
  const mark = (sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el, '::after').content);
  expect(await mark('.fact a[href^="http"]')).toContain('opens another site');
  expect(await mark('#menu a')).toBe('none');
});
