import { expect, test } from '@playwright/test';
import { goToDay, marks, onDay, openMap } from './helpers.ts';

for (const [day, words] of [
  ['2027-01-01', 'feeding in Antarctic waters'], ['2026-07-01', 'reaching their breeding grounds'],
  ['2026-10-01', 'swimming south'], ['2026-12-31', 'swimming south'],
] as const) {
  test(`${day}: the map has something on it and says what is probably happening`, async ({ page }) => {
    await onDay(page, day);
    await openMap(page);
    await expect(page.locator('#now-heading')).toContainText(words);
    expect((await marks(page, 'groups')) + (await marks(page, 'rings'))).toBeGreaterThan(0);
  });
}

test('the general pattern is kept apart from what people reported, and has a source', async ({ page }) => {
  await onDay(page, '2026-07-01');
  await openMap(page);
  await expect(page.locator('#now-note')).toContainText('general pattern');
  await expect(page.locator('#now-note a')).toHaveAttribute('href', /#fact-/);
  await expect(page.locator('#counts')).toHaveText('In the past three weeks: 21 iNaturalist reports and 21 Happywhale reports.');
  await expect(page.locator('#latest')).toContainText('1 July 2026');
});

test('a quiet summer shows the last reports of the season as rings', async ({ page }) => {
  await onDay(page, '2026-12-31');
  await openMap(page);
  await expect(page.locator('#counts')).toContainText('No reports in the past three weeks');
  await expect(page.locator('#latest')).toContainText('1 December 2026, near Bicheno');
  await expect(page.locator('#latest')).toContainText('Rings mark the 12 latest reports');
  expect(await marks(page, 'rings')).toBe(12);
});

test('the limits of sightings are always stated', async ({ page }) => {
  await onDay(page, '2026-07-01');
  await openMap(page);
  await expect(page.getByText('Sightings show where people look. Many more whales pass unseen.')).toBeVisible();
  await expect(page.locator('#updated')).toContainText('Data last updated 1 July 2026');
  await expect(page.locator('#stale')).toBeHidden();
});

test('old data is called old', async ({ page }) => {
  await onDay(page, '2026-07-10', { lastSuccess: '2026-07-05' });
  await openMap(page);
  await expect(page.locator('#stale')).toBeVisible();
  await expect(page.locator('#stale')).toContainText('have not updated since 5 July 2026');
});

test('time can be moved with the keyboard', async ({ page }) => {
  await onDay(page, '2026-12-31');
  await openMap(page);
  await page.locator('#day').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#now-heading')).toHaveText('30 December 2026');
  await goToDay(page, '2026-07-20');
  await expect(page.locator('#now-heading')).toHaveText('20 July 2026');
  await expect(page.locator('#counts')).toContainText('In the three weeks before: 321 iNaturalist reports');
  await expect(page.locator('#day')).toHaveAttribute('aria-valuetext', '20 July 2026');
});

test('the year can be played and paused', async ({ page }) => {
  await onDay(page, '2026-12-31');
  await openMap(page);
  const play = page.locator('#play');
  await play.click();
  await expect(play).toHaveText('Pause');
  const before = await page.locator('#day').inputValue();
  await expect.poll(() => page.locator('#day').inputValue()).not.toBe(before);
  await play.click();
  await expect(play).toHaveText('Play');
  const stopped = await page.locator('#day').inputValue();
  await page.waitForTimeout(300);
  expect(await page.locator('#day').inputValue()).toBe(stopped);
});

test('past years can be chosen, with a warning about comparing them', async ({ page }) => {
  await onDay(page, '2026-12-31');
  await openMap(page);
  await expect(page.locator('#year option')).toHaveText(['Last 12 months', '2026', '2025', '2020']);
  await expect(page.getByText('Reporting has grown over the years, so more dots does not mean more whales.')).toBeVisible();
  await page.locator('#year').selectOption('2020');
  await expect(page.locator('#map')).toHaveAttribute('data-ready', 'true');
  await goToDay(page, '2020-07-01');
  await expect(page.locator('#counts')).toContainText('100 iNaturalist reports');
});

test('nothing scrolls sideways', async ({ page }) => {
  await onDay(page, '2026-07-01');
  await openMap(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
