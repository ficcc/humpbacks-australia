import { expect, test, type Page } from '@playwright/test';
import { onDay } from './helpers.ts';

const scrollTo = (page: Page, p: number) => page.evaluate((to) => {
  const trip = document.querySelector<HTMLElement>('#trip')!;
  window.scrollTo({ top: trip.offsetTop + (trip.offsetHeight - document.querySelector<HTMLElement>('#stage')!.offsetHeight) * to, behavior: 'instant' });
}, p);

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });

test('the page opens on one whale and scrolling follows it', async ({ page }) => {
  await page.goto('/journey.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This whale left Queensland in October 2010.');
  for (const p of [0, 0.3, 0.6, 0.8]) {
    await scrollTo(page, p);
    await expect(page.locator('#origin')).toBeVisible();
    await expect(page.locator('#origin')).toContainText('A past journey, October 2010 to January 2011');
  }
  await expect(page.locator('#story')).toContainText('Day 106. The last position we have.');
  await scrollTo(page, 0.87);
  await expect(page.locator('#story')).toContainText('It made it to Antarctic waters.');
  await expect(page.locator('#skip')).toBeHidden();
});

test('a way back to all the games is on show from the first screen to the doors', async ({ page, baseURL }) => {
  await page.goto('/journey.html');
  await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  const back = page.getByRole('link', { name: 'All games' });
  for (const p of [0, 0.4, 0.8, 0.95]) { await scrollTo(page, p); await expect(back).toBeInViewport({ ratio: 1 }); }
  for (const id of ['size', 'breath', 'lunch', 'tails', 'song', 'up']) {
    await page.evaluate((id) => { const s = document.getElementById(id)!; window.scrollTo({ top: s.getBoundingClientRect().top + scrollY + s.offsetHeight * (id === 'up' ? 0.55 : 0.2), behavior: 'instant' }); }, id);
    // At the doors the menu is on show, and it starts with the games.
    const way = id === 'up' ? page.locator('#menu').getByRole('link', { name: 'Games' }) : back;
    await expect(way, id).toBeInViewport({ ratio: 1 });
    if (id !== 'tails') continue;
    await back.click();
    await expect(page).toHaveURL(`${baseURL}/index.html#games`);
    await expect(page.locator('#games h2').first()).toBeInViewport();
    await page.goBack();
    await expect(page.locator('#dive')).toHaveAttribute('data-ready', 'true');
  }
});

test('the journey can be skipped to the dive, and the keyboard goes along', async ({ page, isMobile }) => {
  await page.goto('/journey.html');
  await page.getByRole('link', { name: 'Skip to the dive' }).click();
  await expect(page.locator('#size-title')).toBeInViewport();
  await expect(page.locator('#size summary')).toBeVisible();
  if (isMobile) return;
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement!.closest('.depth')?.id)).toBe('size');
});

test('turning the phone keeps the same day', async ({ page }) => {
  await page.goto('/journey.html');
  await scrollTo(page, 0.5);
  await expect(page.locator('#story-title')).toHaveText(/^Day \d+$/);
  const day = await page.locator('#story-title').textContent();
  await page.setViewportSize({ width: 812, height: 375 });
  await page.waitForTimeout(300);
  await expect(page.locator('#story-title')).toHaveText(day!);
});

test('the words are readable over every part of the map', async ({ page }) => {
  await page.goto('/journey.html');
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
      window.scrollTo({ top: (length * 0.89 * i) / 49, behavior: 'instant' });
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
  await page.goto('/journey.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#still')).toBeVisible();
  await expect(page.locator('#still li').first()).toContainText('15 October 2010');
  await expect(page.locator('#still')).toContainText('A past journey, October 2010 to January 2011');
  await expect(page.locator('#trip')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.locator('#still').getByRole('link', { name: 'Skip to the dive' })).toBeVisible();
  await page.locator('#size-title').scrollIntoViewIfNeeded();
  await expect(page.locator('#size-title')).toBeInViewport();
});

test('if the journey cannot be loaded the page opens at the dive', async ({ page }) => {
  await page.route('**/opening-track*.json', (route) => route.abort());
  await page.goto('/journey.html');
  await expect(page.locator('#trip')).toBeHidden();
  await expect(page.locator('#size-title')).toBeInViewport();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How big is a humpback?');
});

test('a link straight to the dive skips the journey', async ({ page }) => {
  await page.goto('/journey.html#dive');
  await expect(page.locator('#path')).toHaveAttribute('data-story', 'ready');
  await expect(page.locator('#size-title')).toBeInViewport();
});

test('nothing in the opening overlaps', async ({ page }) => {
  await page.goto('/journey.html');
  for (const p of [0, 0.4, 0.8]) {
    await scrollTo(page, p);
    type Box = { x: number; y: number; width: number; height: number };
    const box = async (id: string) => (await page.locator(id).boundingBox())!;
    const boxes = await Promise.all(['#story', '#origin', '#skip', '#all-games'].map(box));
    const apart = (a: Box, b: Box) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
    expect(boxes.every((a, i) => boxes.slice(i + 1).every((b) => apart(a, b))), `at ${p}`).toBe(true);
  }
});
