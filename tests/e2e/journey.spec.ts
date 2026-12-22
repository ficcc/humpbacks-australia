import { expect, test, type Page } from '@playwright/test';
import { onDay, openMap } from './helpers.ts';

const scrollTo = (page: Page, p: number) => page.evaluate((to) => {
  const trip = document.querySelector<HTMLElement>('#trip')!;
  window.scrollTo({ top: trip.offsetTop + (trip.offsetHeight - document.querySelector<HTMLElement>('#stage')!.offsetHeight) * to, behavior: 'instant' });
}, p);

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

test('the page opens on one whale and scrolling follows it', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This whale left Queensland in October 2010.');
  await expect(page.locator('#live')).toBeHidden();
  for (const p of [0, 0.3, 0.6, 0.8]) {
    await scrollTo(page, p);
    await expect(page.locator('#origin')).toBeVisible();
    await expect(page.locator('#origin')).toContainText('A past journey, October 2010 to January 2011');
  }
  await expect(page.locator('#story')).toContainText('Day 106. The last position we have.');
  await scrollTo(page, 1);
  await expect(page.locator('#live')).toBeVisible();
  await expect(page.locator('#origin')).toBeHidden();
  await expect(page.locator('#story')).toBeHidden();
});

test('the journey can be skipped, and the keyboard goes along', async ({ page }) => {
  await page.goto('/index.html');
  await page.getByRole('button', { name: 'Skip to the map' }).click();
  await expect(page.locator('#live')).toBeVisible();
  await expect(page.locator('#map')).toBeFocused();
});

test('turning the phone keeps the same day', async ({ page }) => {
  await page.goto('/index.html');
  await scrollTo(page, 0.5);
  await expect(page.locator('#story-title')).toHaveText(/^Day \d+$/);
  const day = await page.locator('#story-title').textContent();
  await page.setViewportSize({ width: 812, height: 375 });
  await page.waitForTimeout(300);
  await expect(page.locator('#story-title')).toHaveText(day!);
});

test('the words are readable over every part of the map', async ({ page }) => {
  await page.goto('/index.html');
  const worst = await page.evaluate(async () => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const light = ([r, g, b]: number[]) => {
      const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    const trip = document.querySelector<HTMLElement>('#trip')!;
    const length = trip.offsetHeight - document.querySelector<HTMLElement>('#stage')!.offsetHeight;
    let low = 99;
    const grounds = new Set<string>();
    for (let i = 0; i < 50; i++) {
      window.scrollTo({ top: (length * 0.94 * i) / 49, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const id of ['story', 'origin']) {
        const style = getComputedStyle(document.getElementById(id)!);
        const back = rgb(style.backgroundColor);
        if ((back[3] ?? 1) < 1) return { low: 0, grounds: 1 };
        grounds.add(style.backgroundColor);
        const [a, b] = [light(rgb(style.color)), light(back)];
        low = Math.min(low, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
    }
    return { low, grounds: grounds.size };
  });
  expect(worst.low).toBeGreaterThanOrEqual(4.5);
  expect(worst.grounds).toBe(2);
});

test('with reduced motion the journey is one still map and a list', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#still')).toBeVisible();
  await expect(page.locator('#still li').first()).toContainText('15 October 2010');
  await expect(page.locator('#still')).toContainText('A past journey, October 2010 to January 2011');
  await expect(page.locator('#live')).toBeVisible();
  const heights = await page.evaluate(() => [document.querySelector<HTMLElement>('#trip')!.offsetHeight, innerHeight]);
  expect(heights[0]).toBe(heights[1]);
});

test('if the journey cannot be loaded the map opens instead', async ({ page }) => {
  await page.route('**/opening-track*.json', (route) => route.abort());
  await page.goto('/index.html');
  await expect(page.locator('#live')).toBeVisible();
  await expect(page.locator('#map')).toHaveAttribute('data-ready', 'true');
});

test('a link straight to the map skips the journey', async ({ page }) => {
  await openMap(page);
  await expect(page.locator('#story')).toBeHidden();
});

test('nothing in the opening overlaps', async ({ page }) => {
  await page.goto('/index.html');
  for (const p of [0, 0.4, 0.8]) {
    await scrollTo(page, p);
    const box = async (id: string) => (await page.locator(id).boundingBox())!;
    const [story, origin, skip] = [await box('#story'), await box('#origin'), await box('#skip')];
    const apart = (a: typeof story, b: typeof story) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
    expect(apart(story, origin) && apart(story, skip) && apart(origin, skip), `at ${p}`).toBe(true);
  }
});
