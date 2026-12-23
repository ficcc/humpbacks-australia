import { expect, test, type Page } from '@playwright/test';
import { onDay, openStory, toPart } from './helpers.ts';

test.beforeEach(async ({ page }) => { await onDay(page, '2026-12-31'); });
const day = async (page: Page) => Number(await page.locator('#path').getAttribute('data-day'));
const start = (page: Page) => page.getByRole('button', { name: /Start the race|Race again/ }).click();

for (const [way, answer] of [['Walk', 'The whale wins! It swam 660 km. You got 280.'], ['Run', 'The whale wins! It swam 660 km. You got 450.'], ['Ride a bike', 'You win, on a bike! 840 km to 660.']] as const) {
  test(`${way}: a week goes by, and the answer is right`, async ({ page }) => {
    await openStory(page);
    await toPart(page, 'race', 0.3);
    await page.getByRole('button', { name: way }).click();
    // Everything read out from here on.
    await page.evaluate(() => { const said: string[] = []; Object.assign(window, { said }); new MutationObserver(() => { const t = document.getElementById('winner')!.textContent!; if (t) said.push(t); }).observe(document.getElementById('winner')!, { childList: true, characterData: true, subtree: true }); });
    await start(page);
    await expect(page.locator('#clock')).toContainText('Go!');
    await expect(page.locator('#clock')).toContainText('You are resting. The whale is not.', { timeout: 10_000 });
    await expect(page.locator('#clock')).toHaveText(answer, { timeout: 25_000 });
    expect(await day(page)).toBe(77);
    // The clock ticks silently. Only the start and the result are read out.
    expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual(['The race has started.', answer]);
    await expect(page.locator('#clock')).toHaveAttribute('aria-hidden', 'true');
    await start(page);
    await expect(page.locator('#clock')).toContainText('Day 1 of 7.');
    await expect.poll(() => day(page)).toBeLessThan(72);
  });
}

test('changing how you travel sets the race back to the start', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'race', 0.3);
  await start(page);
  await expect(page.locator('#clock')).toContainText('Day 2');
  await page.getByRole('button', { name: 'Run' }).click();
  await expect(page.locator('#clock')).toHaveText('');
  await expect(page.locator('#off')).toHaveText('Start the race');
  await expect.poll(() => day(page)).toBe(70);
  await expect(page.getByRole('button', { name: 'Run' })).toHaveAttribute('aria-pressed', 'true');
});

test('leaving midway stops it, and on New Year’s Eve the whale is where it was that day', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'race', 0.3);
  await start(page);
  await expect(page.locator('#clock')).toContainText('Day 2');
  await toPart(page, 'ice', 0);
  await expect(page.locator('[data-part="ice"] .beat.on h3')).toHaveText('New Year’s Eve');
  expect(await day(page)).toBe(77);
  await toPart(page, 'race', 0.3);
  await expect(page.locator('#off')).toHaveText('Start the race');
  expect(await day(page)).toBe(70);
});

test('the whale starts where it was on 24 December, wherever on the page the race is started or watched', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'race', 0.95);
  await start(page);
  await expect(page.locator('#clock')).toContainText('Day 1 of 7.');
  await expect.poll(() => day(page)).toBeLessThan(72);
  await toPart(page, 'race', 0.3);
  await toPart(page, 'race', 1);
  await expect(page.locator('#clock')).toContainText('Day 2 of 7');
  expect(await day(page)).toBeLessThan(74);
});

test('after a finished race the whale swims on, and is back in its place further up the page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same sums on both');
  await openStory(page);
  await toPart(page, 'race', 0.3);
  await start(page);
  await expect(page.locator('#clock')).toContainText('The whale wins!', { timeout: 20_000 });
  await toPart(page, 'ice', 0.9);
  await expect.poll(() => day(page)).toBeGreaterThan(90);
  await toPart(page, 'ocean', 0.5);
  await expect.poll(() => day(page)).toBeLessThan(70);
});

test('it can be scrolled past untouched', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'race', 0.3);
  expect(await day(page)).toBe(70);
  await toPart(page, 'race', 1);
  expect(await day(page)).toBe(77);
  await toPart(page, 'ice', 0);
  expect(await day(page)).toBe(77);
});

test('with less motion the answer comes at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await page.getByRole('button', { name: 'Ride a bike' }).click();
  await start(page);
  await expect(page.locator('#clock')).toHaveText('You win, on a bike! 840 km to 660.', { timeout: 500 });
});

for (const [width, height] of [[812, 375], [320, 568], [320, 640], [1280, 800]] as const) {
  test(`at ${width} by ${height} both racers can be seen, clear of the words and buttons`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    await toPart(page, 'race', 0.3);
    await page.getByRole('button', { name: 'Ride a bike' }).click();
    await start(page);
    for (const d of [1, 4, 7]) {
      await expect(page.locator('#clock')).toContainText(`Day ${d} of 7`, { timeout: 15_000 });
      const hidden = await page.evaluate(() => {
        const at = document.getElementById('ring')!.getBoundingClientRect();
        return [...document.querySelectorAll('#bar, #race .beat, #race .do button, #race #clock, #race .foot')].filter((e) => { const b = e.getBoundingClientRect(); return at.x > b.left - 8 && at.x < b.right + 8 && at.y > b.top - 8 && at.y < b.bottom + 8; }).map((e) => e.id || e.className || e.textContent);
      });
      expect(hidden, `day ${d}`).toEqual([]);
    }
  });
}
